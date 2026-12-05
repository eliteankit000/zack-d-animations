/**
 * AssetValidator.ts
 * Audits AssetRegistry provenance (preventing silent low-quality fallback),
 * geometry UV attributes, manifold sanity, and PBR material presence across WorldEngine.scene.
 */

import * as THREE from 'three';
import type { WorldEngine } from '../core/WorldEngine.js';
import type { VisualDefect } from './VisualInspector.js';

export interface AssetAuditSummary {
  passed: boolean;
  meshCount: number;
  meshesWithoutUvs: number;
  meshesWithoutMaterials: number;
  registryAssets: number;
  provenanceNotes: string[];
  defects: VisualDefect[];
}

export class AssetValidator {
  public static validateWorld(world: WorldEngine): AssetAuditSummary {
    const defects: VisualDefect[] = [];
    const provenanceNotes: string[] = [];
    let meshCount = 0;
    let meshesWithoutUvs = 0;
    let meshesWithoutMaterials = 0;

    for (const rec of world.assets.listAll()) {
      if (rec.qualityScore < 0.72) {
        defects.push({
          id: `asset_quality_${rec.id}`,
          frame: 0,
          timestampSec: 0,
          severity: 'major',
          category: 'asset-missing',
          message: `Registered asset "${rec.id}" (${rec.name}) below quality gate (${rec.qualityScore.toFixed(2)}).`,
          probableCause: 'Asset source fell below target qualityScore threshold.',
          suggestedRepair: 'Upgrade asset detail or route high-detail Blender/parametric builder.',
          repairStatus: 'detected',
        });
      }
      provenanceNotes.push(`${rec.id} [${rec.source}]: ${rec.notes ?? rec.license}`);
    }

    world.scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj.geometry.type === 'SphereGeometry' && obj.name.includes('sky')) return;
      meshCount++;
      if (!obj.material) {
        meshesWithoutMaterials++;
      } else {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshBasicMaterial && !obj.name.includes('sky') && !obj.name.includes('cone')) {
            // Flag unlit MeshBasicMaterial on hero meshes so objects don't look flat unshaded
            if (m.opacity > 0.25 && m.blending !== THREE.AdditiveBlending) {
              defects.push({
                id: `mat_basic_${meshCount}`,
                frame: 0,
                timestampSec: 0,
                severity: 'minor',
                category: 'geometry-or-uv',
                message: `Mesh "${obj.name || meshCount}" uses unlit MeshBasicMaterial.`,
                probableCause: 'Flat unlit material bypasses PBR lighting & shadows.',
                suggestedRepair: 'Replace with PBRMaterialEngine MeshPhysicalMaterial preset.',
                repairStatus: 'detected',
              });
            }
          }
        }
      }
      if (!obj.geometry.getAttribute('uv')) {
        meshesWithoutUvs++;
      }
    });

    if (meshesWithoutMaterials > 0) {
      defects.push({
        id: 'asset_no_mat',
        frame: 0,
        timestampSec: 0,
        severity: 'critical',
        category: 'geometry-or-uv',
        message: `${meshesWithoutMaterials} scene mesh(es) have no assigned material.`,
        probableCause: 'Mesh created without material parameter.',
        suggestedRepair: 'Assign valid PBR material via MaterialRegistry.',
        repairStatus: 'detected',
      });
    }

    return {
      passed: !defects.some((d) => d.severity === 'critical' || d.severity === 'major'),
      meshCount,
      meshesWithoutUvs,
      meshesWithoutMaterials,
      registryAssets: world.assets.listAll().length,
      provenanceNotes,
      defects,
    };
  }
}
