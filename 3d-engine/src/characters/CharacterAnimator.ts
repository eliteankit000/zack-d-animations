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
  pose?: CharacterPoseInput;
  expression?: FacialExpressionState;
  lookAtWorld?: [number, number, number];
  groundY?: number;
  xray?: boolean;
}

export class CharacterAnimator {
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
