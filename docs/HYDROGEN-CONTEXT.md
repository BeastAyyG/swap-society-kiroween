# Swap-Society — Hydrogen Context (Agent Skills Setup + Re-Audit Prep)

Paste this whole prompt into Hydrogen. It is the complete instruction. Work from it directly.

## Situation — read this first

Another agent, Opus 4.6, is working on the same project right now on the Antigravity side. Opus is applying the security audit remediation to the Swap-Society codebase and is updating the whole file structure. Opus owns the codebase right now. It is the only writer.

Your job is different and it does not overlap with Opus. You are setting up the agent skills and preparing the re-audit. You are NOT fixing the code.

## Hard rule — do not touch the codebase

- **Do NOT modify, add to, or delete anything in `C:\Users\Ayyg\swap-society`.** Not one file. Not one line.
- **Do NOT apply any fixes.** Do NOT apply the audit remediation. Opus is doing that.
- **Do NOT add duplicate code.** If you see something that needs changing, do NOT change it. Write it down in your notes file instead (see below) and leave the code alone.
- **Do NOT commit or push anything to the Swap-Society repo.**
- If you are ever unsure whether something counts as touching the codebase, assume it does and do not do it.

Opus is restructuring files. If you write to the same files at the same time, the work will conflict, overwrite each other, and get lost. That is the one thing this prompt exists to prevent.

## Your job — agent skills setup and re-audit prep

You have two tasks. Both stay outside the Swap-Society codebase.

### Task 1: Set up the two pentest skill repos

Clone both repos into this separate folder (do not put them inside the Swap-Society repo):

- `C:\Users\Ayyg\pentest-skills\agentic-autopentest`
- `C:\Users\Ayyg\pentest-skills\skills`

The repos are:

1. **https://github.com/haoit/agentic-autopentest** — An autonomous AI penetration-testing skill for coding agents. It has a 4-phase pipeline (Crawl, Map, Hunt, Report) and 25 vulnerability-class playbooks plus 4 stack playbooks. It covers OWASP Web + API Top 10, business logic, and chained bugs. Its key rule is proof-gating: every finding must be backed by real, reproducible evidence. Read its README and its skill files. Note how to invoke it and what its Python gate scripts require.

2. **https://github.com/0x0pointer/skills** — A library of offensive-security skills that teach an LLM to think like a pentester. Read its README and its skill catalog. Note which skill covers a full engagement, which covers white-box code review, and which covers API security.

For each repo, record: where it is installed, how to invoke its skills, what dependencies it needs, and whether it is ready to run. If something is missing or will not run, say exactly what is missing. Do not install anything inside the Swap-Society repo.

### Task 2: Prepare the re-audit plan

Opus will finish the remediation and commit it. After that, the app must be re-audited to confirm the fixes actually landed. Prepare that re-audit now, so it can run the moment Opus is done.

Write the re-audit plan to `C:\Users\Ayyg\pentest-skills\re-audit-plan.md`. It must include:

- The 5 Critical findings from the audit to re-check first, with the exact file and line to verify for each:
  1. C-01: Next.js version in `package.json` must be 16.4.6 (was 16.1.6, unauthenticated RCE in the Image Optimizer).
  2. C-02: SRM-only auth must be enforced server-side, not just in the React app (check the Firestore rules and the AuthProvider).
  3. C-03: Listing updates must be owner-only (check `firestore.rules`, the `allow update` rule on listings).
  4. C-04: Message IDOR, the messages subcollection must check the parent conversation participants and the sender.
  5. C-05: Bidding must be server-side, identity from the token, not caller-supplied.
- The 8 High findings to re-check next, in the same format (file, line, what to verify).
- For each finding: what command or check proves it is fixed, and what result counts as fixed versus still broken.
- A note on the Firestore caveat: the live Firebase project currently has the Firestore API disabled (403 SERVICE_DISABLED), so data-layer findings cannot be tested live until Firestore is enabled. The re-audit must say which findings are code-level only until then.
- A checklist the re-audit agent will follow, in order, so nothing is skipped.

Also write any observations or fix suggestions you have into `C:\Users\Ayyg\pentest-skills\hydrogen-notes.md`. Do NOT put them into the code. Notes only.

## Target (for reference only — do not modify)

- **App:** Swap-Society, a campus marketplace for SRM AP students.
- **Code:** `C:\Users\Ayyg\swap-society` (do not touch).
- **Stack:** Next.js 16, React 19, TypeScript, Firebase (Auth, Firestore, Storage).
- **Live app:** https://swap-society.vercel.app/
- **Repo:** ayushagnihotrii/Swap-Society, branch `main`.

## The audit (for reference)

A full security audit was completed on 2026-11-29 by a multi-agent team. Verdict: No-Go. 33 findings: 5 Critical, 8 High, 12 Medium, 8 Low. The most urgent was the Next.js 16.1.6 RCE (C-01). The most damaging was cross-user price, offer, listing, bid, and review forgery (C-02 to C-05, H-01 to H-03). The full report is at `D:/spaces/2026_11_29_02-50-40/deliverables/gstack/security-audit-swap-society-FINAL-2026-11-29.md`. Read it if you need the finding details for your re-audit plan. Do not edit it.

## Deliverable

1. Both skill repos cloned and ready under `C:\Users\Ayyg\pentest-skills\`, with a short status for each (ready, or what is missing).
2. `C:\Users\Ayyg\pentest-skills\re-audit-plan.md` — the complete re-audit plan, ready to run the moment Opus commits.
3. `C:\Users\Ayyg\pentest-skills\hydrogen-notes.md` — any observations or fix suggestions, as notes only.

Do not modify the Swap-Society code. Do not add anything to it. Your work stays in `C:\Users\Ayyg\pentest-skills\` and nowhere else.
