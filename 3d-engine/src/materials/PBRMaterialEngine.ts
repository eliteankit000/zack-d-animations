/**
 * PBRMaterialEngine.ts
 * Physically based material system enforcing category-specific optical and surface response.
 * Never applies identical material parameters across unrelated categories (skin vs metal vs glass vs fabric vs wood vs stone vs water vs organic).
 */

import * as THREE from 'three';
import { TextureEngine, TextureResolution, TextureSurfaceKind } from './TextureEngine.js';
import { createMedicalGlassShader } from './ShaderLibrary.js';

export type MaterialCategory =
  | 'skin'
  | 'metal'
  | 'brushed-metal'
  | 'glass'
  | 'xray-glass'
  | 'fabric'
  | 'organic'
  | 'organ-wet'
  | 'wood'
  | 'stone'
  | 'plaster'
  | 'water'
  | 'plastic'
  | 'ceramic'
  | 'rubber'
  | 'foliage'
  | 'soil'
  | 'emissive'
  | 'clay';

export interface PBRMaterialSpec {
  category: MaterialCategory;
  color: string;
  secondaryColor?: string;
  roughness?: number;
  metalness?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  transmission?: number;
  ior?: number;
  thickness?: number;
  sheen?: number;
  sheenColor?: string;
  sheenRoughness?: number;
  anisotropy?: number;
  attenuationColor?: string;
  attenuationDistance?: number;
  emissive?: string;
  emissiveIntensity?: number;
  opacity?: number;
  transparent?: boolean;
  displacementScale?: number;
  normalScale?: number;
  textureResolution?: TextureResolution;
  repeat?: [number, number];
  wear?: number;
  seed?: string;
  doubleSide?: boolean;
}

const CATEGORY_SURFACE_MAP: Record<MaterialCategory, TextureSurfaceKind> = {
  skin: 'skin',
  metal: 'metal-scratched',
  'brushed-metal': 'metal-brushed',
  glass: 'glass',
  'xray-glass': 'glass',
  fabric: 'fabric-weave',
  organic: 'organic-porous',
  'organ-wet': 'organic-wet',
  wood: 'wood',
  stone: 'stone',
  plaster: 'concrete-plaster',
  water: 'water',
  plastic: 'plastic-matte',
  ceramic: 'clay',
  rubber: 'rubber',
  foliage: 'organic-fibre',
  soil: 'terrain-forest',
  emissive: 'clay',
  clay: 'clay',
};

export class PBRMaterialEngine {
  private readonly textures: TextureEngine;

  constructor(textures = new TextureEngine()) {
    this.textures = textures;
  }

  public getTextureEngine(): TextureEngine {
    return this.textures;
  }

  public create(spec: PBRMaterialSpec): THREE.Material {
    if (spec.category === 'xray-glass') {
      return createMedicalGlassShader(spec.color, spec.opacity ?? 1.0);
    }

    const surfaceKind = CATEGORY_SURFACE_MAP[spec.category];
    const tex = this.textures.getOrBuild({
      kind: surfaceKind,
      baseHex: spec.color,
      secondaryHex: spec.secondaryColor,
      resolution: spec.textureResolution ?? 1024,
      repeat: spec.repeat ?? [1, 1],
      wear: spec.wear ?? (spec.category === 'plastic' ? 0.1 : 0.55),
      seed: spec.seed ?? `${spec.category}:${spec.color}`,
    });

    const params: THREE.MeshPhysicalMaterialParameters = {
      color: new THREE.Color('#ffffff'), // albedo map carries the base + micro-variation
      map: tex.albedoMap,
      normalMap: tex.normalMap,
      roughnessMap: tex.roughnessMap,
      aoMap: tex.aoMap,
      aoMapIntensity: 0.75,
      side: spec.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    };

    switch (spec.category) {
      case 'skin':
        params.roughness = spec.roughness ?? 0.62;
        params.metalness = 0.0;
        params.sheen = spec.sheen ?? 0.38;
        params.sheenRoughness = spec.sheenRoughness ?? 0.68;
        params.sheenColor = new THREE.Color(spec.sheenColor ?? '#F5BCA4');
        params.clearcoat = spec.clearcoat ?? 0.02;
        params.clearcoatRoughness = spec.clearcoatRoughness ?? 0.7;
        params.ior = 1.4;
        params.thickness = spec.thickness ?? 0.015;
        params.attenuationColor = new THREE.Color(spec.attenuationColor ?? '#D95E4A');
        params.attenuationDistance = spec.attenuationDistance ?? 0.012;
        params.normalScale = new THREE.Vector2(spec.normalScale ?? 0.65, spec.normalScale ?? 0.65);
        break;

      case 'metal':
      case 'brushed-metal':
        params.roughness = spec.roughness ?? (spec.category === 'brushed-metal' ? 0.28 : 0.34);
        params.metalness = spec.metalness ?? 0.96;
        params.metalnessMap = tex.metallicMap;
        params.anisotropy = spec.anisotropy ?? (spec.category === 'brushed-metal' ? 0.72 : 0.18);
        params.clearcoat = spec.clearcoat ?? 0.12;
        params.clearcoatRoughness = 0.25;
        params.normalScale = new THREE.Vector2(spec.normalScale ?? 0.45, spec.normalScale ?? 0.45);
        break;

      case 'glass':
        params.color = new THREE.Color(spec.color);
        params.map = null;
        params.roughness = spec.roughness ?? 0.04;
        params.metalness = 0.0;
        params.transmission = spec.transmission ?? 0.92;
        params.ior = spec.ior ?? 1.51;
        params.thickness = spec.thickness ?? 0.02;
        params.clearcoat = 0.85;
        params.clearcoatRoughness = 0.03;
        params.transparent = true;
        params.opacity = spec.opacity ?? 1.0;
        params.normalScale = new THREE.Vector2(0.08, 0.08);
        break;

      case 'fabric':
        params.roughness = spec.roughness ?? 0.88;
        params.metalness = 0.0;
        params.clearcoat = 0.0;
        params.sheen = spec.sheen ?? 0.78;
        params.sheenRoughness = spec.sheenRoughness ?? 0.82;
        params.sheenColor = new THREE.Color(spec.sheenColor ?? '#EAE6E0');
        params.normalScale = new THREE.Vector2(spec.normalScale ?? 0.78, spec.normalScale ?? 0.78);
        break;

      case 'organ-wet':
      case 'organic':
        params.roughness = spec.roughness ?? (spec.category === 'organ-wet' ? 0.28 : 0.48);
        params.metalness = 0.0;
        params.clearcoat = spec.clearcoat ?? (spec.category === 'organ-wet' ? 0.95 : 0.35);
        params.clearcoatRoughness = spec.clearcoatRoughness ?? 0.16;
        params.sheen = spec.sheen ?? 0.45;
        params.sheenColor = new THREE.Color(spec.sheenColor ?? '#FFD2D8');
        params.ior = 1.38;
        params.normalScale = new THREE.Vector2(spec.normalScale ?? 0.45, spec.normalScale ?? 0.45);
        break;

      case 'wood':
        params.roughness = spec.roughness ?? 0.62;
        params.metalness = 0.0;
        params.clearcoat = spec.clearcoat ?? 0.15;
        params.clearcoatRoughness = 0.42;
        params.normalScale = new THREE.Vector2(spec.normalScale ?? 0.6, spec.normalScale ?? 0.6);
        break;

      case 'plaster':
        params.roughness = spec.roughness ?? 0.90;
        params.metalness = 0.0;
        params.clearcoat = 0.0;
        params.aoMapIntensity = 0.3;
        params.normalScale = new THREE.Vector2(spec.normalScale ?? 0.25, spec.normalScale ?? 0.25);
        break;

      case 'stone':
      case 'soil':
        params.roughness = spec.roughness ?? 0.88;
        params.metalness = 0.0;
        params.normalScale = new THREE.Vector2(spec.normalScale ?? 0.85, spec.normalScale ?? 0.85);
        if (spec.displacementScale) {
          params.displacementMap = tex.heightMap;
          params.displacementScale = spec.displacementScale;
        }
        break;

      case 'water':
        params.roughness = spec.roughness ?? 0.05;
        params.metalness = 0.0;
        params.transmission = spec.transmission ?? 0.88;
        params.ior = 1.333;
        params.thickness = spec.thickness ?? 0.45;
        params.attenuationColor = new THREE.Color(spec.attenuationColor ?? '#1B7B94');
        params.attenuationDistance = spec.attenuationDistance ?? 1.8;
        params.transparent = true;
        params.opacity = spec.opacity ?? 0.92;
        params.normalScale = new THREE.Vector2(0.45, 0.45);
        break;

      case 'foliage':
        params.roughness = spec.roughness ?? 1.0;
        params.metalness = 0.0;
        params.sheen = spec.sheen ?? 0.08;
        params.sheenColor = new THREE.Color('#8CB46A');
        params.clearcoat = 0.0;
        params.side = THREE.DoubleSide;
        params.normalScale = new THREE.Vector2(0.45, 0.45);
        break;

      case 'ceramic':
        params.roughness = spec.roughness ?? 0.18;
        params.metalness = 0.0;
        params.clearcoat = 1.0;
        params.clearcoatRoughness = 0.06;
        params.ior = 1.52;
        params.normalScale = new THREE.Vector2(0.15, 0.15);
        break;

      case 'rubber':
        params.roughness = spec.roughness ?? 0.86;
        params.metalness = 0.0;
        params.clearcoat = 0.0;
        params.normalScale = new THREE.Vector2(0.45, 0.45);
        break;

      case 'emissive':
        params.roughness = spec.roughness ?? 0.3;
        params.emissive = new THREE.Color(spec.emissive ?? spec.color);
        params.emissiveIntensity = spec.emissiveIntensity ?? 1.2;
        break;

      case 'plastic':
        params.roughness = spec.roughness ?? 0.56;
        params.metalness = spec.metalness ?? 0.0;
        params.clearcoat = spec.clearcoat ?? 0.08;
        params.clearcoatRoughness = 0.45;
        params.normalScale = new THREE.Vector2(spec.normalScale ?? 0.25, spec.normalScale ?? 0.25);
        break;

      case 'clay':
      default:
        params.roughness = spec.roughness ?? 0.68;
        params.metalness = spec.metalness ?? 0.0;
        params.clearcoat = spec.clearcoat ?? 0.0;
        params.normalScale = new THREE.Vector2(spec.normalScale ?? 0.35, spec.normalScale ?? 0.35);
        break;
    }

    if (spec.emissive && spec.category !== 'emissive') {
      params.emissive = new THREE.Color(spec.emissive);
      params.emissiveIntensity = spec.emissiveIntensity ?? 0.2;
    }
    if (spec.opacity != null && spec.opacity < 1.0) {
      params.transparent = true;
      params.opacity = spec.opacity;
    }

    const mat = new THREE.MeshPhysicalMaterial(params);
    mat.userData.pbrCategory = spec.category;
    mat.userData.pbrSpec = { ...spec };
    return mat;
  }
}
