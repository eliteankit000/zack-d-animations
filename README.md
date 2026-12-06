# Universal 3D Cinematic Engine & ZackD Video Skill (`v3`)

A production-grade 3D cinematic world, character, object, environment, physics, rendering, and automated QA studio alongside the backward-compatible `@zackdfilms`-style 3D health-explainer workflow.

## Highlights

- **Universal 3D Studio Engine (`3d-engine/`):** Built on Three.js, React Three Fiber, Remotion (`@remotion/three`), Rapier3D WASM, deterministic GSAP (`.time()`), procedural GLSL shaders, and optional Blender CLI automation.
- **18 Character Archetypes & Permanent Identities:** Automatic detection and persistent blueprint/identity management (`CharacterIdentity`, `CharacterRegistry`, 2-bone IK, gait stride sync, facial blend shapes & word-viseme lip-sync).
- **6 Object Domains & 19 Environment Zones:** Parametric gears/engines, furniture, vessels, botanical trees/fern tufts, geological rocks, anatomical organs, molecules, and seamless architectural doorway-to-outdoor terrain connections inside one persistent `THREE.Scene`.
- **Physically Based Materials & Adaptive Lighting:** Procedural 512–8K PBR texture synthesis (`albedo`, `normal`, `roughness`, `ao`, `height`, `metallic`), Planckian Kelvin color temperatures, procedural & `.hdr` PMREM IBL, `PCFSoftShadowMap`, and restraint-first post-processing (`GTAOPass`, `UnrealBloomPass`, `OutputPass`, `CINEMATIC_GRADE_SHADER`).
- **Deterministic Rendering & Automated QA:** Out-of-order frame determinism (`SimulationCache` + Mulberry32 PRNG), `VisualInspector` pixel-level defect detection, `VIDEO_QA_REPORT.md` reporting, and versioned `LearningEngine` rollback support.
- **Classic ZackD Vertical Workflow Preserved:** `engine/`, `scripts/`, `tools/`, `assets/shared/`, `demo/coffee/`, `demo/sugar/`, `projects/*`, and Kokoro/faster-whisper audio pipelines remain fully supported.

## Repository Structure

```text
.
├── 3d-engine/               # Universal 3D Engine (TypeScript, Remotion, Rapier, Tests, Acceptance Suite)
│   ├── src/
│   │   ├── adapters/        # Medical, HumanStory, Nature, Science, Historical, Product, Universal
│   │   ├── animation/       # StateEvaluator, ContinuityEngine, SecondaryMotion, MotionEngine, AnimationDirector
│   │   ├── audio/           # AudioSyncEngine (lip-sync word bridge & spatial stereo mix manifest)
│   │   ├── camera/          # Catmull-Rom CameraPath, FocusController, CinematographyEngine, CameraDirector
│   │   ├── characters/      # CharacterIdentity, CharacterRegistry, CharacterDesigner, CharacterRig, Animator, Facial
│   │   ├── core/            # DeterministicRuntime, TimelineEngine, IdentityManager, AssetRegistry, StyleBible, WorldEngine
│   │   ├── environments/    # EnvironmentDesigner, EnvironmentRegistry, WorldBuilder, AtmosphereEngine
│   │   ├── learning/        # LearningEngine (bounded preset updates & rollback)
│   │   ├── lighting/        # ColorManager, HDRIManager, ShadowEngine, LightingDirector
│   │   ├── materials/       # TextureEngine, ShaderLibrary, PBRMaterialEngine, MaterialRegistry
│   │   ├── objects/         # ObjectBlueprint, ObjectRegistry, GeometryGenerator, ObjectDesigner, InteractionEngine
│   │   ├── physics/         # PhysicsEngine (Rapier3D WASM), SimulationCache, CollisionManager
│   │   ├── qa/              # VisualInspector, ContinuityValidator, AssetValidator, AudioValidator, ReportGenerator
│   │   └── rendering/       # QualityProfiles (STANDARD..MASTER), PostProcessing, RenderManager, RenderDirector
│   ├── blender/             # Optional Blender CLI bridge & Python builders/bakers/GLB exporters
│   ├── docs/                # System documentation (ARCHITECTURE..QUALITY_STANDARDS)
│   ├── harness/             # Headless Chrome WebGL2 acceptance test page
│   ├── remotion/            # Remotion <ThreeCanvas> composition & Root catalog
│   ├── renders/acceptance/  # Acceptance summary & VIDEO_QA_REPORT.md
│   ├── scripts/             # build.mjs & run-acceptance-tests.mjs
│   └── tests/               # Vitest unit & integration test suites
├── assets/shared/           # BodyParts3D OBJs, MPFB hero_male.glb, HDRIs, fonts & SFX
├── demo/                    # Working vertical reference projects (coffee, sugar)
├── engine/                  # Classic ZackD WebGL2 template & upgraded tools/capture.mjs
├── projects/                # Complete story specs (alcohol, all-nighter, chili, energy-drink, painkiller, water)
├── references/              # Production playbook & making-videos guide
├── scripts/                 # PowerShell + Python narration/word-timing & build scripts
├── tools/                   # Geometry & GLB helpers
├── setup.ps1                # Links shared asset junctions & verifies local dependencies
└── SKILL.md                 # Skill entry documentation
```

## Quickstart

### 1. First-Time Host Setup (Windows)
```powershell
powershell -ExecutionPolicy Bypass -File setup.ps1
```
Links `assets/shared` junctions for `engine/` and `demo/*`, checks Node.js 22+, Chrome, FFmpeg, and Python 3.10+, and sets up voice dependencies.

### 2. Universal 3D Engine Validation & Build
```powershell
cd 3d-engine
npm install
npm run typecheck
npm test
npm run build
node scripts/run-acceptance-tests.mjs
```

### 3. Legacy ZackD Demo Verification
```powershell
cd demo/coffee
node tools/capture.mjs check
```

## Documentation
- [Skill Guide](SKILL.md) · [Architecture](3d-engine/docs/ARCHITECTURE.md) · [Character System](3d-engine/docs/CHARACTER_SYSTEM.md) · [Object System](3d-engine/docs/OBJECT_SYSTEM.md)
- [Material & Lighting](3d-engine/docs/MATERIAL_SYSTEM.md) · [Camera System](3d-engine/docs/CAMERA_SYSTEM.md) · [Animation & Physics](3d-engine/docs/ANIMATION_SYSTEM.md)
- [Continuity System](3d-engine/docs/CONTINUITY_SYSTEM.md) · [Quality Standards](3d-engine/docs/QUALITY_STANDARDS.md)


## Upgraded Script-Driven Cinematic Engine (`3d-engine/`)

`3d-engine/` provides a Blender-free, deterministic 3D production pipeline with semantic script analysis (`src/story/`), expressive acting & IK (`src/characters/`, `src/objects/`), cut-aware multi-camera direction (`src/camera/`), living indoor/street environments (`src/environments/`), Kokoro/Whisper audio sync (`scripts/cinematic_mix.py`), and automated QA (`src/qa/`).

- Run unit & type checks: `cd 3d-engine; npm run typecheck; npm test; npm run build`
- Render cinematic test productions: `cd 3d-engine; node scripts/render-cinematic-tests.mjs`
- Read engineering overview & test verification: [IMPLEMENTATION_REPORT.md](3d-engine/docs/IMPLEMENTATION_REPORT.md)
