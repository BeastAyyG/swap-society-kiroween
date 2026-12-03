import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

const ROOT = process.cwd();

function readSrc(relPath: string): string {
    return fs.readFileSync(path.resolve(ROOT, relPath), 'utf8');
}

function stripJsComments(source: string): string {
    return source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
}

describe('E2E-F14: R4 Client Cutover Contracts', () => {
    // Tier 1: Feature Coverage
    // Spark-only: bidding is a Firestore runTransaction (no Cloud Function,
    // no callable), validated by the rules against the live listing.
    it('T1-F14-01: src/lib/bids.ts places bids via a Firestore runTransaction (no callable) and drops localStorage truth', () => {
        const bidsSrc = readSrc('src/lib/bids.ts');
        expect(bidsSrc).toContain('runTransaction');
        expect(bidsSrc).toContain('placeBid');
        expect(bidsSrc).not.toContain('httpsCallable');
        expect(bidsSrc).not.toContain('getFunctions');
        expect(bidsSrc).not.toContain('LOCAL_BIDS_KEY');
        expect(bidsSrc).not.toContain('swapsociety_user_bids');
        // The transaction writes the bid doc and the listing bookkeeping
        // atomically, and the sell flow resolves the top bid the same way.
        expect(bidsSrc).toContain('transaction.set');
        expect(bidsSrc).toContain('transaction.update');
        expect(bidsSrc).toContain('sellToBidder');
    });

    it('T1-F14-02: OfferDealModal.tsx routes non-auction listings to createOffer instead of placeBid', () => {
        const modalSrc = readSrc('src/components/listing/OfferDealModal.tsx');
        expect(modalSrc).toContain('createOffer');
        expect(modalSrc).toContain('isAuction');
        expect(modalSrc).not.toContain('allowAnyOffer: true');
    });

    it('T1-F14-03: src/lib/reviews.ts writes only /reviews (no users/{target} update) and propagates errors', () => {
        const reviewsSrc = stripJsComments(readSrc('src/lib/reviews.ts'));
        expect(reviewsSrc).not.toMatch(/\b(?:doc|collection)\s*\([^)]*,\s*['"]users['"]/);
        expect(reviewsSrc).not.toContain('transaction.update');

        const startIdx = reviewsSrc.indexOf('export async function createReview');
        const endIdx = reviewsSrc.indexOf('export async function getReviewsForUser');
        expect(startIdx).toBeGreaterThan(-1);
        expect(endIdx).toBeGreaterThan(startIdx);
        const createReviewBody = reviewsSrc.slice(startIdx, endIdx);

        // D3: the write may be addDoc (random id) or setDoc (derived id), but it
        // must target /reviews only — and the id must now be derived so a second
        // review for the same sale collides into a denied update.
        expect(createReviewBody).toMatch(
            /\baddDoc\s*\(\s*collection\s*\([^)]*,\s*['"]reviews['"]|\bsetDoc\s*\(\s*doc\s*\([^)]*,\s*['"]reviews['"]/
        );
        expect(createReviewBody).toMatch(/reviewDocId/);
        expect(createReviewBody).toMatch(/catch\s*\([^)]*\)\s*\{[\s\S]*?\bthrow\b/);
        expect(createReviewBody).not.toMatch(/catch\s*\([^)]*\)\s*\{[\s\S]*?\breturn\s+(?:true|false|newId)\b/);
    });

    it('T1-F14-04: src/lib/user.ts reads publicProfiles and profile/page.tsx renders dynamic seller rating', () => {
        const userSrc = stripJsComments(readSrc('src/lib/user.ts'));
        const profileSrc = readSrc('src/app/profile/page.tsx');
        expect(userSrc).toMatch(/\bdoc\s*\([^)]*,\s*['"]publicProfiles['"]/);
        expect(userSrc).not.toMatch(/\b(?:doc|collection)\s*\([^)]*,\s*['"]users['"]/);
        expect(profileSrc).not.toMatch(/className=\{styles\.statValue\}>5\.0</);
    });

    // Spark-only: there is no `eduIn` custom claim (no blocking function mints
    // one). The gate is the token itself — the email must end .edu.in
    // and email_verified must be true — enforced by the Firestore rules, with
    // logIn refusing an unverified password login (EMAIL_NOT_VERIFIED).
    it('T1-F14-05: AuthProvider.tsx enforces the token-based edu.in gate (isEduInEmail + email_verified, no eduIn claim) and offers.ts checks live getDoc', () => {
        const authProviderSrc = stripJsComments(readSrc('src/components/providers/AuthProvider.tsx'));
        const offersSrc = stripJsComments(readSrc('src/lib/offers.ts'));

        // Token-based gate: campus domain check on restore/signup/login, and
        // the verified-mailbox check on password login.
        expect(authProviderSrc).toContain('isEduInEmail');
        expect(authProviderSrc).toContain('emailVerified');
        expect(authProviderSrc).toContain('EMAIL_NOT_VERIFIED');
        expect(authProviderSrc).toMatch(/\bsignOut\s*\(\s*auth!?/);

        // No claim anywhere: no minting, no reading, no env flag.
        expect(authProviderSrc).not.toContain('claims.eduIn');
        expect(authProviderSrc).not.toContain('getIdTokenResult');
        expect(authProviderSrc).not.toContain('ENFORCE_campus_CLAIM');

        // Live getDoc participant validation in updateOfferStatus
        expect(offersSrc).toContain('getDoc(offerRef)');
    });

    // Tier 2: Boundary & Corner Cases
    // Spark-only: no Cloud Functions exist on the Spark plan, so firebase.ts
    // exports no `functions` and initializes no App Check. Auth + Firestore
    // (and their emulator wiring) are the only services.
    it('T2-F14-01: src/lib/firebase.ts exports no Functions and initializes no App Check (Spark-only), keeping auth + firestore emulator wiring', () => {
        const firebaseSrc = readSrc('src/lib/firebase.ts');
        expect(firebaseSrc).not.toContain('getFunctions');
        expect(firebaseSrc).not.toContain('asia-south1');
        expect(firebaseSrc).not.toContain('connectFunctionsEmulator');
        expect(firebaseSrc).not.toContain('initializeAppCheck');
        expect(firebaseSrc).not.toContain('NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY');
        expect(firebaseSrc).not.toContain('FUNCTIONS_REGION');
        expect(firebaseSrc).not.toContain('appCheck');
        expect(firebaseSrc).toContain('getFirestore');
        expect(firebaseSrc).toContain('connectFirestoreEmulator');
        expect(firebaseSrc).toContain('connectAuthEmulator');
        expect(firebaseSrc).toContain('export { auth, db, storage }');
    });

    it('T2-F14-02: src/app/listing/[id]/page.tsx contains zero guest_user_demo fallback and requires auth for bidding', () => {
        const listingPageSrc = readSrc('src/app/listing/[id]/page.tsx');
        expect(listingPageSrc).not.toContain('guest_user_demo');
        expect(listingPageSrc).toContain('Please log in to place a bid.');
    });

    it('T2-F14-03: src/lib/bids.ts propagates transaction errors cleanly without swallowing into localStorage', () => {
        const bidsSrc = readSrc('src/lib/bids.ts');
        expect(bidsSrc).not.toContain('Firebase placeBid error, saved locally');
        expect(bidsSrc).not.toContain('falling back to local');
    });

    it('T2-F14-04: OfferStatus in types/index.ts, offers.ts, and offers/page.tsx aligns strictly with firestore.rules (declined/withdrawn)', () => {
        const typesSrc = readSrc('src/types/index.ts');
        const offersPageSrc = readSrc('src/app/offers/page.tsx');

        const offerStatusLine = typesSrc.match(/export type OfferStatus\s*=.*;/)?.[0] ?? '';
        expect(offerStatusLine).toContain("'pending'");
        expect(offerStatusLine).toContain("'accepted'");
        expect(offerStatusLine).toContain("'declined'");
        expect(offerStatusLine).toContain("'withdrawn'");
        expect(offerStatusLine).not.toContain("'rejected'");
        expect(offerStatusLine).not.toContain("'cancelled'");

        expect(offersPageSrc).toContain("'declined'");
        expect(offersPageSrc).toContain("'withdrawn'");
        expect(offersPageSrc).not.toContain("updateOfferStatus(offer.id, 'rejected')");
        expect(offersPageSrc).not.toContain("updateOfferStatus(offer.id, 'cancelled')");
    });

    it('T2-F14-05: AuthProvider.tsx StoredUser projection strips stsTokenManager and refreshToken from localStorage', () => {
        const authProviderSrc = readSrc('src/components/providers/AuthProvider.tsx');
        expect(authProviderSrc).toContain('interface StoredUser');
        expect(authProviderSrc).toContain("'stsTokenManager' in user");
        expect(authProviderSrc).toContain('toStoredUser');
        expect(authProviderSrc).not.toMatch(/localStorage\.setItem\([^)]*refreshToken/);
    });

    it('T2-F14-06: only Chat on WhatsApp remains for buyers, with the owner-only stock minus button', () => {
        const listingPageSrc = readSrc('src/app/listing/[id]/page.tsx');
        // The buyer-facing Order on WhatsApp button is removed (user decision);
        // the sale-link backend (saleLinks.ts, /confirm, SaleLinkPanel) stays.
        expect(listingPageSrc).not.toContain('Order on WhatsApp');
        expect(listingPageSrc).not.toContain('handleOrderOnWhatsApp');
        expect(listingPageSrc).not.toContain('buildWhatsAppOrderLink');
        // Chat on WhatsApp is untouched.
        expect(listingPageSrc).toContain('Chat on WhatsApp');
        expect(listingPageSrc).toContain('createWhatsAppLink');
        // Owner-only minus button next to the stock badge, with a
        // synchronous double-tap guard and a spinner while it works.
        expect(listingPageSrc).toContain('stockMinusBtn');
        expect(listingPageSrc).toContain('handleDecrementStock');
        expect(listingPageSrc).toContain('decrementStock');
        expect(listingPageSrc).toContain('Reduce stock by 1');
        expect(listingPageSrc).toContain('{isOwner && (');
        expect(listingPageSrc).toContain('stockDecrementingRef');
    });

    it('T2-F14-07: manual stock decrement — decrementStock runs a Firestore transaction and firestore.rules allows only the owner to drop available by exactly one', () => {
        const listingsSrc = readSrc('src/lib/listings.ts');
        expect(listingsSrc).toContain('export async function decrementStock');
        expect(listingsSrc).toContain('runTransaction');
        expect(listingsSrc).toContain('transaction.update');
        expect(listingsSrc).toContain('available: newAvailable');
        expect(listingsSrc).toContain("status: newStatus");
        const rulesSrc = readSrc('firestore.rules');
        expect(rulesSrc).toContain('function manualStockDecrement()');
        expect(rulesSrc).toContain("o.sellerId == request.auth.uid");
        expect(rulesSrc).toContain("d.diff(o).affectedKeys().hasOnly(['available', 'status', 'updatedAt'])");
        expect(rulesSrc).toContain("newAvail == o.get('available', 0) - 1");
        expect(rulesSrc).toContain("(newAvail == 0 && d.status == 'sold')");
        expect(rulesSrc).toContain('(ordinaryEdit() || bidUpdate() || saleUpdate() || manualStockDecrement())');
    });
});
