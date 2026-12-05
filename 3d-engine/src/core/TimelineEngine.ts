/**
 * TimelineEngine.ts
 * Frame-driven deterministic timeline, keyframe tracks with C0/C1/C2 interpolation,
 * narration word synchronization, and viseme mapping.
 */

import { clamp, cubicInOut, lerp, smootherstep } from './DeterministicRuntime.js';

export type InterpolationMode = 'step' | 'linear' | 'smooth' | 'cubic';

export interface Keyframe<T> {
  time: number;
  value: T;
  interp?: InterpolationMode;
}

export interface NarrationWord {
  w: string;
  line: number;
  s: number;
  e: number;
}

export interface NarrationLine {
  i: number;
  text: string;
  start: number;
  end: number;
}

export interface StoryBeat {
  id: string;
  startTime: number;
  endTime: number;
  label: string;
  subjectIds: string[];
  environmentZone?: string;
  allowCut?: boolean;
  transitionType?: 'continuous' | 'dissolve' | 'flip' | 'zoomblur' | 'whip';
  transitionDuration?: number;
}

export type Viseme = 'rest' | 'AA' | 'EE' | 'OH' | 'OO' | 'MBP' | 'FV' | 'LTH';

export interface LipSyncSample {
  viseme: Viseme;
  jawOpen: number;
  lipSpread: number;
  lipRound: number;
  intensity: number;
}

export interface AudioCue {
  t: number;
  type: string;
  dur?: number;
  gain?: number;
  pan?: number;
  params?: Record<string, unknown>;
}

/** Deterministic keyframe track for scalar values. */
export function evaluateScalarTrack(keys: Keyframe<number>[], time: number, fallback = 0): number {
  if (!keys.length) return fallback;
  if (time <= keys[0].time) return keys[0].value;
  const last = keys[keys.length - 1];
  if (time >= last.time) return last.value;

  let i = 0;
  while (i < keys.length - 2 && time > keys[i + 1].time) i++;
  const k0 = keys[i];
  const k1 = keys[i + 1];
  const span = k1.time - k0.time;
  if (span <= 1e-6) return k1.value;
  const u = clamp((time - k0.time) / span, 0, 1);
  const mode = k1.interp ?? k0.interp ?? 'smooth';
  if (mode === 'step') return k0.value;
  if (mode === 'linear') return lerp(k0.value, k1.value, u);
  if (mode === 'cubic') return lerp(k0.value, k1.value, cubicInOut(u));
  return lerp(k0.value, k1.value, smootherstep(0, 1, u));
}

/** Deterministic keyframe track for 3D vectors [x, y, z] using Catmull-Rom when smooth/cubic. */
export function evaluateVec3Track(
  keys: Keyframe<[number, number, number]>[],
  time: number,
  fallback: [number, number, number] = [0, 0, 0]
): [number, number, number] {
  if (!keys.length) return fallback;
  if (keys.length === 1 || time <= keys[0].time) return [...keys[0].value] as [number, number, number];
  const last = keys[keys.length - 1];
  if (time >= last.time) return [...last.value] as [number, number, number];

  let i = 0;
  while (i < keys.length - 2 && time > keys[i + 1].time) i++;
  const k1 = keys[i];
  const k2 = keys[i + 1];
  const span = k2.time - k1.time;
  if (span <= 1e-6) return [...k2.value] as [number, number, number];
  const u = clamp((time - k1.time) / span, 0, 1);
  const mode = k2.interp ?? k1.interp ?? 'cubic';
  if (mode === 'step') return [...k1.value] as [number, number, number];
  if (mode === 'linear') {
    return [lerp(k1.value[0], k2.value[0], u), lerp(k1.value[1], k2.value[1], u), lerp(k1.value[2], k2.value[2], u)];
  }
  // Catmull-Rom across neighbors k0, k1, k2, k3 for C1 continuity
  const p0 = keys[Math.max(0, i - 1)].value;
  const p1 = k1.value;
  const p2 = k2.value;
  const p3 = keys[Math.min(keys.length - 1, i + 2)].value;
  const s = mode === 'smooth' ? smootherstep(0, 1, u) : u;
  const s2 = s * s;
  const s3 = s2 * s;
  const cat = (a: number, b: number, c: number, d: number) =>
    0.5 * (2 * b + (-a + c) * s + (2 * a - 5 * b + 4 * c - d) * s2 + (-a + 3 * b - 3 * c + d) * s3);
  return [cat(p0[0], p1[0], p2[0], p3[0]), cat(p0[1], p1[1], p2[1], p3[1]), cat(p0[2], p1[2], p2[2], p3[2])];
}

/** Map a spoken word and intra-word phase [0, 1] to a deterministic lip-sync viseme sample. */
export function wordToViseme(word: string, phase: number): LipSyncSample {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return { viseme: 'rest', jawOpen: 0, lipSpread: 0, lipRound: 0, intensity: 0 };
  const idx = Math.min(clean.length - 1, Math.floor(clamp(phase, 0, 0.999) * clean.length));
  const ch = clean[idx];
  const env = Math.sin(Math.PI * clamp(phase, 0, 1));
  if ('mbp'.includes(ch)) return { viseme: 'MBP', jawOpen: 0.04 * env, lipSpread: -0.1, lipRound: 0.0, intensity: 0.9 * env };
  if ('fv'.includes(ch)) return { viseme: 'FV', jawOpen: 0.12 * env, lipSpread: 0.15, lipRound: 0.0, intensity: 0.75 * env };
  if ('ouq'.includes(ch)) return { viseme: 'OO', jawOpen: 0.35 * env, lipSpread: -0.25, lipRound: 0.85 * env, intensity: 0.9 * env };
  if ('eiy'.includes(ch)) return { viseme: 'EE', jawOpen: 0.25 * env, lipSpread: 0.65 * env, lipRound: 0.0, intensity: 0.85 * env };
  if ('a'.includes(ch)) return { viseme: 'AA', jawOpen: 0.65 * env, lipSpread: 0.2, lipRound: 0.1, intensity: 1.0 * env };
  if ('lthdnsz'.includes(ch)) return { viseme: 'LTH', jawOpen: 0.22 * env, lipSpread: 0.2, lipRound: 0.1, intensity: 0.7 * env };
  return { viseme: 'OH', jawOpen: 0.42 * env, lipSpread: 0.0, lipRound: 0.45 * env, intensity: 0.8 * env };
}

export class TimelineEngine {
  public readonly fps: number;
  public readonly duration: number;
  public readonly beats: StoryBeat[] = [];
  public readonly words: NarrationWord[] = [];
  public readonly lines: NarrationLine[] = [];
  public readonly audioCues: AudioCue[] = [];

  constructor(duration: number, fps = 30) {
    this.duration = Math.max(0.1, duration);
    this.fps = fps;
  }

  public get totalFrames(): number {
    return Math.max(1, Math.round(this.duration * this.fps));
  }

  public timeAtFrame(frame: number): number {
    return clamp(frame / this.fps, 0, Math.max(0, this.duration - 1e-4));
  }

  public addBeat(beat: StoryBeat): void {
    this.beats.push(beat);
    this.beats.sort((a, b) => a.startTime - b.startTime);
  }

  public setNarration(lines: NarrationLine[], words: NarrationWord[]): void {
    this.lines.splice(0, this.lines.length, ...lines);
    this.words.splice(0, this.words.length, ...words);
  }

  public addAudioCue(cue: AudioCue): void {
    this.audioCues.push(cue);
    this.audioCues.sort((a, b) => a.t - b.t);
  }

  public activeBeatAt(time: number): StoryBeat | undefined {
    for (let i = this.beats.length - 1; i >= 0; i--) {
      const b = this.beats[i];
      if (time >= b.startTime && time <= b.endTime) return b;
    }
    return this.beats[0];
  }

  public activeWordAt(time: number): NarrationWord | undefined {
    return this.words.find((w) => time >= w.s && time <= w.e);
  }

  public lipSyncAt(time: number): LipSyncSample {
    const w = this.activeWordAt(time);
    if (!w) return { viseme: 'rest', jawOpen: 0, lipSpread: 0, lipRound: 0, intensity: 0 };
    const phase = (time - w.s) / Math.max(0.03, w.e - w.s);
    return wordToViseme(w.w, phase);
  }

  /** Lookup exact time of line start or word prefix matching ZackD timing conventions. */
  public wordTime(prefix: string, lineIndex?: number, which: 's' | 'e' = 's'): number {
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9']+/g, '');
    const target = norm(prefix);
    const hit = this.words.find((w) => (lineIndex == null || w.line === lineIndex) && norm(w.w).startsWith(target));
    if (!hit) throw new Error(`Word "${prefix}" not found${lineIndex != null ? ` in line ${lineIndex}` : ''}`);
    return hit[which];
  }
}
