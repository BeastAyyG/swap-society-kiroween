'use client';

import {
    doc,
    getDoc,
    updateDoc,
    arrayUnion,
    arrayRemove,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { getListing } from '@/lib/listings';
import type { Listing } from '@/types';

const LOCAL_WISHLIST_KEY = 'swapsociety_user_wishlist';

function getLocalWishlist(userId: string): string[] {
    if (typeof window === 'undefined') return [];
    try {
        const stored = localStorage.getItem(`${LOCAL_WISHLIST_KEY}_${userId}`);
        return stored ? JSON.parse(stored) : [];
    } catch {
        return [];
    }
}

function saveLocalWishlist(userId: string, ids: string[]) {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(`${LOCAL_WISHLIST_KEY}_${userId}`, JSON.stringify(ids));
    } catch (e) {
        console.error('Error saving wishlist locally:', e);
    }
}

// ── Add a listing to user's wishlist ───────────────────
export async function addToWishlist(userId: string, listingId: string): Promise<void> {
    const local = getLocalWishlist(userId);
    if (!local.includes(listingId)) {
        saveLocalWishlist(userId, [...local, listingId]);
    }

    if (db) {
        try {
            const userRef = doc(db, 'users', userId);
            await updateDoc(userRef, {
                wishlist: arrayUnion(listingId),
            });
        } catch (err) {
            console.warn('Firebase addToWishlist error, saved locally:', err);
        }
    }
}

// ── Remove a listing from user's wishlist ──────────────
export async function removeFromWishlist(userId: string, listingId: string): Promise<void> {
    const local = getLocalWishlist(userId);
    saveLocalWishlist(userId, local.filter((id) => id !== listingId));

    if (db) {
        try {
            const userRef = doc(db, 'users', userId);
            await updateDoc(userRef, {
                wishlist: arrayRemove(listingId),
            });
        } catch (err) {
            console.warn('Firebase removeFromWishlist error, removed locally:', err);
        }
    }
}

// ── Check if a listing is in user's wishlist ───────────
export async function isInWishlist(userId: string, listingId: string): Promise<boolean> {
    const local = getLocalWishlist(userId);
    if (local.includes(listingId)) return true;

    if (!db) return false;
    try {
        const userRef = doc(db, 'users', userId);
        const snap = await getDoc(userRef);
        if (!snap.exists()) return false;
        const data = snap.data();
        const wishlist = (data.wishlist as string[]) || [];
        return wishlist.includes(listingId);
    } catch {
        return false;
    }
}

// ── Get all wishlist listings for a user ───────────────
export async function getWishlistListings(userId: string): Promise<Listing[]> {
    const local = getLocalWishlist(userId);
    let wishlistIds = [...local];

    if (db) {
        try {
            const userRef = doc(db, 'users', userId);
            const snap = await getDoc(userRef);
            if (snap.exists()) {
                const data = snap.data();
                const remoteWishlist = (data.wishlist as string[]) || [];
                // Merge unique IDs
                wishlistIds = Array.from(new Set([...wishlistIds, ...remoteWishlist]));
            }
        } catch (err) {
            console.warn('Firebase getWishlistListings error, using local:', err);
        }
    }

    if (wishlistIds.length === 0) return [];

    const listings = await Promise.all(
        wishlistIds.map((id) => getListing(id))
    );

    return listings.filter(
        (l): l is Listing => l !== null && l.status === 'active'
    );
}
