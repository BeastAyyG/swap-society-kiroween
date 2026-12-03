// ── BLAZE-ONLY, NOT DEPLOYED ─────────────────────────────────────────────
// This file exports the Cloud Functions for Swap-Society. They cannot run
// on the Spark plan (the project swapsociety-12531 has no card / no Blaze),
// so nothing in this directory is deployed. The app runs fully live on
// Spark with rules-first enforcement instead: the Firestore rules read the
// token email + email_verified, bidding/sales run as client transactions,
// ratings are derived at read time, and public profiles are user-written.
// See functions/README.md. If the project ever moves to Blaze, this file
// deploys as-is — do not deploy it while the project is on Spark.
// ──────────────────────────────────────────────────────────────────────────
export { beforeCreated, beforeSignedIn } from './authGate';
// Spark-plan fallback (no Identity Platform blocking functions):
// Replace the export above with `export { onUserCreateFallback } from './authGate';`
export { placeBid } from './placeBid';
export { acceptOffer } from './acceptOffer';
export { sellToBidder } from './sellToBidder';
export { onReviewCreated, onReviewDeleted } from './reviews';
export { mirrorPublicProfile } from './publicProfiles';
