'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
    HandCoins,
    Loader2,
    Inbox,
    Send,
    Calendar,
} from 'lucide-react';
import { getOffersForSeller, getOffersByUser, updateOfferStatus, acceptOffer } from '@/lib/offers';
import { formatPrice, timeAgo } from '@/lib/utils';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/ui/Toast';
import ProtectedRoute from '@/components/providers/ProtectedRoute';
import type { Offer, OfferStatus } from '@/types';
import styles from './page.module.css';

type TabView = 'received' | 'sent';

function OffersContent() {
    const { user } = useAuth();
    const { showToast } = useToast();
    const [received, setReceived] = useState<Offer[]>([]);
    const [sent, setSent] = useState<Offer[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<TabView>('received');

    useEffect(() => {
        if (!user) return;
        let cancelled = false;
        Promise.all([
            getOffersForSeller(user.uid),
            getOffersByUser(user.uid),
        ])
            .then(([r, s]) => {
                if (!cancelled) {
                    setReceived(r);
                    setSent(s);
                }
            })
            .catch(() => {
                // Keep empty lists if offer loading fails
            })
            .finally(() => {
                if (!cancelled) {
                    setLoading(false);
                }
            });
        return () => {
            cancelled = true;
        };
    }, [user]);

    // Spark-only: acceptance is a client transaction (lib/offers.ts
    // acceptOffer) — it re-reads the listing, verifies ownership, and
    // records the sale bookkeeping atomically. The Firestore rules validate
    // the sale against the real offer doc, so the client cannot forge it.
    const handleAccept = async (offer: Offer) => {
        try {
            await acceptOffer(offer.id);
            setReceived((prev) =>
                prev.map((o) => o.id === offer.id ? { ...o, status: 'accepted' as OfferStatus } : o)
            );
            showToast('Offer accepted', 'success');
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to accept offer', 'error');
        }
    };

    // F5: vocabulary aligned with firestore.rules — the seller declines.
    const handleDecline = async (offer: Offer) => {
        try {
            await updateOfferStatus(offer.id, 'declined');
            setReceived((prev) =>
                prev.map((o) => o.id === offer.id ? { ...o, status: 'declined' as OfferStatus } : o)
            );
            showToast('Offer declined', 'info');
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to decline offer', 'error');
        }
    };

    // F5: vocabulary aligned with firestore.rules — the buyer withdraws.
    const handleWithdraw = async (offer: Offer) => {
        try {
            await updateOfferStatus(offer.id, 'withdrawn');
            setSent((prev) =>
                prev.map((o) => o.id === offer.id ? { ...o, status: 'withdrawn' as OfferStatus } : o)
            );
            showToast('Offer withdrawn', 'info');
        } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to withdraw offer', 'error');
        }
    };

    const getStatusClass = (status: OfferStatus) => {
        switch (status) {
            case 'pending': return styles.statusPending;
            case 'accepted': return styles.statusAccepted;
            case 'declined': return styles.statusRejected;
            case 'withdrawn': return styles.statusCancelled;
            default: return '';
        }
    };

    const currentOffers = activeTab === 'received' ? received : sent;

    return (
        <div className={styles.page}>
            <div className="container">
                <div className={styles.header}>
                    <h1 className={styles.title}>
                        <HandCoins size={28} /> Offers
                    </h1>
                    <p className={styles.subtitle}>
                        Manage your offers — received and sent
                    </p>
                </div>

                <div className={styles.tabs}>
                    <button
                        className={`${styles.tab} ${activeTab === 'received' ? styles.tabActive : ''}`}
                        onClick={() => setActiveTab('received')}
                    >
                        <Inbox size={14} style={{ display: 'inline', marginRight: '4px' }} />
                        Received
                        <span className={styles.tabCount}>{received.length}</span>
                    </button>
                    <button
                        className={`${styles.tab} ${activeTab === 'sent' ? styles.tabActive : ''}`}
                        onClick={() => setActiveTab('sent')}
                    >
                        <Send size={14} style={{ display: 'inline', marginRight: '4px' }} />
                        Sent
                        <span className={styles.tabCount}>{sent.length}</span>
                    </button>
                </div>

                {loading ? (
                    <div className={styles.loading}>
                        <Loader2 size={32} className="spin" style={{ color: 'var(--accent-primary)' }} />
                        <p>Loading offers...</p>
                    </div>
                ) : currentOffers.length > 0 ? (
                    <div className={styles.list}>
                        <AnimatePresence>
                            {currentOffers.map((offer, i) => (
                                <motion.div
                                    key={offer.id}
                                    className={styles.card}
                                    initial={{ opacity: 0, y: 20 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ duration: 0.3, delay: i * 0.05 }}
                                >
                                    <div className={styles.cardBody}>
                                        <Link href={`/listing/${offer.listingId}`}>
                                            <h3 className={styles.cardTitle}>{offer.listingTitle}</h3>
                                        </Link>
                                        <div className={styles.cardMeta}>
                                            <span>
                                                {activeTab === 'received'
                                                    ? `From: ${offer.buyerName}`
                                                    : `To: ${offer.sellerName}`}
                                            </span>
                                            <span>·</span>
                                            <span>{timeAgo(offer.createdAt)}</span>
                                            <span>·</span>
                                            {offer.isRental && <span>Rental</span>}
                                            <span className={`${styles.statusBadge} ${getStatusClass(offer.status)}`}>
                                                {offer.status}
                                            </span>
                                        </div>
                                        <div className={styles.offerAmount}>
                                            {formatPrice(offer.offerPrice)}
                                        </div>
                                        {offer.message && (
                                            <p className={styles.offerMessage}>
                                                &ldquo;{offer.message}&rdquo;
                                            </p>
                                        )}
                                        {offer.isRental && offer.rentalStartDate && offer.rentalEndDate && (
                                            <div className={styles.cardMeta} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                <Calendar size={13} /> {offer.rentalStartDate} → {offer.rentalEndDate}
                                                {offer.rentalDays && ` (${offer.rentalDays} days)`}
                                            </div>
                                        )}

                                        {/* Actions */}
                                        {offer.status === 'pending' && (
                                            <div className={styles.cardActions}>
                                                {activeTab === 'received' ? (
                                                    <>
                                                        <button className={styles.acceptBtn} onClick={() => handleAccept(offer)}>
                                                            Accept
                                                        </button>
                                                        <button className={styles.rejectBtn} onClick={() => handleDecline(offer)}>
                                                            Decline
                                                        </button>
                                                    </>
                                                ) : (
                                                    <button className={styles.cancelBtn} onClick={() => handleWithdraw(offer)}>
                                                        Withdraw Offer
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </motion.div>
                            ))}
                        </AnimatePresence>
                    </div>
                ) : (
                    <div className={styles.empty}>
                        <div className={styles.emptyIcon}>
                            {activeTab === 'received' ? <Inbox size={32} /> : <Send size={32} />}
                        </div>
                        <h2 className={styles.emptyTitle}>
                            {activeTab === 'received' ? 'No offers received' : 'No offers sent'}
                        </h2>
                        <p className={styles.emptyText}>
                            {activeTab === 'received'
                                ? 'When someone makes an offer on your listings, it will appear here.'
                                : 'Offers you make on listings will appear here.'}
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
}

export default function OffersPage() {
    return (
        <ProtectedRoute>
            <OffersContent />
        </ProtectedRoute>
    );
}
