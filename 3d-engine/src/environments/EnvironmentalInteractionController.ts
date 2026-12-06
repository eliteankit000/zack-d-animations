/**
 * EnvironmentalInteractionController.ts
 * Coordinates articulated environment props (hinged doors, sliding chairs,
 * car doors & wheels) deterministically from the timeline.
 */

import * as THREE from 'three';

export class EnvironmentalInteractionController {
  public static setHingeAngle(hingePivot: THREE.Object3D | undefined, angleRad: number, axis: 'x' | 'y' | 'z' = 'y'): void {
    if (!hingePivot) return;
    hingePivot.rotation[axis] = angleRad;
    hingePivot.updateMatrixWorld(true);
  }

  public static setWheelRoll(wheels: THREE.Object3D[], distanceM: number, wheelRadiusM = 0.34): void {
    const angle = distanceM / Math.max(0.1, wheelRadiusM);
    for (const w of wheels) {
      w.rotation.x = angle;
    }
  }
}
