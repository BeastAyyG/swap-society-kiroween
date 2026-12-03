import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { doc, setDoc, getDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import {
    assertEmulatorsReachable,
    getAdminDb,
    getDerivedRatingForTest,
    postReview,
    resetEmulators,
    signUpClientUser,
} from '../helpers/emulator';
import { makeUserDoc, uniqueId } from '../helpers/fixtures';

const PASS = 'Campus#2026!';

// Spark-only: there are NO Cloud Functions and NO triggers. The
// onReviewCreated and mirrorPublicProfile triggers are gone. A seller's
// rating is derived at read time from the reviews collection
// (getDerivedRatingForTest mirrors src/lib/reviews.ts getDerivedRating),
// and a public profile is written by its owner at save time (or by the
// backfill script), never by a trigger.
describe('E2E-F3 & E2E-F4: Derived Ratings & Owner-Written Public Profiles (Emulator)', () => {
    beforeAll(async () => {
        await assertEmulatorsReachable();
    });

    afterEach(async () => {
        await resetEmulators();
    });

    // =========================================================================
    // E2E-F3: Derived Rating from /reviews & /reviews Rules
    // =========================================================================
    describe('E2E-F3: derived rating & /reviews rules', () => {
        it('T1-F3-01: valid review creation is reflected in the derived rating (no stored aggregate)', async () => {
            const targetId = uniqueId('target');
            await getAdminDb().collection('users').doc(targetId).set(makeUserDoc(targetId, { rating: 0, totalReviews: 0 }));

            const { actor: reviewer, credential } = await signUpClientUser(`rev.${uniqueId('r')}@college.edu.in`, PASS);
            await credential.user.getIdToken(true);

            await postReview(reviewer.db, credential.user.uid, targetId, { rating: 5 });

            // Derived at read time from the reviews collection.
            const derived = await getDerivedRatingForTest(reviewer.db, targetId);
            expect(derived.rating).toBe(5);
            expect(derived.totalReviews).toBe(1);

            // No trigger updates any stored aggregate: the users doc keeps
            // its neutral rating, and there is no publicProfiles rating.
            const uData = (await getAdminDb().collection('users').doc(targetId).get()).data();
            expect(uData?.rating).toBe(0);
            expect(uData?.totalReviews).toBe(0);
            const pData = (await getAdminDb().collection('publicProfiles').doc(targetId).get()).data();
            expect(pData).toBeUndefined();
        });

        it('T1-F3-02: multiple reviews recompute exact rounded average rating', async () => {
            const targetId = uniqueId('target');
            await getAdminDb().collection('users').doc(targetId).set(makeUserDoc(targetId, { rating: 0, totalReviews: 0 }));

            const { actor: r1, credential: c1 } = await signUpClientUser(`r1.${uniqueId('r')}@college.edu.in`, PASS);
            const { actor: r2, credential: c2 } = await signUpClientUser(`r2.${uniqueId('r')}@college.edu.in`, PASS);
            await Promise.all([c1.user.getIdToken(true), c2.user.getIdToken(true)]);

            await postReview(r1.db, c1.user.uid, targetId, { rating: 5 });
            let derived = await getDerivedRatingForTest(r1.db, targetId);
            expect(derived.rating).toBe(5);
            expect(derived.totalReviews).toBe(1);

            await postReview(r2.db, c2.user.uid, targetId, { rating: 4 });
            derived = await getDerivedRatingForTest(r2.db, targetId);
            expect(derived.rating).toBe(4.5);
            expect(derived.totalReviews).toBe(2);
        });

        it('T1-F3-03: self-review (targetUserId === auth.uid) is denied with permission-denied', async () => {
            const { actor: user, credential } = await signUpClientUser(`self.${uniqueId('r')}@college.edu.in`, PASS);
            await credential.user.getIdToken(true);

            await expect(
                postReview(user.db, credential.user.uid, credential.user.uid, { rating: 5 })
            ).rejects.toMatchObject({ code: 'permission-denied' });
        });

        it('T1-F3-04: forged reviewerId (reviewerId !== auth.uid) is denied with permission-denied', async () => {
            const { actor: user, credential } = await signUpClientUser(`forge.${uniqueId('r')}@college.edu.in`, PASS);
            await credential.user.getIdToken(true);

            await expect(
                postReview(user.db, uniqueId('other_uid'), uniqueId('target'), { rating: 5 })
            ).rejects.toMatchObject({ code: 'permission-denied' });
        });

        it('T1-F3-05: reviews are immutable (update & delete denied even for author)', async () => {
            const targetId = uniqueId('target');
            await getAdminDb().collection('users').doc(targetId).set(makeUserDoc(targetId));

            const { actor: reviewer, credential } = await signUpClientUser(`imm.${uniqueId('r')}@college.edu.in`, PASS);
            await credential.user.getIdToken(true);

            const reviewId = await postReview(reviewer.db, credential.user.uid, targetId, { rating: 4 });

            await expect(updateDoc(doc(reviewer.db, 'reviews', reviewId), { rating: 1 })).rejects.toMatchObject({
                code: 'permission-denied',
            });
            await expect(deleteDoc(doc(reviewer.db, 'reviews', reviewId))).rejects.toMatchObject({
                code: 'permission-denied',
            });
        });

        it('T2-F3-01: rating numeric boundaries (1 & 5 succeed; 0, 0.99, 5.01, 99 fail)', async () => {
            const targetId = uniqueId('target');
            await getAdminDb().collection('users').doc(targetId).set(makeUserDoc(targetId));

            const { actor: reviewer, credential } = await signUpClientUser(`bnd.${uniqueId('r')}@college.edu.in`, PASS);
            await credential.user.getIdToken(true);

            for (const bad of [0, 0.99, 5.01, 99]) {
                await expect(
                    postReview(reviewer.db, credential.user.uid, targetId, { rating: bad })
                ).rejects.toMatchObject({ code: 'permission-denied' });
            }

            await postReview(reviewer.db, credential.user.uid, targetId, { rating: 1 });
            await postReview(reviewer.db, credential.user.uid, targetId, { rating: 5 });

            const derived = await getDerivedRatingForTest(reviewer.db, targetId);
            expect(derived.rating).toBe(3);
            expect(derived.totalReviews).toBe(2);
        });

        it('T2-F3-02: missing or non-string targetUserId fails with permission-denied', async () => {
            const { actor: reviewer, credential } = await signUpClientUser(`badtgt.${uniqueId('r')}@college.edu.in`, PASS);
            await credential.user.getIdToken(true);

            await expect(
                setDoc(doc(reviewer.db, 'reviews', uniqueId('rev')), {
                    reviewerId: credential.user.uid,
                    targetUserId: 12345,
                    rating: 5,
                    comment: 'Bad target type',
                })
            ).rejects.toMatchObject({ code: 'permission-denied' });

            await expect(
                setDoc(doc(reviewer.db, 'reviews', uniqueId('rev')), {
                    reviewerId: credential.user.uid,
                    rating: 5,
                    comment: 'Missing target',
                })
            ).rejects.toMatchObject({ code: 'permission-denied' });
        });

        it('T2-F3-03: average rating is the exact mean of the reviews (5, 4, 4 -> 13/3)', async () => {
            const targetId = uniqueId('target');
            await getAdminDb().collection('users').doc(targetId).set(makeUserDoc(targetId));

            const { actor: reviewer, credential } = await signUpClientUser(`avg.${uniqueId('r')}@college.edu.in`, PASS);
            await credential.user.getIdToken(true);

            for (const rating of [5, 4, 4]) {
                await postReview(reviewer.db, credential.user.uid, targetId, { rating });
            }

            // The derived rating is the exact mean (the client does not
            // round; the display rounds to 1 decimal). 13/3 = 4.333...
            const derived = await getDerivedRatingForTest(reviewer.db, targetId);
            expect(derived.rating).toBeCloseTo(13 / 3, 10);
            expect(derived.totalReviews).toBe(3);
        });

        it('T2-F3-04: review for targetUserId without existing /users doc succeeds (no trigger to crash)', async () => {
            const missingTargetId = uniqueId('missing_target');
            const { actor: reviewer, credential } = await signUpClientUser(`ghost.${uniqueId('r')}@college.edu.in`, PASS);
            await credential.user.getIdToken(true);

            const reviewId = await postReview(reviewer.db, credential.user.uid, missingTargetId, { rating: 5 });

            // A review for a real user works cleanly too.
            const realTargetId = uniqueId('real_target');
            await getAdminDb().collection('users').doc(realTargetId).set(makeUserDoc(realTargetId));
            await postReview(reviewer.db, credential.user.uid, realTargetId, { rating: 4 });

            const derived = await getDerivedRatingForTest(reviewer.db, realTargetId);
            expect(derived.rating).toBe(4);
            expect(derived.totalReviews).toBe(1);

            const createdReviewSnap = await getAdminDb().collection('reviews').doc(reviewId).get();
            expect(createdReviewSnap.exists).toBe(true);
            expect(createdReviewSnap.data()?.rating).toBe(5);
            const missingUserSnap = await getAdminDb().collection('users').doc(missingTargetId).get();
            expect(missingUserSnap.exists).toBe(false);
        });

        it('T2-F3-05: empty comment and 1000-char comment both succeed and are reflected in the derived rating', async () => {
            const targetId = uniqueId('target');
            await getAdminDb().collection('users').doc(targetId).set(makeUserDoc(targetId));

            const { actor: reviewer, credential } = await signUpClientUser(`cmt.${uniqueId('r')}@college.edu.in`, PASS);
            await credential.user.getIdToken(true);

            await postReview(reviewer.db, credential.user.uid, targetId, { rating: 5, comment: '' });
            await postReview(reviewer.db, credential.user.uid, targetId, { rating: 3, comment: 'x'.repeat(1000) });

            const derived = await getDerivedRatingForTest(reviewer.db, targetId);
            expect(derived.rating).toBe(4);
            expect(derived.totalReviews).toBe(2);
        });
    });

    // =========================================================================
    // E2E-F4: Owner-Written Public Profiles & /users /publicProfiles Rules
    // =========================================================================
    describe('E2E-F4: owner-written publicProfiles & /users /publicProfiles rules', () => {
        it('T1-F4-01: owner writes /publicProfiles/{uid} directly (display fields only, F8)', async () => {
            const { actor: user, credential } = await signUpClientUser(`alice.${uniqueId('u')}@college.edu.in`, PASS);
            await credential.user.getIdToken(true);

            await setDoc(
                doc(user.db, 'users', credential.user.uid),
                makeUserDoc(credential.user.uid, {
                    name: 'Alice Public',
                    university: 'Campus Member',
                })
            );

            // Spark-only: no mirror trigger — the owner writes the public
            // profile at save time (as src/app/profile/page.tsx does).
            await setDoc(doc(user.db, 'publicProfiles', credential.user.uid), {
                name: 'Alice Public',
                avatar: '',
                university: 'Campus Member',
            });

            const pub = (await getDoc(doc(user.db, 'publicProfiles', credential.user.uid))).data();
            expect(pub?.name).toBe('Alice Public');
            expect(pub?.university).toBe('Campus Member');
            // F8: rating/totalReviews are derived at read, never stored.
            expect(pub?.rating).toBeUndefined();
            expect(pub?.totalReviews).toBeUndefined();
        });

        it('T1-F4-02: updating /users/{uid} does NOT sync to /publicProfiles/{uid} (no trigger); the owner re-writes the profile', async () => {
            const { actor: user, credential } = await signUpClientUser(`sync.${uniqueId('u')}@college.edu.in`, PASS);
            await credential.user.getIdToken(true);

            await setDoc(doc(user.db, 'users', credential.user.uid), makeUserDoc(credential.user.uid, { name: 'Before' }));
            await setDoc(doc(user.db, 'publicProfiles', credential.user.uid), {
                name: 'Before',
                avatar: '',
                university: 'Campus Member',
            });

            await updateDoc(doc(user.db, 'users', credential.user.uid), {
                name: 'After Update',
                avatar: 'https://api.dicebear.com/7.x/initials/svg?seed=After',
            });

            // The public profile is decoupled from the private doc.
            let pub = (await getDoc(doc(user.db, 'publicProfiles', credential.user.uid))).data();
            expect(pub?.name).toBe('Before');
            expect(pub?.avatar).toBe('');

            // The owner re-writes the public profile at save time.
            await setDoc(doc(user.db, 'publicProfiles', credential.user.uid), {
                name: 'After Update',
                avatar: 'https://api.dicebear.com/7.x/initials/svg?seed=After',
                university: 'Campus Member',
            });
            pub = (await getDoc(doc(user.db, 'publicProfiles', credential.user.uid))).data();
            expect(pub?.name).toBe('After Update');
            expect(pub?.avatar).toBe('https://api.dicebear.com/7.x/initials/svg?seed=After');
        });

        it('T1-F4-03: /publicProfiles/{uid} contains zero forbidden PII fields', async () => {
            const { actor: user, credential } = await signUpClientUser(`pii.${uniqueId('u')}@college.edu.in`, PASS);
            await credential.user.getIdToken(true);

            await setDoc(
                doc(user.db, 'users', credential.user.uid),
                makeUserDoc(credential.user.uid, {
                    email: 'secret@college.edu.in',
                    phone: '9998887776',
                    hostel: 'Vedavati',
                    roomNumber: '404',
                    wishlist: ['item_1'],
                })
            );

            await setDoc(doc(user.db, 'publicProfiles', credential.user.uid), {
                name: 'PII User',
                avatar: '',
                university: 'Campus Member',
            });

            const pub = (await getDoc(doc(user.db, 'publicProfiles', credential.user.uid))).data();
            expect(pub?.email).toBeUndefined();
            expect(pub?.phone).toBeUndefined();
            expect(pub?.hostel).toBeUndefined();
            expect(pub?.roomNumber).toBeUndefined();
            expect(pub?.wishlist).toBeUndefined();
        });

        it('T1-F4-04: other campus user can read /publicProfiles/{A} but is denied reading /users/{A}', async () => {
            const { actor: userA, credential: credA } = await signUpClientUser(`a.${uniqueId('u')}@college.edu.in`, PASS);
            const { actor: userB, credential: credB } = await signUpClientUser(`b.${uniqueId('u')}@college.edu.in`, PASS);
            await Promise.all([credA.user.getIdToken(true), credB.user.getIdToken(true)]);

            await setDoc(doc(userA.db, 'users', credA.user.uid), makeUserDoc(credA.user.uid, { name: 'Seller A' }));
            await setDoc(doc(userA.db, 'publicProfiles', credA.user.uid), {
                name: 'Seller A',
                avatar: '',
                university: 'Campus Member',
            });

            const pubSnap = await getDoc(doc(userB.db, 'publicProfiles', credA.user.uid));
            expect(pubSnap.exists()).toBe(true);
            expect(pubSnap.data()?.name).toBe('Seller A');

            await expect(getDoc(doc(userB.db, 'users', credA.user.uid))).rejects.toMatchObject({
                code: 'permission-denied',
            });
        });

        it('T1-F4-05: owner write on own /publicProfiles/{uid} with valid fields succeeds; forged reputation fields and other-user writes are denied', async () => {
            const { actor: user, credential } = await signUpClientUser(`ro.${uniqueId('u')}@college.edu.in`, PASS);
            const { credential: oCred } = await signUpClientUser(`ro2.${uniqueId('u')}@college.edu.in`, PASS);
            await Promise.all([credential.user.getIdToken(true), oCred.user.getIdToken(true)]);

            // Owner write with exactly the allowed fields succeeds.
            await setDoc(doc(user.db, 'publicProfiles', credential.user.uid), {
                name: 'Real Name',
                avatar: '',
                university: 'Campus Member',
            });
            const pub = (await getDoc(doc(user.db, 'publicProfiles', credential.user.uid))).data();
            expect(pub?.name).toBe('Real Name');

            // Forged reputation fields are denied.
            await expect(
                setDoc(doc(user.db, 'publicProfiles', credential.user.uid), {
                    name: 'Forged',
                    avatar: '',
                    university: 'Campus Member',
                    rating: 5,
                    totalReviews: 99,
                })
            ).rejects.toMatchObject({ code: 'permission-denied' });

            // Writing another user's public profile is denied.
            await expect(
                setDoc(doc(user.db, 'publicProfiles', oCred.user.uid), {
                    name: 'Forged',
                    avatar: '',
                    university: 'Campus Member',
                })
            ).rejects.toMatchObject({ code: 'permission-denied' });
        });

        it('T2-F4-01: updating ONLY private PII on /users/{uid} does not leak PII to /publicProfiles/{uid}', async () => {
            const { actor: user, credential } = await signUpClientUser(`piionly.${uniqueId('u')}@college.edu.in`, PASS);
            await credential.user.getIdToken(true);

            await setDoc(doc(user.db, 'users', credential.user.uid), makeUserDoc(credential.user.uid, { name: 'Clean' }));
            await setDoc(doc(user.db, 'publicProfiles', credential.user.uid), {
                name: 'Clean',
                avatar: '',
                university: 'Campus Member',
            });

            // Update private PII fields only.
            await updateDoc(doc(user.db, 'users', credential.user.uid), {
                phone: '7776665554',
                hostel: 'Ganga A',
                roomNumber: '201',
                wishlist: ['secret_item'],
            });

            // The public profile is untouched and carries no PII.
            const pub = (await getDoc(doc(user.db, 'publicProfiles', credential.user.uid))).data();
            expect(pub?.name).toBe('Clean');
            expect(pub?.email).toBeUndefined();
            expect(pub?.phone).toBeUndefined();
            expect(pub?.hostel).toBeUndefined();
            expect(pub?.roomNumber).toBeUndefined();
            expect(pub?.wishlist).toBeUndefined();
        });

        it('T2-F4-02: deleting /users/{uid} via Admin SDK does not cascade to /publicProfiles/{uid} (independent docs)', async () => {
            const uid = uniqueId('del_u');
            await getAdminDb().collection('users').doc(uid).set(makeUserDoc(uid, { name: 'ToDelete' }));
            await getAdminDb().collection('publicProfiles').doc(uid).set({
                name: 'ToDelete',
                avatar: '',
                university: 'Campus Member',
            });

            await getAdminDb().collection('users').doc(uid).delete();

            // The public profile survives (no trigger deletes it).
            const pubSnap = await getAdminDb().collection('publicProfiles').doc(uid).get();
            expect(pubSnap.exists).toBe(true);
            expect(pubSnap.data()?.name).toBe('ToDelete');

            // A fresh user can still write their own public profile.
            const uid2 = uniqueId('after_del');
            await getAdminDb().collection('users').doc(uid2).set(makeUserDoc(uid2, { name: 'Healthy' }));
            await getAdminDb().collection('publicProfiles').doc(uid2).set({
                name: 'Healthy',
                avatar: '',
                university: 'Campus Member',
            });
            const pub2 = await getAdminDb().collection('publicProfiles').doc(uid2).get();
            expect(pub2.exists).toBe(true);
            expect(pub2.data()?.name).toBe('Healthy');
        });

        it('T2-F4-03: deleting own /users/{uid} from client is denied with permission-denied', async () => {
            const { actor: user, credential } = await signUpClientUser(`nodel.${uniqueId('u')}@college.edu.in`, PASS);
            await credential.user.getIdToken(true);

            await setDoc(doc(user.db, 'users', credential.user.uid), makeUserDoc(credential.user.uid));
            await expect(deleteDoc(doc(user.db, 'users', credential.user.uid))).rejects.toMatchObject({
                code: 'permission-denied',
            });
        });

        it('T2-F4-04: partial /users/{uid} document — owner writes a complete public profile with safe defaults', async () => {
            const { actor: user, credential } = await signUpClientUser(`part.${uniqueId('u')}@college.edu.in`, PASS);
            await credential.user.getIdToken(true);

            await setDoc(doc(user.db, 'users', credential.user.uid), { name: 'Kiran' });
            await setDoc(doc(user.db, 'publicProfiles', credential.user.uid), {
                name: 'Kiran',
                avatar: '',
                university: 'Campus Member',
            });
            const pub = (await getDoc(doc(user.db, 'publicProfiles', credential.user.uid))).data();

            expect(pub?.name).toBe('Kiran');
            expect(pub?.avatar).toBe('');
            expect(pub?.university).toBe('Campus Member');
            // F8: no reputation values are invented — they are derived at read.
            expect(pub?.rating).toBeUndefined();
            expect(pub?.totalReviews).toBeUndefined();
        });

        it('T2-F4-05: owner creates /users/{uid} without explicit uid field in document body', async () => {
            const { actor: user, credential } = await signUpClientUser(`nouid.${uniqueId('u')}@college.edu.in`, PASS);
            await credential.user.getIdToken(true);

            await setDoc(doc(user.db, 'users', credential.user.uid), {
                name: 'NoUidBody',
                email: `${credential.user.uid}@college.edu.in`,
            });
            const snap = await getDoc(doc(user.db, 'users', credential.user.uid));
            expect(snap.exists()).toBe(true);
            expect(snap.data()?.name).toBe('NoUidBody');
        });
    });
});
