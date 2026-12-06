/**
 * CharacterStateManager.ts
 * Persistent character identity, wardrobe, world position, velocity, posture,
 * and emotional state tracking across shots without identity drift or teleportation.
 */

import * as THREE from 'three';
import type { CharacterIdentityBlueprint } from '../characters/CharacterIdentity.js';
import type { CharacterRegistry } from '../characters/CharacterRegistry.js';
import type { CanonicalEmotion, BodyPostureType, SemanticCharacterSpec } from './ScriptSemanticAnalyzer.js';

export interface CharacterRuntimeSnapshot {
  characterId: string;
  timeSec: number;
  position: [number, number, number];
  yawRad: number;
  velocity: [number, number, number];
  posture: BodyPostureType;
  emotion: CanonicalEmotion;
  heldObjectId?: string;
  seatedOnObjectId?: string;
  insideVehicleId?: string;
}

export class CharacterStateManager {
  private readonly specs = new Map<string, SemanticCharacterSpec>();
  private readonly snapshots = new Map<string, CharacterRuntimeSnapshot[]>();
  private readonly registry?: CharacterRegistry;

  constructor(registry?: CharacterRegistry) {
    this.registry = registry;
  }

  public registerSemanticCharacter(spec: SemanticCharacterSpec, blueprint?: CharacterIdentityBlueprint): void {
    this.specs.set(spec.id, spec);
    if (blueprint && this.registry && !this.registry.get(blueprint.id)) {
      this.registry.register(blueprint, 'story-engine');
    }
    if (!this.snapshots.has(spec.id)) {
      this.snapshots.set(spec.id, []);
    }
  }

  public recordState(snapshot: CharacterRuntimeSnapshot): void {
    const arr = this.snapshots.get(snapshot.characterId) ?? [];
    arr.push({
      ...snapshot,
      position: [...snapshot.position],
      velocity: [...snapshot.velocity],
    });
    arr.sort((a, b) => a.timeSec - b.timeSec);
    this.snapshots.set(snapshot.characterId, arr);

    if (this.registry && this.registry.get(snapshot.characterId)) {
      this.registry.updateState(
        snapshot.characterId,
        snapshot.timeSec,
        snapshot.posture,
        { emotionalState: snapshot.emotion },
        `Story timeline update at t=${snapshot.timeSec.toFixed(2)}s`
      );
    }
  }

  public evaluateStateAt(characterId: string, timeSec: number): CharacterRuntimeSnapshot | undefined {
    const arr = this.snapshots.get(characterId);
    if (!arr || arr.length === 0) return undefined;
    if (timeSec <= arr[0].timeSec) return arr[0];
    const last = arr[arr.length - 1];
    if (timeSec >= last.timeSec) return last;
    for (let i = 0; i < arr.length - 1; i++) {
      const a = arr[i];
      const b = arr[i + 1];
      if (timeSec >= a.timeSec && timeSec <= b.timeSec) {
        const span = Math.max(1e-5, b.timeSec - a.timeSec);
        const u = (timeSec - a.timeSec) / span;
        return {
          characterId,
          timeSec,
          position: [
            THREE.MathUtils.lerp(a.position[0], b.position[0], u),
            THREE.MathUtils.lerp(a.position[1], b.position[1], u),
            THREE.MathUtils.lerp(a.position[2], b.position[2], u),
          ],
          yawRad: THREE.MathUtils.lerp(a.yawRad, b.yawRad, u),
          velocity: [
            THREE.MathUtils.lerp(a.velocity[0], b.velocity[0], u),
            THREE.MathUtils.lerp(a.velocity[1], b.velocity[1], u),
            THREE.MathUtils.lerp(a.velocity[2], b.velocity[2], u),
          ],
          posture: u < 0.5 ? a.posture : b.posture,
          emotion: u < 0.5 ? a.emotion : b.emotion,
          heldObjectId: u < 0.5 ? a.heldObjectId : b.heldObjectId,
          seatedOnObjectId: u < 0.5 ? a.seatedOnObjectId : b.seatedOnObjectId,
          insideVehicleId: u < 0.5 ? a.insideVehicleId : b.insideVehicleId,
        };
      }
    }
    return last;
  }

  public getSemanticCharacter(id: string): SemanticCharacterSpec | undefined {
    return this.specs.get(id);
  }

  public listSemanticCharacters(): SemanticCharacterSpec[] {
    return Array.from(this.specs.values());
  }

  public verifyIdentityContinuity(): { passed: boolean; issues: string[] } {
    const issues: string[] = [];
    if (this.specs.size === 0) {
      issues.push('No semantic characters registered in CharacterStateManager.');
    }
    for (const [id, arr] of this.snapshots.entries()) {
      for (let i = 1; i < arr.length; i++) {
        const dt = Math.max(1e-4, arr[i].timeSec - arr[i - 1].timeSec);
        const dx = arr[i].position[0] - arr[i - 1].position[0];
        const dy = arr[i].position[1] - arr[i - 1].position[1];
        const dz = arr[i].position[2] - arr[i - 1].position[2];
        const dist = Math.hypot(dx, dy, dz);
        const speed = dist / dt;
        if (dist > 1.2 && speed > 18) {
          issues.push(`Character ${id} teleported ${dist.toFixed(2)}m in ${dt.toFixed(2)}s (${speed.toFixed(1)} m/s).`);
        }
      }
    }
    return { passed: issues.length === 0, issues };
  }
}
