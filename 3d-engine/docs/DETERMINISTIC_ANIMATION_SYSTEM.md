# DETERMINISTIC_ANIMATION_SYSTEM.md

## Core Requirement

Any frame `f` evaluated out of order (`[170, 10, 140] -> 90` vs `[0, 30, 60] -> 90`) or rendered across separate Remotion workers must produce identical scene transforms, materials, particles, physics states, lighting, camera projection, and pixel buffers.

## Enforced Engineering Guarantees

1. **Zero Wall-Clock / Unseeded State (`src/core/DeterministicRuntime.ts`)**
   - Uses `SeededRng`, `hashString`, `hashFloat`, `noise2D/3D`, and `fbm2D/3D` instead of `Math.random()` or `Date.now()`.
2. **Exact Rest-Pose Reset Before Every Mix (`CharacterAnimator.ts`)**
   - `char.rig.resetToRest()` restores skeleton bind-pose position/quaternion/scale prior to `char.mixer.setTime(evalTime)` + procedural FK/IK overlays, eliminating cumulative drift across arbitrary seeks.
3. **Analytical Locomotion Curves (`BodyAnimationController.ts`)**
   - Position, velocity, and arc-length distance are closed-form functions of `timeSec` (`t = frame / fps`), not incremental `pos += vel * dt` accumulators.
4. **Pre-Baked Physics Cache (`PhysicsEngine.ts` & `SimulationCache.ts`)**
   - `world.physics.bakeSimulation(durationSec)` steps Rapier3D sequentially at fixed timesteps once during setup and caches per-tick snapshots so runtime `evaluateAtFrame(f)` performs pure deterministic O(1) lookup.
5. **Deterministic Environments & Camera Splines**
   - `AtmosphereEngine`, `WeatherController`, `BackgroundCharacterManager`, and `AmbientMotionController` compute rain drops, steam wisps, flicker curves, and distant traffic strictly as `f(timeSec)`.
   - `CameraPath` splits at `authorizedCutTimes` into independent spline segments evaluated purely by `(timeSec)`.
6. **Remotion & Chrome Verification**
   - Verified byte-identical RGBA SHA-256 across scrambled frame seeks in Chrome (`run-acceptance-tests.mjs` Test 7: `sha256=d859e80b92e0e566...`, `match=true`) and dual Remotion CLI renders (`npx remotion still ... --frame=45`: `sha256=7a57b5b483952b48`, `match=true`).
