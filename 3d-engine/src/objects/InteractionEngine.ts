/**
 * InteractionEngine.ts
 * Deterministic physical & spatial interaction engine:
 * - Surface grounding (prevents floating or interpenetration)
 * - Character grab / hold / release / character-to-character handoff
 * - Articulated sub-part actuation (opening doors, turning gears, sliding)
 */

import * as THREE from 'three';
import { clamp, cubicInOut } from '../core/DeterministicRuntime.js';
import type { RiggedCharacterInstance } from '../characters/CharacterDesigner.js';
import type { ObjectInstance } from './ObjectDesigner.js';

export interface HandoffSpec {
  giver: RiggedCharacterInstance;
  receiver: RiggedCharacterInstance;
  object: ObjectInstance;
  timeSec: number;
  startTime: number;
  handoffTime: number;
  endTime: number;
  restWorldPos?: [number, number, number];
}

export class InteractionEngine {
  /** Snap an object's bottom bounding box cleanly onto surfaceY without floating or sinking. */
  public static placeOnSurface(obj: ObjectInstance, surfaceY = 0): void {
    obj.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj.group);
    if (Number.isFinite(box.min.y)) {
      obj.group.position.y += surfaceY - box.min.y;
      obj.group.updateMatrixWorld(true);
    }
  }

  /** Restore an object's X/Z/rotation to its blueprint resting transform and place flush on surfaceY. */
  public static restoreToRestSurface(obj: ObjectInstance, surfaceY?: number): void {
    const tr = obj.blueprint.initialTransform;
    obj.group.position.set(...tr.position);
    obj.group.rotation.set(...tr.rotationEuler);
    obj.group.scale.set(...tr.scale);
    this.placeOnSurface(obj, surfaceY ?? tr.position[1]);
  }

  /** Have a character reach for and hold an object in their left or right hand via IK + socket attachment. */
  public static holdInHand(
    char: RiggedCharacterInstance,
    obj: ObjectInstance,
    side: 'L' | 'R',
    blend = 1.0,
    targetWorldWhenFree?: THREE.Vector3 | [number, number, number]
  ): void {
    const socketName = side === 'L' ? 'handL' : 'handR';
    const socketPos = char.rig.getSocketWorldPosition(socketName, new THREE.Vector3());
    const freeVec = Array.isArray(targetWorldWhenFree)
      ? new THREE.Vector3(...targetWorldWhenFree)
      : targetWorldWhenFree;
    const desired = freeVec ? freeVec.clone().lerp(socketPos, clamp(blend)) : socketPos;

    if (side === 'R' && char.rig.skeleton.armR && char.blueprint.riggingConfig.ikLimbs.includes('armR')) {
      char.rig.solveTwoBoneIK(char.rig.skeleton.armR, desired);
      char.rig.curlFingers('R', 0.78 * clamp(blend));
    } else if (side === 'L' && char.rig.skeleton.armL && char.blueprint.riggingConfig.ikLimbs.includes('armL')) {
      char.rig.solveTwoBoneIK(char.rig.skeleton.armL, desired);
      char.rig.curlFingers('L', 0.78 * clamp(blend));
    }

    const finalHandPos = char.rig.getSocketWorldPosition(socketName, new THREE.Vector3());
    const handQuat = new THREE.Quaternion();
    const socketObj = char.rig.skeleton.sockets.get(socketName);
    if (socketObj) {
      socketObj.updateWorldMatrix(true, false);
      socketObj.getWorldQuaternion(handQuat);
    }
    const gripWorldOffset = obj.gripPointLocal.clone().applyQuaternion(handQuat);
    obj.group.quaternion.copy(handQuat);
    obj.group.position.copy(finalHandPos).sub(gripWorldOffset);
    obj.group.updateMatrixWorld(true);
  }

  /**
   * Evaluate deterministic two-character object handoff at timeSec:
   * - [startTime .. handoffTime]: giver holds object and extends right hand toward midpoint.
   * - [handoffTime .. endTime]: receiver reaches with left/right hand, grasps object, and brings it back.
   */
  public static evaluateHandoff(spec: HandoffSpec): { holderId: string; midPoint: THREE.Vector3 } {
    const { giver, receiver, object, timeSec, startTime, handoffTime, endTime } = spec;

    const giverShoulder = giver.rig.getSocketWorldPosition('torso', new THREE.Vector3());
    const receiverShoulder = receiver.rig.getSocketWorldPosition('torso', new THREE.Vector3());
    const midPoint = giverShoulder.clone().lerp(receiverShoulder, 0.5);
    midPoint.y = Math.min(giverShoulder.y, receiverShoulder.y) - 0.12;

    giver.group.updateMatrixWorld(true);
    receiver.group.updateMatrixWorld(true);
    // Compute forward chest-space rest points in each character's own facing frame (never behind back)
    const giverRest = giver.group.localToWorld(new THREE.Vector3(-0.22, 1.0, 0.28));
    const recRest = receiver.group.localToWorld(new THREE.Vector3(0.22, 1.02, 0.28));

    if (timeSec < handoffTime) {
      const reachK = cubicInOut(clamp((timeSec - startTime) / Math.max(0.05, handoffTime - startTime)));
      const target = giverRest.clone().lerp(midPoint, reachK);

      if (giver.rig.skeleton.armR) {
        giver.rig.solveTwoBoneIK(giver.rig.skeleton.armR, target);
        giver.rig.curlFingers('R', 0.85);
      }
      const handPos = giver.rig.getSocketWorldPosition('handR', new THREE.Vector3());
      const giverQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, giver.group.rotation.y, 0));
      const rotatedGrip = object.gripPointLocal.clone().applyQuaternion(giverQuat);
      object.group.position.copy(handPos).sub(rotatedGrip);
      object.group.quaternion.copy(giverQuat);
      object.group.updateMatrixWorld(true);

      const prepK = cubicInOut(clamp((timeSec - (handoffTime - 0.8)) / 0.8));
      if (prepK > 0.01 && receiver.rig.skeleton.armL) {
        receiver.rig.solveTwoBoneIK(
          receiver.rig.skeleton.armL,
          recRest.clone().lerp(midPoint.clone().add(new THREE.Vector3(0.05, -0.02, 0)), prepK)
        );
        receiver.rig.curlFingers('L', 0.25 * prepK);
      }
      return { holderId: giver.id, midPoint };
    }

    const pullK = cubicInOut(clamp((timeSec - handoffTime) / Math.max(0.05, endTime - handoffTime)));
    const target = midPoint.clone().lerp(recRest, pullK);

    if (receiver.rig.skeleton.armL) {
      receiver.rig.solveTwoBoneIK(receiver.rig.skeleton.armL, target);
      receiver.rig.curlFingers('L', 0.85);
    }
    const handPosL = receiver.rig.getSocketWorldPosition('handL', new THREE.Vector3());
    const recQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, receiver.group.rotation.y, 0));
    const rotatedGripL = object.gripPointLocal.clone().applyQuaternion(recQuat);
    object.group.position.copy(handPosL).sub(rotatedGripL);
    object.group.quaternion.copy(recQuat);
    object.group.updateMatrixWorld(true);

    const relaxK = cubicInOut(clamp((timeSec - handoffTime) / 0.7));
    if (relaxK < 0.99 && giver.rig.skeleton.armR) {
      const giverRelax = giver.group.localToWorld(new THREE.Vector3(-0.24, 0.88, 0.14));
      giver.rig.solveTwoBoneIK(giver.rig.skeleton.armR, midPoint.clone().lerp(giverRelax, relaxK));
      giver.rig.curlFingers('R', 0.85 * (1 - relaxK));
    }
    return { holderId: receiver.id, midPoint };
  }
}
