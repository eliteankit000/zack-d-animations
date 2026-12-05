import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  ContinuityValidator,
  InteractionEngine,
  ObjectDesigner,
  PBRMaterialEngine,
  createCharacterBlueprint,
  createObjectBlueprint,
  planTiledRender,
  probeWebGLHardware,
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
      // Fast Node-only adapter check explicitly allows blockout prototypes when binary GLBs aren't HTTP-loaded yet.
      const assets = AssetValidator.validateWorld(world, { allowPrototypeBlockouts: true });
      expect(cont.cameraSmooth).toBe(true);
      expect(cont.passed).toBe(true);
      expect(assets.passed).toBe(true);
      world.physics.dispose();
    }
  });

  it('rejects primitive human/organ placeholders in strict mode and accepts GLB assets', async () => {
    const { world: medBlockout } = await createMedicalWorld({ durationSec: 2 });
    const strictFail = AssetValidator.validateWorld(medBlockout);
    expect(strictFail.passed).toBe(false);
    expect(strictFail.primitivePlaceholdersDetected).toBeGreaterThanOrEqual(1);
    medBlockout.physics.dispose();

    const { world: cleanWorld } = await createProductWorld({ durationSec: 2 });
    const mockGlbChar = new THREE.Group();
    const charMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 1.7, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x888888 })
    );
    mockGlbChar.add(charMesh);
    cleanWorld.addCharacter(
      createCharacterBlueprint({
        id: 'hero_glb',
        name: 'Hero GLB',
        category: 'realistic-human',
        heightMeters: 1.75,
        visualStyle: 'photorealistic',
      }),
      mockGlbChar
    );
    const strictPass = AssetValidator.validateWorld(cleanWorld);
    expect(strictPass.passed).toBe(true);
    expect(strictPass.primitivePlaceholdersDetected).toBe(0);
    cleanWorld.physics.dispose();
  });

  it('plans 2x2 (4K) and 4x4 (8K) tiled renders for integrated GPUs and restores object surfaces', () => {
    const hwNode = probeWebGLHardware();
    const intel530 = { ...hwNode, rendererName: 'ANGLE (Intel, Intel(R) HD Graphics 530)', maxTextureSize: 16384, maxRenderbufferSize: 16384, isIntegratedGpu: true };
    const plan1080 = planTiledRender(1920, 1080, intel530);
    expect(plan1080.requiresTiling).toBe(false);
    expect(plan1080.cols * plan1080.rows).toBe(1);

    const plan4k = planTiledRender(3840, 2160, intel530);
    expect(plan4k.requiresTiling).toBe(true);
    expect(plan4k.cols).toBe(2);
    expect(plan4k.rows).toBe(2);

    const plan8k = planTiledRender(7680, 4320, intel530);
    expect(plan8k.requiresTiling).toBe(true);
    expect(plan8k.cols).toBe(4);
    expect(plan8k.rows).toBe(4);
    expect(plan8k.tileWidth).toBe(1920);
    expect(plan8k.tileHeight).toBe(1080);

    const mats = new PBRMaterialEngine();
    const designer = new ObjectDesigner(mats);
    const glbMug = new THREE.Group();
    glbMug.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.1, 16), new THREE.MeshStandardMaterial()));
    const mug = designer.wrapGLB(
      createObjectBlueprint({
        id: 'test_mug',
        name: 'Ceramic Mug',
        description: 'ceramic mug container',
        dimensionsM: [0.09, 0.11, 0.09],
        materialAssignments: { body: 'ceramic' },
        initialTransform: { position: [1.2, 0.8, -0.5], rotationEuler: [0, 0.5, 0], scale: [1, 1, 1] },
      }),
      glbMug
    );
    mug.group.position.set(9.9, 5.5, 3.3);
    mug.group.rotation.set(0.4, 2.1, -0.2);
    InteractionEngine.restoreToRestSurface(mug, 0.8);
    expect(mug.group.position.x).toBeCloseTo(1.2, 4);
    expect(mug.group.position.z).toBeCloseTo(-0.5, 4);
    expect(mug.group.rotation.y).toBeCloseTo(0.5, 4);
    const box = new THREE.Box3().setFromObject(mug.group);
    expect(box.min.y).toBeCloseTo(0.8, 3);
  });
});
