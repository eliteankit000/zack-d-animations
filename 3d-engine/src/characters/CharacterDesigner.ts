/**
 * CharacterDesigner.ts
 * Universal Character Modeling & Rig Assembly Engine.
 * Supports all 18 character categories, Blender/glTF model wrapping, and
 * high-detail multi-part procedural sculpted rigs with facial morph targets.
 */

import * as THREE from 'three';
import { CharacterIdentityBlueprint } from './CharacterIdentity.js';
import { CharacterRig, CharacterSkeleton, LimbIKChain } from './CharacterRig.js';
import { enhanceCharacterMicroDetail } from './CharacterMicroDetail.js';
import { FacialAnimationEngine, FacialExpressionState, FacialRigTargets } from './FacialAnimation.js';
import { PBRMaterialEngine } from '../materials/PBRMaterialEngine.js';
import { hashString } from '../core/DeterministicRuntime.js';

export interface RiggedCharacterInstance {
  id: string;
  blueprint: CharacterIdentityBlueprint;
  group: THREE.Group;
  rig: CharacterRig;
  facialTargets: FacialRigTargets;
  meshes: THREE.Mesh[];
  clips?: THREE.AnimationClip[];
  mixer?: THREE.AnimationMixer;
  actions?: Map<string, THREE.AnimationAction>;
  assetSource?: 'validated-glb' | 'procedural-primitive-fallback';
  setXray(enabled: boolean, glassColor?: string): void;
  setExpression(state: FacialExpressionState, timeSec: number): void;
}

function createArticulatedEye(irisColor: string, scleraColor: string, radius: number, mats: PBRMaterialEngine): THREE.Group {
  const g = new THREE.Group();
  const scleraMat = new THREE.MeshPhysicalMaterial({
    color: scleraColor,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const sclera = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 18), scleraMat);
  g.add(sclera);

  const irisMat = mats.create({
    category: 'ceramic',
    color: irisColor,
    roughness: 0.22,
    clearcoat: 0.9,
    seed: `iris-${irisColor}`,
  });
  const iris = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, radius * 0.08, 24), irisMat);
  iris.rotation.x = Math.PI / 2;
  iris.position.z = radius * 0.88;
  g.add(iris);

  const pupil = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.23, 20),
    new THREE.MeshBasicMaterial({ color: '#0A0B0E' })
  );
  pupil.position.z = radius * 0.93;
  g.add(pupil);

  const glint = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.075, 12),
    new THREE.MeshBasicMaterial({ color: '#FFFFFF' })
  );
  glint.position.set(radius * 0.14, radius * 0.16, radius * 0.94);
  g.add(glint);

  return g;
}

/** Build a sculpted human/stylized head geometry with 10 real morph-target blend shapes. */
function buildMorphableHeadGeometry(
  rx: number,
  ry: number,
  rz: number,
  jawWidth: number,
  cheekProminence: number,
  segments = 36
): { geometry: THREE.BufferGeometry; dictionary: Record<string, number> } {
  const baseGeo = new THREE.SphereGeometry(1, segments, Math.round(segments * 0.75));
  const pos = baseGeo.attributes.position as THREE.BufferAttribute;
  const count = pos.count;

  // Sculpt anatomical cranium, jaw taper, cheekbones, brow ridge, and eye sockets
  for (let i = 0; i < count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const sx = x * rx;
    const sy = y * ry;
    let sz = z * rz;

    // Taper lower face into jaw & chin
    const lowerFactor = Math.max(0, -y);
    const jawTaper = 1 - lowerFactor * (0.34 - (jawWidth - 0.5) * 0.2);
    const chinPush = Math.exp(-Math.pow((y + 0.72) / 0.24, 2)) * Math.exp(-Math.pow(x / 0.35, 2)) * 0.014 * (z > 0 ? 1 : 0);
    // Cheekbones
    const cheek =
      Math.exp(-Math.pow((y - 0.02) / 0.22, 2)) *
      Math.exp(-Math.pow((Math.abs(x) - 0.52) / 0.25, 2)) *
      0.011 *
      cheekProminence *
      (z > 0 ? 1 : 0);
    // Eye socket recesses
    const eyeSocket =
      (Math.exp(-Math.pow((x - 0.34) / 0.19, 2)) + Math.exp(-Math.pow((x + 0.34) / 0.19, 2))) *
      Math.exp(-Math.pow((y - 0.12) / 0.16, 2)) *
      (z > 0.4 ? 0.012 : 0);
    // Cranium back expansion
    const craniumBack = y > 0 && z < 0 ? 0.01 * Math.sin(y * Math.PI) : 0;

    sz += chinPush + cheek - eyeSocket - craniumBack;
    pos.setXYZ(i, sx * jawTaper, sy, sz);
  }
  baseGeo.computeVertexNormals();

  // Morph targets
  const morphNames = [
    'smile',
    'frown',
    'jawOpen',
    'mouthRound',
    'mouthWide',
    'squint',
    'eyeWide',
    'browUp',
    'browDown',
    'blink',
  ];
  const dictionary: Record<string, number> = {};
  const morphPositions: THREE.Float32BufferAttribute[] = [];

  morphNames.forEach((name, mIdx) => {
    dictionary[name] = mIdx;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const bx = pos.getX(i);
      const by = pos.getY(i);
      const bz = pos.getZ(i);
      let dx = 0;
      let dy = 0;
      let dz = 0;

      const nx = bx / rx;
      const ny = by / ry;
      const nz = bz / rz;
      const front = nz > 0.35 ? 1 : 0;
      const mouthCorner = Math.exp(-Math.pow((Math.abs(nx) - 0.26) / 0.16, 2)) * Math.exp(-Math.pow((ny + 0.38) / 0.15, 2)) * front;
      const lowerJaw = ny < -0.22 && nz > 0 ? Math.min(1, (-ny - 0.22) * 1.6) : 0;
      const browRegion = Math.exp(-Math.pow((ny - 0.33) / 0.14, 2)) * Math.exp(-Math.pow(Math.abs(nx) / 0.55, 2)) * front;
      const cheekSquint = Math.exp(-Math.pow((ny - 0.02) / 0.14, 2)) * Math.exp(-Math.pow((Math.abs(nx) - 0.35) / 0.22, 2)) * front;

      if (name === 'smile') {
        dx = Math.sign(nx) * mouthCorner * 0.009;
        dy = mouthCorner * 0.011 + cheekSquint * 0.004;
        dz = mouthCorner * 0.004;
      } else if (name === 'frown') {
        dy = -mouthCorner * 0.01;
        dz = -mouthCorner * 0.003;
      } else if (name === 'jawOpen') {
        dy = -lowerJaw * 0.022;
        dz = -lowerJaw * 0.008;
      } else if (name === 'mouthRound') {
        dx = -Math.sign(nx) * mouthCorner * 0.008;
        dz = mouthCorner * 0.009;
      } else if (name === 'mouthWide') {
        dx = Math.sign(nx) * mouthCorner * 0.011;
      } else if (name === 'squint') {
        dy = cheekSquint * 0.007;
      } else if (name === 'eyeWide') {
        dy = browRegion * 0.006;
      } else if (name === 'browUp') {
        dy = browRegion * 0.01;
      } else if (name === 'browDown') {
        dy = -browRegion * 0.009;
      } else if (name === 'blink') {
        dy = -browRegion * 0.002;
      }

      arr[i * 3] = bx + dx;
      arr[i * 3 + 1] = by + dy;
      arr[i * 3 + 2] = bz + dz;
    }
    morphPositions.push(new THREE.Float32BufferAttribute(arr, 3));
  });

  baseGeo.morphAttributes.position = morphPositions;
  return { geometry: baseGeo, dictionary };
}

function createLatheLimb(rTop: number, rBot: number, length: number, mat: THREE.Material, radialSeg = 20): THREE.Mesh {
  const pts: THREE.Vector2[] = [];
  const steps = 10;
  pts.push(new THREE.Vector2(1e-4, rTop * 0.55));
  pts.push(new THREE.Vector2(rTop * 0.72, rTop * 0.35));
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const bulge = Math.sin(u * Math.PI) * 0.08 * (rTop + rBot) * 0.5;
    const r = Math.max(0.003, rTop + (rBot - rTop) * u + bulge);
    pts.push(new THREE.Vector2(r, -u * length));
  }
  pts.push(new THREE.Vector2(rBot * 0.72, -length - rBot * 0.35));
  pts.push(new THREE.Vector2(1e-4, -length - rBot * 0.55));
  const geo = new THREE.LatheGeometry(pts, radialSeg);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export class CharacterDesigner {
  private readonly matEngine: PBRMaterialEngine;

  constructor(matEngine = new PBRMaterialEngine()) {
    this.matEngine = matEngine;
  }

  /** Wrap an already-loaded glTF character (Mixamo, Khronos, MPFB, ReadyPlayerMe) into RiggedCharacterInstance. */
  public wrapGLTF(
    blueprint: CharacterIdentityBlueprint,
    gltfScene: THREE.Group,
    options: {
      isTposeGlb?: boolean;
      clips?: THREE.AnimationClip[];
      normalizeHeight?: boolean;
      rotateYRad?: number;
    } = {}
  ): RiggedCharacterInstance {
    const root = new THREE.Group();
    root.name = `char_${blueprint.id}`;
    root.add(gltfScene);

    if (options.rotateYRad) {
      gltfScene.rotation.y += options.rotateYRad;
    }

    if (options.normalizeHeight !== false) {
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(gltfScene);
      const size = box.getSize(new THREE.Vector3());
      if (Number.isFinite(size.y) && size.y > 0.05) {
        const s = blueprint.heightMeters / size.y;
        gltfScene.scale.multiplyScalar(s);
      }
      root.updateMatrixWorld(true);
      const groundedBox = new THREE.Box3().setFromObject(gltfScene);
      if (Number.isFinite(groundedBox.min.y)) {
        gltfScene.position.y -= groundedBox.min.y;
      }
    }

    const bonesByName = new Map<string, THREE.Object3D>();
    const meshes: THREE.Mesh[] = [];
    const origMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    const restRotations = new Map<THREE.Object3D, THREE.Euler>();
    const restPositions = new Map<THREE.Object3D, THREE.Vector3>();

    gltfScene.traverse((obj) => {
      if (obj.name) bonesByName.set(obj.name, obj);
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.castShadow = true;
        m.receiveShadow = true;
        m.frustumCulled = false;
        if (m.geometry && !m.geometry.getAttribute('normal')) {
          m.geometry.computeVertexNormals();
        }
        meshes.push(m);
        origMaterials.set(m, m.material);
      }
      restRotations.set(obj, obj.rotation.clone());
      restPositions.set(obj, obj.position.clone());
    });

    const findBone = (names: string[]): THREE.Object3D | undefined => {
      for (const n of names) {
        if (bonesByName.has(n)) return bonesByName.get(n);
        const low = n.toLowerCase();
        for (const [k, v] of bonesByName) {
          if (k.toLowerCase() === low || k.toLowerCase().replace(/^mixamorig:?/, '') === low) return v;
        }
        for (const [k, v] of bonesByName) {
          if (k.toLowerCase().includes(low)) return v;
        }
      }
      return undefined;
    };

    const hips = findBone(['mixamorigHips', 'pelvis', 'hips', 'b_Hip_01', '_rootJoint', 'root']) ?? gltfScene;
    const spine = findBone(['mixamorigSpine1', 'mixamorigSpine', 'spine03', 'spine02', 'spine', 'b_Spine01_02']) ?? hips;
    const chest = findBone(['mixamorigSpine2', 'spine03', 'chest', 'b_Spine02_03']) ?? spine;
    const neck = findBone(['mixamorigNeck', 'neck02', 'neck01', 'neck', 'b_Neck_04']);
    const head = findBone(['mixamorigHead', 'head', 'b_Head_05']) ?? spine;

    const mkChain = (upper: string[], lower: string[], end: string[], pole: [number, number, number], sideSign: 1 | -1): LimbIKChain | undefined => {
      const u = findBone(upper);
      const l = findBone(lower);
      const e = findBone(end);
      if (!u || !l || !e) return undefined;
      return { upper: u, lower: l, end: e, defaultPoleOffset: new THREE.Vector3(...pole), sideSign };
    };

    const fingersL: THREE.Object3D[] = [];
    const fingersR: THREE.Object3D[] = [];
    for (const [k, v] of bonesByName) {
      if (/LeftHand(Index|Middle|Ring|Pinky|Thumb)1|finger.*L$/i.test(k)) fingersL.push(v);
      if (/RightHand(Index|Middle|Ring|Pinky|Thumb)1|finger.*R$/i.test(k)) fingersR.push(v);
    }

    const sockets = new Map<string, THREE.Object3D>();
    const handR = findBone(['mixamorigRightHand', 'RightHand', 'wristR', 'hand.R']);
    const handL = findBone(['mixamorigLeftHand', 'LeftHand', 'wristL', 'hand.L']);
    if (handR) sockets.set('handR', handR);
    if (handL) sockets.set('handL', handL);
    sockets.set('head', head);
    sockets.set('torso', chest);

    const skeleton: CharacterSkeleton = {
      root,
      hips,
      spine,
      chest,
      neck,
      head,
      armL: mkChain(['mixamorigLeftArm', 'LeftArm', 'upperarm01.L', 'upperarm01L'], ['mixamorigLeftForeArm', 'LeftForeArm', 'lowerarm01.L', 'lowerarm01L'], ['mixamorigLeftHand', 'LeftHand', 'wristL', 'hand.L'], [0.35, -0.45, -0.25], 1),
      armR: mkChain(['mixamorigRightArm', 'RightArm', 'upperarm01.R', 'upperarm01R'], ['mixamorigRightForeArm', 'RightForeArm', 'lowerarm01.R', 'lowerarm01R'], ['mixamorigRightHand', 'RightHand', 'wristR', 'hand.R'], [-0.35, -0.45, -0.25], -1),
      legL: mkChain(['mixamorigLeftUpLeg', 'LeftUpLeg', 'upperleg01.L', 'thigh.L'], ['mixamorigLeftLeg', 'LeftLeg', 'lowerleg01.L', 'shin.L'], ['mixamorigLeftFoot', 'LeftFoot', 'foot.L', 'footL'], [0, 0, 0.4], 1),
      legR: mkChain(['mixamorigRightUpLeg', 'RightUpLeg', 'upperleg01.R', 'thigh.R'], ['mixamorigRightLeg', 'RightLeg', 'lowerleg01.R', 'shin.R'], ['mixamorigRightFoot', 'RightFoot', 'foot.R', 'footR'], [0, 0, 0.4], -1),
      fingersL,
      fingersR,
      sockets,
      bonesByName,
      restRotations,
      restPositions,
    };

    const rig = new CharacterRig(skeleton, options.isTposeGlb ?? false);
    enhanceCharacterMicroDetail(meshes, bonesByName, this.matEngine);
    const facialTargets: FacialRigTargets = {
      headBone: head,
      jawBone: findBone(['jaw', 'chin']),
      eyeL: findBone(['eye.L', 'eyeL', 'LeftEye']),
      eyeR: findBone(['eye.R', 'eyeR', 'RightEye']),
      lidUpperL: findBone(['orbicularis03.L']),
      lidUpperR: findBone(['orbicularis03.R']),
      lidLowerL: findBone(['orbicularis04.L']),
      lidLowerR: findBone(['orbicularis04.R']),
      browL: findBone(['oculi02.L']),
      browR: findBone(['oculi02.R']),
      morphMeshes: meshes
        .filter((m) => m.morphTargetDictionary && m.morphTargetInfluences)
        .map((m) => ({ mesh: m, dictionary: m.morphTargetDictionary! })),
      restRotations,
      restPositions,
    };

    const clips = options.clips ?? [];
    const mixer = clips.length > 0 ? new THREE.AnimationMixer(gltfScene) : undefined;
    const actions = new Map<string, THREE.AnimationAction>();
    if (mixer) {
      for (const clip of clips) {
        const act = mixer.clipAction(clip);
        actions.set(clip.name.toLowerCase(), act);
      }
    }

    const glassMat = this.matEngine.create({ category: 'xray-glass', color: '#E6FAFF', opacity: 1.0 });
    root.userData.assetSource = 'validated-glb';
    root.userData.isPrimitivePlaceholder = false;

    return {
      id: blueprint.id,
      blueprint,
      group: root,
      rig,
      facialTargets,
      meshes,
      clips,
      mixer,
      actions,
      assetSource: 'validated-glb',
      setXray(enabled: boolean, glassColor = '#E6FAFF') {
        (glassMat as THREE.ShaderMaterial).uniforms.uCol.value.set(glassColor);
        for (const m of meshes) {
          if (enabled) {
            const name = m.name.toLowerCase();
            m.material = glassMat;
            m.visible = !(name.includes('hair') || name.includes('eyebrow') || name.includes('eyelash'));
          } else {
            m.material = origMaterials.get(m)!;
            m.visible = true;
          }
        }
      },
      setExpression(state: FacialExpressionState, timeSec: number) {
        FacialAnimationEngine.apply(facialTargets, state, timeSec, hashString(blueprint.id) % 997);
      },
    };
  }

  /** Build a fully original procedural multi-part 3D character from any blueprint. */
  public build(blueprint: CharacterIdentityBlueprint): RiggedCharacterInstance {
    if (blueprint.category === 'stick-figure') {
      return this.buildStickFigure(blueprint);
    }
    if (blueprint.category === 'voxel') {
      return this.buildVoxelCharacter(blueprint);
    }
    if (blueprint.category === 'animal-wildlife') {
      return this.buildQuadrupedCreature(blueprint);
    }
    if (blueprint.category === 'bird-aquatic') {
      return this.buildWingedOrAquatic(blueprint);
    }
    if (blueprint.category === 'insect-microbe') {
      return this.buildInsectOrMicrobe(blueprint);
    }
    if (blueprint.category === 'robot-android' || blueprint.category === 'mechanical') {
      return this.buildArticulatedRobot(blueprint);
    }
    return this.buildDetailedHumanoid(blueprint);
  }

  private buildDetailedHumanoid(bp: CharacterIdentityBlueprint): RiggedCharacterInstance {
    const root = new THREE.Group();
    root.name = `char_${bp.id}`;
    const H = bp.heightMeters;
    const scale = H / 1.76;
    const meshes: THREE.Mesh[] = [];
    const bonesByName = new Map<string, THREE.Object3D>();
    const origMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();

    const track = (name: string, obj: THREE.Object3D) => {
      obj.name = name;
      bonesByName.set(name, obj);
      return obj;
    };
    const addMesh = (parent: THREE.Object3D, mesh: THREE.Mesh) => {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      meshes.push(mesh);
      origMaterials.set(mesh, mesh.material);
      return mesh;
    };

    const isLowPoly = bp.category === 'low-poly';
    const isClay = bp.surface.kind === 'clay';
    const isHybrid = bp.category === 'hybrid-organic-mechanical';

    const skinMat = this.matEngine.create({
      category: isClay ? 'clay' : 'skin',
      color: bp.surface.primaryColor,
      secondaryColor: bp.surface.secondaryColor,
      roughness: bp.surface.roughness,
      attenuationColor: bp.surface.subsurfaceColor,
      seed: `${bp.id}-skin`,
    });
    const shirtMat = this.matEngine.create({
      category: bp.category === 'scifi' ? 'plastic' : 'fabric',
      color: bp.clothing.topColor,
      sheen: 0.65,
      seed: `${bp.id}-top`,
    });
    const pantsMat = this.matEngine.create({
      category: 'fabric',
      color: bp.clothing.bottomColor,
      seed: `${bp.id}-bottom`,
    });
    const shoeMat = this.matEngine.create({
      category: 'rubber',
      color: bp.clothing.footwearColor,
      roughness: 0.65,
      seed: `${bp.id}-shoe`,
    });
    const accentMat = this.matEngine.create({
      category: isHybrid ? 'metal' : 'ceramic',
      color: bp.clothing.accentColor,
      seed: `${bp.id}-accent`,
    });
    const hairMat = this.matEngine.create({
      category: 'organic',
      color: bp.hair.color,
      roughness: bp.hair.roughness,
      clearcoat: 0.2,
      sheen: 0.55,
      sheenColor: bp.hair.color,
      seed: `${bp.id}-hair`,
    });

    const hips = track('hips', new THREE.Group()) as THREE.Group;
    hips.position.set(0, 0.92 * scale, 0);
    root.add(hips);

    // Pelvis mesh
    addMesh(hips, new THREE.Mesh(new THREE.CapsuleGeometry(0.125 * scale, 0.1 * scale, 8, isLowPoly ? 8 : 20), pantsMat)).rotation.z = Math.PI / 2;

    // Spine & chest
    const spine = track('spine', new THREE.Group()) as THREE.Group;
    spine.position.set(0, 0.08 * scale, 0);
    hips.add(spine);

    // Sculpted seamless torso & contoured shoulders (no sharp cylinder disc edges)
    const waist = new THREE.Mesh(new THREE.CapsuleGeometry(0.125 * scale, 0.16 * scale, 10, isLowPoly ? 8 : 24), shirtMat);
    waist.scale.set(1.06, 1.0, 0.72);
    waist.position.y = 0.12 * scale;
    addMesh(spine, waist);

    const chest = track('chest', new THREE.Group()) as THREE.Group;
    chest.position.set(0, 0.22 * scale, 0);
    spine.add(chest);

    const torsoPts = [
      new THREE.Vector2(1e-4, -0.02 * scale),
      new THREE.Vector2(0.125 * scale, 0.0),
      new THREE.Vector2(0.148 * scale, 0.08 * scale),
      new THREE.Vector2(0.168 * scale, 0.18 * scale),
      new THREE.Vector2(0.155 * scale, 0.23 * scale),
      new THREE.Vector2(0.095 * scale, 0.262 * scale),
      new THREE.Vector2(0.052 * scale, 0.275 * scale),
      new THREE.Vector2(1e-4, 0.278 * scale),
    ];
    const torsoGeo = new THREE.LatheGeometry(torsoPts, isLowPoly ? 10 : 28);
    torsoGeo.scale(1.16, 1.0, 0.72);
    torsoGeo.computeVertexNormals();
    const torsoMesh = new THREE.Mesh(torsoGeo, shirtMat);
    addMesh(chest, torsoMesh);

    // Smooth anatomical deltoid shoulder blends
    for (const sx of [-1, 1]) {
      const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.056 * scale, isLowPoly ? 8 : 16, 12), shirtMat);
      deltoid.scale.set(0.92, 0.92, 0.85);
      deltoid.position.set(sx * 0.172 * scale, 0.224 * scale, 0);
      addMesh(chest, deltoid);
    }

    // Tailored collar + belt detail for crisp visual silhouette
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.064 * scale, 0.013 * scale, 10, 24), accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.272 * scale, 0.008 * scale);
    addMesh(chest, collar);

    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.118 * scale, 0.018 * scale, 10, 24), accentMat);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(1.12, 0.78, 1);
    belt.position.set(0, 0.015 * scale, 0);
    addMesh(spine, belt);

    // Neck & Head
    const neck = track('neck', new THREE.Group()) as THREE.Group;
    neck.position.set(0, 0.27 * scale, 0.005 * scale);
    chest.add(neck);
    addMesh(neck, new THREE.Mesh(new THREE.CylinderGeometry(0.048 * scale, 0.056 * scale, 0.1 * scale, isLowPoly ? 8 : 20), skinMat)).position.y = 0.04 * scale;

    const head = track('head', new THREE.Group()) as THREE.Group;
    head.position.set(0, 0.095 * scale, 0.01 * scale);
    neck.add(head);

    const headRx = 0.088 * scale;
    const headRy = 0.114 * scale;
    const headRz = 0.098 * scale;
    const { geometry: headGeo, dictionary: morphDict } = buildMorphableHeadGeometry(
      headRx,
      headRy,
      headRz,
      bp.facialStructure.jawWidth,
      bp.facialStructure.cheekboneProminence,
      isLowPoly ? 10 : 36
    );
    const headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.position.y = headRy * 0.88;
    addMesh(head, headMesh);

    // Jaw pivot + subtle recessed anatomical chin & lips
    const jawBone = track('jaw', new THREE.Group()) as THREE.Group;
    jawBone.position.set(0, 0.045 * scale, 0.02 * scale);
    head.add(jawBone);
    const jawMesh = new THREE.Mesh(new THREE.SphereGeometry(0.036 * scale, 14, 12), skinMat);
    jawMesh.scale.set(0.85, 0.68, 0.75);
    jawMesh.position.set(0, -0.02 * scale, 0.034 * scale);
    addMesh(jawBone, jawMesh);

    const lipMat = this.matEngine.create({
      category: 'skin',
      color: '#AD665E',
      roughness: 0.55,
      clearcoat: 0.05,
      seed: `${bp.id}-lips`,
    });
    const upperLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0028 * scale, 0.017 * scale, 6, 12), lipMat);
    upperLip.rotation.z = Math.PI / 2;
    upperLip.position.set(0, 0.052 * scale, 0.083 * scale);
    addMesh(head, upperLip);
    const lowerLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.003 * scale, 0.014 * scale, 6, 12), lipMat);
    lowerLip.rotation.z = Math.PI / 2;
    lowerLip.position.set(0, -0.002 * scale, 0.061 * scale);
    addMesh(jawBone, lowerLip);

    // Sculpted Nose
    const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.011 * scale, 0.032 * scale, 6, 12), skinMat);
    nose.rotation.x = -0.28;
    nose.position.set(0, 0.086 * scale, 0.095 * scale);
    addMesh(head, nose);
    const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.013 * scale, 12, 10), skinMat);
    noseTip.position.set(0, 0.069 * scale, 0.102 * scale);
    addMesh(head, noseTip);

    // Ears
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.018 * scale, 12, 10), skinMat);
      ear.scale.set(0.45, 1.35, 0.85);
      ear.position.set(s * 0.084 * scale, 0.092 * scale, -0.005 * scale);
      addMesh(head, ear);
    }

    // Articulated Eyes + Lids + Brows
    const eyeL = track('eye.L', createArticulatedEye(bp.eyeShapeAndColor.irisColor, bp.eyeShapeAndColor.scleraColor, 0.015 * scale, this.matEngine));
    const eyeR = track('eye.R', createArticulatedEye(bp.eyeShapeAndColor.irisColor, bp.eyeShapeAndColor.scleraColor, 0.015 * scale, this.matEngine));
    eyeL.position.set(0.032 * scale, 0.108 * scale, 0.076 * scale);
    eyeR.position.set(-0.032 * scale, 0.108 * scale, 0.076 * scale);
    head.add(eyeL, eyeR);

    const lidUpperL = track('lidUpper.L', new THREE.Group());
    const lidUpperR = track('lidUpper.R', new THREE.Group());
    const lidLowerL = track('lidLower.L', new THREE.Group());
    const lidLowerR = track('lidLower.R', new THREE.Group());
    for (const [lidU, lidL, sx] of [
      [lidUpperL, lidLowerL, 1],
      [lidUpperR, lidLowerR, -1],
    ] as const) {
      lidU.position.set(sx * 0.032 * scale, 0.108 * scale, 0.076 * scale);
      lidL.position.set(sx * 0.032 * scale, 0.108 * scale, 0.076 * scale);
      const uMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.0165 * scale, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42),
        skinMat
      );
      uMesh.rotation.x = -0.35;
      addMesh(lidU, uMesh);
      const lMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.0162 * scale, 16, 10, 0, Math.PI * 2, Math.PI * 0.68, Math.PI * 0.32),
        skinMat
      );
      lMesh.rotation.x = 0.22;
      addMesh(lidL, lMesh);
      head.add(lidU, lidL);
    }

    const browL = track('brow.L', new THREE.Group());
    const browR = track('brow.R', new THREE.Group());
    for (const [b, sx] of [
      [browL, 1],
      [browR, -1],
    ] as const) {
      b.position.set(sx * 0.033 * scale, 0.132 * scale, 0.084 * scale);
      const bm = new THREE.Mesh(new THREE.CapsuleGeometry(0.0045 * scale, 0.026 * scale, 4, 8), hairMat);
      bm.rotation.z = Math.PI / 2 - sx * 0.1;
      addMesh(b, bm);
      head.add(b);
    }

    // Hair / Headgear
    if (bp.hair.style !== 'none') {
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.095 * scale, isLowPoly ? 10 : 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.62),
        hairMat
      );
      cap.scale.set(1.0, 1.15, 1.08);
      cap.position.set(0, 0.125 * scale, -0.008 * scale);
      cap.rotation.x = -0.22;
      addMesh(head, cap);

      if (bp.hair.style === 'long-layered' || bp.hair.style === 'ponytail') {
        const backHair = new THREE.Mesh(new THREE.CapsuleGeometry(0.055 * scale, 0.16 * scale, 8, 16), hairMat);
        backHair.position.set(0, 0.04 * scale, -0.08 * scale);
        backHair.rotation.x = 0.15;
        addMesh(head, backHair);
      } else if (bp.hair.style === 'short-swept') {
        const crest = new THREE.Mesh(new THREE.CapsuleGeometry(0.038 * scale, 0.07 * scale, 6, 12), hairMat);
        crest.rotation.x = Math.PI / 2 - 0.25;
        crest.position.set(0.01 * scale, 0.205 * scale, 0.02 * scale);
        addMesh(head, crest);
      }
    }

    // Accessories
    for (const acc of bp.accessories) {
      if (acc.kind === 'glasses') {
        const gMat = this.matEngine.create({ category: 'metal', color: acc.color, seed: `${bp.id}-${acc.id}` });
        for (const sx of [-1, 1]) {
          const rim = new THREE.Mesh(new THREE.TorusGeometry(0.019 * scale, 0.0022 * scale, 8, 24), gMat);
          rim.position.set(sx * 0.033 * scale, 0.108 * scale, 0.098 * scale);
          addMesh(head, rim);
        }
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.024 * scale, 0.003 * scale, 0.003 * scale), gMat);
        bridge.position.set(0, 0.112 * scale, 0.1 * scale);
        addMesh(head, bridge);
      }
    }

    // Arms (Left & Right IK Chains + Fingers)
    const fingersL: THREE.Object3D[] = [];
    const fingersR: THREE.Object3D[] = [];
    const sockets = new Map<string, THREE.Object3D>();
    sockets.set('head', head);
    sockets.set('torso', chest);

    const buildArm = (side: 'L' | 'R'): LimbIKChain => {
      const sx = side === 'L' ? 1 : -1;
      const shoulder = track(`upperarm.${side}`, new THREE.Group()) as THREE.Group;
      shoulder.position.set(sx * 0.174 * scale, 0.226 * scale, 0);
      chest.add(shoulder);

      const sleeve = createLatheLimb(0.051 * scale, 0.039 * scale, 0.142 * scale, shirtMat, isLowPoly ? 8 : 18);
      addMesh(shoulder, sleeve);
      const uArmMat = isHybrid && side === 'R' ? accentMat : skinMat;
      const uArm = createLatheLimb(0.038 * scale, 0.032 * scale, 0.162 * scale, uArmMat, isLowPoly ? 8 : 18);
      uArm.position.y = -0.13 * scale;
      addMesh(shoulder, uArm);

      const elbow = track(`forearm.${side}`, new THREE.Group()) as THREE.Group;
      elbow.position.set(0, -0.29 * scale, 0);
      shoulder.add(elbow);
      addMesh(elbow, createLatheLimb(0.032 * scale, 0.024 * scale, 0.252 * scale, uArmMat, isLowPoly ? 8 : 18));

      const wrist = track(`wrist.${side}`, new THREE.Group()) as THREE.Group;
      wrist.position.set(0, -0.25 * scale, 0);
      elbow.add(wrist);

      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.042 * scale, 0.068 * scale, 0.02 * scale), uArmMat);
      palm.position.set(0, -0.034 * scale, 0);
      addMesh(wrist, palm);

      // Articulated finger proxies
      const fList = side === 'L' ? fingersL : fingersR;
      for (let fi = 0; fi < 4; fi++) {
        const fg = track(`finger${fi}.${side}`, new THREE.Group()) as THREE.Group;
        fg.position.set(0, -0.065 * scale, (fi - 1.5) * 0.01 * scale);
        wrist.add(fg);
        const fm = new THREE.Mesh(new THREE.CapsuleGeometry(0.0045 * scale, 0.034 * scale, 4, 8), uArmMat);
        fm.position.y = -0.02 * scale;
        addMesh(fg, fm);
        fList.push(fg);
      }

      const gripSocket = track(`hand${side}`, new THREE.Group()) as THREE.Group;
      gripSocket.position.set(-sx * 0.015 * scale, -0.075 * scale, 0.015 * scale);
      wrist.add(gripSocket);
      sockets.set(`hand${side}`, gripSocket);

      return {
        upper: shoulder,
        lower: elbow,
        end: wrist,
        defaultPoleOffset: new THREE.Vector3(sx * 0.35, -0.4, -0.3),
        sideSign: sx,
      };
    };

    const armL = buildArm('L');
    const armR = buildArm('R');

    // Legs (Left & Right IK Chains)
    const buildLeg = (side: 'L' | 'R'): LimbIKChain => {
      const sx = side === 'L' ? 1 : -1;
      const hip = track(`thigh.${side}`, new THREE.Group()) as THREE.Group;
      hip.position.set(sx * 0.095 * scale, -0.03 * scale, 0);
      hips.add(hip);
      addMesh(hip, createLatheLimb(0.075 * scale, 0.055 * scale, 0.42 * scale, pantsMat, isLowPoly ? 8 : 20));

      const knee = track(`shin.${side}`, new THREE.Group()) as THREE.Group;
      knee.position.set(0, -0.42 * scale, 0);
      hip.add(knee);
      addMesh(knee, createLatheLimb(0.054 * scale, 0.041 * scale, 0.41 * scale, pantsMat, isLowPoly ? 8 : 20));

      const foot = track(`foot.${side}`, new THREE.Group()) as THREE.Group;
      foot.position.set(0, -0.41 * scale, 0);
      knee.add(foot);
      const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.042 * scale, 0.11 * scale, 8, 16), shoeMat);
      shoe.rotation.x = Math.PI / 2;
      shoe.scale.set(1.0, 1.0, 0.65);
      shoe.position.set(0, -0.028 * scale, 0.045 * scale);
      addMesh(foot, shoe);

      return {
        upper: hip,
        lower: knee,
        end: foot,
        defaultPoleOffset: new THREE.Vector3(0, -0.35, 0.45),
        sideSign: sx,
      };
    };

    const legL = buildLeg('L');
    const legR = buildLeg('R');

    const restRotations = new Map<THREE.Object3D, THREE.Euler>();
    const restPositions = new Map<THREE.Object3D, THREE.Vector3>();
    root.traverse((obj) => {
      restRotations.set(obj, obj.rotation.clone());
      restPositions.set(obj, obj.position.clone());
    });

    const skeleton: CharacterSkeleton = {
      root,
      hips,
      spine,
      chest,
      neck,
      head,
      armL,
      armR,
      legL,
      legR,
      fingersL,
      fingersR,
      sockets,
      bonesByName,
      restRotations,
      restPositions,
    };

    const rig = new CharacterRig(skeleton, false);
    const facialTargets: FacialRigTargets = {
      headBone: head,
      jawBone,
      eyeL,
      eyeR,
      lidUpperL,
      lidUpperR,
      lidLowerL,
      lidLowerR,
      browL,
      browR,
      morphMeshes: [{ mesh: headMesh, dictionary: morphDict }],
      restRotations,
      restPositions,
    };

    const glassMat = this.matEngine.create({ category: 'xray-glass', color: '#E6FAFF', opacity: 1.0 });
    root.userData.assetSource = 'procedural-primitive-fallback';
    root.userData.isPrimitivePlaceholder = bp.category !== 'low-poly' && bp.category !== 'stylized-human';

    return {
      id: bp.id,
      blueprint: bp,
      group: root,
      rig,
      facialTargets,
      meshes,
      assetSource: 'procedural-primitive-fallback',
      setXray(enabled: boolean, glassColor = '#E6FAFF') {
        (glassMat as THREE.ShaderMaterial).uniforms.uCol.value.set(glassColor);
        for (const m of meshes) {
          m.material = enabled ? glassMat : origMaterials.get(m)!;
        }
      },
      setExpression(state: FacialExpressionState, timeSec: number) {
        FacialAnimationEngine.apply(facialTargets, state, timeSec, hashString(bp.id) % 997);
      },
    };
  }

  private buildArticulatedRobot(bp: CharacterIdentityBlueprint): RiggedCharacterInstance {
    const root = new THREE.Group();
    root.name = `robot_${bp.id}`;
    const scale = bp.heightMeters / 1.8;
    const meshes: THREE.Mesh[] = [];
    const bonesByName = new Map<string, THREE.Object3D>();
    const origMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();

    const metalMat = this.matEngine.create({ category: 'metal', color: bp.surface.primaryColor, roughness: 0.28, seed: `${bp.id}-chassis` });
    const darkServoMat = this.matEngine.create({ category: 'brushed-metal', color: '#272E36', roughness: 0.4, seed: `${bp.id}-servo` });
    const opticMat = this.matEngine.create({
      category: 'emissive',
      color: bp.eyeShapeAndColor.glowEmissive ?? '#2CE6FF',
      emissive: bp.eyeShapeAndColor.glowEmissive ?? '#2CE6FF',
      emissiveIntensity: 1.6,
      seed: `${bp.id}-optic`,
    });

    const add = (p: THREE.Object3D, mesh: THREE.Mesh) => {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      p.add(mesh);
      meshes.push(mesh);
      origMaterials.set(mesh, mesh.material);
      return mesh;
    };

    const hips = new THREE.Group();
    hips.position.set(0, 0.94 * scale, 0);
    root.add(hips);
    add(hips, new THREE.Mesh(new THREE.BoxGeometry(0.28 * scale, 0.14 * scale, 0.19 * scale), darkServoMat));

    const spine = new THREE.Group();
    spine.position.set(0, 0.1 * scale, 0);
    hips.add(spine);
    add(spine, new THREE.Mesh(new THREE.CylinderGeometry(0.08 * scale, 0.09 * scale, 0.22 * scale, 16), darkServoMat)).position.y = 0.11 * scale;

    const chest = new THREE.Group();
    chest.position.set(0, 0.22 * scale, 0);
    spine.add(chest);
    add(chest, new THREE.Mesh(new THREE.BoxGeometry(0.38 * scale, 0.32 * scale, 0.24 * scale), metalMat)).position.y = 0.16 * scale;
    const coreGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * scale, 0.045 * scale, 0.02 * scale, 20), opticMat);
    coreGlow.rotation.x = Math.PI / 2;
    coreGlow.position.set(0, 0.18 * scale, 0.125 * scale);
    add(chest, coreGlow);

    const neck = new THREE.Group();
    neck.position.set(0, 0.34 * scale, 0);
    chest.add(neck);
    add(neck, new THREE.Mesh(new THREE.CylinderGeometry(0.045 * scale, 0.055 * scale, 0.09 * scale, 14), darkServoMat)).position.y = 0.045 * scale;

    const head = new THREE.Group();
    head.position.set(0, 0.1 * scale, 0);
    neck.add(head);
    add(head, new THREE.Mesh(new THREE.BoxGeometry(0.18 * scale, 0.21 * scale, 0.21 * scale), metalMat)).position.y = 0.1 * scale;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.14 * scale, 0.045 * scale, 0.02 * scale), opticMat);
    visor.position.set(0, 0.11 * scale, 0.105 * scale);
    add(head, visor);

    const sockets = new Map<string, THREE.Object3D>();
    sockets.set('head', head);
    sockets.set('torso', chest);

    const mkLimb = (parent: THREE.Object3D, name: string, pos: [number, number, number], l1: number, l2: number, sx: 1 | -1, pole: [number, number, number]): LimbIKChain => {
      const upper = new THREE.Group();
      upper.position.set(...pos);
      parent.add(upper);
      add(upper, new THREE.Mesh(new THREE.SphereGeometry(0.055 * scale, 16, 12), darkServoMat));
      const uMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.042 * scale, 0.036 * scale, l1, 14), metalMat);
      uMesh.position.y = -l1 * 0.5;
      add(upper, uMesh);

      const lower = new THREE.Group();
      lower.position.set(0, -l1, 0);
      upper.add(lower);
      add(lower, new THREE.Mesh(new THREE.SphereGeometry(0.042 * scale, 14, 12), darkServoMat));
      const lMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.035 * scale, 0.028 * scale, l2, 14), metalMat);
      lMesh.position.y = -l2 * 0.5;
      add(lower, lMesh);

      const end = new THREE.Group();
      end.position.set(0, -l2, 0);
      lower.add(end);
      add(end, new THREE.Mesh(new THREE.BoxGeometry(0.055 * scale, 0.065 * scale, 0.055 * scale), darkServoMat)).position.y = -0.025 * scale;
      sockets.set(name, end);
      return { upper, lower, end, defaultPoleOffset: new THREE.Vector3(...pole), sideSign: sx };
    };

    const armL = mkLimb(chest, 'handL', [0.24 * scale, 0.27 * scale, 0], 0.28 * scale, 0.26 * scale, 1, [0.3, -0.3, -0.3]);
    const armR = mkLimb(chest, 'handR', [-0.24 * scale, 0.27 * scale, 0], 0.28 * scale, 0.26 * scale, -1, [-0.3, -0.3, -0.3]);
    const legL = mkLimb(hips, 'footL', [0.11 * scale, -0.04 * scale, 0], 0.42 * scale, 0.42 * scale, 1, [0, -0.3, 0.45]);
    const legR = mkLimb(hips, 'footR', [-0.11 * scale, -0.04 * scale, 0], 0.42 * scale, 0.42 * scale, -1, [0, -0.3, 0.45]);

    const restRotations = new Map<THREE.Object3D, THREE.Euler>();
    const restPositions = new Map<THREE.Object3D, THREE.Vector3>();
    root.traverse((o) => {
      if (o.name) bonesByName.set(o.name, o);
      restRotations.set(o, o.rotation.clone());
      restPositions.set(o, o.position.clone());
    });

    const rig = new CharacterRig({
      root, hips, spine, chest, neck, head, armL, armR, legL, legR, fingersL: [], fingersR: [], sockets, bonesByName, restRotations, restPositions,
    });
    const facialTargets: FacialRigTargets = { headBone: head, morphMeshes: [], restRotations, restPositions };
    const glassMat = this.matEngine.create({ category: 'xray-glass', color: '#E6FAFF', opacity: 1.0 });

    return {
      id: bp.id, blueprint: bp, group: root, rig, facialTargets, meshes,
      setXray(on: boolean) { for (const m of meshes) m.material = on ? glassMat : origMaterials.get(m)!; },
      setExpression(state: FacialExpressionState, t: number) { FacialAnimationEngine.apply(facialTargets, state, t); },
    };
  }

  private buildQuadrupedCreature(bp: CharacterIdentityBlueprint): RiggedCharacterInstance {
    const root = new THREE.Group();
    root.name = `quad_${bp.id}`;
    const scale = bp.heightMeters / 0.95;
    const meshes: THREE.Mesh[] = [];
    const origMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    const furMat = this.matEngine.create({ category: 'fabric', color: bp.surface.primaryColor, roughness: 0.88, sheen: 0.22, sheenColor: bp.surface.secondaryColor, seed: `${bp.id}-fur` });
    const tipMat = this.matEngine.create({ category: 'rubber', color: '#241B16', roughness: 0.72, seed: `${bp.id}-foxtip` });
    const whiteMat = this.matEngine.create({ category: 'fabric', color: '#F2EAE0', roughness: 0.85, seed: `${bp.id}-foxwhite` });
    const add = (p: THREE.Object3D, m: THREE.Mesh) => { m.castShadow = m.receiveShadow = true; p.add(m); meshes.push(m); origMaterials.set(m, m.material); return m; };

    const hips = new THREE.Group(); hips.position.set(0, 0.56 * scale, -0.25 * scale); root.add(hips);
    const spine = new THREE.Group(); spine.position.set(0, 0, 0.25 * scale); hips.add(spine);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17 * scale, 0.55 * scale, 8, 20), furMat); body.rotation.x = Math.PI / 2; add(spine, body);
    const neck = new THREE.Group(); neck.position.set(0, 0.1 * scale, 0.34 * scale); spine.add(neck);
    add(neck, new THREE.Mesh(new THREE.CapsuleGeometry(0.095 * scale, 0.18 * scale, 6, 14), furMat)).rotation.x = 0.6;
    const head = new THREE.Group(); head.position.set(0, 0.2 * scale, 0.16 * scale); neck.add(head);
    add(head, new THREE.Mesh(new THREE.SphereGeometry(0.115 * scale, 18, 14), furMat));
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.058 * scale, 0.15 * scale, 12), furMat); snout.rotation.x = Math.PI / 2; snout.position.set(0, -0.02 * scale, 0.13 * scale); add(head, snout);
    const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.018 * scale, 10, 8), tipMat); noseTip.position.set(0, -0.02 * scale, 0.205 * scale); add(head, noseTip);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.042 * scale, 0.11 * scale, 10), tipMat); ear.position.set(sx * 0.072 * scale, 0.125 * scale, -0.015 * scale); add(head, ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014 * scale, 8, 8), tipMat); eye.position.set(sx * 0.048 * scale, 0.025 * scale, 0.098 * scale); add(head, eye);
      for (const zOff of [-0.22 * scale, 0.26 * scale]) {
        const leg = createLatheLimb(0.052 * scale, 0.028 * scale, 0.52 * scale, furMat, 14);
        leg.position.set(sx * 0.11 * scale, -0.05 * scale, zOff); add(spine, leg);
      }
    }
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.036 * scale, 0.34 * scale, 6, 10), furMat); tail.rotation.x = -0.8; tail.position.set(0, 0.05 * scale, -0.46 * scale); add(hips, tail);
    const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.044 * scale, 10, 8), whiteMat); tailTip.position.set(0, -0.08 * scale, -0.62 * scale); add(hips, tailTip);

    const restRotations = new Map<THREE.Object3D, THREE.Euler>(); const restPositions = new Map<THREE.Object3D, THREE.Vector3>();
    root.traverse((o) => { restRotations.set(o, o.rotation.clone()); restPositions.set(o, o.position.clone()); });
    const rig = new CharacterRig({ root, hips, spine, head, fingersL: [], fingersR: [], sockets: new Map([['head', head]]), bonesByName: new Map(), restRotations, restPositions });
    const facialTargets: FacialRigTargets = { headBone: head, morphMeshes: [], restRotations, restPositions };
    const glassMat = this.matEngine.create({ category: 'xray-glass', color: '#E6FAFF', opacity: 1.0 });
    root.userData.assetSource = 'procedural-primitive-fallback';
    root.userData.isPrimitivePlaceholder = true;
    return { id: bp.id, blueprint: bp, group: root, rig, facialTargets, meshes, assetSource: 'procedural-primitive-fallback', setXray(on) { for (const m of meshes) m.material = on ? glassMat : origMaterials.get(m)!; }, setExpression(s, t) { FacialAnimationEngine.apply(facialTargets, s, t); } };
  }

  private buildWingedOrAquatic(bp: CharacterIdentityBlueprint): RiggedCharacterInstance {
    const root = new THREE.Group();
    const scale = bp.heightMeters / 0.55;
    const meshes: THREE.Mesh[] = [];
    const origMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    const mat = this.matEngine.create({ category: 'organic', color: bp.surface.primaryColor, roughness: 0.45, seed: `${bp.id}-avian` });
    const add = (p: THREE.Object3D, m: THREE.Mesh) => { m.castShadow = m.receiveShadow = true; p.add(m); meshes.push(m); origMaterials.set(m, m.material); return m; };
    const hips = new THREE.Group(); hips.position.set(0, 0.35 * scale, 0); root.add(hips);
    const spine = new THREE.Group(); hips.add(spine);
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.11 * scale, 18, 14), mat); torso.scale.set(0.85, 0.9, 1.6); add(spine, torso);
    const head = new THREE.Group(); head.position.set(0, 0.08 * scale, 0.18 * scale); spine.add(head);
    add(head, new THREE.Mesh(new THREE.SphereGeometry(0.065 * scale, 16, 12), mat));
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.025 * scale, 0.07 * scale, 12), this.matEngine.create({ category: 'ceramic', color: '#E59A3C', seed: `${bp.id}-beak` }));
    beak.rotation.x = Math.PI / 2; beak.position.set(0, 0, 0.08 * scale); add(head, beak);
    for (const sx of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.36 * scale, 0.015 * scale, 0.14 * scale), mat);
      wing.position.set(sx * 0.22 * scale, 0.03 * scale, 0.02 * scale); add(spine, wing);
    }
    const restRotations = new Map<THREE.Object3D, THREE.Euler>(); const restPositions = new Map<THREE.Object3D, THREE.Vector3>();
    root.traverse((o) => { restRotations.set(o, o.rotation.clone()); restPositions.set(o, o.position.clone()); });
    const rig = new CharacterRig({ root, hips, spine, head, fingersL: [], fingersR: [], sockets: new Map([['head', head]]), bonesByName: new Map(), restRotations, restPositions });
    const facialTargets: FacialRigTargets = { headBone: head, morphMeshes: [], restRotations, restPositions };
    const glassMat = this.matEngine.create({ category: 'xray-glass', color: '#E6FAFF', opacity: 1.0 });
    root.userData.assetSource = 'procedural-primitive-fallback';
    root.userData.isPrimitivePlaceholder = true;
    return { id: bp.id, blueprint: bp, group: root, rig, facialTargets, meshes, assetSource: 'procedural-primitive-fallback', setXray(on) { for (const m of meshes) m.material = on ? glassMat : origMaterials.get(m)!; }, setExpression(s, t) { FacialAnimationEngine.apply(facialTargets, s, t); } };
  }

  private buildInsectOrMicrobe(bp: CharacterIdentityBlueprint): RiggedCharacterInstance {
    const root = new THREE.Group();
    const scale = bp.heightMeters / 0.1;
    const meshes: THREE.Mesh[] = [];
    const origMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    const mat = this.matEngine.create({ category: 'organic', color: bp.surface.primaryColor, clearcoat: 0.9, roughness: 0.28, seed: `${bp.id}-chitin` });
    const add = (p: THREE.Object3D, m: THREE.Mesh) => { m.castShadow = m.receiveShadow = true; p.add(m); meshes.push(m); origMaterials.set(m, m.material); return m; };
    const hips = new THREE.Group(); hips.position.set(0, 0.04 * scale, 0); root.add(hips);
    const spine = new THREE.Group(); hips.add(spine);
    add(spine, new THREE.Mesh(new THREE.SphereGeometry(0.03 * scale, 16, 12), mat)).scale.set(0.9, 0.8, 1.3);
    add(spine, new THREE.Mesh(new THREE.SphereGeometry(0.042 * scale, 16, 12), mat)).position.set(0, 0, -0.07 * scale);
    const head = new THREE.Group(); head.position.set(0, 0.005 * scale, 0.055 * scale); spine.add(head);
    add(head, new THREE.Mesh(new THREE.SphereGeometry(0.024 * scale, 14, 12), mat));
    for (const sx of [-1, 1]) for (const z of [-0.02, 0, 0.02]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.003 * scale, 0.04 * scale, 4, 8), mat);
      leg.position.set(sx * 0.035 * scale, -0.018 * scale, z * scale); leg.rotation.z = sx * 0.8; add(spine, leg);
    }
    const restRotations = new Map<THREE.Object3D, THREE.Euler>(); const restPositions = new Map<THREE.Object3D, THREE.Vector3>();
    root.traverse((o) => { restRotations.set(o, o.rotation.clone()); restPositions.set(o, o.position.clone()); });
    const rig = new CharacterRig({ root, hips, spine, head, fingersL: [], fingersR: [], sockets: new Map([['head', head]]), bonesByName: new Map(), restRotations, restPositions });
    const facialTargets: FacialRigTargets = { headBone: head, morphMeshes: [], restRotations, restPositions };
    const glassMat = this.matEngine.create({ category: 'xray-glass', color: '#E6FAFF', opacity: 1.0 });
    root.userData.assetSource = 'procedural-primitive-fallback';
    root.userData.isPrimitivePlaceholder = true;
    return { id: bp.id, blueprint: bp, group: root, rig, facialTargets, meshes, assetSource: 'procedural-primitive-fallback', setXray(on) { for (const m of meshes) m.material = on ? glassMat : origMaterials.get(m)!; }, setExpression(s, t) { FacialAnimationEngine.apply(facialTargets, s, t); } };
  }

  private buildVoxelCharacter(bp: CharacterIdentityBlueprint): RiggedCharacterInstance {
    const root = new THREE.Group();
    const scale = bp.heightMeters / 1.76;
    const meshes: THREE.Mesh[] = [];
    const origMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    const skinMat = this.matEngine.create({ category: 'plastic', color: bp.surface.primaryColor, roughness: 0.72, seed: `${bp.id}-vskin` });
    const topMat = this.matEngine.create({ category: 'plastic', color: bp.clothing.topColor, roughness: 0.78, seed: `${bp.id}-vtop` });
    const botMat = this.matEngine.create({ category: 'plastic', color: bp.clothing.bottomColor, roughness: 0.8, seed: `${bp.id}-vbot` });
    const add = (p: THREE.Object3D, m: THREE.Mesh) => { m.castShadow = m.receiveShadow = true; p.add(m); meshes.push(m); origMaterials.set(m, m.material); return m; };

    const hips = new THREE.Group(); hips.position.set(0, 0.88 * scale, 0); root.add(hips);
    const spine = new THREE.Group(); hips.add(spine);
    add(spine, new THREE.Mesh(new THREE.BoxGeometry(0.42 * scale, 0.56 * scale, 0.24 * scale), topMat)).position.y = 0.28 * scale;
    const head = new THREE.Group(); head.position.set(0, 0.58 * scale, 0); spine.add(head);
    add(head, new THREE.Mesh(new THREE.BoxGeometry(0.36 * scale, 0.36 * scale, 0.36 * scale), skinMat)).position.y = 0.18 * scale;
    const mkVoxelLimb = (parent: THREE.Object3D, pos: [number, number, number], w: number, h: number, m: THREE.Material, sx: 1 | -1): LimbIKChain => {
      const upper = new THREE.Group(); upper.position.set(...pos); parent.add(upper);
      add(upper, new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.5, w), m)).position.y = -h * 0.25;
      const lower = new THREE.Group(); lower.position.set(0, -h * 0.5, 0); upper.add(lower);
      add(lower, new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.5, w), m)).position.y = -h * 0.25;
      const end = new THREE.Group(); end.position.set(0, -h * 0.5, 0); lower.add(end);
      return { upper, lower, end, defaultPoleOffset: new THREE.Vector3(sx * 0.2, -0.3, 0.2), sideSign: sx };
    };
    const armL = mkVoxelLimb(spine, [0.3 * scale, 0.54 * scale, 0], 0.16 * scale, 0.56 * scale, skinMat, 1);
    const armR = mkVoxelLimb(spine, [-0.3 * scale, 0.54 * scale, 0], 0.16 * scale, 0.56 * scale, skinMat, -1);
    const legL = mkVoxelLimb(hips, [0.11 * scale, 0, 0], 0.18 * scale, 0.84 * scale, botMat, 1);
    const legR = mkVoxelLimb(hips, [-0.11 * scale, 0, 0], 0.18 * scale, 0.84 * scale, botMat, -1);

    const restRotations = new Map<THREE.Object3D, THREE.Euler>(); const restPositions = new Map<THREE.Object3D, THREE.Vector3>();
    root.traverse((o) => { restRotations.set(o, o.rotation.clone()); restPositions.set(o, o.position.clone()); });
    const rig = new CharacterRig({ root, hips, spine, head, armL, armR, legL, legR, fingersL: [], fingersR: [], sockets: new Map([['handL', armL.end], ['handR', armR.end], ['head', head]]), bonesByName: new Map(), restRotations, restPositions });
    const facialTargets: FacialRigTargets = { headBone: head, morphMeshes: [], restRotations, restPositions };
    const glassMat = this.matEngine.create({ category: 'xray-glass', color: '#E6FAFF', opacity: 1.0 });
    return { id: bp.id, blueprint: bp, group: root, rig, facialTargets, meshes, setXray(on) { for (const m of meshes) m.material = on ? glassMat : origMaterials.get(m)!; }, setExpression(s, t) { FacialAnimationEngine.apply(facialTargets, s, t); } };
  }

  private buildStickFigure(bp: CharacterIdentityBlueprint): RiggedCharacterInstance {
    const root = new THREE.Group();
    const scale = bp.heightMeters / 1.76;
    const meshes: THREE.Mesh[] = [];
    const origMaterials = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    const mat = this.matEngine.create({ category: 'rubber', color: bp.surface.primaryColor, roughness: 0.5, seed: `${bp.id}-stick` });
    const add = (p: THREE.Object3D, m: THREE.Mesh) => { m.castShadow = m.receiveShadow = true; p.add(m); meshes.push(m); origMaterials.set(m, m.material); return m; };
    const hips = new THREE.Group(); hips.position.set(0, 0.9 * scale, 0); root.add(hips);
    const spine = new THREE.Group(); hips.add(spine);
    add(spine, new THREE.Mesh(new THREE.CapsuleGeometry(0.02 * scale, 0.5 * scale, 6, 12), mat)).position.y = 0.25 * scale;
    const head = new THREE.Group(); head.position.set(0, 0.56 * scale, 0); spine.add(head);
    add(head, new THREE.Mesh(new THREE.SphereGeometry(0.11 * scale, 18, 14), mat)).position.y = 0.11 * scale;
    const mkStickLimb = (p: THREE.Object3D, pos: [number, number, number], l1: number, l2: number, sx: 1 | -1): LimbIKChain => {
      const upper = new THREE.Group(); upper.position.set(...pos); p.add(upper);
      add(upper, new THREE.Mesh(new THREE.CapsuleGeometry(0.016 * scale, l1, 4, 10), mat)).position.y = -l1 * 0.5;
      const lower = new THREE.Group(); lower.position.set(0, -l1, 0); upper.add(lower);
      add(lower, new THREE.Mesh(new THREE.CapsuleGeometry(0.015 * scale, l2, 4, 10), mat)).position.y = -l2 * 0.5;
      const end = new THREE.Group(); end.position.set(0, -l2, 0); lower.add(end);
      return { upper, lower, end, defaultPoleOffset: new THREE.Vector3(sx * 0.2, -0.3, 0.2), sideSign: sx };
    };
    const armL = mkStickLimb(spine, [0.16 * scale, 0.48 * scale, 0], 0.28 * scale, 0.26 * scale, 1);
    const armR = mkStickLimb(spine, [-0.16 * scale, 0.48 * scale, 0], 0.28 * scale, 0.26 * scale, -1);
    const legL = mkStickLimb(hips, [0.09 * scale, 0, 0], 0.43 * scale, 0.42 * scale, 1);
    const legR = mkStickLimb(hips, [-0.09 * scale, 0, 0], 0.43 * scale, 0.42 * scale, -1);

    const restRotations = new Map<THREE.Object3D, THREE.Euler>(); const restPositions = new Map<THREE.Object3D, THREE.Vector3>();
    root.traverse((o) => { restRotations.set(o, o.rotation.clone()); restPositions.set(o, o.position.clone()); });
    const rig = new CharacterRig({ root, hips, spine, head, armL, armR, legL, legR, fingersL: [], fingersR: [], sockets: new Map([['handL', armL.end], ['handR', armR.end], ['head', head]]), bonesByName: new Map(), restRotations, restPositions });
    const facialTargets: FacialRigTargets = { headBone: head, morphMeshes: [], restRotations, restPositions };
    const glassMat = this.matEngine.create({ category: 'xray-glass', color: '#E6FAFF', opacity: 1.0 });
    return { id: bp.id, blueprint: bp, group: root, rig, facialTargets, meshes, setXray(on) { for (const m of meshes) m.material = on ? glassMat : origMaterials.get(m)!; }, setExpression(s, t) { FacialAnimationEngine.apply(facialTargets, s, t); } };
  }
}
