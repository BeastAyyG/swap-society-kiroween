import { initializeApp, getApps } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import {
  onDocumentCreated,
  onDocumentDeleted,
} from 'firebase-functions/v2/firestore';

if (!getApps().length) {
  initializeApp();
}

const db = getFirestore();

export async function recomputeUserRating(targetUserId: string): Promise<void> {
  await db.runTransaction(async (tx) => {
    const reviewsQuery = db
      .collection('reviews')
      .where('targetUserId', '==', targetUserId);
    const userRef = db.collection('users').doc(targetUserId);
    const publicRef = db.collection('publicProfiles').doc(targetUserId);

    const [reviewsSnap, userSnap, publicSnap] = await Promise.all([
      tx.get(reviewsQuery),
      tx.get(userRef),
      tx.get(publicRef),
    ]);

    let sum = 0;
    let totalReviews = 0;
    for (const doc of reviewsSnap.docs) {
      const rawRating = doc.data()?.rating;
      if (
        typeof rawRating === 'number' &&
        Number.isFinite(rawRating) &&
        rawRating >= 1 &&
        rawRating <= 5
      ) {
        sum += rawRating;
        totalReviews += 1;
      }
    }

    const rating =
      totalReviews > 0 ? Math.round((sum / totalReviews) * 10) / 10 : 0;

    if (userSnap.exists) {
      tx.update(userRef, {
        rating,
        totalReviews,
        updatedAt: FieldValue.serverTimestamp(),
      });

      if (publicSnap.exists) {
        tx.update(publicRef, {
          rating,
          totalReviews,
          updatedAt: FieldValue.serverTimestamp(),
        });
      } else {
        const userData = userSnap.data() ?? {};
        tx.set(publicRef, {
          name: typeof userData.name === 'string' ? userData.name : '',
          avatar: typeof userData.avatar === 'string' ? userData.avatar : '',
          university:
            typeof userData.university === 'string' ? userData.university : '',
          rating,
          totalReviews,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
    } else {
      logger.warn('recomputeUserRating: target user document missing', {
        targetUserId,
        rating,
        totalReviews,
      });

      if (publicSnap.exists) {
        tx.update(publicRef, {
          rating,
          totalReviews,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
    }
  });
}

function extractTargetUserId(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed !== raw || trimmed.includes('/')) {
    return null;
  }
  return trimmed;
}

export const onReviewCreated = onDocumentCreated(
  'reviews/{reviewId}',
  async (event) => {
    const targetUserId = extractTargetUserId(event.data?.data()?.targetUserId);
    if (!targetUserId) {
      logger.warn('onReviewCreated: missing or invalid targetUserId', {
        reviewId: event.params.reviewId,
      });
      return;
    }

    await recomputeUserRating(targetUserId);
  }
);

export const onReviewDeleted = onDocumentDeleted(
  'reviews/{reviewId}',
  async (event) => {
    const targetUserId = extractTargetUserId(event.data?.data()?.targetUserId);
    if (!targetUserId) {
      logger.warn('onReviewDeleted: missing or invalid targetUserId', {
        reviewId: event.params.reviewId,
      });
      return;
    }

    await recomputeUserRating(targetUserId);
  }
);
