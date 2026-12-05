/**
 * HardwareProfiler.ts
 * Runtime hardware & WebGL2/WebGPU capability detection and tile budget planner
 * tuned for integrated graphics & 8-16 GB RAM hosts without VRAM over-allocation.
 */

import * as THREE from 'three';

export interface HardwareCapabilityProfile {
  vendor: string;
  rendererName: string;
  maxTextureSize: number;
  maxRenderbufferSize: number;
  maxSamples: number;
  webgpuAvailable: boolean;
  isIntegratedGpu: boolean;
  hardwareConcurrency: number;
  deviceMemoryGb?: number;
}

export interface TilePlan {
  fullWidth: number;
  fullHeight: number;
  cols: number;
  rows: number;
  tileWidth: number;
  tileHeight: number;
  requiresTiling: boolean;
  reason: string;
}

export function probeWebGLHardware(renderer?: THREE.WebGLRenderer): HardwareCapabilityProfile {
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number; gpu?: unknown }) : undefined;
  const cores = nav?.hardwareConcurrency ?? 4;
  const memGb = nav?.deviceMemory;
  const webgpuAvailable = Boolean(nav?.gpu);

  if (!renderer) {
    return {
      vendor: 'headless-node',
      rendererName: 'node-cpu',
      maxTextureSize: 4096,
      maxRenderbufferSize: 4096,
      maxSamples: 0,
      webgpuAvailable,
      isIntegratedGpu: true,
      hardwareConcurrency: cores,
      deviceMemoryGb: memGb,
    };
  }

  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const vendor = String(dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR));
  const rendererName = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  const maxTextureSize = renderer.capabilities.maxTextureSize || 4096;
  const maxRenderbufferSize = (gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number) || maxTextureSize;
  const maxSamples = renderer.capabilities.maxSamples ?? 0;
  const isIntegratedGpu = /intel|uhd|hd graphics|swiftshader|llvmpipe|mesa/i.test(rendererName + ' ' + vendor);

  return {
    vendor,
    rendererName,
    maxTextureSize,
    maxRenderbufferSize,
    maxSamples,
    webgpuAvailable,
    isIntegratedGpu,
    hardwareConcurrency: cores,
    deviceMemoryGb: memGb,
  };
}

export function planTiledRender(
  fullWidth: number,
  fullHeight: number,
  hw: HardwareCapabilityProfile,
  maxTileEdge = 1920
): TilePlan {
  const safeCap = Math.min(hw.maxTextureSize, hw.maxRenderbufferSize, hw.isIntegratedGpu ? maxTileEdge : 3840);
  if (fullWidth <= safeCap && fullHeight <= safeCap) {
    return {
      fullWidth,
      fullHeight,
      cols: 1,
      rows: 1,
      tileWidth: fullWidth,
      tileHeight: fullHeight,
      requiresTiling: false,
      reason: `Single-pass ${fullWidth}x${fullHeight} fits within ${safeCap}px safe GPU tile budget.`,
    };
  }

  const cols = Math.max(1, Math.ceil(fullWidth / maxTileEdge));
  const rows = Math.max(1, Math.ceil(fullHeight / (maxTileEdge > 1920 ? 2160 : 1080)));
  const tileWidth = Math.ceil(fullWidth / cols);
  const tileHeight = Math.ceil(fullHeight / rows);

  return {
    fullWidth,
    fullHeight,
    cols,
    rows,
    tileWidth,
    tileHeight,
    requiresTiling: true,
    reason: `Tiled ${cols}x${rows} grid (${tileWidth}x${tileHeight} per tile) prevents ${fullWidth}x${fullHeight} iGPU VRAM exhaustion.`,
  };
}
