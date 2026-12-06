/**
 * EyeGazeController.ts
 * Deterministic eye gaze, head-lead eye-follow coordination, blink suppression on saccades,
 * and mutual character eye contact resolution.
 */

import * as THREE from 'three';
import { clamp } from '../core/DeterministicRuntime.js';
import type { RiggedCharacterInstance } from './CharacterDesigner.js';
import type { FacialExpressionState } from './FacialAnimation.js';

export interface GazeTargetSpec {
  targetWorld?: THREE.Vector3;
  lookAngles?: [number, number];
  headFollowWeight?: number; // 0..1 how much head shares the turn
  microSaccadeStrength?: number;
}

export class EyeGazeController {
  public static computeGazeExpressionFields(
    char: RiggedCharacterInstance,
    spec: GazeTargetSpec
  ): Pick<FacialExpressionState, 'eyeTargetWorld' | 'lookAngles' | 'microMovementStrength'> & {
    headDeltaEuler?: [number, number, number];
  } {
    const microMovementStrength = spec.microSaccadeStrength ?? 0.42;
    if (!spec.targetWorld) {
      return {
        lookAngles: spec.lookAngles,
        microMovementStrength,
      };
    }

    char.group.updateMatrixWorld(true);
    const headPos = char.rig.getSocketWorldPosition('head', new THREE.Vector3());
    const toTarget = spec.targetWorld.clone().sub(headPos);
    let headDeltaEuler: [number, number, number] | undefined;

    if (toTarget.lengthSq() > 1e-5) {
      const charQuatInv = char.group.quaternion.clone().invert();
      const localDir = toTarget.normalize().applyQuaternion(charQuatInv);
      const yaw = clamp(Math.atan2(localDir.x, localDir.z), -0.75, 0.75);
      const pitch = clamp(-Math.asin(clamp(localDir.y, -0.85, 0.85)), -0.45, 0.45);
      const w = clamp(spec.headFollowWeight ?? 0.55, 0, 1);
      headDeltaEuler = [pitch * w, yaw * w, 0];
    }

    return {
      eyeTargetWorld: spec.targetWorld.clone(),
      microMovementStrength,
      headDeltaEuler,
    };
  }
}
