/**
 * AtmosphereEngine.ts
 * Atmospheric scattering sky dome, fog, wind vector field, and deterministic
 * volumetric/particle atmosphere (dust motes, pollen, streak-based rain + splashes, snow, mist).
 */

import * as THREE from 'three';
import { hashFloat } from '../core/DeterministicRuntime.js';
import { createAtmosphericSkyShader } from '../materials/ShaderLibrary.js';

export interface AtmosphereConfig {
  skyZenith: string;
  skyHorizon: string;
  sunColor: string;
  sunDirection: [number, number, number];
  turbidity: number;
  fogColor: string;
  fogDensity: number;
  windStrength: number;
  windDirection: [number, number, number];
  particleKind: 'none' | 'dust' | 'pollen' | 'rain' | 'snow' | 'spores';
  particleCount: number;
  particleColor: string;
}

export class AtmosphereEngine {
  public readonly group = new THREE.Group();
  public readonly windTimeUniform = { value: 0 };
  public readonly windStrengthUniform = { value: 0.5 };
  private skyMesh?: THREE.Mesh;
  private skyMat?: THREE.ShaderMaterial;
  private particles?: THREE.Points;
  private rainLines?: THREE.LineSegments;
  private particleSeeds: Array<{ x0: number; y0: number; z0: number; speed: number; phase: number }> = [];
  private particleBounds: [number, number, number] = [24, 10, 24];
  private config: AtmosphereConfig;
  private sceneRef?: THREE.Scene;

  constructor(config: Partial<AtmosphereConfig> = {}) {
    this.group.name = 'atmosphereEngine';
    this.config = {
      skyZenith: '#2E6299',
      skyHorizon: '#C2DFF2',
      sunColor: '#FFF3DA',
      sunDirection: [0.45, 0.55, -0.7],
      turbidity: 0.35,
      fogColor: '#B5D3E6',
      fogDensity: 0.014,
      windStrength: 0.5,
      windDirection: [1, 0, 0.3],
      particleKind: 'dust',
      particleCount: 320,
      particleColor: '#FFF4DC',
      ...config,
    };
    this.windStrengthUniform.value = this.config.windStrength;
  }

  public getConfig(): AtmosphereConfig {
    return this.config;
  }

  public configure(partial: Partial<AtmosphereConfig>): void {
    const prevKind = this.config.particleKind;
    Object.assign(this.config, partial);
    this.windStrengthUniform.value = this.config.windStrength;
    if (this.skyMat) {
      this.skyMat.uniforms.uZenith.value.set(this.config.skyZenith);
      this.skyMat.uniforms.uHorizon.value.set(this.config.skyHorizon);
      this.skyMat.uniforms.uSunCol.value.set(this.config.sunColor);
      this.skyMat.uniforms.uSunDir.value.set(...this.config.sunDirection).normalize();
    }
    if (this.sceneRef && this.sceneRef.fog instanceof THREE.FogExp2) {
      this.sceneRef.fog.color.set(this.config.fogColor);
      this.sceneRef.fog.density = this.config.fogDensity;
    }
    if (prevKind !== this.config.particleKind && this.sceneRef) {
      this.rebuildParticles();
    }
  }

  private rebuildParticles(): void {
    if (this.particles) {
      this.group.remove(this.particles);
      this.particles.geometry.dispose();
      (this.particles.material as THREE.Material).dispose();
      this.particles = undefined;
    }
    if (this.rainLines) {
      this.group.remove(this.rainLines);
      this.rainLines.geometry.dispose();
      (this.rainLines.material as THREE.Material).dispose();
      this.rainLines = undefined;
    }

    if (this.config.particleKind === 'none' || this.config.particleCount <= 0) return;

    const bounds = this.particleBounds;
    const count = this.config.particleCount;
    this.particleSeeds = [];
    for (let i = 0; i < count; i++) {
      const x0 = (hashFloat(i * 3 + 1, 701) - 0.5) * bounds[0];
      const y0 = 0.2 + hashFloat(i * 3 + 2, 702) * bounds[1];
      const z0 = (hashFloat(i * 3 + 3, 703) - 0.5) * bounds[2];
      const speed = 0.55 + hashFloat(i, 704) * 0.75;
      const phase = hashFloat(i, 705) * Math.PI * 2;
      this.particleSeeds.push({ x0, y0, z0, speed, phase });
    }

    if (this.config.particleKind === 'rain') {
      // Velocity-aligned translucent rain streaks instead of square dots
      const pos = new Float32Array(count * 6);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.LineBasicMaterial({
        color: this.config.particleColor || '#C8DEFF',
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      });
      this.rainLines = new THREE.LineSegments(geo, mat);
      this.rainLines.frustumCulled = false;
      this.group.add(this.rainLines);
      return;
    }

    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = this.particleSeeds[i].x0;
      pos[i * 3 + 1] = this.particleSeeds[i].y0;
      pos[i * 3 + 2] = this.particleSeeds[i].z0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: this.config.particleColor,
      size: 0.048,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    this.particles = new THREE.Points(geo, mat);
    this.particles.frustumCulled = false;
    this.group.add(this.particles);
  }

  public installIntoScene(scene: THREE.Scene, bounds: [number, number, number] = [24, 10, 24]): void {
    this.sceneRef = scene;
    this.particleBounds = bounds;
    if (!this.skyMesh) {
      this.skyMat = createAtmosphericSkyShader({
        sunDirection: new THREE.Vector3(...this.config.sunDirection),
        zenithColor: this.config.skyZenith,
        horizonColor: this.config.skyHorizon,
        sunColor: this.config.sunColor,
        turbidity: this.config.turbidity,
      });
      this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(220, 36, 24), this.skyMat);
      this.skyMesh.name = 'atmosphericSkyDome';
      this.group.add(this.skyMesh);
    }

    scene.fog = new THREE.FogExp2(this.config.fogColor, this.config.fogDensity);
    if (!this.particles && !this.rainLines) {
      this.rebuildParticles();
    }
    scene.add(this.group);
  }

  /** Pure time-driven update (zero cumulative drift). */
  public update(timeSec: number, centerPos?: THREE.Vector3, overrides?: Partial<AtmosphereConfig>): void {
    this.windTimeUniform.value = timeSec;
    if (overrides?.windStrength != null) {
      this.windStrengthUniform.value = overrides.windStrength;
    }
    if (this.skyMesh && centerPos) {
      this.skyMesh.position.set(centerPos.x, 0, centerPos.z);
    }
    if (this.skyMat && overrides) {
      if (overrides.skyZenith) this.skyMat.uniforms.uZenith.value.set(overrides.skyZenith);
      if (overrides.skyHorizon) this.skyMat.uniforms.uHorizon.value.set(overrides.skyHorizon);
      if (overrides.sunColor) this.skyMat.uniforms.uSunCol.value.set(overrides.sunColor);
    }

    const [bx, by, bz] = this.particleBounds;
    const cx = centerPos?.x ?? 0;
    const cz = centerPos?.z ?? 0;
    const windX = this.config.windDirection[0] * this.windStrengthUniform.value;
    const windZ = this.config.windDirection[2] * this.windStrengthUniform.value;
    const wrap = (v: number, span: number, center: number) => {
      const half = span * 0.5;
      const rel = (((v - center + half) % span) + span) % span - half;
      return center + rel;
    };

    if (this.rainLines && this.particleSeeds.length > 0) {
      const posAttr = this.rainLines.geometry.attributes.position as THREE.BufferAttribute;
      const streakLen = 0.38;
      const tiltX = windX * 0.06;
      const tiltZ = windZ * 0.06;
      for (let i = 0; i < this.particleSeeds.length; i++) {
        const s = this.particleSeeds[i];
        const fallSpeed = 9.5 * s.speed;
        const x = wrap(s.x0 + windX * timeSec * 1.4, bx, cx);
        const z = wrap(s.z0 + windZ * timeSec * 1.4, bz, cz);
        const y = 0.05 + ((((s.y0 - timeSec * fallSpeed) - 0.05) % by) + by) % by;
        posAttr.setXYZ(i * 2, x, y, z);
        posAttr.setXYZ(i * 2 + 1, x - tiltX, y + streakLen, z - tiltZ);
      }
      posAttr.needsUpdate = true;
      return;
    }

    if (this.particles && this.particleSeeds.length > 0) {
      const posAttr = this.particles.geometry.attributes.position as THREE.BufferAttribute;
      const kind = this.config.particleKind;
      for (let i = 0; i < this.particleSeeds.length; i++) {
        const s = this.particleSeeds[i];
        let x = s.x0 + Math.sin(timeSec * 0.45 * s.speed + s.phase) * 0.6 + windX * timeSec * 0.35;
        let y = s.y0 + Math.cos(timeSec * 0.35 * s.speed + s.phase) * 0.25;
        let z = s.z0 + Math.cos(timeSec * 0.4 * s.speed + s.phase) * 0.6 + windZ * timeSec * 0.35;
        if (kind === 'snow') y = s.y0 - timeSec * 0.9 * s.speed;
        x = wrap(x, bx, cx);
        z = wrap(z, bz, cz);
        y = 0.15 + (((y - 0.15) % by) + by) % by;
        posAttr.setXYZ(i, x, y, z);
      }
      posAttr.needsUpdate = true;
    }
  }
}
