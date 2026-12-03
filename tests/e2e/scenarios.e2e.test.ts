import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import {
    doc,
    setDoc,
    getDoc,
    getDocs,
    updateDoc,
    deleteDoc,
    addDoc,
    collection,
    query,
    where,
} from 'firebase/firestore';
import { Timestamp } from 'firebase-admin/firestore';
import nextConfig from '../../next.config';
import manifest from '@/app/manifest';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import {
    assertEmulatorsReachable,
    createClientActor,
    getAdminAuth,
    getAdminDb,
    getDerivedRatingForTest,
    placeBidTx,
    seedBiddingEnabled,
    sellToBidderTx,
    acceptOfferTx,
    postReview,
    resetEmulators,
    runScript,
    signInClientUser,
    signInViaRest,
    signUpClientUser,
    signUpViaRest,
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

// Spark-only: bidding/sales are client Firestore transactions (placeBidTx /
// sellToBidderTx / acceptOfferTx mirror src/lib/bids.ts and src/lib/offers.ts).
// There are no Cloud Functions, no `eduIn` claim, and no triggers — the campus
// gate is the token email + email_verified, ratings are derived at read time
// from the reviews collection, and publicProfiles are written by the owner
// (or the backfill script), never by a trigger.
describe('Tier 4: Real-World Campus Application Scenarios (Scenarios 1–8)', () => {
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

    it('Scenario 1: Full Live Auction Lifecycle (Signup -> Consent -> Listing -> Competitive Bidding -> Seller Close)', async () => {
        const { actor: seller, credential: sCred } = await signUpClientUser(`s1.${uniqueId('u')}@college.edu.in`, PASS, 'Seller A');
        const { actor: buyer1, credential: b1Cred } = await signUpClientUser(`b1.${uniqueId('u')}@college.edu.in`, PASS, 'Buyer B');
        const { actor: buyer2, credential: b2Cred } = await signUpClientUser(`b2.${uniqueId('u')}@college.edu.in`, PASS, 'Buyer C');
        await Promise.all([sCred.user.getIdToken(true), b1Cred.user.getIdToken(true), b2Cred.user.getIdToken(true)]);

        await Promise.all([
            setDoc(doc(seller.db, 'consents', sCred.user.uid), makeConsentDoc()),
            setDoc(doc(buyer1.db, 'consents', b1Cred.user.uid), makeConsentDoc()),
            setDoc(doc(buyer2.db, 'consents', b2Cred.user.uid), makeConsentDoc()),
            setDoc(doc(seller.db, 'users', sCred.user.uid), makeUserDoc(sCred.user.uid, { name: 'Seller A' })),
        ]);

        // Spark-only: no mirrorPublicProfile trigger — the owner writes their
        // public profile at save time (as src/app/profile/page.tsx does).
        await setDoc(doc(seller.db, 'publicProfiles', sCred.user.uid), {
            name: 'Seller A',
            avatar: '',
            university: 'Campus Member',
        });
        const pubSnap = await getDoc(doc(seller.db, 'publicProfiles', sCred.user.uid));
        expect(pubSnap.exists()).toBe(true);
        expect(pubSnap.data()?.name).toBe('Seller A');

        const listingId = uniqueId('auc');
        await setDoc(
            doc(seller.db, 'listings', listingId),
            makeAuctionListingDoc(sCred.user.uid, { startingBid: 1000, sellerName: 'Seller A' })
        );

        const r1 = await placeBidTx(buyer1, { listingId, amount: 1200, bidderName: 'Buyer B' });
        expect(r1.amount).toBe(1200);

        // Stale/equal bid rejected
        await expect(placeBidTx(buyer2, { listingId, amount: 1200 })).rejects.toThrow(
            /higher than the current bid/
        );

        // Outbid succeeds
        const r2 = await placeBidTx(buyer2, { listingId, amount: 1500, bidderName: 'Buyer C' });
        expect(r2.amount).toBe(1500);

        // Shill bid by seller rejected
        await expect(placeBidTx(seller, { listingId, amount: 2000 })).rejects.toThrow(
            /own listing/
        );

        // Seller reads bids (F2: seller-pinned query required by rules) & sells to top bidder
        const bidsSnap = await getDocs(
            query(
                collection(seller.db, 'bids'),
                where('listingId', '==', listingId),
                where('sellerId', '==', sCred.user.uid)
            )
        );
        expect(bidsSnap.size).toBe(2);

        const sold = await sellToBidderTx(seller, { listingId });
        expect(sold.soldToId).toBe(b2Cred.user.uid);
        expect(sold.soldPrice).toBe(1500);

        // Subsequent bids rejected once sold
        await expect(placeBidTx(buyer1, { listingId, amount: 1800 })).rejects.toThrow(
            /not accepting bids/
        );
    });

    it('Scenario 2: Non-Auction Offer Negotiation, Chat & Post-Deal Review', async () => {
        const { actor: seller, credential: sCred } = await signUpClientUser(`s2.${uniqueId('u')}@college.edu.in`, PASS, 'Seller A');
        const { actor: buyer, credential: bCred } = await signUpClientUser(`b2.${uniqueId('u')}@college.edu.in`, PASS, 'Buyer B');
        const { actor: observer, credential: oCred } = await signUpClientUser(`o2.${uniqueId('u')}@college.edu.in`, PASS, 'Buyer C');
        await Promise.all([sCred.user.getIdToken(true), bCred.user.getIdToken(true), oCred.user.getIdToken(true)]);

        await setDoc(doc(seller.db, 'users', sCred.user.uid), makeUserDoc(sCred.user.uid, { name: 'Seller A' }));

        const listingId = uniqueId('sale');
        await setDoc(doc(seller.db, 'listings', listingId), makeListingDoc(sCred.user.uid, { isAuction: false, price: 800, sellerName: 'Seller A' }));

        const o1 = uniqueId('off1');
        const o2 = uniqueId('off2');
        await setDoc(doc(buyer.db, 'offers', o1), makeOfferDoc(bCred.user.uid, sCred.user.uid, listingId, { offerPrice: 650 }));
        await updateDoc(doc(buyer.db, 'offers', o1), { status: 'withdrawn' });

        await setDoc(doc(buyer.db, 'offers', o2), makeOfferDoc(bCred.user.uid, sCred.user.uid, listingId, { offerPrice: 720 }));
        // Spark-only: acceptance is a transaction (acceptOfferTx) that flips
        // the offer and records the sale on the listing atomically.
        const accepted = await acceptOfferTx(seller, { offerId: o2 });
        expect(accepted.status).toBe('sold');
        expect(accepted.soldPrice).toBe(720);
        expect((await getDoc(doc(buyer.db, 'listings', listingId))).data()?.status).toBe('sold');

        // Zero /bids created for non-auction offer workflow
        const bidsSnap = await getDocs(
            query(
                collection(buyer.db, 'bids'),
                where('listingId', '==', listingId),
                where('bidderId', '==', bCred.user.uid)
            )
        );
        expect(bidsSnap.size).toBe(0);

        const convId = uniqueId('conv');
        // D2: buyer-initiated, anchored to the listing.
        await setDoc(doc(buyer.db, 'conversations', convId), makeConversationDoc([sCred.user.uid, bCred.user.uid], { listingId }));
        const convSnap = await getDoc(doc(buyer.db, 'conversations', convId));
        expect(convSnap.exists()).toBe(true);
        await setDoc(
            doc(seller.db, 'conversations', convId, 'messages', uniqueId('m')),
            makeMessageDoc(sCred.user.uid, 'Meet at Vedavati gate at 5pm')
        );
        await setDoc(
            doc(buyer.db, 'conversations', convId, 'messages', uniqueId('m')),
            makeMessageDoc(bCred.user.uid, 'See you there!')
        );

        await postReview(buyer.db, bCred.user.uid, sCred.user.uid, { rating: 5 }, listingId);

        // Spark-only: no trigger updates a stored rating. The rating is
        // derived at read time from the reviews collection.
        const derived = await getDerivedRatingForTest(observer.db, sCred.user.uid);
        expect(derived.rating).toBe(5);
        expect(derived.totalReviews).toBe(1);

        // The stored docs carry no aggregate: the private users doc still
        // has its neutral rating, and the public profile has no rating field.
        const sellerPrivate = (await getDoc(doc(seller.db, 'users', sCred.user.uid))).data();
        expect(sellerPrivate?.rating).toBe(0);
        const sellerPublic = (await getDoc(doc(observer.db, 'publicProfiles', sCred.user.uid))).data();
        expect(sellerPublic?.rating).toBeUndefined();
    });

    it('Scenario 3: Multi-Vector Malicious Campus Outsider & Compromised-Client Attack Simulation', async () => {
        // Legitimate baseline setup
        const { actor: seller, credential: sCred } = await signUpClientUser(`s3.${uniqueId('u')}@college.edu.in`, PASS);
        const { actor: buyer, credential: bCred } = await signUpClientUser(`b3.${uniqueId('u')}@college.edu.in`, PASS);
        const { actor: maliciousEduIn, credential: mCred } = await signUpClientUser(`m3.${uniqueId('u')}@college.edu.in`, PASS);
        await Promise.all([sCred.user.getIdToken(true), bCred.user.getIdToken(true), mCred.user.getIdToken(true)]);

        await setDoc(doc(seller.db, 'users', sCred.user.uid), makeUserDoc(sCred.user.uid));
        await setDoc(doc(seller.db, 'consents', sCred.user.uid), makeConsentDoc());
        const listingId = uniqueId('lst');
        await setDoc(doc(seller.db, 'listings', listingId), makeListingDoc(sCred.user.uid));
        const convId = uniqueId('conv');
        // D2: buyer-initiated, anchored to the listing.
        await setDoc(doc(buyer.db, 'conversations', convId), makeConversationDoc([sCred.user.uid, bCred.user.uid], { listingId }));
        const buyerConvSnap = await getDoc(doc(buyer.db, 'conversations', convId));
        expect(buyerConvSnap.exists()).toBe(true);

        // 1. Unauthenticated attacker
        const anon = createClientActor('anon3');
        await expect(getDoc(doc(anon.db, 'users', sCred.user.uid))).rejects.toMatchObject({ code: 'permission-denied' });
        await expect(getDoc(doc(anon.db, 'listings', listingId))).rejects.toMatchObject({ code: 'permission-denied' });
        await expect(getDoc(doc(anon.db, 'publicProfiles', sCred.user.uid))).rejects.toMatchObject({ code: 'permission-denied' });
        await expect(getDoc(doc(anon.db, 'consents', sCred.user.uid))).rejects.toMatchObject({ code: 'permission-denied' });

        // 2. Outsider signup is NOT blocked at Auth (no blocking function on
        // Spark) — the account is created, but the Firestore rules deny
        // every read/write because the email is not .edu.in.
        for (const extEmail of ['attacker@gmail.com', 'attacker@college.edu.in.evil.com', 'attacker@evil-edu.in']) {
            expect((await signUpViaRest(extEmail, PASS)).ok).toBe(true);
            await expect(getAdminAuth().getUserByEmail(extEmail)).resolves.toMatchObject({
                email: extEmail.toLowerCase(),
            });
        }
        const { actor: outsider } = await signInClientUser('attacker@gmail.com', PASS);
        await expect(getDoc(doc(outsider.db, 'listings', listingId))).rejects.toMatchObject({ code: 'permission-denied' });
        await expect(
            setDoc(doc(outsider.db, 'listings', uniqueId('lst')), makeListingDoc(outsider.auth.currentUser!.uid))
        ).rejects.toMatchObject({ code: 'permission-denied' });

        // 3. Compromised campus user M attempts every cross-user/invariant violation
        await expect(getDoc(doc(maliciousEduIn.db, 'users', sCred.user.uid))).rejects.toMatchObject({ code: 'permission-denied' });
        await expect(updateDoc(doc(maliciousEduIn.db, 'listings', listingId), { price: 1 })).rejects.toMatchObject({ code: 'permission-denied' });
        await expect(deleteDoc(doc(seller.db, 'listings', listingId))).rejects.toMatchObject({ code: 'permission-denied' });
        await expect(
            setDoc(doc(maliciousEduIn.db, 'offers', uniqueId('o')), makeOfferDoc(bCred.user.uid, sCred.user.uid, listingId))
        ).rejects.toMatchObject({ code: 'permission-denied' });
        await expect(getDoc(doc(maliciousEduIn.db, 'conversations', convId))).rejects.toMatchObject({ code: 'permission-denied' });
        await expect(
            setDoc(doc(maliciousEduIn.db, 'bids', uniqueId('b')), { listingId, bidderId: mCred.user.uid, amount: 5000 })
        ).rejects.toMatchObject({ code: 'permission-denied' });
        // A user may write their OWN public profile (name/avatar/university
        // only), but never another user's, and never with reputation fields.
        await expect(
            setDoc(doc(maliciousEduIn.db, 'publicProfiles', sCred.user.uid), {
                name: 'Fake',
                avatar: '',
                university: 'Campus Member',
            })
        ).rejects.toMatchObject({ code: 'permission-denied' });
        await expect(
            setDoc(doc(maliciousEduIn.db, 'publicProfiles', mCred.user.uid), {
                name: 'Fake',
                avatar: '',
                university: 'Campus Member',
                rating: 5,
                totalReviews: 99,
            })
        ).rejects.toMatchObject({ code: 'permission-denied' });
        await expect(
            setDoc(doc(maliciousEduIn.db, 'reviews', uniqueId('r')), makeReviewDoc(mCred.user.uid, mCred.user.uid, listingId, { rating: 99 }))
        ).rejects.toMatchObject({ code: 'permission-denied' });
        await expect(getDocs(collection(maliciousEduIn.db, 'subscribers'))).rejects.toMatchObject({ code: 'permission-denied' });
        await expect(deleteDoc(doc(maliciousEduIn.db, 'consents', sCred.user.uid))).rejects.toMatchObject({ code: 'permission-denied' });
    });

    it('Scenario 4: Legacy Production Migration & Cutover (Pre-Hardening Users -> Backfill -> Hardened Enforcement)', async () => {
        const eduInEmails = [
            `leg1.${uniqueId('s4')}@college.edu.in`,
            `leg2.${uniqueId('s4')}@college.edu.in`,
            `leg3.${uniqueId('s4')}@college.edu.in`,
        ];
        const outsiderEmail = `out.${uniqueId('s4')}@gmail.com`;

        const legUsers = await Promise.all(
            eduInEmails.map((email) => getAdminAuth().createUser({ email, password: PASS }))
        );
        const outUser = await getAdminAuth().createUser({ email: outsiderEmail, password: PASS });

        for (const u of legUsers) {
            await getAdminDb().collection('users').doc(u.uid).set(
                makeUserDoc(u.uid, {
                    email: u.email,
                    phone: '9876500000',
                    hostel: 'Ganga',
                    roomNumber: '302',
                    rating: 4.2,
                    totalReviews: 5,
                })
            );
        }

        // Spark-only: there is no eduIn-claim backfill (no claim exists). The
        // only backfill is public-profiles, and legacy users are gated by
        // email_verified — set it here, as the verification flow would.
        for (const u of legUsers) {
            await getAdminAuth().updateUser(u.uid, { emailVerified: true });
        }
        expect((await runScript('scripts/backfill-public-profiles.ts')).exitCode).toBe(0);
        expect((await runScript('scripts/backfill-public-profiles.ts')).exitCode).toBe(0);

        // Legacy outsider remains unprivileged (non-campus email).
        const outRecord = await getAdminAuth().getUser(outUser.uid);
        expect(outRecord.email).toBe(outsiderEmail.toLowerCase());

        // Legacy campus users sign in, refresh token, pass rules & placeBid, and see zero PII on publicProfiles
        const { actor, credential } = await signInClientUser(eduInEmails[0], PASS);
        const tokenRes = await credential.user.getIdTokenResult(true);
        expect(tokenRes.claims.email_verified).toBe(true);
        expect(tokenRes.claims.email).toBe(eduInEmails[0].toLowerCase());

        const aucId = uniqueId('auc4');
        await getAdminDb().collection('listings').doc(aucId).set(makeAuctionListingDoc(legUsers[1].uid, { startingBid: 300 }));
        const bidRes = await placeBidTx(actor, { listingId: aucId, amount: 350 });
        expect(bidRes.amount).toBe(350);

        const pubSnap = await getDoc(doc(actor.db, 'publicProfiles', legUsers[1].uid));
        expect(pubSnap.exists()).toBe(true);
        // Spark-only: the public profile carries no stored rating (derived
        // at read) and no PII.
        expect(pubSnap.data()?.rating).toBeUndefined();
        expect(pubSnap.data()?.phone).toBeUndefined();
        expect(pubSnap.data()?.hostel).toBeUndefined();
        expect(pubSnap.data()?.name).toBeDefined();
        expect(pubSnap.data()?.university).toBe('Campus Member');
    });

    it('Scenario 5: Campus Rental Workflow (Rental Offer -> Decline -> Re-Offer -> Accept -> rented -> Review)', async () => {
        const { actor: seller, credential: sCred } = await signUpClientUser(`s5.${uniqueId('u')}@college.edu.in`, PASS);
        const { actor: buyer, credential: bCred } = await signUpClientUser(`b5.${uniqueId('u')}@college.edu.in`, PASS);
        await Promise.all([sCred.user.getIdToken(true), bCred.user.getIdToken(true)]);

        await setDoc(doc(seller.db, 'users', sCred.user.uid), makeUserDoc(sCred.user.uid));

        const listingId = uniqueId('rent');
        await setDoc(
            doc(seller.db, 'listings', listingId),
            makeListingDoc(sCred.user.uid, {
                listingType: 'rent',
                price: 150,
                rentalDuration: 'day',
                deposit: 500,
            })
        );

        const o1 = uniqueId('ro1');
        const o2 = uniqueId('ro2');
        await setDoc(
            doc(buyer.db, 'offers', o1),
            makeOfferDoc(bCred.user.uid, sCred.user.uid, listingId, {
                isRental: true,
                rentalStartDate: '2026-12-01',
                rentalEndDate: '2026-12-04',
                rentalDays: 3,
                offerPrice: 400,
            })
        );
        await updateDoc(doc(seller.db, 'offers', o1), { status: 'declined' });

        await setDoc(
            doc(buyer.db, 'offers', o2),
            makeOfferDoc(bCred.user.uid, sCred.user.uid, listingId, {
                isRental: true,
                rentalStartDate: '2026-12-01',
                rentalEndDate: '2026-12-04',
                rentalDays: 3,
                offerPrice: 450,
            })
        );
        // Spark-only: acceptance is a transaction that records the rental.
        const accepted = await acceptOfferTx(seller, { offerId: o2 });
        expect(accepted.status).toBe('rented');
        expect(accepted.soldPrice).toBe(450);
        expect((await getDoc(doc(buyer.db, 'listings', listingId))).data()?.status).toBe('rented');

        await postReview(buyer.db, bCred.user.uid, sCred.user.uid, { rating: 4 }, listingId);

        const derived = await getDerivedRatingForTest(buyer.db, sCred.user.uid);
        expect(derived.rating).toBe(4);
        expect(derived.totalReviews).toBe(1);
    });

    it('Scenario 6: Consent Preservation & Auth Session Lifecycle', async () => {
        const email = `S6.${uniqueId('User')}@college.EDU.IN`;
        const { actor, credential } = await signUpClientUser(email, PASS, 'Scenario Six');
        const uid = credential.user.uid;

        await setDoc(doc(actor.db, 'consents', uid), makeConsentDoc({ termsVersion: '2026-04-12' }));
        // D4: a version bump is a fresh acceptance with a server timestamp.
        await setDoc(doc(actor.db, 'consents', uid), makeConsentDoc({ termsVersion: '2026-11-01', privacyVersion: '2026-11-01' }));
        await expect(deleteDoc(doc(actor.db, 'consents', uid))).rejects.toMatchObject({ code: 'permission-denied' });

        // Check AuthProvider StoredUser contract excludes tokens
        const authProviderSrc = fs.readFileSync(
            path.resolve(process.cwd(), 'src/components/providers/AuthProvider.tsx'),
            'utf8'
        );
        expect(authProviderSrc).toContain('toStoredUser');
        expect(authProviderSrc).toContain("'stsTokenManager' in user");

        // Wrong password and unregistered email both fail login
        expect((await signInViaRest(email, 'WrongPass#2026!')).ok).toBe(false);
        expect((await signInViaRest(`missing.${uniqueId('s6')}@college.edu.in`, PASS)).ok).toBe(false);

        // Re-login succeeds; the token carries email_verified (the Spark
        // gate) and the user can create a subscriber entry.
        const loginRes = await signInClientUser(email, PASS);
        const tokenRes = await loginRes.credential.user.getIdTokenResult(true);
        expect(tokenRes.claims.email_verified).toBe(true);
        await addDoc(collection(loginRes.actor.db, 'subscribers'), {
            email: email.toLowerCase(),
            createdAt: new Date(),
        });
    });

    it('Scenario 7: Auction Time-Window Edge Transitions & Timestamp-Only Windows', async () => {
        const sellerId = uniqueId('s7');
        const { actor: buyer, credential: bCred } = await signUpClientUser(`b7.${uniqueId('u')}@college.edu.in`, PASS);
        await bCred.user.getIdToken(true);

        const futureTsId = uniqueId('fts');
        const pastTsId = uniqueId('pts');
        const liveTsId = uniqueId('live');
        const isoId = uniqueId('iso');
        const nanIsoId = uniqueId('nan');

        await getAdminDb().collection('listings').doc(futureTsId).set(
            makeAuctionListingDoc(sellerId, {
                auctionStartTime: Timestamp.fromMillis(Date.now() + 3600_000),
                auctionEndTime: Timestamp.fromMillis(Date.now() + 7200_000),
            })
        );
        await getAdminDb().collection('listings').doc(pastTsId).set(
            makeAuctionListingDoc(sellerId, {
                auctionStartTime: Timestamp.fromMillis(Date.now() - 7200_000),
                auctionEndTime: Timestamp.fromMillis(Date.now() - 1000),
            })
        );
        await getAdminDb().collection('listings').doc(liveTsId).set(
            makeAuctionListingDoc(sellerId, {
                auctionStartTime: Timestamp.fromMillis(Date.now() - 60_000),
                auctionEndTime: Timestamp.fromMillis(Date.now() + 3600_000),
                startingBid: 500,
            })
        );
        // ISO-string windows (legacy shape): the rules require Timestamps,
        // so no bid on these listings can ever pass the rules.
        await getAdminDb().collection('listings').doc(isoId).set(
            makeAuctionListingDoc(sellerId, {
                auctionStartTime: new Date(Date.now() - 60_000).toISOString(),
                auctionEndTime: new Date(Date.now() + 60_000).toISOString(),
                startingBid: 500,
            })
        );
        await getAdminDb().collection('listings').doc(nanIsoId).set(
            makeAuctionListingDoc(sellerId, {
                auctionStartTime: 'invalid-date',
                auctionEndTime: 'invalid-date',
            })
        );

        await expect(placeBidTx(buyer, { listingId: futureTsId, amount: 600 })).rejects.toThrow(
            /not started yet/
        );
        await expect(placeBidTx(buyer, { listingId: pastTsId, amount: 600 })).rejects.toThrow(
            /already ended/
        );
        await expect(placeBidTx(buyer, { listingId: isoId, amount: 600 })).rejects.toMatchObject({
            code: 'permission-denied',
        });
        await expect(placeBidTx(buyer, { listingId: nanIsoId, amount: 600 })).rejects.toThrow(
            /Auction window is invalid/
        );

        // A live Timestamp window accepts a bid.
        const okBid = await placeBidTx(buyer, { listingId: liveTsId, amount: 600 });
        expect(okBid.amount).toBe(600);

        // Simulate auction window closing -> next bid rejected
        await getAdminDb().collection('listings').doc(liveTsId).update({
            auctionEndTime: Timestamp.fromMillis(Date.now() - 1000),
        });
        await expect(placeBidTx(buyer, { listingId: liveTsId, amount: 700 })).rejects.toThrow(
            /already ended/
        );
    });

    it('Scenario 8: Production Web Hardening, PWA Installability & SEO Verification', async () => {
        const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')) as {
            dependencies: Record<string, string>;
        };
        expect(pkg.dependencies.next).toMatch(/\^?16\.(4\.6|[5-9]|[1-9]\d)|1[7-9]\./);

        const headerGroups = await nextConfig.headers!();
        const catchAll = headerGroups.find((g) => g.source === '/(.*)');
        expect(catchAll).toBeDefined();
        const headerKeys = catchAll!.headers.map((h) => h.key);
        expect(headerKeys).toEqual(
            expect.arrayContaining([
                'X-Frame-Options',
                'X-Content-Type-Options',
                'Referrer-Policy',
                'Permissions-Policy',
                'Strict-Transport-Security',
                'Content-Security-Policy',
            ])
        );
        expect(nextConfig.images?.remotePatterns?.map((p) => p.hostname)).toContain('swapsociety-12531.firebasestorage.app');

        const css = fs.readFileSync(path.resolve(process.cwd(), 'src/app/globals.css'), 'utf8');
        expect(css).not.toContain('fonts.googleapis.com');

        const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        const buf192 = fs.readFileSync(path.resolve(process.cwd(), 'public/icon-192.png'));
        const buf512 = fs.readFileSync(path.resolve(process.cwd(), 'public/icon-512.png'));
        expect(buf192.subarray(0, 8).equals(pngMagic)).toBe(true);
        expect(buf512.subarray(0, 8).equals(pngMagic)).toBe(true);
        expect(buf192.readUInt32BE(16)).toBe(192);
        expect(buf512.readUInt32BE(16)).toBe(512);

        const m = manifest();
        expect(m.icons?.some((i) => i.purpose === 'maskable' && i.src === '/icon-512.png')).toBe(true);

        process.env.NEXT_PUBLIC_SITE_URL = 'https://swapsociety.in';
        expect(robots().sitemap).toBe('https://swapsociety.in/sitemap.xml');
        const sitemapUrls = sitemap().map((s) => s.url);
        for (const priv of ['/messages', '/listing/create', '/offers', '/my-listings', '/profile']) {
            expect(sitemapUrls.some((u) => u.includes(priv))).toBe(false);
        }
        delete process.env.NEXT_PUBLIC_SITE_URL;
    });
});
