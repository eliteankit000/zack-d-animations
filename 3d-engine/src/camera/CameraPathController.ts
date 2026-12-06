/**
 * CameraPathController.ts
 * Cut-aware multi-segment camera path wrapper supporting dynamic waypoint generation,
 * lens selection, and CameraDirector synchronization.
 */

import type { CameraDirector } from './CameraDirector.js';
import { CameraPath, type CameraWaypoint, type EvaluatedCameraSample } from './CameraPath.js';

export class CameraPathController {
  private path: CameraPath;

  constructor(waypoints: CameraWaypoint[], authorizedCutTimes: number[] = []) {
    this.path = new CameraPath(waypoints, authorizedCutTimes);
  }

  public bindToDirector(director: CameraDirector): void {
    director.setPath(this.path.getWaypoints(), this.path.getCutTimes());
  }

  public evaluateAt(timeSec: number, aspect = 16 / 9): EvaluatedCameraSample {
    return this.path.evaluateAt(timeSec, aspect);
  }
}
