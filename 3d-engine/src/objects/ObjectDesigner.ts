/**
 * ObjectDesigner.ts
 * Universal Object Creation Engine building articulated, category-accurate 3D assets
 * from ObjectBlueprints with realistic proportions, bevels, PBR materials, and sub-part pivots.
 */

import * as THREE from 'three';
import { hashString } from '../core/DeterministicRuntime.js';
import { PBRMaterialEngine } from '../materials/PBRMaterialEngine.js';
import {
  createBeveledBoxGeometry,
  createGearGeometry,
  createProceduralTreeGroup,
  createRockGeometry,
  createVesselGeometry,
} from './GeometryGenerator.js';
import type { ObjectBlueprint } from './ObjectBlueprint.js';

export interface ObjectInstance {
  id: string;
  blueprint: ObjectBlueprint;
  group: THREE.Group;
  parts: Map<string, THREE.Object3D>;
  gripPointLocal: THREE.Vector3;
  boundsLocal: THREE.Box3;
  assetSource?: 'validated-glb' | 'specialized-parametric' | 'procedural-primitive-fallback';
  mixer?: THREE.AnimationMixer;
  animate(timeSec: number, params?: Record<string, number>): void;
}

export class ObjectDesigner {
  private readonly matEngine: PBRMaterialEngine;

  constructor(matEngine = new PBRMaterialEngine()) {
    this.matEngine = matEngine;
  }

  /** Wrap a validated GLB/GLTF scene into an ObjectInstance normalized to blueprint dimensions. */
  public wrapGLB(
    bp: ObjectBlueprint,
    glbScene: THREE.Group,
    options: {
      clips?: THREE.AnimationClip[];
      fitMode?: 'height' | 'maxDim' | 'none';
      centerXZ?: boolean;
      overrideMaterial?: THREE.Material;
    } = {}
  ): ObjectInstance {
    const group = new THREE.Group();
    group.name = `obj_${bp.id}`;
    group.add(glbScene);

    const parts = new Map<string, THREE.Object3D>();
    glbScene.traverse((o) => {
      if (o.name) parts.set(o.name, o);
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        if (options.overrideMaterial) {
          o.material = options.overrideMaterial;
        }
      }
    });

    const fit = options.fitMode ?? 'height';
    group.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(glbScene);
    const rawSize = rawBox.getSize(new THREE.Vector3());
    if (fit === 'height' && rawSize.y > 1e-4) {
      glbScene.scale.multiplyScalar(bp.dimensionsM[1] / rawSize.y);
    } else if (fit === 'maxDim') {
      const mRaw = Math.max(rawSize.x, rawSize.y, rawSize.z);
      const mWant = Math.max(...bp.dimensionsM);
      if (mRaw > 1e-4) glbScene.scale.multiplyScalar(mWant / mRaw);
    }

    group.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(glbScene);
    const center = scaledBox.getCenter(new THREE.Vector3());
    if (options.centerXZ !== false) {
      glbScene.position.x -= center.x;
      glbScene.position.z -= center.z;
    }
    if (Number.isFinite(scaledBox.min.y)) {
      glbScene.position.y -= scaledBox.min.y;
    }

    group.position.set(...bp.initialTransform.position);
    group.rotation.set(...bp.initialTransform.rotationEuler);
    group.scale.set(...bp.initialTransform.scale);
    group.updateMatrixWorld(true);

    group.userData.assetSource = 'validated-glb';
    group.userData.isPrimitivePlaceholder = false;

    const clips = options.clips ?? [];
    const mixer = clips.length > 0 ? new THREE.AnimationMixer(glbScene) : undefined;
    const action = mixer && clips[0] ? mixer.clipAction(clips[0]) : undefined;
    if (action) action.play();

    const boundsLocal = new THREE.Box3().setFromObject(group);
    return {
      id: bp.id,
      blueprint: bp,
      group,
      parts,
      gripPointLocal: new THREE.Vector3(0, bp.dimensionsM[1] * 0.5, 0),
      boundsLocal,
      assetSource: 'validated-glb',
      mixer,
      animate(t: number, params = {}) {
        if (mixer && action) {
          const dur = Math.max(0.05, action.getClip().duration);
          const speed = params.speed ?? 1.0;
          mixer.setTime(((t * speed) % dur + dur) % dur);
        }
        if (params.beatHz || params.bpm) {
          const bpm = params.bpm ?? (params.beatHz ?? 1.2) * 60;
          const period = 60 / bpm;
          const ph = ((t % period) + period) % period;
          const systole = Math.exp(-Math.pow((ph - 0.16) / 0.08, 2));
          const diastole = Math.exp(-Math.pow((ph - 0.34) / 0.11, 2)) * 0.45;
          const beat = systole + diastole;
          glbScene.scale.setScalar((1 + 0.055 * beat) * (glbScene.userData.baseScale ?? 1));
          if (!glbScene.userData.baseScale) glbScene.userData.baseScale = glbScene.scale.x / (1 + 0.055 * beat);
        }
        if (params.spinSpeed) {
          glbScene.rotation.y = t * params.spinSpeed;
        }
      },
    };
  }

  public build(bp: ObjectBlueprint): ObjectInstance {
    const group = new THREE.Group();
    group.name = `obj_${bp.id}`;
    const parts = new Map<string, THREE.Object3D>();
    let gripPointLocal = new THREE.Vector3(0, bp.dimensionsM[1] * 0.5, 0);
    let animateFn: (timeSec: number, params?: Record<string, number>) => void = () => {};
    let sourceKind: 'specialized-parametric' | 'procedural-primitive-fallback' = 'specialized-parametric';

    if (bp.geometryType === 'parametric-machine') {
      animateFn = this.buildMechanicalAssembly(bp, group, parts);
    } else if (bp.geometryType === 'parametric-furniture') {
      this.buildFurniture(bp, group, parts);
    } else if (bp.geometryType === 'lathe-vessel') {
      gripPointLocal = this.buildVessel(bp, group, parts);
    } else if (bp.geometryType === 'procedural-tree') {
      this.buildTree(bp, group, parts);
      sourceKind = 'procedural-primitive-fallback';
    } else if (bp.geometryType === 'procedural-rock') {
      this.buildRock(bp, group, parts);
    } else if (bp.geometryType === 'scientific-organ') {
      animateFn = this.buildBiologicalOrgan(bp, group, parts);
      sourceKind = 'procedural-primitive-fallback';
    } else if (bp.geometryType === 'scientific-molecule') {
      animateFn = this.buildMolecule(bp, group, parts);
    } else if (bp.geometryType === 'architectural-module') {
      animateFn = this.buildArchitecturalDoorway(bp, group, parts);
    } else {
      gripPointLocal = this.buildCompositeProp(bp, group, parts);
      sourceKind = 'procedural-primitive-fallback';
    }

    group.position.set(...bp.initialTransform.position);
    group.rotation.set(...bp.initialTransform.rotationEuler);
    group.scale.set(...bp.initialTransform.scale);
    group.updateMatrixWorld(true);
    group.userData.assetSource = sourceKind;
    group.userData.isPrimitivePlaceholder = sourceKind === 'procedural-primitive-fallback';

    const boundsLocal = new THREE.Box3().setFromObject(group);
    return {
      id: bp.id,
      blueprint: bp,
      group,
      parts,
      gripPointLocal,
      boundsLocal,
      assetSource: sourceKind,
      animate: animateFn,
    };
  }

  private buildMechanicalAssembly(
    bp: ObjectBlueprint,
    group: THREE.Group,
    parts: Map<string, THREE.Object3D>
  ): (t: number, params?: Record<string, number>) => void {
    const [W, H, D] = bp.dimensionsM;
    const baseSteel = this.matEngine.create({ category: 'metal', color: '#4F5964', roughness: 0.38, wear: bp.surfaceImperfections.wear, seed: `${bp.id}-frame` });
    const brushedChrome = this.matEngine.create({ category: 'brushed-metal', color: '#BAC2CC', roughness: 0.24, seed: `${bp.id}-chrome` });
    const brassMat = this.matEngine.create({ category: 'metal', color: '#C89948', roughness: 0.28, seed: `${bp.id}-brass` });
    const copperMat = this.matEngine.create({ category: 'metal', color: '#B86A4A', roughness: 0.32, seed: `${bp.id}-copper` });

    // Heavy cast baseplate
    const baseH = H * 0.08;
    const base = new THREE.Mesh(createBeveledBoxGeometry(W, baseH, D, 0.008), baseSteel);
    base.position.set(0, baseH * 0.5, 0);
    base.castShadow = base.receiveShadow = true;
    group.add(base);
    parts.set('base', base);

    // 4 Corner mounting bolts
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(W * 0.028, W * 0.028, baseH * 0.45, 6), brushedChrome);
        bolt.position.set(sx * W * 0.42, baseH + baseH * 0.15, sz * D * 0.4);
        bolt.castShadow = true;
        group.add(bolt);
      }
    }

    // Rear bearing cradles so front brass & steel gear teeth remain 100% unobstructed
    const pedH = H * 0.48;
    for (const sx of [-0.28, 0.28]) {
      const ped = new THREE.Mesh(createBeveledBoxGeometry(W * 0.12, pedH, D * 0.24, 0.006), baseSteel);
      ped.position.set(sx * W, baseH + pedH * 0.5, -D * 0.14);
      ped.castShadow = ped.receiveShadow = true;
      group.add(ped);
    }

    // Drive Gear (18 teeth) & Driven Gear (12 teeth, exact 3:2 meshing ratio)
    const rDrive = W * 0.21;
    const rDriven = (rDrive * 12) / 18;
    const gearY = baseH + pedH * 0.65;
    const driveGear = new THREE.Mesh(createGearGeometry(rDrive, 18, D * 0.14, rDrive * 0.22, 0.003), brassMat);
    driveGear.position.set(-W * 0.14, gearY, D * 0.12);
    driveGear.castShadow = driveGear.receiveShadow = true;
    group.add(driveGear);
    parts.set('driveGear', driveGear);

    const drivenGear = new THREE.Mesh(createGearGeometry(rDriven, 12, D * 0.14, rDriven * 0.26, 0.003), brushedChrome);
    drivenGear.position.set(-W * 0.14 + rDrive + rDriven + 0.006, gearY, D * 0.12);
    drivenGear.rotation.z = Math.PI / 12; // phase align teeth
    drivenGear.castShadow = drivenGear.receiveShadow = true;
    group.add(drivenGear);
    parts.set('drivenGear', drivenGear);

    // Shafts & brass bushings
    for (const [gx, r] of [
      [-W * 0.14, rDrive * 0.21],
      [-W * 0.14 + rDrive + rDriven + 0.006, rDriven * 0.25],
    ] as const) {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r, r, D * 0.72, 20), brushedChrome);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.set(gx, gearY, 0);
      shaft.castShadow = true;
      group.add(shaft);
    }

    // Reciprocating vertical piston cylinder + rod + head
    const cylX = W * 0.28;
    const cylinderHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(W * 0.095, W * 0.095, H * 0.34, 24, 1, true),
      this.matEngine.create({ category: 'glass', color: '#D8F2FF', transmission: 0.85, roughness: 0.05, seed: `${bp.id}-cyl` })
    );
    cylinderHousing.position.set(cylX, baseH + pedH + H * 0.17, 0);
    group.add(cylinderHousing);

    const pistonAssembly = new THREE.Group();
    pistonAssembly.position.set(cylX, baseH + pedH + H * 0.12, 0);
    const pistonHead = new THREE.Mesh(new THREE.CylinderGeometry(W * 0.082, W * 0.082, H * 0.07, 24), copperMat);
    const pistonRod = new THREE.Mesh(new THREE.CylinderGeometry(W * 0.022, W * 0.022, H * 0.26, 16), brushedChrome);
    pistonRod.position.y = -H * 0.14;
    pistonHead.castShadow = pistonRod.castShadow = true;
    pistonAssembly.add(pistonHead, pistonRod);
    group.add(pistonAssembly);
    parts.set('piston', pistonAssembly);

    // Flywheel at back
    const flywheel = new THREE.Mesh(createGearGeometry(rDrive * 1.12, 24, D * 0.09, rDrive * 0.22, 0.003), baseSteel);
    flywheel.position.set(-W * 0.14, gearY, -D * 0.24);
    flywheel.castShadow = true;
    group.add(flywheel);
    parts.set('flywheel', flywheel);

    return (t: number, params = {}) => {
      const rpm = params.rpm ?? 36;
      const omega = (rpm / 60) * Math.PI * 2;
      const angle = t * omega;
      driveGear.rotation.z = angle;
      flywheel.rotation.z = angle;
      drivenGear.rotation.z = Math.PI / 12 - angle * (18 / 12);
      const stroke = H * 0.095;
      pistonAssembly.position.y = baseH + pedH + H * 0.16 + Math.sin(angle) * stroke;
    };
  }

  private buildFurniture(bp: ObjectBlueprint, group: THREE.Group, parts: Map<string, THREE.Object3D>): void {
    const [W, H, D] = bp.dimensionsM;
    const isChair = /chair|stool/i.test(bp.name + ' ' + bp.visualDescription);
    const woodMat = this.matEngine.create({ category: 'wood', color: '#7D5436', secondaryColor: '#563721', seed: `${bp.id}-wood` });
    const metalMat = this.matEngine.create({ category: 'metal', color: '#2B3038', roughness: 0.4, seed: `${bp.id}-metal` });

    if (isChair) {
      const seatH = H * 0.48;
      const seatThick = H * 0.045;
      const seat = new THREE.Mesh(createBeveledBoxGeometry(W, seatThick, D, 0.008), woodMat);
      seat.position.set(0, seatH, 0);
      seat.castShadow = seat.receiveShadow = true;
      group.add(seat);
      parts.set('seat', seat);

      // 4 tapered legs with slight flare
      for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.014, seatH, 14), woodMat);
        leg.position.set(sx * W * 0.41, seatH * 0.5, sz * D * 0.41);
        leg.rotation.z = -sx * 0.045;
        leg.rotation.x = sz * 0.045;
        leg.castShadow = leg.receiveShadow = true;
        group.add(leg);
      }

      // Cross stretchers
      for (const sz of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, W * 0.82, 10), metalMat);
        rail.rotation.z = Math.PI / 2;
        rail.position.set(0, seatH * 0.35, sz * D * 0.4);
        group.add(rail);
      }

      // Backrest uprights + curved lumbar slat
      const backH = H - seatH;
      for (const sx of [-1, 1]) {
        const upright = new THREE.Mesh(createBeveledBoxGeometry(0.032, backH, 0.032, 0.005), woodMat);
        upright.position.set(sx * W * 0.42, seatH + backH * 0.5, -D * 0.43);
        upright.rotation.x = -0.08;
        upright.castShadow = true;
        group.add(upright);
      }
      const backrest = new THREE.Mesh(createBeveledBoxGeometry(W * 0.9, backH * 0.42, 0.028, 0.007), woodMat);
      backrest.position.set(0, seatH + backH * 0.72, -D * 0.45);
      backrest.rotation.x = -0.08;
      backrest.castShadow = backrest.receiveShadow = true;
      group.add(backrest);
      parts.set('backrest', backrest);
    } else {
      // Workbench / Desk / Table
      const topThick = Math.max(0.035, H * 0.055);
      const top = new THREE.Mesh(createBeveledBoxGeometry(W, topThick, D, 0.008), woodMat);
      top.position.set(0, H - topThick * 0.5, 0);
      top.castShadow = top.receiveShadow = true;
      group.add(top);
      parts.set('surface', top);

      for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        const leg = new THREE.Mesh(createBeveledBoxGeometry(0.055, H - topThick, 0.055, 0.004), metalMat);
        leg.position.set(sx * (W * 0.5 - 0.05), (H - topThick) * 0.5, sz * (D * 0.5 - 0.05));
        leg.castShadow = leg.receiveShadow = true;
        group.add(leg);
      }
    }
  }

  private buildVessel(bp: ObjectBlueprint, group: THREE.Group, parts: Map<string, THREE.Object3D>): THREE.Vector3 {
    const [W, H] = bp.dimensionsM;
    const isGlass = /glass|beaker|flask|bottle/i.test(bp.name + ' ' + bp.visualDescription);
    const isAmphora = /amphora|urn|vase|terracotta/i.test(bp.name + ' ' + bp.visualDescription);
    const mat = this.matEngine.create({
      category: isGlass ? 'glass' : isAmphora ? 'clay' : 'ceramic',
      color: isGlass ? '#E6F5FA' : isAmphora ? '#B86240' : '#EFE9DE',
      secondaryColor: isAmphora ? '#8A4226' : undefined,
      roughness: isAmphora ? 0.72 : undefined,
      seed: `${bp.id}-vessel`,
    });
    const vesselGeo = isAmphora
      ? createVesselGeometry(W * 0.5, H, bp.proportions.wallThicknessM ?? 0.006, 0.52)
      : createVesselGeometry(W * 0.5, H, bp.proportions.wallThicknessM ?? 0.0038, isGlass ? 0.68 : 0.96);
    const mesh = new THREE.Mesh(vesselGeo, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    parts.set('body', mesh);
    return new THREE.Vector3(W * 0.5, H * 0.55, 0);
  }

  private buildTree(bp: ObjectBlueprint, group: THREE.Group, parts: Map<string, THREE.Object3D>): void {
    const seed = hashString(bp.id);
    const barkMat = this.matEngine.create({ category: 'wood', color: '#583F2D', secondaryColor: '#3B281B', repeat: [2, 6], seed: `${bp.id}-bark` });
    const foliageMat = this.matEngine.create({ category: 'foliage', color: '#3F6E35', secondaryColor: '#5D8C42', seed: `${bp.id}-foliage` });
    const tree = createProceduralTreeGroup(bp.dimensionsM[1], seed, barkMat, foliageMat);
    group.add(tree);
    parts.set('tree', tree);
  }

  private buildRock(bp: ObjectBlueprint, group: THREE.Group, parts: Map<string, THREE.Object3D>): void {
    const r = Math.max(bp.dimensionsM[0], bp.dimensionsM[1], bp.dimensionsM[2]) * 0.5;
    const mat = this.matEngine.create({ category: 'stone', color: '#6E7275', secondaryColor: '#4E5256', seed: `${bp.id}-stone` });
    const mesh = new THREE.Mesh(createRockGeometry(r, hashString(bp.id), 3), mat);
    mesh.position.y = r * 0.45;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    parts.set('rock', mesh);
  }

  private buildBiologicalOrgan(
    bp: ObjectBlueprint,
    group: THREE.Group,
    parts: Map<string, THREE.Object3D>
  ): (t: number, params?: Record<string, number>) => void {
    const [W, H, D] = bp.dimensionsM;
    const tissueMat = this.matEngine.create({
      category: 'organ-wet',
      color: /heart/i.test(bp.name) ? '#A82230' : /liver/i.test(bp.name) ? '#782B23' : '#E39AA8',
      roughness: 0.26,
      clearcoat: 1.0,
      seed: `${bp.id}-tissue`,
    });
    const vesselMat = this.matEngine.create({
      category: 'organ-wet',
      color: '#C4182C',
      emissive: '#4A0410',
      emissiveIntensity: 0.25,
      seed: `${bp.id}-vessel`,
    });

    const core = new THREE.Group();
    const chamberL = new THREE.Mesh(new THREE.SphereGeometry(W * 0.34, 32, 24), tissueMat);
    chamberL.scale.set(0.9, 1.35, 0.85);
    chamberL.position.set(-W * 0.14, H * 0.48, 0);
    chamberL.rotation.z = 0.22;

    const chamberR = new THREE.Mesh(new THREE.SphereGeometry(W * 0.28, 32, 24), tissueMat);
    chamberR.scale.set(0.95, 1.25, 0.85);
    chamberR.position.set(W * 0.15, H * 0.52, D * 0.04);
    chamberR.rotation.z = -0.25;

    const aortaCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, H * 0.56, 0),
      new THREE.Vector3(-W * 0.05, H * 0.85, 0.01),
      new THREE.Vector3(W * 0.12, H * 0.92, -0.02),
      new THREE.Vector3(W * 0.14, H * 0.65, -0.04),
    ]);
    const aorta = new THREE.Mesh(new THREE.TubeGeometry(aortaCurve, 28, W * 0.085, 14, false), vesselMat);
    chamberL.castShadow = chamberR.castShadow = aorta.castShadow = true;
    core.add(chamberL, chamberR, aorta);
    group.add(core);
    parts.set('organCore', core);

    return (t: number, params = {}) => {
      const bpm = params.bpm ?? 72;
      const period = 60 / bpm;
      const ph = ((t % period) + period) % period;
      const systole = Math.exp(-Math.pow((ph - 0.16) / 0.08, 2));
      const diastole = Math.exp(-Math.pow((ph - 0.34) / 0.11, 2)) * 0.45;
      const beat = systole + diastole;
      const s = 1 + 0.065 * beat;
      core.scale.set(s, 1 - 0.03 * beat, s);
      (tissueMat as THREE.MeshPhysicalMaterial).emissiveIntensity = 0.15 + 0.35 * beat;
    };
  }

  private buildMolecule(
    bp: ObjectBlueprint,
    group: THREE.Group,
    parts: Map<string, THREE.Object3D>
  ): (t: number) => void {
    const [, H] = bp.dimensionsM;
    const atomMatA = this.matEngine.create({ category: 'ceramic', color: '#3B9EFF', emissive: '#104488', emissiveIntensity: 0.25, seed: `${bp.id}-a` });
    const atomMatB = this.matEngine.create({ category: 'ceramic', color: '#FF6B4A', emissive: '#661808', emissiveIntensity: 0.25, seed: `${bp.id}-b` });
    const bondMat = this.matEngine.create({ category: 'metal', color: '#DAE4EC', roughness: 0.25, seed: `${bp.id}-bond` });

    const cluster = new THREE.Group();
    const r = H * 0.12;
    const pts = [
      [0, 0, 0],
      [r * 2.2, r * 0.8, 0],
      [-r * 2.0, r * 1.1, r * 0.6],
      [0, -r * 2.1, r * 0.4],
      [r * 1.4, -r * 1.3, -r * 1.4],
    ];
    const spheres = pts.map((p, idx) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(idx === 0 ? r * 1.25 : r * 0.9, 24, 18), idx % 2 === 0 ? atomMatA : atomMatB);
      m.position.set(p[0], p[1] + H * 0.5, p[2]);
      m.castShadow = true;
      cluster.add(m);
      return m;
    });
    for (let i = 1; i < spheres.length; i++) {
      const a = spheres[0].position;
      const b = spheres[i].position;
      const dir = b.clone().sub(a);
      const bond = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.22, r * 0.22, dir.length(), 12), bondMat);
      bond.position.copy(a).add(b).multiplyScalar(0.5);
      bond.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      cluster.add(bond);
    }
    group.add(cluster);
    parts.set('molecule', cluster);

    return (t: number) => {
      cluster.rotation.y = t * 0.7;
      cluster.rotation.x = Math.sin(t * 0.45) * 0.2;
    };
  }

  private buildArchitecturalDoorway(
    bp: ObjectBlueprint,
    group: THREE.Group,
    parts: Map<string, THREE.Object3D>
  ): (t: number, params?: Record<string, number>) => void {
    const [W, H, D] = bp.dimensionsM;
    const frameMat = this.matEngine.create({ category: 'wood', color: '#4B3626', seed: `${bp.id}-frame` });
    const leafMat = this.matEngine.create({ category: 'wood', color: '#6F4E37', seed: `${bp.id}-door` });
    const brassMat = this.matEngine.create({ category: 'metal', color: '#D4A853', seed: `${bp.id}-handle` });

    const jambW = 0.09;
    const leftJamb = new THREE.Mesh(createBeveledBoxGeometry(jambW, H, D, 0.005), frameMat);
    leftJamb.position.set(-W * 0.5 + jambW * 0.5, H * 0.5, 0);
    const rightJamb = new THREE.Mesh(createBeveledBoxGeometry(jambW, H, D, 0.005), frameMat);
    rightJamb.position.set(W * 0.5 - jambW * 0.5, H * 0.5, 0);
    const lintel = new THREE.Mesh(createBeveledBoxGeometry(W, jambW, D, 0.005), frameMat);
    lintel.position.set(0, H - jambW * 0.5, 0);
    leftJamb.castShadow = rightJamb.castShadow = lintel.castShadow = true;
    leftJamb.receiveShadow = rightJamb.receiveShadow = lintel.receiveShadow = true;
    group.add(leftJamb, rightJamb, lintel);

    const leafW = W - jambW * 2;
    const leafH = H - jambW;
    const hingePivot = new THREE.Group();
    hingePivot.position.set(-leafW * 0.5, 0, 0);
    const doorLeaf = new THREE.Mesh(createBeveledBoxGeometry(leafW, leafH, 0.045, 0.004), leafMat);
    doorLeaf.position.set(leafW * 0.5, leafH * 0.5, 0);
    doorLeaf.castShadow = doorLeaf.receiveShadow = true;
    const handle = new THREE.Mesh(new THREE.SphereGeometry(0.028, 16, 12), brassMat);
    handle.position.set(leafW * 0.88, leafH * 0.48, 0.045);
    hingePivot.add(doorLeaf, handle);
    group.add(hingePivot);
    parts.set('doorHinge', hingePivot);

    return (_t: number, params = {}) => {
      const openFrac = params.open ?? 0;
      hingePivot.rotation.y = -openFrac * (Math.PI * 0.52);
    };
  }

  private buildCompositeProp(bp: ObjectBlueprint, group: THREE.Group, parts: Map<string, THREE.Object3D>): THREE.Vector3 {
    const [W, H, D] = bp.dimensionsM;
    const isMetal = bp.category === 'mechanical' || bp.subcategory === 'tool' || bp.subcategory === 'electronics';
    const mainMat = this.matEngine.create({
      category: isMetal ? 'brushed-metal' : bp.category === 'imaginary' ? 'emissive' : 'ceramic',
      color: bp.category === 'imaginary' ? '#3DE0FF' : '#95A2B0',
      seed: `${bp.id}-prop`,
    });
    const gripMat = this.matEngine.create({ category: 'rubber', color: '#24292E', seed: `${bp.id}-grip` });

    const body = new THREE.Mesh(createBeveledBoxGeometry(W, H * 0.72, D, bp.proportions.bevelRadiusM), mainMat);
    body.position.y = H * 0.64;
    body.castShadow = body.receiveShadow = true;
    group.add(body);

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(W, D) * 0.28, Math.min(W, D) * 0.24, H * 0.45, 18), gripMat);
    handle.position.y = H * 0.225;
    handle.castShadow = true;
    group.add(handle);
    parts.set('body', body);
    parts.set('handle', handle);
    return new THREE.Vector3(0, H * 0.24, 0);
  }
}
