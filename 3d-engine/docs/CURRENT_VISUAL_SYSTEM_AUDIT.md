# CURRENT_VISUAL_SYSTEM_AUDIT

**Scope:** Full baseline audit of `@zackd/universal-3d-engine` (`3d-engine/`) and legacy v2 pipeline (`engine/`, `demo/`) on host hardware (`Intel Core i5-6500T`, `16 GB RAM`, `Intel HD Graphics 530` ANGLE D3D11, `MAX_TEXTURE_SIZE = 16384`, `webgpu = false`).
**Git Baseline Checkpoint:** `pre-overhaul-baseline` (`74a6417`).

## Executive Summary of Systemic Root Causes
1. **Phantom Asset Registry vs. Missing On-Disk Models:** `AssetRegistry.registerBuiltInZackdAssets()` registers external assets (`assets/shared/models/hero_male.glb`, `lps_LeePerrySmith.glb`, `assets/shared/anatomy/*.obj`) that do not exist in the repository, while `AssetValidator.validateWorld()` never checks file existence on disk.
2. **Silent Primitive-Composite Substitution:** Without external GLB/OBJ files, `CharacterDesigner.build()` and `ObjectDesigner.build()` assemble stacked `SphereGeometry`, `CapsuleGeometry`, `BoxGeometry`, `CylinderGeometry`, and `ConeGeometry` proxies (`CharacterDesigner.ts`, `ObjectDesigner.ts`) and pass `AssetValidator` as valid production assets.
3. **Blender Dependency Assumption:** `BlenderBridge.ts` and `AssetRegistry.ts` treat local Blender CLI as the upgrade path when external GLBs are missing, violating the Blender-free production requirement.
4. **Scene Flatness & Plastic Uniformity:** Environments (`WorldBuilder.ts`) rely on sparse procedural trees/ferns and plain tiled box walls without rich props, layered foreground/midground/background dressing, or real GLTF architectural/furniture models. Procedural `TextureEngine` runs capped at `512x512` (`maxSynthGrid = 512`), and default `PBRMaterialEngine` falls back to uniform `clearcoat` / `clay` recipes on several categories.
5. **Lack of Tiled 8K Rendering & Hardware-Safe Memory Governance:** `QualityProfiles.ts` defines `MASTER (7680x4320)` with `8x MSAA`, `4096` shadows, and full-frame `EffectComposer` `HalfFloatType` render targets, which exhausts integrated GPU memory rather than using deterministic camera-offset tiled rendering.

## Defect Register

### DEF-SYS-01: Phantom Pre-Seeded Assets Not Verified On Disk
- **Affected subsystem:** `AssetRegistry` & `AssetValidator`
- **Source file:** `3d-engine/src/core/AssetRegistry.ts` (lines 218–289), `3d-engine/src/qa/AssetValidator.ts` (lines 29–44)
- **Actual cause:** `registerBuiltInZackdAssets()` injects 33 metadata records pointing to `assets/shared/...` with `qualityScore >= 0.90` regardless of whether files exist. `AssetValidator.validateWorld()` passes those records without checking `fs.existsSync` or inspecting whether loaded `THREE.Group` meshes actually came from an external asset.
- **Reproduction steps:** Run `WorldEngine` on a fresh clone (where `assets/shared` is absent) and invoke `AssetValidator.validateWorld(world)`. Notice `passed === true` even though zero GLB/OBJ files exist.
- **Severity:** `CRITICAL`
- **Proposed repair:** Replace phantom pre-seeding with disk-verified manifest registration, explicit `assetSourceKind` provenance on every built character/object, and mandatory disk + mesh quality checks in `AssetValidator`.
- **Verification method:** Vitest unit test verifying `AssetValidator.validateWorld()` fails with `CRITICAL` when a referenced GLB path is missing or a primitive fallback substitutes for a complex subject.

### DEF-SYS-02: Blender Referenced in Runtime & Docs as Asset Creation Tier
- **Affected subsystem:** `BlenderBridge` / Asset Pipeline
- **Source file:** `3d-engine/blender/BlenderBridge.ts` (lines 1–118), `3d-engine/src/core/AssetRegistry.ts` (lines 184–191)
- **Actual cause:** `BlenderBridge` shells out to `blender --background` and treats missing Blender as the reason procedural primitives are used.
- **Reproduction steps:** Call `BlenderBridge.detect()` on a Blender-free host or review `VIDEO_QA_REPORT.md` header (`Blender Integration`).
- **Severity:** `MAJOR`
- **Proposed repair:** Refactor to a **100% Blender-free GLB/GLTF-first asset architecture** using `@gltf-transform/core`, `meshoptimizer`, verified CC0/CC-BY/MIT GLB libraries, and specialized Three.js geometry builders; retain only an optional external GLB import interface with zero Blender requirement.
- **Verification method:** Full test suite, QA pipeline, and all 5 demonstration productions execute with zero Blender invocation or dependency.

### DEF-SYS-03: Visual QA Blind to Primitive/Mannequin Geometry & Plastic Uniformity
- **Affected subsystem:** `VisualInspector` & `AssetValidator`
- **Source file:** `3d-engine/src/qa/VisualInspector.ts` (lines 165–290), `3d-engine/src/qa/AssetValidator.ts` (lines 46–91)
- **Actual cause:** `VisualInspector` only inspects pixel luminance, clipping, edge energy, and frame-to-frame difference; it never checks whether characters/organs/complex objects are primitive-composite proxies (`SphereGeometry`/`CapsuleGeometry` stacks) or whether specular uniformity makes unrelated surfaces look plastic.
- **Reproduction steps:** Render `human-consistent` or `medical-xray` (`run-acceptance-tests.mjs`), inspect `f0075.png` / `f0045.png`: mannequin joints and sphere-cluster organs look primitive yet `VIDEO_QA_REPORT.md` outputs `PASS`.
- **Severity:** `CRITICAL`
- **Proposed repair:** Upgrade `AssetValidator` to enforce geometry/topology/UV/material/source-kind checks per subject category, plus multi-angle asset preview rendering & inspection before scene approval.
- **Verification method:** Automated asset inspection suite generating multi-angle asset preview sheets + `ASSET_APPROVAL_REPORT.md` and rejecting primitive human/organ proxies.
