// WHAT A HOT CHILI PEPPER DOES TO YOUR BODY — v2 engine, MPFB hero + glass head + synapse macro.
// Colour = meaning: red = capsaicin / burning heat, orange-red pulsing nerves = the "fire alarm", fiery void = "on fire",
// blue = water, white = milk proteins. Loops: the last frame = the first (chili at his lips, about to bite, sky-blue day).
// cut(i) = just before line i, Wd('word', i) = when that word is said.
import * as THREE from 'three';
import { clamp, lerp, seg, eo, eio, eob } from './core/lib.js';
import { L, Wd, T } from './core/timing.js';
import { camera } from './core/engine.js';
import * as SETS from './core/sets.js';
import { A } from './core/assets.js';
import { heroMan } from './core/hero.js';
import { chiliPepper, chiliAtLips } from './core/chili_props.js';
import { chiliFX } from './core/chili_fx.js';
import { beerGlass, glassAtLips } from './core/beer_props.js';
import { coffeeMug, mugAtLips } from './core/coffee_props.js';
import { synapseScene } from './core/synapse.js';
import { face, voidMood } from './core/moods.js';

const ANAT = ['brain', 'skull', 'tongue', 'softpalate', 'nerves', 'carotid', 'circle', 'aca', 'mca', 'basilar'];
export const PRELOAD = { models: { hero: 'assets/models/hero_male.glb' }, hdri: { studio: 'assets/hdri/studio_small_09_2k.hdr' },
  obj: Object.fromEntries(ANAT.map((k) => [k, `assets/anatomy/${k}.obj`])) };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const lerpV = (a, b, k) => a.clone().lerp(b, k);
const CAP_PAL = { C: '#FF3B1F', N: '#C8140A', O: '#FFB08A', bond: '#FFD6C8' };   // capsaicin (red)
const WATER_PAL = { C: '#3FA9F5', N: '#1F6FE0', O: '#9ED8FF', bond: '#D6EEFF' };  // water (blue)
const MILK_PAL = { C: '#FFFDF6', N: '#F1E9D8', O: '#FFFFFF', bond: '#FFFFFF' };   // milk proteins (white)

export function buildShots(E) {
  const S = [], CUES = [], add = (o) => (S.push(o), o), cue = (t, type, o = {}) => CUES.push({ t: +Math.max(0, t).toFixed(3), type, ...o });
  const cut = (i) => (i === 0 ? 0 : L(i) - 0.08);
  const cam = camera(28), cam2 = camera(34);

  // ── the world ──────────────────────────────────────────────────────────
  const V = SETS.studioVoid(A.env.studio, '#5BC4F0');
  const H = heroMan(A.models.hero, A); V.scene.add(H.group); V.scene.add(H.anatomy.group);   // heroMan does not parent its realHead
  const FX = chiliFX(H, V.scene);
  const C = chiliPepper(); V.scene.add(C.group);
  const M = coffeeMug(); V.scene.add(M.group);
  const GW = beerGlass({ beer: '#3FA4EC', foam: '#9FD8FF', foamH: 0, opacity: 0.3, glow: 0.12, bubbles: false, topRough: 0.08 }); V.scene.add(GW.group);
  const GM = beerGlass({ beer: '#F4F1EA', foam: '#FBFAF6', foamH: 0, opacity: 1, glow: 0.06, bubbles: false, topRough: 0.35 }); V.scene.add(GM.group);
  const SY = synapseScene(E, A);
  window.__D = { H, FX, C, V, M, GW, GM, SY };

  // ── looks ──────────────────────────────────────────────────────────────
  const LOOK = { aperture: 0.0015, maxblur: 0.006, bloom: 0.12, bloomThreshold: 0.9, vignette: 0.28, grain: 0.012, warm: 0.03 };
  const LX = { aperture: 0.0008, maxblur: 0.005, bloom: 0.3, bloomThreshold: 0.78, vignette: 0.28, grain: 0.01 };
  const LHEAD = { exposure: 0.82, bloom: 0.2, bloomThreshold: 0.86 };
  let mood = {};
  const DBG = (new URLSearchParams(location.search).get('cam') || '').split(',').map(Number);
  const render = (target, xray = false, extra = {}) => (DBG.length === 6 && (cam.position.set(DBG[0], DBG[1], DBG[2]), cam.lookAt(DBG[3], DBG[4], DBG[5]), target = V3(DBG[3], DBG[4], DBG[5])), E.render(V.scene, cam, { ...(xray ? LX : LOOK), ...mood, focus: cam.position.distanceTo(target), ...extra }));
  const camMove = (a, b, look, k) => { cam.position.copy(lerpV(a, b, k)); cam.lookAt(look); return look; };
  const synRender = (to, blit) => { E.render(SY.scene, cam2, { ...SY.look, focus: cam2.position.distanceTo(to) }); blit(); };

  /** per-frame reset: skin hero, props + effects hidden, day void (heat 0..1 = fiery void) */
  const reset = (t, { xray = false, heat = 0 } = {}) => {
    H.group.visible = true; H.pose({}); H.setXray(xray); H.anatomy.reset(); H.anatomy.boneMat.opacity = 0.1;
    FX.reset(t);
    C.group.visible = M.group.visible = GW.group.visible = GM.group.visible = false; C.setBite(0);
    mood = voidMood(V, 0, heat) || {};
  };

  // ── mouth point in head-bone space (follows the head when it tips) ──
  const HB = H.B('head'); H.pose({}); H.group.updateMatrixWorld(true);
  const MOUTH_L = HB.worldToLocal(V3(0, 1.598, 0.132));
  const lipsPt = () => { HB.updateWorldMatrix(true, false); return HB.localToWorld(MOUTH_L.clone()); };

  // ── the chili in his right hand: up 0 = held at the chest … 1 = end at his lips; bite = fraction bitten off ──
  const CREST = V3(-0.12, 1.2, 0.3), CDIR = V3(0.45, 0.55, -0.7).normalize();
  const QREST = new THREE.Quaternion().setFromUnitVectors(V3(1, 0, 0), V3(0.25, 0.75, 0.3).normalize());
  const chiliPose = (up, bite, inside = 0.006) => {
    C.group.visible = true; C.setBite(bite);
    chiliAtLips(C, lipsPt(), CDIR, 0, inside);
    if (up < 1) { const k = eio(clamp(up)), qL = C.group.quaternion.clone(), pL = C.group.position.clone();
      C.group.quaternion.copy(QREST).slerp(qL, k); C.group.position.copy(CREST).lerp(pL, k); }
    H.holdR(C.group, C.GRIP, { curl: 0.75, thumb: 0.8 });
  };
  // shot 1 pose (also the loop's last frame): chili tip between the open lips, filmed from his RIGHT (hand at the lips)
  const C1a = V3(-0.36, 1.62, 0.95), C1b = V3(-0.3, 1.61, 0.8), C1look = V3(-0.03, 1.58, 0.1);
  const JAW_OPEN = 1.0;

  // ── the coffee mug (real heat) ──
  const MLIPS = V3(0, 1.585, 0.125), MREST = V3(0.02, 1.13, 0.34), MYAW = -2.44;
  const MGRIP = { hole: V3(M.R + 0.012, 0.05, 0), f: V3(0, 0, -1), s: V3(0, 1, 0) };
  const mugPose = (t, up, tip, steam = 1) => {
    M.group.visible = true; up = clamp(up);
    const front = V3(0.02, 1.42, 0.34);
    const a = lerpV(MREST, front, eio(clamp(up / 0.7))), b = lerpV(a, MLIPS.clone().add(V3(0, -0.055, 0.075)), eio(clamp((up - 0.5) / 0.5)));
    M.group.rotation.set(-0.25 * up, MYAW, 0, 'XYZ'); M.group.position.copy(b).sub(V3(0, M.H * 0.5, 0));
    if (up > 0.6) {
      const k = clamp((up - 0.6) / 0.4), saved = M.group.position.clone(), sx = M.group.rotation.x;
      mugAtLips(M, MLIPS, 0.3 + 0.42 * tip, MYAW);
      M.group.position.lerpVectors(saved, M.group.position, eio(k));
      M.group.rotation.set(lerp(sx, M.group.rotation.x, eio(k)), MYAW, 0, 'XYZ');
    }
    M.setLevel(0.74); M.setSteam(t, steam * (1 - 0.85 * up));
    H.holdR(M.group, MGRIP);
  };

  // ── a glass (water / milk) in his right hand, sipped from his LEFT side (raised arm stays behind the glass) ──
  const GREST = V3(0.02, 1.08, 0.33), GYAW = -2.44;
  const glassPose = (G, t, up, tip) => {
    G.group.visible = true; up = clamp(up);
    const front = V3(0.02, 1.36, 0.34);
    G.group.rotation.set(-0.12 * up, GYAW, 0, 'XYZ'); G.group.position.copy(lerpV(GREST, front, eio(clamp(up / 0.7))));
    if (up > 0.55) {
      const k = clamp((up - 0.55) / 0.45), saved = G.group.position.clone(), sx = G.group.rotation.x;
      glassAtLips(G, lipsPt().add(V3(0, -0.017, 0.012)), lerp(0.35, 0.95, tip), GYAW);
      G.group.position.lerpVectors(saved, G.group.position, eio(k));
      G.group.rotation.set(lerp(sx, G.group.rotation.x, eio(k)), GYAW, 0, 'XYZ');
    }
    G.setLevel(0.75 - 0.08 * tip); G.update(t);
    H.holdR(G.group, G.GRIP, { curl: 0.42, thumb: 0.7 });
  };
  const sipFace = (t, tip, base, extra = {}) => face(H, base, 1, t, { jaw: 0.25 * tip, head: [-0.2 * tip, -0.04 * tip, 0], look: [0, -0.15 * (1 - tip)], blink: false, ...extra });
  const G1a = V3(0.5, 1.52, 1.12), G1b = V3(0.42, 1.6, 0.78), G1look = V3(0.01, 1.5, 0.12);

  // the burning reaction, shared by the face shots: burn 0..1, panting jaw
  const pant = (t, k) => 0.35 * k * (0.5 + 0.5 * Math.sin(t * 11));
  const burnFace = (t, k, extra = {}) => face(H, { neutral: 1 - k + 1e-3, burn: k }, 1, t, { jaw: pant(t, k), ...extra });
  const symptoms = (t, { sweat = 0, flush = 0, tears = 0, glow = 0 } = {}) => {
    FX.sweat(t, sweat); FX.flush(flush); FX.tears(t, tears); FX.mouth(glow, lipsPt().add(V3(0, -0.004, 0.012)));
  };

  // 1 · IF YOU BITE into a hot chili pepper (mid-bite at frame 0: crunch, the chili pulls away bitten, he chews)
  { const b0 = Wd('bite', 0), p0 = Wd('pepper', 0), end = cut(1), bt = b0 + 0.14;
    add({ id: 'S01', at: 0, note: 'mid-bite: crunch on "bite", bitten chili pulls away, chewing', draw(lt, d, t, blit) {
      reset(t);
      const close = eio(seg(t, b0 - 0.05, bt)), away = eio(seg(t, bt + 0.05, bt + 0.6)), chew = clamp((t - bt - 0.15) / 0.2);
      const jaw = JAW_OPEN * (1 - close) + chew * 0.22 * (0.5 + 0.5 * Math.sin((t - bt) * 13));
      const hot = eio(seg(t, p0 - 0.2, end));
      face(H, { neutral: 1 - hot + 1e-3, alert: hot }, 1, t, { jaw, look: [0, -0.08 * (1 - away)], blink: t > bt + 0.3 });
      chiliPose(1 - 0.5 * away, t >= bt ? 0.2 : 0, lerp(0.014, 0.004, close));
      const look = camMove(C1a, C1b, C1look, eio(clamp(lt / end))); render(look); blit();
    } });
    cue(bt - 0.04, 'crunch', { gain: 0.55 }); cue(bt + 0.4, 'crunch', { gain: 0.3 }); }

  // 2 · a chemical called capsaicin GRABS the heat sensors (synapse macro: red capsaicin docks into every receptor)
  { const st = cut(1), c0 = Wd('capsaicin', 1), g0 = Wd('grabs', 1), s0 = Wd('sensors', 1);
    add({ id: 'S02', at: st, transition: { type: 'zoomblur', dur: 0.35 }, note: 'synapse: red capsaicin docks into the heat receptors', draw(lt, d, t, blit) {
      SY.recolorBlocker(CAP_PAL, '#FF2A10'); SY.recolor(WATER_PAL, '#3E7BFF');
      SY.update(t, { caffeine: lerp(0.06, 0.18, eio(seg(t, st, c0 + 0.3))) + 0.82 * eio(seg(t, g0 - 0.15, s0 + 0.35)) });
      const k = eio(clamp(lt / d)), kk = eio(seg(t, g0, s0 + 0.5)); const [fw, tw] = SY.cam.wide, [fc, tc] = SY.cam.close;
      cam2.position.copy(fw.clone().lerp(tw, 0.1 * k).lerp(fc, 0.55 * kk)); const to = tw.clone().lerp(tc, 0.55 * kk); cam2.lookAt(to); synRender(to, blit);
    } });
    cue(st + 0.05, 'whoosh_soft', { gain: 0.35 }); for (let k = 0; k < 5; k++) cue(g0 + k * 0.13, 'molecule', { gain: 0.38 }); }

  // 3 · … on your tongue (glass head, low 3/4: the tongue glows red-hot)
  { const st = Wd('on', 1) - 0.08, t0 = Wd('tongue', 1);
    add({ id: 'S03', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass head: tongue glows red-hot', draw(lt, d, t, blit) {
      reset(t, { xray: true }); face(H, 'alert', 1, t, { jaw: 0.25, blink: false });
      FX.head(t, { tongue: eio(seg(t, st, t0 + 0.3)) });
      const look = camMove(V3(0.44, 1.56, 0.46), V3(0.37, 1.57, 0.4), V3(0, 1.6, 0.07), eio(clamp(lt / d))); render(look, true, LHEAD); blit();
    } });
    cue(t0 - 0.1, 'sizzle', { dur: 0.9, gain: 0.3 }); }

  // 4 · these sensors normally only fire for REAL HEAT (a steaming mug at his lips: sip, then he flinches)
  { const st = cut(2), f0 = Wd('fire', 2), h0 = Wd('heat', 2), end = cut(3);
    add({ id: 'S04', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'hot coffee sip, flinch on "heat"', draw(lt, d, t, blit) {
      reset(t);
      const tip = eio(seg(t, st + 0.2, f0 + 0.2)) * (1 - eio(seg(t, h0 - 0.25, h0 + 0.05))), fl = eob(seg(t, h0 - 0.25, h0 + 0.2));
      const up = 1 - 0.3 * fl;
      face(H, { neutral: 1 - fl + 1e-3, burn: fl }, 1, t, { jaw: 0.3 * tip, head: [0.04 * tip - 0.12 * fl, 0.06 - 0.1 * fl, 0], look: [0, -0.12 * (1 - fl)], blink: false });
      mugPose(t, up, tip, 3);
      const look = camMove(V3(-0.32, 1.6, 0.98), V3(-0.27, 1.6, 0.84), V3(-0.03, 1.57, 0.08), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(f0 - 0.1, 'sip', { gain: 0.45 }); cue(h0 - 0.1, 'sizzle', { dur: 0.6, gain: 0.3 }); cue(h0 - 0.15, 'whoosh_soft', { gain: 0.3 }); }

  // 5 · so they send a FIRE ALARM straight to your BRAIN (glass head side: nerves flash orange-red, brain lights red)
  { const st = cut(3), f0 = Wd('fire', 3), b0 = Wd('brain', 3);
    add({ id: 'S05', at: st, transition: { type: 'whip', dur: 0.3 }, note: 'glass head: nerve alarm flashes, brain glows red', draw(lt, d, t, blit) {
      reset(t, { xray: true }); face(H, 'alert', 1, t, { jaw: 0.2, blink: false });
      const n = eio(seg(t, st + 0.1, f0 + 0.2)), br = eio(seg(t, b0 - 0.25, b0 + 0.35));
      FX.head(t, { tongue: 1, nerves: n, alarm: eio(seg(t, f0 - 0.1, f0 + 0.3)), brain: br });
      const look = camMove(V3(0.6, 1.62, 0.42), V3(0.52, 1.66, 0.42), V3(0, 1.655, 0.08), eio(clamp(lt / d))); render(look, true, LHEAD); blit();
    } });
    cue(st, 'whoosh', { gain: 0.4 }); cue(Wd('alarm', 3) - 0.05, 'alarm', { dur: 1.3, gain: 0.22 }); cue(b0, 'shimmer', { dur: 0.8, gain: 0.35 }); }

  // 6 · your brain thinks your mouth is ON FIRE (face close: burn face, mouth glows, the void turns fiery)
  { const st = cut(4), m0 = Wd('mouth', 4), f0 = Wd('fire', 4);
    add({ id: 'S06', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'face: burn expression, fiery void on "fire"', draw(lt, d, t, blit) {
      const b = eio(seg(t, st + 0.1, m0 + 0.2)), h = eio(seg(t, f0 - 0.2, f0 + 0.35));
      reset(t, { heat: h }); burnFace(t, b);
      symptoms(t, { glow: 0.4 * b + 0.6 * h, flush: 0.15 * b });
      const look = camMove(V3(0.18, 1.66, 0.66), V3(0.15, 1.65, 0.55), V3(0, 1.635, 0.09), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(m0, 'sizzle', { dur: 1.2, gain: 0.35 }); cue(f0 - 0.05, 'whoosh', { gain: 0.35 }); }

  // 7 · so you start SWEATING to cool down (forehead: beads of sweat appear)
  { const st = cut(5), s0 = Wd('sweating', 5), end = Wd('your', 5) - 0.08;
    add({ id: 'S07', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'forehead: sweat beads appear', draw(lt, d, t, blit) {
      reset(t, { heat: 0.7 }); burnFace(t, 1);
      symptoms(t, { sweat: eio(seg(t, s0 - 0.2, end)), flush: 0.2, glow: 0.35 });
      const look = camMove(V3(-0.2, 1.74, 0.62), V3(-0.16, 1.73, 0.5), V3(0, 1.7, 0.08), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(s0, 'shimmer', { dur: 1.0, gain: 0.3 }); }

  // 8 · your face TURNS RED (front 3/4: the flush spreads over the cheeks)
  { const st = Wd('your', 5) - 0.08, f0 = Wd('face', 5), r0 = Wd('red', 5);
    add({ id: 'S08', at: st, transition: { type: 'dissolve', dur: 0.25 }, note: 'face flushes red', draw(lt, d, t, blit) {
      reset(t, { heat: 0.3 }); burnFace(t, 1);
      symptoms(t, { sweat: 1, flush: 0.2 + 0.8 * eio(seg(t, f0 - 0.1, r0 + 0.35)), glow: 0.25 });
      const look = camMove(V3(0.22, 1.66, 0.78), V3(0.17, 1.66, 0.64), V3(0, 1.65, 0.08), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(f0, 'slide', { dur: 0.7, gain: 0.25 }); }

  // 9 · and your EYES WATER (eye + cheek close-up: a tear wells and rolls down)
  { const st = Wd('and', 5) - 0.08, e0 = Wd('eyes', 5);
    add({ id: 'S09', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'tears well up and roll down the cheek', draw(lt, d, t, blit) {
      reset(t, { heat: 0.3 }); burnFace(t, 0.8, { jit: 0 });
      symptoms(t, { sweat: 1, flush: 1, tears: eio(seg(t, e0 - 0.1, cut(6) + 0.2)) });
      const look = camMove(V3(-0.13, 1.675, 0.36), V3(-0.11, 1.67, 0.31), V3(-0.028, 1.66, 0.1), eio(clamp(lt / d))); render(look, false, { aperture: 0.0022 }); blit();
    } });
    cue(e0 + 0.3, 'plop', { gain: 0.2 }); }

  // 10 · BUT WATER barely helps (cube flip; he gulps water — and is still burning)
  { const st = cut(6), w0 = Wd('water', 6), h0 = Wd('helps', 6);
    add({ id: 'S10', at: st, transition: { type: 'flip', dur: 0.35 }, note: 'gulps water, still burning', draw(lt, d, t, blit) {
      reset(t, { heat: 0.3 });
      const tip = 1 - eio(seg(t, Wd('barely', 6) - 0.1, h0 + 0.1)), up = 1 - 0.45 * eio(seg(t, h0 - 0.1, h0 + 0.4));
      if (tip > 0.02) sipFace(t, tip, { burn: 0.6, neutral: 0.4 }); else burnFace(t, 1);
      glassPose(GW, t, up, tip);
      symptoms(t, { sweat: 1, flush: 0.9, tears: 1, glow: 0.3 * (1 - tip) });
      const look = camMove(G1a, G1b, G1look, eio(clamp(lt / d))); render(look); blit();
    } });
    cue(st + 0.05, 'gulp', { gain: 0.45 }); cue(w0 + 0.3, 'swallow', { gain: 0.4 }); }

  // 11 · because capsaicin doesn't dissolve in water (synapse: blue water drifts past, the red capsaicin stays put)
  { const st = Wd('because', 6) - 0.08, c0 = Wd('capsaicin', 6), d0 = Wd('dissolve', 6);
    add({ id: 'S11', at: st, transition: { type: 'zoomblur', dur: 0.35 }, note: 'synapse: water drifts past, capsaicin stays docked', draw(lt, d, t, blit) {
      SY.recolorBlocker(CAP_PAL, '#FF2A10'); SY.recolor(WATER_PAL, '#3E7BFF');
      SY.update(t, { caffeine: 1, crowd: 0.85 * eio(seg(t, st, c0 + 0.4)) });
      const k = eio(clamp(lt / d)), kk = eio(seg(t, d0 - 0.2, d0 + 0.6)); const [fw, tw] = SY.cam.wide, [fc, tc] = SY.cam.close;
      cam2.position.copy(fw.clone().lerp(tw, 0.12 * k).lerp(fc, 0.2 * kk)); const to = tw.clone().lerp(tc, 0.2 * kk).add(V3(0, 0.25, 0)); cam2.lookAt(to); synRender(to, blit);
    } });
    cue(st + 0.05, 'whoosh_soft', { gain: 0.35 }); cue(c0, 'bubbles', { dur: 1.4, gain: 0.3 }); cue(d0 + 0.1, 'boing', { gain: 0.2 }); }

  // 12 · MILK works much better (milk sip; the burn melts into relief on "better")
  { const st = cut(7), m0 = Wd('milk', 7), b0 = Wd('better', 7);
    add({ id: 'S12', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'milk sip, burn → relief', draw(lt, d, t, blit) {
      const tip = eio(seg(t, st, m0 + 0.15)) * (1 - eio(seg(t, b0 - 0.3, b0 + 0.05))), up = 1 - 0.45 * eio(seg(t, b0 - 0.1, b0 + 0.5));
      const rel = eio(seg(t, b0 - 0.1, b0 + 0.5));
      reset(t, { heat: 0.3 * (1 - rel) });
      if (tip > 0.02) sipFace(t, tip, { burn: 0.5, neutral: 0.5 }); else face(H, { burn: 1 - rel + 1e-3, relief: rel }, 1, t, { jaw: pant(t, 1 - rel) });
      glassPose(GM, t, up, tip);
      symptoms(t, { sweat: 1 - 0.3 * rel, flush: 0.9 - 0.4 * rel, tears: 1 - 0.4 * rel });
      const look = camMove(G1a, G1b, G1look, eio(clamp(lt / d))); render(look); blit();
    } });
    cue(m0 - 0.05, 'sip', { gain: 0.5 }); cue(m0 + 0.3, 'swallow', { gain: 0.4 }); cue(b0 + 0.1, 'sparkle', { dur: 0.6, gain: 0.25 }); }

  // 13 · because its proteins help WASH the capsaicin AWAY (synapse: white milk proteins sweep in, capsaicin lets go)
  { const st = Wd('because', 7) - 0.08, w0 = Wd('wash', 7), a0 = Wd('away', 7);
    add({ id: 'S13', at: st, transition: { type: 'zoomblur', dur: 0.35 }, note: 'synapse: milk proteins pull the capsaicin away', draw(lt, d, t, blit) {
      SY.recolorBlocker(CAP_PAL, '#FF2A10'); SY.recolor(MILK_PAL, '#FFF4E0');
      SY.update(t, { caffeine: 1, crowd: 0.9 * eio(seg(t, st, Wd('proteins', 7) + 0.4)), crash: 0.55 * eio(seg(t, w0 - 0.25, a0 + 0.5)), flood: 0 });
      synRender((() => { const [f, to] = SY.cam.wide; cam2.position.copy(f.clone().lerp(to, 0.1 + 0.12 * eio(clamp(lt / d)))); cam2.lookAt(to); return to; })(), blit);
    } });
    cue(st + 0.05, 'whoosh_soft', { gain: 0.35 }); cue(w0, 'slide', { dur: 1.0, gain: 0.35 }); for (let k = 0; k < 4; k++) cue(w0 + 0.2 + k * 0.15, 'molecule', { gain: 0.3 }); }

  // 14 · and the funny part? (glass head 3/4: the red-hot tongue cools back to pink)
  { const st = cut(8), f0 = Wd('funny', 8);
    add({ id: 'S14', at: st, transition: { type: 'whip', dur: 0.3 }, note: 'glass head: tongue cools back to normal', draw(lt, d, t, blit) {
      reset(t, { xray: true }); face(H, 'relief', 0.6, t, { blink: false });
      const c = eio(seg(t, st + 0.1, f0 + 0.6)); FX.head(t, { tongue: 1 - c, nerves: 0.4 * (1 - c), brain: 0.3 * (1 - c) });
      const look = camMove(V3(0.36, 1.6, 0.6), V3(0.3, 1.62, 0.5), V3(0, 1.625, 0.07), eio(clamp(lt / d))); render(look, true, LHEAD); blit();
    } });
    cue(st, 'whoosh', { gain: 0.35 }); cue(f0, 'shimmer', { dur: 0.9, gain: 0.3 }); }

  // 15 · your mouth never got any hotter at all (calm face; then the chili comes back up for another bite = frame 0)
  { const st = Wd('your', 8) - 0.08, h0 = Wd('hotter', 8), end = T.dur;
    add({ id: 'S15', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'calm, smiling; chili rises back to the lips (loop)', draw(lt, d, t, blit) {
      reset(t);
      const back = eio(seg(t, h0 - 0.1, end - 0.15)), open = eio(seg(t, end - 0.7, end - 0.05));
      face(H, { relief: 1 - back + 1e-3, neutral: back }, 1, t, { jaw: JAW_OPEN * open, look: [0, -0.08 * back], blink: t < end - 0.8 });
      chiliPose(lerp(0.0, 1, back), 0, lerp(0.004, 0.014, open));
      const kc = eio(seg(t, h0 - 0.3, end - 0.05));
      cam.position.copy(lerpV(V3(-0.42, 1.6, 1.2), C1a, kc)); const lk = lerpV(V3(-0.02, 1.55, 0.1), C1look, kc); cam.lookAt(lk); render(lk); blit();
    } });
    cue(h0 - 0.1, 'whoosh_soft', { gain: 0.25 }); }

  return { shots: S, cues: CUES };
}
