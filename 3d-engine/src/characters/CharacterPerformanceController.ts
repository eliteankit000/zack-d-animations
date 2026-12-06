/**
 * CharacterPerformanceController.ts
 * Master actor-performance coordinator binding BodyAnimationController,
 * MotionRetargetingController, FacialExpressionController, EyeGazeController,
 * IKController, and SecondaryMotionController for story-driven acting.
 */

import * as THREE from 'three';
import type { LipSyncSample } from '../core/TimelineEngine.js';
import type { StoryEvent } from '../story/StoryEventPlanner.js';
import { BodyAnimationController } from './BodyAnimationController.js';
import type { RiggedCharacterInstance } from './CharacterDesigner.js';
import { CharacterAnimator, type CharacterAnimationFrame } from './CharacterAnimator.js';
import { FacialExpressionController, type ExpressionCue } from './FacialExpressionController.js';
import { SecondaryMotionController } from '../animation/SecondaryMotionController.js';

export class CharacterPerformanceController {
  public static performEventFrame(options: {
    char: RiggedCharacterInstance;
    event: StoryEvent;
    timeSec: number;
    baseFrame: CharacterAnimationFrame;
    expressionCues?: ExpressionCue[];
    lipSync?: LipSyncSample;
    eyeTargetWorld?: THREE.Vector3;
    windSpeedMps?: number;
    velocityMps?: number;
    accelerationMps2?: number;
  }): void {
    const { char, event, timeSec, baseFrame } = options;
    const span = Math.max(0.05, event.endTime - event.startTime);
    const phaseU = THREE.MathUtils.clamp((timeSec - event.startTime) / span, 0, 1);

    const frame: CharacterAnimationFrame = {
      ...baseFrame,
      actionKind: event.actionType,
      actionPhaseU: phaseU,
    };

    // Merge secondary torso/breath motion into explicit pose
    frame.pose = SecondaryMotionController.applyToPose({ ...(frame.pose ?? {}) }, {
      timeSec,
      velocityMps: options.velocityMps,
      accelerationMps2: options.accelerationMps2,
      windSpeedMps: options.windSpeedMps,
    });

    CharacterAnimator.evaluate(char, frame, timeSec);

    // Apply smooth expression + chewing/lip-sync + continuous micro-saccade gaze
    if (options.expressionCues && options.expressionCues.length > 0) {
      FacialExpressionController.applyPerformance(char, {
        cues: options.expressionCues,
        timeSec,
        lipSync: options.lipSync ?? frame.expression?.lipSync,
        eyeTargetWorld: options.eyeTargetWorld ?? (frame.lookAtWorld ? new THREE.Vector3(...frame.lookAtWorld) : undefined),
        talking: event.facialExpression.talkingActorId === char.id,
        defaultEmotion: event.emotionalState,
      });
    }

    SecondaryMotionController.applyClothAndAccessories(char, {
      timeSec,
      velocityMps: options.velocityMps,
      windSpeedMps: options.windSpeedMps,
    });
  }

  public static buildExpressionCuesFromEvents(events: StoryEvent[], charId: string): ExpressionCue[] {
    return events
      .filter((e) => e.characterIds.includes(charId))
      .map((e) => ({
        startTime: e.startTime,
        endTime: e.endTime,
        emotion: e.facialExpression.emotion,
        intensity: e.facialExpression.intensity,
        chewStrength: e.facialExpression.chewActive ? 0.92 : 0,
        chewCycleHz: 1.9,
        blinkRate: e.emotionalState === 'fear' || e.emotionalState === 'concentration' ? 0.65 : 1.0,
      }));
  }
}
