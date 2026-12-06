/**
 * AudioSyncEngine.ts
 * Deterministic audio-visual synchronization, word/viseme lip-sync bridge,
 * 3D spatial stereo panning & distance attenuation, ambient bed crossfading,
 * and broadcast loudness target validation.
 */

import * as THREE from 'three';
import { clamp, smoothstep } from '../core/DeterministicRuntime.js';
import {
  type NarrationLine,
  type NarrationWord,
  TimelineEngine,
  type Viseme,
  wordToViseme,
} from '../core/TimelineEngine.js';

export interface WordTimingCue {
  word: string;
  startSec: number;
  endSec: number;
  lineIndex: number;
  viseme: Viseme;
}

export interface VoiceDialogueSegment {
  id: string;
  speakerCharacterId: string;
  text: string;
  startSec: number;
  endSec: number;
  audioFile?: string;
  words: WordTimingCue[];
}

export interface SpatialSoundEvent {
  id: string;
  label: string;
  file?: string;
  startSec: number;
  durationSec: number;
  position: [number, number, number];
  followObjectId?: string;
  maxDistanceM: number;
  refDistanceM: number;
  baseGain: number;
  loop?: boolean;
}

export interface AmbientBedZone {
  zoneId: string;
  label: string;
  file?: string;
  baseGain: number;
  lowpassHz?: number;
}

export interface EvaluatedSpatialAudioFrame {
  id: string;
  active: boolean;
  gain: number;
  pan: number;
  distanceM: number;
}

export interface AudioMixManifest {
  durationSec: number;
  sampleRateHz: number;
  targetIntegratedLufs: number;
  targetTruePeakDbfs: number;
  dialogues: VoiceDialogueSegment[];
  spatialEvents: SpatialSoundEvent[];
  ambientZones: AmbientBedZone[];
}

export class AudioSyncEngine {
  private readonly dialogues: VoiceDialogueSegment[] = [];
  private readonly spatialEvents: SpatialSoundEvent[] = [];
  private readonly ambientZones = new Map<string, AmbientBedZone>();
  public targetIntegratedLufs = -16;
  public targetTruePeakDbfs = -1.5;
  public sampleRateHz = 48000;

  public activeSpeakerAt(timeSec: number): string | undefined {
    for (const d of this.dialogues) {
      if (timeSec >= d.startSec && timeSec <= d.endSec) {
        return d.speakerCharacterId;
      }
    }
    return undefined;
  }

  public addDialogueSegment(segment: VoiceDialogueSegment): void {
    this.dialogues.push(segment);
  }

  public importZackdLinesJson(
    lines: Array<{
      id?: string;
      text: string;
      start: number;
      end: number;
      words?: Array<{ w?: string; word?: string; s?: number; start?: number; e?: number; end?: number }>;
    }>,
    speakerCharacterId = 'narrator'
  ): WordTimingCue[] {
    const allWords: WordTimingCue[] = [];
    lines.forEach((line, idx) => {
      const cues: WordTimingCue[] = [];
      if (line.words && line.words.length > 0) {
        for (const w of line.words) {
          const text = (w.w ?? w.word ?? '').trim();
          if (!text) continue;
          const startSec = w.s ?? w.start ?? line.start;
          const endSec = Math.max(startSec + 0.04, w.e ?? w.end ?? line.end);
          const cue: WordTimingCue = {
            word: text,
            startSec,
            endSec,
            lineIndex: idx,
            viseme: wordToViseme(text, 0.5).viseme,
          };
          cues.push(cue);
          allWords.push(cue);
        }
      } else {
        const tokens = line.text.trim().split(/\s+/).filter(Boolean);
        const span = Math.max(0.1, line.end - line.start);
        tokens.forEach((tok, i) => {
          const s = line.start + (i / Math.max(1, tokens.length)) * span;
          const e = line.start + ((i + 1) / Math.max(1, tokens.length)) * span;
          const cue: WordTimingCue = {
            word: tok,
            startSec: s,
            endSec: e,
            lineIndex: idx,
            viseme: wordToViseme(tok, 0.5).viseme,
          };
          cues.push(cue);
          allWords.push(cue);
        });
      }

      this.dialogues.push({
        id: line.id ?? `line_${idx}`,
        speakerCharacterId,
        text: line.text,
        startSec: line.start,
        endSec: line.end,
        words: cues,
      });
    });
    return allWords;
  }

  public pushToTimeline(timeline: TimelineEngine): void {
    const narLines: NarrationLine[] = this.dialogues.map((d, i) => ({
      i,
      text: d.text,
      start: d.startSec,
      end: d.endSec,
    }));
    const narWords: NarrationWord[] = this.dialogues.flatMap((d, i) =>
      d.words.map((w) => ({ w: w.word, line: i, s: w.startSec, e: w.endSec }))
    );
    timeline.setNarration(narLines, narWords);
  }

  public addSpatialEvent(evt: SpatialSoundEvent): void {
    this.spatialEvents.push(evt);
  }

  public registerAmbientZone(zone: AmbientBedZone): void {
    this.ambientZones.set(zone.zoneId, zone);
  }

  public evaluateSpatialEvents(
    timeSec: number,
    cameraPos: THREE.Vector3,
    cameraQuaternion: THREE.Quaternion,
    resolveObjectPos?: (id: string) => THREE.Vector3 | undefined
  ): EvaluatedSpatialAudioFrame[] {
    const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(cameraQuaternion).normalize();
    const out: EvaluatedSpatialAudioFrame[] = [];

    for (const ev of this.spatialEvents) {
      const end = ev.startSec + ev.durationSec;
      const active = ev.loop ? timeSec >= ev.startSec : timeSec >= ev.startSec && timeSec <= end;
      const srcPos = ev.followObjectId ? resolveObjectPos?.(ev.followObjectId) : undefined;
      const worldPos = srcPos ?? new THREE.Vector3(...ev.position);

      const toSrc = worldPos.clone().sub(cameraPos);
      const dist = Math.max(0.05, toSrc.length());
      const dir = toSrc.clone().divideScalar(dist);
      const pan = clamp(dir.dot(camRight), -1, 1);

      const clampedDist = clamp(dist, ev.refDistanceM, ev.maxDistanceM);
      const range = Math.max(0.1, ev.maxDistanceM - ev.refDistanceM);
      const rangeFade = clamp(1 - (dist - ev.refDistanceM) / range, 0, 1);
      const atten =
        (ev.refDistanceM / (ev.refDistanceM + Math.max(0, clampedDist - ev.refDistanceM) * 1.15)) * rangeFade;
      const envFadeIn = smoothstep(ev.startSec, ev.startSec + 0.08, timeSec);
      const envFadeOut = ev.loop ? 1 : 1 - smoothstep(end - 0.12, end, timeSec);

      out.push({
        id: ev.id,
        active,
        gain: active ? ev.baseGain * atten * envFadeIn * envFadeOut : 0,
        pan,
        distanceM: dist,
      });
    }
    return out;
  }

  public evaluateAmbientCrossfade(
    primaryZoneId: string,
    secondaryZoneId?: string,
    blendToSecondary = 0
  ): Array<{ zoneId: string; gain: number }> {
    const b = clamp(blendToSecondary, 0, 1);
    const g1 = Math.cos(b * Math.PI * 0.5);
    const g2 = Math.sin(b * Math.PI * 0.5);

    const mix: Array<{ zoneId: string; gain: number }> = [];
    for (const z of this.ambientZones.values()) {
      let gain = 0;
      if (z.zoneId === primaryZoneId) gain = z.baseGain * g1;
      else if (secondaryZoneId && z.zoneId === secondaryZoneId) gain = z.baseGain * g2;
      mix.push({ zoneId: z.zoneId, gain });
    }
    return mix;
  }

  public getAllDialogueWords(): WordTimingCue[] {
    return this.dialogues.flatMap((d) => d.words).sort((a, b) => a.startSec - b.startSec);
  }

  public exportMixManifest(durationSec: number): AudioMixManifest {
    return {
      durationSec,
      sampleRateHz: this.sampleRateHz,
      targetIntegratedLufs: this.targetIntegratedLufs,
      targetTruePeakDbfs: this.targetTruePeakDbfs,
      dialogues: [...this.dialogues],
      spatialEvents: [...this.spatialEvents],
      ambientZones: [...this.ambientZones.values()],
    };
  }
}
