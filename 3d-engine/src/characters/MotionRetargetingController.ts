/**
 * MotionRetargetingController.ts
 * Validates skeletal rig compatibility, strips root XZ drift while extracting natural stride length,
 * and retargets external GLB AnimationClips (e.g., ReadyPlayerMe / Mixamo) onto compatible rigs.
 */

import * as THREE from 'three';
import type { RiggedCharacterInstance } from './CharacterDesigner.js';

export interface SkeletonValidationReport {
  compatible: boolean;
  archetype: 'rpm-mixamo' | 'mpfb' | 'procedural' | 'unknown';
  matchedCoreBones: number;
  missingBones: string[];
  mappedTracks: number;
}

const CANONICAL_BONE_ALIASES: Record<string, string[]> = {
  hips: ['Hips', 'mixamorigHips', 'pelvis', 'hip'],
  spine: ['Spine', 'mixamorigSpine', 'spine01', 'b_Spine01_02'],
  spine1: ['Spine1', 'mixamorigSpine1', 'spine02'],
  spine2: ['Spine2', 'mixamorigSpine2', 'chest', 'spine03', 'b_Spine02_03'],
  neck: ['Neck', 'mixamorigNeck', 'neck01', 'b_Neck_04'],
  head: ['Head', 'mixamorigHead', 'head', 'b_Head_05'],
  leftshoulder: ['LeftShoulder', 'mixamorigLeftShoulder'],
  leftarm: ['LeftArm', 'mixamorigLeftArm', 'upperarm01.L'],
  leftforearm: ['LeftForeArm', 'mixamorigLeftForeArm', 'lowerarm01.L'],
  lefthand: ['LeftHand', 'mixamorigLeftHand', 'hand.L', 'wristL'],
  rightshoulder: ['RightShoulder', 'mixamorigRightShoulder'],
  rightarm: ['RightArm', 'mixamorigRightArm', 'upperarm01.R'],
  rightforearm: ['RightForeArm', 'mixamorigRightForeArm', 'lowerarm01.R'],
  righthand: ['RightHand', 'mixamorigRightHand', 'hand.R', 'wristR'],
  leftupleg: ['LeftUpLeg', 'mixamorigLeftUpLeg', 'thigh.L'],
  leftleg: ['LeftLeg', 'mixamorigLeftLeg', 'shin.L'],
  leftfoot: ['LeftFoot', 'mixamorigLeftFoot', 'foot.L'],
  lefttoebase: ['LeftToeBase', 'mixamorigLeftToeBase'],
  rightupleg: ['RightUpLeg', 'mixamorigRightUpLeg', 'thigh.R'],
  rightleg: ['RightLeg', 'mixamorigRightLeg', 'shin.R'],
  rightfoot: ['RightFoot', 'mixamorigRightFoot', 'foot.R'],
  righttoebase: ['RightToeBase', 'mixamorigRightToeBase'],
};

function normalizeBoneKey(raw: string): string {
  return raw.toLowerCase().replace(/^mixamorig:?/, '').replace(/[^a-z0-9]/g, '');
}

export class MotionRetargetingController {
  public static validateRig(char: RiggedCharacterInstance): SkeletonValidationReport {
    const sk = char.rig.skeleton;
    const missing: string[] = [];
    if (!sk.hips) missing.push('hips');
    if (!sk.spine) missing.push('spine');
    if (!sk.head) missing.push('head');
    if (!sk.armL) missing.push('armL');
    if (!sk.armR) missing.push('armR');
    if (!sk.legL) missing.push('legL');
    if (!sk.legR) missing.push('legR');

    const hasRpmHips = sk.bonesByName.has('Hips') || sk.bonesByName.has('mixamorigHips');
    const archetype: SkeletonValidationReport['archetype'] = hasRpmHips
      ? 'rpm-mixamo'
      : sk.bonesByName.has('b_Hip_01')
        ? 'mpfb'
        : char.assetSource === 'procedural-primitive-fallback'
          ? 'procedural'
          : 'unknown';

    const matchedCoreBones = 7 - missing.length;
    return {
      compatible: matchedCoreBones >= 6,
      archetype,
      matchedCoreBones,
      missingBones: missing,
      mappedTracks: 0,
    };
  }

  /** Estimate natural clip forward speed / stride from root-motion Hips Z track before stripping XZ drift. */
  public static extractClipStrideInfo(clip: THREE.AnimationClip): { durationSec: number; estimatedStrideM: number } {
    let maxZ = 0;
    let minZ = 0;
    for (const tr of clip.tracks) {
      if (tr.name.endsWith('.position') && /(hips|pelvis|root)/i.test(tr.name)) {
        const v = tr.values;
        for (let i = 2; i < v.length; i += 3) {
          maxZ = Math.max(maxZ, v[i]);
          minZ = Math.min(minZ, v[i]);
        }
      }
    }
    const spanZ = maxZ - minZ;
    const isRun = /run|jog|sprint/i.test(clip.name);
    const fallbackStride = isRun ? 2.1 : 1.38;
    return {
      durationSec: Math.max(0.05, clip.duration),
      estimatedStrideM: spanZ > 0.25 ? spanZ : fallbackStride,
    };
  }

  /**
   * Retarget and register an external AnimationClip (e.g. RPM M_Walk_001, M_Run_001, M_Talking_001)
   * onto a target character's skeleton after validating bone matches.
   */
  public static attachRetargetedClip(
    char: RiggedCharacterInstance,
    clip: THREE.AnimationClip,
    aliasName?: string,
    options: { stripRootXZ?: boolean } = { stripRootXZ: true }
  ): { attached: boolean; mappedTracks: number; strideM: number } {
    if (!char.mixer || !char.actions) {
      const rootTarget = char.group.children[0] ?? char.group;
      char.mixer = new THREE.AnimationMixer(rootTarget);
      char.actions = new Map();
    }

    const sk = char.rig.skeleton;
    const normMap = new Map<string, string>();
    for (const [boneName] of sk.bonesByName) {
      normMap.set(normalizeBoneKey(boneName), boneName);
    }

    const retargetedTracks: THREE.KeyframeTrack[] = [];
    for (const rawTrack of clip.tracks) {
      const dotIdx = rawTrack.name.indexOf('.');
      if (dotIdx <= 0) continue;
      const srcNode = rawTrack.name.slice(0, dotIdx);
      const prop = rawTrack.name.slice(dotIdx);
      const normSrc = normalizeBoneKey(srcNode);

      let targetNode: string | undefined = sk.bonesByName.has(srcNode) ? srcNode : normMap.get(normSrc);
      if (!targetNode) {
        const aliases = CANONICAL_BONE_ALIASES[normSrc];
        if (aliases) {
          for (const al of aliases) {
            if (sk.bonesByName.has(al)) {
              targetNode = al;
              break;
            }
            const hit = normMap.get(normalizeBoneKey(al));
            if (hit) {
              targetNode = hit;
              break;
            }
          }
        }
      }
      if (!targetNode) continue;

      const cloned = rawTrack.clone();
      cloned.name = `${targetNode}${prop}`;
      if (options.stripRootXZ !== false && prop === '.position' && /(hips|pelvis|root)/i.test(targetNode)) {
        const x0 = cloned.values[0] ?? 0;
        const z0 = cloned.values[2] ?? 0;
        for (let i = 0; i < cloned.values.length; i += 3) {
          cloned.values[i] = x0;
          cloned.values[i + 2] = z0;
        }
      }
      retargetedTracks.push(cloned);
    }

    if (retargetedTracks.length === 0) {
      return { attached: false, mappedTracks: 0, strideM: 1.35 };
    }

    const strideInfo = this.extractClipStrideInfo(clip);
    const clipName = (aliasName ?? clip.name).toLowerCase();
    const retargetedClip = new THREE.AnimationClip(clipName, clip.duration, retargetedTracks);
    const action = char.mixer.clipAction(retargetedClip);
    char.actions.set(clipName, action);
    if (char.clips) char.clips.push(retargetedClip);

    return {
      attached: true,
      mappedTracks: retargetedTracks.length,
      strideM: strideInfo.estimatedStrideM,
    };
  }
}
