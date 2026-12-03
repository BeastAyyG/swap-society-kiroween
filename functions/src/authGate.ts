import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import * as functionsV1 from 'firebase-functions/v1';
import {
  beforeUserCreated,
  beforeUserSignedIn,
  HttpsError,
  type AuthBlockingEvent,
} from 'firebase-functions/v2/identity';

if (!getApps().length) {
  initializeApp();
}

const EDU_IN_EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.edu\.in$/;

export function normalizeEmail(email?: string | null): string {
  return (email ?? '').trim().toLowerCase();
}

export function isValidEduInEmail(email: string): boolean {
  return EDU_IN_EMAIL_REGEX.test(email);
}

function isFederatedProvider(event: AuthBlockingEvent): boolean {
  const explicitProvider =
    event.additionalUserInfo?.providerId ?? event.credential?.providerId;
  if (explicitProvider) {
    return explicitProvider !== 'password';
  }
  const providers = event.data?.providerData ?? [];
  return providers.some((p) => Boolean(p.providerId) && p.providerId !== 'password');
}

/**
 * The FIRST sign-in of a brand-new account (the one performed inside
 * createUserWithEmailAndPassword). Exempting it is required — otherwise signup
 * would deadlock before sendEmailVerification() can ever run. A stolen
 * password for an EXISTING unverified account does not qualify: its
 * createdAt is old and it has prior sign-ins.
 */
function isFreshSignup(event: AuthBlockingEvent): boolean {
  if (event.additionalUserInfo?.isNewUser === true) {
    return true;
  }
  const meta = event.data?.metadata;
  if (!meta?.creationTime || !meta?.lastSignInTime) {
    return false;
  }
  const created = Date.parse(meta.creationTime);
  const lastSignIn = Date.parse(meta.lastSignInTime);
  if (!Number.isFinite(created) || !Number.isFinite(lastSignIn)) {
    return false;
  }
  const EVER_SIGNED_IN_SKEW_MS = 10_000;
  const SIGNUP_GRACE_MS = 10 * 60_000;
  return (
    lastSignIn - created < EVER_SIGNED_IN_SKEW_MS &&
    Date.now() - created < SIGNUP_GRACE_MS
  );
}

export const beforeCreated = beforeUserCreated(
  { region: 'asia-south1' },
  (event) => {
    const email = normalizeEmail(event.data?.email);
    if (!isValidEduInEmail(email)) {
      throw new HttpsError(
        'invalid-argument',
        'Only .edu.in accounts may register.'
      );
    }
    if (event.data?.emailVerified === false && isFederatedProvider(event)) {
      throw new HttpsError(
        'invalid-argument',
        'Federated .edu.in email must be verified.'
      );
    }

    return {
      customClaims: {
        ...(event.data?.customClaims ?? {}),
        eduIn: true,
      },
    };
  }
);

export const beforeSignedIn = beforeUserSignedIn(
  { region: 'asia-south1' },
  (event) => {
    const email = normalizeEmail(event.data?.email);
    if (!isValidEduInEmail(email)) {
      throw new HttpsError(
        'permission-denied',
        'Only .edu.in accounts may sign in.'
      );
    }
    if (event.data?.emailVerified === false && isFederatedProvider(event)) {
      throw new HttpsError(
        'permission-denied',
        'Federated .edu.in email must be verified.'
      );
    }
    // F3 (email squatting / pre-account-takeover): a password-provider login
    // must prove mailbox ownership. Federated providers are exempt — the
    // upstream IdP already verified the address. The FIRST sign-in of a brand
    // new account (the one performed by createUserWithEmailAndPassword) is
    // exempt too — otherwise signup would deadlock before sendEmailVerification
    // can run. Every later password login is gated on a verified mailbox.
    if (
      event.data?.emailVerified === false &&
      !isFederatedProvider(event) &&
      !isFreshSignup(event)
    ) {
      throw new HttpsError(
        'permission-denied',
        'EMAIL_NOT_VERIFIED: verify your .edu.in email before signing in. Check your inbox for the verification link, or use password reset.'
      );
    }

    return {
      customClaims: {
        ...(event.data?.customClaims ?? {}),
        eduIn: true,
      },
    };
  }
);

/**
 * Spark-plan fallback (no Identity Platform blocking functions).
 * Compiled and typechecked here, but intentionally NOT exported from src/index.ts
 * so v1 auth triggers do not collide with v2 blocking triggers.
 */
export const onUserCreateFallback = functionsV1
  .region('asia-south1')
  .auth.user()
  .onCreate(async (user) => {
    const email = normalizeEmail(user.email);
    const auth = getAuth();

    if (!isValidEduInEmail(email)) {
      await auth.deleteUser(user.uid);
      return;
    }

    await auth.setCustomUserClaims(user.uid, {
      ...(user.customClaims ?? {}),
      eduIn: true,
    });
  });
