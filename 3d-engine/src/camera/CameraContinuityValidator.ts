/**
 * CameraContinuityValidator.ts
 * Validates film-grammar camera continuity:
 * - C0/C1/C2 motion continuity within continuous segments (excluding motivated cuts)
 * - 180-degree line-of-action preservation across interaction shots
 * - Line-of-sight wall/obstacle occlusion verification
 * - Shot-angle variety / anti-repetition check
 */

import * as THREE from 'three';
import { CameraContinuity, type CameraContinuityReport } from './CameraContinuity.js';
import type { EvaluatedCameraSample } from './CameraPath.js';
import type { CameraObstacle } from './CinematographyEngine.js';

export interface ExtendedCameraContinuityReport extends CameraContinuityReport {
  rule180Violations: string[];
  occlusionViolations: string[];
  antiRepetitionIssues: string[];
}

export class CameraContinuityValidator {
  /**
   * Verify 180-degree line of action between two interacting anchors (e.g., speaker & listener, officer & suspect).
   * Returns side crossings across motivated cuts unless a neutral on-axis bridge shot occurs.
   */
  public static check180DegreeRule(
    samples: EvaluatedCameraSample[],
    lineStart: THREE.Vector3,
    lineEnd: THREE.Vector3
  ): string[] {
    const issues: string[] = [];
    const axis = lineEnd.clone().sub(lineStart);
    axis.y = 0;
    if (axis.lengthSq() < 0.04) return issues;
    axis.normalize();

    let establishedSide: number | null = null;
    for (const s of samples) {
      const toCam = s.position.clone().sub(lineStart);
      toCam.y = 0;
      const crossY = axis.x * toCam.z - axis.z * toCam.x;
      if (Math.abs(crossY) < 0.28) continue; // neutral on-axis shot allowed to bridge sides
      const sign = crossY > 0 ? 1 : -1;
      if (establishedSide === null) {
        establishedSide = sign;
      } else if (sign !== establishedSide) {
        issues.push(
          `180-degree line-of-action crossed at t=${s.time.toFixed(2)}s without neutral axis bridge.`
        );
        establishedSide = sign;
      }
    }
    return issues;
  }

  public static validateSequence(
    samples: EvaluatedCameraSample[],
    options: {
      authorizedCutTimes?: number[];
      obstacles?: CameraObstacle[];
      interactionLine?: [THREE.Vector3, THREE.Vector3];
      shotTypes?: string[];
    } = {}
  ): ExtendedCameraContinuityReport {
    const base = CameraContinuity.analyze(samples, {
      authorizedCutTimes: options.authorizedCutTimes,
    });

    const rule180Violations = options.interactionLine
      ? this.check180DegreeRule(samples, options.interactionLine[0], options.interactionLine[1])
      : [];

    const occlusionViolations: string[] = [];
    if (options.obstacles && options.obstacles.length > 0) {
      for (const s of samples) {
        const seg = s.position.clone().sub(s.lookAt);
        const len = seg.length();
        if (len < 0.35) continue;
        const ray = new THREE.Ray(s.lookAt, seg.divideScalar(len));
        for (const obs of options.obstacles) {
          const boxSize = obs.bounds.getSize(new THREE.Vector3());
          if (boxSize.y < 1.4 || obs.bounds.containsPoint(s.lookAt)) continue;
          const hit = ray.intersectBox(obs.bounds, new THREE.Vector3());
          if (hit) {
            const dist = s.lookAt.distanceTo(hit);
            if (dist > 0.35 && dist < len - 0.1) {
              occlusionViolations.push(`Camera line-of-sight occluded by "${obs.id}" at t=${s.time.toFixed(2)}s`);
              break;
            }
          }
        }
      }
    }

    const antiRepetitionIssues: string[] = [];
    if (options.shotTypes && options.shotTypes.length >= 3) {
      const uniq = new Set(options.shotTypes);
      if (uniq.size < 2) {
        antiRepetitionIssues.push(`All ${options.shotTypes.length} shots share the same angle/shot type.`);
      }
    }

    return {
      ...base,
      continuous: base.continuous && rule180Violations.length === 0 && occlusionViolations.length === 0,
      rule180Violations,
      occlusionViolations,
      antiRepetitionIssues,
    };
  }
}
