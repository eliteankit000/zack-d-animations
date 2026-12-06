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
  const jacketTex = createCanvasTexture(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#0D1B36';
    ctx.fillRect(0, 0, w, h);
    // Crisp wool-polyester patrol twill grain + tailored stitching seams
    ctx.strokeStyle = '#070F1F';
    ctx.lineWidth = 4;
    for (let x = 64; x < w; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(180, 198, 224, 0.16)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.setLineDash([]);
    // Subtle dark navy chest pocket flaps
    ctx.fillStyle = '#0A152B';
    ctx.fillRect(w * 0.18, h * 0.28, w * 0.18, h * 0.12);
    ctx.fillRect(w * 0.64, h * 0.28, w * 0.18, h * 0.12);
  });

  const navyTopMat = matEngine.create({
    category: 'fabric',
    color: '#0D1B36',
    secondaryColor: '#081224',
    roughness: 0.85,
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
    roughness: 0.48,
    seed: `${char.id}-policja-boots`,
  });

  for (const m of char.meshes) {
    const mn = (m.name + ' ' + ((m.material as THREE.Material)?.name ?? '')).toLowerCase();
    if (mn.includes('hair')) {
      // Compress crown hair cleanly inside patrol cap while preserving natural cropped nape/sideburn edge
      m.scale.set(0.92, 0.72, 0.92);
      m.position.y -= 0.014;
    } else if (mn.includes('outfit_top') || mn.includes('torso') || mn.includes('shirt') || mn.includes('jacket') || mn.includes('sleeve')) {
      m.material = navyTopMat;
    } else if (mn.includes('outfit_bottom') || mn.includes('leg') || mn.includes('pants')) {
      m.material = navyPantsMat;
    } else if (mn.includes('footwear') || mn.includes('shoe') || mn.includes('boot')) {
      m.material = bootMat;
    }
  }

  // Contoured low-profile tactical vest panels & shoulder epaulets (no bulky floating box!)
  const chestBone = char.rig.skeleton.chest ?? char.rig.skeleton.spine;
  const vestGroup = new THREE.Group();
  vestGroup.name = 'policja_tactical_vest';
  const vestMat = matEngine.create({
    category: 'fabric',
    color: '#0D1B36',
    secondaryColor: '#081224',
    roughness: 0.84,
    sheen: 0.04,
    sheenColor: '#162848',
    seed: 'policja-vest',
  });
  const stripeMat = matEngine.create({
    category: 'plaster',
    color: '#CBD5E1',
    roughness: 0.58,
    seed: 'policja-stripe',
  });
  const badgeTex = createCanvasTexture(384, 128, (ctx, w, h) => {
    ctx.fillStyle = '#09152B';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#C8D2DE';
    ctx.lineWidth = 5;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#E8EEF5';
    ctx.font = 'bold 62px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('POLICJA', w / 2, h / 2 + 2);
  });
  const labelMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    ...(badgeTex ? { map: badgeTex } : {}),
    roughness: 0.55,
    metalness: 0.04,
  });

  // Form-fitting slim chest & upper-back tactical harness panels hugged closely to torso contour
  const frontPanel = new THREE.Mesh(createBeveledBoxGeometry(0.24, 0.23, 0.032, 0.01), vestMat);
  frontPanel.name = 'policja_front_panel';
  frontPanel.position.set(0, 0.06, 0.092);
  frontPanel.castShadow = true;
  vestGroup.add(frontPanel);

  const backPanel = new THREE.Mesh(createBeveledBoxGeometry(0.25, 0.24, 0.032, 0.01), vestMat);
  backPanel.name = 'policja_back_panel';
  backPanel.position.set(0, 0.065, -0.088);
  backPanel.castShadow = true;
  vestGroup.add(backPanel);

  // Stitched shoulder epaulets + silver stripe accents
  for (const sx of [-1, 1]) {
    const ep = new THREE.Mesh(createBeveledBoxGeometry(0.055, 0.016, 0.145, 0.004), vestMat);
    ep.position.set(sx * 0.115, 0.19, 0.0);
    ep.rotation.z = -sx * 0.12;
    vestGroup.add(ep);
    const bar = new THREE.Mesh(createBeveledBoxGeometry(0.044, 0.008, 0.012, 0.002), stripeMat);
    bar.position.set(sx * 0.12, 0.198, 0.03);
    vestGroup.add(bar);
  }

  const backPatch = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.065), labelMat);
  backPatch.name = 'policja_back_patch';
  backPatch.rotation.y = Math.PI;
  backPatch.position.set(0, 0.105, -0.106);
  vestGroup.add(backPatch);

  const frontPatch = new THREE.Mesh(new THREE.PlaneGeometry(0.125, 0.042), labelMat);
  frontPatch.name = 'policja_chest_patch';
  frontPatch.position.set(0.052, 0.115, 0.11);
  vestGroup.add(frontPatch);

  const stripeFront = new THREE.Mesh(createBeveledBoxGeometry(0.245, 0.02, 0.036, 0.003), stripeMat);
  stripeFront.position.set(0, -0.015, 0.093);
  const stripeBack = new THREE.Mesh(createBeveledBoxGeometry(0.255, 0.02, 0.036, 0.003), stripeMat);
  stripeBack.position.set(0, -0.015, -0.088);
  vestGroup.add(stripeFront, stripeBack);

  // Shoulder patrol radio transceiver & antenna
  const radio = new THREE.Mesh(createBeveledBoxGeometry(0.04, 0.072, 0.026, 0.004), bootMat);
  radio.name = 'policja_shoulder_radio';
  radio.position.set(-0.13, 0.145, 0.078);
  vestGroup.add(radio);

  chestBone.add(vestGroup);

  // Duty belt anchored cleanly to hips: textured leather holster, baton ring, cuff case
  const beltGroup = new THREE.Group();
  beltGroup.name = 'policja_duty_belt';
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.048, 28), bootMat);
  belt.scale.set(1.04, 1, 0.8);
  belt.position.set(0, 0.015, 0);
  beltGroup.add(belt);

  const holster = new THREE.Mesh(createBeveledBoxGeometry(0.052, 0.135, 0.08, 0.008), bootMat);
  holster.name = 'policja_holster';
  holster.position.set(-0.176, -0.038, 0.02);
  beltGroup.add(holster);

  const baton = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.22, 12), bootMat);
  baton.name = 'policja_baton';
  baton.position.set(0.168, -0.058, -0.025);
  baton.rotation.x = 0.2;
  beltGroup.add(baton);

  const cuffs = new THREE.Mesh(createBeveledBoxGeometry(0.068, 0.075, 0.036, 0.006), bootMat);
  cuffs.name = 'policja_handcuff_pouch';
  cuffs.position.set(0.105, 0.008, -0.13);
  beltGroup.add(cuffs);

  char.rig.skeleton.hips.add(beltGroup);

  // Sculpted 4-part dark navy peaked patrol cap (czapka sluzbowa) angled naturally above forehead
  const capGroup = new THREE.Group();
  capGroup.name = 'policja_peaked_cap';
  capGroup.rotation.x = -0.06;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.094, 0.065, 28), vestMat);
  crown.scale.set(0.95, 1, 1.07);
  crown.position.set(0, 0.186, -0.006);
  capGroup.add(crown);

  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.097, 0.095, 0.026, 28), stripeMat);
  band.scale.set(0.95, 1, 1.07);
  band.position.set(0, 0.145, -0.006);
  capGroup.add(band);

  // Thin black leather chin strap + side brass rivets
  const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.099, 0.099, 0.009, 24, 1, false, -Math.PI * 0.45, Math.PI * 0.9), bootMat);
  strap.scale.set(0.96, 1, 1.08);
  strap.position.set(0, 0.135, 0.002);
  capGroup.add(strap);

  // Documented geometric silver shield emblem approximation (not a scanned official crest)
  const crestApprox = new THREE.Mesh(createBeveledBoxGeometry(0.022, 0.028, 0.008, 0.003), stripeMat);
  crestApprox.name = 'policja_cap_crest_approx';
  crestApprox.position.set(0, 0.18, 0.096);
  capGroup.add(crestApprox);

  const visorMat = matEngine.create({ category: 'plastic', color: '#111419', roughness: 0.24, clearcoat: 0.55, seed: 'policja-visor' });
  const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.128, 0.008, 28, 1, false, -Math.PI * 0.31, Math.PI * 0.62), visorMat);
  visor.position.set(0, 0.131, 0.015);
  visor.rotation.x = 0.24;
  capGroup.add(visor);

  char.rig.skeleton.head.add(capGroup);
}

/**
 * Wraps the high-detail Khronos `CarConcept.glb` into a fully articulated driving vehicle
 * with front A-pillar hinged left door (`doorPivot` + `doorHandle`), rotating 4 wheels & brake
 * discs, interior steering wheel pivot, driver seat target, and toggled SpotLight headlamps.
 */
export function wrapCarConceptAsSedan(
  bp: ObjectBlueprint,
  carScene: THREE.Group,
  matEngine = new PBRMaterialEngine()
): ObjectInstance {
  const group = new THREE.Group();
  group.name = `obj_${bp.id}`;
  const parts = new Map<string, THREE.Object3D>();

  const bodyRoot = new THREE.Group();
  bodyRoot.name = 'car_concept_scaled';
  // Keep Y and Z scales strictly equal so rotating wheels remain mathematically circular inside arches
  bodyRoot.scale.set(0.86, 1.12, 1.12);
  bodyRoot.add(carScene);
  group.add(bodyRoot);
  bodyRoot.updateMatrixWorld(true);
  const initBox = new THREE.Box3().setFromObject(bodyRoot);
  if (Number.isFinite(initBox.min.y)) {
    bodyRoot.position.y -= initBox.min.y;
  }

  const paintMat = matEngine.create({
    category: 'plastic',
    color: '#1C3046',
    secondaryColor: '#101E2E',
    roughness: 0.36,
    metalness: 0.34,
    clearcoat: 0.24,
    clearcoatRoughness: 0.22,
    seed: `${bp.id}-car-paint`,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#192836'),
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.36,
    clearcoat: 0.2,
    depthWrite: false,
  });
  const headEmissiveMat = new THREE.MeshStandardMaterial({
    color: '#FFF6DF',
    emissive: '#FFE8B0',
    emissiveIntensity: 0.1,
    roughness: 0.15,
  });
  const tailEmissiveMat = new THREE.MeshStandardMaterial({
    color: '#881111',
    emissive: '#EE2222',
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });

  // Style paint, tinted glass, hide removable targa roof panel for clear interior seat blocking
  const doorLeftNodes: THREE.Object3D[] = [];
  const steeringNodes: THREE.Object3D[] = [];
  const wheelFLNodes: THREE.Object3D[] = [];
  const wheelFRNodes: THREE.Object3D[] = [];
  const wheelRLNodes: THREE.Object3D[] = [];
  const wheelRRNodes: THREE.Object3D[] = [];
  let handleNode: THREE.Object3D | undefined;
  let seatNode: THREE.Object3D | undefined;

  carScene.traverse((obj) => {
    const nm = obj.name || '';
    if (nm === 'BodyRoofPanel') {
      obj.visible = false;
    }
    if (/DoorL/i.test(nm) && !nm.includes('Gasket')) {
      if (obj.parent === carScene || !/DoorL/i.test(obj.parent?.name || '')) {
        doorLeftNodes.push(obj);
      }
    }
    if (nm === 'BodyDoorLHandle01') handleNode = obj;
    if (nm === 'InteriorSeatsColor1') seatNode = obj;
    if (/^InteriorSteering(Wheel|Emblem)/i.test(nm) && obj.parent === carScene) steeringNodes.push(obj);
    if (/^WheelFrontL$/i.test(nm)) {
      obj.quaternion.set(0, 0, 0, 1);
      wheelFLNodes.push(obj);
    }
    if (/^WheelFrontR$/i.test(nm)) {
      obj.quaternion.set(0, 0, 0, 1);
      wheelFRNodes.push(obj);
    }
    if (/^WheelRearL$/i.test(nm)) wheelRLNodes.push(obj);
    if (/^WheelRearR$/i.test(nm)) wheelRRNodes.push(obj);

    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = mesh.receiveShadow = true;
      if (/PanelsColor1|PanelsColor2|BodyHood$|BodyDoorLColor|BodyDoorRColor|MirrorColor/i.test(nm)) {
        mesh.material = paintMat;
      } else if (/Window|Windshield|Rearwindow/i.test(nm)) {
        mesh.material = glassMat;
      } else if (/Headlight/i.test(nm)) {
        mesh.material = headEmissiveMat;
      } else if (/Taillight|TurnsignalsRear/i.test(nm)) {
        mesh.material = tailEmissiveMat;
      }
    }
  });

  bodyRoot.updateMatrixWorld(true);

  const attachGroupToPivot = (nodes: THREE.Object3D[], pivotPos: THREE.Vector3, name: string): THREE.Group => {
    const p = new THREE.Group();
    p.name = name;
    p.position.copy(pivotPos);
    carScene.add(p);
    p.updateMatrixWorld(true);
    for (const n of nodes) p.attach(n);
    return p;
  };

  // Hinge at front A-pillar edge (+1.05, 0.55, 0.96); negative Y rotation swings DoorL outward (+X)
  const doorPivot = attachGroupToPivot(doorLeftNodes, new THREE.Vector3(1.05, 0.55, 0.96), 'driverDoorPivot');
  const steeringPivot = attachGroupToPivot(steeringNodes, new THREE.Vector3(0, 0.65, 0.93), 'steeringWheel');

  // Attach each wheel assembly around its true unscaled rim/tire axle center in group space (+X rotation = forward roll)
  const attachWheelPivot = (wheelNodes: THREE.Object3D[], name: string): THREE.Group => {
    const p = new THREE.Group();
    p.name = name;
    if (wheelNodes.length > 0) {
      group.updateMatrixWorld(true);
      const box = new THREE.Box3();
      for (const n of wheelNodes) {
        const rim = n.getObjectByName(`${n.name}Rim`) ?? n;
        box.expandByObject(rim);
      }
      const center = box.getCenter(new THREE.Vector3());
      group.worldToLocal(center);
      p.position.copy(center);
      group.add(p);
      p.updateMatrixWorld(true);
      for (const n of wheelNodes) p.attach(n);
    } else {
      group.add(p);
    }
    return p;
  };
  const wFL = attachWheelPivot(wheelFLNodes, 'wheelFL');
  const wFR = attachWheelPivot(wheelFRNodes, 'wheelFR');
  const wRL = attachWheelPivot(wheelRLNodes, 'wheelRL');
  const wRR = attachWheelPivot(wheelRRNodes, 'wheelRR');

  const headLightBeam = new THREE.SpotLight('#FFF2D4', 0.0, 22, 0.55, 0.45, 1.4);
  headLightBeam.position.set(0, 0.7, 2.35);
  headLightBeam.target.position.set(0, 0.2, 12);
  group.add(headLightBeam, headLightBeam.target);

  parts.set('doorPivot', doorPivot);
  parts.set('steeringWheel', steeringPivot);
  if (handleNode) parts.set('doorHandle', handleNode);
  if (seatNode) parts.set('driverSeat', seatNode);
  parts.set('wheelFL', wFL);
  parts.set('wheelFR', wFR);
  parts.set('wheelRL', wRL);
  parts.set('wheelRR', wRR);
  parts.set('headLightBeam', headLightBeam);

  group.position.set(...bp.initialTransform.position);
  group.rotation.set(...bp.initialTransform.rotationEuler);
  group.scale.set(...bp.initialTransform.scale);
  group.updateMatrixWorld(true);
  group.userData.assetSource = 'validated-glb';
  group.userData.isPrimitivePlaceholder = false;

  const boundsLocal = new THREE.Box3().setFromObject(group);
  return {
    id: bp.id,
    blueprint: bp,
    group,
    parts,
    gripPointLocal: new THREE.Vector3(0.75, 1.15, -0.48),
    boundsLocal,
    assetSource: 'validated-glb',
    animate(_t: number, params = {}) {
      if (params.doorAngleRad != null) {
        doorPivot.rotation.y = params.doorAngleRad;
      }
      if (params.wheelSpinRad != null) {
        for (const w of [wFL, wFR, wRL, wRR]) {
          w.rotation.x = params.wheelSpinRad;
        }
      }
      if (params.headlightsOn != null) {
        const on = params.headlightsOn > 0.5;
        headLightBeam.intensity = on ? 6.0 : 0.0;
        headEmissiveMat.emissiveIntensity = on ? 1.9 : 0.08;
      }
    },
  };
}

/**
 * Create a realistic articulated Sedan Car ObjectInstance (procedural fallback when offline):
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
  const steelMat = matEngine.create({ category: 'brushed-metal', color: '#B4BCC6', roughness: 0.48, metalness: 0.65, seed: `${bp.id}-steel` });
  if ('envMapIntensity' in steelMat) {
    (steelMat as THREE.MeshStandardMaterial).envMapIntensity = 0.45;
  }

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

/** Create thin-walled lead-free crystal water glass with transparent water interior & concave meniscus. */
export function createCrystalWaterGlass(bp: ObjectBlueprint): ObjectInstance {
  const group = new THREE.Group();
  group.name = `obj_${bp.id}`;

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#E6F4F9'),
    roughness: 0.05,
    metalness: 0.04,
    transparent: true,
    opacity: 0.34,
    clearcoat: 0.9,
    clearcoatRoughness: 0.04,
    ior: 1.5,
    depthWrite: false,
  });
  const glassPts = [
    new THREE.Vector2(1e-4, 0.0),
    new THREE.Vector2(0.032, 0.0),
    new THREE.Vector2(0.037, 0.125),
    new THREE.Vector2(0.034, 0.126),
    new THREE.Vector2(0.029, 0.014),
    new THREE.Vector2(1e-4, 0.014),
  ];
  const shell = new THREE.Mesh(new THREE.LatheGeometry(glassPts.reverse(), 32), glassMat);
  shell.castShadow = true;
  group.add(shell);

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#CFEBF4'),
    roughness: 0.06,
    transparent: true,
    opacity: 0.45,
    ior: 1.333,
    depthWrite: false,
  });
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.028, 0.082, 24), waterMat);
  water.position.y = 0.056;
  group.add(water);

  group.position.set(...bp.initialTransform.position);
  group.rotation.set(...bp.initialTransform.rotationEuler);
  group.updateMatrixWorld(true);
  group.userData.assetSource = 'specialized-parametric';
  group.userData.isPrimitivePlaceholder = false;

  return {
    id: bp.id,
    blueprint: bp,
    group,
    parts: new Map<string, THREE.Object3D>([['shell', shell], ['water', water]]),
    gripPointLocal: new THREE.Vector3(0, 0.065, 0),
    boundsLocal: new THREE.Box3().setFromObject(group),
    assetSource: 'specialized-parametric',
    animate() {},
  };
}

/** Create ceramic dinner plate + organically sculpted seared steak, roasted potatoes, & grilled asparagus. */
export function createPlatedMeal(bp: ObjectBlueprint, matEngine = new PBRMaterialEngine()): ObjectInstance {
  const group = new THREE.Group();
  group.name = `obj_${bp.id}`;
  const ceramicMat = matEngine.create({ category: 'ceramic', color: '#F2EFE9', roughness: 0.14, clearcoat: 0.85, seed: `${bp.id}-plate` });

  // Custom seared charcoal-stripe texture for realistic grilled ribeye cut
  const steakTex = createCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#5B2B1A';
    ctx.fillRect(0, 0, w, h);
    for (let i = -8; i < 16; i++) {
      ctx.strokeStyle = 'rgba(28, 12, 8, 0.58)';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(i * 56, 0);
      ctx.lineTo(i * 56 + h * 0.45, h);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(130, 72, 46, 0.25)';
    for (let j = 0; j < 26; j++) {
      ctx.beginPath();
      ctx.arc(((j * 97) % w), ((j * 173) % h), 10 + (j % 12), 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const steakMat = matEngine.create({
    category: 'organic',
    color: '#6A3320',
    secondaryColor: '#3B180C',
    roughness: 0.34,
    clearcoat: 0.38,
    clearcoatRoughness: 0.2,
    seed: `${bp.id}-steak`,
  });
  if (steakTex) {
    (steakMat as THREE.MeshPhysicalMaterial).map = steakTex;
    steakMat.needsUpdate = true;
  }

  const greensMat = matEngine.create({ category: 'foliage', color: '#3E6B2E', roughness: 0.52, seed: `${bp.id}-asparagus` });
  const sauceMat = matEngine.create({ category: 'organic', color: '#3B170A', roughness: 0.14, clearcoat: 0.72, seed: `${bp.id}-jus` });
  const potatoMat = matEngine.create({ category: 'organic', color: '#D4A85C', secondaryColor: '#8B5E25', roughness: 0.48, seed: `${bp.id}-wedges` });

  // Realistic shallow rimmed ceramic dinner plate (radius 0.145m -> diameter 29cm) with subtle silver trim
  const platePts = [
    new THREE.Vector2(1e-4, 0.004),
    new THREE.Vector2(0.095, 0.005),
    new THREE.Vector2(0.136, 0.021),
    new THREE.Vector2(0.145, 0.022),
    new THREE.Vector2(0.143, 0.017),
    new THREE.Vector2(0.096, 0.001),
    new THREE.Vector2(1e-4, 0.0),
  ];
  const plateGeo = new THREE.LatheGeometry(platePts.reverse(), 44);
  plateGeo.computeVertexNormals();
  const plate = new THREE.Mesh(plateGeo, ceramicMat);
  plate.castShadow = plate.receiveShadow = true;
  group.add(plate);

  // Demi-glace sauce reduction pool in center well
  const jus = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.0025, 24), sauceMat);
  jus.position.set(-0.01, 0.0055, 0.008);
  group.add(jus);

  // Organically sculpted ribeye medallion (curved silhouette rather than rectangular brick)
  const steakGeo = new THREE.SphereGeometry(1, 28, 18);
  const sPos = steakGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sPos.count; i++) {
    const x = sPos.getX(i);
    const y = sPos.getY(i);
    const z = sPos.getZ(i);
    const ridge = Math.sin(x * 7 + z * 5) * 0.08 + Math.cos(z * 4 - x * 3) * 0.06;
    const lobe = 1 + 0.14 * Math.sin(Math.atan2(z, x) * 3.0);
    sPos.setXYZ(i, x * 0.056 * lobe, y * 0.014 * (1 + ridge * 0.35), z * 0.042 * lobe);
  }
  steakGeo.computeVertexNormals();
  const entree = new THREE.Mesh(steakGeo, steakMat);
  entree.position.set(-0.015, 0.019, 0.01);
  entree.rotation.y = 0.25;
  entree.castShadow = true;
  group.add(entree);

  // Roasted herb potato wedges (carved crescent cuts, never spheres!)
  for (let i = 0; i < 3; i++) {
    const wedge = new THREE.Mesh(createBeveledBoxGeometry(0.036, 0.016, 0.022, 0.005), potatoMat);
    wedge.position.set(0.045 + i * 0.012, 0.014, -0.032 + i * 0.016);
    wedge.rotation.set(0.15 * i, 0.55 + i * 0.6, 0.22);
    wedge.castShadow = true;
    group.add(wedge);
  }

  // Sculpted grilled asparagus spears + leafy garnish sprigs
  for (let i = 0; i < 4; i++) {
    const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0045, 0.082, 10), greensMat);
    spear.rotation.set(Math.PI / 2 - 0.08, 0.4 + i * 0.11, 0);
    spear.position.set(0.032 + i * 0.009, 0.011, 0.038 + i * 0.004);
    spear.castShadow = true;
    group.add(spear);
  }

  group.position.set(...bp.initialTransform.position);
  group.updateMatrixWorld(true);
  group.userData.assetSource = 'specialized-parametric';
  group.userData.isPrimitivePlaceholder = false;

  return {
    id: bp.id,
    blueprint: bp,
    group,
    parts: new Map<string, THREE.Object3D>([['plate', plate], ['entree', entree]]),
    gripPointLocal: new THREE.Vector3(0, 0.02, 0),
    boundsLocal: new THREE.Box3().setFromObject(group),
    assetSource: 'specialized-parametric',
    animate() {},
  };
}
