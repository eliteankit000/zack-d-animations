import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  ContinuityValidator,
  createHistoricalWorld,
  createHumanStoryWorld,
  createMedicalWorld,
  createNatureWorld,
  createProductWorld,
  createScienceWorld,
  createUniversalProduction,
  detectProductionDomain,
  PhysicsEngine,
  AssetValidator,
} from '../src/index.js';

describe('Physics Determinism, Camera Continuity & Domain Adapters', () => {
  it('produces bit-identical Rapier simulation poses regardless of out-of-order frame evaluation', async () => {
    const phys = new PhysicsEngine(1 / 60);
    const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2));
    phys.addRigidBody({
      id: 'floor',
      kind: 'fixed',
      shape: 'box',
      position: [0, -0.05, 0],
      halfExtents: [5, 0.05, 5],
    });
    phys.addRigidBody({
      id: 'falling_cube',
      kind: 'dynamic',
      shape: 'box',
      position: [0, 2.5, 0],
      halfExtents: [0.1, 0.1, 0.1],
      restitution: 0.4,
      targetObject: boxMesh,
    });
    await phys.bakeSimulation(3.0);

    const pAt2A = phys.evaluateAt(2.12).get('falling_cube')!;
    phys.evaluateAt(0.15);
    phys.evaluateAt(2.9);
    const pAt2B = phys.evaluateAt(2.12).get('falling_cube')!;

    expect(pAt2A.position).toEqual(pAt2B.position);
    expect(pAt2A.quaternion).toEqual(pAt2B.quaternion);
    expect(pAt2A.position[1]).toBeLessThan(1.5);
    expect(pAt2A.position[1]).toBeGreaterThanOrEqual(0.05);
    phys.dispose();
  });

  it('builds and validates all 6 domain adapters + UniversalAdapter cleanly', async () => {
    expect(detectProductionDomain('What happens inside your heart when you run')).toBe('medical');
    expect(detectProductionDomain('Cutaway of a precision gear turbine engine')).toBe('product');
    expect(detectProductionDomain('Wild fox walking through ancient mountain forest')).toBe('nature');
    expect(detectProductionDomain('Molecular bonds and physics collision experiment')).toBe('science');
    expect(detectProductionDomain('Roman terracotta amphora in ancient temple')).toBe('historical');
    expect(detectProductionDomain('Maya hands morning coffee to Liam in the garden')).toBe('human-story');

    const builders = [
      () => createMedicalWorld({ durationSec: 4 }),
      () => createHumanStoryWorld({ durationSec: 4 }),
      () => createNatureWorld({ durationSec: 4 }),
      () => createScienceWorld({ durationSec: 4, mode: 'molecular-orbital' }),
      () => createScienceWorld({ durationSec: 4, mode: 'physics-mechanism' }),
      () => createHistoricalWorld({ durationSec: 4 }),
      () => createProductWorld({ durationSec: 4 }),
      () =>
        createUniversalProduction({
          topicOrScript: 'Maya walks through doorway into garden',
          durationSec: 4,
        }),
    ];

    for (const make of builders) {
      const { world } = await make();
      const cont = ContinuityValidator.validateWorld(world);
      const assets = AssetValidator.validateWorld(world);
      expect(cont.cameraSmooth).toBe(true);
      expect(cont.passed).toBe(true);
      expect(assets.passed).toBe(true);
      world.physics.dispose();
    }
  });
});
