/**
 * AnimationDirector.ts
 * Unified coordinator orchestrating character locomotion/gestures/lip-sync,
 * object articulation, environment motion, and deterministic physics evaluation.
 */

import { CharacterAnimator, type CharacterAnimationFrame } from '../characters/CharacterAnimator.js';
import type { RiggedCharacterInstance } from '../characters/CharacterDesigner.js';
import type { TimelineEngine } from '../core/TimelineEngine.js';
import type { ObjectInstance } from '../objects/ObjectDesigner.js';
import type { PhysicsEngine } from '../physics/PhysicsEngine.js';
import { MotionEngine } from './MotionEngine.js';

export type CharacterFrameEvaluator = (timeSec: number, timeline: TimelineEngine) => CharacterAnimationFrame;
export type ObjectParamEvaluator = (timeSec: number, timeline: TimelineEngine) => Record<string, number>;

export class AnimationDirector {
  public readonly motion = new MotionEngine();
  private readonly charEvaluators = new Map<string, { char: RiggedCharacterInstance; evalFn: CharacterFrameEvaluator }>();
  private readonly objEvaluators = new Map<string, { obj: ObjectInstance; evalFn: ObjectParamEvaluator }>();
  private customEvaluators: Array<(timeSec: number, timeline: TimelineEngine) => void> = [];

  public bindCharacter(char: RiggedCharacterInstance, evalFn: CharacterFrameEvaluator): void {
    this.motion.claimOwnership(char.id, 'character-animator');
    this.charEvaluators.set(char.id, { char, evalFn });
  }

  public bindObjectAnimation(obj: ObjectInstance, evalFn: ObjectParamEvaluator): void {
    this.motion.claimOwnership(obj.id, 'procedural');
    this.objEvaluators.set(obj.id, { obj, evalFn });
  }

  public addCustomEvaluator(fn: (timeSec: number, timeline: TimelineEngine) => void): void {
    this.customEvaluators.push(fn);
  }

  public evaluateAt(timeSec: number, timeline: TimelineEngine, physics?: PhysicsEngine): void {
    // 1. Cached fixed-step Rapier physics poses
    if (physics) {
      physics.evaluateAt(timeSec);
    }

    // 2. Deterministic keyframe & paused GSAP tracks
    const trackParams = this.motion.evaluateAt(timeSec);

    // 3. Object articulated animations
    for (const [id, { obj, evalFn }] of this.objEvaluators) {
      const params = { ...(trackParams.get(id) ?? {}), ...evalFn(timeSec, timeline) };
      obj.animate(timeSec, params);
    }

    // 4. Character locomotion, IK, expressions, and automatic word-level lip-sync
    const lip = timeline.lipSyncAt(timeSec);
    for (const { char, evalFn } of this.charEvaluators.values()) {
      const frame = evalFn(timeSec, timeline);
      if (char.blueprint.voiceAssociation && !frame.expression?.lipSync) {
        frame.expression = {
          emotions: { [char.blueprint.personalityProfile.defaultExpression]: 1 },
          ...(frame.expression ?? {}),
          lipSync: lip,
        };
      }
      CharacterAnimator.evaluate(char, frame, timeSec);
    }

    // 5. Custom interactions (e.g. handoffs, fluid streams, physiological effects)
    for (const fn of this.customEvaluators) {
      fn(timeSec, timeline);
    }
  }
}
