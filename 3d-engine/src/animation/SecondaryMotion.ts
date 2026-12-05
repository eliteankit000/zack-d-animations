/**
 * SecondaryMotion.ts
 * Deterministic secondary motion evaluators (follow-through, settling bounce,
 * cloth/foliage oscillation, and breathing micro-motion) computed purely from t.
 */

import * as THREE from 'three';

export class SecondaryMotion {
  /** Analytic damped spring response from an impulse at tImpulse (100% order-independent). */
  public static dampedSpring(t: number, tImpulse: number, amplitude = 1, freqHz = 3.2, damping = 4.5): number {
    const dt = t - tImpulse;
    if (dt <= 0) return 0;
    const omega = freqHz * Math.PI * 2;
    return amplitude * Math.exp(-damping * dt) * Math.sin(omega * dt);
  }

  /** Anticipation + follow-through curve over normalized u in [0, 1]. */
  public static anticipateAndSettle(u: number, anticipation = 0.08): number {
    const x = Math.max(0, Math.min(1, u));
    if (x < 0.18) {
      const k = x / 0.18;
      return -anticipation * Math.sin(k * Math.PI);
    }
    const p = (x - 0.18) / 0.82;
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
  }

  /** Apply gentle cloth/cape/hair sway purely from absolute timeSec & forward speed. */
  public static applyClothFollowThrough(mesh: THREE.Object3D, timeSec: number, speedMps = 0, strength = 1.0): void {
    const flutter = Math.sin(timeSec * 3.4) * 0.03 * strength + Math.sin(timeSec * 6.7) * 0.012 * strength;
    const dragBack = Math.min(0.35, speedMps * 0.12) * strength;
    mesh.rotation.x = dragBack + flutter;
    mesh.rotation.z = Math.cos(timeSec * 2.1) * 0.02 * strength;
  }
}
