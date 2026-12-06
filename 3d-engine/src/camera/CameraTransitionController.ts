/**
 * CameraTransitionController.ts
 * Coordinates motivated camera transitions: continuous push-ins/pull-outs,
 * action-matched editorial cuts, rack-focus transitions, and smooth dolly curves.
 */

import type { CameraWaypoint } from './CameraPath.js';
import type { FocusTargetKeyframe } from './FocusController.js';

export interface CameraTransitionSpec {
  timeSec: number;
  kind: 'continuous-glide' | 'motivated-cut' | 'rack-focus' | 'whip-pan';
  fromShotType: string;
  toShotType: string;
  motivation: string;
}

export class CameraTransitionController {
  public static buildShotWaypoints(options: {
    startTime: number;
    endTime: number;
    startPos: [number, number, number];
    endPos: [number, number, number];
    startLook: [number, number, number];
    endLook: [number, number, number];
    focalStartMm: number;
    focalEndMm?: number;
    aperture?: number;
    easeSmoothness?: number;
  }): CameraWaypoint[] {
    return [
      {
        time: options.startTime,
        position: options.startPos,
        lookAt: options.startLook,
        focalLengthMm: options.focalStartMm,
        aperture: options.aperture ?? 0.0014,
        easeSmoothness: options.easeSmoothness ?? 0.35,
      },
      {
        time: Math.max(options.startTime + 0.04, options.endTime - 0.02),
        position: options.endPos,
        lookAt: options.endLook,
        focalLengthMm: options.focalEndMm ?? options.focalStartMm,
        aperture: options.aperture ?? 0.0014,
        easeSmoothness: options.easeSmoothness ?? 0.35,
      },
    ];
  }

  public static buildRackFocusPair(
    startTime: number,
    endTime: number,
    fromSubjectId: string,
    toSubjectId: string,
    aperture = 0.0022
  ): FocusTargetKeyframe[] {
    return [
      { time: startTime, subjectId: fromSubjectId, aperture, maxBlur: 0.0085 },
      { time: endTime, subjectId: toSubjectId, aperture, maxBlur: 0.0085 },
    ];
  }
}
