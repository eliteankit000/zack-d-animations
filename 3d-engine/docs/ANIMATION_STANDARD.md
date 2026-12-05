# ANIMATION STANDARD

**Modules:** `src/animation/AnimationDirector.ts`, `src/characters/CharacterAnimator.ts`, `src/animation/MotionEngine.ts`, `src/animation/ContinuityEngine.ts`, `src/animation/SecondaryMotion.ts`, `src/physics/PhysicsEngine.ts`  
**Audit Reference:** `CHARACTER_SYSTEM_AUDIT.md`, `RENDERING_PIPELINE_AUDIT.md`

## 1. Strict Deterministic Frame Evaluation

All animation in `@zackd/universal-3d-engine` is evaluated purely from absolute timeline time `t` (`WorldEngine.evaluateAt(timeSec)`), never from frame-delta `dt` accumulation. Skipping forward, scrubbing backward, or jumping out of order across frames (`[0, 170, 10, 90]`) yields bit-identical transforms and pixel buffers.

## 2. Skinned GLB Clip Evaluation (`CharacterAnimator`)

- Loaded GLB characters with embedded animation clips (`Soldier.glb` `Idle`/`Walk`/`Run`, `Michelle.glb` `SambaDance`, `Xbot.glb` `idle`/`walk`/`run`/`agree`, `Fox.glb` `Survey`/`Walk`/`Run`) advance deterministically via `AnimationMixer.setTime(clipLocalTime)` with weight-blended `AnimationAction` tracks.
- Root-bone translation and directional stride alignment (`atan2(dx, dz)`) stay synchronized with world trajectory curves (`LocomotionPath`), eliminating foot moonwalking and backward sliding.

## 3. Articulated Objects, Secondary Motion & Rapier Physics

- **Handoffs & Prop Restoration:** `InteractionEngine.restoreToRestSurface(obj, surfaceY)` restores prop transform before re-applying handoff IK (`holdInHand` / `handoff`) so out-of-order scrubbing remains exact.
- **Secondary Motion:** Organic sway, breathing ribs, pendulum swing, and cloth/foliage micro-oscillation run continuously with smooth acceleration/deceleration easing.
- **Fixed-Step Rapier Physics (`PhysicsEngine` + `SimulationCache`):** Bakes deterministic `1/60s` rigid-body trajectories up front and samples cached transforms by exact `timeSec` during render.
- **Word-Level Lip Sync:** `TimelineEngine.lipSyncAt(timeSec)` maps `faster-whisper` word/viseme timings directly onto jaw/mouth targets.
