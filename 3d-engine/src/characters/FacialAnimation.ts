/**
 * FacialAnimation.ts
 * Deterministic facial animation engine supporting all 16 canonical emotional states
 * + common aliases, morph-target blend shapes (custom + ARKit + ReadyPlayerMe + Oculus visemes),
 * bone-level eye focus, continuous micro-saccades, blinking, brow motion, jaw & chewing motion,
 * and subtle bilateral asymmetry.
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
  | 'surprise'
  | 'pain'
  | 'fear'
  | 'angry'
  | 'anger'
  | 'disgust'
  | 'confusion'
  | 'suspicion'
  | 'concentration'
  | 'relief'
  | 'nervousness'
  | 'confidence'
  | 'excitement'
  | 'exhaustion'
  | 'sleepy'
  | 'wired'
  | 'determined'
  // Common narrative aliases
  | 'tense'
  | 'concerned'
  | 'anxious'
  | 'panicked'
  | 'serious'
  | 'warm'
  | 'calm'
  | 'curious';

export interface FacialExpressionState {
  emotions: Partial<Record<FacialEmotion, number>>;
  blink?: boolean;
  blinkRate?: number;
  blinkRateHz?: number;
  eyeTargetWorld?: THREE.Vector3;
  lookAngles?: [number, number]; // [yaw, pitch] radians
  lipSync?: LipSyncSample;
  jawOverride?: number;
  chewPhase?: number; // 0..1 continuous chewing cycle
  chewStrength?: number; // 0..1
  swallowPulse?: number; // 0..1
  talking?: boolean;
  speechIntensity?: number;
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
  asymmetry: number;
}

const EMOTION_PRESETS: Record<string, EmotionPreset> = {
  neutral: { lid: 0.04, browY: 0.0, browTilt: 0.0, smile: 0.0, frown: 0.0, jaw: 0.0, squint: 0.0, widen: 0.0, asymmetry: 0.04 },
  happy: { lid: 0.12, browY: 0.25, browTilt: 0.06, smile: 0.82, frown: 0.0, jaw: 0.08, squint: 0.28, widen: 0.0, asymmetry: 0.06 },
  sad: { lid: 0.22, browY: -0.15, browTilt: 0.58, smile: 0.0, frown: 0.72, jaw: 0.03, squint: 0.12, widen: 0.0, asymmetry: 0.05 },
  focused: { lid: 0.08, browY: -0.25, browTilt: -0.32, smile: 0.0, frown: 0.1, jaw: 0.0, squint: 0.32, widen: 0.0, asymmetry: 0.04 },
  concentration: { lid: 0.1, browY: -0.28, browTilt: -0.35, smile: 0.0, frown: 0.12, jaw: 0.0, squint: 0.36, widen: 0.0, asymmetry: 0.04 },
  surprised: { lid: -0.36, browY: 0.88, browTilt: 0.15, smile: 0.0, frown: 0.0, jaw: 0.45, squint: 0.0, widen: 0.9, asymmetry: 0.05 },
  surprise: { lid: -0.36, browY: 0.88, browTilt: 0.15, smile: 0.0, frown: 0.0, jaw: 0.45, squint: 0.0, widen: 0.9, asymmetry: 0.05 },
  pain: { lid: 0.44, browY: -0.22, browTilt: 0.72, smile: 0.0, frown: 0.85, jaw: 0.32, squint: 0.85, widen: 0.0, asymmetry: 0.1 },
  fear: { lid: -0.34, browY: 0.78, browTilt: 0.62, smile: 0.0, frown: 0.48, jaw: 0.32, squint: 0.0, widen: 0.88, asymmetry: 0.08 },
  angry: { lid: 0.16, browY: -0.52, browTilt: -0.78, smile: 0.0, frown: 0.76, jaw: 0.1, squint: 0.52, widen: 0.0, asymmetry: 0.06 },
  anger: { lid: 0.16, browY: -0.52, browTilt: -0.78, smile: 0.0, frown: 0.76, jaw: 0.1, squint: 0.52, widen: 0.0, asymmetry: 0.06 },
  disgust: { lid: 0.25, browY: -0.36, browTilt: -0.42, smile: 0.0, frown: 0.68, jaw: 0.08, squint: 0.62, widen: 0.0, asymmetry: 0.16 },
  confusion: { lid: 0.04, browY: 0.12, browTilt: 0.38, smile: 0.0, frown: 0.25, jaw: 0.06, squint: 0.24, widen: 0.15, asymmetry: 0.35 },
  suspicion: { lid: 0.24, browY: -0.26, browTilt: -0.35, smile: 0.0, frown: 0.28, jaw: 0.0, squint: 0.55, widen: 0.0, asymmetry: 0.28 },
  nervousness: { lid: -0.1, browY: 0.36, browTilt: 0.44, smile: 0.04, frown: 0.35, jaw: 0.08, squint: 0.12, widen: 0.32, asymmetry: 0.12 },
  confidence: { lid: 0.08, browY: 0.12, browTilt: -0.1, smile: 0.42, frown: 0.0, jaw: 0.0, squint: 0.15, widen: 0.05, asymmetry: 0.14 },
  excitement: { lid: -0.22, browY: 0.58, browTilt: 0.12, smile: 0.78, frown: 0.0, jaw: 0.22, squint: 0.15, widen: 0.55, asymmetry: 0.05 },
  exhaustion: { lid: 0.48, browY: -0.24, browTilt: 0.3, smile: 0.0, frown: 0.36, jaw: 0.16, squint: 0.28, widen: 0.0, asymmetry: 0.08 },
  sleepy: { lid: 0.42, browY: -0.25, browTilt: 0.12, smile: 0.0, frown: 0.16, jaw: 0.1, squint: 0.18, widen: 0.0, asymmetry: 0.05 },
  wired: { lid: -0.3, browY: 0.6, browTilt: 0.1, smile: 0.1, frown: 0.0, jaw: 0.06, squint: 0.0, widen: 0.8, asymmetry: 0.06 },
  relief: { lid: 0.18, browY: 0.22, browTilt: 0.08, smile: 0.54, frown: 0.0, jaw: 0.06, squint: 0.16, widen: 0.0, asymmetry: 0.05 },
  determined: { lid: 0.08, browY: -0.32, browTilt: -0.44, smile: 0.06, frown: 0.12, jaw: 0.0, squint: 0.38, widen: 0.0, asymmetry: 0.05 },
  // Semantic aliases
  tense: { lid: -0.06, browY: -0.18, browTilt: 0.28, smile: 0.0, frown: 0.36, jaw: 0.04, squint: 0.24, widen: 0.2, asymmetry: 0.08 },
  concerned: { lid: 0.08, browY: 0.26, browTilt: 0.52, smile: 0.0, frown: 0.42, jaw: 0.05, squint: 0.18, widen: 0.14, asymmetry: 0.1 },
  anxious: { lid: -0.14, browY: 0.42, browTilt: 0.5, smile: 0.0, frown: 0.38, jaw: 0.1, squint: 0.1, widen: 0.4, asymmetry: 0.12 },
  panicked: { lid: -0.36, browY: 0.84, browTilt: 0.64, smile: 0.0, frown: 0.52, jaw: 0.38, squint: 0.0, widen: 0.92, asymmetry: 0.09 },
  serious: { lid: 0.09, browY: -0.22, browTilt: -0.28, smile: 0.0, frown: 0.18, jaw: 0.0, squint: 0.25, widen: 0.0, asymmetry: 0.04 },
  warm: { lid: 0.12, browY: 0.18, browTilt: 0.04, smile: 0.6, frown: 0.0, jaw: 0.04, squint: 0.2, widen: 0.0, asymmetry: 0.06 },
  calm: { lid: 0.1, browY: 0.06, browTilt: 0.0, smile: 0.18, frown: 0.0, jaw: 0.0, squint: 0.06, widen: 0.0, asymmetry: 0.03 },
  curious: { lid: -0.12, browY: 0.38, browTilt: 0.18, smile: 0.12, frown: 0.0, jaw: 0.05, squint: 0.1, widen: 0.3, asymmetry: 0.22 },
};

/** Deterministic blink envelope in [0, 1] with natural double-blink probability. */
export function deterministicBlinkAt(t: number, rate = 1.0, seed = 17): number {
  if (rate <= 0 || t < 0) return 0;
  let curT = 0.65 + hashFloat(seed, 1) * 1.3;
  let v = 0;
  for (let i = 0; i < 400 && curT < t + 0.5; i++) {
    const dt = t - curT;
    const single = (x: number) =>
      x < 0 || x > 0.25 ? 0 : x < 0.085 ? smootherstep(0, 0.085, x) : 1 - smootherstep(0.085, 0.25, x);
    v = Math.max(v, single(dt));
    if (hashFloat(i * 3 + seed, 2) < 0.18) {
      v = Math.max(v, single(dt - 0.31));
    }
    curT += (2.4 + hashFloat(i * 7 + seed, 3) * 2.6) / Math.max(0.15, rate);
  }
  return clamp(v, 0, 1);
}

export class FacialAnimationEngine {
  public static resolveEmotionPreset(emotion: string): EmotionPreset {
    return EMOTION_PRESETS[emotion.toLowerCase()] ?? EMOTION_PRESETS.neutral;
  }

  public static apply(targets: FacialRigTargets, state: FacialExpressionState, timeSec: number, seed = 17): void {
    const acc: EmotionPreset = {
      lid: 0,
      browY: 0,
      browTilt: 0,
      smile: 0,
      frown: 0,
      jaw: 0,
      squint: 0,
      widen: 0,
      asymmetry: 0,
    };
    let totalW = 0;
    for (const [k, w] of Object.entries(state.emotions)) {
      const weight = Math.max(0, w ?? 0);
      if (weight <= 0) continue;
      const p = EMOTION_PRESETS[k.toLowerCase()];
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
      acc.asymmetry += p.asymmetry * weight;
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
      acc.asymmetry *= inv;
    } else {
      Object.assign(acc, EMOTION_PRESETS.neutral);
    }

    const micro = state.microMovementStrength ?? 0.35;
    const microBreath = Math.sin(timeSec * 1.45 + seed * 0.13) * 0.022 * micro;
    const rate = state.blinkRate ?? state.blinkRateHz ?? 1.0;
    const blinkAmt = state.blink === false ? 0 : deterministicBlinkAt(timeSec, rate, seed);
    const lidFinal = clamp(acc.lid + blinkAmt * (1.0 - acc.lid) + microBreath, -0.45, 1.0);

    // Lip-sync, talking fallback & natural chewing modulation
    const lip = state.lipSync;
    const talkWave = state.talking
      ? (0.28 + 0.24 * Math.sin(timeSec * 11.4 + seed) + 0.14 * Math.sin(timeSec * 17.8)) *
        (state.speechIntensity ?? 0.8)
      : 0;
    const chewStrength = clamp(state.chewStrength ?? 0, 0, 1);
    const chewJaw =
      chewStrength > 0.01 && state.chewPhase != null
        ? Math.pow(Math.max(0, Math.sin(state.chewPhase * Math.PI * 2)), 1.4) * 0.36 * chewStrength
        : 0;
    const swallowAmt = clamp(state.swallowPulse ?? 0, 0, 1);

    const jawAmt = clamp(
      state.jawOverride ?? Math.max(acc.jaw, lip ? lip.jawOpen : 0, talkWave, chewJaw),
      0,
      1.0
    );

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
      targets.jawBone.rotation.x += jawAmt * 0.38;
      if (chewStrength > 0.01 && state.chewPhase != null) {
        targets.jawBone.rotation.y += Math.sin(state.chewPhase * Math.PI * 2) * 0.045 * chewStrength;
      }
    }

    // Eyelids with subtle asymmetry
    const asymSign = hashFloat(seed, 91) > 0.5 ? 1 : -1;
    const asymOffset = acc.asymmetry * 0.08 * asymSign;
    for (const [upper, lower, side] of [
      [targets.lidUpperL, targets.lidLowerL, 1],
      [targets.lidUpperR, targets.lidLowerR, -1],
    ] as const) {
      resetRot(upper);
      resetRot(lower);
      if (upper) upper.rotation.x += clamp(lidFinal + side * asymOffset, -0.45, 1) * 0.58;
      if (lower) lower.rotation.x -= lidFinal * 0.18 + acc.squint * 0.14;
    }

    // Brows
    for (const [brow, side] of [
      [targets.browL, 1],
      [targets.browR, -1],
    ] as const) {
      resetPos(brow);
      resetRot(brow);
      if (brow) {
        brow.position.y += (acc.browY + side * asymOffset + microBreath * 0.5) * 0.009;
        brow.rotation.z += acc.browTilt * 0.24 * side;
      }
    }

    // Continuous smooth micro-saccades (interpolated between fixation points, never stepped)
    const sacPeriod = 0.55;
    const sacIdx0 = Math.floor(timeSec / sacPeriod);
    const sacU = smootherstep(0, 0.28, (timeSec % sacPeriod) / sacPeriod);
    const yaw0 = (hashFloat(sacIdx0, seed + 51) - 0.5) * 0.032 * micro;
    const yaw1 = (hashFloat(sacIdx0 + 1, seed + 51) - 0.5) * 0.032 * micro;
    const pitch0 = (hashFloat(sacIdx0, seed + 77) - 0.5) * 0.02 * micro;
    const pitch1 = (hashFloat(sacIdx0 + 1, seed + 77) - 0.5) * 0.02 * micro;
    const saccadeYaw = lerp(yaw0, yaw1, sacU);
    const saccadePitch = lerp(pitch0, pitch1, sacU);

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
          const yaw = clamp(Math.atan2(localDir.x, localDir.z), -0.52, 0.52);
          const pitch = clamp(-Math.asin(clamp(localDir.y, -0.95, 0.95)), -0.32, 0.32);
          eye.rotation.y += yaw + saccadeYaw;
          eye.rotation.x += pitch + saccadePitch;
        }
      } else if (state.lookAngles) {
        eye.rotation.y += clamp(state.lookAngles[0] + saccadeYaw, -0.55, 0.55);
        eye.rotation.x += clamp(state.lookAngles[1] + saccadePitch, -0.35, 0.35);
      } else {
        eye.rotation.y += saccadeYaw;
        eye.rotation.x += saccadePitch;
      }
    }

    // Morph targets (supports custom procedural + ReadyPlayerMe + ARKit + Oculus Viseme names)
    const smileTotal = clamp(acc.smile + (lip ? lip.lipSpread * 0.35 : 0));
    const smileL = clamp(smileTotal * (1 + asymOffset * 0.8));
    const smileR = clamp(smileTotal * (1 - asymOffset * 0.8));
    const browUpVal = Math.max(0, acc.browY);
    const browDnVal = Math.max(0, -acc.browY);
    const blinkVal = lerp(0, 1, clamp(lidFinal, 0, 1));
    const cheekChew = chewStrength > 0.01 && state.chewPhase != null
      ? Math.max(0, Math.cos(state.chewPhase * Math.PI * 2)) * 0.45 * chewStrength
      : 0;
    const vis = lip?.viseme ?? 'rest';
    const visInt = lip?.intensity ?? 0;

    for (const entry of targets.morphMeshes) {
      const inf = entry.mesh.morphTargetInfluences;
      if (!inf) continue;
      const setMorph = (name: string, val: number) => {
        const idx = entry.dictionary[name];
        if (idx !== undefined && idx < inf.length) {
          inf[idx] = clamp(val, 0, 1);
        }
      };

      // Custom procedural head morphs
      setMorph('smile', smileTotal);
      setMorph('frown', acc.frown);
      setMorph('jawOpen', jawAmt);
      setMorph('mouthRound', lip ? lip.lipRound : swallowAmt * 0.15);
      setMorph('mouthWide', lip ? Math.max(0, lip.lipSpread) : acc.smile * 0.5);
      setMorph('squint', acc.squint);
      setMorph('eyeWide', acc.widen);
      setMorph('browUp', browUpVal);
      setMorph('browDown', browDnVal);
      setMorph('blink', blinkVal);

      // ReadyPlayerMe / ARKit standard morphs
      setMorph('mouthOpen', jawAmt);
      setMorph('mouthSmile', smileTotal);
      setMorph('mouthSmileLeft', smileL);
      setMorph('mouthSmileRight', smileR);
      setMorph('mouthFrownLeft', acc.frown);
      setMorph('mouthFrownRight', acc.frown);
      setMorph('mouthFunnel', lip ? lip.lipRound * 0.75 : 0);
      setMorph('mouthPucker', (lip ? lip.lipRound * 0.65 : 0) + swallowAmt * 0.25);
      setMorph('cheekPuff', cheekChew);
      setMorph('cheekSquintLeft', Math.max(acc.squint * 0.5, smileL * 0.4));
      setMorph('cheekSquintRight', Math.max(acc.squint * 0.5, smileR * 0.4));
      setMorph('browInnerUp', browUpVal);
      setMorph('browOuterUpLeft', browUpVal * 0.85);
      setMorph('browOuterUpRight', browUpVal * 0.85);
      setMorph('browDownLeft', browDnVal);
      setMorph('browDownRight', browDnVal);
      setMorph('eyeWideLeft', acc.widen);
      setMorph('eyeWideRight', acc.widen);
      setMorph('eyeSquintLeft', acc.squint);
      setMorph('eyeSquintRight', acc.squint);
      setMorph('eyeBlinkLeft', blinkVal);
      setMorph('eyeBlinkRight', blinkVal);

      // Oculus / RPM Viseme morphs
      setMorph('viseme_sil', vis === 'rest' ? 1 - Math.min(1, talkWave + chewJaw) : 0);
      setMorph('viseme_PP', vis === 'MBP' ? visInt : 0);
      setMorph('viseme_FF', vis === 'FV' ? visInt : 0);
      setMorph('viseme_TH', vis === 'LTH' ? visInt * 0.7 : 0);
      setMorph('viseme_DD', vis === 'LTH' ? visInt * 0.5 : 0);
      setMorph('viseme_aa', vis === 'AA' ? visInt : 0);
      setMorph('viseme_E', vis === 'EE' ? visInt * 0.8 : 0);
      setMorph('viseme_I', vis === 'EE' ? visInt * 0.5 : 0);
      setMorph('viseme_O', vis === 'OH' ? visInt : 0);
      setMorph('viseme_U', vis === 'OO' ? visInt : 0);
    }
  }
}
