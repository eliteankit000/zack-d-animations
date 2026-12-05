/**
 * CameraPath.ts
 * Centripetal Catmull-Rom camera trajectory & target spline with smooth C1/C2
 * velocity profiling, quaternion orientation slerp, and focal-length interpolation.
 */

import * as THREE from 'three';
import { clamp, smootherstep } from '../core/DeterministicRuntime.js';

export interface CameraWaypoint {
  time: number;
  position: [number, number, number];
  lookAt: [number, number, number];
  focalLengthMm?: number; // 35mm full-frame focal length (default 40mm)
  rollRad?: number;
  aperture?: number;
  easeSmoothness?: number; // 0 = linear u, 1 = C2 smootherstep segment shaping
}

export interface EvaluatedCameraSample {
  time: number;
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
  quaternion: THREE.Quaternion;
  fovDeg: number;
  focalLengthMm: number;
  focusDistance: number;
  aperture: number;
  rollRad: number;
}

/** Convert 35mm full-frame focal length (mm) to vertical FOV (degrees) given sensor height 24mm (or portrait 36mm width). */
export function focalLengthToVerticalFov(focalMm: number, aspect = 16 / 9): number {
  const sensorHeight = aspect >= 1 ? 24 : 36;
  const rad = 2 * Math.atan(sensorHeight / (2 * Math.max(8, focalMm)));
  return THREE.MathUtils.radToDeg(rad);
}

export class CameraPath {
  private readonly waypoints: CameraWaypoint[];
  private posCurve?: THREE.CatmullRomCurve3;
  private lookCurve?: THREE.CatmullRomCurve3;

  constructor(waypoints: CameraWaypoint[]) {
    if (waypoints.length < 1) {
      throw new Error('CameraPath requires at least 1 waypoint');
    }
    this.waypoints = [...waypoints].sort((a, b) => a.time - b.time);
    this.rebuildCurves();
  }

  private rebuildCurves(): void {
    if (this.waypoints.length >= 2) {
      const pts = this.waypoints.map((w) => new THREE.Vector3(...w.position));
      const looks = this.waypoints.map((w) => new THREE.Vector3(...w.lookAt));
      this.posCurve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
      this.lookCurve = new THREE.CatmullRomCurve3(looks, false, 'centripetal', 0.5);
    }
  }

  public getWaypoints(): CameraWaypoint[] {
    return this.waypoints;
  }

  public evaluateAt(timeSec: number, aspect = 16 / 9): EvaluatedCameraSample {
    const n = this.waypoints.length;
    if (n === 1 || timeSec <= this.waypoints[0].time) {
      const w = this.waypoints[0];
      return this.buildSample(timeSec, new THREE.Vector3(...w.position), new THREE.Vector3(...w.lookAt), w.focalLengthMm ?? 40, w.rollRad ?? 0, w.aperture ?? 0.0014, aspect);
    }
    const last = this.waypoints[n - 1];
    if (timeSec >= last.time) {
      return this.buildSample(timeSec, new THREE.Vector3(...last.position), new THREE.Vector3(...last.lookAt), last.focalLengthMm ?? 40, last.rollRad ?? 0, last.aperture ?? 0.0014, aspect);
    }

    // Locate segment [i, i+1]
    let i = 0;
    while (i < n - 2 && timeSec > this.waypoints[i + 1].time) i++;
    const w0 = this.waypoints[i];
    const w1 = this.waypoints[i + 1];
    const span = Math.max(1e-5, w1.time - w0.time);
    const rawU = clamp((timeSec - w0.time) / span, 0, 1);
    const smoothWeight = w1.easeSmoothness ?? 0.65;
    const easedU = rawU * (1 - smoothWeight) + smootherstep(0, 1, rawU) * smoothWeight;

    // Global spline parameter t in [0, 1] mapped piecewise across waypoints
    const globalU = (i + easedU) / (n - 1);
    const pos = this.posCurve!.getPoint(globalU);
    const look = this.lookCurve!.getPoint(globalU);

    const focal = THREE.MathUtils.lerp(w0.focalLengthMm ?? 40, w1.focalLengthMm ?? 40, easedU);
    const roll = THREE.MathUtils.lerp(w0.rollRad ?? 0, w1.rollRad ?? 0, easedU);
    const aperture = THREE.MathUtils.lerp(w0.aperture ?? 0.0014, w1.aperture ?? 0.0014, easedU);

    return this.buildSample(timeSec, pos, look, focal, roll, aperture, aspect);
  }

  private buildSample(
    time: number,
    position: THREE.Vector3,
    lookAt: THREE.Vector3,
    focalLengthMm: number,
    rollRad: number,
    aperture: number,
    aspect: number
  ): EvaluatedCameraSample {
    const m = new THREE.Matrix4().lookAt(position, lookAt, new THREE.Vector3(0, 1, 0));
    const quaternion = new THREE.Quaternion().setFromRotationMatrix(m);
    if (Math.abs(rollRad) > 1e-5) {
      const forward = lookAt.clone().sub(position).normalize();
      quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(forward, rollRad));
    }
    return {
      time,
      position,
      lookAt,
      quaternion,
      fovDeg: focalLengthToVerticalFov(focalLengthMm, aspect),
      focalLengthMm,
      focusDistance: Math.max(0.08, position.distanceTo(lookAt)),
      aperture,
      rollRad,
    };
  }
}
