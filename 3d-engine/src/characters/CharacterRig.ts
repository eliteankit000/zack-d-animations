/**
 * CharacterRig.ts
 * Hierarchical skeletal rig supporting both FK/IK for left & right arms/legs,
 * joint limits, foot-ground contact clamping, attachment sockets, and compatibility
 * with procedural characters as well as MPFB/glTF skeletons.
 */

import * as THREE from 'three';
import { clamp } from '../core/DeterministicRuntime.js';

export interface LimbIKChain {
  upper: THREE.Object3D;
  lower: THREE.Object3D;
  end: THREE.Object3D;
  defaultPoleOffset: THREE.Vector3;
  sideSign: 1 | -1;
}

export interface CharacterSkeleton {
  root: THREE.Group;
  hips: THREE.Object3D;
  spine: THREE.Object3D;
  chest?: THREE.Object3D;
  neck?: THREE.Object3D;
  head: THREE.Object3D;
  armL?: LimbIKChain;
  armR?: LimbIKChain;
  legL?: LimbIKChain;
  legR?: LimbIKChain;
  fingersL: THREE.Object3D[];
  fingersR: THREE.Object3D[];
  sockets: Map<string, THREE.Object3D>;
  bonesByName: Map<string, THREE.Object3D>;
  restRotations: Map<THREE.Object3D, THREE.Euler>;
  restPositions: Map<THREE.Object3D, THREE.Vector3>;
}

export interface CharacterPoseInput {
  hipsOffset?: [number, number, number];
  hipsRotation?: [number, number, number];
  spineRotation?: [number, number, number];
  chestRotation?: [number, number, number];
  neckRotation?: [number, number, number];
  headRotation?: [number, number, number];
  armRelaxDown?: number; // 0..1 (for T-pose glTF models)
  shoulderL?: [number, number, number];
  shoulderR?: [number, number, number];
  elbowBendL?: number;
  elbowBendR?: number;
  hipL?: [number, number, number];
  hipR?: [number, number, number];
  kneeBendL?: number;
  kneeBendR?: number;
  ankleL?: [number, number, number];
  ankleR?: [number, number, number];
  curlL?: number;
  curlR?: number;
  ikTargetR?: THREE.Vector3;
  ikPoleR?: THREE.Vector3;
  ikTargetL?: THREE.Vector3;
  ikPoleL?: THREE.Vector3;
  ikFootL?: THREE.Vector3;
  ikFootR?: THREE.Vector3;
  handOrientR?: { forward: THREE.Vector3; side: THREE.Vector3 };
  handOrientL?: { forward: THREE.Vector3; side: THREE.Vector3 };
}

export class CharacterRig {
  public readonly skeleton: CharacterSkeleton;
  public readonly isTposeGlb: boolean;
  public restSoleOffsetM = 0.055;

  constructor(skeleton: CharacterSkeleton, isTposeGlb = false) {
    this.skeleton = skeleton;
    this.isTposeGlb = isTposeGlb;
    this.captureRestPose();
  }

  public captureRestPose(): void {
    this.skeleton.root.traverse((obj) => {
      this.skeleton.restRotations.set(obj, obj.rotation.clone());
      this.skeleton.restPositions.set(obj, obj.position.clone());
    });
    this.skeleton.root.updateMatrixWorld(true);
    let minAnkle = Infinity;
    for (const leg of [this.skeleton.legL, this.skeleton.legR]) {
      if (!leg) continue;
      const p = leg.end.getWorldPosition(new THREE.Vector3());
      minAnkle = Math.min(minAnkle, p.y - this.skeleton.root.position.y);
    }
    if (Number.isFinite(minAnkle) && minAnkle > 0.015 && minAnkle < 0.22) {
      this.restSoleOffsetM = minAnkle;
    }
  }

  public resetToRest(): void {
    for (const [obj, rot] of this.skeleton.restRotations) {
      if (obj === this.skeleton.root) continue;
      obj.rotation.copy(rot);
    }
    for (const [obj, pos] of this.skeleton.restPositions) {
      if (obj === this.skeleton.root) continue;
      obj.position.copy(pos);
    }
    this.skeleton.root.updateMatrixWorld(true);
  }

  private worldPos(obj: THREE.Object3D): THREE.Vector3 {
    obj.updateWorldMatrix(true, false);
    return obj.getWorldPosition(new THREE.Vector3());
  }

  private rotateWorld(obj: THREE.Object3D, qWorldDelta: THREE.Quaternion): void {
    obj.updateWorldMatrix(true, false);
    const curW = obj.getWorldQuaternion(new THREE.Quaternion());
    const parW = obj.parent ? obj.parent.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion();
    obj.quaternion.copy(parW.invert().multiply(qWorldDelta.clone().multiply(curW)));
    obj.updateMatrixWorld(true);
  }

  private aimBoneDirection(bone: THREE.Object3D, curDirWorld: THREE.Vector3, targetDirWorld: THREE.Vector3): void {
    const a = curDirWorld.clone().normalize();
    const b = targetDirWorld.clone().normalize();
    if (a.lengthSq() < 1e-6 || b.lengthSq() < 1e-6) return;
    const q = new THREE.Quaternion().setFromUnitVectors(a, b);
    this.rotateWorld(bone, q);
  }

  /** Analytic two-bone IK solver usable for left/right arms and legs. */
  public solveTwoBoneIK(chain: LimbIKChain, targetWorld: THREE.Vector3, poleWorld?: THREE.Vector3): void {
    const S = this.worldPos(chain.upper);
    const E = this.worldPos(chain.lower);
    const W = this.worldPos(chain.end);
    const lenUpper = Math.max(0.01, S.distanceTo(E));
    const lenLower = Math.max(0.01, E.distanceTo(W));
    const toTarget = targetWorld.clone().sub(S);
    const dist = clamp(
      toTarget.length(),
      Math.abs(lenUpper - lenLower) + 0.002,
      lenUpper + lenLower - 0.002
    );
    const d = toTarget.lengthSq() > 1e-8 ? toTarget.normalize() : new THREE.Vector3(0, -1, 0);

    const rootQuat = new THREE.Quaternion();
    this.skeleton.root.getWorldQuaternion(rootQuat);
    const localPoleWorld = chain.defaultPoleOffset.clone().applyQuaternion(rootQuat);
    const poleVec = (poleWorld ? poleWorld.clone() : S.clone().add(localPoleWorld)).sub(S);
    const bendNormal = poleVec.sub(d.clone().multiplyScalar(poleVec.dot(d)));
    if (bendNormal.lengthSq() < 1e-6) {
      bendNormal.set(0, 0, -1).applyQuaternion(rootQuat);
    }
    bendNormal.normalize();

    const x = (lenUpper * lenUpper - lenLower * lenLower + dist * dist) / (2 * dist);
    const h = Math.sqrt(Math.max(0, lenUpper * lenUpper - x * x));
    const desiredElbow = S.clone().addScaledVector(d, x).addScaledVector(bendNormal, h);

    this.aimBoneDirection(chain.upper, E.clone().sub(S), desiredElbow.clone().sub(S));
    const E2 = this.worldPos(chain.lower);
    const W2 = this.worldPos(chain.end);
    const clampedTarget = S.clone().addScaledVector(d, dist);
    this.aimBoneDirection(chain.lower, W2.clone().sub(E2), clampedTarget.sub(E2));
  }

  /** Orient end effector hand frame along world forward & side basis vectors. */
  public orientHand(chain: LimbIKChain, forwardWorld: THREE.Vector3, sideWorld: THREE.Vector3): void {
    const f = forwardWorld.clone().normalize();
    const s = sideWorld.clone().sub(f.clone().multiplyScalar(sideWorld.dot(f))).normalize();
    if (f.lengthSq() < 1e-6 || s.lengthSq() < 1e-6) return;
    const up = f.clone().cross(s).normalize();
    const desMat = new THREE.Matrix4().makeBasis(f, s, up);

    chain.end.updateWorldMatrix(true, false);
    const curQ = chain.end.getWorldQuaternion(new THREE.Quaternion());
    const curF = new THREE.Vector3(0, -1, 0).applyQuaternion(curQ).normalize();
    const curS = new THREE.Vector3(chain.sideSign, 0, 0).applyQuaternion(curQ).normalize();
    const curUp = curF.clone().cross(curS).normalize();
    const curMat = new THREE.Matrix4().makeBasis(curF, curS, curUp);

    const deltaQ = new THREE.Quaternion().setFromRotationMatrix(desMat.multiply(curMat.transpose()));
    this.rotateWorld(chain.end, deltaQ);
  }

  /** Curl finger bones on left or right hand deterministically. */
  public curlFingers(side: 'L' | 'R', amount: number): void {
    const list = side === 'L' ? this.skeleton.fingersL : this.skeleton.fingersR;
    const k = clamp(amount, 0, 1);
    for (const f of list) {
      const rest = this.skeleton.restRotations.get(f);
      if (!rest) continue;
      f.rotation.x = rest.x + k * 0.95;
    }
  }

  /** Apply full-body deterministic FK + IK pose from absolute parameters. */
  public applyPose(pose: CharacterPoseInput): void {
    this.resetToRest();
    const addRot = (obj: THREE.Object3D | undefined, r?: [number, number, number]) => {
      if (!obj || !r) return;
      obj.rotation.x += r[0];
      obj.rotation.y += r[1];
      obj.rotation.z += r[2];
    };

    if (pose.hipsOffset) {
      this.skeleton.hips.position.x += pose.hipsOffset[0];
      this.skeleton.hips.position.y += pose.hipsOffset[1];
      this.skeleton.hips.position.z += pose.hipsOffset[2];
    }
    addRot(this.skeleton.hips, pose.hipsRotation);
    addRot(this.skeleton.spine, pose.spineRotation);
    addRot(this.skeleton.chest, pose.chestRotation);
    addRot(this.skeleton.neck, pose.neckRotation);
    addRot(this.skeleton.head, pose.headRotation);

    // Relaxed arm posture for T-pose MPFB skeletons
    if (this.isTposeGlb) {
      const down = 0.82 * (pose.armRelaxDown ?? 1.0);
      if (this.skeleton.armL) this.skeleton.armL.upper.rotation.z -= down;
      if (this.skeleton.armR) this.skeleton.armR.upper.rotation.z += down;
    }

    if (this.skeleton.armL) {
      addRot(this.skeleton.armL.upper, pose.shoulderL);
      if (pose.elbowBendL != null) this.skeleton.armL.lower.rotation.x -= clamp(pose.elbowBendL, 0, 2.5);
    }
    if (this.skeleton.armR) {
      addRot(this.skeleton.armR.upper, pose.shoulderR);
      if (pose.elbowBendR != null) this.skeleton.armR.lower.rotation.x -= clamp(pose.elbowBendR, 0, 2.5);
    }

    if (this.skeleton.legL) {
      addRot(this.skeleton.legL.upper, pose.hipL);
      if (pose.kneeBendL != null) this.skeleton.legL.lower.rotation.x += clamp(pose.kneeBendL, 0, 2.4);
      addRot(this.skeleton.legL.end, pose.ankleL);
    }
    if (this.skeleton.legR) {
      addRot(this.skeleton.legR.upper, pose.hipR);
      if (pose.kneeBendR != null) this.skeleton.legR.lower.rotation.x += clamp(pose.kneeBendR, 0, 2.4);
      addRot(this.skeleton.legR.end, pose.ankleR);
    }

    this.skeleton.root.updateMatrixWorld(true);

    if (pose.curlL != null) this.curlFingers('L', pose.curlL);
    if (pose.curlR != null) this.curlFingers('R', pose.curlR);

    if (pose.ikTargetR && this.skeleton.armR) {
      this.solveTwoBoneIK(this.skeleton.armR, pose.ikTargetR, pose.ikPoleR);
      if (pose.handOrientR) this.orientHand(this.skeleton.armR, pose.handOrientR.forward, pose.handOrientR.side);
    }
    if (pose.ikTargetL && this.skeleton.armL) {
      this.solveTwoBoneIK(this.skeleton.armL, pose.ikTargetL, pose.ikPoleL);
      if (pose.handOrientL) this.orientHand(this.skeleton.armL, pose.handOrientL.forward, pose.handOrientL.side);
    }
    if (pose.ikFootL && this.skeleton.legL) {
      this.solveTwoBoneIK(this.skeleton.legL, pose.ikFootL);
    }
    if (pose.ikFootR && this.skeleton.legR) {
      this.solveTwoBoneIK(this.skeleton.legR, pose.ikFootR);
    }

    this.skeleton.root.updateMatrixWorld(true);
  }

  /** Enforce ground contact on feet so characters neither sink below groundY nor float above it when standing/walking. */
  public clampFeetToGround(groundY = 0): void {
    this.skeleton.root.updateMatrixWorld(true);
    let minY = Infinity;
    for (const leg of [this.skeleton.legL, this.skeleton.legR]) {
      if (!leg) continue;
      const p = this.worldPos(leg.end);
      minY = Math.min(minY, p.y - this.restSoleOffsetM);
    }
    if (Number.isFinite(minY)) {
      this.skeleton.root.position.y += groundY - minY;
      this.skeleton.root.updateMatrixWorld(true);
    }
  }

  public getSocketWorldPosition(socketName: string, out = new THREE.Vector3()): THREE.Vector3 {
    const s = this.skeleton.sockets.get(socketName) ?? this.skeleton.bonesByName.get(socketName);
    if (!s) return out.copy(this.skeleton.root.position);
    s.updateWorldMatrix(true, false);
    return s.getWorldPosition(out);
  }
}
