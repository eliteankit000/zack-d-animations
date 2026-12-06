/**
 * FacialExpressionController.ts
 * High-level smooth facial performance controller blending story emotions,
 * listening/reaction cues, chewing/swallowing phases, and eye gaze cleanly over time.
 */

import * as THREE from 'three';
import { clamp, smootherstep } from '../core/DeterministicRuntime.js';
import type { LipSyncSample } from '../core/TimelineEngine.js';
import type { CanonicalEmotion } from '../story/ScriptSemanticAnalyzer.js';
import type { RiggedCharacterInstance } from './CharacterDesigner.js';
import { FacialAnimationEngine, type FacialEmotion, type FacialExpressionState } from './FacialAnimation.js';
import { EyeGazeController } from './EyeGazeController.js';

export interface ExpressionCue {
  startTime: number;
  endTime: number;
  emotion: CanonicalEmotion | FacialEmotion;
  intensity: number;
  secondaryEmotion?: CanonicalEmotion | FacialEmotion;
  secondaryIntensity?: number;
  blinkRate?: number;
  chewCycleHz?: number;
  chewStrength?: number;
}

export class FacialExpressionController {
  public static evaluateCuesAt(
    cues: ExpressionCue[],
    timeSec: number,
    defaultEmotion: CanonicalEmotion = 'neutral'
  ): {
    emotions: Partial<Record<FacialEmotion, number>>;
    blinkRate: number;
    chewPhase?: number;
    chewStrength: number;
    swallowPulse: number;
  } {
    if (cues.length === 0) {
      return {
        emotions: { [defaultEmotion]: 1.0 },
        blinkRate: 1.0,
        chewStrength: 0,
        swallowPulse: 0,
      };
    }

    const emotions: Partial<Record<FacialEmotion, number>> = {};
    let blinkRate = 1.0;
    let chewStrength = 0;
    let chewPhase: number | undefined;
    let swallowPulse = 0;
    const transitionPad = 0.35;

    for (const cue of cues) {
      if (timeSec < cue.startTime - transitionPad || timeSec > cue.endTime + transitionPad) continue;
      const inW = smootherstep(cue.startTime - transitionPad, cue.startTime + 0.15, timeSec);
      const outW = 1 - smootherstep(cue.endTime - 0.15, cue.endTime + transitionPad, timeSec);
      const w = clamp(Math.min(inW, outW), 0, 1);
      if (w <= 0.001) continue;

      const e1 = cue.emotion as FacialEmotion;
      emotions[e1] = Math.max(emotions[e1] ?? 0, cue.intensity * w);
      if (cue.secondaryEmotion && cue.secondaryIntensity) {
        const e2 = cue.secondaryEmotion as FacialEmotion;
        emotions[e2] = Math.max(emotions[e2] ?? 0, cue.secondaryIntensity * w);
      }
      if (cue.blinkRate != null) blinkRate = cue.blinkRate;
      if (cue.chewStrength && cue.chewStrength > 0) {
        chewStrength = Math.max(chewStrength, cue.chewStrength * w);
        const hz = cue.chewCycleHz ?? 1.85;
        chewPhase = ((timeSec - cue.startTime) * hz) % 1;
        // Swallow pulse in last 15% of eating beat
        const u = clamp((timeSec - cue.startTime) / Math.max(0.1, cue.endTime - cue.startTime), 0, 1);
        if (u > 0.82) {
          swallowPulse = Math.sin(((u - 0.82) / 0.18) * Math.PI);
        }
      }
    }

    if (Object.keys(emotions).length === 0) {
      emotions[defaultEmotion] = 0.75;
    }
    return { emotions, blinkRate, chewPhase, chewStrength, swallowPulse };
  }

  public static applyPerformance(
    char: RiggedCharacterInstance,
    options: {
      cues: ExpressionCue[];
      timeSec: number;
      lipSync?: LipSyncSample;
      eyeTargetWorld?: THREE.Vector3;
      talking?: boolean;
      defaultEmotion?: CanonicalEmotion;
    }
  ): void {
    const evalCue = this.evaluateCuesAt(options.cues, options.timeSec, options.defaultEmotion ?? 'neutral');
    const gaze = EyeGazeController.computeGazeExpressionFields(char, {
      targetWorld: options.eyeTargetWorld,
      microSaccadeStrength: 0.45,
    });

    const state: FacialExpressionState = {
      emotions: evalCue.emotions,
      blink: true,
      blinkRate: evalCue.blinkRate,
      lipSync: options.lipSync,
      talking: options.talking,
      chewPhase: evalCue.chewPhase,
      chewStrength: evalCue.chewStrength,
      swallowPulse: evalCue.swallowPulse,
      eyeTargetWorld: gaze.eyeTargetWorld,
      lookAngles: gaze.lookAngles,
      microMovementStrength: gaze.microMovementStrength,
    };

    FacialAnimationEngine.apply(char.facialTargets, state, options.timeSec);
  }
}
