/**
 * PhotoPBRTextureLoader.ts
 * Loads CC0 PolyHaven 1K photogrammetry diffuse, OpenGL normal, and roughness maps from
 * `assets/shared/textures/<id>/` in browser environments while preserving offline Node fallback.
 */

import * as THREE from 'three';

export interface LoadedPBRTextureBundle {
  map: THREE.Texture;
  normalMap?: THREE.Texture;
  roughnessMap?: THREE.Texture;
}

const loaderCache = new Map<string, Promise<LoadedPBRTextureBundle | null>>();

function loadTextureSafe(loader: THREE.TextureLoader, url: string, srgb: boolean, repeat: [number, number]): Promise<THREE.Texture | null> {
  return new Promise((resolve) => {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeat[0], repeat[1]);
        tex.anisotropy = 8;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      () => resolve(null)
    );
  });
}

export class PhotoPBRTextureLoader {
  /**
   * Attempts to load real diffuse/normal/roughness maps for a PolyHaven texture pack and
   * applies them onto an existing MeshStandardMaterial or MeshPhysicalMaterial.
   */
  public static async applyToMaterial(
    assetBaseUrl: string,
    textureId: string,
    material: THREE.Material,
    options: {
      repeat?: [number, number];
      tintHex?: string;
      normalScale?: number;
      roughness?: number;
    } = {}
  ): Promise<boolean> {
    const canFetch =
      typeof window !== 'undefined' || assetBaseUrl.startsWith('http://') || assetBaseUrl.startsWith('https://');
    if (!canFetch) return false;

    const repeat = options.repeat ?? [1, 1];
    const cacheKey = `${assetBaseUrl}|${textureId}|${repeat.join('x')}`;
    let pending = loaderCache.get(cacheKey);
    if (!pending) {
      const loader = new THREE.TextureLoader();
      const dir = `${assetBaseUrl}/textures/${textureId}`;
      pending = Promise.all([
        loadTextureSafe(loader, `${dir}/diff.jpg`, true, repeat),
        loadTextureSafe(loader, `${dir}/nor.jpg`, false, repeat),
        loadTextureSafe(loader, `${dir}/rough.jpg`, false, repeat),
      ]).then(([map, normalMap, roughnessMap]) => {
        if (!map) return null;
        return {
          map,
          normalMap: normalMap ?? undefined,
          roughnessMap: roughnessMap ?? undefined,
        };
      });
      loaderCache.set(cacheKey, pending);
    }

    const bundle = await pending;
    if (!bundle) return false;

    const std = material as THREE.MeshPhysicalMaterial;
    std.map = bundle.map;
    if (bundle.normalMap) {
      std.normalMap = bundle.normalMap;
      const ns = options.normalScale ?? 0.72;
      std.normalScale = new THREE.Vector2(ns, ns);
    }
    if (bundle.roughnessMap) {
      std.roughnessMap = bundle.roughnessMap;
    }
    if (options.tintHex) {
      std.color.set(options.tintHex);
    } else {
      std.color.set('#ffffff');
    }
    if (options.roughness != null) {
      std.roughness = options.roughness;
    }
    std.needsUpdate = true;
    return true;
  }
}
