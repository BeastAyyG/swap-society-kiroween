# Cloud Functions — Blaze-only, NOT deployed

This directory holds the Cloud Functions for Swap-Society (blocking
functions that mint the `eduIn` custom claim, the server-side `placeBid`,
`acceptOffer` and `sellToBidder` callables, the review-rating triggers,
and the public-profile mirror).

**They are not deployed and cannot run on the project's current plan.**
The Firebase project `swapsociety-12531` is on the **Spark plan** (free,
no card), and Cloud Functions require the **Blaze plan** (pay-as-you-go).
Deploying them is impossible until the project owner upgrades the plan.

## What runs instead (Spark-only, rules-first)

The app runs fully live on Spark with no functions at all:

- **edu.in gate:** the Firestore rules read the sign-in token directly —
  the email must end `.edu.in` AND `email_verified` must be true.
  No `eduIn` claim is minted or checked anywhere.
- **Bidding and sales:** client Firestore transactions
  (`src/lib/bids.ts` placeBid / sellToBidder, `src/lib/offers.ts`
  acceptOffer), validated by the rules against the real listing,
  offer and bid documents.
- **Ratings:** derived at read time from the reviews collection
  (`src/lib/reviews.ts` getDerivedRating). No stored aggregate.
- **Public profiles:** written by the owner at save time
  (`src/app/profile/page.tsx`), field-restricted by the rules.

## If the project ever moves to Blaze

The code here deploys as-is (`firebase deploy --only functions`), and
the client would need to be switched back to the callable paths
(placeBid / acceptOffer / sellToBidder) and the claim-based rules.
Do not deploy these functions while the project is on Spark — the
deploy will fail, and a partial deploy would break the live app.
