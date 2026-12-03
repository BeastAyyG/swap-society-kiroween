'use client';

import {
    collection,
    doc,
    getDoc,
    getDocs,
    query,
    where,
    orderBy,
    runTransaction,
    serverTimestamp,
    Timestamp,
} from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import type { Bid } from '@/types';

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

// Auction times are stored as Firestore Timestamps (older listings may
// carry ISO strings). Convert either form to epoch milliseconds.
function toMillis(val: unknown): number | null {
    if (val instanceof Timestamp) return val.toMillis();
    if (typeof val === 'string') {
        const ms = new Date(val).getTime();
        return Number.isFinite(ms) ? ms : null;
    }
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    return null;
}

function docToBid(id: string, data: Record<string, unknown>): Bid {
    return {
        id,
        listingId: (data.listingId as string) ?? '',
        listingTitle: (data.listingTitle as string) ?? '',
        bidderId: (data.bidderId as string) ?? '',
        bidderName: (data.bidderName as string) ?? '',
        bidderAvatar: (data.bidderAvatar as string) ?? '',
        note: data.note as string | undefined,
        amount: (data.amount as number) ?? 0,
        createdAt: firestoreTimestampToString(data.createdAt),
    };
}

// Optimistic in-memory notification for open bid panels (no localStorage
// truth — Firestore is the single source of truth for bids).
function notifyBidUpdate(listingId: string) {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(
        new CustomEvent('swapsociety_bid_update', {
            detail: { listingId },
        })
    );
}

// ── Server-side bidding flag ─────────────────────────────
// Fix 3: BIDDING_ENABLED in utils.ts only hides UI buttons. The Firestore
// rules enforce bidding through the /config/bidding doc (enabled == true),
// and the client checks the same doc before placing a bid so the user gets
// a clear error instead of a raw PERMISSION_DENIED. A missing doc or
// enabled != true means bidding is off.
export async function isBiddingEnabled(): Promise<boolean> {
    if (!db) return false;
    try {
        const snap = await getDoc(doc(db, 'config', 'bidding'));
        return snap.exists() && (snap.data() as Record<string, unknown>).enabled === true;
    } catch {
        return false;
    }
}

// ── Place Bid ──────────────────────────────────────────

export interface PlaceBidData {
    listingId: string;
    amount: number;
    currentBid?: number;
    startingBid?: number;
    auctionStartTime?: string;
    auctionEndTime?: string;
}

/**
 * Spark-only: bidding is a CLIENT TRANSACTION. The bid doc and the listing's
 * bid bookkeeping are written atomically, and the Firestore rules validate
 * the bid against the live listing (amount above the current highest and
 * the starting bid, inside the auction window, never the seller's own
 * listing, no contact details in the bid doc). There is no Cloud Function
 * and no success state without a committed transaction — a failed
 * transaction surfaces its error to the UI.
 *
 * Race safety: two clients bidding at once — Firestore retries the
 * transaction on conflict, so the loser re-reads the listing, sees the new
 * currentBid, and its bid fails the amount check ("outbid, bid higher").
 */
export async function placeBid(data: PlaceBidData): Promise<string> {
    if (!db) {
        throw new Error('Bidding is unavailable right now. Please try again later.');
    }

    // ── Auth gate: require a logged-in user ──────────
    const currentUser = auth?.currentUser;
    if (!currentUser) {
        throw new Error('You must be logged in to place a bid.');
    }

    const now = Date.now();

    // Fix 3: bidding is off server-side unless /config/bidding says so.
    if (!(await isBiddingEnabled())) {
        throw new Error('Bidding is currently disabled.');
    }

    // Client-side pre-validation is UX only — the transaction re-validates
    // everything against the live listing, and the rules enforce it.
    if (data.auctionStartTime && now < new Date(data.auctionStartTime).getTime()) {
        throw new Error('Auction has not started yet');
    }
    if (data.auctionEndTime && now > new Date(data.auctionEndTime).getTime()) {
        throw new Error('Auction has already ended');
    }
    if (!Number.isFinite(data.amount) || data.amount <= 0) {
        throw new Error('Bid amount must be greater than zero');
    }
    if (!Number.isInteger(data.amount)) {
        throw new Error('Bid amount must be a whole number');
    }
    // Fix 14: the rules cap a bid at 100000000; reject it here too.
    if (data.amount > 100000000) {
        throw new Error('Bid amount must be at most 100000000');
    }
    if (data.currentBid != null && data.amount <= data.currentBid) {
        throw new Error('Bid amount must be higher than the current bid');
    }
    if (data.startingBid != null && data.amount <= data.startingBid) {
        throw new Error('Bid amount must be higher than the starting bid');
    }

    const amount = Math.trunc(data.amount);
    const bidderName =
        currentUser.displayName || currentUser.email?.split('@')[0] || 'Student';
    const bidderAvatar = currentUser.photoURL || '';
    // Created outside the transaction so a retry reuses the same bid id.
    const bidRef = doc(collection(db, 'bids'));
    const listingRef = doc(db, 'listings', data.listingId);

    try {
        await withTimeout(
            runTransaction(db, async (transaction) => {
                const listingSnap = await transaction.get(listingRef);
                if (!listingSnap.exists()) {
                    throw new Error('This listing no longer exists.');
                }
                const listing = listingSnap.data();
                if (listing.isAuction !== true) {
                    throw new Error('This listing does not accept bids.');
                }
                if (listing.status !== 'active') {
                    throw new Error('This listing is not accepting bids right now.');
                }
                if (listing.sellerId === currentUser.uid) {
                    throw new Error('You cannot bid on your own listing.');
                }
                const startMs = toMillis(listing.auctionStartTime);
                const endMs = toMillis(listing.auctionEndTime);
                // An unparseable window (missing times, or a legacy ISO
                // string that does not parse) is a hard reject — the bid
                // rules require real Timestamps, so a null here must never
                // fall through to the writes.
                if (startMs == null || endMs == null) {
                    throw new Error('Auction window is invalid.');
                }
                if (Date.now() < startMs) {
                    throw new Error('Auction has not started yet');
                }
                if (Date.now() > endMs) {
                    throw new Error('Auction has already ended');
                }
                const currentBid = typeof listing.currentBid === 'number' ? listing.currentBid : 0;
                const startingBid = typeof listing.startingBid === 'number' ? listing.startingBid : 0;
                if (amount <= currentBid) {
                    throw new Error('Bid amount must be higher than the current bid');
                }
                if (amount <= startingBid) {
                    throw new Error('Bid amount must be higher than the starting bid');
                }
                const bidCount = typeof listing.bidCount === 'number' ? listing.bidCount : 0;

                transaction.set(bidRef, {
                    listingId: data.listingId,
                    listingTitle: (listing.title as string) ?? '',
                    bidderId: currentUser.uid,
                    bidderName,
                    bidderAvatar,
                    sellerId: listing.sellerId as string,
                    amount,
                    createdAt: serverTimestamp(),
                });
                transaction.update(listingRef, {
                    currentBid: amount,
                    currentBidderId: currentUser.uid,
                    currentBidderName: bidderName,
                    bidCount: bidCount + 1,
                    updatedAt: serverTimestamp(),
                });
            }),
            15000
        );
        notifyBidUpdate(data.listingId);
        return bidRef.id;
    } catch (err) {
        // Fix 15: a timeout only means the client stopped waiting — the
        // transaction may still have committed just after. The bid id was
        // created before the transaction, so re-read for that exact doc
        // before reporting failure; if it exists, the bid landed and the
        // caller must not retry (a retry would mint a second, higher bid).
        if (err instanceof Error && err.message === 'Firestore query timed out') {
            for (let attempt = 0; attempt < 3; attempt++) {
                try {
                    const snap = await getDoc(bidRef);
                    if (snap.exists()) {
                        notifyBidUpdate(data.listingId);
                        return bidRef.id;
                    }
                } catch {
                    // A failed re-read is not a success; keep polling.
                }
                await new Promise((resolve) => setTimeout(resolve, 2000));
            }
        }
        throw err instanceof Error ? err : new Error('Failed to place bid');
    }
}

// ── Read: Bids on a specific listing ───────────────────

/**
 * F2: bid reads are scoped to the bidder or the listing seller. The query
 * must pin the identity field the rules authorize by — sellers query by
 * sellerId (see every bid on their listing), everyone else by bidderId (see
 * only their own bids on that listing).
 */
export async function getBidsForListing(
    listingId: string,
    viewerIsSeller = false
): Promise<Bid[]> {
    const currentUser = auth?.currentUser;
    if (!db || !currentUser) return [];

    const sortHighestThenNewest = (bids: Bid[]) =>
        bids.sort((a, b) => {
            if (b.amount !== a.amount) return b.amount - a.amount;
            return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        });

    try {
        const identityFilter = viewerIsSeller
            ? where('sellerId', '==', currentUser.uid)
            : where('bidderId', '==', currentUser.uid);
        const q = query(
            collection(db, 'bids'),
            where('listingId', '==', listingId),
            identityFilter,
            orderBy('createdAt', 'desc')
        );
        const snapshot = await withTimeout(getDocs(q));
        return sortHighestThenNewest(
            snapshot.docs.map((d) => docToBid(d.id, d.data() as Record<string, unknown>))
        );
    } catch (err) {
        // Rules scope bid reads to the bidder and the listing seller; other
        // viewers simply see no bids rather than stale local copies.
        console.warn('getBidsForListing error:', err);
        return [];
    }
}

// ── Read: Highest bid on a listing ─────────────────────

export async function getHighestBid(listingId: string): Promise<Bid | null> {
    const bids = await getBidsForListing(listingId);
    if (bids.length === 0) return null;
    return bids.reduce((highest, bid) => (bid.amount > highest.amount ? bid : highest), bids[0]);
}

// ── Sell to bidder (transactional, Spark-only) ─────────

/**
 * Spark-only: the seller confirms a sale on an auction listing through a
 * CLIENT TRANSACTION. It resolves the top bid (or the bid the seller
 * picked), records soldTo/soldPrice and decrements `available` by one,
 * closing the listing only when stock hits 0. The Firestore rules validate
 * the sale against the real bid doc (soldTo/soldPrice must match it), so
 * the client cannot forge a sale record. Replaces the sellToBidder Cloud
 * Function, which is Blaze-only and not deployed.
 */
export async function sellToBidder(listingId: string, bidId?: string): Promise<void> {
    if (!db) {
        throw new Error('Selling is unavailable right now. Please try again later.');
    }
    // Capture db in a const: the module-level import's narrowing does not
    // survive into the transaction callback (a closure).
    const firestore = db;
    const currentUser = auth?.currentUser;
    if (!currentUser) {
        throw new Error('You must be logged in to sell.');
    }

    // Resolve which bid to sell to. When the seller did not pick one, the
    // top bid is resolved OUTSIDE the transaction: the Web SDK's
    // Transaction.get only reads documents by reference, it cannot run a
    // query. The transaction below re-reads the resolved bid doc and
    // verifies it is still the top bid (its amount + bidder match the
    // listing's currentBid/currentBidderId), so a higher bid landing in
    // between aborts the sale instead of selling to a stale top bid.
    let targetBidId = bidId;
    let requireTopBid = false;
    if (!targetBidId) {
        const bids = await getBidsForListing(listingId, true);
        if (bids.length === 0) {
            throw new Error('There are no bids on this listing yet.');
        }
        targetBidId = bids[0].id;
        requireTopBid = true;
    }
    const bidIdToSell = targetBidId;
    const mustBeTopBid = requireTopBid;

    const listingRef = doc(firestore, 'listings', listingId);
    try {
        await withTimeout(
            runTransaction(firestore, async (transaction) => {
                const listingSnap = await transaction.get(listingRef);
                if (!listingSnap.exists()) {
                    throw new Error('This listing no longer exists.');
                }
                const listing = listingSnap.data();
                if (listing.sellerId !== currentUser.uid) {
                    throw new Error('Only the seller can sell this listing.');
                }
                if (listing.status !== 'active') {
                    throw new Error('This listing is not active.');
                }
                const available = typeof listing.available === 'number' ? listing.available : 1;
                if (available < 1) {
                    throw new Error('This listing is sold out.');
                }

                const bidSnap = await transaction.get(doc(firestore, 'bids', bidIdToSell));
                if (!bidSnap.exists()) {
                    throw new Error('That bid no longer exists.');
                }
                const bidData = bidSnap.data();
                if (bidData.listingId !== listingId) {
                    throw new Error('That bid is for a different listing.');
                }
                if (typeof bidData.amount !== 'number' || bidData.amount <= 0) {
                    throw new Error('That bid has no valid amount.');
                }
                if (bidData.bidderId === currentUser.uid) {
                    throw new Error('You cannot sell to yourself.');
                }
                if (mustBeTopBid) {
                    const currentBid = typeof listing.currentBid === 'number' ? listing.currentBid : 0;
                    if (bidData.amount !== currentBid || bidData.bidderId !== listing.currentBidderId) {
                        throw new Error('A higher bid has arrived. Please refresh and try again.');
                    }
                }

                // Fix 1 (sale replay): a bid may sell exactly one unit.
                // The transaction re-reads the listing, so a second sale
                // with the same bid id sees it already consumed and fails.
                const consumedSaleIds = Array.isArray(listing.consumedSaleIds)
                    ? [...(listing.consumedSaleIds as string[])]
                    : [];
                if (consumedSaleIds.includes(bidIdToSell)) {
                    throw new Error('This bid has already been used for a sale.');
                }
                const buyers = Array.isArray(listing.buyers) ? [...(listing.buyers as string[])] : [];
                const newAvailable = available - 1;
                transaction.update(listingRef, {
                    status: newAvailable === 0 ? 'sold' : 'active',
                    soldToId: bidData.bidderId as string,
                    soldToName: (bidData.bidderName as string) ?? '',
                    soldPrice: bidData.amount as number,
                    available: newAvailable,
                    buyers: [...buyers, bidData.bidderId as string],
                    saleBidId: bidIdToSell,
                    saleOfferId: '',
                    saleLinkId: '',
                    consumedSaleIds: [...consumedSaleIds, bidIdToSell],
                    updatedAt: serverTimestamp(),
                });
            }),
            15000
        );
    } catch (err) {
        throw err instanceof Error ? err : new Error('Failed to mark listing as sold');
    }
}
