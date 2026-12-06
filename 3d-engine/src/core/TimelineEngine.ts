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

/** Map a spoken word and intra-word phase [0, 1] to a phoneme/digraph-aware coarticulated viseme sample. */
export function wordToViseme(word: string, phase: number): LipSyncSample {
  const clean = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return { viseme: 'rest', jawOpen: 0, lipSpread: 0, lipRound: 0, intensity: 0 };

  const tokens: Viseme[] = [];
  for (let i = 0; i < clean.length; i++) {
    const pair = clean.slice(i, i + 2);
    if (pair === 'th' || pair === 'sh' || pair === 'ch') {
      tokens.push('LTH');
      i++;
      continue;
    }
    if (pair === 'oo' || pair === 'ou' || pair === 'ow') {
      tokens.push('OO');
      i++;
      continue;
    }
    if (pair === 'ee' || pair === 'ea' || pair === 'ie') {
      tokens.push('EE');
      i++;
      continue;
    }
    if (pair === 'ph') {
      tokens.push('FV');
      i++;
      continue;
    }
    const ch = clean[i];
    if ('mbp'.includes(ch)) tokens.push('MBP');
    else if ('fv'.includes(ch)) tokens.push('FV');
    else if ('ouqw'.includes(ch)) tokens.push('OO');
    else if ('eiy'.includes(ch)) tokens.push('EE');
    else if (ch === 'a') tokens.push('AA');
    else if ('lthdnszrj'.includes(ch)) tokens.push('LTH');
    else tokens.push('OH');
  }

  const p = clamp(phase, 0, 0.9999);
  const fIdx = p * Math.max(1, tokens.length - 1);
  const i0 = Math.floor(fIdx);
  const i1 = Math.min(tokens.length - 1, i0 + 1);
  const blend = fIdx - i0;
  const env = Math.sin(Math.PI * clamp(phase, 0, 1));

  const shapeOf = (v: Viseme): [number, number, number, number] => {
    if (v === 'MBP') return [0.03, -0.08, 0.04, 0.9];
    if (v === 'FV') return [0.14, 0.16, 0.04, 0.78];
    if (v === 'OO') return [0.36, -0.24, 0.86, 0.92];
    if (v === 'EE') return [0.24, 0.66, 0.02, 0.86];
    if (v === 'AA') return [0.66, 0.22, 0.12, 1.0];
    if (v === 'LTH') return [0.22, 0.2, 0.1, 0.72];
    return [0.43, 0.0, 0.48, 0.84];
  };
  const [j0, s0, r0, a0] = shapeOf(tokens[i0]);
  const [j1, s1, r1, a1] = shapeOf(tokens[i1]);
  return {
    viseme: blend < 0.5 ? tokens[i0] : tokens[i1],
    jawOpen: lerp(j0, j1, blend) * env,
    lipSpread: lerp(s0, s1, blend) * env,
    lipRound: lerp(r0, r1, blend) * env,
    intensity: lerp(a0, a1, blend) * env,
  };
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
