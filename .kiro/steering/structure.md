---
inclusion: always
---

# SwapSociety: Structure Steering

- `src/app/` Next.js routes (landing, explore, listing, profile, auth, confirm sale link).
- `src/lib/` shared logic: auth gate helpers, listings, sale links, legal text, image routing.
- `src/components/` UI components, including listing cards and providers.
- `firestore.rules` and `storage.rules` at repo root: the enforcement layer. Treat changes as backend changes.
- `functions/` optional server code, not part of the Spark-plan runtime path.
- `tests/` static tests and emulator end-to-end tests.
- `.kiro/` steering, specs and hooks. Never add `.kiro` to `.gitignore`.

## Rules

- Auth-gate logic changes must update client helper, rules, and tests together.
- New user-facing copy must not name a specific university.
