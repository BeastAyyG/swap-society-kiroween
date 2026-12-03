'use client';

import {
    collection,
    doc,
    getDoc,
    getDocs,
    query,
    where,
    runTransaction,
    setDoc,
    serverTimestamp,
    Timestamp,
} from 'firebase/firestore';
import { db, auth } from '@/lib/firebase';
import { normalizeIndianPhone, formatPrice } from '@/lib/utils';
import type { SaleLink } from '@/types';

// ── One-time sale links (Spark-only) ─────────────────────────────────────
// A buyer generates a single-use link for themselves. The seller opens it
// from WhatsApp and taps Confirm only after receiving the money in person.
// The confirm is a client Firestore transaction: it marks the link sold
// and records the sale on the listing (saleLinkId provenance, stock down
// by one) atomically, and the Firestore rules validate the sale against
// the link doc. There is no Cloud Function and no PIN cookie — the gate
// is the signed-in seller, which is stronger than a cookie.
//
// The page NEVER deducts on load: only the Confirm button runs the
// transaction. WhatsApp/Telegram link previews fetch the URL (a GET), and
// a GET cannot run a transaction, so a preview can never trigger a sale.

const SALE_LINK_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

// ── Timeout helper ─────────────────────────────────────
function withTimeout<T>(promise: Promise<T>, ms = 8000): Promise<T> {
    return Promise.race([
        promise,
        new Promise<T>((_, reject) =>
            setTimeout(() => reject(new Error('Firestore query timed out')), ms)
        ),
    ]);
}

// ── Helpers ────────────────────────────────────────────

function firestoreTimestampToString(val: unknown): string {
    if (val instanceof Timestamp) return val.toDate().toISOString();
    if (typeof val === 'string') return val;
    return new Date().toISOString();
}

function toMillis(val: unknown): number | null {
    if (val instanceof Timestamp) return val.toMillis();
    if (typeof val === 'string') {
        const ms = new Date(val).getTime();
        return Number.isFinite(ms) ? ms : null;
    }
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    return null;
}

export function docToSaleLink(id: string, data: Record<string, unknown>): SaleLink {
    return {
        id,
        listingId: (data.listingId as string) ?? '',
        sellerId: (data.sellerId as string) ?? '',
        buyerId: (data.buyerId as string) ?? '',
        buyerName: (data.buyerName as string) ?? '',
        amount: typeof data.amount === 'number' && Number.isFinite(data.amount) ? data.amount : null,
        status: (data.status as SaleLink['status']) ?? 'pending',
        createdAt: firestoreTimestampToString(data.createdAt),
        expiresAt: firestoreTimestampToString(data.expiresAt),
        usedAt: data.usedAt == null ? null : firestoreTimestampToString(data.usedAt),
    };
}

/** Absolute confirm URL for a link (shareable on WhatsApp). */
export function saleLinkUrl(linkId: string): string {
    if (typeof window === 'undefined') return `/confirm/${linkId}`;
    return `${window.location.origin}/confirm/${linkId}`;
}

/** A pending link past its expiresAt is expired. No server flips the
 *  status on Spark — the UI and the confirm transaction derive it. */
export function isSaleLinkExpired(link: SaleLink, nowMs: number = Date.now()): boolean {
    const exp = toMillis(link.expiresAt);
    return exp == null || exp <= nowMs;
}

/** wa.me link that carries the confirm URL to the seller. Same phone
 *  normalisation as createWhatsAppLink in @/lib/utils. */
export function buildWhatsAppOrderLink(
    phone: string,
    title: string,
    price: number,
    confirmUrl: string
): string {
    const cleanPhone = normalizeIndianPhone(phone);
    const standardPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    const text = encodeURIComponent(
        `Hi! I'd like to buy "${title}" for ${formatPrice(price)} on SwapSociety. Here is my one-time sale link - please tap it only after the sale is done and you have received ${formatPrice(price)}: ${confirmUrl}`
    );
    return `https://wa.me/${standardPhone}?text=${text}`;
}

/** Seller-voice receipt text for the completed WhatsApp sale. */
export function buildSaleReceiptText(title: string, amount: number): string {
    return `Hey, I got ${formatPrice(amount)} for "${title}". Sale done, thanks!`;
}

/** Opens WhatsApp's share picker so the seller can choose the buyer's chat. */
export function buildWhatsAppReceiptLink(title: string, amount: number): string {
    return `https://wa.me/?text=${encodeURIComponent(buildSaleReceiptText(title, amount))}`;
}

// ── Read ───────────────────────────────────────────────

export async function getSaleLink(linkId: string): Promise<SaleLink | null> {
    if (!db) return null;
    try {
        const snap = await withTimeout(getDoc(doc(db, 'saleLinks', linkId)));
        if (!snap.exists()) return null;
        return docToSaleLink(snap.id, snap.data() as Record<string, unknown>);
    } catch (err) {
        console.error('getSaleLink error:', err);
        return null;
    }
}

/**
 * Pending, still-live link for this buyer + listing, if one exists.
 * The query must pin the identity field the rules authorize by (same
 * pattern as getBidsForListing): the seller pins sellerId, a buyer pins
 * their own buyerId — a bare listingId query is denied by the rules.
 */
export async function getPendingSaleLinkForBuyer(
    listingId: string,
    buyerId: string
): Promise<SaleLink | null> {
    const currentUser = auth?.currentUser;
    if (!db || !currentUser) return null;
    try {
        const listingSnap = await withTimeout(getDoc(doc(db, 'listings', listingId)));
        if (!listingSnap.exists()) return null;
        const sellerId = (listingSnap.data() as Record<string, unknown>).sellerId as string;
        const identityFilter =
            currentUser.uid === sellerId
                ? where('sellerId', '==', currentUser.uid)
                : where('buyerId', '==', currentUser.uid);
        const snapshot = await withTimeout(
            getDocs(
                query(
                    collection(db, 'saleLinks'),
                    where('listingId', '==', listingId),
                    identityFilter
                )
            )
        );
        const now = Date.now();
        const match = snapshot.docs
            .map((d) => docToSaleLink(d.id, d.data() as Record<string, unknown>))
            .filter(
                (l) =>
                    l.buyerId === buyerId &&
                    l.status === 'pending' &&
                    !isSaleLinkExpired(l, now)
            )
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        return match[0] ?? null;
    } catch (err) {
        console.error('getPendingSaleLinkForBuyer error:', err);
        return null;
    }
}

/**
 * All links the seller generated for a listing (for the generate panel).
 * Pins sellerId so the rules can authorize the list query.
 */
export async function getSaleLinksForListing(listingId: string): Promise<SaleLink[]> {
    const currentUser = auth?.currentUser;
    if (!db || !currentUser) return [];
    try {
        const snapshot = await withTimeout(
            getDocs(
                query(
                    collection(db, 'saleLinks'),
                    where('listingId', '==', listingId),
                    where('sellerId', '==', currentUser.uid)
                )
            )
        );
        return snapshot.docs
            .map((d) => docToSaleLink(d.id, d.data() as Record<string, unknown>))
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (err) {
        console.error('getSaleLinksForListing error:', err);
        return [];
    }
}

// ── Create ─────────────────────────────────────────────

export interface CreateSaleLinkResult {
    linkId: string;
    url: string;
    /** True when a live link for this buyer already existed and was reused. */
    reused: boolean;
    amount: number;
}

/**
 * Generate a one-time sale link for a specific buyer. Fix 5: ONLY the
 * buyer may create a link, for themselves (the WhatsApp "Order" flow —
 * the buyer taps Order, the link is created, and the wa.me message
 * carries the confirm link to the seller). A seller creating a link for
 * any buyer could record a fake sale to them with no buyer consent, so
 * the seller branch is removed in the client and in the rules. The link
 * is always bound to the listing's REAL seller.
 * Reuses a live pending link for the same buyer instead of minting a
 * duplicate when Order is tapped twice.
 */
export async function createSaleLink(
    listingId: string,
    buyerId: string,
    buyerName: string
): Promise<CreateSaleLinkResult> {
    const currentUser = auth?.currentUser;
    if (!currentUser) {
        throw new Error('You must be logged in to generate a sale link.');
    }
    if (!db) {
        throw new Error('Sale links are unavailable right now. Please try again later.');
    }
    if (!buyerName.trim()) {
        throw new Error('The buyer needs a display name.');
    }

    // The listing's real seller — the link is always bound to them.
    const listingSnap = await withTimeout(getDoc(doc(db, 'listings', listingId)));
    if (!listingSnap.exists()) {
        throw new Error('This listing no longer exists.');
    }
    const listing = listingSnap.data() as Record<string, unknown>;
    const sellerId = listing.sellerId as string;
    const amount = typeof listing.price === 'number' ? listing.price : 0;
    if (listing.status !== 'active') {
        throw new Error('This listing is not active.');
    }
    // Fix 5: only the buyer creates a link, for themselves.
    if (buyerId !== currentUser.uid) {
        throw new Error('Only the buyer can create a sale link for themselves.');
    }
    if (buyerId === sellerId) {
        throw new Error('You cannot generate a sale link for the seller.');
    }

    const existing = await getPendingSaleLinkForBuyer(listingId, buyerId);
    if (existing) {
        return {
            linkId: existing.id,
            url: saleLinkUrl(existing.id),
            reused: true,
            amount: existing.amount ?? amount,
        };
    }

    // Auto-id is a crypto-random 20-char token — the link id IS the token.
    const linkRef = doc(collection(db, 'saleLinks'));
    const expiresAt = Timestamp.fromDate(new Date(Date.now() + SALE_LINK_TTL_MS));
    try {
        await withTimeout(
            setDoc(linkRef, {
                listingId,
                sellerId,
                buyerId,
                buyerName: buyerName.trim(),
                amount,
                status: 'pending',
                createdAt: serverTimestamp(),
                expiresAt,
                usedAt: null,
            })
        );
    } catch (err) {
        throw new Error(
            `Failed to generate sale link: ${err instanceof Error ? err.message : 'Unknown error'}`
        );
    }
    return { linkId: linkRef.id, url: saleLinkUrl(linkRef.id), reused: false, amount };
}

// ── Confirm (transactional, Spark-only) ────────────────

export interface ConfirmSaleLinkResult {
    listingId: string;
    buyerId: string;
    soldPrice: number;
    availableLeft: number;
}

/**
 * Spark-only: confirming a sale link is a CLIENT TRANSACTION. It marks
 * the link sold and records the sale on the listing (soldTo/soldPrice,
 * stock down by one, buyer appended, saleLinkId provenance) atomically.
 * The Firestore rules validate the sale against the link doc — the link
 * must be pending and unexpired, the caller must be the listing's seller,
 * and soldTo/soldPrice must match the link — so the client cannot forge
 * a sale record. Single-use: the transaction fails unless the link is
 * still pending, so a second confirm (or a race) is rejected.
 */
export async function confirmSaleLink(linkId: string): Promise<ConfirmSaleLinkResult> {
    const currentUser = auth?.currentUser;
    if (!currentUser) {
        throw new Error('You must be logged in to confirm a sale.');
    }
    if (!db) {
        throw new Error('Confirming sales is unavailable right now. Please try again later.');
    }
    // Capture db in a const: the module-level import's narrowing does not
    // survive into the transaction callback (a closure).
    const firestore = db;

    const linkRef = doc(firestore, 'saleLinks', linkId);
    let result: ConfirmSaleLinkResult = { listingId: '', buyerId: '', soldPrice: 0, availableLeft: 0 };
    try {
        await withTimeout(
            runTransaction(firestore, async (transaction) => {
                const linkSnap = await transaction.get(linkRef);
                if (!linkSnap.exists()) {
                    throw new Error('This sale link no longer exists.');
                }
                const link = linkSnap.data();
                if (link.status !== 'pending') {
                    throw new Error('This sale link has already been used.');
                }
                const expiresMs = toMillis(link.expiresAt);
                if (expiresMs == null || expiresMs <= Date.now()) {
                    throw new Error('This sale link has expired.');
                }
                if (link.sellerId !== currentUser.uid) {
                    throw new Error('Only the seller can confirm this sale.');
                }
                const listingRef = doc(firestore, 'listings', link.listingId as string);
                const listingSnap = await transaction.get(listingRef);
                if (!listingSnap.exists()) {
                    throw new Error('The listing for this sale link no longer exists.');
                }
                const listing = listingSnap.data();
                if (listing.sellerId !== currentUser.uid) {
                    throw new Error('Only the seller can confirm this sale.');
                }
                if (listing.status !== 'active') {
                    throw new Error('This listing is not active.');
                }
                const available = typeof listing.available === 'number' ? listing.available : 1;
                if (available < 1) {
                    throw new Error('This listing is sold out.');
                }

                // Fix 1 (sale replay): a sale link may sell exactly one unit.
                const consumedSaleIds = Array.isArray(listing.consumedSaleIds)
                    ? [...(listing.consumedSaleIds as string[])]
                    : [];
                if (consumedSaleIds.includes(linkId)) {
                    throw new Error('This sale link has already been used for a sale.');
                }
                const buyers = Array.isArray(listing.buyers) ? [...(listing.buyers as string[])] : [];
                const newAvailable = available - 1;
                // A sale link sells (it is a purchase, not an offer to rent);
                // a rent-only listing closes as rented.
                const terminalStatus = listing.listingType === 'rent' ? 'rented' : 'sold';
                const soldPrice =
                    typeof link.amount === 'number'
                        ? link.amount
                        : typeof listing.price === 'number'
                          ? listing.price
                          : 0;
                result = {
                    listingId: link.listingId as string,
                    buyerId: link.buyerId as string,
                    soldPrice,
                    availableLeft: newAvailable,
                };

                transaction.update(linkRef, {
                    status: 'sold',
                    usedAt: serverTimestamp(),
                });
                transaction.update(listingRef, {
                    status: newAvailable === 0 ? terminalStatus : 'active',
                    soldToId: link.buyerId as string,
                    soldToName: (link.buyerName as string) ?? '',
                    soldPrice,
                    available: newAvailable,
                    buyers: [...buyers, link.buyerId as string],
                    saleLinkId: linkId,
                    saleOfferId: '',
                    saleBidId: '',
                    consumedSaleIds: [...consumedSaleIds, linkId],
                    updatedAt: serverTimestamp(),
                });
            }),
            15000
        );
    } catch (err) {
        throw err instanceof Error ? err : new Error('Failed to confirm sale');
    }
    return result;
}
