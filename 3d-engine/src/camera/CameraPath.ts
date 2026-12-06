/**
 * CameraPath.ts
 * Multi-segment cut-aware centripetal Catmull-Rom camera trajectory & target spline
 * with smooth C1/C2 velocity flow, stabilized up-vector, and focal-length interpolation.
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
  easeSmoothness?: number; // 0 = continuous spline flow, 1 = C2 smootherstep segment shaping
  followTargetId?: string;
  lookAtTargetId?: string;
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

interface PathSegment {
  startTime: number;
  endTime: number;
  waypoints: CameraWaypoint[];
  posCurve?: THREE.CatmullRomCurve3;
  lookCurve?: THREE.CatmullRomCurve3;
}

/** Convert 35mm full-frame focal length (mm) to vertical FOV (degrees) given sensor height 24mm (or portrait 36mm width). */
export function focalLengthToVerticalFov(focalMm: number, aspect = 16 / 9): number {
  const sensorHeight = aspect >= 1 ? 24 : 36;
  const rad = 2 * Math.atan(sensorHeight / (2 * Math.max(8, focalMm)));
  return THREE.MathUtils.radToDeg(rad);
}

export class CameraPath {
  private readonly waypoints: CameraWaypoint[];
  private readonly cutTimes: number[];
  private readonly segments: PathSegment[] = [];

  constructor(waypoints: CameraWaypoint[], authorizedCutTimes: number[] = []) {
    if (waypoints.length < 1) {
      throw new Error('CameraPath requires at least 1 waypoint');
    }
    this.waypoints = [...waypoints].sort((a, b) => a.time - b.time);
    this.cutTimes = [...authorizedCutTimes].sort((a, b) => a - b);
    this.rebuildSegments();
  }

  private rebuildSegments(): void {
    this.segments.length = 0;
    if (this.cutTimes.length === 0) {
      this.segments.push(this.buildSegment(this.waypoints));
      return;
    }

    let bucket: CameraWaypoint[] = [];
    let cutIdx = 0;
    for (const wp of this.waypoints) {
      while (cutIdx < this.cutTimes.length && wp.time >= this.cutTimes[cutIdx] - 1e-4) {
        if (bucket.length > 0) {
          this.segments.push(this.buildSegment(bucket));
          bucket = [];
        }
        cutIdx++;
      }
      bucket.push(wp);
    }
    if (bucket.length > 0) {
      this.segments.push(this.buildSegment(bucket));
    }
  }

  private buildSegment(wps: CameraWaypoint[]): PathSegment {
    const posCurve =
      wps.length >= 2
        ? new THREE.CatmullRomCurve3(
            wps.map((w) => new THREE.Vector3(...w.position)),
            false,
            'centripetal',
            0.5
          )
        : undefined;
    const lookCurve =
      wps.length >= 2
        ? new THREE.CatmullRomCurve3(
            wps.map((w) => new THREE.Vector3(...w.lookAt)),
            false,
            'centripetal',
            0.5
          )
        : undefined;
    return {
      startTime: wps[0].time,
      endTime: wps[wps.length - 1].time,
      waypoints: wps,
      posCurve,
      lookCurve,
    };
  }

  public getWaypoints(): CameraWaypoint[] {
    return this.waypoints;
  }

  public getCutTimes(): number[] {
    return this.cutTimes;
  }

  public evaluateAt(timeSec: number, aspect = 16 / 9): EvaluatedCameraSample {
    // Select active continuous segment (split cleanly at cut times)
    let seg = this.segments[0];
    for (let s = 0; s < this.segments.length; s++) {
      if (timeSec >= this.segments[s].startTime - 1e-5) {
        seg = this.segments[s];
      } else {
        break;
      }
    }

    const wps = seg.waypoints;
    const n = wps.length;
    if (n === 1 || timeSec <= wps[0].time) {
      const w = wps[0];
      return this.buildSample(
        timeSec,
        new THREE.Vector3(...w.position),
        new THREE.Vector3(...w.lookAt),
        w.focalLengthMm ?? 40,
        w.rollRad ?? 0,
        w.aperture ?? 0.0014,
        aspect
      );
    }
    const last = wps[n - 1];
    if (timeSec >= last.time) {
      return this.buildSample(
        timeSec,
        new THREE.Vector3(...last.position),
        new THREE.Vector3(...last.lookAt),
        last.focalLengthMm ?? 40,
        last.rollRad ?? 0,
        last.aperture ?? 0.0014,
        aspect
      );
    }

    let i = 0;
    while (i < n - 2 && timeSec > wps[i + 1].time) i++;
    const w0 = wps[i];
    const w1 = wps[i + 1];
    const span = Math.max(1e-5, w1.time - w0.time);
    const rawU = clamp((timeSec - w0.time) / span, 0, 1);

    // Avoid mid-path deceleration pulses across intermediate waypoints unless explicitly requested
    const defaultSmooth = n === 2 ? 0.72 : 0.12;
    const smoothWeight = w1.easeSmoothness ?? defaultSmooth;
    const easedU = rawU * (1 - smoothWeight) + smootherstep(0, 1, rawU) * smoothWeight;

    const globalU = (i + easedU) / (n - 1);
    const pos = seg.posCurve!.getPoint(globalU);
    const look = seg.lookCurve!.getPoint(globalU);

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
    const dir = lookAt.clone().sub(position);
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, -1);
    else dir.normalize();

    const upVec = Math.abs(dir.y) > 0.985 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const m = new THREE.Matrix4().lookAt(position, position.clone().add(dir), upVec);
    const quaternion = new THREE.Quaternion().setFromRotationMatrix(m);
    if (Math.abs(rollRad) > 1e-5) {
      quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(dir, rollRad));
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
