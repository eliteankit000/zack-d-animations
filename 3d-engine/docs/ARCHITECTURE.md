# Universal 3D Engine — System Architecture

## Overview
`@zackd/universal-3d-engine` (`zackd/3d-engine/`) upgrades the legacy vertical health-explainer workflow into a universal, deterministic, hyperrealistic 3D cinematic production studio built on **Three.js**, **React Three Fiber**, **Remotion**, **Rapier3D WASM**, **GSAP (deterministic `.time()` evaluation)**, **GLSL**, and optional **Blender CLI**.

## Architectural Layers

1. **Core & Determinism (`src/core/`)**
   - `DeterministicRuntime.ts`: Seeded Mulberry32 PRNG, deterministic 2D/3D gradient noise & fBm, easing functions. Prohibits `Math.random()`, `Date.now()`, and frame-order drift.
   - `TimelineEngine.ts`: Multi-track keyframe curves (`step | linear | smooth | cubic`), Catmull-Rom vec3 tracks, and word/viseme lip-sync evaluation (`wordToViseme`).
   - `IdentityManager.ts` & `AssetRegistry.ts`: Permanent identity registry preventing character/object swaps across scenes, plus provenance-tracked asset routing without silent low-quality fallback.
   - `StyleBible.ts`: 14 art direction presets (`photorealistic`, `hyperrealistic-cinematic`, `documentary-realism`, `medical-visualization`, `scientific-visualization`, `pixar-stylized`, `anime`, `voxel`, `low-poly`, `clay`, `historical-cinematic`, etc.).
   - `WorldEngine.ts`: Persistent single-scene (`THREE.Scene`) coordinator owning characters, objects, connected environment zones, lighting, camera, animation directors, and Rapier physics.

2. **Asset Creation (`src/characters/`, `src/objects/`, `src/environments/`, `blender/`)**
   - Universal taxonomies covering 18 character categories, 6 object domains / 45 subcategories, and 19 environment types.
   - `BlenderBridge.ts`: Auto-detects host Blender executable; executes `character_builder.py`, `object_builder.py`, `bake_pbr.py`, `export_glb.py` when present, or explicitly routes through high-detail parametric Three.js/GLTF builders with provenance logging.

3. **Materials & Adaptive Lighting (`src/materials/`, `src/lighting/`)**
   - Procedural 512–8K PBR texture synthesis (`TextureEngine.ts`), custom sky/water/medical-glass/foliage-wind GLSL shaders (`ShaderLibrary.ts`), 18 physical material recipes (`PBRMaterialEngine.ts`), Planckian Kelvin lighting (`ColorManager.ts`), procedural + external `.hdr` PMREM environment lighting (`HDRIManager.ts`), `PCFSoftShadowMap` frustum focus shadows (`ShadowEngine.ts`), and atmospheric light cones (`LightingDirector.ts`).

4. **Camera, Animation & Physics (`src/camera/`, `src/animation/`, `src/physics/`)**
   - Centripetal Catmull-Rom camera trajectories (`CameraPath.ts`) with collision avoidance & horizon composition (`CinematographyEngine.ts`), rack focus (`FocusController.ts`), and discontinuity verification (`CameraContinuity.ts`).
   - Pre-baked fixed-timestep (`1/60s`) Rapier physics stored in `SimulationCache` (`PhysicsEngine.ts`) for order-independent Remotion worker evaluation.

5. **Rendering, Domain Adapters, Remotion & QA (`src/rendering/`, `src/adapters/`, `src/audio/`, `remotion/`, `src/qa/`, `src/learning/`)**
   - Tiered `STANDARD` (1080p) through `MASTER` (8K) rendering profiles, restraint-first `EffectComposer` post-processing, 7 domain adapters (`MedicalAdapter`, `HumanStoryAdapter`, `NatureAdapter`, `ScienceAdapter`, `HistoricalAdapter`, `ProductAdapter`, `UniversalAdapter`), `<ThreeCanvas>` Remotion integration, pixel-level `VisualInspector` + `VIDEO_QA_REPORT.md` generation, and versioned `LearningEngine` rollback support.
