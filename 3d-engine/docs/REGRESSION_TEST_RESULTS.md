# REGRESSION_TEST_RESULTS

**Engine:** `@zackd/universal-3d-engine` (`3.0.0`) — 100% Blender-free (`Three.js` + `Remotion` + `GLB/GLTF` + `GLSL` + `Rapier3D` + `FFmpeg`)
**Host Hardware Verified:** `ANGLE (Intel, Intel(R) HD Graphics 530 (0x00001912) Direct3D11 vs_5_0 ps_5_0, D3D11)`, `maxTextureSize = 16384`, `maxRenderbufferSize = 16384`, `maxSamples = 16`, `4` CPU cores, `16 GB` RAM (`isIntegratedGpu = true`)
**Verification Policy:** All TypeScript checks, esbuild bundles, Vitest unit tests, Remotion composition discovery, and headless Chrome 11-test acceptance checks ran **after the final code edit**.

---

## 1. TypeScript, Build & Unit Test Suite (`vitest run`)

Command executed:
`npm run typecheck; npm run build; npm test`

| Check | Status | Details |
| --- | --- | --- |
| `tsc --noEmit` | `PASS` | Zero compiler or type errors across `src/`, `remotion/`, `harness/`, and `tests/`. |
| `node scripts/build.mjs` | `PASS` | Emitted `dist/index.js`, `dist/browser.js`, `dist/browser-bundle.js`, `harness/harness.js`, `dist/remotion.js` cleanly. |
| `tests/qa.and.learning.test.ts` | `PASS` (`3/3`, `116ms`) | Visual defect detection, `VisualInspector.inspectTileSeams()`, and `LearningEngine` parameter persistence. |
| `tests/core.determinism.test.ts` | `PASS` (`4/4`, `16ms`) | Seeded PRNG stability, `TiledRenderer.planTiledRender()`, and `WorldEngine` timeline determinism. |
| `tests/characters.and.objects.test.ts` | `PASS` (`3/3`, `4752ms`) | Multi-category character & object validation, UV/material presence, IK & mug handoff alignment. |
| `tests/physics.camera.adapters.test.ts` | `PASS` (`4/4`, `6681ms`) | Out-of-order Rapier simulation parity, 6 domain adapters, strict `AssetValidator` rejection of primitive humans/organs and approval of GLB assets, and `InteractionEngine.restoreToRestSurface`. |

- **Total Vitest Result:** `4/4` files passed, `14/14` tests passed (`Duration: 8.89s`).

---

## 2. Remotion Composition Discovery (`npx remotion compositions`)

Command executed:
`npx remotion compositions remotion/index.ts`

- Bundled via webpack (`remotion.config.ts` with ESM `.js` -> `.ts`/`.tsx` `extensionAlias`) in `10072ms` with exit code `0`.

| Composition ID | FPS | Resolution | Duration (Frames / Sec) | Status |
| --- | --- | --- | --- | --- |
| `UniversalWorld1080p` | `30` | `1920x1080` | `300` (`10.00 sec`) | `PASS` |
| `UniversalWorld4K` | `30` | `3840x2160` | `180` (`6.00 sec`) | `PASS` |
| `UniversalMedicalVertical` | `30` | `1080x1920` | `300` (`10.00 sec`) | `PASS` |

---

## 3. End-to-End Headless WebGL Acceptance Suite (`scripts/run-acceptance-tests.mjs`)

Output summary: [acceptance-summary.json](file:///C:/Users/admin/.gemini/config/skills/zackd/3d-engine/renders/acceptance/acceptance-summary.json)  
Test 9 QA Report: [VIDEO_QA_REPORT.md](file:///C:/Users/admin/.gemini/config/skills/zackd/3d-engine/renders/acceptance/VIDEO_QA_REPORT.md)

| Test Case | Verdict | Measured Output & Evidence |
| --- | --- | --- |
| `Test 1: Character Consistency & Animation` | `PASS` | `1920x1080`, `chars=1`, sampled luma `145/141/136/123/117` |
| `Test 2: Mechanical Precision Engine` | `PASS` | `1920x1080`, `objects=3`, sampled luma `58/55/46/48` |
| `Test 3: Outdoor Nature & Wildlife` | `PASS` | `zones=1`, sampled luma `76/89/71/56` |
| `Test 4: Scientific Molecular & Physics` | `PASS` | `mol=true`, `phys=true` |
| `Test 5 & 6: Continuous Room->Garden Journey & Mug Handoff` | `PASS` | `zones=2`, `chars=2`, `continuity=true` |
| `Test 7: Order-Independent Determinism` | `PASS` | Linear vs scrambled frame evaluation bit-identical: `sha256=f80cadca20b7b945... match=true` (`3,204,756` bytes each) |
| `Test 8: 4K ULTRA Production (3840x2160)` | `PASS` | `ffprobe=3840x2160@30/1`, `elapsed=85.6s`, `clamp=none` (`6,838,764` bytes MP4) |
| `Test 9: QA Defect Detection & Auto-Repair` | `PASS` | Detected `4` injected `black-frame` / `flat-frame` defects at `f=30` & `f=60`, applied `LearningEngine v3`, repaired pass luma `58.4 / 52.6 / 48.8` (`PASS_WITH_REPAIRS`) |
| `Test 10: Cross-Category Generalization (3 styles)` | `PASS` | `medical=true`, `historical=true`, `voxel=true` |
| `Test 11: Strict GLB Gate & 8K (7680x4320) Tiled Seam Audit` | `PASS` | `glbPassed=true`, `meshes=43`, `grid=4x4` (`1920x1080` tiles), `seamMax=1.10 luma` |

- **Browser Console / Page Errors:** `0` (`browserErrors: []`).

---

## 4. Regression & Blender-Free Compliance Summary

- `src/index.ts` and `src/browser.ts` contain zero runtime imports or dependencies on Blender CLI (`BlenderBridge` excluded from package exports).
- Strict asset gate rejects procedural-primitive human/organ proxies while approving real GLB/GLTF assets with verified UV attributes, material assignments, and `asset-manifest.json` registration (`27` registered shared assets).
- Out-of-order timeline evaluation (`Test 7`) produces identical SHA-256 pixel output after fixing resting-prop restoration (`InteractionEngine.restoreToRestSurface`) and GLTF `AnimationMixer.setTime(t)` evaluation.
