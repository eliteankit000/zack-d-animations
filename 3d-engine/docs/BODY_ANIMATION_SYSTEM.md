# BODY_ANIMATION_SYSTEM.md

## Weight, Locomotion Speed, Posture & IK Balance

Implemented across `BodyAnimationController.ts`, `CharacterRig.ts`, `IKController.ts`, and `CharacterAnimator.ts`.

### 1. Speed-Responsive Gait Profiles (`BodyAnimationController`)

`BodyAnimationController` defines distinct `SpeedKinematicsProfile` parameters (`slow-walk`, `walk`, `fast-walk`, `run`, `sprint`):
- Adjusts stride length, cadence scale, forward torso lean angle, arm swing amplitude, and vertical pelvis bob.
- `evaluateCubicMoveKinematics(startPos, endPos, startTime, endTime, timeSec)` evaluates analytical cubic-hermite / smootherstep ease-in acceleration and deceleration so characters start and stop with physical inertia rather than constant-velocity sliding.
- Foot placement synchronizes clip cycle time directly to integrated world distance (`arcLengthM / strideLengthM`) to avoid foot sliding (`testB_police_arrest`, `testD_vehicle_interaction`, `testE_rainy_night_street`).

### 2. Anatomically Constrained Limb IK (`CharacterRig` & `IKController`)

- **`CharacterRig.solveTwoBoneIK`:** Fixed world-space pole vector orientation bug by transforming `defaultPoleOffset` through the character root bone's world quaternion before solving hinge bend planes (verified in `cinematic.upgrade.test.ts` with 90-degree rotated actors).
- **`IKController.solveArmReach`:** Soft-clamps target distance to `armLen * clamp(maxReachRatio, 0.5, 0.99)` (default `0.95`) prior to solving, preventing straight-arm joint snapping and elbow hyperextension.
- **Grip Presets:** `'open-palm'`, `'fork-pinch'`, `'cup-wrap'`, `'handle-grasp'`, `'grab-arm'`, `'steering-wheel'`, `'fist'` drive distal/proximal finger curl (`curlFingers(side, amount)`).

### 3. Seated Leg IK & Grounding

- Measured `restSoleOffsetM` at rig construction keeps foot bottoms planted directly on `groundY` without sinking through floors or car floorpans.
- Seated pose solver (`CharacterAnimator` `loco.type === 'sit'`) lowers pelvis (`hipsOffset` or scaled bone offset) and solves world-space knee/ankle IK cleanly onto either room floors (`groundY: 0` in `testA_restaurant`) or vehicle cabin floorpans (`groundY: 0.43` in `testD_vehicle_interaction`).
