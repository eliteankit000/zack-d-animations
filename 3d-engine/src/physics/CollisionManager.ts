/**
 * CollisionManager.ts
 * Tracks world colliders, validates that objects do not interpenetrate or float,
 * and exports camera obstacle bounds for camera collision avoidance.
 */

import * as THREE from 'three';
import type { CameraObstacle } from '../camera/CinematographyEngine.js';

export interface ColliderRecord {
  id: string;
  shape: 'box' | 'sphere' | 'capsule' | 'cylinder';
  halfExtents?: [number, number, number];
  radius?: number;
  height?: number;
  position: [number, number, number];
  isStatic: boolean;
}

export interface IntersectionIssue {
  aId: string;
  bId: string;
  penetrationDepthM: number;
}

export class CollisionManager {
  private readonly colliders = new Map<string, ColliderRecord>();

  public register(rec: ColliderRecord): void {
    this.colliders.set(rec.id, rec);
  }

  public updatePosition(id: string, position: [number, number, number]): void {
    const rec = this.colliders.get(id);
    if (rec) rec.position = [...position];
  }

  public toBox3(rec: ColliderRecord): THREE.Box3 {
    const [x, y, z] = rec.position;
    if (rec.shape === 'sphere') {
      const r = rec.radius ?? 0.25;
      return new THREE.Box3(new THREE.Vector3(x - r, y - r, z - r), new THREE.Vector3(x + r, y + r, z + r));
    }
    if (rec.shape === 'cylinder' || rec.shape === 'capsule') {
      const r = rec.radius ?? 0.2;
      const hh = (rec.height ?? 0.5) * 0.5 + (rec.shape === 'capsule' ? r : 0);
      return new THREE.Box3(new THREE.Vector3(x - r, y - hh, z - r), new THREE.Vector3(x + r, y + hh, z + r));
    }
    const [hx, hy, hz] = rec.halfExtents ?? [0.25, 0.25, 0.25];
    return new THREE.Box3(new THREE.Vector3(x - hx, y - hy, z - hz), new THREE.Vector3(x + hx, y + hy, z + hz));
  }

  public getCameraObstacles(excludeIds: Set<string> = new Set()): CameraObstacle[] {
    const out: CameraObstacle[] = [];
    for (const rec of this.colliders.values()) {
      if (excludeIds.has(rec.id)) continue;
      out.push({ id: rec.id, bounds: this.toBox3(rec) });
    }
    return out;
  }

  /** Detect unintended AABB interpenetrations between non-attached rigid objects. */
  public detectIntersections(toleranceM = 0.015): IntersectionIssue[] {
    const list = [...this.colliders.values()];
    const issues: IntersectionIssue[] = [];
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (list[i].isStatic && list[j].isStatic) continue;
        const bA = this.toBox3(list[i]);
        const bB = this.toBox3(list[j]);
        if (!bA.intersectsBox(bB)) continue;
        const ox = Math.min(bA.max.x, bB.max.x) - Math.max(bA.min.x, bB.min.x);
        const oy = Math.min(bA.max.y, bB.max.y) - Math.max(bA.min.y, bB.min.y);
        const oz = Math.min(bA.max.z, bB.max.z) - Math.max(bA.min.z, bB.min.z);
        const minOverlap = Math.min(ox, oy, oz);
        if (minOverlap > toleranceM) {
          issues.push({ aId: list[i].id, bId: list[j].id, penetrationDepthM: minOverlap });
        }
      }
    }
    return issues;
  }
}
