// WHAT A PAINKILLER ACTUALLY DOES INSIDE YOU â€” v2 engine, MPFB hero + glass body + macro scenes.
// Colour = meaning: blue = ibuprofen, red = pain / prostaglandins (the pain chemical), gold = the stomach's protective lining.
// Loops: the last frame = the first (head tipped back, mouth open, the pill dropping in, no pain glow yet).
// cut(i) = just before line i, Wd('word', i) = when that word is said.
import * as THREE from 'three';
import { clamp, lerp, seg, eo, eio, eob } from './core/lib.js';
import { L, Wd, T } from './core/timing.js';
import { camera } from './core/engine.js';
import * as SETS from './core/sets.js';
import { A } from './core/assets.js';
import { heroMan } from './core/hero.js';
import { bodyAnatomy } from './core/anatomy_body.js';
import { caffeineFlow } from './core/caffeine_flow.js';
import { chiliFX } from './core/chili_fx.js';
import { beerGlass, glassAtLips } from './core/beer_props.js';
import { synapseScene } from './core/synapse.js';
import { enzymeScene } from './core/enzyme_scene.js';
import { face, voidMood } from './core/moods.js';

const ANAT = ['brain', 'skull', 'tongue', 'softpalate', 'nerves', 'carotid', 'circle', 'aca', 'mca', 'basilar',
  'heartwall', 'heart', 'liver', 'stomach', 'smallint', 'largeint', 'kidneyR', 'kidneyL', 'esophagus', 'arteries_all', 'veins_all'];
export const PRELOAD = { models: { hero: 'assets/models/hero_male.glb' }, hdri: { studio: 'assets/hdri/studio_small_09_2k.hdr' },
  obj: Object.fromEntries(ANAT.map((k) => [k, `assets/anatomy/${k}.obj`])) };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const lerpV = (a, b, k) => a.clone().lerp(b, k);
const IBU = '#1F8FFF';
const PG_PAL = { C: '#FF3B2F', N: '#C8140A', O: '#FFB08A', bond: '#FFD6C8' };

export function buildShots(E) {
  const S = [], CUES = [], add = (o) => (S.push(o), o), cue = (t, type, o = {}) => CUES.push({ t: +Math.max(0, t).toFixed(3), type, ...o });
  const cut = (i) => (i === 0 ? 0 : L(i) - 0.08);
  const cam = camera(28), cam2 = camera(34);

  // â”€â”€ the world â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const V = SETS.studioVoid(A.env.studio, '#5BC4F0');
  const H = heroMan(A.models.hero, A); V.scene.add(H.group); V.scene.add(H.anatomy.group);   // heroMan does not parent its realHead
  const BODY = bodyAnatomy(A); V.scene.add(BODY.group);
  const CF = caffeineFlow(H, BODY, { color: IBU }); V.scene.add(CF.group);
  const FX = chiliFX(H, V.scene);
  const GM = beerGlass({ beer: '#F4F1EA', foam: '#FBFAF6', foamH: 0, opacity: 1, glow: 0.06, bubbles: false, topRough: 0.35 }); V.scene.add(GM.group);
  const SY = synapseScene(E, A);
  const EZ = enzymeScene(E, A);
  const VS = SETS.vessel(E); VS.scene.environment = A.env.studio; VS.scene.environmentIntensity = 0.08;
  // the pill: a white coated caplet (1.7 cm)
  const pill = new THREE.Mesh(new THREE.CapsuleGeometry(0.0042, 0.0085, 8, 24), new THREE.MeshPhysicalMaterial({ color: '#F6F4EF', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1, sheen: 0.3 }));
  pill.scale.set(1, 1, 0.68); V.scene.add(pill);
  // the same pill inside the stomach (dissolving), bigger so it reads in a torso shot
  const pillIn = pill.clone(); pillIn.material = pill.material.clone(); pillIn.material.transparent = true; V.scene.add(pillIn);
  window.__D = { H, BODY, CF, FX, V, EZ, SY, pill };

  // blood tint: blue = ibuprofen carried everywhere
  const SAVE = {}; for (const k of ['arteries', 'veins', 'stomach']) { const m = BODY.mats[k]; SAVE[k] = { c: m.color.clone(), e: m.emissive.clone(), i: m.emissiveIntensity }; }
  const BLUE = new THREE.Color(IBU), BLUE_C = new THREE.Color('#5FB0FF'), GOLD = new THREE.Color('#FFC24A');
  const blood = (k) => { for (const n of ['arteries', 'veins']) { const m = BODY.mats[n], s = SAVE[n];
    m.color.copy(s.c).lerp(BLUE_C, 0.8 * k); m.emissive.copy(s.e).lerp(BLUE, k); m.emissiveIntensity = s.i * (1 - k) + 0.9 * k; } };
  const lining = (k) => { const m = BODY.mats.stomach, s = SAVE.stomach; m.color.copy(s.c).lerp(GOLD, 0.55 * k); m.emissive.copy(s.e).lerp(GOLD, k); m.emissiveIntensity = s.i + 1.1 * k; };
  const resetMats = () => { for (const n in SAVE) { const m = BODY.mats[n], s = SAVE[n]; m.color.copy(s.c); m.emissive.copy(s.e); m.emissiveIntensity = s.i; } };

  // blue motes inside the vessel
  const moteSet = (n, color, seedStart, size = 0.05) => {
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(size, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.6), toneMapped: false }), n);
    let seed = seedStart; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const sd = []; for (let i = 0; i < n; i++) { const a = rnd() * 6.283, r = 0.25 + rnd() * 0.95; sd.push([Math.cos(a) * r, Math.sin(a) * r, -rnd() * 22, 0.6 + rnd() * 0.8]); }
    m.frustumCulled = false; VS.scene.add(m); const dm = new THREE.Object3D();
    return (t, camZ, frac) => {
      m.count = Math.round(n * clamp(frac)); m.visible = frac > 0.001;
      for (let i = 0; i < n; i++) { const [x, y, z0, s] = sd[i]; const z = camZ - 1 - ((((camZ - 1 - (z0 - t * 1.4 * s)) % 22) + 22) % 22);
        dm.position.set(x + 0.05 * Math.sin(t * 2 + i), y + 0.05 * Math.cos(t * 1.7 + i), z); dm.scale.setScalar(0.6 + 0.5 * s); dm.updateMatrix(); m.setMatrixAt(i, dm.matrix); }
      m.instanceMatrix.needsUpdate = true;
    };
  };
  const blueMotes = moteSet(220, IBU, 17);

  // â”€â”€ looks â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const LOOK = { aperture: 0.0015, maxblur: 0.006, bloom: 0.12, bloomThreshold: 0.9, vignette: 0.28, grain: 0.012, warm: 0.03 };
  const LX = { aperture: 0.0008, maxblur: 0.005, bloom: 0.3, bloomThreshold: 0.78, vignette: 0.28, grain: 0.01 };
  const LHEAD = { exposure: 0.82, bloom: 0.2, bloomThreshold: 0.86 };
  const VLOOK = { aperture: 0, bloom: 0.3, bloomThreshold: 0.8, exposure: 0.85, ao: 0, vignette: 0.3 };
  let mood = {};
  const DBG = (new URLSearchParams(location.search).get('cam') || '').split(',').map(Number);
  const render = (target, xray = false, extra = {}) => (DBG.length === 6 && (cam.position.set(DBG[0], DBG[1], DBG[2]), cam.lookAt(DBG[3], DBG[4], DBG[5]), target = V3(DBG[3], DBG[4], DBG[5])), E.render(V.scene, cam, { ...(xray ? LX : LOOK), ...mood, focus: cam.position.distanceTo(target), ...extra }));
  const camMove = (a, b, look, k) => { cam.position.copy(lerpV(a, b, k)); cam.lookAt(look); return look; };
  const synRender = (to, blit) => { E.render(SY.scene, cam2, { ...SY.look, focus: cam2.position.distanceTo(to) }); blit(); };
  const ezRender = (k, push, blit) => { const [f, to] = EZ.cam.wide, [fc, tc] = EZ.cam.close; cam2.position.copy(f.clone().lerp(fc, push * k)); const tt = to.clone().lerp(tc, push * k); cam2.lookAt(tt);
    E.render(EZ.scene, cam2, { ...EZ.look, focus: cam2.position.distanceTo(tt) }); blit(); };

  /** per-frame reset */
  const reset = (t, { xray = false, body = null } = {}) => {
    H.group.visible = true; H.pose({}); H.setXray(xray); H.anatomy.reset(); H.anatomy.boneMat.opacity = 0.1;
    BODY.group.visible = !!body; if (body) BODY.show(body);
    CF.group.visible = false; CF.reset(); CF.seeThrough(['stomach'], 1); resetMats(); FX.reset(t);
    pill.visible = pillIn.visible = GM.group.visible = false;
    mood = voidMood(V, 0) || {};
  };

  const HB = H.B('head'); H.pose({}); H.group.updateMatrixWorld(true);
  const MOUTH_L = HB.worldToLocal(V3(0, 1.598, 0.132));
  const lipsPt = () => { HB.updateWorldMatrix(true, false); return HB.localToWorld(MOUTH_L.clone()); };

  // the pill drop: head tipped back, mouth open, the pill falls in (k 0 = high above the lips â€¦ 1 = inside the mouth)
  const tipBack = (t, k, extra = {}) => face(H, 'neutral', 1, t, { jaw: 1.3 * k, head: [-0.3 * k, 0, 0], neck: [-0.08 * k, 0, 0], look: [0, 0.18 * k], blink: false, ...extra });
  const dropPill = (k) => { const m = lipsPt(); pill.visible = k < 0.98;
    const top = m.clone().add(V3(0.004, 0.045, 0.07)), inn = m.clone().add(V3(0, 0.002, -0.012));
    pill.position.copy(top.lerp(inn, k * k)); pill.rotation.set(0.9 + k * 1.6, 0.4, 0.3 + k * 0.8); };
  const C1a = V3(0.3, 1.56, 0.82), C1b = V3(0.26, 1.58, 0.72), C1look = V3(0, 1.63, 0.1);

  // milk glass sip (from his LEFT side)
  const GREST = V3(0.02, 1.08, 0.33), GYAW = -2.44;
  const glassPose = (G, t, up, tip) => {
    G.group.visible = true; up = clamp(up);
    const front = V3(0.02, 1.36, 0.34);
    G.group.rotation.set(-0.12 * up, GYAW, 0, 'XYZ'); G.group.position.copy(lerpV(GREST, front, eio(clamp(up / 0.7))));
    if (up > 0.55) { const k = clamp((up - 0.55) / 0.45), saved = G.group.position.clone(), sx = G.group.rotation.x;
      glassAtLips(G, lipsPt().add(V3(0, -0.017, 0.012)), lerp(0.35, 0.95, tip), GYAW);
      G.group.position.lerpVectors(saved, G.group.position, eio(k)); G.group.rotation.set(lerp(sx, G.group.rotation.x, eio(k)), GYAW, 0, 'XYZ'); }
    G.setLevel(0.75 - 0.08 * tip); G.update(t); H.holdR(G.group, G.GRIP, { curl: 0.42, thumb: 0.7 });
  };
  const wince = (t, k, extra = {}) => face(H, { neutral: 1 - k + 1e-3, burn: 0.55 * k }, 1, t, { jaw: 0.1 * k, ...extra });

  // 1 Â· if you take ibuprofen for a HEADACHE (pill drops into his mouth, gulp, then the headache throbs red)
  { const h0 = Wd('headache', 0), end = cut(1);
    add({ id: 'S01', at: 0, note: 'pill drops in, gulp, headache glows red', draw(lt, d, t, blit) {
      reset(t);
      const k = clamp(t / 0.42), close = eio(seg(t, 0.45, 0.85)), p = eio(seg(t, h0 - 0.4, h0 + 0.3));
      if (close < 0.001) tipBack(t, 1); else { const w = p * 0.9;
        face(H, { neutral: 1 - w + 1e-3, burn: 0.55 * w }, 1, t, { jaw: 1.3 * (1 - close) + 0.1 * w, head: [-0.3 * (1 - close), 0, 0], neck: [-0.08 * (1 - close), 0, 0], look: [0, 0.18 * (1 - close)], blink: close > 0.9 }); }
      dropPill(k); FX.pain(t, p);
      const look = camMove(C1a, C1b, C1look, eio(clamp(lt / end))); render(look); blit();
    } });
    cue(0.38, 'plop', { gain: 0.35 }); cue(0.85, 'gulp', { gain: 0.45 }); cue(h0, 'heartbeat', { gain: 0.35 }); cue(h0 + 0.83, 'heartbeat', { gain: 0.3 }); }

  // 2 Â· it doesn't fly straight to your head (glass upper body: head throbs red, the blue pill stream goes DOWN)
  { const st = cut(1), f0 = Wd('fly', 1), h0 = Wd('head', 1);
    add({ id: 'S02', at: st, transition: { type: 'dissolve', dur: 0.35 }, note: 'glass: red headache up top, blue stream heads down the esophagus', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['esophagus', 'stomach'] });
      FX.head(t, { brain: 0.55, nerves: 0.3, alarm: 0.5 });
      CF.group.visible = true; CF.update(t, lerp(0.03, CF.U.stomach - 0.03, eio(seg(t, st + 0.1, h0 + 0.3))));
      const look = camMove(V3(0.5, 1.56, 1.6), V3(0.44, 1.52, 1.42), V3(0, 1.48, 0.06), eio(clamp(lt / d))); render(look, true, { bloom: 0.24, bloomThreshold: 0.84 }); blit();
    } });
    cue(st + 0.05, 'whoosh_soft', { gain: 0.35 }); cue(f0, 'swallow', { gain: 0.35 }); }

  // 3 Â· it DISSOLVES in your stomach (stomach close: the pill shrinks into a blue cloud)
  const STOM = V3(0.05, 1.235, 0.15);
  { const st = cut(2), d0 = Wd('dissolves', 2), end = Wd('and', 2) - 0.08;
    add({ id: 'S03', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'stomach: pill dissolves into blue', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['stomach', 'esophagus', 'gut'] }); CF.seeThrough(['stomach'], 0.35);
      const dk = eio(seg(t, d0, end + 0.1)), s = 1 - 0.8 * dk;
      pillIn.visible = dk < 0.98; pillIn.position.copy(STOM).add(V3(0, -0.012, 0)); pillIn.rotation.set(1.2, 0.3 + t * 0.4, 0.2); pillIn.scale.set(2.2 * s, 2.2 * s, 1.5 * s); pillIn.material.opacity = 1 - dk;
      CF.group.visible = true; CF.update(t, lerp(CF.U.stomach - 0.02, CF.U.stomach + 0.03, dk));
      const look = camMove(V3(0.3, 1.3, 0.62), V3(0.24, 1.28, 0.5), V3(0.045, 1.235, 0.14), eio(clamp(lt / d))); render(look, true, { bloom: 0.3, bloomThreshold: 0.8 }); blit();
    } });
    cue(d0, 'fizz', { dur: 1.4, gain: 0.35 }); }

  // 4 Â· and your BLOOD carries it (inside a vessel: blue motes stream past)
  { const st = Wd('and', 2) - 0.08, b0 = Wd('blood', 2);
    add({ id: 'S04', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'vessel: blue ibuprofen in the blood', draw(lt, d, t, blit) {
      VS.update(t * 1.3, -lt * 2.4, 0, 0, 0); blueMotes(t, -lt * 2.4, lerp(0.2, 1, eo(seg(t, st, b0 + 0.5))));
      cam.position.set(Math.sin(t * 1.4) * 0.05, 0, -lt * 2.4); cam.lookAt(0.08, -0.03, -lt * 2.4 - 5); E.render(VS.scene, cam, VLOOK); blit();
    } });
    cue(st + 0.05, 'whoosh', { gain: 0.4 }); for (const k of [0.1, 0.25, 0.4]) cue(b0 + k, 'molecule', { gain: 0.28 }); }

  // 5 Â· â€¦ all over your body (whole glass body: every artery and vein turns blue)
  { const st = Wd('all', 2) - 0.08, b0 = Wd('body', 2);
    add({ id: 'S05', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass body: blue spreads everywhere', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['heart', 'arteries', 'veins', 'liver', 'stomach', 'gut'] }); BODY.setFlow(t);
      blood(eio(seg(t, st, b0 + 0.4)));
      const look = camMove(V3(0.3, 1.2, 2.3), V3(0.24, 1.18, 2.75), V3(0, 1.02, 0), eio(clamp(lt / d))); render(look, true, { bloom: 0.3, bloomThreshold: 0.8, ao: 0 }); blit();
    } });
    cue(st, 'shimmer', { dur: 1.3, gain: 0.35 }); }

  // 6 Â· where you're HURTING (glass head: the pain throbs red)
  { const st = cut(3), h0 = Wd('hurting', 3);
    add({ id: 'S06', at: st, transition: { type: 'whip', dur: 0.3 }, note: 'glass head throbs red', draw(lt, d, t, blit) {
      reset(t, { xray: true }); face(H, 'neutral', 1, t, { blink: false });
      const k = eio(seg(t, st, h0 + 0.3)); FX.head(t, { brain: 1.0 * k, nerves: 0.5 * k, alarm: k });
      const look = camMove(V3(0.42, 1.74, 0.72), V3(0.36, 1.72, 0.62), V3(0, 1.69, 0.04), eio(clamp(lt / d))); render(look, true, LHEAD); blit();
    } });
    cue(h0, 'heartbeat', { gain: 0.4 }); cue(h0 + 0.83, 'heartbeat', { gain: 0.35 }); }

  // 7 Â· your cells make chemicals called PROSTAGLANDINS (enzyme factory pumps out red molecules)
  { const st = Wd('your', 3) - 0.08, m0 = Wd('make', 3), p0 = Wd('prostaglandins', 3);
    add({ id: 'S07', at: st, transition: { type: 'zoomblur', dur: 0.35 }, note: 'enzyme pumps out red prostaglandins', draw(lt, d, t, blit) {
      EZ.update(t, { make: eio(seg(t, m0 - 0.3, p0 + 0.2)) });
      ezRender(eio(clamp(lt / d)), 0.25, blit);
    } });
    cue(st + 0.05, 'whoosh_soft', { gain: 0.35 }); for (let k = 0; k < 6; k++) cue(m0 + k * 0.42, 'molecule', { gain: 0.3 }); }

  // 8 Â· which turn up the VOLUME (nerve endings: red prostaglandins dock, receptors glow red)
  { const st = cut(4), v0 = Wd('volume', 4);
    add({ id: 'S08', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'synapse: red prostaglandins dock on the pain nerve', draw(lt, d, t, blit) {
      SY.recolor(PG_PAL, '#FF2A1A');
      SY.update(t, { adenosine: eio(seg(t, st, v0 + 0.4)) });
      const k = eio(clamp(lt / d)), kv = 0.3 * eio(seg(t, v0, v0 + 0.8)); const [fw, tw] = SY.cam.wide, [fc, tc] = SY.cam.close;
      cam2.position.copy(fw.clone().lerp(tw, 0.12 * k).lerp(fc, kv)); const to = tw.clone().lerp(tc, kv); cam2.lookAt(to); synRender(to, blit);
    } });
    cue(st + 0.05, 'whoosh_soft', { gain: 0.35 }); for (let k = 0; k < 5; k++) cue(st + 0.25 + k * 0.17, 'molecule', { gain: 0.35 }); }

  // 9 Â· on your PAIN NERVES (glass head side: nerves flash red, brain red)
  { const st = Wd('on', 4) - 0.08, p0 = Wd('pain', 4);
    add({ id: 'S09', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass head: pain nerves flash', draw(lt, d, t, blit) {
      reset(t, { xray: true }); wince(t, 1, { blink: false });
      FX.head(t, { nerves: eio(seg(t, st, p0 + 0.2)), alarm: 1, brain: 0.8 });
      const look = camMove(V3(0.6, 1.62, 0.42), V3(0.52, 1.66, 0.42), V3(0, 1.655, 0.08), eio(clamp(lt / d))); render(look, true, LHEAD); blit();
    } });
    cue(p0 - 0.05, 'alarm', { dur: 0.9, gain: 0.2 }); }

  // 10 Â· ibuprofen BLOCKS the enzyme that makes them (blue molecule plugs the factory, production stops)
  { const st = cut(5), b0 = Wd('blocks', 5), bt = b0 + 0.35;
    add({ id: 'S10', at: st, transition: { type: 'zoomblur', dur: 0.35 }, note: 'enzyme: blue ibuprofen plugs the pocket, red stops', draw(lt, d, t, blit) {
      EZ.update(t, { make: 1, block: eio(seg(t, b0 - 0.55, bt)), blockAt: bt, drug: eio(seg(t, st, b0)) });
      ezRender(eio(clamp(lt / d)), 0.45, blit);
    } });
    cue(b0 - 0.5, 'whoosh_soft', { gain: 0.35 }); cue(bt - 0.02, 'tock', { gain: 0.5 }); cue(bt + 0.05, 'molecule', { gain: 0.4 }); }

  // 11 Â· so in twenty to thirty minutes (glass head: the red drains out of the brain, clock ticks)
  { const st = cut(6), end = Wd('the', 6) - 0.08;
    add({ id: 'S11', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass head: red pain drains away', draw(lt, d, t, blit) {
      reset(t, { xray: true }); face(H, 'neutral', 1, t, { blink: false });
      const k = 1 - eio(seg(t, st + 0.1, end + 0.3)); FX.head(t, { brain: 0.8 * k, nerves: 0.5 * k, alarm: k });
      const look = camMove(V3(0.36, 1.72, 0.62), V3(0.42, 1.74, 0.74), V3(0, 1.69, 0.04), eio(clamp(lt / d))); render(look, true, LHEAD); blit();
    } });
    cue(st + 0.1, 'tick', { dur: 1.4, gain: 0.35 }); }

  // 12 Â· the pain FADES (face: wince melts into relief, the red glow on his head fades)
  { const st = Wd('the', 6) - 0.08, f0 = Wd('fades', 6);
    add({ id: 'S12', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'face relief, headache glow fades', draw(lt, d, t, blit) {
      reset(t); const r = eio(seg(t, f0 - 0.2, f0 + 0.6));
      face(H, { burn: 0.5 * (1 - r) + 1e-3, relief: r, neutral: 0.5 * (1 - r) }, 1, t);
      FX.pain(t, 1 - r);
      const look = camMove(V3(0.18, 1.67, 0.68), V3(0.15, 1.66, 0.58), V3(0, 1.65, 0.09), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(f0, 'sparkle', { dur: 0.8, gain: 0.3 }); }

  // 13 Â· BUT prostaglandins also PROTECT your stomach lining (cube flip; glass torso: the stomach lining glows gold)
  { const st = cut(7), p0 = Wd('protect', 7), l0 = Wd('lining', 7);
    add({ id: 'S13', at: st, transition: { type: 'flip', dur: 0.35 }, note: 'stomach lining glows protective gold', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['stomach', 'esophagus'] });
      lining(eio(seg(t, p0 - 0.2, l0 + 0.2)) * (0.85 + 0.15 * Math.sin(t * 3)));
      const look = camMove(V3(0.42, 1.34, 0.8), V3(0.32, 1.3, 0.62), V3(0.04, 1.235, 0.13), eio(clamp(lt / d))); render(look, true, { bloom: 0.26, bloomThreshold: 0.84 }); blit();
    } });
    cue(st, 'whoosh', { gain: 0.4 }); cue(p0, 'shimmer', { dur: 1.1, gain: 0.35 }); }

  // 14 Â· so it's best to take it with food or MILK (milk sip, relieved)
  { const st = cut(8), m0 = Wd('milk', 8), f0 = Wd('food', 8);
    add({ id: 'S14', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'milk sip', draw(lt, d, t, blit) {
      reset(t);
      const up = eio(seg(t, st, f0 - 0.2)), tip = eio(seg(t, f0 - 0.2, m0 + 0.1)) * (1 - eio(seg(t, m0 + 0.35, m0 + 0.7)));
      face(H, 'relief', 0.6 * (1 - tip), t, { jaw: 0.25 * tip, head: [-0.2 * tip, -0.04 * tip, 0], look: [0, -0.15 * (1 - tip)], blink: tip < 0.05 });
      glassPose(GM, t, lerp(0.3, 1, up), tip);
      const look = camMove(V3(0.5, 1.5, 1.15), V3(0.44, 1.58, 0.8), V3(0.01, 1.5, 0.12), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(m0 - 0.05, 'sip', { gain: 0.5 }); cue(m0 + 0.4, 'swallow', { gain: 0.35 }); }

  // 15 Â· and the pill never even knew (whole glass body, blue everywhere, pulling out)
  { const st = cut(9), n0 = Wd('never', 9);
    add({ id: 'S15', at: st, transition: { type: 'whip', dur: 0.3 }, note: 'glass body: blue everywhere', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['heart', 'arteries', 'veins', 'liver', 'stomach', 'gut'] }); BODY.setFlow(t); blood(1);
      const look = camMove(V3(0.22, 1.3, 1.7), V3(0.3, 1.15, 2.8), V3(0, 1.05, 0), eio(clamp(lt / d))); render(look, true, { bloom: 0.3, bloomThreshold: 0.8, ao: 0 }); blit();
    } });
    cue(st, 'whoosh', { gain: 0.35 }); cue(n0, 'shimmer', { dur: 1.0, gain: 0.3 }); }

  // 16 Â· where your pain was (calm face; then head tips back, pill drops in = frame 0)
  { const st = Wd('where', 9) - 0.08, end = T.dur, p0 = Wd('pain', 9);
    add({ id: 'S16', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'calm face â†’ tips back for the pill (loop)', draw(lt, d, t, blit) {
      reset(t);
      const back = eio(seg(t, p0, end - 0.25));
      if (back > 0.999) tipBack(t, 1); else face(H, { relief: 1 - back + 1e-3, neutral: back }, 1, t, { jaw: 1.3 * back, head: [-0.3 * back, 0, 0], neck: [-0.08 * back, 0, 0], look: [0, 0.18 * back], blink: back < 0.1 });
      if (back > 0.6) dropPill(0);
      const kc = eio(seg(t, p0 - 0.2, end - 0.05));
      cam.position.copy(lerpV(V3(0.2, 1.64, 0.9), C1a, kc)); const lk = lerpV(V3(0, 1.63, 0.09), C1look, kc); cam.lookAt(lk); render(lk); blit();
    } });
    cue(end - 0.35, 'whoosh_soft', { gain: 0.25 }); }

  return { shots: S, cues: CUES };
}
