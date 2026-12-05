/**
 * QualityProfiles.ts
 * Tiered broadcast/cinema rendering quality profiles:
 * STANDARD (1080p), HIGH (1440p 30/60fps), ULTRA (4K 3840x2160), MASTER (8K optional).
 * Includes GPU texture/renderbuffer safety checks so unsupported targets report explicitly
 * instead of failing silently.
 */

import * as THREE from 'three';

export type QualityTier = 'STANDARD' | 'HIGH' | 'ULTRA' | 'MASTER';

export interface QualityProfile {
  tier: QualityTier;
  width: number;
  height: number;
  fps: 30 | 60;
  pixelRatio: number;
  shadowMapSize: number;
  textureResolutionCap: number;
  msaaSamples: number;
  enableAO: boolean;
  aoBlendIntensity: number;
  enableDOF: boolean;
  enableBloom: boolean;
  enableColorGrade: boolean;
  ffmpegCrf: number;
  ffmpegPreset: 'medium' | 'slow' | 'veryslow';
}

export const QUALITY_PROFILES: Record<QualityTier, QualityProfile> = {
  STANDARD: {
    tier: 'STANDARD',
    width: 1920,
    height: 1080,
    fps: 30,
    pixelRatio: 1,
    shadowMapSize: 2048,
    textureResolutionCap: 1024,
    msaaSamples: 4,
    enableAO: true,
    aoBlendIntensity: 0.72,
    enableDOF: false,
    enableBloom: true,
    enableColorGrade: true,
    ffmpegCrf: 18,
    ffmpegPreset: 'medium',
  },
  HIGH: {
    tier: 'HIGH',
    width: 2560,
    height: 1440,
    fps: 60,
    pixelRatio: 1,
    shadowMapSize: 2048,
    textureResolutionCap: 2048,
    msaaSamples: 4,
    enableAO: true,
    aoBlendIntensity: 0.78,
    enableDOF: true,
    enableBloom: true,
    enableColorGrade: true,
    ffmpegCrf: 16,
    ffmpegPreset: 'slow',
  },
  ULTRA: {
    tier: 'ULTRA',
    width: 3840,
    height: 2160,
    fps: 30,
    pixelRatio: 1,
    shadowMapSize: 4096,
    textureResolutionCap: 4096,
    msaaSamples: 8,
    enableAO: true,
    aoBlendIntensity: 0.82,
    enableDOF: true,
    enableBloom: true,
    enableColorGrade: true,
    ffmpegCrf: 15,
    ffmpegPreset: 'slow',
  },
  MASTER: {
    tier: 'MASTER',
    width: 7680,
    height: 4320,
    fps: 30,
    pixelRatio: 1,
    shadowMapSize: 4096,
    textureResolutionCap: 8192,
    msaaSamples: 8,
    enableAO: true,
    aoBlendIntensity: 0.85,
    enableDOF: true,
    enableBloom: true,
    enableColorGrade: true,
    ffmpegCrf: 14,
    ffmpegPreset: 'veryslow',
  },
};

export function getQualityProfile(
  tier: QualityTier = 'STANDARD',
  overrides: { aspectRatio?: '16:9' | '9:16' | '1:1' | '2.39:1'; fps?: 30 | 60 } = {}
): QualityProfile {
  const base = { ...QUALITY_PROFILES[tier] };
  if (overrides.fps) base.fps = overrides.fps;

  if (overrides.aspectRatio === '9:16') {
    const tmp = base.width;
    base.width = base.height;
    base.height = tmp;
  } else if (overrides.aspectRatio === '1:1') {
    base.width = base.height;
  } else if (overrides.aspectRatio === '2.39:1') {
    base.height = Math.max(480, Math.round(base.width / 2.39 / 2) * 2);
  }
  return base;
}

export interface SafeRenderTargetResolution {
  width: number;
  height: number;
  clampedByHardware: boolean;
  reason?: string;
}

export function resolveSafeDimensions(
  renderer: THREE.WebGLRenderer,
  profile: QualityProfile
): SafeRenderTargetResolution {
  const maxTex = renderer.capabilities.maxTextureSize || 4096;
  const gl = renderer.getContext();
  const maxRb = gl ? (gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number) || maxTex : maxTex;
  const cap = Math.min(maxTex, maxRb);

  if (profile.width <= cap && profile.height <= cap) {
    return { width: profile.width, height: profile.height, clampedByHardware: false };
  }
  const scale = Math.min(cap / profile.width, cap / profile.height);
  const safeW = Math.max(2, Math.floor((profile.width * scale) / 2) * 2);
  const safeH = Math.max(2, Math.floor((profile.height * scale) / 2) * 2);
  return {
    width: safeW,
    height: safeH,
    clampedByHardware: true,
    reason: `Requested ${profile.width}x${profile.height} exceeds GPU cap ${cap}; clamped to ${safeW}x${safeH}.`,
  };
}
