/**
 * HumanStoryAdapter.ts
 * Domain adapter for photorealistic/cinematic character stories across connected spaces:
 * - Persistent identifiable protagonists (consistent face/clothing/silhouette)
 * - Natural weight-shifted walking through open architectural doorway into wooded courtyard
 * - Two-character object handoff (picking up ceramic mug inside room -> stepping outside -> passing to friend)
 * - Continuous unbroken tracking shot (zero cuts)
 */

import * as THREE from 'three';
import { AudioSyncEngine } from '../audio/AudioSyncEngine.js';
import { createCharacterBlueprint } from '../characters/CharacterIdentity.js';
import { clamp, lerp, smoothstep } from '../core/DeterministicRuntime.js';
import { createStyleBible } from '../core/StyleBible.js';
import { WorldEngine } from '../core/WorldEngine.js';
import { EnvironmentDesigner } from '../environments/EnvironmentDesigner.js';
import { InteractionEngine } from '../objects/InteractionEngine.js';
import { createObjectBlueprint } from '../objects/ObjectBlueprint.js';

export interface HumanStoryConfig {
  projectName?: string;
  durationSec?: number;
  fps?: number;
  withZoneTransition?: boolean;
  withHandoff?: boolean;
}

export async function createHumanStoryWorld(cfg: HumanStoryConfig = {}): Promise<{
  world: WorldEngine;
  audio: AudioSyncEngine;
}> {
  const durationSec = cfg.durationSec ?? 12;
  const withZones = cfg.withZoneTransition ?? true;
  const withHandoff = cfg.withHandoff ?? true;

  const style = createStyleBible('hyperrealistic-cinematic', {
    title: cfg.projectName ?? 'Continuous Human Story',
    aspectRatio: '16:9',
  });

  const world = new WorldEngine({
    projectName: cfg.projectName ?? 'human-story',
    durationSec,
    fps: cfg.fps ?? 30,
    masterSeed: cfg.projectName ?? 'human-story-seed',
    style,
    hdriPreset: 'daylight-outdoor',
  });

  const audio = new AudioSyncEngine();
  audio.importZackdLinesJson(
    [
      { text: 'Good morning, Maya brought warm coffee straight out into the courtyard.', start: 0.6, end: 5.5 },
      { text: 'Everything in one unbroken breath across light and shadow.', start: 6.0, end: durationSec - 0.6 },
    ],
    'maya'
  );
  audio.pushToTimeline(world.timeline);

  // Zone 1: Furnished studio/home room [-4..+4 in X, -4..+4 in Z] with central open doorway at z = +4
  const indoorZone = EnvironmentDesigner.createBlueprint({
    id: 'study_room',
    name: 'Warm Sunlit Study',
    category: 'home',
    origin: [0, 0, 0],
    sizeM: [8, 4.2, 8],
  });
  world.addEnvironmentZone(indoorZone);

  if (withZones) {
    // Zone 2: Wooded courtyard starting flush at z = +4 (origin z = 18, depth 28 => minZ = 4.0)
    const forestZone = EnvironmentDesigner.createBlueprint({
      id: 'courtyard_forest',
      name: 'Wooded Garden Courtyard',
      category: 'forest',
      origin: [0, 0, 18],
      sizeM: [28, 12, 28],
      terrainReliefM: 1.2,
      foliageCount: 22,
      rockCount: 14,
    });
    world.addEnvironmentZone(forestZone);
    world.connectEnvironmentZones({
      fromZoneId: 'study_room',
      toZoneId: 'courtyard_forest',
      portalPosition: [0, 0, 4.0],
      portalDirection: [0, 0, 1],
      kind: 'doorway',
    });
  }

  // Lighting: indoor practical desk lamp + outdoor morning sun
  world.lighting.addPracticalLight('#FFB870', 2.4, [-1.35, 1.35, -0.4], 7);
  audio.registerAmbientZone({ zoneId: 'study_room', label: 'Quiet Indoor Ambience', baseGain: 0.35 });
  audio.registerAmbientZone({ zoneId: 'courtyard_forest', label: 'Morning Forest Breeze', baseGain: 0.55 });

  // Furniture inside study room
  const desk = world.addObject(
    createObjectBlueprint({
      id: 'study_desk',
      name: 'Walnut Desk',
      category: 'everyday',
      subcategory: 'furniture',
      dimensionsM: [1.4, 0.76, 0.75],
      initialTransform: { position: [-1.15, 0, -0.5], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    })
  );
  InteractionEngine.placeOnSurface(desk, 0);

  const mug = world.addObject(
    createObjectBlueprint({
      id: 'ceramic_mug',
      name: 'Artisan Ceramic Mug',
      category: 'everyday',
      subcategory: 'container',
      dimensionsM: [0.09, 0.11, 0.09],
      initialTransform: { position: [-0.62, 0.76, -0.32], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    })
  );
  InteractionEngine.placeOnSurface(mug, 0.76);

  // Protagonist Maya (warm olive skin, crimson jacket, tailored dark denim)
  const mayaBp = createCharacterBlueprint({
    id: 'maya',
    name: 'Maya',
    description: 'Realistic young adult woman wearing a warm rust jacket',
    category: 'realistic-human',
    visualStyle: style.stylePreset,
    heightMeters: 1.68,
    voiceAssociation: { voiceId: 'af_bella', pitchHz: 205, speakingRateWps: 2.6 },
    hair: { style: 'ponytail', color: '#261812', roughness: 0.58 },
    surface: { kind: 'skin', primaryColor: '#D69E7E', secondaryColor: '#B87B5E', roughness: 0.5, subsurfaceColor: '#CE5948' },
    clothing: {
      style: 'tailored-casual',
      topColor: '#9C4234',
      bottomColor: '#243040',
      footwearColor: '#2B231E',
      accentColor: '#D8B178',
    },
    accessories: [{ id: 'maya_watch', kind: 'watch', color: '#C7A15A', attachedToBone: 'handL' }],
  });
  const maya = world.addCharacter(mayaBp);

  // Partner Liam waiting outside by the garden path
  const liamBp = createCharacterBlueprint({
    id: 'liam',
    name: 'Liam',
    description: 'Realistic adult man in slate overshirt',
    category: 'realistic-human',
    visualStyle: style.stylePreset,
    heightMeters: 1.79,
    clothing: {
      style: 'tailored-casual',
      topColor: '#3B5668',
      bottomColor: '#2D2B28',
      footwearColor: '#241F1C',
      accentColor: '#9CA6AD',
    },
    hair: { style: 'short-swept', color: '#453123', roughness: 0.64 },
  });
  const liam = withHandoff ? world.addCharacter(liamBp) : undefined;

  const mayaStart: [number, number, number] = [-0.28, 0, -0.75];
  const mayaDoorEnd: [number, number, number] = withZones ? [-0.15, 0, 6.2] : [0.25, 0, 1.6];
  const walkStart = 2.0;
  const walkEnd = durationSec * 0.68;

  world.animationDirector.bindCharacter(maya, (t, tl) => {
    const reachPickup = smoothstep(0.4, 1.5, t) * (1 - smoothstep(walkEnd + 0.2, walkEnd + 0.5, t));
    const walkActive = t >= walkStart && t <= walkEnd;

    return {
      locomotion: walkActive
        ? { type: 'walk', startPos: mayaStart, endPos: mayaDoorEnd, startTime: walkStart, endTime: walkEnd }
        : { type: 'idle' },
      position: t < walkStart ? mayaStart : t > walkEnd ? mayaDoorEnd : undefined,
      yaw: t < walkStart ? -0.35 : withHandoff && t > walkEnd ? 1.15 : undefined,
      groundY: 0,
      lookAtWorld: withHandoff && liam && t > walkEnd * 0.7 ? [0.55, 1.62, 6.45] : [0, 1.45, 8.5],
      pose: {
        ikTargetR: reachPickup > 0.1 && t < walkStart
          ? new THREE.Vector3(lerp(-0.35, -0.62, reachPickup), lerp(0.95, 0.84, reachPickup), lerp(-0.5, -0.32, reachPickup))
          : undefined,
        curlR: clamp(reachPickup, 0, 1),
      },
      expression: {
        emotions: { warm: 0.55, happy: t > walkEnd ? 0.5 : 0.2, neutral: 0.25 },
        lipSync: tl.lipSyncAt(t),
      },
    };
  });

  if (liam) {
    world.animationDirector.bindCharacter(liam, () => {
      return {
        position: [0.52, 0, withZones ? 6.5 : 2.1],
        yaw: -2.05,
        groundY: 0,
        locomotion: { type: 'idle' },
        lookAtWorld: [maya.group.position.x, 1.54, maya.group.position.z],
        expression: { emotions: { warm: 0.6, happy: 0.4 } },
      };
    });
  }

  world.animationDirector.addCustomEvaluator((t) => {
    const pickupBlend = smoothstep(1.3, 1.9, t);
    if (pickupBlend < 0.02) {
      InteractionEngine.placeOnSurface(mug, 0.76);
      return;
    }
    if (withHandoff && liam && t >= walkEnd + 0.4) {
      InteractionEngine.evaluateHandoff({
        giver: maya,
        receiver: liam,
        object: mug,
        timeSec: t,
        startTime: walkEnd + 0.4,
        handoffTime: walkEnd + 1.5,
        endTime: durationSec - 0.8,
        restWorldPos: [-0.62, 0.82, -0.32],
      });
    } else {
      InteractionEngine.holdInHand(maya, mug, 'R', pickupBlend);
    }
  });

  // Unbroken continuous spline camera: keeps both characters well-framed inside rule-of-thirds and glides clear through doorway
  if (withZones) {
    world.cameraDirector.setPath([
      { time: 0, position: [1.25, 1.48, 0.65], lookAt: [-0.45, 1.25, -0.55], focalLengthMm: 38 },
      { time: durationSec * 0.35, position: [0.85, 1.54, 2.6], lookAt: [-0.22, 1.28, 1.4], focalLengthMm: 35 },
      { time: durationSec * 0.65, position: [1.15, 1.56, 7.2], lookAt: [0.18, 1.3, 6.28], focalLengthMm: 36 },
      { time: durationSec, position: [1.85, 1.56, 9.1], lookAt: [0.18, 1.28, 6.35], focalLengthMm: 42 },
    ]);
  } else {
    world.cameraDirector.setPath([
      { time: 0, position: [1.28, 1.48, 1.25], lookAt: [-0.38, 1.25, -0.5], focalLengthMm: 38 },
      { time: durationSec * 0.5, position: [1.15, 1.52, 2.35], lookAt: [-0.08, 1.24, 0.45], focalLengthMm: 40 },
      { time: durationSec, position: [0.75, 1.48, 2.95], lookAt: [0.18, 1.24, 1.4], focalLengthMm: 42 },
    ]);
  }
  world.cameraDirector.focus.addKeyframe({ time: 0, subjectId: 'maya', aperture: 0.00018 });

  await world.physics.bakeSimulation(durationSec);
  return { world, audio };
}
