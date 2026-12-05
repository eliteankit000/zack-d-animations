/**
 * BlenderBridge.ts
 * Optional Blender 3D CLI integration & automated GLTF/GLB + baked PBR pipeline.
 * Explicitly reports Blender availability; never performs silent low-quality fallback.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { CharacterIdentityBlueprint } from '../src/characters/CharacterIdentity.js';
import type { ObjectBlueprint } from '../src/objects/ObjectBlueprint.js';

export interface BlenderAvailability {
  available: boolean;
  executablePath?: string;
  version?: string;
  reason?: string;
}

export interface BlenderBuildResult {
  executed: boolean;
  outputGlbPath?: string;
  fallbackMode: 'procedural-three-gltf' | 'blender-glb';
  provenanceLog: string;
}

export class BlenderBridge {
  public static detect(): BlenderAvailability {
    const candidates: string[] = [];
    if (process.env.BLENDER_BIN) candidates.push(process.env.BLENDER_BIN);
    candidates.push('blender');
    for (const ver of ['4.3', '4.2', '4.1', '4.0', '3.6']) {
      candidates.push(`C:\\Program Files\\Blender Foundation\\Blender ${ver}\\blender.exe`);
    }

    for (const bin of candidates) {
      if (bin !== 'blender' && !existsSync(bin)) continue;
      try {
        const out = execFileSync(bin, ['--version'], { encoding: 'utf8', timeout: 5000 });
        return {
          available: true,
          executablePath: bin,
          version: out.split(/\r?\n/)[0]?.trim() || 'Blender',
        };
      } catch {
        // try next candidate
      }
    }

    return {
      available: false,
      reason:
        'Blender binary not installed on host (checked PATH, BLENDER_BIN, and C:\\Program Files\\Blender Foundation\\Blender *). Using validated procedural Three.js/GLTF builders with explicit provenance.',
    };
  }

  public static buildCharacterGlb(
    bp: CharacterIdentityBlueprint,
    outGlbPath: string,
    blenderDir = resolve(process.cwd(), 'blender')
  ): BlenderBuildResult {
    const avail = this.detect();
    if (!avail.available || !avail.executablePath) {
      return {
        executed: false,
        fallbackMode: 'procedural-three-gltf',
        provenanceLog: avail.reason ?? 'Blender unavailable.',
      };
    }

    mkdirSync(dirname(outGlbPath), { recursive: true });
    const specPath = join(dirname(outGlbPath), `${bp.id}.spec.json`);
    writeFileSync(specPath, JSON.stringify({ blueprint: bp, outputGlb: outGlbPath }, null, 2), 'utf8');

    const pyScript = join(blenderDir, 'character_builder.py');
    execFileSync(avail.executablePath, ['--background', '--python', pyScript, '--', specPath], {
      encoding: 'utf8',
      timeout: 120000,
    });
    return {
      executed: true,
      outputGlbPath: outGlbPath,
      fallbackMode: 'blender-glb',
      provenanceLog: `Built GLB via ${avail.version} (${pyScript})`,
    };
  }

  public static buildObjectGlb(
    bp: ObjectBlueprint,
    outGlbPath: string,
    blenderDir = resolve(process.cwd(), 'blender')
  ): BlenderBuildResult {
    const avail = this.detect();
    if (!avail.available || !avail.executablePath) {
      return {
        executed: false,
        fallbackMode: 'procedural-three-gltf',
        provenanceLog: avail.reason ?? 'Blender unavailable.',
      };
    }

    mkdirSync(dirname(outGlbPath), { recursive: true });
    const specPath = join(dirname(outGlbPath), `${bp.id}.obj.spec.json`);
    writeFileSync(specPath, JSON.stringify({ blueprint: bp, outputGlb: outGlbPath }, null, 2), 'utf8');

    const pyScript = join(blenderDir, 'object_builder.py');
    execFileSync(avail.executablePath, ['--background', '--python', pyScript, '--', specPath], {
      encoding: 'utf8',
      timeout: 120000,
    });
    return {
      executed: true,
      outputGlbPath: outGlbPath,
      fallbackMode: 'blender-glb',
      provenanceLog: `Built GLB via ${avail.version} (${pyScript})`,
    };
  }
}
