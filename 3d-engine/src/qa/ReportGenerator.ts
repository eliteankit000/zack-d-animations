/**
 * ReportGenerator.ts
 * Produces production-grade `VIDEO_QA_REPORT.md` documenting pixel inspection results,
 * continuity validation, asset provenance, Blender status, and auto-repair statuses.
 */

import { writeFileSync } from 'node:fs';
import type { AssetAuditSummary } from './AssetValidator.js';
import type { AudioAuditSummary } from './AudioValidator.js';
import type { ContinuityAuditSummary } from './ContinuityValidator.js';
import type { FramePixelMetrics, VisualDefect } from './VisualInspector.js';

export interface QAReportInput {
  projectName: string;
  renderProfile: string;
  resolution: string;
  fps: number;
  assetArchitecture?: string;
  blenderAvailable?: boolean;
  blenderNote?: string;
  visualMetrics: FramePixelMetrics[];
  visualDefects: VisualDefect[];
  continuity: ContinuityAuditSummary;
  assets: AssetAuditSummary;
  audio: AudioAuditSummary;
  tileAudit?: { tileCount: number; maxSeamExcessLuma: number; passed: boolean };
  repairedNotes?: string[];
}

export function generateQAReportMarkdown(input: QAReportInput): string {
  const allDefects = [
    ...input.visualDefects,
    ...input.continuity.defects,
    ...input.assets.defects,
    ...input.audio.defects,
  ];
  const critical = allDefects.filter((d) => d.severity === 'critical' && d.repairStatus === 'detected');
  const major = allDefects.filter((d) => d.severity === 'major' && d.repairStatus === 'detected');
  const repaired = allDefects.filter((d) => d.repairStatus === 'auto-repaired' || d.repairStatus === 'verified-fixed');

  const status =
    critical.length === 0 && major.length === 0
      ? repaired.length > 0
        ? 'PASS_WITH_REPAIRS'
        : 'PASS'
      : 'FAIL';

  const lines: string[] = [];
  lines.push(`# VIDEO_QA_REPORT — ${input.projectName}`);
  lines.push('');
  lines.push(`- **Overall Verdict:** \`${status}\``);
  lines.push(`- **Render Profile:** \`${input.renderProfile}\` (${input.resolution} @ ${input.fps} fps)`);
  lines.push(
    `- **Asset Architecture:** ${input.assetArchitecture ?? 'Blender-free Three.js + GLB/GLTF + GLSL + FFmpeg'} (${input.assets.registryAssets} registered assets, primitivePlaceholders=${input.assets.primitivePlaceholdersDetected ?? 0})`
  );
  if (input.tileAudit) {
    lines.push(
      `- **Tiled High-Res Seam Audit:** ${input.tileAudit.passed ? 'PASS' : 'FAIL'} (${input.tileAudit.tileCount} tiles, maxExcess=${input.tileAudit.maxSeamExcessLuma.toFixed(2)} luma)`
    );
  }
  lines.push(`- **Camera Continuity:** ${input.continuity.cameraSmooth ? 'CONTINUOUS / PASS' : 'DISCONTINUITY DETECTED'} (max step ${input.continuity.maxPositionStepM.toFixed(3)}m, max rot ${input.continuity.maxAngularStepDeg.toFixed(2)}deg)`);
  lines.push(`- **Characters / Objects Audited:** ${input.continuity.charactersChecked} character(s), ${input.continuity.objectsChecked} object(s), ${input.assets.meshCount} meshes`);
  lines.push(`- **Audio Manifest:** ${input.audio.dialogueCount} dialogue(s), ${input.audio.wordCount} synced word cues, ${input.audio.spatialEventCount} spatial events`);
  lines.push('');

  lines.push('## Defect & Repair Log');
  lines.push('');
  if (allDefects.length === 0) {
    lines.push('No defects detected across rendered frames, geometry, materials, continuity, or audio.');
  } else {
    lines.push('| Timestamp | Frame | Screenshot | Severity | Category | Cause | Repair Status |');
    lines.push('| --- | --- | --- | --- | --- | --- | --- |');
    for (const d of allDefects) {
      const ts = typeof d.timestampSec === 'number' && Number.isFinite(d.timestampSec) ? d.timestampSec : 0;
      const frame = d.frame ?? 0;
      const cause = (d.probableCause ?? d.message ?? 'Unspecified defect').replace(/\|/g, '/');
      const repair = (d.suggestedRepair ?? 'Review QA output').replace(/\|/g, '/');
      const repairStatus = d.repairStatus ?? 'detected';
      lines.push(
        `| ${ts.toFixed(2)}s | ${frame} | ${d.screenshotPath ?? '—'} | ${d.severity.toUpperCase()} | \`${d.category}\` | ${cause} | **${repairStatus}** — ${repair} |`
      );
    }
  }
  lines.push('');

  if (input.repairedNotes && input.repairedNotes.length > 0) {
    lines.push('## Auto-Repair Actions Taken');
    for (const n of input.repairedNotes) {
      lines.push(`- ${n}`);
    }
    lines.push('');
  }

  lines.push('## Per-Frame Visual Metrics Summary');
  lines.push('');
  lines.push('| Frame | Time | Mean Luma | Range (P05–P95) | Clipped White | Crushed Black | Edge Energy | DeltaPrev |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const m of input.visualMetrics) {
    lines.push(
      `| ${m.frame} | ${m.timeSec.toFixed(2)}s | ${m.meanLuminance.toFixed(1)} | ${m.p05Luma}–${m.p95Luma} | ${(m.clippedWhiteFrac * 100).toFixed(2)}% | ${(m.crushedBlackFrac * 100).toFixed(2)}% | ${m.edgeEnergy.toFixed(2)} | ${m.diffFromPrev !== undefined ? m.diffFromPrev.toFixed(2) : '—'} |`
    );
  }
  lines.push('');

  return lines.join('\n');
}

export function writeQAReportFile(outPath: string, input: QAReportInput): { markdown: string; passed: boolean } {
  const markdown = generateQAReportMarkdown(input);
  writeFileSync(outPath, markdown, 'utf8');
  const passed = markdown.includes('- **Overall Verdict:** `PASS`') || markdown.includes('- **Overall Verdict:** `PASS_WITH_REPAIRS`');
  return { markdown, passed };
}
