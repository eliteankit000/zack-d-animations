/**
 * TextureEngine.ts
 * Deterministic procedural 2D texture synthesizer supporting 512..8K (8192) PBR texture sets:
 * albedo (sRGB), roughness (linear), metallic (linear), tangent-space normal, height, and AO maps.
 * Works cleanly in both Browser (Canvas2D / DataTexture) and Node headless tests (DataTexture).
 */

import * as THREE from 'three';
import { clamp, fbm2D, hashFloat, hashString, lerp } from '../core/DeterministicRuntime.js';

export type TextureResolution = 512 | 1024 | 2048 | 4096 | 8192;

export type TextureSurfaceKind =
  | 'skin'
  | 'metal-brushed'
  | 'metal-scratched'
  | 'glass'
  | 'fabric-weave'
  | 'wood'
  | 'stone'
  | 'water'
  | 'organic-wet'
  | 'organic-porous'
  | 'organic-fibre'
  | 'terrain-forest'
  | 'concrete-plaster'
  | 'rubber'
  | 'plastic-matte'
  | 'clay';

export interface PBRTextureSet {
  key: string;
  resolution: number;
  albedoMap: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  aoMap: THREE.DataTexture;
  heightMap: THREE.DataTexture;
  metallicMap?: THREE.DataTexture;
}

export interface TextureBuildOptions {
  kind: TextureSurfaceKind;
  baseHex: string;
  secondaryHex?: string;
  resolution?: TextureResolution;
  repeat?: [number, number];
  seed?: string;
  anisotropy?: number;
  wear?: number; // 0..1
}

function makeDataTexture(
  data: Uint8Array,
  w: number,
  h: number,
  colorSpace: THREE.ColorSpace,
  repeat: [number, number],
  anisotropy: number
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export class TextureEngine {
  public static maxSynthGrid =
    typeof process !== 'undefined' && process.env && (process.env.VITEST || process.env.NODE_ENV === 'test')
      ? 128
      : 1024;

  private readonly cache = new Map<string, PBRTextureSet>();

  public getOrBuild(opts: TextureBuildOptions): PBRTextureSet {
    const res = opts.resolution ?? 1024;
    const synthSize = Math.min(res, TextureEngine.maxSynthGrid);
    const repeat = opts.repeat ?? [1, 1];
    const seedStr = opts.seed ?? `${opts.kind}:${opts.baseHex}:${opts.secondaryHex ?? ''}`;
    const key = `${opts.kind}|${opts.baseHex}|${opts.secondaryHex ?? ''}|${res}|${repeat.join('x')}|${seedStr}|${opts.wear ?? 0.5}`;
    const cached = this.cache.get(key);
    if (cached) return cached;

    const w = synthSize;
    const h = synthSize;
    const seed = hashString(seedStr);
    const wear = clamp(opts.wear ?? 0.5, 0, 1);
    const anisotropy = opts.anisotropy ?? 16;

    const c1 = new THREE.Color(opts.baseHex);
    const c2 = new THREE.Color(opts.secondaryHex ?? opts.baseHex);
    if (!opts.secondaryHex) c2.offsetHSL(0.01, -0.05, -0.08);

    const nPix = w * h;
    const heightF = new Float32Array(nPix);
    const albedoB = new Uint8Array(nPix * 4);
    const roughB = new Uint8Array(nPix * 4);
    const aoB = new Uint8Array(nPix * 4);
    const heightB = new Uint8Array(nPix * 4);
    const metalB = opts.kind.startsWith('metal') ? new Uint8Array(nPix * 4) : null;

    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const idx = y * w + x;
        let hVal = 0.5;
        let rVal = 0.5;
        let aoVal = 1.0;
        let mixC = 0.0;
        let mVal = 0.0;

        if (opts.kind === 'skin') {
          const macro = fbm2D(u * 6, v * 6, 3, 2.0, 0.5, seed);
          const pores = Math.pow(Math.max(0, 1 - Math.abs(fbm2D(u * 48, v * 48, 2, 2.1, 0.5, seed + 19))), 3);
          const microSkin = fbm2D(u * 96, v * 96, 2, 2.1, 0.5, seed + 41) * 0.14;
          hVal = 0.55 + macro * 0.12 - pores * 0.25 + microSkin;
          rVal = clamp(0.56 + macro * 0.12 + pores * 0.14 - Math.max(0, microSkin) * 0.08, 0.42, 0.84);
          aoVal = clamp(1.0 - pores * 0.22, 0.65, 1.0);
          mixC = clamp(0.32 + macro * 0.36 - pores * 0.15, 0, 1);
        } else if (opts.kind === 'metal-brushed' || opts.kind === 'metal-scratched') {
          const streak = fbm2D(u * 4, v * 85, 3, 2.0, 0.5, seed);
          const micro = fbm2D(u * 32, v * 32, 2, 2.0, 0.5, seed + 31);
          const scratchMask =
            opts.kind === 'metal-scratched'
              ? Math.max(0, Math.abs(fbm2D(u * 14 + v * 7, v * 14 - u * 5, 3, 2.2, 0.6, seed + 71)) - 0.62) * 3.5 * wear
              : 0;
          hVal = 0.5 + streak * 0.12 + micro * 0.05 - scratchMask * 0.35;
          rVal = clamp((opts.kind === 'metal-brushed' ? 0.24 : 0.32) + streak * 0.12 + scratchMask * 0.35, 0.08, 0.85);
          mVal = clamp(0.95 - scratchMask * 0.15, 0.7, 1.0);
          aoVal = clamp(1.0 - scratchMask * 0.25, 0.65, 1.0);
          mixC = clamp(0.2 + Math.abs(streak) * 0.35 + scratchMask * 0.4, 0, 1);
        } else if (opts.kind === 'wood') {
          // Architectural straight oak plank floorboards with staggered end joints & subtle woodgrain
          const plankCols = 6;
          const plankIdx = Math.floor(u * plankCols);
          const vStagger = (v + hashFloat(plankIdx, seed + 17) * 0.45) % 1;
          const rowIdx = Math.floor(vStagger * 2);
          const plankTone = (hashFloat(plankIdx * 13 + rowIdx, seed + 23) - 0.5) * 0.14;
          const edgeU = Math.min((u * plankCols) % 1, 1 - ((u * plankCols) % 1));
          const edgeV = Math.min((vStagger * 2) % 1, 1 - ((vStagger * 2) % 1));
          const groove = edgeU < 0.022 || edgeV < 0.012 ? 1 : 0;
          const grain = fbm2D(u * 26 + plankIdx * 1.7, v * 5.5 + rowIdx * 2.3, 3, 2.0, 0.5, seed + 47);
          const fiber = Math.sin((u * 140 + grain * 4.5) * Math.PI) * 0.12;
          const woodTone = clamp(0.42 + grain * 0.24 + fiber + plankTone, 0.1, 0.85);
          hVal = groove ? 0.15 : 0.52 + grain * 0.14 + fiber * 0.08;
          rVal = clamp((groove ? 0.88 : 0.48) + (1 - woodTone) * 0.16, 0.30, 0.92);
          aoVal = groove ? 0.38 : clamp(0.88 + grain * 0.1, 0.72, 1.0);
          mixC = groove ? 0.85 : woodTone;
        } else if (opts.kind === 'concrete-plaster') {
          // Matte Venetian / painted studio drywall plaster (subtle fine trowel texture, zero cracked marble swirls)
          const trowel = fbm2D(u * 4.5, v * 4.5, 3, 2.0, 0.5, seed);
          const fine = fbm2D(u * 24, v * 24, 2, 2.0, 0.5, seed + 53) * 0.35;
          const grit = (hashFloat(idx, seed) - 0.5) * 0.05;
          hVal = clamp(0.5 + trowel * 0.06 + fine * 0.04 + grit, 0.3, 0.7);
          rVal = clamp(0.86 + trowel * 0.06 + grit * 0.5, 0.74, 0.96);
          aoVal = clamp(0.95 + trowel * 0.04, 0.88, 1.0);
          mixC = clamp(0.18 + trowel * 0.14 + fine * 0.06, 0.05, 0.38);
        } else if (opts.kind === 'stone') {
          // Architectural urban masonry/concrete aggregate (replaces artificial marble contour rings)
          const macro = fbm2D(u * 4, v * 4, 3, 2.0, 0.5, seed);
          const grain = fbm2D(u * 32, v * 32, 2, 2.1, 0.5, seed + 47) * 0.25;
          const pit = hashFloat(idx, seed) < 0.03 ? -0.18 * wear : (hashFloat(idx + 7, seed) - 0.5) * 0.08;
          hVal = clamp(0.52 + macro * 0.14 + grain * 0.18 + pit, 0, 1);
          rVal = clamp(0.84 + macro * 0.08 - grain * 0.08, 0.62, 0.98);
          aoVal = clamp(0.92 + macro * 0.06 + pit * 0.4, 0.58, 1.0);
          mixC = clamp(0.32 + macro * 0.28 + grain * 0.22, 0, 1);
        } else if (opts.kind === 'fabric-weave') {
          const threadA = fbm2D(u * 72, v * 12, 2, 2.0, 0.5, seed + 11);
          const threadB = fbm2D(u * 12, v * 72, 2, 2.0, 0.5, seed + 29);
          const weave = clamp(0.5 + (threadA * 0.5 + threadB * 0.5) * 0.45, 0, 1);
          const fold = fbm2D(u * 5, v * 5, 3, 2.0, 0.5, seed);
          hVal = 0.42 + weave * 0.32 + fold * 0.16;
          rVal = clamp(0.84 + (1 - weave) * 0.12 + fold * 0.04, 0.72, 0.98);
          aoVal = clamp(0.76 + weave * 0.24, 0.62, 1.0);
          mixC = clamp(weave * 0.35 + (fold * 0.5 + 0.5) * 0.35, 0, 1);
        } else if (opts.kind === 'terrain-forest') {
          const soil = fbm2D(u * 8, v * 8, 4, 2.1, 0.55, seed);
          const moss = Math.max(0, fbm2D(u * 16, v * 16, 3, 2.0, 0.5, seed + 109));
          hVal = 0.5 + soil * 0.3 + moss * 0.15;
          rVal = clamp(0.78 + soil * 0.15 - moss * 0.1, 0.55, 0.98);
          aoVal = clamp(0.85 + soil * 0.15, 0.5, 1.0);
          mixC = clamp(0.35 + moss * 0.65, 0, 1);
        } else if (opts.kind === 'water' || opts.kind === 'glass') {
          const rip1 = fbm2D(u * 8, v * 8, 3, 2.0, 0.5, seed);
          const rip2 = Math.sin((u * 10 + v * 6) * Math.PI) * 0.15;
          hVal = 0.5 + (opts.kind === 'water' ? rip1 * 0.35 + rip2 : rip1 * 0.04);
          rVal = opts.kind === 'water' ? 0.06 : 0.04;
          aoVal = 1.0;
          mixC = 0.2 + rip1 * 0.2;
        } else if (opts.kind === 'organic-wet' || opts.kind === 'organic-porous' || opts.kind === 'organic-fibre') {
          const baseN = fbm2D(u * 12, v * 12, 4, 2.0, 0.5, seed);
          const detail =
            opts.kind === 'organic-fibre'
              ? Math.sin(v * 90 + baseN * 6) * 0.35
              : opts.kind === 'organic-porous'
                ? Math.pow(clamp(baseN * 0.5 + 0.5, 0, 1), 2.2) - 0.35
                : baseN * 0.3;
          hVal = 0.5 + detail * 0.4;
          rVal = clamp((opts.kind === 'organic-wet' ? 0.24 : 0.42) + detail * 0.12, 0.12, 0.72);
          aoVal = clamp(0.88 + detail * 0.15, 0.55, 1.0);
          mixC = clamp(0.4 + baseN * 0.35, 0, 1);
        } else if (opts.kind === 'rubber' || opts.kind === 'plastic-matte') {
          const grain = fbm2D(u * 26, v * 26, 3, 2.0, 0.5, seed) * 0.5 + hashFloat(idx, seed) * 0.16;
          hVal = clamp(0.5 + grain * 0.22, 0, 1);
          rVal = clamp((opts.kind === 'rubber' ? 0.84 : 0.54) + grain * 0.12, 0.38, 0.96);
          aoVal = clamp(0.92 + grain * 0.08, 0.7, 1.0);
          mixC = clamp(0.25 + grain * 0.25, 0, 1);
        } else {
          // clay
          const thumb = fbm2D(u * 10, v * 10, 3, 2.0, 0.5, seed);
          hVal = 0.5 + thumb * 0.2;
          rVal = clamp(0.62 + thumb * 0.12, 0.45, 0.85);
          aoVal = clamp(0.9 + thumb * 0.1, 0.7, 1.0);
          mixC = clamp(0.3 + thumb * 0.25, 0, 1);
        }

        heightF[idx] = clamp(hVal, 0, 1);
        const blendedSrgb = c1.clone().lerp(c2, clamp(mixC, 0, 1)).convertLinearToSRGB();
        const r = Math.round(clamp(blendedSrgb.r, 0, 1) * 255);
        const g = Math.round(clamp(blendedSrgb.g, 0, 1) * 255);
        const b = Math.round(clamp(blendedSrgb.b, 0, 1) * 255);

        const o = idx * 4;
        albedoB[o] = r;
        albedoB[o + 1] = g;
        albedoB[o + 2] = b;
        albedoB[o + 3] = 255;

        const rv = Math.round(clamp(rVal, 0, 1) * 255);
        roughB[o] = rv;
        roughB[o + 1] = rv;
        roughB[o + 2] = rv;
        roughB[o + 3] = 255;

        const av = Math.round(clamp(aoVal, 0, 1) * 255);
        aoB[o] = av;
        aoB[o + 1] = av;
        aoB[o + 2] = av;
        aoB[o + 3] = 255;

        const hv = Math.round(heightF[idx] * 255);
        heightB[o] = hv;
        heightB[o + 1] = hv;
        heightB[o + 2] = hv;
        heightB[o + 3] = 255;

        if (metalB) {
          const mv = Math.round(clamp(mVal, 0, 1) * 255);
          metalB[o] = mv;
          metalB[o + 1] = mv;
          metalB[o + 2] = mv;
          metalB[o + 3] = 255;
        }
      }
    }

    // Derive tangent-space normal map from height field using Sobel gradient
    const normalB = new Uint8Array(nPix * 4);
    const strength = opts.kind === 'glass' ? 0.35 : opts.kind === 'skin' ? 1.8 : 2.6;
    for (let y = 0; y < h; y++) {
      const ym = (y - 1 + h) % h;
      const yp = (y + 1) % h;
      for (let x = 0; x < w; x++) {
        const xm = (x - 1 + w) % w;
        const xp = (x + 1) % w;
        const hl = heightF[y * w + xm];
        const hr = heightF[y * w + xp];
        const hu = heightF[ym * w + x];
        const hd = heightF[yp * w + x];
        let nx = (hl - hr) * strength;
        let ny = (hu - hd) * strength;
        let nz = 1.0;
        const inv = 1 / Math.hypot(nx, ny, nz);
        nx *= inv;
        ny *= inv;
        nz *= inv;
        const o = (y * w + x) * 4;
        normalB[o] = Math.round((nx * 0.5 + 0.5) * 255);
        normalB[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        normalB[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        normalB[o + 3] = 255;
      }
    }

    const set: PBRTextureSet = {
      key,
      resolution: res,
      albedoMap: makeDataTexture(albedoB, w, h, THREE.SRGBColorSpace, repeat, anisotropy),
      normalMap: makeDataTexture(normalB, w, h, THREE.NoColorSpace, repeat, anisotropy),
      roughnessMap: makeDataTexture(roughB, w, h, THREE.NoColorSpace, repeat, anisotropy),
      aoMap: makeDataTexture(aoB, w, h, THREE.NoColorSpace, repeat, anisotropy),
      heightMap: makeDataTexture(heightB, w, h, THREE.NoColorSpace, repeat, anisotropy),
      metallicMap: metalB ? makeDataTexture(metalB, w, h, THREE.NoColorSpace, repeat, anisotropy) : undefined,
    };

    this.cache.set(key, set);
    return set;
  }

  public disposeAll(): void {
    for (const set of this.cache.values()) {
      set.albedoMap.dispose();
      set.normalMap.dispose();
      set.roughnessMap.dispose();
      set.aoMap.dispose();
      set.heightMap.dispose();
      set.metallicMap?.dispose();
    }
    this.cache.clear();
  }
}
