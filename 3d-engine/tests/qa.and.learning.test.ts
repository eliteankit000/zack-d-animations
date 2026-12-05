import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  AudioSyncEngine,
  AudioValidator,
  LearningEngine,
  VisualInspector,
  writeQAReportFile,
  type DecodedRGBAFrame,
} from '../src/index.js';

function makeSolidOrPatternFrame(
  frame: number,
  timeSec: number,
  w: number,
  h: number,
  fill: (x: number, y: number) => [number, number, number]
): DecodedRGBAFrame {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b] = fill(x, y);
      const idx = (y * w + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  return { frame, timeSec, width: w, height: h, data };
}

describe('Visual QA, Defect Detection, Report Generation & Self-Learning', () => {
  it('flags black frames, over-bloomed frames, and unintended sudden cuts, and passes clean sequences', () => {
    const cleanA = makeSolidOrPatternFrame(0, 0, 64, 64, (x, y) => [
      80 + ((x * 2) % 90),
      95 + ((y * 2) % 85),
      120 + (((x + y) * 2) % 70),
    ]);
    const cleanB = makeSolidOrPatternFrame(1, 0.033, 64, 64, (x, y) => [
      82 + ((x * 2) % 90),
      96 + ((y * 2) % 85),
      121 + (((x + y) * 2) % 70),
    ]);
    const cleanRes = VisualInspector.inspectSequence([cleanA, cleanB]);
    expect(cleanRes.passed).toBe(true);
    expect(cleanRes.defects).toHaveLength(0);

    const blackFrame = makeSolidOrPatternFrame(2, 0.066, 64, 64, () => [2, 2, 3]);
    const brightCut = makeSolidOrPatternFrame(3, 0.1, 64, 64, () => [255, 255, 255]);
    const badRes = VisualInspector.inspectSequence([cleanA, blackFrame, brightCut]);
    expect(badRes.passed).toBe(false);
    expect(badRes.defects.some((d) => d.category === 'black-frame')).toBe(true);
    expect(badRes.defects.some((d) => d.category === 'excessive-bloom-or-exposure')).toBe(true);
    expect(badRes.defects.some((d) => d.category === 'sudden-cut-or-flicker')).toBe(true);
  });

  it('validates audio manifest, writes VIDEO_QA_REPORT.md, and learns/rolls back safely', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'qa-learn-'));
    try {
      const audio = new AudioSyncEngine();
      audio.importZackdLinesJson([{ text: 'Precision inspection begins smoothly', start: 0.2, end: 2.4 }]);
      const manifest = audio.exportMixManifest(3.0);
      const audioAudit = AudioValidator.validateManifest(manifest);
      expect(audioAudit.passed).toBe(true);

      const cleanA = makeSolidOrPatternFrame(0, 0, 64, 64, (x, y) => [70 + x, 85 + y, 110]);
      const vis = VisualInspector.inspectSequence([cleanA]);
      const reportPath = join(tmp, 'VIDEO_QA_REPORT.md');
      const res = writeQAReportFile(reportPath, {
        projectName: 'test-qa',
        renderProfile: 'STANDARD',
        resolution: '1920x1080',
        fps: 30,
        assetArchitecture: 'Blender-free Three.js + GLB/GLTF + GLSL',
        visualMetrics: vis.metrics,
        visualDefects: vis.defects,
        continuity: {
          passed: true,
          cameraSmooth: true,
          maxPositionStepM: 0.12,
          maxAngularStepDeg: 1.5,
          charactersChecked: 1,
          objectsChecked: 2,
          defects: [],
        },
        assets: {
          passed: true,
          meshCount: 12,
          meshesWithoutUvs: 0,
          meshesWithoutMaterials: 0,
          primitivePlaceholdersDetected: 0,
          registryAssets: 5,
          provenanceNotes: ['validated-glb ok'],
          defects: [],
        },
        tileAudit: {
          tileCount: 4,
          maxSeamExcessLuma: 0.4,
          passed: true,
        },
        audio: audioAudit,
      });
      expect(res.passed).toBe(true);
      expect(readFileSync(reportPath, 'utf8')).toContain('Overall Verdict:** `PASS`');

      // LearningEngine learns & supports rollback cleanly
      const learn = new LearningEngine(join(tmp, 'learn.json'));
      const adj = learn.learnFromProduction(
        'photorealistic',
        [
          {
            id: 'b1',
            frame: 10,
            timestampSec: 0.33,
            severity: 'major',
            category: 'excessive-bloom-or-exposure',
            message: 'clipping',
            probableCause: 'high exposure',
            suggestedRepair: 'reduce',
            repairStatus: 'detected',
          },
        ],
        vis.metrics
      );
      expect(adj).not.toBeNull();
      expect(learn.getState().currentVersion).toBe(1);
      expect(learn.getPresetDeltas('photorealistic').exposureBias).toBeLessThan(0);

      expect(learn.rollbackLastUpdate()).toBe(true);
      expect(learn.getState().currentVersion).toBe(0);
      expect(learn.getPresetDeltas('photorealistic').exposureBias).toBeUndefined();
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('detects tile-border luminance seams in inspectTileSeams and passes seamless gradients', () => {
    const smooth = makeSolidOrPatternFrame(0, 0, 128, 128, (x, y) => [40 + x, 60 + y, 100]);
    const cleanSeam = VisualInspector.inspectTileSeams(smooth.data, 128, 128, 64, 64);
    expect(cleanSeam.passed).toBe(true);
    expect(cleanSeam.boundariesChecked).toBe(2);
    expect(cleanSeam.maxBoundaryExcessLuma).toBeLessThan(1.0);

    const seamed = makeSolidOrPatternFrame(0, 0, 128, 128, (x, y) => {
      const bias = x >= 64 ? 32 : 0;
      return [40 + x + bias, 60 + y + bias, 100];
    });
    const badSeam = VisualInspector.inspectTileSeams(seamed.data, 128, 128, 64, 64);
    expect(badSeam.passed).toBe(false);
    expect(badSeam.worstBoundaryType).toBe('vertical');
    expect(badSeam.worstBoundaryIndex).toBe(64);
  });
});
