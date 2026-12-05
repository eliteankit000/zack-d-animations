/**
 * ObjectRegistry.ts
 * Persistent object identity & state registry. Maintains parent-child assembly links,
 * transform states, and prevents unintended replacement of existing objects.
 */

import { IdentityManager } from '../core/IdentityManager.js';
import type { ObjectBlueprint } from './ObjectBlueprint.js';

export interface ObjectRuntimeState {
  position: [number, number, number];
  rotationEuler: [number, number, number];
  scale: [number, number, number];
  stateName: string;
  heldByCharacterId?: string;
  heldBySocket?: string;
  openProgress?: number; // 0..1 for doors/lids
  actuationAngleRad?: number;
  broken?: boolean;
}

export interface RegisteredObjectRecord {
  blueprint: ObjectBlueprint;
  currentState: ObjectRuntimeState;
}

export class ObjectRegistry {
  private readonly objects = new Map<string, RegisteredObjectRecord>();
  private readonly identityManager: IdentityManager;

  constructor(identityManager: IdentityManager) {
    this.identityManager = identityManager;
  }

  public register(blueprint: ObjectBlueprint, project = 'default'): RegisteredObjectRecord {
    const existing = this.objects.get(blueprint.id);
    if (existing) return existing;

    this.identityManager.register(blueprint.id, 'object', blueprint.name, blueprint, {
      version: blueprint.version,
      project,
      lockedTraits: ['category', 'subcategory', 'dimensionsM'],
    });

    const rec: RegisteredObjectRecord = {
      blueprint,
      currentState: {
        position: [...blueprint.initialTransform.position],
        rotationEuler: [...blueprint.initialTransform.rotationEuler],
        scale: [...blueprint.initialTransform.scale],
        stateName: blueprint.initialState,
      },
    };
    this.objects.set(blueprint.id, rec);
    return rec;
  }

  public get(id: string): RegisteredObjectRecord | undefined {
    return this.objects.get(id);
  }

  public recordState(id: string, time: number, stateName: string, delta: Partial<ObjectRuntimeState>, reason: string): void {
    const rec = this.objects.get(id);
    if (!rec) throw new Error(`Unknown object "${id}"`);
    this.identityManager.recordStateChange(id, time, stateName, delta as Record<string, unknown>, reason);
    Object.assign(rec.currentState, delta);
    rec.currentState.stateName = stateName;
  }

  public evaluateStateAt(id: string, time: number): ObjectRuntimeState {
    const rec = this.objects.get(id);
    if (!rec) throw new Error(`Unknown object "${id}"`);
    const base: ObjectRuntimeState = {
      position: [...rec.blueprint.initialTransform.position],
      rotationEuler: [...rec.blueprint.initialTransform.rotationEuler],
      scale: [...rec.blueprint.initialTransform.scale],
      stateName: rec.blueprint.initialState,
    };
    const delta = this.identityManager.stateAt(id, time);
    return { ...base, ...(delta as Partial<ObjectRuntimeState>) };
  }

  public list(): RegisteredObjectRecord[] {
    return [...this.objects.values()];
  }
}
