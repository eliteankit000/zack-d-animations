// WHAT HAPPENS IF YOU DON'T DRINK WATER ALL DAY — v2 engine, MPFB hero + whole-body glass x-ray + vessel macro.
// Colour = meaning: blue = water, amber = the brain's thirst sensor + concentrated (dark) pee, white crystals = salt,
// red = heart / headache. Warm void = a long dry day.
// Loops: the last frame (tired, empty glass at the chest, warm void) = the first frame.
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
import { fastHeart } from './core/adrenaline.js';
import { chiliFX } from './core/chili_fx.js';
import { beerGlass, glassAtLips } from './core/beer_props.js';
import { face, voidMood } from './core/moods.js';

const ANAT = ['heartwall', 'brain', 'skull', 'mandible', 'tongue', 'softpalate', 'nerves', 'carotid', 'circle', 'aca', 'mca', 'basilar',
  'heart', 'liver', 'stomach', 'smallint', 'largeint', 'kidneyR', 'kidneyL', 'esophagus', 'spine', 'pelvis', 'arteries_all', 'veins_all', 'bladder'];
export const PRELOAD = { models: { hero: 'assets/models/hero_male.glb' }, hdri: { studio: 'assets/hdri/studio_small_09_2k.hdr' },
  obj: Object.fromEntries(ANAT.map((k) => [k, `assets/anatomy/${k}.obj`])) };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const lerpV = (a, b, k) => a.clone().lerp(b, k);
const WATER = '#1F8FFF', KID = '#0FA8E8', SENSOR = '#FFB23F', PEE = '#C98200';
const HEAT = 0.85;   // warm "dry day" void

function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.22, 'rgba(255,255,255,0.6)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}

export function buildShots(E) {
  const S = [], CUES = [], add = (o) => (S.push(o), o), cue = (t, type, o = {}) => CUES.push({ t: +Math.max(0, t).toFixed(3), type, ...o });
  const cut = (i) => (i === 0 ? 0 : L(i) - 0.08);
  const cam = camera(28);
  const GT = glowTex();

  // ── the world ──────────────────────────────────────────────────────────
  const V = SETS.studioVoid(A.env.studio, '#5BC4F0');
  const H = heroMan(A.models.hero, A); V.scene.add(H.group); V.scene.add(H.anatomy.group);   // heroMan does not parent its realHead
  const BODY = bodyAnatomy(A); V.scene.add(BODY.group);
  const CF = caffeineFlow(H, BODY, { color: WATER }); V.scene.add(CF.group);
  const FX = chiliFX(H, V.scene);
  const G = beerGlass({ beer: '#3FA4EC', foamH: 0, opacity: 0.3, glow: 0.12, bubbles: false, topRough: 0.35 }); V.scene.add(G.group);
  const VS = SETS.vessel(E); VS.scene.environment = A.env.studio; VS.scene.environmentIntensity = 0.08;

  // head-bone points (follow the head when it tips)
  const HB = H.B('head'); H.pose({}); H.group.updateMatrixWorld(true);
  const SEN_L = HB.worldToLocal(V3(0, 1.662, 0.04)), MOUTH_L = HB.worldToLocal(V3(0, 1.598, 0.132));
  const inHead = (L0) => { HB.updateWorldMatrix(true, false); return HB.localToWorld(L0.clone()); };
  const lipsPt = () => inHead(MOUTH_L);

  // thirst sensor (hypothalamus): amber glow + blue "hold the water" hormone sparks drifting down toward the neck
  const sen = new THREE.Group(); V.scene.add(sen);
  const senCore = new THREE.Mesh(new THREE.SphereGeometry(0.009, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(SENSOR).multiplyScalar(1.5), transparent: true, depthTest: false, toneMapped: false }));
  const senHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GT, color: SENSOR, transparent: true, depthTest: false, depthWrite: false }));
  senCore.renderOrder = senHalo.renderOrder = 12; sen.add(senCore, senHalo);
  const NPS = 50, senSp = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(NPS * 3), 3)),
    new THREE.PointsMaterial({ map: GT, color: KID, size: 0.016, transparent: true, depthTest: false, depthWrite: false }));
  senSp.renderOrder = 12; senSp.frustumCulled = false; sen.add(senSp);
  const setSensor = (t, k, sparks = 0) => {
    sen.visible = k > 0.002 || sparks > 0.002; if (!sen.visible) return; const p = inHead(SEN_L);
    const th = 0.5 + 0.5 * Math.sin(t * 9);
    senCore.position.copy(p); senHalo.position.copy(p); senCore.material.opacity = k; senHalo.material.opacity = 0.8 * k;
    senHalo.scale.setScalar(0.06 + 0.02 * th * k);
    const a = senSp.geometry.attributes.position;
    for (let i = 0; i < NPS; i++) { const u = (i / NPS + t * 0.4) % 1, sw = Math.sin(i * 2.3) * 0.012;
      a.setXYZ(i, p.x + sw * u + Math.sin(t * 2 + i) * 0.002, p.y - 0.01 - u * 0.12, p.z - 0.012 * u + Math.cos(i) * 0.006 * u); }
    a.needsUpdate = true; senSp.material.opacity = 0.95 * sparks; senSp.visible = sparks > 0.002;
  };

  // kidneys → ureters → bladder (positions measured from the real organs)
  BODY.group.updateMatrixWorld(true);
  const ctr = (o) => new THREE.Box3().setFromObject(o).getCenter(V3(0, 0, 0));
  const kid = BODY.parts.kidneys.children.map(ctr), blB = new THREE.Box3().setFromObject(BODY.parts.bladder), blC = blB.getCenter(V3(0, 0, 0));
  const KC = kid[0].clone().add(kid[1]).multiplyScalar(0.5);
  const ureters = kid.map((k) => {
    const s = Math.sign(k.x) || 1, hil = V3(k.x * 0.55, k.y - 0.01, k.z + 0.01);
    return new THREE.CatmullRomCurve3([hil, V3(s * 0.045, (hil.y + blB.max.y) / 2 + 0.03, k.z + 0.02), V3(s * 0.05, blB.max.y + 0.03, blC.z - 0.03), V3(s * 0.02, blB.max.y - 0.01, blC.z - 0.01)]);
  });
  const NW = 240, wPos = new Float32Array(NW * 3), wGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(wPos, 3));
  const wPts = new THREE.Points(wGeo, new THREE.PointsMaterial({ map: GT, color: PEE, size: 0.024, transparent: true, depthTest: false, depthWrite: false }));
  wPts.renderOrder = 11; wPts.frustumCulled = false; V.scene.add(wPts);
  const wTmp = V3(0, 0, 0);
  const setPee = (t, k, frac = 0.35) => {   // thin trickle: only a fraction of the drops
    wPts.visible = k > 0.002; if (!wPts.visible) return; const n = Math.round(NW * frac); wGeo.setDrawRange(0, n);
    for (let i = 0; i < n; i++) { const c = ureters[i % 2], u = ((i * 0.6180339) % 1 + t * 0.35) % 1; c.getPoint(u, wTmp);
      wPos[i * 3] = wTmp.x + Math.sin(i * 7.1) * 0.002; wPos[i * 3 + 1] = wTmp.y + Math.sin(i * 3.3) * 0.002; wPos[i * 3 + 2] = wTmp.z + Math.cos(i * 5.7) * 0.002; }
    wGeo.attributes.position.needsUpdate = true; wPts.material.opacity = k;
  };
  // "hold on to every drop": blue drops spiral INTO each kidney
  const NK = 120, kPos = new Float32Array(NK * 3), kGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(kPos, 3));
  const kPts = new THREE.Points(kGeo, new THREE.PointsMaterial({ map: GT, color: KID, size: 0.024, transparent: true, depthTest: false, depthWrite: false }));
  kPts.renderOrder = 11; kPts.frustumCulled = false; V.scene.add(kPts);
  const setPull = (t, k) => {
    kPts.visible = k > 0.002; if (!kPts.visible) return;
    for (let i = 0; i < NK; i++) { const c = kid[i % 2], u = ((i * 0.381966) % 1 + t * 0.6) % 1, r = 0.075 * (1 - u), a = i * 2.4 + u * 4;
      kPos[i * 3] = c.x + Math.cos(a) * r; kPos[i * 3 + 1] = c.y + Math.sin(i * 1.7) * r * 0.9; kPos[i * 3 + 2] = c.z + Math.sin(a) * r; }
    kGeo.attributes.position.needsUpdate = true; kPts.material.opacity = 0.95 * k;
  };

  // organ / vessel tints
  const SAVE = {}; for (const k of ['arteries', 'veins', 'kidneys', 'bladder']) { const m = BODY.mats[k]; SAVE[k] = { c: m.color.clone(), e: m.emissive.clone(), i: m.emissiveIntensity }; }
  const tint = (n, col, k, ei = 0.9, cmix = 0.6) => { const m = BODY.mats[n], s = SAVE[n]; const c = new THREE.Color(col); m.color.copy(s.c).lerp(c, cmix * k); m.emissive.copy(s.e).lerp(c, k); m.emissiveIntensity = s.i + (ei - s.i) * k; };
  const DARKB = new THREE.Color('#5A1018');
  const thick = (k) => { for (const n of ['arteries', 'veins']) { const m = BODY.mats[n], s = SAVE[n]; m.color.copy(s.c).lerp(DARKB, 0.55 * k); m.emissiveIntensity = s.i * (1 - 0.6 * k); } };
  const resetMats = () => { for (const n in SAVE) { const m = BODY.mats[n], s = SAVE[n]; m.color.copy(s.c); m.emissive.copy(s.e); m.emissiveIntensity = s.i; } };

  // brain shrink: scale the realHead brain about its own centre, and let it sag a little (pulls away from the skull top)
  const BR = H.anatomy.parts.brain;
  const bb = new THREE.Box3(); BR.children.forEach((m) => { m.geometry.computeBoundingBox(); bb.union(m.geometry.boundingBox); });
  const BRC = bb.getCenter(V3(0, 0, 0));
  const setShrink = (k) => { const s = 1 - 0.09 * k; BR.scale.setScalar(s); BR.position.copy(BRC).multiplyScalar(1 - s); BR.position.z -= 5 * k; };   // BP mm, z = up

  // red throbbing headache glow inside the glass head
  const ache = new THREE.Sprite(new THREE.SpriteMaterial({ map: GT, color: '#FF2A1A', transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  ache.renderOrder = 12; V.scene.add(ache);
  const ACHE_L = HB.worldToLocal(V3(0, 1.72, 0.05));
  const setAche = (t, k) => { ache.visible = k > 0.002; if (!ache.visible) return; ache.position.copy(inHead(ACHE_L));
    const th = 0.5 + 0.5 * Math.sin(t * 6.5); ache.material.opacity = k * (0.35 + 0.35 * th); ache.scale.setScalar(0.22 + 0.04 * th); };

  // vessel: white salt crystals + blue water motes
  const moteSet = (n, color, seedStart, geo, mul = 1.6) => {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(mul), toneMapped: false }), n);
    let seed = seedStart; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const sd = []; for (let i = 0; i < n; i++) { const a = rnd() * 6.283, r = 0.25 + rnd() * 0.95; sd.push([Math.cos(a) * r, Math.sin(a) * r, -rnd() * 22, 0.6 + rnd() * 0.8, rnd() * 6]); }
    m.frustumCulled = false; VS.scene.add(m); const dm = new THREE.Object3D();
    return (t, camZ, frac, spd = 1) => {
      m.count = Math.round(n * clamp(frac)); m.visible = frac > 0.001;
      for (let i = 0; i < n; i++) { const [x, y, z0, s, r0] = sd[i]; const z = camZ - 1 - ((((camZ - 1 - (z0 - t * 1.4 * s * spd)) % 22) + 22) % 22);
        dm.position.set(x + 0.05 * Math.sin(t * 2 + i), y + 0.05 * Math.cos(t * 1.7 + i), z); dm.rotation.set(r0 + t * 0.8, r0 * 1.3 + t * 0.6, 0); dm.scale.setScalar(0.6 + 0.5 * s); dm.updateMatrix(); m.setMatrixAt(i, dm.matrix); }
      m.instanceMatrix.needsUpdate = true;
    };
  };
  const saltMotes = moteSet(160, '#F4F8FF', 31, new THREE.BoxGeometry(0.06, 0.06, 0.06), 1.15);
  const waterMotes = moteSet(220, WATER, 17, new THREE.SphereGeometry(0.05, 16, 12));

  window.__D = { H, BODY, CF, FX, V, G, kid, blC, BR, BRC };

  // ── looks ──────────────────────────────────────────────────────────────
  const LOOK = { aperture: 0.0015, maxblur: 0.006, bloom: 0.12, bloomThreshold: 0.9, vignette: 0.28, grain: 0.012, warm: 0.03 };
  const LX = { aperture: 0.0008, maxblur: 0.005, bloom: 0.3, bloomThreshold: 0.78, vignette: 0.28, grain: 0.01 };
  const LHEAD = { exposure: 0.85, bloom: 0.2, bloomThreshold: 0.86 };
  const VLOOK = { aperture: 0, bloom: 0.3, bloomThreshold: 0.8, exposure: 0.85, ao: 0, vignette: 0.3 };
  let mood = {};
  const DBG = (new URLSearchParams(location.search).get('cam') || '').split(',').map(Number);
  const render = (target, xray = false, extra = {}) => (DBG.length === 6 && (cam.position.set(DBG[0], DBG[1], DBG[2]), cam.lookAt(DBG[3], DBG[4], DBG[5]), target = V3(DBG[3], DBG[4], DBG[5])), E.render(V.scene, cam, { ...(xray ? LX : LOOK), ...mood, focus: cam.position.distanceTo(target), ...extra }));
  const camMove = (a, b, look, k) => { cam.position.copy(lerpV(a, b, k)); cam.lookAt(look); return look; };
  const vessel = (t, z, { salt = 0, water = 0, dark = 0, spd = 1, wob = 0.05 } = {}) => {
    VS.update(t, z, 0, dark, 0); saltMotes(t, z, salt, spd); waterMotes(t, z, water, spd);
    cam.position.set(Math.sin(t * 1.4) * wob, 0, z); cam.lookAt(0.08, -0.03, z - 5); E.render(VS.scene, cam, VLOOK);
  };

  /** per-frame reset: skin hero, everything else hidden */
  const reset = (t, { xray = false, body = null, heat = 0 } = {}) => {
    H.group.visible = true; H.pose({}); H.setXray(xray); H.anatomy.reset(); H.anatomy.boneMat.opacity = 0.1; setShrink(0);
    BODY.group.visible = !!body; if (body) BODY.show(body);
    CF.group.visible = false; CF.reset(); fastHeart(BODY, t, 68); resetMats(); FX.reset(t);
    setSensor(t, 0, 0); setPee(t, 0); setPull(t, 0); setAche(t, 0);
    G.group.visible = false; mood = voidMood(V, 0, heat) || {};
  };

  // the glass in his right hand: up 0 = held at the chest … 1 = rim at his lips; tip 0..1 = tipped up to drink
  const REST = V3(0.02, 1.08, 0.33), YAW = -2.44;
  const glassPose = (t, up, tip, level) => {
    G.group.visible = true; up = clamp(up);
    const front = V3(0.02, 1.36, 0.34);
    G.group.rotation.set(-0.12 * up, YAW, 0, 'XYZ'); G.group.position.copy(lerpV(REST, front, eio(clamp(up / 0.7))));
    if (up > 0.55) {
      const k = clamp((up - 0.55) / 0.45), saved = G.group.position.clone(), sx = G.group.rotation.x;
      glassAtLips(G, lipsPt().add(V3(0, -0.017, 0.012)), lerp(0.35, 0.95, tip), YAW);
      G.group.position.lerpVectors(saved, G.group.position, eio(k));
      G.group.rotation.set(lerp(sx, G.group.rotation.x, eio(k)), YAW, 0, 'XYZ');
    }
    G.setLevel(level); G.update(t);
    H.holdR(G.group, G.GRIP, { curl: 0.42, thumb: 0.7 });
  };
  // tired + hot: heavy lids, eyes down
  const tired = (t, k = 1, extra = {}) => face(H, { sleepy: 0.75 * k + 1e-3, neutral: 1 - 0.75 * k }, 1, t, { look: [0, -0.12 * k], ...extra });
  const C1a = V3(0.5, 1.5, 1.15), C1b = V3(0.42, 1.55, 0.9), C1look = V3(0.01, 1.48, 0.12);   // his LEFT side: the raised arm stays behind the glass

  // 1 · if you go ALL DAY without drinking water (tired, sweating, empty glass at the chest, warm void)
  { const end = cut(1);
    add({ id: 'S01', at: 0, note: 'tired, sweaty, empty glass, warm void', draw(lt, d, t, blit) {
      reset(t, { heat: HEAT }); tired(t); FX.sweat(t, 0.45); glassPose(t, 0.45, 0, 0);
      const k = eio(clamp(lt / end)); cam.position.copy(lerpV(C1a, C1b, k)); const lk = lerpV(C1look, V3(0.0, 1.56, 0.12), k); cam.lookAt(lk); render(lk); blit();
    } });
    cue(0.05, 'whoosh_soft', { gain: 0.25 }); cue(Wd('day', 0), 'tick', { dur: 1.0, gain: 0.25 }); }

  // 2 · your blood gets a little THICKER, and SALTIER (inside a vessel: slow, dark, white salt crystals appear)
  { const st = cut(1), th0 = Wd('thicker', 1), s0 = Wd('saltier', 1);
    add({ id: 'S02', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'vessel: blood slows and darkens, salt crystals', draw(lt, d, t, blit) {
      const k = eio(seg(t, th0 - 0.3, th0 + 0.5));
      vessel(t * lerp(1.2, 0.6, k), -lt * lerp(2.2, 1.3, k), { dark: 0.3 * k, salt: eo(seg(t, s0 - 0.25, s0 + 0.5)) * 0.9, spd: lerp(1, 0.6, k) }); blit();
    } });
    cue(st + 0.05, 'whoosh', { gain: 0.4 }); cue(th0, 'slide', { dur: 0.8, gain: 0.25 }); for (const k of [0, 0.15, 0.3]) cue(s0 + k, 'molecule', { gain: 0.3 }); }

  // 3 · a tiny SENSOR in your brain NOTICES (glass head side: the hypothalamus blinks amber) … and TELLS (blue sparks drip down)
  { const st = cut(2), s0 = Wd('sensor', 2), n0 = Wd('notices', 2), t0 = Wd('tells', 3);
    add({ id: 'S03', at: st, transition: { type: 'whip', dur: 0.3 }, note: 'glass head: thirst sensor blinks amber, hormone sparks drip down', draw(lt, d, t, blit) {
      reset(t, { xray: true });
      const k = eio(seg(t, s0 - 0.2, s0 + 0.3)) * (1 + 0.4 * eob(seg(t, n0 - 0.1, n0 + 0.4)));
      setSensor(t, Math.min(1, k), eio(seg(t, t0 - 0.3, t0 + 0.2)));
      const kk = eio(clamp(lt / d)); cam.position.copy(lerpV(V3(0.62, 1.67, 0.34), V3(0.44, 1.665, 0.22), kk)); const look = V3(0, 1.66, 0.06); cam.lookAt(look);
      render(look, true, LHEAD); blit();
    } });
    cue(st, 'whoosh_soft', { gain: 0.35 }); cue(s0, 'shimmer', { dur: 0.6, gain: 0.3 }); cue(n0, 'alarm', { dur: 0.6, gain: 0.15 }); cue(t0, 'sparkle', { dur: 0.8, gain: 0.3 }); }

  // 4 · your KIDNEYS hold on to every DROP (glass torso: kidneys glow blue, blue drops spiral back in)
  { const st = Wd('kidneys', 3) - 0.08, k0 = Wd('kidneys', 3), h0 = Wd('hold', 3);
    add({ id: 'S04', at: st, transition: { type: 'whip', dur: 0.3 }, note: 'kidneys glow blue, water pulled back in', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['kidneys', 'bladder', 'spine'] }); BODY.setFlow(t);
      tint('kidneys', KID, eio(seg(t, k0 - 0.2, k0 + 0.3)), 0.9, 0.85); setPull(t, eio(seg(t, h0 - 0.2, h0 + 0.3)));
      const look = V3(0, KC.y - 0.02, KC.z);
      camMove(V3(0.3, KC.y + 0.08, KC.z + 0.85), V3(0.2, KC.y + 0.05, KC.z + 0.66), look, eio(clamp(lt / d))); render(look, true); blit();
    } });
    cue(st, 'whoosh', { gain: 0.4 }); cue(k0, 'shimmer', { dur: 0.8, gain: 0.35 }); cue(Wd('every', 3), 'bubbles', { dur: 0.8, gain: 0.25 }); }

  // 5 · so your pee turns DARK YELLOW (kidneys → bladder: a thin amber trickle, bladder turns amber)
  { const st = cut(4), d0 = Wd('dark', 4);
    add({ id: 'S05', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'thin dark-yellow trickle into the bladder', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['kidneys', 'bladder', 'spine', 'pelvis'] }); BODY.setFlow(t);
      tint('kidneys', KID, 0.45, 0.45, 0.55); const k = eio(seg(t, d0 - 0.3, d0 + 0.5));
      setPee(t, eio(seg(t, st - 0.1, st + 0.3)), 0.4); tint('bladder', PEE, k, 0.7, 1.0);
      const kk = eio(clamp(lt / d)), look = lerpV(V3(0, KC.y - 0.06, KC.z + 0.02), V3(0, blC.y + 0.06, blC.z), kk);
      camMove(V3(0.07, KC.y - 0.03, KC.z + 0.8), V3(0.06, blC.y + 0.1, blC.z + 0.62), look, kk); render(look, true); blit();
    } });
    cue(st + 0.1, 'pour', { dur: 0.9, gain: 0.18 }); cue(d0, 'shimmer', { dur: 0.6, gain: 0.25 }); }

  // 6 · THEN your heart beats FASTER (cube flip; heart close, the beat speeds up)
  { const st = cut(5), f0 = Wd('faster', 5), end = Wd('because', 5) - 0.08;
    const bpmAt = (t) => lerp(72, 118, eio(seg(t, f0 - 0.3, f0 + 0.3)));
    add({ id: 'S06', at: st, transition: { type: 'flip', dur: 0.35 }, note: 'heart close: beat speeds up', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['heart', 'arteries', 'veins'] }); fastHeart(BODY, t, bpmAt(t)); BODY.setFlow(t);
      const look = camMove(V3(0.24, 1.44, 0.72), V3(0.2, 1.42, 0.62), V3(0.02, 1.37, 0.1), eio(clamp(lt / d))); render(look, true); blit();
    } });
    cue(st, 'whoosh', { gain: 0.45 }); cue(st + 0.1, 'heartbeat_fast', { dur: f0 - st - 0.1, bpm: 76, gain: 0.5 }); cue(f0, 'heartbeat_fast', { dur: end - f0 + 0.1, bpm: 118, gain: 0.55 }); }

  // 7 · because there's LESS BLOOD to go around (whole glass body: vessels dark and sluggish, fast heart)
  { const st = Wd('because', 5) - 0.08, l0 = Wd('less', 5);
    add({ id: 'S07', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass body: dark, sluggish vessels', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['heart', 'arteries', 'veins', 'kidneys'] }); fastHeart(BODY, t, 118);
      const k = eio(seg(t, l0 - 0.3, l0 + 0.5)); thick(k); BODY.setFlow(t * (1 - 0.5 * k));
      const look = camMove(V3(0.26, 1.22, 1.7), V3(0.3, 1.18, 2.2), V3(0, 1.08, 0), eio(clamp(lt / d))); render(look, true, { ao: 0, warm: 0.06 * k }); blit();
    } });
    cue(st, 'heartbeat_fast', { dur: L(6) - st - 0.2, bpm: 118, gain: 0.4 }); cue(l0, 'slide', { dur: 0.9, gain: 0.25 }); }

  // 8 · your brain can even SHRINK a tiny bit, and PULL AWAY from your skull (glass head side: brain shrinks, sags)
  { const st = cut(6), s0 = Wd('shrink', 6), p0 = Wd('pull', 6), sk0 = Wd('skull', 6);
    add({ id: 'S08', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass head: brain shrinks away from the skull', draw(lt, d, t, blit) {
      reset(t, { xray: true }); face(H, 'neutral', 1, t, { blink: false });
      const k = 0.55 * eio(seg(t, s0 - 0.1, s0 + 0.6)) + 0.45 * eio(seg(t, p0 - 0.1, sk0 + 0.3)); setShrink(k);
      H.anatomy.boneMat.opacity = 0.1 + 0.22 * eio(seg(t, p0 - 0.2, sk0));
      const kk = eio(clamp(lt / d)); cam.position.copy(lerpV(V3(0.86, 1.72, 0.36), V3(0.74, 1.71, 0.3), kk)); const look = V3(0, 1.7, 0.05); cam.lookAt(look);
      render(look, true, LHEAD); blit();
    } });
    cue(st, 'whoosh_soft', { gain: 0.35 }); cue(s0, 'slide', { dur: 0.9, gain: 0.3 }); cue(p0, 'slide', { dur: 0.9, gain: 0.25 }); }

  // 9 · which is what GIVES you that (glass head 3/4: the shrunken brain + nerves throb red)
  { const st = cut(7), g0 = Wd('gives', 7);
    add({ id: 'S09', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'shrunken brain throbs red', draw(lt, d, t, blit) {
      reset(t, { xray: true }); setShrink(1); setAche(t, eio(seg(t, st, g0 + 0.3)));
      const k = eio(seg(t, st, g0 + 0.3)); FX.head(t, { brain: 0.9 * k, nerves: 0.5 * k, alarm: k });
      const look = camMove(V3(0.42, 1.74, 0.72), V3(0.36, 1.72, 0.62), V3(0, 1.69, 0.04), eio(clamp(lt / d))); render(look, true, LHEAD); blit();
    } });
    cue(g0, 'heartbeat', { gain: 0.4 }); cue(g0 + 0.8, 'heartbeat', { gain: 0.35 }); }

  // 10 · … dehydration HEADACHE (face: wince, red headache glow, sweat, warm void)
  { const st = Wd('dehydration', 7) - 0.08, h0 = Wd('headache', 7);
    add({ id: 'S10', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'face: wince, red headache glow, sweat', draw(lt, d, t, blit) {
      reset(t, { heat: HEAT }); const w = eio(seg(t, st, h0 + 0.2));
      face(H, { neutral: 1 - w + 1e-3, burn: 0.5 * w, sleepy: 0.3 }, 1, t, { jaw: 0.08 * w });
      FX.pain(t, w);
      const look = camMove(V3(0.18, 1.67, 0.7), V3(0.15, 1.66, 0.58), V3(0, 1.65, 0.09), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(h0, 'heartbeat', { gain: 0.4 }); cue(h0 + 0.7, 'heartbeat', { gain: 0.35 }); }

  // 11 · BUT a glass of water (cube flip; full glass rises, he drinks, from his LEFT; void cools back to day blue)
  { const st = cut(8), g0 = Wd('glass', 8), w0 = Wd('water', 8), end = Wd('starts', 8) - 0.08;
    add({ id: 'S11', at: st, transition: { type: 'flip', dur: 0.35 }, note: 'drinks a full glass of water', draw(lt, d, t, blit) {
      const cool = eio(seg(t, w0, end + 0.3)); reset(t, { heat: HEAT * (1 - cool) });
      const up = lerp(0.35, 1, eio(seg(t, st, g0 + 0.2))), tip = eio(seg(t, g0 + 0.05, w0 + 0.2));
      face(H, { relief: 0.5 * tip + 1e-3, neutral: 1 - 0.5 * tip }, 1, t, { jaw: 0.25 * tip, head: [-0.2 * tip, -0.04 * tip, 0], look: [0, -0.15 * (1 - tip)], blink: tip < 0.05 });
      glassPose(t, up, tip, lerp(0.85, 0.45, eio(seg(t, w0, end + 0.2))));
      const kk = eio(clamp(lt / d)); cam.position.copy(lerpV(V3(0.5, 1.5, 1.15), V3(0.46, 1.6, 0.92), kk)); const look = lerpV(V3(0.01, 1.5, 0.12), V3(0.01, 1.6, 0.12), kk); cam.lookAt(look); render(look); blit();
    } });
    cue(st, 'whoosh', { gain: 0.4 }); cue(w0 - 0.05, 'sip', { gain: 0.5 }); cue(w0 + 0.4, 'swallow', { gain: 0.45 }); }

  // 12 · starts reaching your … (glass torso: blue water streams down the oesophagus into stomach + gut)
  { const st = Wd('starts', 8) - 0.08, r0 = Wd('reaching', 8), end = Wd('blood', 8) - 0.08;
    add({ id: 'S12', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'glass torso: blue water stream down to the gut', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['esophagus', 'stomach', 'gut', 'heart', 'arteries', 'veins'] }); thick(0.6 * (1 - eio(seg(t, r0, end + 0.3))));
      const u = lerp(CF.U.eso, CF.U.gut + 0.02, eio(seg(t, st, end + 0.15)));
      CF.group.visible = true; CF.update(t, u); BODY.setFlow(t);
      const c = CF.camFor(u); cam.position.copy(c.from); cam.lookAt(c.to);
      E.render(V.scene, cam, { ...LX, aperture: 0.0006, bloom: 0.35, bloomThreshold: 0.8, focus: c.focus }); blit();
    } });
    cue(st + 0.05, 'whoosh_soft', { gain: 0.35 }); cue(r0, 'pour', { dur: 0.8, gain: 0.25 }); }

  // 13 · your BLOOD in about FIVE MINUTES (inside a vessel: blue water motes flow in, the blood speeds up and brightens)
  { const st = Wd('blood', 8) - 0.08, f0 = Wd('five', 8);
    add({ id: 'S13', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'vessel: blue water arrives, blood brightens', draw(lt, d, t, blit) {
      const k = eo(seg(t, st, f0 + 0.3));
      vessel(t * lerp(0.8, 1.3, k), -lt * lerp(1.5, 2.4, k), { water: lerp(0.15, 0.9, k), dark: 0.25 * (1 - k), spd: lerp(0.7, 1, k) }); blit();
    } });
    cue(st + 0.05, 'whoosh', { gain: 0.4 }); for (const k of [0.1, 0.25, 0.4]) cue(st + k, 'molecule', { gain: 0.3 }); cue(f0, 'tick', { dur: 0.9, gain: 0.3 }); }

  // 14 · and your body goes BACK TO NORMAL (glass head: the brain swells back to full size, calm)
  { const st = cut(9), b0 = Wd('back', 9);
    add({ id: 'S14', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass head: brain back to full size', draw(lt, d, t, blit) {
      reset(t, { xray: true }); face(H, 'relief', 0.6, t, { blink: false });
      setShrink(1 - eio(seg(t, st + 0.1, b0 + 0.5)));
      const look = camMove(V3(0.36, 1.72, 0.62), V3(0.42, 1.74, 0.76), V3(0, 1.69, 0.04), eio(clamp(lt / d))); render(look, true, LHEAD); blit();
    } });
    cue(st, 'whoosh_soft', { gain: 0.3 }); cue(b0, 'sparkle', { dur: 0.9, gain: 0.35 }); }

  // 15 · until you FORGET AGAIN (hero: relief → tired, empty glass lowered to the chest, void warms = frame 0)
  { const st = Wd('until', 9) - 0.08, f0 = Wd('forget', 9), end = T.dur;
    add({ id: 'S15', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'relief → tired again, empty glass (loop)', draw(lt, d, t, blit) {
      const k = eio(seg(t, f0 - 0.2, end - 0.3)); reset(t, { heat: HEAT * k });
      face(H, { relief: 0.6 * (1 - k) + 1e-3, sleepy: 0.75 * k, neutral: 0.4 * (1 - k) + 0.25 * k }, 1, t, { look: [0, -0.12 * k] });
      FX.sweat(t, 0.45 * k); glassPose(t, lerp(0.75, 0.45, eio(seg(t, st, f0))), 0, 0);
      const kc = eio(seg(t, st, end));
      cam.position.copy(lerpV(V3(0.42, 1.58, 1.0), C1a, kc)); const lk = lerpV(V3(0.01, 1.54, 0.12), C1look, kc); cam.lookAt(lk); render(lk); blit();
    } });
    cue(f0, 'whoosh_soft', { gain: 0.25 }); }

  return { shots: S, cues: CUES };
}
