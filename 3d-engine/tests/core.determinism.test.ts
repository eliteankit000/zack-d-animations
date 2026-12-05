import { describe, expect, it } from 'vitest';
import {
  AssetRegistry,
  createStyleBible,
  createSeededRng,
  DeterministicRuntime,
  fbm2D,
  IdentityManager,
  noise2D,
  TimelineEngine,
  wordToViseme,
  type VisualStylePreset,
} from '../src/index.js';

describe('Core Determinism, Identities, Assets & StyleBible', () => {
  it('produces bit-identical seeded PRNG and noise streams', () => {
    const a = createSeededRng(12345);
    const b = createSeededRng(12345);
    for (let i = 0; i < 20; i++) expect(a()).toBe(b());

    const rt1 = new DeterministicRuntime('cinema-seed');
    const rt2 = new DeterministicRuntime('cinema-seed');
    expect(rt1.rngFor('hero')()).toBe(rt2.rngFor('hero')());
    expect(noise2D(1.75, -0.4, 99)).toBe(noise2D(1.75, -0.4, 99));
    expect(fbm2D(2.3, 4.1, 4, 2.0, 0.5, 42)).toBe(fbm2D(2.3, 4.1, 4, 2.0, 0.5, 42));
  });

  it('evaluates timeline narration lip-sync monotonically', () => {
    const tl = new TimelineEngine(8, 30);
    tl.setNarration(
      [{ i: 0, text: 'Hello world', start: 0.5, end: 2.0 }],
      [
        { w: 'Hello', line: 0, s: 0.5, e: 1.1 },
        { w: 'world', line: 0, s: 1.2, e: 1.9 },
      ]
    );
    expect(tl.activeWordAt(0.75)?.w).toBe('Hello');
    expect(tl.lipSyncAt(0.75).intensity).toBeGreaterThan(0);
    expect(tl.lipSyncAt(0.1).viseme).toBe('rest');
    expect(wordToViseme('bump', 0.1).viseme).toBe('MBP');
    expect(tl.wordTime('wor', 0, 's')).toBe(1.2);
  });

  it('enforces persistent identity traits across time and prevents silent missing-asset substitution', () => {
    const ids = new IdentityManager();
    ids.register('hero_maya', 'character', 'Maya', { eyeColor: 'brown', height: 1.68 });
    expect(() =>
      ids.register('hero_maya', 'character', 'Maya Clone', { eyeColor: 'blue', height: 1.68 })
    ).not.toThrow();
    expect(ids.get('hero_maya')?.name).toBe('Maya');

    const reg = new AssetRegistry();
    reg.registerVerifiedManifest([
      {
        id: 'human_soldier',
        dir: 'models',
        category: 'character-model',
        file: 'Soldier.glb',
        relativePath: 'models/Soldier.glb',
        fileSize: 1200000,
        sha256: 'abc123',
        totalTriangles: 11376,
        hasUVs: true,
        hasNormals: true,
        materialCount: 1,
        skinCount: 1,
        jointCount: 51,
        animationNames: ['Idle', 'Walk', 'Run'],
        license: 'MIT (Three.js Examples)',
        tags: ['human', 'soldier'],
      },
    ]);
    const reuseRoute = reg.route({
      desiredId: 'human_soldier',
      category: 'character-model',
      subjectName: 'Soldier',
      styleName: 'photorealistic',
    });
    expect(reuseRoute.strategy).toBe('reuse-approved');

    const tagRoute = reg.route({
      category: 'character-model',
      subjectName: 'Realistic human Soldier hero',
      styleName: 'photorealistic',
    });
    expect(tagRoute.strategy).toBe('validated-glb');

    const missingRoute = reg.route({
      desiredId: 'nonexistent_custom_model',
      category: 'character-model',
      subjectName: 'Ancient Sphinx',
      styleName: 'photorealistic',
      allowProcedural: false,
    });
    expect(missingRoute.strategy).toBe('blocked-missing-asset');
    expect(missingRoute.limitations.length).toBeGreaterThan(0);
  });

  it('instantiates all 14 visual style presets with anti-AI-slop bloom ceiling', () => {
    const presets: VisualStylePreset[] = [
      'photorealistic',
      'hyperrealistic-cinematic',
      'documentary-realism',
      'stylized-realism',
      'pixar-stylized',
      'anime',
      'low-poly',
      'voxel',
      'clay',
      'stop-motion',
      'scientific-visualization',
      'medical-visualization',
      'futuristic-scifi',
      'historical-cinematic',
    ];
    for (const p of presets) {
      const sb = createStyleBible(p);
      expect(sb.stylePreset).toBe(p);
      expect(sb.renderingConfig.maxBloom).toBeLessThanOrEqual(0.45);
      expect(sb.allowEditorialCuts).toBe(false);
    }
  });
});
