// WHY ICE CREAM GIVES YOU BRAIN FREEZE — v2 (Option A upgrade).
// Real scanned head (Lee Perry-Smith, CC BY 3.0) on the ZackD sky-blue studio void, lit by a real HDRI (Poly Haven, CC0);
// x-ray = the same head as glass with real BodyParts3D anatomy inside (CC BY-SA 2.1 JP). Almost no labels, slow camera.
// cut(i) = just before line i, Wd('word', i) = when that word is said.
import * as THREE from 'three';
import { ctx, clamp, lerp, seg, eo, eio, eob } from './core/lib.js';
import { L, Wd, T } from './core/timing.js';
import { camera } from './core/engine.js';
import * as SETS from './core/sets.js';
import { A } from './core/assets.js';
import { realHead } from './core/anatomy.js';

export const PRELOAD = {
  models: { head: 'assets/models/lps_LeePerrySmith.glb' },
  hdri: { studio: 'assets/hdri/studio_small_09_2k.hdr' },
  obj: { brain: 'assets/anatomy/brain.obj', skull: 'assets/anatomy/skull.obj', tongue: 'assets/anatomy/tongue.obj', softpalate: 'assets/anatomy/softpalate.obj', nerves: 'assets/anatomy/nerves.obj', carotid: 'assets/anatomy/carotid.obj', circle: 'assets/anatomy/circle.obj', aca: 'assets/anatomy/aca.obj', mca: 'assets/anatomy/mca.obj', basilar: 'assets/anatomy/basilar.obj' },
  tex: { col: 'assets/models/lps_Map-COL.jpg', nrm: 'assets/models/lps_Infinite-Level_02_Tangent_SmoothUV.jpg' },
};
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const lerpV = (a, b, k) => a.clone().lerp(b, k);

export function buildShots(E) {
  const S = [], CUES = [], add = (o) => (S.push(o), o), cue = (t, type, o = {}) => CUES.push({ t: +t.toFixed(3), type, ...o });
  const cut = (i) => (i === 0 ? 0 : L(i) - 0.08);
  const cam = camera(28);

  // ── the world ──────────────────────────────────────────────────────────
  const V = SETS.studioVoid(A.env.studio, '#5BC4F0'), gmat = SETS.glassMaterial();
  const H = SETS.scanHead(A.models.head, A.tex.col, A.tex.nrm, gmat); H.group.position.set(0, 1.6, 0); V.scene.add(H.group);
  const AN = realHead(A, { x: 0, y: 0.065, z: -0.01, s: 1 }); H.group.add(AN.group);
  const cone = SETS.iceCream(); V.scene.add(cone);
  const bite = new THREE.Mesh(new THREE.SphereGeometry(0.014, 24, 16), new THREE.MeshPhysicalMaterial({ color: '#FFE3EC', roughness: 0.3, clearcoat: 1, emissive: '#FFD0E0', emissiveIntensity: 0.3 })); bite.scale.set(1.3, 0.7, 1); V.scene.add(bite);
  const painTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = x.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,0.4)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const pain = new THREE.Sprite(new THREE.SpriteMaterial({ map: painTex, color: '#FF2A2A', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); pain.scale.setScalar(0.11); H.group.add(pain); pain.position.set(0, 0.105, 0.105);
  const VS = SETS.vessel(E); VS.scene.environment = A.env.studio; VS.scene.environmentIntensity = 0.4;
  const GLASS = new THREE.Color('#E9FBFF'), RED = new THREE.Color('#FF6B6B');
  const HEAD = V3(0, 1.66, 0.0), FACE = V3(0, 1.64, 0.1), MOUTH = V3(0, 1.585, 0.1), BRAIN = V3(0, 1.69, -0.01);

  const LOOKS = { aperture: 0.0016, maxblur: 0.008, bloom: 0.12, bloomThreshold: 0.9, vignette: 0.28, grain: 0.015, warm: 0.02 };
  const LOOKX = { ...LOOKS, aperture: 0.001, bloom: 0.3, bloomThreshold: 0.75 };
  const VLOOK = { aperture: 0.005, maxblur: 0.012, bloom: 0.55, bloomThreshold: 0.5, focus: 3.2 };
  const render = (target, extra = {}, xray = false) => E.render(V.scene, cam, { ...(xray ? LOOKX : LOOKS), focus: cam.position.distanceTo(target), ...extra });

  /** reset per frame: k = 0 skin … 1 glass */
  const reset = (x = 0) => {
    H.setXray(x); AN.group.visible = x > 0.02; AN.reset(); gmat.uniforms.uCol.value.copy(GLASS);
    AN.boneMat.opacity = 0.1 * x; AN.brainMat.opacity = 1;
    H.group.rotation.set(0, 0, 0); cone.visible = false; bite.visible = false; pain.material.opacity = 0;
  };
  const coneAt = (k) => {                                      // k 0 = held low in front, 1 = at the lips
    cone.visible = true;
    cone.position.copy(lerpV(V3(0.07, 1.31, 0.3), V3(0.0, 1.418, 0.16), k)); cone.rotation.set(lerp(0.05, -0.35, k), 0, lerp(0.25, 0.05, k));
  };

  // 1 · HOOK: two quick bites (skin, 3/4, slow push)
  const S1 = (lt, d) => {
    reset(0); const b = clamp(seg(lt, 0.05, 0.4) - seg(lt, 0.62, 0.9) + seg(lt, 1.0, 1.35) - seg(lt, 1.55, 1.85)); coneAt(eio(b));
    H.group.rotation.set(-0.05 * b, 0.12, 0);
    cam.position.copy(lerpV(V3(0.36, 1.64, 0.86), V3(0.3, 1.63, 0.72), eio(clamp(lt / 2.4)))); cam.lookAt(V3(0.02, 1.58, 0.05)); render(FACE);
  };
  { const st = cut(0); add({ id: 'S01', at: st, note: 'scanned head, two quick bites of ice cream', draw(lt, d, t, blit) { S1(lt, d); blit(); } });
    cue(st + 0.35, 'plop', { gain: 0.5 }); cue(st + 1.3, 'plop', { gain: 0.5 }); }

  // 2 · stabbing pain behind the forehead (skin close, head jerks back, red glow on "stabbing")
  const wince = (lt, at) => { const k = eob(seg(lt, at, at + 0.3)); H.group.rotation.set(-0.12 * k, 0.05 * k, 0.04 * k); pain.material.opacity = k * (0.55 + 0.25 * Math.sin(lt * 11)); return k; };
  { const st = cut(1), at = Wd('stabbing', 1) - st;
    add({ id: 'S02', at: st, note: 'face close-up: head jerks back, red pain glow at the forehead', draw(lt, d, t, blit) {
      reset(0); wince(lt, at);
      cam.position.copy(lerpV(V3(0.12, 1.66, 0.62), V3(0.06, 1.66, 0.5), eio(lt / d))); cam.lookAt(V3(0, 1.66, 0.05)); render(FACE); blit();
    } });
    cue(st, 'whoosh', { gain: 0.6 }); cue(st + at, 'slam', { gain: 0.45 }); }

  // 3 · "brain freeze", but the brain isn't freezing — skin fades to glass, brain glows warm (slow orbit)
  { const st = cut(2);
    add({ id: 'S03', at: st, note: 'skin fades to x-ray glass, real brain inside, slow orbit', draw(lt, d, t, blit) {
      const x = eio(seg(lt, 0.2, 1.1)); reset(x); AN.brainMat.emissiveIntensity = 0.22 + 0.12 * Math.sin(lt * 2.5);
      const a = lerp(0.45, 0.2, eio(lt / d)); cam.position.set(Math.sin(a) * 0.82, 1.7, Math.cos(a) * 0.82); cam.lookAt(V3(0, 1.67, 0)); render(BRAIN, {}, x > 0.5); blit();
    } });
    cue(st + 0.2, 'sparkle', { dur: 1.0, gain: 0.4 }); }

  // 4 · ice cold touches the roof of the mouth (glass profile, a bite slides onto the palate, it goes icy)
  { const st = cut(3), tc = Wd('touches', 3) - st;
    add({ id: 'S04', at: st, note: 'glass profile: ice-cream bite slides onto the palate, palate turns icy', draw(lt, d, t, blit) {
      reset(1); bite.visible = true; const m = eio(seg(lt, 0.15, tc)); bite.position.copy(lerpV(V3(0, 1.585, 0.2), V3(0, 1.596, 0.045), m));
      AN.setCold(eo(seg(lt, tc, tc + 0.7)));
      cam.position.copy(lerpV(V3(0.78, 1.63, 0.16), V3(0.62, 1.62, 0.12), eio(lt / d))); cam.lookAt(V3(0, 1.6, 0.06)); render(MOUTH, {}, true); blit();
    } });
    cue(st, 'whoosh', { gain: 0.5 }); cue(st + tc, 'sparkle', { dur: 1.0, gain: 0.5 }); }

  // 5 · it chills the blood vessels just above (inside a vessel: walls go icy, crystals drift)
  { const st = cut(4);
    add({ id: 'S05', at: st, note: 'inside a vessel: walls turn icy blue, ice crystals drift', draw(lt, d, t, blit) {
      const k = eio(clamp(lt / (d * 0.6))); VS.update(t, -lt * 0.8, 0.45 * k, 0, k);
      cam.position.set(Math.sin(lt * 0.6) * 0.06, 0, -lt * 0.8); cam.lookAt(0.08, -0.04, -lt * 0.8 - 5); E.render(VS.scene, cam, VLOOK); blit();
    } });
    cue(st, 'whoosh', { gain: 0.5 }); cue(st + 0.1, 'slide', { dur: cut(5) - st, gain: 0.35 }); }

  // 6 · your body panics (glass head pulses red)
  { const st = cut(5);
    add({ id: 'S06', at: st, note: 'glass head front: the whole head pulses red', draw(lt, d, t, blit) {
      reset(1); AN.setCold(1); const p = 0.5 + 0.5 * Math.sin(lt * 7); gmat.uniforms.uCol.value.copy(GLASS).lerp(RED, clamp(lt / 0.5) * (0.45 + 0.4 * p));
      cam.position.copy(lerpV(V3(-0.05, 1.66, 1.0), V3(-0.02, 1.66, 0.82), eio(lt / d))); cam.lookAt(HEAD); render(HEAD, {}, true); blit();
    } });
    cue(st, 'whoosh', { gain: 0.5 }); cue(st + 0.15, 'alarm', { dur: cut(6) - st - 0.15, gain: 0.35 }); }

  // 7 · the arteries feeding the brain suddenly widen (glass 3/4 close, arteries swell on "widen")
  { const st = cut(6), wi = Wd('widen', 6) - st;
    add({ id: 'S07', at: st, note: 'glass 3/4 close on the brain: arteries swell on "widen"', draw(lt, d, t, blit) {
      reset(1); AN.setCold(1); AN.boneMat.opacity = 0.1; AN.setWiden(eob(seg(lt, wi - 0.15, wi + 0.45)));
      cam.position.copy(lerpV(V3(0.42, 1.74, 0.5), V3(0.33, 1.72, 0.4), eio(lt / d))); cam.lookAt(V3(0.0, 1.66, 0.0)); render(BRAIN, {}, true); blit();
    } });
    cue(st, 'whoosh', { gain: 0.5 }); cue(st + wi, 'boing', { gain: 0.35 }); }

  // 8 · rushing in warm blood (inside a vessel, fast and bright)
  { const st = cut(7);
    add({ id: 'S08', at: st, note: 'inside a vessel: a fast rush of warm blood', draw(lt, d, t, blit) {
      const z = -lt * 2.6; VS.update(t * 1.6, z, 0, 0, 0); VS.light.intensity = 85;
      cam.position.set(0, 0, z); cam.lookAt(0.1, -0.03, z - 5); E.render(VS.scene, cam, { ...VLOOK, bloom: 0.7 }); VS.light.intensity = 60; blit();
    } });
    cue(st, 'whoosh', { gain: 0.5 }); cue(st + 0.05, 'slide', { dur: cut(8) - st, gain: 0.5 }); }

  // 9 · that rush raises the pressure inside your head (glass head throbs red, arteries full)
  { const st = cut(8), pr = Wd('pressure', 8) - st;
    add({ id: 'S09', at: st, note: 'glass head throbs red: pressure', draw(lt, d, t, blit) {
      reset(1); AN.setWiden(1); const th = lt > pr ? Math.pow(0.5 + 0.5 * Math.sin((lt - pr) * 8), 2) : 0;
      gmat.uniforms.uCol.value.copy(GLASS).lerp(RED, eo(seg(lt, pr - 0.3, pr + 0.3)) * (0.5 + 0.4 * th)); AN.brainMat.emissiveIntensity = 0.22 + 0.4 * th;
      cam.position.copy(lerpV(V3(-0.6, 1.7, 0.62), V3(-0.48, 1.69, 0.5), eio(lt / d))); cam.lookAt(HEAD); render(HEAD, {}, true); blit();
    } });
    cue(st, 'whoosh', { gain: 0.5 }); { const p0 = st + pr; for (let k = 0; p0 + k * 0.75 < cut(9); k++) cue(p0 + k * 0.75, 'heartbeat', { gain: 0.5 }); } }

  // 10 · the nerves read it as a stabbing headache (glass front: nerves light up) → cut on "stabbing" to the wince
  const stab = Wd('stabbing', 9) - 0.08;
  { const st = cut(9);
    add({ id: 'S10', at: st, note: 'glass front: the face nerves light up yellow', draw(lt, d, t, blit) {
      reset(1); AN.setWiden(1); gmat.uniforms.uCol.value.copy(GLASS).lerp(RED, 0.3); AN.setNerves(eob(seg(lt, 0.15, 0.45)) * (0.6 + 0.4 * Math.abs(Math.sin(lt * 10))));
      cam.position.copy(lerpV(V3(0.18, 1.68, 0.6), V3(0.12, 1.67, 0.48), eio(lt / d))); cam.lookAt(V3(0, 1.64, 0.06)); render(FACE, {}, true); blit();
    } });
    cue(st, 'whoosh', { gain: 0.5 }); cue(st + 0.2, 'zip', { gain: 0.35 }); }
  add({ id: 'S10b', at: stab, note: 'skin close: the wince again', draw(lt, d, t, blit) {
    reset(0); wince(lt, 0.02);
    cam.position.copy(lerpV(V3(-0.16, 1.66, 0.55), V3(-0.1, 1.66, 0.46), eio(lt / Math.max(d, 1)))); cam.lookAt(V3(0, 1.66, 0.05)); render(FACE); blit();
  } });
  cue(stab, 'slam', { gain: 0.5 });

  // 11 · harmless, fades within a minute or two (skin, head relaxes, slow orbit)
  { const st = cut(10);
    add({ id: 'S11', at: st, note: 'skin: head eases back to calm, slow orbit', draw(lt, d, t, blit) {
      reset(0); const r = 1 - eo(seg(lt, 0, 1.2)); H.group.rotation.set(-0.1 * r, 0.04 * r, 0.03 * r); pain.material.opacity = 0.4 * r;
      const a = lerp(-0.5, -0.15, eio(lt / d)); cam.position.set(Math.sin(a) * 0.8, 1.65, Math.cos(a) * 0.8); cam.lookAt(V3(0, 1.62, 0)); render(FACE); blit();
    } });
    cue(st, 'whoosh', { gain: 0.4 }); }

  // 12 · to make it stop even faster (skin, front, slow push)
  { const st = cut(11);
    add({ id: 'S12', at: st, note: 'skin front: slow push-in', draw(lt, d, t, blit) {
      reset(0); cam.position.copy(lerpV(V3(0.0, 1.64, 0.85), V3(0.0, 1.64, 0.62), eio(lt / d))); cam.lookAt(V3(0, 1.62, 0.05)); render(FACE); blit();
    } });
    cue(st, 'whoosh', { gain: 0.4 }); }

  // 13 · tongue to the roof of the mouth, warm it back up (glass profile) → loop to the opening bite
  const back = Wd('up', 12) + 0.25;
  { const st = cut(12), tg = Wd('tongue', 12) - st, wm = Wd('warm', 12) - st;
    add({ id: 'S13', at: st, note: 'glass profile: tongue presses the icy palate, it warms orange', draw(lt, d, t, blit) {
      const x = eio(seg(lt, 0, 0.5)); reset(x); AN.setCold(1); AN.setTongue(eio(seg(lt, tg - 0.1, tg + 0.5)));
      if (lt > wm - 0.1) AN.setWarm(eo(seg(lt, wm - 0.1, wm + 0.9)));
      cam.position.copy(lerpV(V3(0.78, 1.63, 0.16), V3(0.62, 1.62, 0.12), eio(lt / d))); cam.lookAt(V3(0, 1.6, 0.06)); render(MOUTH, {}, x > 0.5); blit();
    } });
    cue(st + tg, 'thud', { gain: 0.35 }); cue(st + wm, 'sizzle', { dur: 0.9, gain: 0.3 }); }
  add({ id: 'S14', at: back, note: 'loop: back to the opening bite', draw(lt, d, t, blit) { S1(lt, d); blit(); } });
  cue(back, 'whoosh', { gain: 0.4 }); cue(back + 0.35, 'plop', { gain: 0.45 });

  return { shots: S, cues: CUES };
}
