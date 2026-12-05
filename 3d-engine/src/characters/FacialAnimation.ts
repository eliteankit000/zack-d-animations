/**
 * FacialAnimation.ts
 * Deterministic facial animation engine supporting morph-target blend shapes,
 * bone-level eye focus, blinking, brow motion, jaw rotation, viseme lip-sync,
 * emotional presets, and subtle facial micro-movements.
 */

import * as THREE from 'three';
import { clamp, hashFloat, lerp, smootherstep } from '../core/DeterministicRuntime.js';
import type { LipSyncSample } from '../core/TimelineEngine.js';

export type FacialEmotion =
  | 'neutral'
  | 'happy'
  | 'sad'
  | 'focused'
  | 'surprised'
  | 'pain'
  | 'fear'
  | 'angry'
  | 'sleepy'
  | 'wired'
  | 'relief'
  | 'determined';

export interface FacialExpressionState {
  emotions: Partial<Record<FacialEmotion, number>>;
  blink?: boolean;
  blinkRate?: number;
  eyeTargetWorld?: THREE.Vector3;
  lookAngles?: [number, number]; // [yaw, pitch] radians
  lipSync?: LipSyncSample;
  jawOverride?: number;
  microMovementStrength?: number;
}

export interface FacialRigTargets {
  headBone?: THREE.Object3D;
  jawBone?: THREE.Object3D;
  eyeL?: THREE.Object3D;
  eyeR?: THREE.Object3D;
  lidUpperL?: THREE.Object3D;
  lidUpperR?: THREE.Object3D;
  lidLowerL?: THREE.Object3D;
  lidLowerR?: THREE.Object3D;
  browL?: THREE.Object3D;
  browR?: THREE.Object3D;
  morphMeshes: Array<{
    mesh: THREE.Mesh;
    dictionary: Record<string, number>;
  }>;
  restRotations: Map<THREE.Object3D, THREE.Euler>;
  restPositions: Map<THREE.Object3D, THREE.Vector3>;
}

interface EmotionPreset {
  lid: number;
  browY: number;
  browTilt: number;
  smile: number;
  frown: number;
  jaw: number;
  squint: number;
  widen: number;
}

const EMOTION_PRESETS: Record<FacialEmotion, EmotionPreset> = {
  neutral: { lid: 0.04, browY: 0.0, browTilt: 0.0, smile: 0.0, frown: 0.0, jaw: 0.0, squint: 0.0, widen: 0.0 },
  happy: { lid: 0.12, browY: 0.25, browTilt: 0.05, smile: 0.85, frown: 0.0, jaw: 0.08, squint: 0.25, widen: 0.0 },
  sad: { lid: 0.18, browY: -0.15, browTilt: 0.55, smile: 0.0, frown: 0.75, jaw: 0.04, squint: 0.1, widen: 0.0 },
  focused: { lid: 0.08, browY: -0.25, browTilt: -0.3, smile: 0.0, frown: 0.1, jaw: 0.0, squint: 0.3, widen: 0.0 },
  surprised: { lid: -0.35, browY: 0.85, browTilt: 0.15, smile: 0.0, frown: 0.0, jaw: 0.45, squint: 0.0, widen: 0.9 },
  pain: { lid: 0.42, browY: -0.2, browTilt: 0.7, smile: 0.0, frown: 0.85, jaw: 0.32, squint: 0.85, widen: 0.0 },
  fear: { lid: -0.32, browY: 0.75, browTilt: 0.6, smile: 0.0, frown: 0.5, jaw: 0.35, squint: 0.0, widen: 0.85 },
  angry: { lid: 0.14, browY: -0.5, browTilt: -0.75, smile: 0.0, frown: 0.75, jaw: 0.12, squint: 0.5, widen: 0.0 },
  sleepy: { lid: 0.38, browY: -0.25, browTilt: 0.1, smile: 0.0, frown: 0.15, jaw: 0.1, squint: 0.15, widen: 0.0 },
  wired: { lid: -0.3, browY: 0.6, browTilt: 0.1, smile: 0.1, frown: 0.0, jaw: 0.06, squint: 0.0, widen: 0.8 },
  relief: { lid: 0.16, browY: 0.2, browTilt: 0.05, smile: 0.58, frown: 0.0, jaw: 0.08, squint: 0.12, widen: 0.0 },
  determined: { lid: 0.08, browY: -0.3, browTilt: -0.4, smile: 0.08, frown: 0.1, jaw: 0.0, squint: 0.35, widen: 0.0 },
};

/** Deterministic blink envelope in [0, 1] with natural double-blink probability. */
export function deterministicBlinkAt(t: number, rate = 1.0, seed = 17): number {
  if (rate <= 0 || t < 0) return 0;
  let curT = 0.7 + hashFloat(seed, 1) * 1.4;
  let v = 0;
  for (let i = 0; i < 400 && curT < t + 0.5; i++) {
    const dt = t - curT;
    const single = (x: number) =>
      x < 0 || x > 0.26 ? 0 : x < 0.09 ? smootherstep(0, 0.09, x) : 1 - smootherstep(0.09, 0.26, x);
    v = Math.max(v, single(dt));
    if (hashFloat(i * 3 + seed, 2) < 0.16) {
      v = Math.max(v, single(dt - 0.32));
    }
    curT += (2.5 + hashFloat(i * 7 + seed, 3) * 2.7) / rate;
  }
  return clamp(v, 0, 1);
}

export class FacialAnimationEngine {
  public static apply(targets: FacialRigTargets, state: FacialExpressionState, timeSec: number, seed = 17): void {
    // Mix weighted emotions cleanly
    const acc: EmotionPreset = { lid: 0, browY: 0, browTilt: 0, smile: 0, frown: 0, jaw: 0, squint: 0, widen: 0 };
    let totalW = 0;
    for (const [k, w] of Object.entries(state.emotions)) {
      const weight = Math.max(0, w ?? 0);
      if (weight <= 0) continue;
      const p = EMOTION_PRESETS[k as FacialEmotion];
      if (!p) continue;
      totalW += weight;
      acc.lid += p.lid * weight;
      acc.browY += p.browY * weight;
      acc.browTilt += p.browTilt * weight;
      acc.smile += p.smile * weight;
      acc.frown += p.frown * weight;
      acc.jaw += p.jaw * weight;
      acc.squint += p.squint * weight;
      acc.widen += p.widen * weight;
    }
    if (totalW > 0) {
      const inv = 1 / Math.max(1, totalW);
      acc.lid *= inv;
      acc.browY *= inv;
      acc.browTilt *= inv;
      acc.smile *= inv;
      acc.frown *= inv;
      acc.jaw *= inv;
      acc.squint *= inv;
      acc.widen *= inv;
    } else {
      Object.assign(acc, EMOTION_PRESETS.neutral);
    }

    const micro = state.microMovementStrength ?? 0.35;
    const microBreath = Math.sin(timeSec * 1.4 + seed * 0.1) * 0.02 * micro;
    const blinkAmt = state.blink === false ? 0 : deterministicBlinkAt(timeSec, state.blinkRate ?? 1.0, seed);
    const lidFinal = clamp(acc.lid + blinkAmt * (1.0 - acc.lid) + microBreath, -0.45, 1.0);

    // Lip-sync blend
    const lip = state.lipSync;
    const jawAmt = clamp(
      state.jawOverride ?? Math.max(acc.jaw, lip ? lip.jawOpen : 0),
      0,
      1.0
    );

    // Apply bone rotations relative to rest pose
    const resetRot = (obj?: THREE.Object3D) => {
      if (!obj) return;
      const r = targets.restRotations.get(obj);
      if (r) obj.rotation.copy(r);
    };
    const resetPos = (obj?: THREE.Object3D) => {
      if (!obj) return;
      const p = targets.restPositions.get(obj);
      if (p) obj.position.copy(p);
    };

    resetRot(targets.jawBone);
    if (targets.jawBone) {
      targets.jawBone.rotation.x += jawAmt * 0.36;
    }

    // Eyelids
    for (const [upper, lower] of [
      [targets.lidUpperL, targets.lidLowerL],
      [targets.lidUpperR, targets.lidLowerR],
    ]) {
      resetRot(upper);
      resetRot(lower);
      if (upper) upper.rotation.x += lidFinal * 0.58;
      if (lower) lower.rotation.x -= (lidFinal * 0.18 + acc.squint * 0.12);
    }

    // Brows
    for (const [brow, side] of [
      [targets.browL, 1],
      [targets.browR, -1],
    ] as const) {
      resetPos(brow);
      resetRot(brow);
      if (brow) {
        brow.position.y += (acc.browY + microBreath * 0.5) * 0.008;
        brow.rotation.z += acc.browTilt * 0.22 * side;
      }
    }

    // Eye focus (world target OR explicit yaw/pitch + tiny deterministic micro-saccades)
    const saccadeIdx = Math.floor(timeSec / 0.42);
    const saccadeYaw = (hashFloat(saccadeIdx, seed + 51) - 0.5) * 0.035 * micro;
    const saccadePitch = (hashFloat(saccadeIdx, seed + 77) - 0.5) * 0.02 * micro;

    for (const eye of [targets.eyeL, targets.eyeR]) {
      if (!eye) continue;
      resetRot(eye);
      if (state.eyeTargetWorld && targets.headBone) {
        targets.headBone.updateMatrixWorld(true);
        const eyeWorld = eye.getWorldPosition(new THREE.Vector3());
        const dirWorld = state.eyeTargetWorld.clone().sub(eyeWorld);
        if (dirWorld.lengthSq() > 1e-6) {
          dirWorld.normalize();
          const parentQuat = new THREE.Quaternion();
          eye.parent?.getWorldQuaternion(parentQuat);
          const localDir = dirWorld.applyQuaternion(parentQuat.invert());
          const yaw = clamp(Math.atan2(localDir.x, localDir.z), -0.55, 0.55);
          const pitch = clamp(-Math.asin(clamp(localDir.y, -0.95, 0.95)), -0.35, 0.35);
          eye.rotation.y += yaw + saccadeYaw;
          eye.rotation.x += pitch + saccadePitch;
        }
      } else if (state.lookAngles) {
        eye.rotation.y += clamp(state.lookAngles[0] + saccadeYaw, -0.6, 0.6);
        eye.rotation.x += clamp(state.lookAngles[1] + saccadePitch, -0.4, 0.4);
      } else {
        eye.rotation.y += saccadeYaw;
        eye.rotation.x += saccadePitch;
      }
    }

    // Morph targets (blend shapes)
    for (const entry of targets.morphMeshes) {
      const inf = entry.mesh.morphTargetInfluences;
      if (!inf) continue;
      const setMorph = (name: string, val: number) => {
        const idx = entry.dictionary[name];
        if (idx !== undefined && idx < inf.length) {
          inf[idx] = clamp(val, 0, 1);
        }
      };
      setMorph('smile', clamp(acc.smile + (lip ? lip.lipSpread * 0.35 : 0)));
      setMorph('frown', acc.frown);
      setMorph('jawOpen', jawAmt);
      setMorph('mouthRound', lip ? lip.lipRound : 0);
      setMorph('mouthWide', lip ? Math.max(0, lip.lipSpread) : acc.smile * 0.5);
      setMorph('squint', acc.squint);
      setMorph('eyeWide', acc.widen);
      setMorph('browUp', Math.max(0, acc.browY));
      setMorph('browDown', Math.max(0, -acc.browY));
      setMorph('blink', lerp(0, 1, clamp(lidFinal, 0, 1)));
    }
  }
}
