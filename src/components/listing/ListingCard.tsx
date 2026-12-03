'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowUpRight, Lock, Trophy } from 'lucide-react';
import { Listing, ListingStatus } from '@/types';
import { formatPrice, getCategoryInfo, getListingImage, getListingHostel, isListingInHostel, DEFAULT_CATEGORY_IMAGES, BIDDING_ENABLED } from '@/lib/utils';
import { useAuth } from '@/components/providers/AuthProvider';
import OfferDealModal from '@/components/listing/OfferDealModal';
import HostelPhotoBadge from '@/components/listing/HostelPhotoBadge';
import styles from './ListingCard.module.css';

interface ListingCardProps {
    listing: Listing;
    index?: number;
    onStatusChange?: (id: string, newStatus: ListingStatus) => void;
}

export default function ListingCard({ listing, index = 0 }: ListingCardProps) {
    const [status] = useState<ListingStatus>(listing.status);
    const [offerOpen, setOfferOpen] = useState(false);
    const [bidOverride, setBidOverride] = useState<{
        baseBid?: number;
        baseCount: number;
        topBid?: number;
        bidCount: number;
    } | null>(null);

    const { user, profile } = useAuth();
    const categoryInfo = getCategoryInfo(listing.category);

    const isOwner = !!user && user.uid === listing.sellerId;
    const itemHostel = getListingHostel(listing);
    const userHostel = profile?.hostel?.trim() || '';
    const isSameHostel = Boolean(
        user && userHostel && (!itemHostel || isListingInHostel(listing, userHostel))
    );
    const isOtherHostel = Boolean(
        userHostel && itemHostel && !isListingInHostel(listing, userHostel)
    );
    const isRent = listing.listingType === 'rent';
    const isPerishable = listing.itemType === 'perishable';
    const isSold = status === 'sold';
    const initialImage = getListingImage(listing.images, listing.category);
    const fallbackImage =
        DEFAULT_CATEGORY_IMAGES[listing.category] ||
        DEFAULT_CATEGORY_IMAGES.other;
    const [failedSrc, setFailedSrc] = useState<string | null>(null);
    const imgSrc = failedSrc === initialImage ? fallbackImage : initialImage;

    const baseBidCount = listing.bidCount ?? 0;
    const hasActiveOverride =
        bidOverride !== null &&
        bidOverride.baseBid === listing.currentBid &&
        bidOverride.baseCount === baseBidCount;
    const liveTopBid = hasActiveOverride ? bidOverride.topBid : listing.currentBid;
    const liveBidCount = hasActiveOverride ? bidOverride.bidCount : baseBidCount;

    useEffect(() => {
        const onBidEvent = (e: Event) => {
            const custom = e as CustomEvent<{
                listingId?: string;
                highest?: { amount: number };
                bidCount?: number;
            }>;
            if (custom.detail?.listingId === listing.id && custom.detail.highest) {
                setBidOverride({
                    baseBid: listing.currentBid,
                    baseCount: listing.bidCount ?? 0,
                    topBid: custom.detail.highest.amount,
                    bidCount:
                        typeof custom.detail.bidCount === 'number'
                            ? custom.detail.bidCount
                            : (listing.bidCount ?? 0),
                });
            }
        };
        window.addEventListener('swapsociety_bid_update', onBidEvent);
        return () => window.removeEventListener('swapsociety_bid_update', onBidEvent);
    }, [listing.id, listing.currentBid, listing.bidCount]);

    const currentPrice = liveTopBid && liveTopBid > 0 ? liveTopBid : listing.price;

    // Inventory: server-owned stock count; falls back to the seller-set
    // quantity (then 1) for listings created before inventory existed.
    const stockLeft = listing.available ?? listing.quantity ?? 1;

    // Calculate savings if approxPrice exists (only for outright sales, not daily rent)
    const hasMrp = !isRent && !!listing.approxPrice && listing.approxPrice > currentPrice;
    const discountPercent = hasMrp
        ? Math.round(((listing.approxPrice! - currentPrice) / listing.approxPrice!) * 100)
        : null;

    return (
        <>
            <motion.div
                initial={{ opacity: 0, y: 15 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.3, delay: Math.min(index * 0.03, 0.2) }}
                className={`${styles.cardContainer} ${isSold ? styles.cardSold : ''}`}
            >
                <div className={styles.card}>
                    {/* Product Picture */}
                    <Link href={`/listing/${listing.id}`} className={styles.imageWrap}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={imgSrc}
                            alt={listing.title}
                            className={styles.productPhoto}
                            loading="lazy"
                            onError={() => {
                                if (imgSrc !== fallbackImage) {
                                    setFailedSrc(initialImage);
                                }
                            }}
                        />

                        {/* Top Row Badges (no like button) */}
                        <div className={styles.topRow}>
                            <div className={styles.badgeGroup}>
                                {hasMrp && discountPercent !== null && discountPercent > 0 && (
                                    <span className={styles.discountBadge}>
                                        {discountPercent}% OFF
                                    </span>
                                )}
                                {isPerishable && (
                                    <span className={styles.freshBadge}>Fresh Food</span>
                                )}
                                {isRent && (
                                    <span className={styles.rentBadge}>Rental</span>
                                )}
                                {stockLeft > 1 && (
                                    <span className={styles.freshBadge}>{stockLeft} left</span>
                                )}
                            </div>
                        </div>

                        <HostelPhotoBadge hostel={getListingHostel(listing)} variant="card" />

                        {/* Sold Out Overlay */}
                        {isSold && (
                            <div className={styles.soldOverlay}>
                                <span className={styles.soldBadgeText}>SOLD OUT</span>
                            </div>
                        )}
                    </Link>

                    {/* Information Section */}
                    <div className={styles.info}>
                        <div className={styles.categoryLabel}>{categoryInfo.label}</div>

                        {/* Product Name */}
                        <Link href={`/listing/${listing.id}`} className={styles.titleLink}>
                            <h3 className={styles.title} title={listing.title}>
                                {listing.title}
                            </h3>
                        </Link>

                        {/* Current Price + MRP + Minimal Bidding Button Inline */}
                        <div className={styles.priceActionRow}>
                            <div className={styles.priceBlock}>
                                <div className={styles.priceLine}>
                                    <span className={styles.price}>{formatPrice(currentPrice)}</span>
                                    {isRent && listing.rentalDuration && (
                                        <span className={styles.per}>/{listing.rentalDuration}</span>
                                    )}
                                    {hasMrp && (
                                        <span className={styles.approxPrice}>
                                            {formatPrice(listing.approxPrice!)}
                                        </span>
                                    )}
                                </div>
                                {BIDDING_ENABLED && liveTopBid && liveTopBid > 0 && (
                                    <span className={styles.bidMeta}>
                                        Top bid{liveBidCount > 1 ? ` · ${liveBidCount} offers` : ''}
                                    </span>
                                )}
                            </div>

                            {BIDDING_ENABLED && !isSold && !isOwner && (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        setOfferOpen(true);
                                    }}
                                    className={styles.offerDealBtn}
                                    title="Offer your price for this item"
                                >
                                    <span>Offer Deal</span>
                                    <ArrowUpRight size={13} />
                                </button>
                            )}
                        </div>

                        {/* Bottom CTA — never expose seller WhatsApp number on cards */}
                        {isOwner ? (
                            <Link href={`/listing/${listing.id}`} className={styles.ownerBidsBtn}>
                                <Trophy size={14} />
                                <span>
                                    {BIDDING_ENABLED && liveTopBid && liveTopBid > 0
                                        ? `Top Bid ${formatPrice(liveTopBid)} · Manage`
                                        : 'Manage Listing'}
                                </span>
                            </Link>
                        ) : isSold ? (
                            <button
                                type="button"
                                className={`${styles.viewItemBtn} ${styles.btnDisabled}`}
                                title="Item Sold Out"
                                disabled
                            >
                                <span>Sold Out</span>
                            </button>
                        ) : isSameHostel ? (
                            <Link
                                href={`/listing/${listing.id}`}
                                className={styles.viewBuyBtn}
                                title={`Buy or chat with seller in ${itemHostel || userHostel}`}
                            >
                                <span>View &amp; Buy</span>
                                <ArrowUpRight size={14} />
                            </Link>
                        ) : isOtherHostel ? (
                            <Link
                                href={`/listing/${listing.id}`}
                                className={styles.otherHostelBtn}
                                title={`Browse details — only students in ${itemHostel} can buy or chat`}
                            >
                                <Lock size={12} />
                                <span>{itemHostel} Only</span>
                            </Link>
                        ) : (
                            <Link
                                href={`/listing/${listing.id}`}
                                className={styles.viewItemBtn}
                                title="View product details"
                            >
                                <span>View Item</span>
                                <ArrowUpRight size={14} />
                            </Link>
                        )}
                    </div>
                </div>
            </motion.div>

            {BIDDING_ENABLED && (
                <OfferDealModal
                    listing={{ ...listing, currentBid: liveTopBid, bidCount: liveBidCount }}
                    isOpen={offerOpen}
                    onClose={() => setOfferOpen(false)}
                    onBidPlaced={(highest, count) => {
                        setBidOverride({
                            baseBid: listing.currentBid,
                            baseCount: listing.bidCount ?? 0,
                            topBid: highest,
                            bidCount: count,
                        });
                    }}
                />
            )}
        </>
    );
}
