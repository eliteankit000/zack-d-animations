/**
 * StateEvaluator.ts
 * Deterministic pure-function timeline state evaluation for characters, objects,
 * environments, lighting, and custom narrative channels.
 */

import { evaluateScalarTrack, evaluateVec3Track, type Keyframe } from '../core/TimelineEngine.js';

export interface EntityAnimationChannel {
  id: string;
  positionTrack?: Keyframe<[number, number, number]>[];
  rotationTrack?: Keyframe<[number, number, number]>[];
  scaleTrack?: Keyframe<[number, number, number]>[];
  scalarParams?: Record<string, Keyframe<number>[]>;
}

export interface EvaluatedEntityTransform {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  params: Record<string, number>;
}

export class StateEvaluator {
  public static evaluateChannel(channel: EntityAnimationChannel, timeSec: number): EvaluatedEntityTransform {
    const params: Record<string, number> = {};
    if (channel.scalarParams) {
      for (const [k, track] of Object.entries(channel.scalarParams)) {
        params[k] = evaluateScalarTrack(track, timeSec, 0);
      }
    }
    return {
      position: channel.positionTrack ? evaluateVec3Track(channel.positionTrack, timeSec) : undefined,
      rotation: channel.rotationTrack ? evaluateVec3Track(channel.rotationTrack, timeSec) : undefined,
      scale: channel.scaleTrack ? evaluateVec3Track(channel.scaleTrack, timeSec) : undefined,
      params,
    };
  }
}
