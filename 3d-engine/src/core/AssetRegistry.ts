/**
 * AssetRegistry.ts
 * Universal reusable asset library, provenance tracking, quality gating, and
 * intelligent Blender-free resource routing (never silently substituting an inferior asset).
 */

import type { AssetManifestRecord } from './GLBAssetLoader.js';

export type AssetCategory =
  | 'character-model'
  | 'character-blueprint'
  | 'object-model'
  | 'object-blueprint'
  | 'environment'
  | 'material'
  | 'texture'
  | 'shader'
  | 'rig'
  | 'animation'
  | 'camera-preset'
  | 'lighting-preset'
  | 'style-bible'
  | 'render-preset';

export type AssetSourceKind =
  | 'reused-approved'
  | 'validated-glb'
  | 'authorized-library'
  | 'bodyparts3d'
  | 'z-anatomy'
  | 'polyhaven-cc0'
  | 'khronos-sample'
  | 'threejs-gltf'
  | 'specialized-parametric'
  | 'procedural-geometry'
  | 'procedural-texture'
  | 'custom-shader'
  | 'reference-asset'
  | 'specialized-animation'
  | 'primitive-blockout';

export interface AssetMetadataEntry {
  id: string;
  version: number;
  category: AssetCategory;
  name: string;
  tags: string[];
  dependencies: string[];
  source: AssetSourceKind;
  uri?: string;
  diskVerified?: boolean;
  sha256?: string;
  triangleCount?: number;
  hasUVs?: boolean;
  license: string;
  attribution?: string;
  qualityScore: number; // 0..1
  compatibility: {
    styles: string[];
    minQualityProfile: 'STANDARD' | 'HIGH' | 'ULTRA' | 'MASTER';
    rigType?: string;
  };
  projectScope?: string;
  createdAt: string;
  notes?: string;
}

export interface AssetRoutingRequest {
  desiredId?: string;
  category: AssetCategory;
  subjectName: string;
  styleName: string;
  minQualityScore?: number;
  allowProcedural?: boolean;
  allowPrimitiveFallback?: boolean;
  hasReferenceAsset?: boolean;
  referenceUri?: string;
  allowCrossProjectReuse?: boolean;
  projectScope?: string;
}

export interface AssetRoutingDecision {
  strategy:
    | 'reuse-approved'
    | 'reference-asset'
    | 'validated-glb'
    | 'authorized-library'
    | 'specialized-parametric'
    | 'custom-shader'
    | 'blocked-missing-asset';
  asset?: AssetMetadataEntry;
  limitations: string[];
  validatedAlternative?: string;
}

export class AssetRegistry {
  private readonly entries = new Map<string, AssetMetadataEntry>();

  public register(entry: AssetMetadataEntry): AssetMetadataEntry {
    const key = `${entry.id}@v${entry.version}`;
    this.entries.set(key, entry);
    this.entries.set(entry.id, entry); // latest pointer
    return entry;
  }

  public get(id: string, version?: number): AssetMetadataEntry | undefined {
    if (version != null) return this.entries.get(`${id}@v${version}`);
    return this.entries.get(id);
  }

  public clear(): void {
    this.entries.clear();
  }

  public findByCategory(category: AssetCategory, tag?: string): AssetMetadataEntry[] {
    const seen = new Set<string>();
    const out: AssetMetadataEntry[] = [];
    for (const e of this.entries.values()) {
      const k = `${e.id}@v${e.version}`;
      if (seen.has(k)) continue;
      seen.add(k);
      if (e.category === category && (!tag || e.tags.includes(tag))) {
        out.push(e);
      }
    }
    return out.sort((a, b) => b.qualityScore - a.qualityScore);
  }

  public listAll(): AssetMetadataEntry[] {
    const seen = new Set<string>();
    const out: AssetMetadataEntry[] = [];
    for (const e of this.entries.values()) {
      const k = `${e.id}@v${e.version}`;
      if (!seen.has(k)) {
        seen.add(k);
        out.push(e);
      }
    }
    return out;
  }

  /** Register actual verified GLB/HDRI files from assets/shared/asset-manifest.json. */
  public registerVerifiedManifest(records: AssetManifestRecord[], baseUriPrefix = 'assets/shared'): void {
    const now = '2026-12-05T00:00:00Z';
    for (const rec of records) {
      const source: AssetSourceKind = rec.license.includes('Poly Haven')
        ? 'polyhaven-cc0'
        : rec.license.includes('BodyParts3D')
          ? 'bodyparts3d'
          : rec.license.includes('Z-Anatomy')
            ? 'z-anatomy'
            : rec.license.includes('Khronos')
              ? 'khronos-sample'
              : rec.license.includes('Three.js')
                ? 'threejs-gltf'
                : 'validated-glb';

      this.register({
        id: rec.id,
        version: 1,
        category: rec.category,
        name: rec.file,
        tags: rec.tags,
        dependencies: [],
        source,
        uri: `${baseUriPrefix}/${rec.relativePath}`,
        diskVerified: true,
        sha256: rec.sha256,
        triangleCount: rec.totalTriangles,
        hasUVs: rec.hasUVs,
        license: rec.license,
        attribution: rec.license,
        qualityScore: 0.92,
        compatibility: {
          styles: ['*'],
          minQualityProfile: 'STANDARD',
          rigType: rec.skinCount && rec.skinCount > 0 ? 'gltf-skinned' : undefined,
        },
        createdAt: now,
        notes: `${rec.totalTriangles ?? 0} tris, UVs=${rec.hasUVs ?? true}, SHA256=${(rec.sha256 ?? 'unverified').slice(0, 12)}`,
      });
    }
  }

  /**
   * Blender-free Asset-First router following Permanent Visual Quality Constitution §2:
   * 1) Approved/reused registry assets (verified on disk)
   * 2) User reference assets
   * 3) Validated GLB/GLTF models
   * 4) Specialized parametric builders (e.g., involute gears — never sphere/capsule human/organ proxies)
   * 5) Blocked if primitive fallback disallowed
   */
  public route(req: AssetRoutingRequest): AssetRoutingDecision {
    const minQ = req.minQualityScore ?? 0.75;
    const limitations: string[] = [];

    if (req.hasReferenceAsset && req.referenceUri) {
      return {
        strategy: 'reference-asset',
        limitations,
      };
    }

    if (req.desiredId) {
      const existing = this.get(req.desiredId);
      if (existing) {
        const sameProject = !existing.projectScope || !req.projectScope || existing.projectScope === req.projectScope;
        const styleOk =
          existing.compatibility.styles.includes('*') || existing.compatibility.styles.includes(req.styleName);
        if ((sameProject || req.allowCrossProjectReuse) && styleOk && existing.qualityScore >= minQ && existing.diskVerified !== false) {
          return { strategy: 'reuse-approved', asset: existing, limitations };
        }
        if (existing.diskVerified === false) {
          limitations.push(`Registered asset "${existing.id}" is not verified on disk (${existing.uri ?? 'no uri'}).`);
        }
        if (!styleOk) {
          limitations.push(
            `Existing asset "${existing.id}" style compatibility (${existing.compatibility.styles.join(',')}) does not match "${req.styleName}".`
          );
        }
        if (existing.qualityScore < minQ) {
          limitations.push(`Existing asset "${existing.id}" qualityScore ${existing.qualityScore} < required ${minQ}.`);
        }
      }
    }

    const candidates = this.findByCategory(req.category).filter(
      (a) =>
        a.diskVerified !== false &&
        a.qualityScore >= minQ &&
        (a.compatibility.styles.includes('*') || a.compatibility.styles.includes(req.styleName)) &&
        (!a.projectScope || !req.projectScope || a.projectScope === req.projectScope || req.allowCrossProjectReuse) &&
        a.tags.some((t) => req.subjectName.toLowerCase().includes(t.toLowerCase()))
    );
    if (candidates.length > 0) {
      const top = candidates[0];
      return {
        strategy: top.source === 'validated-glb' || top.source === 'polyhaven-cc0' || top.source === 'khronos-sample' || top.source === 'threejs-gltf'
          ? 'validated-glb'
          : 'authorized-library',
        asset: top,
        limitations,
      };
    }

    if (req.category === 'shader') {
      return { strategy: 'custom-shader', limitations };
    }

    const isComplexOrganicSubject =
      req.category === 'character-model' ||
      /\b(human|person|woman|man|heart|brain|lung|liver|kidney|organ|fox|animal|bird|dog|cat)\b/i.test(req.subjectName);

    if (req.allowProcedural && !(isComplexOrganicSubject && req.allowPrimitiveFallback === false)) {
      return {
        strategy: 'specialized-parametric',
        limitations,
      };
    }

    return {
      strategy: 'blocked-missing-asset',
      limitations: [
        ...limitations,
        `No verified GLB asset meets quality >= ${minQ} for "${req.subjectName}" (${req.category}); primitive substitution rejected by Asset-First Policy.`,
      ],
    };
  }
}
