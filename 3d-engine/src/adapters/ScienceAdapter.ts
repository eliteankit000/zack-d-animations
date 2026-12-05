/**
 * ScienceAdapter.ts
 * Domain adapter for non-character / abstract / scientific / physics visualizations:
 * - 'molecular-orbital': multi-atom molecular assembly, glowing covalent bonds, floating electron orbitals
 * - 'physics-mechanism': Rapier rigid-body multi-object drop/impact cascade + articulated mechanical gauge
 */

import { AudioSyncEngine } from '../audio/AudioSyncEngine.js';
import { createStyleBible } from '../core/StyleBible.js';
import { WorldEngine } from '../core/WorldEngine.js';
import { EnvironmentDesigner } from '../environments/EnvironmentDesigner.js';
import { InteractionEngine } from '../objects/InteractionEngine.js';
import { createObjectBlueprint } from '../objects/ObjectBlueprint.js';

export interface ScienceProductionConfig {
  projectName?: string;
  durationSec?: number;
  fps?: number;
  mode?: 'molecular-orbital' | 'physics-mechanism';
}

export async function createScienceWorld(cfg: ScienceProductionConfig = {}): Promise<{
  world: WorldEngine;
  audio: AudioSyncEngine;
}> {
  const durationSec = cfg.durationSec ?? 10;
  const mode = cfg.mode ?? 'molecular-orbital';
  const style = createStyleBible(
    mode === 'molecular-orbital' ? 'scientific-visualization' : 'photorealistic',
    { title: cfg.projectName ?? 'Scientific & Physical World', aspectRatio: '16:9' }
  );

  const world = new WorldEngine({
    projectName: cfg.projectName ?? 'science-world',
    durationSec,
    fps: cfg.fps ?? 30,
    masterSeed: cfg.projectName ?? 'science-seed',
    style,
    hdriPreset: mode === 'molecular-orbital' ? 'space' : 'studio-softbox',
  });

  const audio = new AudioSyncEngine();

  if (mode === 'molecular-orbital') {
    const labZone = EnvironmentDesigner.createBlueprint({
      id: 'quantum_chamber',
      name: 'Precision Optical Chamber',
      category: 'studio-void',
      origin: [0, 0, 0],
      sizeM: [12, 6, 12],
      atmosphere: {
        skyZenith: '#0B1320',
        skyHorizon: '#16253A',
        sunColor: '#DCEEFF',
        fogColor: '#0E1726',
        fogDensity: 0.014,
        windStrength: 0.1,
        particleKind: 'spores',
      },
    });
    world.addEnvironmentZone(labZone);
    world.lighting.addPracticalLight('#38C8FF', 3.2, [1.8, 2.2, 1.6], 10);
    world.lighting.addPracticalLight('#FF8B4C', 2.4, [-1.8, 1.4, -1.2], 9);

    const centralMol = world.addObject(
      createObjectBlueprint({
        id: 'hero_molecule',
        name: 'Complex Organic Lattice',
        category: 'scientific',
        subcategory: 'molecule',
        dimensionsM: [0.9, 0.9, 0.9],
        initialTransform: { position: [0, 0.78, 0], rotationEuler: [0, 0, 0], scale: [1.35, 1.35, 1.35] },
      })
    );
    const companionMol = world.addObject(
      createObjectBlueprint({
        id: 'catalyst_molecule',
        name: 'Catalyst Ring Complex',
        category: 'scientific',
        subcategory: 'molecule',
        dimensionsM: [0.5, 0.5, 0.5],
        initialTransform: { position: [-1.05, 1.15, -0.25], rotationEuler: [0.4, 0.2, 0], scale: [1.0, 1.0, 1.0] },
      })
    );

    world.animationDirector.bindObjectAnimation(centralMol, () => ({ spinSpeed: 0.65 }));
    world.animationDirector.bindObjectAnimation(companionMol, () => ({ spinSpeed: -0.95 }));

    world.cameraDirector.setPath([
      { time: 0, position: [1.75, 1.52, 2.35], lookAt: [-0.22, 1.38, 0], focalLengthMm: 42 },
      { time: durationSec * 0.5, position: [0.45, 1.65, 2.25], lookAt: [-0.25, 1.38, -0.05], focalLengthMm: 46 },
      { time: durationSec, position: [-1.35, 1.48, 1.85], lookAt: [-0.15, 1.38, 0], focalLengthMm: 44 },
    ]);
    world.cameraDirector.focus.addKeyframe({ time: 0, subjectId: 'hero_molecule', aperture: 0.00018 });
  } else {
    // Physics-driven mechanical & rigid-body demonstration
    const lab = EnvironmentDesigner.createBlueprint({
      id: 'physics_lab',
      name: 'Precision Mechanics Laboratory',
      category: 'laboratory',
      origin: [0, 0, 0],
      sizeM: [10, 4.5, 10],
    });
    world.addEnvironmentZone(lab);

    const bench = world.addObject(
      createObjectBlueprint({
        id: 'test_bench',
        name: 'Granite Test Bench',
        category: 'everyday',
        subcategory: 'furniture',
        dimensionsM: [2.2, 0.78, 1.2],
        initialTransform: { position: [0, 0, 0], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
      })
    );
    InteractionEngine.placeOnSurface(bench, 0);

    // Fixed collider representing bench top at y = 0.78
    world.physics.addRigidBody({
      id: 'bench_collider',
      kind: 'fixed',
      shape: 'box',
      position: [0, 0.73, 0],
      halfExtents: [1.1, 0.05, 0.6],
      friction: 0.65,
      restitution: 0.3,
    });

    // Dynamic precision test blocks & spheres falling and bouncing deterministically on bench top
    for (let i = 0; i < 4; i++) {
      const sp = world.addObject(
        createObjectBlueprint({
          id: `steel_block_${i}`,
          name: `Calibrated Test Mass ${i + 1}`,
          category: 'everyday',
          subcategory: 'tool',
          dimensionsM: [0.14, 0.14, 0.14],
          initialTransform: { position: [-0.45 + i * 0.28, 1.65 + i * 0.18, (i % 2 === 0 ? -1 : 1) * 0.12], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
        })
      );
      // Align visual bottom-origin mesh to Rapier center-of-mass local (0,0,0)
      sp.group.children.forEach((c) => {
        c.position.y -= 0.07;
      });
      world.physics.addRigidBody({
        id: sp.id,
        kind: 'dynamic',
        shape: 'box',
        halfExtents: [0.07, 0.07, 0.07],
        massKg: 1.8,
        restitution: 0.52,
        friction: 0.45,
        position: [-0.45 + i * 0.28, 1.65 + i * 0.18, (i % 2 === 0 ? -1 : 1) * 0.12],
        initialLinvel: [i * 0.12, 0, (i % 2 === 0 ? 0.2 : -0.2)],
        targetObject: sp.group,
      });
    }

    world.cameraDirector.setPath([
      { time: 0, position: [1.45, 1.58, 2.25], lookAt: [0, 1.05, 0], focalLengthMm: 45 },
      { time: durationSec, position: [-1.25, 1.42, 2.05], lookAt: [0, 0.92, 0], focalLengthMm: 50 },
    ]);
  }

  await world.physics.bakeSimulation(durationSec);
  return { world, audio };
}
