/**
 * FocusController.ts
 * Rack focus, subject-aware focus tracking, and cinematic depth-of-field computation.
 */

import * as THREE from 'three';
import { clamp, smootherstep } from '../core/DeterministicRuntime.js';

export interface FocusTargetKeyframe {
  time: number;
  worldPoint?: [number, number, number];
  subjectId?: string;
  aperture?: number;
  maxBlur?: number;
}

export interface EvaluatedFocus {
  focusDistanceM: number;
  aperture: number;
  maxBlur: number;
}

export class FocusController {
  private readonly keys: FocusTargetKeyframe[] = [];

  public addKeyframe(key: FocusTargetKeyframe): void {
    this.keys.push(key);
    this.keys.sort((a, b) => a.time - b.time);
  }

  public getKeyframes(): FocusTargetKeyframe[] {
    return this.keys;
  }

  public evaluateAt(
    timeSec: number,
    camPos: THREE.Vector3,
    defaultLookAt: THREE.Vector3,
    resolveSubjectPos?: (id: string) => THREE.Vector3 | undefined
  ): EvaluatedFocus {
    if (!this.keys.length) {
      return {
        focusDistanceM: Math.max(0.1, camPos.distanceTo(defaultLookAt)),
        aperture: 0.0014,
        maxBlur: 0.007,
      };
    }

    const resolvePoint = (k: FocusTargetKeyframe): THREE.Vector3 => {
      if (k.subjectId && resolveSubjectPos) {
        const p = resolveSubjectPos(k.subjectId);
        if (p) return p;
      }
      return k.worldPoint ? new THREE.Vector3(...k.worldPoint) : defaultLookAt;
    };

    if (timeSec <= this.keys[0].time || this.keys.length === 1) {
      const k = this.keys[0];
      return {
        focusDistanceM: Math.max(0.08, camPos.distanceTo(resolvePoint(k))),
        aperture: k.aperture ?? 0.0014,
        maxBlur: k.maxBlur ?? 0.007,
      };
    }

    const last = this.keys[this.keys.length - 1];
    if (timeSec >= last.time) {
      return {
        focusDistanceM: Math.max(0.08, camPos.distanceTo(resolvePoint(last))),
        aperture: last.aperture ?? 0.0014,
        maxBlur: last.maxBlur ?? 0.007,
      };
    }

    let i = 0;
    while (i < this.keys.length - 2 && timeSec > this.keys[i + 1].time) i++;
    const a = this.keys[i];
    const b = this.keys[i + 1];
    const u = smootherstep(a.time, b.time, timeSec);
    const pA = resolvePoint(a);
    const pB = resolvePoint(b);
    const focusPoint = pA.clone().lerp(pB, u);

    return {
      focusDistanceM: clamp(camPos.distanceTo(focusPoint), 0.08, 250),
      aperture: THREE.MathUtils.lerp(a.aperture ?? 0.0014, b.aperture ?? 0.0014, u),
      maxBlur: THREE.MathUtils.lerp(a.maxBlur ?? 0.007, b.maxBlur ?? 0.007, u),
    };
  }
}
