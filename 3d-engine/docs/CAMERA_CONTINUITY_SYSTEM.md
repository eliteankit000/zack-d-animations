# CAMERA_CONTINUITY_SYSTEM.md

## Problem Addressed

In earlier versions, passing editorial cut waypoints into a single continuous Catmull-Rom spline caused wild camera whip-pans and wall clipping across cuts, while collision helpers only pushed vertically (`+Y`) and lacked occlusion rays.

## Continuity Upgrades (`src/camera/`)

1. **Cut-Aware Multi-Segment Splines (`CameraPath.ts` & `CameraDirector.ts`)**
   - `CameraPath` accepts `authorizedCutTimes: number[]` and splits waypoints cleanly into disjoint `PathSegment` splines whenever two waypoints straddle an authorized cut timestamp.
   - Sampled evaluation selects the active `PathSegment` without interpolating across cut boundaries (C0/C1/C2 smooth within every shot; deliberate clean switch only on authorized editorial cuts).
   - Stabilizes camera up-vector (`(0, 1, 0)`) and removes mid-path spline velocity pulsing.

2. **Wall Collision & Line-of-Sight Occlusion (`CinematographyEngine.ts`)**
   - `avoidCollisions(...)` pushes intersecting cameras out of the **nearest** obstacle AABB face rather than biasing `+Y`.
   - Performs segment raycast / line-of-sight wall checks between camera origin and `lookAt` target so foreground walls never occlude subjects.

3. **Cinematography Grammar Validator (`CameraContinuityValidator.ts` & `CameraContinuity.ts`)**
   - Enforces C0/C1/C2 intra-shot continuity, flags unintended sudden teleport cuts outside `authorizedCutTimes`, checks **180-degree line-of-action compliance** (verified across multi-character scenes such as `testB_police_arrest` and `testC_emotional_conversation`), checks line-of-sight wall occlusion, and flags monotonous repeated consecutive shot framings.
