import { initializeApp, getApps } from 'firebase-admin/app';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import {
  onCall,
  HttpsError,
  type CallableRequest,
} from 'firebase-functions/v2/https';

if (!getApps().length) {
  initializeApp();
}

const db = getFirestore();

interface PlaceBidPayload {
  listingId: string;
  amount: number; // positive whole-rupee INR integer
  bidderName?: string;
  bidderAvatar?: string;
}

function parseTimeMs(value: unknown): number | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  if (
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: unknown }).toMillis === 'function'
  ) {
    const ms = (value as { toMillis: () => unknown }).toMillis();
    return typeof ms === 'number' && Number.isFinite(ms) ? ms : Number.NaN;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : Number.NaN;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return Number.NaN;
    }
    const ms = Date.parse(trimmed);
    return Number.isFinite(ms) ? ms : Number.NaN;
  }
  return Number.NaN;
}

function sanitizeBidderName(
  userDocName: unknown,
  payloadName: unknown,
  tokenName: unknown
): string {
  for (const candidate of [userDocName, payloadName, tokenName]) {
    if (typeof candidate === 'string') {
      const trimmed = candidate.trim();
      if (trimmed.length > 0) {
        return trimmed.slice(0, 100);
      }
    }
  }
  return 'User';
}

function sanitizeBidderAvatar(
  userDocAvatar: unknown,
  payloadAvatar: unknown,
  tokenPicture: unknown
): string {
  for (const candidate of [userDocAvatar, payloadAvatar, tokenPicture]) {
    if (typeof candidate === 'string') {
      const trimmed = candidate.trim();
      if (trimmed.length > 0) {
        return trimmed.slice(0, 2048);
      }
    }
  }
  return '';
}

export const placeBid = onCall(
  {
    region: 'asia-south1',
    // F6: App Check enforcement is OPT-IN. The web app must call
    // initializeAppCheck first (src/lib/firebase.ts, gated on
    // NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY). Flip APP_CHECK_ENFORCED=true in
    // the function's env config only after App Check is live in the client —
    // see docs/SECURITY-REMEDIATION.md ("App Check rollout").
    enforceAppCheck:
      process.env.APP_CHECK_ENFORCED === 'true' &&
      process.env.FUNCTIONS_EMULATOR !== 'true',
  },
  async (request: CallableRequest<PlaceBidPayload>) => {
    const auth = request.auth;
    if (!auth) {
      throw new HttpsError('unauthenticated', 'Please log in.');
    }
    if (auth.token.eduIn !== true) {
      throw new HttpsError('permission-denied', 'Only Campus accounts may bid.');
    }

    const data = (
      request.data && typeof request.data === 'object' ? request.data : {}
    ) as Partial<PlaceBidPayload>;
    const { listingId, amount } = data;
    const bidderId = auth.uid;

    if (
      typeof listingId !== 'string' ||
      listingId.trim().length === 0 ||
      listingId.trim() !== listingId ||
      listingId.includes('/')
    ) {
      throw new HttpsError('invalid-argument', 'Valid listingId is required.');
    }
    if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0) {
      throw new HttpsError(
        'invalid-argument',
        'amount must be a positive whole-rupee integer.'
      );
    }

    const listingRef = db.collection('listings').doc(listingId);
    const userRef = db.collection('users').doc(bidderId);
    const bidRef = db.collection('bids').doc();

    return db.runTransaction(async (tx) => {
      const [listingSnap, userSnap] = await Promise.all([
        tx.get(listingRef),
        tx.get(userRef),
      ]);

      if (!listingSnap.exists) {
        throw new HttpsError('not-found', 'Listing not found.');
      }
      const l = listingSnap.data() ?? {};

      if (l.isAuction !== true) {
        throw new HttpsError('failed-precondition', 'This listing is not an auction.');
      }
      if (l.sellerId === bidderId) {
        throw new HttpsError(
          'failed-precondition',
          'You cannot bid on your own listing.'
        );
      }
      if (l.status !== 'active') {
        throw new HttpsError('failed-precondition', 'This auction is not active.');
      }

      const startMs = parseTimeMs(l.auctionStartTime);
      const endMs = parseTimeMs(l.auctionEndTime);
      if (
        (startMs !== null && Number.isNaN(startMs)) ||
        (endMs !== null && Number.isNaN(endMs)) ||
        (startMs !== null && endMs !== null && endMs <= startMs)
      ) {
        throw new HttpsError('failed-precondition', 'Invalid auction schedule.');
      }

      const now = Timestamp.now().toMillis();
      if (startMs !== null && now < startMs) {
        throw new HttpsError('failed-precondition', 'Auction has not started yet.');
      }
      if (endMs !== null && now > endMs) {
        throw new HttpsError('failed-precondition', 'Auction has already ended.');
      }

      const currentBid =
        typeof l.currentBid === 'number' && Number.isFinite(l.currentBid)
          ? l.currentBid
          : 0;
      const startingBid =
        typeof l.startingBid === 'number' && Number.isFinite(l.startingBid)
          ? l.startingBid
          : 0;
      const floor = Math.max(currentBid, startingBid);
      if (amount <= floor) {
        throw new HttpsError(
          'failed-precondition',
          `Bid must be higher than the current highest bid (${floor}).`
        );
      }

      const userData = userSnap.exists ? userSnap.data() : undefined;
      const bidderName = sanitizeBidderName(
        userData?.name,
        data.bidderName,
        auth.token.name
      );
      const bidderAvatar = sanitizeBidderAvatar(
        userData?.avatar,
        data.bidderAvatar,
        auth.token.picture
      );

      const prevBidCount =
        typeof l.bidCount === 'number' &&
        Number.isFinite(l.bidCount) &&
        l.bidCount >= 0
          ? Math.trunc(l.bidCount)
          : 0;

      tx.set(bidRef, {
        listingId,
        // Denormalized server-side so the scoped /bids read rule can allow
        // seller list-queries without a per-document get() on /listings.
        sellerId: typeof l.sellerId === 'string' ? l.sellerId : '',
        listingTitle: typeof l.title === 'string' ? l.title : '',
        bidderId,
        bidderName,
        bidderAvatar,
        amount,
        createdAt: FieldValue.serverTimestamp(),
      });

      tx.update(listingRef, {
        currentBid: amount,
        currentBidderId: bidderId,
        currentBidderName: bidderName,
        bidCount: prevBidCount + 1,
        updatedAt: FieldValue.serverTimestamp(),
      });

      return { bidId: bidRef.id, amount };
    });
  }
);
