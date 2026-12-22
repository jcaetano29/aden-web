# Aden Launch Readiness Implementation Plan

> **For agentic workers:** Use the assigned independent scopes; root integrates and performs whole-change review.

**Goal:** Improve first-session appeal and safely prepare voluntary support.
**Architecture:** Existing client UI and server persistence; no new dependencies or gameplay protocol.
**Tech Stack:** TypeScript, Three.js, Colyseus, Vite, Vitest.
**Spec:** ../specs/2026-10-17-launch-readiness-design.md

## Global constraints

Spanish copy; preserve saved progress and gameplay balance. No live publication or payment. No paid benefit claims. No payment enabled without a valid destination. Work in the supplied clean workspace; no branch operations required.

## Review focus

- Selecting a home class survives character creation and loading retries.
- Preview stops when hidden and disposes on entry; no second WebGL renderer for the explorer.
- Support modal contains focus and restores it, with no fabricated success state.
- Remote-map combat and reward bursts do not obscure local feedback.
- Database errors/competing registrations never overwrite credentials or progress.

## Tasks

- [x] Root: redesign ClassSelect.ts/.css with a reusable preview stage, class explorer, support entry points; meaningful behavioral tests then browser review.
- [x] Combat worker: combatFeedback.ts, DamageNumbers.ts, RewardFeed.ts and targeted main.ts callbacks. Regression tests before implementation.
- [x] Support worker: support.ts configuration + SupportPanel.ts/.css, focused tests and setup documentation. Root wires open/dispose into ClassSelect.
- [x] Persistence worker: SupabasePersistence, InMemoryPersistence/createPersistence, production auth guard, regression tests and launch-security documentation.
- [x] Support worker: ObjectiveBeacon shared with minimap, disposal/reduced-motion/raycast checks; support action inside the progress journal.
- [x] Root: run all tests with loopback access, build both workspaces, inspect browser at desktop/mobile sizes, review integrated diff and document unresolved commercial prerequisites.

## Execution notes

Baseline socket integration tests require execution outside the network sandbox (EACCES 127.0.0.1); this is an environment limitation, not a game regression. The user delegates product direction and confirms compelling play as the return motive; there is no payment provider to activate.

Final evidence is recorded in ../../launch-readiness.md. Browser QA caught an initial focus timer interrupting class discovery (regression test added), first-frame shader warm-up consuming reward reading time (start deferred until the first frame), and zone/event banner overlap (separate vertical position). Independent review found no actionable introduced defects.
