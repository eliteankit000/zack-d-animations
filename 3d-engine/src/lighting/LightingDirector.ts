/**
 * LightingDirector.ts
 * Adaptive physically based lighting studio:
 * - HDRI / IBL integration + reflection probe support
 * - Key / fill / rim / bounce + subtle area-light approximations
 * - Volumetric light shafts when atmosphere calls for it
 * - Environment-aware exposure & natural color temperature transitions
 */

import * as THREE from 'three';
import { clamp, lerp } from '../core/DeterministicRuntime.js';
import type { StyleBible } from '../core/StyleBible.js';
import { kelvinToColor } from './ColorManager.js';
import { HDRIManager, type HDRIPresetKind } from './HDRIManager.js';
import { ShadowEngine, type ShadowConfig } from './ShadowEngine.js';

export interface LightingState {
  keyTemperatureK: number;
  keyIntensity: number;
  fillIntensity: number;
  rimIntensity: number;
  hemiIntensity: number;
  envIntensity: number;
  volumetricStrength: number;
  sunDirection: [number, number, number];
  exposure: number;
}

export class LightingDirector {
  public readonly group = new THREE.Group();
  public readonly keyLight: THREE.DirectionalLight;
  public readonly fillLight: THREE.DirectionalLight;
  public readonly rimLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly practicalLights: THREE.PointLight[] = [];
  public readonly reflectionProbe?: THREE.CubeCamera;
  private readonly hdriManager: HDRIManager;
  private volumetricCone?: THREE.Mesh;
  private sunOffset = new THREE.Vector3(6, 10, 7);

  private customLightingLocked = false;

  constructor(hdriManager = new HDRIManager(), enableReflectionProbe = false) {
    this.group.name = 'lightingDirector';
    this.hdriManager = hdriManager;

    this.keyLight = new THREE.DirectionalLight('#FFF3E0', 2.8);
    this.fillLight = new THREE.DirectionalLight('#C8E2FF', 0.9);
    this.fillLight.position.set(-5, 3.5, 4);
    this.rimLight = new THREE.DirectionalLight('#DAE8FF', 1.4);
    this.rimLight.position.set(4, 4.5, -5);
    this.hemiLight = new THREE.HemisphereLight('#DCEBFF', '#5A4A3A', 0.75);

    this.group.add(this.keyLight, this.keyLight.target, this.fillLight, this.rimLight, this.hemiLight);

    if (enableReflectionProbe) {
      const rt = new THREE.WebGLCubeRenderTarget(128, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      this.reflectionProbe = new THREE.CubeCamera(0.1, 100, rt);
    }
  }

  public installIntoScene(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    style: StyleBible,
    envPreset: HDRIPresetKind = 'studio-softbox',
    shadowCfg: Partial<ShadowConfig> = {}
  ): void {
    ShadowEngine.configureRenderer(renderer);
    ShadowEngine.configureKeyLight(this.keyLight, shadowCfg);

    const envMap = this.hdriManager.getProceduralEnv(renderer, envPreset);
    scene.environment = envMap;
    scene.environmentIntensity = 0.72;

    if (!this.customLightingLocked) {
      this.applyStyle(style);
    }
    scene.add(this.group);

    // Subtle volumetric sun/window shaft mesh
    if (!this.volumetricCone) {
      const coneGeo = new THREE.ConeGeometry(2.8, 9.0, 24, 1, true);
      const coneMat = new THREE.MeshBasicMaterial({
        color: kelvinToColor(style.lightingDirection.keyTemperatureK),
        transparent: true,
        opacity: 0.045 * style.lightingDirection.volumetricAtmosphere,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      this.volumetricCone = new THREE.Mesh(coneGeo, coneMat);
      this.volumetricCone.position.set(2.2, 4.5, 1.5);
      this.volumetricCone.rotation.z = 0.35;
      this.volumetricCone.rotation.x = -0.2;
      this.volumetricCone.visible = style.lightingDirection.volumetricAtmosphere > 0.05;
      this.group.add(this.volumetricCone);
    }
  }

  public async loadHDRIUrl(scene: THREE.Scene, renderer: THREE.WebGLRenderer, url: string, intensity = 0.78): Promise<void> {
    const envMap = await this.hdriManager.loadFromUrl(renderer, url);
    scene.environment = envMap;
    scene.environmentIntensity = intensity;
  }

  public addPracticalLight(color: string, intensity: number, position: [number, number, number], distance = 8): THREE.PointLight {
    const pt = new THREE.PointLight(color, intensity, distance, 2.0);
    pt.position.set(...position);
    this.group.add(pt);
    this.practicalLights.push(pt);
    return pt;
  }

  public applyStyle(style: StyleBible): void {
    const ld = style.lightingDirection;
    const keyCol = kelvinToColor(ld.keyTemperatureK);
    this.keyLight.color.copy(keyCol);
    this.keyLight.intensity = 2.6;
    this.fillLight.intensity = clamp(ld.fillRatio * 2.4, 0.2, 1.8);
    this.rimLight.intensity = clamp(ld.rimStrength * 2.2, 0.2, 2.6);
    this.hemiLight.intensity = ld.naturalBounce ? 0.75 : 0.45;
  }

  public evaluateState(state: Partial<LightingState>, focusTarget: THREE.Vector3, scene: THREE.Scene, renderer?: THREE.WebGLRenderer): void {
    if (state.keyIntensity != null || state.fillIntensity != null || state.rimIntensity != null) {
      this.customLightingLocked = true;
    }
    if (state.keyTemperatureK != null) this.keyLight.color.copy(kelvinToColor(state.keyTemperatureK));
    if (state.keyIntensity != null) this.keyLight.intensity = state.keyIntensity;
    if (state.fillIntensity != null) this.fillLight.intensity = state.fillIntensity;
    if (state.rimIntensity != null) this.rimLight.intensity = state.rimIntensity;
    if (state.hemiIntensity != null) this.hemiLight.intensity = state.hemiIntensity;
    if (state.envIntensity != null) scene.environmentIntensity = state.envIntensity;
    if (state.sunDirection) {
      this.sunOffset.set(...state.sunDirection).normalize().multiplyScalar(14);
    }
    if (this.volumetricCone && state.volumetricStrength != null) {
      const m = this.volumetricCone.material as THREE.MeshBasicMaterial;
      m.opacity = clamp(state.volumetricStrength * 0.08, 0, 0.14);
      this.volumetricCone.visible = m.opacity > 0.002;
    }
    if (renderer && state.exposure != null) {
      renderer.toneMappingExposure = clamp(state.exposure, 0.45, 2.0);
    }
    ShadowEngine.focusShadowOnTarget(this.keyLight, focusTarget, this.sunOffset);
  }

  /** Smoothly blend lighting between outdoor and indoor states as camera enters an interior zone. */
  public static blendStates(a: LightingState, b: LightingState, k: number): LightingState {
    const t = clamp(k, 0, 1);
    return {
      keyTemperatureK: lerp(a.keyTemperatureK, b.keyTemperatureK, t),
      keyIntensity: lerp(a.keyIntensity, b.keyIntensity, t),
      fillIntensity: lerp(a.fillIntensity, b.fillIntensity, t),
      rimIntensity: lerp(a.rimIntensity, b.rimIntensity, t),
      hemiIntensity: lerp(a.hemiIntensity, b.hemiIntensity, t),
      envIntensity: lerp(a.envIntensity, b.envIntensity, t),
      volumetricStrength: lerp(a.volumetricStrength, b.volumetricStrength, t),
      sunDirection: [
        lerp(a.sunDirection[0], b.sunDirection[0], t),
        lerp(a.sunDirection[1], b.sunDirection[1], t),
        lerp(a.sunDirection[2], b.sunDirection[2], t),
      ],
      exposure: lerp(a.exposure, b.exposure, t),
    };
  }
}
