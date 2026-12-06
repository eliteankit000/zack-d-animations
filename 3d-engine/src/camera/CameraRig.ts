/**
 * CameraRig.ts
 * Physical camera support rig evaluation: dolly, crane, steadicam damping,
 * shoulder-mount OTS, and subtle deterministic FBM handheld micro-motion.
 */

import * as THREE from 'three';
import { fbm2D } from '../core/DeterministicRuntime.js';

export type CameraRigMode = 'dolly' | 'crane' | 'steadicam' | 'shoulder-ots' | 'handheld-subtle' | 'tripod';

export class CameraRig {
  public static applyRigMotion(
    basePosition: THREE.Vector3,
    baseLookAt: THREE.Vector3,
    mode: CameraRigMode,
    timeSec: number,
    focalLengthMm = 50
  ): { position: THREE.Vector3; lookAt: THREE.Vector3; rollRad: number } {
    const pos = basePosition.clone();
    const look = baseLookAt.clone();
    let rollRad = 0;

    if (mode === 'handheld-subtle' || mode === 'shoulder-ots') {
      const amp = (mode === 'handheld-subtle' ? 0.008 : 0.004) * Math.min(1.4, 50 / Math.max(18, focalLengthMm));
      const nx = fbm2D(timeSec * 0.75, 11.3, 2) * amp;
      const ny = fbm2D(timeSec * 0.9, 27.7, 2) * amp * 0.85;
      const nz = fbm2D(timeSec * 0.65, 41.1, 2) * amp * 0.6;
      pos.add(new THREE.Vector3(nx, ny, nz));
      look.add(new THREE.Vector3(nx * 0.45, ny * 0.45, nz * 0.45));
      rollRad = fbm2D(timeSec * 0.55, 63.9, 2) * (mode === 'handheld-subtle' ? 0.008 : 0.004);
    } else if (mode === 'steadicam') {
      const floatY = Math.sin(timeSec * 1.4) * 0.004;
      pos.y += floatY;
      look.y += floatY * 0.4;
    }

    return { position: pos, lookAt: look, rollRad };
  }
}
