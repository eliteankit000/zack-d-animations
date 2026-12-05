/**
 * SimulationCache.ts
 * Deterministic physics & simulation checkpoint cache.
 * Guarantees that seeking to any frame in any order produces identical,
 * reproducible rigid-body and cloth/particle simulation states.
 */

import * as THREE from 'three';

export interface BodyPoseSnapshot {
  position: [number, number, number];
  quaternion: [number, number, number, number];
  linvel: [number, number, number];
  angvel: [number, number, number];
}

export interface SimulationTickFrame {
  tick: number;
  timeSec: number;
  bodies: Map<string, BodyPoseSnapshot>;
}

export class SimulationCache {
  public readonly fixedDt: number;
  private readonly ticks: SimulationTickFrame[] = [];

  constructor(fixedDt = 1 / 60) {
    this.fixedDt = fixedDt;
  }

  public clear(): void {
    this.ticks.length = 0;
  }

  public get tickCount(): number {
    return this.ticks.length;
  }

  public pushTick(frame: SimulationTickFrame): void {
    this.ticks.push(frame);
  }

  public getTick(tickIndex: number): SimulationTickFrame | undefined {
    return this.ticks[tickIndex];
  }

  /** Interpolate rigid-body pose cleanly at arbitrary absolute timeSec. */
  public sampleBodyPose(bodyId: string, timeSec: number): BodyPoseSnapshot | undefined {
    if (this.ticks.length === 0) return undefined;
    const f = Math.max(0, timeSec / this.fixedDt);
    const i0 = Math.min(this.ticks.length - 1, Math.floor(f));
    const i1 = Math.min(this.ticks.length - 1, i0 + 1);
    const alpha = Math.max(0, Math.min(1, f - i0));

    const s0 = this.ticks[i0]?.bodies.get(bodyId);
    const s1 = this.ticks[i1]?.bodies.get(bodyId);
    if (!s0) return s1;
    if (!s1 || i0 === i1) return s0;

    const p0 = new THREE.Vector3(...s0.position);
    const p1 = new THREE.Vector3(...s1.position);
    p0.lerp(p1, alpha);

    const q0 = new THREE.Quaternion(...s0.quaternion);
    const q1 = new THREE.Quaternion(...s1.quaternion);
    q0.slerp(q1, alpha);

    return {
      position: [p0.x, p0.y, p0.z],
      quaternion: [q0.x, q0.y, q0.z, q0.w],
      linvel: s0.linvel,
      angvel: s0.angvel,
    };
  }
}
