/**
 * GLBTestProductions.ts
 * Five complete, Blender-free Universal 3D Realism Engine showcase productions
 * plus a Multi-Angle Hero Asset Inspection Builder using verified GLB/GLTF & HDRI assets.
 */

import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { AudioSyncEngine } from '../audio/AudioSyncEngine.js';
import { createCharacterBlueprint } from '../characters/CharacterIdentity.js';
import type { AssetManifestRecord } from '../core/GLBAssetLoader.js';
import { GLBAssetLoader } from '../core/GLBAssetLoader.js';
import { clamp, lerp, smoothstep } from '../core/DeterministicRuntime.js';
import { createStyleBible } from '../core/StyleBible.js';
import { WorldEngine } from '../core/WorldEngine.js';
import { EnvironmentDesigner } from '../environments/EnvironmentDesigner.js';
import { createGearGeometry } from '../objects/GeometryGenerator.js';
import { InteractionEngine } from '../objects/InteractionEngine.js';
import { createObjectBlueprint } from '../objects/ObjectBlueprint.js';

export interface GLBProductionOptions {
  projectName?: string;
  durationSec?: number;
  fps?: number;
  assetBaseUrl?: string;
  dracoDecoderPath?: string;
  aspectRatio?: '16:9' | '9:16';
}

export interface BuiltProduction {
  world: WorldEngine;
  audio: AudioSyncEngine;
}

export async function fetchManifestAndRegister(world: WorldEngine, assetBaseUrl: string): Promise<void> {
  try {
    const resp = await fetch(`${assetBaseUrl}/asset-manifest.json`);
    if (!resp.ok) return;
    const json = (await resp.json()) as { assets?: AssetManifestRecord[] } | AssetManifestRecord[];
    const records = Array.isArray(json) ? json : (json.assets ?? []);
    if (records.length > 0) {
      world.assets.registerVerifiedManifest(records, assetBaseUrl);
    }
  } catch {
    // Non-fatal in isolated environments; loader errors surface cleanly if GLBs fail
  }
}

function getBoxBounds(obj: THREE.Object3D): THREE.Box3 {
  obj.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(obj);
}

/**
 * TEST 1: Realistic Human Character Production
 * Real GLB characters (Soldier.glb walking/turning + Michelle.glb) + high-detail facial scan
 * bust (LeePerrySmith.glb with scanned diffuse & tangent-space normal maps) under HDRI lighting.
 */
export async function createGLBHumanProduction(opts: GLBProductionOptions = {}): Promise<BuiltProduction> {
  const durationSec = opts.durationSec ?? 6;
  const fps = opts.fps ?? 30;
  const baseUrl = opts.assetBaseUrl ?? '/assets/shared';
  const loader = new GLBAssetLoader(opts.dracoDecoderPath);

  const style = createStyleBible('hyperrealistic-cinematic', {
    title: opts.projectName ?? 'Test 1 — Realistic Human Portrait & Locomotion',
    aspectRatio: opts.aspectRatio ?? '16:9',
  });
  style.renderingConfig.maxBloom = 0.05;
  style.renderingConfig.exposure = 0.86;

  const world = new WorldEngine({
    projectName: opts.projectName ?? 'glb-test1-human',
    durationSec,
    fps,
    masterSeed: 'glb-human-seed',
    style,
    hdriPreset: 'studio-softbox',
    hdriUrl: `${baseUrl}/hdri/studio_small_09_2k.hdr`,
  });
  await fetchManifestAndRegister(world, baseUrl);

  const audio = new AudioSyncEngine();
  audio.importZackdLinesJson(
    [{ text: 'Natural posture, weight transfer, and finely sculpted facial surface detail.', start: 0.4, end: durationSec - 0.5 }],
    'soldier_hero'
  );
  audio.pushToTimeline(world.timeline);

  // Clean sunlit studio enclosure so background reads organically rather than a flat void
  const studioZone = EnvironmentDesigner.createBlueprint({
    id: 'human_studio',
    name: 'Cinematography Portrait Stage',
    category: 'home',
    origin: [0, 0, 0],
    sizeM: [9.0, 4.4, 9.0],
    openPortals: [],
    includeWindow: true,
  });
  world.addEnvironmentZone(studioZone);
  world.lighting.addPracticalLight('#FFE4C4', 1.6, [1.4, 2.2, 1.5], 6.5);

  const [soldierGlb, headGlb, headColTex, headNormTex] = await Promise.all([
    loader.load(`${baseUrl}/models/Soldier.glb`, { rotateYRad: Math.PI, assetId: 'soldier' }),
    loader.load(`${baseUrl}/models/LeePerrySmith.glb`, { targetHeightM: 0.48, groundToZero: true, assetId: 'lee_perry_smith' }),
    new THREE.TextureLoader().loadAsync(`${baseUrl}/models/Map-COL.jpg`),
    new THREE.TextureLoader().loadAsync(`${baseUrl}/models/Infinite-Level_02_Tangent_SmoothUV.jpg`),
  ]);

  headColTex.colorSpace = THREE.SRGBColorSpace;
  headColTex.anisotropy = 8;
  headNormTex.colorSpace = THREE.NoColorSpace;
  headNormTex.anisotropy = 8;

  // Apply natural realistic skin shader (zero plastic clearcoat!) to scanned portrait bust
  const skinScanMat = new THREE.MeshPhysicalMaterial({
    map: headColTex,
    normalMap: headNormTex,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.62,
    metalness: 0.0,
    clearcoat: 0.0,
    sheen: 0.10,
    sheenRoughness: 0.88,
    sheenColor: new THREE.Color('#D9A58D'),
  });
  headGlb.scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.material = skinScanMat;
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  // Hero 1: Soldier walking steadily toward foreground mark then settling cleanly to idle
  const soldierBp = createCharacterBlueprint({
    id: 'soldier_hero',
    name: 'Agent Mercer',
    category: 'realistic-human',
    visualStyle: 'hyperrealistic-cinematic',
    heightMeters: 1.78,
  });
  const soldier = world.addCharacter(soldierBp, soldierGlb.scene, {
    clips: soldierGlb.animations,
    normalizeHeight: true,
  });

  world.animationDirector.bindCharacter(soldier, (t) => {
    const walkEnd = durationSec * 0.62;
    const isWalking = t < walkEnd;
    const u = smoothstep(0.1, walkEnd, t);
    const px = lerp(-0.92, -0.32, u);
    const pz = lerp(-0.95, 0.45, u);
    const yaw = lerp(0.18, 0.12, u);
    return {
      position: [px, 0, pz],
      yaw,
      clipName: isWalking ? 'walk' : 'idle',
      groundY: 0,
    };
  });

  // Dark granite museum pedestal + LeePerrySmith sculpted facial detail bust on stage right
  const plinthMat = world.matEngine.create({ category: 'stone', color: '#2B2F36', roughness: 0.62, seed: 'portrait-plinth' });
  const plinthGroup = new THREE.Group();
  const plinthMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 1.12, 32), plinthMat);
  plinthMesh.position.y = 0.56;
  plinthMesh.castShadow = true;
  plinthMesh.receiveShadow = true;
  plinthGroup.add(plinthMesh);

  const plinthInst = world.addObject(
    createObjectBlueprint({
      id: 'portrait_plinth',
      name: 'Stone Portrait Plinth',
      category: 'environmental',
      subcategory: 'household',
      dimensionsM: [0.54, 1.12, 0.54],
      initialTransform: { position: [0.68, 0, 0.2], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    }),
    plinthGroup
  );
  InteractionEngine.placeOnSurface(plinthInst, 0);
  const plinthTopY = getBoxBounds(plinthInst.group).max.y;

  const bustInst = world.addObject(
    createObjectBlueprint({
      id: 'facial_scan_bust',
      name: 'High-Detail Facial Scan Study',
      category: 'everyday',
      subcategory: 'accessory',
      dimensionsM: [0.32, 0.48, 0.32],
      initialTransform: { position: [0.68, plinthTopY, 0.2], rotationEuler: [0, -0.32, 0], scale: [1, 1, 1] },
    }),
    headGlb.scene,
    { fitMode: 'height', centerXZ: true }
  );
  InteractionEngine.placeOnSurface(bustInst, plinthTopY);

  // Continuous 1-take camera sweep: full figure walk -> tight facial topology closeup -> dual portrait wrap
  world.cameraDirector.setPath([
    { time: 0, position: [0.22, 1.46, 3.15], lookAt: [-0.12, 1.24, 0.05], focalLengthMm: 40 },
    { time: durationSec * 0.45, position: [0.05, 1.42, 2.15], lookAt: [0.16, 1.28, 0.2], focalLengthMm: 46 },
    { time: durationSec * 0.78, position: [0.36, 1.38, 1.18], lookAt: [0.68, plinthTopY + 0.26, 0.2], focalLengthMm: 56 },
    { time: durationSec, position: [0.24, 1.44, 1.98], lookAt: [0.18, 1.22, 0.24], focalLengthMm: 45 },
  ]);

  await world.physics.bakeSimulation(durationSec);
  return { world, audio };
}

/**
 * TEST 2: Anatomical Documentary Production (@zackd signature)
 * Real translucent Xbot human shell + BodyParts3D heart.glb (71k tris) + Z-Anatomy skeletal_system.glb,
 * cardiovascular_system.glb, and brain_cortex.glb in a continuous external-to-internal cardiac dive.
 */
export async function createGLBAnatomyProduction(opts: GLBProductionOptions = {}): Promise<BuiltProduction> {
  const durationSec = opts.durationSec ?? 8;
  const fps = opts.fps ?? 30;
  const baseUrl = opts.assetBaseUrl ?? '/assets/shared';
  const loader = new GLBAssetLoader(opts.dracoDecoderPath);

  const style = createStyleBible('medical-visualization', {
    title: opts.projectName ?? 'Test 2 — Anatomical Cardiovascular Dive',
    aspectRatio: opts.aspectRatio ?? '16:9',
  });
  style.renderingConfig.maxBloom = 0.03;
  style.renderingConfig.exposure = 0.82;
  style.lightingDirection.fillRatio = 0.35;

  const world = new WorldEngine({
    projectName: opts.projectName ?? 'glb-test2-anatomy',
    durationSec,
    fps,
    masterSeed: 'glb-anatomy-seed',
    style,
    hdriPreset: 'studio-softbox',
    hdriUrl: `${baseUrl}/hdri/studio_small_09_2k.hdr`,
  });
  await fetchManifestAndRegister(world, baseUrl);

  const audio = new AudioSyncEngine();
  audio.importZackdLinesJson(
    [{ text: 'Moving directly inside the ribcage, oxygenated blood surges through four muscular heart chambers.', start: 0.4, end: durationSec - 0.5 }],
    'anatomy_shell'
  );
  audio.pushToTimeline(world.timeline);

  const clinicZone = EnvironmentDesigner.createBlueprint({
    id: 'medical_studio',
    name: 'Clinical Anatomical Examination Bay',
    category: 'hospital',
    origin: [0, 0, 0],
    sizeM: [9.5, 4.6, 9.5],
    openPortals: [],
    includeWindow: false,
  });
  world.addEnvironmentZone(clinicZone);
  world.lighting.addPracticalLight('#A4D4FF', 0.9, [1.4, 2.1, 1.8], 7.0);

  const [xbotGlb, skelGlb, heartGlb, brainGlb] = await Promise.all([
    loader.load(`${baseUrl}/models/Xbot.glb`, { assetId: 'xbot' }),
    loader.load(`${baseUrl}/anatomy/skeletal_system.glb`, { targetHeightM: 1.66, groundToZero: true, centerXZ: true, assetId: 'skeletal_system' }),
    loader.load(`${baseUrl}/anatomy/heart.glb`, { targetHeightM: 0.19, centerXZ: true, assetId: 'heart' }),
    loader.load(`${baseUrl}/anatomy/brain_cortex.glb`, { targetHeightM: 0.16, centerXZ: true, assetId: 'brain_cortex' }),
  ]);

  // Outer human anatomical envelope in subtle dark cyan X-ray glass (zero bloom glare)
  const shellBp = createCharacterBlueprint({
    id: 'anatomy_shell',
    name: 'Anatomical Human Reference',
    category: 'realistic-human',
    visualStyle: 'medical-visualization',
    heightMeters: 1.75,
  });
  const shellChar = world.addCharacter(shellBp, xbotGlb.scene, {
    clips: xbotGlb.animations,
    normalizeHeight: true,
  });

  const shellGlassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#4BA8E0'),
    roughness: 0.45,
    metalness: 0.0,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  shellChar.group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.material = shellGlassMat;
      o.castShadow = false;
      o.receiveShadow = false;
      o.renderOrder = 3;
    }
  });

  world.animationDirector.bindCharacter(shellChar, () => ({
    position: [0, 0, 0],
    yaw: 0,
    clipName: 'idle',
    groundY: 0,
  }));

  // Clean semi-translucent ivory bone skeleton fitted cleanly inside Xbot
  const skelMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#C8C0AE'),
    roughness: 0.68,
    metalness: 0.0,
    transparent: true,
    opacity: 0.30,
    depthWrite: false,
  });
  const skelInst = world.addObject(
    createObjectBlueprint({
      id: 'human_skeleton',
      name: 'Human Skeletal Frame',
      category: 'scientific',
      subcategory: 'biological-structure',
      dimensionsM: [0.46, 1.66, 0.28],
      initialTransform: { position: [0, 0.03, 0], rotationEuler: [0, 0, 0], scale: [0.92, 1, 0.92] },
    }),
    skelGlb.scene,
    { fitMode: 'height', centerXZ: true, overrideMaterial: skelMat }
  );
  InteractionEngine.placeOnSurface(skelInst, 0.03);

  // BodyParts3D 41-mesh heart seated prominently inside thoracic ribcage
  const heartInst = world.addObject(
    createObjectBlueprint({
      id: 'human_heart',
      name: 'Anatomical Human Heart',
      category: 'scientific',
      subcategory: 'organ',
      dimensionsM: [0.15, 0.19, 0.14],
      initialTransform: { position: [0.02, 1.18, 0.025], rotationEuler: [0, 0.18, 0], scale: [1, 1, 1] },
    }),
    heartGlb.scene,
    { fitMode: 'height', centerXZ: true }
  );
  heartInst.group.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
      // Richer physiological myocardial contrast on reddish/pink chamber tissue while keeping veins/coronaries distinct
      if (o.material.color.r >= o.material.color.b * 0.95 && o.material.color.g < 0.72) {
        o.material.color.lerp(new THREE.Color('#8E1822'), 0.62);
      } else {
        o.material.color.multiplyScalar(0.82);
      }
      o.material.roughness = 0.40;
      o.material.metalness = 0.0;
    }
  });
  world.animationDirector.bindObjectAnimation(heartInst, (t) => {
    const cycle = (t * 1.2) % 1;
    const lub = Math.exp(-Math.pow((cycle - 0.18) / 0.08, 2)) * 0.07;
    const dub = Math.exp(-Math.pow((cycle - 0.34) / 0.07, 2)) * 0.04;
    const s = 1 + lub + dub;
    heartInst.group.scale.set(s * 1.01, s, s * 1.02);
    return {};
  });

  // Cerebral cortex inside cranium
  const brainMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#B87B78'),
    roughness: 0.54,
    metalness: 0.0,
  });
  world.addObject(
    createObjectBlueprint({
      id: 'human_brain',
      name: 'Cerebral Cortex',
      category: 'scientific',
      subcategory: 'organ',
      dimensionsM: [0.13, 0.16, 0.16],
      initialTransform: { position: [0, 1.54, 0.005], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    }),
    brainGlb.scene,
    { fitMode: 'height', centerXZ: true, overrideMaterial: brainMat }
  );

  // Continuous scale-dive camera straight toward pulsing multi-chamber heart without sudden sternum flash
  world.cameraDirector.setPath([
    { time: 0, position: [0.36, 1.38, 2.25], lookAt: [0.0, 1.24, 0.02], focalLengthMm: 42 },
    { time: durationSec * 0.36, position: [0.24, 1.31, 1.18], lookAt: [0.02, 1.25, 0.025], focalLengthMm: 46 },
    { time: durationSec * 0.72, position: [0.22, 1.27, 0.62], lookAt: [0.02, 1.25, 0.025], focalLengthMm: 52 },
    { time: durationSec, position: [-0.14, 1.28, 0.56], lookAt: [0.02, 1.25, 0.025], focalLengthMm: 54 },
  ]);

  await world.physics.bakeSimulation(durationSec);
  return { world, audio };
}

/**
 * TEST 3: Mechanical Precision Engineering Production
 * Validated mechanical GLBs (steampunk_camera, ChronographWatch w/ Anim_0, gears, wrench)
 * + meshed UV-mapped involute brass/steel gears resting flush on WoodenTable_01 workbench.
 */
export async function createGLBMechanicalProduction(opts: GLBProductionOptions = {}): Promise<BuiltProduction> {
  const durationSec = opts.durationSec ?? 6;
  const fps = opts.fps ?? 30;
  const baseUrl = opts.assetBaseUrl ?? '/assets/shared';
  const loader = new GLBAssetLoader(opts.dracoDecoderPath);

  const style = createStyleBible('photorealistic', {
    title: opts.projectName ?? 'Test 3 — Precision Mechanical Craft',
    aspectRatio: opts.aspectRatio ?? '16:9',
  });
  style.renderingConfig.maxBloom = 0.02;
  style.renderingConfig.exposure = 0.68;
  style.lightingDirection.fillRatio = 0.42;
  style.lightingDirection.volumetricAtmosphere = 0;

  const world = new WorldEngine({
    projectName: opts.projectName ?? 'glb-test3-mechanical',
    durationSec,
    fps,
    masterSeed: 'glb-mech-seed',
    style,
    hdriPreset: 'industrial-workshop',
    hdriUrl: `${baseUrl}/hdri/machine_shop_01_2k.hdr`,
  });
  await fetchManifestAndRegister(world, baseUrl);

  const audio = new AudioSyncEngine();
  audio.importZackdLinesJson(
    [{ text: 'Hardened brass gear trains and sapphire watch escapements mesh to sub-millimeter tolerances.', start: 0.4, end: durationSec - 0.5 }],
    'chronograph'
  );
  audio.pushToTimeline(world.timeline);

  const shopZone = EnvironmentDesigner.createBlueprint({
    id: 'precision_shop',
    name: 'Horology & Optical Engineering Bench',
    category: 'industrial',
    origin: [0, 0, 0],
    sizeM: [8.8, 4.2, 8.8],
    openPortals: [],
    includeWindow: false,
  });
  const shopBuilt = world.addEnvironmentZone(shopZone);
  // Prevent outer enclosing studio walls/beams from slicing the workbench with a diagonal key-light corner shadow
  shopBuilt.group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = false;
  });
  world.lighting.addPracticalLight('#FFE2BD', 0.65, [-1.0, 2.25, 1.35], 6.5);

  const [benchGlb, camGlb, watchGlb, gearsGlb, wrenchGlb] = await Promise.all([
    loader.load(`${baseUrl}/interior/WoodenTable_01.glb`, { targetHeightM: 0.78, groundToZero: true, centerXZ: true, assetId: 'workbench' }),
    loader.load(`${baseUrl}/mechanical/steampunk_camera.glb`, { targetHeightM: 0.30, groundToZero: true, centerXZ: true, assetId: 'steampunk_camera' }),
    loader.load(`${baseUrl}/mechanical/ChronographWatch.glb`, { targetMaxDimM: 0.24, groundToZero: true, centerXZ: true, assetId: 'chronograph_watch' }),
    loader.load(`${baseUrl}/mechanical/gears.glb`, { targetMaxDimM: 0.28, groundToZero: true, centerXZ: true, assetId: 'gears_glb' }),
    loader.load(`${baseUrl}/mechanical/adjustable_wrench.glb`, { targetMaxDimM: 0.34, groundToZero: true, centerXZ: true, assetId: 'adjustable_wrench' }),
  ]);

  // Calibrated dark bronze/gunmetal finish on gears.glb to eliminate mirror-white specular blowout
  const gearsBronzeMat = world.matEngine.create({ category: 'metal', color: '#8A6F46', roughness: 0.34, metalness: 0.86, seed: 'gears-bronze' });
  gearsGlb.scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.material = gearsBronzeMat;
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  // Replace oak bench material cleanly with matte oiled workshop finish (no mirror specular glare)
  benchGlb.scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      const prev = o.material as THREE.MeshStandardMaterial;
      o.material = new THREE.MeshStandardMaterial({
        color: prev?.color ? prev.color.clone() : new THREE.Color('#8E6A47'),
        map: prev?.map ?? null,
        roughness: 0.95,
        metalness: 0.0,
        envMapIntensity: 0.25,
      });
    }
  });

  const benchInst = world.addObject(
    createObjectBlueprint({
      id: 'oak_workbench',
      name: 'Precision Workshop Table',
      category: 'everyday',
      subcategory: 'furniture',
      dimensionsM: [1.6, 0.78, 0.9],
      initialTransform: { position: [0, 0, 0], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    }),
    benchGlb.scene,
    { fitMode: 'height', centerXZ: true }
  );
  InteractionEngine.placeOnSurface(benchInst, 0);
  const topY = getBoxBounds(benchInst.group).max.y;

  // Vintage multi-brass optical camera assembly left-center
  const cameraObj = world.addObject(
    createObjectBlueprint({
      id: 'steampunk_optics',
      name: 'Precision Optical Camera Rig',
      category: 'mechanical',
      subcategory: 'machine',
      dimensionsM: [0.28, 0.30, 0.24],
      initialTransform: { position: [-0.34, topY, -0.02], rotationEuler: [0, 0.38, 0], scale: [1, 1, 1] },
    }),
    camGlb.scene,
    { fitMode: 'height', centerXZ: true }
  );
  InteractionEngine.placeOnSurface(cameraObj, topY);

  // Live animated ChronographWatch
  const watchObj = world.addObject(
    createObjectBlueprint({
      id: 'chronograph',
      name: 'Mechanical Chronograph Movement',
      category: 'mechanical',
      subcategory: 'machine',
      dimensionsM: [0.24, 0.14, 0.24],
      initialTransform: { position: [0.06, topY, 0.10], rotationEuler: [0.22, -0.25, 0], scale: [1, 1, 1] },
    }),
    watchGlb.scene,
    { fitMode: 'maxDim', centerXZ: true, clips: watchGlb.animations }
  );
  InteractionEngine.placeOnSurface(watchObj, topY);
  world.animationDirector.bindObjectAnimation(watchObj, (t) => {
    if (watchObj.mixer) watchObj.mixer.setTime(t);
    return {};
  });

  // Articulated gear assembly right-rear (clear of foreground wrench)
  const gearsObj = world.addObject(
    createObjectBlueprint({
      id: 'gears_cluster',
      name: 'Differential Gear Assembly',
      category: 'mechanical',
      subcategory: 'machine',
      dimensionsM: [0.28, 0.22, 0.28],
      initialTransform: { position: [0.34, topY, -0.15], rotationEuler: [0, -0.3, 0], scale: [1, 1, 1] },
    }),
    gearsGlb.scene,
    { fitMode: 'maxDim', centerXZ: true, clips: gearsGlb.animations }
  );
  InteractionEngine.placeOnSurface(gearsObj, topY);
  world.animationDirector.bindObjectAnimation(gearsObj, (t) => {
    if (gearsObj.mixer && (gearsGlb.animations?.length ?? 0) > 0) {
      gearsObj.mixer.setTime(t);
    } else {
      gearsObj.group.rotation.y = -0.3 + t * 0.45;
    }
    return {};
  });

  // Adjustable spanner tool grounded front-right cleanly clear of gears
  const wrenchObj = world.addObject(
    createObjectBlueprint({
      id: 'adjustable_wrench',
      name: 'Chrome-Vanadium Spanner',
      category: 'everyday',
      subcategory: 'tool',
      dimensionsM: [0.34, 0.04, 0.1],
      initialTransform: { position: [0.38, topY, 0.22], rotationEuler: [0, 0.55, 0], scale: [1, 1, 1] },
    }),
    wrenchGlb.scene,
    { fitMode: 'maxDim', centerXZ: true }
  );
  InteractionEngine.placeOnSurface(wrenchObj, topY);

  // Two precision UV-mapped involute gears on bench front-left (pitchRadius, teeth, thickness, boreRadius, bevel)
  const brassMat = world.matEngine.create({ category: 'metal', color: '#D1A054', roughness: 0.24, seed: 'gear-brass' });
  const steelMat = world.matEngine.create({ category: 'brushed-metal', color: '#9CA6B0', roughness: 0.22, seed: 'gear-steel' });
  const g1Group = new THREE.Group();
  const g1Mesh = new THREE.Mesh(createGearGeometry(0.095, 18, 0.022, 0.02, 0.002), brassMat);
  g1Mesh.rotation.x = Math.PI / 2;
  g1Mesh.castShadow = g1Mesh.receiveShadow = true;
  g1Group.add(g1Mesh);

  const g1Inst = world.addObject(
    createObjectBlueprint({
      id: 'spur_gear_primary',
      name: 'Brass Involute Spur Gear',
      category: 'mechanical',
      subcategory: 'machine',
      dimensionsM: [0.19, 0.022, 0.19],
      initialTransform: { position: [-0.34, topY, 0.30], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    }),
    g1Group,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(g1Inst, topY);
  world.animationDirector.bindObjectAnimation(g1Inst, (t) => {
    g1Mesh.rotation.z = t * 1.1;
    return {};
  });

  const g2Group = new THREE.Group();
  const g2Mesh = new THREE.Mesh(createGearGeometry(0.064, 12, 0.022, 0.015, 0.002), steelMat);
  g2Mesh.rotation.x = Math.PI / 2;
  g2Mesh.castShadow = g2Mesh.receiveShadow = true;
  g2Group.add(g2Mesh);
  const g2Inst = world.addObject(
    createObjectBlueprint({
      id: 'spur_gear_pinion',
      name: 'Steel Pinion Gear',
      category: 'mechanical',
      subcategory: 'machine',
      dimensionsM: [0.128, 0.022, 0.128],
      initialTransform: { position: [-0.181, topY, 0.30], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    }),
    g2Group,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(g2Inst, topY);
  world.animationDirector.bindObjectAnimation(g2Inst, (t) => {
    // 18/12 exact negative mesh ratio with half-tooth phase offset
    g2Mesh.rotation.z = -t * 1.1 * 1.5 + Math.PI / 12;
    return {};
  });

  // Continuous workbench establishing -> brass optics -> chronograph detail -> wide bench pull-out
  world.cameraDirector.setPath([
    { time: 0, position: [0.52, topY + 0.52, 1.28], lookAt: [-0.02, topY + 0.12, 0.04], focalLengthMm: 42 },
    { time: durationSec * 0.34, position: [-0.14, topY + 0.34, 0.78], lookAt: [-0.26, topY + 0.13, 0.04], focalLengthMm: 50 },
    { time: durationSec * 0.68, position: [0.18, topY + 0.32, 0.68], lookAt: [0.05, topY + 0.09, 0.06], focalLengthMm: 48 },
    { time: durationSec, position: [0.36, topY + 0.42, 0.98], lookAt: [0.04, topY + 0.11, 0.04], focalLengthMm: 45 },
  ]);

  await world.physics.bakeSimulation(durationSec);
  return { world, audio };
}

/**
 * TEST 4: Natural Wildlife & Forest Production
 * Animated GLB Fox (Fox.glb) moving across fBm terrain + real Pine trees, Ferns, and Coast Rocks
 * + GLSL stream shader + 160 m outer horizon skirt + forest HDRI lighting.
 */
export async function createGLBNatureProduction(opts: GLBProductionOptions = {}): Promise<BuiltProduction> {
  const durationSec = opts.durationSec ?? 6;
  const fps = opts.fps ?? 30;
  const baseUrl = opts.assetBaseUrl ?? '/assets/shared';
  const loader = new GLBAssetLoader(opts.dracoDecoderPath);

  const style = createStyleBible('documentary-realism', {
    title: opts.projectName ?? 'Test 4 — Wildlife & Old-Growth Pine Forest',
    aspectRatio: opts.aspectRatio ?? '16:9',
  });
  style.renderingConfig.maxBloom = 0.05;
  style.renderingConfig.exposure = 0.86;

  const world = new WorldEngine({
    projectName: opts.projectName ?? 'glb-test4-nature',
    durationSec,
    fps,
    masterSeed: 'glb-nature-seed',
    style,
    hdriPreset: 'daylight-outdoor',
    hdriUrl: `${baseUrl}/hdri/forest_slope_2k.hdr`,
  });
  await fetchManifestAndRegister(world, baseUrl);

  const audio = new AudioSyncEngine();
  audio.importZackdLinesJson(
    [{ text: 'Morning sunlight filters between ancient pines as a wild fox crosses the creek bank.', start: 0.4, end: durationSec - 0.5 }],
    'red_fox'
  );
  audio.pushToTimeline(world.timeline);

  // Set procedural primitive foliage/rock counts to 0 so ALL visible flora/fauna use real GLBs!
  // terrainReliefM: 0.28 + waterLevelM: -0.05 keeps central woodland clearing dry & clearly shows fox paws
  const forestZone = EnvironmentDesigner.createBlueprint({
    id: 'pine_valley',
    name: 'Old-Growth Mountain Clearing',
    category: 'forest',
    origin: [0, 0, 0],
    sizeM: [26, 12, 26],
    terrainReliefM: 0.28,
    waterLevelM: -0.05,
    foliageCount: 0,
    rockCount: 0,
  });
  const builtZone = world.addEnvironmentZone(forestZone);
  const hAt = (x: number, z: number) => builtZone.heightAt(x, z);

  const [foxGlb, pineGlb, fernGlb, rockGlb] = await Promise.all([
    loader.load(`${baseUrl}/nature/Fox.glb`, { targetHeightM: 0.72, groundToZero: true, centerXZ: true, assetId: 'red_fox' }),
    loader.load(`${baseUrl}/nature/pine_tree_01.glb`, { targetHeightM: 4.8, groundToZero: true, centerXZ: true, assetId: 'pine_tree_01' }),
    loader.load(`${baseUrl}/nature/fern_02.glb`, { targetHeightM: 0.52, groundToZero: true, centerXZ: true, assetId: 'fern_02' }),
    // coast_rocks_02 is a wide coastal shelf (49m raw); scale by maxDim 2.6m & place strictly around outer clearing edge
    loader.load(`${baseUrl}/nature/coast_rocks_02.glb`, { targetMaxDimM: 2.6, groundToZero: true, centerXZ: true, assetId: 'coast_rocks_02' }),
  ]);

  // Animated Fox walking briskly across elevated forest moss clearing
  const foxBp = createCharacterBlueprint({
    id: 'red_fox',
    name: 'Red Fox',
    category: 'animal-wildlife',
    visualStyle: 'documentary-realism',
    heightMeters: 0.72,
  });
  const fox = world.addCharacter(foxBp, foxGlb.scene, {
    clips: foxGlb.animations,
    normalizeHeight: true,
  });

  const walkStart: [number, number] = [-1.8, 1.9];
  const walkEnd: [number, number] = [1.5, -1.2];
  const foxHeading = Math.atan2(walkEnd[0] - walkStart[0], walkEnd[1] - walkStart[1]);

  world.animationDirector.bindCharacter(fox, (t) => {
    const activeDur = durationSec * 0.78;
    const walking = t < activeDur;
    const u = smoothstep(0.05, activeDur, t);
    const px = lerp(walkStart[0], walkEnd[0], u);
    const pz = lerp(walkStart[1], walkEnd[1], u);
    const groundY = Math.max(0.02, hAt(px, pz));
    return {
      position: [px, groundY, pz],
      yaw: foxHeading,
      clipName: walking ? 'walk' : 'survey',
      clipSpeed: 1.05,
      groundY,
    };
  });

  // Place verified GLB pine trees framing clearing (sink trunk base -1.1m so needle boughs frame eye level)
  const treeCoords: Array<[number, number, number, number]> = [
    [-3.6, -3.2, 1.10, 0.2],
    [3.8, -2.9, 1.05, 1.8],
    [-4.2, 2.2, 0.95, 2.5],
    [4.2, 2.0, 1.15, 4.1],
    [-2.2, -5.0, 1.08, 1.1],
    [2.4, -4.8, 1.00, 3.6],
    [-5.8, -0.4, 1.20, 0.9],
    [5.8, -0.6, 1.15, 2.9],
  ];
  treeCoords.forEach(([tx, tz, sc, rot], idx) => {
    const clone = SkeletonUtils.clone(pineGlb.scene) as THREE.Group;
    clone.scale.setScalar(sc);
    const ty = hAt(tx, tz) - 1.1;
    const tree = world.addObject(
      createObjectBlueprint({
        id: `pine_${idx}`,
        name: `Conifer Pine ${idx + 1}`,
        category: 'natural',
        subcategory: 'tree',
        dimensionsM: [2.4 * sc, 4.8 * sc, 2.4 * sc],
        initialTransform: { position: [tx, ty, tz], rotationEuler: [0, rot, 0], scale: [1, 1, 1] },
      }),
      clone,
      { fitMode: 'none' }
    );
    InteractionEngine.placeOnSurface(tree, ty);
  });

  // Abundant forest ferns & weathered boulders flush along clearing perimeter
  const fernCoords: Array<[number, number, number, number]> = [
    [-2.6, 0.4, 1.2, 0.4], [-1.7, -1.6, 1.35, 1.7], [2.1, 0.6, 1.15, 2.6],
    [2.4, -2.1, 1.4, 0.9], [-3.1, -2.0, 1.25, 3.1], [3.2, 1.6, 1.3, 4.4],
    [-0.9, -3.1, 1.2, 1.2], [1.1, -3.3, 1.35, 5.1], [2.9, -0.4, 1.1, 2.1],
    [-2.8, 1.8, 1.25, 3.8], [-1.2, 2.8, 1.15, 0.9], [1.5, 2.4, 1.25, 2.2],
    [-2.2, -3.4, 1.3, 1.4], [0.2, -3.8, 1.4, 4.7],
  ];
  fernCoords.forEach(([fx, fz, sc, rot], idx) => {
    const clone = SkeletonUtils.clone(fernGlb.scene) as THREE.Group;
    clone.scale.setScalar(sc);
    const fy = hAt(fx, fz) - 0.01;
    const fern = world.addObject(
      createObjectBlueprint({
        id: `fern_${idx}`,
        name: `Forest Fern ${idx + 1}`,
        category: 'natural',
        subcategory: 'flower',
        dimensionsM: [0.8 * sc, 0.85 * sc, 0.8 * sc],
        initialTransform: { position: [fx, fy, fz], rotationEuler: [0, rot, 0], scale: [1, 1, 1] },
      }),
      clone,
      { fitMode: 'none' }
    );
    InteractionEngine.placeOnSurface(fern, fy);
  });

  const rockCoords: Array<[number, number, number, number]> = [
    [-3.8, -4.4, 1.1, 0.3], [3.9, -4.0, 1.15, 1.9], [-4.6, 0.8, 1.0, 2.7],
    [4.4, 0.9, 1.05, 4.2], [0.2, -5.8, 1.25, 0.8],
  ];
  rockCoords.forEach(([rx, rz, sc, rot], idx) => {
    const clone = SkeletonUtils.clone(rockGlb.scene) as THREE.Group;
    clone.scale.setScalar(sc);
    const ry = hAt(rx, rz) - 0.02;
    const rock = world.addObject(
      createObjectBlueprint({
        id: `boulder_${idx}`,
        name: `Weathered Granite Shelf ${idx + 1}`,
        category: 'natural',
        subcategory: 'rock',
        dimensionsM: [2.6 * sc, 0.45 * sc, 2.6 * sc],
        initialTransform: { position: [rx, ry, rz], rotationEuler: [0, rot, 0], scale: [1, 1, 1] },
      }),
      clone,
      { fitMode: 'none' }
    );
    InteractionEngine.placeOnSurface(rock, ry);
  });

  // Elevated wildlife camera gliding cleanly alongside trotting Fox with clear sightline of paws
  world.cameraDirector.setPath([
    { time: 0, position: [0.25, 1.25, 4.15], lookAt: [-1.2, 0.38, 1.3], focalLengthMm: 40 },
    { time: durationSec * 0.45, position: [0.65, 1.15, 2.45], lookAt: [-0.25, 0.36, 0.4], focalLengthMm: 44 },
    { time: durationSec * 0.82, position: [1.15, 1.05, 1.15], lookAt: [1.35, 0.38, -1.0], focalLengthMm: 48 },
    { time: durationSec, position: [0.55, 1.18, 1.55], lookAt: [1.45, 0.38, -1.15], focalLengthMm: 46 },
  ]);

  await world.physics.bakeSimulation(durationSec);
  return { world, audio };
}

/**
 * TEST 5: Cinematic Architectural Interior Production
 * Enclosed sunlit studio interior furnished strictly with real GLB furniture/props
 * grounded onto exact Box3 surface heights (desk, chair, lamp, books, plant, mug, bookshelf, human).
 */
export async function createGLBInteriorProduction(opts: GLBProductionOptions = {}): Promise<BuiltProduction> {
  const durationSec = opts.durationSec ?? 6;
  const fps = opts.fps ?? 30;
  const baseUrl = opts.assetBaseUrl ?? '/assets/shared';
  const loader = new GLBAssetLoader(opts.dracoDecoderPath);

  const style = createStyleBible('hyperrealistic-cinematic', {
    title: opts.projectName ?? 'Test 5 — Sunlit Architectural Study',
    aspectRatio: opts.aspectRatio ?? '16:9',
  });
  style.renderingConfig.maxBloom = 0.05;
  style.renderingConfig.exposure = 0.86;

  const world = new WorldEngine({
    projectName: opts.projectName ?? 'glb-test5-interior',
    durationSec,
    fps,
    masterSeed: 'glb-interior-seed',
    style,
    hdriPreset: 'golden-hour',
    hdriUrl: `${baseUrl}/hdri/studio_small_09_2k.hdr`,
  });
  await fetchManifestAndRegister(world, baseUrl);

  const audio = new AudioSyncEngine();
  audio.importZackdLinesJson(
    [{ text: 'Warm afternoon daylight meets brass desk illumination across aged oak and woven linen.', start: 0.4, end: durationSec - 0.5 }],
    'study_host'
  );
  audio.pushToTimeline(world.timeline);

  // Enclosed interior [-3.8..+3.8] so camera paths inside [-3.0..+3.0] never hit walls
  const roomZone = EnvironmentDesigner.createBlueprint({
    id: 'architect_study',
    name: 'Sunlit Architect Study',
    category: 'home',
    origin: [0, 0, 0],
    sizeM: [7.6, 3.8, 7.6],
    openPortals: [],
    includeWindow: true,
  });
  world.addEnvironmentZone(roomZone);

  const [
    tableGlb,
    chairGlb,
    deskLampGlb,
    shelfGlb,
    booksGlb,
    plantGlb,
    mugGlb,
    barnLampGlb,
    michelleGlb,
  ] = await Promise.all([
    loader.load(`${baseUrl}/interior/WoodenTable_01.glb`, { targetHeightM: 0.76, groundToZero: true, centerXZ: true, assetId: 'table' }),
    loader.load(`${baseUrl}/interior/SheenChair.glb`, { targetHeightM: 0.84, groundToZero: true, centerXZ: true, assetId: 'chair' }),
    loader.load(`${baseUrl}/interior/desk_lamp_arm_01.glb`, { targetHeightM: 0.48, groundToZero: true, centerXZ: true, assetId: 'desk_lamp' }),
    loader.load(`${baseUrl}/interior/wooden_bookshelf_worn.glb`, { targetHeightM: 1.92, groundToZero: true, centerXZ: true, assetId: 'bookshelf' }),
    loader.load(`${baseUrl}/interior/book_encyclopedia_set_01.glb`, { targetHeightM: 0.25, groundToZero: true, centerXZ: true, assetId: 'books' }),
    loader.load(`${baseUrl}/interior/potted_plant_01.glb`, { targetHeightM: 0.86, groundToZero: true, centerXZ: true, assetId: 'plant' }),
    loader.load(`${baseUrl}/interior/coffeeMug.glb`, { targetHeightM: 0.11, groundToZero: true, centerXZ: true, assetId: 'coffee_mug' }),
    loader.load(`${baseUrl}/interior/AnisotropyBarnLamp.glb`, { targetHeightM: 0.36, groundToZero: true, centerXZ: true, assetId: 'barn_lamp' }),
    loader.load(`${baseUrl}/models/Michelle.glb`, { assetId: 'michelle' }),
  ]);

  // Subtle woven area rug anchored flush on hardwood floor under desk zone
  const rugMat = world.matEngine.create({ category: 'fabric', color: '#8C7A68', secondaryColor: '#695848', roughness: 0.92, repeat: [3, 2], seed: 'study-rug' });
  const rugGroup = new THREE.Group();
  const rugMesh = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.012, 1.9), rugMat);
  rugMesh.position.y = 0.006;
  rugMesh.receiveShadow = true;
  rugGroup.add(rugMesh);
  const rugInst = world.addObject(
    createObjectBlueprint({
      id: 'woven_rug',
      name: 'Textured Wool Rug',
      category: 'everyday',
      subcategory: 'household',
      dimensionsM: [2.6, 0.012, 1.9],
      initialTransform: { position: [0.05, 0, -0.25], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    }),
    rugGroup,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(rugInst, 0);
  const rugTopY = getBoxBounds(rugInst.group).max.y;

  // Desk seated flush on rug
  const tableInst = world.addObject(
    createObjectBlueprint({
      id: 'oak_desk',
      name: 'Solid Oak Writing Desk',
      category: 'everyday',
      subcategory: 'furniture',
      dimensionsM: [1.6, 0.76, 0.85],
      initialTransform: { position: [0, rugTopY, -0.35], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    }),
    tableGlb.scene,
    { fitMode: 'height', centerXZ: true }
  );
  InteractionEngine.placeOnSurface(tableInst, rugTopY);
  const tableBox = getBoxBounds(tableInst.group);
  const tableTopY = tableBox.max.y;

  // Chair tucked comfortably alongside desk
  const chairInst = world.addObject(
    createObjectBlueprint({
      id: 'velvet_chair',
      name: 'Upholstered Linen Chair',
      category: 'everyday',
      subcategory: 'furniture',
      dimensionsM: [0.65, 0.84, 0.65],
      initialTransform: { position: [0.36, rugTopY, 0.34], rotationEuler: [0, -2.55, 0], scale: [1, 1, 1] },
    }),
    chairGlb.scene,
    { fitMode: 'height', centerXZ: true }
  );
  InteractionEngine.placeOnSurface(chairInst, rugTopY);

  // Desktop props grounded precisely on computed tableTopY (zero float / interpenetration)
  const lampInst = world.addObject(
    createObjectBlueprint({
      id: 'articulated_lamp',
      name: 'Articulated Brass Desk Lamp',
      category: 'everyday',
      subcategory: 'electronics',
      dimensionsM: [0.32, 0.48, 0.32],
      initialTransform: { position: [-0.46, tableTopY, -0.45], rotationEuler: [0, 0.65, 0], scale: [1, 1, 1] },
    }),
    deskLampGlb.scene,
    { fitMode: 'height', centerXZ: true }
  );
  InteractionEngine.placeOnSurface(lampInst, tableTopY);
  world.lighting.addPracticalLight('#FFC57A', 1.1, [-0.32, tableTopY + 0.42, -0.24], 5.0);
  world.lighting.addPracticalLight('#BFE2FF', 1.4, [-2.4, 2.1, -0.6], 7.0); // Window daylight bounce

  const booksInst = world.addObject(
    createObjectBlueprint({
      id: 'encyclopedia_stack',
      name: 'Leather Bound Reference Volumes',
      category: 'everyday',
      subcategory: 'household',
      dimensionsM: [0.35, 0.25, 0.25],
      initialTransform: { position: [-0.04, tableTopY, -0.46], rotationEuler: [0, 0.14, 0], scale: [1, 1, 1] },
    }),
    booksGlb.scene,
    { fitMode: 'height', centerXZ: true }
  );
  InteractionEngine.placeOnSurface(booksInst, tableTopY);

  const mugInst = world.addObject(
    createObjectBlueprint({
      id: 'ceramic_mug',
      name: 'Glazed Coffee Mug',
      category: 'everyday',
      subcategory: 'container',
      dimensionsM: [0.09, 0.11, 0.09],
      initialTransform: { position: [0.28, tableTopY, -0.22], rotationEuler: [0, -0.4, 0], scale: [1, 1, 1] },
    }),
    mugGlb.scene,
    { fitMode: 'height', centerXZ: true }
  );
  InteractionEngine.placeOnSurface(mugInst, tableTopY);

  // Room architectural furniture: bookshelf against back wall, plant by window, pendant lamp overhead
  const shelfInst = world.addObject(
    createObjectBlueprint({
      id: 'oak_bookshelf',
      name: 'Worn Hardwood Library Shelf',
      category: 'everyday',
      subcategory: 'furniture',
      dimensionsM: [1.3, 1.92, 0.42],
      initialTransform: { position: [-1.1, 0, -2.55], rotationEuler: [0, 0.12, 0], scale: [1, 1, 1] },
    }),
    shelfGlb.scene,
    { fitMode: 'height', centerXZ: true }
  );
  InteractionEngine.placeOnSurface(shelfInst, 0);

  const plantInst = world.addObject(
    createObjectBlueprint({
      id: 'study_plant',
      name: 'Botanical Potted Ficus',
      category: 'natural',
      subcategory: 'flower',
      dimensionsM: [0.55, 0.86, 0.55],
      initialTransform: { position: [-2.05, 0, -1.65], rotationEuler: [0, 0.4, 0], scale: [1, 1, 1] },
    }),
    plantGlb.scene,
    { fitMode: 'height', centerXZ: true }
  );
  InteractionEngine.placeOnSurface(plantInst, 0);

  const pendantInst = world.addObject(
    createObjectBlueprint({
      id: 'overhead_barn_lamp',
      name: 'Pendant Studio Luminaire',
      category: 'mechanical',
      subcategory: 'electronics',
      dimensionsM: [0.38, 0.36, 0.38],
      initialTransform: { position: [0.0, 2.35, -0.35], rotationEuler: [0, 0.3, 0], scale: [1, 1, 1] },
    }),
    barnLampGlb.scene,
    { fitMode: 'height', centerXZ: true }
  );
  InteractionEngine.placeOnSurface(pendantInst, 2.35);

  // Resident host standing naturally next to window & desk
  // Resident host standing naturally next to window & desk with muted warm charcoal/linen palette
  michelleGlb.scene.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
      o.material.color.multiply(new THREE.Color('#6F7682'));
      o.material.roughness = Math.max(o.material.roughness, 0.65);
    }
  });
  // Place host completely clear outside desk bounding box (-X side) with gentle calm posture
  const hostX = Math.min(-1.45, tableBox.min.x - 0.55);
  const host = world.addCharacter(
    createCharacterBlueprint({
      id: 'study_host',
      name: 'Claire',
      category: 'realistic-human',
      visualStyle: 'hyperrealistic-cinematic',
      heightMeters: 1.66,
    }),
    michelleGlb.scene,
    { clips: michelleGlb.animations, normalizeHeight: true }
  );
  world.animationDirector.bindCharacter(host, (t) => ({
    position: [hostX, 0, 0.25],
    yaw: 0.78 + Math.sin(t * 0.45) * 0.05,
    clipName: 'idle',
    clipSpeed: 0.15,
    groundY: 0,
  }));

  // Continuous architectural dolly & arc wholly inside [-2.8..+2.8] room enclosure
  world.cameraDirector.setPath([
    { time: 0, position: [1.65, 1.52, 2.25], lookAt: [-0.35, 1.02, -0.45], focalLengthMm: 36 },
    { time: durationSec * 0.45, position: [0.85, 1.34, 1.38], lookAt: [-0.15, 0.92, -0.38], focalLengthMm: 42 },
    { time: durationSec * 0.78, position: [0.18, 1.18, 0.62], lookAt: [-0.12, tableTopY + 0.16, -0.34], focalLengthMm: 48 },
    { time: durationSec, position: [1.18, 1.38, 1.68], lookAt: [-0.42, 1.05, -0.35], focalLengthMm: 40 },
  ]);

  await world.physics.bakeSimulation(durationSec);
  return { world, audio };
}

/**
 * Multi-Angle Hero Asset Inspection Builder
 * Rotates an isolated hero GLB 360 deg on a calibrated turntable pedestal under HDRI light
 * so QA scripts can verify silhouette, proportions, materials, and UVs from front/side/rear.
 */
export async function createHeroAssetTurnaround(opts: {
  relPath: string;
  assetId: string;
  targetHeightM?: number;
  rotateYRad?: number;
  isCharacter?: boolean;
  assetBaseUrl?: string;
  dracoDecoderPath?: string;
}): Promise<BuiltProduction> {
  const durationSec = 4;
  const fps = 30;
  const baseUrl = opts.assetBaseUrl ?? '/assets/shared';
  const loader = new GLBAssetLoader(opts.dracoDecoderPath);

  const style = createStyleBible('photorealistic', {
    title: `Asset Turnaround — ${opts.assetId}`,
    aspectRatio: '16:9',
  });
  style.renderingConfig.maxBloom = 0.1;

  const world = new WorldEngine({
    projectName: `asset-preview-${opts.assetId}`,
    durationSec,
    fps,
    masterSeed: `preview-${opts.assetId}`,
    style,
    hdriPreset: 'studio-softbox',
    hdriUrl: `${baseUrl}/hdri/studio_small_09_2k.hdr`,
  });
  await fetchManifestAndRegister(world, baseUrl);

  const zone = EnvironmentDesigner.createBlueprint({
    id: 'turntable_bay',
    name: 'Calibration Inspection Stage',
    category: 'home',
    origin: [0, 0, 0],
    sizeM: [9, 4.5, 9],
    openPortals: [],
    includeWindow: true,
  });
  world.addEnvironmentZone(zone);

  const glb = await loader.load(`${baseUrl}/${opts.relPath}`, {
    targetHeightM: opts.targetHeightM ?? (opts.isCharacter ? 1.7 : 0.75),
    groundToZero: true,
    centerXZ: true,
    rotateYRad: opts.rotateYRad,
    assetId: opts.assetId,
  });

  if (opts.assetId === 'lee_perry_smith') {
    const texLoader = new THREE.TextureLoader();
    const [col, norm] = await Promise.all([
      texLoader.loadAsync(`${baseUrl}/models/Map-COL.jpg`),
      texLoader.loadAsync(`${baseUrl}/models/Infinite-Level_02_Tangent_SmoothUV.jpg`),
    ]);
    col.colorSpace = THREE.SRGBColorSpace;
    norm.colorSpace = THREE.NoColorSpace;
    const mat = new THREE.MeshPhysicalMaterial({ map: col, normalMap: norm, roughness: 0.55, metalness: 0 });
    glb.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) o.material = mat;
    });
  }

  let centerY = 0.4;
  let dist = opts.isCharacter ? (opts.targetHeightM ?? 1.7) * 1.7 : 1.5;
  if (opts.isCharacter) {
    const ch = world.addCharacter(
      createCharacterBlueprint({
        id: `preview_${opts.assetId}`,
        name: opts.assetId,
        category: opts.assetId.includes('fox') ? 'animal-wildlife' : 'realistic-human',
        heightMeters: opts.targetHeightM ?? 1.7,
      }),
      glb.scene,
      { clips: glb.animations, normalizeHeight: true }
    );
    world.animationDirector.bindCharacter(ch, (t) => ({
      position: [0, 0, 0],
      yaw: (t / durationSec) * Math.PI * 1.5,
      clipName: glb.animations[0]?.name.toLowerCase(),
      groundY: 0,
    }));
    const b = getBoxBounds(ch.group);
    const sz = b.getSize(new THREE.Vector3());
    centerY = (b.min.y + b.max.y) * 0.5;
    dist = Math.max(1.5, Math.max(sz.x, sz.y, sz.z) * 1.95);
  } else {
    const preBounds = getBoxBounds(glb.scene);
    const preSize = preBounds.getSize(new THREE.Vector3());
    const usePedestal = Math.max(preSize.x, preSize.z) <= 0.85;
    let baseSurfaceY = 0;

    if (usePedestal) {
      const pedMat = world.matEngine.create({ category: 'stone', color: '#282C33', roughness: 0.65, seed: 'turntable' });
      const pedGroup = new THREE.Group();
      const pedMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.6, 32), pedMat);
      pedMesh.position.y = 0.3;
      pedMesh.receiveShadow = true;
      pedGroup.add(pedMesh);
      const ped = world.addObject(
        createObjectBlueprint({
          id: 'inspection_pedestal',
          name: 'Turntable Pedestal',
          category: 'environmental',
          subcategory: 'household',
          dimensionsM: [0.9, 0.6, 0.9],
        }),
        pedGroup
      );
      InteractionEngine.placeOnSurface(ped, 0);
      baseSurfaceY = getBoxBounds(ped.group).max.y;
    }

    const ob = world.addObject(
      createObjectBlueprint({
        id: `preview_${opts.assetId}`,
        name: opts.assetId,
        category: 'mechanical',
        subcategory: opts.relPath.includes('heart') ? 'organ' : 'machine',
        dimensionsM: [0.6, opts.targetHeightM ?? 0.6, 0.6],
        initialTransform: { position: [0, baseSurfaceY, 0], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      }),
      glb.scene,
      { fitMode: 'height', centerXZ: true }
    );
    InteractionEngine.placeOnSurface(ob, baseSurfaceY);
    world.animationDirector.bindObjectAnimation(ob, (t) => {
      ob.group.rotation.y = (t / durationSec) * Math.PI * 1.6;
      return {};
    });
    const b = getBoxBounds(ob.group);
    const sz = b.getSize(new THREE.Vector3());
    centerY = (b.min.y + b.max.y) * 0.5;
    dist = Math.max(1.5, Math.max(sz.x, sz.y, sz.z) * 1.95);
  }

  world.cameraDirector.setPath([
    { time: 0, position: [0, centerY + 0.15, dist], lookAt: [0, centerY, 0], focalLengthMm: 45 },
    { time: durationSec, position: [0, centerY + 0.22, dist], lookAt: [0, centerY, 0], focalLengthMm: 45 },
  ]);

  return { world, audio: new AudioSyncEngine() };
}
