// WHAT HAPPENS WHEN YOU DRINK A BEER â€” v2 engine, MPFB hero + whole-body glass x-ray.
// Colour = meaning: amber = alcohol, blue = the brain's brakes, green = its accelerator, cyan = water / the water-saving
// hormone, purple = acetaldehyde (toxic). cut(i) = just before line i, Wd('word', i) = when that word is said.
// Loops: the last frame (glass held at the chest, day void) is the first frame's pose.
import * as THREE from 'three';
import { clamp, lerp, seg, eo, eio, eob } from './core/lib.js';
import { L, Wd, T } from './core/timing.js';
import { camera } from './core/engine.js';
import * as SETS from './core/sets.js';
import { A } from './core/assets.js';
import { heroMan } from './core/hero.js';
import { bodyAnatomy } from './core/anatomy_body.js';
import { beerGlass, glassAtLips } from './core/beer_props.js';
import { synapseScene } from './core/synapse.js';
import { caffeineFlow } from './core/caffeine_flow.js';
import { adrenalineFX, fastHeart } from './core/adrenaline.js';
import { face, voidMood } from './core/moods.js';
import { headFX } from './core/head_fx.js';

const ANAT = ['heartwall', 'brain', 'skull', 'mandible', 'tongue', 'softpalate', 'nerves', 'carotid', 'circle', 'aca', 'mca', 'basilar',
  'heart', 'liver', 'stomach', 'smallint', 'largeint', 'kidneyR', 'kidneyL', 'esophagus', 'trachea',
  'ribcage', 'spine', 'pelvis', 'arteries_all', 'veins_all', 'bladder'];
export const PRELOAD = { models: { hero: 'assets/models/hero_male.glb' }, hdri: { studio: 'assets/hdri/studio_small_09_2k.hdr' },
  obj: Object.fromEntries(ANAT.map((k) => [k, `assets/anatomy/${k}.obj`])) };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const lerpV = (a, b, k) => a.clone().lerp(b, k);
const AMBER = '#FFA51F', WATER = '#38D3FF', KID = '#0FA8E8', TOX = '#B04CFF';
const GO_PAL = { C: '#52E58A', N: '#1FAE5A', O: '#B8FFD0', bond: '#E2FFEC' };
const AL_PAL = { C: '#FFAE2E', N: '#E8781A', O: '#FFE08A', bond: '#FFEBC8' };

function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.22, 'rgba(255,255,255,0.6)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}

export function buildShots(E) {
  const S = [], CUES = [], add = (o) => (S.push(o), o), cue = (t, type, o = {}) => CUES.push({ t: +Math.max(0, t).toFixed(3), type, ...o });
  const cut = (i) => (i === 0 ? 0 : L(i) - 0.08);
  const cam = camera(28), cam2 = camera(34);
  const GT = glowTex();

  // â”€â”€ the world â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const V = SETS.studioVoid(A.env.studio, '#5BC4F0');
  const H = heroMan(A.models.hero, A); V.scene.add(H.group); V.scene.add(H.anatomy.group);   // heroMan does not parent its realHead
  const BODY = bodyAnatomy(A); V.scene.add(BODY.group);
  const CF = caffeineFlow(H, BODY, { color: AMBER }); V.scene.add(CF.group);
  const LIV = adrenalineFX(A, BODY, { obj: 'liver', color: AMBER, hot: '#FFE2A8', base: '#8A3A30', haloScale: 2.4, count: 700 });
  const HFX = headFX(H);
  const G = beerGlass(); V.scene.add(G.group);
  const SY = synapseScene(E, A);
  const VS = SETS.vessel(E); VS.scene.environment = A.env.studio; VS.scene.environmentIntensity = 0.08;

  // pituitary: a small cyan "water-saving hormone" glow under the brain (rest point stored in head-bone space)
  const HB = H.B('head'); H.pose({}); H.group.updateMatrixWorld(true);
  const PIT_L = HB.worldToLocal(V3(0, 1.648, 0.045)), MOUTH_L = HB.worldToLocal(V3(0, 1.598, 0.132));
  const inHead = (L0) => { HB.updateWorldMatrix(true, false); return HB.localToWorld(L0.clone()); };
  const pit = new THREE.Group(); V.scene.add(pit);
  const pitCore = new THREE.Mesh(new THREE.SphereGeometry(0.011, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(WATER).multiplyScalar(1.6), transparent: true, depthTest: false, toneMapped: false }));
  const pitHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GT, color: '#0FA8E8', transparent: true, depthTest: false, depthWrite: false }));
  pitCore.renderOrder = pitHalo.renderOrder = 12; pit.add(pitCore, pitHalo);
  // hormone sparks drifting down from it into the neck vessels
  const NPS = 40, pitSp = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(NPS * 3), 3)),
    new THREE.PointsMaterial({ map: GT, color: '#0FA8E8', size: 0.008, transparent: true, depthTest: false, depthWrite: false }));
  pitSp.renderOrder = 12; pitSp.frustumCulled = false; pit.add(pitSp);
  const setPit = (t, k) => {
    pit.visible = k > 0.002; if (!pit.visible) return; const p = inHead(PIT_L); pitCore.position.copy(p); pitHalo.position.copy(p);
    pitCore.material.opacity = k; pitHalo.material.opacity = 0.75 * k; pitHalo.scale.setScalar(0.07 + 0.012 * Math.sin(t * 5));
    const a = pitSp.geometry.attributes.position;
    for (let i = 0; i < NPS; i++) { const u = (i / NPS + t * 0.35) % 1, sw = Math.sin(i * 2.3) * 0.012;
      a.setXYZ(i, p.x + sw * u + Math.sin(t * 2 + i) * 0.002, p.y - u * 0.09, p.z - 0.01 * u + Math.cos(i) * 0.006 * u); }
    a.needsUpdate = true; pitSp.material.opacity = 0.9 * k;
  };

  // kidneys â†’ ureters â†’ bladder: cyan water stream (positions measured from the real organs)
  BODY.group.updateMatrixWorld(true);
  const ctr = (o) => new THREE.Box3().setFromObject(o).getCenter(V3(0, 0, 0));
  const kid = BODY.parts.kidneys.children.map(ctr), blB = new THREE.Box3().setFromObject(BODY.parts.bladder), blC = blB.getCenter(V3(0, 0, 0));
  const ureters = kid.map((k) => {
    const s = Math.sign(k.x) || 1, hil = V3(k.x * 0.55, k.y - 0.01, k.z + 0.01);
    return new THREE.CatmullRomCurve3([hil, V3(s * 0.045, (hil.y + blB.max.y) / 2 + 0.03, k.z + 0.02), V3(s * 0.05, blB.max.y + 0.03, blC.z - 0.03), V3(s * 0.02, blB.max.y - 0.01, blC.z - 0.01)]);
  });
  const NW = 240, wPos = new Float32Array(NW * 3), wGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(wPos, 3));
  const wPts = new THREE.Points(wGeo, new THREE.PointsMaterial({ map: GT, color: '#0FA8E8', size: 0.02, transparent: true, depthTest: false, depthWrite: false }));
  wPts.renderOrder = 11; wPts.frustumCulled = false; V.scene.add(wPts);
  const wTmp = V3(0, 0, 0);
  const setWater = (t, k) => {
    wPts.visible = k > 0.002; if (!wPts.visible) return;
    for (let i = 0; i < NW; i++) { const c = ureters[i % 2], u = ((i * 0.6180339) % 1 + t * 0.55) % 1; c.getPoint(u, wTmp);
      wPos[i * 3] = wTmp.x + Math.sin(i * 7.1) * 0.003; wPos[i * 3 + 1] = wTmp.y + Math.sin(i * 3.3) * 0.003; wPos[i * 3 + 2] = wTmp.z + Math.cos(i * 5.7) * 0.003; }
    wGeo.attributes.position.needsUpdate = true; wPts.material.opacity = k;
  };

  // organ / vessel tints
  const SAVE = {}; for (const k of ['arteries', 'veins', 'kidneys', 'bladder']) { const m = BODY.mats[k]; SAVE[k] = { c: m.color.clone(), e: m.emissive.clone(), i: m.emissiveIntensity }; }
  const tint = (n, col, k, ei = 0.9, cmix = 0.6) => { const m = BODY.mats[n], s = SAVE[n]; const c = new THREE.Color(col); m.color.copy(s.c).lerp(c, cmix * k); m.emissive.copy(s.e).lerp(c, k); m.emissiveIntensity = s.i + (ei - s.i) * k; };
  const AMB_C = new THREE.Color('#FFC266'), DULL = new THREE.Color('#8C8FA6');
  const blood = (k, dull = 0) => { for (const n of ['arteries', 'veins']) { const m = BODY.mats[n], s = SAVE[n];
    m.color.copy(s.c).lerp(AMB_C, 0.6 * k).lerp(DULL, 0.7 * dull); m.emissive.copy(s.e).lerp(new THREE.Color(AMBER), k).lerp(DULL, 0.5 * dull); m.emissiveIntensity = Math.max(0, s.i + (0.8 - s.i) * k - 0.1 * dull); } };
  const resetMats = () => { for (const n in SAVE) { const m = BODY.mats[n], s = SAVE[n]; m.color.copy(s.c); m.emissive.copy(s.e); m.emissiveIntensity = s.i; } };

  // purple "feel awful" throb inside the glass head
  const ache = new THREE.Sprite(new THREE.SpriteMaterial({ map: GT, color: TOX, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  ache.renderOrder = 12; V.scene.add(ache);
  const BRAIN_L = HB.worldToLocal(V3(0, 1.71, 0.06));
  const setAche = (t, k) => { ache.visible = k > 0.002; if (!ache.visible) return; ache.position.copy(inHead(BRAIN_L));
    const th = 0.5 + 0.5 * Math.sin(t * 6.5); ache.material.opacity = k * (0.35 + 0.35 * th); ache.scale.setScalar(0.17 + 0.03 * th);
    const bm = H.anatomy.brainMat; bm.emissive.set(TOX); bm.emissiveIntensity = 0.15 + 0.45 * k * th; bm.color.lerp(new THREE.Color('#C9A0FF'), 0.5 * k); };

  // amber alcohol + purple acetaldehyde motes inside the vessel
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
  const amberMotes = moteSet(220, AMBER, 11), purpleMotes = moteSet(220, TOX, 23);

  window.__D = { H, BODY, HFX, CF, V, G, LIV, kid, blC, blB };

  // â”€â”€ looks â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  const LOOK = { aperture: 0.0015, maxblur: 0.006, bloom: 0.12, bloomThreshold: 0.9, vignette: 0.28, grain: 0.012, warm: 0.03 };
  const LX = { aperture: 0.0008, maxblur: 0.005, bloom: 0.3, bloomThreshold: 0.78, vignette: 0.28, grain: 0.01 };
  const VLOOK = { aperture: 0, bloom: 0.3, bloomThreshold: 0.8, exposure: 0.85, ao: 0, vignette: 0.3 };
  let mood = {};
  const DBG = (new URLSearchParams(location.search).get('cam') || '').split(',').map(Number);
  const render = (target, xray = false, extra = {}) => (DBG.length === 6 && (cam.position.set(DBG[0], DBG[1], DBG[2]), cam.lookAt(DBG[3], DBG[4], DBG[5]), target = V3(DBG[3], DBG[4], DBG[5])), E.render(V.scene, cam, { ...(xray ? LX : LOOK), ...mood, focus: cam.position.distanceTo(target), ...extra }));
  const camMove = (a, b, look, k) => { cam.position.copy(lerpV(a, b, k)); cam.lookAt(look); return look; };
  const vessel = (t, z, { amber = 0, purple = 0, dark = 0, wob = 0.05, scale = 1 } = {}) => {
    VS.update(t, z, 0, dark, 0); amberMotes(t, z, amber, scale); purpleMotes(t, z, purple, scale);
    cam.position.set(Math.sin(t * 1.4) * wob, 0, z); cam.lookAt(0.08, -0.03, z - 5); E.render(VS.scene, cam, VLOOK);
  };

  /** per-frame reset: skin hero, everything else hidden, day void */
  const reset = (t, { xray = false, body = null, night = 0 } = {}) => {
    H.group.visible = true; H.pose({}); H.setXray(xray); H.anatomy.reset(); H.anatomy.boneMat.opacity = 0.1;
    BODY.group.visible = !!body; if (body) BODY.show(body);
    CF.group.visible = false; CF.reset(); LIV.setColor(AMBER, '#FFE2A8'); LIV.update(0, 0); LIV.group.visible = false; fastHeart(BODY, t, 68); resetMats();
    HFX.update(t, { adenosine: 0, caffeine: 0, tighten: 0, crash: 0 });
    setPit(t, 0); setWater(t, 0); setAche(t, 0);
    G.group.visible = false; mood = voidMood(V, night) || {};
  };

  // the glass in his right hand: up 0 = held at the chest â€¦ 1 = rim at his lips; tip 0..1 = tipped up for the sip
  const REST = V3(0.02, 1.08, 0.33), YAW = -2.44;
  const lipsPt = () => inHead(MOUTH_L);
  const glassPose = (t, up, tip) => {
    G.group.visible = true; up = clamp(up);
    const front = V3(0.02, 1.36, 0.34);
    G.group.rotation.set(-0.12 * up, YAW, 0, 'XYZ'); G.group.position.copy(lerpV(REST, front, eio(clamp(up / 0.7))));
    if (up > 0.55) {
      const k = clamp((up - 0.55) / 0.45), saved = G.group.position.clone(), sx = G.group.rotation.x;
      glassAtLips(G, lipsPt().add(V3(0, -0.017, 0.012)), lerp(0.35, 0.95, tip), YAW);
      G.group.position.lerpVectors(saved, G.group.position, eio(k));
      G.group.rotation.set(lerp(sx, G.group.rotation.x, eio(k)), YAW, 0, 'XYZ');
    }
    G.setLevel(0.8 - 0.05 * tip); G.update(t);
    H.holdR(G.group, G.GRIP, { curl: 0.42, thumb: 0.7 });
  };
  const C1a = V3(0.5, 1.5, 1.15), C1b = V3(0.44, 1.6, 0.74), C1look = V3(0.01, 1.48, 0.12);   // his LEFT side: the raised arm stays behind the glass

  // 1 Â· lifting the glass from the chest, sip on "beer"
  { const d0 = Wd('drink', 0), b0 = Wd('beer', 0), end = cut(1);
    add({ id: 'S01', at: 0, note: 'glass rises from chest, sip on "beer"', draw(lt, d, t, blit) {
      reset(t);
      const up = lerp(0.45, 1, eio(seg(t, 0, d0 + 0.15))), tip = eio(seg(t, d0 + 0.05, b0 + 0.25)) * (1 - eio(seg(t, end - 0.25, end + 0.2)));
      face(H, 'neutral', 1, t, { jaw: 0.25 * tip, head: [-0.2 * tip, -0.04 * tip, 0], look: [0, -0.15 * (1 - tip)], blink: false });
      glassPose(t, up, tip);
      const k = eio(clamp(lt / end)); cam.position.copy(lerpV(C1a, C1b, k)); const lk = lerpV(C1look, V3(0.0, 1.58, 0.14), k); cam.lookAt(lk); render(lk); blit();
    } });
    cue(0.05, 'whoosh_soft', { gain: 0.25 }); cue(b0 - 0.05, 'sip', { gain: 0.5 }); cue(b0 + 0.35, 'swallow', { gain: 0.4 }); }

  // 2 Â· glass torso: the amber stream runs down to the stomach and gut, into the blood
  { const st = cut(1), u0 = Wd('alcohol', 1), u1 = Wd('soaks', 1), u2 = Wd('blood', 1) + 0.25;
    add({ id: 'S02', at: st, transition: { type: 'dissolve', dur: 0.35 }, note: 'glass torso: amber stream mouthâ†’stomachâ†’gutâ†’blood', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['esophagus', 'stomach', 'gut', 'liver', 'heart', 'arteries', 'veins'] });
      const u = lerp(0.04, 0.3, eio(seg(t, u0 - 0.1, u1 + 0.2))) + (0.5 - 0.3) * eio(seg(t, u1 + 0.2, u2));
      CF.group.visible = true; CF.update(t, u); BODY.setFlow(t); blood(0.7 * eio(seg(t, u2 - 0.4, u2 + 0.2)));
      const c = CF.camFor(u); cam.position.copy(c.from); cam.lookAt(c.to);
      E.render(V.scene, cam, { ...LX, aperture: 0.0006, bloom: 0.35, bloomThreshold: 0.8, focus: c.focus }); blit();
    } });
    cue(st + 0.1, 'whoosh_soft', { gain: 0.35 }); cue(u1, 'swallow', { gain: 0.45 }); }

  // 3 Â· â€¦ into your blood (inside a vessel: amber motes appear)
  { const st = Wd('blood', 1) - 0.08, end = Wd('reaches', 1) - 0.08;
    add({ id: 'S03', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'inside a vessel: amber alcohol fills the blood', draw(lt, d, t, blit) {
      vessel(t * 1.4, -lt * 2.4, { amber: lerp(0.2, 0.9, eo(seg(t, st, end))) }); blit();
    } });
    cue(st + 0.05, 'whoosh', { gain: 0.45 }); for (const k of [0.1, 0.25, 0.4]) cue(st + k, 'molecule', { gain: 0.3 }); }

  // 4 Â· â€¦ and reaches your brain within minutes (glass head: amber climbs the carotids, brain glows)
  { const st = Wd('reaches', 1) - 0.08, b0 = Wd('brain', 1);
    add({ id: 'S04', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass head: amber reaches the brain', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['arteries'] }); blood(0.6);
      CF.group.visible = true; CF.update(t, lerp(0.8, 1, eio(seg(t, st, b0 + 0.3))));
      const look = camMove(V3(0.46, 1.6, 0.8), V3(0.3, 1.68, 0.52), V3(0.005, 1.69, 0.06), eio(clamp(lt / d)));
      render(look, true, { exposure: 0.72, bloom: 0.12, bloomThreshold: 0.93 }); blit();
    } });
    cue(b0, 'shimmer', { dur: 1.0, gain: 0.4 }); cue(Wd('minutes', 1), 'tick', { dur: 0.6, gain: 0.25 }); }

  // 5 Â· it boosts the signals that slow your brain down (synapse: blue "brake" molecules dock, receptors glow blue)
  const synCam = (k, which = 'wide', push = 0.12) => { const [f, to] = SY.cam[which]; const p = f.clone().lerp(to, push * k); cam2.position.copy(p); cam2.lookAt(to); return to; };
  const synRender = (to, blit) => { E.render(SY.scene, cam2, { ...SY.look, focus: cam2.position.distanceTo(to) }); blit(); };
  { const st = cut(2), b0 = Wd('boosts', 2), end = Wd('down', 2) + 0.2;
    add({ id: 'S05', at: st, transition: { type: 'zoomblur', dur: 0.35 }, note: 'synapse: blue brake signals dock', draw(lt, d, t, blit) {
      SY.recolor(); SY.recolorBlocker(AL_PAL, '#FFA51F');
      SY.update(t, { adenosine: 0.95 * eio(seg(t, b0 - 0.3, end)), caffeine: 0, crash: 0 });
      synRender(synCam(eio(clamp(lt / d)), 'wide', 0.28), blit);
    } });
    cue(st + 0.05, 'whoosh_soft', { gain: 0.35 }); for (let k = 0; k < 7; k++) cue(b0 + k * ((end - b0) / 7), 'molecule', { gain: 0.3 }); cue(Wd('slow', 2), 'slide', { dur: 0.9, gain: 0.25 }); }

  // 6 Â· and blocks the ones that speed it up (synapse: green "go" molecules docked, amber alcohol knocks them out)
  { const st = cut(3), b0 = Wd('blocks', 3), u0 = Wd('up', 3);
    add({ id: 'S06', at: st, transition: { type: 'whip', dur: 0.3 }, note: 'synapse: amber alcohol blocks the green accelerator', draw(lt, d, t, blit) {
      SY.recolor(GO_PAL, '#3FE07A'); SY.recolorBlocker(AL_PAL, '#FFA51F');
      SY.update(t, { adenosine: 0.72, caffeine: eio(seg(t, b0 - 0.1, u0 + 0.1)), crash: 0 });
      const k = eio(clamp(lt / d)); const [fw, tw] = SY.cam.wide, [fc, tc] = SY.cam.close, kk = eio(seg(t, b0, u0 + 0.2));
      cam2.position.copy(fw.clone().lerp(tw, 0.1 * k).lerp(fc, 0.8 * kk)); const to = tw.clone().lerp(tc, 0.8 * kk); cam2.lookAt(to); synRender(to, blit);
    } });
    cue(st, 'whoosh', { gain: 0.4 }); cue(b0 + 0.05, 'molecule', { gain: 0.5 }); cue(b0 + 0.35, 'molecule', { gain: 0.4 }); cue(Wd('speed', 3), 'boing', { gain: 0.25 }); }

  // 7 Â· so you think â€¦ (glass head: brain sinks into a blue haze)
  { const st = cut(4), k0 = Wd('think', 4);
    add({ id: 'S07', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass head: blue haze slows the brain', draw(lt, d, t, blit) {
      reset(t, { xray: true }); HFX.update(t, { adenosine: 0.3 + 0.6 * eio(seg(t, st, k0 + 0.4)), caffeine: 0, tighten: 0, crash: 0 });
      const look = camMove(V3(0.36, 1.72, 0.78), V3(0.3, 1.71, 0.64), V3(0, 1.68, 0.02), eio(clamp(lt / d))); render(look, true, { exposure: 0.85, bloom: 0.22, bloomThreshold: 0.85 }); blit();
    } });
    cue(st, 'whoosh_soft', { gain: 0.3 }); cue(k0, 'slide', { dur: 0.8, gain: 0.25 }); }

  // 8 Â· talk, and move slower (hero waist-up: heavy lids, loose jaw, slow sway)
  { const st = Wd('talk', 4) - 0.08, m0 = Wd('move', 4);
    add({ id: 'S08', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'hero: tipsy sway, heavy lids', draw(lt, d, t, blit) {
      reset(t);
      const sw = Math.sin(t * 2.2) * (0.5 + 0.5 * eio(seg(t, m0 - 0.2, m0 + 0.5)));
      face(H, { sleepy: 0.8, happy: 0.3 }, 1, t, { jaw: 0.12 + 0.1 * Math.max(0, Math.sin(t * 9)), smile: 0.2, head: [0.04, 0.05 * sw, 0.08 * sw], neck: [0, 0, 0.03 * sw], spine: [0, 0, 0.035 * sw] });
      glassPose(t, 0, 0);
      const look = camMove(V3(-0.6, 1.5, 1.7), V3(-0.5, 1.5, 1.45), V3(0, 1.4, 0.06), eio(clamp(lt / d))); render(look); blit();
    } });
    cue(m0, 'whoosh_soft', { dur: 0.8, gain: 0.25 }); }

  // 9 Â· THEN it switches off the hormone (cube flip; glass head side: the cyan pituitary glow goes dark)
  { const st = cut(5), s0 = Wd('switches', 5), o0 = Wd('off', 5);
    add({ id: 'S09', at: st, transition: { type: 'flip', dur: 0.35 }, note: 'glass head side: cyan hormone gland switches off', draw(lt, d, t, blit) {
      reset(t, { xray: true }); HFX.update(t, { adenosine: 0.0, caffeine: 0, tighten: 0, crash: 0 });
      const off = eio(seg(t, o0 - 0.05, o0 + 0.35)); setPit(t, 1 - 0.97 * off);
      const k = eio(clamp(lt / d)); cam.position.copy(lerpV(V3(0.62, 1.66, 0.3), V3(0.46, 1.66, 0.2), k)); const look = V3(0, 1.66, 0.06); cam.lookAt(look);
      render(look, true, { exposure: 0.85, bloom: 0.22, bloomThreshold: 0.85 }); blit();
    } });
    cue(st, 'whoosh', { gain: 0.45 }); cue(s0 - 0.1, 'shimmer', { dur: 0.6, gain: 0.3 }); cue(o0 + 0.05, 'tock', { gain: 0.5 }); }

  // 10 Â· â€¦ that tells your kidneys to save water (glass torso: the kidneys light cyan, then fade without the signal)
  const KC = kid[0].clone().add(kid[1]).multiplyScalar(0.5);
  { const st = Wd('tells', 5) - 0.08, k0 = Wd('kidneys', 5), w0 = Wd('water', 5), end = cut(6);
    add({ id: 'S10', at: st, transition: { type: 'whip', dur: 0.3 }, note: 'glass torso: kidneys glow cyan', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['kidneys', 'bladder', 'arteries', 'spine'] }); BODY.setFlow(t);
      tint('kidneys', KID, eio(seg(t, k0 - 0.2, k0 + 0.3)) * (1 - 0.5 * eio(seg(t, w0, end + 0.3))), 0.35, 0.75);
      const look = V3(0, KC.y - 0.02, KC.z);
      camMove(V3(0.3, KC.y + 0.08, KC.z + 0.85), V3(0.22, KC.y + 0.05, KC.z + 0.7), look, eio(clamp(lt / d))); render(look, true); blit();
    } });
    cue(st, 'whoosh', { gain: 0.4 }); cue(k0, 'shimmer', { dur: 0.8, gain: 0.35 }); }

  // 11 Â· so you pee more (glass belly: cyan water streams from the kidneys down into the bladder)
  { const st = cut(6), end = Wd('start', 6) - 0.08;
    add({ id: 'S11', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'kidneys â†’ bladder: cyan water stream, bladder fills', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['kidneys', 'bladder', 'arteries', 'spine', 'pelvis'] }); BODY.setFlow(t);
      tint('kidneys', KID, 0.5, 0.35, 0.55); const k = eio(seg(t, st - 0.2, st + 0.6)); setWater(t, eio(seg(t, st - 0.1, st + 0.3))); tint('bladder', '#1A6FD1', k, 0.6, 1.0);
      const kk = eio(clamp(lt / d)), look = lerpV(V3(0, KC.y - 0.06, KC.z + 0.02), V3(0, blC.y + 0.06, blC.z), kk);
      camMove(V3(0.07, KC.y - 0.03, KC.z + 0.8), V3(0.06, blC.y + 0.1, blC.z + 0.62), look, kk); render(look, true); blit();
    } });
    cue(st, 'bubbles', { dur: 1.2, gain: 0.3 }); cue(st + 0.1, 'pour', { dur: 1.0, gain: 0.25 }); }

  // 12 Â· and start to dry out (whole glass body: the vessels lose their colour)
  { const st = Wd('start', 6) - 0.08, d0 = Wd('dry', 6);
    add({ id: 'S12', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass body: vessels dull and dry', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['heart', 'arteries', 'veins', 'kidneys', 'bladder'] });
      const k = eio(seg(t, d0 - 0.3, d0 + 0.6)); blood(0.25 * (1 - k), k); tint('bladder', '#1A6FD1', 1, 0.6, 1.0); BODY.setFlow(t * (1 - 0.5 * k));
      const look = camMove(V3(0.26, 1.2, 1.75), V3(0.2, 1.2, 1.5), V3(0, 1.1, 0), eio(clamp(lt / d))); render(look, true, { warm: 0.08 * k }); blit();
    } });
    cue(d0, 'slide', { dur: 0.8, gain: 0.3 }); }

  // 13 Â· BUT your liver can only break down (cube flip; glass torso: the liver glows amber, working)
  { const st = cut(7), l0 = Wd('liver', 7);
    add({ id: 'S13', at: st, transition: { type: 'flip', dur: 0.35 }, note: 'liver glows amber, breaking alcohol down', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['stomach', 'gut', 'kidneys', 'arteries', 'veins'] }); blood(0.4); BODY.setFlow(t);
      const k = eo(seg(t, l0 - 0.2, l0 + 0.4)); LIV.update(Math.max(0, t - l0) * 0.6, 0.3 * k);
      const look = camMove(V3(-0.42, 1.27, 0.9), V3(-0.33, 1.25, 0.72), V3(-0.06, 1.17, 0.04), eio(clamp(lt / d))); render(look, true); blit();
    } });
    cue(st, 'whoosh', { gain: 0.45 }); cue(l0, 'shimmer', { dur: 1.2, gain: 0.4 }); }

  // 14 Â· about one drink an hour (inside a vessel: the amber thins out slowly, a clock ticks)
  { const st = Wd('about', 7) - 0.08;
    add({ id: 'S14', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'vessel: amber thins slowly', draw(lt, d, t, blit) {
      vessel(t * 0.8, -lt * 0.9, { amber: 0.9 - 0.3 * eio(clamp(lt / d)) }); blit();
    } });
    cue(st + 0.05, 'whoosh_soft', { gain: 0.35 }); cue(Wd('one', 7), 'tick', { dur: 1.4, gain: 0.35 }); }

  // 15 Â· and first it turns it into (liver close: amber turns purple)
  const TOXc = new THREE.Color(TOX), AMBc = new THREE.Color(AMBER);
  { const st = cut(8), t0 = Wd('turns', 8);
    add({ id: 'S15', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'liver close: amber â†’ purple', draw(lt, d, t, blit) {
      reset(t, { xray: true, body: ['stomach', 'gut', 'arteries', 'veins'] }); blood(0.3); BODY.setFlow(t);
      const k = eio(seg(t, t0 - 0.1, t0 + 0.6)); LIV.setColor(AMBc.clone().lerp(TOXc, k), k > 0.5 ? '#E2B8FF' : '#FFE2A8'); LIV.update(1.5 + lt * 0.6, 0.35);
      const look = camMove(V3(-0.32, 1.24, 0.66), V3(-0.26, 1.22, 0.52), V3(-0.07, 1.17, 0.07), eio(clamp(lt / d))); render(look, true); blit();
    } });
    cue(t0, 'shimmer', { dur: 0.9, gain: 0.35 }); }

  // 16 Â· a toxic chemical called acetaldehyde (inside a vessel: the amber motes turn purple)
  { const st = Wd('into', 8) + 0.12, x0 = Wd('toxic', 8), a0 = Wd('acetaldehyde', 8);
    add({ id: 'S16', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'vessel: amber â†’ purple acetaldehyde', draw(lt, d, t, blit) {
      const k = eio(seg(t, x0 - 0.1, a0 + 0.3));
      vessel(t, -lt * 1.3, { amber: 0.85 * (1 - k), purple: 0.85 * k, dark: 0.25 * k }); blit();
    } });
    cue(st + 0.05, 'whoosh', { gain: 0.4 }); for (let k = 0; k < 6; k++) cue(x0 + k * 0.18, 'molecule', { gain: 0.3 }); cue(a0, 'thud', { gain: 0.3 }); }

  // 17 Â· which is part of why you can â€¦ (glass head: a purple throb inside the brain)
  { const st = cut(9), w0 = Wd('why', 9);
    add({ id: 'S17', at: st, transition: { type: 'zoomblur', dur: 0.3 }, note: 'glass head: purple throbbing ache', draw(lt, d, t, blit) {
      reset(t, { xray: true, night: 0.6 }); setAche(t, eio(seg(t, st, w0 + 0.2)));
      const look = camMove(V3(0.42, 1.7, 0.86), V3(0.34, 1.7, 0.7), V3(0, 1.68, 0.03), eio(clamp(lt / d))); render(look, true, { exposure: 0.85, bloom: 0.2, bloomThreshold: 0.86 }); blit();
    } });
    cue(st, 'whoosh_soft', { gain: 0.3 }); cue(w0, 'heartbeat', { gain: 0.35 }); cue(w0 + 0.5, 'heartbeat', { gain: 0.3 }); }

  // 18 Â· feel awful the next morning (hero: night â†’ morning, wince, glass at the chest = loop to frame 0)
  { const st = Wd('feel', 9) - 0.08, a0 = Wd('awful', 9), m0 = Wd('next', 9), end = T.dur;
    add({ id: 'S18', at: st, transition: { type: 'dissolve', dur: 0.3 }, note: 'hero: morning, wince â†’ loop', draw(lt, d, t, blit) {
      const day = eio(seg(t, m0 - 0.2, end - 0.6)), back = eio(seg(t, end - 0.7, end - 0.05));
      reset(t, { night: 0.8 * (1 - day) });
      const w = eob(seg(t, a0 - 0.2, a0 + 0.3)) * (1 - back);
      face(H, { crash: w, neutral: 1 - w + 1e-3 }, 1, t, { look: [0, -0.15], blink: back < 0.1 });
      glassPose(t, 0.45 * eio(seg(t, m0, end - 0.1)), 0);
      const kc = eio(seg(t, m0, end));
      cam.position.copy(lerpV(V3(0.42, 1.56, 1.15), C1a, kc)); const lk = lerpV(V3(0.01, 1.52, 0.1), C1look, kc); cam.lookAt(lk); render(lk); blit();
    } });
    cue(a0, 'thud', { gain: 0.3 }); cue(m0 + 0.1, 'sparkle', { dur: 1.0, gain: 0.25 }); }

  return { shots: S, cues: CUES };
}
