# PERFORMANCE_OPTIMIZATION.md

## Target Hardware Profile

Verified on Windows 11 laptop hardware (`AMD Athlon Silver 3050U` 2-core CPU, `AMD Radeon(TM) Graphics` 2 GB VRAM reported, `9.9 GB` RAM) using headless Google Chrome WebGL + SwiftShader/ANGLE, Node `v24.22.1`, FFmpeg `9.0.2`, and Python `3.14.9`.

## Key Optimizations Applied

1. **Pre-Baked Physics Snapshots (`SimulationCache.ts`):**
   - Rapier3D physics runs once during world initialization; per-frame rendering avoids live solver stepping and supports instant arbitrary frame jumps.
2. **Procedural & Canvas Texture Caching + Double-Gamma Fix (`TextureEngine.ts` & `PBRMaterialEngine.ts`):**
   - Deterministic seeded textures generate once per material spec with `convertLinearToSRGB()` fixed directly in byte generation (eliminating expensive shader workarounds and re-uploads).
3. **Hardware-Aware Tiled High-Resolution Rendering (`HardwareProfiler.ts` & `TiledRenderer.ts`):**
   - Probes WebGL `MAX_RENDERBUFFER_SIZE` and GPU limits (`probeWebGLHardware`, `planTiledRender`), splitting `4K` / `8K` (`7680x4320`) targets into tile grids (`4x4` in acceptance Test 11) via reusable `openSequenceSession` / `openTileSession` while keeping consistent `UnrealBloomPass` post-processing across tiles (`seamMax = 1.95 luma`).
4. **Offline-First Audio/Alignment & Conditional GLB Fetching:**
   - `scripts/cinematic_mix.py` passes `local_files_only=True` on locally cached `faster-whisper-base.en` models to prevent remote HuggingFace Hub network hangs during TTS alignment.
   - `CinematicTestProductions.ts` detects Node/Vitest vs HTTP/browser contexts cleanly (`canFetchAssets`) so Node unit tests exercise procedural rigs at full speed (`~23s` for all 18 tests) while Chrome renders load full RPM/PolyHaven GLBs and 2K HDRIs.
5. **Measured Production Render Speeds (1920x1080 @ 30fps, 240–270 frames + FFmpeg encode + QA inspection):**
   - `testA_restaurant` (240 frames): `187.3s`
   - `testB_police_arrest` (240 frames): `196.6s`
   - `testC_emotional_conversation` (240 frames): `155.8s`
   - `testD_vehicle_interaction` (270 frames): `185.6s`
   - `testE_rainy_night_street` (240 frames): `172.3s`
   - 4K `3840x2160` 30-frame MP4 (`Test 8`): `81.7s`
