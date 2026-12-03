'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Loader2, ArrowUpRight, ShieldCheck } from 'lucide-react';
import { Listing } from '@/types';
import { formatPrice, getListingImage, getListingHostel, isListingInHostel, DEFAULT_CATEGORY_IMAGES } from '@/lib/utils';
import { placeBid } from '@/lib/bids';
import { createOffer } from '@/lib/offers';
import { trackBidPlaced } from '@/lib/analytics';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/ui/Toast';
import styles from './OfferDealModal.module.css';

interface OfferDealModalProps {
    listing: Listing;
    isOpen: boolean;
    onClose: () => void;
    onBidPlaced?: (newHighestBid: number, newBidCount: number) => void;
}

function OfferDealModalContent({
    listing,
    onClose,
    onBidPlaced,
}: Omit<OfferDealModalProps, 'isOpen'>) {
    const { user, profile } = useAuth();
    const { showToast } = useToast();

    const isAuction = listing.isAuction === true;
    const activeTopBid = listing.currentBid && listing.currentBid > 0 ? listing.currentBid : null;
    const auctionFloor = Math.max(listing.currentBid ?? 0, listing.startingBid ?? 0);
    const basePrice = isAuction ? auctionFloor : (activeTopBid ?? listing.price);

    // Inventory: show the buyer how many units are left (multi-unit only).
    const stockTotal = listing.quantity ?? 1;
    const stockLeft = listing.available ?? stockTotal;
    const initialAmount = isAuction ? auctionFloor + 50 : (activeTopBid ? activeTopBid + 50 : listing.price);

    const [amount, setAmount] = useState(String(initialAmount));
    const [buyerName, setBuyerName] = useState(profile?.name || user?.displayName || '');
    const [note, setNote] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    const numAmount = Number(amount) || 0;
    const imgSrc = getListingImage(listing.images, listing.category);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg('');

        if (!Number.isFinite(numAmount) || numAmount <= 0) {
            setErrorMsg('Enter a valid amount greater than ₹0.');
            return;
        }

        if (isAuction && !Number.isSafeInteger(numAmount)) {
            setErrorMsg('Bid amount must be a whole number.');
            return;
        }

        if (!user) {
            setErrorMsg(
                isAuction ? 'Please log in to place a bid.' : 'Please log in to submit an offer.'
            );
            return;
        }

        if (user.uid === listing.sellerId) {
            setErrorMsg(
                isAuction
                    ? 'You cannot bid on your own listing.'
                    : 'You cannot make an offer on your own listing.'
            );
            return;
        }

        const itemHostel = getListingHostel(listing);
        const userHostel = profile?.hostel?.trim() || '';
        if (!userHostel) {
            setErrorMsg('Please set your hostel in your profile before contacting sellers.');
            return;
        }
        if (itemHostel && !isListingInHostel(listing, userHostel)) {
            setErrorMsg(`Only ${itemHostel} students can buy or chat on this item.`);
            return;
        }

        setSubmitting(true);

        try {
            if (isAuction) {
                // Auctions bid through a Firestore transaction (placeBid in
                // lib/bids.ts) — the rules validate it against the listing.
                await placeBid({
                    listingId: listing.id,
                    amount: numAmount,
                    currentBid: listing.currentBid,
                    startingBid: listing.startingBid,
                    auctionStartTime: listing.auctionStartTime,
                    auctionEndTime: listing.auctionEndTime,
                });
                // Sanitized analytics only (category, no amounts or identity).
                // No-ops unless the user opted in.
                trackBidPlaced(listing.category);
                const nextHighest = Math.max(listing.currentBid ?? 0, numAmount);
                const nextCount = (listing.bidCount ?? 0) + 1;
                onBidPlaced?.(nextHighest, nextCount);
            } else {
                // T1-F14-02: non-auction listings use offers (createOffer).
                // F2: no phone/email is stored in the offer — the seller
                // connects via SwapSociety chat after acceptance.
                await createOffer({
                    listingId: listing.id,
                    listingTitle: listing.title,
                    listingImage: listing.images?.[0],
                    buyerId: user.uid,
                    buyerName: buyerName.trim() || user.displayName || 'Buyer',
                    buyerAvatar: user.photoURL || '',
                    sellerId: listing.sellerId,
                    sellerName: listing.sellerName,
                    offerPrice: numAmount,
                    message: note.trim(),
                    isRental: listing.listingType === 'rent',
                    rentalStartDate: listing.rentalStartDate,
                    rentalEndDate: listing.rentalEndDate,
                });
            }

            showToast(
                isAuction
                    ? `Bid of ${formatPrice(numAmount)} placed!`
                    : `Offer of ${formatPrice(numAmount)} submitted!`,
                'success'
            );
            setNote('');
            onClose();
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to submit offer.';
            setErrorMsg(msg);
        } finally {
            setSubmitting(false);
        }
    };

    const quickAmounts = isAuction
        ? [
              { label: '+₹50', value: auctionFloor + 50 },
              { label: '+₹100', value: auctionFloor + 100 },
              { label: '+₹250', value: auctionFloor + 250 },
          ]
        : [
              { label: 'Ask Price', value: listing.price },
              { label: '+₹50', value: basePrice + 50 },
              { label: '+₹100', value: basePrice + 100 },
          ];

    return (
        <motion.div
            className={styles.overlay}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
        >
            <motion.div
                className={styles.modal}
                role="dialog"
                aria-modal="true"
                aria-label={isAuction ? `Place bid for ${listing.title}` : `Offer deal for ${listing.title}`}
                initial={{ opacity: 0, scale: 0.96, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 16 }}
                transition={{ duration: 0.18 }}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className={styles.header}>
                    <div>
                        <span className={styles.eyebrow}>
                            {isAuction ? 'Place Auction Bid' : 'Offer Deal'}
                        </span>
                        <h2 className={styles.title}>
                            {isAuction ? 'Place Your Bid' : 'Name Your Price'}
                        </h2>
                    </div>
                    <button
                        type="button"
                        className={styles.closeBtn}
                        onClick={onClose}
                        aria-label="Close offer modal"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Item Strip */}
                <div className={styles.itemRow}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={imgSrc}
                        alt={listing.title}
                        className={styles.thumb}
                        onError={(e) => {
                            const fallback =
                                DEFAULT_CATEGORY_IMAGES[listing.category] ||
                                DEFAULT_CATEGORY_IMAGES.other;
                            if (e.currentTarget.src !== fallback) {
                                e.currentTarget.src = fallback;
                            }
                        }}
                    />
                    <div className={styles.itemMeta}>
                        <p className={styles.itemName}>{listing.title}</p>
                        <div className={styles.itemPrices}>
                            <span>Ask: <strong>{formatPrice(listing.price)}</strong></span>
                            {listing.approxPrice && listing.approxPrice > listing.price && (
                                <span className={styles.mrp}>MRP {formatPrice(listing.approxPrice)}</span>
                            )}
                            {activeTopBid && (
                                <span className={styles.topBidPill}>
                                    Top Bid: {formatPrice(activeTopBid)}
                                </span>
                            )}
                            {stockTotal > 1 && (
                                <span>
                                    {stockLeft <= 0 ? 'Sold out' : `1 of ${stockLeft} available`}
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className={styles.form}>
                    {/* Price Input */}
                    <div className={styles.amountBox}>
                        <label htmlFor="offer-deal-amount" className={styles.fieldLabel}>
                            {isAuction ? 'Your Bid Amount' : 'Your Offer Amount'}
                        </label>
                        <div className={styles.currencyWrap}>
                            <span className={styles.currencySymbol}>₹</span>
                            <input
                                id="offer-deal-amount"
                                type="number"
                                min="1"
                                step="1"
                                className={styles.amountInput}
                                value={amount}
                                onChange={(e) => setAmount(e.target.value)}
                                placeholder="0"
                                required
                            />
                        </div>
                        <div className={styles.quickChips}>
                            {quickAmounts.map((q) => (
                                <button
                                    key={q.label}
                                    type="button"
                                    className={`${styles.quickChip} ${
                                        numAmount === q.value ? styles.quickChipActive : ''
                                    }`}
                                    onClick={() => setAmount(String(q.value))}
                                >
                                    {q.label} ({formatPrice(q.value)})
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Non-auction offer details */}
                    {!isAuction && (
                        <>
                            <div className={styles.contactGrid}>
                                <div className={styles.inputGroup}>
                                    <label htmlFor="offer-name" className={styles.fieldLabel}>
                                        Your Name
                                    </label>
                                    <input
                                        id="offer-name"
                                        type="text"
                                        className={styles.textInput}
                                        value={buyerName}
                                        onChange={(e) => setBuyerName(e.target.value)}
                                        placeholder="e.g. Rohan"
                                        required
                                    />
                                </div>
                            </div>

                            <div className={styles.inputGroup}>
                                <label htmlFor="offer-note" className={styles.fieldLabel}>
                                    Note to Seller <span className={styles.optional}>(Optional)</span>
                                </label>
                                <input
                                    id="offer-note"
                                    type="text"
                                    className={styles.textInput}
                                    value={note}
                                    onChange={(e) => setNote(e.target.value)}
                                    placeholder="e.g. Can pick up today from hostel"
                                />
                            </div>
                        </>
                    )}

                    {errorMsg && (
                        <p className={styles.errorText} role="alert">
                            {errorMsg}
                        </p>
                    )}

                    <div className={styles.privacyNote}>
                        <ShieldCheck size={14} />
                        <span>
                            No phone or email is shared with your {isAuction ? 'bid' : 'offer'}. Once the seller
                            accepts, you can coordinate securely over SwapSociety chat.
                        </span>
                    </div>

                    <button
                        type="submit"
                        disabled={submitting}
                        className={styles.submitBtn}
                    >
                        {submitting ? (
                            <Loader2 size={16} className="spin" />
                        ) : (
                            <>
                                <span>
                                    {isAuction ? 'Place Bid' : 'Submit Offer'} —{' '}
                                    {numAmount > 0 ? formatPrice(numAmount) : '₹0'}
                                </span>
                                <ArrowUpRight size={16} />
                            </>
                        )}
                    </button>
                </form>
            </motion.div>
        </motion.div>
    );
}

export default function OfferDealModal({
    listing,
    isOpen,
    onClose,
    onBidPlaced,
}: OfferDealModalProps) {
    return (
        <AnimatePresence>
            {isOpen && (
                <OfferDealModalContent
                    key={listing.id}
                    listing={listing}
                    onClose={onClose}
                    onBidPlaced={onBidPlaced}
                />
            )}
        </AnimatePresence>
    );
}
