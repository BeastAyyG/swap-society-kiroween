import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { doc, setDoc, getDoc, getDocs, collection, query, where } from 'firebase/firestore';
import { Timestamp } from 'firebase-admin/firestore';
import {
    assertEmulatorsReachable,
    getAdminDb,
    resetEmulators,
    signUpClientUser,
    createClientActor,
    placeBidTx,
    seedBiddingEnabled,
    setUserEmailVerified,
} from '../helpers/emulator';
import { makeAuctionListingDoc, makeListingDoc, uniqueId } from '../helpers/fixtures';

const PASS = 'Campus#2026!';

// Spark-only: bidding is a client Firestore transaction (placeBidTx in the
// test helpers mirrors src/lib/bids.ts placeBid). There is no placeBid
// Cloud Function, so there are no `functions/*` error codes — a rules
// denial surfaces as code 'permission-denied', and a validation failure
// as the plain Error message the app shows. The edu.in gate is the token
// email + email_verified (no `eduIn` claim); test users are verified via
// the Admin SDK by signUpClientUser unless { verifyEmail: false }.
describe('E2E-F2: placeBid Transaction (Spark-only) & /bids Rules (Emulator)', () => {
    beforeAll(async () => {
        await assertEmulatorsReachable();
    });

    // Fix 3: bids need /config/bidding enabled == true (seeded via admin).
    beforeEach(async () => {
        await seedBiddingEnabled();
    });

    afterEach(async () => {
        await resetEmulators();
    });

    // Tier 1: Feature Coverage
    it('T1-F2-01: valid first bid above startingBid creates /bids doc and updates listing atomically', async () => {
        const sellerId = uniqueId('seller');
        const listingId = uniqueId('auc');
        await getAdminDb()
            .collection('listings')
            .doc(listingId)
            .set(makeAuctionListingDoc(sellerId, { startingBid: 500, bidCount: 0 }));

        const { actor: buyer, credential } = await signUpClientUser(
            `buyer.${uniqueId('b')}@college.edu.in`,
            PASS,
            'Buyer One'
        );
        await credential.user.getIdToken(true);

        const res = await placeBidTx(buyer, {
            listingId,
            amount: 501,
            bidderName: 'Buyer One',
        });

        expect(res.amount).toBe(501);
        expect(typeof res.bidId).toBe('string');
        expect(res.bidId.length).toBeGreaterThan(0);

        const bidSnap = await getAdminDb().collection('bids').doc(res.bidId).get();
        expect(bidSnap.exists).toBe(true);
        expect(bidSnap.data()?.listingId).toBe(listingId);
        expect(bidSnap.data()?.bidderId).toBe(credential.user.uid);
        expect(bidSnap.data()?.amount).toBe(501);

        const listingSnap = await getAdminDb().collection('listings').doc(listingId).get();
        expect(listingSnap.data()?.currentBid).toBe(501);
        expect(listingSnap.data()?.currentBidderId).toBe(credential.user.uid);
        expect(listingSnap.data()?.bidCount).toBe(1);
    });

    it('T1-F2-02: valid outbid above currentBid succeeds and increments bidCount', async () => {
        const sellerId = uniqueId('seller');
        const listingId = uniqueId('auc');
        await getAdminDb()
            .collection('listings')
            .doc(listingId)
            .set(makeAuctionListingDoc(sellerId, { startingBid: 500, currentBid: 600, bidCount: 1 }));

        const { actor: buyer2, credential: cred2 } = await signUpClientUser(
            `buyer2.${uniqueId('b')}@college.edu.in`,
            PASS,
            'Buyer Two'
        );
        await cred2.user.getIdToken(true);

        const res = await placeBidTx(buyer2, { listingId, amount: 750 });

        expect(res.amount).toBe(750);

        const listingSnap = await getAdminDb().collection('listings').doc(listingId).get();
        expect(listingSnap.data()?.currentBid).toBe(750);
        expect(listingSnap.data()?.currentBidderId).toBe(cred2.user.uid);
        expect(listingSnap.data()?.bidCount).toBe(2);

        // F2: bid reads are identity-scoped — the buyer pins their own bidderId.
        const bidsSnap = await getDocs(
            query(
                collection(buyer2.db, 'bids'),
                where('listingId', '==', listingId),
                where('bidderId', '==', cred2.user.uid)
            )
        );
        expect(bidsSnap.size).toBe(1);
    });

    it('T1-F2-03: unauthenticated bid is rejected (no signed-in user) and writes nothing', async () => {
        const sellerId = uniqueId('seller');
        const listingId = uniqueId('auc');
        await getAdminDb().collection('listings').doc(listingId).set(makeAuctionListingDoc(sellerId));

        const anonActor = createClientActor('unauth');
        await expect(placeBidTx(anonActor, { listingId, amount: 600 })).rejects.toThrow(
            /must be logged in/
        );

        const bidsSnap = await getAdminDb().collection('bids').where('listingId', '==', listingId).get();
        expect(bidsSnap.size).toBe(0);
        const listingSnap = await getAdminDb().collection('listings').doc(listingId).get();
        expect(listingSnap.data()?.currentBid).toBeUndefined();
    });

    it('T1-F2-04: authenticated but UNVERIFIED campus user is rejected by the rules (permission-denied)', async () => {
        const sellerId = uniqueId('seller');
        const listingId = uniqueId('auc');
        await getAdminDb()
            .collection('listings')
            .doc(listingId)
            .set(makeAuctionListingDoc(sellerId, { startingBid: 500 }));

        // Unverified: the campus email is right, but email_verified is false,
        // so isEduIn() in the rules fails and the transaction is denied.
        const { actor: buyer, credential } = await signUpClientUser(
            `noverify.${uniqueId('b')}@college.edu.in`,
            PASS,
            undefined,
            { verifyEmail: false }
        );
        await credential.user.getIdToken(true);

        await expect(placeBidTx(buyer, { listingId, amount: 600 })).rejects.toMatchObject({
            code: 'permission-denied',
        });

        // After verifying the same mailbox, the same bid succeeds.
        await setUserEmailVerified(credential.user.uid, true);
        await credential.user.getIdToken(true);
        const res = await placeBidTx(buyer, { listingId, amount: 600 });
        expect(res.amount).toBe(600);

        const listingSnap = await getAdminDb().collection('listings').doc(listingId).get();
        expect(listingSnap.data()?.currentBid).toBe(600);
    });

    it('T1-F2-05: direct client write to /bids/{id} is denied with permission-denied', async () => {
        const { actor: buyer, credential } = await signUpClientUser(
            `direct.${uniqueId('b')}@college.edu.in`,
            PASS
        );
        await credential.user.getIdToken(true);

        const bidId = uniqueId('bid');
        await expect(
            setDoc(doc(buyer.db, 'bids', bidId), {
                listingId: uniqueId('auc'),
                bidderId: credential.user.uid,
                amount: 999,
                createdAt: new Date().toISOString(),
            })
        ).rejects.toMatchObject({ code: 'permission-denied' });

        // Fix 16: the existence carve-out is gone, so reading a bid
        // that was never created is denied, not an empty snapshot.
        await expect(getDoc(doc(buyer.db, 'bids', bidId))).rejects.toMatchObject({
            code: 'permission-denied',
        });
    });

    // Tier 2: Boundary & Corner Cases
    it('T2-F2-01: invalid amount values (0, -1, 0.5, NaN) are rejected with a clear message', async () => {
        const sellerId = uniqueId('seller');
        const listingId = uniqueId('auc');
        await getAdminDb().collection('listings').doc(listingId).set(makeAuctionListingDoc(sellerId));

        const { actor: buyer, credential } = await signUpClientUser(
            `badamt.${uniqueId('b')}@college.edu.in`,
            PASS
        );
        await credential.user.getIdToken(true);

        for (const badAmount of [0, -1, Number.NaN]) {
            await expect(placeBidTx(buyer, { listingId, amount: badAmount })).rejects.toThrow(
                /greater than zero/
            );
        }
        await expect(placeBidTx(buyer, { listingId, amount: 0.5 })).rejects.toThrow(
            /whole number/
        );

        const listingSnap = await getAdminDb().collection('listings').doc(listingId).get();
        expect(listingSnap.data()?.currentBid).toBeUndefined();
    });

    it('T2-F2-02: floor boundary rejects amount === floor (both startingBid-only and currentBid) and floor - 1, accepts floor + 1', async () => {
        const sellerId = uniqueId('seller');
        const currentListingId = uniqueId('auc_cur');
        const startingOnlyListingId = uniqueId('auc_start');
        await getAdminDb()
            .collection('listings')
            .doc(currentListingId)
            .set(makeAuctionListingDoc(sellerId, { startingBid: 500, currentBid: 600, bidCount: 1 }));
        await getAdminDb()
            .collection('listings')
            .doc(startingOnlyListingId)
            .set(makeAuctionListingDoc(sellerId, { startingBid: 500, bidCount: 0 }));

        const { actor: buyer, credential } = await signUpClientUser(
            `floor.${uniqueId('b')}@college.edu.in`,
            PASS
        );
        await credential.user.getIdToken(true);

        // When currentBid is set (600), 600 and 599 reject; 601 succeeds
        await expect(placeBidTx(buyer, { listingId: currentListingId, amount: 600 })).rejects.toThrow(
            /higher than the current bid/
        );
        await expect(placeBidTx(buyer, { listingId: currentListingId, amount: 599 })).rejects.toThrow(
            /higher than the current bid/
        );
        const okCurRes = await placeBidTx(buyer, { listingId: currentListingId, amount: 601 });
        expect(okCurRes.amount).toBe(601);

        // When currentBid is unset, amount === startingBid (500) and 499 reject; 501 succeeds
        await expect(placeBidTx(buyer, { listingId: startingOnlyListingId, amount: 500 })).rejects.toThrow(
            /higher than the starting bid/
        );
        await expect(placeBidTx(buyer, { listingId: startingOnlyListingId, amount: 499 })).rejects.toThrow(
            /higher than the starting bid/
        );
        const okStartRes = await placeBidTx(buyer, { listingId: startingOnlyListingId, amount: 501 });
        expect(okStartRes.amount).toBe(501);
    });

    it('T2-F2-03: auction timing boundaries enforce the window; a malformed (non-Timestamp) window is denied by the rules', async () => {
        const sellerId = uniqueId('seller');
        const { actor: buyer, credential } = await signUpClientUser(
            `time.${uniqueId('b')}@college.edu.in`,
            PASS
        );
        await credential.user.getIdToken(true);

        const futureTsId = uniqueId('auc_fts');
        const pastTsId = uniqueId('auc_pts');
        const futureIsoId = uniqueId('auc_fiso');
        const pastIsoId = uniqueId('auc_piso');
        const malformedIsoId = uniqueId('auc_nan');
        const liveIsoId = uniqueId('auc_liveiso');

        await getAdminDb()
            .collection('listings')
            .doc(futureTsId)
            .set(
                makeAuctionListingDoc(sellerId, {
                    auctionStartTime: Timestamp.fromMillis(Date.now() + 60_000),
                    auctionEndTime: Timestamp.fromMillis(Date.now() + 3600_000),
                })
            );

        await getAdminDb()
            .collection('listings')
            .doc(pastTsId)
            .set(
                makeAuctionListingDoc(sellerId, {
                    auctionStartTime: Timestamp.fromMillis(Date.now() - 3600_000),
                    auctionEndTime: Timestamp.fromMillis(Date.now() - 5_000),
                })
            );

        await getAdminDb()
            .collection('listings')
            .doc(futureIsoId)
            .set(
                makeAuctionListingDoc(sellerId, {
                    auctionStartTime: new Date(Date.now() + 60_000).toISOString(),
                    auctionEndTime: new Date(Date.now() + 3600_000).toISOString(),
                })
            );

        await getAdminDb()
            .collection('listings')
            .doc(pastIsoId)
            .set(
                makeAuctionListingDoc(sellerId, {
                    auctionStartTime: new Date(Date.now() - 3600_000).toISOString(),
                    auctionEndTime: new Date(Date.now() - 5_000).toISOString(),
                })
            );

        await getAdminDb()
            .collection('listings')
            .doc(malformedIsoId)
            .set(
                makeAuctionListingDoc(sellerId, {
                    auctionStartTime: 'not-a-valid-date',
                    auctionEndTime: 'also-invalid',
                })
            );

        // Parseable ISO strings for a LIVE window: the client validation
        // passes (the strings parse and the window is live) but the rules
        // require Timestamps.
        await getAdminDb()
            .collection('listings')
            .doc(liveIsoId)
            .set(
                makeAuctionListingDoc(sellerId, {
                    auctionStartTime: new Date(Date.now() - 60_000).toISOString(),
                    auctionEndTime: new Date(Date.now() + 3600_000).toISOString(),
                    startingBid: 500,
                })
            );

        // Timestamp and parseable-ISO windows are caught by the transaction
        // validation (not started / already ended).
        await expect(placeBidTx(buyer, { listingId: futureTsId, amount: 700 })).rejects.toThrow(
            /not started yet/
        );
        await expect(placeBidTx(buyer, { listingId: pastTsId, amount: 700 })).rejects.toThrow(
            /already ended/
        );
        await expect(placeBidTx(buyer, { listingId: futureIsoId, amount: 700 })).rejects.toThrow(
            /not started yet/
        );
        await expect(placeBidTx(buyer, { listingId: pastIsoId, amount: 700 })).rejects.toThrow(
            /already ended/
        );
        // A malformed window (not a Timestamp, not parseable) is rejected
        // by the client validation before any write is attempted.
        await expect(placeBidTx(buyer, { listingId: malformedIsoId, amount: 700 })).rejects.toThrow(
            /Auction window is invalid/
        );
        // A parseable ISO window that is live slips past the client
        // validation (the strings parse) but the rules require a Timestamp
        // window, so the transaction is denied by the rules.
        await expect(placeBidTx(buyer, { listingId: liveIsoId, amount: 700 })).rejects.toMatchObject({
            code: 'permission-denied',
        });
    });

    it('T2-F2-04: missing listing -> not found; self-bid, non-auction, and sold listing -> rejected', async () => {
        const { actor: seller, credential: sellerCred } = await signUpClientUser(
            `seller.${uniqueId('s')}@college.edu.in`,
            PASS
        );
        await sellerCred.user.getIdToken(true);

        const { actor: buyer, credential: buyerCred } = await signUpClientUser(
            `buyer.${uniqueId('b')}@college.edu.in`,
            PASS
        );
        await buyerCred.user.getIdToken(true);

        const aucId = uniqueId('auc');
        const nonAucId = uniqueId('nonauc');
        const soldAucId = uniqueId('soldauc');

        await getAdminDb().collection('listings').doc(aucId).set(makeAuctionListingDoc(sellerCred.user.uid));
        await getAdminDb().collection('listings').doc(nonAucId).set(makeListingDoc(sellerCred.user.uid, { isAuction: false }));
        await getAdminDb()
            .collection('listings')
            .doc(soldAucId)
            .set(makeAuctionListingDoc(sellerCred.user.uid, { status: 'sold' }));

        await expect(placeBidTx(buyer, { listingId: uniqueId('missing'), amount: 600 })).rejects.toThrow(
            /no longer exists/
        );
        await expect(placeBidTx(seller, { listingId: aucId, amount: 600 })).rejects.toThrow(
            /own listing/
        );
        await expect(placeBidTx(buyer, { listingId: nonAucId, amount: 600 })).rejects.toThrow(
            /does not accept bids/
        );
        await expect(placeBidTx(buyer, { listingId: soldAucId, amount: 600 })).rejects.toThrow(
            /not accepting bids/
        );
    });

    it('T2-F2-05: concurrent racing bids for the exact same amount allow exactly one winner', async () => {
        const sellerId = uniqueId('seller');
        const listingId = uniqueId('race');
        await getAdminDb()
            .collection('listings')
            .doc(listingId)
            .set(makeAuctionListingDoc(sellerId, { startingBid: 500, currentBid: 600, bidCount: 1 }));

        const { actor: b1, credential: c1 } = await signUpClientUser(`r1.${uniqueId('b')}@college.edu.in`, PASS);
        const { actor: b2, credential: c2 } = await signUpClientUser(`r2.${uniqueId('b')}@college.edu.in`, PASS);
        await Promise.all([c1.user.getIdToken(true), c2.user.getIdToken(true)]);

        const results = await Promise.allSettled([
            placeBidTx(b1, { listingId, amount: 650 }),
            placeBidTx(b2, { listingId, amount: 650 }),
        ]);

        const fulfilled = results.filter((r) => r.status === 'fulfilled');
        const rejected = results.filter((r) => r.status === 'rejected');

        expect(fulfilled).toHaveLength(1);
        expect(rejected).toHaveLength(1);
        if (rejected[0].status === 'rejected') {
            // The loser is rejected either by the client re-reading the
            // raised currentBid ("higher than the current bid") or by the
            // rules denying the stale write (PERMISSION_DENIED). Either way
            // exactly one bid wins.
            expect((rejected[0].reason as Error).message).toMatch(
                /higher than the current bid|permission.denied/i
            );
        }

        const listingSnap = await getAdminDb().collection('listings').doc(listingId).get();
        expect(listingSnap.data()?.currentBid).toBe(650);
        expect(listingSnap.data()?.bidCount).toBe(2);
    });
});
