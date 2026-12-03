# Swap-Society — Security Verification Report (Round 2 remediation)

**Date:** 2026-11-29
**Repo:** `C:\Users\Ayyg\swap-society` · branch `main`
**Live app:** https://swap-society.vercel.app/
**Scope:** Round-2 findings F1–F11 (`extra-loopholes.md`) and the Round-1
Critical/High set re-checked per `re-audit-plan.md`.

---

## Verdict

> **🟡 CONDITIONAL GO — code is ready; live deployment is blocked.**
>
> Every finding is fixed and verified **at code level and against the Firebase
> emulator suite** (134/134 e2e, 50/50 static, 0 npm advisories). The live
> deployment has **not** happened yet, for two independent reasons:
>
> 1. The Firebase CLI is authenticated as an account that **cannot see**
>    `swapsociety-12531` (`firebase projects:list` returns four unrelated
>    projects). Rules/functions/storage cannot be deployed from this session.
> 2. The live site is still serving the **pre-remediation** build — its CSP
>    still contains `'unsafe-inline' 'unsafe-eval'` and lacks
>    `https://*.cloudfunctions.net` in `connect-src`, so the client work in this
>    branch has not reached production.
>
> Live verification of every data-layer finding is therefore **not possible
> yet**. Do not mark this as fully closed until `docs/SECURITY-REMEDIATION.md`
> §3 has been executed and the live checks in §5 below have been re-run.

---

## 1. What was executed

| Check | Command | Result |
|-------|---------|--------|
| Static suite | `npx vitest run tests/static` | **50/50 passed** (5 files) |
| Emulator e2e suite | `firebase emulators:exec --only auth,firestore,functions -- npx vitest run tests/e2e` | **134/134 passed** (7 files) |
| Functions build | `cd functions && npm run build` | clean |
| Functions typecheck | `cd functions && npm run typecheck` | clean |
| App typecheck | `npx tsc --noEmit` | clean |
| Production build | `npx next build` | clean (22 routes, middleware compiled) |
| Root dependency audit | `npm audit` | **0** (info 0, low 0, moderate 0, high 0, critical 0) |
| Functions dependency audit | `cd functions && npm audit` | **0** (all severities) |

The emulator suite exercises the real `firestore.rules`, the real Auth blocking
functions (`beforeCreated` / `beforeSignedIn`), and the real callables
(`placeBid`, `acceptOffer`, `sellToBidder`) — not mocks.

---

## 2. Finding-by-finding verification (F1–F11)

| # | Fix claimed | Verified by | Status |
|---|-------------|-------------|--------|
| **F1** | Offer binds to a real active listing at create; listing binding + display snapshot frozen on update; `acceptOffer` re-resolves the live listing in a transaction. | Rules tests T1-F10-01 (real listing required; wrong-seller and ghost-listing denials), Round-2 regression suite ("F1 retarget freezes"), `cross-feature` T3-06/T3-14. | ✅ Code + emulator |
| **F2** | Bid reads are participant-scoped (`bidderId == uid \|\| sellerId == uid`); client bid writes are `false`; `sellerId` denormalized by `placeBid`. | `FR-BASE-04` (bid read scoping with seeded `sellerId`), place-bid T1-F2-02 (identity-pinned query), Scenario 1/2 seller- and bidder-pinned queries. | ✅ Code + emulator |
| **F3** | Unverified password logins rejected (federated + fresh-signup exempt); verification email on signup; password reset flow added. | `auth-gates.e2e` suite (10 tests) incl. `EMAIL_NOT_VERIFIED` mapping and the fresh-signup exemption. | ✅ Code + emulator |
| **F4** | Bookkeeping (`currentBid*`, `bidCount`, `soldTo*`, `soldPrice`, auction timing, `sellerRating`) frozen; `price`/`startingBid` frozen once bidding starts; sales written only via callables. | T2-F4-04, "F4 freezes", "F4 price-freeze-on-bids", T3-13 (client `sold` write now denied → callable used). | ✅ Code + emulator |
| **F5** | `'paused'` legal on listing create/update; offers are `pending → accepted/declined/withdrawn` only; terminal states final; no-op branch removed. | T2-F9-02 (paused now legal), "F5 pause transitions", "F5 terminal transitions". | ✅ Code + emulator |
| **F6** | Bidding goes through the `placeBid` callable; App Check wired (opt-in); no `bidderPhone`/`bidderEmail` in bids or the client types. | place-bid e2e suite; `grep` for `bidderPhone`/`bidderEmail` returns nothing in `src/` or `functions/src/`. | ✅ Code + emulator |
| **F7** | CSP has no `'unsafe-inline'`/`'unsafe-eval'` in `script-src`; nonce middleware; `cloudfunctions.net` allowed. | `next-config-headers.test.ts` (10 tests), including the theme-script hash assertion and the storage-bucket precision test. Live header check in §5 still **pending**. | ✅ Code / ⏳ live |
| **F8** | `users` create requires neutral `rating/totalReviews/isVerified`; update freezes all three; `publicProfiles` mirrors display fields only. | `FR-BASE-01`, T1-F4-01/T2-F4-04 (mirror carries no rating), T1-F4-03 (zero forbidden PII). | ✅ Code + emulator |
| **F9** | Consent is server-authoritative, retry-once, fail-closed; `ConsentGate` mounted in the layout. | T3-01 signup→consent→claim→listing flow; static auth-policy tests. | ✅ Code + emulator |
| **F10** | `Access-Control-Allow-Origin: *` | Not repo config — see §4. | 🟡 Documented residual |
| **F11** | Dependency upgrades + `@grpc/grpc-js` override. | `npm audit` 0/0 (root and functions). | ✅ Verified |

---

## 3. Round-1 Critical/High re-check (code level)

| ID | Finding | Evidence | Status |
|----|---------|----------|--------|
| C-01 | Next.js RCE (was 16.1.6) | `package.json` → `next ^16.4.6`; `npm audit` 0 critical | ✅ |
| C-02 | SRM gate client-side only | `firestore.rules` gates every collection on `isSrm()` (`token.srm == true`); claim minted by blocking functions | ✅ |
| C-03 | Any user can rewrite any listing | Listing update requires `resource.data.sellerId == request.auth.uid`, `sellerId`/`createdAt` immutable | ✅ |
| C-04 | Message IDOR | Messages rule `get()`s the parent conversation and requires participation; `senderId == uid` | ✅ |
| C-05 | Client-controlled bidding | `placeBid` callable; client bid writes `false`; identity from the token | ✅ |
| H-01 | Offer IDOR / forged acceptance | Participant-only reads; `acceptOffer` callable; seller-only acceptance | ✅ |
| H-02 | PII leak on users/listings/reviews | `users` read is owner-only; `publicProfiles` carries no PII; listing read requires `isSrm()` | ✅ |
| H-03 | Review/trust integrity | Self-review denied, `reviewerId == uid`, rating 1–5, immutable; **hardcoded `sellerRating: 5.0` removed** — the form now seeds `profile.rating ?? 0` | ✅ |
| H-04 | Inventory denial via status writes | Seller-only status transitions (C-03) | ✅ |
| H-05 | Non-transactional bidding | `placeBid` runs a server transaction over listing + bid | ✅ |
| H-06 | Google sign-in before domain check | `beforeCreated` blocking function rejects non-SRM accounts pre-creation | ✅ |
| H-07 | Refresh token in localStorage | No Firebase user object is serialised; only profile fields are persisted | ✅ |

> Live re-verification of C-02…H-06 remains blocked until Firestore is enabled
> and the rules/functions are deployed (see the Firestore caveat in
> `re-audit-plan.md`).

---

## 4. F10 — `Access-Control-Allow-Origin: *`

Observed live on `GET /`:

```
Access-Control-Allow-Origin: *
Server: Vercel
```

**Not present in the repository.** There is no `vercel.json`, and a
case-insensitive search for `access-control` across `next.config.ts` and `src/`
returns nothing (the only hits are in `docs/pentest-agent-e-input-owasp.md`,
which *reports* the header). The header is emitted by the Vercel platform.

**Assessment:** low. The affected responses are public HTML/static assets; every
sensitive data path is Firebase (`*.googleapis.com`) behind auth, not governed
by this header. **Recommendation:** if it must be scoped, set a project-level
response header in the Vercel dashboard
(`Access-Control-Allow-Origin: https://swap-society.vercel.app`). Do **not**
also declare it in `next.config.ts` — duplicate `ACAO` headers cause browsers to
reject the response.

---

## 5. Live checks still required after deployment

Run these once §3 of `docs/SECURITY-REMEDIATION.md` is complete.

```bash
# F7 — CSP must NOT contain unsafe-inline/unsafe-eval in script-src
curl -sI https://swap-society.vercel.app/ | grep -i content-security-policy
#   expect: script-src 'self' 'nonce-…' 'strict-dynamic' https://apis.google.com …
#           connect-src … https://*.cloudfunctions.net
```

Manual, with two SRM accounts (seller + buyer):

- [ ] Unverified password login → "verify your email" message, no session.
- [ ] Password reset email arrives; reset link verifies the address; login then succeeds.
- [ ] Buyer places a bid; the bid is visible to the seller for that listing and
      **not** to a third SRM account.
- [ ] Offer: create → seller declines; create → buyer withdraws; create →
      seller accepts. A declined offer cannot be re-declined.
- [ ] Listing pause / resume works; "Sell to highest bidder" completes and the
      listing shows `sold` with the correct price.
- [ ] DevTools: a direct `updateDoc` of `soldPrice` / `currentBid` /
      `bidCount` / `sellerRating` is rejected.
- [ ] DevTools: writing your own `rating` / `totalReviews` / `isVerified` is rejected.
- [ ] Storage: avatar upload succeeds for an SRM user; an anonymous upload, a
      non-image, or a > 5 MB file is rejected.
- [ ] Listing contact fields show the profile's name/phone/location and are not editable.

---

## 6. Residual risks (accepted, documented)

1. **F10 CORS wildcard** — platform-emitted, cannot be removed repo-side; low impact (§4).
2. **`sellerRating` at create time** — frozen on update and seeded from
   `profile.rating`, but a crafted client could still set an arbitrary value on
   **create**. Display-only; authoritative reputation lives in `publicProfiles`.
   Long-term fix: stop denormalising it and read the rating from `publicProfiles`.
3. **Seller phone on a listing** — intentional product behaviour (WhatsApp
   contact). It is now derived from the owner's profile, so it can no longer be
   forged, but it is visible to every signed-in SRM user. If contact moves fully
   into chat, remove `sellerPhone` from the listing payload.
4. **No abuse-reporting channel** — unsolicited-contact mitigation currently
   relies on participant-gated chat. A `/reports` collection + report button is
   the recommended follow-up (rules must be added alongside it; the catch-all
   denies `/reports` today).
5. **Deployment account access** — the single hard blocker. Everything above is
   verified against the emulator; nothing is verified against production.

---

## 7. Sign-off

| Area | Owner action | State |
|------|--------------|-------|
| Code + rules + functions | complete in working tree, committed on `main` | ✅ |
| Test evidence | 134 e2e / 50 static / 0 audits | ✅ |
| Deploy | **needs `firebase login` as the `swapsociety-12531` owner** | ⛔ blocked |
| Live verification | pending deploy | ⏳ |
| Final Go/No-Go | **No-Go for production until deploy + §5 pass** | 🟡 |
