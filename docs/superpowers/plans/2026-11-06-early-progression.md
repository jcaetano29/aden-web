# Early progression implementation plan

> **For agentic workers:** Use test-driven development, scoped implementation, and independent review. Preserve unrelated working changes.

**Goal:** Make solo levels 1–3 faster to understand and complete, preserving later progression.

**Architecture:** Give new characters ordinary class weapons and a small consumable reserve. Shorten q1 with identical total mandatory EXP. Complete the two initial interaction quests on location using the existing authoritative quest reward path. Show Varek's optional contracts before acceptance and during progress.

**Tech Stack:** Existing TypeScript shared data, Colyseus server, DOM client, Vitest.

**Spec:** User-approved adjustments in this chat; concrete implementation decisions announced before editing.

## Global constraints

- Reuse current checkout and preserve its unrelated uncommitted work; no commits or deployment in this task.
- Keep EXP curve, mob rewards/stats, map gates, later quests, contract rewards and drop tables unchanged.
- q1 changes from six kills plus 60 reward EXP to four kills plus 90 reward EXP: both total 150 EXP.
- New characters receive the normal class weapon, equipped, three health_potion and two minor mana potions. Ranger retains 100 arrows. No starter armor, so q1's leather vest remains a reward.
- Starter items are granted only when no character save exists; reconnects must not replenish them or replace gear.
- q_supplies and q_shrine retain IDs/order and all rewards, but pay and advance immediately at the validated world interaction. Existing saved completed objectives remain claimable with Rowan.
- Varek stays optional and is not auto-accepted. Show discovery guidance, active counts, rewards and a turn-in reminder without changing other side chains.

## Tasks

### 1. Shared campaign data and balance (root)
- [x] Write/run failing tests for q1's four kills and unchanged 150 EXP, same mandatory level milestones, and the two on-location completion flags.
- [x] Add Quest.completeOnObjective for the two early interaction quests; update their narrative/hints for one forest trip and q1 text/count/reward.
- [x] Update campaign docs and verify all chapter progression tests.

### 2. Server reward delivery and starter kit (server implementer)
- [x] Write/run failing integration tests: each class starts equipped with consumables; q2 remains an upgrade; reconnect doesn't replenish or replace gear.
- [x] Write/run failing integration tests: interact at correct range/map grants supplies then shrine rewards once, leaves q2 active, does not require town, rejects wrong/dead/far interactions; saved completed objectives still claimable.
- [x] Implement one quest reward function shared by Rowan and completeOnObjective interactions; retain existing autoAdvance semantics for later chapters.
- [x] Grant starter weapons/consumables only without a save, using normal unique item handling and stat recomputation.
- [x] Update affected existing server expectations and verify targeted suites.

### 3. Client guidance and Varek visibility (client implementer)
- [x] Write/run failing DOM tests for discovery before a contract, progress count and ready-to-deliver state; retain other side chains.
- [x] Show Varek discovery from creation and q1, active progress/reward/turn-in instructions; preserve legacy dialogue protocol and voluntary acceptance.
- [x] Update beginner hints for kit and automatic supplies/shrine completion; completeOnObjective legacy-ready saves must still point to Rowan.
- [x] Verify client tests and typechecking.

### 4. Integrated review (root plus independent reviewer)
- [x] Run shared/client/server checks, TypeScript and client build.
- [x] Review changed code for duplicate rewards, saved-state compatibility and later-game effects; fix actionable issues.
- [x] Record final evidence and user-facing changes.

## Review focus and coordination

| Pair/task | Interface and ownership | Resolution |
|---|---|---|
| 1 ↔ 2 | Quest.completeOnObjective boolean; q1 amount/reward | Root owns shared quests; server agent owns GameRoom and server tests. |
| 1 ↔ 3 | q_supplies/q_shrine now complete in forest | Client agent owns all client edits; root provides shared flags/text. |
| 2 ↔ 3 | sideChains snapshots and optional contract acceptance | Existing network/state format unchanged. |
| 1 | Early mandatory EXP preserved | Explicit 150/330/670 milestone and full campaign gate tests. |
| 2 | Reconnect, repeated interaction, saved ready objectives | Integration tests for no refill, no duplicate rewards and legacy turn-in. |
| 3 | No contract, active contract, completed contract | DOM tests for each display state and existing side-chain regression coverage. |

## Execution record

- Scope and design authorized by the user's follow-up; routine numeric choices announced in chat.
- Current checkout reused to preserve and integrate existing work. No unrelated changes are reverted.
- TDD evidence: shared first-outing test failed at six instead of four; client discovery/guide tests failed before implementation; server starter/automatic-delivery tests failed before implementation.
- Final verification: shared 292/292, client 439/439, server 449/449 (1180 total). All three TypeScript checks pass. Client production build passes with its existing large-chunk warning. Scoped diff whitespace check passes.
- Independent production review and follow-up test review found no actionable issues. Server fixtures now account for starter equipment and consumables; the Mines campaign test waits for the actual quest transition instead of a single network patch.
- Starter state verified across all five classes and reconnects; location rewards verified against invalid/repeated interactions and legacy completed saves. Client validation uses DOM tests, not a manual browser playthrough.
