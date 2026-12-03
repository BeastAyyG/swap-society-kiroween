# Swap-Society — Deployment Remediation Runbook

> ⚠️ **Order matters.** Whether deploying the active **Spark-only rules-first**
> build or upgrading to the **Blaze + Identity Platform** path, backfill
> prerequisites before tightening Firestore rules so existing users are never
> locked out (`PERMISSION_DENIED`).

Project: `swapsociety-12531` · Live app: https://swap-society.vercel.app/
Companion docs: `docs/SECURITY-REMEDIATION.md` (F1–F11 & D1–D7 findings),
`functions/README.md` (Blaze-only functions status), `docs/HANDOFF-FILES-AND-UI.md`.

---

## Architecture Modes: Active Spark-Only vs. Blaze Upgrade Path

### Path A — Active Spark-Only Rules-First Architecture (Current `HEAD`)

The current repository (`HEAD`, Spark-only rules-first design) runs **fully live on the Firebase Spark plan** (no billing card, no Cloud Functions deployed — see `functions/README.md`):

- **SRM gate (`firestore.rules` `isSrm()`)**: Reads `request.auth.token.email` (`.*@srmap\.edu\.in$`) and `request.auth.token.email_verified == true` directly from the Firebase Auth ID token. No `srm` custom claim is minted or checked, so `scripts/backfill-srm-claims.ts` is **not** needed on Spark. `AuthProvider.tsx` checks `isSrmApEmail` on session restore and rejects unverified password logins in `logIn`.
- **Bidding, Offers & Sale Links**: Executed via atomic client Firestore transactions (`placeBid` / `sellToBidder` in `src/lib/bids.ts`, `acceptOffer` in `src/lib/offers.ts`, `createSaleLink` / `confirmSaleLink` in `src/lib/saleLinks.ts`), validated by `firestore.rules` against real `/listings`, `/offers`, `/bids`, and `/saleLinks` documents (`available` / `buyers` inventory-safe, single-use 2h sale links).
- **Derived Ratings & `publicProfiles`**: Ratings are derived at read time from `/reviews` (`getDerivedRating` in `src/lib/reviews.ts`). `publicProfiles/{uid}` stores ONLY `{ name, avatar, university }` (user-written at profile save; `scripts/backfill-public-profiles.ts` writes `{ name, avatar, university, updatedAt }` with zero PII and zero stored `rating`/`totalReviews`).
- **Cloud Functions (`functions/`)**: Retained in the repo for future Blaze migration, **not deployed** on Spark (`firebase deploy --only functions` will be rejected by Spark).
- **Password Policy**: Client signup (`src/app/auth/signup/page.tsx`) enforces minimum 12 characters, mixed character classes, and rejects whitespace-only passwords. Server-side `Identity Platform` password policy (`scripts/configure-password-policy.ts`) requires Blaze + Identity Platform upgrade (Path B).

#### Path A (Spark) Deploy Commands

```bash
# 1. Local static & Auth+Firestore emulator verification (no Functions emulator)
npm run test:static
npm run test:emulators

# 2. Backfill /publicProfiles/{uid} from /users/{uid} (allowlist only, zero PII, <= 450 ops/batch)
GOOGLE_APPLICATION_CREDENTIALS=service-account.json \
FIREBASE_PROJECT_ID=swapsociety-12531 \
npx tsx scripts/backfill-public-profiles.ts --dry-run --project=swapsociety-12531

GOOGLE_APPLICATION_CREDENTIALS=service-account.json \
FIREBASE_PROJECT_ID=swapsociety-12531 \
npx tsx scripts/backfill-public-profiles.ts --project=swapsociety-12531

# 3. Deploy Firestore rules/indexes and Storage rules (do NOT deploy functions on Spark)
firebase deploy --only firestore:rules,firestore:indexes --project swapsociety-12531
firebase deploy --only storage --project swapsociety-12531

# 4. Deploy Next.js client (push to main -> Vercel; ensure NEXT_PUBLIC_USE_FIREBASE_EMULATORS is unset)
git push origin main
```

---

### Path B — Blaze + Identity Platform Upgrade Path (Full Server-Side Functions)

Use Phases 0–8 below if/when `swapsociety-12531` is upgraded to the **Blaze plan** and switched back from Spark rules-first client transactions to server-side Cloud Functions (`functions/src/*`), `srm` custom claims, server-computed `rating`/`totalReviews`, and Identity Platform password policy enforcement (see `functions/README.md` for switching the client/rules back to callable + claim mode).

---

## Phase 0 — Blaze Prerequisites & Runtime Advisory

- **Firebase CLI ownership check**:
  ```bash
  firebase login
  firebase projects:list | grep swapsociety-12531
  ```
- **Admin SDK credentials** for `scripts/*.ts`: either
  `GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json` or Application
  Default Credentials (`gcloud auth application-default login`) with Firebase
  Auth Admin / Identity Platform Admin / Firestore Admin permissions.
- **Node 20 → Node 22 live-deploy runtime bump (`nodejs20` → `nodejs22`)**:
  - `firebase.json` (`"runtime": "nodejs20"`) and `functions/package.json`
    (`"engines": { "node": "20" }`) run cleanly in the local Firebase Emulator
    Suite.
  - However, `firebase-tools@15.32.0` marks `nodejs20` decommissioned as of
    `2026-10-30` for live Cloud Functions deployments, and
    `firebase-admin@14.5.1` targets `"node": ">=22"`.
  - **Before running live `firebase deploy --only functions`**, bump:
    1. `firebase.json` → `functions[0].runtime` from `"nodejs20"` to `"nodejs22"`
    2. `functions/package.json` → `"engines": { "node": "22" }`
    3. Rebuild functions: `cd functions && npm run typecheck && npm run build && cd ..`
- **Project plan check (`Firebase Console → General → Usage`)**:
  - **Blaze or higher (primary path)** → enables Identity Platform blocking
    functions (`beforeCreated`, `beforeSignedIn`), `placeBid` / `acceptOffer` /
    `sellToBidder` callables, and Firestore triggers (`onReviewCreated`,
    `onReviewDeleted`, `mirrorPublicProfile`).
  - **Spark / no-blocking-functions fallback (`onUserCreateFallback`)**:
    - Identity Platform blocking functions are unavailable without Blaze +
      Identity Platform. In `functions/src/index.ts`, replace the
      `beforeCreated` / `beforeSignedIn` export with:
      ```ts
      // export { beforeCreated, beforeSignedIn } from './authGate';
      export { onUserCreateFallback } from './authGate';
      ```
    - `onUserCreateFallback` (defined in `functions/src/authGate.ts`) mints
      `{ srm: true }` on user creation and deletes non-`@srmap.edu.in` users,
      but **cannot** block unverified password logins on sign-in (F3).
    - Note: *any* Cloud Functions deployment (including `onUserCreateFallback`
      and `placeBid`) still requires Blaze — on literal Spark, functions cannot
      deploy at all and server-side enforcement must wait until the project is
      upgraded to Blaze.

---

## Cutover Sequence Overview (4 Steps)

| Cutover Step | Scope | Phases |
|---|---|---|
| **Step 1** | Auth Gate (`beforeCreated`, `beforeSignedIn`) + `srm` claim backfill + `publicProfiles` backfill (`--dry-run` → live) | Phases 1–2 |
| **Step 2** | Server Callables & Triggers (`placeBid`, `acceptOffer`, `sellToBidder`, `onReviewCreated`, `onReviewDeleted`, `mirrorPublicProfile`) | Phase 3 |
| **Step 3** | Client deploy (`main` → Vercel) + `firestore.rules`, `firestore.indexes.json`, `storage.rules` cutover | Phases 4–5 |
| **Step 4** | Remove INTERIM `/bids` rule (verify `allow create: if false`), enable Identity Platform + password policy, enable staged App Check, enable Firestore API | Phases 6–8 |

---

## Step 1 (Phases 1–2) — Auth Gate & Data Backfills

### Phase 1 — Deploy Auth Gate (`beforeCreated`, `beforeSignedIn`)

Ensure the `nodejs20` → `nodejs22` runtime bump is applied before live deploy:

```bash
firebase deploy --only functions:beforeCreated,functions:beforeSignedIn --project swapsociety-12531
```

New signups now receive `{ srm: true }`. Do **not** deploy `firestore.rules` yet.

### Phase 2 — Backfill `srm` Claims & `publicProfiles`

Run `--dry-run` first for both scripts, inspect the planned counts, then execute
live against `swapsociety-12531`:

```bash
# 1) Mint srm == true onto existing @srmap.edu.in Auth accounts (paginated listUsers, preserves existing claims)
GOOGLE_APPLICATION_CREDENTIALS=service-account.json \
FIREBASE_PROJECT_ID=swapsociety-12531 \
npx tsx scripts/backfill-srm-claims.ts --dry-run --project=swapsociety-12531

GOOGLE_APPLICATION_CREDENTIALS=service-account.json \
FIREBASE_PROJECT_ID=swapsociety-12531 \
npx tsx scripts/backfill-srm-claims.ts --project=swapsociety-12531

# 2) Project /users/{uid} -> /publicProfiles/{uid} (allowlist only, zero PII, <= 450 ops/batch)
GOOGLE_APPLICATION_CREDENTIALS=service-account.json \
FIREBASE_PROJECT_ID=swapsociety-12531 \
npx tsx scripts/backfill-public-profiles.ts --dry-run --project=swapsociety-12531

GOOGLE_APPLICATION_CREDENTIALS=service-account.json \
FIREBASE_PROJECT_ID=swapsociety-12531 \
npx tsx scripts/backfill-public-profiles.ts --project=swapsociety-12531
```

Until `backfill-srm-claims.ts` finishes, existing users lack `srm == true` and
will receive `PERMISSION_DENIED` once rules are deployed.

---

## Step 2 (Phase 3) — Server Callables & Firestore Triggers

### Phase 3 — Deploy All Cloud Functions

```bash
cd functions && npm run typecheck && npm run build && cd ..
firebase deploy --only functions --project swapsociety-12531
```

Deploys:
- `beforeCreated`, `beforeSignedIn` (`asia-south1`)
- `placeBid`, `acceptOffer`, `sellToBidder` (`asia-south1`)
- `onReviewCreated`, `onReviewDeleted`, `mirrorPublicProfile` (default region)

---

## Step 3 (Phases 4–5) — Client, Firestore Rules/Indexes & Storage Rules

### Phase 4 — Deploy Firestore Rules, Composite Indexes & Storage Rules

```bash
firebase deploy --only firestore:rules,firestore:indexes --project swapsociety-12531
firebase deploy --only storage --project swapsociety-12531
```

Rules are default-deny and require `request.auth.token.srm == true`.
`/publicProfiles/{uid}` is readable by SRM users and `allow write: if false;`.
Listing sale/auction bookkeeping (`soldToId`, `soldToName`, `soldPrice`,
`currentBid*`, `bidCount`) is Admin-SDK-only via `acceptOffer` / `sellToBidder` /
`placeBid`.

### Phase 5 — Deploy Client (Vercel)

Push to `main` — Vercel builds and deploys automatically. Verify the live site
(`https://swap-society.vercel.app/`) serves the new build (callable `placeBid`,
`publicProfiles` reads, `getIdTokenResult(true)` claim guard) before continuing.

---

## Step 4 (Phases 6–8) — Hardening Finalization (INTERIM Rule Removal, Password Policy, App Check)

### Phase 6 — Remove INTERIM `/bids` Rule & Configure Identity Platform Password Policy

1. **Verify INTERIM `/bids` rule removal**: Confirm `firestore.rules` sets
   `/bids/{bidId}` `allow create: if false;` (no interim client bid-create
   allowance remains) and re-deploy rules if any interim override was used
   during transition:
   ```bash
   firebase deploy --only firestore:rules --project swapsociety-12531
   ```
2. **Enable Identity Platform in Firebase Console** (required before the
   password policy API accepts updates):
   - Open **Firebase Console → `swapsociety-12531` → Authentication → Settings**
   - Click **Upgrade to Identity Platform** (requires Blaze plan)
   - Under **Authentication → Settings → Password policy**, verify or configure:
     - Enforcement: **ENFORCE** (`forceUpgradeOnSignin: true`)
     - Policy: **minimum 12 characters**
     - Complexity: require uppercase, lowercase, numeric, and non-alphanumeric characters
3. **Apply & verify via Admin SDK script**:
   ```bash
   # Dry-run first (works offline without credentials)
   npx tsx scripts/configure-password-policy.ts --dry-run

   # Live enforcement on swapsociety-12531
   GOOGLE_APPLICATION_CREDENTIALS=service-account.json \
   FIREBASE_PROJECT_ID=swapsociety-12531 \
   npx tsx scripts/configure-password-policy.ts --project=swapsociety-12531
   ```
   > Note: Do **not** target `FIREBASE_AUTH_EMULATOR_HOST` when applying the
   > production policy — the local Auth Emulator does not enforce Identity
   > Platform password complexity or `forceUpgradeOnSignin`.

The client signup form enforces matching rules (`password.length < 12`,
whitespace-only rejected, mixed-character classes).

### Phase 7 — Staged App Check Rollout

App Check is initialized in the client only when
`NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY` is set (reCAPTCHA Enterprise). Roll out
in strict order:

1. Create a reCAPTCHA Enterprise site key for `swap-society.vercel.app` and set
   `NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY` in Vercel environment variables.
2. Redeploy the client; confirm App Check tokens are issued cleanly before
   enforcing on the backend.
3. Set `APP_CHECK_ENFORCED=true` on the callable functions' environment config
   and redeploy `placeBid`, `acceptOffer`, and `sellToBidder`.

`placeBid`, `acceptOffer`, and `sellToBidder` enforce App Check only when
`APP_CHECK_ENFORCED === 'true'` (emulator runs are always exempt).

### Phase 8 — Firestore API Enablement & Live Smoke Test

Do **not** enable the Firestore API before Steps 1–3 are complete. Once they are
live, enable Firestore (if previously disabled), then smoke-test: login,
bidding (`placeBid` visible to seller & bidder only), offers
(`accept` / `decline` / `withdraw`), and listings (`pause` / `sold`).

---

## Rollback Procedure

If a production regression or lockout occurs during cutover:

1. **Firestore Rules Lockout / Regression**:
   - In **Firebase Console → Firestore Database → Rules → Version History**,
     select the last known good ruleset and click **Publish**, **or** check out
     the prior commit and run:
     ```bash
     firebase deploy --only firestore:rules --project swapsociety-12531
     ```
2. **App Check False Rejections on Callables**:
   - Immediately set `APP_CHECK_ENFORCED=false` in the Cloud Functions
     environment configuration and redeploy `placeBid`, `acceptOffer`, and
     `sellToBidder`:
     ```bash
     firebase deploy --only functions:placeBid,functions:acceptOffer,functions:sellToBidder --project swapsociety-12531
     ```
3. **Auth Gate (`beforeCreated` / `beforeSignedIn`) Blocking Legitimate Logins**:
   - If existing unverified password accounts are unexpectedly blocked, either
     trigger password-reset / `generateEmailVerificationLink(email)` for
     affected users, or temporarily switch `functions/src/index.ts` to
     `onUserCreateFallback` and redeploy:
     ```bash
     firebase deploy --only functions --project swapsociety-12531
     ```
4. **Client Regression**:
   - Use **Vercel Dashboard → Deployments → Instant Rollback** to restore the
     prior client build while keeping hardened Firestore rules and backend
     functions active (or roll back both together if API contracts changed).

---

## Post-Deploy Verification Checklist

### Path A — Active Spark-Only Checks
- [ ] `firestore.rules`, `firestore.indexes.json`, and `storage.rules` deployed to `swapsociety-12531`; `functions/` **not** deployed.
- [ ] `isSrm()` enforces `@srmap.edu.in` + `email_verified == true` across collections; unverified or non-SRM requests fail with `PERMISSION_DENIED`.
- [ ] `/publicProfiles/{uid}` contains `{ name, avatar, university, updatedAt }` (from `backfill-public-profiles.ts` or owner save) with zero PII (`email`, `phone`, `hostel`, `roomNumber`, `wishlist`) and zero stored `rating`/`totalReviews` (derived at read time via `getDerivedRating`).
- [ ] Transactional bidding (`bids.ts`), offer acceptance (`offers.ts`), and single-use sale links (`saleLinks.ts`, `/confirm/[token]`) update `available` / `buyers` / `soldTo*` cleanly while client tampering fails with `PERMISSION_DENIED`.
- [ ] Client signup enforces minimum 12 characters, mixed complexity, and rejects whitespace-only passwords; `script-src` contains neither `'unsafe-inline'` nor `'unsafe-eval'` (F7).
- [ ] `npm audit` in root and `functions/`: 0 critical, 0 high (F11).

### Path B — Blaze + Identity Platform Checks (When Upgraded)
- [ ] `functions/` deployed on `nodejs22` runtime (`firebase.json` & `functions/package.json` updated prior to live deploy).
- [ ] New `@srmap.edu.in` signup receives a verification email; unverified password logins are rejected (F3), while non-SRM domains are blocked (`beforeCreated`).
- [ ] `srm` custom claim is present on all existing `@srmap.edu.in` users (`backfill-srm-claims.ts` completed) and non-SRM accounts lack `srm`.
- [ ] `/publicProfiles/{uid}` contains `{ name, avatar, university, updatedAt }` (plus server-computed `rating`, `totalReviews` when review triggers are enabled) with zero PII (`email`, `phone`, `hostel`, `roomNumber`, `wishlist`).
- [ ] Bidding works end-to-end via `placeBid` callable; direct client `/bids` writes fail with `PERMISSION_DENIED`; bid docs contain no `bidderPhone`/`bidderEmail` (F2/F6).
- [ ] Offer `accept` / `decline` / `withdraw` transitions succeed (F5); listing `pause` and `sellToBidder` / `acceptOffer` sale bookkeeping succeed.
- [ ] Client cannot write `currentBid*`, `bidCount`, `soldTo*`, `soldPrice` (F4), nor forge `rating` / `totalReviews` / `isVerified` (F8).
- [ ] Identity Platform password policy is in `ENFORCE` mode (`minimum 12 characters`, uppercase, lowercase, numeric, non-alphanumeric, `forceUpgradeOnSignin: true`).
- [ ] `script-src` contains neither `'unsafe-inline'` nor `'unsafe-eval'` (F7) and the app hydrates cleanly via nonce middleware.
- [ ] `npm audit` in root and `functions/`: 0 critical, 0 high (F11).
