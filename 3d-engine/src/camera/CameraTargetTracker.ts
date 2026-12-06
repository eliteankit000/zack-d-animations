/**
 * CameraTargetTracker.ts
 * Computes rule-of-thirds lead space, headroom, and midpoint framing for single subjects,
 * two-character interactions, and object detail inserts.
 */

import * as THREE from 'three';

export interface FramingTargetOptions {
  primaryPos: THREE.Vector3;
  primaryForward?: THREE.Vector3;
  secondaryPos?: THREE.Vector3;
  headroomOffsetM?: number;
  leadSpaceM?: number;
}

export class CameraTargetTracker {
  public static computeFramedLookAt(opts: FramingTargetOptions): THREE.Vector3 {
    const out = opts.primaryPos.clone();
    if (opts.secondaryPos) {
      out.lerp(opts.secondaryPos, 0.42);
    }
    if (opts.headroomOffsetM != null) {
      out.y += opts.headroomOffsetM;
    }
    if (opts.primaryForward && opts.leadSpaceM) {
      out.addScaledVector(opts.primaryForward.clone().normalize(), opts.leadSpaceM);
    }
    return out;
  }
}
