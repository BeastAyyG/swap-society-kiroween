---
name: marketplace-trust-audit
description: Audit SwapSociety student access, hostel scoping, listings, offers, sale links and launch readiness.
triggers: [swapsociety, marketplace audit, hostel scope, sale link, student gate, launch readiness]
always: false
---

# Marketplace Trust Audit

Use this skill when reviewing SwapSociety or a similar student marketplace.

## Audit order

1. **Student gate:** Confirm only verified `.edu.in` email addresses can join, and that enforcement exists in backend rules, not only in the login screen.
2. **Hostel scope:** Confirm a student sees their own hostel first and cannot accidentally browse or transact outside the intended rollout scope.
3. **Listings:** Check photo limits, stock, price, rent/sale state, and whether stale or sold listings disappear correctly.
4. **Offers and sale links:** Check one-time use, expiry, frozen amount, stock decrement, replay resistance, and what happens when an offer is pending.
5. **WhatsApp handoff:** Confirm the message contains only listing context the seller chose to share. Do not expose private phone numbers, student IDs, room numbers or tokens.
6. **Claims:** Verify zero-commission, student-only and hostel-scoped claims against the current product. Flag any claim the evidence does not support.
7. **Launch readiness:** Separate code complete, rules deployed, hosting deployed and live-site verified. A merged commit is not proof the live site changed.

## Output format

- **Verified:** facts supported by evidence.
- **Risks:** concrete failure modes, ordered by severity.
- **Unknowns:** anything not checked live.
- **Next fix:** the smallest safe change that removes the highest risk.

Never invent users, revenue, metrics, test results, deployment status or security guarantees.
