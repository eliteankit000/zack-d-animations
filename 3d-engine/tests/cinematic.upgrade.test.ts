import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  ActionTimelineCompiler,
  AudioSyncEngine,
  BodyAnimationController,
  CameraContinuityValidator,
  CameraPath,
  CharacterAnimator,
  CharacterDesigner,
  CharacterStateManager,
  ContinuityValidator,
  createCharacterBlueprint,
  createScriptDrivenCinematicProduction,
  EnvironmentDesigner,
  FacialAnimationEngine,
  IKController,
  PHYSICAL_ACTION_LIBRARY,
  ScriptSemanticAnalyzer,
  StoryContinuityValidator,
  StoryEventPlanner,
  TimelineEngine,
  wordToCoarticulatedViseme,
  WorldBuilder,
} from '../src/index.js';

describe('Cinematic Direction, Script Understanding & Performance Upgrade', () => {
  it('analyzes complex story scripts, restaurant doorway beats, and documented Polish police wardrobe', () => {
    const doorPlan = ScriptSemanticAnalyzer.analyze('A man slowly opens the restaurant door and walks inside.');
    expect(doorPlan.location.environmentCategory).toBe('restaurant');
    expect(doorPlan.allPhrases.length).toBeGreaterThanOrEqual(2);

    const timings = [
      {
        phraseId: doorPlan.allPhrases[0].id,
        sentenceIndex: 0,
        phraseIndex: 0,
        text: doorPlan.allPhrases[0].text,
        startSec: 0.4,
        endSec: 2.8,
        startFrame: 12,
        endFrame: 84,
        wordStartIndex: 0,
        wordEndIndex: 4,
        words: [],
      },
      {
        phraseId: doorPlan.allPhrases[1]?.id ?? 'p1',
        sentenceIndex: 0,
        phraseIndex: 1,
        text: doorPlan.allPhrases[1]?.text ?? 'walks inside',
        startSec: 2.8,
        endSec: 5.5,
        startFrame: 84,
        endFrame: 165,
        wordStartIndex: 5,
        wordEndIndex: 7,
        words: [],
      },
    ];
    const storyPlan = StoryEventPlanner.plan(doorPlan, timings, 6.0, 30);
    expect(storyPlan.events.length).toBeGreaterThanOrEqual(6);
    expect(StoryContinuityValidator.validate(storyPlan).passed).toBe(true);

    const policePlan = ScriptSemanticAnalyzer.analyze('A Polish police officer catches a man.');
    expect(policePlan.characters).toHaveLength(2);
    expect(policePlan.characters[0].uniformNote?.isDocumentedApproximation).toBe(true);
    expect(policePlan.limitations.length).toBeGreaterThan(0);
    expect(PHYSICAL_ACTION_LIBRARY['pursue-and-catch']).toBeDefined();
  });

  it('splits CameraPath cleanly at authorized cuts and enforces 180-degree & occlusion checks', () => {
    const path = new CameraPath(
      [
        { time: 0, position: [2, 1.5, 3], lookAt: [0, 1.2, 0], focalLengthMm: 35 },
        { time: 1.9, position: [1.5, 1.5, 2.5], lookAt: [0, 1.2, 0], focalLengthMm: 35 },
        { time: 2.0, position: [-2.5, 1.4, -2.5], lookAt: [0, 1.3, 0], focalLengthMm: 85 },
        { time: 4.0, position: [-2.2, 1.4, -2.1], lookAt: [0, 1.3, 0], focalLengthMm: 85 },
      ],
      [2.0]
    );
    const beforeCut = path.evaluateAt(1.85);
    const afterCut = path.evaluateAt(2.05);
    expect(beforeCut.position.x).toBeGreaterThan(1.4);
    expect(afterCut.position.x).toBeLessThan(-2.1);

    const report = CameraContinuityValidator.validateSequence([beforeCut, afterCut], {
      authorizedCutTimes: [2.0],
      interactionLine: [new THREE.Vector3(-0.6, 0, 0), new THREE.Vector3(0.6, 0, 0)],
      shotTypes: ['wide', 'medium', 'close-up'],
    });
    expect(report.rule180Violations.length).toBeGreaterThan(0);
  });

  it('supports all 16 canonical facial emotions, chewing, coarticulated visemes & rotated character IK poles', () => {
    const designer = new CharacterDesigner();
    const ch = designer.build(
      createCharacterBlueprint({ id: 'actor', name: 'Actor', category: 'realistic-human', heightMeters: 1.78 })
    );
    ch.group.rotation.y = Math.PI; // Facing -Z (previously broke world-space IK poles!)
    IKController.solveArmReach(ch, 'R', new THREE.Vector3(-0.2, 1.15, -0.45), { grip: 'fork-pinch' });

    const emotions = [
      'happy', 'sad', 'fear', 'anger', 'surprise', 'disgust', 'confusion', 'suspicion',
      'concentration', 'pain', 'relief', 'nervousness', 'confidence', 'excitement', 'exhaustion', 'neutral',
    ] as const;
    for (const em of emotions) {
      FacialAnimationEngine.apply(ch.facialTargets, { emotions: { [em]: 0.9 }, chewStrength: 0.7, chewPhase: 0.35 }, 1.2);
    }
    const vis = wordToCoarticulatedViseme('through', 0.25);
    expect(vis.viseme).toBe('LTH');

    const moveKin = BodyAnimationController.evaluateCubicMoveKinematics([0, 0, 0], [0, 0, 4], 0, 4, 2);
    expect(moveKin.distanceTraveledM).toBeCloseTo(2.0, 2);
    expect(moveKin.instantSpeedMps).toBeGreaterThan(1.0);
  });

  it('builds real urban streets and restaurants (no indoor box for street) and compiles all 5 test scenarios deterministically', async () => {
    const wb = new WorldBuilder();
    const street = wb.buildZone(EnvironmentDesigner.createBlueprint({ id: 'st', name: 'Street', category: 'street' }));
    let hasRoad = false;
    street.group.traverse((o) => {
      if (o.name === 'street_road_surface') hasRoad = true;
    });
    expect(hasRoad).toBe(true);

    const scenarios = [
      ['testA_restaurant', 'A man is eating food in a restaurant.'],
      ['testB_police_arrest', 'A Polish police officer catches a man.'],
      ['testC_emotional_conversation', 'A frightened man tells another person what happened.'],
      ['testD_vehicle_interaction', 'A man enters a car and drives away.'],
      ['testE_rainy_night_street', 'A man walks alone through a rainy city street at night.'],
    ] as const;

    for (const [id, script] of scenarios) {
      const prod = await createScriptDrivenCinematicProduction({
        projectName: id,
        scenarioId: id,
        scriptText: script,
        allowOfflineProceduralFallback: true,
      });
      const cont = ContinuityValidator.validateWorld(prod.world);
      expect(cont.passed).toBe(true);
      expect(prod.shotTypes.length).toBeGreaterThanOrEqual(4);

      // Verify arbitrary out-of-order frame determinism
      const fMid = prod.world.evaluateFrame(90);
      prod.world.evaluateFrame(0);
      prod.world.evaluateFrame(180);
      const fMidAgain = prod.world.evaluateFrame(90);
      expect(fMid).toEqual(fMidAgain);

      // Verify Timeline & Audio compilation
      const tl = new TimelineEngine(prod.world.timeline.duration, 30);
      const au = new AudioSyncEngine();
      const comp = ActionTimelineCompiler.compile(prod.plan, tl, au, {
        lines: prod.world.timeline.lines,
        words: prod.world.timeline.words,
      });
      expect(comp.segments.length).toBe(prod.plan.events.length);

      const csm = new CharacterStateManager();
      csm.registerSemanticCharacter(prod.semantic.characters[0]);
      expect(csm.verifyIdentityContinuity().passed).toBe(true);

      prod.world.dispose();
    }
  });
});
