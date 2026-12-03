'use client';

import { use, useState, useEffect } from 'react';
import Link from 'next/link';
import {
    Loader2,
    CheckCircle,
    Clock,
    XCircle,
    ShieldAlert,
    LogIn,
    MessageCircle,
    Copy,
} from 'lucide-react';
import { useAuth } from '@/components/providers/AuthProvider';
import { useToast } from '@/components/ui/Toast';
import {
    getSaleLink,
    confirmSaleLink,
    buildSaleReceiptText,
    buildWhatsAppReceiptLink,
    isSaleLinkExpired,
    type ConfirmSaleLinkResult,
} from '@/lib/saleLinks';
import { getListing } from '@/lib/listings';
import { formatPrice, getListingImage } from '@/lib/utils';
import type { SaleLink, Listing } from '@/types';
import styles from './page.module.css';

// One-time sale link confirmation.
//
// The page NEVER deducts on load — only the Confirm button runs the
// sale transaction. WhatsApp/Telegram link previews fetch this URL (a
// GET), and a GET cannot run a Firestore transaction, so a preview can
// never trigger a sale. Only the signed-in seller sees the Confirm
// button; the buyer sees "Waiting for seller confirmation".

function formatRemaining(expiresAt: string, nowMs: number): string {
    const exp = new Date(expiresAt).getTime();
    if (!Number.isFinite(exp)) return '';
    const diff = exp - nowMs;
    if (diff <= 0) return 'expired';
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins} min left`;
    const hours = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem > 0 ? `${hours}h ${rem}m left` : `${hours}h left`;
}

export default function ConfirmSalePage({ params }: { params: Promise<{ token: string }> }) {
    const { token } = use(params);
    const { user } = useAuth();
    const { showToast } = useToast();

    const [loading, setLoading] = useState(true);
    const [link, setLink] = useState<SaleLink | null>(null);
    const [listing, setListing] = useState<Listing | null>(null);
    const [notFound, setNotFound] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [confirmed, setConfirmed] = useState<ConfirmSaleLinkResult | null>(null);
    const [confirmError, setConfirmError] = useState<string | null>(null);
    const [nowMs, setNowMs] = useState<number>(() => Date.now());

    // Live countdown for the expiry display.
    useEffect(() => {
        const interval = setInterval(() => setNowMs(Date.now()), 30_000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        let active = true;
        const load = async () => {
            if (!user) {
                setLoading(false);
                return;
            }
            setLoading(true);
            setNotFound(false);
            const l = await getSaleLink(token);
            if (!active) return;
            if (!l) {
                setLink(null);
                setListing(null);
                setNotFound(true);
                setLoading(false);
                return;
            }
            setLink(l);
            const lst = await getListing(l.listingId);
            if (!active) return;
            setListing(lst);
            setLoading(false);
        };
        void Promise.resolve().then(load);
        return () => {
            active = false;
        };
    }, [user, token]);

    const handleConfirm = async () => {
        if (!link || confirming) return;
        setConfirming(true);
        setConfirmError(null);
        try {
            const res = await confirmSaleLink(link.id);
            setConfirmed(res);
            setLink((prev) => (prev ? { ...prev, status: 'sold', usedAt: new Date().toISOString() } : prev));
            showToast('Sale confirmed', 'success');
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to confirm sale';
            setConfirmError(msg);
            showToast(msg, 'error');
        } finally {
            setConfirming(false);
        }
    };

    // ── Loading ──────────────────────────────────────────────────────
    if (loading) {
        return (
            <div className={styles.page}>
                <div className="container">
                    <div className={styles.center}>
                        <Loader2 size={32} className="spin" style={{ color: 'var(--accent-primary)' }} />
                        <p>Loading sale link...</p>
                    </div>
                </div>
            </div>
        );
    }

    // ── Not signed in ────────────────────────────────────────────────
    if (!user) {
        return (
            <div className={styles.page}>
                <div className="container">
                    <div className={styles.card}>
                        <LogIn size={32} style={{ color: 'var(--accent-primary)' }} />
                        <h1 className={styles.title}>Sign in to view this sale link</h1>
                        <p className={styles.desc}>
                            This is a one-time sale link. Sign in with your Campus account to
                            see it — the seller confirms the sale, the buyer waits for them.
                        </p>
                        <Link href="/auth/login" className="btn btn-primary btn-lg">
                            <LogIn size={18} /> Sign In
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    // ── Link not found ───────────────────────────────────────────────
    if (notFound || !link) {
        return (
            <div className={styles.page}>
                <div className="container">
                    <div className={styles.card}>
                        <XCircle size={32} style={{ color: 'var(--accent-danger)' }} />
                        <h1 className={styles.title}>Sale link not found</h1>
                        <p className={styles.desc}>
                            This link does not exist or was removed. Ask the buyer to generate
                            a new one.
                        </p>
                        <Link href="/explore" className="btn btn-primary">
                            Browse Listings
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    const expired = link.status === 'pending' && isSaleLinkExpired(link, nowMs);
    const sold = link.status === 'sold' || confirmed != null;
    const isSeller = user.uid === link.sellerId;
    const isBuyer = user.uid === link.buyerId;
    const stockTotal = listing?.quantity ?? 1;
    const stockLeft = listing?.available ?? stockTotal;
    const saleAmount = confirmed?.soldPrice ?? link.amount ?? listing?.price ?? 0;
    const receiptText = buildSaleReceiptText(listing?.title ?? 'this item', saleAmount);

    const handleCopyReceipt = async () => {
        try {
            await navigator.clipboard.writeText(receiptText);
            showToast('Receipt copied — paste it into the buyer chat', 'success');
        } catch {
            showToast('Could not copy the receipt. Select the text and copy it manually.', 'error');
        }
    };

    // ── Already sold ─────────────────────────────────────────────────
    if (sold) {
        return (
            <div className={styles.page}>
                <div className="container">
                    <div className={styles.card}>
                        <CheckCircle size={32} style={{ color: 'var(--accent-success)' }} />
                        <h1 className={styles.title}>Sale confirmed</h1>
                        <p className={styles.desc}>
                            {listing ? `"${listing.title}"` : 'This item'} was sold to{' '}
                            {link.buyerName}
                            {` for ${formatPrice(saleAmount)}`}.
                            {confirmed && confirmed.availableLeft > 0
                                ? ` ${confirmed.availableLeft} unit${confirmed.availableLeft === 1 ? '' : 's'} still available.`
                                : ''}
                        </p>
                        {isSeller && listing && (
                            <>
                                <p className={styles.note}>{receiptText}</p>
                                <a
                                    href={buildWhatsAppReceiptLink(listing.title, saleAmount)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="btn btn-primary btn-full"
                                >
                                    <MessageCircle size={18} /> Send receipt on WhatsApp
                                </a>
                                <button
                                    type="button"
                                    className="btn btn-secondary btn-full"
                                    onClick={handleCopyReceipt}
                                >
                                    <Copy size={18} /> Copy receipt
                                </button>
                                <p className={styles.note}>
                                    Choose the buyer&apos;s existing chat when WhatsApp opens.
                                </p>
                            </>
                        )}
                        {listing && (
                            <Link href={`/listing/${listing.id}`} className="btn btn-primary">
                                View Listing
                            </Link>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    // ── Expired ──────────────────────────────────────────────────────
    if (expired) {
        return (
            <div className={styles.page}>
                <div className="container">
                    <div className={styles.card}>
                        <Clock size={32} style={{ color: 'var(--accent-warning)' }} />
                        <h1 className={styles.title}>This sale link has expired</h1>
                        <p className={styles.desc}>
                            Sale links last 2 hours. Ask the buyer to generate a new one.
                        </p>
                        {listing && (
                            <Link href={`/listing/${listing.id}`} className="btn btn-primary">
                                View Listing
                            </Link>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    // ── Not the seller or the buyer ──────────────────────────────────
    if (!isSeller && !isBuyer) {
        return (
            <div className={styles.page}>
                <div className="container">
                    <div className={styles.card}>
                        <ShieldAlert size={32} style={{ color: 'var(--accent-danger)' }} />
                        <h1 className={styles.title}>This link isn&apos;t for you</h1>
                        <p className={styles.desc}>
                            This one-time sale link was generated for a specific buyer. Only
                            that buyer and the seller can open it.
                        </p>
                        <Link href="/explore" className="btn btn-primary">
                            Browse Listings
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    // ── Pending: seller confirms, buyer waits ────────────────────────
    return (
        <div className={styles.page}>
            <div className="container">
                <div className={styles.card}>
                    <h1 className={styles.title}>Confirm this sale</h1>
                    <p className={styles.desc}>
                        A one-time sale link. Tapping Confirm finalises the sale and drops
                        the stock by one. The link can only be used once.
                    </p>

                    {listing && (
                        <div className={styles.listingRow}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={getListingImage(listing.images, listing.category)}
                                alt={listing.title}
                                className={styles.thumb}
                            />
                            <div className={styles.listingInfo}>
                                <span className={styles.listingTitle}>{listing.title}</span>
                                <span className={styles.listingPrice}>{formatPrice(saleAmount)}</span>
                                <span className={styles.listingMeta}>
                                    {stockLeft} of {stockTotal} available · Seller: {listing.sellerName}
                                </span>
                            </div>
                        </div>
                    )}

                    <div className={styles.detailRow}>
                        <span>Buyer</span>
                        <strong>{link.buyerName}</strong>
                    </div>
                    <div className={styles.detailRow}>
                        <span>Expires</span>
                        <strong>
                            <Clock size={14} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                            {formatRemaining(link.expiresAt, nowMs)}
                        </strong>
                    </div>

                    {confirmError && <p className={styles.error}>{confirmError}</p>}

                    {isSeller ? (
                        <>
                            <p className={styles.note}>
                                Tap Confirm only after you have received {formatPrice(saleAmount)} in person.
                                Tapping Confirm records the sale and drops the stock by one, and the link
                                cannot be used again.
                            </p>
                            <button
                                className="btn btn-primary btn-lg btn-full"
                                onClick={handleConfirm}
                                disabled={confirming}
                            >
                                {confirming ? (
                                    <>
                                        <Loader2 size={18} className="spin" /> Confirming...
                                    </>
                                ) : (
                                    <>
                                        <CheckCircle size={18} /> Confirm Sale
                                    </>
                                )}
                            </button>
                            <p className={styles.note}>
                                Only you, the seller, can confirm. The buyer is waiting for this.
                            </p>
                        </>
                    ) : (
                        <>
                            <button className="btn btn-primary btn-lg btn-full" disabled>
                                <Clock size={18} /> Waiting for seller confirmation
                            </button>
                            <p className={styles.note}>
                                <MessageCircle size={14} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                                The seller taps Confirm only after the sale is done and they have
                                received the money. Do not ask them to tap it before you have paid.
                            </p>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
