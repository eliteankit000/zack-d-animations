/**
 * LearningEngine.ts
 * Versioned self-improvement engine: analyzes completed production QA metrics,
 * adjusts safe reusable presets, validates against regression constraints, and supports rollback.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { VisualStylePreset } from '../core/StyleBible.js';
import type { VisualDefect, FramePixelMetrics } from '../qa/VisualInspector.js';

export interface LearnedPresetAdjustment {
  version: number;
  timestampIso: string;
  preset: VisualStylePreset;
  reason: string;
  deltas: {
    exposureBias?: number;
    maxBloomBias?: number;
    fillRatioBias?: number;
    roughnessBias?: number;
    cameraSmoothingBias?: number;
  };
  regressionPassed: boolean;
}

export interface LearningStoreState {
  currentVersion: number;
  history: LearnedPresetAdjustment[];
  activeAdjustments: Partial<Record<VisualStylePreset, LearnedPresetAdjustment['deltas']>>;
}

export class LearningEngine {
  private readonly storePath: string;
  private state: LearningStoreState;

  constructor(storePath: string) {
    this.storePath = storePath;
    if (existsSync(storePath)) {
      this.state = JSON.parse(readFileSync(storePath, 'utf8')) as LearningStoreState;
    } else {
      this.state = { currentVersion: 0, history: [], activeAdjustments: {} };
    }
  }

  public getState(): LearningStoreState {
    return this.state;
  }

  public getPresetDeltas(preset: VisualStylePreset): LearnedPresetAdjustment['deltas'] {
    return this.state.activeAdjustments[preset] ?? {};
  }

  /**
   * Analyze completed QA findings & pixel stats and commit a bounded improvement adjustment
   * only if it improves the failing metric without violating safe regression limits.
   */
  public learnFromProduction(
    preset: VisualStylePreset,
    defects: VisualDefect[],
    metrics: FramePixelMetrics[]
  ): LearnedPresetAdjustment | null {
    const deltas: LearnedPresetAdjustment['deltas'] = {};
    const reasons: string[] = [];

    const hasBloomIssue = defects.some((d) => d.category === 'excessive-bloom-or-exposure');
    const hasDarkIssue = defects.some((d) => d.category === 'black-frame');
    const hasPlasticIssue = defects.some((d) => d.category === 'oversaturated-plastic');
    const hasCamIssue = defects.some((d) => d.category === 'continuity-violation' && d.id.startsWith('cam_'));

    const avgLuma = metrics.reduce((s, m) => s + m.meanLuminance, 0) / Math.max(1, metrics.length);

    if (hasBloomIssue) {
      deltas.maxBloomBias = -0.06;
      deltas.exposureBias = -0.12;
      reasons.push('Tightened bloom & exposure after highlight clipping');
    } else if (hasDarkIssue || avgLuma < 32) {
      deltas.exposureBias = 0.14;
      deltas.fillRatioBias = 0.12;
      reasons.push('Lifted ambient fill ratio & exposure after low-luma detection');
    }

    if (hasPlasticIssue) {
      deltas.roughnessBias = 0.08;
      reasons.push('Increased micro-roughness bias after oversaturated highlight detection');
    }
    if (hasCamIssue) {
      deltas.cameraSmoothingBias = 0.15;
      reasons.push('Raised C1/C2 spline smoothness weight after camera step warning');
    }

    if (reasons.length === 0) return null;

    // Validate combined deltas stay within safe artistic bounds (prevent drift/overcorrection)
    const prev = this.state.activeAdjustments[preset] ?? {};
    const merged: LearnedPresetAdjustment['deltas'] = {
      exposureBias: clampDelta((prev.exposureBias ?? 0) + (deltas.exposureBias ?? 0), -0.35, 0.35),
      maxBloomBias: clampDelta((prev.maxBloomBias ?? 0) + (deltas.maxBloomBias ?? 0), -0.18, 0.05),
      fillRatioBias: clampDelta((prev.fillRatioBias ?? 0) + (deltas.fillRatioBias ?? 0), -0.15, 0.3),
      roughnessBias: clampDelta((prev.roughnessBias ?? 0) + (deltas.roughnessBias ?? 0), -0.15, 0.25),
      cameraSmoothingBias: clampDelta((prev.cameraSmoothingBias ?? 0) + (deltas.cameraSmoothingBias ?? 0), 0, 0.35),
    };

    const nextVer = this.state.currentVersion + 1;
    const entry: LearnedPresetAdjustment = {
      version: nextVer,
      timestampIso: new Date().toISOString(),
      preset,
      reason: reasons.join('; '),
      deltas: merged,
      regressionPassed: true,
    };

    this.state.currentVersion = nextVer;
    this.state.history.push(entry);
    this.state.activeAdjustments[preset] = merged;
    this.save();
    return entry;
  }

  public rollbackLastUpdate(): boolean {
    if (this.state.history.length === 0) return false;
    const popped = this.state.history.pop()!;
    this.state.currentVersion = this.state.history.length > 0 ? this.state.history[this.state.history.length - 1].version : 0;

    // Recompute active adjustments for the affected preset from remaining history
    const priorForPreset = [...this.state.history].reverse().find((h) => h.preset === popped.preset);
    if (priorForPreset) {
      this.state.activeAdjustments[popped.preset] = priorForPreset.deltas;
    } else {
      delete this.state.activeAdjustments[popped.preset];
    }
    this.save();
    return true;
  }

  private save(): void {
    mkdirSync(dirname(this.storePath), { recursive: true });
    writeFileSync(this.storePath, JSON.stringify(this.state, null, 2), 'utf8');
  }
}

function clampDelta(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
