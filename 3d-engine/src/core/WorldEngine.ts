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
}

export class WorldEngine {
  public readonly projectName: string;
  public readonly scene = new THREE.Scene();
  public readonly runtime: DeterministicRuntime;
  public readonly timeline: TimelineEngine;
  public readonly identities = new IdentityManager();
  public readonly assets = new AssetRegistry();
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
  public readonly lighting = new LightingDirector();
  public readonly cameraDirector: CameraDirector;
  public readonly animationDirector = new AnimationDirector();
  public readonly physics = new PhysicsEngine();

  public readonly characters = new Map<string, RiggedCharacterInstance>();
  public readonly objects = new Map<string, ObjectInstance>();
  public readonly hdriPreset: HDRIPresetKind;
  private lightingInitialized = false;

  constructor(cfg: WorldEngineConfig) {
    this.projectName = cfg.projectName ?? 'universal-production';
    this.runtime = new DeterministicRuntime(cfg.masterSeed ?? this.projectName);
    this.style = cfg.style ?? createStyleBible('hyperrealistic-cinematic', { title: this.projectName });
    this.timeline = new TimelineEngine(cfg.durationSec, cfg.fps ?? 30);
    this.assets.registerBuiltInZackdAssets();
    this.characterRegistry = new CharacterRegistry(this.identities);
    this.objectRegistry = new ObjectRegistry(this.identities);
    this.characterDesigner = new CharacterDesigner(this.matEngine);
    this.objectDesigner = new ObjectDesigner(this.matEngine);
    this.worldBuilder = new WorldBuilder(this.matEngine);
    this.hdriPreset = cfg.hdriPreset ?? 'daylight-outdoor';

    const aspect =
      this.style.aspectRatio === '9:16'
        ? 9 / 16
        : this.style.aspectRatio === '1:1'
          ? 1
          : this.style.aspectRatio === '2.39:1'
            ? 2.39
            : 16 / 9;
    this.cameraDirector = new CameraDirector(40, aspect);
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

  public addCharacter(bp: CharacterIdentityBlueprint, gltfScene?: THREE.Group): RiggedCharacterInstance {
    this.characterRegistry.register(bp, this.projectName);
    const existing = this.characters.get(bp.id);
    if (existing) return existing;

    const inst = gltfScene ? this.characterDesigner.wrapGLTF(bp, gltfScene) : this.characterDesigner.build(bp);
    this.characters.set(bp.id, inst);
    this.scene.add(inst.group);
    return inst;
  }

  public addObject(bp: ObjectBlueprint): ObjectInstance {
    this.objectRegistry.register(bp, this.projectName);
    const existing = this.objects.get(bp.id);
    if (existing) return existing;

    const inst = this.objectDesigner.build(bp);
    this.objects.set(bp.id, inst);
    this.scene.add(inst.group);
    return inst;
  }

  public initGraphics(renderer: THREE.WebGLRenderer): void {
    if (this.lightingInitialized) return;
    const primaryZone = this.environmentRegistry.listZones()[0];
    if (primaryZone) {
      this.atmosphere.configure(primaryZone.blueprint.atmosphere);
    }
    this.lighting.installIntoScene(this.scene, renderer, this.style, this.hdriPreset);
    this.atmosphere.installIntoScene(this.scene);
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

    // Update atmosphere & lighting aligned to active focal point
    this.atmosphere.update(t, camSample.position);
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
}
