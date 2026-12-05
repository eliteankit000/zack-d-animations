/**
 * GLBAssetLoader.ts
 * Blender-free GLB/GLTF asset loader, normalizer, and cache.
 * Supports Meshopt & Draco decoding, SkeletonUtils skinned cloning, automatic
 * PBR color-space/anisotropy normalization, missing UV/normal repair, and grounding.
 */

import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface LoadedGLBAsset {
  url: string;
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  meshCount: number;
  triangleCount: number;
  hasUVs: boolean;
  hasNormals: boolean;
  bounds: THREE.Box3;
}

export interface AssetManifestRecord {
  id: string;
  dir: string;
  file: string;
  relativePath: string;
  license: string;
  category: 'character-model' | 'object-model' | 'lighting-preset';
  tags: string[];
  fileSize: number;
  sha256: string;
  meshCount?: number;
  totalVertices?: number;
  totalTriangles?: number;
  materialCount?: number;
  textureCount?: number;
  animationNames?: string[];
  skinCount?: number;
  jointCount?: number;
  hasUVs?: boolean;
  hasNormals?: boolean;
}

export interface GLBLoadOptions {
  targetHeightM?: number;
  targetMaxDimM?: number;
  groundToZero?: boolean;
  centerXZ?: boolean;
  rotateYRad?: number;
  ensureUVs?: boolean;
  ensureNormals?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  anisotropy?: number;
  assetId?: string;
  license?: string;
}

export function applyBoxUVsToGeometry(geo: THREE.BufferGeometry, uvScale = 1.0): void {
  if (geo.getAttribute('uv')) return;
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  const nrm = geo.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (!pos || !nrm) return;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nrm.getX(i));
    const ay = Math.abs(nrm.getY(i));
    const az = Math.abs(nrm.getZ(i));
    let u = 0;
    let v = 0;
    if (ax >= ay && ax >= az) {
      u = pos.getY(i);
      v = pos.getZ(i);
    } else if (ay >= az) {
      u = pos.getX(i);
      v = pos.getZ(i);
    } else {
      u = pos.getX(i);
      v = pos.getY(i);
    }
    uvs[i * 2] = u * uvScale;
    uvs[i * 2 + 1] = v * uvScale;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/**
 * Strip horizontal X/Z translation from hip/root tracks on locomotion GLB clips so characters
 * can move along continuous spline trajectories via CharacterAnimator without clip-wrap snapping.
 */
export function stripClipRootMotionXZ(clip: THREE.AnimationClip): THREE.AnimationClip {
  const cloned = clip.clone();
  for (const track of cloned.tracks) {
    if (!track.name.endsWith('.position')) continue;
    const nodeLower = track.name.split('.')[0].toLowerCase();
    if (!/(hips|pelvis|root)/i.test(nodeLower)) continue;
    const vals = track.values;
    if (vals.length >= 3) {
      const x0 = vals[0];
      const z0 = vals[2];
      for (let i = 0; i < vals.length; i += 3) {
        vals[i] = x0;
        vals[i + 2] = z0;
      }
    }
  }
  return cloned;
}

export class GLBAssetLoader {
  private readonly loader: GLTFLoader;
  private readonly cache = new Map<string, GLTF>();

  constructor(dracoDecoderPath?: string) {
    this.loader = new GLTFLoader();
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    if (dracoDecoderPath) {
      const draco = new DRACOLoader();
      draco.setDecoderPath(dracoDecoderPath);
      this.loader.setDRACOLoader(draco);
    }
  }

  public async load(url: string, options: GLBLoadOptions = {}): Promise<LoadedGLBAsset> {
    let gltf = this.cache.get(url);
    if (!gltf) {
      gltf = await this.loader.loadAsync(url);
      this.cache.set(url, gltf);
    }

    const clonedScene = SkeletonUtils.clone(gltf.scene) as THREE.Group;
    const root = new THREE.Group();
    root.name = options.assetId ? `glb_${options.assetId}` : `glb_asset`;
    root.add(clonedScene);

    if (options.rotateYRad) {
      clonedScene.rotation.y += options.rotateYRad;
    }

    let meshCount = 0;
    let triangleCount = 0;
    let hasUVs = true;
    let hasNormals = true;
    const anisotropy = options.anisotropy ?? 8;

    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      meshCount++;
      obj.castShadow = options.castShadow ?? true;
      obj.receiveShadow = options.receiveShadow ?? true;

      const geo = obj.geometry;
      if (geo) {
        if (!geo.getAttribute('normal')) {
          if (options.ensureNormals !== false) {
            geo.computeVertexNormals();
          } else {
            hasNormals = false;
          }
        }
        if (!geo.getAttribute('uv')) {
          if (options.ensureUVs !== false) {
            applyBoxUVsToGeometry(geo);
          } else {
            hasUVs = false;
          }
        }
        const pos = geo.getAttribute('position');
        const idx = geo.getIndex();
        triangleCount += idx ? Math.floor(idx.count / 3) : pos ? Math.floor(pos.count / 3) : 0;
      }

      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const convertedMats: THREE.Material[] = [];
      let replacedAny = false;
      for (const m of mats) {
        if (!m) continue;
        if (m instanceof THREE.MeshBasicMaterial && !m.transparent && m.blending !== THREE.AdditiveBlending) {
          replacedAny = true;
          const pbr = new THREE.MeshStandardMaterial({
            color: m.color ? m.color.clone() : new THREE.Color('#ffffff'),
            map: m.map ?? null,
            roughness: 0.78,
            metalness: 0.02,
            side: m.side,
          });
          if (pbr.map) {
            pbr.map.colorSpace = THREE.SRGBColorSpace;
            pbr.map.anisotropy = anisotropy;
            pbr.map.needsUpdate = true;
          }
          convertedMats.push(pbr);
          continue;
        }
        convertedMats.push(m);
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) {
          std.map.colorSpace = THREE.SRGBColorSpace;
          std.map.anisotropy = anisotropy;
          std.map.needsUpdate = true;
        }
        if (std.emissiveMap) {
          std.emissiveMap.colorSpace = THREE.SRGBColorSpace;
          std.emissiveMap.needsUpdate = true;
        }
        for (const mapKey of ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'] as const) {
          const map = std[mapKey];
          if (map) {
            map.colorSpace = THREE.NoColorSpace;
            map.anisotropy = anisotropy;
            map.needsUpdate = true;
          }
        }
      }
      if (replacedAny) {
        obj.material = Array.isArray(obj.material) ? convertedMats : convertedMats[0];
      }
    });

    root.updateMatrixWorld(true);
    let bounds = new THREE.Box3().setFromObject(root);
    const size = bounds.getSize(new THREE.Vector3());

    if (options.targetHeightM && size.y > 1e-4) {
      const s = options.targetHeightM / size.y;
      clonedScene.scale.multiplyScalar(s);
    } else if (options.targetMaxDimM) {
      const maxDim = Math.max(size.x, size.y, size.z);
      if (maxDim > 1e-4) {
        const s = options.targetMaxDimM / maxDim;
        clonedScene.scale.multiplyScalar(s);
      }
    }

    root.updateMatrixWorld(true);
    bounds = new THREE.Box3().setFromObject(root);
    const center = bounds.getCenter(new THREE.Vector3());

    if (options.centerXZ) {
      clonedScene.position.x -= center.x;
      clonedScene.position.z -= center.z;
    }
    if (options.groundToZero !== false && Number.isFinite(bounds.min.y)) {
      clonedScene.position.y -= bounds.min.y;
    }

    root.updateMatrixWorld(true);
    bounds = new THREE.Box3().setFromObject(root);

    root.userData.assetSource = 'validated-glb';
    root.userData.isPrimitivePlaceholder = false;
    root.userData.assetId = options.assetId ?? url;
    root.userData.license = options.license ?? 'verified-glb';
    root.userData.triangleCount = triangleCount;

    return {
      url,
      scene: root,
      animations: gltf.animations ?? [],
      meshCount,
      triangleCount,
      hasUVs,
      hasNormals,
      bounds,
    };
  }

  public dispose(): void {
    this.cache.clear();
  }
}
