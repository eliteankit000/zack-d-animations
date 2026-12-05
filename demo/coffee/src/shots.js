// WHAT HAPPENS TO YOUR BODY WHEN YOU DRINK COFFEE — v2 engine, MPFB hero + whole-body glass x-ray.
// Colour = meaning: gold = caffeine, blue = adenosine, orange = adrenaline, red = blood, navy = night.
// cut(i) = just before line i, Wd('word', i) = when that word is said. Loops: last frame = first frame.
import * as THREE from 'three';
import { clamp, lerp, seg, eo, eio, eob } from './core/lib.js';
import { L, Wd, T } from './core/timing.js';
import { camera } from './core/engine.js';
import * as SETS from './core/sets.js';
import { A } from './core/assets.js';
import { heroMan } from './core/hero.js';
import { bodyAnatomy } from './core/anatomy_body.js';
import { coffeeMug, mugAtLips } from './core/coffee_props.js';
import { synapseScene } from './core/synapse.js';
import { caffeineFlow } from './core/caffeine_flow.js';
import { adrenalineFX, fastHeart } from './core/adrenaline.js';
import { gutMotion } from './core/gut_motion.js';
import { face, voidMood } from './core/moods.js';
import { headFX } from './core/head_fx.js';

const ANAT = ['heartwall', 'brain', 'skull', 'mandible', 'tongue', 'softpalate', 'nerves', 'carotid', 'circle', 'aca', 'mca', 'basilar',
  'heart', 'liver', 'stomach', 'smallint', 'largeint', 'kidneyR', 'kidneyL', 'esophagus', 'trachea',
  'ribcage', 'spine', 'pelvis', 'arteries_all', 'veins_all', 'adrenals'];
export const PRELOAD = { models: { hero: 'assets/models/hero_male.glb' }, hdri: { studio: 'assets/hdri/studio_small_09_2k.hdr' },
  obj: Object.fromEntries(ANAT.map((k) => [k, `assets/anatomy/${k}.obj`])) };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const lerpV = (a, b, k) => a.clone().lerp(b, k);

export function buildShots(E) {
  const S = [], CUES = [], add = (o) => (S.push(o), o), cue = (t, type, o = {}) => CUES.push({ t: +Math.max(0, t).toFixed(3), type, ...o });
  const cut = (i) => (i === 0 ? 0 : L(i) - 0.08);
  const cam = camera(28), cam2 = camera(34);

  // ── the world ──────────────────────────────────────────────────────────
  const V = SETS.studioVoid(A.env.studio, '#5BC4F0');
  const H = heroMan(A.models.hero, A); V.scene.add(H.group); V.scene.add(H.anatomy.group);   // heroMan does not parent its realHead
  const BODY = bodyAnatomy(A); V.scene.add(BODY.group);
  const CF = caffeineFlow(H, BODY); V.scene.add(CF.group);
  const ADR = adrenalineFX(A, BODY);
  const GM = gutMotion(BODY);
  const HFX = headFX(H);
  const M = coffeeMug(); V.scene.add(M.group);
  const SY = synapseScene(E, A);
  window.__D = { H, BODY, HFX, CF, V };
  const VS = SETS.vessel(E); VS.scene.environment = A.env.studio; VS.scene.environmentIntensity = 0.08;

  // gold caffeine motes inside the vessel (instance order is random, so lowering .count removes a random half)
  const NM = 160, motes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#FFB23F').multiplyScalar(2.2), toneMapped: false }), NM);
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const moteSeed = []; for (let i = 0; i < NM; i++) { const a = rnd() * 6.283, r = 0.25 + rnd() * 0.95; moteSeed.push([Math.cos(a) * r, Math.sin(a) * r, -rnd() * 22, 0.6 + rnd() * 0.8]); }
  VS.scene.add(motes); motes.frustumCulled = false;
  const dummy = new THREE.Object3D();
  const setMotes = (t, camZ, frac) => {
    motes.count = Math.round(NM * frac);
    for (let i = 0; i < NM; i++) { const [x, y, z0, s] = moteSeed[i]; const z = camZ - 1 - ((((camZ - 1 - (z0 - t * 1.4 * s)) % 22) + 22) % 22);
      dummy.position.set(x + 0.05 * Math.sin(t * 2 + i), y + 0.05 * Math.cos(t * 1.7 + i), z); dummy.scale.setScalar(0.6 + 0.5 * s); dummy.updateMatrix(); motes.setMatrixAt(i, dummy.matrix); }
    motes.instanceMatrix.needsUpdate = true;
  };

  // ── looks ──────────────────────────────────────────────────────────────
  const LOOK = { aperture: 0.0015, maxblur: 0.006, bloom: 0.12, bloomThreshold: 0.9, vignette: 0.28, grain: 0.012, warm: 0.03 };
  const LX = { aperture: 0.0008, maxblur: 0.005, bloom: 0.3, bloomThreshold: 0.78, vignette: 0.28, grain: 0.01 };
  const VLOOK = { aperture: 0, bloom: 0.3, bloomThreshold: 0.8, exposure: 0.85, ao: 0, vignette: 0.3 };
  let mood = {};
  // debug: ?cam=x,y,z,lx,ly,lz overrides the camera of skin shots (QA of hands/props from any angle)
  const DBG = (new URLSearchParams(location.search).get('cam') || '').split(',').map(Number);
  const render = (target, xray = false, extra = {}) => (DBG.length === 6 && (cam.position.set(DBG[0], DBG[1], DBG[2]), cam.lookAt(DBG[3], DBG[4], DBG[5]), target = V3(DBG[3], DBG[4], DBG[5])), E.render(V.scene, cam, { ...(xray ? LX : LOOK), ...mood, focus: cam.position.distanceTo(target), ...extra }));
  const camMove = (a, b, look, k) => { cam.position.copy(lerpV(a, b, k)); cam.lookAt(look); return look; };

  /** per-frame reset: skin hero, everything else hidden, day void */
  const reset = (t, { xray = false, body = null, night = 0 } = {}) => {
    H.group.visible = true; H.pose({}); H.setXray(xray); H.anatomy.reset(); H.anatomy.boneMat.opacity = 0.1;
    BODY.group.visible = !!body; if (body) BODY.show(body);
    CF.group.visible = false; CF.reset(); ADR.update(0, 0); GM.update(t, 0); fastHeart(BODY, t, 68);
    HFX.update(t, { adenosine: 0, caffeine: 0, tighten: 0, crash: 0 });
    M.group.visible = false; mood = voidMood(V, night) || {};
  };

  // the mug, held in his right hand: up 0 = held low in front of the belly … 1 = at the lips; tip 0..1 = tilt for the sip.
  // Handle turned to his right and a little forward (YAW), so the right hand wraps it with the wrist in front of the cheek.
  const LIPS = V3(0, 1.585, 0.125), REST = V3(0.02, 1.13, 0.34), YAW = -2.44;
  const GRIP = { hole: V3(M.R + 0.012, 0.05, 0), f: V3(0, 0, -1), s: V3(0, 1, 0) };
  const mugPose = (t, up, tip, steam = 1) => {
    M.group.visible = true; up = clamp(up);
    const front = V3(0.02, 1.42, 0.34);
    const a = lerpV(REST, front, eio(clamp(up / 0.7))), b = lerpV(a, LIPS.clone().add(V3(0, -0.055, 0.075)), eio(clamp((up - 0.5) / 0.5)));
    M.group.rotation.set(-0.25 * up, YAW, 0, 'XYZ'); M.group.position.copy(b).sub(V3(0, M.H * 0.5, 0));
    if (up > 0.6) {
      const k = clamp((up - 0.6) / 0.4), saved = M.group.position.clone(), sx = M.group.rotation.x;
      mugAtLips(M, LIPS, 0.3 + 0.42 * tip, YAW);
      M.group.position.lerpVectors(saved, M.group.position, eio(k));
      M.group.rotation.set(lerp(sx, M.group.rotation.x, eio(k)), YAW, 0, 'XYZ');
    }
    M.setLevel(0.74); M.setSteam(t, steam * (1 - 0.85 * up));
    H.holdR(M.group, GRIP);                                          // his hand follows the mug (IK + finger grip)
  };
  // shot 1 pose (also the loop's last frame): mid-sip at frame 0, mug lowers on "coffee,"
  const C1a = V3(-0.3, 1.6, 0.98), C1b = V3(-0.24, 1.6, 0.82), C1look = V3(-0.03, 1.57, 0.08);   // his right side: the hand + handle face the camera
  const S1 = (t, lt) => {
    reset(t);
    const down = eio(seg(lt, 1.15, 1.85)), up = 1 - down, tip = 1 - eio(seg(lt, 0.7, 1.2));
    face(H, 'sleepy', 0.75, t, { jaw: 0.3 * up * tip, head: [0.05 * tip, 0.06, 0], look: [0, -0.12 * up], blink: false });
    mugPose(t, up, tip);
    camMove(C1a, C1b, C1look, eio(clamp(lt / 1.9))); render(C1look);
  };

  // 1 · sip (skin, warm hero on a cool sky void)
  add({ id: 'S01', at: 0, note: 'mid-sip, mug lowers on "coffee"', draw(lt, d, t, blit) { S1(t, lt); blit(); } });
  cue(0.05, 'sip', { gain: 0.5 }); cue(Wd('coffee', 0) + 0.05, 'whoosh_soft', { gain: 0.3 });

  // 2 · glass torso: coffee runs down the throat to the stomach and gut, then on into the blood
  { const st = cut(1), u0 = Wd('caffeine', 1), u1 = Wd('gut', 1), u2 = cut(2);
    add({ id: 'S02', at: st, transition: { type: 'dissolve', dur: 0.35 }, note: 'glass torso: gold caffeine stream mouth→stomach→gut→blood',
      draw(lt, d, t, blit) {
        reset(t, { xray: true, body: ['esophagus', 'stomach', 'gut', 'liver', 'heart', 'arteries', 'veins'] });
        const u = lerp(0.04, 0.41, eio(seg(t, u0 - 0.1, u1 + 0.2))) + (0.6 - 0.41) * eio(seg(t, u1 + 0.3, u2));
        CF.group.visible = true; CF.update(t, u); BODY.setFlow(t);
        const c = CF.camFor(u); cam.position.copy(c.from); cam.lookAt(c.to);
        E.render(V.scene, cam, { ...LX, aperture: 0.0006, bloom: 0.35, bloomThreshold: 0.8, focus: c.focus }); blit();
      } });
    cue(st + 0.1, 'whoosh_soft', { gain: 0.35 }); cue(Wd('slipping', 1), 'swallow', { gain: 0.5 }); cue(Wd('blood', 1), 'shimmer', { dur: 1.0, gain: 0.35 });
    for (const k of [0, 0.25, 0.5]) cue(Wd('minutes', 1) + k, 'molecule', { gain: 0.35 }); }

  // 3 · it races (inside an artery, gold motes streaking past)
  { const st = cut(2);
    add({ id: 'S03', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'inside an artery: gold caffeine racing', draw(lt, d, t, blit) {
      const z = -lt * 2.8; VS.update(t * 1.6, z, 0, 0, 0); setMotes(t * 1.6, z, 1);
      cam.position.set(Math.sin(lt * 1.4) * 0.05, 0, z); cam.lookAt(0.08, -0.03, z - 5); E.render(VS.scene, cam, VLOOK); blit();
    } });
    cue(Wd('races', 2), 'whoosh', { gain: 0.5 }); }

  // 4 · … up to your brain (glass head: gold climbs the carotids, the brain lights warm)
  { const st = Wd('brain', 2) - 0.25, end = cut(3);
    add({ id: 'S04', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass head: gold reaches the brain', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['arteries'] });
      const u = lerp(0.84, 1, eio(clamp(lt / (end - st))));
      CF.group.visible = true; CF.update(t, u);
      const look = camMove(V3(0.46, 1.6, 0.78), V3(0.3, 1.68, 0.5), V3(0.005, 1.69, 0.06), eio(clamp(lt / d)));
      render(look, true, { exposure: 0.82, bloom: 0.18, bloomThreshold: 0.88 }); blit();
    } });
    cue(st + 0.1, 'shimmer', { dur: 0.9, gain: 0.4 }); }

  // 5 · adenosine builds up (synapse macro, blue molecules drift in and dock)
  const synCam = (k, which = 'wide', push = 0.12) => { const [f, to] = SY.cam[which]; const p = f.clone().lerp(to, push * k); cam2.position.copy(p); cam2.lookAt(to); return to; };
  const synRender = (to, blit) => { E.render(SY.scene, cam2, { ...SY.look, focus: cam2.position.distanceTo(to) }); blit(); };
  { const st = cut(3), a0 = Wd('adenosine', 3), a1 = Wd('day', 3) + 0.3;
    add({ id: 'S05', at: st, transition: { type: 'zoomblur', dur: 0.35 }, note: 'synapse: blue adenosine fills the parking spots', draw(lt, d, t, blit) {
      SY.update(t, { adenosine: 0.72 * eio(seg(t, a0 - 0.2, a1)), caffeine: 0, crash: 0 });
      synRender(synCam(eio(clamp(lt / d)), 'wide', 0.22), blit);
    } });
    cue(st + 0.05, 'whoosh_soft', { gain: 0.35 }); for (let k = 0; k < 6; k++) cue(a0 + 0.1 + k * ((a1 - a0) / 6), 'molecule', { gain: 0.3 }); }

  // 6 · … making you sleepy (skin face: heavy lids, a yawn)
  { const st = Wd('making', 3) - 0.08, y0 = Wd('sleepy', 3);
    add({ id: 'S06', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'face: sleepy, yawn on "sleepy"', draw(lt, d, t, blit) {
      reset(t); face(H, 'sleepy', 1, t, { yawn: eio(seg(t, y0 - 0.2, y0 + 0.35)) - eio(seg(t, y0 + 0.5, y0 + 0.9)) });
      const look = camMove(V3(0.16, 1.66, 0.62), V3(0.12, 1.66, 0.5), V3(0.005, 1.64, 0.09), eio(clamp(lt / d))); render(look); blit();
    } }); }

  // 7 · BUT caffeine steals the parking spots (cube flip, gold slots in, blue bounces off)
  { const st = cut(4), c0 = Wd('caffeine', 4), c1 = Wd('spots', 4), s0 = Wd('steals', 4);
    add({ id: 'S07', at: st, transition: { type: 'flip', dur: 0.35 }, note: 'synapse: gold caffeine takes the receptors', draw(lt, d, t, blit) {
      SY.update(t, { adenosine: 0.6, caffeine: eio(seg(t, c0, c1)), crash: 0 });
      const k = eio(clamp(lt / d)); const [fw, tw] = SY.cam.wide, [fc, tc] = SY.cam.close;
      const kk = eio(seg(t, s0 - 0.3, s0 + 1.2));
      cam2.position.copy(fw.clone().lerp(tw, 0.12 * k).lerp(fc, kk)); const to = tw.clone().lerp(tc, kk); cam2.lookAt(to); synRender(to, blit);
    } });
    cue(st, 'whoosh', { gain: 0.45 }); cue(s0, 'molecule', { gain: 0.5 }); cue(s0 + 0.3, 'molecule', { gain: 0.4 });
    cue(Wd("adenosine's", 4) + 0.1, 'boing', { gain: 0.25 }); cue(Wd('parking', 4), 'molecule', { gain: 0.4 }); }

  // 8 · your brain never gets the message (glass head: blue held back by gold sparkle)
  { const st = cut(5);
    add({ id: 'S08', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass head: blue adenosine pushed back by gold caffeine', draw(lt, d, t, blit) {
      reset(t, { xray: true }); HFX.update(t, { adenosine: 0.85, caffeine: 1, tighten: 0, crash: 0 });
      const look = camMove(V3(0.2, 1.71, 0.46), V3(0.36, 1.72, 0.78), V3(0, 1.68, 0.02), eo(clamp(lt / d))); render(look, true); blit();
    } });
    cue(st, 'whoosh_soft', { gain: 0.35 }); cue(Wd('never', 5), 'sparkle', { dur: 0.8, gain: 0.3 }); }

  // 9 · … that it's tired (skin: eyes snap wide awake)
  { const st = Wd('that', 5) - 0.08, w = Wd('tired', 5);
    add({ id: 'S09', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'face: sleepy → wide awake on "tired"', draw(lt, d, t, blit) {
      reset(t); const k = eob(seg(t, w - 0.1, w + 0.3)); face(H, { sleepy: 1 - k, alert: k }, 1, t);
      const look = camMove(V3(0.3, 1.66, 0.76), V3(0.22, 1.66, 0.62), V3(0, 1.63, 0.06), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(w, 'sparkle', { dur: 0.7, gain: 0.35 }); }

  // 10 · adrenaline (glass torso: adrenal glands on the kidneys glow orange, hormone streams out)
  { const st = cut(6), r0 = Wd('releases', 6);
    add({ id: 'S10', at: st, transition: { type: 'whip', dur: 0.3 }, note: 'glass torso: adrenals glow orange, adrenaline streams out', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['kidneys', 'heart', 'arteries', 'veins'] });
      const k = eo(seg(t, r0 - 0.1, r0 + 0.5)); ADR.update(Math.max(0, t - r0), k); fastHeart(BODY, t, 72 + 20 * k); BODY.setFlow(t);
      const look = camMove(V3(0.26, 1.36, 1.05), V3(0.2, 1.33, 0.88), V3(0, 1.26, 0.04), eio(clamp(lt / d))); render(look, true); blit();
    } });
    cue(st, 'whoosh', { gain: 0.45 }); cue(r0, 'shimmer', { dur: 1.2, gain: 0.45 }); }

  // 11 · the heart beats faster (heart close-up, double thump speeds up)
  { const st = cut(7), f0 = Wd('faster', 7), end = cut(8);
    const bpmAt = (t) => lerp(78, 118, eio(seg(t, f0 - 0.4, f0 + 0.3)));
    add({ id: 'S11', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'heart close-up: beat speeds up on "faster"', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['heart', 'arteries', 'veins'] }); fastHeart(BODY, t, bpmAt(t)); BODY.setFlow(t);
      const look = camMove(V3(0.16, 1.42, 0.52), V3(0.12, 1.4, 0.42), V3(0.02, 1.37, 0.1), eio(clamp(lt / d))); render(look, true); blit();
    } });
    cue(st + 0.05, 'heartbeat_fast', { dur: f0 - st - 0.1, bpm: 80, gain: 0.5 }); cue(f0 - 0.05, 'heartbeat_fast', { dur: end - f0 + 0.1, bpm: 118, gain: 0.55 }); }

  // 12 · blood vessels in your head tighten (glass head side close: arteries narrow)
  { const st = cut(8), g0 = Wd('tighten', 8);
    add({ id: 'S12', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass head close: brain arteries narrow on "tighten"', draw(lt, d, t, blit) {
      reset(t, { xray: true }); HFX.update(t, { adenosine: 0, caffeine: 0.5, tighten: eio(seg(t, g0 - 0.1, g0 + 0.45)), crash: 0 });
      const k = eio(clamp(lt / d));
      cam.position.copy(lerpV(V3(0.66, 1.64, 0.3), V3(0.5, 1.67, 0.17), k)); const look = lerpV(V3(0, 1.64, 0.07), V3(0, 1.665, 0.07), k); cam.lookAt(look);
      render(look, true); blit();
    } });
    cue(st, 'whoosh_soft', { gain: 0.35 }); cue(g0, 'thud', { gain: 0.3 }); }

  // 13 · it even wakes up your gut (glass belly side view: squeezing waves + warm glow)
  { const st = cut(9), w0 = Wd('wakes', 9);
    add({ id: 'S13', at: st, transition: { type: 'whip', dur: 0.3, dir: -1 }, note: 'glass gut: peristalsis waves + warm glow', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['gut', 'stomach'] }); GM.update(t, eio(seg(t, w0 - 0.1, w0 + 0.9)));
      const look = camMove(V3(-0.66, 1.03, 0.46), V3(-0.55, 1.01, 0.38), V3(-0.08, 1.0, 0.12), eio(clamp(lt / d))); render(look, true); blit();
    } });
    cue(st, 'whoosh', { gain: 0.4 }); cue(w0 + 0.1, 'rumble', { dur: 1.6, gain: 0.5 }); }

  // 14 · … to the bathroom (skin, medium-wide: he looks down at his belly, then glances off, worried)
  { const st = Wd('which', 9) - 0.08, c0 = Wd('coffee', 9), b0 = Wd('bathroom', 9);
    add({ id: 'S14', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'hero medium-wide: looks at belly, then worried glance', draw(lt, d, t, blit) {
      reset(t); const dn = eio(seg(t, c0 - 0.2, c0 + 0.3)) - eio(seg(t, b0 - 0.3, b0)), wor = eob(seg(t, b0 - 0.1, b0 + 0.3));
      face(H, { neutral: 1 - wor, alert: wor }, 1, t, { head: [0.28 * dn, -0.35 * wor, 0], look: [-0.35 * wor, -0.3 * dn] });
      const look = camMove(V3(0.48, 1.54, 1.55), V3(0.38, 1.55, 1.28), V3(0, 1.43, 0.03), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(b0, 'boing', { gain: 0.3 }); }

  // 15 · half-life about five hours (inside the vessel: half the gold motes fade away)
  { const st = cut(10), h0 = Wd('half', 10);
    add({ id: 'S15', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'vessel: half the gold caffeine disappears', draw(lt, d, t, blit) {
      const z = -lt * 0.9; VS.update(t * 0.8, z, 0, 0.15 * eio(seg(t, Wd('five', 10), Wd('hours', 10) + 0.3)), 0);
      setMotes(t * 0.8, z, 1 - 0.5 * eio(seg(t, h0 - 0.05, h0 + 0.7)));
      cam.position.set(Math.sin(lt * 0.6) * 0.06, 0, z); cam.lookAt(0.08, -0.04, z - 5); E.render(VS.scene, cam, VLOOK); blit();
    } });
    cue(h0, 'shimmer', { dur: 0.7, gain: 0.3 }); cue(Wd('five', 10), 'tick', { dur: 1.2, gain: 0.35 }); }

  // 16 · afternoon → bedtime (hero medium: void goes navy, he's still wide awake)
  { const st = cut(11), a0 = Wd('afternoon', 11), b0 = Wd('bedtime', 11);
    add({ id: 'S16', at: st, transition: { type: 'dissolve', dur: 0.35 }, note: 'hero medium: day → night, still wired', draw(lt, d, t, blit) {
      reset(t, { night: eio(seg(t, a0, b0 + 0.3)) }); face(H, 'wired', eio(seg(t, a0, b0)), t);
      const look = camMove(V3(0.34, 1.52, 1.45), V3(0.22, 1.6, 0.94), V3(0, 1.58, 0.05), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(a0, 'whoosh_soft', { dur: 0.8, gain: 0.3 }); cue(b0, 'tick', { dur: 0.9, gain: 0.35 }); }

  // 17 · THEN when it wears off (cube flip; night; glass head: gold sparkle drains away)
  { const st = cut(12), w0 = Wd('wears', 12);
    add({ id: 'S17', at: st, transition: { type: 'flip', dur: 0.35, dir: -1 }, note: 'glass head at night: caffeine fades', draw(lt, d, t, blit) {
      reset(t, { xray: true, night: 1 }); HFX.update(t, { adenosine: 0.35, caffeine: 1 - eio(seg(t, w0, w0 + 0.9)), tighten: 0, crash: 0 });
      const look = camMove(V3(0.36, 1.68, 0.7), V3(0.28, 1.68, 0.56), V3(0, 1.68, 0.03), eio(clamp(lt / d))); render(look, true); blit();
    } });
    cue(st, 'whoosh', { gain: 0.45 }); }

  // 18 · all that adenosine hits your brain at once (synapse: blue flood)
  { const st = Wd('all', 12) - 0.08, h0 = Wd('hits', 12);
    add({ id: 'S18', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'synapse: caffeine leaves, adenosine floods every spot', draw(lt, d, t, blit) {
      SY.update(t, { adenosine: 0.6, caffeine: 1, crash: eio(seg(t, h0 - 0.4, h0 + 0.6)) });
      synRender(synCam(eio(clamp(lt / d)), 'wide', 0.3), blit);
    } });
    for (let k = 0; k < 5; k++) cue(h0 + k * 0.08, 'molecule', { gain: 0.45 }); cue(Wd('once', 12), 'thud', { gain: 0.4 }); }

  // 19 · the crash … another cup (night face drops, then the mug floats back and morning returns = loop to frame 0)
  { const st = cut(13), c0 = Wd('crash', 13), m0 = Wd('another', 13), end = T.dur;
    add({ id: 'S19', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'crash, then the mug floats back to the lips (loop)', draw(lt, d, t, blit) {
      const back = eio(seg(t, m0 - 0.2, end - 0.15));                    // 0 crash … 1 = the S01 opening frame
      reset(t, { night: 1 - back });
      const cr = eio(seg(t, c0 - 0.1, c0 + 0.4)) * (1 - back);
      face(H, { crash: cr, sleepy: 1 - cr }, cr > 0.01 ? 1 : 0.75, t, { jaw: 0.3 * back, head: [0.05 * back, 0.06 * back, 0], look: [0, -0.12 * back], blink: false });
      mugPose(t, back, back);
      const k = eio(clamp(lt / (end - st)));
      cam.position.copy(lerpV(V3(-0.2, 1.63, 0.68), C1a, k)); cam.lookAt(C1look); render(C1look); blit();
    } });
    cue(c0, 'thud', { gain: 0.35 }); cue(m0, 'pour', { dur: 0.9, gain: 0.35 }); cue(end - 0.5, 'sip', { gain: 0.45 }); }

  return { shots: S, cues: CUES };
}
