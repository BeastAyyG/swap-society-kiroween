import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import {
    assertEmulatorsReachable,
    getAdminDb,
    resetEmulators,
    runScript,
} from '../helpers/emulator';
import { makeUserDoc, uniqueId } from '../helpers/fixtures';

const PROFILE_BACKFILL_SCRIPT = 'scripts/backfill-public-profiles.ts';

// Spark-only: the backfill-edu-in-claims.ts script and its E2E-F5 tests are
// obsolete — there is no `eduIn` claim on Spark (the gate is the token email
// + email_verified). The only backfill is public-profiles (E2E-F6), and it
// writes ONLY { name, avatar, university, updatedAt }: there is no stored
// rating/totalReviews — a user's rating is derived at read time from the
// reviews collection.
describe('E2E-F6: Backfill Public Profiles CLI Script (Emulator)', () => {
    beforeAll(async () => {
        await assertEmulatorsReachable();
    });

    afterEach(async () => {
        await resetEmulators();
    });

    // =========================================================================
    // E2E-F6: backfill-public-profiles.ts
    // =========================================================================
    describe('E2E-F6: backfill-public-profiles.ts', () => {
        it('T1-F6-01: creates /publicProfiles/{uid} for every /users/{uid} document', async () => {
            const ids = [uniqueId('u1'), uniqueId('u2'), uniqueId('u3')];
            for (const uid of ids) {
                await getAdminDb().collection('users').doc(uid).set(makeUserDoc(uid, { name: `Name ${uid}` }));
            }

            const res = await runScript(PROFILE_BACKFILL_SCRIPT);
            expect(res.exitCode).toBe(0);

            for (const uid of ids) {
                const pubSnap = await getAdminDb().collection('publicProfiles').doc(uid).get();
                expect(pubSnap.exists).toBe(true);
                expect(pubSnap.data()?.name).toBe(`Name ${uid}`);
            }
        });

        it('T1-F6-02: strips all PII fields (email, phone, hostel, roomNumber, wishlist)', async () => {
            const uid = uniqueId('pii');
            await getAdminDb()
                .collection('users')
                .doc(uid)
                .set(
                    makeUserDoc(uid, {
                        email: 'leak@college.edu.in',
                        phone: '9876543210',
                        hostel: 'Vedavati',
                        roomNumber: 'B-412',
                        wishlist: ['item_1'],
                    })
                );

            const res = await runScript(PROFILE_BACKFILL_SCRIPT);
            expect(res.exitCode).toBe(0);

            const pub = (await getAdminDb().collection('publicProfiles').doc(uid).get()).data();
            expect(pub?.email).toBeUndefined();
            expect(pub?.phone).toBeUndefined();
            expect(pub?.hostel).toBeUndefined();
            expect(pub?.roomNumber).toBeUndefined();
            expect(pub?.wishlist).toBeUndefined();
        });

        it('T1-F6-03: does NOT copy rating or totalReviews (derived at read, never stored)', async () => {
            const uid = uniqueId('stats');
            await getAdminDb().collection('users').doc(uid).set(makeUserDoc(uid, { rating: 4.3, totalReviews: 7 }));

            const res = await runScript(PROFILE_BACKFILL_SCRIPT);
            expect(res.exitCode).toBe(0);

            const pub = (await getAdminDb().collection('publicProfiles').doc(uid).get()).data();
            expect(pub?.name).toBeDefined();
            expect(pub?.rating).toBeUndefined();
            expect(pub?.totalReviews).toBeUndefined();
        });

        it('T1-F6-04: is idempotent across repeated executions', async () => {
            const uid = uniqueId('idem');
            await getAdminDb().collection('users').doc(uid).set(makeUserDoc(uid, { name: 'Idem Student', rating: 4.5, totalReviews: 2 }));

            const run1 = await runScript(PROFILE_BACKFILL_SCRIPT);
            const run2 = await runScript(PROFILE_BACKFILL_SCRIPT);
            expect(run1.exitCode).toBe(0);
            expect(run2.exitCode).toBe(0);

            const snap = await getAdminDb().collection('publicProfiles').get();
            expect(snap.size).toBe(1);
            expect(snap.docs[0].data().name).toBe('Idem Student');
        });

        it('T1-F6-05: handles missing optional fields with safe defaults', async () => {
            const uid = uniqueId('min');
            await getAdminDb().collection('users').doc(uid).set({ name: 'Ananya' });

            const res = await runScript(PROFILE_BACKFILL_SCRIPT);
            expect(res.exitCode).toBe(0);

            const pub = (await getAdminDb().collection('publicProfiles').doc(uid).get()).data();
            expect(pub?.name).toBe('Ananya');
            expect(pub?.avatar).toBe('');
            expect(pub?.university).toBe('');
            expect(pub?.rating).toBeUndefined();
            expect(pub?.totalReviews).toBeUndefined();
        });

        it('T2-F6-01: allowlist projection omits unknown extra PII keys (aadhaar, address, pan) and reputation fields', async () => {
            const uid = uniqueId('extra');
            await getAdminDb().collection('users').doc(uid).set({
                ...makeUserDoc(uid),
                aadhaar: '1234-5678-9012',
                address: 'Room 12, Block A',
                pan: 'ABCDE1234F',
            });

            const res = await runScript(PROFILE_BACKFILL_SCRIPT);
            expect(res.exitCode).toBe(0);

            const pub = (await getAdminDb().collection('publicProfiles').doc(uid).get()).data() ?? {};
            expect(Object.keys(pub).sort()).toEqual(['avatar', 'name', 'university', 'updatedAt']);
            expect(pub.aadhaar).toBeUndefined();
            expect(pub.address).toBeUndefined();
            expect(pub.pan).toBeUndefined();
        });

        it('T2-F6-02: updates stale /publicProfiles/{uid} when /users/{uid}.name changes', async () => {
            const uid = uniqueId('stale');
            await getAdminDb().collection('users').doc(uid).set(makeUserDoc(uid, { name: 'Old Name' }));
            await runScript(PROFILE_BACKFILL_SCRIPT);

            await getAdminDb().collection('users').doc(uid).update({ name: 'New Name' });
            const res2 = await runScript(PROFILE_BACKFILL_SCRIPT);
            expect(res2.exitCode).toBe(0);

            const pub = (await getAdminDb().collection('publicProfiles').doc(uid).get()).data();
            expect(pub?.name).toBe('New Name');
        });

        it('T2-F6-03: malformed numeric stats (NaN, negative) are not copied to the public profile', async () => {
            const uid = uniqueId('nan');
            await getAdminDb().collection('users').doc(uid).set({
                name: 'Malformed Stats',
                rating: Number.NaN,
                totalReviews: -5,
            });

            const res = await runScript(PROFILE_BACKFILL_SCRIPT);
            expect(res.exitCode).toBe(0);

            const pub = (await getAdminDb().collection('publicProfiles').doc(uid).get()).data();
            expect(pub?.name).toBe('Malformed Stats');
            expect(pub?.rating).toBeUndefined();
            expect(pub?.totalReviews).toBeUndefined();
        });

        it('T2-F6-04: exits cleanly with code 0 when /users collection is empty', async () => {
            const res = await runScript(PROFILE_BACKFILL_SCRIPT);
            expect(res.exitCode).toBe(0);
            const snap = await getAdminDb().collection('publicProfiles').get();
            expect(snap.size).toBe(0);
        });

        it('T2-F6-05: handles > 500 /users documents cleanly without exceeding Firestore 500-op batch limit', async () => {
            const db = getAdminDb();
            const totalDocs = 510;
            const firstBatch = db.batch();
            for (let i = 0; i < 400; i += 1) {
                const uid = `bulk_${i}`;
                firstBatch.set(db.collection('users').doc(uid), { name: `Bulk ${i}`, email: `${uid}@college.edu.in` });
            }
            await firstBatch.commit();

            const secondBatch = db.batch();
            for (let i = 400; i < totalDocs; i += 1) {
                const uid = `bulk_${i}`;
                secondBatch.set(db.collection('users').doc(uid), { name: `Bulk ${i}`, email: `${uid}@college.edu.in` });
            }
            await secondBatch.commit();

            const res = await runScript(PROFILE_BACKFILL_SCRIPT);
            expect(res.exitCode).toBe(0);

            const pubCount = (await db.collection('publicProfiles').count().get()).data().count;
            expect(pubCount).toBe(totalDocs);
        });
    });
});
