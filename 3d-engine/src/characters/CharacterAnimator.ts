/**
 * CharacterAnimator.ts
 * Deterministic universal character animation evaluator supporting:
 * - Natural distance-coupled walking/running/sprinting (zero foot sliding on both GLB & procedural rigs)
 * - Layered GLB AnimationClip playback + IK arm reach + hand orientation + finger grip + head/eye look-at
 * - Context-sensitive speed classes, seated postures, and non-biped limb oscillation
 */

import * as THREE from 'three';
import { clamp, cubicInOut, lerp } from '../core/DeterministicRuntime.js';
import type { MovementSpeedClass } from '../story/ScriptSemanticAnalyzer.js';
import { BodyAnimationController } from './BodyAnimationController.js';
import type { RiggedCharacterInstance } from './CharacterDesigner.js';
import type { CharacterPoseInput } from './CharacterRig.js';
import type { FacialExpressionState } from './FacialAnimation.js';

export interface LocomotionClip {
  type: 'idle' | 'walk' | 'run' | 'sit';
  speedClass?: MovementSpeedClass;
  speedMps?: number;
  strideLengthM?: number;
  headingRad?: number;
  startPos?: [number, number, number];
  endPos?: [number, number, number];
  startTime?: number;
  endTime?: number;
}

export interface CharacterAnimationFrame {
  position?: [number, number, number];
  yaw?: number;
  locomotion?: LocomotionClip;
  actionKind?: string;
  actionPhaseU?: number;
  clipName?: string;
  clipSpeed?: number;
  clipStartTime?: number;
  clipLoop?: boolean;
  blendClipName?: string;
  blendWeight?: number;
  blendSpeed?: number;
  pose?: CharacterPoseInput;
  expression?: FacialExpressionState;
  lookAtWorld?: [number, number, number];
  groundY?: number;
  disableGroundClamp?: boolean;
  xray?: boolean;
  xrayColor?: string;
}

export class CharacterAnimator {
  private static resolveAction(
    actions: Map<string, THREE.AnimationAction>,
    wantedRaw: string
  ): THREE.AnimationAction | undefined {
    const wanted = wantedRaw.toLowerCase();
    const direct = actions.get(wanted);
    if (direct) return direct;
    for (const [name, act] of actions) {
      if (name.includes(wanted)) return act;
    }
    return undefined;
  }

  /** Evaluate a complete deterministic character pose + expression at absolute timeSec. */
  public static evaluate(char: RiggedCharacterInstance, spec: CharacterAnimationFrame, timeSec: number): void {
    const bp = char.blueprint;
    const mv = bp.movementCharacteristics;
    const pose: CharacterPoseInput = { ...(spec.pose ?? {}) };

    if (spec.position) {
      char.group.position.set(spec.position[0], spec.position[1], spec.position[2]);
    }
    if (spec.yaw != null) {
      char.group.rotation.y = spec.yaw;
    }

    const loco = spec.locomotion ?? { type: 'idle' };
    let distanceTraveledM = 0;
    let instantSpeedMps = 0;
    let moveU = 0;

    if (loco.type === 'walk' || loco.type === 'run') {
      const start = loco.startTime ?? 0;
      const end = Math.max(start + 0.01, loco.endTime ?? start + 4);
      if (loco.startPos && loco.endPos) {
        const kin = BodyAnimationController.evaluateCubicMoveKinematics(
          loco.startPos,
          loco.endPos,
          start,
          end,
          timeSec
        );
        char.group.position.set(...kin.position);
        const moveDist = Math.hypot(loco.endPos[0] - loco.startPos[0], loco.endPos[2] - loco.startPos[2]);
        if (moveDist > 1e-4 && spec.yaw == null) {
          char.group.rotation.y = kin.yawRad;
        }
        distanceTraveledM = kin.distanceTraveledM;
        instantSpeedMps = kin.instantSpeedMps;
        moveU = kin.u;
      } else {
        const spd = loco.speedMps ?? (loco.type === 'run' ? 2.8 : 1.25);
        distanceTraveledM = spd * Math.max(0, timeSec - start);
        instantSpeedMps = spd;
        moveU = 0.5;
      }
    }

    const isSeated = loco.type === 'sit' || spec.disableGroundClamp === true;

    // Deterministic GLB AnimationMixer clip playback + layered procedural IK/lookAt/grip overrides
    if (char.mixer && char.actions && char.actions.size > 0) {
      char.rig.resetToRest();
      const speedProfile = BodyAnimationController.getSpeedProfile(
        loco.speedClass ?? (loco.type === 'run' ? 'run' : loco.type === 'walk' ? 'walk' : 'stationary')
      );
      const wanted = spec.clipName ?? speedProfile.preferredClip;
      let chosen = CharacterAnimator.resolveAction(char.actions, wanted);
      if (!chosen && wanted === 'run') {
        chosen = CharacterAnimator.resolveAction(char.actions, 'jog') ?? CharacterAnimator.resolveAction(char.actions, 'walk');
      }
      if (!chosen) {
        for (const [name, act] of char.actions) {
          if (!name.includes('tpose')) {
            chosen = act;
            break;
          }
        }
      }
      if (!chosen) {
        chosen = char.actions.values().next().value;
      }

      const blendW = clamp(spec.blendWeight ?? 0, 0, 1);
      const blendAct =
        spec.blendClipName && blendW > 0.001
          ? CharacterAnimator.resolveAction(char.actions, spec.blendClipName)
          : undefined;

      for (const act of char.actions.values()) {
        act.stop();
        act.setEffectiveWeight(0);
      }

      const clipStartOffset = spec.clipStartTime ?? (loco.startTime ?? 0);
      const localT = Math.max(0, timeSec - clipStartOffset);
      const strideLen = Math.max(0.35, loco.strideLengthM ?? mv.gaitStrideM ?? speedProfile.strideLengthM);

      const computeEvalTime = (act: THREE.AnimationAction, explicitSpeed?: number, isLocomotion = false): number => {
        const dur = Math.max(0.05, act.getClip().duration);
        if (isLocomotion && loco.startPos && loco.endPos) {
          // Couple clip phase strictly to arc-length distance traveled -> prevents start/stop foot sliding
          const cycles = distanceTraveledM / strideLen;
          return ((cycles * dur) % dur + dur) % dur;
        }
        const spd = explicitSpeed ?? (loco.type === 'walk' ? 1.0 : loco.type === 'run' ? 1.15 : 0.85);
        if (spec.clipLoop === false) {
          return clamp(localT * spd, 0, Math.max(0.01, dur - 0.005));
        }
        return ((localT * spd) % dur + dur) % dur;
      };

      if (chosen && blendAct && blendAct !== chosen && blendW > 0.001) {
        const evalA = computeEvalTime(chosen, spec.clipSpeed, loco.type === 'walk' || loco.type === 'run');
        const evalB = computeEvalTime(blendAct, spec.blendSpeed ?? 0.9, false);

        chosen.reset();
        chosen.setEffectiveWeight(1 - blendW);
        chosen.play();
        chosen.time = evalA;

        blendAct.reset();
        blendAct.setEffectiveWeight(blendW);
        blendAct.play();
        blendAct.time = evalB;

        char.mixer.update(0);
      } else if (chosen) {
        const evalTime = computeEvalTime(chosen, spec.clipSpeed, loco.type === 'walk' || loco.type === 'run');
        chosen.reset();
        chosen.setEffectiveWeight(1);
        chosen.play();
        char.mixer.setTime(evalTime);
      }

      // Layer subtle FK spine/chest/head adjustments, look-at, arm IK, hand orientation & finger grip over GLB pose
      const addEuler = (obj: THREE.Object3D | undefined, r?: [number, number, number]) => {
        if (!obj || !r) return;
        obj.rotation.x += r[0];
        obj.rotation.y += r[1];
        obj.rotation.z += r[2];
      };
      addEuler(char.rig.skeleton.hips, pose.hipsRotation);
      addEuler(char.rig.skeleton.spine, pose.spineRotation);
      addEuler(char.rig.skeleton.chest, pose.chestRotation);
      addEuler(char.rig.skeleton.neck, pose.neckRotation);
      addEuler(char.rig.skeleton.head, pose.headRotation);
      if (pose.hipsOffset) {
        char.rig.skeleton.hips.position.x += pose.hipsOffset[0];
        char.rig.skeleton.hips.position.y += pose.hipsOffset[1];
        char.rig.skeleton.hips.position.z += pose.hipsOffset[2];
      }

      // World-space seated leg IK for GLB skeletons (bone-axis & rig-scale independent!)
      if (loco.type === 'sit' && !pose.ikFootL && !pose.ikFootR) {
        if (!pose.hipsOffset) {
          const parScale = new THREE.Vector3();
          char.rig.skeleton.hips.parent?.getWorldScale(parScale);
          const sy = Math.max(1e-3, parScale.y);
          char.rig.skeleton.hips.position.y -= 0.36 / sy;
        }
        char.group.updateMatrixWorld(true);
        const floorY = spec.groundY ?? char.group.position.y;
        const fL = char.group.localToWorld(new THREE.Vector3(0.12, 0.055, 0.36));
        fL.y = floorY + char.rig.restSoleOffsetM;
        const fR = char.group.localToWorld(new THREE.Vector3(-0.12, 0.055, 0.36));
        fR.y = floorY + char.rig.restSoleOffsetM;
        const pL = char.group.localToWorld(new THREE.Vector3(0.13, 0.55, 0.95));
        const pR = char.group.localToWorld(new THREE.Vector3(-0.13, 0.55, 0.95));
        if (char.rig.skeleton.legL) char.rig.solveTwoBoneIK(char.rig.skeleton.legL, fL, pL);
        if (char.rig.skeleton.legR) char.rig.solveTwoBoneIK(char.rig.skeleton.legR, fR, pR);
      }

      if (spec.lookAtWorld && char.rig.skeleton.head) {
        char.group.updateMatrixWorld(true);
        const headWorld = char.rig.getSocketWorldPosition('head', new THREE.Vector3());
        const target = new THREE.Vector3(...spec.lookAtWorld);
        const dirWorld = target.sub(headWorld);
        if (dirWorld.lengthSq() > 1e-4) {
          const localDir = dirWorld.normalize().applyQuaternion(char.group.quaternion.clone().invert());
          const yaw = clamp(Math.atan2(localDir.x, localDir.z), -0.55, 0.55);
          const pitch = clamp(-Math.asin(clamp(localDir.y, -0.7, 0.7)), -0.35, 0.35);
          char.rig.skeleton.head.rotation.y += yaw * 0.52;
          char.rig.skeleton.head.rotation.x += pitch * 0.52;
        }
      }

      char.group.updateMatrixWorld(true);
      if (pose.curlL != null) char.rig.curlFingers('L', pose.curlL);
      if (pose.curlR != null) char.rig.curlFingers('R', pose.curlR);

      if (pose.ikTargetR && char.rig.skeleton.armR) {
        char.rig.solveTwoBoneIK(char.rig.skeleton.armR, pose.ikTargetR, pose.ikPoleR);
        if (pose.handOrientR) char.rig.orientHand(char.rig.skeleton.armR, pose.handOrientR.forward, pose.handOrientR.side);
      }
      if (pose.ikTargetL && char.rig.skeleton.armL) {
        char.rig.solveTwoBoneIK(char.rig.skeleton.armL, pose.ikTargetL, pose.ikPoleL);
        if (pose.handOrientL) char.rig.orientHand(char.rig.skeleton.armL, pose.handOrientL.forward, pose.handOrientL.side);
      }
      if (pose.ikFootL && char.rig.skeleton.legL) {
        char.rig.solveTwoBoneIK(char.rig.skeleton.legL, pose.ikFootL);
      }
      if (pose.ikFootR && char.rig.skeleton.legR) {
        char.rig.solveTwoBoneIK(char.rig.skeleton.legR, pose.ikFootR);
      }

      if (spec.groundY != null && !isSeated) {
        char.rig.clampFeetToGround(spec.groundY);
      }
      if (spec.xray != null) {
        char.setXray(spec.xray, spec.xrayColor);
      }
      const expr: FacialExpressionState = {
        emotions: { [bp.personalityProfile.defaultExpression]: 1.0 },
        ...(spec.expression ?? {}),
      };
      if (spec.lookAtWorld && !expr.eyeTargetWorld) {
        expr.eyeTargetWorld = new THREE.Vector3(...spec.lookAtWorld);
      }
      char.setExpression(expr, timeSec);
      return;
    }

    // Procedural / Hybrid synthesis branch
    const actionKind =
      spec.actionKind ??
      (loco.type === 'run' ? 'run' : loco.type === 'walk' ? 'walk' : loco.type === 'sit' ? 'sit' : 'idle');

    const synthPose = BodyAnimationController.synthesizePose({
      action: actionKind,
      speedClass:
        loco.speedClass ?? (loco.type === 'run' ? 'run' : loco.type === 'walk' ? 'walk' : 'stationary'),
      timeSec,
      phaseU: spec.actionPhaseU ?? moveU,
      distanceTraveledM,
      instantSpeedMps,
      stiffness: mv.stiffness,
    });

    // Merge synthesized pose with explicit caller pose overrides
    const mergedPose: CharacterPoseInput = {
      ...synthPose,
      ...pose,
    };

    // Head look-at steering
    if (spec.lookAtWorld) {
      char.group.updateMatrixWorld(true);
      const headWorld = char.rig.getSocketWorldPosition('head', new THREE.Vector3());
      const target = new THREE.Vector3(...spec.lookAtWorld);
      const dirWorld = target.sub(headWorld);
      if (dirWorld.lengthSq() > 1e-4) {
        const localDir = dirWorld.normalize().applyQuaternion(char.group.quaternion.clone().invert());
        const yaw = clamp(Math.atan2(localDir.x, localDir.z), -0.65, 0.65);
        const pitch = clamp(-Math.asin(clamp(localDir.y, -0.8, 0.8)), -0.45, 0.45);
        const prev = mergedPose.headRotation ?? [0, 0, 0];
        mergedPose.headRotation = [prev[0] + pitch * 0.75, prev[1] + yaw * 0.75, prev[2]];
      }
    }

    char.rig.applyPose(mergedPose);

    // Animate non-biped procedural creatures so legs/wings don't slide frozen
    if (!char.rig.skeleton.legL && !char.rig.skeleton.legR && (loco.type === 'walk' || loco.type === 'run')) {
      const stridePhase = (distanceTraveledM / Math.max(0.25, mv.gaitStrideM)) * Math.PI * 2;
      char.group.position.y += Math.abs(Math.sin(stridePhase)) * 0.025;
      char.rig.skeleton.spine.rotation.z = Math.sin(stridePhase) * 0.06;
    }

    if (!isSeated) {
      char.rig.clampFeetToGround(spec.groundY ?? 0);
    }

    if (spec.xray != null) {
      char.setXray(spec.xray, spec.xrayColor);
    }

    const expr: FacialExpressionState = {
      emotions: { [bp.personalityProfile.defaultExpression]: 1.0 },
      ...(spec.expression ?? {}),
    };
    if (spec.lookAtWorld && !expr.eyeTargetWorld) {
      expr.eyeTargetWorld = new THREE.Vector3(...spec.lookAtWorld);
    }
    char.setExpression(expr, timeSec);
  }
}
