/**
 * BodyAnimationController.ts
 * Context-sensitive physical body animation controller supporting:
 * - Speed-responsive locomotion (slow-walk, walk, fast-walk, run, sprint, sneak, stop)
 * - Weight shift, balance, center-of-mass lean, heel-strike/toe-off, & zero foot-sliding
 * - Rich action catalog: sitting, standing, eating, drinking, talking, listening, looking,
 *   reaching, grabbing, holding, releasing, pushing, pulling, carrying, climbing, falling,
 *   dodging, chasing, catching, fighting, pointing, gesturing, reacting, breathing, entering vehicles, driving.
 */

import * as THREE from 'three';
import { clamp, cubicInOut, lerp, smootherstep } from '../core/DeterministicRuntime.js';
import type { MovementSpeedClass, PhysicalActionKind } from '../story/ScriptSemanticAnalyzer.js';
import type { CharacterPoseInput } from './CharacterRig.js';

export interface SpeedKinematicsProfile {
  nominalMps: number;
  strideLengthM: number;
  legSwingRad: number;
  kneeLiftRad: number;
  armSwingScale: number;
  torsoLeanRad: number;
  bounceAmpM: number;
  headStabilize: number;
  preferredClip: string;
}

const SPEED_PROFILES: Record<MovementSpeedClass, SpeedKinematicsProfile> = {
  stationary: {
    nominalMps: 0,
    strideLengthM: 1.2,
    legSwingRad: 0,
    kneeLiftRad: 0,
    armSwingScale: 0,
    torsoLeanRad: 0,
    bounceAmpM: 0,
    headStabilize: 1,
    preferredClip: 'idle',
  },
  'slow-walk': {
    nominalMps: 0.78,
    strideLengthM: 1.05,
    legSwingRad: 0.28,
    kneeLiftRad: 0.42,
    armSwingScale: 0.65,
    torsoLeanRad: 0.02,
    bounceAmpM: 0.012,
    headStabilize: 0.85,
    preferredClip: 'walk',
  },
  walk: {
    nominalMps: 1.32,
    strideLengthM: 1.36,
    legSwingRad: 0.42,
    kneeLiftRad: 0.65,
    armSwingScale: 1.0,
    torsoLeanRad: 0.045,
    bounceAmpM: 0.024,
    headStabilize: 0.78,
    preferredClip: 'walk',
  },
  'fast-walk': {
    nominalMps: 1.85,
    strideLengthM: 1.56,
    legSwingRad: 0.54,
    kneeLiftRad: 0.8,
    armSwingScale: 1.25,
    torsoLeanRad: 0.09,
    bounceAmpM: 0.032,
    headStabilize: 0.7,
    preferredClip: 'walk',
  },
  run: {
    nominalMps: 3.1,
    strideLengthM: 2.05,
    legSwingRad: 0.72,
    kneeLiftRad: 1.15,
    armSwingScale: 1.55,
    torsoLeanRad: 0.16,
    bounceAmpM: 0.048,
    headStabilize: 0.65,
    preferredClip: 'run',
  },
  sprint: {
    nominalMps: 4.6,
    strideLengthM: 2.48,
    legSwingRad: 0.88,
    kneeLiftRad: 1.35,
    armSwingScale: 1.85,
    torsoLeanRad: 0.24,
    bounceAmpM: 0.062,
    headStabilize: 0.6,
    preferredClip: 'run',
  },
  sneak: {
    nominalMps: 0.65,
    strideLengthM: 0.92,
    legSwingRad: 0.24,
    kneeLiftRad: 0.72,
    armSwingScale: 0.35,
    torsoLeanRad: 0.14,
    bounceAmpM: 0.008,
    headStabilize: 0.92,
    preferredClip: 'sneak',
  },
  'eating-controlled': {
    nominalMps: 0,
    strideLengthM: 1.2,
    legSwingRad: 0,
    kneeLiftRad: 0,
    armSwingScale: 0.2,
    torsoLeanRad: 0.06,
    bounceAmpM: 0,
    headStabilize: 0.9,
    preferredClip: 'idle',
  },
};

export interface BodyPoseSynthesisRequest {
  action: PhysicalActionKind | string;
  speedClass?: MovementSpeedClass;
  timeSec: number;
  phaseU?: number; // normalized action progress [0, 1]
  distanceTraveledM?: number;
  instantSpeedMps?: number;
  stiffness?: number;
  seedOffset?: number;
}

export class BodyAnimationController {
  public static getSpeedProfile(speedClass: MovementSpeedClass = 'walk'): SpeedKinematicsProfile {
    return SPEED_PROFILES[speedClass] ?? SPEED_PROFILES.walk;
  }

  /** Compute deterministic arc-length distance and instantaneous velocity along a smooth cubic move. */
  public static evaluateCubicMoveKinematics(
    startPos: [number, number, number],
    endPos: [number, number, number],
    startTime: number,
    endTime: number,
    timeSec: number
  ): {
    position: [number, number, number];
    yawRad: number;
    distanceTraveledM: number;
    instantSpeedMps: number;
    u: number;
  } {
    const span = Math.max(0.02, endTime - startTime);
    const u = clamp((timeSec - startTime) / span, 0, 1);
    const eased = cubicInOut(u);
    const pos: [number, number, number] = [
      lerp(startPos[0], endPos[0], eased),
      lerp(startPos[1], endPos[1], eased),
      lerp(startPos[2], endPos[2], eased),
    ];
    const dx = endPos[0] - startPos[0];
    const dz = endPos[2] - startPos[2];
    const totalDist = Math.hypot(dx, dz);
    const yawRad = totalDist > 1e-4 ? Math.atan2(dx, dz) : 0;

    // Derivative of cubicInOut(u): 6u(1-u) approx peak derivative on [0,1]
    const duDt = u <= 0 || u >= 1 ? 0 : (6 * u * (1 - u)) / span;
    return {
      position: pos,
      yawRad,
      distanceTraveledM: totalDist * eased,
      instantSpeedMps: totalDist * duDt,
      u,
    };
  }

  /** Synthesize realistic procedural/hybrid CharacterPoseInput for any story action at timeSec. */
  public static synthesizePose(req: BodyPoseSynthesisRequest): CharacterPoseInput {
    const t = req.timeSec;
    const u = clamp(req.phaseU ?? 0.5, 0, 1);
    const seed = req.seedOffset ?? 0;
    const stiff = clamp(req.stiffness ?? 0.25, 0, 1);
    const speedProfile = this.getSpeedProfile(req.speedClass ?? (req.action === 'run' ? 'run' : req.action === 'sprint' ? 'sprint' : 'walk'));
    const pose: CharacterPoseInput = {};

    const breath = Math.sin(t * 1.65 + seed);
    const sway = Math.sin(t * 0.62 + seed * 0.4);

    switch (req.action) {
      case 'walk':
      case 'run':
      case 'sprint':
      case 'chase':
      case 'flee':
      case 'approach':
      case 'decelerate':
      case 'cross-threshold':
      case 'enter-room': {
        const dist = req.distanceTraveledM ?? speedProfile.nominalMps * t;
        const instSpeed = req.instantSpeedMps ?? speedProfile.nominalMps;
        const speedNorm = clamp(instSpeed / Math.max(0.25, speedProfile.nominalMps), 0, 1.35);
        const phase = (dist / Math.max(0.35, speedProfile.strideLengthM)) * Math.PI * 2;
        const s = Math.sin(phase);
        const c = Math.cos(phase);
        const amp = speedProfile.legSwingRad * (1 - 0.3 * stiff) * Math.max(0.12, speedNorm);

        // Deceleration/balance recovery near end of walk
        const stopLean = req.action === 'decelerate' ? (1 - smootherstep(0.6, 1, u)) * -0.05 : 0;

        pose.hipsOffset = [
          0.022 * c * speedNorm,
          Math.abs(s) * speedProfile.bounceAmpM * speedNorm - 0.01 * speedNorm,
          0,
        ];
        pose.hipsRotation = [
          speedProfile.torsoLeanRad * 0.25 * speedNorm,
          s * 0.08 * speedNorm,
          c * 0.035 * speedNorm,
        ];
        pose.spineRotation = [
          speedProfile.torsoLeanRad * speedNorm + stopLean,
          -s * 0.075 * speedNorm,
          -c * 0.02 * speedNorm,
        ];
        pose.chestRotation = [breath * 0.015, -s * 0.045 * speedNorm, 0];
        pose.headRotation = [-speedProfile.torsoLeanRad * 0.45 * speedProfile.headStabilize, 0, 0];

        pose.hipL = [-s * amp, 0, 0.025];
        pose.hipR = [s * amp, 0, -0.025];
        pose.kneeBendL = Math.max(0, Math.sin(phase + 0.72)) * speedProfile.kneeLiftRad * speedNorm + 0.05;
        pose.kneeBendR = Math.max(0, -Math.sin(phase + 0.72)) * speedProfile.kneeLiftRad * speedNorm + 0.05;
        // Heel-strike & toe-off ankle articulation
        pose.ankleL = [Math.sin(phase - 0.55) * 0.24 * speedNorm, 0, 0];
        pose.ankleR = [-Math.sin(phase - 0.55) * 0.24 * speedNorm, 0, 0];

        pose.shoulderL = [s * amp * speedProfile.armSwingScale * 0.95, 0, -0.07];
        pose.shoulderR = [-s * amp * speedProfile.armSwingScale * 0.95, 0, 0.07];
        pose.elbowBendL = 0.24 + (req.action === 'run' || req.action === 'sprint' || req.action === 'chase' || req.action === 'flee' ? 0.85 : 0.22) + Math.max(0, s) * 0.28;
        pose.elbowBendR = 0.24 + (req.action === 'run' || req.action === 'sprint' || req.action === 'chase' || req.action === 'flee' ? 0.85 : 0.22) + Math.max(0, -s) * 0.28;
        break;
      }

      case 'sit':
      case 'eat':
      case 'look-at-plate':
      case 'scoop-food':
      case 'lift-utensil':
      case 'bite-and-chew':
      case 'swallow-settle':
      case 'drink':
      case 'sit-into-seat':
      case 'grip-wheel-start':
      case 'drive-away':
      case 'drive': {
        const leanFwd = req.action === 'scoop-food' ? 0.14 : req.action === 'bite-and-chew' ? 0.08 : 0.04;
        pose.hipsOffset = [0, -0.37, 0];
        pose.hipL = [-1.46, 0, 0.05];
        pose.hipR = [-1.46, 0, -0.05];
        pose.kneeBendL = 1.46;
        pose.kneeBendR = 1.46;
        pose.spineRotation = [leanFwd + breath * 0.015, sway * 0.025, 0];
        pose.chestRotation = [breath * 0.018, 0, 0];
        pose.shoulderL = [-0.24, 0.06, -0.08];
        pose.elbowBendL = 0.72;
        pose.shoulderR = [-0.28, -0.06, 0.08];
        pose.elbowBendR = 0.78;
        break;
      }

      case 'talk':
      case 'gesture':
      case 'point': {
        const g1 = Math.sin(t * 2.6 + seed);
        const g2 = Math.cos(t * 1.9 + seed * 0.7);
        pose.hipsOffset = [sway * 0.016, 0, 0];
        pose.spineRotation = [0.03 + breath * 0.018, sway * 0.04, -sway * 0.012];
        pose.chestRotation = [breath * 0.02, g2 * 0.04, 0];
        pose.shoulderL = [-0.22 + g1 * 0.14, 0.08, -0.14];
        pose.elbowBendL = 0.65 + Math.max(0, g1) * 0.45;
        pose.shoulderR = req.action === 'point'
          ? [-1.15, -0.1, 0.05]
          : [-0.36 + g2 * 0.22, -0.1, 0.16];
        pose.elbowBendR = req.action === 'point' ? 0.15 : 0.75 + Math.max(0, -g2) * 0.42;
        break;
      }

      case 'listen':
      case 'react':
      case 'weight-shift': {
        const nod = Math.sin(t * 2.1 + seed) * 0.04;
        pose.hipsOffset = [sway * 0.02, 0, 0];
        pose.spineRotation = [-0.02 + breath * 0.015, sway * 0.03, 0];
        pose.headRotation = [nod, sway * 0.04, 0];
        pose.shoulderL = [-0.05, 0, -0.07 - breath * 0.01];
        pose.shoulderR = [-0.05, 0, 0.07 + breath * 0.01];
        pose.elbowBendL = 0.28;
        pose.elbowBendR = 0.28;
        break;
      }

      case 'catch':
      case 'intercept-contact':
      case 'grab':
      case 'push':
      case 'pull':
      case 'fight': {
        const lunge = Math.sin(u * Math.PI);
        pose.hipsOffset = [0, -0.05 * lunge, 0];
        pose.spineRotation = [0.22 * lunge, -0.12 * lunge, 0];
        pose.hipL = [-0.38 * lunge, 0, 0.04];
        pose.hipR = [0.3 * lunge, 0, -0.04];
        pose.kneeBendL = 0.42 * lunge + 0.08;
        pose.kneeBendR = 0.25 * lunge + 0.06;
        pose.shoulderR = [-1.15 * lunge, -0.18, 0.08];
        pose.elbowBendR = 0.35;
        pose.shoulderL = [-0.75 * lunge, 0.15, -0.12];
        pose.elbowBendL = 0.52;
        break;
      }

      case 'dodge':
      case 'fall':
      case 'momentum-reaction': {
        const recoil = Math.sin(u * Math.PI);
        pose.hipsOffset = [0, -0.08 * recoil, 0];
        pose.spineRotation = [-0.18 * recoil, 0.24 * recoil, 0.08 * recoil];
        pose.shoulderL = [-0.45 * recoil, 0.2, -0.25];
        pose.shoulderR = [-0.35 * recoil, -0.2, 0.25];
        pose.elbowBendL = 0.7;
        pose.elbowBendR = 0.7;
        break;
      }

      case 'carry':
      case 'hold': {
        pose.hipsOffset = [sway * 0.012, 0, 0];
        pose.spineRotation = [-0.04 + breath * 0.012, 0, 0];
        pose.shoulderL = [-0.48, 0.18, -0.1];
        pose.shoulderR = [-0.48, -0.18, 0.1];
        pose.elbowBendL = 1.05;
        pose.elbowBendR = 1.05;
        break;
      }

      case 'climb': {
        const step = Math.sin(t * 3.4);
        pose.spineRotation = [0.15, 0, 0];
        pose.hipL = [-0.7 - step * 0.35, 0, 0];
        pose.hipR = [-0.7 + step * 0.35, 0, 0];
        pose.kneeBendL = 0.95;
        pose.kneeBendR = 0.95;
        pose.shoulderL = [-1.5 + step * 0.45, 0, -0.1];
        pose.shoulderR = [-1.5 - step * 0.45, 0, 0.1];
        pose.elbowBendL = 0.85;
        pose.elbowBendR = 0.85;
        break;
      }

      default: {
        // Idle / breath / stand / look
        pose.hipsOffset = [sway * 0.013, 0, 0];
        pose.spineRotation = [breath * 0.014, sway * 0.015, -sway * 0.01];
        pose.chestRotation = [breath * 0.018, 0, 0];
        pose.shoulderL = [0, 0, -0.065 - breath * 0.012];
        pose.shoulderR = [0, 0, 0.065 + breath * 0.012];
        pose.elbowBendL = 0.16;
        pose.elbowBendR = 0.16;
        break;
      }
    }

    return pose;
  }
}
