/**
 * MysteriousLetterThriller.ts
 * Single-take continuous 9:16 psychological crime thriller (zero cuts, zero transitions)
 * built with real skinned ReadyPlayerMe characters, RPM motion-capture clips, and CC0 Poly Haven
 * props calibrated directly to the exact Whisper narration timings.
 */

import * as THREE from 'three';
import { AudioSyncEngine } from '../audio/AudioSyncEngine.js';
import { createCharacterBlueprint } from '../characters/CharacterIdentity.js';
import { clamp, cubicInOut } from '../core/DeterministicRuntime.js';
import { GLBAssetLoader, stripClipRootMotionXZ } from '../core/GLBAssetLoader.js';
import { createStyleBible } from '../core/StyleBible.js';
import { WorldEngine } from '../core/WorldEngine.js';
import { EnvironmentDesigner } from '../environments/EnvironmentDesigner.js';
import { createBeveledBoxGeometry } from '../objects/GeometryGenerator.js';
import { createObjectBlueprint } from '../objects/ObjectBlueprint.js';
import { InteractionEngine } from '../objects/InteractionEngine.js';
import type { BuiltProduction, GLBProductionOptions } from './GLBTestProductions.js';
import { fetchManifestAndRegister } from './GLBTestProductions.js';

function getBoxBounds(obj: THREE.Object3D): THREE.Box3 {
  obj.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(obj);
}

function createPaperTexture(
  title: string,
  lines: string[],
  opts: { bg?: string; ink?: string; accent?: string; accentLine?: string; stainSeed?: number; badge?: string } = {}
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 1024;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = opts.bg ?? '#B2A48A';
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle paper fiber & aged vignette grain
  const seed = opts.stainSeed ?? 17;
  for (let i = 0; i < 420; i++) {
    const x = ((i * 293 + seed * 97) % c.width);
    const y = ((i * 419 + seed * 151) % c.height);
    const r = 8 + ((i * 31 + seed) % 36);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(90, 72, 48, 0.04)' : 'rgba(40, 32, 22, 0.035)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(55, 42, 26, 0.45)';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, c.width - 48, c.height - 48);

  if (opts.badge) {
    ctx.save();
    ctx.translate(c.width - 175, 865);
    ctx.rotate(-0.14);
    ctx.strokeStyle = opts.accent ?? '#7F1D1D';
    ctx.lineWidth = 5;
    ctx.strokeRect(-96, -28, 192, 56);
    ctx.fillStyle = opts.accent ?? '#7F1D1D';
    ctx.font = 'bold 24px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.badge, 0, 2);
    ctx.restore();
  }

  ctx.fillStyle = opts.accent ?? '#701414';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, 62, 118);

  ctx.strokeStyle = 'rgba(110, 24, 24, 0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(62, 146);
  ctx.lineTo(c.width - 62, 146);
  ctx.stroke();

  ctx.fillStyle = opts.ink ?? '#141210';
  ctx.font = 'bold 34px "Courier New", monospace';
  let y = 230;
  for (const line of lines) {
    ctx.fillText(line, 62, y);
    y += 58;
  }

  if (opts.accentLine) {
    y += 32;
    ctx.fillStyle = opts.accent ?? '#7F1D1D';
    ctx.font = 'bold 42px "Courier New", monospace';
    ctx.fillText(opts.accentLine, 62, y);
  }

  // Simulated handwritten ink scribble/signature footer
  ctx.strokeStyle = opts.ink ?? '#1B1714';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(74, 880);
  for (let i = 0; i < 18; i++) {
    const px = 74 + i * 26;
    const py = 880 + Math.sin(i * 1.9 + seed) * 18 - (i % 3) * 5;
    ctx.lineTo(px, py);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createForensicPrintTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 1024;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#92A0B0';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = '#0F2238';
  ctx.fillRect(0, 0, c.width, 130);
  ctx.fillStyle = '#7CD0FF';
  ctx.font = 'bold 34px "Courier New", monospace';
  ctx.fillText('FORENSIC LAB // DACTYLOSCOPY', 44, 58);
  ctx.fillStyle = '#D8ECFA';
  ctx.font = '24px "Courier New", monospace';
  ctx.fillText('EVIDENCE BATCH: LETTERS #01 - #24', 44, 102);

  ctx.strokeStyle = '#1E3A5F';
  ctx.lineWidth = 4;
  ctx.strokeRect(56, 175, 656, 510);
  ctx.fillStyle = '#0B1624';
  ctx.fillRect(72, 191, 624, 478);

  ctx.save();
  ctx.translate(384, 430);
  for (let r = 18; r <= 190; r += 11) {
    ctx.strokeStyle = r < 110 ? 'rgba(96, 200, 255, 0.90)' : 'rgba(65, 165, 235, 0.62)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.1; a += 0.12) {
      const gap = Math.sin(a * 3 + r * 0.15) > 0.78;
      const rx = Math.cos(a) * r * 0.78;
      const ry = Math.sin(a) * r * 1.08 + Math.sin(a * 2 + r * 0.05) * 6;
      if (a === 0 || gap) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = '#EF4444';
  ctx.lineWidth = 4;
  for (const [mx, my] of [[-48, -62], [32, -18], [-12, 74], [64, 48]]) {
    ctx.beginPath();
    ctx.arc(mx, my, 16, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = '#7F1D1D';
  ctx.fillRect(56, 725, 656, 108);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 40px "Courier New", monospace';
  ctx.fillText('MATCH CONFIRMED: 99.8%', 84, 782);
  ctx.font = '26px "Courier New", monospace';
  ctx.fillStyle = '#FECACA';
  ctx.fillText('PRINT OWNER: ARYAN MEHTA (ALL LETTERS)', 84, 816);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 26px "Courier New", monospace';
  ctx.fillText('STATUS: HANDWRITING + PRINTS IDENTICAL', 56, 895);
  ctx.fillText('CASE OFFICER: INSPECTOR R. VERMA', 56, 940);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createLaptopScreenTexture(): {
  tex: THREE.CanvasTexture;
  drawAtTime: (t: number) => void;
} {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 840;
  const ctx = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = true; // Standard upright PlaneGeometry UVs
  tex.anisotropy = 8;

  let lastBucket = -1;
  const drawAtTime = (t: number) => {
    const bucket = Math.floor(t * 4);
    if (bucket === lastBucket) return;
    lastBucket = bucket;

    ctx.fillStyle = '#070D14';
    ctx.fillRect(0, 0, c.width, c.height);

    // Subtle terminal scanline & frame
    ctx.strokeStyle = '#1E3A5F';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, c.width - 48, c.height - 48);

    ctx.fillStyle = '#112236';
    ctx.fillRect(28, 28, c.width - 56, 82);
    ctx.fillStyle = '#F59E0B';
    ctx.font = 'bold 30px "Courier New", monospace';
    ctx.fillText('SCHEDULED_CONFESSION.ENC  //  AUTO-TRIGGERED', 52, 78);

    // Main confession lines revealed crisply
    const bodyReveal = clamp((t - 45.0) / 7.5, 0, 1);
    const bodyLines = [
      '"Maine murders kiye hain.',
      'Aur apni yaadein khud mita di hain...',
      'taaki mujhe kabhi pata na chale',
      'ki agla victim kaun hai."',
    ];
    ctx.fillStyle = '#E2E8F0';
    ctx.font = 'bold 36px "Courier New", monospace';
    const maxLineChars = Math.floor(bodyReveal * 135);
    let used = 0;
    let y = 200;
    for (const line of bodyLines) {
      const sliceLen = clamp(maxLineChars - used, 0, line.length);
      if (sliceLen > 0) {
        ctx.fillText(line.slice(0, sliceLen), 56, y);
      }
      used += line.length;
      y += 66;
    }

    // Divider & final twist line highlighted from t >= 56.0s
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(56, 495);
    ctx.lineTo(c.width - 56, 495);
    ctx.stroke();

    const twistReveal = clamp((t - 56.2) / 4.2, 0, 1);
    const pulse = 0.72 + 0.28 * Math.sin(t * 7.0);
    if (twistReveal > 0.02) {
      ctx.fillStyle = `rgba(127, 29, 29, ${(0.45 * twistReveal).toFixed(2)})`;
      ctx.fillRect(48, 530, c.width - 96, 225);
      ctx.strokeStyle = `rgba(248, 113, 113, ${(pulse * twistReveal).toFixed(2)})`;
      ctx.lineWidth = 4;
      ctx.strokeRect(48, 530, c.width - 96, 225);

      ctx.fillStyle = '#FCA5A5';
      ctx.font = 'bold 28px "Courier New", monospace';
      ctx.fillText('[!] APPENDED TARGET OVERRIDE:', 74, 582);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 38px "Courier New", monospace';
      const l1 = '"Jis officer ko ye case diya gaya hai...';
      const l2 = 'woh mera agla target hai."';
      const twChars = Math.floor(twistReveal * (l1.length + l2.length));
      ctx.fillText(l1.slice(0, clamp(twChars, 0, l1.length)), 74, 650);
      if (twChars > l1.length) {
        ctx.fillStyle = '#F87171';
        ctx.fillText(l2.slice(0, twChars - l1.length), 74, 712);
      }
    }

    tex.needsUpdate = true;
  };

  drawAtTime(0);
  return { tex, drawAtTime };
}

function makePaperSlab(
  widthM: number,
  heightM: number,
  tex: THREE.CanvasTexture,
  roughness = 0.94
): THREE.Group {
  const g = new THREE.Group();
  const backGeo = createBeveledBoxGeometry(widthM, 0.0022, heightM, 0.0006);
  const backMat = new THREE.MeshStandardMaterial({
    color: '#A5967B',
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.12,
  });
  const back = new THREE.Mesh(backGeo, backMat);
  back.castShadow = true;
  back.receiveShadow = true;

  // Upright standard-UV paper top face so ink & forensic stamps never mirror or clip
  const topGeo = new THREE.PlaneGeometry(widthM - 0.003, heightM - 0.003);
  topGeo.rotateX(-Math.PI / 2);
  const topMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: tex,
    roughness,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  const top = new THREE.Mesh(topGeo, topMat);
  top.position.y = 0.0014;
  top.receiveShadow = true;
  g.add(back, top);
  return g;
}

function buildDarkEnvelopeMesh(accent = '#7F1D1D'): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    createBeveledBoxGeometry(0.16, 0.004, 0.11, 0.001),
    new THREE.MeshStandardMaterial({ color: '#9C8E78', roughness: 0.92, metalness: 0, envMapIntensity: 0.12 })
  );
  body.castShadow = body.receiveShadow = true;
  const seal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.016, 0.004, 20),
    new THREE.MeshStandardMaterial({ color: accent, roughness: 0.48, metalness: 0.05 })
  );
  seal.position.set(0, 0.003, 0.01);
  seal.castShadow = true;
  g.add(body, seal);
  return g;
}

export async function createMysteriousLetterThrillerProduction(
  opts: GLBProductionOptions = {}
): Promise<BuiltProduction> {
  const durationSec = opts.durationSec ?? 64.5;
  const fps = opts.fps ?? 30;
  const baseUrl = opts.assetBaseUrl ?? '/assets/shared';
  const loader = new GLBAssetLoader(opts.dracoDecoderPath);

  const style = createStyleBible('photorealistic', {
    title: opts.projectName ?? 'The Mysterious Letters — Continuous 9:16 Thriller',
    aspectRatio: opts.aspectRatio ?? '9:16',
  });
  style.renderingConfig.exposure = 0.88;
  style.renderingConfig.maxBloom = 0.015;
  style.renderingConfig.saturation = 0.92;
  style.renderingConfig.contrast = 1.06;
  style.renderingConfig.vignette = 0.20;
  style.lightingDirection.keyTemperatureK = 5000;
  style.lightingDirection.fillRatio = 0.48;
  style.lightingDirection.rimStrength = 0.80;
  style.lightingDirection.volumetricAtmosphere = 0;
  style.lightingDirection.naturalBounce = true;

  const world = new WorldEngine({
    projectName: opts.projectName ?? 'mysterious-letter-9x16',
    durationSec,
    fps,
    masterSeed: 'mysterious-letter-thriller-2026',
    style,
    hdriPreset: 'studio-softbox',
    hdriUrl: `${baseUrl}/hdri/unfinished_office_night_2k.hdr`,
  });

  // Register real manifest assets cleanly
  await fetchManifestAndRegister(world, baseUrl);

  // Script dialogue cues aligned to exact Whisper timings
  const audio = new AudioSyncEngine();
  audio.importZackdLinesJson(
    [
      { text: 'Agar tum ye letter padh rahe ho... toh samajh jaana, agla murder tum karne wale ho.', start: 0.0, end: 5.52 },
      { text: 'Ek aadmi ko har subah apne ghar ke bahar ek mysterious letter milta tha.', start: 6.18, end: 16.70 },
      { text: 'Police ne investigation shuru ki. Is baar us aadmi ka apna naam likha tha.', start: 16.70, end: 27.68 },
      { text: 'Police ne uska ghar search kiya. Woh kasam kha raha tha ki usne ek bhi letter nahi likha.', start: 27.68, end: 36.34 },
      { text: 'Phir forensic report aayi... saare letters par usi ke fingerprints the.', start: 36.34, end: 43.88 },
      { text: 'Police ko computer mein scheduled confession mila: Maine murders kiye hain.', start: 43.88, end: 56.40 },
      { text: 'Jis officer ko ye case diya gaya hai... woh mera agla target hai.', start: 56.40, end: 64.10 },
    ],
    'aryan_suspect'
  );
  audio.pushToTimeline(world.timeline);

  // Unified connected home foyer + dark study architecture (one interior shell, no wall cutoffs)
  const residenceZone = EnvironmentDesigner.createBlueprint({
    id: 'residence_study',
    name: 'Dark Foyer & Investigation Study',
    category: 'indoor',
    origin: [0, 0, 0.8],
    sizeM: [9.2, 3.6, 11.4],
    openPortals: [],
    includeWindow: true,
  });
  const builtRoom = world.addEnvironmentZone(residenceZone);
  builtRoom.group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = false;
      const m = o.material as THREE.MeshStandardMaterial;
      if (m && m.isMeshStandardMaterial && o.position.y > 0.05 && m.color) {
        // Darken walls toward moody thriller plasterslate while preserving oak floorboards
        if (Math.abs(o.position.x) > 3.5 || Math.abs(o.position.z - 0.8) > 4.5) {
          m.color.set('#3A414A');
          m.roughness = 0.92;
        }
      }
    }
  });

  // Interior enclosed ceiling + walnut-framed partition columns + evidence pinboard + dark rugs
  const archWallMat = world.matEngine.create({ category: 'plaster', color: '#2F363F', roughness: 0.92, seed: 'arch-plaster' });
  const trimWoodMat = world.matEngine.create({ category: 'wood', color: '#3F2B1D', roughness: 0.72, seed: 'arch-trim' });
  const ceilingSlab = new THREE.Mesh(createBeveledBoxGeometry(9.4, 0.14, 11.6, 0.005), archWallMat);
  ceilingSlab.position.set(0, 3.64, 0.8);
  builtRoom.group.add(ceilingSlab);
  world.atmosphere.group.visible = false;

  const rugMat = world.matEngine.create({ category: 'fabric', color: '#262124', roughness: 0.95, seed: 'dark-rug' });
  const foyerRug = new THREE.Mesh(createBeveledBoxGeometry(1.75, 0.008, 3.1, 0.002), rugMat);
  foyerRug.position.set(0, 0.004, 3.85);
  foyerRug.receiveShadow = true;
  const studyRug = new THREE.Mesh(createBeveledBoxGeometry(3.4, 0.008, 3.0, 0.002), rugMat);
  studyRug.position.set(0, 0.004, -1.65);
  studyRug.receiveShadow = true;
  builtRoom.group.add(foyerRug, studyRug);

  // Study rear investigation evidence corkboard with evidence textures & crimson case threads
  const boardFrame = new THREE.Mesh(createBeveledBoxGeometry(2.1, 1.15, 0.06, 0.008), trimWoodMat);
  boardFrame.position.set(0.0, 1.92, -3.72);
  const corkMat = world.matEngine.create({ category: 'plaster', color: '#5A422E', roughness: 0.94, seed: 'cork-board' });
  const corkInner = new THREE.Mesh(createBeveledBoxGeometry(1.94, 0.99, 0.04, 0.004), corkMat);
  corkInner.position.set(0.0, 1.92, -3.70);
  builtRoom.group.add(boardFrame, corkInner);
  const pinCardTex = createPaperTexture('CASE LINK', [
    'TIME: 06:00 AM',
    'PATTERN: MATCHED',
    'SUSPECT PRINT #04',
  ], { bg: '#9F9178', badge: 'LINKED', stainSeed: 55 });
  const noteCardMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', map: pinCardTex, roughness: 0.94, metalness: 0, envMapIntensity: 0.08 });
  const pinCenters: Array<[number, number]> = [];
  for (let k = 0; k < 6; k++) {
    const px = -0.68 + k * 0.27;
    const py = 1.90 + ((k % 2) * 0.16 - 0.08);
    pinCenters.push([px, py]);
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.008), noteCardMat);
    card.position.set(px, py, -3.675);
    card.rotation.z = ((k % 3) - 1) * 0.07;
    builtRoom.group.add(card);
  }
  const threadMat = new THREE.MeshStandardMaterial({ color: '#991B1B', roughness: 0.7 });
  for (let k = 0; k < pinCenters.length - 1; k++) {
    const [x1, y1] = pinCenters[k];
    const [x2, y2] = pinCenters[k + 1];
    const len = Math.hypot(x2 - x1, y2 - y1);
    const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, len, 6), threadMat);
    thread.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5 + 0.08, -3.665);
    thread.rotation.z = Math.atan2(y2 - y1, x2 - x1) + Math.PI / 2;
    builtRoom.group.add(thread);
  }

  for (const sx of [-1, 1]) {
    const colWall = new THREE.Mesh(createBeveledBoxGeometry(3.25, 3.6, 0.22, 0.005), archWallMat);
    colWall.position.set(sx * 2.98, 1.8, 2.0);
    colWall.receiveShadow = true;
    builtRoom.group.add(colWall);

    const doorPost = new THREE.Mesh(createBeveledBoxGeometry(0.14, 2.85, 0.28, 0.005), trimWoodMat);
    doorPost.position.set(sx * 1.38, 1.425, 2.0);
    doorPost.receiveShadow = true;
    builtRoom.group.add(doorPost);
  }
  const archLintel = new THREE.Mesh(createBeveledBoxGeometry(2.85, 0.75, 0.22, 0.005), archWallMat);
  archLintel.position.set(0, 3.225, 2.0);
  builtRoom.group.add(archLintel);

  // Calibrated moody thriller lighting (never blows out paper whites)
  world.lighting.keyLight.color.set('#D2E3FA');
  world.lighting.applyStyle(style);
  world.lighting.keyLight.intensity = 1.15;
  world.lighting.fillLight.intensity = 0.65;
  world.lighting.rimLight.intensity = 0.95;
  world.lighting.hemiLight.intensity = 0.52;
  world.lighting.addPracticalLight('#FFC685', 1.15, [0.0, 2.25, 4.15], 7.0); // Foyer warm pendant
  world.lighting.addPracticalLight('#FFD29C', 1.25, [-0.55, 1.60, -1.20], 6.0); // Study banker desk lamp
  world.lighting.addPracticalLight('#84BAFF', 1.25, [0.30, 2.20, -2.55], 7.5); // Cool fill on suspect & officer faces

  // Load ALL real GLB characters, motion-capture clips, furniture, and thriller props in parallel
  const [
    aryanGlb,
    officerGlb,
    clipIdle1,
    clipIdle2,
    clipWalk,
    clipTalk1,
    clipExpr2,
    clipExpr11,
    studyDeskGlb,
    foyerConsoleGlb,
    bookshelfGlb,
    cabinetGlb,
    armchairGlb,
    booksGlb,
    deskLampGlb,
    hangingLamp1Glb,
    hangingLamp2Glb,
    frameGlb,
    laptopGlb,
    clipboardGlb,
    magnifierGlb,
    flashlightGlb,
    notepadsGlb,
    binderGlb,
    spectaclesGlb,
  ] = await Promise.all([
    loader.load(`${baseUrl}/models/rpm_char_4.glb`, { assetId: 'char-rpm-civilian', groundToZero: true }),
    loader.load(`${baseUrl}/models/rpm_char_2.glb`, { assetId: 'char-rpm-officer', groundToZero: true }),
    loader.load(`${baseUrl}/models/animations/M_Standing_Idle_001.glb`),
    loader.load(`${baseUrl}/models/animations/M_Standing_Idle_002.glb`),
    loader.load(`${baseUrl}/models/animations/M_Walk_001.glb`),
    loader.load(`${baseUrl}/models/animations/M_Talking_001.glb`),
    loader.load(`${baseUrl}/models/animations/M_Expr_002.glb`),
    loader.load(`${baseUrl}/models/animations/M_Expr_011.glb`),
    loader.load(`${baseUrl}/interior/WoodenTable_01.glb`, { targetHeightM: 0.78, groundToZero: true, centerXZ: true, assetId: 'ph-wooden-table' }),
    loader.load(`${baseUrl}/interior/WoodenTable_01.glb`, { targetHeightM: 0.76, groundToZero: true, centerXZ: true, assetId: 'foyer-console' }),
    loader.load(`${baseUrl}/interior/wooden_bookshelf_worn.glb`, { targetHeightM: 2.05, groundToZero: true, centerXZ: true, assetId: 'ph-bookshelf' }),
    loader.load(`${baseUrl}/thriller/vintage_cabinet_01.glb`, { targetHeightM: 1.95, groundToZero: true, centerXZ: true, assetId: 'prop-vintage-cabinet' }),
    loader.load(`${baseUrl}/thriller/ArmChair_01.glb`, { targetHeightM: 0.96, groundToZero: true, centerXZ: true, assetId: 'prop-armchair-01' }),
    loader.load(`${baseUrl}/interior/book_encyclopedia_set_01.glb`, { targetMaxDimM: 0.42, groundToZero: true, centerXZ: true, assetId: 'ph-books' }),
    loader.load(`${baseUrl}/interior/desk_lamp_arm_01.glb`, { targetHeightM: 0.46, groundToZero: true, centerXZ: true, assetId: 'ph-desk-lamp' }),
    loader.load(`${baseUrl}/thriller/hanging_industrial_lamp.glb`, { targetHeightM: 0.55, groundToZero: false, centerXZ: true, assetId: 'prop-hanging-lamp' }),
    loader.load(`${baseUrl}/thriller/hanging_industrial_lamp.glb`, { targetHeightM: 0.55, groundToZero: false, centerXZ: true, assetId: 'prop-hanging-lamp-2' }),
    loader.load(`${baseUrl}/thriller/standing_picture_frame_01.glb`, { targetHeightM: 0.24, groundToZero: true, centerXZ: true, assetId: 'prop-picture-frame-01' }),
    loader.load(`${baseUrl}/thriller/classic_laptop.glb`, { targetMaxDimM: 0.46, groundToZero: true, centerXZ: true, assetId: 'prop-classic-laptop' }),
    loader.load(`${baseUrl}/thriller/clipboard.glb`, { targetMaxDimM: 0.34, groundToZero: true, centerXZ: true, assetId: 'prop-clipboard' }),
    loader.load(`${baseUrl}/thriller/magnifying_glass_01.glb`, { targetMaxDimM: 0.25, groundToZero: true, centerXZ: true, assetId: 'prop-magnifying-glass' }),
    loader.load(`${baseUrl}/thriller/signal_flashlight.glb`, { targetMaxDimM: 0.22, groundToZero: true, centerXZ: true, assetId: 'prop-signal-flashlight' }),
    loader.load(`${baseUrl}/thriller/office_notepads.glb`, { targetMaxDimM: 0.28, groundToZero: true, centerXZ: true, assetId: 'prop-office-notepads' }),
    loader.load(`${baseUrl}/thriller/binder_notebook.glb`, { targetMaxDimM: 0.30, groundToZero: true, centerXZ: true, assetId: 'prop-binder-notebook' }),
    loader.load(`${baseUrl}/thriller/round_spectacles.glb`, { targetMaxDimM: 0.16, groundToZero: true, centerXZ: true, assetId: 'prop-round-spectacles' }),
  ]);

  // Tone civilian shirt & dark sneakers down cleanly so skin/clothes hold thriller contrast
  aryanGlb.scene.traverse((o) => {
    if (o instanceof THREE.Mesh && /Wolf3D_Outfit_Top/i.test(o.name)) {
      const m = o.material as THREE.MeshStandardMaterial;
      if (m && m.color) {
        m.color.set('#5C6672');
        m.roughness = 0.9;
      }
    } else if (o instanceof THREE.Mesh && /Wolf3D_Outfit_Footwear/i.test(o.name)) {
      const m = o.material as THREE.MeshStandardMaterial;
      if (m) {
        o.material = new THREE.MeshStandardMaterial({
          color: '#1F2329',
          normalMap: m.normalMap ?? null,
          roughness: 0.72,
          metalness: 0.05,
        });
      }
    }
  });

  // Recolor Officer orange jacket -> deep authoritative Police Navy (#1B293C) & dark boots (#181B20)
  officerGlb.scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      const m = o.material as THREE.MeshStandardMaterial;
      if (/Wolf3D_Outfit_Top/i.test(o.name) && m) {
        o.material = new THREE.MeshStandardMaterial({
          color: '#1E2D42',
          normalMap: m.normalMap ?? null,
          roughness: 0.78,
          metalness: 0.04,
          envMapIntensity: 0.5,
        });
      } else if (/Wolf3D_Outfit_Footwear/i.test(o.name) && m) {
        o.material = new THREE.MeshStandardMaterial({
          color: '#181C22',
          normalMap: m.normalMap ?? null,
          roughness: 0.65,
          metalness: 0.08,
        });
      }
    }
  });

  // Combine RPM clips cleanly with in-place walk stabilization
  const sharedClips: THREE.AnimationClip[] = [];
  if (clipIdle1.animations[0]) { const c = clipIdle1.animations[0].clone(); c.name = 'idle'; sharedClips.push(c); }
  if (clipIdle2.animations[0]) { const c = clipIdle2.animations[0].clone(); c.name = 'idle2'; sharedClips.push(c); }
  if (clipWalk.animations[0]) { const c = stripClipRootMotionXZ(clipWalk.animations[0]); c.name = 'walk'; sharedClips.push(c); }
  if (clipTalk1.animations[0]) { const c = clipTalk1.animations[0].clone(); c.name = 'talking'; sharedClips.push(c); }
  if (clipExpr2.animations[0]) { const c = clipExpr2.animations[0].clone(); c.name = 'inspect'; sharedClips.push(c); }
  if (clipExpr11.animations[0]) { const c = clipExpr11.animations[0].clone(); c.name = 'tense'; sharedClips.push(c); }

  const aryan = world.addCharacter(
    createCharacterBlueprint({
      id: 'aryan_suspect',
      name: 'Aryan (Suspect / Homeowner)',
      category: 'realistic-human',
      visualStyle: 'photorealistic',
      heightMeters: 1.77,
      personalityProfile: { temperament: 'anxious', defaultExpression: 'tense', postureConfidence: 0.45 },
    }),
    aryanGlb.scene,
    { clips: sharedClips }
  );

  const officer = world.addCharacter(
    createCharacterBlueprint({
      id: 'inspector_verma',
      name: 'Inspector Verma (Investigating Officer)',
      category: 'realistic-human',
      visualStyle: 'photorealistic',
      heightMeters: 1.82,
      personalityProfile: { temperament: 'focused', defaultExpression: 'serious', postureConfidence: 0.88 },
    }),
    officerGlb.scene,
    { clips: sharedClips }
  );

  // Calibrate oak surface finish on desks
  for (const tbl of [studyDeskGlb.scene, foyerConsoleGlb.scene]) {
    tbl.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const m = o.material as THREE.MeshStandardMaterial;
        o.material = new THREE.MeshStandardMaterial({
          color: m?.color ? m.color.clone().multiplyScalar(0.75) : new THREE.Color('#5C432D'),
          map: m?.map ?? null,
          roughness: 0.84,
          metalness: 0.0,
          envMapIntensity: 0.35,
        });
      }
    });
  }

  // Place Foyer Console Table (Act I/II at z = 4.05, narrower scale fitting foyer entryway)
  foyerConsoleGlb.scene.scale.multiplyScalar(0.76);
  const foyerTable = world.addObject(
    createObjectBlueprint({
      id: 'foyer_console',
      name: 'Foyer Entry Console Table',
      category: 'everyday',
      subcategory: 'furniture',
      dimensionsM: [1.8, 0.76, 0.7],
      initialTransform: { position: [0.0, 0, 4.05], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    }),
    foyerConsoleGlb.scene,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(foyerTable, 0);
  const foyerTopY = getBoxBounds(foyerTable.group).max.y;

  // Entryway props: Letter #01 (focal warning letter) + Letter #02/#03 envelopes + portrait frame
  const letter1Tex = createPaperTexture('LETTER #01 // WARNING', [
    'Agar tum ye letter',
    'padh rahe ho...',
    'toh samajh jaana,',
    'agla murder tum',
    'karne wale ho.',
  ], { badge: 'DAY 01', stainSeed: 3 });
  const letter1Mesh = makePaperSlab(0.21, 0.27, letter1Tex);
  const letter1Group = new THREE.Group();
  letter1Group.add(letter1Mesh);
  const env1 = buildDarkEnvelopeMesh('#991B1B');
  env1.position.set(0.16, 0.003, -0.09);
  env1.rotation.y = 0.26;
  letter1Group.add(env1);
  const letter1Obj = world.addObject(
    createObjectBlueprint({
      id: 'letter_01_threshold',
      name: 'Morning Threshold Warning Letter',
      category: 'everyday',
      subcategory: 'household',
      dimensionsM: [0.24, 0.015, 0.28],
      initialTransform: { position: [0.0, foyerTopY, 4.10], rotationEuler: [0, 0.06, 0], scale: [1, 1, 1] },
    }),
    letter1Group,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(letter1Obj, foyerTopY);

  // Previous morning letters stacked beside Letter #01 on foyer table
  const prevLettersGroup = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const tPrev = createPaperTexture(`CRIME REPORT #0${i + 1}`, [
      `Victim: Unidentified #0${i + 1}`,
      'Details matched morning letter.',
      'Case Status: CONFIRMED',
    ], { badge: 'CONFIRMED', stainSeed: 10 + i });
    const sh = makePaperSlab(0.18, 0.23, tPrev);
    sh.position.set(i * 0.035, i * 0.004, i * 0.02);
    sh.rotation.y = -0.18 + i * 0.14;
    prevLettersGroup.add(sh);
  }
  const foyerPrevObj = world.addObject(
    createObjectBlueprint({
      id: 'prior_murder_clippings',
      name: 'Prior Case Murder Letters',
      category: 'everyday',
      subcategory: 'household',
      dimensionsM: [0.24, 0.03, 0.25],
      initialTransform: { position: [-0.38, foyerTopY, 3.98], rotationEuler: [0, 0.15, 0], scale: [1, 1, 1] },
    }),
    prevLettersGroup,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(foyerPrevObj, foyerTopY);

  const foyerFrame = world.addObject(
    createObjectBlueprint({
      id: 'foyer_frame',
      name: 'Entryway Portrait Frame',
      category: 'everyday',
      subcategory: 'household',
      dimensionsM: [0.16, 0.24, 0.08],
      initialTransform: { position: [0.34, foyerTopY, 3.86], rotationEuler: [0, -0.5, 0], scale: [1, 1, 1] },
    }),
    frameGlb.scene,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(foyerFrame, foyerTopY);

  // Hanging ceiling lamps (foyer + study)
  world.addObject(
    createObjectBlueprint({
      id: 'lamp_foyer',
      name: 'Foyer Industrial Pendant',
      category: 'everyday',
      subcategory: 'household',
      dimensionsM: [0.55, 0.55, 0.55],
      initialTransform: { position: [0.0, 3.60, 4.10], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    }),
    hangingLamp1Glb.scene,
    { fitMode: 'none' }
  );
  world.addObject(
    createObjectBlueprint({
      id: 'lamp_study',
      name: 'Study Industrial Pendant',
      category: 'everyday',
      subcategory: 'household',
      dimensionsM: [0.55, 0.55, 0.55],
      initialTransform: { position: [0.0, 3.60, -1.25], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    }),
    hangingLamp2Glb.scene,
    { fitMode: 'none' }
  );

  // Study Desk & Furniture (Act III-VII centered at [0, 0, -1.35])
  const studyDesk = world.addObject(
    createObjectBlueprint({
      id: 'study_desk',
      name: 'Evidence Study Desk',
      category: 'everyday',
      subcategory: 'furniture',
      dimensionsM: [2.4, 0.78, 0.92],
      initialTransform: { position: [0.0, 0, -1.35], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    }),
    studyDeskGlb.scene,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(studyDesk, 0);
  const deskTopY = getBoxBounds(studyDesk.group).max.y;

  const studyBookshelf = world.addObject(
    createObjectBlueprint({
      id: 'study_bookshelf',
      name: 'Study Wooden Bookshelf',
      category: 'everyday',
      subcategory: 'furniture',
      dimensionsM: [1.1, 2.05, 0.42],
      initialTransform: { position: [-1.45, 0, -3.55], rotationEuler: [0, 0.16, 0], scale: [1, 1, 1] },
    }),
    bookshelfGlb.scene,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(studyBookshelf, 0);

  const studyCabinet = world.addObject(
    createObjectBlueprint({
      id: 'study_cabinet',
      name: 'Vintage Filing Cabinet',
      category: 'everyday',
      subcategory: 'furniture',
      dimensionsM: [1.4, 1.95, 0.55],
      initialTransform: { position: [1.55, 0, -3.45], rotationEuler: [0, -0.20, 0], scale: [1, 1, 1] },
    }),
    cabinetGlb.scene,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(studyCabinet, 0);

  const studyChair = world.addObject(
    createObjectBlueprint({
      id: 'study_armchair',
      name: 'Study Leather Armchair',
      category: 'everyday',
      subcategory: 'furniture',
      dimensionsM: [0.85, 0.96, 0.85],
      initialTransform: { position: [1.05, 0, -1.70], rotationEuler: [0, -0.82, 0], scale: [1, 1, 1] },
    }),
    armchairGlb.scene,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(studyChair, 0);

  // Desk lamp, encyclopedias, binder, spectacles, notepads on desk left/back
  const deskLamp = world.addObject(
    createObjectBlueprint({
      id: 'desk_lamp',
      name: 'Articulated Study Lamp',
      category: 'everyday',
      subcategory: 'household',
      dimensionsM: [0.24, 0.46, 0.24],
      initialTransform: { position: [-0.82, deskTopY, -1.42], rotationEuler: [0, 0.48, 0], scale: [1, 1, 1] },
    }),
    deskLampGlb.scene,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(deskLamp, deskTopY);

  const deskBooks = world.addObject(
    createObjectBlueprint({
      id: 'desk_books',
      name: 'Case Reference Volumes',
      category: 'everyday',
      subcategory: 'household',
      dimensionsM: [0.42, 0.24, 0.24],
      initialTransform: { position: [-0.95, deskTopY, -1.16], rotationEuler: [0, 0.25, 0], scale: [1, 1, 1] },
    }),
    booksGlb.scene,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(deskBooks, deskTopY);

  const binderObj = world.addObject(
    createObjectBlueprint({
      id: 'case_binder',
      name: 'Police Case Binder',
      category: 'everyday',
      subcategory: 'household',
      dimensionsM: [0.30, 0.04, 0.22],
      initialTransform: { position: [-0.60, deskTopY, -1.48], rotationEuler: [0, 0.12, 0], scale: [1, 1, 1] },
    }),
    binderGlb.scene,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(binderObj, deskTopY);

  // Hero Letter #04 (suspect's own name printed inside — Beat 3 at x = -0.38, z = -1.16)
  const letter4Tex = createPaperTexture('LETTER #04 // SPECIAL CASE', [
    'Police Investigation Alert:',
    'Is baar victim koi',
    'ajnabi nahi hai...',
    'Target Name:',
  ], { badge: 'LETTER 04', accentLine: '>> ARYAN MEHTA <<', accent: '#B91C1C', stainSeed: 44 });
  const letter4Group = new THREE.Group();
  letter4Group.add(makePaperSlab(0.22, 0.28, letter4Tex));
  const env4 = buildDarkEnvelopeMesh('#B91C1C');
  env4.position.set(0.16, 0.003, -0.11);
  env4.rotation.y = -0.24;
  letter4Group.add(env4);
  const letter4Obj = world.addObject(
    createObjectBlueprint({
      id: 'letter_04_suspect_name',
      name: 'Fourth Letter Naming Protagonist',
      category: 'everyday',
      subcategory: 'household',
      dimensionsM: [0.24, 0.015, 0.29],
      initialTransform: { position: [-0.46, deskTopY, -1.04], rotationEuler: [0, 0.04, 0], scale: [1, 1, 1] },
    }),
    letter4Group,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(letter4Obj, deskTopY);

  // Flashlight resting angled right next to Letter #04
  const flashlightObj = world.addObject(
    createObjectBlueprint({
      id: 'officer_flashlight',
      name: 'Police Signal Flashlight',
      category: 'everyday',
      subcategory: 'tool',
      dimensionsM: [0.22, 0.08, 0.08],
      initialTransform: { position: [-0.66, deskTopY, -1.16], rotationEuler: [0, -0.55, 0], scale: [1, 1, 1] },
    }),
    flashlightGlb.scene,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(flashlightObj, deskTopY);

  // Dozens of scattered handwritten letters across center-right of desk (Beat 4: x in [+0.08..+0.92])
  const handwrittenTexA = createPaperTexture('HANDWRITTEN MATCH #09', [
    'Agla nishana tay hai...',
    'Same ink & pen pressure.',
    'Recovered from study drawer.',
    'Handwriting: 100% ARYAN',
  ], { stainSeed: 71 });
  const handwrittenTexB = createPaperTexture('EVIDENCE LETTER #17', [
    'Har murder ki exact date',
    'aur time pehle se likha tha.',
    'Sabhi letters ek hi shakhs',
    'ke haath se likhe gaye.',
  ], { badge: 'SEIZED', stainSeed: 89 });

  const scatterGroup = new THREE.Group();
  for (let i = 0; i < 16; i++) {
    const sh = makePaperSlab(0.17, 0.22, i % 2 === 0 ? handwrittenTexA : handwrittenTexB);
    const col = i % 4;
    const row = Math.floor(i / 4);
    sh.position.set(
      (col - 1.5) * 0.14 + Math.sin(i * 2.1) * 0.03,
      i * 0.0022,
      (row - 1.5) * 0.09 + Math.cos(i * 1.7) * 0.025
    );
    sh.rotation.y = (i - 7.5) * 0.19;
    scatterGroup.add(sh);
    if (i % 3 === 0) {
      const e = buildDarkEnvelopeMesh('#6B7280');
      e.position.set(sh.position.x + 0.04, sh.position.y + 0.003, sh.position.z - 0.03);
      e.rotation.y = sh.rotation.y + 0.3;
      scatterGroup.add(e);
    }
  }
  const lettersScatterObj = world.addObject(
    createObjectBlueprint({
      id: 'seized_handwritten_letters',
      name: 'Dozens of Seized Handwritten Letters',
      category: 'everyday',
      subcategory: 'household',
      dimensionsM: [0.68, 0.05, 0.44],
      initialTransform: { position: [0.64, deskTopY, -1.28], rotationEuler: [0, -0.08, 0], scale: [1, 1, 1] },
    }),
    scatterGroup,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(lettersScatterObj, deskTopY);

  const notepadsObj = world.addObject(
    createObjectBlueprint({
      id: 'office_notepads',
      name: 'Writing Notepads Stack',
      category: 'everyday',
      subcategory: 'household',
      dimensionsM: [0.26, 0.04, 0.28],
      initialTransform: { position: [0.88, deskTopY, -1.04], rotationEuler: [0, -0.4, 0], scale: [1, 1, 1] },
    }),
    notepadsGlb.scene,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(notepadsObj, deskTopY);

  const specsObj = world.addObject(
    createObjectBlueprint({
      id: 'reading_spectacles',
      name: 'Reading Spectacles',
      category: 'everyday',
      subcategory: 'household',
      dimensionsM: [0.16, 0.04, 0.15],
      initialTransform: { position: [0.34, deskTopY, -1.46], rotationEuler: [0, 0.65, 0], scale: [1, 1, 1] },
    }),
    spectaclesGlb.scene,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(specsObj, deskTopY);

  // Beat 5: Forensic Fingerprint Clipboard + Magnifying Glass (desk right-front at [+0.24, deskTopY, -1.02])
  const forensicTex = createForensicPrintTexture();
  const forensicCard = makePaperSlab(0.21, 0.28, forensicTex, 0.62);
  forensicCard.position.set(0, 0.024, 0.015);
  const clipGroup = new THREE.Group();
  clipGroup.add(clipboardGlb.scene, forensicCard);
  const forensicClipObj = world.addObject(
    createObjectBlueprint({
      id: 'forensic_fingerprint_clipboard',
      name: 'Forensic Fingerprint Match Clipboard',
      category: 'everyday',
      subcategory: 'household',
      dimensionsM: [0.24, 0.04, 0.34],
      initialTransform: { position: [0.22, deskTopY, -1.04], rotationEuler: [0, -0.06, 0], scale: [1, 1, 1] },
    }),
    clipGroup,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(forensicClipObj, deskTopY);

  // Lay magnifying glass flat/angled cleanly over the fingerprint graphic
  const magnifierGroup = new THREE.Group();
  magnifierGlb.scene.rotation.x = -Math.PI / 2 + 0.14;
  magnifierGlb.scene.rotation.z = 0.35;
  magnifierGroup.add(magnifierGlb.scene);
  const magnifierObj = world.addObject(
    createObjectBlueprint({
      id: 'forensic_magnifier',
      name: 'Forensic Magnifying Lens',
      category: 'everyday',
      subcategory: 'tool',
      dimensionsM: [0.18, 0.08, 0.25],
      initialTransform: { position: [0.28, deskTopY + 0.036, -1.00], rotationEuler: [0, 0, 0], scale: [1, 1, 1] },
    }),
    magnifierGroup,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(magnifierObj, deskTopY + 0.036);

  // Beat 6 & 7: Classic Laptop center-desk with flush upright glowing LCD confession display
  const { tex: screenTex, drawAtTime: updateLaptopScreen } = createLaptopScreenTexture();
  const screenHolder = laptopGlb.scene.getObjectByName('classic_laptop_screen') ?? laptopGlb.scene;
  const lcdGeo = new THREE.PlaneGeometry(0.432, 0.352);
  const lcdMat = new THREE.MeshStandardMaterial({
    color: '#060B12',
    map: screenTex,
    emissiveMap: screenTex,
    emissive: new THREE.Color('#FFFFFF'),
    emissiveIntensity: 0.72,
    roughness: 0.22,
    metalness: 0.02,
    envMapIntensity: 0.12,
  });
  const lcdMesh = new THREE.Mesh(lcdGeo, lcdMat);
  lcdMesh.name = 'laptop_lcd_display';
  lcdMesh.position.set(0.0004, 0.2416, 0.0085);
  screenHolder.add(lcdMesh);
  const laptopObj = world.addObject(
    createObjectBlueprint({
      id: 'suspect_laptop',
      name: 'Suspect Computer With Scheduled Confession',
      category: 'everyday',
      subcategory: 'electronics',
      dimensionsM: [0.46, 0.32, 0.35],
      initialTransform: { position: [-0.04, deskTopY, -1.36], rotationEuler: [0, 0.06, 0], scale: [1, 1, 1] },
    }),
    laptopGlb.scene,
    { fitMode: 'none' }
  );
  InteractionEngine.placeOnSurface(laptopObj, deskTopY);

  world.animationDirector.bindObjectAnimation(laptopObj, (t) => {
    updateLaptopScreen(t);
    return {};
  });

  // Smooth, continuous character choreography across all 64.5 seconds (zero snaps, dual-clip crossfades)
  world.animationDirector.bindCharacter(aryan, (t) => {
    if (t < 5.8) {
      return {
        clipName: 'idle',
        position: [-0.30, 0, 1.85],
        yaw: 0.10,
        groundY: 0,
        lookAtWorld: [0.0, foyerTopY + 0.05, 4.10],
        expression: { emotions: { tense: 0.7 }, blinkRateHz: 0.25 },
      };
    }
    if (t < 11.4) {
      const wIn = cubicInOut(clamp((t - 5.8) / 0.65, 0, 1));
      const wOut = cubicInOut(clamp((t - 10.6) / 0.8, 0, 1));
      const posU = cubicInOut(clamp((t - 5.8) / 5.2, 0, 1));
      const pz = 1.85 + (3.42 - 1.85) * posU;
      return {
        clipName: wIn < 0.99 ? 'idle' : wOut > 0.01 ? 'walk' : 'walk',
        blendClipName: wIn < 0.99 ? 'walk' : wOut > 0.01 ? 'idle' : undefined,
        blendWeight: wIn < 0.99 ? wIn : wOut > 0.01 ? wOut : 0,
        clipSpeed: 0.95,
        position: [-0.30 + 0.08 * posU, 0, pz],
        yaw: 0.12,
        groundY: 0,
        lookAtWorld: [0.0, foyerTopY + 0.02, 4.10],
        expression: { emotions: { tense: 0.8, surprised: 0.35 } },
      };
    }
    if (t < 16.8) {
      return {
        clipName: 'idle',
        position: [-0.22, 0, 3.42],
        yaw: 0.18,
        groundY: 0,
        lookAtWorld: [0.0, foyerTopY, 4.10],
        expression: { emotions: { tense: 0.85, concerned: 0.55 } },
      };
    }
    if (t < 24.4) {
      const wIn = cubicInOut(clamp((t - 16.8) / 0.7, 0, 1));
      const wOut = cubicInOut(clamp((t - 23.6) / 0.8, 0, 1));
      const posU = cubicInOut(clamp((t - 17.0) / 7.0, 0, 1));
      const px = -0.22 + (0.28 - -0.22) * posU;
      const pz = 3.42 + (-2.12 - 3.42) * posU;
      const yaw = (1 - posU) * 0.18 + posU * -0.34;
      return {
        clipName: wIn < 0.99 ? 'idle' : 'walk',
        blendClipName: wIn < 0.99 ? 'walk' : wOut > 0.01 ? 'idle' : undefined,
        blendWeight: wIn < 0.99 ? wIn : wOut > 0.01 ? wOut : 0,
        position: [px, 0, pz],
        yaw,
        groundY: 0,
        lookAtWorld: [-0.24, 1.35, -1.96],
        expression: { emotions: { tense: 0.85 } },
      };
    }
    if (t < 28.8) {
      return {
        clipName: 'idle',
        position: [0.28, 0, -2.12],
        yaw: -0.34,
        groundY: 0,
        lookAtWorld: [-0.24, 1.35, -1.96],
        expression: { emotions: { tense: 0.9 } },
      };
    }
    if (t < 38.0) {
      const wIn = cubicInOut(clamp((t - 28.8) / 0.75, 0, 1));
      const wOut = cubicInOut(clamp((t - 37.0) / 1.0, 0, 1));
      const activeSpeech = t >= 32.0 && t <= 36.8;
      return {
        clipName: wIn < 0.99 ? 'idle' : 'talking',
        blendClipName: wIn < 0.99 ? 'talking' : wOut > 0.01 ? 'tense' : undefined,
        blendWeight: wIn < 0.99 ? wIn : wOut > 0.01 ? wOut : 0,
        clipSpeed: 0.95,
        position: [0.28, 0, -2.12],
        yaw: -0.36,
        groundY: 0,
        lookAtWorld: [-0.24, 1.48, -1.98],
        expression: { emotions: { anxious: 0.95, panicked: 0.45 }, talking: activeSpeech, speechIntensity: activeSpeech ? 0.72 : 0 },
      };
    }
    return {
      clipName: 'tense',
      position: [0.28, 0, -2.12],
      yaw: -0.22,
      groundY: 0,
      lookAtWorld: [-0.24, 1.56, -1.98],
      expression: { emotions: { serious: 0.9, tense: 0.8 }, blinkRateHz: 0.15 },
    };
  });

  world.animationDirector.bindCharacter(officer, (t) => {
    const inspW = t >= 19.0 && t <= 42.0
      ? cubicInOut(clamp((t - 19.0) / 1.0, 0, 1)) * (1 - cubicInOut(clamp((t - 41.0) / 1.0, 0, 1)))
      : 0;
    const lookTarget: [number, number, number] =
      t < 28.0 ? [-0.46, deskTopY + 0.05, -1.04]
      : t < 38.0 ? [0.28, 1.52, -2.12]
      : t < 55.0 ? [0.22, deskTopY + 0.05, -1.04]
      : [-0.04, deskTopY + 0.22, -1.36];
    return {
      clipName: 'idle2',
      blendClipName: inspW > 0.01 ? 'inspect' : undefined,
      blendWeight: inspW,
      clipSpeed: 0.78,
      position: [-0.24, 0, -1.98],
      yaw: 0.22,
      groundY: 0,
      lookAtWorld: lookTarget,
      expression: { emotions: { serious: 0.95, focused: 0.85 }, blinkRateHz: 0.2 },
    };
  });

  // SINGLE UNBROKEN 64.5-SECOND 9:16 CONTINUOUS CAMERA PATH (ZERO CUTS, ZERO TRANSITIONS)
  world.cameraDirector.setPath([
    // Act I (0..6.2s): Crisp upright macro over Letter #01 on foyer table -> slow ominous creep back
    { time: 0.0,  position: [0.00, foyerTopY + 0.56, 4.54], lookAt: [0.00, foyerTopY + 0.01, 4.10], focalLengthMm: 30 },
    { time: 5.5,  position: [0.08, foyerTopY + 0.62, 4.74], lookAt: [-0.04, foyerTopY + 0.06, 4.06], focalLengthMm: 31 },
    // Act II (6.2..16.7s): Reveal Aryan approaching threshold console & prior case letters
    { time: 9.5,  position: [0.30, 1.44, 4.98], lookAt: [-0.14, 1.18, 3.62], focalLengthMm: 30 },
    { time: 15.8, position: [0.34, 1.48, 4.90], lookAt: [-0.12, 1.24, 3.55], focalLengthMm: 31 },
    // Smooth architectural glide through open 2.7m archway into dark study
    { time: 19.2, position: [0.24, 1.46, 2.20], lookAt: [-0.20, 1.32, -1.25], focalLengthMm: 31 },
    // Act III (19.2..27.7s): Officer behind study desk -> glide down cleanly onto Letter #04 naming ARYAN
    { time: 22.8, position: [-0.16, 1.44, 0.25], lookAt: [-0.24, 1.26, -1.65], focalLengthMm: 31 },
    { time: 26.8, position: [-0.46, deskTopY + 0.45, -0.68], lookAt: [-0.46, deskTopY + 0.02, -1.04], focalLengthMm: 36 },
    // Act IV (27.7..36.3s): Lateral sweep across dozens of handwritten letters -> gentle rack up to pleading Aryan
    { time: 30.8, position: [0.58, deskTopY + 0.52, -0.62], lookAt: [0.60, deskTopY + 0.02, -1.28], focalLengthMm: 32 },
    { time: 35.2, position: [0.10, 1.42, -0.18], lookAt: [0.22, 1.40, -2.04], focalLengthMm: 33 },
    // Act V -> VI: Smooth gentle diagonal arc from Forensic Magnifier up onto Classic Laptop screen
    { time: 39.2, position: [0.24, deskTopY + 0.48, -0.54], lookAt: [0.23, deskTopY + 0.04, -1.04], focalLengthMm: 35 },
    { time: 43.0, position: [0.23, deskTopY + 0.44, -0.62], lookAt: [0.22, deskTopY + 0.04, -1.04], focalLengthMm: 36 },
    { time: 45.2, position: [0.11, deskTopY + 0.42, -0.66], lookAt: [0.08, deskTopY + 0.14, -1.24], focalLengthMm: 35 },
    { time: 47.6, position: [-0.03, deskTopY + 0.34, -0.76], lookAt: [-0.04, deskTopY + 0.21, -1.42], focalLengthMm: 36 },
    { time: 55.2, position: [-0.04, deskTopY + 0.29, -0.84], lookAt: [-0.04, deskTopY + 0.20, -1.44], focalLengthMm: 42 },
    // Act VII (56.4..64.5s): Drop focus to bottom red "Next Target: Officer" -> pull back revealing BOTH Officer & Aryan over laptop glow
    { time: 58.6, position: [-0.03, deskTopY + 0.22, -0.86], lookAt: [-0.04, deskTopY + 0.16, -1.44], focalLengthMm: 44 },
    { time: 62.0, position: [0.02, 1.46, 0.04], lookAt: [0.00, 1.32, -2.02], focalLengthMm: 28 },
    { time: durationSec, position: [0.02, 1.49, 0.16], lookAt: [0.00, 1.32, -2.02], focalLengthMm: 28 },
  ]);

  await world.physics.bakeSimulation(durationSec);
  return { world, audio };
}
