import {
    collection,
    doc,
    getDocs,
    query,
    where,
    orderBy,
    limit,
    serverTimestamp,
    setDoc,
    Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Review } from '@/types';

const LOCAL_REVIEWS_KEY = 'swapsociety_reviews';

function getLocalReviews(): Review[] {
    if (typeof window === 'undefined') return [];
    try {
        const stored = localStorage.getItem(LOCAL_REVIEWS_KEY);
        return stored ? JSON.parse(stored) : [];
    } catch {
        return [];
    }
}

function saveLocalReviews(reviews: Review[]) {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(LOCAL_REVIEWS_KEY, JSON.stringify(reviews));
    } catch (e) {
        console.error('Error saving local reviews:', e);
    }
}

// D3: the review document id is DERIVED, not random. Rules cannot run a query,
// so uniqueness is expressed by making the id a function of
// (reviewer, target, listing): a second review is then an update, and updates
// are denied. One account can no longer flood a target's rating.
export function reviewDocId(
    reviewerId: string,
    targetUserId: string,
    listingId: string
): string {
    return `${reviewerId}_${targetUserId}_${listingId}`;
}

// Create a review. Spark-only: the client writes ONLY /reviews. The user's
// rating is derived at read time from the reviews collection
// (getDerivedRating) — there is no stored aggregate and no server-side
// recompute trigger on Spark. Errors propagate to the caller — a failed
// write is surfaced, not swallowed into local-only state.
export async function createReview(
    targetUserId: string,
    reviewData: Omit<Review, 'id' | 'createdAt'>
) {
    if (!db) {
        throw new Error('Reviews are unavailable right now. Please try again later.');
    }

    const reviewId = reviewDocId(reviewData.reviewerId, targetUserId, reviewData.listingId);

    try {
        await setDoc(doc(db, 'reviews', reviewId), {
            ...reviewData,
            targetUserId,
            // D3: server timestamp — reviews cannot be backdated.
            createdAt: serverTimestamp(),
        });
        const newRev: Review = {
            ...reviewData,
            id: reviewId,
            createdAt: new Date().toISOString(),
        };
        const local = getLocalReviews();
        saveLocalReviews([newRev, ...local]);
        return reviewId;
    } catch (error) {
        throw error instanceof Error ? error : new Error('Failed to create review');
    }
}

export async function getReviewsForUser(userId: string): Promise<Review[]> {
    if (!db) return getLocalReviews();

    try {
        const q = query(
            collection(db, 'reviews'),
            where('targetUserId', '==', userId),
            orderBy('createdAt', 'desc'),
            limit(20)
        );

        const snapshot = await getDocs(q);
        return snapshot.docs.map((d) => {
            const data = d.data();
            return {
                id: d.id,
                ...data,
                createdAt: (data.createdAt as Timestamp)?.toDate().toISOString() || new Date().toISOString(),
            } as Review;
        });
    } catch (error) {
        console.warn('Error fetching reviews from Firebase:', error);
        return [];
    }
}

// ── Derived rating (Spark-only) ────────────────────────
// There is no server-side rating aggregate on Spark (the
// onReviewCreated/onReviewDeleted Cloud Function triggers are Blaze-only
// and not deployed), so a user's rating is DERIVED at read time from the
// reviews collection: the average of every review's `rating` field and
// the review count. No stored aggregate is trusted — a rating shown
// anywhere in the UI comes from this function. The 100-review cap is a
// read bound for the query; it is far above the app's review volume, and
// the count is the number of reviews actually read.
export async function getDerivedRating(
    userId: string
): Promise<{ rating: number; totalReviews: number }> {
    if (!db) return { rating: 0, totalReviews: 0 };
    try {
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
        const rating =
            totalReviews === 0
                ? 0
                : ratings.reduce((sum, r) => sum + r, 0) / totalReviews;
        return { rating, totalReviews };
    } catch (error) {
        console.warn('Error deriving rating from reviews:', error);
        return { rating: 0, totalReviews: 0 };
    }
}
