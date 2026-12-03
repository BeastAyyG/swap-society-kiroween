import { initializeApp, getApps } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';

if (!getApps().length) {
  initializeApp();
}

const db = getFirestore();

export const mirrorPublicProfile = onDocumentWritten(
  'users/{userId}',
  async (event) => {
    const userId = event.params.userId;
    const afterSnap = event.data?.after;
    const publicRef = db.collection('publicProfiles').doc(userId);

    if (!afterSnap || !afterSnap.exists) {
      await publicRef.delete();
      return;
    }

    const d = afterSnap.data() ?? {};
    // F8: reputation is server-owned. rating/totalReviews are derived ONLY by
    // the review triggers (recomputeUserRating), never mirrored from the user
    // doc — a client cannot seed forged reputation that mirrors to a public,
    // all-campus-readable collection. Display fields only here.
    await publicRef.set(
      {
        name: typeof d.name === 'string' ? d.name : '',
        avatar: typeof d.avatar === 'string' ? d.avatar : '',
        university: typeof d.university === 'string' ? d.university : '',
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
  }
);
