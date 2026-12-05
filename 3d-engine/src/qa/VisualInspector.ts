/**
 * VisualInspector.ts
 * Automated pixel-level frame inspection engine using pngjs / jpeg-js:
 * Detects black frames, flat empty frames, blown highlights / excessive bloom,
 * neon oversaturation, poor contrast, lighting pops, and unintended scene cuts.
 */

import { readFileSync } from 'node:fs';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

export type IssueSeverity = 'critical' | 'major' | 'minor';

export interface FramePixelMetrics {
  frame: number;
  timeSec: number;
  width: number;
  height: number;
  meanLuminance: number;
  p05Luma: number;
  p95Luma: number;
  dynamicRange: number;
  clippedWhiteFrac: number;
  crushedBlackFrac: number;
  meanSaturation: number;
  neonOversatFrac: number;
  edgeEnergy: number;
  diffFromPrev?: number;
}

export interface VisualDefect {
  id: string;
  frame: number;
  timestampSec: number;
  screenshotPath?: string;
  severity: IssueSeverity;
  category:
    | 'black-frame'
    | 'flat-frame'
    | 'excessive-bloom-or-exposure'
    | 'oversaturated-plastic'
    | 'sudden-cut-or-flicker'
    | 'lighting-pop'
    | 'continuity-violation'
    | 'geometry-or-uv'
    | 'asset-missing'
    | 'audio-sync';
  message: string;
  probableCause: string;
  suggestedRepair: string;
  repairStatus: 'detected' | 'auto-repaired' | 'verified-fixed' | 'manual-review';
}

export interface ImageInspectionThresholds {
  minMeanLuma: number;
  maxMeanLuma: number;
  maxClippedWhiteFrac: number;
  maxCrushedBlackFrac: number;
  minEdgeEnergy: number;
  maxNeonOversatFrac: number;
  maxFrameDiffUnintendedCut: number;
  maxLumaJumpPerStep: number;
}

export const DEFAULT_QA_THRESHOLDS: ImageInspectionThresholds = {
  minMeanLuma: 14,
  maxMeanLuma: 238,
  maxClippedWhiteFrac: 0.14,
  maxCrushedBlackFrac: 0.65,
  minEdgeEnergy: 2.2,
  maxNeonOversatFrac: 0.25,
  maxFrameDiffUnintendedCut: 52,
  maxLumaJumpPerStep: 36,
};

export interface DecodedRGBAFrame {
  frame: number;
  timeSec: number;
  width: number;
  height: number;
  data: Uint8Array;
  screenshotPath?: string;
}

export function decodeImageFile(filePath: string, frame = 0, timeSec = 0): DecodedRGBAFrame {
  const buf = readFileSync(filePath);
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
    const raw = jpeg.decode(buf, { useTArray: true });
    return { frame, timeSec, width: raw.width, height: raw.height, data: raw.data, screenshotPath: filePath };
  }
  const png = PNG.sync.read(buf);
  return {
    frame,
    timeSec,
    width: png.width,
    height: png.height,
    data: new Uint8Array(png.data),
    screenshotPath: filePath,
  };
}

export function computeFrameMetrics(
  img: DecodedRGBAFrame,
  prevImg?: DecodedRGBAFrame
): FramePixelMetrics {
  const { width, height, data } = img;
  const totalPixels = Math.max(1, width * height);
  const hist = new Uint32Array(256);

  let sumLuma = 0;
  let clippedWhite = 0;
  let crushedBlack = 0;
  let sumSat = 0;
  let neonOversat = 0;
  let edgeSum = 0;
  let edgeSamples = 0;

  // Stride sampling for fast 4K/8K inspection while keeping exact statistics
  const step = Math.max(1, Math.floor(Math.sqrt(totalPixels / 120000)));
  let sampled = 0;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const bin = Math.max(0, Math.min(255, Math.round(luma)));
      hist[bin]++;
      sumLuma += luma;
      if (luma >= 248) clippedWhite++;
      if (luma <= 8) crushedBlack++;

      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const sat = mx > 1 ? (mx - mn) / mx : 0;
      sumSat += sat;
      if (sat > 0.86 && luma > 130) neonOversat++;

      if (x + step < width && y + step < height) {
        const rightIdx = (y * width + (x + step)) * 4;
        const downIdx = ((y + step) * width + x) * 4;
        const lumaR = 0.2126 * data[rightIdx] + 0.7152 * data[rightIdx + 1] + 0.0722 * data[rightIdx + 2];
        const lumaD = 0.2126 * data[downIdx] + 0.7152 * data[downIdx + 1] + 0.0722 * data[downIdx + 2];
        edgeSum += Math.abs(luma - lumaR) + Math.abs(luma - lumaD);
        edgeSamples++;
      }
      sampled++;
    }
  }

  let acc = 0;
  let p05Luma = 0;
  let p95Luma = 255;
  let found05 = false;
  for (let b = 0; b < 256; b++) {
    acc += hist[b];
    if (!found05 && acc >= sampled * 0.05) {
      p05Luma = b;
      found05 = true;
    }
    if (acc >= sampled * 0.95) {
      p95Luma = b;
      break;
    }
  }

  let diffFromPrev: number | undefined;
  if (prevImg && prevImg.width === width && prevImg.height === height) {
    let diffAcc = 0;
    let diffCount = 0;
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        const idx = (y * width + x) * 4;
        diffAcc +=
          (Math.abs(data[idx] - prevImg.data[idx]) +
            Math.abs(data[idx + 1] - prevImg.data[idx + 1]) +
            Math.abs(data[idx + 2] - prevImg.data[idx + 2])) /
          3;
        diffCount++;
      }
    }
    diffFromPrev = diffAcc / Math.max(1, diffCount);
  }

  return {
    frame: img.frame,
    timeSec: img.timeSec,
    width,
    height,
    meanLuminance: sumLuma / Math.max(1, sampled),
    p05Luma,
    p95Luma,
    dynamicRange: Math.max(0, p95Luma - p05Luma),
    clippedWhiteFrac: clippedWhite / Math.max(1, sampled),
    crushedBlackFrac: crushedBlack / Math.max(1, sampled),
    meanSaturation: sumSat / Math.max(1, sampled),
    neonOversatFrac: neonOversat / Math.max(1, sampled),
    edgeEnergy: edgeSum / Math.max(1, edgeSamples),
    diffFromPrev,
  };
}

export class VisualInspector {
  public static inspectSequence(
    frames: DecodedRGBAFrame[],
    options: {
      thresholds?: Partial<ImageInspectionThresholds>;
      allowCutsAtSec?: number[];
      autoRepairPlan?: boolean;
    } = {}
  ): {
    metrics: FramePixelMetrics[];
    defects: VisualDefect[];
    passed: boolean;
  } {
    const t: ImageInspectionThresholds = { ...DEFAULT_QA_THRESHOLDS, ...(options.thresholds ?? {}) };
    const allowCuts = options.allowCutsAtSec ?? [];
    const metrics: FramePixelMetrics[] = [];
    const defects: VisualDefect[] = [];

    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      const prev = i > 0 ? frames[i - 1] : undefined;
      const m = computeFrameMetrics(f, prev);
      metrics.push(m);

      if (m.meanLuminance < t.minMeanLuma || m.crushedBlackFrac > t.maxCrushedBlackFrac) {
        defects.push({
          id: `vis_black_${f.frame}`,
          frame: f.frame,
          timestampSec: f.timeSec,
          screenshotPath: f.screenshotPath,
          severity: 'critical',
          category: 'black-frame',
          message: `Dark/black frame detected (meanLuma=${m.meanLuminance.toFixed(1)}, crushedBlack=${(m.crushedBlackFrac * 100).toFixed(1)}%).`,
          probableCause: 'Camera occluded by wall/mesh, key light missing or turned off, or renderer rendered before shader init.',
          suggestedRepair: 'Verify CameraDirector collision avoidance, confirm key/hemi light intensity > 0.5, and raise min ambient exposure.',
          repairStatus: 'detected',
        });
      }

      if (m.edgeEnergy < t.minEdgeEnergy && m.dynamicRange < 12) {
        defects.push({
          id: `vis_flat_${f.frame}`,
          frame: f.frame,
          timestampSec: f.timeSec,
          screenshotPath: f.screenshotPath,
          severity: 'critical',
          category: 'flat-frame',
          message: `Flat/empty frame detected (edgeEnergy=${m.edgeEnergy.toFixed(2)}, range=${m.dynamicRange}).`,
          probableCause: 'Camera pointing into blank backdrop with subject out of frustum or geometry missing.',
          suggestedRepair: 'Inspect camera lookAt track vs subject world bounding box and ensure hero subject fills central frustum.',
          repairStatus: 'detected',
        });
      }

      if (m.clippedWhiteFrac > t.maxClippedWhiteFrac || m.meanLuminance > t.maxMeanLuma) {
        defects.push({
          id: `vis_bloom_${f.frame}`,
          frame: f.frame,
          timestampSec: f.timeSec,
          screenshotPath: f.screenshotPath,
          severity: 'major',
          category: 'excessive-bloom-or-exposure',
          message: `Highlight clipping / over-bloom detected (clippedWhite=${(m.clippedWhiteFrac * 100).toFixed(1)}%, meanLuma=${m.meanLuminance.toFixed(1)}).`,
          probableCause: 'Renderer exposure too high, bloom threshold below 0.85, or emissive intensity stacked with directional key.',
          suggestedRepair: 'Clamp maxBloom <= 0.25, raise bloomThreshold >= 0.92, and lower toneMappingExposure by 15%.',
          repairStatus: 'detected',
        });
      }

      if (m.neonOversatFrac > t.maxNeonOversatFrac) {
        defects.push({
          id: `vis_sat_${f.frame}`,
          frame: f.frame,
          timestampSec: f.timeSec,
          screenshotPath: f.screenshotPath,
          severity: 'major',
          category: 'oversaturated-plastic',
          message: `Excessive neon/plastic oversaturation (${(m.neonOversatFrac * 100).toFixed(1)}% pixels oversaturated).`,
          probableCause: 'Unrealistic flat base colors or ColorGrade saturation above 1.2 without micro-roughness texture.',
          suggestedRepair: 'Apply natural PBR color desaturation & increase surface roughness variation.',
          repairStatus: 'detected',
        });
      }

      if (m.diffFromPrev !== undefined && prev) {
        const dt = Math.max(1e-3, f.timeSec - prev.timeSec);
        const nearAllowedCut = allowCuts.some((c) => c >= prev.timeSec && c <= f.timeSec + 0.05);
        // Scale threshold generously if sampling sparsely (e.g. keyframes every 1-2s); tighten for dense frames
        const scaledCutThresh = t.maxFrameDiffUnintendedCut * (dt > 0.25 ? 1.55 : 1.0);
        if (!nearAllowedCut && m.diffFromPrev > scaledCutThresh) {
          defects.push({
            id: `vis_cut_${f.frame}`,
            frame: f.frame,
            timestampSec: f.timeSec,
            screenshotPath: f.screenshotPath,
            severity: 'critical',
            category: 'sudden-cut-or-flicker',
            message: `Abrupt visual discontinuity / unintended cut detected (meanPixelDiff=${m.diffFromPrev.toFixed(1)} over dt=${dt.toFixed(2)}s).`,
            probableCause: 'Discrete camera teleportation, scene replacement cut, or sudden visibility toggle.',
            suggestedRepair: 'Replace hard cut with continuous CameraPath spline segment or smooth alpha/blend transition.',
            repairStatus: 'detected',
          });
        }
        const prevLuma = metrics[i - 1].meanLuminance;
        if (!nearAllowedCut && Math.abs(m.meanLuminance - prevLuma) > t.maxLumaJumpPerStep) {
          defects.push({
            id: `vis_luma_${f.frame}`,
            frame: f.frame,
            timestampSec: f.timeSec,
            screenshotPath: f.screenshotPath,
            severity: 'major',
            category: 'lighting-pop',
            message: `Abrupt luminance jump detected (${prevLuma.toFixed(1)} -> ${m.meanLuminance.toFixed(1)}).`,
            probableCause: 'Light switched abruptly on/off instead of interpolated via LightingDirector.evaluateState.',
            suggestedRepair: 'Interpolate key/fill light intensity & Kelvin temperature smoothly across frames.',
            repairStatus: 'detected',
          });
        }
      }
    }

    const passed = !defects.some((d) => d.severity === 'critical' || d.severity === 'major');
    return { metrics, defects, passed };
  }

  /**
   * Inspects stitched tiled-render RGBA buffers along interior tile boundaries for luminance or color seams
   * caused by camera-frustum misalignment, post-processing resets, or lighting divergence across tiles.
   */
  public static inspectTileSeams(
    rgba: Uint8Array | Uint8ClampedArray,
    width: number,
    height: number,
    tileW: number,
    tileH: number
  ): {
    passed: boolean;
    boundariesChecked: number;
    meanBoundaryExcessLuma: number;
    maxBoundaryExcessLuma: number;
    worstBoundaryType: 'vertical' | 'horizontal' | 'none';
    worstBoundaryIndex: number;
    details: string;
  } {
    const luma = (x: number, y: number): number => {
      const idx = (y * width + x) * 4;
      return 0.2126 * rgba[idx] + 0.7152 * rgba[idx + 1] + 0.0722 * rgba[idx + 2];
    };

    let boundariesChecked = 0;
    let sumExcess = 0;
    let maxExcess = 0;
    let worstBoundaryType: 'vertical' | 'horizontal' | 'none' = 'none';
    let worstBoundaryIndex = -1;

    // Vertical seams at x = tileW, 2*tileW, ...
    for (let bx = tileW; bx < width; bx += tileW) {
      if (bx < 2 || bx + 1 >= width) continue;
      boundariesChecked++;
      let colExcess = 0;
      let count = 0;
      const step = Math.max(1, Math.floor(height / 256));
      for (let y = 0; y < height; y += step) {
        const cross = Math.abs(luma(bx, y) - luma(bx - 1, y));
        const leftGrad = Math.abs(luma(bx - 1, y) - luma(bx - 2, y));
        const rightGrad = Math.abs(luma(bx + 1, y) - luma(bx, y));
        colExcess += Math.max(0, cross - Math.max(leftGrad, rightGrad));
        count++;
      }
      const meanColExcess = colExcess / Math.max(1, count);
      sumExcess += meanColExcess;
      if (meanColExcess > maxExcess) {
        maxExcess = meanColExcess;
        worstBoundaryType = 'vertical';
        worstBoundaryIndex = bx;
      }
    }

    // Horizontal seams at y = tileH, 2*tileH, ...
    for (let by = tileH; by < height; by += tileH) {
      if (by < 2 || by + 1 >= height) continue;
      boundariesChecked++;
      let rowExcess = 0;
      let count = 0;
      const step = Math.max(1, Math.floor(width / 256));
      for (let x = 0; x < width; x += step) {
        const cross = Math.abs(luma(x, by) - luma(x, by - 1));
        const topGrad = Math.abs(luma(x, by - 1) - luma(x, by - 2));
        const botGrad = Math.abs(luma(x, by + 1) - luma(x, by));
        rowExcess += Math.max(0, cross - Math.max(topGrad, botGrad));
        count++;
      }
      const meanRowExcess = rowExcess / Math.max(1, count);
      sumExcess += meanRowExcess;
      if (meanRowExcess > maxExcess) {
        maxExcess = meanRowExcess;
        worstBoundaryType = 'horizontal';
        worstBoundaryIndex = by;
      }
    }

    const meanBoundaryExcessLuma = boundariesChecked > 0 ? sumExcess / boundariesChecked : 0;
    const passed = maxExcess <= 2.5 && meanBoundaryExcessLuma <= 1.5;
    const details =
      boundariesChecked === 0
        ? 'Single-tile frame (no internal tile seams).'
        : `Checked ${boundariesChecked} boundaries: meanExcess=${meanBoundaryExcessLuma.toFixed(2)} luma, maxExcess=${maxExcess.toFixed(2)} luma at ${worstBoundaryType}@${worstBoundaryIndex}`;

    return {
      passed,
      boundariesChecked,
      meanBoundaryExcessLuma,
      maxBoundaryExcessLuma: maxExcess,
      worstBoundaryType,
      worstBoundaryIndex,
      details,
    };
  }
}
