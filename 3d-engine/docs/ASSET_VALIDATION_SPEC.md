# ASSET VALIDATION SPECIFICATION

**Modules:** `src/qa/AssetValidator.ts`, `src/core/AssetRegistry.ts`, `src/core/GLBAssetLoader.ts`  
**Audit Reference:** Constitution Sections 2 & 9

## 1. Strict Production Gate (`AssetValidator.validateWorld`)

By default (`strictProductionGate = true`, `allowPrototypeBlockouts = false`), `AssetValidator` performs five mandatory checks on a `WorldEngine` instance:

1. **Disk & Registry Integrity:** Every `AssetMetadataEntry` with a `uri` is verified on disk when `fileExists` is provided; `qualityScore < 0.72` fails with `major` severity.
2. **Zero Primitive Placeholders on Complex Characters:** Characters not in `['stick-figure', 'voxel', 'abstract', 'low-poly', 'robot-android']` MUST NOT carry `group.userData.isPrimitivePlaceholder === true` or `assetSource === 'procedural-primitive-fallback'`. Violation triggers a **`critical`** defect (`primitivePlaceholdersDetected++`).
3. **Zero Primitive Placeholders on Complex Objects:** Objects with `subcategory` in `['organ', 'tree', 'furniture', 'container']` MUST NOT use `isPrimitivePlaceholder === true` or `'procedural-primitive-fallback'` proxies. Violation triggers a **`critical`** defect.
4. **Material Assignment & Lighting Compliance:** Every `THREE.Mesh` must have an assigned material (`critical` if missing), and opaque scene geometry using unlit `MeshBasicMaterial` (excluding additive FX or sky domes) is flagged `minor`.
5. **UV Coordinate Verification:** Tracks `meshesWithoutUvs` across every mesh geometry in `world.scene` so normal/roughness/bump maps always evaluate correctly.

## 2. Prototype Mode Exemption

Unit tests executing purely in Node without HTTP binary asset servers may explicitly pass `{ allowPrototypeBlockouts: true }` to `AssetValidator.validateWorld(...)`. Production video renders and acceptance benchmarks MUST run under the default strict gate (`primitivePlaceholdersDetected === 0`).
