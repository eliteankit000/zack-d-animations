# Pre-Upgrade Technical Audit Report — `zack-d-animations`

**Audit Date:** 2026-12-06
**Baseline Commit:** `f3aafc6` (`feat: complete Blender-free Universal 3D Realism Engine overhaul & 9:16 thriller workflow`)
**Audit Scope:** Full source inspection of `3d-engine/`, `engine/`, `scripts/`, `assets/shared/`, `remotion/`, `tools/`, `demo/`, `projects/`, and `references/`. Every claim below is verified directly against source files (no documentation claims taken as implementation).

---

## 1. Existing Functionality That Works

1. **Deterministic Core Evaluation (`3d-engine/src/core/`):**
   - `DeterministicRuntime.ts` provides FNV-1a string/int hashing, Mulberry32 PRNG, `fbm2D`/`fbm3D`, and easing functions without `Math.random()` or `Date.now()`.
   - `TimelineEngine.ts` implements scalar and Catmull-Rom Vec3 keyframe track evaluation and frame-to-time clamping (`timeAtFrame(frame)`).
   - `WorldEngine.ts` owns a single persistent `THREE.Scene`, manages characters/objects/environment zones/lighting/camera/physics, and exposes `evaluateFrame(frame, renderer)`.
2. **GLB/GLTF & HDRI Loading Pipeline (`GLBAssetLoader.ts`, `HDRIManager.ts`, `AssetRegistry.ts`):**
   - `GLBAssetLoader` wraps `GLTFLoader`, `MeshoptDecoder`, optional `DRACOLoader`, `SkeletonUtils.clone`, missing-UV box projection, missing normal computation, `MeshBasicMaterial` upgrade, texture color-space normalization, height/max-dim scaling, grounding, and `stripClipRootMotionXZ`.
   - `HDRIManager` loads `.hdr` via `RGBELoader` + `PMREMGenerator` and builds procedural PMREM fallback environments.
3. **WebGL2 Post-Processing & Tiled 4K/8K Capture (`RenderManager.ts`, `PostProcessing.ts`, `TiledRenderer.ts`, `HardwareProfiler.ts`):**
   - `RenderManager` configures `EffectComposer` with `RenderPass`, `GTAOPass`, `BokehPass`, `UnrealBloomPass`, `OutputPass`, and `CINEMATIC_GRADE_SHADER` (including full-frame UV offset/scale uniforms for seamless tiling).
   - `TiledRenderer` renders high-res frames via `PerspectiveCamera.setViewOffset` and `gl.readPixels` (or PNG canvas export in `harness.ts`).
4. **Rapier3D Pre-Baked Rigid-Body Simulation (`PhysicsEngine.ts`, `SimulationCache.ts`):**
   - Initializes `@dimforge/rapier3d-compat`, steps a `1/60`s deterministic simulation across `durationSec`, caches per-body poses, and interpolates positions/quaternions at arbitrary `timeSec` (demonstrated in `ScienceAdapter` `physics-mechanism`).
5. **Procedural Material & Parametric Geometry Generators (`TextureEngine.ts`, `PBRMaterialEngine.ts`, `GeometryGenerator.ts`, `ShaderLibrary.ts`):**
   - Generates seamless toroidal `DataTexture` maps (`albedo`, Sobel `normal`, `roughness`, `ao`, `height`, `metallic`), involute gears, beveled extrusions, lathe vessels, GLSL water/wind/sky/Fresnel X-ray shaders.
6. **Remotion Composition Driver (`remotion/Root.tsx`, `remotion/UniversalWorldComposition.tsx`):**
   - Renders `WorldEngine` inside `@remotion/three` `<ThreeCanvas>` by driving `world.evaluateFrame(frame, gl)` per frame and synchronizing R3F's camera.
7. **Legacy `v2` Vertical Health Explainer Pipeline (`engine/`, `scripts/`, `demo/coffee`, `demo/sugar`):**
   - `scripts/voice.py` (Kokoro-82M TTS), `scripts/words.py` (`faster-whisper` `small.en` alignment), `engine/tools/mix.py` (procedural NumPy/SciPy SFX & music bed ducking), and `engine/tools/capture.mjs` (Headless Chrome CDP + FFmpeg pipe) remain intact.
8. **QA & Harness Infrastructure (`src/qa/`, `harness/harness.ts`, `scripts/`):**
   - `VisualInspector` measures pixel luminance, clipped whites, crushed blacks, edge energy, frame-to-frame deltas, and tile seams. `ReportGenerator` emits `VIDEO_QA_REPORT.md`.

---

## 2. Existing Animation Capabilities

- **GLB Clip Playback (`CharacterAnimator.ts`):** Plays `AnimationClip` via `THREE.AnimationMixer.setTime()` and dual-clip blending (`blendClipName` + `blendWeight`), supporting `stripClipRootMotionXZ`.
- **Analytic 2-Bone IK (`CharacterRig.ts`):** Law-of-cosines `solveTwoBoneIK()` for `armL`, `armR`, `legL`, `legR`; `orientHand()` and `curlFingers()`; `clampFeetToGround()`.
- **Procedural Bipedal Cycles (`CharacterAnimator.ts`):** Sine-wave walk/run leg/arm swing, vertical bob, torso lean, static `sit` pose, and `idle` breathing/sway.
- **Procedural Facial Blend Shapes & Bones (`CharacterDesigner.ts`, `FacialAnimation.ts`):** 10 custom morph targets on procedural heads (`smile`, `frown`, `jawOpen`, `mouthRound`, `mouthWide`, `squint`, `eyeWide`, `browUp`, `browDown`, `blink`), jaw/lid/brow bones, 12 `EMOTION_PRESETS`, deterministic blink envelopes, and discrete `0.42s` micro-saccades.
- **Simple Object & Handshake Helpers (`ObjectDesigner.ts`, `InteractionEngine.ts`):** Spin/beat animation on objects, `placeOnSurface`, `holdInHand`, and fixed-coordinate `evaluateHandoff`.
- **Environment Shaders (`ShaderLibrary.ts`, `AtmosphereEngine.ts`):** Vertex-shader sine wind on procedural trees/ferns, 2-sine water surface ripples, and wrapped `THREE.Points` particles.

---

## 3. Missing Animation Capabilities

1. **No Script-to-Action Semantic Engine:** `UniversalAdapter.detectProductionDomain` uses 5 keyword regexes; `topicOrScript` is largely ignored (`MedicalAdapter`, `HumanStoryAdapter`, `NatureAdapter`, `HistoricalAdapter`). No extraction of characters, intentions, physical actions, props, locations, or story events.
2. **No Physical Action Library or Multi-Phase Action State Machines:** No reusable multi-phase (`anticipation → reach → contact → interaction → reaction → follow-through → exit`) behaviors for sitting down/standing up, eating with utensils (reach plate → scoop → bring to mouth → open mouth → chew → swallow → return), drinking, opening/walking through doors, entering/driving vehicles, chasing, dodging, pushing/pulling, carrying, or catching/restraining another character.
3. **No Locomotion Grounding, Gait Adaptation, or Transitions:** No ankle heel-strike/toe-off, no stance-foot IK pinning (`ikFootL/R` unused), no weight-shift over support leg, no turning/stopping deceleration/balance recovery, no speed-coupled clip/stride matching, and zero limb animation on procedural quadrupeds/birds/insects (causing rigid sliding).
4. **No Genuine Character-to-Character or Articulated Environment Interaction:** `InteractionEngine` has no door/chair/vehicle/cutlery rig bindings, no multi-character pursuit/interception physics or contact coupling, and no two-hand or dynamic grip alignment.
5. **Disconnected Animation Subsystems:** `MotionEngine` (`addPausedGsapTween`, `registerTrack`), `StateEvaluator`, `SecondaryMotion`, `ContinuityEngine`, `CharacterRegistry.evaluateStateAt()`, and `ObjectRegistry` have zero active production callers.
6. **Missing Emotion & Lip-Sync Fidelity:** Emotions such as `disgust`, `confusion`, `suspicion`, `concentration`, `nervousness`, `confidence`, `excitement`, `exhaustion`, `tense`, `concerned`, `anxious`, `panicked`, `serious`, `warm`, `calm`, `curious` are missing from `EMOTION_PRESETS` (silently defaulting to `neutral`), and ARKit/RPM/Oculus visemes/morphs (`viseme_*`, `mouthSmileLeft/Right`, `browInnerUp`, etc.) are not mapped.

---

## 4. Camera Continuity Problems

1. **`authorizedCutTimes` Does Not Split Splines (`CameraPath.ts`, `CameraDirector.ts`):** `CameraPath.rebuildCurves` builds a single global `CatmullRomCurve3` across all waypoints. `authorizedCutTimes` only suppresses warnings in `CameraContinuity.analyze` rather than splitting camera segments, so cuts cause extreme spline whip/overshoot.
2. **Per-Waypoint Velocity Pulsing (`CameraPath.ts:83-88`):** `easeSmoothness` (`0.65` default) applies `smootherstep` per `[w0, w1]` segment, decelerating the camera to 35% (or 0%) at every intermediate waypoint.
3. **No Automated Shot Selection or Director (`CameraDirector.ts`, `CinematographyEngine.ts`):** `ShotTechnique` is never referenced; `buildOrbitWaypoints`, `buildCraneWaypoints`, and `analyzeComposition` have zero callers. Cameras do not select angles (`establishing`, `OTS`, `POV`, `two-shot`, `low-angle`, `insert`, `reaction`, `tracking`) from story meaning.
4. **No 180-Degree Line-of-Action Rule:** No spatial screen-side or character-facing rule enforcement exists anywhere in `src/camera/`.
5. **Broken Collision Avoidance (`CinematographyEngine.ts`, `WorldEngine.ts`, `CollisionManager.ts`):** Only physics rigid bodies register as camera obstacles (walls, furniture, terrain props, and characters do not). There is no camera-to-target line-of-sight occlusion raycast/sweep, and `avoidCollisions` pushes along `lookAt` or hard-teleports `Y` in a single frame.
6. **Up-Vector Gimbal Flip & Unused Target Tracking (`CameraPath.ts`, `CameraDirector.ts`):** `Matrix4.lookAt` uses hardcoded `(0, 1, 0)` up vector; `resolveSubjectPos` only drives DOF `FocusController`, not camera framing (`lookAt` remains static baked coordinates); `FocusController` overwrites `CameraWaypoint.aperture`/`focusDistance`.

---

## 5. Character Performance Limitations

1. **Foot Sliding (GLB & Procedural):** GLB clips advance linearly (`(timeSec * speed) % clipDur`) while character root translation uses `cubicInOut`/`smoothstep`, decoupling stride speed from ground speed. `stripClipRootMotionXZ` strips XZ rather than measuring clip velocity. `clampFeetToGround` uses a hardcoded `0.055m` offset that causes vertical bob/floating on varied GLB rigs.
2. **World-Space IK Pole Bug (`CharacterRig.ts:133`):** `defaultPoleOffset` is applied in world space without rotating by `char.group.quaternion`, bending elbows/knees inward or sideways whenever a character faces away from `+Z`.
3. **GLB Rig Overwrite Limitations (`CharacterAnimator.ts:91-179`):** In the GLB branch, `AnimationMixer` returns early after applying only `lookAtWorld` (broken axis delta) and `ikTargetL/R`, ignoring `handOrientL/R`, `curlL/R`, `ikFootL/R`, FK spine/shoulder/head offsets, and `eyeTargetWorld`.
4. **Clip-Phase Popping & Wrong Fallback (`CharacterAnimator.ts`):** Clips always wrap from `t=0` (`timeSec * speed % dur`) without action start offsets or one-shot clamping; fallback picks the first non-tpose clip (e.g., `Michelle.glb` runs `SambaDance` when `'idle'` is requested).
5. **Ignored Identity Blueprint Details (`CharacterDesigner.ts`):** `buildDetailedHumanoid` ignores `proportions`, `headShape`, `eyeShapeAndColor.shape`, `noseAndMouthStructure`, `clothing.style`, `hasCoatOrCape`, and non-glasses accessories. Uniforms/professions (e.g., Polish police officer vs civilian) are not modeled.
6. **Silent Emotion Fallbacks & Multi-Character Lip-Sync Collision:** Unrecognized emotions collapse to `neutral`, and `AnimationDirector` broadcasts a single global `timeline.lipSyncAt(timeSec)` to all voiced characters regardless of `speakerCharacterId`.

---

## 6. Timeline Synchronization Limitations

1. **`AudioSyncEngine` Is Metadata-Only:** Does not load `words.json` automatically, perform DSP/mixing, or pass audio/SFX/ambience to Remotion or FFmpeg (`render-test-productions.mjs` only muxes `narration.wav`). `evaluateAmbientCrossfade` is unused.
2. **Uniform Word-Time Estimation (`AudioSyncEngine.ts:118-133`):** When `words` are omitted (true for all current `3d-engine` adapters/productions), lines are sliced uniformly by word count rather than using `faster-whisper` timestamps.
3. **ASCII-Character Viseme Heuristic (`TimelineEngine.ts:120-133`):** `wordToViseme` indexes a single character (`clean[floor(phase * len)]`) without phoneme/digraph mapping, coarticulation, or smoothing.
4. **No Phrase-to-Event Action Hierarchy:** `TimelineEngine.addBeat`, `activeBeatAt`, `addAudioCue`, and `StoryBeat.transitionType` are unused. Actions cannot naturally anticipate ahead of or follow through after spoken words.
5. **Static Lighting/Object/Character States:** `LightingDirector.blendStates`, `CharacterRegistry.evaluateStateAt`, and `ObjectRegistry` state histories are never evaluated over timeline progression.

---

## 7. Environmental Animation Limitations

1. **Collapsed Environment Categories (`WorldBuilder.ts`, `EnvironmentDesigner.ts`):** `restaurant`/`cafe` is missing; `'city'`, `'street'`, and `'underground'` build the exact same enclosed 4-wall room box with no ceiling, painted-on fake windows, and zero streets, cars, streetlamps, buildings, tables, or chairs. `'medical-macro'` and `'abstract'` produce empty groups.
2. **Static Backgrounds:** Zero animated background actors (diners, waiters, pedestrians), zero traffic/vehicles, zero steam/smoke, zero animated practical doors/lights/props.
3. **Basic Particle/Weather Visuals (`AtmosphereEngine.ts`):** Rain renders as flat square `THREE.Points` sprites (`size: 0.04m`) without streak geometry, ground splashes, wet-surface PBR roughness/reflectivity response, or wind-driven clothing/hair reaction. `configure()`/`update()` fail to refresh `scene.fog` or particle types across zone transitions.

---

## 8. Rendering Bottlenecks

1. **CDP PNG Base64 Roundtrip (`harness.ts`, `run-acceptance-tests.mjs`, `render-test-productions.mjs`):** `canvas.toDataURL('image/png')` synchronously encodes PNG on Chrome's main thread and transmits base64 JSON over WebSocket per frame/tile (~0.9–1.3s per 1080p frame, ~2.85s per 4K frame).
2. **Pipeline Stalls (`gl.finish()`):** Called per frame and per tile, preventing async GPU/CPU overlap.
3. **Per-Frame Post-Processing Reallocation (`TiledRenderer.ts:62-110`):** `openTileSession` allocates a new `WebGLRenderTarget` and `EffectComposer` on every frame instead of reusing tile buffers across frames.
4. **4K/8K Visual Divergence (`PostProcessing.ts:117,134`, `TiledRenderer.ts:90-92`):** `GTAOPass` and `BokehPass` disable at `width >= 3840`, and `TiledRenderer` disables `AO`, `DOF`, and `Bloom` for any `cols > 1 || rows > 1` render.
5. **Remotion Parity Gap (`UniversalWorldComposition.tsx`):** `<ThreeCanvas>` omits `EffectComposer` (`GTAOPass`, `BokehPass`, `UnrealBloomPass`, `CINEMATIC_GRADE_SHADER`), forces `16:9` `StyleBible` on vertical compositions, and never calls `world.dispose()`.
6. **Disconnected Quality Profile Settings:** `QualityProfile.shadowMapSize`, `textureResolutionCap`, `ffmpegCrf`, and `ffmpegPreset` are ignored by `LightingDirector`, `TextureEngine`, and Node render scripts.
7. **Host Hardware Constraints:** Host runs `AMD Athlon Silver 3050U` (2 cores) + `AMD Radeon(TM) Graphics` (2 GB AdapterRAM reported) + `9.9 GB` RAM — making high draw-call counts, per-frame `4096` shadow map updates, and non-tiled 8K buffers severe bottlenecks.

---

## 9. Actual Causes of Artificial-Looking Results

1. **Double-Gamma Texture Darkening (`TextureEngine.ts:97-99, 225-233, 294`):** Writes linear `THREE.Color` channels directly into `Uint8Array` albedo bytes tagged `THREE.SRGBColorSpace`, causing the GPU to decode sRGB->linear twice and crush midtones/saturate colors artificially.
2. **Double Roughness Multiplication (`PBRMaterialEngine.ts:115, 123-270`):** Multiplies sub-1.0 scalar `roughness` with `roughnessMap` values (`0.42..0.60`), reducing effective roughness to `0.26–0.37` on skin, wood, foliage, and plastic — producing a uniform waxy/plastic sheen.
3. **Tone Mapping & Exposure Disconnected (`ColorManager.ts:45-67`, `RenderManager.ts`):** `ColorManager.configureRenderer` is never called, leaving `renderer.toneMapping` at `NoToneMapping` outside Remotion and ignoring `style.renderingConfig.exposure`.
4. **Procedural Fallback Proxies Everywhere in Adapters (`ObjectDesigner.ts`, `CharacterDesigner.ts`):** Vehicles, food, electronics, and tools collapse to a box on a cylinder (`composite-prop`), procedural organs are sphere+tube blobs, procedural skin/fabric textures use regular `sin(u)*sin(v)` grids, and procedural HDRI is only a `128x64` gradient.
5. **Static / Detached Props & Sliding Characters:** `InteractionEngine` does not account for object bounding/grip orientation (`gripPointLocal` hardcoded or unrotated at handoff), `PhysicsEngine` bakes 0 bodies in story adapters, `Wall`/`Furniture` colliders do not exist, and characters slide or freeze legs (`fox`, `sit`, `GLB walk`).
6. **Asset Manifest Integrity Defect (`AssetRegistry.ts:180`, `asset-manifest.json:1075-1101`):** `hdri-office-night` and `hdri-solitude-night` lack `sha256`, causing `AssetRegistry.registerVerifiedManifest` to throw `TypeError` when loading the full manifest. Also, on this clean clone, `assets/shared/` contains no downloaded `.glb`/`.hdr`/`.obj` binaries yet (`fetch-assets.mjs` required).
7. **Legacy `build.ps1` Aspect-Ratio Bug:** `scripts/build.ps1` passes `--profile=STANDARD` (`1920x1080`) into legacy `capture.mjs`, squashing 9:16 `1080x1920` review sheets.
8. **QA False-Pass Blind Spots (`VisualInspector`, `ContinuityValidator`, `AssetValidator`):** QA validates 2D pixel brightness/contrast on 3–6 sparse frames without checking mesh interpenetration, floating props, unplayed actions, subject occlusion, or missing UVs (`meshesWithoutUvs` never fails validation).
