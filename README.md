<div align="center">

# SwapSociety

A campus marketplace where verified `.edu.in` students buy, rent and trade with each other.

![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)
![TypeScript](https://img.shields.io/badge/typescript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![Event](https://img.shields.io/badge/Kiroween-2026-orange?style=flat-square)

**[Live site: swapsociety.app](https://swapsociety.app/)**

</div>

## About

Students trade snacks, electronics and everyday items inside their own hostel. Sign-in is limited to `.edu.in` email addresses. Buyers and sellers talk in the app or on WhatsApp, with no middleman. SwapSociety is a Kiroween 2026 entry.

## Features

- **Verified campus access.** Only `.edu.in` accounts can sign in. Firestore security rules (`isEduIn()`) enforce it on the server as well as in the client.
- **Hostel-scoped feed.** `/explore` shows listings for your hostel, with Campus Essentials and Black Market views, search, categories and Rent/Buy filters.
- **Quick listings.** One compressed photo, a contact number and automatic hostel assignment (`/listing/create`).
- **Offers, messages and WhatsApp.** In-app chat and offers, one-tap WhatsApp links, and single-use 2-hour buyer confirmation links.
- **English and Telugu.** A navbar toggle switches the UI language.
- **Light and dark themes**, a mobile tab bar, wishlist and seller reviews.

## Quick start

You need Node.js 20 or newer and a Firebase project.

```bash
git clone https://github.com/BeastAyyG/swap-society-kiroween.git
cd swap-society-kiroween
npm install
cp .env.example .env.local   # then fill in your Firebase values
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment variables

[`.env.example`](.env.example) lists every variable. The Firebase web config (`NEXT_PUBLIC_FIREBASE_*`) is required. Sentry, PostHog and the Cloudinary upload settings are only needed for error monitoring, analytics and photo uploads. Never commit `.env.local`.

## Usage

```bash
npm run lint            # ESLint
npx tsc --noEmit        # type check
npm run test:static     # unit and contract tests, no emulator needed
npm run test:emulators  # security-rules tests (needs Firebase CLI and Java)
npm run build           # production build
```

CI runs lint, type check, static tests and build on every pull request.

## How it works

SwapSociety runs on the Firebase Spark (free) plan with no server of its own beyond Next.js.

- **Rules first.** `firestore.rules` checks the `.edu.in` token, the data shape, the hostel allowlist and valid state changes for listings, offers and sale links.
- **Client workflows.** Offers, confirmation links and reviews run as Firestore transactions from the browser (`src/lib/`), and the rules validate them.
- **Public profiles.** `/publicProfiles/{uid}` holds only display fields (name, avatar, university).
- **Security headers.** `src/middleware.ts` sets a per-request CSP nonce. `next.config.ts` adds the other headers.

## Project structure

```text
src/app/         Next.js pages and API routes
src/components/  UI components
src/lib/         Firebase, offers, listings, i18n and helpers
tests/           static tests and emulator tests
functions/       Cloud Functions (not deployed on the Spark plan)
scripts/         admin scripts
docs/            runbooks and security notes
firestore.rules  Firestore security rules
```

## Docs

- [Deployment runbook](docs/DEPLOYMENT-REMEDIATION-RUNBOOK.md)
- [Cloud Functions status](functions/README.md)
- [Security remediation notes](docs/SECURITY-REMEDIATION.md)
- [Security verification](docs/SECURITY-VERIFICATION.md)

## Status

- [x] Live at [swapsociety.app](https://swapsociety.app/)
- [ ] Planned: bidding UI (the code exists, `BIDDING_ENABLED = false`)
- [ ] Planned: Cloud Functions, which need a paid Firebase plan

## Contributing

Issues and pull requests are welcome. Please run `npm run lint`, `npm run test:static` and `npm run build` first.

## License

MIT (see [LICENSE](LICENSE)).
