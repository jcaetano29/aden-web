# Fortress town revision

**User direction:** The town still looks like a dummy/maquette. User selected a darker medieval fortress with stone and robust buildings.

**Design:** Replace the town's small cottage/pyramid silhouettes with human-scale stone garrisons, a taller keep, steep slate gables and crenellated defenses. Recompose the surface into a worn courtyard and muted paths, with enclosed lanterns, restrained amber windows, and richer market silhouettes. Keep the established NPC positions, collision footprints and navigable routes. Other maps retain their existing architecture.

**Implementation:** Three.js and current local material assets. Geometry is batched by material; no extra shadow lights or external dependencies. Current checkout and all prior work are preserved. No commit/push/deployment is requested.

- [x] FortressBuildings.ts: deterministic variants and credible proportions, authored bodies inside existing collision footprints; test bounds, door scale and mesh budgets.
- [x] FortressWalls.ts: higher masonry, real crenellations and towers, raised gate arch; test footprints, opening clearance and mesh budget.
- [x] Root integration: town-only replacement, corrected chimneys, worn irregular courtyard, sober market and lanterns; update relevant existing tests.
- [x] Verify the actual game renderer from gameplay camera and close architecture views; compare with the previous iteration in artifacts/fortress/before.
- [x] Run client tests, tsc/build and independent review; document visible result and limitations.

## Review focus

- Surface details and raised roofs must not introduce hidden ground obstructions.
- Tall buildings must leave central NPCs readable at the gameplay camera.
- Dark stone must retain surface detail; warm accents must not become oversized glowing shapes.
- No changes to non-town houses/maps, player scale, progression or networking.
- Scene ownership/culling and effect anchors must remain valid after travel.

## Outcome

- Nine town buildings now use distinct garrison, forge, residence and keep profiles. Walls are 5.8–7.2 units tall before authored scale, with 3.1-unit doors; the hero is about 2.5 units tall.
- Defensive curtains reach 8 units with spaced battlements, gateway towers 11.8 units plus crowns. Ground footprints and the gate's walking corridor remain unchanged.
- Town ground is muted compacted gravel with an irregular paved courtyard, branches to the northern buildings, framed iron lanterns and sagging canvas market roofs. Non-town cottages remain as before.
- The existing ground-depth regression caught overlapping new road planes; assigning distinct shallow elevations fixed the flicker without changing collision data.
- Headless structural/integration verification: 26 tests passed. Real WebGL preview: all 11 maps and two character views loaded without shader/resource failures (existing favicon warning only).
- Actual in-memory gameplay: created a new character, walked to Rowan, opened dialogue and accepted the first quest. No runtime/shader/network errors. Capture and report: artifacts/fortress/gameplay.png and gameplay-report.json.
- Independent review found no actionable issues. Scene draw calls fell from 1517 to 1484 versus the previous visual revision; triangles increased approximately 17%. This does not establish FPS on user hardware.
- Existing user edits preserved. No commit, push or deployment performed.
