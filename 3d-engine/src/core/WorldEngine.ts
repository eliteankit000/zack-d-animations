/**
 * WorldEngine.ts
 * Persistent single-world production coordinator (Section 7 & 11).
 * Owns the unified THREE.Scene, TimelineEngine, IdentityManager, AssetRegistry,
 * CharacterRegistry, ObjectRegistry, EnvironmentRegistry, MaterialRegistry,
 * LightingDirector, AtmosphereEngine, CameraDirector, AnimationDirector, and PhysicsEngine.
 */

import * as THREE from 'three';
import { AnimationDirector } from '../animation/AnimationDirector.js';
import { CameraDirector } from '../camera/CameraDirector.js';
import { CharacterDesigner, type RiggedCharacterInstance } from '../characters/CharacterDesigner.js';
import type { CharacterIdentityBlueprint } from '../characters/CharacterIdentity.js';
import { CharacterRegistry } from '../characters/CharacterRegistry.js';
import { AudioSyncEngine } from '../audio/AudioSyncEngine.js';
import { EnvironmentAnimationController } from '../environments/EnvironmentAnimationController.js';
import { AtmosphereEngine } from '../environments/AtmosphereEngine.js';
import { type EnvironmentBlueprint, type EnvironmentZoneConnection } from '../environments/EnvironmentDesigner.js';
import { EnvironmentRegistry, type BuiltEnvironmentZone } from '../environments/EnvironmentRegistry.js';
import { WorldBuilder } from '../environments/WorldBuilder.js';
import { LightingDirector } from '../lighting/LightingDirector.js';
import type { HDRIPresetKind } from '../lighting/HDRIManager.js';
import { MaterialRegistry } from '../materials/MaterialRegistry.js';
import { PBRMaterialEngine } from '../materials/PBRMaterialEngine.js';
import type { ObjectBlueprint } from '../objects/ObjectBlueprint.js';
import { ObjectDesigner, type ObjectInstance } from '../objects/ObjectDesigner.js';
import { ObjectRegistry } from '../objects/ObjectRegistry.js';
import { PhysicsEngine } from '../physics/PhysicsEngine.js';
import { AssetRegistry } from './AssetRegistry.js';
import { DeterministicRuntime } from './DeterministicRuntime.js';
import { GLBAssetLoader } from './GLBAssetLoader.js';
import { IdentityManager } from './IdentityManager.js';
import { createStyleBible, type StyleBible } from './StyleBible.js';
import { TimelineEngine } from './TimelineEngine.js';

export interface WorldEngineConfig {
  projectName?: string;
  durationSec: number;
  fps?: number;
  masterSeed?: string | number;
  style?: StyleBible;
  hdriPreset?: HDRIPresetKind;
  hdriUrl?: string;
}

export class WorldEngine {
  public readonly projectName: string;
  public readonly scene = new THREE.Scene();
  public readonly runtime: DeterministicRuntime;
  public readonly timeline: TimelineEngine;
  public readonly identities = new IdentityManager();
  public readonly assets = new AssetRegistry();
  public readonly glbLoader = new GLBAssetLoader();
  public readonly style: StyleBible;
  public readonly materials = new MaterialRegistry(new PBRMaterialEngine());
  public readonly matEngine = new PBRMaterialEngine();
  public readonly characterRegistry: CharacterRegistry;
  public readonly objectRegistry: ObjectRegistry;
  public readonly environmentRegistry = new EnvironmentRegistry();
  public readonly characterDesigner: CharacterDesigner;
  public readonly objectDesigner: ObjectDesigner;
  public readonly worldBuilder: WorldBuilder;
  public readonly atmosphere = new AtmosphereEngine();
  public readonly environmentAnim = new EnvironmentAnimationController(this.atmosphere);
  public readonly audioSync = new AudioSyncEngine();
  public readonly lighting = new LightingDirector();
  public readonly cameraDirector: CameraDirector;
  public readonly animationDirector = new AnimationDirector();
  public readonly physics = new PhysicsEngine();

  public readonly characters = new Map<string, RiggedCharacterInstance>();
  public readonly objects = new Map<string, ObjectInstance>();
  public readonly hdriPreset: HDRIPresetKind;
  public readonly hdriUrl?: string;
  private lightingInitialized = false;

  constructor(cfg: WorldEngineConfig) {
    this.projectName = cfg.projectName ?? 'universal-production';
    this.runtime = new DeterministicRuntime(cfg.masterSeed ?? this.projectName);
    this.style = cfg.style ?? createStyleBible('hyperrealistic-cinematic', { title: this.projectName });
    this.timeline = new TimelineEngine(cfg.durationSec, cfg.fps ?? 30);
    this.characterRegistry = new CharacterRegistry(this.identities);
    this.objectRegistry = new ObjectRegistry(this.identities);
    this.characterDesigner = new CharacterDesigner(this.matEngine);
    this.objectDesigner = new ObjectDesigner(this.matEngine);
    this.worldBuilder = new WorldBuilder(this.matEngine);
    this.hdriPreset = cfg.hdriPreset ?? 'daylight-outdoor';
    this.hdriUrl = cfg.hdriUrl;

    const aspect =
      this.style.aspectRatio === '9:16'
        ? 9 / 16
        : this.style.aspectRatio === '1:1'
          ? 1
          : this.style.aspectRatio === '2.39:1'
            ? 2.39
            : 16 / 9;
    this.cameraDirector = new CameraDirector(40, aspect);
    this.animationDirector.setAudioSync(this.audioSync);
    this.scene.background = new THREE.Color(this.style.colorPalette.background);
  }

  public addEnvironmentZone(bp: EnvironmentBlueprint): BuiltEnvironmentZone {
    this.identities.register(bp.id, 'environment', bp.name, bp, { project: this.projectName });
    const built = this.worldBuilder.buildZone(bp, this.atmosphere);
    this.environmentRegistry.registerZone(built);
    this.scene.add(built.group);
    return built;
  }

  public connectEnvironmentZones(conn: EnvironmentZoneConnection): void {
    this.environmentRegistry.addConnection(conn);
  }

  public addCharacter(
    bp: CharacterIdentityBlueprint,
    gltfScene?: THREE.Group,
    gltfOptions?: { isTposeGlb?: boolean; clips?: THREE.AnimationClip[]; normalizeHeight?: boolean; rotateYRad?: number }
  ): RiggedCharacterInstance {
    this.characterRegistry.register(bp, this.projectName);
    const existing = this.characters.get(bp.id);
    if (existing) return existing;

    const inst = gltfScene
      ? this.characterDesigner.wrapGLTF(bp, gltfScene, gltfOptions)
      : this.characterDesigner.build(bp);
    this.characters.set(bp.id, inst);
    this.scene.add(inst.group);
    return inst;
  }

  public addObject(
    bp: ObjectBlueprint,
    glbScene?: THREE.Group,
    glbOptions?: { clips?: THREE.AnimationClip[]; fitMode?: 'height' | 'maxDim' | 'none'; centerXZ?: boolean; overrideMaterial?: THREE.Material }
  ): ObjectInstance {
    this.objectRegistry.register(bp, this.projectName);
    const existing = this.objects.get(bp.id);
    if (existing) return existing;

    const inst = glbScene
      ? this.objectDesigner.wrapGLB(bp, glbScene, glbOptions)
      : this.objectDesigner.build(bp);
    this.objects.set(bp.id, inst);
    this.scene.add(inst.group);
    return inst;
  }

  public async initGraphicsAsync(renderer: THREE.WebGLRenderer): Promise<void> {
    this.initGraphics(renderer);
    if (this.hdriUrl) {
      try {
        await this.lighting.loadHDRIUrl(this.scene, renderer, this.hdriUrl);
      } catch (err) {
        console.warn(`HDRI URL load failed (${this.hdriUrl}), keeping procedural IBL:`, err);
      }
    }
  }

  public initGraphics(renderer: THREE.WebGLRenderer): void {
    if (this.lightingInitialized) return;
    const primaryZone = this.environmentRegistry.listZones()[0];
    if (primaryZone) {
      this.atmosphere.configure(primaryZone.blueprint.atmosphere);
    }
    this.lighting.installIntoScene(this.scene, renderer, this.style, this.hdriPreset);
    this.atmosphere.installIntoScene(this.scene);
    this.environmentAnim.installIntoScene(this.scene);
    this.lightingInitialized = true;
  }

  /**
   * Pure deterministic world evaluation at absolute timeline time `timeSec`.
   * Evaluates characters, objects, physics cache, environment shaders, lighting, and camera.
   */
  public evaluateAt(timeSec: number, renderer?: THREE.WebGLRenderer): {
    timeSec: number;
    focusDistanceM: number;
    aperture: number;
    maxBlur: number;
  } {
    const t = Math.max(0, Math.min(this.timeline.duration, timeSec));

    // Evaluate animations & physics
    this.animationDirector.evaluateAt(t, this.timeline, this.physics);

    // Update animated water shaders inside zones
    for (const z of this.environmentRegistry.listZones()) {
      z.group.traverse((o) => {
        const ws = o.userData.waterShader as THREE.ShaderMaterial | undefined;
        if (ws) ws.uniforms.uTime.value = t;
      });
    }

    // Evaluate continuous spline camera with obstacle & terrain collision avoidance
    const camSample = this.cameraDirector.evaluateAt(t, {
      obstacles: this.physics.collisions.getCameraObstacles(),
      terrainHeightAt: (x, z) => this.environmentRegistry.groundHeightAt(x, z),
      resolveSubjectPos: (id) => {
        const ch = this.characters.get(id);
        if (ch) return ch.rig.getSocketWorldPosition('head', new THREE.Vector3());
        const ob = this.objects.get(id);
        return ob ? ob.group.position.clone() : undefined;
      },
    });

    // Update living environment (background characters, weather/splashes, steam, traffic, atmosphere)
    this.environmentAnim.evaluateAt(t, camSample.position);
    if (this.lightingInitialized) {
      this.lighting.evaluateState({}, camSample.lookAt, this.scene, renderer);
    }

    return {
      timeSec: t,
      focusDistanceM: camSample.focusDistanceM,
      aperture: camSample.aperture,
      maxBlur: camSample.maxBlur,
    };
  }

  public evaluateFrame(frame: number, renderer?: THREE.WebGLRenderer) {
    const t = this.timeline.timeAtFrame(frame);
    return this.evaluateAt(t, renderer);
  }

  /** Free GPU geometries, materials, textures, and Rapier simulation memory cleanly. */
  public dispose(): void {
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m) continue;
          const std = m as THREE.MeshStandardMaterial;
          std.map?.dispose();
          std.normalMap?.dispose();
          std.roughnessMap?.dispose();
          std.metalnessMap?.dispose();
          std.aoMap?.dispose();
          m.dispose();
        }
      }
    });
    this.matEngine.getTextureEngine().disposeAll();
    this.glbLoader.dispose();
    this.physics.dispose();
  }
}
