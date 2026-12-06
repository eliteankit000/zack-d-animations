# CINEMATIC_CAMERA_SYSTEM.md

## Motivation

Replaces aimless spline orbiting and mid-cut interpolation glitches with motivated film direction governed by focal length physics, shot framing rules, and target tracking.

## Components (`src/camera/`)

1. **`LensProfileManager` (`src/camera/LensProfileManager.ts`)**
   - Defines standard cinema prime profiles (`18mm`, `24mm`, `35mm`, `50mm`, `85mm`, `135mm`) in `LENS_PROFILES`.
   - Exposes `focalLengthToVerticalFov` (36x24mm full-frame vertical FOV calculation) and aperture/DOF guidance for `FocusController`.

2. **`CameraShotLibrary` (`src/camera/CameraShotLibrary.ts`)**
   - Provides 32 categorized shot templates (`CAMERA_SHOT_LIBRARY`) spanning:
     - Establishing (`establishing`, `wide-master`, `crane-reveal`)
     - Character coverage (`medium-wide`, `medium`, `medium-close-up`, `close-up`, `extreme-close-up`, `two-shot`, `over-the-shoulder`, `reaction`)
     - Kinetic / tracking (`tracking`, `dolly-in`, `pull-out`, `low-angle`, `high-angle`, `dutch-angle`, `whip-pan`, `insert`, etc.).

3. **`CinematicCameraDirector` (`src/camera/CinematicCameraDirector.ts`), `CameraRig`, `CameraTargetTracker`, `CameraPathController`, `CameraTransitionController`**
   - Compute rule-of-thirds / headroom look-at targets dynamically around actor head/chest anchors (`resolveSubjectTransformAt`).
   - Blend focus distance and aperture across waypoints via `FocusController` (`FocusController.getKeyframes()`), preserving waypoint apertures even when explicit manual DOF keyframes are omitted (`CameraDirector.ts`).
   - Support stationary locked-off tripod shots, smooth steadicam dollies, shoulder/handheld organic breathing micro-motion, and motivated editorial cuts (`authorizedCutTimes`).
