/**
 * Backfill /publicProfiles/{uid} from /users/{uid} for existing users
 * (docs/SECURITY-REMEDIATION.md — public/private profile split migration).
 *
 * Spark-only: strict allowlist projection — writes ONLY:
 *   { name, avatar, university, updatedAt }
 * The publicProfiles rules allow exactly those fields. There is NO stored
 * rating/totalReviews on Spark — a user's rating is derived at read time
 * from the reviews collection (getDerivedRating), so the backfill does not
 * copy any reputation fields. All PII (email, phone, hostel, roomNumber,
 * wishlist, and any unknown keys) is stripped. Idempotent: re-running
 * refreshes the projection without creating duplicates.
 *
 * Writes in batches of <= 450 (Firestore batch limit is 500).
 *
 * Run against the production project:
 *   GOOGLE_APPLICATION_CREDENTIALS=service-account.json \
 *   FIREBASE_PROJECT_ID=swapsociety-12531 \
 *   npx tsx scripts/backfill-public-profiles.ts [--dry-run] [--project=swapsociety-12531]
 *
 * Emulator-compatible (uses FIRESTORE_EMULATOR_HOST when set).
 */

import { initializeApp, getApps } from 'firebase-admin/app';
import { FieldValue, getFirestore, type QueryDocumentSnapshot } from 'firebase-admin/firestore';

const BATCH_SIZE = 450;

interface PublicProfile {
    name: string;
    avatar: string;
    university: string;
    updatedAt: FieldValue;
}

function resolveProjectId(): string {
    const projectFlag = process.argv.find((arg) => arg.startsWith('--project='));
    const cliProject = projectFlag ? projectFlag.slice('--project='.length).trim() : '';
    return (
        cliProject ||
        process.env.FIREBASE_PROJECT_ID ||
        process.env.GOOGLE_CLOUD_PROJECT ||
        process.env.GCLOUD_PROJECT ||
        'swapsociety-12531'
    );
}

function projectPublicProfile(d: Record<string, unknown>): PublicProfile {
    return {
        name: typeof d.name === 'string' ? d.name : '',
        avatar: typeof d.avatar === 'string' ? d.avatar : '',
        university: typeof d.university === 'string' ? d.university : '',
        updatedAt: FieldValue.serverTimestamp(),
    };
}

async function main(): Promise<void> {
    const dryRun = process.argv.includes('--dry-run');
    const projectId = resolveProjectId();

    if (!getApps().length) {
        initializeApp({ projectId });
    }
    const db = getFirestore();

    // Page through /users (cursor pagination handles large collections).
    let planned = 0;
    let batch = db.batch();
    let batchOps = 0;
    let lastDoc: QueryDocumentSnapshot | undefined;

    do {
        let query = db.collection('users').orderBy('__name__').limit(500);
        if (lastDoc) {
            query = query.startAfter(lastDoc);
        }
        const snap = await query.get();
        if (snap.empty) {
            break;
        }

        for (const doc of snap.docs) {
            const profile = projectPublicProfile(doc.data() as Record<string, unknown>);
            planned += 1;
            if (!dryRun) {
                batch.set(db.collection('publicProfiles').doc(doc.id), profile);
                batchOps += 1;
                if (batchOps >= BATCH_SIZE) {
                    await batch.commit();
                    batch = db.batch();
                    batchOps = 0;
                }
            }
        }
        lastDoc = snap.docs[snap.docs.length - 1];
    } while (lastDoc);

    if (!dryRun && batchOps > 0) {
        await batch.commit();
    }

    if (dryRun) {
        console.log(`[dry-run] backfill-public-profiles (${projectId}): would write ${planned} publicProfiles`);
    } else {
        console.log(`backfill-public-profiles (${projectId}): wrote ${planned} publicProfiles`);
    }
}

main().catch((err) => {
    console.error('backfill-public-profiles failed:', err);
    process.exitCode = 1;
});
