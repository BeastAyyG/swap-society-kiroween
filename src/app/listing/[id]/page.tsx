'use client';

import { use, useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
    Heart,
    Share2,
    MessageCircle,
    Star,
    MapPin,
    Clock,
    ChevronLeft,
    HandCoins,
    Loader2,
    CheckCircle,
    Trash2,
    BadgeCheck,
    ArrowUpRight,
    ShieldCheck,
    Minus,
} from 'lucide-react';
import { formatPrice, timeAgo, getCategoryInfo, createWhatsAppLink, getListingImage, getListingHostel, isListingInHostel, DEFAULT_CATEGORY_IMAGES, BIDDING_ENABLED } from '@/lib/utils';
import { optimizedCloudinaryUrl } from '@/lib/cloudinary';
import { getListing, toggleListingStatus, deleteListing, decrementStock } from '@/lib/listings';
import { placeBid } from '@/lib/bids';
import { getReviewsForUser, getDerivedRating } from '@/lib/reviews';
import { addToWishlist, removeFromWishlist, isInWishlist } from '@/lib/wishlist';
import { findOrCreateConversation } from '@/lib/messages';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from '@/components/providers/AuthProvider';
import OfferDealModal from '@/components/listing/OfferDealModal';
import HostelPhotoBadge from '@/components/listing/HostelPhotoBadge';
import SellerHighestBidPanel from '@/components/listing/SellerHighestBidPanel';
import SaleLinkPanel from '@/components/listing/SaleLinkPanel';
import { StarburstBadge } from '@/components/ui/Stickers';
import type { Listing, Review } from '@/types';
import styles from './page.module.css';

export default function ListingDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const router = useRouter();
    const [listing, setListing] = useState<Listing | null>(null);
    const [loading, setLoading] = useState(true);
    const [activeImage, setActiveImage] = useState(0);

    const [liked, setLiked] = useState(false);
    const [likeLoading, setLikeLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'description' | 'reviews'>('description');
    const [offerOpen, setOfferOpen] = useState(false);
    const [chatLoading, setChatLoading] = useState(false);
    const [stockLoading, setStockLoading] = useState(false);
    // Synchronous in-flight guard: state alone is stale across a fast
    // double-tap on a slow site, so the ref blocks the second tap
    // before React re-renders and disables the button.
    const stockDecrementingRef = useRef(false);
    const { showToast } = useToast();
    const { user, profile } = useAuth();

    // Reviews state
    const [reviews, setReviews] = useState<Review[]>([]);
    const [reviewsLoading, setReviewsLoading] = useState(false);
    // Seller rating derived from the reviews collection at read time
    // (Spark-only — no stored aggregate). '—' while no reviews exist.
    const [sellerRating, setSellerRating] = useState<number>(0);

    // Auction bidding state
    const [bidAmount, setBidAmount] = useState('');
    const [highestBid, setHighestBid] = useState<number | undefined>(undefined);
    const [bidCount, setBidCount] = useState<number | undefined>(undefined);
    const [bidSubmitting, setBidSubmitting] = useState(false);
    const [bidError, setBidError] = useState<string | null>(null);
    const [bidSuccess, setBidSuccess] = useState<string | null>(null);
    const [nowMs, setNowMs] = useState<number | null>(null);

    useEffect(() => {
        let cancelled = false;
        Promise.resolve().then(() => {
            if (!cancelled) setNowMs(Date.now());
        });
        const interval = setInterval(() => {
            setNowMs(Date.now());
        }, 30_000);
        return () => {
            cancelled = true;
            clearInterval(interval);
        };
    }, []);

    // Fetch listing
    useEffect(() => {
        let cancelled = false;
        const run = async () => {
            await Promise.resolve();
            if (cancelled) return;
            setLoading(true);
            setHighestBid(undefined);
            setBidCount(undefined);
            setBidAmount('');
            setBidError(null);
            setBidSuccess(null);
            const l = await getListing(id);
            if (cancelled) return;
            setListing(l);
            setLoading(false);
        };
        void run();
        return () => {
            cancelled = true;
        };
    }, [id]);

    // Fix 11: view counts are frozen in the rules (they were forgeable
    // and the increment call was denied for every visitor anyway), so
    // there is no view-count write from this page any more.

    // Check wishlist status
    useEffect(() => {
        let cancelled = false;
        if (!user) {
            Promise.resolve().then(() => {
                if (!cancelled) setLikeLoading(false);
            });
            return () => {
                cancelled = true;
            };
        }
        isInWishlist(user.uid, id).then((val) => {
            if (!cancelled) {
                setLiked(val);
                setLikeLoading(false);
            }
        });
        return () => {
            cancelled = true;
        };
    }, [user, id]);

    // Fetch reviews when listing loads
    const sellerId = listing?.sellerId;
    useEffect(() => {
        if (!sellerId) return;
        let cancelled = false;
        const run = async () => {
            await Promise.resolve();
            if (cancelled) return;
            setReviewsLoading(true);
            const r = await getReviewsForUser(sellerId);
            if (cancelled) return;
            setReviews(r);
            // Derived seller rating (same source as the review list).
            const derived = await getDerivedRating(sellerId);
            if (cancelled) return;
            setSellerRating(derived.rating);
            setReviewsLoading(false);
        };
        void run();
        return () => {
            cancelled = true;
        };
    }, [sellerId]);


    if (loading) {
        return (
            <div className={styles.page}>
                <div className="container">
                    <div className={styles.skeleton}>
                        <Loader2 size={32} className="spin" style={{ color: 'var(--accent-primary)' }} />
                        <p>Loading listing...</p>
                    </div>
                </div>
            </div>
        );
    }

    if (!listing) {
        return (
            <div className={styles.page}>
                <div className="container">
                    <div className={styles.notFound}>
                        <h2 className={styles.notFoundTitle}>Listing Not Found</h2>
                        <p className={styles.notFoundDesc}>This listing may have been removed or doesn&apos;t exist.</p>
                        <Link href="/explore" className="btn btn-primary">
                            Browse Listings
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    const categoryInfo = getCategoryInfo(listing.category);
    const badgeLabel =
        listing.listingType === 'rent' ? 'For Rent' : listing.listingType === 'sale' ? 'For Sale' : 'Rent / Buy';
    const validImages = listing.images.filter(
        (img) => img && !img.includes('placeholder') && !img.startsWith('blob:')
    );
    const hasRealImages = validImages.length > 0;
    const isRentable = listing.listingType === 'rent' || listing.listingType === 'both';
    const isOwner = !!user && user.uid === listing.sellerId;
    // Inventory: server-owned stock count; falls back to the seller-set
    // quantity (then 1) for listings created before inventory existed.
    const stockTotal = listing.quantity ?? 1;
    const stockLeft = listing.available ?? stockTotal;
    const isSoldOut = listing.status === 'sold' || stockLeft <= 0;
    const itemHostel = getListingHostel(listing);
    const userHostel = profile?.hostel?.trim() || '';
    const isSameHostel = Boolean(
        user && userHostel && (!itemHostel || isListingInHostel(listing, userHostel))
    );
    const canBuyOrChat = isOwner || isSameHostel;
    const whatsAppUrl =
        canBuyOrChat && listing.sellerPhone
            ? createWhatsAppLink(
                  listing.sellerPhone,
                  listing.title,
                  listing.price,
                  listing.listingType
              )
            : '';

    const handleOwnerSoldToggle = async () => {
        try {
            const nextStatus = await toggleListingStatus(listing.id, listing.status);
            setListing((prev) => (prev ? { ...prev, status: nextStatus } : null));
            showToast(nextStatus === 'paused' ? 'Listing paused' : 'Listing reactivated', 'success');
        } catch {
            showToast('Failed to update status', 'error');
        }
    };

    const handleOwnerDelete = async () => {
        try {
            await deleteListing(listing.id);
            showToast('Listing deleted', 'success');
            router.push('/my-listings');
        } catch {
            showToast('Failed to delete listing', 'error');
        }
    };

    // Manual stock decrement: the seller sold a unit outside the site
    // (e.g. in a WhatsApp marketplace group) and reduces the on-site
    // stock by one. The listing closes ('sold') when the last unit goes.
    const handleDecrementStock = async () => {
        if (!listing || isSoldOut || stockLoading || stockDecrementingRef.current) return;
        stockDecrementingRef.current = true;
        setStockLoading(true);
        try {
            const res = await decrementStock(listing.id);
            setListing((prev) => (prev ? { ...prev, available: res.available, status: res.status } : prev));
            showToast(
                res.available === 0 ? 'Stock updated — listing sold out' : `Stock reduced — ${res.available} left`,
                'success'
            );
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to reduce stock', 'error');
        } finally {
            stockDecrementingRef.current = false;
            setStockLoading(false);
        }
    };

    const handleLike = async () => {
        if (!user) {
            showToast('Please log in to save items', 'error');
            return;
        }
        try {
            if (liked) {
                await removeFromWishlist(user.uid, id);
                setLiked(false);
                showToast('Removed from wishlist', 'info');
            } else {
                await addToWishlist(user.uid, id);
                setLiked(true);
                showToast('Saved to wishlist', 'success');
            }
        } catch {
            showToast('Failed to update wishlist', 'error');
        }
    };

    const handleShare = () => {
        navigator.clipboard.writeText(window.location.href);
        showToast('Link copied to clipboard', 'success');
    };

    const handleChatWithSeller = async () => {
        if (!user) {
            showToast('Please log in to chat with the seller', 'error');
            return;
        }
        if (user.uid === listing.sellerId) {
            showToast('This is your own listing!', 'info');
            return;
        }
        if (!userHostel) {
            showToast('Please set your hostel in your profile before chatting with sellers.', 'error');
            return;
        }
        if (itemHostel && !isListingInHostel(listing, userHostel)) {
            showToast(`Only ${itemHostel} students can buy or chat on this item.`, 'error');
            return;
        }

        setChatLoading(true);
        try {
            const conversationId = await findOrCreateConversation(
                user.uid,
                profile?.name || user.displayName || 'User',
                profile?.avatar || user.photoURL || '',
                listing.sellerId,
                listing.sellerName,
                listing.sellerAvatar,
                listing.id,
                listing.title,
            );
            router.push(`/messages?conv=${conversationId}`);
        } catch {
            showToast('Failed to start conversation', 'error');
        } finally {
            setChatLoading(false);
        }
    };

    const auctionStartMs = listing.auctionStartTime ? new Date(listing.auctionStartTime).getTime() : null;
    const auctionEndMs = listing.auctionEndTime ? new Date(listing.auctionEndTime).getTime() : null;
    const isBeforeAuctionStart =
        nowMs !== null && auctionStartMs !== null && !Number.isNaN(auctionStartMs) && nowMs < auctionStartMs;
    const isAfterAuctionEnd =
        nowMs !== null && auctionEndMs !== null && !Number.isNaN(auctionEndMs) && nowMs > auctionEndMs;
    const auctionStatus: 'Upcoming' | 'Live' | 'Ended' = isBeforeAuctionStart
        ? 'Upcoming'
        : isAfterAuctionEnd
            ? 'Ended'
            : 'Live';
    const isListingInactive = listing.status !== 'active';
    const isBiddingDisabled =
        isBeforeAuctionStart || isAfterAuctionEnd || isListingInactive || isOwner || bidSubmitting;
    const displayedHighestBid =
        highestBid ??
        (listing.currentBid != null && listing.currentBid > 0 ? listing.currentBid : listing.startingBid) ??
        0;
    const displayedBidCount = bidCount ?? listing.bidCount ?? 0;
    const sellerNameParts = listing.sellerName.split('|');
    const sellerPrimaryName = sellerNameParts[0].trim() || listing.sellerName;
    const sellerRegistration = sellerNameParts.slice(1).join('|').trim();

    const handlePlaceBid = async () => {
        if (!listing || isBeforeAuctionStart || isAfterAuctionEnd || isListingInactive) return;

        // ── Auth gate: require login before bidding (M-07) ──────
        if (!user) {
            setBidError('Please log in to place a bid.');
            return;
        }
        // ── Self-bid guard ──────────────────────────────────────
        if (user.uid === listing.sellerId) {
            setBidError('You cannot bid on your own listing.');
            return;
        }

        setBidError(null);
        setBidSuccess(null);
        setBidSubmitting(true);

        try {
            // Spark-only: the bid is placed by a Firestore transaction
            // (placeBid in lib/bids.ts); identity comes from auth and the
            // rules validate the bid against the live listing.
            await placeBid({
                listingId: listing.id,
                amount: Number(bidAmount),
                auctionStartTime: listing.auctionStartTime,
                auctionEndTime: listing.auctionEndTime,
                startingBid: listing.startingBid,
                currentBid: highestBid ?? listing.currentBid,
            });
            const refreshed = await getListing(listing.id);
            if (refreshed) {
                setListing(refreshed);
                setHighestBid(refreshed.currentBid);
                setBidCount(refreshed.bidCount);
            } else {
                const placedAmount = Math.trunc(Number(bidAmount));
                setHighestBid(Math.max(displayedHighestBid, placedAmount));
                setBidCount(displayedBidCount + 1);
            }
            setBidAmount('');
            setBidSuccess('Bid placed successfully.');
        } catch (err) {
            setBidError(err instanceof Error ? err.message : 'Failed to place bid');
        } finally {
            setBidSubmitting(false);
        }
    };

    return (
        <div className={styles.page}>
            <div className="container">
                {/* Breadcrumb */}
                <nav className={styles.breadcrumb} aria-label="Breadcrumb">
                    <Link href="/explore" className={styles.breadcrumbLink}>
                        <ChevronLeft size={16} /> Back to Explore
                    </Link>
                </nav>

                <div className={styles.layout}>
                    {/* Left — Image */}
                    <motion.div
                        className={styles.imageSection}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.45 }}
                    >
                        <div className={styles.imageFrame}>
                            <div className={styles.mainImageReal}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src={hasRealImages ? optimizedCloudinaryUrl(validImages[activeImage] || validImages[0], 1200) : getListingImage(listing.images, listing.category, 1200)}
                                    alt={listing.title}
                                    onError={(e) => {
                                        const fallback = DEFAULT_CATEGORY_IMAGES[listing.category] || DEFAULT_CATEGORY_IMAGES.other;
                                        if (e.currentTarget.src !== fallback) {
                                            e.currentTarget.src = fallback;
                                        }
                                    }}
                                />
                                <div className={styles.imageBadges}>
                                    <span className={styles.listingTypeBadge}>{badgeLabel}</span>
                                    {listing.itemType === 'perishable' && (
                                        <span className={styles.freshBadge}>Fresh Food</span>
                                    )}
                                    {isSoldOut && <span className={styles.soldBadge}>Sold out</span>}
                                </div>
                                <HostelPhotoBadge hostel={getListingHostel(listing)} variant="detail" />
                                {hasRealImages && validImages.length > 1 && (
                                    <span className={styles.imageCount}>
                                        {activeImage + 1} / {validImages.length}
                                    </span>
                                )}
                            </div>
                            <div className={styles.imageSticker} aria-hidden="true">
                                <StarburstBadge top="Campus" bottom="CAMPUS PICK" size={92} />
                            </div>
                        </div>
                        {hasRealImages && validImages.length > 1 && (
                            <div className={styles.thumbnailStrip} aria-label="Product photos">
                                {validImages.map((img, i) => (
                                    <button
                                        type="button"
                                        key={i}
                                        className={`${styles.thumbImg} ${i === activeImage ? styles.thumbActive : ''}`}
                                        onClick={() => setActiveImage(i)}
                                        aria-label={`Show photo ${i + 1}`}
                                        aria-pressed={i === activeImage}
                                    >
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={optimizedCloudinaryUrl(img, 200)} alt="" />
                                    </button>
                                ))}
                            </div>
                        )}
                    </motion.div>

                    {/* Right — Details */}
                    <motion.div
                        className={styles.detailSection}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.45, delay: 0.08 }}
                    >
                        <div className={styles.detailTop}>
                            <div className={styles.categoryWrap}>
                                <span className={styles.categoryDot} style={{ background: categoryInfo.color }} />
                                <span className={styles.category}>{categoryInfo.label}</span>
                            </div>
                            <div className={styles.actions}>
                                <button
                                    className={`${styles.actionBtn} ${liked ? styles.liked : ''}`}
                                    onClick={handleLike}
                                    disabled={likeLoading}
                                    aria-label={liked ? 'Remove from wishlist' : 'Save to wishlist'}
                                    aria-pressed={liked}
                                >
                                    <Heart size={19} fill={liked ? 'currentColor' : 'none'} />
                                    <span>{listing.likes}</span>
                                </button>
                                <button className={styles.actionBtn} onClick={handleShare} aria-label="Share listing">
                                    <Share2 size={19} />
                                    <span>Share</span>
                                </button>
                            </div>
                        </div>

                        <div className={styles.titleBlock}>
                            <p className={styles.eyebrow}>Campus find · Direct from a student</p>
                            <h1 className={styles.title}>{listing.title}</h1>
                        </div>

                        <div className={styles.pricingCard}>
                            <div className={styles.priceRow}>
                                <div className={styles.priceBlock}>
                                    <span className={styles.price}>{formatPrice(listing.price)}</span>
                                    {isRentable && listing.rentalDuration && (
                                        <span className={styles.pricePer}>/ {listing.rentalDuration}</span>
                                    )}
                                </div>
                                <span className={`${styles.stockBadge} ${isSoldOut ? styles.stockBadgeSold : ''}`}>
                                    <span className={styles.stockDot} />
                                    {isSoldOut ? 'Sold out' : stockLeft > 1 ? `${stockLeft} available` : '1 available'}
                                </span>
                                {isOwner && (
                                    <button
                                        type="button"
                                        className={`btn ${styles.stockMinusBtn}`}
                                        onClick={handleDecrementStock}
                                        disabled={isSoldOut || stockLoading}
                                        title="Reduce stock by 1 — sold outside the site"
                                        aria-label="Reduce stock by 1"
                                    >
                                        {stockLoading ? (
                                            <Loader2 size={16} className="spin" />
                                        ) : (
                                            <Minus size={16} />
                                        )}
                                    </button>
                                )}
                            </div>
                            {listing.approxPrice && listing.approxPrice > listing.price && (
                                <p className={styles.mrpNote}>
                                    Campus price · <span>{formatPrice(listing.approxPrice)}</span> usual price
                                </p>
                            )}
                            {listing.deposit && (
                                <span className={styles.deposit}>
                                    Refundable deposit: {formatPrice(listing.deposit)}
                                </span>
                            )}
                        </div>

                        <div className={styles.metaGrid}>
                            <div className={styles.metaItem}>
                                <Clock size={16} />
                                <span>Listed {timeAgo(listing.createdAt)}</span>
                            </div>
                            <div className={styles.metaItem}>
                                <ShieldCheck size={16} />
                                <span>
                                    {listing.condition === 'like-new'
                                        ? 'Like new'
                                        : listing.condition === 'good'
                                            ? 'Good condition'
                                            : listing.condition === 'fair'
                                                ? 'Fair condition'
                                                : 'Well used'}
                                </span>
                            </div>
                            <div className={styles.metaItem}>
                                <MapPin size={16} />
                                <span>{getListingHostel(listing) || listing.sellerUniversity || 'Campus'}</span>
                            </div>
                        </div>

                        {/* Auction Bidding Section */}
                        {BIDDING_ENABLED && listing.isAuction === true && (
                            <section className={styles.auctionCard} aria-label="Auction Bidding">
                                <div
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        marginBottom: 'var(--space-md)',
                                    }}
                                >
                                    <span style={{ fontWeight: 700, fontSize: 'var(--fs-base)' }}>
                                        Auction
                                    </span>
                                    <span
                                        style={{
                                            fontSize: 'var(--fs-xs)',
                                            fontWeight: 700,
                                            padding: '4px 10px',
                                            borderRadius: 'var(--radius-pill)',
                                            background:
                                                auctionStatus === 'Live'
                                                    ? 'rgba(3, 170, 130, 0.15)'
                                                    : auctionStatus === 'Upcoming'
                                                        ? 'rgba(255, 184, 48, 0.15)'
                                                        : 'var(--bg-pill)',
                                            color:
                                                auctionStatus === 'Live'
                                                    ? 'var(--teal-green)'
                                                    : auctionStatus === 'Upcoming'
                                                        ? '#d97706'
                                                        : 'var(--text-muted)',
                                        }}
                                    >
                                        {auctionStatus}
                                    </span>
                                </div>

                                <div
                                    style={{
                                        display: 'grid',
                                        gridTemplateColumns: '1fr 1fr',
                                        gap: 'var(--space-md)',
                                        marginBottom: 'var(--space-md)',
                                    }}
                                >
                                    <div>
                                        <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                                            Current Highest Bid
                                        </div>
                                        <div style={{ fontSize: 'var(--fs-xl)', fontWeight: 800 }}>
                                            {formatPrice(displayedHighestBid)}
                                        </div>
                                    </div>
                                    <div>
                                        <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                                            Number of Bids
                                        </div>
                                        <div style={{ fontSize: 'var(--fs-xl)', fontWeight: 800 }}>
                                            {displayedBidCount}
                                        </div>
                                    </div>
                                </div>

                                <div style={{ display: 'flex', gap: 'var(--space-sm)', alignItems: 'center' }}>
                                    <input
                                        type="number"
                                        min={1}
                                        step="any"
                                        aria-label="Bid amount"
                                        placeholder="Enter bid amount"
                                        value={bidAmount}
                                        onChange={(e) => {
                                            setBidAmount(e.target.value);
                                            if (bidError) setBidError(null);
                                        }}
                                        disabled={!user || isBiddingDisabled}
                                        style={{
                                            flex: 1,
                                            padding: '10px 14px',
                                            borderRadius: 'var(--radius-md)',
                                            border: '1px solid var(--border-input)',
                                            background: 'var(--bg-surface)',
                                            color: 'var(--text-primary)',
                                            fontSize: 'var(--fs-sm)',
                                            opacity: !user || isBiddingDisabled ? 0.6 : 1,
                                        }}
                                    />
                                    {!user ? (
                                        <button
                                            type="button"
                                            className="btn btn-primary"
                                            onClick={() => router.push('/auth/login')}
                                            style={{
                                                padding: '10px 20px',
                                                fontSize: 'var(--fs-sm)',
                                                cursor: 'pointer',
                                            }}
                                        >
                                            Log in to bid
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            className="btn btn-primary"
                                            onClick={handlePlaceBid}
                                            disabled={isBiddingDisabled}
                                            style={{
                                                padding: '10px 20px',
                                                fontSize: 'var(--fs-sm)',
                                                opacity: isBiddingDisabled ? 0.55 : 1,
                                                cursor: isBiddingDisabled ? 'not-allowed' : 'pointer',
                                            }}
                                        >
                                            {bidSubmitting ? (
                                                <>
                                                    <Loader2 size={16} className="spin" /> Placing Bid...
                                                </>
                                            ) : (
                                                'Place Bid'
                                            )}
                                        </button>
                                    )}
                                </div>

                                {isOwner && (
                                    <p style={{ marginTop: 'var(--space-sm)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                                        You cannot bid on your own listing.
                                    </p>
                                )}

                                {!isOwner && isListingInactive && (
                                    <p style={{ marginTop: 'var(--space-sm)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                                        Bidding is closed because this listing is no longer active.
                                    </p>
                                )}

                                {isBeforeAuctionStart && listing.auctionStartTime && (
                                    <p style={{ marginTop: 'var(--space-sm)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                                        Bidding starts on {new Date(listing.auctionStartTime).toLocaleString()}.
                                    </p>
                                )}

                                {isAfterAuctionEnd && (
                                    <p style={{ marginTop: 'var(--space-sm)', fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                                        This auction has ended.
                                    </p>
                                )}

                                {bidError && (
                                    <p role="alert" style={{ marginTop: 'var(--space-sm)', fontSize: 'var(--fs-sm)', color: '#ef4444' }}>
                                        {bidError}
                                    </p>
                                )}

                                {bidSuccess && (
                                    <p style={{ marginTop: 'var(--space-sm)', fontSize: 'var(--fs-sm)', color: 'var(--teal-green)' }}>
                                        {bidSuccess}
                                    </p>
                                )}
                            </section>
                        )}

                        {/* Seller Card */}
                        <div className={styles.sellerSection}>
                            <div className={styles.sellerSectionHeading}>
                                <span>Meet the seller</span>
                                <span className={styles.verifiedLabel}>
                                    <BadgeCheck size={14} /> campus account
                                </span>
                            </div>
                            <Link href={`/profile/${listing.sellerId}`} className={styles.sellerCardLink}>
                                <div className={styles.sellerCard}>
                                    <div className={styles.sellerAvatar}>
                                        {listing.sellerAvatar ? (
                                            /* eslint-disable-next-line @next/next/no-img-element */
                                            <img src={listing.sellerAvatar} alt="" />
                                        ) : (
                                            sellerPrimaryName.charAt(0).toUpperCase()
                                        )}
                                        <span className={styles.sellerVerified}>
                                            <BadgeCheck size={12} />
                                        </span>
                                    </div>
                                    <div className={styles.sellerInfo}>
                                        <div className={styles.sellerNameRow}>
                                            <span className={styles.sellerName}>{sellerPrimaryName}</span>
                                            {sellerRegistration && (
                                                <span className={styles.sellerRegistration}>{sellerRegistration}</span>
                                            )}
                                        </div>
                                        <div className={styles.sellerMeta}>
                                            <MapPin size={13} />
                                            <span>{getListingHostel(listing) || listing.sellerUniversity || 'Campus'}</span>
                                            <span className={styles.sellerDot}>·</span>
                                            <Star size={13} fill="var(--accent-warning)" stroke="var(--accent-warning)" />
                                            <span>{sellerRating ? `${sellerRating.toFixed(1)} rating` : 'New seller'}</span>
                                        </div>
                                        <span className={styles.sellerNote}>Campus verified account (.edu.in) · Display name is user-written</span>
                                    </div>
                                    <ArrowUpRight className={styles.sellerArrow} size={20} />
                                </div>
                            </Link>
                        </div>

                        {/* CTA Buttons */}
                        <div className={styles.ctaSection}>
                            <div className={styles.ctaHeading}>
                                <span>Interested in this find?</span>
                                <span>Replies directly from the seller</span>
                            </div>
                            <div className={styles.ctaGroup}>
                            {isOwner ? (
                                <>
                                    {BIDDING_ENABLED && (
                                        <SellerHighestBidPanel
                                            listing={listing}
                                            onSold={(soldToName, soldPrice) => {
                                                setListing((prev) => {
                                                    if (!prev) return null;
                                                    const nextAvailable = Math.max(
                                                        0,
                                                        (prev.available ?? prev.quantity ?? 1) - 1
                                                    );
                                                    return {
                                                        ...prev,
                                                        status: nextAvailable <= 0 ? 'sold' : 'active',
                                                        available: nextAvailable,
                                                        soldToName,
                                                        soldPrice,
                                                    };
                                                });
                                            }}
                                        />
                                    )}
                                    <SaleLinkPanel listing={listing} />
                                    <button
                                        className="btn btn-primary btn-lg btn-full"
                                        onClick={handleOwnerSoldToggle}
                                    >
                                        <CheckCircle size={18} />
                                        {listing.status === 'paused' ? 'Resume Listing' : 'Pause Listing'}
                                    </button>
                                    <button
                                        className="btn btn-ghost btn-full"
                                        onClick={handleOwnerDelete}
                                        style={{ color: 'var(--accent-danger)' }}
                                    >
                                        <Trash2 size={18} /> Delete Listing
                                    </button>
                                </>
                            ) : !isSameHostel ? (
                                <div className={styles.hostelNotice}>
                                    <strong>
                                        {itemHostel ? `${itemHostel} exclusive` : 'Same-hostel exclusive'}
                                    </strong>
                                    {!user ? (
                                        <>
                                            <p>
                                                Everyone can browse items across campus. Sign in with your campus account — students in{' '}
                                                <strong>{itemHostel || 'the same hostel'}</strong> can buy or chat with the seller.
                                            </p>
                                            <Link href="/auth/login" className="btn btn-primary btn-sm" style={{ marginTop: 12 }}>
                                                Sign in to continue
                                            </Link>
                                        </>
                                    ) : !userHostel ? (
                                        <>
                                            <p>
                                                Set your hostel in your profile first. Only students in{' '}
                                                <strong>{itemHostel || 'the same hostel'}</strong> can buy or chat with the seller.
                                            </p>
                                            <Link href="/profile?mandatory=1" className="btn btn-primary btn-sm" style={{ marginTop: 12 }}>
                                                Set Hostel in Profile
                                            </Link>
                                        </>
                                    ) : (
                                        <p>
                                            This find is only available to students in <strong>{itemHostel}</strong>. Your profile is set to <strong>{userHostel}</strong>.
                                        </p>
                                    )}
                                </div>
                            ) : (
                                <>
                                    {whatsAppUrl && (
                                        <a
                                            href={whatsAppUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className={`btn ${styles.whatsAppBtn}`}
                                        >
                                            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                                                <path d="M12.031 6.172c-3.181 0-5.767 2.586-5.768 5.766-.001 1.298.38 2.27 1.019 3.287l-.582 2.128 2.182-.573c.978.58 1.911.928 3.145.929 3.178 0 5.767-2.587 5.768-5.766.001-3.187-2.575-5.77-5.764-5.771zm3.392 8.244c-.144.405-.837.774-1.17.824-.299.045-.677.063-1.092-.069-.252-.08-.575-.187-.988-.365-1.739-.751-2.874-2.502-2.961-2.617-.087-.116-.708-.94-.708-1.793s.448-1.273.607-1.446c.159-.173.346-.217.462-.217l.332.007c.106.005.249-.04.39.298.144.347.491 1.2.534 1.287.043.087.072.188.014.304-.058.116-.087.188-.173.289l-.26.304c-.087.086-.177.18-.076.354.101.174.449.741.964 1.201.662.591 1.221.774 1.394.86s.275.072.376-.043c.101-.116.433-.506.549-.68.116-.173.231-.145.39-.087s1.011.477 1.184.564.289.13.332.202c.043.073.043.419-.101.824z" />
                                            </svg>
                                            <span>Chat on WhatsApp</span>
                                            <ArrowUpRight size={17} className={styles.ctaArrow} />
                                        </a>
                                    )}

                                    {BIDDING_ENABLED && (
                                        <button
                                            className={`btn btn-ghost btn-full ${styles.offerBtn}`}
                                            disabled={isSoldOut}
                                            onClick={() => setOfferOpen(true)}
                                        >
                                            <HandCoins size={18} /> Offer Deal
                                        </button>
                                    )}
                                    <button
                                        className={`btn btn-ghost btn-full ${styles.chatBtn}`}
                                        onClick={handleChatWithSeller}
                                        disabled={chatLoading}
                                    >
                                        {chatLoading ? (
                                            <><Loader2 size={18} className="spin" /> Opening chat...</>
                                        ) : (
                                            <><MessageCircle size={18} /> Chat with Seller</>
                                        )}
                                    </button>
                                </>
                            )}
                            </div>
                        </div>

                        <p className={styles.dealNote}>
                            <ShieldCheck size={17} />
                            <span>Meet on campus and inspect before paying. SwapSociety connects students but does not guarantee the item.</span>
                        </p>
                    </motion.div>
                </div>

                <div className={styles.lowerGrid}>
                    {/* Tabs — Description / Reviews */}
                    <div className={styles.tabSection}>
                        <div className={styles.tabs} role="tablist" aria-label="Listing details">
                            <button
                                className={`${styles.tab} ${activeTab === 'description' ? styles.tabActive : ''}`}
                                onClick={() => setActiveTab('description')}
                                role="tab"
                                aria-selected={activeTab === 'description'}
                            >
                                Description
                            </button>
                            <button
                                className={`${styles.tab} ${activeTab === 'reviews' ? styles.tabActive : ''}`}
                                onClick={() => setActiveTab('reviews')}
                                role="tab"
                                aria-selected={activeTab === 'reviews'}
                            >
                                Seller reviews ({reviews.length})
                            </button>
                        </div>

                        {activeTab === 'description' ? (
                            <motion.div
                                className={styles.tabContent}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                key="desc"
                                role="tabpanel"
                            >
                                <span className={styles.contentEyebrow}>About this item</span>
                                <p className={styles.description}>{listing.description}</p>
                            </motion.div>
                        ) : (
                            <motion.div
                                className={styles.tabContent}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                key="reviews"
                                role="tabpanel"
                            >
                                {reviewsLoading ? (
                                    <div className={styles.reviewsLoading}>
                                        <Loader2 size={24} className="spin" />
                                    </div>
                                ) : reviews.length > 0 ? (
                                    reviews.map((review) => (
                                        <div key={review.id} className={styles.reviewCard}>
                                            <div className={styles.reviewHeader}>
                                                <div className={styles.reviewAvatar}>{review.reviewerName.charAt(0)}</div>
                                                <div>
                                                    <span className={styles.reviewName}>{review.reviewerName}</span>
                                                    <div className={styles.reviewStars}>
                                                        {Array.from({ length: 5 }, (_, j) => (
                                                            <Star
                                                                key={j}
                                                                size={13}
                                                                fill={j < review.rating ? 'var(--accent-warning)' : 'transparent'}
                                                                stroke={j < review.rating ? 'var(--accent-warning)' : 'var(--text-muted)'}
                                                            />
                                                        ))}
                                                        <span className={styles.reviewTime}>{timeAgo(review.createdAt)}</span>
                                                    </div>
                                                </div>
                                            </div>
                                            <p className={styles.reviewText}>{review.comment}</p>
                                        </div>
                                    ))
                                ) : (
                                    <div className={styles.emptyReviews}>
                                        <Star size={24} />
                                        <p>No reviews yet for this seller.</p>
                                        <span>Be the first campus student to share an experience.</span>
                                    </div>
                                )}
                            </motion.div>
                        )}
                    </div>

                    <aside className={styles.safetyCard}>
                        <span className={styles.safetyIcon}><ShieldCheck size={24} /></span>
                        <p className={styles.contentEyebrow}>Campus swap checklist</p>
                        <h2>Good finds. Safe handovers.</h2>
                        <ol className={styles.safetyList}>
                            <li><span>01</span><p>Chat with the seller and confirm availability.</p></li>
                            <li><span>02</span><p>Meet at a busy campus spot and inspect the item.</p></li>
                            <li><span>03</span><p>Pay only after you are happy with the handover.</p></li>
                        </ol>
                    </aside>
                </div>
            </div>

            {/* Offer Deal Modal */}
            {BIDDING_ENABLED && (
                <OfferDealModal
                    listing={listing}
                    isOpen={offerOpen}
                    onClose={() => setOfferOpen(false)}
                    onBidPlaced={(highest, count) => {
                        setListing((prev) =>
                            prev ? { ...prev, currentBid: highest, bidCount: count } : null
                        );
                        setHighestBid(highest);
                        setBidCount(count);
                    }}
                />
            )}
        </div>
    );
}
