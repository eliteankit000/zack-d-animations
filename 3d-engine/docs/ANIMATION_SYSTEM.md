# Deterministic Animation & Physics Architecture

## Pure Time-Driven Evaluation (`evaluateFrame(frame)`)
Every animation subsystem in `3d-engine` is strictly a pure deterministic function of time `t = timeline.timeAtFrame(frame)`:
- **Zero `Math.random()` / `Date.now()`** in animation, shader noise, particle simulation, or physics.
- **`MotionEngine.ts`:** Combines normalized keyframe evaluators (`TimelineEngine`) and paused GSAP timelines (`tl.time(t).pause()`) while enforcing single-owner channel claims (`claimOwnership`) so two systems never overwrite the same joint or transform.
- **`SecondaryMotion.ts`:** Computes closed-form damped breathing cycles, cloth/hair sway, idle balance shifts, and recoil/follow-through impulses independent of frame evaluation history.

## Rapier3D WASM Physics & Order-Independent Caching (`src/physics/`)
- **`PhysicsEngine.ts`:** Uses `@dimforge/rapier3d-compat` rigid bodies (`dynamic | fixed | kinematic`), colliders (`box | sphere | capsule | cylinder`), and motorized revolute joints.
- **`bakeSimulation(durationSec)`:** Steps the world at exact fixed timestep (`dt = 1/60s`) before rendering starts and records every body pose `[position, quaternion, linvel, angvel]` into `SimulationCache`.
- **`evaluateAt(timeSec)`:** Interpolates (`position.lerp`, `quaternion.slerp`) between bracketed ticks, guaranteeing **100% bit-identical frame output regardless of whether Remotion renders frames linearly (`0 -> N`) or out-of-order across parallel workers (`N -> 0 -> mid`)**.
