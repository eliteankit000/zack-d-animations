/**
 * LensProfileManager.ts
 * Configurable full-frame 35mm cinematic lens profiles (18mm..135mm)
 * providing vertical FOV, recommended DOF aperture, maxBlur, and shot suitability.
 */

import { focalLengthToVerticalFov } from './CameraPath.js';

export type CinematicFocalLengthMm = 18 | 24 | 35 | 50 | 85 | 100 | 135;

export interface LensProfile {
  focalLengthMm: CinematicFocalLengthMm;
  label: string;
  defaultAperture: number;
  defaultMaxBlur: number;
  handheldNoiseScale: number;
  bestUse: string;
}

export const LENS_PROFILES: Record<CinematicFocalLengthMm, LensProfile> = {
  18: {
    focalLengthMm: 18,
    label: '18mm Ultra-Wide',
    defaultAperture: 0.0005,
    defaultMaxBlur: 0.003,
    handheldNoiseScale: 0.4,
    bestUse: 'Extreme wide establishing architecture & interiors',
  },
  24: {
    focalLengthMm: 24,
    label: '24mm Wide-Angle',
    defaultAperture: 0.0007,
    defaultMaxBlur: 0.004,
    handheldNoiseScale: 0.55,
    bestUse: 'Establishing streets, dynamic low angles & room geography',
  },
  35: {
    focalLengthMm: 35,
    label: '35mm Cinematic Standard',
    defaultAperture: 0.001,
    defaultMaxBlur: 0.0055,
    handheldNoiseScale: 0.75,
    bestUse: 'Tracking shots, medium-wide coverage & continuous takes',
  },
  50: {
    focalLengthMm: 50,
    label: '50mm Natural Perspective',
    defaultAperture: 0.0014,
    defaultMaxBlur: 0.0068,
    handheldNoiseScale: 0.9,
    bestUse: 'Medium shots, two-shots & over-the-shoulder coverage',
  },
  85: {
    focalLengthMm: 85,
    label: '85mm Portrait',
    defaultAperture: 0.0021,
    defaultMaxBlur: 0.0085,
    handheldNoiseScale: 1.0,
    bestUse: 'Close-ups, facial emotion, reaction shots & intimate dialogue',
  },
  100: {
    focalLengthMm: 100,
    label: '100mm Macro / Detail',
    defaultAperture: 0.0024,
    defaultMaxBlur: 0.0095,
    handheldNoiseScale: 0.5,
    bestUse: 'Insert detail shots (cutlery, hands, door handles, clues)',
  },
  135: {
    focalLengthMm: 135,
    label: '135mm Telephoto',
    defaultAperture: 0.0026,
    defaultMaxBlur: 0.01,
    handheldNoiseScale: 1.1,
    bestUse: 'Compressed pursuit tracking & isolated surveillance framing',
  },
};

export class LensProfileManager {
  public static getProfile(focalMm: number): LensProfile {
    const supported: CinematicFocalLengthMm[] = [18, 24, 35, 50, 85, 100, 135];
    let nearest = supported[2];
    let bestDiff = Infinity;
    for (const s of supported) {
      const diff = Math.abs(s - focalMm);
      if (diff < bestDiff) {
        bestDiff = diff;
        nearest = s;
      }
    }
    return LENS_PROFILES[nearest];
  }

  public static getVerticalFovDeg(focalMm: number, aspect = 16 / 9): number {
    return focalLengthToVerticalFov(focalMm, aspect);
  }
}
