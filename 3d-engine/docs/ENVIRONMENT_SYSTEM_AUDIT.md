# ENVIRONMENT_SYSTEM_AUDIT

**Scope:** `3d-engine/src/environments/WorldBuilder.ts`, `EnvironmentDesigner.ts`, `EnvironmentRegistry.ts`, `AtmosphereEngine.ts`.

## Defect Register

### DEF-ENV-01: Indoor Rooms Rendered as Bare Box Walls With Open Empty Horizon Through Rear Doorway
- **Affected subsystem:** `WorldBuilder.buildZone()` (Architectural Interiors)
- **Source file:** `3d-engine/src/environments/WorldBuilder.ts` (lines 170–239)
- **Actual cause:** Constructs interiors using flat slab walls (`createBeveledBoxGeometry`), zero baseboard/crown molding, zero windows/glass panes, zero wall art/shelving/lighting fixtures, and cuts identical 2.2m open doorway holes in **both** `-Z` and `+Z` walls (`for (const sz of [-1, 1])` at line 215). When no outdoor zone sits behind `-Z`, cameras looking inward see a jarring empty sky horizon gap through the back doorway (`test2_mechanical/f0060.png`, `test10_medical/f0075.png`).
- **Reproduction steps:** Create an `'industrial'` or `'hospital'` zone without a `-Z` exterior zone and point camera toward `-Z`.
- **Severity:** `CRITICAL`
- **Proposed repair:** Parameterize doorway portals (`openPortals: ('-z'|'+z'|'-x'|'+x')[]`) so closed walls remain solid, add framed glass windows with exterior light bleed, baseboards, architectural trim, ceiling fixtures/sconces, shelving, and populate interiors with real GLB furniture/props (`SheenChair.glb`, `AnisotropyBarnLamp.glb`, Poly Haven CC0 tables/books/plants) creating foreground, midground, and background depth.
- **Verification method:** Render Test 5 (`Cinematic Interior`) and inspect wide + close shots verifying zero unintended wall cutouts, layered props, and believable interior architecture.

### DEF-ENV-02: Procedural Trees Use Blobby Perturbed Spheres for Canopy Foliage
- **Affected subsystem:** `GeometryGenerator.createProceduralTreeGroup()` & `WorldBuilder` Forest
- **Source file:** `3d-engine/src/objects/GeometryGenerator.ts` (lines 218–248), `3d-engine/src/environments/WorldBuilder.ts` (lines 106–153)
- **Actual cause:** Tree canopies are low-segment `SphereGeometry(16, 12)` blobs perturbed by fBm (`test3_nature/f0120.png`), while ground cover consists of 180 small 6-frond tufts and smooth green/brown vertex-colored `PlaneGeometry` (`96x96`). Lack of layered undergrowth, textured bark, leaf-card clusters, pebble/grass scatter, and foreground framing leaves natural scenes looking sparse and synthetic.
- **Reproduction steps:** Render `createNatureWorld()` (`test3_nature/f0120.png`).
- **Severity:** `CRITICAL`
- **Proposed repair:** Replace sphere-blob canopies with alpha-tested/multi-layered botanical leaf-card clusters and real CC0 GLTF foliage/rock/nature assets (Poly Haven CC0 boulders/plants/foliage), add multi-scale instanced grass blades, fallen logs, bank pebbles, animated normal-mapped stream water, and atmospheric depth haze (`near -> mid -> far` silhouette layers).
- **Verification method:** Render Test 4 (`Natural Environment`) and inspect foreground/midground/background layers, wind motion, and foliage alpha/shadow quality.

### DEF-ENV-03: Infinite Flat Fog Horizon Plane Behind Courtyard/Terrain Edges
- **Affected subsystem:** `WorldBuilder.buildZone()` Terrain Bounds & Backdrop
- **Source file:** `3d-engine/src/environments/WorldBuilder.ts` (lines 56–94)
- **Actual cause:** Terrain is a finite square (`28m` or `42m`) ending abruptly in mid-air above a flat fog horizon (`test10_voxel/f0075.png`, `courtyard-story-30s_sheet.jpg`).
- **Reproduction steps:** Orbit camera slightly upward or toward terrain boundary in `courtyard_forest` or `nature_valley`.
- **Severity:** `MAJOR`
- **Proposed repair:** Extend terrain skirt / distant mountain ridge ring (`80–160m` backdrop ring with height-based atmospheric aerial perspective) so the world edge never drops off abruptly into empty sky.
- **Verification method:** Visual inspection of outdoor horizon lines in Test 4 (`Natural Environment`) and multi-zone doorway view.
