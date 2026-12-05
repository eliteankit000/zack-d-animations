import {
  ContinuityValidator,
  createCharacterBlueprint,
  createHistoricalWorld,
  createHumanStoryWorld,
  createMedicalWorld,
  createNatureWorld,
  createProductWorld,
  createScienceWorld,
  createStyleBible,
  createUniversalProduction,
  RenderDirector,
  WorldEngine,
  type QualityTier,
  type WorldEngine as WorldEngineType,
} from '../src/browser.js';
import { EnvironmentDesigner } from '../src/environments/EnvironmentDesigner.js';

declare global {
  interface Window {
    U3D: {
      ready: boolean;
      bootScenario: (opts: {
        scenario: string;
        tier?: QualityTier;
        durationSec?: number;
        fps?: number;
        injectDefect?: boolean;
      }) => Promise<{ width: number; height: number; durationSec: number; fps: number; continuityPassed: boolean; clampReason?: string }>;
      evaluateAndCapturePng: (frame: number) => {
        pngDataUrl: string;
        focusDistanceM: number;
        camPos: [number, number, number];
      };
      getWorldDiagnostics: () => {
        characterCount: number;
        objectCount: number;
        zoneCount: number;
        rendererInfo: string;
      };
      dispose: () => void;
    };
  }
}

let activeDirector: RenderDirector | null = null;
const canvas = document.getElementById('gl-canvas') as HTMLCanvasElement;

async function createVoxelStylizedWorld(durationSec = 6, fps = 30): Promise<WorldEngineType> {
  const style = createStyleBible('voxel', { title: 'Voxel Adventure Showcase', aspectRatio: '16:9' });
  const world = new WorldEngine({
    projectName: 'voxel-style-demo',
    durationSec,
    fps,
    masterSeed: 'voxel-world-seed',
    style,
    hdriPreset: 'daylight-outdoor',
  });
  const env = EnvironmentDesigner.createBlueprint({
    id: 'voxel_meadow',
    name: 'Voxel Meadow Outpost',
    category: 'forest',
    origin: [0, 0, 0],
    sizeM: [24, 10, 24],
    terrainReliefM: 0.9,
    foliageCount: 14,
    rockCount: 10,
  });
  world.addEnvironmentZone(env);

  const explorer = world.addCharacter(
    createCharacterBlueprint({
      id: 'voxel_hero',
      name: 'Blocky Explorer',
      category: 'voxel',
      visualStyle: 'voxel',
      heightMeters: 1.72,
      clothing: {
        style: 'explorer',
        topColor: '#2E7D8C',
        bottomColor: '#3A3F4B',
        footwearColor: '#4E3224',
        accentColor: '#E8A84A',
      },
    })
  );

  world.animationDirector.bindCharacter(explorer, () => ({
    locomotion: { type: 'walk', startPos: [-1.1, 0, 1.4], endPos: [0.4, 0, -0.4], startTime: 0.3, endTime: durationSec - 0.5 },
    groundY: 0,
    lookAtWorld: [0.6, 1.4, 1.6],
  }));

  world.cameraDirector.setPath([
    { time: 0, position: [1.65, 1.52, 3.2], lookAt: [-0.2, 1.15, 0.5], focalLengthMm: 38 },
    { time: durationSec, position: [2.25, 1.65, 1.35], lookAt: [0.25, 1.12, -0.2], focalLengthMm: 42 },
  ]);

  await world.physics.bakeSimulation(durationSec);
  return world;
}

window.U3D = {
  ready: true,

  async bootScenario(opts) {
    if (activeDirector) {
      activeDirector.dispose();
      activeDirector.world.physics.dispose();
      activeDirector = null;
    }

    const dur = opts.durationSec ?? 6;
    const fps = opts.fps ?? 30;
    const tier: QualityTier = opts.tier ?? 'STANDARD';

    let built;
    switch (opts.scenario) {
      case 'human-consistent':
        built = await createHumanStoryWorld({ projectName: 'test1-human', durationSec: dur, fps, withZoneTransition: false, withHandoff: false });
        break;
      case 'human-journey-handoff':
        built = await createHumanStoryWorld({ projectName: 'test5-6-journey', durationSec: dur, fps, withZoneTransition: true, withHandoff: true });
        break;
      case 'mechanical-product':
        built = await createProductWorld({ projectName: 'test2-product', durationSec: dur, fps });
        break;
      case 'nature-wildlife':
        built = await createNatureWorld({ projectName: 'test3-nature', durationSec: dur, fps });
        break;
      case 'science-molecular':
        built = await createScienceWorld({ projectName: 'test4-molecular', durationSec: dur, fps, mode: 'molecular-orbital' });
        break;
      case 'science-physics':
        built = await createScienceWorld({ projectName: 'test4-physics', durationSec: dur, fps, mode: 'physics-mechanism' });
        break;
      case 'medical-xray':
        built = await createMedicalWorld({ projectName: 'test10-medical', durationSec: dur, fps, organKind: 'heart', aspectRatio: '16:9' });
        break;
      case 'historical-courtyard':
        built = await createHistoricalWorld({ projectName: 'test10-historical', durationSec: dur, fps });
        break;
      case 'voxel-stylized': {
        const vw = await createVoxelStylizedWorld(dur, fps);
        built = { world: vw, audio: new (await import('../src/browser.js')).AudioSyncEngine() };
        break;
      }
      case 'defect-injected': {
        built = await createProductWorld({ projectName: 'test9-defect', durationSec: dur, fps });
        // Deliberately inject unlit blackout lighting failure for QA detector verification
        built.world.style.renderingConfig.exposure = 0.01;
        built.world.style.lightingDirection.fillRatio = 0;
        break;
      }
      default:
        built = await createUniversalProduction({ topicOrScript: opts.scenario, durationSec: dur, fps });
        break;
    }

    const director = new RenderDirector(built.world, built.audio, {
      canvas,
      tier,
      fps: fps === 60 ? 60 : 30,
      preserveDrawingBuffer: true,
      usePostProcessing: true,
    });

    if (opts.injectDefect || opts.scenario === 'defect-injected') {
      director.world.lighting.keyLight.visible = false;
      director.world.lighting.fillLight.visible = false;
      director.world.lighting.rimLight.visible = false;
      director.world.lighting.hemiLight.visible = false;
      director.world.lighting.practicalLights.forEach((p) => {
        p.visible = false;
      });
      director.world.scene.environmentIntensity = 0;
      director.world.scene.fog = null;
      director.world.atmosphere.group.visible = false;
      director.world.style.renderingConfig.exposure = 0.01;
      director.manager!.renderer.toneMappingExposure = 0.01;
    }

    const cont = ContinuityValidator.validateWorld(director.world);
    activeDirector = director;

    return {
      width: director.manager!.width,
      height: director.manager!.height,
      durationSec: director.world.timeline.duration,
      fps: director.world.timeline.fps,
      continuityPassed: cont.passed,
      clampReason: director.manager!.clampReason,
    };
  },

  evaluateAndCapturePng(frame: number) {
    if (!activeDirector || !activeDirector.manager) throw new Error('No active scenario booted');
    const res = activeDirector.evaluateAndRenderFrame(frame);
    // Flush gl finish before canvas readback
    activeDirector.manager.renderer.getContext().finish();
    return {
      pngDataUrl: canvas.toDataURL('image/png'),
      focusDistanceM: res.focusDistanceM,
      camPos: res.cameraPosition,
    };
  },

  getWorldDiagnostics() {
    if (!activeDirector || !activeDirector.manager) throw new Error('No active scenario booted');
    const gl = activeDirector.manager.renderer.getContext();
    return {
      characterCount: activeDirector.world.characters.size,
      objectCount: activeDirector.world.objects.size,
      zoneCount: activeDirector.world.environmentRegistry.listZones().length,
      rendererInfo: String(gl.getParameter(gl.RENDERER)),
    };
  },

  dispose() {
    activeDirector?.dispose();
    activeDirector?.world.physics.dispose();
    activeDirector = null;
  },
};
