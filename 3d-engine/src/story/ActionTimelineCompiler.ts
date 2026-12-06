/**
 * ActionTimelineCompiler.ts
 * Compiles a StoryProductionPlan into deterministic executable tracks on TimelineEngine
 * and AudioSyncEngine, ensuring word timings, action beats, camera cuts, and audio cues align.
 */

import { AudioSyncEngine, type SpatialSoundEvent } from '../audio/AudioSyncEngine.js';
import { TimelineEngine, type NarrationLine, type NarrationWord } from '../core/TimelineEngine.js';
import type { StoryProductionPlan, StoryEvent } from './StoryEventPlanner.js';

export interface CompiledActionSegment {
  eventId: string;
  startTime: number;
  endTime: number;
  actionType: StoryEvent['actionType'];
  actorId: string;
  targetId?: string;
  emotion: StoryEvent['emotionalState'];
  emotionIntensity: number;
  chewActive: boolean;
  talkingActorId?: string;
  params: StoryEvent['actionParams'];
}

export interface CompiledProductionTimeline {
  plan: StoryProductionPlan;
  segments: CompiledActionSegment[];
  authorizedCutTimes: number[];
  spatialAudioEvents: SpatialSoundEvent[];
}

export class ActionTimelineCompiler {
  public static compile(
    plan: StoryProductionPlan,
    timeline: TimelineEngine,
    audio: AudioSyncEngine,
    narration: { lines: NarrationLine[]; words: NarrationWord[] }
  ): CompiledProductionTimeline {
    timeline.setNarration(narration.lines, narration.words);

    // Register speaker lines onto AudioSyncEngine preserving speaker ID
    const speakerId = plan.semantic.characters[0]?.id ?? 'narrator';
    audio.importZackdLinesJson(
      narration.lines.map((ln) => ({
        id: `line_${ln.i}`,
        text: ln.text,
        start: ln.start,
        end: ln.end,
        words: narration.words
          .filter((w) => w.line === ln.i)
          .map((w) => ({ w: w.w, s: w.s, e: w.e })),
      })),
      speakerId
    );

    const segments: CompiledActionSegment[] = [];
    const authorizedCutTimes: number[] = [];
    const spatialAudioEvents: SpatialSoundEvent[] = [];

    for (const evt of plan.events) {
      timeline.addBeat({
        id: evt.id,
        startTime: evt.startTime,
        endTime: evt.endTime,
        label: String(evt.actionParams.phase ?? evt.actionType),
        subjectIds: evt.characterIds,
        environmentZone: evt.locationId,
        allowCut: evt.cameraInstructions.allowCut,
        transitionType: evt.cameraInstructions.allowCut ? 'continuous' : 'continuous',
      });

      if (evt.cameraInstructions.allowCut && evt.startTime > 0.05) {
        authorizedCutTimes.push(evt.startTime);
      }

      segments.push({
        eventId: evt.id,
        startTime: evt.startTime,
        endTime: evt.endTime,
        actionType: evt.actionType,
        actorId: String(evt.actionParams.actorId ?? evt.characterIds[0] ?? 'char_lead'),
        targetId: evt.actionParams.targetId ? String(evt.actionParams.targetId) : undefined,
        emotion: evt.emotionalState,
        emotionIntensity: evt.facialExpression.intensity,
        chewActive: Boolean(evt.facialExpression.chewActive),
        talkingActorId: evt.facialExpression.talkingActorId,
        params: evt.actionParams,
      });

      evt.soundEvents.forEach((snd, idx) => {
        const cueTime = evt.startTime + (evt.endTime - evt.startTime) * snd.offsetRatio;
        const dur = Math.max(0.18, Math.min(2.5, (evt.endTime - evt.startTime) * 0.7));
        timeline.addAudioCue({
          t: Number(cueTime.toFixed(3)),
          type: snd.type,
          dur,
          gain: snd.gain,
        });

        const spatialEvt: SpatialSoundEvent = {
          id: `${evt.id}_snd_${idx}`,
          label: snd.type,
          startSec: Number(cueTime.toFixed(3)),
          durationSec: dur,
          position: [0, 1.0, 0],
          followObjectId: snd.followId ?? (evt.objectIds[0] || undefined),
          maxDistanceM: 18,
          refDistanceM: 1.5,
          baseGain: snd.gain,
        };
        audio.addSpatialEvent(spatialEvt);
        spatialAudioEvents.push(spatialEvt);
      });
    }

    // Register persistent zone ambience
    audio.registerAmbientZone({
      zoneId: plan.semantic.location.id,
      label: plan.semantic.location.label,
      baseGain: 0.24,
      lowpassHz: plan.semantic.location.weather === 'rain' ? 4200 : 3200,
    });

    return {
      plan,
      segments,
      authorizedCutTimes,
      spatialAudioEvents,
    };
  }
}
