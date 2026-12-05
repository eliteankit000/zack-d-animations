// WHAT HAPPENS TO YOUR BODY WHEN YOU PULL AN ALL-NIGHTER — v2 engine, MPFB hero + glass x-ray head.
// Colour = meaning: blue = adenosine (sleep pressure), gold = the body clock, amber = cortisol,
// dark blots = brain patches "nodding off", teal = the sleep wash (glymphatic fluid), brown = brain waste, navy = night.
// cut(i) = just before line i, Wd('word', i) = when that word is said. Loops: last frame = first frame (dozing at night).
import * as THREE from 'three';
import { clamp, lerp, seg, eo, eio, eob } from './core/lib.js';
import { L, Wd, T } from './core/timing.js';
import { camera } from './core/engine.js';
import * as SETS from './core/sets.js';
import { A } from './core/assets.js';
import { heroMan } from './core/hero.js';
import { bodyAnatomy } from './core/anatomy_body.js';
import { synapseScene } from './core/synapse.js';
import { adrenalineFX, fastHeart } from './core/adrenaline.js';
import { face, voidMood } from './core/moods.js';
import { headFX } from './core/head_fx.js';

const ANAT = ['heartwall', 'brain', 'skull', 'mandible', 'tongue', 'softpalate', 'nerves', 'carotid', 'circle', 'aca', 'mca', 'basilar',
  'heart', 'liver', 'stomach', 'smallint', 'largeint', 'kidneyR', 'kidneyL', 'esophagus', 'trachea',
  'ribcage', 'spine', 'pelvis', 'arteries_all', 'veins_all', 'adrenals'];
export const PRELOAD = { models: { hero: 'assets/models/hero_male.glb' }, hdri: { studio: 'assets/hdri/studio_small_09_2k.hdr' },
  obj: Object.fromEntries(ANAT.map((k) => [k, `assets/anatomy/${k}.obj`])) };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const lerpV = (a, b, k) => a.clone().lerp(b, k);
const bump = (x) => Math.sin(Math.PI * clamp(x));

const CLOCK = '#FFC24A', CORT = '#FFB21A', FLUID = '#2FE6D2', WASTE = '#B9842A', SCAN = '#8CFFC4';

function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.22, 'rgba(255,255,255,0.6)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}

// soft round dots with a per-point alpha (aA), size in world metres
function dotPoints(n, color, size) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(n), 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.NormalBlending,
    uniforms: { uCol: { value: new THREE.Color(color) }, uSize: { value: size }, uH: { value: 1920 } },
    vertexShader: /* glsl */`uniform float uSize, uH; attribute float aA; varying float vA;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = max(1.0, uSize * projectionMatrix[1][1] * uH * 0.5 / -mv.z); vA = aA; }`,
    fragmentShader: /* glsl */`uniform vec3 uCol; varying float vA;
      void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0 || vA < 0.002) discard;
        float a = exp(-r * 2.5) * (1.0 - r); vec3 c = uCol * (0.75 + 0.6 * exp(-r * 10.0)); gl_FragColor = vec4(c, min(1.0, a * 1.4) * vA); }`,
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 10;
  const vH = new THREE.Vector2(); p.onBeforeRender = (r) => { r.getDrawingBufferSize(vH); m.uniforms.uH.value = vH.y; };
  return p;
}

// a simple wall clock (white face, dark rim, 12 ticks, hour + minute hands); face looks along +z
function wallClock() {
  const g = new THREE.Group(), R = 0.085;
  const faceM = new THREE.MeshStandardMaterial({ color: '#F4F1EA', roughness: 0.45, emissive: '#FFF6E0', emissiveIntensity: 0.25 });
  const dark = new THREE.MeshStandardMaterial({ color: '#1C2230', roughness: 0.35, metalness: 0.3 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.012, 64), faceM); disc.rotation.x = Math.PI / 2; g.add(disc);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.009, 16, 64), dark); rim.position.z = 0.004; g.add(rim);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, big = i % 3 === 0;
    const tk = new THREE.Mesh(new THREE.BoxGeometry(big ? 0.006 : 0.003, big ? 0.016 : 0.01, 0.003), dark);
    tk.position.set(Math.sin(a) * R * 0.82, Math.cos(a) * R * 0.82, 0.008); tk.rotation.z = -a; g.add(tk); }
  const hand = (len, w) => { const p = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.003), dark); m.position.y = len * 0.4; p.add(m); p.position.z = 0.011; g.add(p); return p; };
  const hourH = hand(0.045, 0.007), minH = hand(0.066, 0.004);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.006, 16), dark); pin.rotation.x = Math.PI / 2; pin.position.z = 0.014; g.add(pin);
  return { group: g, setTime(h) { minH.rotation.z = -(h % 1) * Math.PI * 2; hourH.rotation.z = -((h % 12) / 12) * Math.PI * 2; } };
}

export function buildShots(E) {
  const S = [], CUES = [], add = (o) => (S.push(o), o), cue = (t, type, o = {}) => CUES.push({ t: +Math.max(0, t).toFixed(3), type, ...o });
  const cut = (i) => (i === 0 ? 0 : L(i) - 0.08);
  const cam = camera(28), cam2 = camera(34);
  const GT = glowTex();

  // ── the world ──────────────────────────────────────────────────────────
  const V = SETS.studioVoid(A.env.studio, '#5BC4F0');
  const H = heroMan(A.models.hero, A); V.scene.add(H.group); V.scene.add(H.anatomy.group);   // heroMan does not parent its realHead
  const BODY = bodyAnatomy(A); V.scene.add(BODY.group);
  const ADR = adrenalineFX(A, BODY, { color: CORT, hot: '#FFE38A' });
  const HFX = headFX(H);
  const SY = synapseScene(E, A);
  const CK = wallClock(); V.scene.add(CK.group);

  // head-bone points (follow the head when it drops)
  const HB = H.B('head'); H.pose({}); H.group.updateMatrixWorld(true);
  const inHead = (L0) => { HB.updateWorldMatrix(true, false); return HB.localToWorld(L0.clone()); };
  const SCN_L = HB.worldToLocal(V3(0, 1.662, 0.04));

  // body clock (suprachiasmatic nucleus in the hypothalamus): a gold pulsing light
  const scn = new THREE.Group(); V.scene.add(scn);
  const scnCore = new THREE.Mesh(new THREE.SphereGeometry(0.005, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(CLOCK).multiplyScalar(1.4), transparent: true, depthTest: false, toneMapped: false }));
  const scnHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GT, color: CLOCK, transparent: true, depthTest: false, depthWrite: false }));
  scnCore.renderOrder = scnHalo.renderOrder = 12; scn.add(scnCore, scnHalo);
  const setClockGlow = (t, k, rate = 1) => {
    scn.visible = k > 0.002; if (!scn.visible) return; const p = inHead(SCN_L), th = 0.5 + 0.5 * Math.sin(t * 6 * rate);
    scnCore.position.copy(p); scnHalo.position.copy(p); scnCore.material.opacity = 0.8 * k;
    scnHalo.material.opacity = 0.7 * k * (0.6 + 0.4 * th); scnHalo.scale.setScalar(0.03 + 0.05 * k + 0.015 * th * k);
  };

  // brain-local effects (BodyParts3D mm frame, child of the brain's parent → follow the head)
  const BR = H.anatomy.parts.brain, BX = new THREE.Group(); BR.parent.add(BX); BX.position.copy(BR.position);
  const bv = []; BR.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position, n = o.geometry.attributes.normal;
    for (let i = 0; i < p.count; i += 5) bv.push([p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)]); });
  const bb = new THREE.Box3(); for (const v of bv) bb.expandByPoint(V3(v[0], v[1], v[2]));
  const BC = bb.getCenter(V3(0, 0, 0));
  let sd = 9; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const pick = (f = () => true) => { for (let k = 0; k < 200; k++) { const v = bv[Math.floor(rnd() * bv.length)]; if (f(v)) return v; } return bv[0]; };
  const inBand = (v, k) => [BC.x + (v[0] - BC.x) * k, BC.y + (v[1] - BC.y) * k, BC.z + (v[2] - BC.z) * k];

  // (a) "nodding off": dark blots that switch on and off over the cortex
  const PATCH = []; for (let i = 0; i < 14; i++) {
    const v = pick((q) => q[2] > BC.z - 10);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: GT, color: '#03060F', transparent: true, depthTest: false, depthWrite: false, opacity: 0 }));
    sp.position.set(v[0] + v[3] * 3, v[1] + v[4] * 3, v[2] + v[5] * 3); sp.scale.setScalar(70 + rnd() * 30); sp.renderOrder = 9; BX.add(sp);
    PATCH.push({ sp, ph: rnd() * 6.28, w: 2.4 + rnd() * 2.2 });
  }
  const setOff = (t, k) => { for (const p of PATCH) { p.sp.visible = k > 0.002; const on = clamp((Math.sin(t * p.w + p.ph) + 0.15) * 2.5); p.sp.material.opacity = 0.97 * k * on; } };

  // (b) waste: brown clumps in the cortex band
  const NWc = 70, NWp = NWc * 5, waste = dotPoints(NWp, WASTE, 0.0055); BX.add(waste);
  { const a = waste.geometry.attributes.position; let i = 0;
    for (let c = 0; c < NWc; c++) { const v = pick(), [x, y, z] = inBand(v, 0.7 + 0.28 * Math.sqrt(rnd()));
      for (let j = 0; j < 5; j++, i++) a.setXYZ(i, x + (rnd() - 0.5) * 7, y + (rnd() - 0.5) * 7, z + (rnd() - 0.5) * 7); } }
  // (c) the sleep wash: teal fluid sweeping front → back (BP y: front = min y)
  const NF = 1100, fluid = dotPoints(NF, FLUID, 0.0075); BX.add(fluid);
  const FL0 = []; for (let i = 0; i < NF; i++) { const v = pick(); FL0.push(inBand(v, 0.45 + 0.6 * Math.sqrt(rnd()))); }
  const Y0 = bb.min.y - 15, Y1 = bb.max.y + 15;
  /** waste level 0..1, wash 0..1 (front → back), flu 0..1 fluid, reveal 0..1 (scan from the top: only clumps above the line show) */
  const setBrain = (t, { level = 0, wash = 0, flu = 0, reveal = 1 } = {}) => {
    waste.visible = level > 0.002; fluid.visible = flu > 0.002;
    const wy = lerp(Y0, Y1, wash), zLine = lerp(bb.max.z + 10, bb.min.z - 10, reveal);
    if (waste.visible) { const p = waste.geometry.attributes.position, aa = waste.geometry.attributes.aA;
      for (let i = 0; i < NWp; i++) { const y = p.getY(i), z = p.getZ(i);
        const wf = wy <= y ? 1 : clamp(1 - (wy - y) / 14);
        aa.setX(i, level * wf * clamp((z - zLine) / 6)); }
      aa.needsUpdate = true; }
    if (fluid.visible) { const p = fluid.geometry.attributes.position, aa = fluid.geometry.attributes.aA;
      for (let i = 0; i < NF; i++) { const [x, y0, z] = FL0[i], y = y0 + Math.sin(t * 1.3 + i) * 3, dd = wy - y;
        p.setXYZ(i, x + Math.sin(t * 0.9 + i * 1.7) * 2, y, z + Math.cos(t * 1.1 + i) * 2);
        aa.setX(i, flu * (dd > -6 && dd < 26 ? (1 - Math.abs(dd - 10) / 16) : 0) + flu * 0.3 * (dd >= 26 ? 1 : 0)); }
      p.needsUpdate = true; aa.needsUpdate = true; }
  };
  // (d) the scan: a glowing horizontal slice moving down through the head
  const scanG = new THREE.Group(); BX.add(scanG);
  const scanSheet = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ color: SCAN, transparent: true, opacity: 0.16, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  const scanRing = new THREE.Mesh(new THREE.RingGeometry(0.965, 1, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(SCAN).multiplyScalar(1.3), transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  scanSheet.renderOrder = scanRing.renderOrder = 11; scanG.add(scanSheet, scanRing);
  scanG.scale.set((bb.max.x - bb.min.x) / 2 + 22, (bb.max.y - bb.min.y) / 2 + 22, 1); scanG.position.set(BC.x, BC.y, 0);
  const setScan = (reveal, k) => { scanG.visible = k > 0.002; scanG.position.z = lerp(bb.max.z + 10, bb.min.z - 10, reveal); scanSheet.material.opacity = 0.24 * k; scanRing.material.opacity = k; };

  window.__D = { H, BODY, HFX, V, BX, bb, CK };

  // ── looks ──────────────────────────────────────────────────────────────
  const LOOK = { aperture: 0.0015, maxblur: 0.006, bloom: 0.12, bloomThreshold: 0.9, vignette: 0.28, grain: 0.012, warm: 0.03 };
  const LX = { aperture: 0.0008, maxblur: 0.005, bloom: 0.3, bloomThreshold: 0.78, vignette: 0.28, grain: 0.01 };
  const LHEAD = { exposure: 0.82, bloom: 0.18, bloomThreshold: 0.88 };
  let mood = {};
  const DBG = (new URLSearchParams(location.search).get('cam') || '').split(',').map(Number);
  const render = (target, xray = false, extra = {}) => (DBG.length === 6 && (cam.position.set(DBG[0], DBG[1], DBG[2]), cam.lookAt(DBG[3], DBG[4], DBG[5]), target = V3(DBG[3], DBG[4], DBG[5])), E.render(V.scene, cam, { ...(xray ? LX : LOOK), ...mood, focus: cam.position.distanceTo(target), ...extra }));
  const camMove = (a, b, look, k) => { cam.position.copy(lerpV(a, b, k)); cam.lookAt(look); return look; };
  const synCam = (k, which = 'wide', push = 0.12) => { const [f, to] = SY.cam[which]; const p = f.clone().lerp(to, push * k); cam2.position.copy(p); cam2.lookAt(to); return to; };
  const synRender = (to, blit) => { E.render(SY.scene, cam2, { ...SY.look, focus: cam2.position.distanceTo(to) }); blit(); };

  /** per-frame reset: skin hero, everything else hidden */
  const reset = (t, { xray = false, body = null, night = 0, heat = 0 } = {}) => {
    H.group.visible = true; H.pose({}); H.setXray(xray); H.anatomy.reset(); H.anatomy.boneMat.opacity = 0.1;
    BODY.group.visible = !!body; if (body) BODY.show(body);
    ADR.update(0, 0); fastHeart(BODY, t, 64);
    HFX.update(t, { adenosine: 0, caffeine: 0, tighten: 0, crash: 0 });
    setClockGlow(t, 0); setOff(t, 0); setBrain(t, {}); setScan(0, 0);
    CK.group.visible = false; mood = voidMood(V, night, heat) || {};
  };

  // the loop pose: dozing upright at night (frame 0 = last frame)
  const FC = { a: V3(0.22, 1.61, 0.7), b: V3(0.17, 1.61, 0.6), look: V3(0.005, 1.585, 0.1) };
  const NIGHTFACE = { exposure: 1.5 }, NF_NIGHT = 0.8;

  // 1 · IF YOU STAY UP ALL NIGHT — dozing, then he jolts awake and fights it (night, face close)
  { const w = Wd('stay', 0) - 0.05, end = cut(1);
    add({ id: 'S01', at: 0, note: 'night face: eyes shut, jolts awake on "stay up", heavy lids', draw(lt, d, t, blit) {
      reset(t, { night: NF_NIGHT });
      const j = eob(seg(t, w - 0.05, w + 0.3));
      face(H, { asleep: 1 - j, sleepy: j }, 1, t, { head: [-0.08 * (1 - j) - 0.07 * bump(seg(t, w - 0.05, w + 0.6)), 0, 0], blink: false });
      camMove(FC.a, FC.b, FC.look, eio(clamp(lt / end))); render(FC.look, false, NIGHTFACE); blit();
    } });
    cue(w, 'whoosh_soft', { gain: 0.35 }); cue(w + 0.05, 'inhale', { dur: 0.5, gain: 0.3 }); cue(Wd('night', 0), 'tick', { dur: 1.0, gain: 0.35 }); }

  // 2 · a chemical called adenosine (glass head at night: blue haze rises)
  { const st = cut(1), a0 = Wd('adenosine', 1), end = Wd('piling', 1);
    add({ id: 'S02', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'glass head night: blue adenosine haze builds', draw(lt, d, t, blit) {
      reset(t, { xray: true, night: 1 }); face(H, 'sleepy', 0.8, t, { blink: false });
      HFX.update(t, { adenosine: lerp(0.15, 0.7, eio(seg(t, a0 - 0.2, end + 0.3))) });
      const look = camMove(V3(0.42, 1.71, 0.8), V3(0.32, 1.7, 0.6), V3(0, 1.68, 0.03), eio(clamp(lt / d))); render(look, true, LHEAD); blit();
    } });
    cue(st + 0.05, 'whoosh_soft', { gain: 0.3 }); cue(a0, 'shimmer', { dur: 1.0, gain: 0.3 }); }

  // 3 · keeps piling up in your brain (synapse: blue molecules dock one by one)
  { const st = Wd('piling', 1) - 0.08, end = cut(2);
    add({ id: 'S03', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'synapse: adenosine fills the receptors', draw(lt, d, t, blit) {
      SY.recolor(); SY.update(t, { adenosine: lerp(0.15, 0.85, eio(clamp(lt / d))) });
      synRender(synCam(eio(clamp(lt / d)), 'wide', 0.25), blit);
    } });
    for (let k = 0; k < 6; k++) cue(st + 0.15 + k * ((end - st - 0.3) / 6), 'molecule', { gain: 0.3 }); }

  // 4 · begging you to sleep (face: sleepy, big yawn)
  { const st = cut(2), y0 = Wd('begging', 2) + 0.1;
    add({ id: 'S04', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'face: sleepy, big yawn', draw(lt, d, t, blit) {
      reset(t, { night: 1 }); face(H, 'sleepy', 1, t, { yawn: 0.55 * (eio(seg(t, y0, y0 + 0.45)) - eio(seg(t, y0 + 0.75, y0 + 1.2))), blink: false });
      const look = camMove(V3(-0.2, 1.66, 0.62), V3(-0.15, 1.66, 0.52), V3(-0.005, 1.64, 0.09), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(y0, 'inhale', { dur: 0.9, gain: 0.35 }); }

  // 5 · around four in the morning (hero medium at night, wall clock beside him spins to 4:00)
  { const st = cut(3), m0 = Wd('morning', 3) + 0.3;
    add({ id: 'S05', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'hero medium night: clock hands spin to 4:00, he sways', draw(lt, d, t, blit) {
      reset(t, { night: 1 }); face(H, 'sleepy', 1, t, { spine: [0, 0, 0.03 * Math.sin(t * 1.3)] });
      CK.group.visible = true; CK.group.position.set(0.22, 1.7, 0.05); CK.group.rotation.set(0, -0.32, 0);
      CK.setTime(lerp(1.0, 4.0, eio(seg(t, st, m0))));
      const look = camMove(V3(0.48, 1.6, 1.62), V3(0.42, 1.61, 1.4), V3(0.13, 1.56, 0.03), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(st + 0.1, 'tick', { dur: Math.max(0.5, m0 - st - 0.1), gain: 0.4 }); cue(m0, 'tock', { gain: 0.35 }); }

  // 6 · your body clock hits its lowest point (glass head side: the gold clock light dims and slows)
  { const st = Wd('body', 3) - 0.08, l0 = Wd('lowest', 3);
    add({ id: 'S06', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass head side: gold body-clock light dims', draw(lt, d, t, blit) {
      reset(t, { xray: true, night: 1 }); face(H, 'sleepy', 1, t, { blink: false });
      HFX.update(t, { adenosine: 0.55 });
      const k = 1 - 0.8 * eio(seg(t, l0 - 0.1, l0 + 0.8));
      setClockGlow(t, k, 0.4 + 0.6 * k);
      const kk = eio(clamp(lt / d));
      cam.position.copy(lerpV(V3(0.6, 1.66, 0.28), V3(0.48, 1.665, 0.18), kk)); const look = V3(0, 1.665, 0.06); cam.lookAt(look);
      render(look, true, LHEAD); blit();
    } });
    cue(st, 'shimmer', { dur: 0.8, gain: 0.3 }); cue(l0 + 0.1, 'thud', { gain: 0.3 }); }

  // 7 · parts of your brain nod off for split seconds (glass head 3/4: dark blots flick on and off)
  { const st = cut(4), n0 = Wd('nod', 4);
    add({ id: 'S07', at: st, transition: { type: 'whip', dur: 0.3 }, note: 'glass head: patches of the blue brain switch off', draw(lt, d, t, blit) {
      reset(t, { xray: true, night: 1 }); face(H, 'sleepy', 1, t, { blink: false });
      HFX.update(t, { adenosine: 0.75 }); setOff(t, eio(seg(t, n0 - 0.3, n0 + 0.3)));
      const look = camMove(V3(0.28, 1.76, 0.62), V3(0.22, 1.74, 0.5), V3(0, 1.69, 0.02), eio(clamp(lt / d))); render(look, true, LHEAD); blit();
    } });
    cue(n0, 'zip', { gain: 0.3 }); for (const k of [0.5, 1.1, 1.6]) cue(n0 + k, 'tock', { gain: 0.25 }); }

  // 8 · even while you're awake (face: a microsleep, lids drop, head sinks, jerks back up on "awake")
  { const st = Wd('even', 4) - 0.08, a0 = Wd('awake', 4);
    add({ id: 'S08', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'face: microsleep, snaps awake', draw(lt, d, t, blit) {
      reset(t, { night: 1 });
      const sink = eio(seg(t, st + 0.05, a0 - 0.05)), snap = eob(seg(t, a0 - 0.05, a0 + 0.25)), z = sink * (1 - snap);
      face(H, { sleepy: 1 - z, asleep: z }, 1, t, { head: [-0.08 * bump(seg(t, a0 - 0.05, a0 + 0.5)), 0, 0], blink: false });
      const look = camMove(V3(0.17, 1.66, 0.6), V3(0.13, 1.655, 0.52), V3(0.005, 1.63, 0.09), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(a0 - 0.02, 'whoosh_soft', { gain: 0.35 }); cue(a0 + 0.05, 'inhale', { dur: 0.4, gain: 0.3 }); }

  // 9 · after twenty-four hours awake (synapse top: every receptor blue, a crowd waiting)
  { const st = cut(5), end = Wd('react', 5);
    add({ id: 'S09', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'synapse top: packed with adenosine', draw(lt, d, t, blit) {
      SY.recolor(); SY.update(t, { adenosine: 1, crowd: lerp(0.4, 1, eio(clamp(lt / d))) });
      synRender(synCam(eio(clamp(lt / d)), 'top', 0.2), blit);
    } });
    cue(st + 0.1, 'tick', { dur: Math.max(0.5, end - st - 0.2), gain: 0.35 }); }

  // 10 · you react like someone who's drunk (hero waist-up: sways, slack face, soft focus)
  { const st = Wd('react', 5) - 0.08, dr = Wd('drunk', 5);
    add({ id: 'S10', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'hero medium: slow, swaying, blurry', draw(lt, d, t, blit) {
      reset(t, { night: 0.9 });
      const sw = Math.sin(t * 1.5), sw2 = Math.sin(t * 1.1 + 1);
      face(H, { crash: 0.6, sleepy: 0.4 }, 1, t, { head: [0.03 * sw2, 0.06 * sw, 0.09 * sw], spine: [0, 0.03 * sw2, 0.05 * sw], blink: false });
      const look = camMove(V3(0.46, 1.55, 1.5), V3(0.38, 1.56, 1.25), V3(0, 1.45, 0.03), eio(clamp(lt / d)));
      const blur = 0.5 + 0.5 * Math.sin(t * 2.2);
      render(look, false, { aperture: 0.002 + 0.004 * blur * eio(seg(t, dr - 0.8, dr)), focus: cam.position.distanceTo(look) * (1 - 0.15 * blur) }); blit();
    } });
    cue(st + 0.2, 'slide', { dur: 1.2, gain: 0.25 }); cue(dr, 'boing', { gain: 0.25 }); }

  // 11 · BUT at sunrise (cube flip; hero medium-wide, the navy void warms to a dawn glow and then day)
  { const st = cut(6), s0 = Wd('sunrise', 6);
    add({ id: 'S11', at: st, transition: { type: 'flip', dur: 0.35 }, note: 'hero: night → sunrise glow', draw(lt, d, t, blit) {
      const k = eio(seg(t, st + 0.1, s0 + 0.6));
      reset(t, { night: 1 - k, heat: eio(seg(t, st + 0.05, s0 + 0.2)) });
      face(H, { sleepy: 1 - 0.5 * k, neutral: 0.5 * k }, 1, t, { head: [-0.05 * k, -0.12 * k, 0], look: [-0.2 * k, 0.05 * k], blink: false });
      const look = camMove(V3(0.5, 1.5, 1.75), V3(0.42, 1.53, 1.5), V3(0, 1.45, 0.03), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(st, 'whoosh', { gain: 0.45 }); cue(s0, 'shimmer', { dur: 1.1, gain: 0.35 }); }

  // 12 · a rush of cortisol (glass torso: adrenal glands glow amber, hormone streams into the blood)
  { const st = Wd('rush', 6) - 0.08, c0 = Wd('cortisol', 6);
    add({ id: 'S12', at: st, transition: { type: 'whip', dur: 0.3 }, note: 'glass torso: adrenals glow amber, cortisol streams out', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['kidneys', 'heart', 'arteries', 'veins'] });
      const k = eo(seg(t, st, c0 + 0.4)); ADR.update(Math.max(0, t - st), k); fastHeart(BODY, t, 64 + 12 * k); BODY.setFlow(t);
      const look = camMove(V3(0.26, 1.36, 1.05), V3(0.2, 1.31, 0.88), V3(0, 1.22, 0.04), eio(clamp(lt / d))); render(look, true); blit();
    } });
    cue(st, 'whoosh', { gain: 0.4 }); cue(c0, 'shimmer', { dur: 1.1, gain: 0.45 }); }

  // 13 · makes you feel awake again (face, day: heavy lids → eyes open wide)
  { const st = Wd('makes', 6) - 0.08, a0 = Wd('awake', 6);
    add({ id: 'S13', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'face day: sleepy → alert', draw(lt, d, t, blit) {
      reset(t); const k = eob(seg(t, a0 - 0.15, a0 + 0.3)); face(H, { sleepy: 1 - k, alert: k }, 1, t);
      const look = camMove(V3(0.3, 1.66, 0.76), V3(0.22, 1.66, 0.62), V3(0, 1.63, 0.06), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(a0, 'sparkle', { dur: 0.7, gain: 0.35 }); }

  // 14 · IT'S A TRICK (cube flip; glass head: amber buzz on top, but the blue is still there underneath)
  { const st = cut(7), tr = Wd('trick', 7);
    add({ id: 'S14', at: st, transition: { type: 'flip', dur: 0.35, dir: -1 }, note: 'glass head: amber sparkle fades, blue still there', draw(lt, d, t, blit) {
      reset(t, { xray: true }); face(H, 'alert', 0.6, t);
      HFX.update(t, { adenosine: 0.9, caffeine: 0.4 * (1 - eio(seg(t, tr, tr + 0.6))) });
      const look = camMove(V3(0.36, 1.72, 0.78), V3(0.28, 1.71, 0.6), V3(0, 1.68, 0.02), eio(clamp(lt / d)));
      render(look, true, { exposure: 0.74, bloom: 0.14, bloomThreshold: 0.93 }); blit();
    } });
    cue(st, 'whoosh', { gain: 0.45 }); cue(tr + 0.1, 'thud', { gain: 0.3 }); }

  // 15 · the adenosine never left (synapse close: every receptor still blue)
  { const st = Wd('adenosine', 7) - 0.1;
    add({ id: 'S15', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'synapse close: adenosine still docked', draw(lt, d, t, blit) {
      SY.recolor(); SY.update(t, { adenosine: 1, crowd: 0.7 });
      const [fc, tc] = SY.cam.close, [fw, tw] = SY.cam.wide, k = eio(clamp(lt / d));
      cam2.position.copy(fw.clone().lerp(fc, 0.55 + 0.35 * k)); const to = tw.clone().lerp(tc, 0.55 + 0.35 * k); cam2.lookAt(to); synRender(to, blit);
    } });
    cue(Wd('never', 7), 'molecule', { gain: 0.4 }); cue(Wd('left', 7), 'molecule', { gain: 0.35 }); }

  // 16 · sleep is when fluid washes waste out of your brain (night, asleep; glass head side: teal wave sweeps the brown waste away)
  { const st = cut(8), w0 = Wd('washes', 8), end = cut(9);
    add({ id: 'S16', at: st, transition: { type: 'dissolve', dur: 0.35 }, note: 'glass head asleep: teal wash clears the brown waste + blue', draw(lt, d, t, blit) {
      reset(t, { xray: true, night: 1 }); face(H, 'asleep', 1, t);
      const wash = eio(seg(t, w0 - 0.4, end + 0.1));
      HFX.update(t, { adenosine: 0.7 * (1 - wash) });
      setBrain(t, { level: 1, wash, flu: eio(seg(t, w0 - 0.6, w0 - 0.2)) });
      const kk = eio(clamp(lt / d));
      cam.position.copy(lerpV(V3(0.62, 1.63, 0.2), V3(0.54, 1.64, 0.12), kk)); const look = V3(0, 1.635, 0.07); cam.lookAt(look);
      render(look, true, LHEAD); blit();
    } });
    cue(st + 0.1, 'whoosh_soft', { gain: 0.3 }); cue(w0 - 0.2, 'bubbles', { dur: 1.6, gain: 0.3 }); }

  // 17 · so after one sleepless night (face in the day: tired, heavy-lidded)
  { const st = cut(9), sl = Wd('sleepless', 9);
    add({ id: 'S17', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'face day: exhausted', draw(lt, d, t, blit) {
      reset(t); face(H, { sleepy: 0.7, crash: 0.3 }, 1, t, { blink: false });
      const look = camMove(V3(-0.32, 1.64, 0.82), V3(-0.25, 1.645, 0.68), V3(0, 1.61, 0.07), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(sl, 'whoosh_soft', { gain: 0.3 }); }

  // 18 · scans find more of it left behind (glass head: a green scan slice sweeps down and reveals the brown waste)
  { const st = Wd('scans', 9) - 0.08, end = cut(10);
    add({ id: 'S18', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass head: scan slice reveals leftover waste', draw(lt, d, t, blit) {
      reset(t, { xray: true }); face(H, { sleepy: 0.7, crash: 0.3 }, 1, t, { blink: false });
      const rv = eio(seg(t, st + 0.15, end - 0.25));
      setBrain(t, { level: 1, reveal: rv }); setScan(rv, Math.min(1, 3 * bump(seg(t, st + 0.05, end - 0.15))));
      const look = camMove(V3(0.38, 1.72, 0.74), V3(0.3, 1.7, 0.58), V3(0, 1.675, 0.03), eio(clamp(lt / d))); render(look, true, LHEAD); blit();
    } });
    cue(st + 0.15, 'slide', { dur: Math.max(0.6, end - st - 0.4), gain: 0.3 }); cue(Wd('left', 9), 'tock', { gain: 0.3 }); }

  // 19 · and only sleep clears it (face close: day → night, eyes close, head drops = the S01 opening frame)
  { const st = cut(10), s0 = Wd('sleep', 10), end = T.dur;
    add({ id: 'S19', at: st, transition: { type: 'dissolve', dur: 0.35 }, note: 'face: falls asleep at night (loop to frame 0)', draw(lt, d, t, blit) {
      const n = eio(seg(t, st, s0 + 0.6)), z = eio(seg(t, s0 - 0.1, end - 0.35));
      reset(t, { night: n * NF_NIGHT });
      face(H, { sleepy: 1 - z, asleep: z }, 1, t, { head: [-0.08 * z, 0, 0], blink: false });
      const k = eio(clamp(lt / (end - st)));
      cam.position.copy(lerpV(V3(0.24, 1.66, 0.74), FC.a, k)); const lk = lerpV(V3(0, 1.63, 0.07), FC.look, k); cam.lookAt(lk); render(lk, false, { exposure: lerp(1, NIGHTFACE.exposure, n) }); blit();
    } });
    cue(s0, 'whoosh_soft', { dur: 0.9, gain: 0.3 }); cue(end - 0.6, 'tick', { dur: 0.6, gain: 0.3 }); }

  return { shots: S, cues: CUES };
}
