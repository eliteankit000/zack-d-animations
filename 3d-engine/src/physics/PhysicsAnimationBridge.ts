/**
 * PhysicsAnimationBridge.ts
 * Deterministic Rapier3D physics bridge that:
 * - Auto-registers static world geometry (walls, furniture, vehicles, trees, street props) into CollisionManager
 *   so both physics and CameraContinuity collision avoidance actually see real scene obstacles.
 * - Supports pre-baked deterministic simulation sampling across arbitrary Remotion frames.
 */

import * as THREE from 'three';
import type { ObjectInstance } from '../objects/ObjectDesigner.js';
import type { PhysicsEngine, RigidBodySpec } from './PhysicsEngine.js';

export class PhysicsAnimationBridge {
  /** Register bounding boxes of scene objects into CollisionManager (and optionally fixed Rapier bodies). */
  public static registerObjectsAsObstacles(
    physics: PhysicsEngine,
    objects: Iterable<ObjectInstance>,
    options: { addRapierFixedBodies?: boolean; excludeIds?: Set<string> } = {}
  ): number {
    let count = 0;
    for (const obj of objects) {
      if (options.excludeIds?.has(obj.id)) continue;
      obj.group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(obj.group);
      if (box.isEmpty()) continue;
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      if (Math.max(size.x, size.y, size.z) < 0.08) continue;

      const hx = Math.max(0.05, size.x * 0.5);
      const hy = Math.max(0.05, size.y * 0.5);
      const hz = Math.max(0.05, size.z * 0.5);

      if (options.addRapierFixedBodies) {
        const spec: RigidBodySpec = {
          id: `obs_${obj.id}`,
          kind: 'fixed',
          shape: 'box',
          position: [center.x, center.y, center.z],
          halfExtents: [hx, hy, hz],
        };
        physics.addRigidBody(spec);
      } else {
        physics.collisions.register({
          id: `obs_${obj.id}`,
          shape: 'box',
          position: [center.x, center.y, center.z],
          halfExtents: [hx, hy, hz],
          isStatic: true,
        });
      }
      count++;
    }
    return count;
  }

  /** Register static architectural wall/obstacle meshes in an environment group as camera & physics colliders. */
  public static registerEnvironmentObstacles(physics: PhysicsEngine, envGroup: THREE.Group, prefix = 'env'): number {
    let count = 0;
    envGroup.updateMatrixWorld(true);
    envGroup.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const name = child.name.toLowerCase();
      if (name.includes('floor') || name.includes('ground') || name.includes('terrain') || name.includes('road') || name.includes('skirt') || name.includes('water')) {
        return;
      }
      const box = new THREE.Box3().setFromObject(child);
      if (box.isEmpty()) return;
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      // Only register substantial structural obstacles (walls, building facades, pillars, trees)
      if (size.y < 0.6 && Math.max(size.x, size.z) < 0.6) return;
      physics.collisions.register({
        id: `${prefix}_${child.name || count}`,
        shape: 'box',
        position: [center.x, center.y, center.z],
        halfExtents: [Math.max(0.05, size.x * 0.5), Math.max(0.05, size.y * 0.5), Math.max(0.05, size.z * 0.5)],
        isStatic: true,
      });
      count++;
    });
    return count;
  }
}
