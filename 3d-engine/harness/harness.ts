import {
  AssetValidator,
  ContinuityValidator,
  createCharacterBlueprint,
  createGLBAnatomyProduction,
  createGLBHumanProduction,
  createGLBInteriorProduction,
  createGLBMechanicalProduction,
  createGLBNatureProduction,
  createHeroAssetTurnaround,
  createHistoricalWorld,
  createHumanStoryWorld,
  createMedicalWorld,
  createMysteriousLetterThrillerProduction,
  createNatureWorld,
  createProductWorld,
  createScienceWorld,
  createScriptDrivenCinematicProduction,
  createStyleBible,
  createUniversalProduction,
  type CinematicTestScenarioId,
  planTiledRender,
  probeWebGLHardware,
  RenderDirector,
  TiledRenderer,
  WorldEngine,
  type HardwareCapabilityProfile,
  type QualityTier,
  type TilePlan,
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
        assetBaseUrl?: string;
        dracoDecoderPath?: string;
        assetRelPath?: string;
        assetId?: string;
        targetHeightM?: number;
        rotateYRad?: number;
        isCharacter?: boolean;
        scriptText?: string;
      }) => Promise<{ width: number; height: number; durationSec: number; fps: number; continuityPassed: boolean; clampReason?: string }>;
      getAudioCues: () => Array<{ t: number; type: string; dur?: number; gain?: number; pan?: number }>;
      evaluateAndCapturePng: (frame: number) => {
        pngDataUrl: string;
        focusDistanceM: number;
        camPos: [number, number, number];
      };
      evaluateAndCaptureJpeg: (frame: number, quality?: number) => {
        dataUrl: string;
        focusDistanceM: number;
        camPos: [number, number, number];
      };
      getHardwarePlan: (targetWidth: number, targetHeight: number) => {
        hardware: HardwareCapabilityProfile;
        plan: TilePlan;
      };
      beginTiledFrame: (frame: number, fullWidth: number, fullHeight: number, cols: number, rows: number) => { tileWidth: number; tileHeight: number };
      renderNextTilePng: (col: number, row: number) => {
        pngDataUrl: string;
        offsetX: number;
        offsetY: number;
        copyW: number;
        copyH: number;
      };
      endTiledFrame: () => void;
      getStrictAssetAudit: () => {
        passed: boolean;
        meshCount: number;
        meshesWithoutUvs: number;
        meshesWithoutMaterials: number;
        primitivePlaceholdersDetected: number;
        registryAssets: number;
        defects: Array<{ category: string; severity: string; message: string }>;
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
let activeTileSession: {
  tileWidth: number;
  tileHeight: number;
  renderTile: (col: number, row: number) => { offsetX: number; offsetY: number; copyW: number; copyH: number };
  dispose: () => void;
} | null = null;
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
    this.dispose();

    const dur = opts.durationSec ?? 6;
    const fps = opts.fps ?? 30;
    const tier: QualityTier = opts.tier ?? 'STANDARD';
    const assetBaseUrl = opts.assetBaseUrl ?? '/assets/shared';
    const dracoDecoderPath = opts.dracoDecoderPath ?? '/draco/';

    let built;
    switch (opts.scenario) {
      case 'glb-human':
        built = await createGLBHumanProduction({ durationSec: dur, fps, assetBaseUrl, dracoDecoderPath });
        break;
      case 'glb-anatomy':
        built = await createGLBAnatomyProduction({ durationSec: dur, fps, assetBaseUrl, dracoDecoderPath });
        break;
      case 'glb-mechanical':
        built = await createGLBMechanicalProduction({ durationSec: dur, fps, assetBaseUrl, dracoDecoderPath });
        break;
      case 'glb-nature':
        built = await createGLBNatureProduction({ durationSec: dur, fps, assetBaseUrl, dracoDecoderPath });
        break;
      case 'glb-interior':
        built = await createGLBInteriorProduction({ durationSec: dur, fps, assetBaseUrl, dracoDecoderPath });
        break;
      case 'thriller-mysterious-letter':
        built = await createMysteriousLetterThrillerProduction({ durationSec: dur, fps, assetBaseUrl, dracoDecoderPath });
        break;
      case 'testA_restaurant':
      case 'testB_police_arrest':
      case 'testC_emotional_conversation':
      case 'testD_vehicle_interaction':
      case 'testE_rainy_night_street': {
        const defaultScripts: Record<CinematicTestScenarioId, string> = {
          testA_restaurant: 'A man is eating food in a restaurant.',
          testB_police_arrest: 'A Polish police officer catches a man.',
          testC_emotional_conversation: 'A frightened man tells another person what happened.',
          testD_vehicle_interaction: 'A man enters a car and drives away.',
          testE_rainy_night_street: 'A man walks alone through a rainy city street at night.',
        };
        const sid = opts.scenario as CinematicTestScenarioId;
        built = await createScriptDrivenCinematicProduction({
          projectName: sid,
          scenarioId: sid,
          scriptText: opts.scriptText ?? defaultScripts[sid],
          durationSec: opts.durationSec,
          fps,
          assetBaseUrl,
        });
        break;
      }
      case 'asset-turnaround':
        built = await createHeroAssetTurnaround({
          relPath: opts.assetRelPath ?? 'anatomy/heart.glb',
          assetId: opts.assetId ?? 'hero_asset',
          targetHeightM: opts.targetHeightM,
          rotateYRad: opts.rotateYRad,
          isCharacter: opts.isCharacter,
          assetBaseUrl,
          dracoDecoderPath,
        });
        break;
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
    // Upgrade environment light map to full 2K OpenEXR/RGBE HDRI when hdriUrl is configured
    await director.world.initGraphicsAsync(director.manager!.renderer);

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
      authorizedCutTimes: (built as { authorizedCutTimes?: number[] }).authorizedCutTimes ?? [],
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

  evaluateAndCaptureJpeg(frame: number, quality = 0.96) {
    if (!activeDirector || !activeDirector.manager) throw new Error('No active scenario booted');
    const res = activeDirector.evaluateAndRenderFrame(frame);
    activeDirector.manager.renderer.getContext().finish();
    return {
      dataUrl: canvas.toDataURL('image/jpeg', quality),
      focusDistanceM: res.focusDistanceM,
      camPos: res.cameraPosition,
    };
  },

  getHardwarePlan(targetWidth: number, targetHeight: number) {
    if (!activeDirector || !activeDirector.manager) throw new Error('No active scenario booted');
    const hardware = probeWebGLHardware(activeDirector.manager.renderer);
    const plan = planTiledRender(targetWidth, targetHeight, hardware);
    return { hardware, plan };
  },

  beginTiledFrame(frame: number, fullWidth: number, fullHeight: number, cols: number, rows: number) {
    if (!activeDirector || !activeDirector.manager) throw new Error('No active scenario booted');
    if (activeTileSession) {
      activeTileSession.dispose();
      activeTileSession = null;
    }
    const tiled = new TiledRenderer(activeDirector.manager.renderer, activeDirector.manager.profile.tier);
    activeTileSession = tiled.openTileSession(activeDirector.world, frame, fullWidth, fullHeight, cols, rows);
    return { tileWidth: activeTileSession.tileWidth, tileHeight: activeTileSession.tileHeight };
  },

  renderNextTilePng(col: number, row: number) {
    if (!activeTileSession) throw new Error('No tiled session active');
    const info = activeTileSession.renderTile(col, row);
    return {
      pngDataUrl: canvas.toDataURL('image/png'),
      ...info,
    };
  },

  endTiledFrame() {
    if (activeTileSession) {
      activeTileSession.dispose();
      activeTileSession = null;
    }
    if (activeDirector && activeDirector.manager) {
      activeDirector.manager.renderer.setSize(activeDirector.manager.width, activeDirector.manager.height, false);
    }
  },

  getStrictAssetAudit() {
    if (!activeDirector) throw new Error('No active scenario booted');
    const res = AssetValidator.validateWorld(activeDirector.world);
    return {
      passed: res.passed,
      meshCount: res.meshCount,
      meshesWithoutUvs: res.meshesWithoutUvs,
      meshesWithoutMaterials: res.meshesWithoutMaterials,
      primitivePlaceholdersDetected: res.primitivePlaceholdersDetected,
      registryAssets: res.registryAssets,
      defects: res.defects.map((d) => ({
        id: d.id ?? 'asset-defect',
        frame: d.frame ?? 0,
        timestampSec: d.timestampSec ?? 0,
        screenshotPath: d.screenshotPath,
        category: d.category,
        severity: d.severity,
        message: d.message,
        probableCause: d.probableCause ?? d.message ?? 'Asset validation defect',
        suggestedRepair: d.suggestedRepair ?? 'Verify mesh UV attributes and PBR materials',
        repairStatus: d.repairStatus ?? 'detected',
      })),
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

  getAudioCues() {
    if (!activeDirector) return [];
    return activeDirector.world.timeline.audioCues;
  },

  dispose() {
    activeTileSession?.dispose();
    activeTileSession = null;
    activeDirector?.dispose();
    activeDirector?.world.physics.dispose();
    activeDirector?.world.dispose();
    activeDirector = null;
  },
};
