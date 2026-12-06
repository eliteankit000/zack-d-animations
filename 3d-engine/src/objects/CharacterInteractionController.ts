/**
 * CharacterInteractionController.ts
 * Deterministic physical spatial coupling between characters, props, furniture, doors,
 * vehicles, and other characters using bone sockets, IK targets, grip poses, and contact timing.
 */

import * as THREE from 'three';
import { clamp, cubicInOut, smootherstep } from '../core/DeterministicRuntime.js';
import type { RiggedCharacterInstance } from '../characters/CharacterDesigner.js';
import { IKController } from '../characters/IKController.js';
import type { ObjectInstance } from './ObjectDesigner.js';

export class CharacterInteractionController {
  /** Align a seated character cleanly onto a chair/seat without floating or seat clipping. */
  public static alignSeatedOnSurface(
    char: RiggedCharacterInstance,
    seatCenterWorld: [number, number, number],
    facingYawRad: number
  ): void {
    char.group.position.set(seatCenterWorld[0], seatCenterWorld[1], seatCenterWorld[2]);
    char.group.rotation.set(0, facingYawRad, 0);
    char.group.updateMatrixWorld(true);
  }

  /**
   * Drive a multi-phase utensil eating interaction:
   * - 'reach-utensil' -> hand moves from lap/table edge toward utensil rest pose
   * - 'grasp-and-scoop' -> fingers grip fork, tip scoops plate center
   * - 'lift-to-mouth' -> hand lifts fork smoothly up to mouth target
   * - 'bite-and-chew' -> hand lowers slightly while jaw chews & cheek puffs
   * - 'swallow-and-return' -> hand sets utensil cleanly back near plate
   */
  public static performUtensilEating(options: {
    char: RiggedCharacterInstance;
    utensil: ObjectInstance;
    plateWorld: THREE.Vector3;
    utensilRestWorld: THREE.Vector3;
    phase: 'establish-and-look' | 'reach-utensil' | 'grasp-and-scoop' | 'lift-to-mouth' | 'bite-and-chew' | 'swallow-and-return';
    u: number;
  }): { mouthWorld: THREE.Vector3; targetWorld: THREE.Vector3 } {
    const { char, utensil, plateWorld, utensilRestWorld, phase, u } = options;
    char.group.updateMatrixWorld(true);
    const headPos = char.rig.getSocketWorldPosition('head', new THREE.Vector3());
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(char.group.quaternion).normalize();
    const mouthWorld = headPos.clone().add(new THREE.Vector3(0, -0.055, 0)).addScaledVector(fwd, 0.115);

    const k = cubicInOut(clamp(u, 0, 1));
    const tableReady = utensilRestWorld.clone().add(new THREE.Vector3(0, 0.02, 0));
    const scoopPoint = plateWorld.clone().add(new THREE.Vector3(0.02, 0.05, 0.02));
    const mouthEntry = mouthWorld.clone().add(new THREE.Vector3(0, -0.02, 0)).addScaledVector(fwd, 0.06);
    const biteHold = plateWorld.clone().lerp(mouthEntry, 0.62);

    let handTarget = tableReady.clone();
    let attached = false;

    if (phase === 'establish-and-look') {
      const restLap = char.group.localToWorld(new THREE.Vector3(-0.22, 0.72, 0.28));
      handTarget = restLap;
      utensil.group.position.copy(utensilRestWorld);
      utensil.group.rotation.set(0, char.group.rotation.y + 0.1, 0);
    } else if (phase === 'reach-utensil') {
      const restLap = char.group.localToWorld(new THREE.Vector3(-0.22, 0.72, 0.28));
      handTarget = restLap.lerp(tableReady, k);
      utensil.group.position.copy(utensilRestWorld);
      utensil.group.rotation.set(0, char.group.rotation.y + 0.1, 0);
      IKController.solveArmReach(char, 'R', handTarget, { grip: k > 0.75 ? 'fork-pinch' : 'open-palm' });
    } else if (phase === 'grasp-and-scoop') {
      handTarget = tableReady.clone().lerp(scoopPoint, k);
      // Slight circular scoop arc
      handTarget.y += Math.sin(k * Math.PI) * 0.04;
      attached = true;
      IKController.solveArmReach(char, 'R', handTarget, { grip: 'fork-pinch' });
    } else if (phase === 'lift-to-mouth') {
      handTarget = scoopPoint.clone().lerp(mouthEntry, k);
      handTarget.y += Math.sin(k * Math.PI) * 0.045;
      attached = true;
      IKController.solveArmReach(char, 'R', handTarget, { grip: 'fork-pinch' });
    } else if (phase === 'bite-and-chew') {
      handTarget = mouthEntry.clone().lerp(biteHold, smootherstep(0, 0.45, k));
      attached = true;
      IKController.solveArmReach(char, 'R', handTarget, { grip: 'fork-pinch' });
    } else {
      handTarget = biteHold.clone().lerp(tableReady, k);
      attached = k < 0.85;
      IKController.solveArmReach(char, 'R', handTarget, { grip: attached ? 'fork-pinch' : 'open-palm' });
    }

    if (attached) {
      const wristPos = char.rig.getSocketWorldPosition('handR', new THREE.Vector3());
      const endHand = char.rig.skeleton.armR?.end;
      const pickJoint = (part: string): THREE.Bone | undefined => {
        let b3: THREE.Bone | undefined;
        let b2: THREE.Bone | undefined;
        let b1: THREE.Bone | undefined;
        endHand?.traverse((o) => {
          if (!(o instanceof THREE.Bone)) return;
          const n = o.name.toLowerCase();
          if (!n.includes(part)) return;
          if (n.includes('3')) b3 = o;
          else if (n.includes('2')) b2 = o;
          else if (n.includes('1')) b1 = o;
        });
        return b3 ?? b2 ?? b1;
      };
      const indexBone = pickJoint('index');
      const thumbBone = pickJoint('thumb');
      const fingerPos = wristPos.clone();
      if (thumbBone && indexBone) {
        thumbBone.updateWorldMatrix(true, false);
        indexBone.updateWorldMatrix(true, false);
        const tPos = thumbBone.getWorldPosition(new THREE.Vector3());
        const iPos = indexBone.getWorldPosition(new THREE.Vector3());
        fingerPos.copy(tPos).lerp(iPos, 0.45);
      } else if (indexBone) {
        indexBone.updateWorldMatrix(true, false);
        fingerPos.lerp(indexBone.getWorldPosition(new THREE.Vector3()), 0.72);
      } else {
        fingerPos.addScaledVector(fwd, 0.055).add(new THREE.Vector3(0, -0.025, 0));
      }

      const scoopAim = plateWorld.clone().add(new THREE.Vector3(0, 0.01, 0));
      const mouthAim = mouthWorld.clone();

      let aimDir = fwd.clone();
      if (phase === 'grasp-and-scoop') {
        const horiz = new THREE.Vector3(scoopAim.x - fingerPos.x, 0, scoopAim.z - fingerPos.z);
        if (horiz.lengthSq() < 1e-4) horiz.copy(fwd);
        else horiz.normalize();
        aimDir = horiz.multiplyScalar(0.86).add(new THREE.Vector3(0, -0.5, 0)).normalize();
      } else if (phase === 'lift-to-mouth') {
        const startDir = fwd.clone().multiplyScalar(0.82).add(new THREE.Vector3(0, -0.45, 0)).normalize();
        const mouthVec = mouthAim.clone().sub(fingerPos);
        if (mouthVec.lengthSq() < 1e-5) mouthVec.copy(fwd);
        else mouthVec.normalize();
        aimDir = startDir.lerp(mouthVec, k).normalize();
      } else if (phase === 'bite-and-chew') {
        aimDir = mouthAim.clone().sub(fingerPos);
        if (aimDir.lengthSq() < 1e-5) aimDir = fwd.clone();
        else aimDir.normalize();
      } else {
        aimDir = fwd.clone().add(new THREE.Vector3(0, -0.25, 0)).normalize();
      }

      const forkQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), aimDir);
      const gripOffset = utensil.gripPointLocal.clone().applyQuaternion(forkQuat);
      utensil.group.quaternion.copy(forkQuat);
      utensil.group.position.copy(fingerPos).sub(gripOffset);
    }
    utensil.group.updateMatrixWorld(true);

    return { mouthWorld, targetWorld: handTarget };
  }

  /** Operate a hinged door so the hand continuously stays locked onto the swinging handle arc. */
  public static operateHingedDoor(options: {
    char: RiggedCharacterInstance;
    handleSocketWorld: THREE.Vector3;
    side: 'L' | 'R';
    reachBlend: number;
  }): void {
    const k = clamp(options.reachBlend, 0, 1);
    if (k <= 0.02) return;
    const handPos = options.char.rig.getSocketWorldPosition(options.side === 'L' ? 'handL' : 'handR', new THREE.Vector3());
    const target = handPos.lerp(options.handleSocketWorld, k);
    IKController.solveArmReach(options.char, options.side, target, {
      grip: k > 0.65 ? 'handle-grasp' : 'open-palm',
    });
  }

  /** Physically couple officer interception/catch with suspect momentum reaction & stabilization. */
  public static performPursuitCatch(options: {
    officer: RiggedCharacterInstance;
    suspect: RiggedCharacterInstance;
    phase: 'grab-shoulder-arm' | 'arrest-stabilize';
    u: number;
  }): THREE.Vector3 {
    const { officer, suspect, phase, u } = options;
    const k = cubicInOut(clamp(u, 0, 1));
    suspect.group.updateMatrixWorld(true);
    officer.group.updateMatrixWorld(true);

    const suspectShoulderR = suspect.rig.getSocketWorldPosition('torso', new THREE.Vector3()).add(
      new THREE.Vector3(0.18, 0.08, -0.04).applyQuaternion(suspect.group.quaternion)
    );
    const suspectArmR = suspect.rig.getSocketWorldPosition('handR', new THREE.Vector3());

    if (phase === 'grab-shoulder-arm') {
      const officerHandRest = officer.rig.getSocketWorldPosition('handR', new THREE.Vector3());
      const reachTarget = officerHandRest.lerp(suspectShoulderR, clamp(k * 1.4, 0, 1));
      IKController.solveArmReach(officer, 'R', reachTarget, { grip: k > 0.45 ? 'grab-arm' : 'open-palm' });

      const officerHandLRest = officer.rig.getSocketWorldPosition('handL', new THREE.Vector3());
      const armReachL = officerHandLRest.lerp(suspectArmR, clamp(k * 1.2, 0, 1));
      IKController.solveArmReach(officer, 'L', armReachL, { grip: k > 0.55 ? 'grab-arm' : 'open-palm' });
    } else {
      // Stabilized hold after contact
      IKController.solveArmReach(officer, 'R', suspectShoulderR, { grip: 'grab-arm' });
      IKController.solveArmReach(officer, 'L', suspectArmR, { grip: 'grab-arm' });
    }

    return suspectShoulderR;
  }
}
