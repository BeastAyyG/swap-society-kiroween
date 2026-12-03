import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import {
    initializeTestEnvironment,
    assertFails,
    assertSucceeds,
    type RulesTestEnvironment,
    type RulesTestContext,
} from '@firebase/rules-unit-testing';
import {
    initializeApp as initializeAdminApp,
    getApps as getAdminApps,
    type App as AdminApp,
} from 'firebase-admin/app';
import { getAuth as getAdminAuthSdk, type Auth as AdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestoreSdk, type Firestore as AdminFirestore } from 'firebase-admin/firestore';
import {
    initializeApp,
    deleteApp,
    type FirebaseApp,
} from 'firebase/app';
import {
    getAuth,
    connectAuthEmulator,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    updateProfile,
    type Auth,
    type UserCredential,
} from 'firebase/auth';
import {
    getFirestore,
    connectFirestoreEmulator,
    terminate,
    doc,
    collection,
    setDoc,
    getDoc,
    getDocs,
    query,
    where,
    orderBy,
    limit,
    runTransaction,
    serverTimestamp,
    Timestamp,
    type Firestore,
} from 'firebase/firestore';
import { makeListingDoc, uniqueId } from './fixtures';

// Spark-only: the e2e suite runs against the Auth + Firestore emulators
// ONLY. There is no Functions emulator (no Cloud Functions on the Spark
// plan), and no `eduIn` custom claim anywhere. The edu.in gate is the token
// itself — the email must end .edu.in AND email_verified must be
// true — so test users are verified via the Admin SDK (mirroring the user
// clicking the verification link) and rules-test contexts carry
// { email, email_verified } as their token claims.

export const PROJECT_ID = 'swapsociety-12531';
export const API_KEY = 'demo-api-key';

function assertLoopbackHostPort(envName: string, defaultVal: string): { host: string; port: number; raw: string } {
    const raw = (process.env[envName] || defaultVal).trim();
    const lastColon = raw.lastIndexOf(':');
    if (lastColon <= 0) {
        throw new Error(`Unsafe or invalid ${envName}="${raw}" — expected host:port`);
    }
    const host = raw.slice(0, lastColon).toLowerCase();
    const port = Number(raw.slice(lastColon + 1));
    if ((host !== '127.0.0.1' && host !== 'localhost') || !Number.isInteger(port) || port <= 0) {
        throw new Error(
            `SECURITY GUARD: ${envName}="${raw}" must point to loopback (127.0.0.1 or localhost) — refusing to touch live Firebase`
        );
    }
    process.env[envName] = raw;
    return { host, port, raw };
}

const authGuard = assertLoopbackHostPort('FIREBASE_AUTH_EMULATOR_HOST', '127.0.0.1:9099');
const firestoreGuard = assertLoopbackHostPort('FIRESTORE_EMULATOR_HOST', '127.0.0.1:8080');

process.env.GCLOUD_PROJECT = PROJECT_ID;
process.env.GOOGLE_CLOUD_PROJECT = PROJECT_ID;

export const AUTH_HOST = authGuard.host;
export const AUTH_PORT = authGuard.port;
export const AUTH_EMULATOR_ORIGIN = `http://${authGuard.raw}`;

export const FIRESTORE_HOST = firestoreGuard.host;
export const FIRESTORE_PORT = firestoreGuard.port;
export const FIRESTORE_EMULATOR_ORIGIN = `http://${firestoreGuard.raw}`;

export { assertFails, assertSucceeds };
export type { RulesTestEnvironment, RulesTestContext };

const ADMIN_APP_NAME = 'e2e-admin';
const activeClientApps = new Set<FirebaseApp>();
const activeClientFirestores = new Set<Firestore>();

export function getAdminApp(): AdminApp {
    const existing = getAdminApps().find((a) => a.name === ADMIN_APP_NAME);
    if (existing) return existing;
    return initializeAdminApp({ projectId: PROJECT_ID }, ADMIN_APP_NAME);
}

export function getAdminAuth(): AdminAuth {
    return getAdminAuthSdk(getAdminApp());
}

export function getAdminDb(): AdminFirestore {
    return getAdminFirestoreSdk(getAdminApp());
}

export async function initRulesTestEnv(): Promise<RulesTestEnvironment> {
    const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
    const rules = fs.readFileSync(rulesPath, 'utf8');
    return initializeTestEnvironment({
        projectId: PROJECT_ID,
        firestore: {
            host: FIRESTORE_HOST,
            port: FIRESTORE_PORT,
            rules,
        },
    });
}

// ── Rules-test contexts (token-based edu.in gate) ──────────────────────────
// The rules read request.auth.token.email and .email_verified directly.
// There is no `eduIn` claim. A verified campus user carries both; a non-campus
// user carries a non-campus email; an unverified campus user carries the campus
// email with email_verified: false.
export function eduInContext(
    testEnv: RulesTestEnvironment,
    uid: string,
    email?: string,
    extraClaims: Record<string, unknown> = {}
): RulesTestContext {
    return testEnv.authenticatedContext(uid, {
        email: email ?? `${uid}@college.edu.in`,
        email_verified: true,
        ...extraClaims,
    });
}

export function nonEduInContext(
    testEnv: RulesTestEnvironment,
    uid: string,
    email?: string,
    extraClaims: Record<string, unknown> = {}
): RulesTestContext {
    return testEnv.authenticatedContext(uid, {
        email: email ?? `${uid}@gmail.com`,
        email_verified: true,
        ...extraClaims,
    });
}

export function unverifiedEduInContext(
    testEnv: RulesTestEnvironment,
    uid: string,
    email?: string,
    extraClaims: Record<string, unknown> = {}
): RulesTestContext {
    return testEnv.authenticatedContext(uid, {
        email: email ?? `${uid}@college.edu.in`,
        email_verified: false,
        ...extraClaims,
    });
}

export function unauthContext(testEnv: RulesTestEnvironment): RulesTestContext {
    return testEnv.unauthenticatedContext();
}

// Fix 3: seed the server-side bidding flag for tests that place bids.
// The flag lives in /config/bidding (enabled == true); it is written with
// the Admin SDK, which bypasses the rules that forbid client writes.
export async function seedBiddingEnabled(): Promise<void> {
    await getAdminDb().collection('config').doc('bidding').set({ enabled: true });
}

export async function clearFirestore(testEnv?: RulesTestEnvironment): Promise<void> {
    if (testEnv) {
        await testEnv.clearFirestore();
        return;
    }
    const url = `${FIRESTORE_EMULATOR_ORIGIN}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
    const res = await fetch(url, { method: 'DELETE' });
    if (!res.ok) {
        throw new Error(`Failed to clear Firestore emulator (${res.status}): ${await res.text()}`);
    }
}

export async function clearAuthAccounts(): Promise<void> {
    const url = `${AUTH_EMULATOR_ORIGIN}/emulator/v1/projects/${PROJECT_ID}/accounts`;
    const res = await fetch(url, { method: 'DELETE' });
    if (!res.ok) {
        throw new Error(`Failed to clear Auth emulator accounts (${res.status}): ${await res.text()}`);
    }
}

export interface ClientActor {
    app: FirebaseApp;
    auth: Auth;
    db: Firestore;
    cleanup: () => Promise<void>;
}

export function createClientActor(namePrefix = 'actor'): ClientActor {
    const appName = `${namePrefix}-${randomUUID().slice(0, 8)}`;
    const app = initializeApp(
        {
            apiKey: API_KEY,
            projectId: PROJECT_ID,
            authDomain: `${PROJECT_ID}.firebaseapp.com`,
        },
        appName
    );
    const auth = getAuth(app);
    connectAuthEmulator(auth, AUTH_EMULATOR_ORIGIN, { disableWarnings: true });

    const db = getFirestore(app);
    connectFirestoreEmulator(db, FIRESTORE_HOST, FIRESTORE_PORT);

    activeClientApps.add(app);
    activeClientFirestores.add(db);

    const cleanup = async () => {
        activeClientFirestores.delete(db);
        activeClientApps.delete(app);
        try {
            await terminate(db);
        } catch {
            // ignore if already terminated
        }
        try {
            await deleteApp(app);
        } catch {
            // ignore if already deleted
        }
    };

    return { app, auth, db, cleanup };
}

// Verify a test user's mailbox via the Admin SDK (mirrors the user
// clicking the verification link). The client must then refresh its token
// (getIdToken(true)) for email_verified to reach the Firestore rules.
export async function setUserEmailVerified(uid: string, verified = true): Promise<void> {
    await getAdminAuth().updateUser(uid, { emailVerified: verified });
}

export async function signUpClientUser(
    email: string,
    password: string,
    displayName?: string,
    options: { verifyEmail?: boolean } = {}
): Promise<{ actor: ClientActor; credential: UserCredential }> {
    const actor = createClientActor('signup');
    try {
        const credential = await createUserWithEmailAndPassword(actor.auth, email, password);
        if (displayName) {
            await updateProfile(credential.user, { displayName });
        }
        // Spark-only: there is no blocking function to mint an `eduIn` claim.
        // The rules gate on the token email + email_verified, so a test campus
        // user is verified here (Admin SDK) and the token is refreshed so
        // the rules see email_verified: true. Pass { verifyEmail: false }
        // for tests that need an unverified user.
        if (options.verifyEmail !== false) {
            await setUserEmailVerified(credential.user.uid, true);
            await credential.user.getIdToken(true);
        }
        return { actor, credential };
    } catch (err) {
        await actor.cleanup();
        throw err;
    }
}

export async function signInClientUser(
    email: string,
    password: string
): Promise<{ actor: ClientActor; credential: UserCredential }> {
    const actor = createClientActor('signin');
    try {
        const credential = await signInWithEmailAndPassword(actor.auth, email, password);
        return { actor, credential };
    } catch (err) {
        await actor.cleanup();
        throw err;
    }
}

export async function deleteClientApps(): Promise<void> {
    const dbs = Array.from(activeClientFirestores);
    activeClientFirestores.clear();
    await Promise.allSettled(dbs.map((db) => terminate(db)));

    const apps = Array.from(activeClientApps);
    activeClientApps.clear();
    await Promise.allSettled(apps.map((app) => deleteApp(app)));
}

export async function resetEmulators(testEnv?: RulesTestEnvironment): Promise<void> {
    await deleteClientApps();
    await Promise.all([clearFirestore(testEnv), clearAuthAccounts()]);
}

// ── Spark-only transaction helpers ─────────────────────────────────────
// These mirror the client transactions in src/lib/bids.ts (placeBid /
// sellToBidder) and src/lib/offers.ts (acceptOffer) so the e2e tests
// exercise the same paths the app uses. They run against a signed-in
// client actor's Firestore instance, so the rules enforce them exactly as
// they enforce the app's transactions. They throw plain Errors (not
// HttpsError) — a rules denial surfaces as code 'permission-denied', and
// a validation failure as the message the app shows.

function toMillis(val: unknown): number | null {
    if (val instanceof Timestamp) return val.toMillis();
    if (typeof val === 'string') {
        const ms = new Date(val).getTime();
        return Number.isFinite(ms) ? ms : null;
    }
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    return null;
}

export interface PlaceBidTxInput {
    listingId: string;
    amount: number;
    bidderName?: string;
    bidderAvatar?: string;
}

export interface PlaceBidTxResult {
    bidId: string;
    amount: number;
}

export async function placeBidTx(
    actor: ClientActor,
    input: PlaceBidTxInput
): Promise<PlaceBidTxResult> {
    const { db, auth } = actor;
    const currentUser = auth.currentUser;
    if (!currentUser) {
        throw new Error('You must be logged in to place a bid.');
    }
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
        throw new Error('Bid amount must be greater than zero');
    }
    if (!Number.isInteger(input.amount)) {
        throw new Error('Bid amount must be a whole number');
    }
    const amount = Math.trunc(input.amount);
    const bidderName =
        input.bidderName ||
        currentUser.displayName ||
        currentUser.email?.split('@')[0] ||
        'Student';
    const bidderAvatar = input.bidderAvatar ?? currentUser.photoURL ?? '';
    const bidRef = doc(collection(db, 'bids'));
    const listingRef = doc(db, 'listings', input.listingId);

    await runTransaction(db, async (transaction) => {
        const listingSnap = await transaction.get(listingRef);
        if (!listingSnap.exists()) {
            throw new Error('This listing no longer exists.');
        }
        const listing = listingSnap.data();
        if (listing.isAuction !== true) {
            throw new Error('This listing does not accept bids.');
        }
        if (listing.status !== 'active') {
            throw new Error('This listing is not accepting bids right now.');
        }
        if (listing.sellerId === currentUser.uid) {
            throw new Error('You cannot bid on your own listing.');
        }
        const startMs = toMillis(listing.auctionStartTime);
        const endMs = toMillis(listing.auctionEndTime);
        // An unparseable window (missing times, or a legacy ISO string that
        // does not parse) is a hard reject — the bid rules require real
        // Timestamps, so a null here must never fall through to the writes.
        if (startMs == null || endMs == null) {
            throw new Error('Auction window is invalid.');
        }
        if (Date.now() < startMs) {
            throw new Error('Auction has not started yet');
        }
        if (Date.now() > endMs) {
            throw new Error('Auction has already ended');
        }
        const currentBid = typeof listing.currentBid === 'number' ? listing.currentBid : 0;
        const startingBid = typeof listing.startingBid === 'number' ? listing.startingBid : 0;
        if (amount <= currentBid) {
            throw new Error('Bid amount must be higher than the current bid');
        }
        if (amount <= startingBid) {
            throw new Error('Bid amount must be higher than the starting bid');
        }
        const bidCount = typeof listing.bidCount === 'number' ? listing.bidCount : 0;

        transaction.set(bidRef, {
            listingId: input.listingId,
            listingTitle: (listing.title as string) ?? '',
            bidderId: currentUser.uid,
            bidderName,
            bidderAvatar,
            sellerId: listing.sellerId as string,
            amount,
            createdAt: serverTimestamp(),
        });
        transaction.update(listingRef, {
            currentBid: amount,
            currentBidderId: currentUser.uid,
            currentBidderName: bidderName,
            bidCount: bidCount + 1,
            updatedAt: serverTimestamp(),
        });
    });
    return { bidId: bidRef.id, amount };
}

export interface SellToBidderTxInput {
    listingId: string;
    bidId?: string;
}

export interface SellToBidderTxResult {
    listingId: string;
    bidId: string;
    soldToId: string;
    soldPrice: number;
}

export async function sellToBidderTx(
    actor: ClientActor,
    input: SellToBidderTxInput
): Promise<SellToBidderTxResult> {
    const { db, auth } = actor;
    const currentUser = auth.currentUser;
    if (!currentUser) {
        throw new Error('You must be logged in to sell.');
    }
    // The Web SDK's Transaction.get only reads documents by reference, so
    // the top bid is resolved outside the transaction (identity-pinned
    // seller query) and verified inside it against the listing's
    // currentBid/currentBidderId.
    let targetBidId = input.bidId;
    let requireTopBid = false;
    if (!targetBidId) {
        // Seller-pinned query (uses the existing listingId+sellerId+createdAt
        // composite index); the top bid is the max amount, picked here.
        const bidsSnap = await getDocs(
            query(
                collection(db, 'bids'),
                where('listingId', '==', input.listingId),
                where('sellerId', '==', currentUser.uid),
                orderBy('createdAt', 'desc')
            )
        );
        if (bidsSnap.empty) {
            throw new Error('There are no bids on this listing yet.');
        }
        const top = bidsSnap.docs
            .map((d) => ({ id: d.id, amount: d.data().amount as number }))
            .reduce((a, b) => (b.amount > a.amount ? b : a));
        targetBidId = top.id;
        requireTopBid = true;
    }
    const bidIdToSell = targetBidId;
    const mustBeTopBid = requireTopBid;

    const listingRef = doc(db, 'listings', input.listingId);
    let soldToId = '';
    let soldPrice = 0;
    await runTransaction(db, async (transaction) => {
        const listingSnap = await transaction.get(listingRef);
        if (!listingSnap.exists()) {
            throw new Error('This listing no longer exists.');
        }
        const listing = listingSnap.data();
        if (listing.sellerId !== currentUser.uid) {
            throw new Error('Only the seller can sell this listing.');
        }
        if (listing.status !== 'active') {
            throw new Error('This listing is not active.');
        }
        const available = typeof listing.available === 'number' ? listing.available : 1;
        if (available < 1) {
            throw new Error('This listing is sold out.');
        }
        const bidSnap = await transaction.get(doc(db, 'bids', bidIdToSell));
        if (!bidSnap.exists()) {
            throw new Error('That bid no longer exists.');
        }
        const bidData = bidSnap.data();
        if (bidData.listingId !== input.listingId) {
            throw new Error('That bid is for a different listing.');
        }
        if (typeof bidData.amount !== 'number' || bidData.amount <= 0) {
            throw new Error('That bid has no valid amount.');
        }
        if (bidData.bidderId === currentUser.uid) {
            throw new Error('You cannot sell to yourself.');
        }
        if (mustBeTopBid) {
            const currentBid = typeof listing.currentBid === 'number' ? listing.currentBid : 0;
            if (bidData.amount !== currentBid || bidData.bidderId !== listing.currentBidderId) {
                throw new Error('A higher bid has arrived. Please refresh and try again.');
            }
        }
        const consumedSaleIds = Array.isArray(listing.consumedSaleIds)
            ? [...(listing.consumedSaleIds as string[])]
            : [];
        if (consumedSaleIds.includes(bidIdToSell)) {
            throw new Error('This bid has already been used for a sale.');
        }
        const buyers = Array.isArray(listing.buyers) ? [...(listing.buyers as string[])] : [];
        const newAvailable = available - 1;
        soldToId = bidData.bidderId as string;
        soldPrice = bidData.amount as number;
        transaction.update(listingRef, {
            status: newAvailable === 0 ? 'sold' : 'active',
            soldToId,
            soldToName: (bidData.bidderName as string) ?? '',
            soldPrice,
            available: newAvailable,
            buyers: [...buyers, soldToId],
            saleBidId: bidIdToSell,
            saleOfferId: '',
            consumedSaleIds: [...consumedSaleIds, bidIdToSell],
            updatedAt: serverTimestamp(),
        });
    });
    return { listingId: input.listingId, bidId: bidIdToSell, soldToId, soldPrice };
}

export interface AcceptOfferTxInput {
    offerId: string;
}

export interface AcceptOfferTxResult {
    offerId: string;
    listingId: string;
    status: 'sold' | 'rented';
    soldPrice: number;
}

export async function acceptOfferTx(
    actor: ClientActor,
    input: AcceptOfferTxInput
): Promise<AcceptOfferTxResult> {
    const { db, auth } = actor;
    const currentUser = auth.currentUser;
    if (!currentUser) {
        throw new Error('You must be logged in to accept an offer.');
    }
    const offerRef = doc(db, 'offers', input.offerId);
    let listingId = '';
    let status: 'sold' | 'rented' = 'sold';
    let soldPrice = 0;
    await runTransaction(db, async (transaction) => {
        const offerSnap = await transaction.get(offerRef);
        if (!offerSnap.exists()) {
            throw new Error('This offer no longer exists.');
        }
        const offer = offerSnap.data();
        if (offer.status !== 'pending') {
            throw new Error('This offer is no longer pending.');
        }
        if (offer.sellerId !== currentUser.uid) {
            throw new Error('Only the seller can accept this offer.');
        }
        listingId = offer.listingId as string;
        const listingRef = doc(db, 'listings', listingId);
        const listingSnap = await transaction.get(listingRef);
        if (!listingSnap.exists()) {
            throw new Error('The listing for this offer no longer exists.');
        }
        const listing = listingSnap.data();
        if (listing.sellerId !== currentUser.uid) {
            throw new Error('Only the seller can accept this offer.');
        }
        if (listing.status !== 'active') {
            throw new Error('This listing is not active.');
        }
        const available = typeof listing.available === 'number' ? listing.available : 1;
        if (available < 1) {
            throw new Error('This listing is sold out.');
        }
        const isRental = offer.isRental === true;
        const consumedSaleIds = Array.isArray(listing.consumedSaleIds)
            ? [...(listing.consumedSaleIds as string[])]
            : [];
        if (consumedSaleIds.includes(input.offerId)) {
            throw new Error('This offer has already been used for a sale.');
        }
        const buyers = Array.isArray(listing.buyers) ? [...(listing.buyers as string[])] : [];
        const newAvailable = available - 1;
        const terminalStatus = isRental ? 'rented' : 'sold';
        status = terminalStatus;
        soldPrice = offer.offerPrice as number;
        transaction.update(offerRef, {
            status: 'accepted',
            updatedAt: serverTimestamp(),
        });
        transaction.update(listingRef, {
            status: newAvailable === 0 ? terminalStatus : 'active',
            soldToId: offer.buyerId as string,
            soldToName: (offer.buyerName as string) ?? '',
            soldPrice,
            available: newAvailable,
            buyers: [...buyers, offer.buyerId as string],
            saleOfferId: input.offerId,
            saleBidId: '',
            consumedSaleIds: [...consumedSaleIds, input.offerId],
            updatedAt: serverTimestamp(),
        });
    });
    return { offerId: input.offerId, listingId, status, soldPrice };
}

// ── One-time sale links (Spark-only) ───────────────────────
// These mirror src/lib/saleLinks.ts (createSaleLink / confirmSaleLink)
// so the e2e tests exercise the same paths the app uses. The confirm is
// a client transaction: it marks the link sold and records the sale on
// the listing (saleLinkId provenance, stock down by one) atomically, and
// the rules validate the sale against the link doc.

export interface CreateSaleLinkTxInput {
    listingId: string;
    buyerId: string;
    buyerName?: string;
    expiresInMs?: number;
}

export interface CreateSaleLinkTxResult {
    linkId: string;
    reused: boolean;
    amount: number;
}

export async function createSaleLinkTx(
    actor: ClientActor,
    input: { listingId: string; buyerId: string; buyerName: string }
): Promise<CreateSaleLinkTxResult> {
    const { db, auth } = actor;
    const currentUser = auth.currentUser;
    if (!currentUser) {
        throw new Error('You must be logged in to generate a sale link.');
    }
    if (!db) {
        throw new Error('Sale links are unavailable right now. Please try again later.');
    }
    if (!input.buyerName.trim()) {
        throw new Error('The buyer needs a display name.');
    }
    // The listing's real seller — the link is always bound to them.
    // Fix 5: only the buyer creates a link, for themselves.
    const listingSnap = await getDoc(doc(db, 'listings', input.listingId));
    if (!listingSnap.exists()) {
        throw new Error('This listing no longer exists.');
    }
    const listing = listingSnap.data();
    const sellerId = listing.sellerId as string;
    const amount = typeof listing.price === 'number' ? listing.price : 0;
    if (listing.status !== 'active') {
        throw new Error('This listing is not active.');
    }
    const isSeller = currentUser.uid === sellerId;
    if (input.buyerId !== currentUser.uid) {
        throw new Error('Only the buyer can create a sale link for themselves.');
    }
    if (input.buyerId === sellerId) {
        throw new Error('You cannot generate a sale link for the seller.');
    }
    // Reuse a live pending link for the same buyer. The query must pin the
    // identity field the rules authorize by (same pattern as
    // getBidsForListing): the seller pins sellerId, a buyer pins their
    // own buyerId.
    const identityFilter = isSeller
        ? where('sellerId', '==', currentUser.uid)
        : where('buyerId', '==', currentUser.uid);
    const q = query(
        collection(db, 'saleLinks'),
        where('listingId', '==', input.listingId),
        identityFilter
    );
    const snapshot = await getDocs(q);
    const now = Date.now();
    const existing = snapshot.docs
        .map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }))
        .filter(
            (l) =>
                l.buyerId === input.buyerId &&
                l.status === 'pending' &&
                toMillis(l.expiresAt) != null &&
                (toMillis(l.expiresAt) as number) > now
        )
        .sort((a, b) => (toMillis(b.createdAt) ?? 0) - (toMillis(a.createdAt) ?? 0));
    if (existing.length > 0) {
        return {
            linkId: existing[0].id,
            reused: true,
            amount: typeof existing[0].amount === 'number' ? existing[0].amount : amount,
        };
    }
    const linkRef = doc(collection(db, 'saleLinks'));
    const expiresAt = Timestamp.fromDate(new Date(Date.now() + 2 * 60 * 60 * 1000));
    await setDoc(linkRef, {
        listingId: input.listingId,
        sellerId,
        buyerId: input.buyerId,
        buyerName: input.buyerName.trim(),
        amount,
        status: 'pending',
        createdAt: serverTimestamp(),
        expiresAt,
        usedAt: null,
    });
    return { linkId: linkRef.id, reused: false, amount };
}

export async function confirmSaleLinkTx(
    actor: ClientActor,
    input: ConfirmSaleLinkTxInput
): Promise<ConfirmSaleLinkTxResult> {
    const { db, auth } = actor;
    const currentUser = auth.currentUser;
    if (!currentUser) {
        throw new Error('You must be logged in to confirm a sale.');
    }
    const linkRef = doc(db, 'saleLinks', input.linkId);
    let result: ConfirmSaleLinkTxResult = { listingId: '', buyerId: '', soldPrice: 0, availableLeft: 0 };
    await runTransaction(db, async (transaction) => {
        const linkSnap = await transaction.get(linkRef);
        if (!linkSnap.exists()) {
            throw new Error('This sale link no longer exists.');
        }
        const link = linkSnap.data();
        if (link.status !== 'pending') {
            throw new Error('This sale link has already been used.');
        }
        const expiresMs = toMillis(link.expiresAt);
        if (expiresMs == null || expiresMs <= Date.now()) {
            throw new Error('This sale link has expired.');
        }
        if (link.sellerId !== currentUser.uid) {
            throw new Error('Only the seller can confirm this sale.');
        }
        const listingRef = doc(db, 'listings', link.listingId as string);
        const listingSnap = await transaction.get(listingRef);
        if (!listingSnap.exists()) {
            throw new Error('The listing for this sale link no longer exists.');
        }
        const listing = listingSnap.data();
        if (listing.sellerId !== currentUser.uid) {
            throw new Error('Only the seller can confirm this sale.');
        }
        if (listing.status !== 'active') {
            throw new Error('This listing is not active.');
        }
        const available = typeof listing.available === 'number' ? listing.available : 1;
        if (available < 1) {
            throw new Error('This listing is sold out.');
        }
        const consumedSaleIds = Array.isArray(listing.consumedSaleIds)
            ? [...(listing.consumedSaleIds as string[])]
            : [];
        if (consumedSaleIds.includes(input.linkId)) {
            throw new Error('This sale link has already been used for a sale.');
        }
        const buyers = Array.isArray(listing.buyers) ? [...(listing.buyers as string[])] : [];
        const newAvailable = available - 1;
        const terminalStatus = listing.listingType === 'rent' ? 'rented' : 'sold';
        const soldPrice =
            typeof link.amount === 'number'
                ? link.amount
                : typeof listing.price === 'number'
                  ? listing.price
                  : 0;
        result = {
            listingId: link.listingId as string,
            buyerId: link.buyerId as string,
            soldPrice,
            availableLeft: newAvailable,
        };
        transaction.update(linkRef, {
            status: 'sold',
            usedAt: serverTimestamp(),
        });
        transaction.update(listingRef, {
            status: newAvailable === 0 ? terminalStatus : 'active',
            soldToId: link.buyerId as string,
            soldToName: (link.buyerName as string) ?? '',
            soldPrice,
            available: newAvailable,
            buyers: [...buyers, link.buyerId as string],
            saleLinkId: input.linkId,
            saleOfferId: '',
            saleBidId: '',
            consumedSaleIds: [...consumedSaleIds, input.linkId],
            updatedAt: serverTimestamp(),
        });
    });
    return result;
}

// ── Derived rating (Spark-only) ────────────────────────
// There is no server-side rating aggregate on Spark, so a user's rating is
// derived at read time from the reviews collection: the average of every
// review's `rating` and the review count. This mirrors
// src/lib/reviews.ts getDerivedRating for the e2e tests.
export async function getDerivedRatingForTest(
    db: Firestore,
    userId: string
): Promise<{ rating: number; totalReviews: number }> {
    const q = query(
        collection(db, 'reviews'),
        where('targetUserId', '==', userId),
        orderBy('createdAt', 'desc'),
        limit(100)
    );
    const snapshot = await getDocs(q);
    const ratings = snapshot.docs
        .map((d) => d.data().rating)
        .filter((r): r is number => typeof r === 'number' && Number.isFinite(r));
    const totalReviews = ratings.length;
    const rating = totalReviews === 0 ? 0 : ratings.reduce((sum, r) => sum + r, 0) / totalReviews;
    return { rating, totalReviews };
}

export interface IdentityToolkitRestResult {
    ok: boolean;
    status: number;
    localId?: string;
    email?: string;
    idToken?: string;
    refreshToken?: string;
    errorMessage?: string;
    raw: Record<string, unknown>;
}

async function postIdentityToolkit(
    endpoint: string,
    payload: Record<string, unknown>
): Promise<IdentityToolkitRestResult> {
    const url = `${AUTH_EMULATOR_ORIGIN}/identitytoolkit.googleapis.com/v1/${endpoint}?key=${API_KEY}`;
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });
    const raw = (await res.json()) as Record<string, unknown>;
    const errObj = raw.error as Record<string, unknown> | undefined;
    return {
        ok: res.ok,
        status: res.status,
        localId: typeof raw.localId === 'string' ? raw.localId : undefined,
        email: typeof raw.email === 'string' ? raw.email : undefined,
        idToken: typeof raw.idToken === 'string' ? raw.idToken : undefined,
        refreshToken: typeof raw.refreshToken === 'string' ? raw.refreshToken : undefined,
        errorMessage: typeof errObj?.message === 'string' ? errObj.message : undefined,
        raw,
    };
}

export function signUpViaRest(email: string, password: string): Promise<IdentityToolkitRestResult> {
    return postIdentityToolkit('accounts:signUp', {
        email,
        password,
        returnSecureToken: true,
    });
}

export function signInViaRest(email: string, password: string): Promise<IdentityToolkitRestResult> {
    return postIdentityToolkit('accounts:signInWithPassword', {
        email,
        password,
        returnSecureToken: true,
    });
}

export function signInWithIdpViaRest(
    email: string,
    options: { providerId?: string; emailVerified?: boolean; sub?: string } = {}
): Promise<IdentityToolkitRestResult> {
    const providerId = options.providerId ?? 'google.com';
    const sub = options.sub ?? `google-sub-${randomUUID().slice(0, 8)}`;
    const idTokenPayload = JSON.stringify({
        sub,
        email,
        email_verified: options.emailVerified ?? true,
        name: email.split('@')[0] || 'Student',
    });
    return postIdentityToolkit('accounts:signInWithIdp', {
        postBody: `id_token=${encodeURIComponent(idTokenPayload)}&providerId=${encodeURIComponent(providerId)}`,
        requestUri: 'http://localhost',
        returnIdpCredential: true,
        returnSecureToken: true,
    });
}

export async function assertEmulatorsReachable(): Promise<void> {
    const probes: Array<{ name: string; url: string }> = [
        { name: 'Auth', url: `${AUTH_EMULATOR_ORIGIN}/` },
        { name: 'Firestore', url: `${FIRESTORE_EMULATOR_ORIGIN}/` },
    ];

    const failures: string[] = [];
    for (const probe of probes) {
        try {
            const res = await fetch(probe.url, { signal: AbortSignal.timeout(2500) });
            if (res.status >= 500) {
                failures.push(`${probe.name} (${probe.url} -> HTTP ${res.status})`);
            }
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            failures.push(`${probe.name} (${probe.url}: ${msg})`);
        }
    }

    if (failures.length > 0) {
        throw new Error(
            `Firebase Emulators not reachable [${failures.join(', ')}]. Start them or run 'npm run test:emulators'.`
        );
    }
}

export async function waitForCondition<T>(
    fn: () => Promise<T | null | undefined | false>,
    options: { timeoutMs?: number; intervalMs?: number; description?: string } = {}
): Promise<T> {
    const timeoutMs = options.timeoutMs ?? 20_000;
    const intervalMs = options.intervalMs ?? 150;
    const deadline = Date.now() + timeoutMs;
    let lastError: unknown;

    while (Date.now() < deadline) {
        try {
            const result = await fn();
            if (result !== null && result !== undefined && result !== false) {
                return result;
            }
        } catch (err) {
            lastError = err;
        }
        await new Promise((resolve) => setTimeout(resolve, intervalMs));
    }

    const desc = options.description ?? 'condition';
    const errSuffix = lastError instanceof Error ? ` (last error: ${lastError.message})` : '';
    throw new Error(`Timed out after ${timeoutMs}ms waiting for ${desc}${errSuffix}`);
}

export interface ScriptRunResult {
    exitCode: number;
    stdout: string;
    stderr: string;
}

export async function runScript(
    scriptRelPath: string,
    args: string[] = [],
    extraEnv: Record<string, string> = {}
): Promise<ScriptRunResult> {
    const absScript = path.resolve(process.cwd(), scriptRelPath);
    if (!fs.existsSync(absScript)) {
        throw new Error(`Script not found at ${absScript}`);
    }
    const tsxCli = path.resolve(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs');
    if (!fs.existsSync(tsxCli)) {
        throw new Error(`tsx CLI not found at ${tsxCli}`);
    }

    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [tsxCli, absScript, ...args], {
            cwd: process.cwd(),
            env: {
                ...process.env,
                FIREBASE_AUTH_EMULATOR_HOST: authGuard.raw,
                FIRESTORE_EMULATOR_HOST: firestoreGuard.raw,
                GCLOUD_PROJECT: PROJECT_ID,
                GOOGLE_CLOUD_PROJECT: PROJECT_ID,
                FIREBASE_PROJECT_ID: PROJECT_ID,
                ...extraEnv,
            },
            stdio: ['ignore', 'pipe', 'pipe'],
        });

        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (chunk: Buffer) => {
            stdout += chunk.toString('utf8');
        });
        child.stderr.on('data', (chunk: Buffer) => {
            stderr += chunk.toString('utf8');
        });
        child.on('error', (err) => reject(err));
        child.on('close', (code) => {
            resolve({
                exitCode: code ?? 1,
                stdout,
                stderr,
            });
        });
    });
}

/**
 * D3: seed a COMPLETED sale between `sellerId` (who is reviewed) and `buyerId`
 * (who reviews), then write a rule-compliant review.
 *
 * The rules require a review to be backed by a real sold listing where
 * sellerId == targetUserId and soldToId == reviewerId, plus a derived document
 * id. Tests that only care about the rating maths use this so the review is
 * always legal.
 */
export async function postReview(
    db: Firestore,
    reviewerId: string,
    targetUserId: string,
    overrides: Record<string, unknown> = {},
    listingId?: string
): Promise<string> {
    const id = listingId ?? uniqueId('revlst');
    if (!listingId) {
        await getAdminDb().collection('listings').doc(id).set(
            makeListingDoc(targetUserId, {
                status: 'sold',
                soldToId: reviewerId,
                soldToName: 'Buyer',
                soldPrice: 100,
            })
        );
    }
    const reviewId = `${reviewerId}_${targetUserId}_${id}`;
    await setDoc(doc(db, 'reviews', reviewId), {
        reviewerId,
        targetUserId,
        listingId: id,
        reviewerName: 'Reviewer Student',
        reviewerAvatar: '',
        rating: 5,
        comment: 'Smooth campus handover!',
        createdAt: serverTimestamp(),
        ...overrides,
    });
    return reviewId;
}
