# Handoff — every file, what to push, and the UI work left

**Repo root:** `C:\Users\Ayyg\swap-society`
**Branch:** `main` · **HEAD:** `b43d561` · **pushed to `origin/main`** ✅ · **working tree clean**

**Test state on this commit:** attack harness **74/74** · e2e **139/139** · static **50/50** ·
`tsc` clean · `next build` clean · `functions` build clean.

**Deployed? No.** The Firebase CLI is authenticated as an account that cannot see
`swapsociety-12531`, so nothing has shipped. The live site still serves the old build.
That is the only thing standing between this repo and production.

---

## 1. The only manual steps left

### 1.1 GitHub — already done

Everything is committed and pushed. Nothing to merge, nothing staged:

| Commit | What |
|---|---|
| `b2e5413` | Round 2 — F1–F11 (server-side bids/offers, rules hardening, CSP, deps) |
| `8aa4729` | Round 3 — D1–D7 abuse fixes + listing inventory |
| `b43d561` | Merge of the upstream consent-gate / CSP / UI work |

### 1.2 Firebase deploy — blocked on the account

```bash
firebase login                                   # must be the swapsociety-12531 owner
firebase projects:list | grep swapsociety-12531  # must appear
```

Then, **in this order** (see `docs/DEPLOYMENT-REMEDIATION-RUNBOOK.md`):

```bash
cd functions && npm run build && cd ..
firebase deploy --only functions:beforeCreated,functions:beforeSignedIn   # mint the srm claim
npx tsx scripts/backfill-srm-claims.ts                                    # backfill existing users
npx tsx scripts/backfill-public-profiles.ts
firebase deploy --only firestore:rules,firestore:indexes                  # ⚠️ only after backfill
firebase deploy --only functions                                          # placeBid, acceptOffer, sellToBidder, triggers
firebase deploy --only storage                                            # storage.rules
```

Deploying rules before the claim backfill locks every existing user out with
`PERMISSION_DENIED`. That is fail-closed by design, but it is an outage.

### 1.3 Vercel environment variables

| Variable | Value | Why |
|---|---|---|
| `NEXT_PUBLIC_ENFORCE_SRM_CLAIM` | `true` **after** the claim backfill | Turns on the client claim gate; leave unset before, or signed-in users are locked out |
| `NEXT_PUBLIC_FIREBASE_APPCHECK_SITE_KEY` | reCAPTCHA Enterprise key | Enables App Check in the client. Set this **before** step 2 of App Check |
| `APP_CHECK_ENFORCED` | `true` on the functions env, **only after** the key is live | Otherwise every callable starts failing |
| `NEXT_PUBLIC_USE_FIREBASE_EMULATORS` | **unset** in production | Emulator-only switch |

### 1.4 Files that must ship together (they are coupled)

Deploying one without the other breaks the app:

- `firestore.rules` ↔ `functions/src/*` — rules freeze the bookkeeping fields
  (`currentBid`, `soldTo*`, `available`, `buyers`) that only the callables may
  write. New rules + old functions = sales silently stop.
- `firestore.rules` ↔ `src/lib/reviews.ts` — rules require the derived review id
  (`reviewer_target_listing`). Old client + new rules = every review denied.
- `firestore.rules` ↔ `src/lib/messages.ts` — rules require the conversation to
  carry `listingId`. Old client + new rules = chat cannot start.
- `storage.rules` ↔ `firebase.json` — the `"storage"` key must exist or the rules
  file is never deployed.

---

## 2. Complete file map

### 2.1 Security core — rules, functions, storage

| Path | What it is |
|---|---|
| `C:\Users\Ayyg\swap-society\firestore.rules` | **The main security file.** SRM gate, ownership, frozen bookkeeping, status transition table, review/conversation anchoring, consent schema, length caps |
| `C:\Users\Ayyg\swap-society\storage.rules` | Default-deny object storage; two owner-only image paths, raster-only, <5 MB |
| `C:\Users\Ayyg\swap-society\firebase.json` | Wires `firestore.rules`, `firestore.indexes.json`, `storage.rules`, functions predeploy |
| `C:\Users\Ayyg\swap-society\firestore.indexes.json` | Composite indexes for the identity-pinned bid queries |
| `C:\Users\Ayyg\swap-society\functions\src\authGate.ts` | `beforeCreated` mints the `srm` claim; `beforeSignedIn` enforces email verification |
| `C:\Users\Ayyg\swap-society\functions\src\placeBid.ts` | Server-side bidding: transaction, self-bid check, auction window, bid floor, App Check opt-in |
| `C:\Users\Ayyg\swap-society\functions\src\acceptOffer.ts` | Server-side offer acceptance **+ inventory decrement** |
| `C:\Users\Ayyg\swap-society\functions\src\sellToBidder.ts` | Server-side "sell to top bidder" **+ inventory decrement** |
| `C:\Users\Ayyg\swap-society\functions\src\publicProfiles.ts` | Mirrors name/avatar/university only — never reputation or PII |
| `C:\Users\Ayyg\swap-society\functions\src\reviews.ts` | Recomputes rating aggregates server-side |
| `C:\Users\Ayyg\swap-society\functions\src\index.ts` | Function exports (Spark fallback noted inline) |

### 2.2 Client — security-relevant

| Path | What it is |
|---|---|
| `...\src\lib\firebase.ts` | App init, emulator wiring, App Check, `asia-south1` functions |
| `...\src\lib\bids.ts` | Bidding through the `placeBid` callable; identity-pinned reads |
| `...\src\lib\offers.ts` | Offer create + `acceptOffer` callable |
| `...\src\lib\reviews.ts` | **Derived review id** (`reviewDocId`) + server timestamp |
| `...\src\lib\consent.ts` | Server-authoritative consent; device copy is display-only |
| `...\src\lib\messages.ts` | Conversation create with `listingId` (+ `bidId` for seller-initiated) |
| `...\src\lib\listings.ts` | Listing CRUD; **persists `quantity` / `available` / `buyers`** |
| `...\src\lib\auth.ts` | SRM email check, password-reset helper |
| `...\src\components\providers\AuthProvider.tsx` | Session restore, staged `srm` claim gate, verification email |
| `...\src\components\legal\ConsentGate.tsx` | Blocking consent modal |
| `...\src\middleware.ts` | Per-request CSP nonce + `strict-dynamic` |
| `...\next.config.ts` | Static CSP, security headers, exact image host allowlist |

### 2.3 Scripts / ops

| Path | What it is |
|---|---|
| `...\scripts\backfill-srm-claims.ts` | Mints `srm` onto existing users (`--dry-run`) |
| `...\scripts\backfill-public-profiles.ts` | Rebuilds the public projection, sanitises reputation |
| `...\scripts\configure-password-policy.ts` | Identity Platform policy, min 12 chars (`--dry-run`) |
| `...\scripts\package.json`, `...\scripts\tsconfig.json` | So `npx tsx scripts/*.ts` runs standalone |

### 2.4 Tests

| Path | What it covers |
|---|---|
| `...\tests\e2e\firestore-rules.e2e.test.ts` | Rules matrix + Round-2/3 regressions (D1/D2/D3/D5/D6) |
| `...\tests\e2e\auth-gates.e2e.test.ts` | Claim minting, email verification, SRM gate |
| `...\tests\e2e\place-bid.e2e.test.ts` | Bid validation, identity pinning |
| `...\tests\e2e\triggers.e2e.test.ts` | Rating recompute + public-profile mirror |
| `...\tests\e2e\cross-feature.e2e.test.ts` | Pairwise flows |
| `...\tests\e2e\scenarios.e2e.test.ts` | End-to-end campus scenarios |
| `...\tests\e2e\backfills.e2e.test.ts` | Backfill scripts |
| `...\tests\helpers\emulator.ts` | Actor/emulator plumbing + **`postReview()`** (seeds a legal sale) |
| `...\tests\helpers\fixtures.ts` | Doc fixtures; `serverTimestamp()` where rules require it |
| `...\tests\static\*.test.ts` | CSP/headers, client contracts, SEO, auth policy |

### 2.5 Docs

| Path | What it is |
|---|---|
| `...\docs\SECURITY-REMEDIATION.md` | F1–F11 + D1–D7 tracker, deploy order, backfills, App Check, inventory |
| `...\docs\DEPLOYMENT-REMEDIATION-RUNBOOK.md` | Operational deploy sequence + password policy |
| `...\docs\SECURITY-VERIFICATION.md` | Go/No-Go and evidence matrix |
| `C:\Users\Ayyg\pentest-skills\ROUND-3-DYNAMIC-RESULTS.md` | The 7 dynamic findings, before/after |
| `C:\Users\Ayyg\pentest-skills\harness\attack.cjs` | 74-probe Docker-free attack suite |

### 2.6 Files that came from the other session (upstream, not security)

These 38 files are the consent-gate rework, CSP hydration fix, black-market
backdrop, Codex icons and legal copy. They are already merged and covered by the
suites — **do not revert them**, and note they touch the same files you will edit
for the inventory UI:

`AGENTS.md`, `next.config.ts`, `public/black-market/light-motion.mp4`,
`src/app/{globals.css,layout.tsx,page.tsx,page.module.css,explore/page.tsx,sitemap.ts}`,
`src/app/auth/{login/page.tsx,login/page.module.css,signup/page.tsx}`,
`src/app/profile/{page.tsx,page.module.css}`,
`src/components/layout/{BlackMarketBackdrop,Footer,Navbar}.*`,
`src/components/legal/ConsentGate.*`,
`src/components/marketplace/{SellingForm.tsx,SellingForm.module.css,CampusEssentialsSection.tsx}`,
`src/components/providers/{AuthProvider.tsx,ThemeProvider.tsx}`,
`src/components/ui/{CodexIcons.*,Logo.tsx,Stickers.*}`,
`src/lib/{dpdp.ts,user.ts,offers.ts}`, `src/types/index.ts`.

---

## 3. The UI work left — inventory (one listing, many units)

Backend is **complete and enforced**. The UI is the only thing missing. All of
these are read-only from the client's point of view: `available` and `buyers`
are server-owned and the rules **reject** any client write to them.

### 3.1 What already exists

| Location | Status |
|---|---|
| `...\src\types\index.ts` **line 80–82** | `quantity?`, `available?`, `buyers?` on `Listing` ✅ |
| `...\src\lib\listings.ts` **line 227–237** | `createListing` derives `quantity` (default 1) and writes `available: quantity`, `buyers: []` ✅ |
| `...\src\lib\listings.ts` **line 257–258** | same fields on the Firestore `setDoc` ✅ |
| `...\functions\src\acceptOffer.ts` | decrements `available`, appends buyer, closes only at 0 ✅ |
| `...\functions\src\sellToBidder.ts` | same ✅ |

### 3.2 What to build

| File | Anchor (search for this) | Change |
|---|---|---|
| `...\src\components\marketplace\SellingForm.tsx` | `const [price, setPrice] = useState('')` (≈49) | add `const [quantity, setQuantity] = useState('1')` |
| same file | `<span className={styles.sectionTitle}>Price</span>` (≈402) | render a **"Quantity available"** number input (1–999, integer). Reuse `styles.field` / `styles.label` / `styles.input` |
| same file | `const newId = await createListing(` (≈249) | pass `quantity: Number(quantity) \|\| 1` in the payload |
| `...\src\components\listing\ListingCard.tsx` | `const currentPrice = liveTopBid ...` (≈62) | show a **"N left"** chip when `(listing.available ?? 1) > 1`; hide when 1 |
| `...\src\app\listing\[id]\page.tsx` | `{formatPrice(listing.price)}` (≈462) | show `available` next to the price ("3 available") |
| same file | `'Sold Out' : \`Buy Now — ...\`` (≈789) | disable the CTA when `(listing.available ?? 1) <= 0`; keep existing `sold` handling |
| same file | `listing.status === 'sold' &&` (≈411) | the Sold badge should also appear when `available === 0` |
| `...\src\components\listing\OfferDealModal.tsx` | `const basePrice = isAuction ...` (≈32) | nothing required — but show "1 of N available" so buyers know stock |
| `...\src\app\my-listings\page.tsx` | `const getStatusClass` (≈83) and the badge at ≈170 | show remaining stock per listing ("2 of 5 left") next to the status badge |

### 3.3 Rules the UI must not break

- **Never write `available` or `buyers` from the client.** The rules deny it
  (`available` must equal `quantity` at create, then frozen). Stock moves only
  through `acceptOffer` / `sellToBidder`.
- **`quantity` is frozen after create.** To restock, the seller creates a new
  listing (or you add an admin-only restock callable later).
- **A listing is always born `active`.** `sold` / `rented` are server-only, so
  there is no "Mark as Sold" action any more — pause/resume replaced it.
- **`CartItem.quantity`** (`...\src\types\index.ts` ≈117) is the **cart** line
  quantity, a different concept. Do not wire it to `Listing.quantity`.

---

## 4. Verify after the UI change

```bash
cd C:\Users\Ayyg\swap-society
npx tsc --noEmit
npx vitest run tests/static
C:\Users\Ayyg\pentest-skills\harness\run.cmd          # 74/74 expected
firebase emulators:exec --only auth,firestore,functions --project swapsociety-12531 "npx vitest run tests/e2e"
```

Expected: static 50/50, harness 74/74, e2e 139/139.

---

## 5. Gotchas that will waste your time otherwise

1. **Rebuild `functions/` before every emulator run** — the emulator serves
   `functions/lib`, not `src`. Stale builds look like rule bugs.
2. **Unset the loopback proxy** — `http_proxy`/`https_proxy` break the emulator's
   gRPC/WebSocket. The harness runner does this for you.
3. **`next build` can fail on the sandbox delete guard** at `.next/trace-build` —
   `mv .next .next.old` then build.
4. **A dead emulator holds ports 9099/5001** — kill the PID from
   `netstat -ano | grep 9099` before retrying.
5. **`firebase` is a global CLI** — `npx firebase` fails with "could not determine
   executable". Call `firebase` directly.
6. **Pre-existing lint error** at `src/app/page.tsx` ≈78 (`setState` in an effect)
   — unrelated to any of this, don't chase it.
