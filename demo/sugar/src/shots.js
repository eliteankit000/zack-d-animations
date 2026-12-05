// WHAT HAPPENS WHEN YOU EAT A WHOLE BAG OF CANDY — v2 engine, MPFB hero + whole-body glass x-ray.
// Colour = meaning: pink = sugar, gold = dopamine, green = insulin, yellow = fat, navy/blue = the crash.
// cut(i) = just before line i, Wd('word', i) = when that word is said. Loops: last frame = first frame (mid-pour).
import * as THREE from 'three';
import { clamp, lerp, seg, eo, eio, eob } from './core/lib.js';
import { L, Wd, T } from './core/timing.js';
import { camera } from './core/engine.js';
import * as SETS from './core/sets.js';
import { A } from './core/assets.js';
import { heroMan } from './core/hero.js';
import { bodyAnatomy } from './core/anatomy_body.js';
import { candyBag, bagAtLips } from './core/candy_props.js';
import { cellScene, SUGAR, INSULIN } from './core/cell_door.js';
import { caffeineFlow } from './core/caffeine_flow.js';
import { adrenalineFX, fastHeart } from './core/adrenaline.js';
import { face, voidMood } from './core/moods.js';
import { headFX } from './core/head_fx.js';

const ANAT = ['heartwall', 'brain', 'skull', 'mandible', 'tongue', 'softpalate', 'nerves', 'carotid', 'circle', 'aca', 'mca', 'basilar',
  'heart', 'liver', 'stomach', 'smallint', 'largeint', 'kidneyR', 'kidneyL', 'esophagus', 'trachea',
  'ribcage', 'spine', 'pelvis', 'arteries_all', 'veins_all', 'pancreas', 'spleen'];
export const PRELOAD = { models: { hero: 'assets/models/hero_male.glb' }, hdri: { studio: 'assets/hdri/studio_small_09_2k.hdr' },
  obj: Object.fromEntries(ANAT.map((k) => [k, `assets/anatomy/${k}.obj`])) };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const lerpV = (a, b, k) => a.clone().lerp(b, k);
const FAT = '#FFD23F';

export function buildShots(E) {
  const S = [], CUES = [], add = (o) => (S.push(o), o), cue = (t, type, o = {}) => CUES.push({ t: +Math.max(0, t).toFixed(3), type, ...o });
  const cut = (i) => (i === 0 ? 0 : L(i) - 0.08);
  const cam = camera(28), cam2 = camera(34);

  // ── the world ──────────────────────────────────────────────────────────
  const V = SETS.studioVoid(A.env.studio, '#5BC4F0');
  const H = heroMan(A.models.hero, A); V.scene.add(H.group); V.scene.add(H.anatomy.group);   // heroMan does not parent its realHead
  const BODY = bodyAnatomy(A); V.scene.add(BODY.group);
  const CF = caffeineFlow(H, BODY, { color: SUGAR }); V.scene.add(CF.group);
  const INS = adrenalineFX(A, BODY, { obj: 'pancreas', color: INSULIN, hot: '#9DFFC4', base: '#E7B27E', haloScale: 1.7, count: 800 });
  const HFX = headFX(H);
  const B = candyBag(); V.scene.add(B.group); V.scene.add(B.beans);
  const CD = cellScene(E);
  window.__D = { H, BODY, HFX, CF, V, B, INS };
  const VS = SETS.vessel(E); VS.scene.environment = A.env.studio; VS.scene.environmentIntensity = 0.08;

  // sugar in the blood: arteries + veins blush hot pink (k 0..1); dull = drained grey-blue
  const SAVE = {}; for (const k of ['arteries', 'veins', 'liver']) { const m = BODY.mats[k]; SAVE[k] = { c: m.color.clone(), e: m.emissive.clone(), i: m.emissiveIntensity }; }
  const PINK = new THREE.Color(SUGAR), PINK_C = new THREE.Color('#FF8EC6'), DULL = new THREE.Color('#7E8FB8');
  const blood = (k, dull = 0) => {
    for (const n of ['arteries', 'veins']) {
      const m = BODY.mats[n], s = SAVE[n];
      m.color.copy(s.c).lerp(PINK_C, 0.75 * k).lerp(DULL, 0.6 * dull); m.emissive.copy(s.e).lerp(PINK, k).lerp(DULL, dull * 0.5);
      m.emissiveIntensity = m.emissiveIntensity * (1 - k) + (0.9 + 0.3 * k) * k;
    }
  };
  const liverFill = (k) => { const m = BODY.mats.liver, s = SAVE.liver; m.color.copy(s.c).lerp(PINK_C, 0.5 * k); m.emissive.copy(s.e).lerp(PINK, k); m.emissiveIntensity = s.i + 1.1 * k; };
  const resetMats = () => { for (const n in SAVE) { const m = BODY.mats[n], s = SAVE[n]; m.color.copy(s.c); m.emissive.copy(s.e); m.emissiveIntensity = s.i; } };

  // yellow fat droplets settling in the belly (inside the glass, in front of the gut)
  const NF = 150, fat = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 12),
    new THREE.MeshPhysicalMaterial({ color: FAT, emissive: new THREE.Color(FAT), emissiveIntensity: 0.35, roughness: 0.25, clearcoat: 1, transparent: true, opacity: 0.92 }), NF);
  fat.frustumCulled = false; V.scene.add(fat);
  let fs = 5; const frnd = () => ((fs = (fs * 16807) % 2147483647) / 2147483647);
  const fatSeed = []; for (let i = 0; i < NF; i++) { fatSeed.push([(frnd() - 0.5) * 0.25, 0.92 + frnd() * 0.17, -0.01 + frnd() * 0.13, 0.008 + frnd() * 0.011, frnd()]); }
  const fd = new THREE.Object3D();
  const setFat = (t, k) => {
    fat.visible = k > 0.001;
    for (let i = 0; i < NF; i++) { const [x, y, z, r, o] = fatSeed[i], g = eob(clamp(k * 1.6 - o * 0.6));
      fd.position.set(x, y + 0.003 * Math.sin(t * 2 + i), z); fd.scale.setScalar(Math.max(1e-4, r * g)); fd.updateMatrix(); fat.setMatrixAt(i, fd.matrix); }
    fat.instanceMatrix.needsUpdate = true;
  };

  // pink sugar motes + green insulin motes inside the vessel (instance order is random, so lowering .count removes a random set)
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
  const pinkMotes = moteSet(260, SUGAR, 11), greenMotes = moteSet(90, INSULIN, 29, 0.04);

  // ── looks ──────────────────────────────────────────────────────────────
  const LOOK = { aperture: 0.0015, maxblur: 0.006, bloom: 0.12, bloomThreshold: 0.9, vignette: 0.28, grain: 0.012, warm: 0.03 };
  const LX = { aperture: 0.0008, maxblur: 0.005, bloom: 0.3, bloomThreshold: 0.78, vignette: 0.28, grain: 0.01 };
  const VLOOK = { aperture: 0, bloom: 0.3, bloomThreshold: 0.8, exposure: 0.85, ao: 0, vignette: 0.3 };
  let mood = {};
  const DBG = (new URLSearchParams(location.search).get('cam') || '').split(',').map(Number);
  const render = (target, xray = false, extra = {}) => (DBG.length === 6 && (cam.position.set(DBG[0], DBG[1], DBG[2]), cam.lookAt(DBG[3], DBG[4], DBG[5]), target = V3(DBG[3], DBG[4], DBG[5])), E.render(V.scene, cam, { ...(xray ? LX : LOOK), ...mood, focus: cam.position.distanceTo(target), ...extra }));
  const camMove = (a, b, look, k) => { cam.position.copy(lerpV(a, b, k)); cam.lookAt(look); return look; };
  const vessel = (t, z, { pink = 0, green = 0, cold = 0, wob = 0.05, scale = 1 } = {}) => {
    VS.update(t, z, 0, 0, cold); pinkMotes(t, z, pink, scale); greenMotes(t * 1.2, z, green);
    cam.position.set(Math.sin(t * 1.4) * wob, 0, z); cam.lookAt(0.08, -0.03, z - 5); E.render(VS.scene, cam, VLOOK);
  };

  /** per-frame reset: skin hero, everything else hidden, day void */
  const reset = (t, { xray = false, body = null, night = 0 } = {}) => {
    H.group.visible = true; H.pose({}); H.setXray(xray); H.anatomy.reset(); H.anatomy.boneMat.opacity = 0.1;
    BODY.group.visible = !!body; if (body) BODY.show(body);
    CF.group.visible = false; CF.reset(); INS.update(0, 0); INS.group.visible = false; fastHeart(BODY, t, 68); resetMats(); setFat(t, 0);
    HFX.update(t, { adenosine: 0, caffeine: 0, tighten: 0, crash: 0 });
    B.group.visible = false; B.pour(t, 0, V3(0, 0, 0)); mood = voidMood(V, night) || {};
  };

  // the candy bag in his right hand: up 0 = held at the chest … 1 = opening at his lips; tip 0..1 = tipped up to pour
  const REST = V3(0.0, 1.2, 0.33), YAW = -2.44;
  const GRIP = { hole: V3(B.W / 2 - 0.012, -0.035, 0), f: V3(0, 0, -1), s: V3(0, 1, 0) };
  // mouth centre follows the head bone (rest point stored once in head space)
  const HB = H.B('head'); H.pose({}); HB.updateWorldMatrix(true, false);
  const MOUTH_L = HB.worldToLocal(V3(0, 1.598, 0.132));
  const lipsPt = () => { HB.updateWorldMatrix(true, false); return HB.localToWorld(MOUTH_L.clone()); };
  const bagPose = (t, up, tip, pour = 0) => {
    B.group.visible = true; up = clamp(up);
    const front = V3(0.0, 1.45, 0.34);
    const a = lerpV(REST, front, eio(clamp(up / 0.7)));
    B.group.rotation.set(-0.15 * up, YAW, 0, 'XYZ'); B.group.position.copy(a);
    if (up > 0.6) {
      const k = clamp((up - 0.6) / 0.4), saved = B.group.position.clone(), sx = B.group.rotation.x, lips = lipsPt();
      bagAtLips(B, lips.clone().add(V3(0, 0.035 * tip, 0.01)), lerp(0.9, 2.45, tip), YAW, 0.035);
      B.group.position.lerpVectors(saved, B.group.position, eio(k));
      B.group.rotation.set(lerp(sx, B.group.rotation.x, eio(k)), YAW, 0, 'XYZ');
      B.pour(t, pour * k, lips);
    }
    H.holdR(B.group, GRIP);
  };
  // shot 1 pose (also the loop's last frame): head tipped back, mouth open, beans tumbling in
  const faceS1 = (t, tip, extra = {}) => face(H, { happy: 1 }, 0.3, t, { jaw: 1.7 * tip, head: [-0.32 * tip, 0.05 * tip, 0], neck: [-0.08 * tip, 0, 0], look: [0, -0.18 * tip], blink: false, ...extra });
  const C1a = V3(0.6, 1.67, 0.66), C1b = V3(0.53, 1.665, 0.6), C1look = V3(0.01, 1.64, 0.15);   // his LEFT side: the raised arm is behind the bag

  // 1 · pouring candy into his mouth, then the bag lowers on "candy" and he chews
  { const c0 = Wd('candy', 0);
    add({ id: 'S01', at: 0, note: 'mid-pour, bag lowers on "candy", chewing', draw(lt, d, t, blit) {
      reset(t);
      const down = eio(seg(t, c0 - 0.35, c0 + 0.35)), up = 1 - down, tip = 1 - eio(seg(t, c0 - 0.45, c0 - 0.05));
      const chew = down * (0.5 + 0.5 * Math.sin(t * 15)) * 0.45;
      faceS1(t, tip, { jaw: 1.7 * tip * up + chew, smile: 0.4 * down });
      bagPose(t, up, tip, tip);
      camMove(C1a, C1b, C1look, eio(clamp(lt / d))); render(C1look); blit();
    } });
    cue(0.0, 'rattle', { dur: 1.2, gain: 0.45 }); cue(0.05, 'crinkle', { dur: 0.6, gain: 0.35 }); cue(c0 + 0.05, 'crinkle', { dur: 0.4, gain: 0.25 }); cue(c0 + 0.25, 'crunch', { dur: 0.8, gain: 0.45 }); }

  // 2 · glass torso: a pink stream runs down to the stomach and gut, the vessels blush pink on "blood"
  { const st = cut(1), u0 = Wd('sugar', 1), u1 = Wd('gut', 1), u2 = cut(2), b0 = Wd('blood', 1);
    add({ id: 'S02', at: st, transition: { type: 'dissolve', dur: 0.35 }, note: 'glass torso: pink sugar stream mouth→gut→blood', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['esophagus', 'stomach', 'gut', 'liver', 'heart', 'arteries', 'veins'] });
      const u = lerp(0.04, 0.41, eio(seg(t, u0 - 0.1, u1 + 0.2))) + (0.6 - 0.41) * eio(seg(t, u1 + 0.3, u2));
      CF.group.visible = true; CF.update(t, u); BODY.setFlow(t); blood(0.8 * eio(seg(t, b0 - 0.2, b0 + 0.6)));
      const c = CF.camFor(u); cam.position.copy(c.from); cam.lookAt(c.to);
      E.render(V.scene, cam, { ...LX, aperture: 0.0006, bloom: 0.35, bloomThreshold: 0.8, focus: c.focus }); blit();
    } });
    cue(st + 0.1, 'whoosh_soft', { gain: 0.35 }); cue(Wd('rushes', 1), 'swallow', { gain: 0.5 }); cue(b0, 'shimmer', { dur: 0.9, gain: 0.35 }); }

  // 3 · within minutes (inside an artery: pink sugar motes fill the blood)
  { const st = Wd('within', 1) - 0.1, m0 = Wd('minutes', 1);
    add({ id: 'S03', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'inside an artery: pink sugar fills the blood', draw(lt, d, t, blit) {
      vessel(t * 1.4, -lt * 2.4, { pink: lerp(0.15, 0.85, eo(seg(t, st, m0 + 0.5))) }); blit();
    } });
    cue(st + 0.05, 'whoosh', { gain: 0.45 }); for (const k of [0, 0.15, 0.3, 0.45]) cue(m0 + k, 'molecule', { gain: 0.3 }); }

  // 4 · your brain gets a hit of dopamine (glass head: gold sparkle bursts on "dopamine")
  { const st = cut(2), d0 = Wd('dopamine', 2);
    add({ id: 'S04', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass head: gold dopamine sparkle', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['arteries'] }); blood(0.6);
      HFX.update(t, { adenosine: 0, caffeine: eio(seg(t, d0 - 0.25, d0 + 0.5)), tighten: 0, crash: 0 });
      const look = camMove(V3(0.46, 1.62, 0.8), V3(0.32, 1.69, 0.55), V3(0.005, 1.69, 0.05), eio(clamp(lt / d)));
      render(look, true, { exposure: 0.82, bloom: 0.2, bloomThreshold: 0.86 }); blit();
    } });
    cue(st + 0.05, 'whoosh_soft', { gain: 0.3 }); cue(d0, 'sparkle', { dur: 1.1, gain: 0.45 }); }

  // 5 · so it feels amazing (skin face close: a big grin on "amazing")
  { const st = Wd('so', 2) - 0.08, a0 = Wd('amazing', 2);
    add({ id: 'S05', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'face: grin on "amazing"', draw(lt, d, t, blit) {
      reset(t); const k = eob(seg(t, a0 - 0.35, a0 + 0.2)); face(H, { neutral: 1 - k, happy: k }, 1, t, { smile: 0.6 * k });
      const look = camMove(V3(0.26, 1.65, 0.86), V3(0.2, 1.65, 0.74), V3(0.005, 1.63, 0.09), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(a0, 'shimmer', { dur: 0.7, gain: 0.3 }); }

  // 6 · BUT your body can't leave that much sugar (cube flip; whole glass body, every vessel glowing pink)
  { const st = cut(3);
    add({ id: 'S06', at: st, transition: { type: 'flip', dur: 0.35 }, note: 'glass body: every vessel pink with sugar', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['heart', 'arteries', 'veins', 'liver', 'stomach', 'gut'] });
      fastHeart(BODY, t, 80); blood(0.85 + 0.15 * Math.sin(t * 6)); BODY.setFlow(t);
      const look = camMove(V3(0.3, 1.2, 2.75), V3(0.22, 1.24, 2.2), V3(0, 1.05, 0), eio(clamp(lt / d))); render(look, true, { bloom: 0.32, bloomThreshold: 0.8 }); blit();
    } });
    cue(st, 'whoosh', { gain: 0.45 }); cue(st + 0.2, 'heartbeat_fast', { dur: 1.2, bpm: 80, gain: 0.35 }); }

  // 7 · … that much sugar in your blood (vessel jammed with pink)
  { const st = Wd('that', 3) - 0.08;
    add({ id: 'S07', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'vessel crowded with sugar', draw(lt, d, t, blit) {
      vessel(t * 0.9, -lt * 1.1, { pink: 1, scale: 1.25 }); blit();
    } });
    cue(st + 0.05, 'whoosh_soft', { gain: 0.35 }); cue(st + 0.3, 'bubbles', { dur: 1.2, gain: 0.3 }); }

  // 8 · so your pancreas pumps out insulin (glass torso: pancreas glows green, insulin streams into the blood)
  { const st = cut(4), p0 = Wd('pancreas', 4), i0 = Wd('pumps', 4);
    add({ id: 'S08', at: st, transition: { type: 'whip', dur: 0.3 }, note: 'pancreas glows green, insulin streams out', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['liver', 'kidneys', 'spleen', 'arteries', 'veins'] }); blood(0.55); BODY.setFlow(t);
      const k = eo(seg(t, p0 - 0.2, p0 + 0.4)); INS.update(Math.max(0, t - p0) * (0.4 + 0.6 * eio(seg(t, i0 - 0.2, i0 + 0.4))), k);
      const look = camMove(V3(0.3, 1.26, 0.95), V3(0.22, 1.24, 0.78), V3(0.0, 1.15, 0.03), eio(clamp(lt / d))); render(look, true); blit();
    } });
    cue(st, 'whoosh', { gain: 0.45 }); cue(p0, 'shimmer', { dur: 1.4, gain: 0.45 }); }

  // 9 · which unlocks your cells so they can soak the sugar up (cell macro: keys dock, doors open, glucose drawn in)
  const cdCam = (k, push) => { const [f, to] = CD.cam.wide, [fc, tc] = CD.cam.close; cam2.position.copy(f.clone().lerp(fc, push * k)); const tt = to.clone().lerp(tc, push * k); cam2.lookAt(tt); return tt; };
  { const st = cut(5), w0 = Wd('which', 5), u0 = Wd('unlocks', 5), c0 = Wd('cells', 5), s0 = Wd('soak', 5), end = cut(6);
    add({ id: 'S09', at: st, transition: { type: 'zoomblur', dur: 0.35 }, note: 'cell: green insulin docks, doors open, pink glucose pulled in', draw(lt, d, t, blit) {
      CD.update(t, { sugar: 1, insulin: eio(seg(t, w0 - 0.2, u0 + 0.4)), open: eio(seg(t, u0 + 0.2, c0 + 0.4)), soak: eio(seg(t, s0 - 0.2, end + 0.9)) });
      const to = cdCam(eio(clamp(lt / d)), 0.45); E.render(CD.scene, cam2, { ...CD.look, focus: cam2.position.distanceTo(to) }); blit();
    } });
    cue(st + 0.05, 'whoosh_soft', { gain: 0.35 }); for (let k = 0; k < 5; k++) cue(u0 - 0.1 + k * 0.12, 'molecule', { gain: 0.35 });
    cue(c0, 'shimmer', { dur: 0.8, gain: 0.35 }); cue(s0, 'slide', { dur: 1.2, gain: 0.35 }); }

  // 10 · the rest gets packed into your liver (glass torso: liver fills pink)
  { const st = cut(6), l0 = Wd('packed', 6), l1 = Wd('liver', 6);
    add({ id: 'S10', at: st, transition: { type: 'whip', dur: 0.3, dir: -1 }, note: 'liver fills up pink', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['liver', 'stomach', 'gut', 'arteries', 'veins'] }); blood(0.4); BODY.setFlow(t);
      liverFill(eio(seg(t, l0 - 0.1, l1 + 0.4)));
      const look = camMove(V3(-0.42, 1.27, 0.86), V3(-0.34, 1.25, 0.72), V3(-0.06, 1.15, 0.04), eio(clamp(lt / d))); render(look, true); blit();
    } });
    cue(st, 'whoosh', { gain: 0.4 }); cue(l1, 'plop', { gain: 0.4 }); }

  // 11 · … or turned into fat (glass belly: yellow fat droplets swell)
  { const st = Wd('or', 6) - 0.08, f0 = Wd('fat', 6);
    add({ id: 'S11', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'belly: yellow fat droplets bloom', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['liver', 'stomach', 'kidneys'] }); liverFill(1);
      setFat(t, eio(seg(t, f0 - 0.45, f0 + 0.6)));
      const look = camMove(V3(0.42, 1.16, 1.4), V3(0.33, 1.14, 1.18), V3(0, 1.05, 0.04), eio(clamp(lt / d))); render(look, true); blit();
    } });
    for (const k of [0, 0.12, 0.25, 0.4]) cue(f0 - 0.2 + k, 'plop', { gain: 0.25 }); }

  // 12 · THEN, because of all that insulin (cube flip; vessel: green insulin everywhere, pink sugar vanishing)
  { const st = cut(7), i0 = Wd('insulin', 7), end = Wd('your', 7);
    add({ id: 'S12', at: st, transition: { type: 'flip', dur: 0.35, dir: -1 }, note: 'vessel: insulin everywhere, sugar disappearing', draw(lt, d, t, blit) {
      vessel(t * 1.1, -lt * 1.6, { pink: lerp(0.8, 0.3, eio(seg(t, i0 - 0.3, end))), green: eio(seg(t, st, i0 + 0.3)) }); blit();
    } });
    cue(st, 'whoosh', { gain: 0.45 }); cue(i0, 'shimmer', { dur: 0.8, gain: 0.3 }); }

  // 13 · your blood sugar can drop below where it started (glass body: pink drains to dull blue, void dims)
  { const st = Wd('your', 7) - 0.08, d0 = Wd('drop', 7), s0 = Wd('started', 7);
    add({ id: 'S13', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass body: sugar drains away below normal', draw(lt, d, t, blit) {
      const k = eio(seg(t, d0 - 0.2, s0 + 0.4));
      reset(t, { xray: true, body: ['heart', 'arteries', 'veins', 'liver', 'stomach', 'gut'], night: 0.4 * k }); fastHeart(BODY, t, 64);
      blood(0.5 * (1 - k), k); BODY.setFlow(t * (1 - 0.6 * k));
      const look = camMove(V3(0.22, 1.24, 2.2), V3(0.3, 1.18, 2.8), V3(0, 1.05, 0), eio(clamp(lt / d))); render(look, true); blit();
    } });
    cue(d0, 'slide', { dur: 1.0, gain: 0.35 }); cue(s0, 'thud', { gain: 0.3 }); }

  // 14 · that's the crash: tired, shaky (hero waist-up, dim void, head drops, hands tremble)
  { const st = cut(8), c0 = Wd('crash', 8), s0 = Wd('shaky', 8);
    add({ id: 'S14', at: st, transition: { type: 'dissolve', dur: 0.35 }, note: 'hero: crash, tired, shaky', draw(lt, d, t, blit) {
      reset(t, { night: 0.45 });
      const cr = eio(seg(t, c0 - 0.15, c0 + 0.45)), sh = eio(seg(t, s0 - 0.15, s0 + 0.2));
      const tr = (f, o) => (Math.sin(t * f + o) * 0.012 + Math.sin(t * f * 2.3 + o) * 0.006) * sh;
      face(H, { crash: 1 }, 0.4 + 0.6 * cr, t, { head: [tr(29, 0), tr(23, 1), tr(31, 2)] });
      bagPose(t, 0, 0); B.group.position.add(V3(tr(37, 3), tr(33, 4), 0)); H.holdR(B.group, GRIP);
      const look = camMove(V3(-0.66, 1.46, 1.8), V3(-0.54, 1.47, 1.55), V3(0, 1.37, 0.08), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(c0, 'thud', { gain: 0.35 }); cue(s0, 'crinkle', { dur: 0.5, gain: 0.2 }); }

  // 15 · and craving more candy (eyes go to the bag, it rises to the lips, the void brightens = loop to frame 0)
  { const st = Wd('and', 8) - 0.08, m0 = Wd('more', 8), end = T.dur;
    add({ id: 'S15', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'bag rises back to the lips (loop)', draw(lt, d, t, blit) {
      const back = eio(seg(t, m0 - 0.35, end - 0.12));
      reset(t, { night: 0.45 * (1 - back) });
      const tip = eio(seg(t, m0 + 0.2, end - 0.12));
      if (back < 0.02) face(H, { crash: 1 }, 1, t, { look: [-0.25, -0.35], head: [0.1, -0.15, 0] });
      else faceS1(t, tip, { head: [-0.2 * tip + 0.1 * (1 - back), 0.05 * tip - 0.15 * (1 - back), 0], look: [-0.25 * (1 - back), -0.1 * tip - 0.35 * (1 - back)] });
      bagPose(t, back, tip, tip);
      const k = eio(clamp(lt / (end - st)));
      const kc = eio(seg(t, m0 - 0.2, end - 0.1)); cam.position.copy(lerpV(V3(0.66, 1.42, 1.5), C1a, kc)); const lk = lerpV(V3(0.02, 1.38, 0.2), C1look, kc); cam.lookAt(lk); render(lk); blit();
    } });
    cue(m0, 'crinkle', { dur: 0.6, gain: 0.3 }); cue(end - 0.45, 'rattle', { dur: 0.5, gain: 0.35 }); }

  return { shots: S, cues: CUES };
}
