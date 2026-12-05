// WHAT HAPPENS WHEN YOU DRINK AN ENERGY DRINK — v2 engine, MPFB hero + whole-body glass x-ray.
// Colour = meaning: pink = sugar, green = insulin, gold = caffeine, blue = adenosine (the tired signal),
// orange = adrenaline, red = heart + blood pressure, navy = night / the crash.
// cut(i) = just before line i, Wd('word', i) = when that word is said. Loops: last frame = first frame (mid-sip, day).
import * as THREE from 'three';
import { clamp, lerp, seg, eo, eio, eob } from './core/lib.js';
import { L, Wd, T } from './core/timing.js';
import { camera } from './core/engine.js';
import * as SETS from './core/sets.js';
import { A } from './core/assets.js';
import { heroMan } from './core/hero.js';
import { bodyAnatomy } from './core/anatomy_body.js';
import { energyCan, canAtLips } from './core/can_props.js';
import { cellScene, SUGAR, INSULIN } from './core/cell_door.js';
import { synapseScene } from './core/synapse.js';
import { caffeineFlow } from './core/caffeine_flow.js';
import { adrenalineFX, fastHeart } from './core/adrenaline.js';
import { face, voidMood } from './core/moods.js';
import { headFX } from './core/head_fx.js';

const ANAT = ['heartwall', 'brain', 'skull', 'mandible', 'tongue', 'softpalate', 'nerves', 'carotid', 'circle', 'aca', 'mca', 'basilar',
  'heart', 'liver', 'stomach', 'smallint', 'largeint', 'kidneyR', 'kidneyL', 'esophagus', 'trachea',
  'ribcage', 'spine', 'pelvis', 'arteries_all', 'veins_all', 'pancreas', 'spleen', 'adrenals'];
export const PRELOAD = { models: { hero: 'assets/models/hero_male.glb' }, hdri: { studio: 'assets/hdri/studio_small_09_2k.hdr' },
  obj: Object.fromEntries(ANAT.map((k) => [k, `assets/anatomy/${k}.obj`])) };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const lerpV = (a, b, k) => a.clone().lerp(b, k);
const GOLD = '#FFB23F';

export function buildShots(E) {
  const S = [], CUES = [], add = (o) => (S.push(o), o), cue = (t, type, o = {}) => CUES.push({ t: +Math.max(0, t).toFixed(3), type, ...o });
  const cut = (i) => (i === 0 ? 0 : L(i) - 0.08);
  const cam = camera(28), cam2 = camera(34);

  // ── the world ──────────────────────────────────────────────────────────
  const V = SETS.studioVoid(A.env.studio, '#5BC4F0');
  const H = heroMan(A.models.hero, A); V.scene.add(H.group); V.scene.add(H.anatomy.group);   // heroMan does not parent its realHead
  const BODY = bodyAnatomy(A); V.scene.add(BODY.group);
  const CFs = caffeineFlow(H, BODY, { color: SUGAR }); V.scene.add(CFs.group);              // pink sugar stream
  const CFc = caffeineFlow(H, BODY, { color: GOLD }); V.scene.add(CFc.group);               // gold caffeine stream
  const INS = adrenalineFX(A, BODY, { obj: 'pancreas', color: INSULIN, hot: '#9DFFC4', base: '#E7B27E', haloScale: 1.7, count: 800 });
  const ADR = adrenalineFX(A, BODY);                                                         // adrenal glands, orange
  const HFX = headFX(H);
  const C = energyCan(); V.scene.add(C.group);
  const CD = cellScene(E);
  const SY = synapseScene(E, A);
  const VS = SETS.vessel(E); VS.scene.environment = A.env.studio; VS.scene.environmentIntensity = 0.08;
  window.__D = { H, BODY, HFX, CFs, CFc, V, C, INS, ADR };

  // blood tints: pink = sugar (k), dull = drained; red throb = pressure
  const SAVE = {}; for (const k of ['arteries', 'veins']) { const m = BODY.mats[k]; SAVE[k] = { c: m.color.clone(), e: m.emissive.clone(), i: m.emissiveIntensity }; }
  const PINK = new THREE.Color(SUGAR), PINK_C = new THREE.Color('#FF8EC6'), DULL = new THREE.Color('#7E8FB8'), RED = new THREE.Color('#FF2A2A');
  const blood = (k, dull = 0) => {
    for (const n of ['arteries', 'veins']) {
      const m = BODY.mats[n], s = SAVE[n];
      m.color.copy(s.c).lerp(PINK_C, 0.75 * k).lerp(DULL, 0.6 * dull); m.emissive.copy(s.e).lerp(PINK, k).lerp(DULL, dull * 0.5);
      m.emissiveIntensity = m.emissiveIntensity * (1 - k) + (0.9 + 0.3 * k) * k;
    }
  };
  const pressure = (k, beat) => { const m = BODY.mats.arteries, s = SAVE.arteries;
    m.emissive.copy(s.e).lerp(RED, k); m.emissiveIntensity = s.i + k * (0.35 + 0.55 * beat); };
  const resetMats = () => { for (const n in SAVE) { const m = BODY.mats[n], s = SAVE[n]; m.color.copy(s.c); m.emissive.copy(s.e); m.emissiveIntensity = s.i; } };

  // motes inside the vessel (instance order is random, so lowering .count removes a random set)
  const moteSet = (n, color, seedStart, size = 0.05) => {
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(size, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.0), toneMapped: false }), n);
    let seed = seedStart; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const sd = []; for (let i = 0; i < n; i++) { const a = rnd() * 6.283, r = 0.25 + rnd() * 0.95; sd.push([Math.cos(a) * r, Math.sin(a) * r, -rnd() * 22, 0.6 + rnd() * 0.8]); }
    m.frustumCulled = false; VS.scene.add(m); const dm = new THREE.Object3D();
    return (t, camZ, frac, scale = 1) => {
      m.count = Math.round(n * clamp(frac)); m.visible = frac > 0.001;
      for (let i = 0; i < n; i++) { const [x, y, z0, s] = sd[i]; const z = camZ - 1 - ((((camZ - 1 - (z0 - t * 1.4 * s)) % 22) + 22) % 22);
        dm.position.set(x + 0.05 * Math.sin(t * 2 + i), y + 0.05 * Math.cos(t * 1.7 + i), z); dm.scale.setScalar((0.6 + 0.5 * s) * scale); dm.updateMatrix(); m.setMatrixAt(i, dm.matrix); }
      m.instanceMatrix.needsUpdate = true;
    };
  };
  const pinkMotes = moteSet(240, SUGAR, 11), goldMotes = moteSet(160, GOLD, 29, 0.045);

  // ── looks ──────────────────────────────────────────────────────────────
  const LOOK = { aperture: 0.0015, maxblur: 0.006, bloom: 0.12, bloomThreshold: 0.9, vignette: 0.28, grain: 0.012, warm: 0.03 };
  const LX = { aperture: 0.0008, maxblur: 0.005, bloom: 0.3, bloomThreshold: 0.78, vignette: 0.28, grain: 0.01 };
  const LBRAIN = { exposure: 0.82, bloom: 0.18, bloomThreshold: 0.88 };
  const VLOOK = { aperture: 0, bloom: 0.3, bloomThreshold: 0.8, exposure: 0.85, ao: 0, vignette: 0.3 };
  let mood = {};
  const DBG = (new URLSearchParams(location.search).get('cam') || '').split(',').map(Number);
  const render = (target, xray = false, extra = {}) => (DBG.length === 6 && (cam.position.set(DBG[0], DBG[1], DBG[2]), cam.lookAt(DBG[3], DBG[4], DBG[5]), target = V3(DBG[3], DBG[4], DBG[5])), E.render(V.scene, cam, { ...(xray ? LX : LOOK), ...mood, focus: cam.position.distanceTo(target), ...extra }));
  const camMove = (a, b, look, k) => { cam.position.copy(lerpV(a, b, k)); cam.lookAt(look); return look; };
  const vessel = (t, z, { pink = 0, gold = 0, dark = 0, wob = 0.05, scale = 1 } = {}) => {
    VS.update(t, z, 0, dark, 0); pinkMotes(t, z, pink, scale); goldMotes(t * 1.1, z, gold, scale);
    cam.position.set(Math.sin(t * 1.4) * wob, 0, z); cam.lookAt(0.08, -0.03, z - 5); E.render(VS.scene, cam, VLOOK);
  };
  const synCam = (k, which = 'wide', push = 0.12) => { const [f, to] = SY.cam[which]; const p = f.clone().lerp(to, push * k); cam2.position.copy(p); cam2.lookAt(to); return to; };
  const synRender = (to, blit) => { E.render(SY.scene, cam2, { ...SY.look, focus: cam2.position.distanceTo(to) }); blit(); };

  /** per-frame reset: skin hero, everything else hidden, day void */
  const reset = (t, { xray = false, body = null, night = 0 } = {}) => {
    H.group.visible = true; H.pose({}); H.setXray(xray); H.anatomy.reset(); H.anatomy.boneMat.opacity = 0.1;
    BODY.group.visible = !!body; if (body) BODY.show(body);
    CFs.group.visible = CFc.group.visible = false; CFs.reset(); CFc.reset();
    INS.update(0, 0); INS.group.visible = false; ADR.update(0, 0); fastHeart(BODY, t, 68); resetMats();
    HFX.update(t, { adenosine: 0, caffeine: 0, tighten: 0, crash: 0 });
    C.group.visible = false; mood = voidMood(V, night) || {};
  };

  // the can in his right hand: up 0 = held at the chest … 1 = at his lips; tip 0..1 = tipped up for the sip
  const HB = H.B('head'); H.pose({}); H.group.updateMatrixWorld(true);
  const MOUTH_L = HB.worldToLocal(V3(0, 1.598, 0.132));
  const lipsPt = () => { HB.updateWorldMatrix(true, false); return HB.localToWorld(MOUTH_L.clone()); };
  const REST = V3(0.02, 1.1, 0.33), YAW = -2.44; C.setOpening(YAW);
  const HOLD = { curl: 0.5, thumb: 0.7 };
  const canPose = (t, up, tip) => {
    C.group.visible = true; up = clamp(up);
    const front = V3(0.02, 1.38, 0.34);
    C.group.rotation.set(-0.12 * up, YAW, 0, 'XYZ'); C.group.position.copy(lerpV(REST, front, eio(clamp(up / 0.7))));
    if (up > 0.55) {
      const k = clamp((up - 0.55) / 0.45), saved = C.group.position.clone(), sx = C.group.rotation.x;
      canAtLips(C, lipsPt().add(V3(0, -0.012, 0.01)), lerp(0.45, 1.25, tip), YAW);
      C.group.position.lerpVectors(saved, C.group.position, eio(k));
      C.group.rotation.set(lerp(sx, C.group.rotation.x, eio(k)), YAW, 0, 'XYZ');
    }
    H.holdR(C.group, C.GRIP, HOLD);
  };
  // shot 1 pose (also the loop's last frame): mid-sip, head tipped back, filmed from his LEFT (raised arm behind the can)
  const faceSip = (t, tip, extra = {}) => face(H, 'neutral', 1, t, { jaw: 0.22 * tip, head: [-0.24 * tip, -0.04 * tip, 0], look: [0, -0.12 * (1 - tip)], blink: false, ...extra });
  const C1a = V3(0.5, 1.56, 1.1), C1b = V3(0.44, 1.6, 0.76), C1look = V3(0.01, 1.53, 0.12);

  // 1 · mid-sip; the can comes down on "energy drink", he looks perked up
  { const d0 = Wd('drink', 0), e0 = Wd('energy', 0), end = cut(1);
    add({ id: 'S01', at: 0, note: 'mid-sip, can lowers on "energy drink"', draw(lt, d, t, blit) {
      reset(t);
      const tip = 1 - eio(seg(t, d0 - 0.1, e0 + 0.1)), up = 1 - 0.6 * eio(seg(t, e0 - 0.1, end + 0.1));
      const perk = eio(seg(t, e0 + 0.2, end));
      if (tip > 0.02) faceSip(t, tip); else face(H, { neutral: 1 - perk + 1e-3, alert: perk }, 1, t, { smile: 0.25 * perk });
      canPose(t, up, tip);
      const k = eio(clamp(lt / end)); cam.position.copy(lerpV(C1a, V3(0.5, 1.52, 1.25), k)); const lk = lerpV(C1look, V3(0.01, 1.47, 0.12), k); cam.lookAt(lk); render(lk); blit();
    } });
    cue(0.0, 'sip', { gain: 0.5 }); cue(0.05, 'fizz', { dur: 1.4, gain: 0.35 }); cue(d0 + 0.25, 'swallow', { gain: 0.4 }); }

  // 2 · glass torso: the pink sugar stream runs down to the stomach and gut
  { const st = cut(1), u0 = Wd('seven', 1), u1 = Wd('rush', 1);
    add({ id: 'S02', at: st, transition: { type: 'dissolve', dur: 0.35 }, note: 'glass torso: pink sugar stream mouth→stomach→gut', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['esophagus', 'stomach', 'gut', 'liver', 'heart', 'arteries', 'veins'] });
      const u = lerp(0.04, 0.45, eio(seg(t, u0 - 0.2, u1 + 0.1)));
      CFs.group.visible = true; CFs.update(t, u); BODY.setFlow(t); blood(0.6 * eio(seg(t, u1 - 0.3, u1 + 0.2)));
      const c = CFs.camFor(u); cam.position.copy(c.from); cam.lookAt(c.to);
      E.render(V.scene, cam, { ...LX, aperture: 0.0006, bloom: 0.35, bloomThreshold: 0.8, focus: c.focus }); blit();
    } });
    cue(st + 0.1, 'whoosh_soft', { gain: 0.35 }); cue(Wd('sugar', 1), 'swallow', { gain: 0.4 }); }

  // 3 · … rush into your blood (inside a vessel: pink sugar floods in)
  { const st = Wd('rush', 1) - 0.08, b0 = Wd('blood', 1);
    add({ id: 'S03', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'vessel: pink sugar floods the blood', draw(lt, d, t, blit) {
      vessel(t * 1.4, -lt * 2.6, { pink: lerp(0.15, 1, eo(seg(t, st, b0 + 0.5))) }); blit();
    } });
    cue(st + 0.05, 'whoosh', { gain: 0.45 }); for (const k of [0, 0.15, 0.3, 0.45]) cue(b0 + k, 'molecule', { gain: 0.3 }); }

  // 4 · so your pancreas pumps out insulin (glass torso: pancreas glows green, insulin streams out)
  { const st = cut(2), p0 = Wd('pancreas', 2), i0 = Wd('pumps', 2);
    add({ id: 'S04', at: st, transition: { type: 'whip', dur: 0.3 }, note: 'pancreas glows green, insulin streams out', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['liver', 'kidneys', 'spleen', 'arteries', 'veins'] }); blood(0.55); BODY.setFlow(t);
      const k = eo(seg(t, p0 - 0.2, p0 + 0.4)); INS.update(Math.max(0, t - p0) * (0.4 + 0.6 * eio(seg(t, i0 - 0.2, i0 + 0.4))), k);
      const look = camMove(V3(0.3, 1.26, 0.95), V3(0.22, 1.24, 0.78), V3(0.0, 1.15, 0.03), eio(clamp(lt / d))); render(look, true); blit();
    } });
    cue(st, 'whoosh', { gain: 0.45 }); cue(p0, 'shimmer', { dur: 1.4, gain: 0.45 }); }

  // 5 · … to soak it up (cell macro: green keys dock, doors open, pink glucose pulled in)
  const cdCam = (k, push) => { const [f, to] = CD.cam.wide, [fc, tc] = CD.cam.close; cam2.position.copy(f.clone().lerp(fc, push * k)); const tt = to.clone().lerp(tc, push * k); cam2.lookAt(tt); return tt; };
  { const st = Wd('to', 2) - 0.08, s0 = Wd('soak', 2), end = cut(3);
    add({ id: 'S05', at: st, transition: { type: 'zoomblur', dur: 0.35 }, note: 'cell: insulin unlocks doors, sugar soaked up', draw(lt, d, t, blit) {
      CD.update(t, { sugar: 1, insulin: eio(seg(t, st - 0.4, st + 0.25)), open: eio(seg(t, st + 0.1, s0 + 0.2)), soak: eio(seg(t, s0 - 0.1, end + 0.5)) });
      const to = cdCam(eio(clamp(lt / d)), 0.5); E.render(CD.scene, cam2, { ...CD.look, focus: cam2.position.distanceTo(to) }); blit();
    } });
    cue(st + 0.05, 'whoosh_soft', { gain: 0.35 }); for (let k = 0; k < 4; k++) cue(st + 0.1 + k * 0.12, 'molecule', { gain: 0.35 }); cue(s0, 'slide', { dur: 1.0, gain: 0.35 }); }

  // 6 · THEN the caffeine reaches your brain (cube flip; glass head: gold climbs the carotids, brain sparkles gold)
  { const st = cut(3), c0 = Wd('caffeine', 3), b0 = Wd('brain', 3);
    add({ id: 'S06', at: st, transition: { type: 'flip', dur: 0.35 }, note: 'glass head: gold caffeine reaches the brain', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['arteries'] });
      CFc.group.visible = true; CFc.update(t, lerp(0.8, 1, eio(seg(t, c0 - 0.1, b0 + 0.2))));
      HFX.update(t, { adenosine: 0, caffeine: 0.4 * eio(seg(t, b0 - 0.1, b0 + 0.5)), tighten: 0, crash: 0 });
      const look = camMove(V3(0.46, 1.6, 0.8), V3(0.3, 1.68, 0.52), V3(0.005, 1.69, 0.06), eio(clamp(lt / d)));
      render(look, true, { exposure: 0.74, bloom: 0.14, bloomThreshold: 0.93 }); blit();
    } });
    cue(st, 'whoosh', { gain: 0.45 }); cue(b0, 'sparkle', { dur: 1.0, gain: 0.4 }); }

  // 7 · and blocks the signal (synapse: blue adenosine waiting, gold caffeine takes every spot)
  { const st = cut(4), b0 = Wd('blocks', 4), s0 = Wd('signal', 4);
    add({ id: 'S07', at: st, transition: { type: 'zoomblur', dur: 0.35 }, note: 'synapse: gold caffeine blocks blue adenosine', draw(lt, d, t, blit) {
      SY.update(t, { adenosine: 0.6, caffeine: eio(seg(t, b0 - 0.15, s0 + 0.3)), crash: 0 });
      const k = eio(clamp(lt / d)); const [fw, tw] = SY.cam.wide, [fc, tc] = SY.cam.close, kk = eio(seg(t, b0, s0 + 0.4));
      cam2.position.copy(fw.clone().lerp(tw, 0.12 * k).lerp(fc, 0.8 * kk)); const to = tw.clone().lerp(tc, 0.8 * kk); cam2.lookAt(to); synRender(to, blit);
    } });
    cue(st + 0.05, 'whoosh_soft', { gain: 0.35 }); cue(b0, 'molecule', { gain: 0.5 }); cue(b0 + 0.25, 'molecule', { gain: 0.4 }); cue(s0 + 0.1, 'boing', { gain: 0.25 }); }

  // 8 · … that makes you feel tired (face: heavy lids snap wide awake on "tired")
  { const st = Wd('that', 4) - 0.08, w = Wd('tired', 4);
    add({ id: 'S08', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'face: sleepy → wide awake on "tired"', draw(lt, d, t, blit) {
      reset(t); const k = eob(seg(t, w - 0.1, w + 0.3)); face(H, { sleepy: 1 - k, alert: k }, 1, t);
      const look = camMove(V3(0.3, 1.66, 0.76), V3(0.22, 1.66, 0.62), V3(0, 1.63, 0.06), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(w, 'sparkle', { dur: 0.7, gain: 0.35 }); }

  // 9 · it also tells your body to release adrenaline (glass torso: adrenals glow orange, hormone streams out)
  { const st = cut(5), r0 = Wd('release', 5);
    add({ id: 'S09', at: st, transition: { type: 'whip', dur: 0.3 }, note: 'adrenals glow orange, adrenaline streams out', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['kidneys', 'heart', 'arteries', 'veins'] });
      const k = eo(seg(t, r0 - 0.2, r0 + 0.5)); ADR.update(Math.max(0, t - r0 + 0.2), k); fastHeart(BODY, t, 72 + 20 * k); BODY.setFlow(t);
      const look = camMove(V3(0.26, 1.36, 1.05), V3(0.2, 1.33, 0.88), V3(0, 1.26, 0.04), eio(clamp(lt / d))); render(look, true); blit();
    } });
    cue(st, 'whoosh', { gain: 0.45 }); cue(r0, 'shimmer', { dur: 1.2, gain: 0.45 }); }

  // 10 · so your heart can beat faster (heart close-up, the double thump speeds up)
  { const st = cut(6), f0 = Wd('faster', 6), end = Wd('and', 6) - 0.08;
    const bpmAt = (t) => lerp(80, 122, eio(seg(t, f0 - 0.4, f0 + 0.3)));
    add({ id: 'S10', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'heart close-up: beat speeds up on "faster"', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['heart', 'arteries', 'veins'] }); fastHeart(BODY, t, bpmAt(t)); BODY.setFlow(t);
      const look = camMove(V3(0.16, 1.42, 0.52), V3(0.12, 1.4, 0.42), V3(0.02, 1.37, 0.1), eio(clamp(lt / d))); render(look, true); blit();
    } });
    cue(st + 0.05, 'heartbeat_fast', { dur: f0 - st - 0.1, bpm: 82, gain: 0.5 }); cue(f0 - 0.05, 'heartbeat_fast', { dur: end - f0 + 0.1, bpm: 122, gain: 0.55 }); }

  // 11 · and your blood pressure rises (whole glass body: every artery throbs red, harder on "rises")
  { const st = Wd('and', 6) - 0.08, r0 = Wd('rises', 6);
    add({ id: 'S11', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass body: arteries throb red', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['heart', 'arteries', 'brain'] }); fastHeart(BODY, t, 122); BODY.setFlow(t * 1.6);
      const beat = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * 122 / 60)), 3);
      pressure(0.45 + 0.55 * eio(seg(t, r0 - 0.3, r0 + 0.3)), beat);
      const look = camMove(V3(0.3, 1.24, 2.8), V3(0.22, 1.26, 2.25), V3(0, 1.05, 0), eio(clamp(lt / d))); render(look, true, { bloom: 0.32, bloomThreshold: 0.8 }); blit();
    } });
    cue(st, 'whoosh_soft', { gain: 0.3 }); cue(st + 0.1, 'heartbeat_fast', { dur: 2.2, bpm: 122, gain: 0.4 }); cue(r0, 'slide', { dur: 0.7, gain: 0.25 }); }

  // 12 · BUT when the sugar drops (cube flip; glass body: pink drains to dull blue, void dims)
  { const st = cut(7), d0 = Wd('drops', 7), end = Wd('and', 7) - 0.08;
    add({ id: 'S12', at: st, transition: { type: 'flip', dur: 0.35, dir: -1 }, note: 'glass body: sugar drains away', draw(lt, d, t, blit) {
      const k = eio(seg(t, d0 - 0.3, end + 0.2));
      reset(t, { xray: true, body: ['heart', 'arteries', 'veins', 'liver', 'stomach', 'gut'], night: 0.3 * k }); fastHeart(BODY, t, 70);
      blood(0.8 * (1 - k), k); BODY.setFlow(t * (1 - 0.6 * k));
      const look = camMove(V3(0.22, 1.24, 2.2), V3(0.3, 1.18, 2.8), V3(0, 1.05, 0), eio(clamp(lt / d))); render(look, true); blit();
    } });
    cue(st, 'whoosh', { gain: 0.45 }); cue(d0, 'slide', { dur: 1.0, gain: 0.35 }); }

  // 13 · and the caffeine wears off (glass head, dim void: the gold sparkle drains, blue creeps in)
  { const st = Wd('and', 7) - 0.08, w0 = Wd('wears', 7);
    add({ id: 'S13', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass head: gold caffeine fades', draw(lt, d, t, blit) {
      const k = eio(seg(t, w0 - 0.2, w0 + 0.7));
      reset(t, { xray: true, night: 0.4 }); HFX.update(t, { adenosine: 0.2 + 0.3 * k, caffeine: 1 - k, tighten: 0, crash: 0 });
      const look = camMove(V3(0.36, 1.68, 0.7), V3(0.28, 1.68, 0.56), V3(0, 1.68, 0.03), eio(clamp(lt / d))); render(look, true, LBRAIN); blit();
    } });
    cue(w0, 'slide', { dur: 0.8, gain: 0.25 }); }

  // 14 · all the tiredness it was hiding (synapse: caffeine lets go, blue adenosine floods every spot)
  { const st = cut(8), h0 = Wd('hiding', 8);
    add({ id: 'S14', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'synapse: adenosine floods every spot', draw(lt, d, t, blit) {
      SY.update(t, { adenosine: 0.6, caffeine: 1, crash: eio(seg(t, st + 0.1, h0 + 0.4)) });
      synRender(synCam(eio(clamp(lt / d)), 'wide', 0.3), blit);
    } });
    cue(st + 0.05, 'whoosh_soft', { gain: 0.35 }); for (let k = 0; k < 6; k++) cue(st + 0.25 + k * 0.12, 'molecule', { gain: 0.4 }); }

  // 15 · can hit you at once (hero waist-up, dim void: the crash, head drops, can sags in his hand)
  { const st = Wd('can', 8) - 0.08, h0 = Wd('hit', 8);
    add({ id: 'S15', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'hero: crash on "hit"', draw(lt, d, t, blit) {
      reset(t, { night: 0.45 });
      const cr = eio(seg(t, h0 - 0.15, h0 + 0.4));
      face(H, { crash: 1 }, 0.35 + 0.65 * cr, t);
      canPose(t, 0.32 - 0.12 * cr, 0);
      const look = camMove(V3(-0.66, 1.46, 1.8), V3(-0.54, 1.47, 1.55), V3(0, 1.37, 0.08), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(h0, 'thud', { gain: 0.4 }); }

  // 16 · and five hours later (hero medium: the void turns night, he is still wide awake)
  { const st = cut(9), f0 = Wd('five', 9), l0 = Wd('later', 9);
    add({ id: 'S16', at: st, transition: { type: 'dissolve', dur: 0.35 }, note: 'hero: day → night, still wired', draw(lt, d, t, blit) {
      const n = eio(seg(t, f0 - 0.1, l0 + 0.3));
      reset(t, { night: 0.45 + 0.55 * n }); face(H, { crash: 1 - n + 1e-3, wired: n }, 1, t);
      canPose(t, 0.2 + 0.15 * n, 0);
      const look = camMove(V3(0.34, 1.52, 1.45), V3(0.24, 1.58, 1.0), V3(0, 1.56, 0.05), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(f0, 'tick', { dur: 1.0, gain: 0.35 }); }

  // 17 · half that caffeine (inside a vessel: half the gold motes fade away)
  { const st = Wd('half', 9) - 0.08, h0 = Wd('half', 9), c0 = Wd('caffeine', 9);
    add({ id: 'S17', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'vessel: half the gold caffeine disappears', draw(lt, d, t, blit) {
      vessel(t * 0.8, -lt * 0.9, { gold: 1 - 0.5 * eio(seg(t, h0 + 0.05, c0 + 0.4)), dark: 0.15 }); blit();
    } });
    cue(st + 0.05, 'whoosh', { gain: 0.4 }); cue(h0 + 0.1, 'shimmer', { dur: 0.7, gain: 0.3 }); }

  // 18 · is still in your body (night face, wired; then the can rises back to his lips and day returns = loop to frame 0)
  { const st = Wd('still', 9) - 0.08, b0 = Wd('body', 9), end = T.dur;
    add({ id: 'S18', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'wired at night, then the can rises back to the lips (loop)', draw(lt, d, t, blit) {
      const back = eio(seg(t, b0 - 0.1, end - 0.1)), tip = eio(seg(t, b0 + 0.3, end - 0.08));
      reset(t, { night: 1 - back });
      if (tip > 0.02) faceSip(t, tip); else face(H, 'wired', 1, t);
      canPose(t, back, tip);
      const kc = eio(seg(t, b0 - 0.2, end - 0.05));
      cam.position.copy(lerpV(V3(0.36, 1.62, 0.95), C1a, kc)); const lk = lerpV(V3(0.0, 1.6, 0.08), C1look, kc); cam.lookAt(lk); render(lk); blit();
    } });
    cue(b0 + 0.2, 'can_open', { gain: 0.5 }); cue(end - 0.45, 'sip', { gain: 0.45 }); cue(end - 0.4, 'fizz', { dur: 0.5, gain: 0.3 }); }

  return { shots: S, cues: CUES };
}
