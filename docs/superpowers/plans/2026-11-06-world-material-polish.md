# World material and atmosphere polish

> Execution: current checkout, preserve all pre-existing user changes; parallel independent visual subsystems, then integrated browser review.

**Goal:** Improve the existing medieval game's material quality and sense of life without changing gameplay or replacing its engine/models.

**Design:** Retain Three.js and the current art direction. Correct oversized ground texture detail, introduce dedicated higher-detail ground artwork, improve natural surface response, and add restrained movement at town focal points and grounded vegetation. Keep interaction routes clear and batch decorations. No new dependencies or deployment.

## Tasks

- [x] Capture identical town/wilderness/character views before changing visuals.
- [x] Materials: per-surface relief/roughness, world-scale ground detail with broad variation; preserve palette/skin and texture fallbacks. Add regression coverage for map transforms/clones/shader compilation where useful.
- [x] Artwork: original 2x2 terrain atlas (grass, forest earth, gravel, basalt); integrate as an optional override of the existing atlas with fallback.
- [x] Environment: pooled fountain flow/ripples and chimney wisps, batched natural ground cover, scoped to visible zones. Test finite animation state and map visibility; retain floor/picking tests.
- [x] Lighting: inexpensive prefiltered environment for reflective materials and softer vignette, calibrated using matching screenshots.
- [x] Verify: affected client tests, production build, actual WebGL shader/resource errors and visual inspection of town, contrasting biomes and current modular heroes. Review changes independently. Record limits and results.

## Constraints and review focus

- Preserve current dirty files, server state and combat/navigation/collision data.
- No additions to per-frame allocations or expensive shadow lights.
- Preserve faces/UVs and character customization.
- Check asset failure fallbacks, long frames, scene visibility after teleports, ground depth and shader compilation.
- Visual quality is verified by screenshots, not assertions about exact artistic constants.

## Verification and implementation notes

- Added merged facade details to the existing 13 houses; retained footprint and map ownership.
- Browser review caught and fixed overstrict atlas validation (1254px atlas has fractional 4x4 cells), with regression tests using the real dimensions.
- Browser review also exposed meadow outside dungeon floors; the existing ground picking mesh now reuses cached materials matching the followed player's zone. Geometry/picking stays identical.
- Client suite: 93 files, 453 tests passed. TypeScript and production build passed; pre-existing large-chunk advisory remains.
- Real WebGL review covers all 11 zones, legacy characters and current modular heroes. No shader/resource failures, only the pre-existing missing favicon. Reports/screenshots: `artifacts/world-polish/{before,after}`.
- Independent review found no actionable correctness issues. Ground clicking is exercised in the WebGL fixture; server-backed gameplay travel was not part of this visual fixture.
- Town draw calls in the review rose from 1462 to 1517 (~3.8%); forest from 359 to 361. This is scene cost, not an FPS benchmark on user hardware.
- New terrain artwork is 1254px square (627px per source tile), not 2K/4K. Existing character models/textures are retained and benefit from the shared lighting.
- Existing user changes were preserved; no commit, push or deployment performed.
