/**
 * CinematicTestProductions.ts
 * Script-driven Cinematic Production Engine powering arbitrary stories and the 5 real test scenarios:
 *  - TEST A: "A man is eating food in a restaurant."
 *  - TEST B: "A Polish police officer catches a man."
 *  - TEST C: "A frightened man tells another person what happened."
 *  - TEST D: "A man enters a car and drives away."
 *  - TEST E: "A man walks alone through a rainy city street at night."
 */

import * as THREE from 'three';
import { AudioSyncEngine } from '../audio/AudioSyncEngine.js';
import { CameraDirector } from '../camera/CameraDirector.js';
import { CameraPath, type CameraWaypoint } from '../camera/CameraPath.js';
import { CinematicCameraDirector } from '../camera/CinematicCameraDirector.js';
import { BodyAnimationController } from '../characters/BodyAnimationController.js';
import { CharacterAnimator, type CharacterAnimationFrame } from '../characters/CharacterAnimator.js';
import { createCharacterBlueprint, type CharacterIdentityBlueprint } from '../characters/CharacterIdentity.js';
import { CharacterPerformanceController } from '../characters/CharacterPerformanceController.js';
import type { RiggedCharacterInstance } from '../characters/CharacterDesigner.js';
import { IKController } from '../characters/IKController.js';
import { MotionRetargetingController } from '../characters/MotionRetargetingController.js';
import { clamp, cubicInOut, lerp, smootherstep } from '../core/DeterministicRuntime.js';
import type { AssetManifestRecord, GLBAssetLoader } from '../core/GLBAssetLoader.js';
import { createStyleBible } from '../core/StyleBible.js';
import { WorldEngine } from '../core/WorldEngine.js';
import { EnvironmentDesigner } from '../environments/EnvironmentDesigner.js';
import { CharacterInteractionController } from '../objects/CharacterInteractionController.js';
import { createObjectBlueprint } from '../objects/ObjectBlueprint.js';
import type { ObjectInstance } from '../objects/ObjectDesigner.js';
import { PhysicsAnimationBridge } from '../physics/PhysicsAnimationBridge.js';
import { ActionTimelineCompiler, type CompiledProductionTimeline } from '../story/ActionTimelineCompiler.js';
import { CharacterStateManager } from '../story/CharacterStateManager.js';
import { SceneStateManager } from '../story/SceneStateManager.js';
import { ScriptSemanticAnalyzer, type ScriptSemanticPlan } from '../story/ScriptSemanticAnalyzer.js';
import { StoryEventPlanner, type StoryEvent, type StoryProductionPlan } from '../story/StoryEventPlanner.js';
import { WordTimestampMapper, type ZackdLinesJsonPayload, type ZackdWordJsonItem } from '../story/WordTimestampMapper.js';
import {
  applyPolishPoliceUniform,
  createArticulatedSedan,
  createCrystalWaterGlass,
  createForkUtensil,
  createPlatedMeal,
  wrapCarConceptAsSedan,
} from './CinematicPropsAndWardrobe.js';
import { PhotoPBRTextureLoader } from '../materials/PhotoPBRTextureLoader.js';

export type CinematicTestScenarioId =
  | 'testA_restaurant'
  | 'testB_police_arrest'
  | 'testC_emotional_conversation'
  | 'testD_vehicle_interaction'
  | 'testE_rainy_night_street';

export interface CinematicProductionOptions {
  projectName?: string;
  scriptText: string;
  scenarioId?: CinematicTestScenarioId;
  durationSec?: number;
  fps?: number;
  aspectRatio?: '16:9' | '9:16';
  assetBaseUrl?: string;
  linesJson?: ZackdLinesJsonPayload;
  wordsJson?: ZackdWordJsonItem[];
  allowOfflineProceduralFallback?: boolean;
}

export interface CinematicProductionResult {
  world: WorldEngine;
  audio: AudioSyncEngine;
  semantic: ScriptSemanticPlan;
  plan: StoryProductionPlan;
  compiled: CompiledProductionTimeline;
  charStateManager: CharacterStateManager;
  sceneStateManager: SceneStateManager;
  shotTypes: string[];
  authorizedCutTimes: number[];
}

async function tryRegisterManifest(world: WorldEngine, assetBaseUrl: string): Promise<void> {
  try {
    const res = await fetch(`${assetBaseUrl}/asset-manifest.json`);
    if (!res.ok) return;
    const data = (await res.json()) as { assets?: AssetManifestRecord[] };
    if (Array.isArray(data.assets) && data.assets.length > 0) {
      world.assets.registerVerifiedManifest(data.assets, assetBaseUrl);
    }
  } catch {
    // Non-browser Node unit tests may run without HTTP static asset server
  }
}

async function loadClipMap(
  loader: GLBAssetLoader,
  assetBaseUrl: string,
  files: Array<[string, string]>
): Promise<Map<string, THREE.AnimationClip>> {
  const out = new Map<string, THREE.AnimationClip>();
  await Promise.all(
    files.map(async ([alias, relPath]) => {
      try {
        const res = await loader.load(`${assetBaseUrl}/models/animations/${relPath}`);
        if (res.animations[0]) {
          out.set(alias.toLowerCase(), res.animations[0]);
        }
      } catch {
        // Optional animation clip unavailable
      }
    })
  );
  return out;
}

async function createActorWithClips(options: {
  world: WorldEngine;
  assetBaseUrl: string;
  blueprint: CharacterIdentityBlueprint;
  glbRelPath: string;
  clipMap: Map<string, THREE.AnimationClip>;
  allowFallback: boolean;
  canFetchAssets?: boolean;
}): Promise<RiggedCharacterInstance> {
  const { world, assetBaseUrl, blueprint, glbRelPath, clipMap, allowFallback } = options;
  const canFetch =
    options.canFetchAssets ??
    (typeof window !== 'undefined' || assetBaseUrl.startsWith('http://') || assetBaseUrl.startsWith('https://'));
  if (!canFetch) {
    return world.addCharacter(blueprint);
  }
  try {
    const loaded = await world.glbLoader.load(`${assetBaseUrl}/${glbRelPath}`, {
      targetHeightM: blueprint.heightMeters,
      groundToZero: true,
    });
    const inst = world.addCharacter(blueprint, loaded.scene, {
      clips: loaded.animations,
      normalizeHeight: false,
    });
    for (const [alias, clip] of clipMap) {
      MotionRetargetingController.attachRetargetedClip(inst, clip, alias, { stripRootXZ: true });
    }
    return inst;
  } catch (err) {
    if (!allowFallback) throw err;
    return world.addCharacter(blueprint);
  }
}

async function addPropOrFallback(options: {
  world: WorldEngine;
  assetBaseUrl: string;
  glbRelPath?: string;
  blueprint: ReturnType<typeof createObjectBlueprint>;
  fitMode?: 'height' | 'maxDim' | 'none';
  canFetchAssets?: boolean;
}): Promise<ObjectInstance> {
  const { world, assetBaseUrl, glbRelPath, blueprint, fitMode } = options;
  const canFetch =
    options.canFetchAssets ??
    (typeof window !== 'undefined' || assetBaseUrl.startsWith('http://') || assetBaseUrl.startsWith('https://'));
  if (glbRelPath && canFetch) {
    try {
      const loaded = await world.glbLoader.load(`${assetBaseUrl}/${glbRelPath}`);
      if (glbRelPath.includes('fire_hydrant') || glbRelPath.includes('metal_trash_can')) {
        loaded.scene.traverse((obj) => {
          if (obj.name.toLowerCase().includes('_aged')) {
            obj.visible = false;
          }
        });
      }
      if (glbRelPath.includes('WoodenTable_01')) {
        loaded.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
            obj.material.roughnessMap = null;
            obj.material.metalnessMap = null;
            obj.material.roughness = 0.80;
            obj.material.metalness = 0.0;
            obj.material.envMapIntensity = 0.42;
            obj.material.needsUpdate = true;
          }
        });
      }
      if (glbRelPath.includes('hanging_picture_frame_01')) {
        loaded.scene.traverse((obj) => {
          const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          if (obj.name.toLowerCase().includes('glass') || mat?.name?.toLowerCase().includes('glass')) {
            obj.visible = false;
          }
        });
      }
      return world.addObject(blueprint, loaded.scene, {
        clips: loaded.animations,
        fitMode: fitMode ?? 'height',
      });
    } catch {
      // Fallback to specialized parametric geometry
    }
  }
  return world.addObject(blueprint);
}

async function loadGlbTemplateSafe(world: WorldEngine, assetBaseUrl: string, glbRelPath: string, canFetch: boolean): Promise<THREE.Group | undefined> {
  if (!canFetch) return undefined;
  try {
    const loaded = await world.glbLoader.load(`${assetBaseUrl}/${glbRelPath}`);
    return loaded.scene;
  } catch {
    return undefined;
  }
}

async function applyEnvironmentPhotoPBR(
  zoneGroup: THREE.Group,
  assetBaseUrl: string,
  canFetch: boolean,
  mode: 'restaurant' | 'home' | 'street' | 'rain-street'
): Promise<void> {
  if (!canFetch) return;
  const tasks: Array<Promise<unknown>> = [];
  zoneGroup.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || Array.isArray(obj.material)) return;
    const n = obj.name.toLowerCase();
    const mat = obj.material;
    if (mode === 'restaurant' || mode === 'home') {
      if (n.includes('interior_floor')) {
        tasks.push(PhotoPBRTextureLoader.applyToMaterial(assetBaseUrl, 'wooden_floor_02', mat, { repeat: [5, 5], tintHex: '#C7A98B', roughness: 0.74, normalScale: 0.52 }));
      } else if (n.includes('interior_wall') || n.includes('solid_wall') || n.includes('interior_ceiling')) {
        tasks.push(PhotoPBRTextureLoader.applyToMaterial(assetBaseUrl, 'white_plaster_rough_01', mat, { repeat: [4, 2], tintHex: mode === 'restaurant' ? '#F3ECE2' : '#EFECE6', roughness: 0.94, normalScale: 0.35 }));
      }
    } else {
      if (n.includes('street_road_surface') || n.includes('urban_horizon_skirt')) {
        tasks.push(
          PhotoPBRTextureLoader.applyToMaterial(assetBaseUrl, 'asphalt_02', mat, {
            repeat: [2, 10],
            tintHex: mode === 'rain-street' ? '#2A303A' : '#4D525B',
            roughness: mode === 'rain-street' ? 0.24 : 0.78,
            normalScale: 0.68,
          })
        );
      } else if (n.includes('sidewalk_')) {
        tasks.push(
          PhotoPBRTextureLoader.applyToMaterial(assetBaseUrl, 'brick_pavement_02', mat, {
            repeat: [3, 12],
            tintHex: mode === 'rain-street' ? '#4C525C' : '#96999E',
            roughness: mode === 'rain-street' ? 0.32 : 0.84,
            normalScale: 0.72,
          })
        );
      } else if (n.includes('urban_building_l')) {
        tasks.push(PhotoPBRTextureLoader.applyToMaterial(assetBaseUrl, 'red_brick_plaster_patch_02', mat, { repeat: [3, 2], tintHex: mode === 'rain-street' ? '#6B6664' : '#9A8C84', roughness: 0.88, normalScale: 0.75 }));
      } else if (n.includes('urban_building_r') || n.includes('urban_far_block')) {
        tasks.push(PhotoPBRTextureLoader.applyToMaterial(assetBaseUrl, 'brick_wall_005', mat, { repeat: [3, 2], tintHex: mode === 'rain-street' ? '#585A62' : '#85807C', roughness: 0.88, normalScale: 0.75 }));
      }
    }
  });
  await Promise.all(tasks);
}

function findActiveEvent(events: StoryEvent[], timeSec: number): StoryEvent {
  for (let i = events.length - 1; i >= 0; i--) {
    if (timeSec >= events[i].startTime - 1e-4) return events[i];
  }
  return events[0];
}

function makeCharacterBlueprintFromSemantic(
  id: string,
  name: string,
  heightMeters: number,
  primaryHex: string,
  secondaryHex: string,
  defaultExpr: string,
  voiced = false
): CharacterIdentityBlueprint {
  return createCharacterBlueprint({
    id,
    name,
    category: 'realistic-human',
    heightMeters,
    visualStyle: 'photorealistic',
    voiceAssociation: voiced ? { voiceId: 'am_michael', pitchHz: 115, speakingRateWps: 2.7 } : undefined,
    clothing: {
      style: 'realistic-wardrobe',
      topColor: primaryHex,
      bottomColor: secondaryHex,
      footwearColor: '#1B1E24',
      accentColor: '#C8CED8',
      hasCoatOrCape: false,
    },
    personalityProfile: {
      temperament: defaultExpr === 'fear' ? 'anxious' : 'calm',
      defaultExpression: defaultExpr,
      postureConfidence: 0.65,
    },
  });
}

/** Build any script-driven cinematic production (auto-detecting or running explicit scenarioId). */
export async function createScriptDrivenCinematicProduction(
  opts: CinematicProductionOptions
): Promise<CinematicProductionResult> {
  const assetBaseUrl = opts.assetBaseUrl ?? '/assets/shared';
  const allowFallback = opts.allowOfflineProceduralFallback ?? false;
  const canFetchAssets =
    typeof window !== 'undefined' || assetBaseUrl.startsWith('http://') || assetBaseUrl.startsWith('https://');
  const fps = opts.fps ?? 30;
  const aspectRatio = opts.aspectRatio ?? '16:9';

  const semantic = ScriptSemanticAnalyzer.analyze(opts.scriptText, opts.projectName ?? 'Cinematic Story');
  const scenarioId: CinematicTestScenarioId =
    opts.scenarioId ??
    (semantic.location.environmentCategory === 'restaurant'
      ? 'testA_restaurant'
      : semantic.characters[0]?.role === 'police-officer'
        ? 'testB_police_arrest'
        : semantic.allPhrases.some((p) => p.action === 'enter-vehicle' || p.action === 'drive')
          ? 'testD_vehicle_interaction'
          : semantic.location.weather === 'rain' || semantic.location.timeOfDay === 'night'
            ? 'testE_rainy_night_street'
            : 'testC_emotional_conversation');

  const durationSec =
    opts.durationSec ??
    (scenarioId === 'testD_vehicle_interaction' ? 9.0 : 8.0);

  const isNight = scenarioId === 'testE_rainy_night_street';
  const isWarmRest = scenarioId === 'testA_restaurant';
  const hdriUrl = isNight
    ? `${assetBaseUrl}/hdri/solitude_night_2k.hdr`
    : `${assetBaseUrl}/hdri/studio_small_09_2k.hdr`;

  const style = createStyleBible(isNight ? 'hyperrealistic-cinematic' : 'photorealistic', {
    title: opts.projectName ?? scenarioId,
    aspectRatio,
    allowEditorialCuts: true,
    lightingDirection: {
      keyTemperatureK: isNight ? 5800 : isWarmRest ? 3500 : 5000,
      fillRatio: isNight ? 0.25 : 0.42,
      rimStrength: isNight ? 0.55 : 0.42,
      volumetricAtmosphere: isNight ? 0.5 : 0.12,
      naturalBounce: true,
    },
    renderingConfig: {
      toneMapping: 'aces',
      exposure: isNight ? 1.15 : isWarmRest ? 0.9 : 1.0,
      maxBloom: isWarmRest ? 0.14 : 0.22,
      saturation: isNight ? 0.94 : 1.0,
      contrast: 1.06,
      grain: 0.008,
      vignette: 0.14,
    },
  });

  const world = new WorldEngine({
    projectName: opts.projectName ?? scenarioId,
    durationSec,
    fps,
    style,
    hdriPreset: isNight ? 'night-moonlight' : isWarmRest ? 'golden-hour' : 'daylight-outdoor',
    hdriUrl: canFetchAssets ? hdriUrl : undefined,
  });
  if (canFetchAssets) {
    await tryRegisterManifest(world, assetBaseUrl);
  }

  const timings = WordTimestampMapper.buildTimings({
    phrases: semantic.allPhrases,
    durationSec,
    fps,
    linesJson: opts.linesJson,
    wordsJson: opts.wordsJson,
  });
  const plan = StoryEventPlanner.plan(semantic, timings.phraseTimings, durationSec, fps);
  const compiled = ActionTimelineCompiler.compile(plan, world.timeline, world.audioSync, {
    lines: timings.lines,
    words: timings.words,
  });

  const charStateManager = new CharacterStateManager(world.characterRegistry);
  const sceneStateManager = new SceneStateManager(semantic.location.id, semantic.location.weather);

  // Shared RPM animation clips (loaded only when HTTP/browser context is active)
  const clipMap = canFetchAssets
    ? await loadClipMap(world.glbLoader, assetBaseUrl, [
        ['idle', 'M_Standing_Idle_001.glb'],
        ['idle2', 'M_Standing_Idle_002.glb'],
        ['walk', 'M_Walk_001.glb'],
        ['jog', 'M_Jog_001.glb'],
        ['run', 'M_Run_001.glb'],
        ['talk', 'M_Talking_001.glb'],
        ['talk2', 'M_Talking_002.glb'],
        ['expr_alert', 'M_Expr_002.glb'],
        ['expr_fear', 'M_Expr_011.glb'],
      ])
    : new Map<string, THREE.AnimationClip>();

  let waypoints: CameraWaypoint[] = [];
  let authorizedCutTimes: number[] = [];
  const shotTypes: string[] = [];

  // Shared CarConcept template for realistic vehicle traffic when HTTP assets are live
  const carTrafficTemplate = await loadGlbTemplateSafe(world, assetBaseUrl, 'mechanical/CarConcept.glb', canFetchAssets);

  // =====================================================================
  // TEST A: RESTAURANT ("A man is eating food in a restaurant.")
  // =====================================================================
  if (scenarioId === 'testA_restaurant') {
    const zone = world.addEnvironmentZone(
      EnvironmentDesigner.createBlueprint({
        id: 'rest_zone',
        name: 'Restaurant Dining Room',
        category: 'restaurant',
        sizeM: [12, 4.2, 12],
        openPortals: [],
        includeWindow: true,
        atmosphere: {
          skyZenith: '#28456A',
          skyHorizon: '#E0C8AC',
          sunColor: '#FFE8C8',
          fogColor: '#2B221B',
          fogDensity: 0.008,
          windStrength: 0.05,
          particleKind: 'dust',
        },
      })
    );
    await applyEnvironmentPhotoPBR(zone.group, assetBaseUrl, canFetchAssets, 'restaurant');
    PhysicsAnimationBridge.registerEnvironmentObstacles(world.physics, zone.group, 'rest_arch');

    // Warm restaurant practical pendant & wall sconce lights
    const p1 = world.lighting.addPracticalLight('#FFD29D', 1.8, [0, 2.7, 0], 9);
    const p2 = world.lighting.addPracticalLight('#FFC788', 1.4, [-3.0, 2.7, -2.5], 8);
    const p3 = world.lighting.addPracticalLight('#FFC788', 1.4, [3.2, 2.7, -2.0], 8);
    world.environmentAnim.ambient.registerFlickerLight(p1, 1);
    world.environmentAnim.ambient.registerFlickerLight(p2, 2);

    world.lighting.evaluateState(
      {
        keyTemperatureK: 3400,
        keyIntensity: 1.18,
        fillIntensity: 0.42,
        rimIntensity: 0.78,
        hemiIntensity: 0.4,
        envIntensity: 0.4,
        exposure: 0.88,
      },
      new THREE.Vector3(0, 1.0, -0.35),
      world.scene
    );

    // Hero dining table (clamp excessive tabletop wood glare) & chair + gourmet tableware
    const table = await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/WoodenTable_01.glb',
      blueprint: createObjectBlueprint({
        id: 'dining_table',
        name: 'Restaurant Dining Table',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [1.3, 0.76, 0.9],
        initialTransform: { position: [0, 0, 0.05], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
    });
    table.group.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
        o.material.roughnessMap = null;
        o.material.metalnessMap = null;
        o.material.roughness = 0.78;
        o.material.metalness = 0.0;
        o.material.envMapIntensity = 0.55;
        o.material.needsUpdate = true;
      }
    });
    const chair = await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/SheenChair.glb',
      blueprint: createObjectBlueprint({
        id: 'dining_chair',
        name: 'Restaurant Chair',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [0.56, 0.88, 0.56],
        initialTransform: { position: [0, 0, -0.58], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
    });

    const platePos: [number, number, number] = [0, 0.76, -0.16];
    const plate = createPlatedMeal(
      createObjectBlueprint({
        id: 'ceramic_plate',
        name: 'Dinner Plate & Meal',
        category: 'everyday',
        subcategory: 'food',
        dimensionsM: [0.29, 0.06, 0.29],
        initialTransform: { position: platePos, rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
      world.matEngine
    );
    world.objects.set(plate.id, plate);
    world.scene.add(plate.group);

    const forkRestPos = new THREE.Vector3(-0.22, 0.765, -0.18);
    const fork = createForkUtensil(
      createObjectBlueprint({
        id: 'utensil_fork',
        name: 'Stainless Steel Fork',
        category: 'everyday',
        subcategory: 'tool',
        dimensionsM: [0.025, 0.015, 0.2],
        initialTransform: {
          position: [forkRestPos.x, forkRestPos.y, forkRestPos.z],
          rotationEuler: [0, 0.08, 0],
          scale: [1, 1, 1],
        },
      }),
      world.matEngine
    );
    world.objects.set(fork.id, fork);
    world.scene.add(fork.group);

    const waterGlass = createCrystalWaterGlass(
      createObjectBlueprint({
        id: 'water_glass',
        name: 'Crystal Water Glass',
        category: 'everyday',
        subcategory: 'container',
        dimensionsM: [0.075, 0.13, 0.075],
        materialAssignments: { primary: 'glass' },
        initialTransform: { position: [0.22, 0.76, -0.1], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      })
    );
    world.objects.set(waterGlass.id, waterGlass);
    world.scene.add(waterGlass.group);

    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/wine_bottles_01.glb',
      blueprint: createObjectBlueprint({
        id: 'wine_bottle',
        name: 'Table Wine Bottle',
        category: 'everyday',
        subcategory: 'container',
        dimensionsM: [0.16, 0.32, 0.16],
        initialTransform: { position: [-0.46, 0.76, 0.14], rotationEuler: [0, 0.4, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/brass_candleholders.glb',
      blueprint: createObjectBlueprint({
        id: 'table_candle',
        name: 'Table Brass Candelabra',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [0.16, 0.34, 0.16],
        initialTransform: { position: [-0.48, 0.76, 0.16], rotationEuler: [0, 0.25, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/GlassVaseFlowers.glb',
      blueprint: createObjectBlueprint({
        id: 'table_flowers',
        name: 'Table Floral Centerpiece',
        category: 'natural',
        subcategory: 'tree',
        dimensionsM: [0.16, 0.24, 0.16],
        initialTransform: { position: [-0.84, 0.76, 0.24], rotationEuler: [0, 0.35, 0], scale: [0.65, 0.65, 0.65] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/croissant.glb',
      blueprint: createObjectBlueprint({
        id: 'bread_croissant',
        name: 'Artisan Croissant',
        category: 'everyday',
        subcategory: 'food',
        dimensionsM: [0.11, 0.055, 0.08],
        initialTransform: { position: [0.24, 0.76, -0.26], rotationEuler: [0, -0.4, 0], scale: [1, 1, 1] },
      }),
    });

    // Rich Restaurant Room Architecture: Chandelier, Sconces, Menu Board, Art Frames, Wine Cabinet, Bar Stools, Palms
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/Chandelier_01.glb',
      blueprint: createObjectBlueprint({
        id: 'rest_chandelier',
        name: 'Restaurant Chandelier',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [0.95, 0.9, 0.95],
        initialTransform: { position: [0, 3.2, 0], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
    });
    for (const [si, sx, sy, sz, ry] of [
      ['sconce_r1', 5.82, 2.25, -2.5, -Math.PI / 2],
      ['sconce_r2', 5.82, 2.25, 2.0, -Math.PI / 2],
      ['sconce_b1', 0.0, 2.25, -5.82, 0],
    ] as Array<[string, number, number, number, number]>) {
      await addPropOrFallback({
        world,
        assetBaseUrl,
        glbRelPath: 'interior/industrial_wall_sconce.glb',
        blueprint: createObjectBlueprint({
          id: si,
          name: 'Wall Sconce',
          category: 'everyday',
          subcategory: 'furniture',
          dimensionsM: [0.25, 0.35, 0.28],
          initialTransform: { position: [sx, sy, sz], rotationEuler: [0, ry, 0], scale: [1, 1, 1] },
        }),
      });
    }
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/standing_chalkboard_01.glb',
      blueprint: createObjectBlueprint({
        id: 'rest_menu_board',
        name: 'Menu Chalkboard',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [0.65, 1.35, 0.55],
        initialTransform: { position: [3.8, 0, -4.6], rotationEuler: [0, -0.5, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/hanging_picture_frame_01.glb',
      blueprint: createObjectBlueprint({
        id: 'rest_art_r',
        name: 'Wall Art Right',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [0.85, 0.65, 0.08],
        initialTransform: { position: [5.85, 2.0, -0.2], rotationEuler: [0, -Math.PI / 2, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'thriller/vintage_cabinet_01.glb',
      blueprint: createObjectBlueprint({
        id: 'rest_bar_cabinet',
        name: 'Bar Sideboard Cabinet',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [1.9, 1.45, 0.6],
        initialTransform: { position: [4.6, 0, 2.2], rotationEuler: [0, -Math.PI / 2, 0], scale: [1, 1, 1] },
      }),
    });
    for (const bz of [1.65, 2.75]) {
      await addPropOrFallback({
        world,
        assetBaseUrl,
        glbRelPath: 'interior/bar_chair_round_01.glb',
        blueprint: createObjectBlueprint({
          id: `rest_stool_${bz}`,
          name: 'Bar Stool',
          category: 'everyday',
          subcategory: 'furniture',
          dimensionsM: [0.46, 0.78, 0.46],
          initialTransform: { position: [3.7, 0, bz], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
        }),
      });
    }
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/pachira_aquatica_01.glb',
      blueprint: createObjectBlueprint({
        id: 'rest_palm',
        name: 'Indoor Parlor Palm',
        category: 'natural',
        subcategory: 'tree',
        dimensionsM: [0.85, 1.55, 0.85],
        initialTransform: { position: [-4.5, 0, 2.8], rotationEuler: [0, 0.4, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/potted_plant_01.glb',
      blueprint: createObjectBlueprint({
        id: 'rest_plant',
        name: 'Restaurant Plant',
        category: 'natural',
        subcategory: 'tree',
        dimensionsM: [0.6, 1.25, 0.6],
        initialTransform: { position: [-4.2, 0, -4.2], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
    });

    // Background dining tables + chairs + dishes + teacup
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/WoodenTable_01.glb',
      blueprint: createObjectBlueprint({
        id: 'bg_table_1',
        name: 'Background Table',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [1.3, 0.76, 0.9],
        initialTransform: { position: [-3.1, 0, -2.5], rotationEuler: [0, 0.25, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/IridescentDishWithOlives.glb',
      blueprint: createObjectBlueprint({
        id: 'bg_dish_1',
        name: 'Appetizer Olive Dish',
        category: 'everyday',
        subcategory: 'food',
        dimensionsM: [0.24, 0.08, 0.24],
        initialTransform: { position: [-3.1, 0.76, -2.5], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/DiffuseTransmissionTeacup.glb',
      blueprint: createObjectBlueprint({
        id: 'bg_teacup_1',
        name: 'Porcelain Teacup',
        category: 'everyday',
        subcategory: 'container',
        dimensionsM: [0.1, 0.09, 0.1],
        initialTransform: { position: [-2.75, 0.76, -2.35], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/dining_chair_02.glb',
      blueprint: createObjectBlueprint({
        id: 'bg_chair_1a',
        name: 'Background Chair A',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [0.55, 0.88, 0.55],
        initialTransform: { position: [-3.1, 0, -3.15], rotationEuler: [0, 0.25, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/dining_chair_02.glb',
      blueprint: createObjectBlueprint({
        id: 'bg_chair_1b',
        name: 'Background Chair B',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [0.55, 0.88, 0.55],
        initialTransform: { position: [-3.1, 0, -1.85], rotationEuler: [0, Math.PI + 0.25, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/dining_table.glb',
      blueprint: createObjectBlueprint({
        id: 'bg_table_2',
        name: 'Background Right Table',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [1.4, 0.76, 0.9],
        initialTransform: { position: [3.2, 0, -2.0], rotationEuler: [0, -0.15, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/dining_chair_02.glb',
      blueprint: createObjectBlueprint({
        id: 'bg_chair_2a',
        name: 'Background Chair 2A',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [0.55, 0.88, 0.55],
        initialTransform: { position: [3.2, 0, -2.65], rotationEuler: [0, -0.15, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'thriller/hanging_industrial_lamp.glb',
      blueprint: createObjectBlueprint({
        id: 'rest_lamp_side',
        name: 'Side Pendant Lamp',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [0.45, 0.65, 0.45],
        initialTransform: { position: [-3.1, 2.85, -2.5], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
    });

    // Hot food steam wisps above plate
    world.environmentAnim.ambient.addSteamEmitter({ origin: [platePos[0], platePos[1] + 0.06, platePos[2]], count: 10 });

    // Hero diner + living background diners + passing waiter
    const heroBp = makeCharacterBlueprintFromSemantic('char_lead', 'Restaurant Diner', 1.78, '#324861', '#1F242D', 'concentration', false);
    const hero = await createActorWithClips({
      world,
      assetBaseUrl,
      blueprint: heroBp,
      glbRelPath: 'models/rpm_char_4.glb',
      clipMap,
      allowFallback,
    });
    charStateManager.registerSemanticCharacter(semantic.characters[0], heroBp);

    const bgDinerA = await createActorWithClips({
      world,
      assetBaseUrl,
      blueprint: makeCharacterBlueprintFromSemantic('bg_diner_a', 'Background Diner A', 1.76, '#483D52', '#23262E', 'happy'),
      glbRelPath: 'models/rpm_char_5.glb',
      clipMap,
      allowFallback,
    });
    const bgDinerB = await createActorWithClips({
      world,
      assetBaseUrl,
      blueprint: makeCharacterBlueprintFromSemantic('bg_diner_b', 'Background Diner B', 1.74, '#3D5248', '#22262E', 'happy'),
      glbRelPath: 'models/rpm_char_3.glb',
      clipMap,
      allowFallback,
    });
    const bgWaiter = await createActorWithClips({
      world,
      assetBaseUrl,
      blueprint: makeCharacterBlueprintFromSemantic('bg_waiter', 'Restaurant Waiter', 1.8, '#23262B', '#E5E7EB', 'neutral'),
      glbRelPath: 'models/rpm_char_2.glb',
      clipMap,
      allowFallback,
    });

    world.environmentAnim.backgroundChars.registerActor({
      character: bgDinerA,
      role: 'seated-diner',
      basePosition: [-3.1, 0, -3.12],
      yawRad: 0.25,
      lookTarget: [-3.1, 1.35, -1.85],
    });
    world.environmentAnim.backgroundChars.registerActor({
      character: bgDinerB,
      role: 'seated-diner',
      basePosition: [-3.1, 0, -1.88],
      yawRad: Math.PI + 0.25,
      lookTarget: [-3.1, 1.35, -3.12],
    });
    world.environmentAnim.backgroundChars.registerActor({
      character: bgWaiter,
      role: 'waiter',
      basePosition: [2.8, 0, -3.6],
      endPosition: [2.8, 0, 3.2],
      yawRad: 0,
      cycleDurationSec: 11,
    });

    const exprCues = CharacterPerformanceController.buildExpressionCuesFromEvents(plan.events, hero.id);
    world.animationDirector.bindCharacter(hero, (t) => {
      const ev = findActiveEvent(plan.events, t);
      const span = Math.max(0.1, ev.endTime - ev.startTime);
      const u = clamp((t - ev.startTime) / span, 0, 1);
      const phase = String(ev.actionParams.phase ?? 'establish-and-look');
      const isChew = phase === 'bite-and-chew';
      const isSwallow = phase === 'swallow-settle';
      const mouthOpenOverride = phase === 'lift-to-mouth' ? smootherstep(0.6, 1.0, u) * 0.62 : undefined;

      const evalCue = exprCues.length > 0 ? { emotions: { [ev.emotionalState]: ev.facialExpression.intensity } } : { emotions: { concentration: 0.6 } };
      return {
        position: [0, 0, -0.52],
        yaw: 0,
        locomotion: { type: 'sit' },
        clipName: 'idle',
        disableGroundClamp: true,
        groundY: 0,
        lookAtWorld:
          phase === 'bite-and-chew' || phase === 'swallow-settle'
            ? [0.18, 1.32, 1.5]
            : [platePos[0], platePos[1] + 0.04, platePos[2]],
        expression: {
          ...evalCue,
          chewStrength: isChew ? 0.95 : 0,
          chewPhase: isChew ? ((t - ev.startTime) * 1.95) % 1 : undefined,
          swallowPulse: isSwallow ? Math.sin(clamp((u - 0.15) / 0.5, 0, 1) * Math.PI) : 0,
          jawOverride: mouthOpenOverride,
          eyeTargetWorld: new THREE.Vector3(platePos[0], platePos[1] + 0.02, platePos[2]),
        },
      };
    });

    // Post-character IK evaluator locks fork into hand & guides scoop -> mouth -> chew -> plate return
    world.animationDirector.addCustomEvaluator((t) => {
      const ev = findActiveEvent(plan.events, t);
      const span = Math.max(0.1, ev.endTime - ev.startTime);
      const u = clamp((t - ev.startTime) / span, 0, 1);
      const rawPhase = String(ev.actionParams.phase ?? 'establish-and-look');
      const phase = (rawPhase === 'swallow-settle' ? 'swallow-and-return' : rawPhase) as
        | 'establish-and-look'
        | 'reach-utensil'
        | 'grasp-and-scoop'
        | 'lift-to-mouth'
        | 'bite-and-chew'
        | 'swallow-and-return';
      CharacterInteractionController.performUtensilEating({
        char: hero,
        utensil: fork,
        plateWorld: new THREE.Vector3(...platePos),
        utensilRestWorld: forkRestPos,
        phase,
        u,
      });
    });

    // 6 Motivated Cinema Shots inside restaurant dining room
    authorizedCutTimes = [1.35, 2.7, 4.1, 5.5, 7.0];
    shotTypes.push('establishing', 'medium-wide', 'insert', 'over-the-shoulder', 'medium-close-up', 'pull-out');
    waypoints = [
      { time: 0.0, position: [2.45, 1.88, 2.55], lookAt: [0, 0.95, -0.25], focalLengthMm: 24 },
      { time: 1.32, position: [2.1, 1.72, 2.1], lookAt: [0, 0.95, -0.25], focalLengthMm: 24 },
      { time: 1.36, position: [1.35, 1.36, 1.38], lookAt: [-0.04, 0.92, -0.24], focalLengthMm: 35 },
      { time: 2.68, position: [1.18, 1.28, 1.18], lookAt: [-0.04, 0.9, -0.22], focalLengthMm: 35 },
      { time: 2.71, position: [0.46, 1.12, 0.34], lookAt: [-0.05, 0.78, -0.17], focalLengthMm: 85 },
      { time: 4.08, position: [0.38, 1.06, 0.25], lookAt: [-0.02, 0.80, -0.17], focalLengthMm: 85 },
      { time: 4.11, position: [-0.56, 1.38, 0.78], lookAt: [0, 1.15, -0.45], focalLengthMm: 50 },
      { time: 5.48, position: [-0.46, 1.34, 0.68], lookAt: [0, 1.22, -0.46], focalLengthMm: 50 },
      { time: 5.51, position: [0.32, 1.35, 0.56], lookAt: [0, 1.28, -0.5], focalLengthMm: 85 },
      { time: 6.98, position: [0.26, 1.34, 0.48], lookAt: [0, 1.28, -0.5], focalLengthMm: 85 },
      { time: 7.01, position: [0.75, 1.38, 1.05], lookAt: [0, 1.15, -0.38], focalLengthMm: 50 },
      { time: 8.0, position: [1.15, 1.44, 1.42], lookAt: [0, 1.1, -0.35], focalLengthMm: 50 },
    ];
    PhysicsAnimationBridge.registerObjectsAsObstacles(world.physics, [table, chair]);
  }

  // =====================================================================
  // TEST B: POLISH POLICE ARREST ("A Polish police officer catches a man.")
  // =====================================================================
  else if (scenarioId === 'testB_police_arrest') {
    const zone = world.addEnvironmentZone(
      EnvironmentDesigner.createBlueprint({
        id: 'police_street_zone',
        name: 'Urban Polish Street',
        category: 'street',
        sizeM: [26, 12, 34],
        atmosphere: {
          skyZenith: '#385C8A',
          skyHorizon: '#C6D4E2',
          sunColor: '#FFF0D6',
          fogColor: '#A9BACB',
          fogDensity: 0.008,
          windStrength: 0.4,
          particleKind: 'dust',
        },
      })
    );
    await applyEnvironmentPhotoPBR(zone.group, assetBaseUrl, canFetchAssets, 'street');
    PhysicsAnimationBridge.registerEnvironmentObstacles(world.physics, zone.group, 'street_arch');

    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/modular_fire_escape.glb',
      blueprint: createObjectBlueprint({
        id: 'polish_fire_escape',
        name: 'Street Fire Escape',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [1.6, 5.2, 2.2],
        initialTransform: { position: [-6.65, 1.8, 3.2], rotationEuler: [0, Math.PI * 0.5, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/street_lamp_01.glb',
      blueprint: createObjectBlueprint({
        id: 'street_lamp_1',
        name: 'Street Lamp',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [0.6, 3.9, 0.6],
        initialTransform: { position: [-3.9, 0, -4.6], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/water_manhole_cover.glb',
      blueprint: createObjectBlueprint({
        id: 'street_manhole_1',
        name: 'Street Manhole Cover',
        category: 'everyday',
        subcategory: 'tool',
        dimensionsM: [0.75, 0.04, 0.75],
        initialTransform: { position: [-1.8, 0.005, 1.4], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/utility_box_01.glb',
      blueprint: createObjectBlueprint({
        id: 'street_utility_1',
        name: 'Sidewalk Electrical Box',
        category: 'everyday',
        subcategory: 'container',
        dimensionsM: [0.75, 1.15, 0.45],
        initialTransform: { position: [-6.4, 0, -5.2], rotationEuler: [0, Math.PI * 0.5, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/tree_small_02.glb',
      blueprint: createObjectBlueprint({
        id: 'street_tree_1',
        name: 'Sidewalk Linden Tree',
        category: 'natural',
        subcategory: 'tree',
        dimensionsM: [2.6, 4.8, 2.6],
        initialTransform: { position: [4.2, 0, -5.2], rotationEuler: [0, 0.5, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/concrete_road_barrier_02.glb',
      blueprint: createObjectBlueprint({
        id: 'street_barrier_1',
        name: 'Road Curb Barrier',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [1.8, 0.8, 0.55],
        initialTransform: { position: [-3.55, 0, -8.0], rotationEuler: [0, Math.PI * 0.5, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/fire_hydrant.glb',
      blueprint: createObjectBlueprint({
        id: 'hydrant_1',
        name: 'Fire Hydrant',
        category: 'everyday',
        subcategory: 'tool',
        dimensionsM: [0.42, 0.86, 0.42],
        initialTransform: { position: [-3.9, 0, -4.8], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/metal_trash_can.glb',
      blueprint: createObjectBlueprint({
        id: 'trash_can_1',
        name: 'Street Trash Can',
        category: 'everyday',
        subcategory: 'container',
        dimensionsM: [0.55, 0.92, 0.55],
        initialTransform: { position: [-6.35, 0, -2.2], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/painted_wooden_bench.glb',
      blueprint: createObjectBlueprint({
        id: 'street_bench_1',
        name: 'Street Bench',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [1.65, 0.85, 0.65],
        initialTransform: { position: [4.8, 0, -1.0], rotationEuler: [0, -Math.PI * 0.5, 0], scale: [1, 1, 1] },
      }),
    });

    const offBp = makeCharacterBlueprintFromSemantic('char_officer', 'Polish Police Officer', 1.81, '#0D1B36', '#D8DEE9', 'concentration');
    const susBp = makeCharacterBlueprintFromSemantic('char_suspect', 'Fleeing Man', 1.76, '#3B404B', '#252A34', 'fear');
    const officer = await createActorWithClips({
      world,
      assetBaseUrl,
      blueprint: offBp,
      glbRelPath: 'models/rpm_char_5.glb',
      clipMap,
      allowFallback,
    });
    applyPolishPoliceUniform(officer, world.matEngine);
    const suspect = await createActorWithClips({
      world,
      assetBaseUrl,
      blueprint: susBp,
      glbRelPath: 'models/rpm_char_4.glb',
      clipMap,
      allowFallback,
    });
    // Tone suspect t-shirt slightly off-white so bright outdoor sunlight never blows out specular highlights
    for (const m of suspect.meshes) {
      if (m.material instanceof THREE.MeshStandardMaterial && m.name.toLowerCase().includes('outfit_top')) {
        m.material.color.set('#CFD4DC');
        m.material.roughness = 0.88;
      }
    }

    // Background street pedestrian & traffic
    const ped = await createActorWithClips({
      world,
      assetBaseUrl,
      blueprint: makeCharacterBlueprintFromSemantic('bg_ped_1', 'Sidewalk Pedestrian', 1.74, '#4F5A66', '#2B3138', 'neutral'),
      glbRelPath: 'models/rpm_char_2.glb',
      clipMap,
      allowFallback,
    });
    world.environmentAnim.backgroundChars.registerActor({
      character: ped,
      role: 'pedestrian',
      basePosition: [5.4, 0, 6.0],
      endPosition: [5.4, 0, -6.0],
      yawRad: Math.PI,
      cycleDurationSec: 12,
    });
    world.environmentAnim.ambient.addDistantTrafficCar(1.6, -16, 18, 5.5, 1.5, carTrafficTemplate);

    const catchTime = 5.35;
    const suspectZAt = (t: number): number => {
      if (t <= catchTime) {
        const u = clamp(t / catchTime, 0, 1);
        return lerp(-2.4, 3.08, smootherstep(0, 1, u * 0.94));
      }
      const settle = clamp((t - catchTime) / 0.85, 0, 1);
      return lerp(3.08, 3.16, smootherstep(0, 1, settle));
    };
    const officerZAt = (t: number): number => {
      if (t <= catchTime) {
        const u = clamp(t / catchTime, 0, 1);
        // Accelerates faster to close the gap onto suspect
        const accel = u < 0.25 ? u * u * 2.2 : lerp(0.1375, 1.0, (u - 0.25) / 0.75);
        return lerp(-6.2, 2.66, clamp(accel, 0, 1));
      }
      const settle = clamp((t - catchTime) / 0.85, 0, 1);
      return lerp(2.66, 2.84, smootherstep(0, 1, settle));
    };

    world.animationDirector.bindCharacter(suspect, (t) => {
      const z = suspectZAt(t);
      const isFleeing = t < catchTime;
      const offZ = officerZAt(t);
      const recoil = t >= catchTime ? Math.exp(-(t - catchTime) * 4.5) * Math.sin((t - catchTime) * 14) * 0.14 : 0;
      const catchFrac = t >= catchTime ? smootherstep(catchTime, catchTime + 0.65, t) : 0;
      return {
        position: [lerp(-4.62, -4.42, catchFrac), 0.1, z],
        yaw: lerp(0, Math.PI * 0.56, catchFrac),
        locomotion: {
          type: isFleeing ? 'run' : 'idle',
          speedClass: 'run',
          strideLengthM: 2.1,
          speedMps: isFleeing ? 1.8 : 0,
        },
        clipName: isFleeing ? 'run' : 'idle',
        pose: {
          spineRotation: isFleeing ? [0.16, 0, 0] : [-0.1 + recoil, 0.18, 0],
        },
        lookAtWorld: [-5.1, 1.64, offZ],
        groundY: 0.1,
        expression: {
          emotions: isFleeing ? { fear: 0.92, nervousness: 0.5 } : { fear: 0.95, pain: 0.35 },
          jawOverride: t >= catchTime ? 0.32 : 0.15,
          blinkRate: 0.5,
        },
      };
    });

    world.animationDirector.bindCharacter(officer, (t) => {
      const z = officerZAt(t);
      const sz = suspectZAt(t);
      const isPursuing = t < catchTime;
      const catchFrac = t >= catchTime ? smootherstep(catchTime, catchTime + 0.65, t) : 0;
      const lunge = t >= catchTime - 0.35 && t <= catchTime + 0.5 ? Math.sin(clamp((t - (catchTime - 0.35)) / 0.85, 0, 1) * Math.PI) : 0;
      return {
        position: [lerp(-4.95, -5.08, catchFrac), 0.1, z],
        yaw: lerp(0, 0.58, catchFrac),
        locomotion: {
          type: isPursuing ? 'run' : 'idle',
          speedClass: 'sprint',
          strideLengthM: 2.2,
          speedMps: isPursuing ? 2.4 : 0,
        },
        clipName: isPursuing ? 'run' : 'idle',
        pose: {
          spineRotation: isPursuing ? [0.18, 0, 0] : [0.16 * lunge + 0.05, -0.05, 0],
        },
        lookAtWorld: [-4.42, 1.56, sz],
        groundY: 0.1,
        expression: {
          emotions: isPursuing ? { concentration: 0.9, anger: 0.35 } : { determined: 0.9, anger: 0.45 },
          blinkRate: 0.6,
        },
      };
    });

    // Physical shoulder/arm catch coupling once officer closes distance
    world.animationDirector.addCustomEvaluator((t) => {
      if (t >= catchTime - 0.4) {
        const phase = t < catchTime + 0.9 ? 'grab-shoulder-arm' : 'arrest-stabilize';
        const u = t < catchTime + 0.9 ? clamp((t - (catchTime - 0.4)) / 1.3, 0, 1) : 1;
        CharacterInteractionController.performPursuitCatch({ officer, suspect, phase, u });
      }
    });

    world.lighting.evaluateState(
      {
        keyTemperatureK: 5200,
        keyIntensity: 1.4,
        fillIntensity: 0.48,
        rimIntensity: 0.72,
        hemiIntensity: 0.42,
        envIntensity: 0.46,
        exposure: 0.88,
      },
      new THREE.Vector3(-4.75, 1.2, 2.0),
      world.scene
    );

    // Continuous 180-degree compliant camera coverage tracking exact pursuit curves
    authorizedCutTimes = [1.4, 3.2, 4.7, 6.4];
    shotTypes.push('establishing', 'tracking', 'reaction', 'low-angle', 'two-shot');
    waypoints = [
      { time: 0.0, position: [-1.1, 2.25, 2.2], lookAt: [-4.8, 1.1, suspectZAt(0)], focalLengthMm: 24 },
      { time: 1.38, position: [-1.35, 1.95, 1.6], lookAt: [-4.85, 1.15, (officerZAt(1.38) + suspectZAt(1.38)) * 0.5], focalLengthMm: 24 },
      { time: 1.42, position: [-1.95, 1.45, officerZAt(1.42) + 0.5], lookAt: [-4.95, 1.25, officerZAt(1.42)], focalLengthMm: 35 },
      { time: 2.3, position: [-1.95, 1.47, officerZAt(2.3) + 0.45], lookAt: [-4.95, 1.25, officerZAt(2.3)], focalLengthMm: 35 },
      { time: 3.18, position: [-2.0, 1.48, officerZAt(3.18) + 0.4], lookAt: [-4.95, 1.25, officerZAt(3.18)], focalLengthMm: 35 },
      { time: 3.22, position: [-2.4, 1.54, suspectZAt(3.22) + 2.3], lookAt: [-4.62, 1.42, suspectZAt(3.22)], focalLengthMm: 50 },
      { time: 4.68, position: [-2.55, 1.5, suspectZAt(4.68) + 1.85], lookAt: [-4.62, 1.38, suspectZAt(4.68)], focalLengthMm: 50 },
      { time: 4.72, position: [-2.15, 1.15, 3.65], lookAt: [-4.76, 1.28, 3.0], focalLengthMm: 50 },
      { time: 6.38, position: [-2.05, 1.38, 3.25], lookAt: [-4.76, 1.32, 3.0], focalLengthMm: 50 },
      { time: 6.42, position: [-1.85, 1.52, 2.85], lookAt: [-4.76, 1.34, 3.0], focalLengthMm: 50 },
      { time: 8.0, position: [-1.65, 1.56, 2.45], lookAt: [-4.76, 1.32, 3.0], focalLengthMm: 35 },
    ];
  }

  // =====================================================================
  // TEST C: EMOTIONAL CONVERSATION ("A frightened man tells another person what happened.")
  // =====================================================================
  else if (scenarioId === 'testC_emotional_conversation') {
    const zone = world.addEnvironmentZone(
      EnvironmentDesigner.createBlueprint({
        id: 'conv_room',
        name: 'Warm Evening Interior',
        category: 'home',
        sizeM: [10, 4.0, 10],
        openPortals: [],
        includeWindow: true,
        atmosphere: {
          skyZenith: '#203048',
          skyHorizon: '#8A9BB0',
          sunColor: '#FFE0BA',
          fogColor: '#1E232B',
          fogDensity: 0.008,
          windStrength: 0.05,
          particleKind: 'dust',
        },
      })
    );
    await applyEnvironmentPhotoPBR(zone.group, assetBaseUrl, canFetchAssets, 'home');
    PhysicsAnimationBridge.registerEnvironmentObstacles(world.physics, zone.group, 'conv_arch');
    world.lighting.addPracticalLight('#FFD298', 1.9, [-1.8, 1.35, -2.2], 8);
    world.lighting.evaluateState(
      {
        keyTemperatureK: 3600,
        keyIntensity: 1.25,
        fillIntensity: 0.45,
        rimIntensity: 0.8,
        hemiIntensity: 0.4,
        envIntensity: 0.44,
        exposure: 0.9,
      },
      new THREE.Vector3(0, 1.35, 0),
      world.scene
    );

    // Woven area rug grounding the living-room conversation stage
    const rugMat = world.matEngine.create({
      category: 'fabric',
      color: '#5B4B41',
      secondaryColor: '#3C302A',
      roughness: 0.94,
      sheen: 0.06,
      repeat: [4, 3],
      seed: 'conv-rug',
    });
    const rug = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.014, 2.3), rugMat);
    rug.name = 'living_room_area_rug';
    rug.position.set(0, 0.007, 0);
    rug.receiveShadow = true;
    world.scene.add(rug);

    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/sofa_02.glb',
      blueprint: createObjectBlueprint({
        id: 'conv_sofa',
        name: 'Living Room Sofa',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [2.1, 0.88, 0.95],
        initialTransform: { position: [0.0, 0, -2.5], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/wooden_bookshelf_worn.glb',
      blueprint: createObjectBlueprint({
        id: 'conv_bookshelf',
        name: 'Wooden Bookshelf',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [1.3, 1.9, 0.45],
        initialTransform: { position: [-4.15, 0, 1.6], rotationEuler: [0, Math.PI * 0.5, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/book_encyclopedia_set_01.glb',
      blueprint: createObjectBlueprint({
        id: 'conv_books',
        name: 'Side Table Books',
        category: 'everyday',
        subcategory: 'tool',
        dimensionsM: [0.35, 0.25, 0.25],
        initialTransform: { position: [-2.15, 0.76, -2.6], rotationEuler: [0, 0.3, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/desk_lamp_arm_01.glb',
      blueprint: createObjectBlueprint({
        id: 'conv_lamp',
        name: 'Warm Table Lamp',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [0.35, 0.52, 0.35],
        initialTransform: { position: [-1.85, 0.76, -2.35], rotationEuler: [0, -0.4, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/mantel_clock_01.glb',
      blueprint: createObjectBlueprint({
        id: 'conv_clock',
        name: 'Mantel Clock',
        category: 'everyday',
        subcategory: 'tool',
        dimensionsM: [0.32, 0.34, 0.16],
        initialTransform: { position: [-3.9, 1.55, -1.2], rotationEuler: [0, Math.PI * 0.5, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/hanging_picture_frame_01.glb',
      blueprint: createObjectBlueprint({
        id: 'conv_wall_art',
        name: 'Framed Wall Art',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [0.85, 0.65, 0.08],
        initialTransform: { position: [0.2, 2.05, -4.78], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/pachira_aquatica_01.glb',
      blueprint: createObjectBlueprint({
        id: 'conv_plant',
        name: 'Indoor Room Plant',
        category: 'natural',
        subcategory: 'tree',
        dimensionsM: [0.8, 1.45, 0.8],
        initialTransform: { position: [3.6, 0, -3.4], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'interior/WoodenTable_01.glb',
      blueprint: createObjectBlueprint({
        id: 'conv_table',
        name: 'Side Table',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [1.3, 0.76, 0.85],
        initialTransform: { position: [-2.2, 0, -2.6], rotationEuler: [0, 0.2, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'thriller/ArmChair_01.glb',
      blueprint: createObjectBlueprint({
        id: 'conv_chair',
        name: 'Lounge Armchair',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [0.82, 0.92, 0.85],
        initialTransform: { position: [2.2, 0, -2.2], rotationEuler: [0, -0.45, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'thriller/vintage_cabinet_01.glb',
      blueprint: createObjectBlueprint({
        id: 'conv_cabinet',
        name: 'Vintage Cabinet',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [1.1, 1.55, 0.5],
        initialTransform: { position: [-3.9, 0, -1.2], rotationEuler: [0, Math.PI * 0.5, 0], scale: [1, 1, 1] },
      }),
    });

    const speakerBp = makeCharacterBlueprintFromSemantic('char_lead', 'Frightened Man', 1.77, '#34414F', '#22262E', 'fear', true);
    const listenerBp = makeCharacterBlueprintFromSemantic('char_listener', 'Listener', 1.75, '#4A5D52', '#262A32', 'suspicion', false);
    const speaker = await createActorWithClips({
      world,
      assetBaseUrl,
      blueprint: speakerBp,
      glbRelPath: 'models/rpm_char_4.glb',
      clipMap,
      allowFallback,
    });
    for (const m of speaker.meshes) {
      if (m.material instanceof THREE.MeshStandardMaterial && m.name.toLowerCase().includes('outfit_top')) {
        m.material.color.set('#C8CED6');
        m.material.roughness = 0.88;
      }
    }
    const listener = await createActorWithClips({
      world,
      assetBaseUrl,
      blueprint: listenerBp,
      glbRelPath: 'models/rpm_char_5.glb',
      clipMap,
      allowFallback,
    });

    world.animationDirector.bindCharacter(speaker, (t, tl) => {
      const glanceWindow = t > 4.6 && t < 5.7;
      const lip = tl.lipSyncAt(t);
      const nervousSway = Math.sin(t * 2.1) * 0.025;
      return {
        position: [-0.58, 0, 0],
        yaw: Math.PI * 0.48,
        locomotion: { type: 'idle' },
        clipName: 'talk',
        blendClipName: 'expr_fear',
        blendWeight: 0.28,
        pose: {
          spineRotation: [0.05, nervousSway, 0],
        },
        lookAtWorld: glanceWindow ? [-3.5, 1.75, -1.2] : [0.62, 1.56, 0],
        groundY: 0,
        expression: {
          emotions: { fear: 0.85, nervousness: 0.6 },
          talking: true,
          speechIntensity: 0.9,
          lipSync: lip.intensity > 0.05 ? lip : undefined,
          blinkRate: 1.5,
        },
      };
    });

    world.animationDirector.bindCharacter(listener, (t) => {
      const nod = Math.sin(t * 2.2) * 0.045;
      return {
        position: [0.62, 0, 0],
        yaw: -Math.PI * 0.48,
        locomotion: { type: 'idle' },
        clipName: 'idle',
        blendClipName: 'expr_alert',
        blendWeight: 0.25,
        pose: {
          headRotation: [nod, 0, 0],
          spineRotation: [-0.03, 0, 0],
        },
        lookAtWorld: [-0.58, 1.58, 0],
        groundY: 0,
        expression: {
          emotions: t > 3.5 ? { suspicion: 0.65, concerned: 0.6 } : { concerned: 0.6, focused: 0.4 },
          talking: false,
          blinkRate: 0.9,
        },
      };
    });

    // Strictly +Z side of interaction axis (zero 180-degree rule violations!)
    authorizedCutTimes = [1.6, 3.6, 5.2, 6.8];
    shotTypes.push('two-shot', 'over-the-shoulder', 'reaction', 'medium-close-up', 'pull-out');
    waypoints = [
      { time: 0.0, position: [0.02, 1.52, 2.45], lookAt: [0.02, 1.38, 0], focalLengthMm: 35 },
      { time: 1.58, position: [0.02, 1.52, 2.2], lookAt: [0.02, 1.4, 0], focalLengthMm: 35 },
      { time: 1.62, position: [1.18, 1.56, 0.72], lookAt: [-0.55, 1.5, 0], focalLengthMm: 50 },
      { time: 3.58, position: [1.12, 1.56, 0.65], lookAt: [-0.55, 1.52, 0], focalLengthMm: 50 },
      { time: 3.62, position: [-0.22, 1.56, 1.05], lookAt: [0.62, 1.54, 0], focalLengthMm: 85 },
      { time: 5.18, position: [-0.18, 1.56, 0.96], lookAt: [0.62, 1.54, 0], focalLengthMm: 85 },
      { time: 5.22, position: [0.36, 1.56, 1.12], lookAt: [-0.58, 1.54, 0], focalLengthMm: 85 },
      { time: 6.78, position: [0.28, 1.56, 1.0], lookAt: [-0.58, 1.54, 0], focalLengthMm: 85 },
      { time: 6.82, position: [0.02, 1.5, 2.0], lookAt: [0.02, 1.4, 0], focalLengthMm: 50 },
      { time: 8.0, position: [0.02, 1.52, 2.35], lookAt: [0.02, 1.38, 0], focalLengthMm: 50 },
    ];
  }

  // =====================================================================
  // TEST D: VEHICLE INTERACTION ("A man enters a car and drives away.")
  // =====================================================================
  else if (scenarioId === 'testD_vehicle_interaction') {
    const zone = world.addEnvironmentZone(
      EnvironmentDesigner.createBlueprint({
        id: 'car_street_zone',
        name: 'Urban Curbside Road',
        category: 'street',
        sizeM: [28, 12, 42],
        atmosphere: {
          skyZenith: '#2E6299',
          skyHorizon: '#C8DFEF',
          sunColor: '#FFF2DA',
          fogColor: '#C0D6E6',
          fogDensity: 0.006,
          windStrength: 0.25,
          particleKind: 'dust',
        },
      })
    );
    await applyEnvironmentPhotoPBR(zone.group, assetBaseUrl, canFetchAssets, 'street');
    PhysicsAnimationBridge.registerEnvironmentObstacles(world.physics, zone.group, 'car_street');
    world.lighting.evaluateState(
      {
        keyTemperatureK: 5200,
        keyIntensity: 1.4,
        fillIntensity: 0.5,
        rimIntensity: 0.72,
        hemiIntensity: 0.44,
        envIntensity: 0.48,
        exposure: 0.9,
      },
      new THREE.Vector3(1.2, 1.0, -4.5),
      world.scene
    );

    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/modular_fire_escape.glb',
      blueprint: createObjectBlueprint({
        id: 'car_fire_escape',
        name: 'Street Fire Escape',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [1.6, 5.2, 2.2],
        initialTransform: { position: [-6.65, 1.8, -3.5], rotationEuler: [0, Math.PI * 0.5, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/street_lamp_01.glb',
      blueprint: createObjectBlueprint({
        id: 'car_street_lamp',
        name: 'Curb Streetlamp',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [0.6, 3.9, 0.6],
        initialTransform: { position: [3.85, 0, 4.5], rotationEuler: [0, Math.PI, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/tree_small_02.glb',
      blueprint: createObjectBlueprint({
        id: 'car_street_tree',
        name: 'Curb Tree',
        category: 'natural',
        subcategory: 'tree',
        dimensionsM: [2.5, 4.6, 2.5],
        initialTransform: { position: [-4.5, 0, 2.5], rotationEuler: [0, 0.8, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/water_manhole_cover.glb',
      blueprint: createObjectBlueprint({
        id: 'car_manhole',
        name: 'Road Manhole',
        category: 'everyday',
        subcategory: 'tool',
        dimensionsM: [0.75, 0.04, 0.75],
        initialTransform: { position: [-0.8, 0.005, 0.2], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/painted_wooden_bench.glb',
      blueprint: createObjectBlueprint({
        id: 'car_bench',
        name: 'Sidewalk Bench',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [1.65, 0.85, 0.65],
        initialTransform: { position: [5.4, 0, -8.8], rotationEuler: [0, -Math.PI * 0.5, 0], scale: [1, 1, 1] },
      }),
    });

    // Load Khronos high-detail articulated CarConcept GLB when online; fall back cleanly in Node unit tests
    const carBlueprint = createObjectBlueprint({
      id: 'sedan_car',
      name: 'Articulated Sedan',
      category: 'mechanical',
      subcategory: 'vehicle',
      dimensionsM: [2.14, 1.42, 4.27],
      initialTransform: { position: carTrafficTemplate ? [1.2, 0, -5.0] : [-1.4, 0, -5.0], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    });
    const useConceptCar = Boolean(carTrafficTemplate);
    const sedan = carTrafficTemplate
      ? wrapCarConceptAsSedan(carBlueprint, carTrafficTemplate.clone(true), world.matEngine)
      : createArticulatedSedan(carBlueprint, world.matEngine);
    world.objects.set(sedan.id, sedan);
    world.scene.add(sedan.group);

    const driverBp = makeCharacterBlueprintFromSemantic('char_lead', 'Driver', 1.78, '#2C3F56', '#1D222B', 'neutral');
    const driver = await createActorWithClips({
      world,
      assetBaseUrl,
      blueprint: driverBp,
      glbRelPath: 'models/rpm_char_4.glb',
      clipMap,
      allowFallback,
    });

    const carZAt = (t: number): number => {
      if (t <= 6.7) return -5.0;
      const u = clamp((t - 6.7) / 2.3, 0, 1);
      return lerp(-5.0, 11.5, u * u);
    };

    const carX = useConceptCar ? 1.2 : -1.4;
    const doorSign = useConceptCar ? -1 : 1; // CarConcept BodyDoorL (+X) opens outward with negative Y rotation
    const doorAngleAt = (t: number): number => {
      if (t < 1.8) return 0;
      if (t < 3.1) return doorSign * 0.72 * smootherstep(1.8, 3.1, t);
      if (t < 4.6) return doorSign * 0.72;
      if (t < 5.55) return doorSign * 0.72 * (1 - smootherstep(4.6, 5.55, t));
      return 0;
    };

    world.animationDirector.bindObjectAnimation(sedan, (t) => {
      const cz = carZAt(t);
      sedan.group.position.set(carX, 0, cz);
      const dist = Math.max(0, cz - -5.0);
      return {
        doorAngleRad: doorAngleAt(t),
        wheelSpinRad: dist / 0.34,
        headlightsOn: t >= 5.6 ? 1 : 0,
      };
    });

    if (useConceptCar) {
      // Driver walks from +X sidewalk (4.2, 0.1, -6.4) up to BodyDoorLHandle01 (x=2.48, z=-5.55), pulls door open, climbs into center seat
      world.animationDirector.bindCharacter(driver, (t) => {
        const cz = carZAt(t);
        if (t < 1.8) {
          return {
            locomotion: {
              type: 'walk',
              speedClass: 'walk',
              strideLengthM: 1.36,
              startPos: [4.2, 0.1, -6.4],
              endPos: [2.46, 0.0, -5.58],
              startTime: 0,
              endTime: 1.8,
            },
            clipName: 'walk',
            groundY: t < 0.7 ? 0.1 : 0.0,
            lookAtWorld: [1.95, 1.15, -5.45],
            expression: { emotions: { concentration: 0.45 } },
          };
        }
        if (t < 3.15) {
          const turnU = smootherstep(1.8, 2.2, t);
          return {
            position: [2.46, 0, -5.58],
            yaw: lerp(-0.55, -0.35, turnU),
            locomotion: { type: 'idle' },
            clipName: 'idle',
            groundY: 0,
            lookAtWorld: [1.95, 1.15, -5.4],
            expression: { emotions: { concentration: 0.55 } },
          };
        }
        if (t < 4.65) {
          const enterU = smootherstep(3.15, 4.65, t);
          const px = lerp(2.46, carX, enterU);
          const pz = lerp(-5.58, cz + 0.14, enterU);
          const yaw = lerp(-0.35, 0, smootherstep(3.4, 4.5, t));
          return {
            position: [px, 0, pz],
            yaw,
            locomotion: { type: 'sit' },
            clipName: 'idle',
            disableGroundClamp: true,
            pose: {
              hipsOffset: [0, lerp(-0.08, -0.36, enterU), 0],
              spineRotation: [Math.sin(enterU * Math.PI) * 0.16, 0, 0],
            },
            groundY: lerp(0.05, 0.27, enterU),
            lookAtWorld: [carX, 0.95, cz + 3.0],
            expression: { emotions: { concentration: 0.6 } },
          };
        }
        return {
          position: [carX, 0.02, cz + 0.14],
          yaw: 0,
          locomotion: { type: 'sit' },
          clipName: 'idle',
          disableGroundClamp: true,
          pose: {
            hipsOffset: [0, -0.36, 0],
            spineRotation: [-0.04, 0, 0],
          },
          groundY: 0.27,
          lookAtWorld: [carX, 1.0, cz + 12.0],
          expression: { emotions: { concentration: 0.7, confidence: 0.3 } },
        };
      });

      world.animationDirector.addCustomEvaluator((t) => {
        const doorHandle = sedan.parts.get('doorHandle');
        const wheel = sedan.parts.get('steeringWheel');
        if (t >= 1.85 && t < 3.45 && doorHandle) {
          doorHandle.updateWorldMatrix(true, false);
          const handleWorld = doorHandle.getWorldPosition(new THREE.Vector3());
          const blend = t < 2.2 ? smootherstep(1.85, 2.2, t) : t > 3.05 ? 1 - smootherstep(3.05, 3.45, t) : 1;
          if (blend > 0.05) {
            CharacterInteractionController.operateHingedDoor({
              char: driver,
              handleSocketWorld: handleWorld,
              side: 'L',
              reachBlend: blend,
            });
          }
        } else if (t >= 5.55 && wheel) {
          wheel.updateWorldMatrix(true, false);
          const wheelCenter = wheel.getWorldPosition(new THREE.Vector3());
          const gripL = wheelCenter.clone().add(new THREE.Vector3(0.13, 0.02, -0.02));
          const gripR = wheelCenter.clone().add(new THREE.Vector3(-0.13, 0.02, -0.02));
          IKController.solveArmReach(driver, 'L', gripL, { grip: 'steering-wheel' });
          IKController.solveArmReach(driver, 'R', gripR, { grip: 'steering-wheel' });
        }
      });

      authorizedCutTimes = [1.8, 3.3, 5.4, 6.8];
      shotTypes.push('establishing', 'medium-wide', 'medium', 'medium-close-up', 'tracking');
      waypoints = [
        { time: 0.0, position: [5.2, 1.85, -1.6], lookAt: [2.2, 0.95, -5.2], focalLengthMm: 24 },
        { time: 1.78, position: [4.6, 1.7, -2.2], lookAt: [2.0, 0.95, -5.1], focalLengthMm: 24 },
        { time: 1.82, position: [3.85, 1.48, -3.5], lookAt: [2.05, 1.05, -5.1], focalLengthMm: 35 },
        { time: 3.28, position: [3.55, 1.42, -3.8], lookAt: [2.0, 1.05, -5.0], focalLengthMm: 35 },
        { time: 3.32, position: [3.4, 1.44, -6.45], lookAt: [1.3, 0.92, -5.05], focalLengthMm: 50 },
        { time: 5.38, position: [3.15, 1.38, -6.2], lookAt: [1.2, 0.92, -5.0], focalLengthMm: 50 },
        { time: 5.42, position: [2.95, 1.32, -2.85], lookAt: [1.2, 0.9, -4.5], focalLengthMm: 50 },
        { time: 6.78, position: [3.1, 1.34, -2.95], lookAt: [1.2, 0.9, -4.4], focalLengthMm: 50 },
        { time: 6.82, position: [4.35, 1.54, carZAt(6.82) + 2.4], lookAt: [1.2, 0.8, carZAt(6.82)], focalLengthMm: 35 },
        { time: 7.9, position: [4.45, 1.6, carZAt(7.9) + 1.4], lookAt: [1.2, 0.8, carZAt(7.9)], focalLengthMm: 35 },
        { time: 9.0, position: [4.65, 1.7, carZAt(9.0) - 2.6], lookAt: [1.2, 0.8, carZAt(9.0) + 0.5], focalLengthMm: 35 },
      ];
    } else {
      world.animationDirector.bindCharacter(driver, (t) => {
        const cz = carZAt(t);
        if (t < 1.8) {
          return {
            locomotion: {
              type: 'walk',
              speedClass: 'walk',
              strideLengthM: 1.36,
              startPos: [-3.9, 0.1, -6.4],
              endPos: [-2.62, 0.0, -5.22],
              startTime: 0,
              endTime: 1.8,
            },
            clipName: 'walk',
            groundY: t < 0.7 ? 0.1 : 0.0,
            lookAtWorld: [-2.3, 0.86, -5.2],
            expression: { emotions: { concentration: 0.45 } },
          };
        }
        if (t < 3.15) {
          const turnU = smootherstep(1.8, 2.2, t);
          return {
            position: [-2.62, 0, -5.22],
            yaw: lerp(0.55, 0.25, turnU),
            locomotion: { type: 'idle' },
            clipName: 'idle',
            groundY: 0,
            lookAtWorld: [-2.3, 0.86, -5.05],
            expression: { emotions: { concentration: 0.55 } },
          };
        }
        if (t < 4.65) {
          const enterU = smootherstep(3.15, 4.65, t);
          const px = lerp(-2.62, -1.8, enterU);
          const pz = lerp(-5.22, cz - 0.14, enterU);
          const yaw = lerp(0.25, 0, smootherstep(3.4, 4.5, t));
          return {
            position: [px, 0, pz],
            yaw,
            locomotion: { type: 'sit' },
            clipName: 'idle',
            disableGroundClamp: true,
            pose: {
              hipsOffset: [0, lerp(-0.08, -0.38, enterU), 0],
              spineRotation: [Math.sin(enterU * Math.PI) * 0.22, 0, 0],
            },
            groundY: lerp(0.05, 0.43, enterU),
            lookAtWorld: [-1.8, 0.95, cz + 2.0],
            expression: { emotions: { concentration: 0.6 } },
          };
        }
        return {
          position: [-1.8, 0.02, cz - 0.14],
          yaw: 0,
          locomotion: { type: 'sit' },
          clipName: 'idle',
          disableGroundClamp: true,
          pose: {
            hipsOffset: [0, -0.38, 0],
            spineRotation: [0.04, 0, 0],
          },
          groundY: 0.43,
          lookAtWorld: [-1.8, 1.0, cz + 12.0],
          expression: { emotions: { concentration: 0.7, confidence: 0.3 } },
        };
      });

      world.animationDirector.addCustomEvaluator((t) => {
        const doorHandle = sedan.parts.get('doorHandle');
        const wheel = sedan.parts.get('steeringWheel');
        if (t >= 1.85 && t < 3.45 && doorHandle) {
          doorHandle.updateWorldMatrix(true, false);
          const handleWorld = doorHandle.getWorldPosition(new THREE.Vector3());
          const blend = t < 2.2 ? smootherstep(1.85, 2.2, t) : t > 3.05 ? 1 - smootherstep(3.05, 3.45, t) : 1;
          if (blend > 0.05) {
            CharacterInteractionController.operateHingedDoor({
              char: driver,
              handleSocketWorld: handleWorld,
              side: 'R',
              reachBlend: blend,
            });
          }
        } else if (t >= 5.55 && wheel) {
          wheel.updateWorldMatrix(true, false);
          const wheelCenter = wheel.getWorldPosition(new THREE.Vector3());
          const gripL = wheelCenter.clone().add(new THREE.Vector3(0.14, 0.02, -0.02));
          const gripR = wheelCenter.clone().add(new THREE.Vector3(-0.14, 0.02, -0.02));
          IKController.solveArmReach(driver, 'L', gripL, { grip: 'steering-wheel' });
          IKController.solveArmReach(driver, 'R', gripR, { grip: 'steering-wheel' });
        }
      });

      authorizedCutTimes = [1.8, 3.3, 5.4, 6.8];
      shotTypes.push('establishing', 'medium-wide', 'medium', 'medium-close-up', 'tracking');
      waypoints = [
        { time: 0.0, position: [-5.6, 1.85, -1.5], lookAt: [-2.4, 0.95, -5.2], focalLengthMm: 24 },
        { time: 1.78, position: [-4.9, 1.7, -2.1], lookAt: [-2.4, 0.95, -5.1], focalLengthMm: 24 },
        { time: 1.82, position: [-3.95, 1.48, -3.2], lookAt: [-2.25, 1.05, -5.0], focalLengthMm: 35 },
        { time: 3.28, position: [-3.65, 1.42, -3.6], lookAt: [-2.2, 1.05, -5.0], focalLengthMm: 35 },
        { time: 3.32, position: [-3.35, 1.38, -6.35], lookAt: [-1.85, 0.96, -5.05], focalLengthMm: 50 },
        { time: 5.38, position: [-3.15, 1.32, -6.15], lookAt: [-1.8, 0.95, -5.0], focalLengthMm: 50 },
        { time: 5.42, position: [-2.95, 1.25, -3.15], lookAt: [-1.75, 0.96, -4.7], focalLengthMm: 50 },
        { time: 6.78, position: [-3.1, 1.28, -3.25], lookAt: [-1.7, 0.95, -4.6], focalLengthMm: 50 },
        { time: 6.82, position: [-4.4, 1.52, carZAt(6.82) + 2.4], lookAt: [-1.4, 0.85, carZAt(6.82)], focalLengthMm: 35 },
        { time: 7.9, position: [-4.5, 1.58, carZAt(7.9) + 1.4], lookAt: [-1.4, 0.85, carZAt(7.9)], focalLengthMm: 35 },
        { time: 9.0, position: [-4.7, 1.7, carZAt(9.0) - 2.6], lookAt: [-1.4, 0.85, carZAt(9.0) + 0.5], focalLengthMm: 35 },
      ];
    }
  }

  // =====================================================================
  // TEST E: RAINY CITY STREET AT NIGHT ("A man walks alone through a rainy city street at night.")
  // =====================================================================
  else {
    const zone = world.addEnvironmentZone(
      EnvironmentDesigner.createBlueprint({
        id: 'rainy_night_zone',
        name: 'Rainy City Street at Night',
        category: 'street',
        sizeM: [28, 14, 44],
        atmosphere: {
          skyZenith: '#050811',
          skyHorizon: '#142238',
          sunColor: '#6C8BB8',
          fogColor: '#0D1524',
          fogDensity: 0.022,
          windStrength: 1.1,
          particleKind: 'rain',
        },
      })
    );
    await applyEnvironmentPhotoPBR(zone.group, assetBaseUrl, canFetchAssets, 'rain-street');
    PhysicsAnimationBridge.registerEnvironmentObstacles(world.physics, zone.group, 'rain_arch');
    world.environmentAnim.weather.setWeather({ kind: 'rain', intensity: 0.92, wetness: 0.94, windMps: 1.25 });

    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/modular_fire_escape.glb',
      blueprint: createObjectBlueprint({
        id: 'night_fire_escape',
        name: 'Fire Escape Stairs',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [1.6, 5.2, 2.2],
        initialTransform: { position: [-6.65, 1.8, -1.2], rotationEuler: [0, Math.PI * 0.5, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/water_manhole_cover.glb',
      blueprint: createObjectBlueprint({
        id: 'night_manhole',
        name: 'Wet Road Manhole',
        category: 'everyday',
        subcategory: 'tool',
        dimensionsM: [0.75, 0.04, 0.75],
        initialTransform: { position: [-2.1, 0.005, 2.5], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/utility_box_01.glb',
      blueprint: createObjectBlueprint({
        id: 'night_utility',
        name: 'Curb Utility Cabinet',
        category: 'everyday',
        subcategory: 'container',
        dimensionsM: [0.75, 1.15, 0.45],
        initialTransform: { position: [-6.35, 0, -4.5], rotationEuler: [0, Math.PI * 0.5, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/tree_small_02.glb',
      blueprint: createObjectBlueprint({
        id: 'night_tree',
        name: 'Rainy Street Tree',
        category: 'natural',
        subcategory: 'tree',
        dimensionsM: [2.5, 4.6, 2.5],
        initialTransform: { position: [4.2, 0, 1.5], rotationEuler: [0, 0.3, 0], scale: [1, 1, 1] },
      }),
    });

    // Streetlamps + soft edge-feathered volumetric sodium rain-mist cones
    const mistMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color('#FFB86C') },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        void main() {
          vec3 N = normalize(vNormalView);
          vec3 V = normalize(vViewPos);
          float rim = pow(clamp(abs(dot(N, V)), 0.0, 1.0), 2.6);
          float vert = smoothstep(0.06, 0.58, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          float alpha = rim * vert * 0.13;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    for (const [lx, lz] of [
      [-3.85, -8.5],
      [-3.85, 7.5],
      [3.85, -3.5],
      [3.85, 4.5],
    ] as Array<[number, number]>) {
      await addPropOrFallback({
        world,
        assetBaseUrl,
        glbRelPath: 'nature/street_lamp_01.glb',
        blueprint: createObjectBlueprint({
          id: `night_lamp_${lx}_${lz}`,
          name: 'Night Street Lamp',
          category: 'everyday',
          subcategory: 'furniture',
          dimensionsM: [0.6, 3.9, 0.6],
          initialTransform: { position: [lx, 0, lz], rotationEuler: [0, lx > 0 ? Math.PI : 0, 0], scale: [1, 1, 1] },
        }),
      });
      const lampLight = world.lighting.addPracticalLight('#FFB86C', 6.4, [lx * 0.96, 3.65, lz], 16);
      world.environmentAnim.ambient.registerFlickerLight(lampLight, lz + 5);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.7, 3.65, 24, 1, true), mistMat);
      cone.name = `lamp_mist_cone_${lx}_${lz}`;
      cone.position.set(lx * 0.96, 1.85, lz);
      world.scene.add(cone);
    }

    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/fire_hydrant.glb',
      blueprint: createObjectBlueprint({
        id: 'night_hydrant',
        name: 'Wet Fire Hydrant',
        category: 'everyday',
        subcategory: 'tool',
        dimensionsM: [0.42, 0.86, 0.42],
        initialTransform: { position: [-3.95, 0, -5.8], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
    });
    await addPropOrFallback({
      world,
      assetBaseUrl,
      glbRelPath: 'nature/metal_trash_can.glb',
      blueprint: createObjectBlueprint({
        id: 'night_trash',
        name: 'Wet Trash Can',
        category: 'everyday',
        subcategory: 'container',
        dimensionsM: [0.55, 0.92, 0.55],
        initialTransform: { position: [-6.4, 0, 3.4], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
    });

    // Distant night traffic cars (real CarConcept silhouettes casting light streaks across wet street)
    world.environmentAnim.ambient.addDistantTrafficCar(1.6, -20, 22, 6.2, 0.5, carTrafficTemplate);
    world.environmentAnim.ambient.addDistantTrafficCar(-1.6, 22, -20, 5.8, 3.8, carTrafficTemplate);

    const walkerBp = makeCharacterBlueprintFromSemantic('char_lead', 'Solitary Man', 1.79, '#222831', '#151920', 'sad');
    const walker = await createActorWithClips({
      world,
      assetBaseUrl,
      blueprint: walkerBp,
      glbRelPath: 'models/rpm_char_5.glb',
      clipMap,
      allowFallback,
    });
    // Matte damp wool coat finish (eliminates plastic vinyl sheen highlights on shoulder)
    for (const m of walker.meshes) {
      if (m.material instanceof THREE.MeshStandardMaterial && (m.name.toLowerCase().includes('top') || m.name.toLowerCase().includes('outfit'))) {
        m.material.color.set('#252C36');
        m.material.roughness = 0.78;
      }
    }

    const walkerZAt = (t: number) =>
      BodyAnimationController.evaluateCubicMoveKinematics(
        [-4.85, 0.1, -5.0],
        [-4.85, 0.1, 5.0],
        0,
        8.0,
        t
      ).position[2];

    world.animationDirector.bindCharacter(walker, (t) => {
      const z = walkerZAt(t);
      const lookSide = Math.sin(t * 0.85) > 0.25 ? [-1.5, 1.45, z + 2.5] : [-4.85, 1.55, z + 4.0];
      return {
        locomotion: {
          type: 'walk',
          speedClass: 'slow-walk',
          strideLengthM: 1.24,
          startPos: [-4.85, 0.1, -5.0],
          endPos: [-4.85, 0.1, 5.0],
          startTime: 0,
          endTime: 8.0,
        },
        clipName: 'walk',
        pose: {
          spineRotation: [0.06, 0, 0],
        },
        groundY: 0.1,
        lookAtWorld: lookSide as [number, number, number],
        expression: {
          emotions: { sad: 0.65, exhaustion: 0.45, nervousness: 0.3 },
          blinkRate: 0.85,
        },
      };
    });

    // Night rain lighting balance (cool moonlight key + amber streetlamp glow, lifted shadows)
    world.lighting.evaluateState(
      {
        keyTemperatureK: 6400,
        keyIntensity: 1.55,
        fillIntensity: 0.62,
        rimIntensity: 1.35,
        hemiIntensity: 0.58,
        envIntensity: 0.52,
        exposure: 1.22,
      },
      new THREE.Vector3(-4.85, 1.1, 0),
      world.scene
    );

    authorizedCutTimes = [2.0, 4.4, 6.2];
    shotTypes.push('establishing', 'tracking', 'medium-close-up', 'low-angle');
    waypoints = [
      { time: 0.0, position: [-1.4, 2.0, 1.5], lookAt: [-4.85, 1.15, walkerZAt(0)], focalLengthMm: 24 },
      { time: 1.98, position: [-1.7, 1.82, 0.6], lookAt: [-4.85, 1.15, walkerZAt(1.98)], focalLengthMm: 24 },
      { time: 2.02, position: [-2.15, 1.48, walkerZAt(2.02) + 0.3], lookAt: [-4.85, 1.22, walkerZAt(2.02)], focalLengthMm: 35 },
      { time: 3.2, position: [-2.2, 1.49, walkerZAt(3.2) + 0.3], lookAt: [-4.85, 1.23, walkerZAt(3.2)], focalLengthMm: 35 },
      { time: 4.38, position: [-2.25, 1.5, walkerZAt(4.38) + 0.3], lookAt: [-4.85, 1.24, walkerZAt(4.38)], focalLengthMm: 35 },
      { time: 4.42, position: [-3.45, 1.58, walkerZAt(4.42) + 1.45], lookAt: [-4.85, 1.52, walkerZAt(4.42)], focalLengthMm: 85 },
      { time: 5.3, position: [-3.48, 1.57, walkerZAt(5.3) + 1.35], lookAt: [-4.85, 1.52, walkerZAt(5.3)], focalLengthMm: 85 },
      { time: 6.18, position: [-3.52, 1.56, walkerZAt(6.18) + 1.25], lookAt: [-4.85, 1.52, walkerZAt(6.18)], focalLengthMm: 85 },
      { time: 6.22, position: [-2.6, 0.45, walkerZAt(6.22) - 1.5], lookAt: [-4.85, 1.15, walkerZAt(6.22) + 0.8], focalLengthMm: 24 },
      { time: 8.0, position: [-2.2, 0.55, walkerZAt(8.0) - 1.6], lookAt: [-4.85, 1.12, walkerZAt(8.0) + 0.6], focalLengthMm: 24 },
    ];
  }

  // Apply cut-aware multi-segment camera path
  world.cameraDirector.setPath(waypoints, authorizedCutTimes);

  // Build deterministic Rapier3D physics snapshot cache
  await world.physics.bakeSimulation(durationSec);

  return {
    world,
    audio: world.audioSync,
    semantic,
    plan,
    compiled,
    charStateManager,
    sceneStateManager,
    shotTypes,
    authorizedCutTimes,
  };
}
