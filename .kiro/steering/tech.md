---
inclusion: always
---

# SwapSociety: Tech Steering

## Stack

- Frontend: Next.js 16, React 19, TypeScript. Hosting: Vercel.
- Auth and data: Firebase Auth and Cloud Firestore, free Spark plan. No Cloud Functions, no backend server.
- Enforcement: Firestore security rules reading the sign-in token (email domain, email_verified, hostel claims).
- Photos: Cloudinary unsigned uploads from the browser, compressed client-side, routed by seller hostel.
- Monitoring: Sentry and PostHog, free tiers.

## Rules

- Every permission a server would enforce must be expressed in firestore.rules and covered by emulator tests.
- Never commit secrets, API keys, service-account files, or .env files.
- Do not add a paid service or a card requirement without explicit owner approval.
- Keep the UI design language as built; additions blend in with existing styles, additive only.
- Legal text changes require a LEGAL_VERSION bump so users re-consent.
