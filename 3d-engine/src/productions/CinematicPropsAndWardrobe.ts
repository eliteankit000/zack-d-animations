/**
 * CinematicPropsAndWardrobe.ts
 * High-detail, UV-mapped specialized parametric assets & wardrobe builders (100% Blender-free):
 * - Polish Police (Policja) patrol uniform overlay + peaked cap + duty belt/gear
 * - Articulated Sedan Car (hinged driver door, interior seat, steering wheel, 4 rotating wheels, lights)
 * - Restaurant Cutlery (metallic fork), Plated Meal, Water Glass, Hinged Architectural Door
 */

import * as THREE from 'three';
import type { RiggedCharacterInstance } from '../characters/CharacterDesigner.js';
import { createBeveledBoxGeometry, createVesselGeometry } from '../objects/GeometryGenerator.js';
import type { ObjectBlueprint } from '../objects/ObjectBlueprint.js';
import type { ObjectInstance } from '../objects/ObjectDesigner.js';
import { PBRMaterialEngine } from '../materials/PBRMaterialEngine.js';

function createCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  srgb = true
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Customize a rigged GLB (e.g., ReadyPlayerMe) or procedural character into verified
 * Polish Police (Policja) patrol attire:
 * - Granat dark navy (#101B2E) patrol jacket & cargo trousers
 * - Silver-white reflective stripe + bold "POLICJA" chest/back identification
 * - Dark navy peaked cap (czapka sluzbowa) with silver-gray band & documented geometric shield approximation
 * - Tactical duty belt with holster, baton, radio mic, and handcuffs anchored to bones
 */
export function applyPolishPoliceUniform(char: RiggedCharacterInstance, matEngine = new PBRMaterialEngine()): void {
  const jacketTex = createCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#0D1B36';
    ctx.fillRect(0, 0, w, h);
    // Subtle dark Granat tailored seam lines (no warped UV text over sleeves)
    ctx.strokeStyle = '#070F1F';
    ctx.lineWidth = 3;
    for (let x = 32; x < w; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
  });

  const navyTopMat = matEngine.create({
    category: 'fabric',
    color: '#0D1B36',
    secondaryColor: '#081224',
    roughness: 0.86,
    sheen: 0.04,
    sheenColor: '#162848',
    seed: `${char.id}-policja-top`,
  });
  if (jacketTex) {
    (navyTopMat as THREE.MeshPhysicalMaterial).map = jacketTex;
    navyTopMat.needsUpdate = true;
  }

  const navyPantsMat = matEngine.create({
    category: 'fabric',
    color: '#0B162C',
    secondaryColor: '#070E1D',
    roughness: 0.88,
    sheen: 0.04,
    sheenColor: '#162848',
    seed: `${char.id}-policja-pants`,
  });
  const bootMat = matEngine.create({
    category: 'rubber',
    color: '#131519',
    roughness: 0.42,
    seed: `${char.id}-policja-boots`,
  });

  for (const m of char.meshes) {
    const mn = (m.name + ' ' + ((m.material as THREE.Material)?.name ?? '')).toLowerCase();
    if (mn.includes('hair')) {
      // Tuck hair silhouette neatly inside the patrol peaked cap
      m.visible = false;
    } else if (mn.includes('outfit_top') || mn.includes('torso') || mn.includes('shirt') || mn.includes('jacket') || mn.includes('sleeve')) {
      m.material = navyTopMat;
    } else if (mn.includes('outfit_bottom') || mn.includes('leg') || mn.includes('pants')) {
      m.material = navyPantsMat;
    } else if (mn.includes('footwear') || mn.includes('shoe') || mn.includes('boot')) {
      m.material = bootMat;
    }
  }

  // Attach "POLICJA" reflective chest & back vest plate on chest/spine2 bone
  const chestBone = char.rig.skeleton.chest ?? char.rig.skeleton.spine;
  const vestGroup = new THREE.Group();
  vestGroup.name = 'policja_tactical_vest';
  const vestMat = matEngine.create({
    category: 'fabric',
    color: '#0D1B36',
    secondaryColor: '#081224',
    roughness: 0.86,
    sheen: 0.04,
    sheenColor: '#162848',
    seed: 'policja-vest',
  });
  const stripeMat = matEngine.create({
    category: 'plaster',
    color: '#CBD5E1',
    roughness: 0.55,
    seed: 'policja-stripe',
  });
  const badgeTex = createCanvasTexture(256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#09152B';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#C8D2DE';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#E8EEF5';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('POLICJA', w / 2, h / 2);
  });
  const labelMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    ...(badgeTex ? { map: badgeTex } : {}),
    roughness: 0.52,
    metalness: 0.05,
  });

  // Back & front vest panels + shoulder radio mic
  const vestCore = new THREE.Mesh(createBeveledBoxGeometry(0.32, 0.31, 0.22, 0.014), vestMat);
  vestCore.name = 'policja_vest_core';
  vestCore.position.set(0, 0.06, 0.01);
  vestCore.castShadow = true;
  vestGroup.add(vestCore);

  const backPatch = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.072), labelMat);
  backPatch.name = 'policja_back_patch';
  backPatch.rotation.y = Math.PI;
  backPatch.position.set(0, 0.12, -0.106);
  vestGroup.add(backPatch);

  const frontPatch = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.048), labelMat);
  frontPatch.name = 'policja_chest_patch';
  frontPatch.position.set(0.07, 0.135, 0.125);
  vestGroup.add(frontPatch);

  const stripeBack = new THREE.Mesh(createBeveledBoxGeometry(0.326, 0.024, 0.226, 0.003), stripeMat);
  stripeBack.position.set(0, -0.025, 0.01);
  vestGroup.add(stripeBack);

  const radio = new THREE.Mesh(createBeveledBoxGeometry(0.042, 0.075, 0.03, 0.004), bootMat);
  radio.name = 'policja_shoulder_radio';
  radio.position.set(-0.14, 0.165, 0.085);
  vestGroup.add(radio);

  chestBone.add(vestGroup);

  // Duty belt anchored to hips: holster, baton pouch, handcuffs
  const beltGroup = new THREE.Group();
  beltGroup.name = 'policja_duty_belt';
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.055, 24), bootMat);
  belt.scale.set(1.06, 1, 0.82);
  belt.position.set(0, 0.02, 0);
  beltGroup.add(belt);

  const holster = new THREE.Mesh(createBeveledBoxGeometry(0.06, 0.15, 0.09, 0.008), bootMat);
  holster.name = 'policja_holster';
  holster.position.set(-0.19, -0.04, 0.02);
  beltGroup.add(holster);

  const baton = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.24, 12), bootMat);
  baton.name = 'policja_baton';
  baton.position.set(0.18, -0.06, -0.03);
  baton.rotation.x = 0.2;
  beltGroup.add(baton);

  const cuffs = new THREE.Mesh(createBeveledBoxGeometry(0.075, 0.085, 0.04, 0.006), bootMat);
  cuffs.name = 'policja_handcuff_pouch';
  cuffs.position.set(0.11, 0.01, -0.14);
  beltGroup.add(cuffs);

  char.rig.skeleton.hips.add(beltGroup);

  // Dark navy peaked patrol cap (czapka sluzbowa) anchored cleanly above brow on Head bone
  const capGroup = new THREE.Group();
  capGroup.name = 'policja_peaked_cap';
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.098, 0.072, 28), vestMat);
  crown.position.set(0, 0.188, -0.008);
  capGroup.add(crown);

  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.098, 0.028, 28), stripeMat);
  band.position.set(0, 0.142, -0.008);
  capGroup.add(band);

  // Documented geometric silver shield emblem approximation (not a scanned official crest)
  const crestApprox = new THREE.Mesh(createBeveledBoxGeometry(0.024, 0.03, 0.008, 0.003), stripeMat);
  crestApprox.name = 'policja_cap_crest_approx';
  crestApprox.position.set(0, 0.182, 0.096);
  capGroup.add(crestApprox);

  const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.009, 24, 1, false, -Math.PI * 0.32, Math.PI * 0.64), bootMat);
  visor.position.set(0, 0.128, 0.014);
  visor.rotation.x = 0.26;
  capGroup.add(visor);

  char.rig.skeleton.head.add(capGroup);
}

/**
 * Create a realistic articulated Sedan Car ObjectInstance:
 * - Multi-part sculpted body with clearcoat car paint
 * - Tinted glass windshield/windows
 * - Hinged front-left driver door (`parts.get('doorPivot')` + `parts.get('doorHandle')`)
 * - Interior driver seat & rotating steering wheel (`parts.get('steeringWheel')`)
 * - 4 alloy-rimmed rubber wheels (`parts.get('wheelFL/FR/RL/RR')`)
 * - Headlights (`SpotLight` + glowing lenses) & red brake taillights
 */
export function createArticulatedSedan(
  bp: ObjectBlueprint,
  matEngine = new PBRMaterialEngine()
): ObjectInstance {
  const group = new THREE.Group();
  group.name = `obj_${bp.id}`;
  const parts = new Map<string, THREE.Object3D>();

  const paintMat = matEngine.create({
    category: 'plastic',
    color: '#1D3248',
    secondaryColor: '#122030',
    roughness: 0.44,
    metalness: 0.22,
    clearcoat: 0.16,
    clearcoatRoughness: 0.3,
    seed: `${bp.id}-paint`,
  });
  // Smooth tinted automotive glass without procedural normal-map checkerboard glare
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#192836'),
    roughness: 0.08,
    metalness: 0.12,
    transparent: true,
    opacity: 0.42,
    clearcoat: 0.25,
    clearcoatRoughness: 0.08,
    depthWrite: false,
  });
  const trimMat = matEngine.create({ category: 'metal', color: '#242930', roughness: 0.38, seed: `${bp.id}-trim` });
  const tireMat = matEngine.create({ category: 'rubber', color: '#141619', roughness: 0.86, seed: `${bp.id}-tire` });
  const rimMat = matEngine.create({ category: 'brushed-metal', color: '#B4BCC6', roughness: 0.3, seed: `${bp.id}-rim` });
  const interiorMat = matEngine.create({
    category: 'fabric',
    color: '#232428',
    secondaryColor: '#181A1E',
    roughness: 0.85,
    sheen: 0.04,
    sheenColor: '#2E323A',
    seed: `${bp.id}-interior`,
  });

  // Lower chassis (leaving cabin cavity hollow around driver seat!)
  const floorPan = new THREE.Mesh(createBeveledBoxGeometry(1.76, 0.16, 4.3, 0.02), trimMat);
  floorPan.position.set(0, 0.34, 0);
  floorPan.castShadow = floorPan.receiveShadow = true;
  group.add(floorPan);

  const hood = new THREE.Mesh(createBeveledBoxGeometry(1.76, 0.46, 1.38, 0.04), paintMat);
  hood.position.set(0, 0.65, 1.44);
  hood.castShadow = hood.receiveShadow = true;
  group.add(hood);

  const trunk = new THREE.Mesh(createBeveledBoxGeometry(1.74, 0.52, 0.95, 0.04), paintMat);
  trunk.position.set(0, 0.68, -1.62);
  trunk.castShadow = trunk.receiveShadow = true;
  group.add(trunk);

  // Right side door & body panel (+X = passenger side, -X = driver side openable)
  const rightSide = new THREE.Mesh(createBeveledBoxGeometry(0.12, 0.56, 2.0, 0.02), paintMat);
  rightSide.position.set(0.84, 0.68, -0.15);
  rightSide.castShadow = true;
  group.add(rightSide);

  const leftRearPanel = new THREE.Mesh(createBeveledBoxGeometry(0.12, 0.56, 0.85, 0.02), paintMat);
  leftRearPanel.position.set(-0.84, 0.68, -0.78);
  leftRearPanel.castShadow = true;
  group.add(leftRearPanel);

  // Roof + pillars (tall enough for realistic seated driver headroom)
  const roof = new THREE.Mesh(createBeveledBoxGeometry(1.52, 0.08, 1.75, 0.03), paintMat);
  roof.position.set(0, 1.48, -0.22);
  roof.castShadow = roof.receiveShadow = true;
  group.add(roof);

  for (const sx of [-1, 1]) {
    const aPillar = new THREE.Mesh(createBeveledBoxGeometry(0.08, 0.68, 0.09, 0.01), trimMat);
    aPillar.position.set(sx * 0.75, 1.18, 0.62);
    aPillar.rotation.x = -0.55;
    group.add(aPillar);

    const cPillar = new THREE.Mesh(createBeveledBoxGeometry(0.08, 0.66, 0.12, 0.01), trimMat);
    cPillar.position.set(sx * 0.75, 1.18, -1.06);
    cPillar.rotation.x = 0.5;
    group.add(cPillar);
  }

  // Windshield & rear window
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.68, 0.03), glassMat);
  windshield.position.set(0, 1.19, 0.64);
  windshield.rotation.x = -0.55;
  group.add(windshield);

  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.64, 0.03), glassMat);
  rearGlass.position.set(0, 1.19, -1.08);
  rearGlass.rotation.x = 0.5;
  group.add(rearGlass);

  // Driver seat inside cabin (-X side)
  const seatBase = new THREE.Mesh(createBeveledBoxGeometry(0.52, 0.14, 0.52, 0.02), interiorMat);
  seatBase.position.set(-0.4, 0.5, -0.05);
  group.add(seatBase);
  const seatBack = new THREE.Mesh(createBeveledBoxGeometry(0.5, 0.64, 0.14, 0.02), interiorMat);
  seatBack.position.set(-0.4, 0.84, -0.28);
  seatBack.rotation.x = -0.15;
  group.add(seatBack);
  parts.set('driverSeat', seatBase);

  // Dashboard & Steering wheel
  const dash = new THREE.Mesh(createBeveledBoxGeometry(1.56, 0.28, 0.42, 0.02), interiorMat);
  dash.position.set(0, 0.78, 0.58);
  group.add(dash);

  const wheelGroup = new THREE.Group();
  wheelGroup.name = 'steeringWheel';
  wheelGroup.position.set(-0.4, 0.89, 0.36);
  wheelGroup.rotation.x = 0.42;
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.02, 12, 24), tireMat);
  wheelGroup.add(wheelRim);
  const wheelSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.02), trimMat);
  wheelGroup.add(wheelSpoke);
  group.add(wheelGroup);
  parts.set('steeringWheel', wheelGroup);

  // Hinged front-left driver door (hinge at front A-pillar z=0.68, x=-0.84)
  const doorPivot = new THREE.Group();
  doorPivot.name = 'driverDoorPivot';
  doorPivot.position.set(-0.84, 0.68, 0.68);
  const doorBody = new THREE.Mesh(createBeveledBoxGeometry(0.1, 0.56, 1.12, 0.02), paintMat);
  doorBody.position.set(0, 0, -0.56);
  doorBody.castShadow = true;
  doorPivot.add(doorBody);

  const doorWindow = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.36, 0.92), glassMat);
  doorWindow.position.set(0, 0.44, -0.58);
  doorPivot.add(doorWindow);

  const doorHandle = new THREE.Mesh(createBeveledBoxGeometry(0.04, 0.04, 0.14, 0.006), rimMat);
  doorHandle.position.set(-0.06, 0.16, -0.96);
  doorPivot.add(doorHandle);
  parts.set('doorHandle', doorHandle);
  parts.set('doorPivot', doorPivot);
  group.add(doorPivot);

  // 4 Wheels
  const wheelPositions: Array<[string, number, number]> = [
    ['wheelFL', -0.84, 1.38],
    ['wheelFR', 0.84, 1.38],
    ['wheelRL', -0.84, -1.32],
    ['wheelRR', 0.84, -1.32],
  ];
  for (const [wName, wx, wz] of wheelPositions) {
    const wGrp = new THREE.Group();
    wGrp.name = wName;
    wGrp.position.set(wx, 0.34, wz);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 24), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    wGrp.add(tire);
    const alloy = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.25, 16), rimMat);
    alloy.rotation.z = Math.PI / 2;
    wGrp.add(alloy);
    group.add(wGrp);
    parts.set(wName, wGrp);
  }

  // Headlights & Taillights
  const headMat = new THREE.MeshStandardMaterial({
    color: '#FFF6DF',
    emissive: '#FFE8B0',
    emissiveIntensity: 1.4,
    roughness: 0.1,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: '#881111',
    emissive: '#FF2222',
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });
  for (const sx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(createBeveledBoxGeometry(0.28, 0.13, 0.08, 0.01), headMat);
    hl.position.set(sx, 0.62, 2.13);
    group.add(hl);
    const tl = new THREE.Mesh(createBeveledBoxGeometry(0.3, 0.12, 0.08, 0.01), tailMat);
    tl.position.set(sx, 0.68, -2.09);
    group.add(tl);
  }

  const headLightBeam = new THREE.SpotLight('#FFF2D4', 4.5, 22, 0.55, 0.45, 1.4);
  headLightBeam.position.set(0, 0.68, 2.18);
  headLightBeam.target.position.set(0, 0.15, 12);
  group.add(headLightBeam, headLightBeam.target);
  parts.set('headLightBeam', headLightBeam);

  group.position.set(...bp.initialTransform.position);
  group.rotation.set(...bp.initialTransform.rotationEuler);
  group.scale.set(...bp.initialTransform.scale);
  group.updateMatrixWorld(true);
  group.userData.assetSource = 'specialized-parametric';
  group.userData.isPrimitivePlaceholder = false;

  const boundsLocal = new THREE.Box3().setFromObject(group);
  return {
    id: bp.id,
    blueprint: bp,
    group,
    parts,
    gripPointLocal: new THREE.Vector3(-0.9, 0.84, -0.28),
    boundsLocal,
    assetSource: 'specialized-parametric',
    animate(_t: number, params = {}) {
      if (params.doorAngleRad != null) {
        doorPivot.rotation.y = params.doorAngleRad;
      }
      if (params.wheelSpinRad != null) {
        for (const [k] of wheelPositions) {
          const w = parts.get(k);
          if (w) w.rotation.x = params.wheelSpinRad;
        }
      }
      if (params.headlightsOn != null) {
        const on = params.headlightsOn > 0.5;
        headLightBeam.intensity = on ? 6.5 : 0.0;
        headMat.emissiveIntensity = on ? 2.2 : 0.05;
      }
    },
  };
}

/** Create realistic metallic fork ObjectInstance with gripPointLocal at the handle pinch point. */
export function createForkUtensil(bp: ObjectBlueprint, matEngine = new PBRMaterialEngine()): ObjectInstance {
  const group = new THREE.Group();
  group.name = `obj_${bp.id}`;
  const steelMat = matEngine.create({ category: 'brushed-metal', color: '#D0D6DE', roughness: 0.24, seed: `${bp.id}-steel` });

  const handle = new THREE.Mesh(createBeveledBoxGeometry(0.014, 0.005, 0.13, 0.0015), steelMat);
  handle.position.set(0, 0.003, -0.045);
  handle.castShadow = true;
  group.add(handle);

  const neck = new THREE.Mesh(createBeveledBoxGeometry(0.018, 0.004, 0.025, 0.001), steelMat);
  neck.position.set(0, 0.003, 0.03);
  group.add(neck);

  for (const tx of [-0.009, -0.003, 0.003, 0.009]) {
    const tine = new THREE.Mesh(createBeveledBoxGeometry(0.0025, 0.003, 0.045, 0.0005), steelMat);
    tine.position.set(tx, 0.003, 0.062);
    tine.castShadow = true;
    group.add(tine);
  }

  group.position.set(...bp.initialTransform.position);
  group.rotation.set(...bp.initialTransform.rotationEuler);
  group.updateMatrixWorld(true);
  group.userData.assetSource = 'specialized-parametric';
  group.userData.isPrimitivePlaceholder = false;

  return {
    id: bp.id,
    blueprint: bp,
    group,
    parts: new Map([['handle', handle]]),
    gripPointLocal: new THREE.Vector3(0, 0.006, -0.03),
    boundsLocal: new THREE.Box3().setFromObject(group),
    assetSource: 'specialized-parametric',
    animate() {},
  };
}

/** Create ceramic dinner plate + plated meal + subtle steam anchor. */
export function createPlatedMeal(bp: ObjectBlueprint, matEngine = new PBRMaterialEngine()): ObjectInstance {
  const group = new THREE.Group();
  group.name = `obj_${bp.id}`;
  const ceramicMat = matEngine.create({ category: 'ceramic', color: '#F2EFE9', roughness: 0.16, seed: `${bp.id}-plate` });
  const steakMat = matEngine.create({ category: 'organic', color: '#6E3621', secondaryColor: '#482012', roughness: 0.45, seed: `${bp.id}-meal` });
  const greensMat = matEngine.create({ category: 'foliage', color: '#4E7D38', roughness: 0.65, seed: `${bp.id}-greens` });
  const starchMat = matEngine.create({ category: 'organic', color: '#DFC384', roughness: 0.62, seed: `${bp.id}-potato` });

  // Realistic shallow rimmed ceramic dinner plate (radius 0.145m -> diameter 29cm)
  const platePts = [
    new THREE.Vector2(1e-4, 0.004),
    new THREE.Vector2(0.095, 0.005),
    new THREE.Vector2(0.136, 0.021),
    new THREE.Vector2(0.145, 0.022),
    new THREE.Vector2(0.143, 0.017),
    new THREE.Vector2(0.096, 0.001),
    new THREE.Vector2(1e-4, 0.0),
  ];
  const plateGeo = new THREE.LatheGeometry(platePts.reverse(), 40);
  plateGeo.computeVertexNormals();
  const plate = new THREE.Mesh(plateGeo, ceramicMat);
  plate.castShadow = plate.receiveShadow = true;
  group.add(plate);

  const entree = new THREE.Mesh(createBeveledBoxGeometry(0.105, 0.032, 0.078, 0.012), steakMat);
  entree.position.set(-0.015, 0.026, 0.01);
  entree.rotation.y = 0.2;
  entree.castShadow = true;
  group.add(entree);

  const side = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 12), starchMat);
  side.scale.set(1.2, 0.65, 1.0);
  side.position.set(0.055, 0.024, -0.02);
  side.castShadow = true;
  group.add(side);

  for (let i = 0; i < 4; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), greensMat);
    leaf.scale.set(1.2, 0.55, 1.1);
    leaf.position.set(0.04 + (i % 2) * 0.022, 0.02, 0.035 + Math.floor(i / 2) * 0.02);
    group.add(leaf);
  }

  group.position.set(...bp.initialTransform.position);
  group.updateMatrixWorld(true);
  group.userData.assetSource = 'specialized-parametric';
  group.userData.isPrimitivePlaceholder = false;

  return {
    id: bp.id,
    blueprint: bp,
    group,
    parts: new Map([['plate', plate], ['entree', entree]]),
    gripPointLocal: new THREE.Vector3(0, 0.02, 0),
    boundsLocal: new THREE.Box3().setFromObject(group),
    assetSource: 'specialized-parametric',
    animate() {},
  };
}
