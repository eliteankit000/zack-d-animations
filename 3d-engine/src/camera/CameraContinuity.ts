/**
 * CameraContinuity.ts
 * Validates C0/C1/C2 camera continuity across a sequence of timestamps,
 * detecting unintended hard cuts, teleports, velocity spikes, or orientation snaps.
 */

import type { EvaluatedCameraSample } from './CameraPath.js';

export interface CameraContinuityViolation {
  time: number;
  kind: 'position-jump' | 'velocity-spike' | 'orientation-snap' | 'fov-jump';
  magnitude: number;
  threshold: number;
  details: string;
}

export interface CameraContinuityReport {
  continuous: boolean;
  maxPositionStepM: number;
  maxSpeedMps: number;
  maxAngularStepDeg: number;
  violations: CameraContinuityViolation[];
}

export class CameraContinuity {
  public static analyze(
    samples: EvaluatedCameraSample[],
    options: {
      maxSpeedMps?: number;
      maxAngularSpeedDegPerSec?: number;
      maxFovSpeedDegPerSec?: number;
      authorizedCutTimes?: number[];
    } = {}
  ): CameraContinuityReport {
    const maxSpeed = options.maxSpeedMps ?? 28.0;
    const maxAngSpeed = options.maxAngularSpeedDegPerSec ?? 220.0;
    const maxFovSpeed = options.maxFovSpeedDegPerSec ?? 90.0;
    const cuts = options.authorizedCutTimes ?? [];

    const violations: CameraContinuityViolation[] = [];
    let maxPositionStepM = 0;
    let maxSpeedMps = 0;
    let maxAngularStepDeg = 0;

    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1];
      const b = samples[i];
      const dt = Math.max(1e-4, b.time - a.time);

      const isAuthorizedCut = cuts.some((ct) => ct >= a.time - 1e-4 && ct <= b.time + 1e-4);
      if (isAuthorizedCut) continue;

      const dist = a.position.distanceTo(b.position);
      const speed = dist / dt;
      maxPositionStepM = Math.max(maxPositionStepM, dist);
      maxSpeedMps = Math.max(maxSpeedMps, speed);

      const angDeg = (a.quaternion.angleTo(b.quaternion) * 180) / Math.PI;
      const angSpeed = angDeg / dt;
      maxAngularStepDeg = Math.max(maxAngularStepDeg, angDeg);

      const fovRate = Math.abs(b.fovDeg - a.fovDeg) / dt;

      if (dist > 1.5 && speed > maxSpeed) {
        violations.push({
          time: b.time,
          kind: dist > 3.0 ? 'position-jump' : 'velocity-spike',
          magnitude: speed,
          threshold: maxSpeed,
          details: `Camera moved ${dist.toFixed(2)}m in ${dt.toFixed(3)}s (${speed.toFixed(1)} m/s)`,
        });
      }
      if (angSpeed > maxAngSpeed && angDeg > 18) {
        violations.push({
          time: b.time,
          kind: 'orientation-snap',
          magnitude: angSpeed,
          threshold: maxAngSpeed,
          details: `Camera rotated ${angDeg.toFixed(1)} deg in ${dt.toFixed(3)}s`,
        });
      }
      if (fovRate > maxFovSpeed) {
        violations.push({
          time: b.time,
          kind: 'fov-jump',
          magnitude: fovRate,
          threshold: maxFovSpeed,
          details: `FOV jumped by ${Math.abs(b.fovDeg - a.fovDeg).toFixed(1)} deg in ${dt.toFixed(3)}s`,
        });
      }
    }

    return {
      continuous: violations.length === 0,
      maxPositionStepM,
      maxSpeedMps,
      maxAngularStepDeg,
      violations,
    };
  }
}
