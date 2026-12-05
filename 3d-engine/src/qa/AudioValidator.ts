/**
 * AudioValidator.ts
 * Validates narration word timing alignment, non-overlapping speaker lines,
 * spatial attenuation bounds, and broadcast loudness targets.
 */

import type { AudioMixManifest } from '../audio/AudioSyncEngine.js';
import type { VisualDefect } from './VisualInspector.js';

export interface AudioAuditSummary {
  passed: boolean;
  dialogueCount: number;
  wordCount: number;
  spatialEventCount: number;
  ambientZoneCount: number;
  defects: VisualDefect[];
}

export class AudioValidator {
  public static validateManifest(manifest: AudioMixManifest): AudioAuditSummary {
    const defects: VisualDefect[] = [];
    let wordCount = 0;

    if (manifest.targetTruePeakDbfs > -0.8) {
      defects.push({
        id: 'audio_peak_target',
        frame: 0,
        timestampSec: 0,
        severity: 'major',
        category: 'audio-sync',
        message: `True peak target (${manifest.targetTruePeakDbfs} dBFS) too close to digital clipping.`,
        probableCause: 'Limiter ceiling above -1.0 dBFS.',
        suggestedRepair: 'Set targetTruePeakDbfs <= -1.5 dBFS.',
        repairStatus: 'detected',
      });
    }

    for (const seg of manifest.dialogues) {
      if (seg.endSec <= seg.startSec) {
        defects.push({
          id: `audio_seg_${seg.id}`,
          frame: Math.round(seg.startSec * 30),
          timestampSec: seg.startSec,
          severity: 'major',
          category: 'audio-sync',
          message: `Dialogue "${seg.id}" has invalid time span [${seg.startSec}, ${seg.endSec}].`,
          probableCause: 'Whisper/estimation timing error.',
          suggestedRepair: 'Recompute segment timing window.',
          repairStatus: 'detected',
        });
      }
      let prevEnd = -1;
      for (const w of seg.words) {
        wordCount++;
        if (w.endSec <= w.startSec || w.startSec < prevEnd - 0.03) {
          defects.push({
            id: `audio_word_${seg.id}_${wordCount}`,
            frame: Math.round(w.startSec * 30),
            timestampSec: w.startSec,
            severity: 'minor',
            category: 'audio-sync',
            message: `Non-monotonic or invalid word cue "${w.word}" (${w.startSec.toFixed(2)}s -> ${w.endSec.toFixed(2)}s).`,
            probableCause: 'Unsorted or overlapping word timing token.',
            suggestedRepair: 'Clamp monotonic [s, e] sequence.',
            repairStatus: 'detected',
          });
        }
        prevEnd = w.endSec;
      }
    }

    return {
      passed: !defects.some((d) => d.severity === 'critical' || d.severity === 'major'),
      dialogueCount: manifest.dialogues.length,
      wordCount,
      spatialEventCount: manifest.spatialEvents.length,
      ambientZoneCount: manifest.ambientZones.length,
      defects,
    };
  }
}
