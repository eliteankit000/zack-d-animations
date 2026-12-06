/**
 * RenderManager.ts
 * Manages Three.js WebGLRenderer lifecycle, safe hardware target sizing,
 * HDRI/shadows initialization, post-processing EffectComposer, and frame pixel readback.
 */

import * as THREE from 'three';
import { ColorManager } from '../lighting/ColorManager.js';
import type { WorldEngine } from '../core/WorldEngine.js';
import { createPostProcessingPipeline, type PostPipelineHandles } from './PostProcessing.js';
import {
  getQualityProfile,
  resolveSafeDimensions,
  type QualityProfile,
  type QualityTier,
} from './QualityProfiles.js';

export interface RenderManagerOptions {
  canvas?: HTMLCanvasElement;
  tier?: QualityTier;
  fps?: 30 | 60;
  width?: number;
  height?: number;
  preserveDrawingBuffer?: boolean;
  usePostProcessing?: boolean;
}

export class RenderManager {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly profile: QualityProfile;
  public readonly width: number;
  public readonly height: number;
  public readonly clampedByHardware: boolean;
  public readonly clampReason?: string;
  private pipeline?: PostPipelineHandles;
  private readonly usePost: boolean;
  private disposed = false;

  constructor(world: WorldEngine, options: RenderManagerOptions = {}) {
    this.profile = getQualityProfile(options.tier ?? 'STANDARD', {
      aspectRatio: world.style.aspectRatio,
      fps: options.fps,
    });
    if (options.width && options.height) {
      this.profile = { ...this.profile, width: options.width, height: options.height };
    }

    this.renderer = new THREE.WebGLRenderer({
      canvas: options.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: options.preserveDrawingBuffer ?? true,
    });
    this.renderer.setPixelRatio(1);

    const safe = resolveSafeDimensions(this.renderer, this.profile);
    this.width = safe.width;
    this.height = safe.height;
    this.clampedByHardware = safe.clampedByHardware;
    this.clampReason = safe.reason;

    this.renderer.setSize(this.width, this.height, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = true;
    ColorManager.configureRenderer(this.renderer, world.style);

    world.initGraphics(this.renderer);
    world.cameraDirector.camera.aspect = this.width / Math.max(1, this.height);
    world.cameraDirector.camera.updateProjectionMatrix();

    this.usePost = options.usePostProcessing ?? true;
    if (this.usePost) {
      this.pipeline = createPostProcessingPipeline(
        this.renderer,
        world.scene,
        world.cameraDirector.camera,
        this.width,
        this.height,
        this.profile,
        world.style
      );
    }
  }

  public renderWorld(world: WorldEngine, focusDistanceM: number, aperture: number, maxBlur: number, timeSec: number): void {
    if (this.disposed) return;
    if (this.pipeline) {
      this.pipeline.updateFocus(focusDistanceM, aperture, maxBlur);
      this.pipeline.updateTime(timeSec);
      this.pipeline.composer.render();
    } else {
      this.renderer.render(world.scene, world.cameraDirector.camera);
    }
  }

  /**
   * Read top-to-bottom RGBA bytes directly from WebGL drawing buffer.
   */
  public readTopDownRGBA(): Uint8Array {
    const gl = this.renderer.getContext();
    const raw = new Uint8Array(this.width * this.height * 4);
    gl.readPixels(0, 0, this.width, this.height, gl.RGBA, gl.UNSIGNED_BYTE, raw);

    // Flip vertically from bottom-up WebGL convention to top-down image convention
    const rowBytes = this.width * 4;
    const flipped = new Uint8Array(raw.length);
    for (let y = 0; y < this.height; y++) {
      const srcStart = (this.height - 1 - y) * rowBytes;
      flipped.set(raw.subarray(srcStart, srcStart + rowBytes), y * rowBytes);
    }
    return flipped;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.pipeline?.dispose();
    this.renderer.dispose();
  }
}
