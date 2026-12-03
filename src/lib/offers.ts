'use client';

import {
    collection,
    doc,
    setDoc,
    getDoc,
    getDocs,
    updateDoc,
    query,
    where,
    orderBy,
    runTransaction,
    serverTimestamp,
    Timestamp,
} from 'firebase/firestore';
import { db, auth } from '@/lib/firebase';
import { stripUndefined } from '@/lib/utils';
import type { Offer, OfferStatus } from '@/types';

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

function docToOffer(id: string, data: Record<string, unknown>): Offer {
    return {
        id,
        listingId: (data.listingId as string) ?? '',
        listingTitle: (data.listingTitle as string) ?? '',
        listingImage: data.listingImage as string | undefined,
        buyerId: (data.buyerId as string) ?? '',
        buyerName: (data.buyerName as string) ?? '',
        buyerAvatar: (data.buyerAvatar as string) ?? '',
        sellerId: (data.sellerId as string) ?? '',
        sellerName: (data.sellerName as string) ?? '',
        offerPrice: (data.offerPrice as number) ?? 0,
        message: (data.message as string) ?? '',
        isRental: (data.isRental as boolean) ?? false,
        rentalStartDate: data.rentalStartDate as string | undefined,
        rentalEndDate: data.rentalEndDate as string | undefined,
        rentalDays: data.rentalDays as number | undefined,
        status: (data.status as OfferStatus) ?? 'pending',
        createdAt: firestoreTimestampToString(data.createdAt),
        updatedAt: firestoreTimestampToString(data.updatedAt),
    };
}

// ── Create ─────────────────────────────────────────────

export interface CreateOfferData {
    listingId: string;
    listingTitle: string;
    listingImage?: string;
    buyerId: string;
    buyerName: string;
    buyerAvatar: string;
    sellerId: string;
    sellerName: string;
    offerPrice: number;
    message: string;
    isRental: boolean;
    rentalStartDate?: string;
    rentalEndDate?: string;
    rentalDays?: number;
}

const LOCAL_OFFERS_KEY = 'swapsociety_user_offers';

function getLocalOffers(): Offer[] {
    if (typeof window === 'undefined') return [];
    try {
        const stored = localStorage.getItem(LOCAL_OFFERS_KEY);
        return stored ? JSON.parse(stored) : [];
    } catch {
        return [];
    }
}

function saveLocalOffers(offers: Offer[]) {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(LOCAL_OFFERS_KEY, JSON.stringify(offers));
    } catch (e) {
        console.error('Error saving offers locally:', e);
    }
}

export async function createOffer(data: CreateOfferData): Promise<string> {
    // ── Auth gate (H-01): require logged-in user, derive buyerId ──────
    const currentUser = auth?.currentUser;
    if (!currentUser) {
        throw new Error('You must be logged in to make an offer.');
    }
    if (!db) {
        throw new Error('Offers are unavailable right now. Please try again later.');
    }
    // Enforce buyerId matches the actual authenticated user
    if (data.buyerId !== currentUser.uid) {
        throw new Error('Offer identity mismatch.');
    }
    // Self-offer guard
    if (data.sellerId === currentUser.uid) {
        throw new Error('You cannot make an offer on your own listing.');
    }

    const newId = `offer_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date().toISOString();

    const newOffer: Offer = {
        ...data,
        buyerId: currentUser.uid,
        id: newId,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
    };

    try {
        const cleanData = stripUndefined(data as unknown as Record<string, unknown>);
        await withTimeout(
            setDoc(doc(db, 'offers', newId), {
                ...cleanData,
                buyerId: currentUser.uid,
                id: newId,
                status: 'pending',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
            })
        );
    } catch (err) {
        // Throw so the caller knows the Firestore write failed
        throw new Error(`Failed to submit offer: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }

    // Cache locally only after Firestore write succeeds
    const local = getLocalOffers();
    saveLocalOffers([newOffer, ...local]);

    return newId;
}

// ── Read: Offers on a specific listing ─────────────────

export async function getOffersForListing(
    listingId: string,
    viewerRole: 'seller' | 'buyer' = 'buyer'
): Promise<Offer[]> {
    const local = getLocalOffers().filter((o) => o.listingId === listingId);

    if (!db) return local;

    const currentUser = auth?.currentUser;
    if (!currentUser) return [];

    try {
        const roleField = viewerRole === 'seller' ? 'sellerId' : 'buyerId';
        const q = query(
            collection(db, 'offers'),
            where('listingId', '==', listingId),
            where(roleField, '==', currentUser.uid)
        );
        const snapshot = await withTimeout(getDocs(q));
        return snapshot.docs
            .map((d) => docToOffer(d.id, d.data() as Record<string, unknown>))
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch (err) {
        console.error('getOffersForListing error:', err);
        return [];
    }
}

// ── Read: Offers received by a seller ──────────────────

export async function getOffersForSeller(sellerId: string): Promise<Offer[]> {
    const local = getLocalOffers().filter(
        (o) => o.sellerId === sellerId
    );

    if (!db) return local;

    try {
        const q = query(
            collection(db, 'offers'),
            where('sellerId', '==', sellerId),
            orderBy('createdAt', 'desc')
        );
        const snapshot = await withTimeout(getDocs(q));
        const remote = snapshot.docs.map((d) =>
            docToOffer(d.id, d.data() as Record<string, unknown>)
        );
        const combined = new Map<string, Offer>();
        local.forEach((o) => combined.set(o.id, o));
        remote.forEach((o) => combined.set(o.id, o));
        return Array.from(combined.values());
    } catch (err) {
        console.error('getOffersForSeller error:', err);
        return local;
    }
}

// ── Read: Offers sent by a buyer ───────────────────────

export async function getOffersByUser(userId: string): Promise<Offer[]> {
    const local = getLocalOffers().filter((o) => o.buyerId === userId);

    if (!db) return local;

    try {
        const q = query(
            collection(db, 'offers'),
            where('buyerId', '==', userId),
            orderBy('createdAt', 'desc')
        );
        const snapshot = await withTimeout(getDocs(q));
        const remote = snapshot.docs.map((d) =>
            docToOffer(d.id, d.data() as Record<string, unknown>)
        );
        const combined = new Map<string, Offer>();
        local.forEach((o) => combined.set(o.id, o));
        remote.forEach((o) => combined.set(o.id, o));
        return Array.from(combined.values());
    } catch (err) {
        console.error('getOffersByUser error:', err);
        return local;
    }
}

// ── Update Status ──────────────────────────────────────

export async function updateOfferStatus(
    offerId: string,
    status: OfferStatus,
): Promise<void> {
    // Fix 12: 'accepted' may only be set by acceptOffer, which records
    // the sale on the listing in the same transaction. A direct status
    // write to 'accepted' would show the buyer a done deal with no sale
    // and burn the offer (acceptOffer requires pending). The rules cannot
    // tell a transactional accept from a direct write on Spark, so this
    // client-side refusal is the mitigation; an 'accepted' offer whose
    // listing does not record saleOfferId == offerId is suspect.
    if (status === 'accepted') {
        throw new Error('Use acceptOffer to accept an offer: it records the sale on the listing.');
    }
    // ── Auth + participant guard (H-01, M-05) ──────────────────
    const currentUser = auth?.currentUser;
    if (!currentUser) {
        throw new Error('You must be logged in to update an offer.');
    }
    if (!db) {
        throw new Error('Offers are unavailable right now. Please try again later.');
    }

    // Live participant validation against the server copy (T1-F14-05): the
    // local cache may be stale or absent — the rules enforce this too, but a
    // clear client error beats a raw PERMISSION_DENIED.
    const offerRef = doc(db, 'offers', offerId);
    const snap = await getDoc(offerRef);
    if (!snap.exists()) {
        throw new Error('This offer no longer exists.');
    }
    const remote = snap.data();
    if (remote.buyerId !== currentUser.uid && remote.sellerId !== currentUser.uid) {
        throw new Error('You are not a participant in this offer.');
    }

    try {
        await updateDoc(offerRef, {
            status,
            updatedAt: serverTimestamp(),
        });
    } catch (err) {
        throw new Error(`Failed to update offer: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }

    const local = getLocalOffers();
    const updated = local.map((o) =>
        o.id === offerId ? { ...o, status, updatedAt: new Date().toISOString() } : o
    );
    saveLocalOffers(updated);
}

// ── Accept (transactional, Spark-only) ────────────────────

/**
 * Spark-only: acceptance is a CLIENT TRANSACTION. It flips the offer to
 * accepted and records the sale on the listing (soldTo/soldPrice, stock
 * down by one, buyer appended) atomically. The Firestore rules validate
 * the sale against the real offer doc — soldTo/soldPrice must match the
 * offer's buyerId/offerPrice — so the client cannot forge a sale record.
 * Replaces the acceptOffer Cloud Function, which is Blaze-only and not
 * deployed.
 */
export async function acceptOffer(offerId: string): Promise<void> {
    const currentUser = auth?.currentUser;
    if (!currentUser) {
        throw new Error('You must be logged in to accept an offer.');
    }
    if (!db) {
        throw new Error('Accepting offers is unavailable right now. Please try again later.');
    }
    // Capture db in a const: the module-level import's narrowing does not
    // survive into the transaction callback (a closure).
    const firestore = db;

    const offerRef = doc(firestore, 'offers', offerId);
    try {
        await withTimeout(
            runTransaction(firestore, async (transaction) => {
                const offerSnap = await transaction.get(offerRef);
                if (!offerSnap.exists()) {
                    throw new Error('This offer no longer exists.');
                }
                const offer = offerSnap.data();
                if (offer.status !== 'pending') {
                    throw new Error('This offer is no longer pending.');
                }
                if (offer.sellerId !== currentUser.uid) {
                    throw new Error('Only the seller can accept this offer.');
                }
                const listingRef = doc(firestore, 'listings', offer.listingId as string);
                const listingSnap = await transaction.get(listingRef);
                if (!listingSnap.exists()) {
                    throw new Error('The listing for this offer no longer exists.');
                }
                const listing = listingSnap.data();
                if (listing.sellerId !== currentUser.uid) {
                    throw new Error('Only the seller can accept this offer.');
                }
                if (listing.status !== 'active') {
                    throw new Error('This listing is not active.');
                }
                const available = typeof listing.available === 'number' ? listing.available : 1;
                if (available < 1) {
                    throw new Error('This listing is sold out.');
                }

                const isRental = offer.isRental === true;
                // Fix 1 (sale replay): an offer may sell exactly one unit.
                const consumedSaleIds = Array.isArray(listing.consumedSaleIds)
                    ? [...(listing.consumedSaleIds as string[])]
                    : [];
                if (consumedSaleIds.includes(offerId)) {
                    throw new Error('This offer has already been used for a sale.');
                }
                const buyers = Array.isArray(listing.buyers) ? [...(listing.buyers as string[])] : [];
                const newAvailable = available - 1;
                const terminalStatus = isRental ? 'rented' : 'sold';

                transaction.update(offerRef, {
                    status: 'accepted',
                    updatedAt: serverTimestamp(),
                });
                transaction.update(listingRef, {
                    status: newAvailable === 0 ? terminalStatus : 'active',
                    soldToId: offer.buyerId as string,
                    soldToName: (offer.buyerName as string) ?? '',
                    soldPrice: offer.offerPrice as number,
                    available: newAvailable,
                    buyers: [...buyers, offer.buyerId as string],
                    saleOfferId: offerId,
                    saleBidId: '',
                    saleLinkId: '',
                    consumedSaleIds: [...consumedSaleIds, offerId],
                    updatedAt: serverTimestamp(),
                });
            }),
            15000
        );
    } catch (err) {
        throw err instanceof Error ? err : new Error('Failed to accept offer');
    }

    const local = getLocalOffers();
    const updated = local.map((o) =>
        o.id === offerId ? { ...o, status: 'accepted' as OfferStatus, updatedAt: new Date().toISOString() } : o
    );
    saveLocalOffers(updated);
}
