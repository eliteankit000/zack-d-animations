/**
 * CinematographyEngine.ts
 * Story-driven camera techniques (dolly, orbit, crane, tracking, fly-through, macro,
 * close-up, wide-angle) + camera collision avoidance + composition framing helpers.
 */

import * as THREE from 'three';
import type { CameraWaypoint } from './CameraPath.js';

export type ShotTechnique =
  | 'dolly'
  | 'tracking'
  | 'orbit'
  | 'crane'
  | 'truck'
  | 'pan'
  | 'tilt'
  | 'fly-through'
  | 'macro'
  | 'close-up'
  | 'wide-angle';

export interface CameraObstacle {
  id: string;
  bounds: THREE.Box3;
}

export class CinematographyEngine {
  /** Generate smooth orbit waypoints around a focal target. */
  public static buildOrbitWaypoints(
    center: [number, number, number],
    radiusM: number,
    heightOffsetM: number,
    startAngleRad: number,
    endAngleRad: number,
    startTime: number,
    endTime: number,
    steps = 5,
    focalLengthMm = 45
  ): CameraWaypoint[] {
    const out: CameraWaypoint[] = [];
    for (let i = 0; i < steps; i++) {
      const u = i / Math.max(1, steps - 1);
      const a = startAngleRad + (endAngleRad - startAngleRad) * u;
      out.push({
        time: startTime + (endTime - startTime) * u,
        position: [center[0] + Math.sin(a) * radiusM, center[1] + heightOffsetM, center[2] + Math.cos(a) * radiusM],
        lookAt: center,
        focalLengthMm,
      });
    }
    return out;
  }

  /** Generate crane push-in or pull-out waypoints. */
  public static buildCraneWaypoints(
    startPos: [number, number, number],
    endPos: [number, number, number],
    startLook: [number, number, number],
    endLook: [number, number, number],
    startTime: number,
    endTime: number,
    focalStart = 35,
    focalEnd = 55
  ): CameraWaypoint[] {
    const midTime = (startTime + endTime) * 0.5;
    const midPos: [number, number, number] = [
      (startPos[0] + endPos[0]) * 0.5,
      (startPos[1] + endPos[1]) * 0.5 + 0.12,
      (startPos[2] + endPos[2]) * 0.5,
    ];
    const midLook: [number, number, number] = [
      (startLook[0] + endLook[0]) * 0.5,
      (startLook[1] + endLook[1]) * 0.5,
      (startLook[2] + endLook[2]) * 0.5,
    ];
    return [
      { time: startTime, position: startPos, lookAt: startLook, focalLengthMm: focalStart },
      { time: midTime, position: midPos, lookAt: midLook, focalLengthMm: (focalStart + focalEnd) * 0.5 },
      { time: endTime, position: endPos, lookAt: endLook, focalLengthMm: focalEnd },
    ];
  }

  /** Push camera smoothly out of terrain/obstacles and avoid line-of-sight wall occlusion. */
  public static avoidCollisions(
    camPos: THREE.Vector3,
    lookAt: THREE.Vector3,
    obstacles: CameraObstacle[],
    terrainHeightAt?: (x: number, z: number) => number,
    clearanceM = 0.25
  ): THREE.Vector3 {
    const out = camPos.clone();
    if (terrainHeightAt) {
      const groundY = terrainHeightAt(out.x, out.z);
      if (out.y < groundY + clearanceM) {
        out.y = groundY + clearanceM;
      }
    }

    const expanded = new THREE.Box3();
    for (const obs of obstacles) {
      expanded.copy(obs.bounds).expandByScalar(clearanceM);
      // 1. If camera lies inside an obstacle box, push outward along the shortest box face normal
      if (expanded.containsPoint(out)) {
        const dxMin = Math.abs(out.x - expanded.min.x);
        const dxMax = Math.abs(expanded.max.x - out.x);
        const dyMin = Math.abs(out.y - expanded.min.y);
        const dyMax = Math.abs(expanded.max.y - out.y);
        const dzMin = Math.abs(out.z - expanded.min.z);
        const dzMax = Math.abs(expanded.max.z - out.z);
        const minPen = Math.min(dxMin, dxMax, dyMin, dyMax, dzMin, dzMax);
        if (minPen === dxMin) out.x = expanded.min.x;
        else if (minPen === dxMax) out.x = expanded.max.x;
        else if (minPen === dzMin) out.z = expanded.min.z;
        else if (minPen === dzMax) out.z = expanded.max.z;
        else if (minPen === dyMax) out.y = expanded.max.y;
        else out.y = expanded.min.y;
      }

      // 2. Ray-box occlusion test along segment (lookAt -> out): keep camera inside unobstructed side of walls
      const segVec = out.clone().sub(lookAt);
      const segLen = segVec.length();
      if (segLen > 0.35 && !expanded.containsPoint(lookAt)) {
        const rayDir = segVec.clone().divideScalar(segLen);
        const ray = new THREE.Ray(lookAt, rayDir);
        const hit = ray.intersectBox(obs.bounds, new THREE.Vector3());
        if (hit) {
          const hitDist = lookAt.distanceTo(hit);
          // Only pull in front of large structural occluders (> 1.4m tall) between lookAt and camera
          const boxSize = obs.bounds.getSize(new THREE.Vector3());
          if (boxSize.y >= 1.4 && hitDist > 0.35 && hitDist < segLen - 0.05) {
            out.copy(lookAt).addScaledVector(rayDir, Math.max(0.35, hitDist - clearanceM));
          }
        }
      }
    }
    return out;
  }

  /** Compute screen-space framing score [0..1] for a subject bounding box inside a camera frustum. */
  public static analyzeComposition(
    camera: THREE.PerspectiveCamera,
    subjectWorldBox: THREE.Box3
  ): { inView: boolean; screenFillRatio: number; centeredness: number } {
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
    const min = subjectWorldBox.min;
    const max = subjectWorldBox.max;
    const corners = [
      new THREE.Vector3(min.x, min.y, min.z),
      new THREE.Vector3(max.x, min.y, min.z),
      new THREE.Vector3(min.x, max.y, min.z),
      new THREE.Vector3(max.x, max.y, min.z),
      new THREE.Vector3(min.x, min.y, max.z),
      new THREE.Vector3(max.x, min.y, max.z),
      new THREE.Vector3(min.x, max.y, max.z),
      new THREE.Vector3(max.x, max.y, max.z),
    ];
    let ndcMinX = Infinity;
    let ndcMaxX = -Infinity;
    let ndcMinY = Infinity;
    let ndcMaxY = -Infinity;
    let anyInFront = false;

    for (const c of corners) {
      c.project(camera);
      if (c.z >= -1 && c.z <= 1) anyInFront = true;
      ndcMinX = Math.min(ndcMinX, c.x);
      ndcMaxX = Math.max(ndcMaxX, c.x);
      ndcMinY = Math.min(ndcMinY, c.y);
      ndcMaxY = Math.max(ndcMaxY, c.y);
    }

    const clampedW = Math.max(0, Math.min(1, ndcMaxX) - Math.max(-1, ndcMinX)) * 0.5;
    const clampedH = Math.max(0, Math.min(1, ndcMaxY) - Math.max(-1, ndcMinY)) * 0.5;
    const screenFillRatio = clampedW * clampedH;
    const cx = (ndcMinX + ndcMaxX) * 0.5;
    const cy = (ndcMinY + ndcMaxY) * 0.5;
    const centeredness = Math.max(0, 1 - Math.hypot(cx, cy) * 0.7);
    const inView = anyInFront && screenFillRatio > 0.005;
    return { inView, screenFillRatio, centeredness };
  }
}
