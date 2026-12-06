/**
 * WeatherController.ts
 * Deterministic environmental weather orchestration: rain streaks, ground puddle splash rings,
 * dynamic wet-surface PBR roughness/clearcoat adjustment, wind speed, fog density, and snow.
 */

import * as THREE from 'three';
import { hashFloat } from '../core/DeterministicRuntime.js';
import type { AtmosphereEngine } from './AtmosphereEngine.js';

export interface WeatherState {
  kind: 'clear' | 'rain' | 'snow' | 'fog' | 'wind';
  intensity: number; // 0..1
  wetness: number; // 0..1
  windMps: number;
}

export class WeatherController {
  private readonly atmosphere: AtmosphereEngine;
  private readonly splashGroup = new THREE.Group();
  private readonly splashRings: Array<{ mesh: THREE.Mesh; x: number; z: number; period: number; phase: number }> = [];
  private readonly wetMaterials: THREE.MeshPhysicalMaterial[] = [];
  private state: WeatherState = { kind: 'clear', intensity: 0, wetness: 0, windMps: 0.5 };

  constructor(atmosphere: AtmosphereEngine) {
    this.atmosphere = atmosphere;
    this.splashGroup.name = 'weatherSplashes';
  }

  public installIntoScene(scene: THREE.Scene, boundsXZ: [number, number] = [14, 16]): void {
    scene.add(this.splashGroup);
    if (this.state.kind === 'rain' && this.splashRings.length === 0) {
      const geo = new THREE.RingGeometry(0.015, 0.042, 14);
      geo.rotateX(-Math.PI / 2);
      for (let i = 0; i < 42; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: '#BFD8F2',
          transparent: true,
          opacity: 0.35,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(geo, mat);
        const x = (hashFloat(i * 5 + 1, 881) - 0.5) * boundsXZ[0];
        const z = (hashFloat(i * 5 + 2, 882) - 0.5) * boundsXZ[1];
        const period = 0.45 + hashFloat(i * 5 + 3, 883) * 0.45;
        const phase = hashFloat(i * 5 + 4, 884);
        mesh.position.set(x, 0.012, z);
        this.splashGroup.add(mesh);
        this.splashRings.push({ mesh, x, z, period, phase });
      }
    }

    // Collect street asphalt/sidewalk materials for dynamic rain wetness response
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshPhysicalMaterial) {
        const n = (obj.name + ' ' + obj.material.name).toLowerCase();
        if (n.includes('asphalt') || n.includes('sidewalk') || n.includes('street_road')) {
          this.wetMaterials.push(obj.material);
        }
      }
    });
  }

  public setWeather(state: WeatherState): void {
    this.state = { ...state };
    this.atmosphere.configure({
      particleKind: state.kind === 'rain' ? 'rain' : state.kind === 'snow' ? 'snow' : 'dust',
      windStrength: state.windMps,
    });
  }

  public update(timeSec: number, centerPos?: THREE.Vector3): void {
    this.atmosphere.update(timeSec, centerPos);
    for (const mat of this.wetMaterials) {
      const w = this.state.wetness;
      mat.roughness = THREE.MathUtils.lerp(0.82, 0.18, w);
      mat.clearcoat = THREE.MathUtils.lerp(0.0, 0.85, w);
      mat.clearcoatRoughness = THREE.MathUtils.lerp(0.5, 0.08, w);
    }

    const cx = centerPos?.x ?? 0;
    const cz = centerPos?.z ?? 0;
    for (const r of this.splashRings) {
      r.mesh.visible = this.state.kind === 'rain' && this.state.intensity > 0.05;
      if (!r.mesh.visible) continue;
      const u = ((timeSec / r.period + r.phase) % 1 + 1) % 1;
      const s = 0.35 + u * 2.1;
      r.mesh.scale.set(s, 1, s);
      r.mesh.position.set(cx + r.x, 0.014, cz + r.z);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.38 * this.state.intensity;
    }
  }
}
