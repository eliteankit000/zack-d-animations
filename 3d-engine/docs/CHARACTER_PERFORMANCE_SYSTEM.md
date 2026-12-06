# CHARACTER_PERFORMANCE_SYSTEM.md

## Objective

Upgrades character animation from passive GLB idle playback or rigid robotic limb bends into coordinated, script-driven acting combining locomotion kinematics, posture weights, IK object coupling, facial expressions, eye gaze, and lip-sync.

## Architecture (`src/characters/` & `src/animation/`)

- **`CharacterPerformanceController` (`src/characters/CharacterPerformanceController.ts`):**
  - Translates `StoryEvent[]` timelines into normalized per-actor `ExpressionCue[]` tracks and per-frame performance parameters.
- **`CharacterAnimator` (`src/characters/CharacterAnimator.ts`):**
  - Evaluates each bound character at arbitrary timeline time `t` without stateful accumulation:
    1. Calls `char.rig.resetToRest()` before `char.mixer.setTime(evalTime)` so incremental bone transforms (pose tilts, IK, gaze) never compound across arbitrary frame seeks.
    2. Computes arc-length locomotion progress `arcLengthM` from kinematics curves (`BodyAnimationController`) and drives clip phase via `cycleTime = arcLengthM / strideLengthM` to eliminate foot-sliding across slow walk, walk, jog, run, and sprint.
    3. Applies layered FK spine/chest/head orientation, `lookAtWorld` head turn limits (`±0.55 rad` yaw, `±0.35 rad` pitch), seated world-space leg IK (`legL`/`legR`), arm/hand IK, finger curl presets, ground clamping, and facial expression evaluation (`char.setExpression`).
- **`MotionRetargetingController` (`src/characters/MotionRetargetingController.ts`):**
  - Inspects loaded GLB/RPM skeletons against required humanoid joints (`SkeletonValidationReport`) and attaches retargeted clips cleanly via `attachRetargetedClip` with optional root XZ stripping (`stripRootXZ`) so engine-controlled trajectories own world translation.
- **`SecondaryMotionController` (`src/animation/SecondaryMotionController.ts`) & `SecondaryMotion` (`src/animation/SecondaryMotion.ts`):**
  - Deterministic spring-damper overlays for head follow-through, breathing ribcage cadence, and accessory/clothing sway.
- **`CharacterIdentity` & `CharacterRegistry` (`src/characters/`):**
  - Store persistent height, build, colors, costume assignments, and default emotion across shots.
- **`AnimationDirector` (`src/animation/AnimationDirector.ts`):**
  - Evaluates all character evaluators, then object animation evaluators, then custom post-pose evaluators (such as utensil grip, pursuit shoulder grab, or door handle lock) in strict dependency order every frame.
