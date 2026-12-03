# SwapSociety Ops

SwapSociety Ops is a Kiro Crew app for operating a student-only campus marketplace without losing track of trust rules.

It packages one focused agent, one reusable audit skill, a dashboard page and a weekly readiness schedule.

## What it does

- Audits verified `.edu.in` student access and whether enforcement lives in backend rules.
- Checks hostel scoping so students trade inside the intended rollout boundary.
- Reviews listing photo limits, stock, price and sold-state handling.
- Checks offer and one-time sale-link integrity: expiry, frozen amount, replay resistance and stock decrement.
- Reviews WhatsApp handoff privacy so listing context is shared without exposing private identifiers.
- Separates code complete, rules deployed, hosting deployed and live-site verified.
- Refuses to invent users, revenue, metrics, test results or deployment status.

## Dashboard actions

The dashboard page opens draft chats with the `swap-ops-auditor` agent for:

1. Full marketplace trust audit
2. Sale-link integrity review
3. Launch readiness check

Messages are drafts (`autoSend: false`), so the operator reviews context before sending.

## Schedule

The app declares a Monday 09:00 readiness audit cron in `app.json`. Kiro Crew registers it when the app is enabled and removes it when the app is disabled.

## Install

```bash
cd ui
npm install --legacy-peer-deps
npm run build
cd ..
kirocrew app install .
kirocrew app enable swap-society-ops
```

## Structure

```text
swap-society-ops/
├── app.json
├── agents/
│   └── swap-ops-auditor.json
├── skills/
│   └── marketplace-trust-audit/
│       └── SKILL.md
├── assets/
│   └── icon.png
├── ui/
│   ├── package.json
│   ├── vite.config.ts
│   └── src/App.tsx
└── README.md
```

Created for Kiroween 2026 as the Kiro Crew companion app for SwapSociety: https://swapsociety.app
