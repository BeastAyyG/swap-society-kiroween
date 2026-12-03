/**
 * Configure the Identity Platform password policy for the Swap-Society
 * Firebase project (audit Round 1, F7 / hardening of sign-up credentials).
 *
 * Policy: minimum 12 characters, mixed complexity (upper + lower + digit +
 * non-alphanumeric), enforced (ENFORCE mode) — which also rejects empty and
 * whitespace-only passwords of any length.
 *
 * Usage (Admin SDK credentials required):
 *   GOOGLE_APPLICATION_CREDENTIALS=service-account.json \
 *   FIREBASE_PROJECT_ID=swapsociety-12531 \
 *   npx tsx scripts/configure-password-policy.ts [--project=swapsociety-12531]
 *
 * Dry run (prints the policy without calling the API):
 *   npx tsx scripts/configure-password-policy.ts --dry-run
 */

import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth, type PasswordPolicyConfig } from 'firebase-admin/auth';

const MIN_PASSWORD_LENGTH = 12;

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

const passwordPolicyConfig: PasswordPolicyConfig = {
    // ENFORCE (not OFF / dry-only): non-compliant passwords are rejected.
    enforcementState: 'ENFORCE' as const,
    forceUpgradeOnSignin: true,
    constraints: {
        minLength: MIN_PASSWORD_LENGTH,
        requireUppercase: true,
        requireLowercase: true,
        requireNumeric: true,
        requireNonAlphanumeric: true,
    },
};

// Reference — the same policy in Identity Platform REST field names
// (projects.config REST shape), for gcloud/API parity:
//
//   passwordPolicyConfig: {
//     passwordPolicyEnforcementState: 'ENFORCE',
//     passwordPolicyOptions: {
//       minLength: 12,
//       requireUppercaseCharacter: true,
//       requireLowercaseCharacter: true,
//       requireNumericCharacter: true,
//       requireNonAlphanumericCharacter: true,
//     },
//   },

function formatPolicyError(err: unknown, projectId: string): string {
    const message = err instanceof Error ? err.message : String(err);
    const code =
        typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code ?? '')
            : '';

    if (
        code === 'app/invalid-credential' ||
        message.includes('Could not load the default credentials') ||
        message.includes('PERMISSION_DENIED') ||
        message.includes('403')
    ) {
        return (
            `Missing or unprivileged Admin SDK credentials for project "${projectId}". ` +
            `Set GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json or run with ` +
            `Application Default Credentials (gcloud auth application-default login) having ` +
            `Identity Platform Admin / Firebase Auth Admin permissions. (${message})`
        );
    }

    if (
        code === 'auth/operation-not-allowed' ||
        message.includes('CONFIGURATION_NOT_FOUND') ||
        message.includes('IDENTITY_PLATFORM') ||
        message.includes('404')
    ) {
        return (
            `Identity Platform may not be enabled on project "${projectId}". ` +
            `Enable it in Firebase Console -> Authentication -> Settings -> Upgrade to Identity Platform ` +
            `(requires Blaze plan), then re-run this script. (${message})`
        );
    }

    return message;
}

async function main(): Promise<void> {
    const dryRun = process.argv.includes('--dry-run');
    const projectId = resolveProjectId();

    if (dryRun) {
        console.log(
            `[dry-run] Would set password policy on project ${projectId}:`,
            JSON.stringify(passwordPolicyConfig, null, 2)
        );
        return;
    }

    if (process.env.FIREBASE_AUTH_EMULATOR_HOST) {
        console.warn(
            `[warning] FIREBASE_AUTH_EMULATOR_HOST=${process.env.FIREBASE_AUTH_EMULATOR_HOST} is set. ` +
                `The Firebase Auth Emulator does NOT enforce production Identity Platform password policy ` +
                `complexity or forceUpgradeOnSignin. Unset FIREBASE_AUTH_EMULATOR_HOST and provide production ` +
                `Admin credentials to apply this policy to live project "${projectId}".`
        );
    }

    if (!getApps().length) {
        initializeApp({ projectId });
    }

    const projectConfigManager = getAuth().projectConfigManager();
    try {
        const result = await projectConfigManager.updateProjectConfig({
            passwordPolicyConfig,
        });

        console.log(
            `Password policy applied to ${projectId}:`,
            JSON.stringify(result.passwordPolicyConfig ?? {}, null, 2)
        );
    } catch (err) {
        throw new Error(formatPolicyError(err, projectId), { cause: err });
    }
}

main().catch((err) => {
    console.error('Failed to configure password policy:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
});
