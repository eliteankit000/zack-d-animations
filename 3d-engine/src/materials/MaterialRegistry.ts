/**
 * MaterialRegistry.ts
 * Persistent named material registry ensuring consistent visual look for characters,
 * objects, and environments across scenes, plus inspection metrics for QA.
 */

import * as THREE from 'three';
import { PBRMaterialEngine, PBRMaterialSpec } from './PBRMaterialEngine.js';

export interface RegisteredMaterial {
  id: string;
  spec: PBRMaterialSpec;
  material: THREE.Material;
}

export class MaterialRegistry {
  private readonly items = new Map<string, RegisteredMaterial>();
  private readonly engine: PBRMaterialEngine;

  constructor(engine = new PBRMaterialEngine()) {
    this.engine = engine;
  }

  public getOrCreate(id: string, spec: PBRMaterialSpec): THREE.Material {
    const existing = this.items.get(id);
    if (existing) return existing.material;
    const material = this.engine.create(spec);
    material.name = id;
    this.items.set(id, { id, spec, material });
    return material;
  }

  public get(id: string): RegisteredMaterial | undefined {
    return this.items.get(id);
  }

  public list(): RegisteredMaterial[] {
    return [...this.items.values()];
  }

  public disposeAll(): void {
    for (const item of this.items.values()) {
      item.material.dispose();
    }
    this.items.clear();
    this.engine.getTextureEngine().disposeAll();
  }
}
