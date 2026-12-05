/**
 * NatureAdapter.ts
 * Domain adapter for outdoor nature / wildlife / atmospheric storytelling:
 * - Sculpted multi-biome terrain, procedural animated water river, articulated branch trees, boulders
 * - Wildlife protagonist (quadruped or bird) traversing terrain naturally
 * - Dynamic sunlight warmth progression + wind foliage + drifting spores/pollen
 */

import { AudioSyncEngine } from '../audio/AudioSyncEngine.js';
import { createCharacterBlueprint } from '../characters/CharacterIdentity.js';
import { lerp } from '../core/DeterministicRuntime.js';
import { createStyleBible } from '../core/StyleBible.js';
import { WorldEngine } from '../core/WorldEngine.js';
import { EnvironmentDesigner } from '../environments/EnvironmentDesigner.js';
import { createObjectBlueprint } from '../objects/ObjectBlueprint.js';
import { InteractionEngine } from '../objects/InteractionEngine.js';

export interface NatureProductionConfig {
  projectName?: string;
  durationSec?: number;
  fps?: number;
  biome?: 'forest' | 'mountain' | 'desert' | 'ocean';
  withWildlife?: boolean;
}

export async function createNatureWorld(cfg: NatureProductionConfig = {}): Promise<{
  world: WorldEngine;
  audio: AudioSyncEngine;
}> {
  const durationSec = cfg.durationSec ?? 10;
  const biome = cfg.biome ?? 'forest';
  const style = createStyleBible('documentary-realism', {
    title: cfg.projectName ?? 'Living Nature Documentary',
    aspectRatio: '16:9',
  });

  const world = new WorldEngine({
    projectName: cfg.projectName ?? 'nature-world',
    durationSec,
    fps: cfg.fps ?? 30,
    masterSeed: cfg.projectName ?? 'nature-seed',
    style,
    hdriPreset: biome === 'desert' ? 'golden-hour' : 'forest-canopy',
  });

  const audio = new AudioSyncEngine();
  audio.registerAmbientZone({ zoneId: 'nature_valley', label: 'Forest Wind & Stream', baseGain: 0.72 });

  const envBp = EnvironmentDesigner.createBlueprint({
    id: 'nature_valley',
    name: 'Misty River Forest',
    category: biome,
    origin: [0, 0, 0],
    sizeM: [42, 14, 42],
    terrainReliefM: biome === 'mountain' ? 4.2 : 1.5,
    waterLevelM: biome === 'desert' ? undefined : -0.06,
    foliageCount: biome === 'desert' ? 4 : 30,
    rockCount: 22,
  });
  const zone = world.addEnvironmentZone(envBp);

  // Anchor hero ancient oak & weathered rock cluster cleanly grounded on terrain
  const heroTree = world.addObject(
    createObjectBlueprint({
      id: 'hero_oak',
      name: 'Ancient Valley Oak',
      category: 'natural',
      subcategory: 'tree',
      dimensionsM: [4.2, 5.8, 4.2],
      initialTransform: { position: [-2.6, 0, -1.2], rotationEuler: [0, 0.5, 0], scale: [1, 1, 1] },
    })
  );
  InteractionEngine.placeOnSurface(heroTree, zone.heightAt(-2.6, -1.2));

  const heroRock = world.addObject(
    createObjectBlueprint({
      id: 'moss_boulder',
      name: 'Granite Boulder',
      category: 'natural',
      subcategory: 'rock',
      dimensionsM: [1.3, 0.9, 1.1],
      initialTransform: { position: [1.8, 0, 0.4], rotationEuler: [0, 0.8, 0], scale: [1, 1, 1] },
    })
  );
  InteractionEngine.placeOnSurface(heroRock, zone.heightAt(1.8, 0.4));

  if (cfg.withWildlife ?? true) {
    const fox = world.addCharacter(
      createCharacterBlueprint({
        id: 'forest_fox',
        name: 'Red Fox',
        description: 'Wild forest fox walking softly beside the sunlit trail',
        category: 'animal-wildlife',
        visualStyle: style.stylePreset,
        heightMeters: 0.65,
        surface: { kind: 'fur', primaryColor: '#B85428', secondaryColor: '#EFE4D6', roughness: 0.78 },
      })
    );
    world.animationDirector.bindCharacter(fox, (t) => {
      const start: [number, number, number] = [-1.4, 0, 2.8];
      const end: [number, number, number] = [0.6, 0, -2.5];
      const p = t / durationSec;
      const wx = lerp(start[0], end[0], p);
      const wz = lerp(start[2], end[2], p);
      return {
        locomotion: { type: 'walk', startPos: start, endPos: end, startTime: 0, endTime: durationSec },
        groundY: zone.heightAt(wx, wz),
      };
    });
  }

  // Sunlight gradually warming toward late afternoon golden hour across the shot
  world.animationDirector.addCustomEvaluator((t) => {
    const p = t / durationSec;
    world.lighting.evaluateState(
      {
        keyTemperatureK: lerp(5600, 4100, p),
        sunDirection: [lerp(6, 10, p), lerp(10, 5.5, p), lerp(7, 4, p)],
      },
      new THREE.Vector3(0, 1.2, 0),
      world.scene
    );
  });

  // Sweeping drone-like valley crane camera
  world.cameraDirector.setPath([
    { time: 0, position: [4.2, 2.1, 6.8], lookAt: [-0.4, 1.2, 0.2], focalLengthMm: 35 },
    { time: durationSec * 0.5, position: [1.6, 1.8, 3.6], lookAt: [-0.8, 1.4, -0.6], focalLengthMm: 42 },
    { time: durationSec, position: [-2.8, 2.9, 1.2], lookAt: [0.1, 1.1, -1.8], focalLengthMm: 45 },
  ]);

  await world.physics.bakeSimulation(durationSec);
  return { world, audio };
}

import * as THREE from 'three';
