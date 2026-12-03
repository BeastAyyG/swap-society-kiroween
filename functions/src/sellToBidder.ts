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

interface SellToBidderPayload {
  listingId: string;
  bidId?: string;
}

/**
 * F4: server-side "sell to the highest bidder". The seller confirms a sale on
 * one of their auction listings; the sale bookkeeping (soldToId / soldToName /
 * soldPrice) is derived from the ACTUAL top bid stored in /bids by the placeBid
 * Cloud Function — never from client-supplied values — and written atomically.
 * Clients can no longer write these fields (frozen in firestore.rules).
 */
export const sellToBidder = onCall(
  { region: 'asia-south1' },
  async (request: CallableRequest<SellToBidderPayload>) => {
    const auth = request.auth;
    if (!auth) {
      throw new HttpsError('unauthenticated', 'Please log in.');
    }
    if (auth.token.eduIn !== true) {
      throw new HttpsError('permission-denied', 'Only Campus accounts may sell.');
    }

    const data = (
      request.data && typeof request.data === 'object' ? request.data : {}
    ) as Partial<SellToBidderPayload>;
    const { listingId } = data;
    if (
      typeof listingId !== 'string' ||
      listingId.trim().length === 0 ||
      listingId.trim() !== listingId ||
      listingId.includes('/')
    ) {
      throw new HttpsError('invalid-argument', 'Valid listingId is required.');
    }

    const listingRef = db.collection('listings').doc(listingId);
    const sellerId = auth.uid;

    return db.runTransaction(async (tx) => {
      const listingSnap = await tx.get(listingRef);
      if (!listingSnap.exists) {
        throw new HttpsError('not-found', 'Listing not found.');
      }
      const l = listingSnap.data() ?? {};

      if (l.sellerId !== sellerId) {
        throw new HttpsError('permission-denied', 'You can only sell your own listings.');
      }
      if (l.status !== 'active') {
        throw new HttpsError('failed-precondition', 'This listing is no longer active.');
      }

      // Resolve the top bid server-side. If the caller passed a specific bid,
      // use that one; otherwise take the highest bid on the listing.
      let topBid: FirebaseFirestore.DocumentData | null = null;
      let topBidId = '';
      if (typeof data.bidId === 'string' && data.bidId.trim().length > 0 && !data.bidId.includes('/')) {
        const bidSnap = await tx.get(db.collection('bids').doc(data.bidId.trim()));
        if (!bidSnap.exists) {
          throw new HttpsError('not-found', 'Specified bid not found.');
        }
        const b = bidSnap.data() ?? {};
        if (b.listingId !== listingId) {
          throw new HttpsError('failed-precondition', 'Bid does not belong to this listing.');
        }
        topBid = b;
        topBidId = bidSnap.id;
      } else {
        const bids = await tx.get(
          db
            .collection('bids')
            .where('listingId', '==', listingId)
            .orderBy('amount', 'desc')
            .limit(1)
        );
        if (bids.empty) {
          throw new HttpsError('failed-precondition', 'No bids exist on this listing yet.');
        }
        topBid = bids.docs[0].data();
        topBidId = bids.docs[0].id;
      }

      const buyerId = typeof topBid.bidderId === 'string' ? topBid.bidderId : '';
      const buyerName = typeof topBid.bidderName === 'string'
        ? topBid.bidderName.slice(0, 100)
        : 'Buyer';
      const soldPrice = typeof topBid.amount === 'number' && Number.isFinite(topBid.amount) && topBid.amount > 0
        ? topBid.amount
        : Number.NaN;
      if (!buyerId || Number.isNaN(soldPrice)) {
        throw new HttpsError('failed-precondition', 'Top bid is missing a valid buyer identity or amount.');
      }

      // INVENTORY: one auction listing can carry several units. Selling to the
      // top bidder takes ONE unit; the auction only closes on the last one.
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

      tx.update(listingRef, {
        status: remaining > 0 ? 'active' : 'sold',
        available: remaining,
        buyers: nextBuyers,
        soldToId: buyerId,
        soldToName: buyerName,
        soldPrice,
        updatedAt: FieldValue.serverTimestamp(),
      });

      return { listingId, bidId: topBidId, soldToId: buyerId, soldPrice, available: remaining };
    });
  }
);
