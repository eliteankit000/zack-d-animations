/**
 * IdentityManager.ts
 * Persistent identity & state lifecycle engine across the entire production timeline
 * and across projects. Guarantees characters, objects, and environments keep
 * consistent IDs, proportions, materials, and state transitions instead of
 * regenerating disconnected entities.
 */

export type EntityKind = 'character' | 'object' | 'environment' | 'material';

export interface IdentityStateSnapshot {
  time: number;
  stateName: string;
  changes: Record<string, unknown>;
  reason: string;
}

export interface PersistentIdentityRecord<TBlueprint = Record<string, unknown>> {
  id: string;
  kind: EntityKind;
  name: string;
  version: number;
  createdAtProject: string;
  blueprint: TBlueprint;
  lockedTraits: string[];
  stateHistory: IdentityStateSnapshot[];
}

export class IdentityManager {
  private readonly records = new Map<string, PersistentIdentityRecord>();

  public register<T>(
    id: string,
    kind: EntityKind,
    name: string,
    blueprint: T,
    options: { version?: number; project?: string; lockedTraits?: string[] } = {}
  ): PersistentIdentityRecord<T> {
    const existing = this.records.get(id);
    if (existing) {
      if (existing.kind !== kind) {
        throw new Error(`Identity collision: "${id}" registered as "${existing.kind}", cannot re-register as "${kind}"`);
      }
      return existing as PersistentIdentityRecord<T>;
    }
    const rec: PersistentIdentityRecord<T> = {
      id,
      kind,
      name,
      version: options.version ?? 1,
      createdAtProject: options.project ?? 'default',
      blueprint,
      lockedTraits: options.lockedTraits ?? [],
      stateHistory: [],
    };
    this.records.set(id, rec as PersistentIdentityRecord);
    return rec;
  }

  public get<T = Record<string, unknown>>(id: string): PersistentIdentityRecord<T> | undefined {
    return this.records.get(id) as PersistentIdentityRecord<T> | undefined;
  }

  public has(id: string): boolean {
    return this.records.has(id);
  }

  public recordStateChange(
    id: string,
    time: number,
    stateName: string,
    changes: Record<string, unknown>,
    reason: string
  ): void {
    const rec = this.records.get(id);
    if (!rec) throw new Error(`Cannot record state change for unknown identity "${id}"`);
    for (const locked of rec.lockedTraits) {
      if (locked in changes) {
        throw new Error(`Cannot mutate locked identity trait "${locked}" on "${id}"`);
      }
    }
    rec.stateHistory.push({ time, stateName, changes: { ...changes }, reason });
    rec.stateHistory.sort((a, b) => a.time - b.time);
  }

  /** Evaluate deterministic merged state of an entity at absolute timeline time. */
  public stateAt(id: string, time: number): Record<string, unknown> {
    const rec = this.records.get(id);
    if (!rec) return {};
    const out: Record<string, unknown> = {};
    for (const snap of rec.stateHistory) {
      if (snap.time <= time) Object.assign(out, snap.changes);
    }
    return out;
  }

  public list(kind?: EntityKind): PersistentIdentityRecord[] {
    const all = [...this.records.values()];
    return kind ? all.filter((r) => r.kind === kind) : all;
  }

  public verifyConsistency(): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    for (const rec of this.records.values()) {
      if (!rec.id || !rec.name) errors.push(`Invalid record missing id/name`);
      let lastT = -Infinity;
      for (const s of rec.stateHistory) {
        if (s.time < lastT) errors.push(`Non-monotonic state history on "${rec.id}"`);
        lastT = s.time;
      }
    }
    return { valid: errors.length === 0, errors };
  }

  public exportManifest(): PersistentIdentityRecord[] {
    return this.list().map((r) => ({ ...r, stateHistory: [...r.stateHistory] }));
  }
}
