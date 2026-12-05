// Boot: fonts → script + timing → 3D engine + sets → captions → shots. draw(t) renders film time t (pure function of t):
// the shot renders its 3D frame into the hidden WebGL canvas, which is copied onto the 2D canvas, then the 2D layer
// (labels, counters) and the captions go on top. window.OP is the API tools/capture.mjs drives.
//
// Transitions: a shot may declare  transition: { type: 'flip' | 'zoomblur' | 'whip' | 'dissolve', dur: 0.3, dir: 1 }
// During its first `dur` seconds the previous shot (frozen at its last frame; `run: true` lets it keep moving) and the
// new shot are drawn into two offscreen canvases and composited. Captions and the film fade still go on top, once.
//   flip      cube turn on the vertical axis, black behind (dir: 1 = new shot comes from the right, -1 = from the left)
//   zoomblur  radial zoom blur punching into the new shot (with a short bright flash)
//   whip      fast horizontal whip pan with motion blur (dir: 1 = pan to the right)
//   dissolve  plain cross-fade
import { W, H, setCtx, ctx, clamp } from './core/lib.js';
import { T, loadTiming } from './core/timing.js';
import { buildCaptions, drawCaption, captionList } from './core/captions.js';
import { makeEngine, RES, AA } from './core/engine.js';
import { buildShots, PRELOAD } from './shots.js';
import { preload } from './core/assets.js';

const cv = document.getElementById('cv'), GL = document.getElementById('gl');
const MAIN = cv.getContext('2d');
setCtx(MAIN);
const OP = (window.OP = { ready: false });

// offscreen layers for transitions (A = outgoing shot, B = incoming shot, C = scratch)
const layer = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
const LA = layer(), LB = layer(), LC = layer(), LD = layer();
const XA = LA.getContext('2d'), XB = LB.getContext('2d'), XC = LC.getContext('2d'), XD = LD.getContext('2d');
const blit = () => ctx.drawImage(GL, 0, 0, W, H);   // `ctx` is the live binding: blits into whichever layer is current

function shotSpan(i) { const S = OP._shots; return { sh: S[i], at: S[i].at, end: i < S.length - 1 ? S[i + 1].at : T.dur }; }
/** render shot i at local time lt into the 2D context c */
function renderShot(i, lt, t, c) {
  const { sh, at, end } = shotSpan(i);
  setCtx(c);
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.filter = 'none'; c.letterSpacing = '0px';
  c.save(); sh.draw(lt, end - at, t, blit); c.restore();
  setCtx(MAIN);
}

const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const easeIn = (p) => p * p * p;
const easeOut = (p) => 1 - Math.pow(1 - p, 3);

/** draw img into c, zoomed by s around the centre, averaged over n copies spread up to s*(1+spread) (radial blur) */
function zoomStack(c, img, s, spread, n = 10) {
  const k = spread > 0.003 ? n : 1;
  for (let j = 0; j < k; j++) {
    const sj = s * (1 + spread * (k > 1 ? j / (k - 1) : 0));
    c.globalAlpha = 1 / (j + 1);
    c.drawImage(img, (W - W * sj) / 2, (H - H * sj) / 2, W * sj, H * sj);
  }
  c.globalAlpha = 1;
}
/** draw img into c at x offset dx, averaged over n copies spread across `blur` px horizontally (motion blur) */
function hStack(c, img, dx, blur, n = 14) {
  const k = blur > 2 ? n : 1;
  for (let j = 0; j < k; j++) {
    c.globalAlpha = 1 / (j + 1);
    c.drawImage(img, dx + (k > 1 ? (j / (k - 1) - 0.5) * blur : 0), 0);
  }
  c.globalAlpha = 1;
}

/** cube flip: A is the front face turning away, B the side face turning in. Perspective via vertical slices. */
function cubeFlip(c, A, B, p, dir = 1) {
  const a = ease(p) * Math.PI / 2, h = W / 2, D = W * 1.6;   // camera distance
  const pull = Math.sin(p * Math.PI) * 0.12;                   // the cube backs off a little mid-turn
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  const SL = 6;                                                // slice width in source px
  const proj = (x, z) => { const s = D / (D + z + h) * (1 - pull); return [W / 2 + x * s, s]; };
  const face = (img, fx, shade) => {                           // fx(u) -> [x', z'] for local u in [-h, h]
    for (let u0 = -h; u0 < h; u0 += SL) {
      const u1 = Math.min(u0 + SL, h);
      const [X0, s0] = proj(...fx(u0)), [X1, s1] = proj(...fx(u1));
      if (X1 <= X0) continue;                                  // back-facing / edge-on slice
      const hh = H * (s0 + s1) / 2;
      c.drawImage(img, u0 + h, 0, u1 - u0, H, X0, (H - hh) / 2, X1 - X0 + 0.8, hh);
    }
    if (shade > 0.01) {                                        // darken the face as it turns edge-on
      const [Xa, sa] = proj(...fx(-h)), [Xb, sb] = proj(...fx(h));
      if (Xb <= Xa) return;
      c.globalAlpha = shade; c.fillStyle = '#000';
      c.beginPath();
      c.moveTo(Xa, (H - H * sa) / 2); c.lineTo(Xb, (H - H * sb) / 2);
      c.lineTo(Xb, (H + H * sb) / 2); c.lineTo(Xa, (H + H * sa) / 2); c.closePath(); c.fill();
      c.globalAlpha = 1;
    }
  };
  const ca = Math.cos(a), sa = Math.sin(a);
  if (dir >= 0) {
    // front face (A) swings away to the left, right face (B) swings to the front
    face(A, (u) => [u * ca - h * sa, -u * sa - h * ca], 0.8 * (1 - ca));
    face(B, (u) => [h * ca + u * sa, -h * sa + u * ca], 0.8 * (1 - sa));
  } else {
    face(A, (u) => [u * ca + h * sa, u * sa - h * ca], 0.8 * (1 - ca));
    face(B, (u) => [-h * ca + u * sa, -h * sa - u * ca], 0.8 * (1 - sa));
  }
}

function composite(type, p, A, B, dir) {
  const c = MAIN;
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.filter = 'none';
  if (type === 'dissolve') { c.drawImage(A, 0, 0); c.globalAlpha = ease(p); c.drawImage(B, 0, 0); c.globalAlpha = 1; return; }
  if (type === 'flip') { cubeFlip(c, A, B, p, dir); return; }
  if (type === 'zoomblur') {
    // A punches in with growing radial blur, B arrives over-zoomed and blurred and settles
    const mix = clamp((p - 0.38) / 0.24);
    if (mix < 1) { const q = easeIn(clamp(p / 0.62)); zoomStack(c, A, 1 + q * 0.9, q * 0.55); }
    if (mix > 0) {
      const q = easeOut(clamp((p - 0.38) / 0.62));
      XC.setTransform(1, 0, 0, 1, 0, 0); XC.clearRect(0, 0, W, H); zoomStack(XC, B, 1 + (1 - q) * 0.7, (1 - q) * 0.45);
      c.globalAlpha = mix; c.drawImage(LC, 0, 0); c.globalAlpha = 1;
    }
    const flash = Math.max(0, 1 - Math.abs(p - 0.5) / 0.18) * 0.35;   // a short bright pop at the swap
    if (flash > 0) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = flash; c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; }
    return;
  }
  if (type === 'whip') {
    // both frames side by side on a strip, panned fast, blurred along the pan
    const e = ease(p), v = Math.sin(p * Math.PI);              // velocity ~ blur length
    const off = -dir * e * W;
    XC.setTransform(1, 0, 0, 1, 0, 0); XC.fillStyle = '#000'; XC.fillRect(0, 0, W, H);
    XC.drawImage(A, off, 0); XC.drawImage(B, off + dir * W, 0);
    // two-pass box blur along x (coarse copies, then fine copies of the result) so no ghost bands show
    const b = v * W * 0.45;
    XD.setTransform(1, 0, 0, 1, 0, 0); XD.fillStyle = '#000'; XD.fillRect(0, 0, W, H); hStack(XD, LC, 0, b, 12);
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H); hStack(c, LD, 0, b / 11, 8);
    return;
  }
  c.drawImage(B, 0, 0);   // unknown type: hard cut
}

function draw(t) {
  t = clamp(t, 0, T.dur - 1e-4);
  const S = OP._shots; let i = S.length - 1; while (i > 0 && S[i].at > t) i--;
  const { sh, at, end } = shotSpan(i), lt = t - at;
  const tr = sh.transition, td = tr ? Math.min(tr.dur ?? 0.3, (end - at) * 0.9) : 0;
  if (tr && i > 0 && lt < td) {
    const pv = shotSpan(i - 1), pd = pv.end - pv.at;
    renderShot(i - 1, tr.run ? pd + lt : pd - 1e-3, tr.run ? t : at - 1e-3, XA);
    renderShot(i, lt, t, XB);
    setCtx(MAIN); composite(tr.type, clamp(lt / td), LA, LB, tr.dir ?? 1);
  } else {
    setCtx(MAIN);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.letterSpacing = '0px';
    ctx.save(); sh.draw(lt, end - at, t, blit); ctx.restore();
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none'; ctx.letterSpacing = '0px';
  const fade = Math.min(clamp(t / 0.25), clamp((T.dur - t) / 0.4));
  if (fade < 1) { ctx.fillStyle = '#000'; ctx.globalAlpha = 1 - fade; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  drawCaption(t);
}

(async () => {
  try {
    await document.fonts.load('900 100px Inter'); await document.fonts.load('800 100px Inter');
    const script = await (await fetch('script.json', { cache: 'no-store' })).json();
    await loadTiming();
    buildCaptions(script);
    GL.width = Math.round(1080 * RES); GL.height = Math.round(1920 * RES);
    const E = makeEngine(GL, { w: GL.width, h: GL.height, samples: AA });
    if (PRELOAD) await preload(E, PRELOAD);
    const { shots, cues } = buildShots(E);
    shots.sort((a, b) => a.at - b.at);
    OP._shots = shots; OP.script = script;
    OP.duration = () => T.dur;
    OP.draw = draw;
    OP.frame = (t, q = 0.92) => { draw(t); return cv.toDataURL('image/jpeg', q); };
    OP.shots = () => shots.map((s, i) => ({ id: s.id, at: +s.at.toFixed(3), end: +(i < shots.length - 1 ? shots[i + 1].at : T.dur).toFixed(3), note: s.note || '', transition: s.transition ? `${s.transition.type} ${s.transition.dur ?? 0.3}s` : '' }));
    OP.captions = () => captionList().map((c) => ({ s: +c.s.toFixed(3), e: +c.e.toFixed(3), text: c.words.map((w) => (w.hi ? '*' : '') + w.txt).join(' ') }));
    OP.cues = () => cues.slice().sort((a, b) => a.t - b.t);
    OP.ready = true;
    const q = new URLSearchParams(location.search);
    if (!q.has('capture')) {
      if (q.has('t')) draw(+q.get('t'));
      else {
        const audio = new Audio('data/mix.wav'); let t0 = null; const btn = document.getElementById('play'); btn.hidden = false;
        btn.onclick = () => { btn.hidden = true; t0 = performance.now(); audio.currentTime = 0; audio.play().catch(() => {}); };
        const loop = (now) => { const t = t0 == null ? 0 : (now - t0) / 1000; draw(t); if (t0 != null && t > T.dur) { t0 = null; btn.hidden = false; } requestAnimationFrame(loop); };
        requestAnimationFrame(loop);
      }
    }
  } catch (e) { OP.bootError = String(e && e.stack || e); console.error(e); }
})();
