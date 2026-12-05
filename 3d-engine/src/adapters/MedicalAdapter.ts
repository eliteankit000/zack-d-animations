/**
 * MedicalAdapter.ts
 * Domain adapter for anatomical/physiological/medical storytelling inside WorldEngine:
 * Continuous scale dive from realistic hero character -> X-ray glass anatomy -> beating/digesting organ -> capillary/synapse macro pathway.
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

export interface MedicalProductionConfig {
  projectName?: string;
  durationSec?: number;
  fps?: number;
  topic?: string;
  organKind?: 'heart' | 'stomach' | 'brain';
  aspectRatio?: '16:9' | '9:16';
  voiceWords?: Array<{ word: string; startSec: number; endSec: number }>;
}

export async function createMedicalWorld(cfg: MedicalProductionConfig = {}): Promise<{
  world: WorldEngine;
  audio: AudioSyncEngine;
}> {
  const durationSec = cfg.durationSec ?? 12;
  const organKind = cfg.organKind ?? 'heart';
  const style = createStyleBible('medical-visualization', {
    title: cfg.projectName ?? 'Medical Physiological Exploration',
    aspectRatio: cfg.aspectRatio ?? '16:9',
  });

  const world = new WorldEngine({
    projectName: cfg.projectName ?? 'medical-world',
    durationSec,
    fps: cfg.fps ?? 30,
    masterSeed: cfg.projectName ?? 'medical-seed',
    style,
    hdriPreset: 'studio-softbox',
  });

  const audio = new AudioSyncEngine();
  if (cfg.voiceWords && cfg.voiceWords.length > 0) {
    world.timeline.setNarration(
      [{ i: 0, text: cfg.voiceWords.map((w) => w.word).join(' '), start: cfg.voiceWords[0].startSec, end: cfg.voiceWords[cfg.voiceWords.length - 1].endSec }],
      cfg.voiceWords.map((w) => ({ w: w.word, line: 0, s: w.startSec, e: w.endSec }))
    );
  } else {
    audio.importZackdLinesJson(
      [
        {
          text: 'Every swallow sends nutrients racing deep into the living micro-environment inside.',
          start: 0.4,
          end: durationSec - 0.5,
        },
      ],
      'hero_subject'
    );
    audio.pushToTimeline(world.timeline);
  }

  // Zone 1: Clean clinical study room (y=0, z=0) seamlessly transitioning into macro vascular corridor (+z = 12)
  const clinicZone = EnvironmentDesigner.createBlueprint({
    id: 'clinic_zone',
    name: 'Clinical Examination Studio',
    category: 'hospital',
    origin: [0, 0, 0],
    sizeM: [8, 4.2, 8],
  });
  const macroZone = EnvironmentDesigner.createBlueprint({
    id: 'vascular_macro_zone',
    name: 'Internal Anatomical Pathway',
    category: 'medical-macro',
    origin: [0, 1.15, 0.08],
    sizeM: [1.2, 1.2, 1.2],
  });
  world.addEnvironmentZone(clinicZone);
  world.addEnvironmentZone(macroZone);
  world.connectEnvironmentZones({
    fromZoneId: 'clinic_zone',
    toZoneId: 'vascular_macro_zone',
    portalPosition: [0, 1.2, 0.08],
    portalDirection: [0, 0, -1],
    kind: 'scale-dive',
  });

  // Hero character transitioning smoothly into X-ray mode as camera zooms inward
  const heroBp = createCharacterBlueprint({
    id: 'hero_subject',
    name: 'Subject Alex',
    description: 'Realistic adult human medical volunteer',
    category: 'realistic-human',
    visualStyle: style.stylePreset,
    heightMeters: 1.76,
    voiceAssociation: { voiceId: 'am_adam', pitchHz: 118, speakingRateWps: 2.8 },
    clothing: {
      style: 'minimal-clinical',
      topColor: '#365878',
      bottomColor: '#252F3D',
      footwearColor: '#20242A',
      accentColor: '#6AA7D9',
    },
  });
  const hero = world.addCharacter(heroBp);

  // Desk & glass vessel on hero's RIGHT (-X) side
  const table = world.addObject(
    createObjectBlueprint({
      id: 'exam_table',
      name: 'Clinical Side Table',
      category: 'everyday',
      subcategory: 'furniture',
      dimensionsM: [0.85, 0.75, 0.6],
      initialTransform: { position: [-0.62, 0, 0.22], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    })
  );
  InteractionEngine.placeOnSurface(table, 0);

  const cup = world.addObject(
    createObjectBlueprint({
      id: 'specimen_cup',
      name: 'Glass Vessel',
      category: 'everyday',
      subcategory: 'container',
      dimensionsM: [0.09, 0.14, 0.09],
      materialAssignments: { body: 'glass' },
      initialTransform: { position: [-0.36, 0.75, 0.2], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    })
  );
  InteractionEngine.placeOnSurface(cup, 0.75);

  // Internal anatomical organ & molecular tracer particles inside the chest/head cavity
  const organ = world.addObject(
    createObjectBlueprint({
      id: `organ_${organKind}`,
      name: `Human ${organKind}`,
      category: 'scientific',
      subcategory: 'organ',
      dimensionsM: [0.22, 0.24, 0.18],
      initialTransform: { position: [0, 1.24, 0.03], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    })
  );

  const molecule = world.addObject(
    createObjectBlueprint({
      id: 'bio_molecule',
      name: 'Tracer Molecule',
      category: 'scientific',
      subcategory: 'molecule',
      dimensionsM: [0.18, 0.18, 0.18],
      initialTransform: { position: [0.02, 1.26, 0.04], rotationEuler: [0, 0, 0], scale: [0.42, 0.42, 0.42] },
    })
  );

  world.animationDirector.bindCharacter(hero, (t, tl) => {
    const sip = smoothstep(0.5, 1.5, t) * (1 - smoothstep(2.0, 2.8, t));
    const xrayPhase = smoothstep(1.8, 3.0, t);
    return {
      position: [0, 0, 0],
      yaw: 0,
      xray: xrayPhase > 0.35,
      locomotion: { type: 'idle' },
      lookAtWorld: [lerp(-0.25, 0, sip), lerp(1.5, 1.48, t / durationSec), 1.8],
      pose: {
        ikTargetR: sip > 0.06
          ? new THREE.Vector3(lerp(-0.34, -0.04, sip), lerp(0.86, 1.48, sip), lerp(0.22, 0.16, sip))
          : undefined,
        curlR: 0.72 * sip,
        headRotation: [-0.06 * sip, 0, 0],
      },
      expression: {
        emotions: { focused: 0.7, calm: 0.3 },
        lipSync: tl.lipSyncAt(t),
      },
    };
  });

  world.animationDirector.bindObjectAnimation(organ, (t) => {
    const xrayVis = smoothstep(1.6, 2.6, t);
    organ.group.visible = xrayVis > 0.05;
    return { beatHz: 1.22 };
  });

  world.animationDirector.bindObjectAnimation(molecule, (t) => {
    const vis = smoothstep(2.8, 4.0, t);
    molecule.group.visible = vis > 0.05;
    const travel = smoothstep(3.0, durationSec - 0.8, t);
    molecule.group.position.set(
      lerp(-0.02, 0.0, travel),
      lerp(1.18, organKind === 'brain' ? 1.58 : 1.26, travel),
      lerp(0.06, 0.02, travel)
    );
    return { spinSpeed: 1.4 };
  });

  world.animationDirector.addCustomEvaluator((t) => {
    const sip = smoothstep(0.5, 1.5, t) * (1 - smoothstep(2.0, 2.8, t));
    if (sip > 0.06) {
      InteractionEngine.holdInHand(
        hero,
        cup,
        'R',
        clamp(sip * 1.4, 0, 1),
        new THREE.Vector3(...cup.blueprint.initialTransform.position)
      );
    } else {
      InteractionEngine.placeOnSurface(cup, 0.75);
    }
  });

  // Continuous camera curve: exterior clinical wide -> close chest X-ray reveal -> macro internal organ orbital inspection
  const targetY = organKind === 'brain' ? 1.56 : 1.26;
  world.cameraDirector.setPath([
    { time: 0, position: [1.15, 1.54, 2.55], lookAt: [-0.05, 1.34, 0.05], focalLengthMm: 36 },
    { time: durationSec * 0.35, position: [0.35, 1.42, 1.15], lookAt: [0, targetY, 0.04], focalLengthMm: 46 },
    { time: durationSec * 0.65, position: [0.18, targetY + 0.06, 0.62], lookAt: [0, targetY, 0.03], focalLengthMm: 58 },
    { time: durationSec, position: [-0.24, targetY + 0.08, 0.56], lookAt: [0, targetY, 0.03], focalLengthMm: 62 },
  ]);

  world.cameraDirector.focus.addKeyframe({ time: 0, subjectId: 'hero_subject', aperture: 0.00018 });
  world.cameraDirector.focus.addKeyframe({ time: durationSec * 0.52, subjectId: `organ_${organKind}`, aperture: 0.00024 });

  await world.physics.bakeSimulation(durationSec);
  return { world, audio };
}
