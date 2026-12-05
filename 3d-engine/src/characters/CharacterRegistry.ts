/**
 * CharacterRegistry.ts
 * Persistent Character Asset & Identity Registry ensuring consistent identity,
 * skeletons, proportions, materials, clothing, accessories, and state management.
 */

import { IdentityManager } from '../core/IdentityManager.js';
import { CharacterIdentityBlueprint } from './CharacterIdentity.js';

export interface CharacterRuntimeRecord {
  blueprint: CharacterIdentityBlueprint;
  currentState: {
    emotionalState: string;
    physicalState: string;
    xrayMode: boolean;
    heldObjectRightId?: string;
    heldObjectLeftId?: string;
  };
}

export class CharacterRegistry {
  private readonly characters = new Map<string, CharacterRuntimeRecord>();
  private readonly identityManager: IdentityManager;

  constructor(identityManager: IdentityManager) {
    this.identityManager = identityManager;
  }

  public register(blueprint: CharacterIdentityBlueprint, project = 'default'): CharacterRuntimeRecord {
    const existing = this.characters.get(blueprint.id);
    if (existing) {
      return existing;
    }
    this.identityManager.register(blueprint.id, 'character', blueprint.name, blueprint, {
      version: blueprint.version,
      project,
      lockedTraits: ['category', 'heightMeters', 'proportions', 'eyeShapeAndColor'],
    });
    const rec: CharacterRuntimeRecord = {
      blueprint,
      currentState: {
        emotionalState: blueprint.personalityProfile.defaultExpression,
        physicalState: 'normal',
        xrayMode: false,
      },
    };
    this.characters.set(blueprint.id, rec);
    return rec;
  }

  public get(id: string): CharacterRuntimeRecord | undefined {
    return this.characters.get(id);
  }

  public updateState(
    id: string,
    time: number,
    stateName: string,
    changes: Partial<CharacterRuntimeRecord['currentState']>,
    reason: string
  ): void {
    const rec = this.characters.get(id);
    if (!rec) throw new Error(`Unknown character "${id}"`);
    this.identityManager.recordStateChange(id, time, stateName, changes as Record<string, unknown>, reason);
    Object.assign(rec.currentState, changes);
  }

  public evaluateStateAt(id: string, time: number): CharacterRuntimeRecord['currentState'] {
    const rec = this.characters.get(id);
    if (!rec) throw new Error(`Unknown character "${id}"`);
    const base: CharacterRuntimeRecord['currentState'] = {
      emotionalState: rec.blueprint.personalityProfile.defaultExpression,
      physicalState: 'normal',
      xrayMode: false,
    };
    const delta = this.identityManager.stateAt(id, time);
    return { ...base, ...(delta as Partial<CharacterRuntimeRecord['currentState']>) };
  }

  public list(): CharacterRuntimeRecord[] {
    return [...this.characters.values()];
  }
}
