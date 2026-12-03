# Swap-Society — Security Remediation Procedure

**Project:** `swapsociety-12531` · **Live app:** https://swap-society.vercel.app/
**Scope:** Round-2 pentest findings **F1–F11** (`extra-loopholes.md`), plus the
hardening follow-ups tracked as Goal 6.
**Companion docs:** `docs/DEPLOYMENT-REMEDIATION-RUNBOOK.md` (operational deploy
order + password policy), `docs/SECURITY-VERIFICATION.md` (post-deploy
verification report and Go/No-Go).

This document is the procedure the `firestore.rules` header points at. Read it
end to end **before** deploying anything: the order below is load-bearing.

---

## 1. What changed, finding by finding

| # | Severity | Finding | Fix | Where |
|---|----------|---------|-----|-------|
| **F1** | High | A pending offer could be silently retargeted to a different listing, so a seller could accept a cheap offer against an expensive item. | Offer `create` now `get()`s the real listing and requires `listing.sellerId == claimed sellerId` **and** `listing.status == 'active'`. Offer `update` freezes `listingId` + the whole display snapshot (`listingTitle`, `listingImage`, `message`, `isRental`, rental dates/days). `acceptOffer` re-validates the binding against the **live** listing inside a transaction. | `firestore.rules` (offers), `functions/src/acceptOffer.ts` |
| **F2** | High | Every SRM user could read every bidder's phone and email; the bids read rule was unscoped. | Bid reads require `isSrm()` **and** participant identity: `bidderId == uid || sellerId == uid`. `sellerId` is denormalized into each bid by `placeBid` because rules cannot per-document `get()` inside a list evaluation — so queries **must** pin `bidderId` or `sellerId`. Bid create/update/delete are `false` for clients. | `firestore.rules` (bids), `functions/src/placeBid.ts`, `src/lib/bids.ts` |
| **F3** | High | SRM email squatting / pre-account-takeover: the domain was checked, ownership never proven; no password reset. | `beforeSignedIn` rejects password logins with `emailVerified === false` (federated identities and fresh signups exempt). Signup sends a verification email. `sendPasswordReset` + `/auth/reset-password` added; "Forgot password?" on login. Login maps `EMAIL_NOT_VERIFIED` to a clear message. | `functions/src/authGate.ts`, `src/components/providers/AuthProvider.tsx`, `src/lib/auth.ts`, `src/app/auth/reset-password/page.tsx`, `src/app/auth/login/page.tsx` |
| **F4** | High | Listing owner could forge auction/sale bookkeeping (`currentBid`, `bidCount`, `soldTo*`, `soldPrice`, auction timing) — shill bids, fake sale records, mid-auction price edits. | All bookkeeping fields frozen on client `update`. `price` / `startingBid` freeze once `bidCount > 0`. Sales are written **only** by Admin SDK via `sellToBidder` / `acceptOffer` / `placeBid`. | `firestore.rules` (listings), `functions/src/sellToBidder.ts`, `functions/src/acceptOffer.ts` |
| **F5** | Medium | Client/rules status-vocabulary drift: offers could never be declined or withdrawn, listings never paused — every Reject/Cancel/Pause was `PERMISSION_DENIED`. | `'paused'` added to the listing status whitelist (create + update). Offer vocabulary is exactly `pending → accepted/declined` (seller) or `pending → withdrawn` (buyer); terminal states are final. The old same-status no-op branch was **removed** (it let a buyer re-decline a declined offer). | `firestore.rules`, `src/app/offers/page.tsx`, `src/types/index.ts` |
| **F6** | Medium | `placeBid` was unreachable from the client and App Check was never initialized: remote bidding silently dead, UI reported false success. | `src/lib/bids.ts` rewritten around `httpsCallable('placeBid')` — no local transaction, no localStorage truth, `HttpsError` propagated. App Check initialized (reCAPTCHA Enterprise) when a site key is present; `placeBid` enforces App Check only when `APP_CHECK_ENFORCED === 'true'`. | `src/lib/bids.ts`, `src/lib/firebase.ts`, `functions/src/placeBid.ts` |
| **F7** | Medium | Deployed CSP neutralized itself with `script-src 'unsafe-inline' 'unsafe-eval'`. | `next.config.ts` CSP drops both, pins the theme-script hash `sha256-dxntZIYhC6eEsY7Ha2zUOT/h2l6LscRRbUpM5nMVIrg=`, and adds `https://*.cloudfunctions.net` to `connect-src`. `src/middleware.ts` adds a per-request nonce + `strict-dynamic` at runtime (Next's inline bootstrap scripts would otherwise be blocked). | `next.config.ts`, `src/middleware.ts`, `src/app/layout.tsx` |
| **F8** | Medium | Reputation was self-serve: a user could set their own `rating` / `totalReviews` / `isVerified`, and the `publicProfiles` mirror published it. | `users` create requires neutral `rating == 0, totalReviews == 0, isVerified == false`; update freezes all three. `mirrorPublicProfile` copies **name / avatar / university only** — never reputation. Listing `sellerRating` is frozen on update. | `firestore.rules` (users, listings), `functions/src/publicProfiles.ts` |
| **F9** | Low | Consent gate was client-side and its fallback forgeable; the consent record could silently never exist. | `src/lib/consent.ts` is server-authoritative: no localStorage satisfaction, retry-once write returning a boolean, fail-closed read. `ConsentGate` mounted in `layout.tsx`. | `src/lib/consent.ts`, `src/components/legal/ConsentGate.tsx`, `src/app/layout.tsx` |
| **F10** | Low | Live responses emitted `Access-Control-Allow-Origin: *`. | **Platform-emitted, not repo config** — see §8. | — |
| **F11** | Medium | 5 high / 8 moderate advisories in the Firebase / gRPC / uuid chain. | Root `firebase@12.19.0`, `firebase-admin@14.5.1`, plus `overrides: { "@grpc/grpc-js": "^1.14.7" }`. `npm audit` is now **0 vulnerabilities** in both root and `functions/`. | `package.json`, `functions/package.json` |

---

## 2. Prerequisites

- **Firebase CLI authenticated with an account that owns `swapsociety-12531`.**
  Verify before anything else:
  ```bash
  firebase login
  firebase projects:list | grep swapsociety-12531
  ```
  If the project is missing, the CLI is on the wrong account — stop and re-login.
  (A CLI session logged into a different Google account can still *run* commands;
  they will fail at deploy time with 403. Check first.)
- **Blaze plan.** Every item here that lives in `functions/` — including the
  Spark fallback and `placeBid` — requires Blaze. On literal Spark the functions
  cannot deploy at all and the bidding/auth hardening must wait for an upgrade.
- **Node 20** for functions (runtime `nodejs20`); the local toolchain is Node 24
  and builds fine, but the deployed runtime is 20.
- Admin credentials for the backfill scripts: either
  `GOOGLE_APPLICATION_CREDENTIALS=/path/service-account.json` or an authenticated
  `firebase login` plus Application Default Credentials.

---

## 3. Deploy sequence (order matters)

Deploying hardened rules before the `srm` claim exists on existing users locks
**every** existing account out with `PERMISSION_DENIED` — that is the intended
fail-closed behaviour, but it is an outage. Follow the order.

```bash
# 0. Sanity: build + tests green locally
cd functions && npm run build && cd ..
npm run test:static              # 50/50
npm run test:emulators           # 134/134  (rebuild functions first, always)

# 1. Blocking functions (mints the `srm` claim on new signups)
firebase deploy --only functions:beforeCreated,functions:beforeSignedIn \
  --project swapsociety-12531

# 2. Backfill the claim onto EXISTING users  (§4)
npx tsx scripts/backfill-srm-claims.ts --dry-run
npx tsx scripts/backfill-srm-claims.ts

# 3. Public-profile backfill (projection + reputation sanitisation, §4)
npx tsx scripts/backfill-public-profiles.ts --dry-run
npx tsx scripts/backfill-public-profiles.ts

# 4. Firestore rules + indexes
firebase deploy --only firestore:rules,firestore:indexes --project swapsociety-12531

# 5. Remaining Cloud Functions
firebase deploy --only functions --project swapsociety-12531

# 6. Storage rules (§7)
firebase deploy --only storage --project swapsociety-12531

# 7. Client — push to main, Vercel deploys automatically
git push origin main

# 8. Password policy (§6)
GOOGLE_APPLICATION_CREDENTIALS=service-account.json \
FIREBASE_PROJECT_ID=swapsociety-12531 \
npx tsx scripts/configure-password-policy.ts --dry-run
#   …then without --dry-run

# 9. App Check — only after the client key is live (§5)
```

> **Rebuild functions before every emulator run.** The Functions emulator serves
> `functions/lib`, not `functions/src`. A stale build produces failures that look
> like rule bugs.

> **Do not enable the Firestore API before steps 1–5.** Enabling it first exposes
> the old, unhardened rule set to live traffic.

---

## 4. `srm` claim minting and backfill

### Minting (new users)

`functions/src/authGate.ts` exports two Identity Platform **blocking functions**:

- `beforeCreated` — rejects non-`@srmap.edu.in` signups and stamps
  `{ srm: true }` into the new user's custom claims.
- `beforeSignedIn` — re-stamps the claim if it is missing (covers users created
  while the gate was down) and enforces F3 (unverified password logins denied).

**Critical implementation detail:** `beforeSignedIn` *also fires on the automatic
sign-in that immediately follows signup*. Without the `isFreshSignup()` exemption
(`additionalUserInfo.isNewUser === true`, or `lastSignInTime - creationTime < 10s`
and `now - creationTime < 10min`), a brand-new user is rejected before they can
ever verify their email — signup deadlocks. Do not "simplify" that branch away.

### Spark fallback

On Spark (or if Identity Platform blocking functions are unavailable), replace
the export in `functions/src/index.ts`:

```ts
// export { beforeCreated, beforeSignedIn } from './authGate';
export { onUserCreateFallback } from './authGate';
```

The fallback runs as an Auth `onCreate` trigger. It mints the claim for new
users but cannot block a login, so F3's unverified-login rejection is not
enforced on Spark. Note again: the fallback itself still needs Blaze to deploy.

### Backfill of existing users

`scripts/backfill-srm-claims.ts` — paginated `listUsers`, exact-domain match on
`@srmap.edu.in`, **preserves existing claims**, `--dry-run` supported. Run it
before deploying rules. Until it completes, existing users see
`PERMISSION_DENIED` everywhere.

`scripts/backfill-public-profiles.ts` — rebuilds `publicProfiles` from `users`
using an allowlist projection (`name`, `avatar`, `university`), sanitises
`NaN`/negative reputation values, and writes in batches of ≤450 ops.

### F3 migration note — existing unverified users

Deploying `beforeSignedIn` denies **every** existing password user whose email
was never verified. Before/at deploy time, handle them one of two ways:

1. **Password-reset path (no code):** the user hits "Forgot password?" on
   `/auth/login`, follows the reset link, and the reset flow verifies the email
   address — after which login succeeds.
2. **Email-link backfill (bulk):** for each affected account, generate an
   email-verification link with the Admin SDK
   (`admin.auth().generateEmailVerificationLink(email)`) and deliver it. Do this
   for the accounts you can identify as unverified *before* flipping the rule on.

Federated (Google) identities are exempt and unaffected. Announce the change to
users before deploying so the reset path is not a surprise.

---

## 5. App Check rollout

App Check is **opt-in** in code so emulators and staged rollouts work:

- Client: `initializeAppCheck(ReCaptchaEnterpriseProvider)` runs only when
  `NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY` is set.
- Server: `placeBid`, `acceptOffer`, `sellToBidder` set
  `enforceAppCheck: process.env.APP_CHECK_ENFORCED === 'true'`.

Order:

1. Create a reCAPTCHA Enterprise site key for the production domain.
2. Set `NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY` in Vercel env and redeploy the
   client. Confirm tokens are being issued — **no enforcement yet**.
3. Watch the Functions/App Check metrics until a healthy share of traffic is
   attested.
4. Set `APP_CHECK_ENFORCED=true` on the functions' environment and redeploy the
   functions.
5. Never enable enforcement while the client key is unset: every callable would
   start failing.

---

## 6. Password policy

Identity Platform project config, `ENFORCE` mode, **minimum 12 characters** with
mixed complexity. Apply with `scripts/configure-password-policy.ts` (dry-run
first). The client mirrors the same rule at signup: length ≥ 12, no
whitespace-only password, mixed character classes.

---

## 7. Storage rules

`storage.rules` (wired into `firebase.json` as `"storage": { "rules": … }`) is
default-deny with exactly two open paths:

| Path | Read | Write |
|------|------|-------|
| `users/{uid}/avatar_*` | signed-in SRM | owner only, raster image, < 5 MB |
| `listings/{listingId}/*` | signed-in SRM | listing owner (or pre-creation), raster image, < 5 MB |

SVG is excluded on purpose — an `image/svg+xml` object served from the storage
origin can carry script. Listing photos are uploaded *before* the listing
document exists, so writes are allowed while the doc is absent and become
owner-only once it exists. Everything not matched falls through to
`allow read, write: if false`.

---

## 8. Residual risks and explicit decisions

### F10 — `Access-Control-Allow-Origin: *`

**Not in the repo.** There is no `vercel.json` and no `access-control` string
anywhere in `next.config.ts` or `src/`; the header is emitted by the Vercel
platform for these responses. It therefore cannot be removed repo-side.

Impact is low: the responses are public HTML/static assets, and all sensitive
data sits behind Firebase auth on `*.googleapis.com`, not behind this header.
If it must be scoped, set a project-level response header in the Vercel
dashboard (`Access-Control-Allow-Origin: https://swap-society.vercel.app`).
Do **not** also add it in `next.config.ts` — duplicate `ACAO` headers make
browsers reject the response outright.

### Unsolicited contact

Seller contact details are no longer free-typed (`SellingForm.tsx` derives
`sellerName` / `sellerPhone` / `sellerUniversity` from the owner's profile and
renders them read-only) and the WhatsApp / `mailto:` deep links in
`SellerHighestBidPanel.tsx` were removed — deals are brokered through the
participant-gated chat. A buyer can no longer lift a phone number out of a bid
panel.

**Recommended follow-up:** a `/reports` collection plus a report button for
harassment. It is not implemented here; the catch-all rule currently denies
writes to `/reports`, so adding it requires a rules entry alongside the UI.

### Client-generated document IDs

Listings, bids, and offers use client-generated IDs (`item_…`, `bid_…`,
`offer_…`). A `create` against an ID that already exists is an **update**, and
updates are where the hardening lives:

- `bids`: client create/update/delete are all `false` — no overwrite path.
- `listings`: update requires ownership, freezes bookkeeping, `createdAt`, and
  `sellerId`; there is no way to hijack another seller's listing.
- `offers`: update freezes identity, price, listing binding and the display
  snapshot, and is transition-gated.

So a guessed/colliding ID cannot be used to overwrite an existing document.

### `sellerRating` at create time

Listing `sellerRating` is frozen on update (F8) and the client now seeds it from
`profile.rating ?? 0` instead of a hardcoded `5.0`. A malicious client could
still set an arbitrary `sellerRating` **at create time**, because validating it
against the `users` document would add a `get()` to every listing create.
Residual severity is low (it is a display-only number, and the authoritative
reputation lives in `publicProfiles`). The clean long-term fix is to stop
denormalising `sellerRating` onto listings and read it from `publicProfiles` in
`src/app/listing/[id]/page.tsx`.

---

## 9. Acceptance checks

- [ ] `firebase projects:list` shows `swapsociety-12531` for the deploying account.
- [ ] New signup receives a verification email; unverified password login is
      rejected with the "verify your email" message.
- [ ] `srm` claim present on backfilled users (`getIdTokenResult().claims.srm`).
- [ ] Bidding works end-to-end through the callable; no bid document carries
      `bidderPhone` / `bidderEmail`; a plain `where('listingId','==',…)` list
      query is **denied** by design.
- [ ] Offer accept / decline / withdraw all succeed; a declined offer cannot be
      re-declined.
- [ ] Listing pause works; client cannot write `currentBid*`, `bidCount`,
      `soldTo*`, `soldPrice`, `sellerRating`.
- [ ] A user cannot write their own `rating` / `totalReviews` / `isVerified`.
- [ ] Live `content-security-policy` has no `'unsafe-inline'` / `'unsafe-eval'`
      in `script-src`, and the app still hydrates (nonce middleware).
- [ ] `npm audit` → 0 in root and `functions/`.
- [ ] Storage: an authenticated SRM user can upload an avatar; an unauthenticated
      or non-SRM user cannot; a non-image or > 5 MB upload is denied.

---

## 10. Round 3 — abuse hardening (D1–D7) and inventory

Round 2 hardened **who may write**. Round 3 closes **what they may do once
allowed** — the abuse layer that authorization alone does not cover. All of it
was found by executing attacks against the emulator, not by reading code
(`C:/Users/Ayyg/pentest-skills/harness/attack.cjs`).

| ID | Issue (before) | Control (now) |
|----|----------------|---------------|
| **D1** | Listing bookkeeping could be injected at **create** — a listing born `sold`, or carrying a fake `currentBid` that becomes the bid floor and makes the auction permanently un-biddable. | `neutralBookkeeping()` on create: `currentBid`, `currentBidder*`, `bidCount`, `soldTo*`, `soldPrice` must be neutral. The auction window remains settable at create. |
| **D2** | Any SRM user could DM any other by naming themselves in `participantIds` — which defeated the "chat is participant-gated" mitigation. | Conversation create is anchored: exactly 2 participants, caller included, a real `listingId`, the listing's real seller as the other party; a seller may only open a chat with a bidder (`bidId` anchor). |
| **D3** | One account could drive any rating to 1.0 (no review uniqueness) and backdate reviews (`createdAt` client-supplied). | Derived doc id `reviewer_target_listing` enforced in rules (a 2nd review is a denied update), plus a **real sold listing** requirement and `createdAt == request.time`. |
| **D4** | The consent record accepted any shape and any rewrite, so the subject controlled their own evidence. | `keys().hasOnly([...])`, bounded version strings, `acceptedAt == request.time`, `method` enum. |
| **D5** | No status transition matrix: `sold → active` resurrection and client-authored fake sales. | `active → {paused, deleted}`, `paused → {active, deleted}`, `sold/rented → deleted`. `sold`/`rented` are server-only. |
| **D6** | `participantIds` unbounded → one message to 200 inboxes. | `size() == 2`. |
| **D7** | No length caps outside messages → 900 KB documents. | Caps on `title`, `description`, `images`, `comment`, offer `message`/`listingTitle`/`listingImage`. |

### Inventory — one listing, many units

The same item no longer has to be listed N times. A listing carries:

- **`quantity`** — units offered (integer 1–999), set by the seller at create, frozen after.
- **`available`** — units left, **server-owned**; must equal `quantity` at create, frozen after.
- **`buyers`** — uids who bought a unit, **server-maintained**; also what authorises a review.

`acceptOffer` and `sellToBidder` take **one unit each** (`available -= 1`, buyer
appended to `buyers`) and only close the listing when `available` reaches 0.
Because stock is frozen in rules and only the Admin SDK moves it, a client cannot
understate stock at create, refill it later, or edit `quantity` after sales have
started.

**UI status:** backend + types are complete (`Listing.quantity/available/buyers`,
`createListing` persists them). The sell/pause UI for multi-unit listings is
deliberately left for the next UI pass. The client-side "Mark as Sold" action was
removed — a sale is now a server event, so sellers pause/resume instead.

### Deploy note

Round 3 changes `firestore.rules` **and** `functions/`, so the runbook order in
§3 still applies — deploy functions first, then rules. No new backfill is
required: listings created before this change simply have no `quantity`/
`available`, and the rules default them to 1, which the callables honour.
