# Phase A Audit — Existing `zackd` Skill Architecture & Upgrade Plan

## 1. Audited Inventory (`zackd-skill/zackd`)
- **Skill entry & docs:** `SKILL.md`, `README.txt`, `references/channel-playbook.md`, `references/making-videos.md`
- **Engine template:** `engine/index.html`, `engine/src/main.js`, `engine/src/shots.js`, `engine/src/sheet.js`
- **Core modules (`engine/src/core/`):**
  - `engine.js` (Three.js r170 `WebGLRenderer`, ACESFilmicToneMapping, `EffectComposer`, `GTAOPass`, `BokehPass`, `UnrealBloomPass`, `OutputPass`, custom vignette/grain/warm `ShaderPass`)
  - `assets.js` (`PRELOAD` GLTF/HDR/OBJ/Texture loader)
  - `hero.js` (`heroMan` wrapping `hero_male.glb`, 163-bone rig, right-arm 2-bone IK `holdR`/`reachR`)
  - `human.js` & `sdf.js` (legacy SDF clay `Human` sculpt)
  - `sets.js` (`studioVoid`, `scanHead`, `kitchen`, `xrayStage`, `glassMaterial`, `xrayMaterial`, `vessel`, `iceCream`)
  - `anatomy.js` & `anatomy_body.js` (BodyParts3D OBJ loaders, `organMat` with 4×256px procedural normal maps, `bodyAnatomy`)
  - `moods.js` (`voidMood`, `face` expression bone rig mixer, `blinkAt`)
  - Topic-specific props/FX: `coffee_props.js`, `beer_props.js`, `can_props.js`, `candy_props.js`, `chili_props.js`, `chili_fx.js`, `synapse.js`, `cell_door.js`, `enzyme_scene.js`, `caffeine_flow.js`, `adrenaline.js`, `gut_motion.js`, `head_fx.js`, `library.js`, `captions.js`, `timing.js`, `lib.js`, `look2d.js`, `board.js`
- **Capture & audio pipeline:** `tools/capture.mjs` (headless Chrome CDP WebSocket frame-pipe to FFmpeg), `tools/mix.py` (procedural numpy/scipy SFX + music beds), `scripts/voice.py` (Kokoro-82M), `scripts/words.py` (faster-whisper alignment), `scripts/build.ps1`, `scripts/new_video.ps1`, `scripts/voice.ps1`, `scripts/estimate.py`

## 2. Host Environment Capabilities Verified
- **Node.js:** `v24.22.1`, **npm:** `11.19.1`
- **GPU / WebGL2:** Google Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`) with hardware ANGLE Direct3D11 (`AMD Radeon(TM) Graphics`, `MAX_TEXTURE_SIZE = 16384`)
- **FFmpeg:** `9.0.2-full_build`
- **Python Audio:** Isolated Python `3.12.16` `.venv-audio` verified with `kokoro-onnx 0.6.1`, `faster-whisper 1.2.1`, `numpy`, `scipy`, `soundfile` (models present in `%USERPROFILE%\.faceless-shorts\kokoro\`)
- **Blender:** Not installed on host (`blender` executable absent). Blender Python automation scripts will be included and auto-detected when available, paired with procedural parametric/GLB-exportable Three.js modeling when absent, and asset provenance will explicitly log the creation path.

## 3. Architectural Gaps Identified vs Universal Hyperrealistic Engine Requirements
1. **Domain & Style Lock-in:** Hardcoded to 1080×1920 vertical health shorts; no universal `StyleBible`, multi-aspect-ratio support, or non-medical story/genre adapters.
2. **Character Identity & Modeling:** Only 2 hardcoded humans (`scanHead`, `hero_male.glb`). No universal character category detection (18 categories), no persistent `CharacterIdentity` blueprint/registry, no morph-target/blend-shape facial system + lip sync, no multi-character interaction or left-arm/full-body locomotion rig.
3. **Object System:** Hardcoded prop scripts (`coffee_props`, `beer_props`, etc.) with no `ObjectBlueprint`, no dimensions/mass/center-of-mass/collision bounds, no mechanical/architectural/botanical/scientific/imaginary object factories.
4. **Environment Builder:** Only `studioVoid`, `kitchen`, and medical tunnels. No universal terrain, forest/vegetation, interior/architecture, city, ocean/water, space, or atmospheric scattering world builder.
5. **PBR Material & Texture Engine:** 256px normal maps only on organs; no 2K/4K/8K procedural PBR texture synthesis (albedo, roughness, normal, height, AO, metallic), no SSS/transmission/anisotropy/clearcoat presets per material category.
6. **Lighting & Color Science:** Linear RGB `uWarm` hack instead of Kelvin color temperature/color grading, no reflection probe management, no environment-aware adaptive exposure or volumetric fog/god-ray approximations.
7. **Continuous World & No-Cut Camera:** Multiple disconnected `THREE.Scene` instances (`V`, `VS`, `SY`, `CD`, `EZ`) switched via hard transitions (`flip`, `zoomblur`, `whip`). No single persistent world coordinate system, no C1/C2 Catmull-Rom spline camera director, no camera collision avoidance.
8. **Determinism & Physics:** `Math.random()` in `sets.js` (`kitchen`, `vessel`); zero physics engine (no Rapier rigid bodies, joints, collisions, or deterministic simulation cache).
9. **Remotion / R3F / TypeScript:** No TypeScript types, no Remotion composition/timeline bridge, no React Three Fiber scene wrapper, no unit/integration tests.
10. **Automated Visual QA & Learning:** `capture.mjs check` checks only for runtime JS exceptions; no automated frame analysis, continuity checks, `VIDEO_QA_REPORT.md` generation, or preset self-improvement loop.

## 4. Upgrade Strategy
Preserve all existing `zackd` assets, demos (`demo/coffee`, `demo/sugar`), and scripts (`voice.ps1`, `build.ps1`, `new_video.ps1`) cleanly while introducing the modular TypeScript `3d-engine/` studio architecture, Blender bridge, Remotion + R3F integration, Rapier physics, upgraded headless WebGL2 4K capture, automated QA suite, and full documentation.
