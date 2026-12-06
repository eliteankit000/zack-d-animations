# CINEMATIC_DIRECTION_SYSTEM.md

## Purpose

Defines the end-to-end Blender-free, script-driven 3D film direction pipeline implemented inside `3d-engine/`. The system compiles natural-language story scripts and word/phoneme timings into deterministic per-frame evaluations of character performance, object interaction, physics, environment animation, lighting, spatial audio cues, and cut-aware multi-camera coverage.

## Core Pipeline Hierarchy

```text
Script Text (+ optional lines.json / words.json)
  -> ScriptSemanticAnalyzer          (sentences, phrases, roles, objects, uniforms, environment, mood)
  -> WordTimestampMapper             (natural action span durations aligned to spoken cues)
  -> StoryEventPlanner               (ordered StoryEvent records with dependencies & camera goals)
  -> ActionTimelineCompiler          (TimelineEngine tracks + AudioSyncEngine cues)
  -> WorldEngine.evaluateAtFrame(f)  (deterministic frame -> time t = f / fps evaluation)
       ├── AnimationDirector         (body clips, retargeting, gait, IK, facial performance, lip-sync)
       ├── PhysicsEngine / Cache     (pre-baked deterministic Rapier3D simulation snapshots)
       ├── EnvironmentAnimationCtrl  (background actors, weather/rain, wet reflectance, steam, traffic)
       └── CameraDirector / Rig      (cut-aware spline segments, lens profiles, occlusion avoidance)
  -> RenderManager / TiledRenderer   (WebGLRenderer + ACES Filmic + UnrealBloomPass + FFmpeg / Remotion)
```

## Orchestrated Subsystems

- **Script & Story Layer (`src/story/`):** `ScriptSemanticAnalyzer`, `WordTimestampMapper`, `StoryEventPlanner`, `ActionTimelineCompiler`, `CharacterStateManager`, `SceneStateManager`, `StoryContinuityValidator`.
- **Character Performance Layer (`src/characters/`, `src/animation/`):** `CharacterPerformanceController`, `BodyAnimationController`, `FacialExpressionController`, `FacialAnimationEngine`, `EyeGazeController`, `IKController`, `MotionRetargetingController`, `SecondaryMotionController`, `AnimationDirector`.
- **Object & Physics Interaction Layer (`src/objects/`, `src/actions/`, `src/physics/`):** `PhysicalActionLibrary`, `CharacterInteractionController`, `InteractionEngine`, `PhysicsAnimationBridge`, `CinematicPropsAndWardrobe`.
- **Camera Direction & Continuity (`src/camera/`):** `CinematicCameraDirector`, `CameraShotLibrary` (32 templates), `LensProfileManager` (18–135mm), `CameraPath`, `CameraDirector`, `CameraRig`, `CameraTargetTracker`, `CameraPathController`, `CameraTransitionController`, `CameraContinuityValidator`.
- **Living Environments (`src/environments/`):** `WorldBuilder`, `EnvironmentAnimationController`, `BackgroundCharacterManager`, `WeatherController`, `AmbientMotionController`, `EnvironmentalInteractionController`, `AtmosphereEngine`.
- **Visual & QA Gate (`src/qa/`):** `VisualInspector`, `ContinuityValidator`, `AssetValidator`, `AudioValidator`, `ReportGenerator`.

## Blender-Free Default & Optional Bridges

All asset loading, wardrobe customization, environment generation, lighting, animation evaluation, and video encoding execute without external Blender invocation by default. Legacy `tools/bp3d_merge.py` and `3d-engine/blender/BlenderBridge.ts` remain optional compatibility helpers.
