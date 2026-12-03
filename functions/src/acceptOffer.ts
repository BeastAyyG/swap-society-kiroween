import { initializeApp, getApps } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import {
  onCall,
  HttpsError,
  type CallableRequest,
} from 'firebase-functions/v2/https';

if (!getApps().length) {
  initializeApp();
}

const db = getFirestore();

interface AcceptOfferPayload {
  offerId: string;
}

/**
 * F1/F4: server-side offer acceptance. The seller accepts a pending offer and
 * the sale bookkeeping (soldToId / soldToName / soldPrice) is recorded
 * atomically by the server — clients can no longer write those fields (see the
 * frozen bookkeeping fields in firestore.rules). Re-resolves the offer and the
 * listing inside a transaction so a stale client view cannot accept an offer
 * that was retargeted, declined, withdrawn, or attached to a listing that is
 * no longer active / no longer owned by the caller.
 */
export const acceptOffer = onCall(
  { region: 'asia-south1' },
  async (request: CallableRequest<AcceptOfferPayload>) => {
    const auth = request.auth;
    if (!auth) {
      throw new HttpsError('unauthenticated', 'Please log in.');
    }
    if (auth.token.eduIn !== true) {
      throw new HttpsError('permission-denied', 'Only Campus accounts may accept offers.');
    }

    const data = (
      request.data && typeof request.data === 'object' ? request.data : {}
    ) as Partial<AcceptOfferPayload>;
    const { offerId } = data;
    if (typeof offerId !== 'string' || offerId.trim().length === 0 || offerId.includes('/')) {
      throw new HttpsError('invalid-argument', 'Valid offerId is required.');
    }

    const offerRef = db.collection('offers').doc(offerId);
    const sellerId = auth.uid;

    return db.runTransaction(async (tx) => {
      const offerSnap = await tx.get(offerRef);
      if (!offerSnap.exists) {
        throw new HttpsError('not-found', 'Offer not found.');
      }
      const o = offerSnap.data() ?? {};

      // Only the seller of the offer may accept it.
      if (o.sellerId !== sellerId) {
        throw new HttpsError('permission-denied', 'Only the listing seller can accept this offer.');
      }
      if (o.status !== 'pending') {
        throw new HttpsError('failed-precondition', 'This offer is no longer pending.');
      }

      const listingId = typeof o.listingId === 'string' ? o.listingId : '';
      const offerPrice = typeof o.offerPrice === 'number' && Number.isFinite(o.offerPrice) && o.offerPrice > 0
        ? o.offerPrice
        : Number.NaN;
      if (!listingId || Number.isNaN(offerPrice)) {
        throw new HttpsError('failed-precondition', 'Offer is missing a valid listing binding or price.');
      }

      // Re-resolve the listing: F1 anti-retarget check happens HERE, at accept
      // time, against the live listing document.
      const listingRef = db.collection('listings').doc(listingId);
      const listingSnap = await tx.get(listingRef);
      if (!listingSnap.exists) {
        throw new HttpsError('not-found', 'Listing for this offer no longer exists.');
      }
      const l = listingSnap.data() ?? {};
      if (l.sellerId !== sellerId) {
        throw new HttpsError('permission-denied', 'You no longer own the listing for this offer.');
      }
      if (l.status !== 'active') {
        throw new HttpsError('failed-precondition', 'This listing is no longer active.');
      }

      const buyerId = typeof o.buyerId === 'string' ? o.buyerId : '';
      const buyerName = typeof o.buyerName === 'string' ? o.buyerName.slice(0, 100) : 'Buyer';
      if (!buyerId) {
        throw new HttpsError('failed-precondition', 'Offer is missing a buyer identity.');
      }

      const isRental = o.isRental === true;

      // INVENTORY: one listing can carry many units. Each accepted offer takes
      // ONE unit; the listing only closes when the last unit is gone. `available`
      // and `buyers` are server-owned (frozen in firestore.rules), so this is the
      // only place stock can move.
      const available =
        typeof l.available === 'number' && Number.isFinite(l.available)
          ? Math.trunc(l.available)
          : typeof l.quantity === 'number' && Number.isFinite(l.quantity)
            ? Math.trunc(l.quantity)
            : 1;
      if (available < 1) {
        throw new HttpsError('failed-precondition', 'This listing has no units left.');
      }
      const remaining = available - 1;
      const buyers = Array.isArray(l.buyers) ? (l.buyers as unknown[]).filter((b) => typeof b === 'string') : [];
      const nextBuyers = buyers.includes(buyerId) ? buyers : [...buyers, buyerId].slice(-500);
      const nextStatus = remaining > 0 ? 'active' : isRental ? 'rented' : 'sold';

      tx.update(offerRef, {
        status: 'accepted',
        updatedAt: FieldValue.serverTimestamp(),
      });

      tx.update(listingRef, {
        status: nextStatus,
        available: remaining,
        buyers: nextBuyers,
        soldToId: buyerId,
        soldToName: buyerName,
        soldPrice: offerPrice,
        updatedAt: FieldValue.serverTimestamp(),
      });

      return { offerId, listingId, status: nextStatus, soldPrice: offerPrice, available: remaining };
    });
  }
);
