/**
 * HistoricalAdapter.ts
 * Domain adapter for historical & archival storytelling:
 * - Warm sunlit sandstone courtyard & stone pedestal
 * - Historical protagonist walking toward pedestal artifact
 * - Period ceramic amphora/vessel & bronze relic under golden sun shafts
 */

import { AudioSyncEngine } from '../audio/AudioSyncEngine.js';
import { createCharacterBlueprint } from '../characters/CharacterIdentity.js';
import { createStyleBible } from '../core/StyleBible.js';
import { WorldEngine } from '../core/WorldEngine.js';
import { EnvironmentDesigner } from '../environments/EnvironmentDesigner.js';
import { InteractionEngine } from '../objects/InteractionEngine.js';
import { createObjectBlueprint } from '../objects/ObjectBlueprint.js';

export interface HistoricalProductionConfig {
  projectName?: string;
  durationSec?: number;
  fps?: number;
  eraLabel?: string;
}

export async function createHistoricalWorld(cfg: HistoricalProductionConfig = {}): Promise<{
  world: WorldEngine;
  audio: AudioSyncEngine;
}> {
  const durationSec = cfg.durationSec ?? 10;
  const style = createStyleBible('historical-cinematic', {
    title: cfg.projectName ?? 'Historical Archive Story',
    aspectRatio: '16:9',
  });

  const world = new WorldEngine({
    projectName: cfg.projectName ?? 'historical-world',
    durationSec,
    fps: cfg.fps ?? 30,
    masterSeed: cfg.projectName ?? 'historical-seed',
    style,
    hdriPreset: 'golden-hour',
  });

  const audio = new AudioSyncEngine();
  audio.registerAmbientZone({ zoneId: 'courtyard_sanctuary', label: 'Stone Courtyard Wind', baseGain: 0.55 });

  const env = EnvironmentDesigner.createBlueprint({
    id: 'courtyard_sanctuary',
    name: 'Ancient Limestone Courtyard',
    category: 'historical',
    origin: [0, 0, 0],
    sizeM: [24, 10, 24],
    terrainReliefM: 0.7,
    foliageCount: 6,
    rockCount: 16,
    atmosphere: {
      skyZenith: '#2E496E',
      skyHorizon: '#EAC79C',
      sunColor: '#FFE0AF',
      fogColor: '#D6BE9B',
      fogDensity: 0.01,
      windStrength: 0.35,
      particleKind: 'dust',
    },
  });
  const zone = world.addEnvironmentZone(env);

  world.lighting.addPracticalLight('#FFB25B', 2.8, [1.2, 1.45, 0.6], 7);

  const plinth = world.addObject(
    createObjectBlueprint({
      id: 'stone_plinth',
      name: 'Carved Stone Plinth',
      category: 'everyday',
      subcategory: 'furniture',
      dimensionsM: [0.85, 0.92, 0.85],
      initialTransform: { position: [0.55, 0, 0.1], rotationEuler: [0, 0.2, 0], scale: [1, 1, 1] },
    })
  );
  InteractionEngine.placeOnSurface(plinth, zone.heightAt(0.55, 0.1));

  const amphora = world.addObject(
    createObjectBlueprint({
      id: 'ancient_amphora',
      name: 'Ancient Terracotta Amphora',
      category: 'everyday',
      subcategory: 'container',
      dimensionsM: [0.24, 0.38, 0.24],
      initialTransform: { position: [0.55, 0.92, 0.1], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    })
  );
  InteractionEngine.placeOnSurface(amphora, 0.92);

  const historian = world.addCharacter(
    createCharacterBlueprint({
      id: 'historian_traveler',
      name: 'Scribe Galen',
      description: 'Historical scholar in woven linen tunic',
      category: 'historical',
      visualStyle: style.stylePreset,
      heightMeters: 1.74,
      clothing: {
        style: 'woven-tunic',
        topColor: '#8C6E4F',
        bottomColor: '#3A3129',
        footwearColor: '#4A3321',
        accentColor: '#C99846',
      },
      hair: { style: 'short-swept', color: '#382B22', roughness: 0.72 },
    })
  );

  world.animationDirector.bindCharacter(historian, () => ({
    locomotion: {
      type: 'walk',
      startPos: [-1.4, 0, 1.8],
      endPos: [-0.28, 0, 0.25],
      startTime: 0.4,
      endTime: durationSec * 0.75,
    },
    groundY: 0,
    lookAtWorld: [0.55, 1.1, 0.1],
    expression: { emotions: { curious: 0.6, focused: 0.4 } },
  }));

  world.cameraDirector.setPath([
    { time: 0, position: [-2.1, 1.7, 3.6], lookAt: [-0.2, 1.15, 0.3], focalLengthMm: 36 },
    { time: durationSec * 0.5, position: [0.35, 1.56, 2.75], lookAt: [0.15, 1.18, 0.18], focalLengthMm: 40 },
    { time: durationSec, position: [1.55, 1.48, 2.05], lookAt: [0.22, 1.15, 0.15], focalLengthMm: 46 },
  ]);

  await world.physics.bakeSimulation(durationSec);
  return { world, audio };
}
