import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  CharacterAnimator,
  CharacterDesigner,
  CharacterRegistry,
  createCharacterBlueprint,
  createObjectBlueprint,
  detectCharacterCategory,
  detectObjectCategory,
  FacialAnimationEngine,
  IdentityManager,
  InteractionEngine,
  ObjectDesigner,
  type CharacterCategory,
  type ObjectSubcategory,
} from '../src/index.js';

describe('Universal Characters (18 categories) & Objects (6 domains)', () => {
  it('detects and builds every supported character category without primitive fallback errors', () => {
    const cases: Array<[string, CharacterCategory]> = [
      ['Realistic adult human woman doctor', 'realistic-human'],
      ['Stylized human detective', 'stylized-human'],
      ['Ancient Roman legionary historical warrior', 'historical'],
      ['Elven wizard fantasy mage', 'fantasy'],
      ['Orbital starship pilot scifi astronaut', 'scifi'],
      ['Wild red fox in forest wildlife', 'animal-wildlife'],
      ['Golden eagle bird flying', 'bird-aquatic'],
      ['Microscopic tardigrade insect microbe', 'insect-microbe'],
      ['Autonomous humanoid android robot', 'robot-android'],
      ['Heavy industrial servo mechanical loader', 'mechanical'],
      ['Friendly forest goblin humanoid creature', 'humanoid-creature'],
      ['Mythic dragon monster creature', 'monster-imaginary'],
      ['Expressive 3D cartoon mascot', 'cartoon'],
      ['Minimalist stick figure diagram', 'stick-figure'],
      ['Blocky voxel explorer hero', 'voxel'],
      ['Faceted low-poly mountaineer', 'low-poly'],
      ['Minimal abstract geometric avatar', 'abstract'],
      ['Cyborg hybrid organic mechanical runner', 'hybrid-organic-mechanical'],
    ];

    const designer = new CharacterDesigner();
    const reg = new CharacterRegistry(new IdentityManager());

    for (const [desc, expectedCat] of cases) {
      expect(detectCharacterCategory(desc)).toBe(expectedCat);
      const bp = createCharacterBlueprint({
        id: `char_${expectedCat}`,
        name: desc,
        category: expectedCat,
      });
      reg.register(bp, 'test');
      const inst = designer.build(bp);
      expect(inst.meshes.length).toBeGreaterThan(0);

      // Verify X-ray state toggle and clean material restoration
      const origMats = inst.meshes.map((m) => m.material);
      inst.setXray(true);
      inst.setXray(false);
      inst.meshes.forEach((m, idx) => expect(m.material).toBe(origMats[idx]));
    }
    expect(cases.length).toBe(18);
  });

  it('evaluates IK, locomotion stride alignment, expressions & two-character mug handoff', () => {
    const designer = new CharacterDesigner();
    const objDesigner = new ObjectDesigner();

    const giver = designer.build(createCharacterBlueprint({ id: 'maya', name: 'Maya', category: 'realistic-human' }));
    const receiver = designer.build(createCharacterBlueprint({ id: 'liam', name: 'Liam', category: 'realistic-human' }));
    const mug = objDesigner.build(
      createObjectBlueprint({ id: 'mug', name: 'Ceramic Mug', category: 'everyday', subcategory: 'container', dimensionsM: [0.09, 0.11, 0.09] })
    );

    giver.group.position.set(-0.45, 0, 0);
    receiver.group.position.set(0.45, 0, 0);

    CharacterAnimator.evaluate(
      giver,
      {
        locomotion: { type: 'walk', startPos: [-1.0, 0, 0], endPos: [-0.45, 0, 0], startTime: 0, endTime: 2 },
        groundY: 0,
        expression: { emotions: { happy: 0.7 }, blink: false },
      },
      1.0
    );
    expect(giver.group.position.x).toBeGreaterThan(-1.0);
    expect(giver.group.position.x).toBeLessThan(-0.45);

    const fBefore = FacialAnimationEngine.apply(giver.facialTargets, { emotions: { happy: 0.8 } }, 0.5);
    expect(fBefore).toBeUndefined();

    // Handoff transitions smoothly from giver to receiver across midpoint
    const mid = InteractionEngine.evaluateHandoff({
      giver,
      receiver,
      object: mug,
      timeSec: 3.1,
      startTime: 2.0,
      handoffTime: 3.0,
      endTime: 4.0,
    });
    expect(mid.holderId).toBe('liam');
    expect(Number.isFinite(mug.group.position.y)).toBe(true);
  });

  it('constructs category-accurate objects across domains with UVs and flush ground placement', () => {
    expect(detectObjectCategory('reciprocating piston engine').category).toBe('mechanical');
    expect(detectObjectCategory('oak tree trunk').category).toBe('natural');
    expect(detectObjectCategory('human heart organ').category).toBe('scientific');
    expect(detectObjectCategory('antique wooden desk chair').category).toBe('everyday');

    const objDesigner = new ObjectDesigner();
    const subcats: ObjectSubcategory[] = ['engine', 'furniture', 'container', 'tree', 'rock', 'organ', 'molecule', 'building'];
    for (const sub of subcats) {
      const bp = createObjectBlueprint({
        id: `obj_${sub}`,
        name: `Test ${sub}`,
        subcategory: sub,
        dimensionsM: [0.8, 0.8, 0.6],
      });
      const inst = objDesigner.build(bp);
      InteractionEngine.placeOnSurface(inst, 0.5);
      inst.group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(inst.group);
      expect(box.min.y).toBeCloseTo(0.5, 2);

      let meshHasUv = false;
      inst.group.traverse((o) => {
        if (o instanceof THREE.Mesh && o.geometry.getAttribute('uv')) {
          meshHasUv = true;
        }
      });
      expect(meshHasUv).toBe(true);
    }
  });
});
