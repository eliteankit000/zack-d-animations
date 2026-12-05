/**
 * ProductAdapter.ts
 * Domain adapter for industrial mechanical / product showcase & engineering teardowns:
 * - Articulated gear-train + twin-bearing + reciprocating piston engine inside clean studio
 * - Calibrated workbench plinth, beveled precision tolerances, brushed metal & brass PBR contrast
 * - Continuous smooth orbital macro inspection camera with zero cuts
 */

import { AudioSyncEngine } from '../audio/AudioSyncEngine.js';
import { createStyleBible } from '../core/StyleBible.js';
import { WorldEngine } from '../core/WorldEngine.js';
import { EnvironmentDesigner } from '../environments/EnvironmentDesigner.js';
import { InteractionEngine } from '../objects/InteractionEngine.js';
import { createObjectBlueprint } from '../objects/ObjectBlueprint.js';

export interface ProductProductionConfig {
  projectName?: string;
  durationSec?: number;
  fps?: number;
  productName?: string;
  rpm?: number;
}

export async function createProductWorld(cfg: ProductProductionConfig = {}): Promise<{
  world: WorldEngine;
  audio: AudioSyncEngine;
}> {
  const durationSec = cfg.durationSec ?? 10;
  const style = createStyleBible('photorealistic', {
    title: cfg.projectName ?? 'Precision Mechanical Showcase',
    aspectRatio: '16:9',
  });

  const world = new WorldEngine({
    projectName: cfg.projectName ?? 'product-world',
    durationSec,
    fps: cfg.fps ?? 30,
    masterSeed: cfg.projectName ?? 'product-seed',
    style,
    hdriPreset: 'industrial-workshop',
  });

  const audio = new AudioSyncEngine();

  // Industrial workshop hero inspection bay
  const bay = EnvironmentDesigner.createBlueprint({
    id: 'precision_bay',
    name: 'Engineering Studio Bay',
    category: 'industrial',
    origin: [0, 0, 0],
    sizeM: [10, 4.8, 10],
  });
  world.addEnvironmentZone(bay);
  world.lighting.addPracticalLight('#FFEAD0', 3.4, [1.5, 2.2, 1.8], 9);
  world.lighting.addPracticalLight('#8EC7FF', 2.2, [-1.8, 1.9, -1.6], 9);

  // Calibrated pedestal table
  const plinth = world.addObject(
    createObjectBlueprint({
      id: 'machined_plinth',
      name: 'Precision Worktable',
      category: 'everyday',
      subcategory: 'furniture',
      dimensionsM: [1.65, 0.78, 1.05],
      initialTransform: { position: [0, 0, 0], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    })
  );
  InteractionEngine.placeOnSurface(plinth, 0);

  // Hero mechanical assembly with meshing involute gears & transparent piston housing
  const machine = world.addObject(
    createObjectBlueprint({
      id: 'hero_engine_assembly',
      name: cfg.productName ?? 'Precision Geared Engine',
      category: 'mechanical',
      subcategory: 'engine',
      dimensionsM: [0.92, 0.74, 0.56],
      initialTransform: { position: [0, 0.78, 0], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    })
  );
  InteractionEngine.placeOnSurface(machine, 0.78);

  // Secondary companion inspection gauge vessel on workbench
  const beaker = world.addObject(
    createObjectBlueprint({
      id: 'lubricant_flask',
      name: 'Calibration Glass Flask',
      category: 'everyday',
      subcategory: 'container',
      dimensionsM: [0.11, 0.22, 0.11],
      materialAssignments: { body: 'glass' },
      initialTransform: { position: [-0.6, 0.78, 0.22], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    })
  );
  InteractionEngine.placeOnSurface(beaker, 0.78);

  world.animationDirector.bindObjectAnimation(machine, () => ({
    rpm: cfg.rpm ?? 38,
  }));

  // Continuous cinema inspection orbit highlighting bevels, gear tooth meshing, and glass piston stroke
  world.cameraDirector.setPath([
    { time: 0, position: [1.18, 1.48, 1.48], lookAt: [0, 1.12, 0], focalLengthMm: 44 },
    { time: durationSec * 0.35, position: [0.22, 1.24, 1.25], lookAt: [0.05, 1.15, 0.05], focalLengthMm: 54 },
    { time: durationSec * 0.7, position: [-0.95, 1.38, 1.18], lookAt: [0, 1.12, 0], focalLengthMm: 50 },
    { time: durationSec, position: [-1.15, 1.56, -0.45], lookAt: [0, 1.12, 0], focalLengthMm: 46 },
  ]);
  world.cameraDirector.focus.addKeyframe({ time: 0, subjectId: 'hero_engine_assembly', aperture: 0.00018 });

  await world.physics.bakeSimulation(durationSec);
  return { world, audio };
}
