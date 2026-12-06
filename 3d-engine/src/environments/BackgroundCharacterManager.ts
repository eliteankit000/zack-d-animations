/**
 * BackgroundCharacterManager.ts
 * Deterministic animated background actors so restaurants, streets, and public scenes
 * feel genuinely alive (seated restaurant diners chatting/eating, passing waiters,
 * sidewalk pedestrians walking deterministically along paths without stealing focus).
 */

import * as THREE from 'three';
import type { RiggedCharacterInstance } from '../characters/CharacterDesigner.js';
import { CharacterAnimator } from '../characters/CharacterAnimator.js';

export interface BackgroundActorTrack {
  character: RiggedCharacterInstance;
  role: 'seated-diner' | 'waiter' | 'pedestrian';
  basePosition: [number, number, number];
  endPosition?: [number, number, number];
  yawRad: number;
  speedMps?: number;
  lookTarget?: [number, number, number];
  cycleDurationSec?: number;
}

export class BackgroundCharacterManager {
  private readonly actors: BackgroundActorTrack[] = [];

  public registerActor(track: BackgroundActorTrack): void {
    this.actors.push(track);
  }

  public evaluateAt(timeSec: number): void {
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      if (a.role === 'seated-diner') {
        const chewCycle = Math.sin(timeSec * 3.1 + i * 1.4) > 0.15;
        const nod = Math.sin(timeSec * 1.4 + i) * 0.06;
        CharacterAnimator.evaluate(
          a.character,
          {
            position: a.basePosition,
            yaw: a.yawRad,
            locomotion: { type: 'sit' },
            actionKind: chewCycle ? 'eat' : 'listen',
            pose: {
              headRotation: [nod, Math.sin(timeSec * 0.55 + i) * 0.12, 0],
            },
            lookAtWorld: a.lookTarget,
            disableGroundClamp: true,
            expression: {
              emotions: { happy: 0.45, warm: 0.35 },
              chewStrength: chewCycle ? 0.65 : 0,
              chewPhase: (timeSec * 1.6 + i * 0.3) % 1,
            },
          },
          timeSec
        );
      } else {
        // Looping ping-pong or linear sidewalk/aisle patrol
        const start = a.basePosition;
        const end = a.endPosition ?? [start[0], start[1], start[2] + 8];
        const cycle = Math.max(4, a.cycleDurationSec ?? 12);
        const half = cycle * 0.5;
        const phase = ((timeSec + i * 1.9) % cycle + cycle) % cycle;
        const forward = phase < half;
        const u = forward ? phase / half : (phase - half) / half;
        const p0 = forward ? start : end;
        const p1 = forward ? end : start;

        CharacterAnimator.evaluate(
          a.character,
          {
            locomotion: {
              type: 'walk',
              speedClass: a.role === 'waiter' ? 'slow-walk' : 'walk',
              startPos: p0,
              endPos: p1,
              startTime: 0,
              endTime: 1,
            },
            // Evaluate normalized [0,1] progress cleanly
            groundY: start[1],
            expression: { emotions: { neutral: 0.8, concentration: 0.2 } },
          },
          u
        );
      }
    }
  }
}
