# UNIVERSAL ASSET ARCHITECTURE

**Engine Version:** `@zackd/universal-3d-engine` v3.0.0 (Blender-Free GLB/GLTF Architecture)  
**Compliance:** Permanent Visual Quality Constitution Sections 1–11

## 1. Architectural Principles

1. **Blender-Free Binary Asset Pipeline:** The engine never requires, invokes, or depends on Blender at build time or runtime. All production assets are validated GLB/GLTF models, HDRI environment maps, PBR textures, GLSL shaders, and domain-specific parametric geometry where appropriate.
2. **Asset-First Policy:** Important characters, wildlife, anatomical organs, interior furniture, containers, machinery, and natural vegetation are loaded as real triangulated GLB/GLTF assets via `GLBAssetLoader` and registered in `AssetRegistry`.
3. **Zero Silent Downgrade:** `AssetRegistry.route(...)` never silently substitutes primitive sphere/capsule composites for missing complex organic or architectural subjects when `allowPrimitiveFallback === false` or under `AssetValidator`'s strict production gate.
4. **Provenance & Integrity:** Every registered asset tracks its `id`, `version`, `category`, `source` (`polyhaven-cc0`, `bodyparts3d`, `z-anatomy`, `khronos-sample`, `threejs-gltf`, `validated-glb`, `reused-approved`), `uri`, `sha256`, `triangleCount`, `hasUVs`, `license`, and `diskVerified` flag via `AssetManifestRecord` (`assets/shared/asset-manifest.json`).

## 2. Core Modules & Ownership

| Responsibility | Module | Key Symbols |
| --- | --- | --- |
| Registry & Provenance Routing | `src/core/AssetRegistry.ts` | `AssetRegistry`, `registerVerifiedManifest()`, `route()`, `AssetRoutingDecision` |
| GLB/GLTF + Meshopt/Draco Loading | `src/core/GLBAssetLoader.ts` | `GLBAssetLoader`, `applyBoxUVsToGeometry()`, `MeshoptDecoder`, `DRACOLoader` |
| Persistent World Lifecycle | `src/core/WorldEngine.ts` | `WorldEngine`, `addCharacter()`, `addObject()`, `addEnvironmentZone()`, `initGraphicsAsync()`, `dispose()` |
| Cross-Shot Trait Persistence | `src/core/IdentityManager.ts` | `IdentityManager`, `PersistentIdentityRecord` |
| Style Direction | `src/core/StyleBible.ts` | `StyleBible`, `VisualStylePreset` |
| Strict Asset Approval Gate | `src/qa/AssetValidator.ts` | `AssetValidator.validateWorld()`, `AssetAuditSummary` |

## 3. Verified Shared Asset Library (`assets/shared/asset-manifest.json`)

Sourced cleanly via `scripts/fetch-assets.mjs` and Meshopt-simplified via `scripts/optimize-assets.mjs` (`@gltf-transform/core`, `@gltf-transform/functions`, `meshoptimizer`) for 8–16 GB RAM and integrated GPU targets:

- **Characters (`models/`, `nature/`):** `Michelle.glb` (`28,106` tris, `65` joints), `Soldier.glb` (`11,376` tris, `51` joints), `Xbot.glb` (`49,112` tris, `67` joints), `LeePerrySmith.glb` (`17,684` tris + albedo/normal maps), `Fox.glb` (`576` tris, `24` joints).
- **Anatomy (`anatomy/`):** `heart.glb` (`71,224` tris, `41` meshes, BodyParts3D CC BY-SA 2.1 JP), `cardiovascular_system.glb` (`128,425` tris, Z-Anatomy CC BY-SA 4.0), `skeletal_system.glb` (`84,946` tris, Z-Anatomy), `brain_cortex.glb` (`54,965` tris, Z-Anatomy).
- **Mechanical (`mechanical/`):** `steampunk_camera.glb`, `ChronographWatch.glb` (`43,112` tris, animated), `gears.glb`, `adjustable_wrench.glb`.
- **Interior Props (`interior/`):** `WoodenTable_01.glb`, `SheenChair.glb`, `desk_lamp_arm_01.glb`, `wooden_bookshelf_worn.glb`, `book_encyclopedia_set_01.glb`, `potted_plant_01.glb` (`34,993` tris), `coffeeMug.glb`, `AnisotropyBarnLamp.glb`.
- **Nature (`nature/`):** `pine_tree_01.glb` (`42,796` tris), `fern_02.glb`, `coast_rocks_02.glb` (`13,994` tris).
- **HDRI Lighting (`hdri/`):** `studio_small_09_2k.hdr`, `forest_slope_2k.hdr`, `machine_shop_01_2k.hdr` (CC0 Poly Haven).
