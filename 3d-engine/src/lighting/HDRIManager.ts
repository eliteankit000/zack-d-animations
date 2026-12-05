/**
 * HDRIManager.ts
 * Generates physically plausible procedural equirectangular HDR environment maps
 * (daylight sky, golden hour, workshop warm, clinical studio, night moonlight, space)
 * and loads external .hdr files via RGBELoader + PMREMGenerator for IBL & reflections.
 */

import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

export type HDRIPresetKind = 'daylight-outdoor' | 'golden-hour' | 'forest-canopy' | 'studio-softbox' | 'industrial-workshop' | 'night-moonlight' | 'space';

export class HDRIManager {
  private readonly cache = new Map<string, { envMap: THREE.Texture; rawTex: THREE.Texture }>();

  public async loadFromUrl(renderer: THREE.WebGLRenderer, url: string): Promise<THREE.Texture> {
    const existing = this.cache.get(url);
    if (existing) return existing.envMap;
    const loader = new RGBELoader();
    const hdr = await loader.loadAsync(url);
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envMap = pmrem.fromEquirectangular(hdr).texture;
    pmrem.dispose();
    this.cache.set(url, { envMap, rawTex: hdr });
    return envMap;
  }

  /** Build a FloatType equirectangular HDR environment map procedurally and bake PMREM reflections. */
  public getProceduralEnv(renderer: THREE.WebGLRenderer, preset: HDRIPresetKind): THREE.Texture {
    const key = `proc:${preset}`;
    const existing = this.cache.get(key);
    if (existing) return existing.envMap;

    const w = 128;
    const h = 64;
    const data = new Float32Array(w * h * 4);

    const sunDir = new THREE.Vector3(0.45, 0.55, -0.7).normalize();
    let zenith = [0.22, 0.45, 0.85];
    let horizon = [0.75, 0.86, 0.96];
    let ground = [0.16, 0.14, 0.11];
    let sunRGB = [12.0, 10.8, 8.8];

    if (preset === 'golden-hour') {
      sunDir.set(0.75, 0.2, -0.62).normalize();
      zenith = [0.18, 0.3, 0.6];
      horizon = [0.95, 0.62, 0.36];
      ground = [0.15, 0.11, 0.08];
      sunRGB = [16.0, 9.5, 4.5];
    } else if (preset === 'forest-canopy') {
      zenith = [0.25, 0.44, 0.52];
      horizon = [0.46, 0.58, 0.44];
      ground = [0.09, 0.12, 0.07];
      sunRGB = [8.5, 8.0, 6.2];
    } else if (preset === 'studio-softbox') {
      zenith = [0.85, 0.88, 0.92];
      horizon = [0.52, 0.6, 0.68];
      ground = [0.22, 0.24, 0.28];
      sunRGB = [5.0, 4.8, 4.6];
    } else if (preset === 'industrial-workshop') {
      zenith = [0.32, 0.36, 0.42];
      horizon = [0.45, 0.38, 0.3];
      ground = [0.12, 0.11, 0.1];
      sunRGB = [7.5, 6.0, 4.2];
    } else if (preset === 'night-moonlight') {
      zenith = [0.02, 0.04, 0.1];
      horizon = [0.06, 0.1, 0.2];
      ground = [0.02, 0.02, 0.03];
      sunRGB = [2.2, 2.8, 4.2];
    } else if (preset === 'space') {
      zenith = [0.01, 0.015, 0.03];
      horizon = [0.03, 0.05, 0.1];
      ground = [0.01, 0.01, 0.02];
      sunRGB = [18.0, 17.5, 16.5];
    }

    const dir = new THREE.Vector3();
    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);
      const theta = (1 - v) * Math.PI;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const phi = u * Math.PI * 2;
        dir.set(-Math.sin(theta) * Math.sin(phi), Math.cos(theta), -Math.sin(theta) * Math.cos(phi));

        let r: number;
        let g: number;
        let b: number;
        if (dir.y >= 0) {
          const k = Math.pow(1 - dir.y, 2.2);
          r = zenith[0] * (1 - k) + horizon[0] * k;
          g = zenith[1] * (1 - k) + horizon[1] * k;
          b = zenith[2] * (1 - k) + horizon[2] * k;
        } else {
          const k = Math.min(1, -dir.y * 3.0);
          r = horizon[0] * (1 - k) + ground[0] * k;
          g = horizon[1] * (1 - k) + ground[1] * k;
          b = horizon[2] * (1 - k) + ground[2] * k;
        }

        // Softbox / sun highlight lobe
        const dot = Math.max(0, dir.dot(sunDir));
        const lobe = preset === 'studio-softbox' ? Math.pow(dot, 12) * 0.8 : Math.pow(dot, 64) * 1.0;
        r += sunRGB[0] * lobe;
        g += sunRGB[1] * lobe;
        b += sunRGB[2] * lobe;

        if (preset === 'studio-softbox') {
          // Rim softbox on opposite side
          const rimLobe = Math.pow(Math.max(0, -dir.x * 0.7 + dir.y * 0.5 - dir.z * 0.5), 10);
          r += 2.2 * rimLobe;
          g += 2.6 * rimLobe;
          b += 3.2 * rimLobe;
        }

        const idx = (y * w + x) * 4;
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = 1.0;
      }
    }

    const eqTex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
    eqTex.mapping = THREE.EquirectangularReflectionMapping;
    eqTex.colorSpace = THREE.LinearSRGBColorSpace;
    eqTex.magFilter = THREE.LinearFilter;
    eqTex.minFilter = THREE.LinearFilter;
    eqTex.needsUpdate = true;

    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envMap = pmrem.fromEquirectangular(eqTex).texture;
    pmrem.dispose();

    this.cache.set(key, { envMap, rawTex: eqTex });
    return envMap;
  }

  public disposeAll(): void {
    for (const item of this.cache.values()) {
      item.envMap.dispose();
      item.rawTex.dispose();
    }
    this.cache.clear();
  }
}
