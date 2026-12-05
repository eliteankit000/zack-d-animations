/**
 * ShadowEngine.ts
 * Configures crisp, artifact-free soft shadow mapping tightly fitted around the active focal target,
 * plus subtle contact-shadow discs under grounded characters/objects.
 */

import * as THREE from 'three';

export interface ShadowConfig {
  mapSize: 1024 | 2048 | 4096;
  frustumHalfSize: number;
  bias: number;
  normalBias: number;
  radius: number;
}

export class ShadowEngine {
  public static configureRenderer(renderer: THREE.WebGLRenderer): void {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  public static configureKeyLight(light: THREE.DirectionalLight, cfg: Partial<ShadowConfig> = {}): void {
    const mapSize = cfg.mapSize ?? 2048;
    const half = cfg.frustumHalfSize ?? 6.5;
    light.castShadow = true;
    light.shadow.mapSize.set(mapSize, mapSize);
    light.shadow.bias = cfg.bias ?? -0.00035;
    light.shadow.normalBias = cfg.normalBias ?? 0.02;
    light.shadow.radius = cfg.radius ?? 4;
    light.shadow.camera.left = -half;
    light.shadow.camera.right = half;
    light.shadow.camera.top = half;
    light.shadow.camera.bottom = -half;
    light.shadow.camera.near = 0.2;
    light.shadow.camera.far = 48;
    light.shadow.camera.updateProjectionMatrix();
  }

  /** Re-center directional shadow frustum cleanly around the active camera target for consistent texel density. */
  public static focusShadowOnTarget(
    light: THREE.DirectionalLight,
    targetWorld: THREE.Vector3,
    sunOffset = new THREE.Vector3(6, 10, 7)
  ): void {
    light.position.copy(targetWorld).add(sunOffset);
    light.target.position.copy(targetWorld);
    light.target.updateMatrixWorld();
  }

  /** Create a soft radial contact-shadow decal mesh for grounding characters/objects visually. */
  public static createContactShadow(radius = 0.45, opacity = 0.36): THREE.Mesh {
    const size = 128;
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (x / (size - 1)) * 2 - 1;
        const dy = (y / (size - 1)) * 2 - 1;
        const r = Math.hypot(dx, dy);
        const a = Math.max(0, 1 - r);
        const alpha = Math.pow(a, 2.2) * opacity;
        const idx = (y * size + x) * 4;
        data[idx] = 10;
        data[idx + 1] = 14;
        data[idx + 2] = 18;
        data[idx + 3] = Math.round(alpha * 255);
      }
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.needsUpdate = true;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2).rotateX(-Math.PI / 2), mat);
    mesh.position.y = 0.002;
    mesh.renderOrder = 1;
    return mesh;
  }
}
