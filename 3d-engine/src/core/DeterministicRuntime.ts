/**
 * DeterministicRuntime.ts
 * Seeded PRNG streams, procedural noise, deterministic math/easing,
 * and temporal invariance guards so the same frame number always yields
 * identical output regardless of render order.
 */

export type SeededRng = () => number;

/** Deterministic FNV-1a 32-bit string hash. */
export function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Combine multiple numbers into a deterministic 32-bit seed. */
export function hashInts(...vals: number[]): number {
  let h = 0x811c9dc5;
  for (const v of vals) {
    h ^= v | 0;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Mulberry32 deterministic PRNG returning floats in [0, 1). */
export function createSeededRng(seed: number | string): SeededRng {
  let state = (typeof seed === 'string' ? hashString(seed) : seed) >>> 0;
  if (state === 0) state = 0x6d2b79f5;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stateless deterministic hash float in [0, 1) from integer index + seed. */
export function hashFloat(index: number, seed = 1337): number {
  let x = (Math.imul(index | 0, 374761393) + Math.imul(seed | 0, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function clamp(v: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function seg(t: number, a: number, b: number): number {
  return clamp((t - a) / (b - a || 1e-6), 0, 1);
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

export function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1e-6), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function cubicInOut(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function cubicOut(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

export function cubicIn(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * x;
}

export function easeOutBack(t: number, overshoot = 1.70158): number {
  const x = clamp(t, 0, 1);
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + overshoot * Math.pow(x - 1, 2);
}

/** Deterministic 2D value noise in [-1, 1]. */
export function noise2D(x: number, y: number, seed = 101): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const h = (ix: number, iy: number) => hashInts(ix, iy, seed) / 2147483648 - 1;
  const a = lerp(h(xi, yi), h(xi + 1, yi), u);
  const b = lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u);
  return lerp(a, b, v);
}

/** Deterministic 3D value noise in [-1, 1]. */
export function noise3D(x: number, y: number, z: number, seed = 202): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = x - xi;
  const yf = y - yi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = zf * zf * (3 - 2 * zf);
  const h = (ix: number, iy: number, iz: number) => hashInts(ix, iy, iz, seed) / 2147483648 - 1;
  const x00 = lerp(h(xi, yi, zi), h(xi + 1, yi, zi), u);
  const x10 = lerp(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u);
  const x01 = lerp(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u);
  const x11 = lerp(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u);
  return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w);
}

/** Multi-octave fractal Brownian motion in [-1, 1]. */
export function fbm2D(x: number, y: number, octaves = 4, lacunarity = 2.02, gain = 0.5, seed = 303): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2D(x * freq, y * freq, seed + i * 37);
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return norm > 0 ? sum / norm : 0;
}

export function fbm3D(x: number, y: number, z: number, octaves = 4, lacunarity = 2.03, gain = 0.5, seed = 404): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3D(x * freq, y * freq, z * freq, seed + i * 53);
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return norm > 0 ? sum / norm : 0;
}

/** Runtime manager enforcing deterministic seeds per subsystem. */
export class DeterministicRuntime {
  public readonly masterSeed: number;
  private readonly subsystemSeeds = new Map<string, number>();

  constructor(masterSeed: number | string = 'universal-3d-studio-v3') {
    this.masterSeed = typeof masterSeed === 'string' ? hashString(masterSeed) : masterSeed >>> 0;
  }

  /** Get a deterministic integer seed scoped to a named subsystem or entity ID. */
  public seedFor(scope: string): number {
    let s = this.subsystemSeeds.get(scope);
    if (s === undefined) {
      s = hashInts(this.masterSeed, hashString(scope));
      this.subsystemSeeds.set(scope, s);
    }
    return s;
  }

  /** Create a fresh, reproducible PRNG for a subsystem/asset ID. */
  public rngFor(scope: string): SeededRng {
    return createSeededRng(this.seedFor(scope));
  }

  /** Convert frame index and FPS to exact deterministic seconds. */
  public static frameToTime(frame: number, fps: number): number {
    if (fps <= 0) throw new Error(`Invalid fps: ${fps}`);
    return frame / fps;
  }

  /** Convert seconds and FPS to nearest deterministic integer frame index. */
  public static timeToFrame(timeSec: number, fps: number): number {
    if (fps <= 0) throw new Error(`Invalid fps: ${fps}`);
    return Math.round(timeSec * fps);
  }
}
