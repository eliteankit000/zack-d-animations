/**
 * SecondaryMotionController.ts
 * Deterministic analytical secondary motion controller (zero incremental state):
 * - Acceleration/deceleration torso pitch & lateral weight lean
 * - Breathing chest/shoulder rise
 * - Wind & locomotion-speed cloth/coat/cape follow-through
 * - Damped spring collision/contact recoil
 */

import * as THREE from 'three';
import type { RiggedCharacterInstance } from '../characters/CharacterDesigner.js';
import type { CharacterPoseInput } from '../characters/CharacterRig.js';
import { SecondaryMotion } from './SecondaryMotion.js';

export interface SecondaryMotionConfig {
  timeSec: number;
  velocityMps?: number;
  accelerationMps2?: number;
  windSpeedMps?: number;
  impactImpulseTimeSec?: number;
  impactAmplitude?: number;
  breathingStrength?: number;
}

export class SecondaryMotionController {
  public static applyToPose(pose: CharacterPoseInput, cfg: SecondaryMotionConfig): CharacterPoseInput {
    const t = cfg.timeSec;
    const breathStrength = cfg.breathingStrength ?? 1.0;
    const breath = Math.sin(t * 1.72) * 0.014 * breathStrength;
    const accelLean = THREE.MathUtils.clamp((cfg.accelerationMps2 ?? 0) * 0.035, -0.14, 0.14);
    const impact =
      cfg.impactImpulseTimeSec != null
        ? SecondaryMotion.dampedSpring(t, cfg.impactImpulseTimeSec, cfg.impactAmplitude ?? 0.22, 3.6, 5.2)
        : 0;

    const spinePrev = pose.spineRotation ?? [0, 0, 0];
    const chestPrev = pose.chestRotation ?? [0, 0, 0];
    pose.spineRotation = [spinePrev[0] + accelLean + impact + breath * 0.6, spinePrev[1], spinePrev[2]];
    pose.chestRotation = [chestPrev[0] + breath, chestPrev[1], chestPrev[2]];
    return pose;
  }

  public static applyClothAndAccessories(
    char: RiggedCharacterInstance,
    cfg: SecondaryMotionConfig
  ): void {
    const speed = (cfg.velocityMps ?? 0) + (cfg.windSpeedMps ?? 0) * 0.65;
    for (const mesh of char.meshes) {
      const name = mesh.name.toLowerCase();
      if (name.includes('cape') || name.includes('coat') || name.includes('scarf') || name.includes('tie') || name.includes('holster')) {
        SecondaryMotion.applyClothFollowThrough(mesh, cfg.timeSec, speed, 0.65);
      }
    }
  }
}
