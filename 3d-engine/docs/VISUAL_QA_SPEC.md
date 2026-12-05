# VISUAL QA SPECIFICATION

**Modules:** `src/qa/VisualInspector.ts`, `src/qa/ContinuityValidator.ts`, `src/qa/AudioValidator.ts`, `src/qa/ReportGenerator.ts`, `src/learning/LearningEngine.ts`  
**Audit Reference:** Constitution Section 10

## 1. Automated Pixel-Level Frame Inspection (`VisualInspector.inspectSequence`)

Every rendered production sample (keyframes, contact sheets, and frame sequences via `pngjs` / `jpeg-js`) is measured for:

| Defect Category | Trigger Threshold (`DEFAULT_QA_THRESHOLDS`) | Severity |
| --- | --- | --- |
| `black-frame` | `meanLuminance < 14` or `crushedBlackFrac > 0.65` | `critical` |
| `flat-frame` | `edgeEnergy < 2.2` and `dynamicRange < 12` | `critical` |
| `excessive-bloom-or-exposure` | `clippedWhiteFrac > 0.14` or `meanLuminance > 238` | `major` |
| `oversaturated-plastic` | `neonOversatFrac > maxNeonOversatFrac` | `major` |
| `sudden-cut-or-flicker` | `diffFromPrev > scaledCutThresh` outside `allowCutsAtSec` | `critical` |
| `lighting-pop` | `|luma(t) - luma(t-1)| > maxLumaJumpPerStep` outside allowed cuts | `major` |

## 2. Multi-Angle Asset Preview & Contact Sheet Review

Before or alongside full MP4 encoding:
1. Render multi-angle turnarounds/previews of hero GLB characters and hero objects in isolation under HDRI studio light.
2. Render sequence contact sheets across `0%..100%` of the video timeline and inspect them visually for anatomy/proportion errors, intersecting props, floating meshes, plastic glare, and camera obstruction.
3. For 4K/8K tiled outputs, run `VisualInspector.inspectTileSeams(rgba, w, h, tileW, tileH)` to prove zero interior tile boundary shifts (`maxBoundaryExcessLuma <= 2.5`).

## 3. Machine-Readable & Markdown Reporting (`ReportGenerator.ts`)

`writeQAReportFile(...)` writes `VIDEO_QA_REPORT.md` recording:
- Overall verdict (`PASS`, `PASS_WITH_REPAIRS`, or `FAIL`)
- Render profile, resolution, FPS, Blender-free provenance, and `primitivePlaceholdersDetected`
- Optional `tileAudit` seam verification metrics
- Camera continuity step bounds, asset counts, audio word-sync status, per-frame luminance/contrast/edge table, and `LearningEngine` adjustments.
