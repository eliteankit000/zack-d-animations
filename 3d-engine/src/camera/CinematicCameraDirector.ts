/**
 * CinematicCameraDirector.ts
 * Story-driven film cinematographer generating motivated, continuous & cut-separated
 * shot coverage from StoryProductionPlan + live scene anchor resolvers,
 * enforcing lens selection, 180-degree geography, and non-repetitive shot variation.
 */

import * as THREE from 'three';
import type { StoryProductionPlan, StoryEvent } from '../story/StoryEventPlanner.js';
import type { CameraDirector } from './CameraDirector.js';
import type { CameraWaypoint } from './CameraPath.js';
import { CameraShotLibrary, type CinematicShotType } from './CameraShotLibrary.js';
import { LensProfileManager } from './LensProfileManager.js';

export interface SceneSubjectSnapshot {
  position: [number, number, number];
  yawRad: number;
}

export type ResolveSubjectTransformAt = (subjectId: string, timeSec: number) => SceneSubjectSnapshot | undefined;

export class CinematicCameraDirector {
  public static buildDirectorCoverage(options: {
    plan: StoryProductionPlan;
    resolveTransform: ResolveSubjectTransformAt;
    screenSideSign?: 1 | -1;
  }): {
    waypoints: CameraWaypoint[];
    authorizedCutTimes: number[];
    shotTypes: CinematicShotType[];
  } {
    const { plan, resolveTransform } = options;
    const screenSide: 1 | -1 = options.screenSideSign ?? 1;
    const waypoints: CameraWaypoint[] = [];
    const authorizedCutTimes: number[] = [];
    const shotTypes: CinematicShotType[] = [];

    plan.events.forEach((evt: StoryEvent, idx: number) => {
      const shotType = evt.cameraInstructions.shotType as CinematicShotType;
      const lens = LensProfileManager.getProfile(evt.cameraInstructions.lensMm);
      shotTypes.push(shotType);

      if (evt.cameraInstructions.allowCut && idx > 0) {
        authorizedCutTimes.push(evt.startTime);
      }

      const subStart = resolveTransform(evt.cameraInstructions.subjectId, evt.startTime) ?? {
        position: [0, 0, 0],
        yawRad: 0,
      };
      const subEnd = resolveTransform(evt.cameraInstructions.subjectId, evt.endTime) ?? subStart;

      const startPosVec = new THREE.Vector3(...subStart.position);
      const endPosVec = new THREE.Vector3(...subEnd.position);

      const startPlace = CameraShotLibrary.computeWorldPlacement(shotType, startPosVec, subStart.yawRad, screenSide);
      const endPlace = CameraShotLibrary.computeWorldPlacement(shotType, endPosVec, subEnd.yawRad, screenSide);

      // Apply motivated camera movement delta (push-in, pull-out, orbit, track)
      const move = evt.cameraInstructions.movement;
      const endCam = new THREE.Vector3(...endPlace.position);
      const endLook = new THREE.Vector3(...endPlace.lookAt);

      if (move === 'push-in') {
        endCam.lerp(endLook, 0.16);
      } else if (move === 'pull-out') {
        const away = endCam.clone().sub(endLook).normalize();
        endCam.addScaledVector(away, 0.75);
      } else if (move === 'orbit') {
        const rel = endCam.clone().sub(endLook);
        rel.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.28 * screenSide);
        endCam.copy(endLook).add(rel);
      }

      // If previous waypoint ends right before a cut, avoid exact timestamp collision
      const t0 = idx === 0 ? evt.startTime : evt.startTime + 0.005;
      const t1 = Math.max(t0 + 0.08, evt.endTime - 0.02);

      waypoints.push({
        time: Number(t0.toFixed(4)),
        position: startPlace.position,
        lookAt: startPlace.lookAt,
        focalLengthMm: lens.focalLengthMm,
        aperture: lens.defaultAperture,
        easeSmoothness: 0.35,
      });

      waypoints.push({
        time: Number(t1.toFixed(4)),
        position: [endCam.x, endCam.y, endCam.z],
        lookAt: [endLook.x, endLook.y, endLook.z],
        focalLengthMm: move === 'push-in' ? Math.min(100, lens.focalLengthMm + 6) : lens.focalLengthMm,
        aperture: lens.defaultAperture,
        easeSmoothness: 0.35,
      });
    });

    return { waypoints, authorizedCutTimes, shotTypes };
  }

  public static applyCoverageToDirector(
    director: CameraDirector,
    coverage: { waypoints: CameraWaypoint[]; authorizedCutTimes: number[] }
  ): void {
    director.setPath(coverage.waypoints, coverage.authorizedCutTimes);
  }
}
