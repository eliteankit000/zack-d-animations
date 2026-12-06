# CHARACTER_INTERACTION_SYSTEM.md

## Scope

Covers continuous, non-clipping physical contact between characters, handheld props, hinged mechanisms, vehicles, and other characters across `src/objects/` and `src/physics/`.

## Core Modules

1. **`CharacterInteractionController` (`src/objects/CharacterInteractionController.ts`)**
   - **`performUtensilEating(...)`:** Drives multi-phase restaurant dining (`establish-and-look`, `reach-utensil`, `grasp-and-scoop`, `lift-to-mouth`, `bite-and-chew`, `swallow-and-return`). Locates the anatomical finger pinch anchor along `armR.end` child proximal finger bones (`Middle`/`Index`), solves arm reach via `IKController`, and aims fork tines smoothly toward the plate scoop location or diner mouth (`mouthWorld`) without snapping through the table.
   - **`operateHingedDoor(...)`:** Tracks swinging `doorHandle` world transforms continuously along the door hinge arc (`doorPivot` rotation) with configurable `reachBlend` ease-in/out so the actor's hand remains locked onto the handle while opening (`testD_vehicle_interaction`).
   - **`performPursuitCatch(...)`:** Synchronizes arresting officer right/left arm IK reach toward the suspect's shoulder/upper-arm sockets (`shoulderR`/`armR`) during `grab-shoulder-arm` and `arrest-stabilize` (`testB_police_arrest`).

2. **`InteractionEngine` (`src/objects/InteractionEngine.ts`)**
   - Manages multi-actor object ownership handoffs (`HandoffSpec`) with rotated local grip transformation (`gripPointLocal.clone().applyQuaternion(handQuat)`), fixing legacy world-axis offset drift on turned characters.

3. **`PhysicsAnimationBridge` (`src/physics/PhysicsAnimationBridge.ts`) & `PhysicsEngine` (`src/physics/PhysicsEngine.ts`)**
   - `registerEnvironmentObstacles(...)` and `registerObjectsAsObstacles(...)` convert architectural walls/furniture bounds into Rapier3D static colliders prior to deterministic `bakeSimulation(durationSec)` runs.
   - `ObjectDesigner.ts` records `glbScene.userData.baseScale` in the correct order before applying runtime animations so scaled GLB props stay accurately anchored to supports.
