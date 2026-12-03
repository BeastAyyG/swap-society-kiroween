'use client';

import {
    collection,
    deleteDoc,
    doc,
    getDocs,
    query,
    serverTimestamp,
    setDoc,
    where,
} from 'firebase/firestore';
import { deleteUser } from 'firebase/auth';
import { auth, db } from '@/lib/firebase';
import { LEGAL_VERSION } from '@/lib/legal';

function withTimeout<T>(promise: Promise<T>, ms = 3500): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('DPDP Firestore operation timed out')), ms);
        promise
            .then((v) => {
                clearTimeout(timer);
                resolve(v);
            })
            .catch((e) => {
                clearTimeout(timer);
                reject(e);
            });
    });
}

export async function withdrawConsentRecord(uid: string): Promise<void> {
    if (!uid) return;
    if (typeof window !== 'undefined') {
        try {
            localStorage.removeItem('swapsociety_consent_record');
        } catch {
            // ignore
        }
    }

    if (db) {
        try {
            await withTimeout(
                setDoc(
                    doc(db, 'consents', uid),
                    {
                        uid,
                        termsVersion: LEGAL_VERSION,
                        privacyVersion: LEGAL_VERSION,
                        method: 'withdrawal',
                        withdrawnAt: serverTimestamp(),
                        updatedAt: serverTimestamp(),
                    },
                    { merge: true }
                )
            );
        } catch (err) {
            console.warn('Consent withdrawal Firestore write deferred:', err);
        }
    }
}

export function exportUserDataBundle(uid: string): void {
    if (typeof window === 'undefined') return;

    const readJson = (key: string) => {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : null;
        } catch {
            return null;
        }
    };

    const payload = {
        exportedAt: new Date().toISOString(),
        uid,
        legalVersion: LEGAL_VERSION,
        consent: readJson('swapsociety_consent_record'),
        cachedAuthUser: readJson('swapsociety_auth_user'),
        cachedProfile: readJson('swapsociety_auth_profile'),
        localListings:
            (readJson('swapsociety_listings') as Array<{ sellerId?: string }> | null)?.filter(
                (l) => l.sellerId === uid
            ) ?? [],
        localOffers:
            (readJson('swapsociety_offers') as Array<{ buyerId?: string; sellerId?: string }> | null)?.filter(
                (o) => o.buyerId === uid || o.sellerId === uid
            ) ?? [],
        wishlist: readJson('swapsociety_wishlist') ?? [],
        cart: readJson('swapsociety_cart') ?? [],
        dropSubscribers: readJson('swapsociety_subscribers') ?? [],
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `swapsociety-data-${uid.slice(0, 8)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

export async function deleteAccountAndLocalData(uid: string): Promise<void> {
    if (db && uid) {
        try {
            const q = query(collection(db, 'listings'), where('sellerId', '==', uid));
            const snap = await withTimeout(getDocs(q));
            await Promise.all(
                snap.docs.map((d) =>
                    setDoc(
                        d.ref,
                        { status: 'deleted', updatedAt: serverTimestamp() },
                        { merge: true }
                    )
                )
            );
            await withTimeout(deleteDoc(doc(db, 'users', uid)));
        } catch (err) {
            console.warn('Partial Firestore cleanup during account deletion:', err);
        }
    }

    await withdrawConsentRecord(uid);

    if (typeof window !== 'undefined') {
        ['swapsociety_auth_user', 'swapsociety_auth_profile', 'swapsociety_wishlist', 'swapsociety_cart'].forEach(
            (k) => {
                try {
                    localStorage.removeItem(k);
                } catch {
                    // ignore
                }
            }
        );
    }

    if (auth?.currentUser && auth.currentUser.uid === uid) {
        try {
            await deleteUser(auth.currentUser);
        } catch {
            // Caller signs out if re-auth required
        }
    }
}
