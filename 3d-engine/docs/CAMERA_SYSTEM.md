# Continuous Camera & Cinematography System

## Default No-Cut Production Policy
By default (`StyleBible.allowEditorialCuts = false`), productions operate inside a **single continuous spatial shot** gliding effortlessly from room exteriors, through architectural doorways (`EnvironmentZoneConnection`), around articulated subjects, or diving continuously down into macro/anatomical scale without jarring cuts.

## Trajectory & C0/C1/C2 Continuity (`CameraPath.ts`)
- **Centripetal Catmull-Rom Splines (`tension = 0.5`):** Interpolates both camera `position` and `lookAt` independently without overshoot or cusps around tight corners.
- **Temporal Ease Shaping:** Blends linear progress with `smootherstep` C2 velocity shaping (`easeSmoothness` parameter per segment) so dolly moves accelerate and decelerate like real cinema cranes/dollies.
- **Optical 35mm Lens Model:** Maps physical 35mm focal lengths (`24mm`, `35mm`, `50mm`, `85mm`) to exact vertical FOV (`focalLengthToVerticalFov`), automatically adapting between `16:9` widescreen and `9:16` vertical sensors.

## Framing, Focus & Obstacle Avoidance (`CinematographyEngine.ts`, `FocusController.ts`)
- **`avoidCollisions`:** Tests camera path points against physics `CollisionManager` static/dynamic colliders and `EnvironmentRegistry.groundHeightAt(x, z)`, pushing camera eye distance cleanly outside obstacles and keeping minimum terrain clearance (`0.22m`) so cameras never clip through walls, trees, characters, or ground.
- **`FocusController`:** Smooth rack focus interpolating between animated subjects (`subjectId` tracked dynamically per frame) or fixed coordinates (`worldPoint`), feeding real `focusDistanceM`, `aperture`, and `maxBlur` directly into `BokehPass`.
- **`CameraContinuity.analyze`:** Samples the full timeline and rejects unexpected jumps, velocity spikes, angular snaps, or FOV jumps unless explicitly whitelisted at `authorizedCutTimes`.
