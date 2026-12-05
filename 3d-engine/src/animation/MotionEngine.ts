/**
 * MotionEngine.ts
 * Deterministic motion authoring engine combining spline/keyframe tracks
 * with a paused GSAP timeline adapter (strictly .time(t) evaluated, zero RAF drift),
 * and enforcing single-owner control per target ID (no competing animation systems).
 */

import gsap from 'gsap';
import type * as THREE from 'three';
import { StateEvaluator, type EntityAnimationChannel } from './StateEvaluator.js';

export type AnimationOwner = 'keyframe-track' | 'gsap-paused' | 'rapier-physics' | 'character-animator' | 'procedural';

export class MotionEngine {
  private readonly owners = new Map<string, AnimationOwner>();
  private readonly channels = new Map<string, EntityAnimationChannel>();
  private readonly targets = new Map<string, THREE.Object3D>();
  private readonly gsapTimeline = gsap.timeline({ paused: true });

  public claimOwnership(entityId: string, owner: AnimationOwner): void {
    const prev = this.owners.get(entityId);
    if (prev && prev !== owner) {
      throw new Error(`Animation ownership conflict on "${entityId}": already controlled by "${prev}", cannot attach "${owner}"`);
    }
    this.owners.set(entityId, owner);
  }

  public releaseOwnership(entityId: string): void {
    this.owners.delete(entityId);
  }

  public registerTrack(target: THREE.Object3D, channel: EntityAnimationChannel): void {
    this.claimOwnership(channel.id, 'keyframe-track');
    this.targets.set(channel.id, target);
    this.channels.set(channel.id, channel);
  }

  /** Add a deterministic paused GSAP tween evaluated strictly via seek(timeSec). */
  public addPausedGsapTween(
    entityId: string,
    targetProps: Record<string, number>,
    vars: gsap.TweenVars,
    positionAtTimeSec: number
  ): void {
    this.claimOwnership(entityId, 'gsap-paused');
    this.gsapTimeline.to(targetProps, { ...vars, immediateRender: false }, positionAtTimeSec);
  }

  public evaluateAt(timeSec: number): Map<string, Record<string, number>> {
    this.gsapTimeline.time(Math.max(0, timeSec), false);
    const paramOut = new Map<string, Record<string, number>>();
    for (const [id, ch] of this.channels) {
      const ev = StateEvaluator.evaluateChannel(ch, timeSec);
      const obj = this.targets.get(id);
      if (obj) {
        if (ev.position) obj.position.set(...ev.position);
        if (ev.rotation) obj.rotation.set(...ev.rotation);
        if (ev.scale) obj.scale.set(...ev.scale);
        obj.updateMatrixWorld(true);
      }
      paramOut.set(id, ev.params);
    }
    return paramOut;
  }
}
