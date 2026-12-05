// The MPFB hero (Blender MPFB + MakeHuman CC0 assets, exported once with blender\export_hero.py → assets/models/hero_male.glb)
// inside the three.js engine: full body, open eyes, hair, clothes, 163-bone rig, x-ray glass with real anatomy.
//   const H = heroMan(A.models.hero, A);  scene.add(H.group)                 (feet at y = 0, faces +z, ~1.75 m)
//   H.pose({ arms: 1, hand: 0..1, lid: 0..1, jaw: 0..1, head: [x, y, z] rad, look: [yaw, pitch] rad })   every frame
//   H.setXray(on)                                       whole body → glass, hair/brows hidden, anatomy (realHead) shown
//   H.handPos(V3 out?) → world position of the right hand (for props: cone, tool, pill…)
//   H.anatomy (realHead object: setWiden / setCold / setWarm / setNerves / setTongue / brainMat / boneMat)
import * as THREE from 'three';
import { glassMaterial } from './sets.js';
import { realHead } from './anatomy.js';

const san = (n) => n.replace(/[\s\[\]\.:\/]/g, '');
const HEAD_FIT = { x: 0.005, y: 1.529 + 0.132, z: 0.087, s: 1 };       // BodyParts3D head ↔ this body (checked on renders)

export function heroMan(gltf, A, { hair = '#4a2e1c', glass = null } = {}) {
  const group = gltf.scene, bones = {}, orig = new Map(), meshes = [];
  group.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; meshes.push(o); }
  });
  // materials: glTF gives MeshStandard; give the skin sheen, cut hair/brows/lashes/eye-cornea with alpha
  const swap = new Map();
  for (const o of meshes) {
    const m = o.material, n = m.name.toLowerCase();
    if (n.includes('short') || n.includes('hair') || n.includes('eyebrow') || n.includes('eyelash')) {
      const isHair = n.includes('short') || n.includes('hair');
      m.alphaHash = !isHair; m.alphaTest = isHair ? 0.12 : 0; m.transparent = false; m.depthWrite = true; m.side = THREE.DoubleSide;
      if (isHair) { m.color = new THREE.Color(hair); m.roughness = 0.7; }
    } else if (n.includes('high-poly') || (n.includes('eye') && !n.includes('brow') && !n.includes('lash'))) {
      m.alphaTest = 0.5; m.transparent = false; m.roughness = 0.1; m.color = new THREE.Color('#b8c6d0');   // calm the reddish iris texture
    } else if (/body|lips|ears|nipple|genitals|fingernails|toenails/.test(n)) {
      if (!swap.has(m)) swap.set(m, new THREE.MeshPhysicalMaterial({ name: m.name, map: m.map, normalMap: m.normalMap, roughness: 0.55, sheen: 0.4, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffc4ad') }));
      o.material = swap.get(m);
    }
    orig.set(o, o.material);
  }
  const B = (n) => bones[san(n)] || bones[n];
  const R0 = {}; for (const k in bones) R0[k] = bones[k].rotation.clone();
  const gmat = glass || glassMaterial();
  const anatomy = realHead(A, HEAD_FIT); anatomy.group.visible = false; anatomy.boneMat.opacity = 0.1;
  const add = (b, x = 0, y = 0, z = 0) => { if (!b) return; const r = R0[b.name]; b.rotation.set(r.x + x, r.y + y, r.z + z); };
  const lerp = (a, b, k) => a + (b - a) * k;
  let xray = false;
  // ── world-space bone helpers for IK ──
  const wp = (b) => { b.updateWorldMatrix(true, false); return b.getWorldPosition(new THREE.Vector3()); };
  const rotW = (b, qW) => {                                           // apply a world-space rotation to bone b
    b.updateWorldMatrix(true, false);
    const cur = b.getWorldQuaternion(new THREE.Quaternion()), par = b.parent.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.copy(par.invert().multiply(qW.clone().multiply(cur))); b.updateMatrixWorld(true);
  };
  const turn = (b, from, to) => rotW(b, new THREE.Quaternion().setFromUnitVectors(from, to));
  const handAxes = () => {
    const W = wp(B('wristR')), m = wp(B('finger3-1R')), i = wp(B('finger2-1R')), p = wp(B('finger5-1R'));
    const f = m.sub(W).normalize(), s = i.sub(p); s.sub(f.clone().multiplyScalar(s.dot(f))).normalize(); return { f, s };
  };
  const basis = (f, s) => { const s2 = s.clone().sub(f.clone().multiplyScalar(s.dot(f))).normalize(); return new THREE.Matrix4().makeBasis(f, s2, f.clone().cross(s2)); };
  // where the handle should sit in the hand: between the index and middle knuckles, a little into the fingers
  const gripPoint = () => { const c = new THREE.Vector3(); let n = 0; for (const fi of [2, 3]) for (const j of [1, 2, 3]) { c.add(wp(B(`finger${fi}-${j}R`))); n++; } return c.multiplyScalar(1 / n); };
  const api = {
    group, bones, B, gmat, anatomy, meshes,
    /** all values optional; call every frame (pose is absolute, not cumulative) */
    pose({ arms = 1, hand = 0, handL = 0, lid = 0, jaw = 0, head = [0, 0, 0], neck = [0, 0, 0], look = [0, 0], spine = [0, 0, 0] } = {}) {
      for (const k in bones) bones[k].rotation.copy(R0[k]);
      // arms: 0 = T-pose (as modelled) … 1 = relaxed down. hand 0..1 = right hand up to the mouth (handL mirrors)
      const down = api.ARMDOWN * arms;
      add(B('upperarm01.L'), lerp(0, 1.0, handL), 0, lerp(-down, -0.6, handL));
      add(B('upperarm01.R'), lerp(0, 1.0, hand), lerp(0, api.HY, hand), lerp(down, 0.6, hand));
      add(B('lowerarm01.R'), lerp(0, 1.8, hand), 0, 0); add(B('lowerarm01.L'), lerp(0, 1.8, handL), 0, 0);
      for (const s of ['L', 'R']) { add(B(`orbicularis03.${s}`), lid, 0, 0); add(B(`orbicularis04.${s}`), -lid * 0.25, 0, 0); }
      add(B('jaw'), 0.2 * jaw, 0, 0);
      add(B('head'), head[0], head[1], head[2]); add(B('neck02'), neck[0], neck[1], neck[2]);
      add(B('spine03'), spine[0], spine[1], spine[2]);
      for (const s of ['L', 'R']) add(B(`eye.${s}`), look[1], look[0], 0);
      group.updateMatrixWorld(true);
      return api;
    },
    setXray(on) {
      xray = !!on;
      for (const o of meshes) {
        const n = orig.get(o).name.toLowerCase();
        if (xray) { o.material = gmat; o.visible = !(n.includes('short') || n.includes('hair') || n.includes('eyebrow') || n.includes('eyelash')); }
        else { o.material = orig.get(o); o.visible = true; }
      }
      anatomy.group.visible = xray; return api;
    },
    /** two-bone IK: put the right wrist at world point T (call AFTER pose()). pole = world point the elbow bends toward. */
    reachR(T, pole) {
      const S = wp(B('upperarm01.R')), E = wp(B('lowerarm01.R')), W = wp(B('wristR'));
      const a = S.distanceTo(E), b = E.distanceTo(W), toT = T.clone().sub(S);
      const c = THREE.MathUtils.clamp(toT.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3), d = toT.normalize();
      const P = (pole || S.clone().add(new THREE.Vector3(-0.35, -0.45, 0.15))).clone().sub(S);
      const n = P.sub(d.clone().multiplyScalar(P.dot(d))).normalize();
      const x = (a * a - b * b + c * c) / (2 * c), h = Math.sqrt(Math.max(0, a * a - x * x));
      const E2 = S.clone().add(d.clone().multiplyScalar(x)).add(n.multiplyScalar(h));
      turn(B('upperarm01.R'), E.clone().sub(S).normalize(), E2.clone().sub(S).normalize());
      const E3 = wp(B('lowerarm01.R')), W3 = wp(B('wristR')), T2 = S.clone().add(d.clone().multiplyScalar(c));
      turn(B('lowerarm01.R'), W3.clone().sub(E3).normalize(), T2.sub(E3).normalize());
      return api;
    },
    /** right hand frame: f = finger direction (wrist → knuckles), s = across the knuckles (pinky → index), world unit vectors */
    handFrameR(f, s) {
      const w = B('wristR'), F = handAxes();
      const cur = basis(F.f, F.s), des = basis(f, s);
      const q = new THREE.Quaternion().setFromRotationMatrix(des.multiply(cur.transpose()));
      rotW(w, q);
      // spread the twist around the forearm over the forearm twist bone so the wrist doesn't candy-wrap
      return api;
    },
    /** curl the right fingers toward the palm: k 0..1 (grip), thumb 0..1 */
    curlR(k = 1, thumb = 0.5, per = [[0.9, 1.0, 0.7], [0.95, 1.05, 0.7], [1.0, 1.1, 0.75], [1.05, 1.15, 0.8]]) {
      for (let fi = 2; fi <= 5; fi++) for (let j = 1; j <= 3; j++) {
        const bn = B(`finger${fi}-${j}R`); if (!bn) continue; const s = handAxes().s;
        rotW(bn, new THREE.Quaternion().setFromAxisAngle(s, per[fi - 2][j - 1] * k));
      }
      for (let j = 2; j <= 3; j++) { const bn = B(`finger1-${j}R`); if (!bn) continue; const F = handAxes();
        rotW(bn, new THREE.Quaternion().setFromAxisAngle(F.f, -0.35 * thumb)); }
      return api;
    },
    /** hold an object in the right hand. obj = Object3D already placed in the world; grip = { hole, f, s } in obj-local
     *  coords (hole = where the fingers pass through, f = finger direction, s = pinky→index direction). Call after pose(). */
    holdR(obj, grip, { curl = 1, thumb = 0.6, pole = null } = {}) {
      obj.updateMatrixWorld(true);
      const q = obj.getWorldQuaternion(new THREE.Quaternion());
      const hole = grip.hole.clone().applyMatrix4(obj.matrixWorld);
      const f = grip.f.clone().applyQuaternion(q).normalize(), s = grip.s.clone().applyQuaternion(q).normalize();
      api.curlR(curl, thumb);                                         // curl first: the hole goes inside the curled fingers
      for (let it = 0; it < 3; it++) {
        const G = gripPoint(), W = wp(B('wristR'));
        api.reachR(W.add(hole.clone().sub(G)), pole); api.handFrameR(f, s);
      }
      return api;
    },
    handPos(out = new THREE.Vector3()) { const w = B('wrist.R') || B('lowerarm02.R'); return w ? w.getWorldPosition(out) : out.set(0, 1.4, 0.2); },
    headPos(out = new THREE.Vector3()) { const h = B('head'); return h ? h.getWorldPosition(out) : out.set(0, 1.65, 0); },
  };
  api.ARMDOWN = 0.82; api.HY = -0.45;
  api.pose({});
  return api;
}
