# CONTINUOUS WORLD STANDARD

**Modules:** `src/camera/CameraDirector.ts`, `src/camera/CameraPath.ts`, `src/camera/CameraContinuity.ts`, `src/camera/FocusController.ts`, `src/camera/CinematographyEngine.ts`, `src/environments/WorldBuilder.ts`  
**Audit Reference:** `ENVIRONMENT_SYSTEM_AUDIT.md`, `RENDERING_PIPELINE_AUDIT.md`

## 1. Persistent Single-Take World Architecture

Every production uses one spatially continuous 3D world (`WorldEngine`) where connected rooms, corridors, gardens, or anatomical cavities share a single coordinate frame (`EnvironmentRegistry` + `connectEnvironmentZones(...)`). Unintended hard camera cuts, scene swaps, or coordinate resets are rejected by `CameraContinuity` and `ContinuityValidator`.

## 2. Continuous Spline Camera & Focus Control

- **Camera Waypoints (`CameraPath`):** Smooth Catmull-Rom / cubic Hermite interpolation across `position`, `lookAt`, and `focalLengthMm` (lens FOV) ensuring $C^1$-smooth velocity continuity unless an explicit timestamp sits in `authorizedCutTimes`.
- **Collision & Terrain Clearance:** `CinematographyEngine.avoidCollisions(...)` pushes the camera cleanly clear of walls, furniture colliders, and `terrainHeightAt(x, z) + 0.22 m` ground clearance so lenses never clip through geometry or floor planes.
- **Subject-Aware Rack Focus (`FocusController`):** Smoothly tracks named targets (`world.evaluateAt(t)` -> `focusDistanceM`, `aperture`, `maxBlur`) when single-pass Bokeh/DOF is active.

## 3. Continuity Validation Gate (`ContinuityValidator`)

Before approval, `ContinuityValidator.validateWorld(world)` samples camera trajectories at dense intervals (`<= 1/15 s`), auditing max per-step camera displacement (`maxPositionStepM`), angular jump (`maxAngularStepDeg`), and unauthorized discontinuities across all characters and props.
