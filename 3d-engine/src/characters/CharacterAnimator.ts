/**
 * CharacterAnimator.ts
 * Deterministic universal character animation evaluator supporting:
 * - Natural weight-shifted walking/running (no foot sliding)
 * - Breathing & balance idle shifts
 * - Two-arm IK reaching, grabbing, holding, and character-to-character handoff
 * - Head/eye gaze tracking & lip-synced emotional dialogue
 */

import * as THREE from 'three';
import { clamp, cubicInOut, lerp } from '../core/DeterministicRuntime.js';
import type { RiggedCharacterInstance } from './CharacterDesigner.js';
import type { CharacterPoseInput } from './CharacterRig.js';
import type { FacialExpressionState } from './FacialAnimation.js';

export interface LocomotionClip {
  type: 'idle' | 'walk' | 'run' | 'sit';
  speedMps?: number;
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
  clipName?: string;
  clipSpeed?: number;
  blendClipName?: string;
  blendWeight?: number;
  blendSpeed?: number;
  pose?: CharacterPoseInput;
  expression?: FacialExpressionState;
  lookAtWorld?: [number, number, number];
  groundY?: number;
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

    // Position & heading evaluation
    if (spec.position) {
      char.group.position.set(spec.position[0], spec.position[1], spec.position[2]);
    }
    if (spec.yaw != null) {
      char.group.rotation.y = spec.yaw;
    }

    const loco = spec.locomotion ?? { type: 'idle' };
    if (loco.type === 'walk' || loco.type === 'run') {
      const start = loco.startTime ?? 0;
      const end = Math.max(start + 0.01, loco.endTime ?? start + 4);
      const u = clamp((timeSec - start) / (end - start), 0, 1);
      const eased = cubicInOut(u);
      if (loco.startPos && loco.endPos) {
        const px = lerp(loco.startPos[0], loco.endPos[0], eased);
        const py = lerp(loco.startPos[1], loco.endPos[1], eased);
        const pz = lerp(loco.startPos[2], loco.endPos[2], eased);
        char.group.position.set(px, py, pz);
        const dx = loco.endPos[0] - loco.startPos[0];
        const dz = loco.endPos[2] - loco.startPos[2];
        if (Math.hypot(dx, dz) > 1e-4 && spec.yaw == null) {
          char.group.rotation.y = Math.atan2(dx, dz);
        }
      }
    }

    // Deterministic GLB AnimationMixer clip playback (with optional smooth dual-clip crossfade)
    if (char.mixer && char.actions && char.actions.size > 0) {
      const wanted = spec.clipName ?? (loco.type === 'run' ? 'run' : loco.type === 'walk' ? 'walk' : 'idle');
      let chosen = CharacterAnimator.resolveAction(char.actions, wanted);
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
      const blendAct = spec.blendClipName && blendW > 0.001
        ? CharacterAnimator.resolveAction(char.actions, spec.blendClipName)
        : undefined;

      for (const act of char.actions.values()) {
        act.stop();
        act.setEffectiveWeight(0);
      }

      if (chosen && blendAct && blendAct !== chosen && blendW > 0.001) {
        const durA = Math.max(0.05, chosen.getClip().duration);
        const spdA = spec.clipSpeed ?? (loco.type === 'walk' ? 1.0 : loco.type === 'run' ? 1.15 : 0.85);
        const evalA = ((timeSec * spdA) % durA + durA) % durA;

        const durB = Math.max(0.05, blendAct.getClip().duration);
        const spdB = spec.blendSpeed ?? 0.9;
        const evalB = ((timeSec * spdB) % durB + durB) % durB;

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
        const clipDur = Math.max(0.05, chosen.getClip().duration);
        const speed = spec.clipSpeed ?? (loco.type === 'walk' ? 1.0 : loco.type === 'run' ? 1.15 : 0.85);
        const evalTime = ((timeSec * speed) % clipDur + clipDur) % clipDur;
        chosen.reset();
        chosen.setEffectiveWeight(1);
        chosen.play();
        char.mixer.setTime(evalTime);
      }

      // Optional IK arm reach / head look-at layered over the skinned GLB pose
      if (spec.lookAtWorld && char.rig.skeleton.head) {
        char.group.updateMatrixWorld(true);
        const headWorld = char.rig.getSocketWorldPosition('head', new THREE.Vector3());
        const target = new THREE.Vector3(...spec.lookAtWorld);
        const dirWorld = target.sub(headWorld);
        if (dirWorld.lengthSq() > 1e-4) {
          const localDir = dirWorld.normalize().applyQuaternion(char.group.quaternion.clone().invert());
          const yaw = clamp(Math.atan2(localDir.x, localDir.z), -0.45, 0.45);
          const pitch = clamp(-Math.asin(clamp(localDir.y, -0.6, 0.6)), -0.3, 0.3);
          char.rig.skeleton.head.rotation.y += yaw * 0.45;
          char.rig.skeleton.head.rotation.x += pitch * 0.45;
        }
      }
      if (pose.ikTargetR && char.rig.skeleton.armR) {
        char.rig.solveTwoBoneIK(char.rig.skeleton.armR, pose.ikTargetR, pose.ikPoleR);
      }
      if (pose.ikTargetL && char.rig.skeleton.armL) {
        char.rig.solveTwoBoneIK(char.rig.skeleton.armL, pose.ikTargetL, pose.ikPoleL);
      }

      if (spec.groundY != null) {
        char.rig.clampFeetToGround(spec.groundY);
      }
      if (spec.xray != null) {
        char.setXray(spec.xray, spec.xrayColor);
      }
      const expr: FacialExpressionState = {
        emotions: { [bp.personalityProfile.defaultExpression]: 1.0 },
        ...(spec.expression ?? {}),
      };
      char.setExpression(expr, timeSec);
      return;
    }

    if (loco.type === 'walk' || loco.type === 'run') {
      const start = loco.startTime ?? 0;
      const end = Math.max(start + 0.01, loco.endTime ?? start + 4);
      const u = clamp((timeSec - start) / (end - start), 0, 1);
      const eased = cubicInOut(u);
      // Compute stride phase proportional to actual distance traveled to eliminate foot sliding
      const dist =
        loco.startPos && loco.endPos
          ? Math.hypot(loco.endPos[0] - loco.startPos[0], loco.endPos[2] - loco.startPos[2]) * eased
          : (loco.speedMps ?? 1.25) * timeSec;
      const strideLen = Math.max(0.25, mv.gaitStrideM);
      const phase = (dist / strideLen) * Math.PI * 2;
      const movingWeight = loco.startPos && loco.endPos ? Math.sin(Math.PI * clamp(u, 0, 1)) : 1.0;
      const swingAmp = (loco.type === 'run' ? 0.65 : 0.42) * (1 - 0.35 * mv.stiffness) * Math.max(0.2, movingWeight);
      const s = Math.sin(phase);
      const c = Math.cos(phase);

      pose.hipsOffset = [
        mv.weightShiftAmp * c * movingWeight,
        Math.abs(s) * 0.025 * movingWeight - 0.015 * movingWeight,
        0,
      ];
      pose.hipsRotation = [0.02 * movingWeight, s * 0.08 * movingWeight, c * 0.03 * movingWeight];
      pose.spineRotation = [0.04 * movingWeight, -s * 0.07 * movingWeight, 0];
      pose.hipL = [-s * swingAmp, 0, 0.02];
      pose.hipR = [s * swingAmp, 0, -0.02];
      pose.kneeBendL = Math.max(0, Math.sin(phase + 0.7)) * (loco.type === 'run' ? 1.05 : 0.68) * movingWeight + 0.06;
      pose.kneeBendR = Math.max(0, -Math.sin(phase + 0.7)) * (loco.type === 'run' ? 1.05 : 0.68) * movingWeight + 0.06;
      if (!pose.ikTargetL) {
        pose.shoulderL = [s * swingAmp * mv.armSwingAmp * 1.6, 0, -0.06];
        pose.elbowBendL = 0.25 + Math.max(0, s) * 0.25;
      }
      if (!pose.ikTargetR) {
        pose.shoulderR = [-s * swingAmp * mv.armSwingAmp * 1.6, 0, 0.06];
        pose.elbowBendR = 0.25 + Math.max(0, -s) * 0.25;
      }
    } else if (loco.type === 'sit') {
      pose.hipsOffset = [0, -0.36, 0];
      pose.hipL = [-1.45, 0, 0.05];
      pose.hipR = [-1.45, 0, -0.05];
      pose.kneeBendL = 1.45;
      pose.kneeBendR = 1.45;
      pose.spineRotation = [-0.06, 0, 0];
    } else {
      // Natural breathing, weight shift & subtle chest rise
      const breath = Math.sin(timeSec * 1.7);
      const sway = Math.sin(timeSec * 0.65);
      pose.hipsOffset = [sway * 0.012, 0, 0];
      pose.spineRotation = [breath * 0.014, 0, -sway * 0.01];
      pose.chestRotation = [breath * 0.016, 0, 0];
      if (!pose.shoulderL && !pose.ikTargetL) {
        pose.shoulderL = [0, 0, -0.06 - breath * 0.012];
        pose.elbowBendL = 0.14;
      }
      if (!pose.shoulderR && !pose.ikTargetR) {
        pose.shoulderR = [0, 0, 0.06 + breath * 0.012];
        pose.elbowBendR = 0.14;
      }
    }

    // Head look-at steering (smoothly turns head toward world target)
    if (spec.lookAtWorld) {
      char.group.updateMatrixWorld(true);
      const headWorld = char.rig.getSocketWorldPosition('head', new THREE.Vector3());
      const target = new THREE.Vector3(...spec.lookAtWorld);
      const dirWorld = target.sub(headWorld);
      if (dirWorld.lengthSq() > 1e-4) {
        const localDir = dirWorld.normalize().applyQuaternion(char.group.quaternion.clone().invert());
        const yaw = clamp(Math.atan2(localDir.x, localDir.z), -0.65, 0.65);
        const pitch = clamp(-Math.asin(clamp(localDir.y, -0.8, 0.8)), -0.45, 0.45);
        const prev = pose.headRotation ?? [0, 0, 0];
        pose.headRotation = [prev[0] + pitch * 0.75, prev[1] + yaw * 0.75, prev[2]];
      }
    }

    char.rig.applyPose(pose);
    if (loco.type !== 'sit') {
      char.rig.clampFeetToGround(spec.groundY ?? 0);
    }

    if (spec.xray != null) {
      char.setXray(spec.xray);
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
