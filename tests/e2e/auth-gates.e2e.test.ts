import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { doc, getDoc } from 'firebase/firestore';
import {
    assertEmulatorsReachable,
    getAdminAuth,
    getAdminDb,
    resetEmulators,
    signUpClientUser,
    signInClientUser,
    signUpViaRest,
    signInViaRest,
    signInWithIdpViaRest,
} from '../helpers/emulator';
import { makeListingDoc, uniqueId } from '../helpers/fixtures';

const STRONG_PASS = 'Campus#2026!';

function stripJsComments(source: string): string {
    return source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
}

// Spark-only: there is NO blocking function and NO `eduIn` claim. The campus
// gate is the ID token itself — email ends with .edu.in AND
// email_verified == true — enforced by the Firestore rules (isEduIn()).
// Anyone can create an Auth account, but only verified campus users can read
// or write Firestore.
describe('E2E-F1: Token-Based campus Gate (email + email_verified) (Emulator)', () => {
    beforeAll(async () => {
        await assertEmulatorsReachable();
    });

    afterEach(async () => {
        await resetEmulators();
    });

    // Tier 1: Feature Coverage
    it('T1-F1-01: signup with valid .edu.in email succeeds; the token carries email_verified and the campus domain (no claim)', async () => {
        const email = `alice.${uniqueId('eduIn')}@college.edu.in`;
        const { credential } = await signUpClientUser(email, STRONG_PASS, 'Alice campus');

        const tokenResult = await credential.user.getIdTokenResult(true);
        expect(tokenResult.claims.email_verified).toBe(true);
        expect(tokenResult.claims.email).toBe(email.toLowerCase());
        expect(tokenResult.claims.eduIn).toBeUndefined();

        const adminUser = await getAdminAuth().getUser(credential.user.uid);
        expect(adminUser.email).toBe(email.toLowerCase());
        expect(adminUser.customClaims).toBeUndefined();
    });

    it('T1-F1-02: signup with non-campus email (@gmail.com) succeeds at Auth but the user is denied by Firestore rules', async () => {
        const email = `bob.${uniqueId('ext')}@gmail.com`;
        const { actor, credential } = await signUpClientUser(email, STRONG_PASS, 'Bob External');
        expect(credential.user.uid).toBeTruthy();
        await expect(getAdminAuth().getUserByEmail(email)).resolves.toMatchObject({
            email: email.toLowerCase(),
        });

        const listingId = uniqueId('lst');
        await getAdminDb().collection('listings').doc(listingId).set(makeListingDoc('seller_1'));
        await expect(getDoc(doc(actor.db, 'listings', listingId))).rejects.toMatchObject({
            code: 'permission-denied',
        });
    });

    it('T1-F1-03: existing .edu.in user login carries email_verified on the token', async () => {
        const email = `existing.${uniqueId('eduIn')}@college.edu.in`;
        const created = await getAdminAuth().createUser({
            email,
            password: STRONG_PASS,
            emailVerified: true,
        });
        expect(created.customClaims).toBeUndefined();

        const { credential } = await signInClientUser(email, STRONG_PASS);
        const tokenResult = await credential.user.getIdTokenResult(true);
        expect(tokenResult.claims.email_verified).toBe(true);
        expect(tokenResult.claims.email).toBe(email.toLowerCase());
    });

    it('T1-F1-04: existing non-campus user sign-in succeeds at Auth but is denied by Firestore rules', async () => {
        const email = `rogue.${uniqueId('ext')}@gmail.com`;
        await getAdminAuth().createUser({
            email,
            password: STRONG_PASS,
            emailVerified: true,
        });

        const res = await signInViaRest(email, STRONG_PASS);
        expect(res.ok).toBe(true);
        expect(res.idToken).toBeDefined();

        const { actor } = await signInClientUser(email, STRONG_PASS);
        const listingId = uniqueId('lst');
        await getAdminDb().collection('listings').doc(listingId).set(makeListingDoc('seller_1'));
        await expect(getDoc(doc(actor.db, 'listings', listingId))).rejects.toMatchObject({
            code: 'permission-denied',
        });
    });

    it('T1-F1-05: AuthProvider.tsx has no eduIn-claim guard; it rejects unverified logins and the rules fail closed for unverified users', async () => {
        const authProviderSrc = stripJsComments(
            fs.readFileSync(path.resolve(process.cwd(), 'src/components/providers/AuthProvider.tsx'), 'utf8')
        );
        expect(authProviderSrc).not.toContain('claims.eduIn');
        expect(authProviderSrc).not.toContain('NEXT_PUBLIC_ENFORCE_campus_CLAIM');
        expect(authProviderSrc).toContain('EMAIL_NOT_VERIFIED');
        expect(authProviderSrc).toContain('isEduInEmail');
        expect(authProviderSrc).toContain('signOut(auth');

        // Fail-closed at the emulator layer for an unverified campus user.
        const email = `unverified.${uniqueId('eduIn')}@college.edu.in`;
        const { actor, credential } = await signUpClientUser(email, STRONG_PASS, 'Unverified User', { verifyEmail: false });
        const tokenResult = await credential.user.getIdTokenResult(true);
        expect(tokenResult.claims.email_verified).toBe(false);

        const listingId = uniqueId('lst');
        await getAdminDb().collection('listings').doc(listingId).set(makeListingDoc('seller_1'));
        await expect(getDoc(doc(actor.db, 'listings', listingId))).rejects.toMatchObject({
            code: 'permission-denied',
        });
    });

    // Tier 2: Boundary & Corner Cases
    it('T2-F1-01: substring and lookalike domain spoofing attempts are all denied by the rules', async () => {
        const spoofedEmails = [
            `a.${uniqueId('1')}@evil-edu.in`,
            `a.${uniqueId('2')}@college.edu.in.evil.com`,
            `edu.in.${uniqueId('3')}@gmail.com`,
            `a.${uniqueId('4')}@sub.edu.in`,
        ];

        const listingId = uniqueId('lst');
        await getAdminDb().collection('listings').doc(listingId).set(makeListingDoc('seller_1'));

        for (const email of spoofedEmails) {
            // Auth accepts them (no blocking function), but the rules deny
            // every one: none ends with exactly .edu.in.
            const res = await signUpViaRest(email, STRONG_PASS);
            expect(res.ok).toBe(true);
            const { actor } = await signInClientUser(email, STRONG_PASS);
            await expect(getDoc(doc(actor.db, 'listings', listingId))).rejects.toMatchObject({
                code: 'permission-denied',
            });
        }
    });

    it('T2-F1-02: mixed-case and uppercase @college.EDU.IN email is accepted; the token email is lowercase and verified', async () => {
        const email = `Student.${uniqueId('Mix')}@college.EDU.IN`;
        const { credential } = await signUpClientUser(email, STRONG_PASS, 'Mixed Case');

        const tokenResult = await credential.user.getIdTokenResult(true);
        expect(tokenResult.claims.email_verified).toBe(true);
        expect(tokenResult.claims.email).toBe(email.toLowerCase());
        expect(tokenResult.claims.email?.endsWith('.edu.in')).toBe(true);
    });

    it('T2-F1-03: empty, whitespace-only, or missing-local-part emails are rejected before creation', async () => {
        for (const badEmail of ['', '   ', '.edu.in']) {
            const res = await signUpViaRest(badEmail, STRONG_PASS);
            expect(res.ok).toBe(false);
            expect(res.errorMessage).toMatch(/MISSING_EMAIL|INVALID_EMAIL|Only .edu.in/i);
        }
        const list = await getAdminAuth().listUsers(100);
        expect(list.users.length).toBe(0);
    });

    it('T2-F1-04: Google IdP sign-in succeeds at Auth for both non-campus and campus emails; the rules (not Auth) separate them', async () => {
        const rogueEmail = `hacker.${uniqueId('idp')}@gmail.com`;
        const rogueRes = await signInWithIdpViaRest(rogueEmail, { providerId: 'google.com', emailVerified: true });
        expect(rogueRes.ok).toBe(true);
        expect(rogueRes.localId).toBeTruthy();
        const rogueUser = await getAdminAuth().getUser(rogueRes.localId!);
        expect(rogueUser.email).toBe(rogueEmail.toLowerCase());
        // No claim is minted for anyone; the non-campus email is denied by the
        // Firestore rules (covered by T1-F1-02 / T1-F1-04).
        expect(rogueUser.customClaims).toBeUndefined();

        const eduInEmail = `valid.${uniqueId('idp')}@college.edu.in`;
        const eduInRes = await signInWithIdpViaRest(eduInEmail, { providerId: 'google.com', emailVerified: true });
        expect(eduInRes.ok).toBe(true);
        expect(eduInRes.localId).toBeTruthy();
        const eduInUserRecord = await getAdminAuth().getUser(eduInRes.localId!);
        expect(eduInUserRecord.customClaims).toBeUndefined();
        expect(eduInUserRecord.emailVerified).toBe(true);
    });

    it('T2-F1-05: clearing email_verified mid-session causes immediate PERMISSION_DENIED on next token refresh', async () => {
        const email = `session.${uniqueId('eduIn')}@college.edu.in`;
        const { actor, credential } = await signUpClientUser(email, STRONG_PASS, 'Session User');

        const listingId = uniqueId('lst');
        await getAdminDb().collection('listings').doc(listingId).set(makeListingDoc('seller_2'));

        // Succeeds while verified.
        const beforeSnap = await getDoc(doc(actor.db, 'listings', listingId));
        expect(beforeSnap.exists()).toBe(true);

        // Clear email_verified & refresh: the token gate closes immediately.
        await getAdminAuth().updateUser(credential.user.uid, { emailVerified: false });
        const refreshed = await credential.user.getIdTokenResult(true);
        expect(refreshed.claims.email_verified).toBe(false);

        await expect(getDoc(doc(actor.db, 'listings', listingId))).rejects.toMatchObject({
            code: 'permission-denied',
        });
    });
});
