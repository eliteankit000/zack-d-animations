/**
 * IKController.ts
 * High-precision limb IK solver wrapper with character-local pole transformation,
 * soft reach envelope clamping (preventing hyperextension snapping), and grip presets.
 */

import * as THREE from 'three';
import { clamp } from '../core/DeterministicRuntime.js';
import type { RiggedCharacterInstance } from './CharacterDesigner.js';
import type { LimbIKChain } from './CharacterRig.js';

export type GripPreset =
  | 'open-palm'
  | 'fork-pinch'
  | 'cup-wrap'
  | 'handle-grasp'
  | 'grab-arm'
  | 'steering-wheel'
  | 'fist';

const GRIP_CURL: Record<GripPreset, number> = {
  'open-palm': 0.08,
  'fork-pinch': 0.76,
  'cup-wrap': 0.78,
  'handle-grasp': 0.85,
  'grab-arm': 0.88,
  'steering-wheel': 0.82,
  fist: 0.96,
};

export class IKController {
  public static solveArmReach(
    char: RiggedCharacterInstance,
    side: 'L' | 'R',
    targetWorld: THREE.Vector3,
    options?: {
      grip?: GripPreset;
      handOrient?: { forward: THREE.Vector3; side: THREE.Vector3 };
      poleWorld?: THREE.Vector3;
      maxReachRatio?: number;
    }
  ): void {
    const chain: LimbIKChain | undefined = side === 'L' ? char.rig.skeleton.armL : char.rig.skeleton.armR;
    if (!chain) return;

    // Soft-clamp target within comfortable anatomical arm reach so joints never hyperextend
    chain.upper.updateWorldMatrix(true, false);
    const shoulder = chain.upper.getWorldPosition(new THREE.Vector3());
    const elbow = chain.lower.getWorldPosition(new THREE.Vector3());
    const wrist = chain.end.getWorldPosition(new THREE.Vector3());
    const armLen = Math.max(0.25, shoulder.distanceTo(elbow) + elbow.distanceTo(wrist));
    const maxR = armLen * clamp(options?.maxReachRatio ?? 0.95, 0.5, 0.99);

    const toTarget = targetWorld.clone().sub(shoulder);
    const dist = toTarget.length();
    const clampedTarget =
      dist > maxR ? shoulder.clone().addScaledVector(toTarget.normalize(), maxR) : targetWorld.clone();

    char.rig.solveTwoBoneIK(chain, clampedTarget, options?.poleWorld);
    if (options?.handOrient) {
      char.rig.orientHand(chain, options.handOrient.forward, options.handOrient.side);
    }
    if (options?.grip) {
      const amount = GRIP_CURL[options.grip];
      char.rig.curlFingers(side, amount);
      const prefix = side === 'L' ? 'LeftHand' : 'RightHand';
      const bones = char.rig.skeleton.bonesByName;
      if (bones) {
        // Anatomical thumb opposition & intermediate/distal phalanx flexion for close-up hand realism
        const isPinch = options.grip === 'fork-pinch' || options.grip === 'cup-wrap';
        const thumb2 = bones.get(`${prefix}Thumb2`);
        const thumb3 = bones.get(`${prefix}Thumb3`);
        if (thumb2) thumb2.rotation.z += side === 'R' ? 0.35 * amount : -0.35 * amount;
        if (thumb3) thumb3.rotation.z += side === 'R' ? 0.28 * amount : -0.28 * amount;

        for (const digit of ['Index', 'Middle', 'Ring', 'Pinky']) {
          const b2 = bones.get(`${prefix}${digit}2`);
          const b3 = bones.get(`${prefix}${digit}3`);
          const digitCurl = isPinch && (digit === 'Ring' || digit === 'Pinky') ? amount * 1.15 : amount * 0.85;
          if (b2) b2.rotation.z += (side === 'R' ? -1 : 1) * 0.65 * digitCurl;
          if (b3) b3.rotation.z += (side === 'R' ? -1 : 1) * 0.45 * digitCurl;
        }
      }
    }
  }

  public static solveFootPlant(
    char: RiggedCharacterInstance,
    side: 'L' | 'R',
    footTargetWorld: THREE.Vector3
  ): void {
    const chain = side === 'L' ? char.rig.skeleton.legL : char.rig.skeleton.legR;
    if (!chain) return;
    char.rig.solveTwoBoneIK(chain, footTargetWorld);
  }
}
