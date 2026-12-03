import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { getDerivedRating } from '@/lib/reviews';
import type { User } from '@/types';

// Spark-only: public views of a user read the user-written publicProfiles
// projection ({ name, avatar, university } — the owner writes it at save
// time; the rules allow only those fields). The rating is NOT stored
// anywhere — it is derived at read time from the reviews collection
// (getDerivedRating). The private users/{uid} document (email, phone,
// wishlist) is owner-only in the rules, so it is never read here.
export async function getUserProfile(userId: string): Promise<User | null> {
    if (db) {
        try {
            const docSnap = await getDoc(doc(db, 'publicProfiles', userId));

            if (docSnap.exists()) {
                const data = docSnap.data();
                // Rating derived from the reviews collection, not a stored
                // aggregate (there is no recompute trigger on Spark).
                const derived = await getDerivedRating(userId);
                return {
                    id: docSnap.id,
                    name: data.name ?? 'Campus Member',
                    email: '',
                    avatar: data.avatar ?? '',
                    university: data.university ?? 'Campus Member',
                    bio: '',
                    isVerified: false,
                    rating: derived.rating,
                    totalReviews: derived.totalReviews,
                    listings: [],
                    wishlist: [],
                    createdAt: data.createdAt?.toDate?.()?.toISOString?.() || data.updatedAt?.toDate?.()?.toISOString?.() || '',
                    department: '',
                    year: '',
                } as User;
            }
        } catch (error) {
            console.warn('Error fetching public profile from Firestore, checking fallback:', error);
        }
    }

    // Check if it matches currently logged in local user
    if (typeof window !== 'undefined') {
        try {
            const authStored = localStorage.getItem('swapsociety_auth_user');
            if (authStored) {
                const { user, profile } = JSON.parse(authStored);
                if (user?.uid === userId || profile?.uid === userId) {
                    return {
                        id: userId,
                        name: profile?.name || user?.displayName || 'Guest User',
                        email: profile?.email || user?.email || '',
                        avatar: profile?.avatar || user?.photoURL || '',
                        university: profile?.university || 'Campus Member',
                        bio: profile?.bio || '',
                        isVerified: profile?.isVerified || false,
                        rating: profile?.rating || 0,
                        totalReviews: profile?.totalReviews || 0,
                        listings: [],
                        wishlist: [],
                        createdAt: profile?.createdAt || '',
                        department: profile?.department || '',
                        year: profile?.year || '',
                    };
                }
            }

            // Check if seller exists in locally stored user listings
            const storedListings = localStorage.getItem('swapsociety_custom_listings');
            if (storedListings) {
                const parsed = JSON.parse(storedListings);
                const match = parsed.find((l: { sellerId: string }) => l.sellerId === userId);
                if (match) {
                    return {
                        id: match.sellerId,
                        name: match.sellerName || 'Campus Seller',
                        email: '',
                        avatar: match.sellerAvatar || '',
                        university: match.sellerUniversity || 'Campus Member',
                        bio: '',
                        isVerified: false,
                        rating: match.sellerRating || 0,
                        totalReviews: 0,
                        listings: [match.id],
                        wishlist: [],
                        createdAt: match.createdAt || new Date().toISOString(),
                    };
                }
            }
        } catch {
            // ignore
        }
    }

    return null;
}
