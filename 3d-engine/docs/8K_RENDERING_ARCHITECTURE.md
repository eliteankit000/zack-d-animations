# 8K RENDERING ARCHITECTURE

**Modules:** `src/rendering/TiledRenderer.ts`, `src/rendering/HardwareProfiler.ts`, `src/rendering/PostProcessing.ts`, `src/rendering/QualityProfiles.ts`, `src/qa/VisualInspector.ts`  
**Audit Reference:** `RENDERING_PIPELINE_AUDIT.md`

## 1. Objective: True 7680x4320 Without OOM or Tile Seams

Consumer systems and integrated GPUs (e.g., host `Intel(R) HD Graphics 530`, 16 GB RAM) cannot reliably allocate and read back an `8K` (`7680x4320` RGBA = 132 MB per render target plus MSAA/EffectComposer mip chains) single-pass framebuffer without severe stalling or WebGL context loss.

`@zackd/universal-3d-engine` solves this with **PerspectiveCamera View-Offset Tiled Rendering (`TiledRenderer`)**:

1. **Planner (`planTiledRender`):** Queries GPU capabilities (`probeWebGLHardware`) and slices high-res frames into iGPU-safe tiles (`maxTileEdge = 1920` on integrated GPUs -> `2x2` `1920x1080` tiles for `4K`, `4x4` `1920x1080` tiles for `8K`; discrete GPUs up to `3840`).
2. **Exact Frustum Offset:** For tile `(col, row)`, `camera.setViewOffset(fullWidth, fullHeight, col * tileW, row * tileH, tileW, tileH)` evaluates the exact sub-frustum of the full `fullWidth x fullHeight` projection matrix without changing focal length or horizon convergence.
3. **Seam-Free Post-Processing (`PostProcessing.setTileViewport`):**
   - Full-screen UV shader uniforms `uTileOffset = [col / cols, row / rows]` and `uTileScale = [1 / cols, 1 / rows]` map radial vignette and color grading globally across the full stitched canvas rather than restarting vignette darkened corners inside every tile!
   - Non-local screen-space kernel passes (`GTAOPass`, `UnrealBloomPass`, `BokehPass`) are automatically bypassed when `cols * rows > 1` so screen-edge kernels cannot diverge across tile boundaries, while `ACESFilmic` tone mapping + anti-aliased geometry remain uniform.
4. **Cloud GPU Extensibility:** `RenderBackend` & `CloudRenderAdapter` define a clean async drop-in interface (`renderFrameRGBA(world, frame, w, h)`) for remote GPU farm delegation when available.

## 2. Automated Seam Verification (`VisualInspector.inspectTileSeams`)

After stitching tiles into a full RGBA buffer, `VisualInspector.inspectTileSeams(rgba, width, height, tileW, tileH)` samples every vertical (`x = k * tileW`) and horizontal (`y = r * tileH`) tile seam and checks boundary luminance jump relative to neighboring pixel gradients (`maxBoundaryExcessLuma <= 2.5`, `meanBoundaryExcessLuma <= 1.5`).
