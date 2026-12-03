# SwapSociety

**A peer-to-peer campus marketplace built exclusively for verified .edu.in students.**

Buy fresh snacks, rent electronics and gear, and trade everyday essentials directly with students in your own hostel — with zero brokers, verified `.edu.in` access, instant English/Telugu switching, and direct WhatsApp ordering.

**Live App:** [swapsociety.app](https://swapsociety.app/) ([swap-society.vercel.app](https://swap-society.vercel.app/)) · **Contact & Suggestions:** `swap.society.official@gmail.com`

---

## Table of Contents

- [Key Features](#key-features)
- [Tech Stack](#tech-stack)
- [Architecture Overview (Spark Rules-First)](#architecture-overview-spark-rules-first)
- [Project Structure](#project-structure)
- [App Routes](#app-routes)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Testing & Quality Checks](#testing--quality-checks)
- [Deployment](#deployment)
- [Security & Privacy](#security--privacy)
- [Documentation](#documentation)

---

## Key Features

- **Verified Campus Access (`.edu.in`)**: Sign up and log in using verified Campus email addresses, enforced in both client guards and Firestore security rules (`isEduIn()`).
- **Hostel-Scoped Marketplace**:
  - Students set and update their hostel and room number in `/profile` across all 9 official campus hostels: `Ganga A`, `Bhramaputra (Ganga B)`, `Saraswati (NH)`, `Vedavati`, `Tista`, `Yamuna`, `Krishna`, `Kavari`, and `Godavari`.
  - Browsing on `/explore` filters directly to your campus hostel, with dedicated **Campus Essentials** and **Black Market** views plus category, search, and Rent/Buy filters.
- **Fast Single-Photo Listing Creation**: Streamlined `/listing/create` flow with a single compressed photo upload, mobile/WhatsApp contact verification, automatic hostel assignment, and per-hostel Cloudinary upload routing for the active test-run hostels (`Vedavati`, `Ganga A`, `Saraswati (NH)`).
- **Direct WhatsApp Ordering & In-App Chat**:
  - One-tap **Chat on WhatsApp** and **Order on WhatsApp** actions on listings, plus real-time in-app `/messages`, `/offers`, and single-use 2-hour buyer confirmation links (`/confirm/[token]`).
- **Bilingual English / Telugu UI (`EN / తె`)**: Navbar toggle powered by an instant dictionary (`src/lib/i18n/telugu.ts`) backed by a rate-limited `/api/translate` proxy while preserving typography and design styling.
- **Mobile-First Design & Theme Support**: Responsive layout with sticky mobile bottom navigation (`MobileTabBar`), light/dark themes (`ThemeProvider`), wishlist tracking, user ratings derived from `/reviews`, and opt-in usage analytics (`ConsentGate`).

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Framework** | Next.js 16 (App Router, Turbopack), React 19, TypeScript |
| **Styling & Motion** | CSS Modules with design tokens (`globals.css`), Framer Motion, Lucide React |
| **Auth & Database** | Firebase Authentication & Cloud Firestore (Spark plan, rules-first) |
| **Media Storage** | Cloudinary (unsigned per-hostel upload presets) & compressed image fallbacks |
| **Testing** | Vitest (`tests/static` & `tests/e2e`), `@firebase/rules-unit-testing`, Firebase Emulator Suite |
| **Observability** | Sentry (`@sentry/nextjs`), PostHog (`posthog-js`, opt-in consent gated) |
| **Hosting** | Vercel (Frontend + Next.js Edge/Proxy) & Firebase (`swapsociety-12531`) |

---

## Architecture Overview (Spark Rules-First)

SwapSociety runs fully live on the **Firebase Spark plan** without requiring Cloud Functions billing (`functions/` is kept in the repository for any future Blaze upgrade; see [functions/README.md](functions/README.md)):

- **Access Control (`firestore.rules`)**: Enforces verified `.edu.in` email tokens (`isEduIn()`), schema validation on `/users`, campus hostel allowlists (`isCampusHostel` for profiles, `isLiveHostel` for test-run listings), single-image caps, and state-transition checks on listings, offers, and sale links.
- **Public Profiles (`/publicProfiles/{uid}`)**: Exposes only non-PII display fields (`name`, `avatar`, `university`), synced when a user saves their profile and via [scripts/backfill-public-profiles.ts](scripts/backfill-public-profiles.ts).
- **Serverless Client Workflows**: Offers (`src/lib/offers.ts`), single-use 2-hour confirmation links (`src/lib/saleLinks.ts`), bidding transactions (`src/lib/bids.ts`, currently UI-disabled via `BIDDING_ENABLED = false`), and read-time review rating aggregation (`src/lib/reviews.ts`) execute through Firestore transactions validated server-side by security rules.

---

## Project Structure

```text
.
├── docs/                       # Deployment runbooks, security & architecture docs
├── functions/                  # Future Blaze-only Cloud Functions (not deployed on Spark)
├── public/                     # Static public assets
├── scripts/                    # Admin utilities (public profile backfill, claims, password policy)
├── src/
│   ├── app/                    # Next.js App Router pages, API routes & metadata routes
│   ├── components/
│   │   ├── layout/             # Navbar, Footer, MobileTabBar, BlackMarketBackdrop
│   │   ├── legal/              # DPDP ConsentGate and legal page layouts
│   │   ├── listing/            # ListingCard, HostelPhotoBadge, Offer/Bid modals, SaleLinkPanel
│   │   ├── marketplace/        # SellingForm & CampusEssentialsSection
│   │   ├── profile/            # ReviewModal
│   │   ├── providers/          # Auth, Language, Theme, ProtectedRoute, MandatoryProfileGate
│   │   └── ui/                 # Logo, Segmented controls, Skeletons, Stickers, Toast, CodexIcons
│   ├── lib/                    # Firebase client, Cloudinary routing, i18n, offers, listings, utils
│   ├── types/                  # Shared TypeScript interfaces
│   └── middleware.ts           # Per-request CSP nonce generator & security proxy
├── tests/
│   ├── e2e/                    # Firebase Emulator integration & security-rules tests
│   ├── helpers/                # Emulator harness and test fixtures
│   └── static/                 # Fast contract, header, route, and utility unit tests
├── firestore.rules             # Firestore security & schema rules
├── firestore.indexes.json      # Composite Firestore indexes
├── storage.rules               # Firebase Storage rules
├── firebase.json               # Firebase project & emulator configuration
└── next.config.ts              # Next.js image domains, headers & Sentry integration
```

---

## App Routes

| Route | Purpose |
| --- | --- |
| `/` | Landing page, featured sections, and student drop updates |
| `/explore` | Hostel-locked marketplace feed (`Campus Essentials` & `Black Market`) |
| `/listing/create` | Create a new product or rental listing |
| `/listing/[id]` | Listing detail view, seller badge, WhatsApp chat/order, and offers |
| `/my-listings` | Manage your active, paused, and completed listings |
| `/offers` | View and manage sent/received offers |
| `/confirm/[token]` | Single-use 2-hour buyer/seller deal confirmation page |
| `/messages` | Direct campus buyer-seller messaging |
| `/wishlist` | Saved/liked items |
| `/profile` & `/profile/[id]` | Profile management, hostel/room editor, data export/rights, and public seller profiles |
| `/auth/login`, `/auth/signup`, `/auth/reset-password` | Campus authentication flows |
| `/terms`, `/privacy`, `/auction-rules`, `/grievance` | Legal terms, DPDP privacy notice, auction rules, and grievance/takedown page |
| `/api/translate` | Rate-limited English → Telugu UI translation API |

---

## Getting Started

### Prerequisites

- **Node.js** `20+` and **npm**
- A Firebase project (configured in `.firebaserc` as `swapsociety-12531`)
- *(Optional for E2E tests)* **Firebase CLI** + **Java** for the Auth & Firestore Emulator Suite

### Installation & Local Development

1. **Clone the repository**

   ```bash
   git clone https://github.com/ayushagnihotrii/Swap-Society.git
   cd Swap-Society
   ```

2. **Install dependencies**

   ```bash
   npm install
   ```

3. **Configure environment variables**

   ```bash
   cp .env.example .env.local
   ```

   Fill in your Firebase web config (and Cloudinary / optional Sentry & PostHog values) in `.env.local`.

4. **Start the development server**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Environment Variables

See [`.env.example`](.env.example) for the complete template. Never commit `.env.local` or secret keys.

| Variable | Required | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Recommended | Canonical production site URL (defaults to `https://swapsociety.app`) |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Yes | Firebase Web API key |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Yes | Firebase Auth domain |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Yes | Firebase project ID (e.g. `swapsociety-12531`) |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Yes | Firebase Storage bucket |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Yes | Firebase Cloud Messaging sender ID |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Yes | Firebase Web App ID |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` / `_2` / `_3` | Yes (for live uploads) | Per-hostel unsigned Cloudinary cloud names (`Vedavati`, `Ganga A`, `Saraswati (NH)`) |
| `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET` / `_2` / `_3` | Yes (for live uploads) | Corresponding unsigned Cloudinary upload presets |
| `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` | Optional | Sentry error monitoring & sourcemap upload |
| `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN`, `NEXT_PUBLIC_POSTHOG_HOST` | Optional | Opt-in PostHog product analytics |

---

## Testing & Quality Checks

Available scripts in [`package.json`](package.json):

```bash
# Static contract & unit test suite (runs without emulators)
npm run test:static

# Full Auth + Firestore Emulator E2E suite (requires Firebase CLI & Java)
npm run test:emulators

# Type-checking & linting
npx tsc --noEmit
npm run lint

# Production build check
npm run build
```

---

## Deployment

SwapSociety uses **Vercel** for the Next.js application and **Firebase** for Auth, Firestore rules/indexes, and Storage rules. Detailed step-by-step instructions live in [docs/DEPLOYMENT-REMEDIATION-RUNBOOK.md](docs/DEPLOYMENT-REMEDIATION-RUNBOOK.md).

1. **Deploy Firebase Rules & Indexes** *(do not deploy `functions/` on Spark)*:

   ```bash
   firebase deploy --only firestore:rules,firestore:indexes --project swapsociety-12531
   firebase deploy --only storage --project swapsociety-12531
   ```

2. **Deploy Next.js on Vercel**:
   - Push to `main` (or trigger a Production deploy in the Vercel dashboard).
   - Ensure all Production variables from `.env.example` are configured and `NEXT_PUBLIC_USE_FIREBASE_EMULATORS` is **unset**.

---

## Security & Privacy

- **Content Security Policy (CSP)**: `src/middleware.ts` generates a cryptographic `x-nonce` per request consumed in `src/app/layout.tsx`, paired with `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and strict `Permissions-Policy` headers in `next.config.ts`.
- **Rate-Limited Translation Proxy**: `/api/translate` enforces IP rate limits (30 req/min), batch caps, and a 64 KB payload limit.
- **DPDP & User Rights**: Users can review privacy disclosures (`/privacy`), toggle analytics consent, export their profile data, and submit takedown/grievance requests (`/grievance`).
- **Venue Disclaimer**: SwapSociety acts strictly as a peer-to-peer campus discovery venue; payments and item exchanges occur directly between students.

---

## Documentation

- [Deployment Remediation Runbook](docs/DEPLOYMENT-REMEDIATION-RUNBOOK.md)
- [Cloud Functions Spark Status](functions/README.md)
- [Security Remediation Notes](docs/SECURITY-REMEDIATION.md)
- [Security Verification](docs/SECURITY-VERIFICATION.md)
- [Swap Corner Backend Design](docs/SWAP-CORNER-BACKEND.md)

---

## Feedback & Contributing

Have suggestions, bug reports, or feature requests? Email **`swap.society.official@gmail.com`** or open an issue/pull request against `main` with passing `npm run test:static`, `npm run lint`, and `npm run build` checks.
