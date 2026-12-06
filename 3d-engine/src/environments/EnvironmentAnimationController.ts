/**
 * EnvironmentAnimationController.ts
 * Master per-frame environment life controller uniting BackgroundCharacterManager,
 * WeatherController, AmbientMotionController, and EnvironmentalInteractionController.
 */

import * as THREE from 'three';
import { AmbientMotionController } from './AmbientMotionController.js';
import { BackgroundCharacterManager } from './BackgroundCharacterManager.js';
import { WeatherController } from './WeatherController.js';
import type { AtmosphereEngine } from './AtmosphereEngine.js';

export class EnvironmentAnimationController {
  public readonly backgroundChars = new BackgroundCharacterManager();
  public readonly weather: WeatherController;
  public readonly ambient = new AmbientMotionController();

  constructor(atmosphere: AtmosphereEngine) {
    this.weather = new WeatherController(atmosphere);
  }

  public installIntoScene(scene: THREE.Scene, boundsXZ: [number, number] = [14, 16]): void {
    this.weather.installIntoScene(scene, boundsXZ);
    this.ambient.installIntoScene(scene);
  }

  public evaluateAt(timeSec: number, cameraPos?: THREE.Vector3): void {
    this.backgroundChars.evaluateAt(timeSec);
    this.weather.update(timeSec, cameraPos);
    this.ambient.update(timeSec);
  }
}
