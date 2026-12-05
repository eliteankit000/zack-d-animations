# RENDERING_PIPELINE_AUDIT

**Scope:** `3d-engine/src/rendering/RenderManager.ts`, `RenderDirector.ts`, `PostProcessing.ts`, `QualityProfiles.ts`, `remotion/UniversalWorldComposition.tsx`, `harness/harness.ts`.

## Defect Register

### DEF-REN-01: No Tiled 8K Rendering Pipeline — `MASTER (7680x4320)` Attempts Full-Frame Render Target
- **Affected subsystem:** `RenderManager` & `QualityProfiles`
- **Source file:** `3d-engine/src/rendering/RenderManager.ts` (lines 56–83), `3d-engine/src/rendering/QualityProfiles.ts` (lines 83–99, 128–148)
- **Actual cause:** Requesting `MASTER` (`7680x4320`) allocates full-resolution `WebGLRenderTarget` (`HalfFloatType`, `8x MSAA`) and `EffectComposer` buffers (`renderPass`, `gtaoPass`, `bokehPass`, `bloomPass`, `outputPass`, `gradePass`), or silently clamps down via `resolveSafeDimensions()`. On 8–16 GB RAM integrated-GPU machines (`Intel HD Graphics 530`, `1 GB` dedicated/shared VRAM), allocating multiple 8K RGBA16F buffers stalls or crashes WebGL contexts.
- **Reproduction steps:** Attempt `tier: 'MASTER'` (`7680x4320`) with `usePostProcessing: true` on `Intel HD Graphics 530`.
- **Severity:** `CRITICAL`
- **Proposed repair:** Implement a **deterministic tiled rendering pipeline (`TiledRenderer.ts`)** using `camera.setViewOffset(fullW, fullH, tileX, tileY, tileW, tileH)` with optional overlap padding, disabling screen-space seam-prone passes (`BokehPass`/`GTAOPass`) or handling border-aware uniform evaluation per tile, rendering tiles sequentially with explicit disposal, and stitching seam-free RGBA PNG/raw buffers into 4K/8K output!
- **Verification method:** Render a real `7680x4320` (`8K`) tiled test frame on this host (`Intel HD Graphics 530`), stitch tiles, verify exact `7680x4320` dimensions, inspect tile seam boundaries via `VisualInspector` + pixel diff along seam edges, and log memory usage & timing.

### DEF-REN-02: No Runtime Hardware Capability Profiler / Adaptive Memory Guard
- **Affected subsystem:** `RenderManager` & `QualityProfiles`
- **Source file:** `3d-engine/src/rendering/QualityProfiles.ts` (lines 128–149)
- **Actual cause:** Only queries `maxTextureSize` and `MAX_RENDERBUFFER_SIZE`; does not probe CPU cores, host RAM, GPU renderer string, `navigator.gpu` availability, or `renderer.info.memory` / GPU disposal discipline across sequential renders.
- **Reproduction steps:** Boot multiple high-resolution scenes without releasing geometries/textures (`BufferGeometry.dispose()`, `Texture.dispose()`, `Material.dispose()`).
- **Severity:** `MAJOR`
- **Proposed repair:** Add `HardwareProfiler.ts` (measuring RAM, logical cores, WebGL2 renderer string, max samples, max texture size, WebGPU support, and tile-size recommendations) plus `WorldEngine.dispose()` resource-cleanup discipline and sequential batch rendering limits.
- **Verification method:** Hardware profiler unit + browser test reporting exact Intel HD 530 metrics (`webgpu: false`, `maxTex: 16384`) and recommending safe tile dimensions.

### DEF-REN-03: `Remotion` `<ThreeCanvas>` Synchronizes Camera Without Post-Processing / Tiled Parity & `CloudRenderAdapter` Missing
- **Affected subsystem:** `UniversalWorldComposition.tsx` & Rendering Backends
- **Source file:** `3d-engine/remotion/UniversalWorldComposition.tsx` (lines 30–59, 108–121)
- **Actual cause:** `<ThreeCanvas>` renders directly with R3F default WebGL without `EffectComposer` cinematic tone/grade parity, and there is no standardized interface (`CloudRenderAdapter`) separating scene evaluation from local vs external GPU rendering backends.
- **Reproduction steps:** Compare `UniversalWorldComposition.tsx` R3F output with `RenderDirector` `EffectComposer` output.
- **Severity:** `MINOR`
- **Proposed repair:** Add clean `RenderBackend` / `CloudRenderAdapter` abstraction, match ACES exposure/tone-mapping parameters in `<ThreeCanvas>`, and keep Remotion composition synced deterministically to `WorldEngine.evaluateFrame(frame)`.
- **Verification method:** Build `dist/remotion.js` cleanly (`npm run build`) and verify Remotion CLI composition discovery (`npx remotion compositions`).

### DEF-REN-04: `VisualInspector` Lacks Sharpness/Tile-Seam & Primitive-Plastic Heuristic Warnings
- **Affected subsystem:** `VisualInspector.ts`
- **Source file:** `3d-engine/src/qa/VisualInspector.ts` (lines 65–290)
- **Actual cause:** Checks global luma/clipping/saturation/cut jumps, but has no tile-boundary seam detector (comparing pixel gradients across tile borders vs interior gradients) for 4K/8K tiled renders.
- **Reproduction steps:** Render a tiled image with mismatched vignette or un-offset screen-space effect along tile boundaries.
- **Severity:** `MAJOR`
- **Proposed repair:** Add `inspectTileSeams(rgba, width, height, tileW, tileH)` to `VisualInspector.ts` to catch tile seam discontinuities objectively, plus asset-level inspection integration.
- **Verification method:** Vitest unit test injecting a synthetic tile-boundary luminance seam and asserting `VisualInspector.inspectTileSeams()` detects and reports it.
