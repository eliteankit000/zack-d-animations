# OBJECT_SYSTEM_AUDIT

**Scope:** `3d-engine/src/objects/ObjectDesigner.ts`, `GeometryGenerator.ts`, `ObjectBlueprint.ts`, `ObjectRegistry.ts`, `InteractionEngine.ts`.

## Defect Register

### DEF-OBJ-01: Anatomical Heart & Organs Built from Spheres and Single Tube
- **Affected subsystem:** `ObjectDesigner.buildBiologicalOrgan()`
- **Source file:** `3d-engine/src/objects/ObjectDesigner.ts` (lines 301–356)
- **Actual cause:** Constructs the human heart (`organ_heart`) from two scaled `SphereGeometry` ellipsoids (`chamberL`, `chamberR`) plus one smooth `TubeGeometry` arch (`aorta`), shaded with uniform high-clearcoat pink material (`test10_medical/f0075.png`). Lacks atria, ventricles, coronary arteries, pulmonary trunk, vena cava, surface sulci, and muscular texture relief.
- **Reproduction steps:** Run `createMedicalWorld()` (`organKind: 'heart'`) and inspect `f0075.png`.
- **Severity:** `CRITICAL`
- **Proposed repair:** Replace sphere-based organ proxy with real anatomical 3D GLB models (derived from open-licensed medical anatomy such as BodyParts3D / CardioTwin MIT / Z-Anatomy, processed via Python/glTF-Transform with smooth normals, proper UVs, multi-material distinction between myocardium, epicardial fat, and coronary/aortic vessels, and physiological systole/diastole vertex/node animation). Reject sphere-based organ builders in `AssetValidator`.
- **Verification method:** Render Test 2 (`Anatomical Documentary`) and visually verify recognizable 4-chamber heart anatomy, coronary vessels, aorta/pulmonary branches, and wet tissue PBR response.

### DEF-OBJ-02: Generic Prop Fallback (`buildCompositeProp`) & Basic Furniture/Vessels
- **Affected subsystem:** `ObjectDesigner.buildCompositeProp()`, `buildFurniture()`, `buildVessel()`
- **Source file:** `3d-engine/src/objects/ObjectDesigner.ts` (lines 185–280, 442–464)
- **Actual cause:** Any non-specialized object falls back to `buildCompositeProp` (one `createBeveledBoxGeometry` + one `CylinderGeometry` handle). Furniture (`study_desk`, `machined_plinth`) is a rectangular slab on four box legs without drawers, aprons, hardware, or edge profiles; mugs/vessels lack handles (`coffeeMug.glb` vs handleless cylinder).
- **Reproduction steps:** Instantiate `ceramic_mug` or `study_desk` in `HumanStoryAdapter` and inspect `test1_human/f0045.png`.
- **Severity:** `MAJOR`
- **Proposed repair:** Integrate an asynchronous `GLBAssetLoader` inside `WorldEngine` / `ObjectDesigner` so furniture, mugs, lamps, chairs, flasks, vehicles, and props load real CC0/MIT GLB assets (Poly Haven CC0, Three.js / Khronos sample GLBs) with verified UVs, PBR textures, bevels, and `ObjectBlueprint` dimension normalization. Keep `GeometryGenerator` specialized builders (e.g., meshing involute gear assemblies) upgraded with realistic housings, fasteners, gauges, and handles.
- **Verification method:** Render Test 3 (`Mechanical Object`) and Test 5 (`Cinematic Interior`) with real GLB furniture/props + multi-part mechanical engine; inspect close-ups and contact sheets.

### DEF-OBJ-03: `InteractionEngine.placeOnSurface()` Fails to Restore X/Z After `holdInHand()`
- **Affected subsystem:** `InteractionEngine.placeOnSurface()`
- **Source file:** `3d-engine/src/objects/InteractionEngine.ts` (lines 27–34)
- **Actual cause:** `placeOnSurface(obj, surfaceY)` adjusts only `obj.group.position.y`. When an object was held earlier on the timeline (`holdInHand` mutates `position` and `quaternion`) and a later frame evaluates `t` where the object should rest on the table (`evaluateAt(t)` out-of-order), X/Z/rotation remain stuck at the previous hand pose.
- **Reproduction steps:** Evaluate `holdInHand` at `t=2s`, then evaluate `placeOnSurface` at `t=0s` or `t=28s` without manually resetting X/Z/quaternion.
- **Severity:** `MAJOR`
- **Proposed repair:** Reset resting world X/Z/rotation cleanly from `obj.blueprint.initialTransform` inside `InteractionEngine.restoreToRestSurface(obj, surfaceY)` (and preserve `placeOnSurface` behavior deterministically).
- **Verification method:** Out-of-order frame determinism test (`frame 60 -> frame 0`) asserting identical world `Box3` position of resting props.

### DEF-OBJ-04: `GeometryGenerator` Gear & Extruded Geometries Have Unscaled Extrude UVs & Missing Normal Maps on Lathe Vessels
- **Affected subsystem:** `GeometryGenerator.createGearGeometry()`, `createBeveledBoxGeometry()`, `createVesselGeometry()`
- **Source file:** `3d-engine/src/objects/GeometryGenerator.ts` (lines 66–108, 134–162)
- **Actual cause:** `ExtrudeGeometry` generates world-unit UVs (not normalized `[0..1]`), and `ensureBoxUVs` is called only on `createRockGeometry()`, causing procedural `TextureEngine` brushed-metal/wood patterns to stretch or tile inconsistently on extruded bevels and gears.
- **Reproduction steps:** Inspect brushed metal grain scale on `driveGear` vs `machined_plinth` in `precision-engine-30s_sheet.jpg`.
- **Severity:** `MINOR`
- **Proposed repair:** Normalize UV density (`ensureNormalizedUVs`) across extruded and lathe geometries and add multi-component mechanical details (fasteners, gauge dial, crank linkage, pipe fittings) or high-detail GLB mechanical components (`gears.glb` / upgraded parametric assembly).
- **Verification method:** Verify consistent texel density in Test 3 close-up renders and UV bounds tests in Vitest.
