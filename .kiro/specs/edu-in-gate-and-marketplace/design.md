# Design: .edu.in Gate and Hostel Marketplace

## Flow

1. Firebase Auth verifies the .edu.in email; the token carries email and email_verified.
2. Firestore rules check the token on every write: .edu.in domain, verified, hostel scope, offer and sale-link state.
3. The Next.js client mirrors the gate for UX (isEduInEmail) but never replaces rule enforcement.
4. Photos upload from the browser to Cloudinary (unsigned preset, hostel-routed account), compressed before upload.
5. A sale link document freezes the amount with an expiry; buyer confirmation runs a transaction that marks the sale complete and decrements stock once.
6. WhatsApp carries the human conversation; Firestore carries the record.

## Risks designed for

- Client bypass: rules refuse non-.edu.in or unverified tokens even if the UI is modified.
- Sale-link replay: expiry plus single-use transaction.
- Free-tier caps: photo routing by hostel, browser compression, cached delivery.
