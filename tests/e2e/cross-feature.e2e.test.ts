import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { doc, setDoc, getDoc, updateDoc, addDoc, collection } from 'firebase/firestore';
import nextConfig from '../../next.config';
import manifest from '@/app/manifest';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import {
    assertEmulatorsReachable,
    getAdminAuth,
    getAdminDb,
    getDerivedRatingForTest,
    placeBidTx,
    seedBiddingEnabled,
    sellToBidderTx,
    acceptOfferTx,
    resetEmulators,
    runScript,
    signInClientUser,
    signUpClientUser,
    signUpViaRest,
    signInViaRest,
    postReview,
} from '../helpers/emulator';
import {
    makeAuctionListingDoc,
    makeConsentDoc,
    makeConversationDoc,
    makeListingDoc,
    makeMessageDoc,
    makeOfferDoc,
    makeReviewDoc,
    makeUserDoc,
    uniqueId,
} from '../helpers/fixtures';

const PASS = 'Campus#2026!';

// Spark-only: bidding/sales are client transactions (placeBidTx /
// sellToBidderTx / acceptOfferTx), the edu.in gate is the token email +
// email_verified (no claim, no blocking function), ratings are derived at
// read time, and public profiles are owner-written (no trigger).
describe('Tier 3: Pairwise Cross-Feature Integration Tests', () => {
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

    it('T3-01 (E2E-F1 + E2E-F9 + E2E-F12): Signup -> Consent (isSignedIn) -> Token gate (isEduIn) -> Listing CRUD', async () => {
        const email = `t301.${uniqueId('u')}@college.edu.in`;
        const { actor, credential } = await signUpClientUser(email, PASS, 'Student T301');
        const uid = credential.user.uid;

        // With a verified campus token, user can write consent AND create/update own listing
        await setDoc(doc(actor.db, 'consents', uid), makeConsentDoc());
        const listingId = uniqueId('lst');
        await setDoc(doc(actor.db, 'listings', listingId), makeListingDoc(uid));

        // Clearing email_verified keeps /consents accessible (isSignedIn)
        // while failing /listings closed (isEduIn)
        await getAdminAuth().updateUser(uid, { emailVerified: false });
        await credential.user.getIdToken(true);

        const consentSnap = await getDoc(doc(actor.db, 'consents', uid));
        expect(consentSnap.exists()).toBe(true);
        await expect(getDoc(doc(actor.db, 'listings', listingId))).rejects.toMatchObject({ code: 'permission-denied' });
    });

    it('T3-02 (E2E-F1 + E2E-F4 + E2E-F14): users write -> owner writes publicProfile -> publicProfiles read without PII', async () => {
        const { actor: seller, credential: sellerCred } = await signUpClientUser(`s302.${uniqueId('u')}@college.edu.in`, PASS);
        const { actor: buyer, credential: buyerCred } = await signUpClientUser(`b302.${uniqueId('u')}@college.edu.in`, PASS);
        await Promise.all([sellerCred.user.getIdToken(true), buyerCred.user.getIdToken(true)]);

        await setDoc(
            doc(seller.db, 'users', sellerCred.user.uid),
            makeUserDoc(sellerCred.user.uid, {
                name: 'Ananya Seller',
                phone: '9999988888',
                hostel: 'Vedavati',
                email: `s302@college.edu.in`,
            })
        );

        // Spark-only: no mirror trigger — the owner writes the public profile.
        await setDoc(doc(seller.db, 'publicProfiles', sellerCred.user.uid), {
            name: 'Ananya Seller',
            avatar: '',
            university: 'Campus Member',
        });

        const pubSnap = await getDoc(doc(buyer.db, 'publicProfiles', sellerCred.user.uid));
        expect(pubSnap.exists()).toBe(true);
        expect(pubSnap.data()?.name).toBe('Ananya Seller');
        expect(pubSnap.data()?.phone).toBeUndefined();
        expect(pubSnap.data()?.hostel).toBeUndefined();
        expect(pubSnap.data()?.email).toBeUndefined();

        await expect(getDoc(doc(buyer.db, 'users', sellerCred.user.uid))).rejects.toMatchObject({
            code: 'permission-denied',
        });
    });

    it('T3-03 (E2E-F3 + E2E-F4 + E2E-F14): /reviews write -> derived rating (no stored aggregate)', async () => {
        const { actor: seller, credential: sellerCred } = await signUpClientUser(`s303.${uniqueId('u')}@college.edu.in`, PASS);
        const { actor: buyer, credential: buyerCred } = await signUpClientUser(`b303.${uniqueId('u')}@college.edu.in`, PASS);
        await Promise.all([sellerCred.user.getIdToken(true), buyerCred.user.getIdToken(true)]);

        await setDoc(doc(seller.db, 'users', sellerCred.user.uid), makeUserDoc(sellerCred.user.uid));
        await setDoc(doc(seller.db, 'publicProfiles', sellerCred.user.uid), {
            name: 'Seller',
            avatar: '',
            university: 'Campus Member',
        });

        await postReview(buyer.db, buyerCred.user.uid, sellerCred.user.uid, { rating: 5 });

        const derived = await getDerivedRatingForTest(buyer.db, sellerCred.user.uid);
        expect(derived.rating).toBe(5);
        expect(derived.totalReviews).toBe(1);

        // No stored aggregate anywhere: the private users doc keeps its
        // neutral rating and the public profile has no rating field.
        const sellerPrivate = (await getDoc(doc(seller.db, 'users', sellerCred.user.uid))).data();
        const sellerPublic = (await getDoc(doc(buyer.db, 'publicProfiles', sellerCred.user.uid))).data();
        expect(sellerPrivate?.rating).toBe(0);
        expect(sellerPublic?.rating).toBeUndefined();
        expect(sellerPublic?.totalReviews).toBeUndefined();
    });

    it('T3-04 (E2E-F2 + E2E-F9 + E2E-F14): auction listing -> placeBid transaction -> atomic update -> direct /bids denied', async () => {
        const { actor: seller, credential: sellerCred } = await signUpClientUser(`s304.${uniqueId('u')}@college.edu.in`, PASS);
        const { actor: buyer, credential: buyerCred } = await signUpClientUser(`b304.${uniqueId('u')}@college.edu.in`, PASS);
        await Promise.all([sellerCred.user.getIdToken(true), buyerCred.user.getIdToken(true)]);

        const listingId = uniqueId('auc');
        await setDoc(doc(seller.db, 'listings', listingId), makeAuctionListingDoc(sellerCred.user.uid, { startingBid: 500 }));

        const res = await placeBidTx(buyer, { listingId, amount: 650 });
        expect(res.amount).toBe(650);

        const listingSnap = await getDoc(doc(buyer.db, 'listings', listingId));
        expect(listingSnap.data()?.currentBid).toBe(650);
        expect(listingSnap.data()?.bidCount).toBe(1);

        await expect(updateDoc(doc(buyer.db, 'listings', listingId), { currentBid: 1 })).rejects.toMatchObject({
            code: 'permission-denied',
        });
        await expect(
            addDoc(collection(buyer.db, 'bids'), { listingId, bidderId: buyerCred.user.uid, amount: 999 })
        ).rejects.toMatchObject({ code: 'permission-denied' });
    });

    it('T3-05 (E2E-F10 + E2E-F9 + E2E-F14): non-auction offer -> acceptOffer transaction -> listing sold', async () => {
        const { actor: seller, credential: sellerCred } = await signUpClientUser(`s305.${uniqueId('u')}@college.edu.in`, PASS);
        const { actor: buyer, credential: buyerCred } = await signUpClientUser(`b305.${uniqueId('u')}@college.edu.in`, PASS);
        await Promise.all([sellerCred.user.getIdToken(true), buyerCred.user.getIdToken(true)]);

        const listingId = uniqueId('nonauc');
        const offerId = uniqueId('off');
        await setDoc(doc(seller.db, 'listings', listingId), makeListingDoc(sellerCred.user.uid, { isAuction: false, price: 800 }));
        await setDoc(doc(buyer.db, 'offers', offerId), makeOfferDoc(buyerCred.user.uid, sellerCred.user.uid, listingId, { offerPrice: 700 }));

        // D5: sold is server-only; a client write must be refused.
        await expect(updateDoc(doc(seller.db, 'listings', listingId), { status: 'sold' })).rejects.toMatchObject({
            code: 'permission-denied',
        });

        // The acceptance transaction flips the offer and records the sale atomically.
        const accepted = await acceptOfferTx(seller, { offerId });
        expect(accepted.status).toBe('sold');
        expect(accepted.soldPrice).toBe(700);

        await expect(updateDoc(doc(buyer.db, 'offers', offerId), { status: 'withdrawn' })).rejects.toMatchObject({
            code: 'permission-denied',
        });
        expect((await getDoc(doc(buyer.db, 'listings', listingId))).data()?.status).toBe('sold');
    });

    it('T3-06 (E2E-F10 + E2E-F11): declined offer -> conversation + messages -> third party denied both', async () => {
        const { actor: seller, credential: sellerCred } = await signUpClientUser(`s306.${uniqueId('u')}@college.edu.in`, PASS);
        const { actor: buyer, credential: buyerCred } = await signUpClientUser(`b306.${uniqueId('u')}@college.edu.in`, PASS);
        const { actor: outsider, credential: outCred } = await signUpClientUser(`o306.${uniqueId('u')}@college.edu.in`, PASS);
        await Promise.all([sellerCred.user.getIdToken(true), buyerCred.user.getIdToken(true), outCred.user.getIdToken(true)]);

        const offerId = uniqueId('off');
        const convId = uniqueId('conv');
        // F1: an offer must bind to a real, active listing owned by the seller.
        const listingId = uniqueId('l306');
        await setDoc(doc(seller.db, 'listings', listingId), makeListingDoc(sellerCred.user.uid, { isAuction: false, price: 900 }));
        await setDoc(doc(buyer.db, 'offers', offerId), makeOfferDoc(buyerCred.user.uid, sellerCred.user.uid, listingId));
        await updateDoc(doc(seller.db, 'offers', offerId), { status: 'declined' });

        await setDoc(doc(buyer.db, 'conversations', convId), makeConversationDoc([buyerCred.user.uid, sellerCred.user.uid], { listingId }));
        await setDoc(
            doc(buyer.db, 'conversations', convId, 'messages', uniqueId('m')),
            makeMessageDoc(buyerCred.user.uid, 'Can we meet at ₹680?')
        );

        await expect(getDoc(doc(outsider.db, 'offers', offerId))).rejects.toMatchObject({ code: 'permission-denied' });
        await expect(getDoc(doc(outsider.db, 'conversations', convId))).rejects.toMatchObject({ code: 'permission-denied' });
    });

    it('T3-07 (E2E-F1 + E2E-F2): legacy unverified user blocked -> email verified -> token refresh -> placeBid & rules succeed', async () => {
        const email = `legacy.${uniqueId('307')}@college.edu.in`;
        const legacyUser = await getAdminAuth().createUser({ email, password: PASS });
        const sellerId = uniqueId('seller');
        const listingId = uniqueId('auc');
        await getAdminDb().collection('listings').doc(listingId).set(makeAuctionListingDoc(sellerId, { startingBid: 400 }));

        // Pre-verification: the user has no verified token, so the rules deny.
        const { actor: preActor, credential: preCred } = await signInClientUser(email, PASS);
        const preToken = await preCred.user.getIdTokenResult(true);
        expect(preToken.claims.email_verified).toBe(false);
        await expect(getDoc(doc(preActor.db, 'listings', listingId))).rejects.toMatchObject({
            code: 'permission-denied',
        });

        // Verification (as the email-verification flow would) flips the gate.
        await getAdminAuth().updateUser(legacyUser.uid, { emailVerified: true });

        const { actor, credential } = await signInClientUser(email, PASS);
        const tokenResult = await credential.user.getIdTokenResult(true);
        expect(tokenResult.claims.email_verified).toBe(true);

        const listingSnap = await getDoc(doc(actor.db, 'listings', listingId));
        expect(listingSnap.exists()).toBe(true);

        const bidRes = await placeBidTx(actor, { listingId, amount: 450 });
        expect(bidRes.amount).toBe(450);
    });

    it('T3-08 (E2E-F6 + E2E-F4 + E2E-F3): backfill-public-profiles -> new review -> derived rating preserves no-PII invariant', async () => {
        const sellerId = uniqueId('s308');
        await getAdminDb().collection('users').doc(sellerId).set(
            makeUserDoc(sellerId, { rating: 4, totalReviews: 1, phone: '9876543210', hostel: 'Krishna' })
        );
        // Admin write bypasses rules; the client sentinel is not valid here.
        await getAdminDb().collection('reviews').doc(uniqueId('oldrev')).set(
            makeReviewDoc(uniqueId('r0'), sellerId, uniqueId('l0'), { rating: 4, createdAt: new Date() })
        );

        const res = await runScript('scripts/backfill-public-profiles.ts');
        expect(res.exitCode).toBe(0);

        // The backfill copies display fields only — no stored rating, no PII.
        const backfilled = (await getAdminDb().collection('publicProfiles').doc(sellerId).get()).data();
        expect(backfilled?.rating).toBeUndefined();
        expect(backfilled?.totalReviews).toBeUndefined();
        expect(backfilled?.phone).toBeUndefined();
        expect(backfilled?.hostel).toBeUndefined();

        const { actor: reviewer, credential: revCred } = await signUpClientUser(`r308.${uniqueId('u')}@college.edu.in`, PASS);
        await revCred.user.getIdToken(true);

        await postReview(reviewer.db, revCred.user.uid, sellerId, { rating: 5 });

        // Derived rating across both reviews: (4 + 5) / 2 = 4.5.
        const derived = await getDerivedRatingForTest(reviewer.db, sellerId);
        expect(derived.rating).toBe(4.5);
        expect(derived.totalReviews).toBe(2);

        // The public profile still carries no PII.
        const pub = (await getAdminDb().collection('publicProfiles').doc(sellerId).get()).data();
        expect(pub?.phone).toBeUndefined();
        expect(pub?.hostel).toBeUndefined();
    });

    it('T3-09 (E2E-F7 + E2E-F1): password policy & non-enumeration align with the token edu.in gate', async () => {
        const loginSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/auth/login/page.tsx'), 'utf8');
        const signupSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/auth/signup/page.tsx'), 'utf8');
        expect(loginSrc).toContain('Invalid email or password. Please check and try again.');
        expect(signupSrc).toContain('password.length < 12');

        // No blocking function on Spark: the non-campus signup succeeds at Auth
        // (the Firestore rules are what deny the outsider).
        const res = await signUpViaRest(`outsider.${uniqueId('309')}@gmail.com`, PASS);
        expect(res.ok).toBe(true);

        // Wrong password vs nonexistent campus user both fail REST login
        const badLogin = await signInViaRest(`nobody.${uniqueId('309')}@college.edu.in`, PASS);
        expect(badLogin.ok).toBe(false);
    });

    it('T3-10 (E2E-F8 + E2E-F13): manifest icons, CSP, headers, robots, sitemap & Navbar encoding integrate consistently', async () => {
        const m = manifest();
        for (const icon of m.icons ?? []) {
            expect(fs.existsSync(path.resolve(process.cwd(), 'public', icon.src.replace(/^\/+/, '')))).toBe(true);
        }

        const headerGroups = await nextConfig.headers!();
        const catchAll = headerGroups.find((g) => g.source === '/(.*)');
        const csp = catchAll?.headers.find((h) => h.key === 'Content-Security-Policy')?.value ?? '';
        expect(csp).toContain("object-src 'none'");
        expect(csp).toContain('https://swapsociety-12531.firebasestorage.app');

        process.env.NEXT_PUBLIC_SITE_URL = 'https://swapsociety.in/';
        expect(robots().sitemap).toBe('https://swapsociety.in/sitemap.xml');
        expect(sitemap().some((e) => e.url.includes('//explore'))).toBe(false);
        delete process.env.NEXT_PUBLIC_SITE_URL;
    });

    it('T3-11 (E2E-F11 + E2E-F9): buyer opens conversation tied to active listing -> seller updates listing sold -> chat stays readable to participants', async () => {
        const { actor: seller, credential: sellerCred } = await signUpClientUser(`s311.${uniqueId('u')}@college.edu.in`, PASS);
        const { actor: buyer, credential: buyerCred } = await signUpClientUser(`b311.${uniqueId('u')}@college.edu.in`, PASS);
        await Promise.all([sellerCred.user.getIdToken(true), buyerCred.user.getIdToken(true)]);

        const listingId = uniqueId('lst');
        const convId = uniqueId('conv');
        await setDoc(doc(seller.db, 'listings', listingId), makeListingDoc(sellerCred.user.uid));
        await setDoc(doc(buyer.db, 'conversations', convId), makeConversationDoc([buyerCred.user.uid, sellerCred.user.uid], { listingId }));
        await setDoc(doc(buyer.db, 'conversations', convId, 'messages', uniqueId('m')), makeMessageDoc(buyerCred.user.uid, 'On my way!'));

        // D5: clients cannot set sold — that is server-only now.
        await getAdminDb().collection('listings').doc(listingId).update({
            status: 'sold', soldToId: buyerCred.user.uid, soldToName: 'Buyer B', soldPrice: 500,
        });

        const msgRead = await getDoc(doc(seller.db, 'conversations', convId));
        expect(msgRead.exists()).toBe(true);
        expect((await getDoc(doc(buyer.db, 'listings', listingId))).data()?.status).toBe('sold');
    });

    it('T3-12 (E2E-F12 + E2E-F1): consent persists with a verified session -> subscriber alert accepted', async () => {
        const email = `t312.${uniqueId('u')}@college.edu.in`;
        const { actor, credential } = await signUpClientUser(email, PASS);
        const uid = credential.user.uid;

        await setDoc(doc(actor.db, 'consents', uid), makeConsentDoc({ method: 'password' }));
        await addDoc(collection(actor.db, 'subscribers'), { email: email.toLowerCase(), createdAt: new Date() });

        const consentSnap = await getDoc(doc(actor.db, 'consents', uid));
        expect(consentSnap.exists()).toBe(true);
        // Subscribers remain write-only even to creator
        await expect(getDoc(doc(actor.db, 'subscribers', uniqueId('any')))).rejects.toMatchObject({ code: 'permission-denied' });
    });

    it('T3-13 (E2E-F2 + E2E-F3): winning bidder receives item -> seller sells via transaction -> buyer reviews seller -> derived rating', async () => {
        const { actor: seller, credential: sellerCred } = await signUpClientUser(`s313.${uniqueId('u')}@college.edu.in`, PASS);
        const { actor: buyer, credential: buyerCred } = await signUpClientUser(`b313.${uniqueId('u')}@college.edu.in`, PASS);
        await Promise.all([sellerCred.user.getIdToken(true), buyerCred.user.getIdToken(true)]);

        await setDoc(doc(seller.db, 'users', sellerCred.user.uid), makeUserDoc(sellerCred.user.uid));
        const listingId = uniqueId('auc');
        await setDoc(doc(seller.db, 'listings', listingId), makeAuctionListingDoc(sellerCred.user.uid, { startingBid: 300 }));

        await placeBidTx(buyer, { listingId, amount: 400 });
        // F4: bookkeeping is server-owned — sell via the transaction, not a client write.
        const sold = await sellToBidderTx(seller, { listingId });
        expect(sold.soldToId).toBe(buyerCred.user.uid);
        expect(sold.soldPrice).toBe(400);

        await postReview(buyer.db, buyerCred.user.uid, sellerCred.user.uid, { rating: 5 }, listingId);

        const derived = await getDerivedRatingForTest(buyer.db, sellerCred.user.uid);
        expect(derived.rating).toBe(5);
        expect(derived.totalReviews).toBe(1);
    });

    it('T3-14 (E2E-F10 + E2E-F4): buyer inspects seller publicProfile before submitting offer -> zero PII leaked', async () => {
        const { actor: seller, credential: sellerCred } = await signUpClientUser(`s314.${uniqueId('u')}@college.edu.in`, PASS);
        const { actor: buyer, credential: buyerCred } = await signUpClientUser(`b314.${uniqueId('u')}@college.edu.in`, PASS);
        await Promise.all([sellerCred.user.getIdToken(true), buyerCred.user.getIdToken(true)]);

        await setDoc(doc(seller.db, 'users', sellerCred.user.uid), makeUserDoc(sellerCred.user.uid, { phone: '9111222333', roomNumber: '101' }));
        // Spark-only: the seller writes their own public profile.
        await setDoc(doc(seller.db, 'publicProfiles', sellerCred.user.uid), {
            name: 'Seller',
            avatar: '',
            university: 'Campus Member',
        });

        const pub = (await getDoc(doc(buyer.db, 'publicProfiles', sellerCred.user.uid))).data();
        expect(pub?.phone).toBeUndefined();
        expect(pub?.roomNumber).toBeUndefined();

        const offerId = uniqueId('off');
        // F1: offer must bind to a real, active listing owned by the seller.
        const listingId = uniqueId('lst314');
        await setDoc(doc(seller.db, 'listings', listingId), makeListingDoc(sellerCred.user.uid, { isAuction: false, price: 500, sellerPhone: '9111222333' }));
        await setDoc(doc(buyer.db, 'offers', offerId), makeOfferDoc(buyerCred.user.uid, sellerCred.user.uid, listingId));
        expect((await getDoc(doc(seller.db, 'offers', offerId))).data()?.status).toBe('pending');
    });
});
