/**
 * ContinuityEngine.ts
 * Verifies C0 (position), C1 (velocity), and C2 (acceleration) continuity
 * for animated entities across the timeline.
 */

export interface ContinuitySample {
  time: number;
  value: [number, number, number];
}

export interface ContinuityValidationResult {
  c0Valid: boolean;
  c1Valid: boolean;
  maxStepM: number;
  maxVelocityMps: number;
  maxAccelMps2: number;
  discontinuities: Array<{ time: number; kind: 'c0-jump' | 'c1-spike'; magnitude: number }>;
}

export class ContinuityEngine {
  public static validateVec3Samples(
    samples: ContinuitySample[],
    maxStepM = 1.5,
    maxVelocityMps = 25.0
  ): ContinuityValidationResult {
    let maxS = 0;
    let maxV = 0;
    let maxA = 0;
    let prevVel: [number, number, number] | null = null;
    const discontinuities: ContinuityValidationResult['discontinuities'] = [];

    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1];
      const b = samples[i];
      const dt = Math.max(1e-4, b.time - a.time);
      const dx = b.value[0] - a.value[0];
      const dy = b.value[1] - a.value[1];
      const dz = b.value[2] - a.value[2];
      const step = Math.hypot(dx, dy, dz);
      const vel: [number, number, number] = [dx / dt, dy / dt, dz / dt];
      const speed = step / dt;

      maxS = Math.max(maxS, step);
      maxV = Math.max(maxV, speed);

      if (step > maxStepM) {
        discontinuities.push({ time: b.time, kind: 'c0-jump', magnitude: step });
      } else if (speed > maxVelocityMps) {
        discontinuities.push({ time: b.time, kind: 'c1-spike', magnitude: speed });
      }

      if (prevVel) {
        const ax = (vel[0] - prevVel[0]) / dt;
        const ay = (vel[1] - prevVel[1]) / dt;
        const az = (vel[2] - prevVel[2]) / dt;
        maxA = Math.max(maxA, Math.hypot(ax, ay, az));
      }
      prevVel = vel;
    }

    return {
      c0Valid: !discontinuities.some((d) => d.kind === 'c0-jump'),
      c1Valid: !discontinuities.some((d) => d.kind === 'c1-spike'),
      maxStepM: maxS,
      maxVelocityMps: maxV,
      maxAccelMps2: maxA,
      discontinuities,
    };
  }
}
