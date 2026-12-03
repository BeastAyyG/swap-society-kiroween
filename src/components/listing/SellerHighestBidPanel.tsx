'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
    Trophy,
    MessageCircle,
    CheckCircle,
    ChevronDown,
    ChevronUp,
    Loader2,
} from 'lucide-react';
import { Bid, Listing } from '@/types';
import { formatPrice, timeAgo } from '@/lib/utils';
import { getBidsForListing, sellToBidder } from '@/lib/bids';
import { findOrCreateConversation } from '@/lib/messages';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/ui/Toast';
import styles from './SellerHighestBidPanel.module.css';

interface SellerHighestBidPanelProps {
    listing: Listing;
    onSold?: (soldToName: string, soldPrice: number) => void;
    compact?: boolean;
}

export default function SellerHighestBidPanel({
    listing,
    onSold,
    compact = false,
}: SellerHighestBidPanelProps) {
    const { user, profile } = useAuth();
    const { showToast } = useToast();
    const router = useRouter();

    const [bids, setBids] = useState<Bid[]>([]);
    const [loading, setLoading] = useState(true);
    const [showAll, setShowAll] = useState(false);
    const [selling, setSelling] = useState(false);
    const [chattingId, setChattingId] = useState<string | null>(null);

    const currentUid = user?.uid;

    const loadBids = useCallback(async () => {
        try {
            // Seller view: the identity-pinned query fetches every bid on the
            // seller's own listing (F2 scoped reads).
            const isSeller = Boolean(currentUid && listing.sellerId === currentUid);
            const list = await getBidsForListing(listing.id, isSeller);
            setBids(list);
        } catch {
            // ignore
        } finally {
            setLoading(false);
        }
    }, [listing.id, listing.sellerId, currentUid]);

    useEffect(() => {
        void Promise.resolve().then(() => loadBids());
        const onBidEvent = (e: Event) => {
            const custom = e as CustomEvent<{ listingId?: string }>;
            if (!custom.detail?.listingId || custom.detail.listingId === listing.id) {
                void loadBids();
            }
        };
        window.addEventListener('swapsociety_bid_update', onBidEvent);
        return () => window.removeEventListener('swapsociety_bid_update', onBidEvent);
    }, [loadBids, listing.id]);

    // Fallback to snapshot fields on listing if the live bid docs are not
    // visible to this viewer. No phone/email is stored on bids (F2) — the
    // contact handoff is SwapSociety chat.
    const topBid: Bid | null =
        bids.length > 0
            ? bids[0]
            : listing.currentBid && listing.currentBid > 0
              ? {
                    id: 'snapshot',
                    listingId: listing.id,
                    listingTitle: listing.title,
                    bidderId: listing.currentBidderId || '',
                    bidderName: listing.currentBidderName || 'Campus Buyer',
                    bidderAvatar: '',
                    amount: listing.currentBid,
                    createdAt: listing.updatedAt,
                }
              : null;

    if (loading && !topBid) {
        return null;
    }

    if (!topBid) {
        return (
            <div className={`${styles.emptyBox} ${compact ? styles.compact : ''}`}>
                <span>No offers received yet. Buyers can place bids directly from the marketplace.</span>
            </div>
        );
    }

    const handleChatBidder = async (bid: Bid) => {
        if (!user) {
            showToast('Please log in to open SwapSociety chat', 'error');
            return;
        }
        if (!bid.bidderId || bid.bidderId === user.uid) {
            showToast('Cannot open chat with yourself', 'info');
            return;
        }
        setChattingId(bid.id);
        try {
            const convId = await findOrCreateConversation(
                user.uid,
                profile?.name || user.displayName || listing.sellerName,
                profile?.avatar || user.photoURL || '',
                bid.bidderId,
                bid.bidderName,
                bid.bidderAvatar || '',
                listing.id,
                listing.title,
                // D2: the bid is what authorises a seller to open this chat.
                bid.id
            );
            router.push(`/messages?conv=${convId}`);
        } catch {
            showToast('Could not open chat', 'error');
        } finally {
            setChattingId(null);
        }
    };

    // Spark-only: the sale is recorded by a client transaction
    // (sellToBidder in lib/bids.ts) from the actual top bid — the
    // Firestore rules validate soldTo/soldPrice against the real bid doc,
    // so the client cannot forge a sale record.
    const handleSellToBidder = async (bid: Bid) => {
        setSelling(true);
        try {
            await sellToBidder(listing.id, bid.id === 'snapshot' ? undefined : bid.id);
            showToast(`Sold "${listing.title}" to ${bid.bidderName} for ${formatPrice(bid.amount)}!`, 'success');
            onSold?.(bid.bidderName, bid.amount);
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to mark listing as sold', 'error');
        } finally {
            setSelling(false);
        }
    };

    const isSoldToTop = listing.status === 'sold';
    const canSell = listing.status === 'active';

    const renderBidActions = (bid: Bid, isPrimary: boolean) => {
        return (
            <div className={styles.contactRow}>
                <button
                    type="button"
                    className={styles.contactBtn}
                    onClick={() => handleChatBidder(bid)}
                    disabled={chattingId === bid.id}
                >
                    {chattingId === bid.id ? (
                        <Loader2 size={13} className="spin" />
                    ) : (
                        <MessageCircle size={13} />
                    )}
                    <span>SwapSociety Chat</span>
                </button>

                {canSell && isPrimary && (
                    <button
                        type="button"
                        className={styles.sellBtn}
                        onClick={() => handleSellToBidder(bid)}
                        disabled={selling}
                    >
                        {selling ? (
                            <Loader2 size={13} className="spin" />
                        ) : (
                            <CheckCircle size={13} />
                        )}
                        <span>Sell for {formatPrice(bid.amount)}</span>
                    </button>
                )}
            </div>
        );
    };

    return (
        <div className={`${styles.panel} ${compact ? styles.compact : ''}`}>
            <div className={styles.topHeader}>
                <div className={styles.badge}>
                    <Trophy size={13} />
                    <span>Highest Bid</span>
                </div>
                <span className={styles.totalCount}>
                    {Math.max(bids.length, listing.bidCount ?? 1)}{' '}
                    {Math.max(bids.length, listing.bidCount ?? 1) === 1 ? 'offer' : 'offers'}
                </span>
            </div>

            <div className={styles.bidSummary}>
                <div>
                    <div className={styles.amount}>{formatPrice(topBid.amount)}</div>
                    <div className={styles.bidderMeta}>
                        by <strong>{topBid.bidderName}</strong> · {timeAgo(topBid.createdAt)}
                    </div>
                    {topBid.note && <p className={styles.note}>&ldquo;{topBid.note}&rdquo;</p>}
                </div>
                {isSoldToTop && (
                    <span className={styles.soldTag}>
                        Sold{listing.soldToName ? ` to ${listing.soldToName}` : ''}
                    </span>
                )}
            </div>

            {renderBidActions(topBid, true)}

            {bids.length > 1 && (
                <div className={styles.moreSection}>
                    <button
                        type="button"
                        className={styles.toggleMoreBtn}
                        onClick={() => setShowAll((v) => !v)}
                    >
                        <span>{showAll ? 'Hide other offers' : `View all ${bids.length} offers`}</span>
                        {showAll ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>

                    {showAll && (
                        <div className={styles.otherList}>
                            {bids.slice(1).map((b) => (
                                <div key={b.id} className={styles.otherItem}>
                                    <div className={styles.otherTop}>
                                        <strong>{formatPrice(b.amount)}</strong>
                                        <span>
                                            {b.bidderName} · {timeAgo(b.createdAt)}
                                        </span>
                                    </div>
                                    {b.note && <p className={styles.note}>&ldquo;{b.note}&rdquo;</p>}
                                    {renderBidActions(b, false)}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
