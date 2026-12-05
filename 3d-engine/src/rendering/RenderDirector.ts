/**
 * RenderDirector.ts
 * High-level production controller linking WorldEngine, AudioSyncEngine,
 * CameraDirector continuity verification, and RenderManager deterministic frame rendering.
 */

import * as THREE from 'three';
import { AudioSyncEngine, type EvaluatedSpatialAudioFrame } from '../audio/AudioSyncEngine.js';
import type { WorldEngine } from '../core/WorldEngine.js';
import { RenderManager, type RenderManagerOptions } from './RenderManager.js';

export interface RenderedFrameTelemetry {
  frame: number;
  timeSec: number;
  focusDistanceM: number;
  cameraPosition: [number, number, number];
  cameraLookAt: [number, number, number];
  spatialAudio: EvaluatedSpatialAudioFrame[];
}

export class RenderDirector {
  public readonly world: WorldEngine;
  public readonly audio: AudioSyncEngine;
  public readonly manager?: RenderManager;

  constructor(world: WorldEngine, audio = new AudioSyncEngine(), managerOptions?: RenderManagerOptions) {
    this.world = world;
    this.audio = audio;
    if (managerOptions) {
      this.manager = new RenderManager(world, managerOptions);
    }
  }

  public evaluateAndRenderFrame(frame: number): RenderedFrameTelemetry {
    const renderer = this.manager?.renderer;
    const evalRes = this.world.evaluateFrame(frame, renderer);
    const cam = this.world.cameraDirector.camera;

    this.manager?.renderWorld(
      this.world,
      evalRes.focusDistanceM,
      evalRes.aperture,
      evalRes.maxBlur,
      evalRes.timeSec
    );

    const spatialAudio = this.audio.evaluateSpatialEvents(
      evalRes.timeSec,
      cam.position,
      cam.quaternion,
      (id) => this.world.objects.get(id)?.group.position.clone()
    );

    const lookDir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).add(cam.position);
    return {
      frame,
      timeSec: evalRes.timeSec,
      focusDistanceM: evalRes.focusDistanceM,
      cameraPosition: [cam.position.x, cam.position.y, cam.position.z],
      cameraLookAt: [lookDir.x, lookDir.y, lookDir.z],
      spatialAudio,
    };
  }

  public dispose(): void {
    this.manager?.dispose();
  }
}
