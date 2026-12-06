/**
 * ContinuityValidator.ts
 * Validates WorldEngine invariants across characters, objects, grounding,
 * camera trajectories, and physics stability.
 */

import * as THREE from 'three';
import type { WorldEngine } from '../core/WorldEngine.js';
import type { VisualDefect } from './VisualInspector.js';

export interface ContinuityAuditSummary {
  passed: boolean;
  cameraSmooth: boolean;
  maxPositionStepM: number;
  maxAngularStepDeg: number;
  charactersChecked: number;
  objectsChecked: number;
  defects: VisualDefect[];
}

export class ContinuityValidator {
  public static validateWorld(world: WorldEngine, sampleTimesSec?: number[]): ContinuityAuditSummary {
    const defects: VisualDefect[] = [];
    const duration = world.timeline.duration;
    const camReport = world.cameraDirector.verifyContinuity(duration, 1 / 15);

    if (!camReport.continuous) {
      for (const dis of camReport.violations) {
        defects.push({
          id: `cam_cont_${Math.round(dis.time * 100)}`,
          frame: Math.round(dis.time * world.timeline.fps),
          timestampSec: dis.time,
          severity: 'critical',
          category: 'continuity-violation',
          message: `Camera continuity break (${dis.kind}): ${dis.details}`,
          probableCause: 'CameraPath segment contains sharp angle reversal or un-authorized cut when allowEditorialCuts is false.',
          suggestedRepair: 'Insert intermediate spline control point or set easeSmoothness >= 0.65.',
          repairStatus: 'detected',
        });
      }
    }

    const times =
      sampleTimesSec && sampleTimesSec.length > 0
        ? sampleTimesSec
        : [0, duration * 0.25, duration * 0.5, duration * 0.75, Math.max(0, duration - 0.05)];

    const initialCharIds = new Set(world.characters.keys());

    for (const t of times) {
      world.evaluateAt(t);
      const f = Math.round(t * world.timeline.fps);

      // Verify character identity consistency (no swapping out characters mid-video)
      if (world.characters.size !== initialCharIds.size) {
        defects.push({
          id: `char_count_${f}`,
          frame: f,
          timestampSec: t,
          severity: 'critical',
          category: 'continuity-violation',
          message: `Character roster changed at t=${t.toFixed(2)}s (expected ${initialCharIds.size}, got ${world.characters.size}).`,
          probableCause: 'Dynamic recreation/replacement of character instances per frame.',
          suggestedRepair: 'Keep persistent characters registered once and animate state visibility/blend.',
          repairStatus: 'detected',
        });
      }

      // Check character foot/ground alignment (no buried subterranean sink or extreme unexplained floating)
      for (const ch of world.characters.values()) {
        if (!ch.group.visible) continue;
        const gy = world.environmentRegistry.groundHeightAt(ch.group.position.x, ch.group.position.z);
        ch.group.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(ch.group);
        if (Number.isFinite(box.min.y)) {
          const clearance = box.min.y - gy;
          if (clearance < -0.18 || clearance > 0.45) {
            defects.push({
              id: `char_ground_${ch.id}_${f}`,
              frame: f,
              timestampSec: t,
              severity: 'major',
              category: 'continuity-violation',
              message: `Character "${ch.blueprint.name}" ground clearance ${clearance.toFixed(3)}m outside natural range at t=${t.toFixed(2)}s.`,
              probableCause: 'Character Y position not synced to EnvironmentRegistry.groundHeightAt.',
              suggestedRepair: 'Pass groundY: zone.heightAt(x, z) inside CharacterAnimator frame output.',
              repairStatus: 'detected',
            });
          }
        }
      }

      // Check non-floating resting static objects (unless intentionally elevated/held/orbital)
      for (const ob of world.objects.values()) {
        if (!ob.group.visible) continue;
        if (ob.blueprint.subcategory === 'molecule' || ob.blueprint.subcategory === 'organ') continue;
        if (ob.blueprint.initialTransform.position[1] > 0.2) continue; // elevated on table/pedestal or dynamic drop
        const gy = world.environmentRegistry.groundHeightAt(ob.group.position.x, ob.group.position.z);
        ob.group.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(ob.group);
        if (Number.isFinite(box.min.y)) {
          const clearance = box.min.y - gy;
          if (clearance < -0.15) {
            defects.push({
              id: `obj_sink_${ob.id}_${f}`,
              frame: f,
              timestampSec: t,
              severity: 'minor',
              category: 'continuity-violation',
              message: `Object "${ob.blueprint.name}" penetrates floor by ${Math.abs(clearance).toFixed(3)}m at t=${t.toFixed(2)}s.`,
              probableCause: 'Object bounds bottom not aligned with InteractionEngine.placeOnSurface.',
              suggestedRepair: 'Invoke InteractionEngine.placeOnSurface(obj, surfaceY).',
              repairStatus: 'detected',
            });
          }
        }
      }
    }

    // Check physics/object collision interpenetrations at sampled times
    for (const t of times) {
      world.evaluateAt(t);
      const overlaps = world.physics.collisions.detectIntersections(0.04);
      for (const ov of overlaps) {
        defects.push({
          id: `col_overlap_${ov.aId}_${ov.bId}_${Math.round(t * 30)}`,
          frame: Math.round(t * world.timeline.fps),
          timestampSec: t,
          severity: ov.penetrationDepthM > 0.16 ? 'major' : 'minor',
          category: 'continuity-violation',
          message: `Collision interpenetration (${ov.penetrationDepthM.toFixed(3)}m) between "${ov.aId}" and "${ov.bId}" at t=${t.toFixed(2)}s.`,
          probableCause: 'Rigid bodies or props overlapping without clearance constraints.',
          suggestedRepair: 'Separate collider transforms or disable collision on attached prop sockets.',
          repairStatus: 'detected',
        });
      }
    }

    return {
      passed: !defects.some((d) => d.severity === 'critical' || d.severity === 'major'),
      cameraSmooth: camReport.continuous,
      maxPositionStepM: camReport.maxPositionStepM,
      maxAngularStepDeg: camReport.maxAngularStepDeg,
      charactersChecked: world.characters.size,
      objectsChecked: world.objects.size,
      defects,
    };
  }
}
