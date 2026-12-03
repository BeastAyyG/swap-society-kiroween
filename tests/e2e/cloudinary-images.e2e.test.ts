import { describe, it, expect, beforeAll, afterEach, afterAll, vi } from 'vitest';
import { doc, setDoc } from 'firebase/firestore';
import { signInWithEmailAndPassword } from 'firebase/auth';
import {
    assertEmulatorsReachable,
    getAdminDb,
    resetEmulators,
    signUpClientUser,
    type ClientActor,
} from '../helpers/emulator';
import { makeListingDoc, uniqueId } from '../helpers/fixtures';
import { uploadImageToCloudinary } from '@/lib/cloudinary';

const PASS = 'Campus#2026!';
const CLOUD_URL =
    'https://res.cloudinary.com/pkezloez/image/upload/v1760000000/swap-society/listings/test.jpg';
const DATA_URL =
    'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP75555555555555555555555';

// Spark-only: listing photos go to Cloudinary (free, no card) — never to
// Firebase Storage, which needs Blaze on this project. The upload itself is
// mocked here (no live Cloudinary call from tests); the listing write goes
// through the real createListing + the emulator rules, proving a Cloudinary
// URL is accepted in `images` and reads back.
describe('E2E-CI: Compressed Cloudinary listing photos', () => {
    let createListing: typeof import('@/lib/listings').createListing;
    let sharedAuth: NonNullable<typeof import('@/lib/firebase').auth>;
    const actors: ClientActor[] = [];

    beforeAll(async () => {
        await assertEmulatorsReachable();
        // The app's shared firebase.ts only connects to the emulators when
        // these flags are set, and only initializes when an API key is
        // present. The emulators do not validate the key, so a dummy value
        // is enough. Import AFTER stubbing, so the module reads them.
        vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', 'test-api-key');
        vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'swapsociety-12531');
        vi.stubEnv('NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN', 'swapsociety-12531.firebaseapp.com');
        vi.stubEnv('NEXT_PUBLIC_USE_FIREBASE_EMULATORS', 'true');
        vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME', 'pkezloez');
        vi.stubEnv('NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET', 'swap-society-listings');
        ({ createListing } = await import('@/lib/listings'));
        const firebase = await import('@/lib/firebase');
        if (!firebase.auth) throw new Error('shared auth did not initialize');
        sharedAuth = firebase.auth;
    });

    afterEach(async () => {
        await resetEmulators();
        vi.unstubAllGlobals();
        for (const actor of actors.splice(0)) {
            await actor.cleanup();
        }
    });

    afterAll(() => {
        vi.unstubAllEnvs();
    });

    async function signInSharedSeller() {
        const email = `seller.${uniqueId('s')}@college.edu.in`;
        const { actor, credential } = await signUpClientUser(email, PASS, 'Seller One');
        actors.push(actor);
        await credential.user.getIdToken(true);
        await signInWithEmailAndPassword(sharedAuth, email, PASS);
        return credential.user.uid;
    }

    function listingData(sellerId: string) {
        return {
            title: 'Test camera',
            description: 'A test listing with a Cloudinary photo.',
            category: 'electronics' as const,
            itemType: 'non-perishable' as const,
            condition: 'good' as const,
            listingType: 'sale' as const,
            price: 1500,
            quantity: 1,
            sellerId,
            hostel: 'Vedavati',
            sellerName: 'Seller One',
            sellerAvatar: '',
            sellerPhone: '9876543210',
            sellerUniversity: 'Campus Member',
            sellerRating: 0,
            status: 'active' as const,
        };
    }

    it('T1-CI-01: compress -> mocked Cloudinary upload -> createListing stores the secure_url', async () => {
        const fetchMock = vi.fn(async () => ({
            ok: true,
            json: async () => ({
                secure_url: CLOUD_URL,
                public_id: 'swap-society/listings/test',
            }),
        }));
        vi.stubGlobal('fetch', fetchMock);

        const blob = new Blob([new Uint8Array(100)], { type: 'image/jpeg' });
        const { secureUrl } = await uploadImageToCloudinary(blob, 'photo.jpg');
        expect(secureUrl).toBe(CLOUD_URL);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
        expect(url).toBe('https://api.cloudinary.com/v1_1/pkezloez/image/upload');
        expect((init.body as FormData).get('upload_preset')).toBe('swap-society-listings');
        expect((init.body as FormData).get('folder')).toBe('swap-society/listings');

        const sellerId = await signInSharedSeller();
        const newId = await createListing(listingData(sellerId), [], [], [secureUrl]);

        const snap = await getAdminDb().collection('listings').doc(newId).get();
        expect(snap.exists).toBe(true);
        expect(snap.data()?.images).toEqual([CLOUD_URL]);
        expect(snap.data()?.status).toBe('active');
    });

    it('T1-CI-02: without uploaded URLs the data-URL fallback still works (Cloudinary off)', async () => {
        const sellerId = await signInSharedSeller();
        const newId = await createListing(listingData(sellerId), [], [DATA_URL], []);

        const snap = await getAdminDb().collection('listings').doc(newId).get();
        expect(snap.exists).toBe(true);
        expect(snap.data()?.images).toEqual([DATA_URL]);
    });

    it('T1-CI-03: the rules still cap images at 1, even for Cloudinary URLs', async () => {
        const { actor, credential } = await signUpClientUser(
            `seller.${uniqueId('s')}@college.edu.in`,
            PASS,
            'Seller One'
        );
        actors.push(actor);
        await credential.user.getIdToken(true);

        const listingId = uniqueId('lst');
        const twoUrls = Array.from({ length: 2 }, (_, i) => `${CLOUD_URL.replace('test.jpg', `test${i}.jpg`)}`);
        await expect(
            setDoc(
                doc(actor.db, 'listings', listingId),
                makeListingDoc(credential.user.uid, { images: twoUrls })
            )
        ).rejects.toMatchObject({ code: 'permission-denied' });
    });
});
