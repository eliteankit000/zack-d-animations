/**
 * StoryEventPlanner.ts
 * Converts semantic phrase analyses + word timings into the complete production hierarchy:
 * SCRIPT -> SENTENCES -> SEMANTIC PHRASES -> STORY EVENTS -> CHARACTER ACTIONS
 * -> BODY ANIMATION -> FACIAL PERFORMANCE -> ENVIRONMENTAL EVENTS -> CAMERA EVENTS -> SOUND EVENTS.
 * Decomposes high-level actions into physically believable multi-step action beats
 * with natural anticipation before and follow-through after spoken phrases.
 */

import { clamp } from '../core/DeterministicRuntime.js';
import type {
  CanonicalEmotion,
  PhysicalActionKind,
  ScriptSemanticPlan,
  SemanticPhraseAnalysis,
} from './ScriptSemanticAnalyzer.js';
import type { MappedPhraseTiming } from './WordTimestampMapper.js';

export interface StoryCameraInstruction {
  shotType:
    | 'establishing'
    | 'wide'
    | 'full-body'
    | 'medium-wide'
    | 'medium'
    | 'medium-close-up'
    | 'close-up'
    | 'over-the-shoulder'
    | 'two-shot'
    | 'low-angle'
    | 'tracking'
    | 'insert'
    | 'reaction'
    | 'pull-out';
  lensMm: 18 | 24 | 35 | 50 | 85 | 100 | 135;
  subjectId: string;
  secondarySubjectId?: string;
  allowCut: boolean;
  movement: 'static' | 'push-in' | 'pull-out' | 'track' | 'pan-tilt' | 'orbit' | 'handheld-subtle';
  framingNote: string;
}

export interface StoryEvent {
  id: string;
  phraseId: string;
  startFrame: number;
  endFrame: number;
  startTime: number;
  endTime: number;
  characterIds: string[];
  objectIds: string[];
  locationId: string;
  actionType:
    | PhysicalActionKind
    | 'approach'
    | 'decelerate'
    | 'reach-handle'
    | 'grasp-handle'
    | 'open-hinge'
    | 'adjust-body'
    | 'cross-threshold'
    | 'close-hinge'
    | 'reveal-interior'
    | 'look-at-plate'
    | 'scoop-food'
    | 'lift-utensil'
    | 'bite-and-chew'
    | 'swallow-settle'
    | 'suspect-flee'
    | 'officer-accelerate'
    | 'pursuit-close-gap'
    | 'intercept-contact'
    | 'momentum-reaction'
    | 'settle-restraint'
    | 'sit-into-seat'
    | 'grip-wheel-start'
    | 'drive-away';
  actionParams: Record<string, string | number | boolean>;
  emotionalState: CanonicalEmotion;
  facialExpression: {
    emotion: CanonicalEmotion;
    intensity: number;
    eyeTargetId?: string;
    chewActive?: boolean;
    talkingActorId?: string;
  };
  cameraInstructions: StoryCameraInstruction;
  environmentalEffects: string[];
  soundEvents: Array<{ type: string; offsetRatio: number; gain: number; followId?: string }>;
  precedingEventIds: string[];
  followingEventIds: string[];
}

export interface StoryProductionPlan {
  semantic: ScriptSemanticPlan;
  durationSec: number;
  fps: number;
  events: StoryEvent[];
}

interface SubBeatTemplate {
  weight: number;
  actionType: StoryEvent['actionType'];
  shotType: StoryCameraInstruction['shotType'];
  lensMm: StoryCameraInstruction['lensMm'];
  movement: StoryCameraInstruction['movement'];
  allowCut: boolean;
  emotionOverride?: CanonicalEmotion;
  intensity: number;
  chewActive?: boolean;
  sounds: Array<{ type: string; offsetRatio: number; gain: number }>;
  params: Record<string, string | number | boolean>;
}

function buildSubBeatsForPhrase(
  phrase: SemanticPhraseAnalysis,
  semantic: ScriptSemanticPlan
): SubBeatTemplate[] {
  const actorId = phrase.primaryActorId;

  // Multi-step restaurant eating choreography (never a static fork pose!)
  if (phrase.action === 'eat') {
    return [
      {
        weight: 0.14,
        actionType: 'look-at-plate',
        shotType: 'establishing',
        lensMm: 24,
        movement: 'push-in',
        allowCut: false,
        emotionOverride: 'concentration',
        intensity: 0.55,
        sounds: [{ type: 'restaurant-ambience', offsetRatio: 0, gain: 0.25 }],
        params: { actorId, targetId: 'ceramic_plate', phase: 'establish-and-look' },
      },
      {
        weight: 0.16,
        actionType: 'reach',
        shotType: 'medium-wide',
        lensMm: 35,
        movement: 'track',
        allowCut: true,
        emotionOverride: 'concentration',
        intensity: 0.6,
        sounds: [{ type: 'chair-creak', offsetRatio: 0.2, gain: 0.22 }],
        params: { actorId, targetId: 'utensil_fork', phase: 'reach-utensil' },
      },
      {
        weight: 0.16,
        actionType: 'scoop-food',
        shotType: 'insert',
        lensMm: 85,
        movement: 'push-in',
        allowCut: true,
        emotionOverride: 'concentration',
        intensity: 0.65,
        sounds: [{ type: 'cutlery-clink', offsetRatio: 0.35, gain: 0.45 }],
        params: { actorId, targetId: 'ceramic_plate', phase: 'grasp-and-scoop' },
      },
      {
        weight: 0.16,
        actionType: 'lift-utensil',
        shotType: 'over-the-shoulder',
        lensMm: 50,
        movement: 'push-in',
        allowCut: true,
        emotionOverride: 'happy',
        intensity: 0.45,
        sounds: [{ type: 'cloth-rustle', offsetRatio: 0.4, gain: 0.2 }],
        params: { actorId, targetId: 'mouth', phase: 'lift-to-mouth' },
      },
      {
        weight: 0.22,
        actionType: 'bite-and-chew',
        shotType: 'medium-close-up',
        lensMm: 85,
        movement: 'push-in',
        allowCut: true,
        emotionOverride: 'happy',
        intensity: 0.65,
        chewActive: true,
        sounds: [{ type: 'chew-soft', offsetRatio: 0.3, gain: 0.32 }],
        params: { actorId, targetId: 'mouth', phase: 'bite-and-chew' },
      },
      {
        weight: 0.16,
        actionType: 'swallow-settle',
        shotType: 'close-up',
        lensMm: 85,
        movement: 'pull-out',
        allowCut: true,
        emotionOverride: 'relief',
        intensity: 0.6,
        sounds: [{ type: 'cutlery-clink', offsetRatio: 0.7, gain: 0.28 }],
        params: { actorId, targetId: 'ceramic_plate', phase: 'swallow-and-return' },
      },
    ];
  }

  // Multi-step police pursuit & physical interception
  if (phrase.action === 'catch' || phrase.action === 'chase') {
    const officer = semantic.characters[0]?.id ?? 'char_officer';
    const suspect = semantic.characters[1]?.id ?? 'char_suspect';
    return [
      {
        weight: 0.16,
        actionType: 'suspect-flee',
        shotType: 'establishing',
        lensMm: 24,
        movement: 'track',
        allowCut: false,
        emotionOverride: 'fear',
        intensity: 0.85,
        sounds: [{ type: 'street-ambience', offsetRatio: 0, gain: 0.25 }, { type: 'footsteps-fast', offsetRatio: 0.1, gain: 0.45 }],
        params: { actorId: officer, targetId: suspect, phase: 'spot-and-flee' },
      },
      {
        weight: 0.24,
        actionType: 'officer-accelerate',
        shotType: 'tracking',
        lensMm: 35,
        movement: 'track',
        allowCut: true,
        emotionOverride: 'concentration',
        intensity: 0.9,
        sounds: [{ type: 'footsteps-fast', offsetRatio: 0.2, gain: 0.55 }],
        params: { actorId: officer, targetId: suspect, phase: 'pursuit' },
      },
      {
        weight: 0.18,
        actionType: 'pursuit-close-gap',
        shotType: 'low-angle',
        lensMm: 35,
        movement: 'track',
        allowCut: true,
        emotionOverride: 'fear',
        intensity: 0.92,
        sounds: [{ type: 'footsteps-fast', offsetRatio: 0.15, gain: 0.6 }],
        params: { actorId: officer, targetId: suspect, phase: 'close-gap' },
      },
      {
        weight: 0.22,
        actionType: 'intercept-contact',
        shotType: 'medium-close-up',
        lensMm: 50,
        movement: 'handheld-subtle',
        allowCut: true,
        emotionOverride: 'anger',
        intensity: 0.78,
        sounds: [{ type: 'scuffle-grab', offsetRatio: 0.25, gain: 0.65 }, { type: 'cloth-rustle', offsetRatio: 0.35, gain: 0.45 }],
        params: { actorId: officer, targetId: suspect, phase: 'grab-shoulder-arm' },
      },
      {
        weight: 0.2,
        actionType: 'settle-restraint',
        shotType: 'two-shot',
        lensMm: 50,
        movement: 'pull-out',
        allowCut: true,
        emotionOverride: 'fear',
        intensity: 0.85,
        sounds: [{ type: 'cloth-rustle', offsetRatio: 0.4, gain: 0.32 }],
        params: { actorId: officer, targetId: suspect, phase: 'arrest-stabilize' },
      },
    ];
  }

  // Multi-step doorway opening & entry (exact 10-beat fidelity when paired with walk-inside)
  if (phrase.action === 'open-door' || phrase.action === 'enter-room') {
    return [
      {
        weight: 0.2,
        actionType: 'approach',
        shotType: 'medium-wide',
        lensMm: 35,
        movement: 'track',
        allowCut: false,
        intensity: 0.4,
        sounds: [{ type: 'footsteps', offsetRatio: 0.1, gain: 0.4 }],
        params: { actorId, targetId: 'entry_door', phase: 'approach-and-decelerate' },
      },
      {
        weight: 0.2,
        actionType: 'reach-handle',
        shotType: 'insert',
        lensMm: 85,
        movement: 'push-in',
        allowCut: true,
        intensity: 0.5,
        sounds: [{ type: 'door-latch', offsetRatio: 0.6, gain: 0.5 }],
        params: { actorId, targetId: 'entry_door', phase: 'reach-and-grasp-handle' },
      },
      {
        weight: 0.25,
        actionType: 'open-hinge',
        shotType: 'over-the-shoulder',
        lensMm: 50,
        movement: 'track',
        allowCut: true,
        intensity: 0.5,
        sounds: [{ type: 'door-creak', offsetRatio: 0.2, gain: 0.42 }],
        params: { actorId, targetId: 'entry_door', phase: 'swing-door-and-adjust' },
      },
      {
        weight: 0.35,
        actionType: 'cross-threshold',
        shotType: 'medium',
        lensMm: 35,
        movement: 'push-in',
        allowCut: true,
        intensity: 0.45,
        sounds: [{ type: 'footsteps', offsetRatio: 0.2, gain: 0.38 }, { type: 'door-close', offsetRatio: 0.85, gain: 0.35 }],
        params: { actorId, targetId: 'entry_door', phase: 'cross-and-reveal-interior' },
      },
    ];
  }

  // Multi-step vehicle entry and driving away
  if (phrase.action === 'enter-vehicle' || phrase.action === 'drive') {
    return [
      {
        weight: 0.16,
        actionType: 'approach',
        shotType: 'establishing',
        lensMm: 24,
        movement: 'track',
        allowCut: false,
        intensity: 0.45,
        sounds: [{ type: 'footsteps', offsetRatio: 0.15, gain: 0.4 }],
        params: { actorId, targetId: 'sedan_car', phase: 'approach-car' },
      },
      {
        weight: 0.18,
        actionType: 'open-hinge',
        shotType: 'medium-wide',
        lensMm: 35,
        movement: 'push-in',
        allowCut: true,
        intensity: 0.55,
        sounds: [{ type: 'car-door-open', offsetRatio: 0.4, gain: 0.55 }],
        params: { actorId, targetId: 'sedan_door_fl', phase: 'reach-and-open-car-door' },
      },
      {
        weight: 0.24,
        actionType: 'sit-into-seat',
        shotType: 'medium',
        lensMm: 50,
        movement: 'orbit',
        allowCut: true,
        intensity: 0.5,
        sounds: [{ type: 'cloth-rustle', offsetRatio: 0.35, gain: 0.35 }, { type: 'car-door-close', offsetRatio: 0.85, gain: 0.65 }],
        params: { actorId, targetId: 'sedan_car', phase: 'enter-seat-and-close-door' },
      },
      {
        weight: 0.16,
        actionType: 'grip-wheel-start',
        shotType: 'medium-close-up',
        lensMm: 50,
        movement: 'push-in',
        allowCut: true,
        emotionOverride: 'concentration',
        intensity: 0.65,
        sounds: [{ type: 'car-engine-start', offsetRatio: 0.25, gain: 0.65 }],
        params: { actorId, targetId: 'sedan_wheel', phase: 'grip-wheel-ignition' },
      },
      {
        weight: 0.26,
        actionType: 'drive-away',
        shotType: 'tracking',
        lensMm: 35,
        movement: 'track',
        allowCut: true,
        emotionOverride: 'concentration',
        intensity: 0.6,
        sounds: [{ type: 'tire-roll', offsetRatio: 0.1, gain: 0.5 }],
        params: { actorId, targetId: 'sedan_car', phase: 'accelerate-and-drive' },
      },
    ];
  }

  // Emotional conversation / frightened witness telling another person
  if (phrase.action === 'talk' || phrase.action === 'listen') {
    const speaker = semantic.characters[0]?.id ?? 'char_lead';
    const listener = semantic.characters[1]?.id ?? 'char_listener';
    return [
      {
        weight: 0.2,
        actionType: 'talk',
        shotType: 'two-shot',
        lensMm: 35,
        movement: 'push-in',
        allowCut: false,
        emotionOverride: phrase.emotionalState,
        intensity: 0.82,
        sounds: [{ type: 'room-tone', offsetRatio: 0, gain: 0.15 }],
        params: { actorId: speaker, targetId: listener, phase: 'urgent-approach-turn' },
      },
      {
        weight: 0.26,
        actionType: 'talk',
        shotType: 'over-the-shoulder',
        lensMm: 50,
        movement: 'push-in',
        allowCut: true,
        emotionOverride: phrase.emotionalState,
        intensity: 0.9,
        sounds: [{ type: 'cloth-rustle', offsetRatio: 0.2, gain: 0.2 }],
        params: { actorId: speaker, targetId: listener, phase: 'frightened-recounting' },
      },
      {
        weight: 0.24,
        actionType: 'listen',
        shotType: 'reaction',
        lensMm: 85,
        movement: 'push-in',
        allowCut: true,
        emotionOverride: 'suspicion',
        intensity: 0.78,
        sounds: [],
        params: { actorId: listener, targetId: speaker, phase: 'listener-alarmed-reaction' },
      },
      {
        weight: 0.3,
        actionType: 'talk',
        shotType: 'medium-close-up',
        lensMm: 85,
        movement: 'handheld-subtle',
        allowCut: true,
        emotionOverride: phrase.emotionalState,
        intensity: 0.92,
        sounds: [],
        params: { actorId: speaker, targetId: listener, phase: 'emotional-climax-gesture' },
      },
    ];
  }

  // Walking (e.g. alone through rainy city street at night)
  if (phrase.action === 'walk' || phrase.action === 'run' || phrase.action === 'sprint') {
    return [
      {
        weight: 0.24,
        actionType: phrase.action,
        shotType: 'establishing',
        lensMm: 24,
        movement: 'track',
        allowCut: false,
        emotionOverride: phrase.emotionalState,
        intensity: 0.65,
        sounds: [{ type: semantic.location.weather === 'rain' ? 'rain-ambience' : 'street-ambience', offsetRatio: 0, gain: 0.3 }],
        params: { actorId, phase: 'wide-street-establish' },
      },
      {
        weight: 0.26,
        actionType: phrase.action,
        shotType: 'medium-wide',
        lensMm: 35,
        movement: 'track',
        allowCut: true,
        emotionOverride: phrase.emotionalState,
        intensity: 0.72,
        sounds: [{ type: semantic.location.weather === 'rain' ? 'footsteps-wet' : 'footsteps', offsetRatio: 0.1, gain: 0.45 }],
        params: { actorId, phase: 'side-tracking-stride' },
      },
      {
        weight: 0.24,
        actionType: phrase.action,
        shotType: 'medium-close-up',
        lensMm: 85,
        movement: 'track',
        allowCut: true,
        emotionOverride: phrase.emotionalState,
        intensity: 0.78,
        sounds: [{ type: 'cloth-rustle', offsetRatio: 0.3, gain: 0.22 }],
        params: { actorId, phase: 'portrait-glance-through-rain' },
      },
      {
        weight: 0.26,
        actionType: phrase.action,
        shotType: 'low-angle',
        lensMm: 35,
        movement: 'pull-out',
        allowCut: true,
        emotionOverride: phrase.emotionalState,
        intensity: 0.72,
        sounds: [{ type: semantic.location.weather === 'rain' ? 'footsteps-wet' : 'footsteps', offsetRatio: 0.1, gain: 0.42 }],
        params: { actorId, phase: 'reflective-street-departure' },
      },
    ];
  }

  return [
    {
      weight: 1.0,
      actionType: phrase.action,
      shotType: 'medium',
      lensMm: 50,
      movement: 'push-in',
      allowCut: false,
      emotionOverride: phrase.emotionalState,
      intensity: 0.5,
      sounds: [],
      params: { actorId },
    },
  ];
}

export class StoryEventPlanner {
  public static plan(
    semantic: ScriptSemanticPlan,
    phraseTimings: MappedPhraseTiming[],
    durationSec: number,
    fps: number
  ): StoryProductionPlan {
    const events: StoryEvent[] = [];
    const leadAnticipation = 0.28;
    const followThrough = 0.35;

    semantic.allPhrases.forEach((phrase, pIdx) => {
      const timing = phraseTimings[pIdx];
      const baseStart = timing ? timing.startSec : (pIdx / Math.max(1, semantic.allPhrases.length)) * durationSec;
      const baseEnd = timing ? timing.endSec : ((pIdx + 1) / Math.max(1, semantic.allPhrases.length)) * durationSec;

      // Allow actions to begin slightly ahead of speech and finish slightly after
      const spanStart = pIdx === 0 ? 0 : Math.max(0, baseStart - leadAnticipation);
      const spanEnd = pIdx === semantic.allPhrases.length - 1 ? durationSec : Math.min(durationSec, baseEnd + followThrough);
      const totalSpan = Math.max(0.8, spanEnd - spanStart);

      const beats = buildSubBeatsForPhrase(phrase, semantic);
      const totalWeight = Math.max(0.01, beats.reduce((s, b) => s + b.weight, 0));

      let cursor = spanStart;
      beats.forEach((b, bIdx) => {
        const dt = totalSpan * (b.weight / totalWeight);
        const startTime = Number(cursor.toFixed(4));
        const endTime = Number(
          (bIdx === beats.length - 1 && pIdx === semantic.allPhrases.length - 1 ? durationSec : clamp(cursor + dt, startTime + 0.1, durationSec)).toFixed(4)
        );
        const id = `evt_${pIdx}_${bIdx}_${b.actionType}`;

        const prevId = events.length > 0 ? events[events.length - 1].id : undefined;
        const emotion = b.emotionOverride ?? phrase.emotionalState;

        const evt: StoryEvent = {
          id,
          phraseId: phrase.id,
          startFrame: Math.round(startTime * fps),
          endFrame: Math.max(Math.round(startTime * fps) + 1, Math.round(endTime * fps)),
          startTime,
          endTime,
          characterIds: phrase.charactersPresent,
          objectIds: phrase.objectInteractions.map((o) => o.objectId),
          locationId: semantic.location.id,
          actionType: b.actionType,
          actionParams: {
            ...b.params,
            movementSpeed: phrase.movementSpeed,
          },
          emotionalState: emotion,
          facialExpression: {
            emotion,
            intensity: b.intensity,
            eyeTargetId: String(b.params.targetId ?? phrase.actionTargetId ?? ''),
            chewActive: b.chewActive,
            talkingActorId: phrase.action === 'talk' ? String(b.params.actorId ?? phrase.primaryActorId) : undefined,
          },
          cameraInstructions: {
            shotType: b.shotType,
            lensMm: b.lensMm,
            subjectId: String(b.params.actorId ?? phrase.primaryActorId),
            secondarySubjectId: b.params.targetId ? String(b.params.targetId) : undefined,
            allowCut: b.allowCut && events.length > 0,
            movement: b.movement,
            framingNote: String(b.params.phase ?? b.actionType),
          },
          environmentalEffects: phrase.environmentalResponses,
          soundEvents: b.sounds,
          precedingEventIds: prevId ? [prevId] : [],
          followingEventIds: [],
        };

        if (prevId) {
          events[events.length - 1].followingEventIds.push(id);
        }
        events.push(evt);
        cursor = endTime;
      });
    });

    return {
      semantic,
      durationSec,
      fps,
      events,
    };
  }
}
