/**
 * DetailLODManager.ts
 * Unified scale-aware detail controller (LOD 0 Extreme Close-Up .. LOD 4 Distant Background)
 * computing active LOD band from camera distance, vertical FOV, and projected screen height.
 */

import * as THREE from 'three';

export type MicroDetailLOD = 0 | 1 | 2 | 3 | 4;

export interface LODBudget {
  lod: MicroDetailLOD;
  label: string;
  projectedScreenHeightFrac: number;
  maxAnisotropy: number;
  enableMicroNormal: boolean;
  enableContactShadows: boolean;
  enableSecondaryMotion: boolean;
}

export class DetailLODManager {
  /**
   * Computes projected vertical screen fraction and returns the matching LOD 0..4 budget:
   * - LOD 0 (Extreme Close-Up, >= 0.42 screen height): faces, hands, food, hero story props
   * - LOD 1 (Close-Up, >= 0.22): upper body, interactive objects, vehicle doors/seats
   * - LOD 2 (Medium Shot, >= 0.10): full character, tables, foreground architecture
   * - LOD 3 (Wide Shot, >= 0.035): street environment, background characters, storefronts
   * - LOD 4 (Distant Background, < 0.035): skyline, far traffic, background silhouettes
   */
  public static evaluateLOD(
    subjectWorldPos: THREE.Vector3,
    subjectHeightM: number,
    cameraPos: THREE.Vector3,
    verticalFovDeg = 45,
    isHeroForeground = false
  ): LODBudget {
    const dist = Math.max(0.25, subjectWorldPos.distanceTo(cameraPos));
    const frustumH = 2 * dist * Math.tan(THREE.MathUtils.degToRad(verticalFovDeg * 0.5));
    const frac = Math.min(2.0, subjectHeightM / Math.max(0.05, frustumH));

    // Never allow foreground hero actors or critical close-up props to degrade below LOD 1
    let lod: MicroDetailLOD;
    if (frac >= 0.42) lod = 0;
    else if (frac >= 0.22) lod = 1;
    else if (frac >= 0.10) lod = 2;
    else if (frac >= 0.035) lod = 3;
    else lod = 4;

    if (isHeroForeground && lod > 1 && dist < 8.5) {
      lod = Math.min(lod, 1) as MicroDetailLOD;
    }

    const labels = [
      'LOD 0 (Extreme Close-Up)',
      'LOD 1 (Close-Up)',
      'LOD 2 (Medium Shot)',
      'LOD 3 (Wide Shot)',
      'LOD 4 (Distant Background)',
    ];
    return {
      lod,
      label: labels[lod],
      projectedScreenHeightFrac: frac,
      maxAnisotropy: lod <= 1 ? 16 : lod === 2 ? 8 : 4,
      enableMicroNormal: lod <= 2,
      enableContactShadows: lod <= 2,
      enableSecondaryMotion: lod <= 2,
    };
  }
}
