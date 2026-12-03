import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { doc, setDoc, getDoc, updateDoc, Timestamp, serverTimestamp } from 'firebase/firestore';
import {
    assertEmulatorsReachable,
    getAdminDb,
    resetEmulators,
    signUpClientUser,
    createClientActor,
    createSaleLinkTx,
    confirmSaleLinkTx,
} from '../helpers/emulator';
import { makeListingDoc, makeSaleLinkDoc, uniqueId } from '../helpers/fixtures';

const PASS = 'Campus#2026!';

// Spark-only: a one-time sale link is a /saleLinks doc plus a client
// Firestore transaction (confirmSaleLinkTx mirrors src/lib/saleLinks.ts
// confirmSaleLink). There is no Cloud Function and no PIN cookie — the
// gate is the signed-in seller. The rules validate the sale against the
// link doc (saleLinkId provenance). A rules denial surfaces as code
// 'permission-denied'; a validation failure as the plain Error message
// the app shows.
describe('E2E-SL: One-Time Sale Links (Spark-only)', () => {
    beforeAll(async () => {
        await assertEmulatorsReachable();
    });

    afterEach(async () => {
        await resetEmulators();
    });

    async function seedSellerAndListing(overrides: Record<string, unknown> = {}) {
        const { actor: seller, credential: sellerCred } = await signUpClientUser(
            `seller.${uniqueId('s')}@college.edu.in`,
            PASS,
            'Seller One'
        );
        await sellerCred.user.getIdToken(true);
        const listingId = uniqueId('lst');
        await getAdminDb()
            .collection('listings')
            .doc(listingId)
            .set(
                makeListingDoc(sellerCred.user.uid, {
                    quantity: 3,
                    available: 3,
                    buyers: [],
                    ...overrides,
                })
            );
        return { seller, sellerCred, listingId };
    }

    async function signUpBuyer(name = 'Buyer One') {
        const { actor, credential } = await signUpClientUser(
            `buyer.${uniqueId('b')}@college.edu.in`,
            PASS,
            name
        );
        await credential.user.getIdToken(true);
        return { actor, credential };
    }

    // Tier 1: Feature Coverage
    it('T1-SL-01: buyer creates a link for themselves; buyer can read it, a third party cannot', async () => {
        const { seller, sellerCred, listingId } = await seedSellerAndListing();
        const { actor: buyer, credential: buyerCred } = await signUpBuyer();
        const { actor: third, credential: thirdCred } = await signUpClientUser(
            `third.${uniqueId('t')}@college.edu.in`,
            PASS,
            'Third Party'
        );
        await thirdCred.user.getIdToken(true);

        const res = await createSaleLinkTx(buyer, {
            listingId,
            buyerId: buyerCred.user.uid,
            buyerName: 'Buyer One',
        });
        expect(res.reused).toBe(false);
        expect(typeof res.linkId).toBe('string');
        expect(res.linkId.length).toBeGreaterThan(0);

        const linkSnap = await getAdminDb().collection('saleLinks').doc(res.linkId).get();
        expect(linkSnap.exists).toBe(true);
        expect(linkSnap.data()?.listingId).toBe(listingId);
        expect(linkSnap.data()?.sellerId).toBe(sellerCred.user.uid);
        expect(linkSnap.data()?.buyerId).toBe(buyerCred.user.uid);
        expect(linkSnap.data()?.status).toBe('pending');
        expect(linkSnap.data()?.usedAt).toBeNull();
        // Expires ~2h out.
        const expiresMs = (linkSnap.data()?.expiresAt as Timestamp).toMillis();
        expect(expiresMs - Date.now()).toBeGreaterThan(60 * 60 * 1000);
        expect(expiresMs - Date.now()).toBeLessThanOrEqual(2 * 60 * 60 * 1000 + 60_000);

        // The intended buyer can read the link (the "waiting" state in the UI).
        const buyerRead = await getDoc(doc(buyer.db, 'saleLinks', res.linkId));
        expect(buyerRead.exists()).toBe(true);
        expect(buyerRead.data()?.status).toBe('pending');

        // A third party cannot read it.
        await expect(getDoc(doc(third.db, 'saleLinks', res.linkId))).rejects.toMatchObject({
            code: 'permission-denied',
        });
    });

    it('T1-SL-02: confirm succeeds and drops stock by exactly one, listing stays open', async () => {
        const { seller, sellerCred, listingId } = await seedSellerAndListing();
        const { actor: buyer, credential: buyerCred } = await signUpBuyer();

        const { linkId } = await createSaleLinkTx(buyer, {
            listingId,
            buyerId: buyerCred.user.uid,
            buyerName: 'Buyer One',
        });

        const res = await confirmSaleLinkTx(seller, { linkId });
        expect(res.listingId).toBe(listingId);
        expect(res.buyerId).toBe(buyerCred.user.uid);
        expect(res.soldPrice).toBe(500);
        expect(res.availableLeft).toBe(2);

        const linkSnap = await getAdminDb().collection('saleLinks').doc(linkId).get();
        expect(linkSnap.data()?.status).toBe('sold');
        expect(linkSnap.data()?.usedAt).not.toBeNull();

        const listingSnap = await getAdminDb().collection('listings').doc(listingId).get();
        expect(listingSnap.data()?.available).toBe(2);
        expect(listingSnap.data()?.status).toBe('active');
        expect(listingSnap.data()?.soldToId).toBe(buyerCred.user.uid);
        expect(listingSnap.data()?.soldToName).toBe('Buyer One');
        expect(listingSnap.data()?.soldPrice).toBe(500);
        expect(listingSnap.data()?.saleLinkId).toBe(linkId);
        expect(listingSnap.data()?.buyers).toEqual([buyerCred.user.uid]);
        expect(sellerCred.user.uid).toBe(listingSnap.data()?.sellerId);
    });

    it('T1-SL-09: the link freezes the amount when the listing price changes before confirmation', async () => {
        const { seller, listingId } = await seedSellerAndListing();
        const { actor: buyer, credential: buyerCred } = await signUpBuyer();

        const { linkId } = await createSaleLinkTx(buyer, {
            listingId,
            buyerId: buyerCred.user.uid,
            buyerName: 'Buyer One',
        });
        const createdLink = await getAdminDb().collection('saleLinks').doc(linkId).get();
        expect(createdLink.data()?.amount).toBe(500);

        await getAdminDb().collection('listings').doc(listingId).update({ price: 650 });
        const res = await confirmSaleLinkTx(seller, { linkId });
        expect(res.soldPrice).toBe(500);

        const listingSnap = await getAdminDb().collection('listings').doc(listingId).get();
        expect(listingSnap.data()?.price).toBe(650);
        expect(listingSnap.data()?.soldPrice).toBe(500);
    });

    it('T1-SL-03: confirm on the last unit closes the listing as sold', async () => {
        const { seller, listingId } = await seedSellerAndListing({ quantity: 1, available: 1 });
        const { actor: buyer, credential: buyerCred } = await signUpBuyer();

        const { linkId } = await createSaleLinkTx(buyer, {
            listingId,
            buyerId: buyerCred.user.uid,
            buyerName: 'Buyer One',
        });
        const res = await confirmSaleLinkTx(seller, { linkId });
        expect(res.availableLeft).toBe(0);

        const listingSnap = await getAdminDb().collection('listings').doc(listingId).get();
        expect(listingSnap.data()?.available).toBe(0);
        expect(listingSnap.data()?.status).toBe('sold');
    });

    it('T1-SL-04: confirming the same link twice fails — single-use', async () => {
        const { seller, listingId } = await seedSellerAndListing();
        const { actor: buyer, credential: buyerCred } = await signUpBuyer();

        const { linkId } = await createSaleLinkTx(buyer, {
            listingId,
            buyerId: buyerCred.user.uid,
            buyerName: 'Buyer One',
        });
        await confirmSaleLinkTx(seller, { linkId });

        await expect(confirmSaleLinkTx(seller, { linkId })).rejects.toThrow(/already been used/);

        // Stock dropped exactly once.
        const listingSnap = await getAdminDb().collection('listings').doc(listingId).get();
        expect(listingSnap.data()?.available).toBe(2);
        expect(listingSnap.data()?.buyers).toHaveLength(1);
    });

    it('T1-SL-05: an expired link cannot be confirmed', async () => {
        const { seller, sellerCred, listingId } = await seedSellerAndListing();
        const { credential: buyerCred } = await signUpBuyer();

        // Seed an already-expired link via the Admin SDK (the rules would
        // reject creating one through the client).
        const linkId = uniqueId('slink');
        await getAdminDb()
            .collection('saleLinks')
            .doc(linkId)
            .set(
                makeSaleLinkDoc(sellerCred.user.uid, buyerCred.user.uid, listingId, {
                    expiresAt: new Date(Date.now() - 60_000),
                })
            );

        await expect(confirmSaleLinkTx(seller, { linkId })).rejects.toThrow(/expired/);

        const listingSnap = await getAdminDb().collection('listings').doc(listingId).get();
        expect(listingSnap.data()?.available).toBe(3);
        expect(listingSnap.data()?.status).toBe('active');
    });

    it('T1-SL-06: a non-seller cannot confirm — the buyer and a third party are both rejected', async () => {
        const { seller, listingId } = await seedSellerAndListing();
        const { actor: buyer, credential: buyerCred } = await signUpBuyer();
        const { actor: third, credential: thirdCred } = await signUpClientUser(
            `third.${uniqueId('t')}@college.edu.in`,
            PASS,
            'Third Party'
        );
        // Refresh so the token carries email_verified (the Admin SDK
        // verification happens after sign-up mints the first token).
        await thirdCred.user.getIdToken(true);

        const { linkId } = await createSaleLinkTx(buyer, {
            listingId,
            buyerId: buyerCred.user.uid,
            buyerName: 'Buyer One',
        });

        await expect(confirmSaleLinkTx(buyer, { linkId })).rejects.toThrow(/Only the seller/);
        // A third party is not a link participant, so the rules deny the
        // read inside the transaction before the seller check runs. Either
        // way they cannot confirm — that is the property under test.
        await expect(confirmSaleLinkTx(third, { linkId })).rejects.toThrow(
            /Only the seller|permission-denied|PERMISSION_DENIED/
        );

        // The link is still pending and the stock untouched.
        const linkSnap = await getAdminDb().collection('saleLinks').doc(linkId).get();
        expect(linkSnap.data()?.status).toBe('pending');
        const listingSnap = await getAdminDb().collection('listings').doc(listingId).get();
        expect(listingSnap.data()?.available).toBe(3);
    });

    it('T1-SL-07: generating twice for the same buyer reuses the live link', async () => {
        const { seller, listingId } = await seedSellerAndListing();
        const { actor: buyer, credential: buyerCred } = await signUpBuyer();

        const first = await createSaleLinkTx(buyer, {
            listingId,
            buyerId: buyerCred.user.uid,
            buyerName: 'Buyer One',
        });
        expect(first.reused).toBe(false);

        const second = await createSaleLinkTx(buyer, {
            listingId,
            buyerId: buyerCred.user.uid,
            buyerName: 'Buyer One',
        });
        expect(second.reused).toBe(true);
        expect(second.linkId).toBe(first.linkId);

        const linksSnap = await getAdminDb()
            .collection('saleLinks')
            .where('listingId', '==', listingId)
            .get();
        expect(linksSnap.size).toBe(1);
    });

    // Tier 2: Rules hardening
    it('T1-SL-08: a buyer creates a link for themselves (WhatsApp Order flow); the seller confirms it', async () => {
        const { seller, sellerCred, listingId } = await seedSellerAndListing();
        const { actor: buyer, credential: buyerCred } = await signUpBuyer();

        // The buyer taps "Order on WhatsApp": they mint the link for
        // themselves. The link is bound to the listing's REAL seller.
        const res = await createSaleLinkTx(buyer, {
            listingId,
            buyerId: buyerCred.user.uid,
            buyerName: 'Buyer One',
        });
        expect(res.reused).toBe(false);

        const linkSnap = await getAdminDb().collection('saleLinks').doc(res.linkId).get();
        expect(linkSnap.data()?.sellerId).toBe(sellerCred.user.uid);
        expect(linkSnap.data()?.buyerId).toBe(buyerCred.user.uid);
        expect(linkSnap.data()?.status).toBe('pending');

        // The seller confirms it; stock drops by exactly one.
        const confirm = await confirmSaleLinkTx(seller, { linkId: res.linkId });
        expect(confirm.availableLeft).toBe(2);
        expect(confirm.buyerId).toBe(buyerCred.user.uid);

        const listingSnap = await getAdminDb().collection('listings').doc(listingId).get();
        expect(listingSnap.data()?.available).toBe(2);
        expect(listingSnap.data()?.soldToId).toBe(buyerCred.user.uid);
    });

    it('T2-SL-01: a non-seller cannot create a link on someone else\'s listing', async () => {
        const { listingId } = await seedSellerAndListing();
        const { actor: buyer, credential: buyerCred } = await signUpBuyer();
        const { credential: victimCred } = await signUpBuyer('Victim Buyer');

        // The buyer tries to mint a link on the seller's listing for a
        // DIFFERENT buyer (not themselves). The rules deny it: the caller
        // is neither the listing's seller nor the intended buyer. A raw
        // setDoc is used here so the denial comes from the rules, not
        // from the helper's own role check.
        await expect(
            setDoc(doc(buyer.db, 'saleLinks', uniqueId('slink')), {
                listingId,
                sellerId: buyerCred.user.uid,
                buyerId: victimCred.user.uid,
                buyerName: 'Victim Buyer',
                status: 'pending',
                createdAt: serverTimestamp(),
                expiresAt: Timestamp.fromMillis(Date.now() + 60 * 60 * 1000),
                usedAt: null,
            })
        ).rejects.toMatchObject({ code: 'permission-denied' });

        const linksSnap = await getAdminDb()
            .collection('saleLinks')
            .where('listingId', '==', listingId)
            .get();
        expect(linksSnap.size).toBe(0);
    });

    it('T2-SL-02: a link with an expiry beyond 2h is denied by the rules', async () => {
        const { seller, sellerCred, listingId } = await seedSellerAndListing();
        const { credential: buyerCred } = await signUpBuyer();

        await expect(
            setDoc(doc(seller.db, 'saleLinks', uniqueId('slink')), {
                listingId,
                sellerId: sellerCred.user.uid,
                buyerId: buyerCred.user.uid,
                buyerName: 'Buyer One',
                status: 'pending',
                createdAt: new Date().toISOString(),
                expiresAt: Timestamp.fromMillis(Date.now() + 3 * 60 * 60 * 1000),
                usedAt: null,
            })
        ).rejects.toMatchObject({ code: 'permission-denied' });
    });

    it('T2-SL-03: the buyer cannot flip the link to sold directly', async () => {
        const { seller, listingId } = await seedSellerAndListing();
        const { actor: buyer, credential: buyerCred } = await signUpBuyer();

        const { linkId } = await createSaleLinkTx(buyer, {
            listingId,
            buyerId: buyerCred.user.uid,
            buyerName: 'Buyer One',
        });

        await expect(
            updateDoc(doc(buyer.db, 'saleLinks', linkId), {
                status: 'sold',
                usedAt: new Date().toISOString(),
            })
        ).rejects.toMatchObject({ code: 'permission-denied' });

        const linkSnap = await getAdminDb().collection('saleLinks').doc(linkId).get();
        expect(linkSnap.data()?.status).toBe('pending');
    });

    it('T2-SL-04: a forged sale — listing update pointing at a non-existent saleLink — is denied', async () => {
        const { seller, listingId } = await seedSellerAndListing();
        const { credential: buyerCred } = await signUpBuyer();

        // The listing owner tries to mark the listing sold, pointing the
        // sale at a saleLink that does not exist. The sale rule requires
        // the link doc to exist and match, so this is denied.
        await expect(
            updateDoc(doc(seller.db, 'listings', listingId), {
                status: 'sold',
                soldToId: buyerCred.user.uid,
                soldToName: 'Buyer One',
                soldPrice: 500,
                available: 2,
                buyers: [buyerCred.user.uid],
                saleLinkId: uniqueId('ghost'),
                saleOfferId: '',
                saleBidId: '',
            })
        ).rejects.toMatchObject({ code: 'permission-denied' });

        const listingSnap = await getAdminDb().collection('listings').doc(listingId).get();
        expect(listingSnap.data()?.status).toBe('active');
        expect(listingSnap.data()?.available).toBe(3);
    });

    it('T2-SL-06 (FIX5): a seller cannot create a sale link naming any buyer', async () => {
        const { seller, sellerCred, listingId } = await seedSellerAndListing();
        const { credential: buyerCred } = await signUpBuyer();

        // The seller tries to mint a link naming the buyer. The rules now
        // allow only the buyer to create a link for themselves, so this
        // is denied even though the seller owns the listing.
        await expect(
            setDoc(doc(seller.db, 'saleLinks', uniqueId('slink')), {
                listingId,
                sellerId: sellerCred.user.uid,
                buyerId: buyerCred.user.uid,
                buyerName: 'Buyer One',
                status: 'pending',
                createdAt: serverTimestamp(),
                expiresAt: Timestamp.fromMillis(Date.now() + 60 * 60 * 1000),
                usedAt: null,
            })
        ).rejects.toMatchObject({ code: 'permission-denied' });

        const linksSnap = await getAdminDb()
            .collection('saleLinks')
            .where('listingId', '==', listingId)
            .get();
        expect(linksSnap.size).toBe(0);
    });

    it('T2-SL-05: unauthenticated confirm is rejected and writes nothing', async () => {
        const { seller, listingId } = await seedSellerAndListing();
        const { actor: buyer, credential: buyerCred } = await signUpBuyer();

        const { linkId } = await createSaleLinkTx(buyer, {
            listingId,
            buyerId: buyerCred.user.uid,
            buyerName: 'Buyer One',
        });

        const anonActor = createClientActor('unauth');
        await expect(confirmSaleLinkTx(anonActor, { linkId })).rejects.toThrow(/must be logged in/);

        const listingSnap = await getAdminDb().collection('listings').doc(listingId).get();
        expect(listingSnap.data()?.available).toBe(3);
    });
});
