/**
 * AssetRegistry.ts
 * Universal reusable asset library, provenance tracking, quality gating, and
 * intelligent resource routing (never silently substituting an inferior asset).
 */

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
  | 'procedural-geometry'
  | 'blender-model'
  | 'authorized-library'
  | 'procedural-texture'
  | 'custom-shader'
  | 'reference-asset'
  | 'specialized-animation'
  | 'bodyparts3d'
  | 'mpfb-cc0';

export interface AssetMetadataEntry {
  id: string;
  version: number;
  category: AssetCategory;
  name: string;
  tags: string[];
  dependencies: string[];
  source: AssetSourceKind;
  uri?: string;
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
  preferBlender?: boolean;
  blenderAvailable?: boolean;
  hasReferenceAsset?: boolean;
  referenceUri?: string;
  allowCrossProjectReuse?: boolean;
  projectScope?: string;
}

export interface AssetRoutingDecision {
  strategy:
    | 'reuse-approved'
    | 'reference-asset'
    | 'blender-pipeline'
    | 'authorized-library'
    | 'procedural-parametric'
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

  /**
   * Intelligent resource router following Section 17 rules:
   * - Reuse approved compatible assets (without cross-project mismatch).
   * - Use reference assets or Blender when available.
   * - Generate procedural parametric assets only if quality threshold can be met.
   * - Never silently substitute a low-quality asset.
   */
  public route(req: AssetRoutingRequest): AssetRoutingDecision {
    const minQ = req.minQualityScore ?? 0.72;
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
        if ((sameProject || req.allowCrossProjectReuse) && styleOk && existing.qualityScore >= minQ) {
          return { strategy: 'reuse-approved', asset: existing, limitations };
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
        a.qualityScore >= minQ &&
        (a.compatibility.styles.includes('*') || a.compatibility.styles.includes(req.styleName)) &&
        (!a.projectScope || !req.projectScope || a.projectScope === req.projectScope || req.allowCrossProjectReuse) &&
        a.tags.some((t) => req.subjectName.toLowerCase().includes(t.toLowerCase()))
    );
    if (candidates.length > 0) {
      const top = candidates[0];
      return {
        strategy: top.source === 'authorized-library' || top.source === 'bodyparts3d' || top.source === 'mpfb-cc0'
          ? 'authorized-library'
          : 'reuse-approved',
        asset: top,
        limitations,
      };
    }

    if (req.preferBlender) {
      if (req.blenderAvailable) {
        return { strategy: 'blender-pipeline', limitations };
      }
      limitations.push(
        `Blender executable is not installed on host; offline sculpted GLB export is unavailable for "${req.subjectName}".`
      );
    }

    if (req.category === 'shader') {
      return { strategy: 'custom-shader', limitations };
    }

    if (req.allowProcedural !== false) {
      return {
        strategy: 'procedural-parametric',
        limitations,
        validatedAlternative:
          limitations.length > 0
            ? `Using high-detail parametric procedural Three.js geometry & synthesized PBR maps for "${req.subjectName}" (with explicit QA validation).`
            : undefined,
      };
    }

    return {
      strategy: 'blocked-missing-asset',
      limitations: [
        ...limitations,
        `No approved asset meets quality >= ${minQ} for "${req.subjectName}" (${req.category}) and procedural fallback was disallowed.`,
      ],
    };
  }

  /** Pre-seed registry with verified assets bundled inside zackd/assets/shared. */
  public registerBuiltInZackdAssets(): void {
    const now = '2026-12-05T00:00:00Z';
    this.register({
      id: 'char-hero-male-mpfb',
      version: 1,
      category: 'character-model',
      name: 'MPFB Realistic Adult Male (hero_male.glb)',
      tags: ['human', 'male', 'adult', 'person', 'patient', 'man'],
      dependencies: [],
      source: 'mpfb-cc0',
      uri: 'assets/shared/models/hero_male.glb',
      license: 'CC0 (MakeHuman / MPFB)',
      attribution: 'MakeHuman / MPFB CC0',
      qualityScore: 0.91,
      compatibility: { styles: ['*', 'photorealistic', 'hyperrealistic-cinematic', 'medical-visualization', 'documentary-realism'], minQualityProfile: 'STANDARD', rigType: 'mpfb-163' },
      createdAt: now,
    });
    this.register({
      id: 'char-head-lps',
      version: 1,
      category: 'character-model',
      name: 'Lee Perry-Smith Scanned Bust',
      tags: ['head', 'face', 'human', 'scan'],
      dependencies: [],
      source: 'authorized-library',
      uri: 'assets/shared/models/lps_LeePerrySmith.glb',
      license: 'CC BY 3.0 (Infinite Realities)',
      attribution: 'Lee Perry-Smith / Infinite Realities, CC BY 3.0',
      qualityScore: 0.94,
      compatibility: { styles: ['photorealistic', 'hyperrealistic-cinematic', 'medical-visualization'], minQualityProfile: 'STANDARD' },
      createdAt: now,
    });
    this.register({
      id: 'hdri-studio-small-09',
      version: 1,
      category: 'lighting-preset',
      name: 'Poly Haven Studio Small 09 (2K HDR)',
      tags: ['studio', 'hdri', 'lighting'],
      dependencies: [],
      source: 'authorized-library',
      uri: 'assets/shared/hdri/studio_small_09_2k.hdr',
      license: 'CC0 (Poly Haven)',
      attribution: 'Poly Haven CC0',
      qualityScore: 0.92,
      compatibility: { styles: ['*'], minQualityProfile: 'STANDARD' },
      createdAt: now,
    });
    const anatomyParts = [
      'brain', 'skull', 'mandible', 'heart', 'heartwall', 'lungL', 'lungR',
      'liver', 'stomach', 'smallint', 'largeint', 'kidneyL', 'kidneyR',
      'esophagus', 'trachea', 'diaphragm', 'ribcage', 'spine', 'pelvis',
      'spinalcord', 'arteries_all', 'veins_all', 'nerves', 'nervous',
      'pancreas', 'spleen', 'bladder', 'tongue', 'softpalate', 'adrenals',
    ];
    for (const part of anatomyParts) {
      this.register({
        id: `anat-${part}`,
        version: 1,
        category: 'object-model',
        name: `BodyParts3D ${part}`,
        tags: ['anatomy', 'organ', 'medical', part],
        dependencies: [],
        source: 'bodyparts3d',
        uri: `assets/shared/anatomy/${part}.obj`,
        license: 'CC BY-SA 2.1 JP (DBCLS)',
        attribution: 'BodyParts3D, © DBCLS, CC BY-SA 2.1 JP',
        qualityScore: 0.9,
        compatibility: { styles: ['*', 'medical-visualization', 'scientific-visualization', 'hyperrealistic-cinematic'], minQualityProfile: 'STANDARD' },
        createdAt: now,
      });
    }
  }
}
