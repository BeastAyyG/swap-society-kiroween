/**
 * Backfill the `eduIn == true` custom claim onto every legacy .edu.in
 * Auth user (docs/SECURITY-REMEDIATION.md — deploy order Phase 2).
 *
 * - Paginates listUsers via pageToken (works for > 1000 accounts).
 * - Grants the claim ONLY to exact .edu.in addresses (case-normalized).
 *   Substring/spoofed domains never match.
 * - Preserves any existing custom claims (only adds eduIn: true).
 * - Users with no email (anonymous / phone) are skipped.
 * - `--dry-run` prints what would change without mutating anything.
 *
 * Run against the production project:
 *   GOOGLE_APPLICATION_CREDENTIALS=service-account.json \
 *   FIREBASE_PROJECT_ID=swapsociety-12531 \
 *   npx tsx scripts/backfill-edu-in-claims.ts [--dry-run] [--project=swapsociety-12531]
 *
 * Emulator-compatible (uses FIREBASE_AUTH_EMULATOR_HOST when set).
 */

import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const EDU_IN_EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.edu\.in$/;

interface Summary {
    scanned: number;
    granted: number;
    skippedNoEmail: number;
    skippedNonEduIn: number;
    alreadyClaimed: number;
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

async function main(): Promise<void> {
    const dryRun = process.argv.includes('--dry-run');
    const projectId = resolveProjectId();

    if (!getApps().length) {
        initializeApp({ projectId });
    }
    const auth = getAuth();

    const summary: Summary = {
        scanned: 0,
        granted: 0,
        skippedNoEmail: 0,
        skippedNonEduIn: 0,
        alreadyClaimed: 0,
    };

    // Paginate through ALL accounts (listUsers(..., pageToken)).
    let pageToken: string | undefined;
    do {
        const page = await auth.listUsers(1000, pageToken);
        for (const user of page.users) {
            summary.scanned += 1;
            const email = (user.email ?? '').trim().toLowerCase();
            if (!email) {
                summary.skippedNoEmail += 1;
                continue;
            }
            if (!EDU_IN_EMAIL_REGEX.test(email)) {
                summary.skippedNonEduIn += 1;
                continue;
            }
            if (user.customClaims?.eduIn === true) {
                summary.alreadyClaimed += 1;
                continue;
            }
            // Preserve existing non-eduIn custom claims; only add eduIn: true.
            if (!dryRun) {
                await auth.setCustomUserClaims(user.uid, {
                    ...(user.customClaims ?? {}),
                    eduIn: true,
                });
            }
            summary.granted += 1;
        }
        pageToken = page.pageToken;
    } while (pageToken);

    console.log(
        `${dryRun ? '[dry-run] ' : ''}backfill-edu-in-claims (${projectId}): ` +
            `scanned=${summary.scanned} granted=${summary.granted} ` +
            `alreadyClaimed=${summary.alreadyClaimed} ` +
            `skippedNoEmail=${summary.skippedNoEmail} skippedNonEduIn=${summary.skippedNonEduIn}`
    );
}

main().catch((err) => {
    console.error('backfill-edu-in-claims failed:', err);
    process.exitCode = 1;
});
