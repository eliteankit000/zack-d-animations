/**
 * CameraDirector.ts
 * Master camera controller coordinating continuous world spline paths,
 * focus tracking, collision avoidance, and continuity verification.
 */

import * as THREE from 'three';
import { CameraContinuity, type CameraContinuityReport } from './CameraContinuity.js';
import { CameraPath, type CameraWaypoint, type EvaluatedCameraSample } from './CameraPath.js';
import { CinematographyEngine, type CameraObstacle } from './CinematographyEngine.js';
import { FocusController } from './FocusController.js';

export class CameraDirector {
  private path: CameraPath;
  public readonly focus = new FocusController();
  public readonly camera: THREE.PerspectiveCamera;
  private authorizedCutTimes: number[] = [];

  constructor(fov = 40, aspect = 16 / 9, initialWaypoints?: CameraWaypoint[]) {
    this.camera = new THREE.PerspectiveCamera(fov, aspect, 0.05, 320);
    this.path = new CameraPath(
      initialWaypoints ?? [
        { time: 0, position: [0, 1.6, 3.2], lookAt: [0, 1.2, 0], focalLengthMm: 42 },
      ]
    );
  }

  public setPath(waypoints: CameraWaypoint[], authorizedCutTimes: number[] = []): void {
    this.path = new CameraPath(waypoints, authorizedCutTimes);
    this.authorizedCutTimes = authorizedCutTimes;
  }

  public evaluateAt(
    timeSec: number,
    options: {
      aspect?: number;
      obstacles?: CameraObstacle[];
      terrainHeightAt?: (x: number, z: number) => number;
      resolveSubjectPos?: (id: string) => THREE.Vector3 | undefined;
    } = {}
  ): EvaluatedCameraSample & { focusDistanceM: number; maxBlur: number } {
    const aspect = options.aspect ?? this.camera.aspect;
    const sample = this.path.evaluateAt(timeSec, aspect);
    const safePos =
      options.obstacles || options.terrainHeightAt
        ? CinematographyEngine.avoidCollisions(
            sample.position,
            sample.lookAt,
            options.obstacles ?? [],
            options.terrainHeightAt,
            0.22
          )
        : sample.position;

    const focusInfo = this.focus.evaluateAt(timeSec, safePos, sample.lookAt, options.resolveSubjectPos);
    const hasExplicitFocusKeys = this.focus.getKeyframes().length > 0;

    this.camera.fov = sample.fovDeg;
    this.camera.aspect = aspect;
    this.camera.position.copy(safePos);
    this.camera.quaternion.copy(sample.quaternion);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld(true);

    return {
      ...sample,
      position: safePos,
      focusDistanceM: hasExplicitFocusKeys ? focusInfo.focusDistanceM : sample.focusDistance,
      aperture: hasExplicitFocusKeys ? focusInfo.aperture : sample.aperture,
      maxBlur: focusInfo.maxBlur,
    };
  }

  public verifyContinuity(durationSec: number, sampleStepSec = 1 / 30): CameraContinuityReport {
    const samples: EvaluatedCameraSample[] = [];
    for (let t = 0; t <= durationSec + 1e-6; t += sampleStepSec) {
      samples.push(this.path.evaluateAt(Math.min(t, durationSec), this.camera.aspect));
    }
    return CameraContinuity.analyze(samples, { authorizedCutTimes: this.authorizedCutTimes });
  }
}
