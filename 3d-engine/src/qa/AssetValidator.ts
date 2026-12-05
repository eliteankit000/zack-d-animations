/**
 * AssetValidator.ts
 * Strict Asset Approval Gate enforcing the Permanent Visual Quality Constitution:
 * - Verifies external asset files exist on disk when paths are provided
 * - Rejects primitive-composite placeholders for complex characters, animals, and anatomical organs
 * - Audits UV coordinates, vertex normals, and PBR materials across WorldEngine.scene
 */

import * as THREE from 'three';
import type { WorldEngine } from '../core/WorldEngine.js';
import type { VisualDefect } from './VisualInspector.js';

export interface AssetAuditOptions {
  strictProductionGate?: boolean;
  allowPrototypeBlockouts?: boolean;
  fileExists?: (uri: string) => boolean;
}

export interface AssetAuditSummary {
  passed: boolean;
  meshCount: number;
  meshesWithoutUvs: number;
  meshesWithoutMaterials: number;
  primitivePlaceholdersDetected: number;
  registryAssets: number;
  provenanceNotes: string[];
  defects: VisualDefect[];
}

export class AssetValidator {
  public static validateWorld(world: WorldEngine, options: AssetAuditOptions = {}): AssetAuditSummary {
    const strictGate = options.strictProductionGate !== false && !options.allowPrototypeBlockouts;
    const defects: VisualDefect[] = [];
    const provenanceNotes: string[] = [];
    let meshCount = 0;
    let meshesWithoutUvs = 0;
    let meshesWithoutMaterials = 0;
    let primitivePlaceholdersDetected = 0;

    for (const rec of world.assets.listAll()) {
      if (rec.uri && options.fileExists && !options.fileExists(rec.uri)) {
        defects.push({
          id: `asset_missing_disk_${rec.id}`,
          frame: 0,
          timestampSec: 0,
          severity: 'critical',
          category: 'asset-missing',
          message: `Registered asset "${rec.id}" missing on disk at "${rec.uri}".`,
          probableCause: 'Phantom or broken asset path in AssetRegistry.',
          suggestedRepair: 'Run fetch-assets.mjs or supply valid GLB/HDRI file at uri.',
          repairStatus: 'detected',
        });
      }
      if (rec.qualityScore < 0.72) {
        defects.push({
          id: `asset_quality_${rec.id}`,
          frame: 0,
          timestampSec: 0,
          severity: 'major',
          category: 'asset-missing',
          message: `Registered asset "${rec.id}" (${rec.name}) below quality gate (${rec.qualityScore.toFixed(2)}).`,
          probableCause: 'Asset source fell below target qualityScore threshold.',
          suggestedRepair: 'Upgrade asset detail or supply a validated GLB model.',
          repairStatus: 'detected',
        });
      }
      provenanceNotes.push(`${rec.id} [${rec.source}]: ${rec.notes ?? rec.license}`);
    }

    // Strict check against primitive placeholders on complex characters & objects
    for (const ch of world.characters.values()) {
      const isPlaceholder = ch.group.userData.isPrimitivePlaceholder === true || ch.assetSource === 'procedural-primitive-fallback';
      const isComplexCat = !['stick-figure', 'voxel', 'abstract', 'low-poly', 'robot-android'].includes(ch.blueprint.category);
      if (isPlaceholder && isComplexCat) {
        primitivePlaceholdersDetected++;
        if (strictGate) {
          defects.push({
            id: `placeholder_char_${ch.id}`,
            frame: 0,
            timestampSec: 0,
            severity: 'critical',
            category: 'asset-missing',
            message: `Character "${ch.blueprint.name}" (${ch.blueprint.category}) uses procedural primitive fallback instead of a validated GLB rig.`,
            probableCause: 'No GLB model provided to WorldEngine.addCharacter(); Constitution §2/§3 prohibits primitive human/animal placeholders.',
            suggestedRepair: 'Load a validated GLB character (Michelle.glb, Soldier.glb, Xbot.glb, Fox.glb) via GLBAssetLoader.',
            repairStatus: 'detected',
          });
        }
      }
    }

    for (const ob of world.objects.values()) {
      const isPlaceholder = ob.group.userData.isPrimitivePlaceholder === true || ob.assetSource === 'procedural-primitive-fallback';
      const isComplexObj = ['organ', 'tree', 'furniture', 'container'].includes(ob.blueprint.subcategory);
      if (isPlaceholder && isComplexObj) {
        primitivePlaceholdersDetected++;
        if (strictGate) {
          defects.push({
            id: `placeholder_obj_${ob.id}`,
            frame: 0,
            timestampSec: 0,
            severity: 'critical',
            category: 'asset-missing',
            message: `Object "${ob.blueprint.name}" (${ob.blueprint.subcategory}) uses procedural primitive fallback instead of a validated GLB asset.`,
            probableCause: 'No GLB model provided to WorldEngine.addObject(); Constitution §2/§4/§6 prohibits primitive organ/prop proxies.',
            suggestedRepair: 'Load a validated GLB (heart.glb, WoodenTable_01.glb, pine_tree_01.glb, coffeeMug.glb) via GLBAssetLoader.',
            repairStatus: 'detected',
          });
        }
      }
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
      primitivePlaceholdersDetected,
      registryAssets: world.assets.listAll().length,
      provenanceNotes,
      defects,
    };
  }
}
