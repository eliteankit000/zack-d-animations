# CINEMATIC_QA_SPEC.md

## Automated & Visual Inspection Protocol

Every rendered production passes through automated metric checks (`src/qa/`) **and** direct human/visual frame & contact-sheet review (`*_sheet.jpg` + `keyframes/*.png`).

## Automated Validators (`src/qa/`)

1. **`VisualInspector` (`src/qa/VisualInspector.ts`):**
   - Inspects sampled RGBA frames (`DEFAULT_QA_THRESHOLDS`) for:
     - `black-frame` / crushed exposure
     - `flat-frame` (zero detail / missing lighting)
     - `excessive-bloom-or-exposure` (mean luminance or clipped white threshold violations)
     - `oversaturated-plastic`
     - `sudden-cut-or-flicker` / `lighting-pop` (respecting `allowCutsAtSec: boot.authorizedCutTimes`)
   - **`inspectTileSeams(...)`:** Validates 4K/8K multi-tile stitched RGBA outputs along interior tile edges (`maxBoundaryExcessLuma`).
2. **`ContinuityValidator` (`src/qa/ContinuityValidator.ts`) & `CameraContinuityValidator`:**
   - Audits intra-shot camera C0/C1/C2 smoothness, line-of-sight wall occlusion, 180-degree rule violations, character/prop identity persistence, and bounding-box intersections (`detectIntersections`).
3. **`AssetValidator` (`src/qa/AssetValidator.ts`):**
   - Verifies registered assets, UV attributes, PBR materials (`MeshPhysicalMaterial` / `MeshStandardMaterial`), and `primitivePlaceholdersDetected === 0`.
4. **`AudioValidator` (`src/qa/AudioValidator.ts`):**
   - Validates `AudioMixManifest` dialogue segments, word timings, and spatial cue integrity.
5. **`ReportGenerator` (`src/qa/ReportGenerator.ts`):**
   - Writes structured `VIDEO_QA_REPORT.md` per production with guarded defect formatting (`d.timestampSec`, `d.frame`, `d.probableCause`, `d.suggestedRepair`).

## Visual Review Standard

Telemetry pass alone is insufficient: rendered `*_sheet.jpg` 3x3 contact sheets and PNG keyframes are inspected directly to catch physical/artistic issues (such as disproportionate plates, indoor emissive window blowout, inward-swinging car doors, foreground streetlamp pole occlusions, and washed-out fabric sheen).
