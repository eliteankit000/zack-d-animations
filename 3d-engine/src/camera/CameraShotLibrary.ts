/**
 * CameraShotLibrary.ts
 * Complete 32-shot professional cinematography catalog with spatial offset rules,
 * recommended lenses, and framing geometry relative to character/object anchors.
 */

import * as THREE from 'three';
import type { CinematicFocalLengthMm } from './LensProfileManager.js';

export type CinematicShotType =
  | 'extreme-wide'
  | 'establishing'
  | 'wide'
  | 'full-body'
  | 'medium-wide'
  | 'medium'
  | 'medium-close-up'
  | 'close-up'
  | 'extreme-close-up'
  | 'over-the-shoulder'
  | 'pov'
  | 'two-shot'
  | 'profile'
  | 'low-angle'
  | 'high-angle'
  | 'birds-eye'
  | 'worms-eye'
  | 'tracking'
  | 'dolly'
  | 'push-in'
  | 'pull-out'
  | 'orbit'
  | 'crane'
  | 'pan'
  | 'tilt'
  | 'rack-focus'
  | 'whip-pan'
  | 'handheld'
  | 'follow'
  | 'reaction'
  | 'insert'
  | 'cutaway';

export interface ShotTemplateSpec {
  type: CinematicShotType;
  defaultLensMm: CinematicFocalLengthMm;
  localOffset: [number, number, number]; // relative to subject position + facing yaw (on screen-right or -left)
  lookHeightOffsetM: number;
  heightDescription: string;
}

export const CAMERA_SHOT_LIBRARY: Record<CinematicShotType, ShotTemplateSpec> = {
  'extreme-wide': { type: 'extreme-wide', defaultLensMm: 18, localOffset: [4.5, 3.2, 8.5], lookHeightOffsetM: 1.1, heightDescription: 'high wide overview' },
  establishing: { type: 'establishing', defaultLensMm: 24, localOffset: [3.2, 2.2, 5.4], lookHeightOffsetM: 1.15, heightDescription: 'elevated room/street overview' },
  wide: { type: 'wide', defaultLensMm: 24, localOffset: [2.4, 1.75, 4.4], lookHeightOffsetM: 1.1, heightDescription: 'full scene geography' },
  'full-body': { type: 'full-body', defaultLensMm: 35, localOffset: [1.1, 1.35, 3.2], lookHeightOffsetM: 0.95, heightDescription: 'head-to-toe coverage' },
  'medium-wide': { type: 'medium-wide', defaultLensMm: 35, localOffset: [1.05, 1.48, 2.35], lookHeightOffsetM: 1.22, heightDescription: 'knees-up coverage' },
  medium: { type: 'medium', defaultLensMm: 50, localOffset: [0.75, 1.5, 1.85], lookHeightOffsetM: 1.32, heightDescription: 'waist-up framing' },
  'medium-close-up': { type: 'medium-close-up', defaultLensMm: 85, localOffset: [0.48, 1.56, 1.45], lookHeightOffsetM: 1.48, heightDescription: 'chest-up portrait' },
  'close-up': { type: 'close-up', defaultLensMm: 85, localOffset: [0.32, 1.6, 1.05], lookHeightOffsetM: 1.56, heightDescription: 'face/expression focus' },
  'extreme-close-up': { type: 'extreme-close-up', defaultLensMm: 100, localOffset: [0.16, 1.61, 0.72], lookHeightOffsetM: 1.58, heightDescription: 'eyes/mouth detail' },
  'over-the-shoulder': { type: 'over-the-shoulder', defaultLensMm: 50, localOffset: [0.58, 1.58, -0.78], lookHeightOffsetM: 1.46, heightDescription: 'OTS foreground shoulder framing' },
  pov: { type: 'pov', defaultLensMm: 24, localOffset: [0.0, 1.64, 0.14], lookHeightOffsetM: 1.52, heightDescription: 'first-person eye perspective' },
  'two-shot': { type: 'two-shot', defaultLensMm: 35, localOffset: [1.85, 1.55, 1.95], lookHeightOffsetM: 1.35, heightDescription: 'two interacting actors' },
  profile: { type: 'profile', defaultLensMm: 50, localOffset: [1.95, 1.52, 0.05], lookHeightOffsetM: 1.44, heightDescription: 'clean 90-degree side profile' },
  'low-angle': { type: 'low-angle', defaultLensMm: 24, localOffset: [0.95, 0.58, 2.15], lookHeightOffsetM: 1.35, heightDescription: 'heroic/urgent upward angle' },
  'high-angle': { type: 'high-angle', defaultLensMm: 35, localOffset: [1.1, 2.65, 2.3], lookHeightOffsetM: 1.1, heightDescription: 'vulnerable downward angle' },
  'birds-eye': { type: 'birds-eye', defaultLensMm: 24, localOffset: [0.2, 5.2, 0.8], lookHeightOffsetM: 0.9, heightDescription: 'overhead spatial layout' },
  'worms-eye': { type: 'worms-eye', defaultLensMm: 18, localOffset: [0.65, 0.22, 1.85], lookHeightOffsetM: 1.35, heightDescription: 'ground-level dramatic look up' },
  tracking: { type: 'tracking', defaultLensMm: 35, localOffset: [1.8, 1.52, 1.65], lookHeightOffsetM: 1.32, heightDescription: 'parallel lateral tracking move' },
  dolly: { type: 'dolly', defaultLensMm: 50, localOffset: [0.9, 1.5, 2.4], lookHeightOffsetM: 1.35, heightDescription: 'smooth linear track glide' },
  'push-in': { type: 'push-in', defaultLensMm: 50, localOffset: [0.55, 1.52, 1.75], lookHeightOffsetM: 1.44, heightDescription: 'slow emotional emphasis push' },
  'pull-out': { type: 'pull-out', defaultLensMm: 35, localOffset: [1.2, 1.6, 2.8], lookHeightOffsetM: 1.3, heightDescription: 'revealing environment context' },
  orbit: { type: 'orbit', defaultLensMm: 50, localOffset: [1.4, 1.55, 1.7], lookHeightOffsetM: 1.38, heightDescription: 'gentle arc around subject' },
  crane: { type: 'crane', defaultLensMm: 35, localOffset: [2.2, 2.45, 3.4], lookHeightOffsetM: 1.25, heightDescription: 'sweeping vertical reveal' },
  pan: { type: 'pan', defaultLensMm: 35, localOffset: [2.0, 1.55, 2.2], lookHeightOffsetM: 1.35, heightDescription: 'pivoting horizontal follow' },
  tilt: { type: 'tilt', defaultLensMm: 35, localOffset: [1.2, 1.1, 2.4], lookHeightOffsetM: 1.35, heightDescription: 'vertical reveal tilt' },
  'rack-focus': { type: 'rack-focus', defaultLensMm: 85, localOffset: [0.85, 1.55, 1.55], lookHeightOffsetM: 1.48, heightDescription: 'foreground-to-background focus shift' },
  'whip-pan': { type: 'whip-pan', defaultLensMm: 35, localOffset: [1.6, 1.55, 2.1], lookHeightOffsetM: 1.4, heightDescription: 'energetic motivated transition' },
  handheld: { type: 'handheld', defaultLensMm: 50, localOffset: [0.78, 1.52, 1.55], lookHeightOffsetM: 1.42, heightDescription: 'subtle organic documentary presence' },
  follow: { type: 'follow', defaultLensMm: 35, localOffset: [-0.85, 1.62, -2.1], lookHeightOffsetM: 1.38, heightDescription: 'rear three-quarter follow' },
  reaction: { type: 'reaction', defaultLensMm: 85, localOffset: [-0.36, 1.6, 1.15], lookHeightOffsetM: 1.54, heightDescription: 'reverse reaction portrait' },
  insert: { type: 'insert', defaultLensMm: 100, localOffset: [0.42, 1.12, 0.65], lookHeightOffsetM: 0.78, heightDescription: 'tight object/hand action detail' },
  cutaway: { type: 'cutaway', defaultLensMm: 50, localOffset: [1.6, 1.5, 2.0], lookHeightOffsetM: 1.1, heightDescription: 'contextual environmental detail' },
};

export class CameraShotLibrary {
  public static getTemplate(type: CinematicShotType): ShotTemplateSpec {
    return CAMERA_SHOT_LIBRARY[type] ?? CAMERA_SHOT_LIBRARY.medium;
  }

  public static listTypes(): CinematicShotType[] {
    return Object.keys(CAMERA_SHOT_LIBRARY) as CinematicShotType[];
  }

  /** Compute world camera position and lookAt from a shot template, subject anchor, facing yaw, and screen-side sign (+1 or -1). */
  public static computeWorldPlacement(
    type: CinematicShotType,
    subjectPos: THREE.Vector3,
    subjectYawRad: number,
    screenSideSign: 1 | -1 = 1
  ): { position: [number, number, number]; lookAt: [number, number, number]; focalLengthMm: CinematicFocalLengthMm } {
    const spec = this.getTemplate(type);
    const local = new THREE.Vector3(
      spec.localOffset[0] * screenSideSign,
      spec.localOffset[1],
      spec.localOffset[2]
    );
    local.applyAxisAngle(new THREE.Vector3(0, 1, 0), subjectYawRad);
    const worldPos = subjectPos.clone().add(local);
    const lookPos = subjectPos.clone().add(new THREE.Vector3(0, spec.lookHeightOffsetM, 0));
    return {
      position: [worldPos.x, worldPos.y, worldPos.z],
      lookAt: [lookPos.x, lookPos.y, lookPos.z],
      focalLengthMm: spec.defaultLensMm,
    };
  }
}
