// Moods for the MPFB hero + the studio void.
//   voidMood(V, k)                  k 0 = day (sky-blue void) â€¦ 1 = bedtime (deep navy, cool moonlight rim, dim key)
//                                   returns look overrides for E.render: E.render(scene, cam, { ...LOOK, ...V.mood })
//   face(H, name, k, t, extra)      pose the hero with an expression. Call INSTEAD of H.pose() every frame.
//       name: 'neutral' | 'sleepy' | 'alert' | 'wired' | 'crash', or a mix { sleepy: 0.3, alert: 0.7 }
//       k:    0..1 strength (0 = neutral)       t: film time (drives blinks / nods / jitter; pure function of t)
//       extra: anything H.pose takes (arms, hand, jaw, look â€¦) â€” added on top; extra.blink = false turns blinks off,
//              extra.seed changes the blink rhythm, extra.yawn 0..1 opens a yawn.
import * as THREE from 'three';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ the void: day â†’ bedtime â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const DAY = { top: '#86D3F5', bot: '#4BAFDB' }, NIGHT = { top: '#1B2A55', bot: '#070D24' };
// heat 0..1 (chili video): the void warms to a fiery orange-red (meaning: "your mouth is on fire")
const HEAT = { top: '#FFA24A', bot: '#D9361F' };
export function voidMood(V, k, heat = 0) {
  k = clamp(k); heat = clamp(heat);
  if (!V._mood) {
    const sc = V.scene, cv = document.createElement('canvas'); cv.width = 16; cv.height = 512;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const lights = sc.children.filter((o) => o.isDirectionalLight);
    const fill = lights.find((l) => l !== V.key && l !== V.rim);
    // the day colours come from the void's own gradient (whatever colour studioVoid was given)
    const bg = sc.background, img = bg && bg.image, g0 = img && img.getContext && img.getContext('2d');
    const px = (y) => { if (!g0) return null; const d = g0.getImageData(8, y, 1, 1).data; return new THREE.Color(`rgb(${d[0]},${d[1]},${d[2]})`); };
    const moon = new THREE.DirectionalLight('#9DB8FF', 0); moon.position.set(2.4, 2.6, -1.4); sc.add(moon);
    const glow = new THREE.PointLight('#FFB070', 0, 3, 2); glow.position.set(-0.6, 1.5, 1.2); sc.add(glow);   // faint lamp on the face
    V._mood = {
      cv, tex, fill, moon, glow, k: -1,
      day: { top: px(2) || new THREE.Color(DAY.top), bot: px(509) || new THREE.Color(DAY.bot) },
      base: { env: sc.environmentIntensity, key: V.key.intensity, keyC: V.key.color.clone(), rim: V.rim.intensity, rimC: V.rim.color.clone(), fill: fill ? fill.intensity : 0 },
    };
    sc.background = tex;
  }
  const M = V._mood, sc = V.scene, b = M.base;
  if (Math.abs(M.k - (k + 10 * heat)) > 1e-4) {
    M.k = k + 10 * heat;
    const top = M.day.top.clone().lerp(new THREE.Color(NIGHT.top), k).lerp(new THREE.Color(HEAT.top), heat), bot = M.day.bot.clone().lerp(new THREE.Color(NIGHT.bot), k).lerp(new THREE.Color(HEAT.bot), heat);
    const g = M.cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, '#' + top.getHexString()); gr.addColorStop(1, '#' + bot.getHexString());
    g.fillStyle = gr; g.fillRect(0, 0, 16, 512); M.tex.needsUpdate = true;
  }
  const n = ease(k);
  sc.environmentIntensity = lerp(b.env, 0.16, n);
  V.key.intensity = lerp(b.key, 0.75, n); V.key.color.copy(b.keyC).lerp(new THREE.Color('#B9C8FF'), n);
  V.rim.intensity = lerp(b.rim, 0.9, n); V.rim.color.copy(b.rimC).lerp(new THREE.Color('#8FB0FF'), n).lerp(new THREE.Color('#FF8A4A'), 0.7 * ease(heat));
  if (M.fill) M.fill.intensity = lerp(b.fill, 0.12, n);
  M.moon.intensity = 3.2 * n;                       // cool moonlight rim from behind-right
  M.glow.intensity = 0.8 * n;                      // a hint of warm bedside lamp so the face never goes dead
  V.mood = { exposure: lerp(1, 0.95, n), vignette: lerp(0.28, 0.48, n), warm: lerp(0.03, -0.02, n) };
  return V.mood;
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ faces â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// lid: + closes (orbicularis03; very sensitive on this rig: 0.17 half, 0.26 slit, ~0.45 shut) / âˆ’ opens wider.  brow: + raises (temporalis01 + oculi02), âˆ’ lowers.
// knit: + pulls the inner brows down (concern / effort).  head/neck/spine: [x, y, z] rad, + x = nod forward.
const P = {
  neutral: { smile: 0, lid: 0.06, brow: 0, knit: 0, head: [0, 0, 0], neck: [0, 0, 0], spine: [0, 0, 0], jaw: 0, nod: 0, jit: 0, blinkRate: 1 },
  sleepy: { lid: 0.17, brow: -0.3, knit: 0, head: [0.03, 0, 0.05], neck: [0.02, 0, 0], spine: [0.04, 0, 0], jaw: 0.12, nod: 1, jit: 0, blinkRate: 0.6 },
  alert: { lid: -0.16, brow: 1, knit: 0, head: [-0.08, 0, 0], neck: [-0.04, 0, 0], spine: [-0.04, 0, 0], jaw: 0, nod: 0, jit: 0, blinkRate: 0.5 },
  wired: { lid: -0.27, brow: 0.75, knit: 0.5, head: [-0.05, 0, 0], neck: [-0.03, 0, 0], spine: [-0.03, 0, 0], jaw: 0.05, nod: 0, jit: 1, blinkRate: 0.25 },
  happy: { smile: 1, lid: 0.15, brow: 0.35, knit: 0, head: [-0.05, 0, -0.03], neck: [-0.02, 0, 0], spine: [-0.02, 0, 0], jaw: 0.08, nod: 0, jit: 0, blinkRate: 0.8 },
  crash: { lid: 0.26, brow: -0.15, knit: -0.4, head: [0.12, 0, 0.08], neck: [0.06, 0, 0], spine: [0.16, 0, 0], jaw: 0.2, nod: 0.5, jit: 0, blinkRate: 0.4 },
  // chili video: eyes squeezed, inner brows up, mouth open panting (add a jaw pulse with extra.jaw); relief = eased smile
  burn: { smile: -0.2, lid: 0.25, brow: 0.45, knit: 0.9, head: [-0.07, 0, 0.04], neck: [-0.03, 0, 0], spine: [-0.02, 0, 0], jaw: 0.55, nod: 0, jit: 0.35, blinkRate: 1.6 },
  // all-nighter video: eyes shut, head dropped forward (dozing upright); blinkRate 0 so the shut lids hold
  asleep: { lid: 0.58, brow: -0.25, knit: 0, head: [0.2, 0, 0.07], neck: [0.07, 0, 0], spine: [0.06, 0, 0], jaw: 0.1, nod: 0, jit: 0, blinkRate: 0 },
  relief: { smile: 0.7, lid: 0.2, brow: 0.25, knit: 0, head: [-0.08, 0, -0.02], neck: [-0.03, 0, 0], spine: [-0.02, 0, 0], jaw: 0.1, nod: 0, jit: 0, blinkRate: 0.8 },
};
const KEYS = ['smile', 'lid', 'brow', 'knit', 'jaw', 'nod', 'jit', 'blinkRate'];

function mix(name, k) {
  const w = typeof name === 'string' ? { [name]: 1 } : name, out = JSON.parse(JSON.stringify(P.neutral));
  let tot = 0; for (const n in w) tot += w[n];
  for (const n in w) {
    const p = P[n]; if (!p) continue; const a = (w[n] / (tot || 1)) * k;
    for (const key of KEYS) out[key] += ((p[key] ?? 0) - P.neutral[key]) * a;
    for (const key of ['head', 'neck', 'spine']) for (let i = 0; i < 3; i++) out[key][i] += p[key][i] * a;
  }
  return out;
}

/** 0..1 blink amount at time t: a blink every 2.4â€“5 s (scaled by rate), 0.16 s close + 0.12 s open, ~15 % doubles */
export function blinkAt(t, rate = 1, seed = 0) {
  if (rate <= 0) return 0;
  let tt = 0.6 + hash(seed) * 1.5, i = 0, v = 0;
  while (tt < t + 0.5 && i < 400) {
    const dt = t - tt, one = (x) => (x < 0 || x > 0.28 ? 0 : x < 0.1 ? ease(x / 0.1) : 1 - ease((x - 0.1) / 0.18));
    v = Math.max(v, one(dt), hash(seed + i * 3.1) < 0.15 ? one(dt - 0.34) : 0);
    tt += (2.4 + hash(seed + i * 7.3) * 2.6) / rate; i++;
  }
  return v;
}

const POS0 = new WeakMap();
export function face(H, name = 'neutral', k = 1, t = 0, extra = {}) {
  const p = mix(name, clamp(k)), { blink = true, seed = 0, yawn = 0, ...over } = extra;
  // slow sleepy nod: the head sinks over ~2.6 s, then catches itself with a quick lift
  const ph = ((t + hash(seed + 9) * 3) % 3.4) / 3.4, sink = ph < 0.82 ? ease(ph / 0.82) : 1 - ease((ph - 0.82) / 0.18);
  const nod = p.nod * (0.1 * sink - 0.02);
  // wired: tiny tremor + darting eyes (saccades held ~0.35 s)
  const j = p.jit, si = Math.floor(t / 0.35 + seed), sac = [(hash(si) - 0.5) * 0.22 * j, (hash(si + 0.5) - 0.5) * 0.12 * j];
  const tr = (f, o) => Math.sin(t * f + o) * 0.006 * j + Math.sin(t * f * 2.7 + o) * 0.003 * j;
  const bl = blink ? blinkAt(t, p.blinkRate, seed) : 0;
  const y = ease(yawn);
  const lid0 = p.lid + 0.15 * y, lid = lid0 + (Math.max(0.6, lid0) - lid0) * bl;   // ~0.55 = shut on this rig
  const add3 = (a, b) => [a[0] + (b ? b[0] : 0), a[1] + (b ? b[1] : 0), a[2] + (b ? b[2] : 0)];
  const pose = {
    lid,
    jaw: p.jaw + 2.2 * y + (over.jaw || 0),
    head: add3([p.head[0] + nod + tr(31, 0) - 0.25 * y, p.head[1] + tr(27, 2), p.head[2] + tr(23, 4)], over.head),
    neck: add3(p.neck, over.neck), spine: add3([p.spine[0] - 0.05 * y, p.spine[1], p.spine[2]], over.spine),
    look: [sac[0] + (over.look ? over.look[0] : 0), sac[1] + (over.look ? over.look[1] : 0)],
  };
  for (const key of ['arms', 'hand', 'handL']) if (over[key] !== undefined) pose[key] = over[key];
  H.pose(pose);
  // brows (pose() resets rotations; positions we reset ourselves)
  if (!POS0.has(H)) { const m = {}; for (const n in H.bones) m[n] = H.bones[n].position.clone(); POS0.set(H, m); }
  const P0 = POS0.get(H), brow = p.brow + 0.5 * y;
  for (const s of ['L', 'R']) {
    const t1 = H.B(`temporalis01.${s}`), o2 = H.B(`oculi02.${s}`), o1 = H.B(`oculi01.${s}`);
    if (t1) t1.rotation.x += brow > 0 ? -0.2 * brow : -0.12 * brow;
    if (o2) o2.rotation.x += brow > 0 ? 0.22 * brow : 0.18 * brow;
    if (o1) { o1.position.copy(P0[o1.name]); o1.position.z += 0.006 * p.knit; o1.position.y += -0.003 * Math.min(0, p.knit) + 0.003 * Math.max(0, brow); }
  }
  // smile: lift + widen the mouth corners and cheeks (bone positions nudged by a world-space offset)
  const sm = p.smile + (over.smile || 0);
  H.group.updateMatrixWorld(true);
  const nudge = (b, d) => { if (!b) return; b.position.copy(P0[b.name]); if (Math.abs(sm) < 1e-4) return;
    const q = b.parent.getWorldQuaternion(new THREE.Quaternion()).invert(), sc = b.parent.getWorldScale(new THREE.Vector3());
    const l = d.clone().multiplyScalar(sm).applyQuaternion(q); l.x /= sc.x; l.y /= sc.y; l.z /= sc.z; b.position.add(l); };
  for (const [s, sx] of [['L', 1], ['R', -1]]) {
    nudge(H.B('risorius03.' + s), new THREE.Vector3(0.01 * sx, 0.012, -0.007));
    nudge(H.B('levator05.' + s), new THREE.Vector3(0.005 * sx, 0.009, 0.002));
    nudge(H.B('oris03.' + s), new THREE.Vector3(0.005 * sx, 0.004, -0.002));
    nudge(H.B('oris07.' + s), new THREE.Vector3(0.007 * sx, 0.006, -0.003));
  }
  H.group.updateMatrixWorld(true);
  return pose;
}
