/**
 * TiledRenderer.ts
 * Deterministic seam-free 4K/8K tiled rendering via PerspectiveCamera.setViewOffset(),
 * sequential iGPU-safe tile evaluation, and CloudRenderBackend abstraction.
 */

import * as THREE from 'three';
import type { WorldEngine } from '../core/WorldEngine.js';
import { createPostProcessingPipeline, type PostPipelineHandles } from './PostProcessing.js';
import { getQualityProfile, type QualityTier } from './QualityProfiles.js';

export interface TiledRenderResult {
  width: number;
  height: number;
  cols: number;
  rows: number;
  tileWidth: number;
  tileHeight: number;
  rgba: Uint8Array;
  elapsedMs: number;
}

export interface RenderBackend {
  readonly id: string;
  readonly kind: 'local-webgl' | 'cloud-gpu';
  renderFrameRGBA(world: WorldEngine, frame: number, width: number, height: number): Promise<Uint8Array>;
  dispose(): void;
}

export class CloudRenderAdapter implements RenderBackend {
  public readonly id: string;
  public readonly kind = 'cloud-gpu' as const;
  private readonly endpointUrl: string;

  constructor(endpointUrl: string, id = 'external-cloud-gpu') {
    this.endpointUrl = endpointUrl;
    this.id = id;
  }

  public async renderFrameRGBA(_world: WorldEngine, frame: number, width: number, height: number): Promise<Uint8Array> {
    throw new Error(
      `CloudRenderAdapter (${this.endpointUrl}) requires an external GPU worker session for frame ${frame} (${width}x${height}).`
    );
  }

  public dispose(): void {}
}

export class TiledRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly tier: QualityTier;

  constructor(renderer: THREE.WebGLRenderer, tier: QualityTier = 'MASTER') {
    this.renderer = renderer;
    this.tier = tier;
  }

  /**
   * Open a reusable multi-frame tiled render pipeline so 4K/8K sequences
   * do not reallocate EffectComposer / WebGLRenderTarget buffers on every frame.
   */
  public openSequenceSession(
    world: WorldEngine,
    fullWidth: number,
    fullHeight: number,
    cols: number,
    rows: number
  ): {
    tileWidth: number;
    tileHeight: number;
    beginFrame: (frame: number) => void;
    renderTile: (col: number, row: number) => { offsetX: number; offsetY: number; copyW: number; copyH: number };
    dispose: () => void;
  } {
    const tileW = Math.ceil(fullWidth / cols);
    const tileH = Math.ceil(fullHeight / rows);
    const isMultiTile = cols > 1 || rows > 1;

    this.renderer.setPixelRatio(1);
    this.renderer.setSize(tileW, tileH, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    world.initGraphics(this.renderer);

    const baseProfile = getQualityProfile(this.tier, { aspectRatio: world.style.aspectRatio });
    const tileProfile = {
      ...baseProfile,
      width: tileW,
      height: tileH,
      enableAO: isMultiTile ? false : baseProfile.enableAO,
      enableDOF: isMultiTile ? false : baseProfile.enableDOF,
      enableBloom: baseProfile.enableBloom,
      msaaSamples: Math.min(4, baseProfile.msaaSamples),
    };

    const cam = world.cameraDirector.camera;
    const prevAspect = cam.aspect;
    cam.aspect = fullWidth / Math.max(1, fullHeight);
    cam.updateProjectionMatrix();

    const post: PostPipelineHandles = createPostProcessingPipeline(
      this.renderer,
      world.scene,
      cam,
      tileW,
      tileH,
      tileProfile,
      world.style
    );
    const gl = this.renderer.getContext();
    let evalRes = world.evaluateFrame(0, this.renderer);

    return {
      tileWidth: tileW,
      tileHeight: tileH,
      beginFrame: (frame: number) => {
        evalRes = world.evaluateFrame(frame, this.renderer);
      },
      renderTile: (c: number, r: number) => {
        const offsetX = c * tileW;
        const offsetY = r * tileH;
        const copyW = Math.min(tileW, fullWidth - offsetX);
        const copyH = Math.min(tileH, fullHeight - offsetY);

        if (isMultiTile) {
          cam.setViewOffset(fullWidth, fullHeight, offsetX, offsetY, tileW, tileH);
        } else {
          cam.clearViewOffset();
        }

        const uvOffsetX = offsetX / fullWidth;
        const uvOffsetY = (fullHeight - (offsetY + tileH)) / fullHeight;
        post.setTileViewport(uvOffsetX, uvOffsetY, tileW / fullWidth, tileH / fullHeight);
        post.updateTime(evalRes.timeSec);
        post.updateFocus(evalRes.focusDistanceM, evalRes.aperture, evalRes.maxBlur);
        post.composer.render();
        gl.finish();
        return { offsetX, offsetY, copyW, copyH };
      },
      dispose: () => {
        cam.clearViewOffset();
        cam.aspect = prevAspect;
        cam.updateProjectionMatrix();
        post.dispose();
      },
    };
  }

  /**
   * Open a shared tiled frame session (reused by both local full-buffer stitcher and streaming tile readers)
   * so the world & post pipeline are configured once per high-res frame.
   */
  public openTileSession(
    world: WorldEngine,
    frame: number,
    fullWidth: number,
    fullHeight: number,
    cols: number,
    rows: number
  ): {
    tileWidth: number;
    tileHeight: number;
    renderTile: (col: number, row: number) => { offsetX: number; offsetY: number; copyW: number; copyH: number };
    dispose: () => void;
  } {
    const seq = this.openSequenceSession(world, fullWidth, fullHeight, cols, rows);
    seq.beginFrame(frame);
    return {
      tileWidth: seq.tileWidth,
      tileHeight: seq.tileHeight,
      renderTile: seq.renderTile,
      dispose: seq.dispose,
    };
  }

  /**
   * Render an exact fullWidth x fullHeight RGBA frame sequentially across cols x rows tiles
   * without allocating an 8K GPU framebuffer. Screen-space cross-tile filters (GTAO/Bokeh/Bloom)
   * are bypassed during multi-tile passes while global UV vignette + ACES tone mapping stay seam-free.
   */
  public renderTiledFrame(
    world: WorldEngine,
    frame: number,
    fullWidth: number,
    fullHeight: number,
    cols: number,
    rows: number
  ): TiledRenderResult {
    const t0 = Date.now();
    const session = this.openTileSession(world, frame, fullWidth, fullHeight, cols, rows);
    const { tileWidth: tileW, tileHeight: tileH } = session;
    const out = new Uint8Array(fullWidth * fullHeight * 4);
    const gl = this.renderer.getContext();
    const rawTile = new Uint8Array(tileW * tileH * 4);

    try {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const { offsetX, offsetY, copyW, copyH } = session.renderTile(c, r);
          gl.readPixels(0, 0, tileW, tileH, gl.RGBA, gl.UNSIGNED_BYTE, rawTile);

          // Copy flipped top-down tile rows directly into full-resolution RGBA buffer
          for (let ty = 0; ty < copyH; ty++) {
            const srcRow = (tileH - 1 - ty) * tileW * 4;
            const dstOffset = ((offsetY + ty) * fullWidth + offsetX) * 4;
            out.set(rawTile.subarray(srcRow, srcRow + copyW * 4), dstOffset);
          }
        }
      }
    } finally {
      session.dispose();
    }

    return {
      width: fullWidth,
      height: fullHeight,
      cols,
      rows,
      tileWidth: tileW,
      tileHeight: tileH,
      rgba: out,
      elapsedMs: Date.now() - t0,
    };
  }
}
