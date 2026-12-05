/**
 * EnvironmentRegistry.ts
 * Tracks persistent world zones, spatial portals connecting them,
 * and deterministic height-query sampling across the continuous world.
 */

import type { EnvironmentBlueprint, EnvironmentZoneConnection } from './EnvironmentDesigner.js';
import type * as THREE from 'three';

export interface BuiltEnvironmentZone {
  blueprint: EnvironmentBlueprint;
  group: THREE.Group;
  heightAt(worldX: number, worldZ: number): number;
}

export class EnvironmentRegistry {
  private readonly zones = new Map<string, BuiltEnvironmentZone>();
  private readonly connections: EnvironmentZoneConnection[] = [];

  public registerZone(zone: BuiltEnvironmentZone): void {
    this.zones.set(zone.blueprint.id, zone);
  }

  public getZone(id: string): BuiltEnvironmentZone | undefined {
    return this.zones.get(id);
  }

  public addConnection(conn: EnvironmentZoneConnection): void {
    this.connections.push(conn);
  }

  public getConnections(): EnvironmentZoneConnection[] {
    return [...this.connections];
  }

  public listZones(): BuiltEnvironmentZone[] {
    return [...this.zones.values()];
  }

  /** Sample authoritative ground elevation at any world (x, z) across registered zones. */
  public groundHeightAt(worldX: number, worldZ: number, preferredZoneId?: string): number {
    if (preferredZoneId) {
      const z = this.zones.get(preferredZoneId);
      if (z) return z.heightAt(worldX, worldZ);
    }
    for (const z of this.zones.values()) {
      const [ox, , oz] = z.blueprint.origin;
      const [sx, , sz] = z.blueprint.sizeM;
      if (Math.abs(worldX - ox) <= sx * 0.5 && Math.abs(worldZ - oz) <= sz * 0.5) {
        return z.heightAt(worldX, worldZ);
      }
    }
    return 0;
  }
}
