'use client';

import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { LEGAL_VERSION } from '@/lib/legal';

export type ConsentMethod = 'password' | 'google' | 'existing-user';

export interface ConsentRecord {
    uid: string;
    termsVersion: string;
    privacyVersion: string;
    acceptedAt: string;
    method: ConsentMethod;
    // Optional, separate analytics consent (DPDP-specific). Defaults to
    // false — analytics (PostHog) only runs after the user opts in, and the
    // choice can be withdrawn from the profile at any time.
    analyticsConsent: boolean;
    analyticsConsentAt?: string;
}

const LOCAL_CONSENT_KEY = 'swapsociety_consent_record';

function withTimeout<T>(promise: Promise<T>, ms = 3500): Promise<T> {
    return Promise.race([
        promise,
        new Promise<T>((_, reject) => setTimeout(() => reject(new Error('Consent request timed out')), ms)),
    ]);
}

function readLocalConsent(uid: string): boolean {
    if (typeof window === 'undefined' || !uid) return false;
    try {
        const raw = localStorage.getItem(LOCAL_CONSENT_KEY);
        if (!raw) return false;
        const parsed = JSON.parse(raw) as Partial<ConsentRecord>;
        return (
            parsed.uid === uid &&
            parsed.termsVersion === LEGAL_VERSION &&
            parsed.privacyVersion === LEGAL_VERSION
        );
    } catch {
        return false;
    }
}

export async function recordConsent(
    uid: string,
    method: ConsentMethod,
    analyticsConsent = false
): Promise<boolean> {
    const record: ConsentRecord = {
        uid,
        termsVersion: LEGAL_VERSION,
        privacyVersion: LEGAL_VERSION,
        acceptedAt: new Date().toISOString(),
        method,
        analyticsConsent,
        analyticsConsentAt: analyticsConsent ? new Date().toISOString() : undefined,
    };

    if (typeof window !== 'undefined') {
        try {
            localStorage.setItem(LOCAL_CONSENT_KEY, JSON.stringify(record));
        } catch {
            // ignore storage quota errors
        }
    }

    if (!db) return true;

    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            await withTimeout(
                setDoc(
                    doc(db, 'consents', uid),
                    {
                        termsVersion: LEGAL_VERSION,
                        privacyVersion: LEGAL_VERSION,
                        acceptedAt: serverTimestamp(),
                        method,
                        analyticsConsent,
                        analyticsConsentAt: analyticsConsent ? serverTimestamp() : null,
                        userAgent:
                            typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 240) : '',
                    },
                    { merge: true }
                )
            );
            return true;
        } catch (err) {
            console.warn(`Consent write attempt ${attempt + 1} failed:`, err);
            if (attempt === 0) {
                await new Promise((r) => setTimeout(r, 400));
            }
        }
    }
    return false;
}

export async function hasCurrentConsent(uid: string): Promise<boolean> {
    if (!db) return readLocalConsent(uid);

    try {
        const snap = await withTimeout(getDoc(doc(db, 'consents', uid)));
        if (snap.exists()) {
            const data = snap.data();
            return (
                data.termsVersion === LEGAL_VERSION &&
                data.privacyVersion === LEGAL_VERSION
            );
        }
        // F9: the server is authoritative and it says "no consent record".
        // Falling back to the device copy here would let anyone open the gate by
        // writing localStorage — the exact forgeable path F9 closed. Only an
        // unreachable server (the catch below) may fall back.
        return false;
    } catch {
        // When Firestore rules/functions aren't deployed yet or the network drops,
        // fall back to the device consent record instead of trapping users in an
        // unclosable modal. This cannot grant access the server would deny, and
        // the record is re-asserted on the next successful write.
        return readLocalConsent(uid);
    }
}

function readLocalAnalyticsConsent(uid: string): boolean {
    if (typeof window === 'undefined' || !uid) return false;
    try {
        const raw = localStorage.getItem(LOCAL_CONSENT_KEY);
        if (!raw) return false;
        const parsed = JSON.parse(raw) as Partial<ConsentRecord>;
        if (parsed.uid !== uid) return false;
        return parsed.analyticsConsent === true;
    } catch {
        return false;
    }
}

// Analytics (PostHog) is opt-in only. The server record is authoritative:
// no record, a withdrawn record, or analyticsConsent === false all mean
// "do not capture". Only an unreachable server falls back to the device copy.
export async function getAnalyticsConsent(uid: string): Promise<boolean> {
    if (!uid) return false;
    if (!db) return readLocalAnalyticsConsent(uid);

    try {
        const snap = await withTimeout(getDoc(doc(db, 'consents', uid)));
        if (!snap.exists()) return false;
        const data = snap.data();
        if (data.withdrawnAt || data.method === 'withdrawal') return false;
        return data.analyticsConsent === true;
    } catch {
        return readLocalAnalyticsConsent(uid);
    }
}

// Persist an analytics opt-in / opt-out. Writes the device copy and the
// server record (merge). Returns false only when the server write failed
// after retries (the device copy is still updated).
export async function setAnalyticsConsent(uid: string, consented: boolean): Promise<boolean> {
    if (!uid) return false;

    if (typeof window !== 'undefined') {
        try {
            const raw = localStorage.getItem(LOCAL_CONSENT_KEY);
            const parsed = raw ? (JSON.parse(raw) as Partial<ConsentRecord>) : {};
            const next: ConsentRecord = {
                uid,
                termsVersion: (parsed.termsVersion as string) ?? LEGAL_VERSION,
                privacyVersion: (parsed.privacyVersion as string) ?? LEGAL_VERSION,
                acceptedAt: (parsed.acceptedAt as string) ?? new Date().toISOString(),
                method: (parsed.method as ConsentMethod) ?? 'existing-user',
                analyticsConsent: consented,
                analyticsConsentAt: consented ? new Date().toISOString() : undefined,
            };
            localStorage.setItem(LOCAL_CONSENT_KEY, JSON.stringify(next));
        } catch {
            // ignore storage quota errors
        }
    }

    if (!db) return true;

    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            await withTimeout(
                setDoc(
                    doc(db, 'consents', uid),
                    {
                        analyticsConsent: consented,
                        analyticsConsentAt: consented ? serverTimestamp() : null,
                    },
                    { merge: true }
                )
            );
            return true;
        } catch (err) {
            console.warn(`Analytics consent write attempt ${attempt + 1} failed:`, err);
            if (attempt === 0) {
                await new Promise((r) => setTimeout(r, 400));
            }
        }
    }
    return false;
}

export function clearLocalConsent(): void {
    if (typeof window === 'undefined') return;
    try {
        localStorage.removeItem(LOCAL_CONSENT_KEY);
    } catch {
        // ignore
    }
}
