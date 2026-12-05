# HARDWARE OPTIMIZATION GUIDE

**Host Baseline Measured (`probe_gl.mjs` & WMI):**
- **CPU:** Intel(R) Core(TM) i5-6500T @ 2.50 GHz (4 cores / 4 threads)
- **System RAM:** 16 GB (`17,071,439,872` bytes)
- **GPU:** `ANGLE (Intel, Intel(R) HD Graphics 530 (0x00001912) Direct3D11 vs_5_0 ps_5_0)` (`maxTextureSize: 16384`, `maxRenderbufferSize: 16384`, `maxSamples: 16`, `webgpu: false`)

## 1. Asset Simplification Without Visual Degradation (`scripts/optimize-assets.mjs`)

Raw open-source assets can exceed integrated-GPU budgets (`pine_tree_01.glb` shipped at `17.18M` tris / `822 MB`; `cardiovascular_system.glb` shipped at `3.8M` tris). Using `@gltf-transform/core`, `@gltf-transform/functions`, and `meshoptimizer` (100% Blender-free):
- Decimates over-budget static GLBs (`cardiovascular_system.glb` -> `128,425` tris / `9.50 MB`; `pine_tree_01.glb` -> `42,796` tris / `11.97 MB`; `skeletal_system.glb` -> `84,946` tris / `2.18 MB`).
- Preserves UV coordinates (`addBoxUVsIfMissing` executed **after** `prune()` because `prune()` strips unused attributes) and vertex normals.
- Keeps runtime triangle counts responsive even on software or integrated GPUs.

## 2. Runtime GPU Budgeting (`HardwareProfiler`, `QualityProfiles`, `GLBAssetLoader`)

1. **Dynamic Render Tiling:** `planTiledRender(...)` restricts integrated GPUs (`isIntegratedGpu: true`) to `1920x1080` single tile buffers, automatically tiling `4K` (`2x2`) and `8K` (`4x4`).
2. **Texture Anisotropy & Resolution:** `GLBAssetLoader` clamps texture anisotropy to `<= 8`; procedural textures run at `512–1024px` depending on detail need instead of allocating redundant `4096px` CPU canvases per prop.
3. **MSAA & Post-Pass Scaling:** `QualityProfiles` scales `msaaSamples`, shadow map resolution (`1024`–`2048`), and `GTAO` / `Bloom` enablement cleanly based on tier (`STANDARD`, `HIGH`, `ULTRA`, `MASTER`).
4. **Explicit GPU Disposal:** `WorldEngine.dispose()` walks geometries, materials, textures, and PMREM environment targets cleanly between scenes so multi-video headless batches do not leak WebGL heap memory.
