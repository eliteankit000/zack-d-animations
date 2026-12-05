// Chili-video body effects on the MPFB hero (2026-11-10).
//   const FX = chiliFX(H, scene)      once, after heroMan (needs the rest pose)
//   FX.sweat(t, k)       0..1 sweat beads appear on the forehead, temples and upper lip (stuck to the head bone)
//   FX.tears(t, k)       0..1 a tear wells at each inner eye corner and runs down the cheek, leaving a wet trail
//   FX.flush(k)          0..1 the face turns red (skin shader tint, face only)
//   FX.mouth(k, lips)    0..1 orange-red heat glow at the lips (world point)
//   FX.head(t, { tongue, nerves, brain, alarm })   glass head: tongue glows red-hot, nerves flash orange-red
//                        (alarm 0..1 = pulsing like an alarm), brain glows red. Call AFTER H.anatomy.reset().
//   FX.reset(t)          everything off (call in the per-frame reset)
import * as THREE from 'three';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

function softTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function chiliFX(H, scene) {
  const HB = H.B('head'); H.pose({}); H.group.updateMatrixWorld(true);
  const skin = H.meshes.find((o) => o.isSkinnedMesh && /body/i.test(o.material.name)) || H.meshes.find((o) => o.isSkinnedMesh);

  // ── front surface of the face at rest (max z per 4 mm x/y bin), in head-bone space ──
  const v = new THREE.Vector3(), bins = new Map();
  const n = skin.geometry.attributes.position.count;
  for (let i = 0; i < n; i++) {
    skin.getVertexPosition(i, v); v.applyMatrix4(skin.matrixWorld);
    if (v.y < 1.55 || v.z < 0.03) continue;
    const key = Math.round(v.x / 0.004) + ',' + Math.round(v.y / 0.004), b = bins.get(key);
    if (!b || v.z > b.z) bins.set(key, v.clone());
  }
  const front = [...bins.values()];
  const toLocal = (w) => HB.worldToLocal(w.clone());
  const nearest = (x, y) => { let best = null, bd = 1e9; for (const p of front) { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = p; } } return best; };

  // eyes (world, rest)
  const eyeW = ['L', 'R'].map((s) => { const b = H.B(`eye.${s}`); return b ? b.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(s === 'L' ? 0.032 : -0.032, 1.69, 0.1); });

  // ── sweat beads ──
  const spots = [];
  const pick = (cond, count, seed) => { const c = front.filter(cond); for (let k = 0; k < count && c.length; k++) spots.push({ w: c[Math.floor(rnd(seed + k * 3.7) * c.length)], s: 0.6 + rnd(seed + k) * 0.7, d: rnd(seed + k * 1.9) }); };
  pick((p) => p.y > 1.715 && p.y < 1.765 && Math.abs(p.x) < 0.05, 34, 11);                   // forehead
  pick((p) => p.y > 1.68 && p.y < 1.72 && Math.abs(p.x) > 0.05 && Math.abs(p.x) < 0.066, 8, 51); // temples
  pick((p) => p.y > 1.603 && p.y < 1.616 && Math.abs(p.x) < 0.017, 6, 81);                   // upper lip
  pick((p) => p.y > 1.63 && p.y < 1.66 && Math.abs(p.x) > 0.012 && Math.abs(p.x) < 0.022, 4, 91); // nose sides
  // water on skin = mostly the skin colour seen through it + a sharp highlight (pure white beads read as specks)
  const beadM = new THREE.MeshPhysicalMaterial({ color: '#F2C9B4', roughness: 0.0, metalness: 0, clearcoat: 1, clearcoatRoughness: 0, transparent: true, opacity: 0.38,
    envMapIntensity: 3.2, specularIntensity: 1, ior: 1.33, depthWrite: false });
  const NS = spots.length, beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 10), beadM, NS); beads.frustumCulled = false; beads.renderOrder = 5; scene.add(beads);
  const headC = toLocal(new THREE.Vector3(0, 1.67, 0.03));
  spots.forEach((s) => { s.l = toLocal(s.w); s.nrm = s.l.clone().sub(headC).normalize(); });

  // ── tears: a path down each cheek from the inner eye corner ──
  const paths = eyeW.map((e) => { const sx = Math.sign(e.x) || 1, pts = [];
    for (let k = 0; k <= 12; k++) { const dy = 0.009 + k * 0.0032, x = e.x - sx * 0.006 + sx * 0.0045 * (k / 12); const p = nearest(x, e.y - dy); if (p) pts.push(new THREE.Vector3(x, e.y - dy, p.z + 0.0024)); }
    // smooth the depth (bins jump): 3-tap average, then into head-bone space
    for (let r = 0; r < 2; r++) for (let i = 1; i < pts.length - 1; i++) pts[i].z = (pts[i - 1].z + pts[i].z + pts[i + 1].z) / 3;
    for (let i = 0; i < pts.length; i++) pts[i] = toLocal(pts[i]);
    return pts; });
  const NT = 30, tearM = beadM.clone(); tearM.opacity = 0.42;
  const tearMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 10), tearM, NT * 2); tearMesh.frustumCulled = false; tearMesh.renderOrder = 5; scene.add(tearMesh);
  const streakM = tearM.clone(); streakM.opacity = 0.5;
  const streaks = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.BufferGeometry(), streakM); m.frustumCulled = false; m.renderOrder = 5; m.visible = false; scene.add(m); return m; });

  // ── face flush: tint the skin shader on the face ──
  const uFlush = { value: 0 };
  const skinMats = new Set(H.meshes.map((o) => o.material).filter((m) => m && m.isMeshPhysicalMaterial && /body/i.test(m.name)));
  for (const m of skinMats) {
    m.onBeforeCompile = (s) => {
      s.uniforms.uFlush = uFlush;
      // also sink the chest skin ~6 mm under the shirt: with the right arm raised (IK), the pectoral skin pokes through the shirt
      s.vertexShader = 'varying vec3 vWPf;\n' + s.vertexShader
        .replace('#include <project_vertex>', `{ vec3 wq = (modelMatrix * vec4(transformed, 1.0)).xyz;
          float ax = abs(wq.x);
          float chest = smoothstep(1.18, 1.24, wq.y) * (1.0 - smoothstep(1.45, 1.5, wq.y)) * (1.0 - smoothstep(0.19, 0.225, ax)) * smoothstep(-0.08, -0.04, wq.z) * (1.0 - smoothstep(0.15, 0.18, wq.z))
                      * (1.0 - (1.0 - smoothstep(0.06, 0.1, ax)) * smoothstep(1.3, 1.36, wq.y));
          transformed -= normalize(objectNormal) * (0.006 / length(modelMatrix[0].xyz)) * chest; }
        #include <project_vertex>`)
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWPf = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = 'uniform float uFlush; varying vec3 vWPf;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float fw = smoothstep(1.555, 1.62, vWPf.y) * smoothstep(0.02, 0.08, vWPf.z);
        float ck = exp(-pow((abs(vWPf.x) - 0.038) / 0.022, 2.0) - pow((vWPf.y - 1.64) / 0.025, 2.0));
        fw *= 0.55 + 0.45 * ck + 0.25 * smoothstep(1.7, 1.75, vWPf.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.18, 0.55, 0.5), clamp(uFlush * fw, 0.0, 1.0));`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(0.16, 0.012, 0.0) * uFlush * fw;');
    };
    m.customProgramCacheKey = () => 'chiliFlush'; m.needsUpdate = true;
  }

  // ── mouth heat glow ──
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: '#FF4A1C', transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
  glow.renderOrder = 20; scene.add(glow);

  // ── headache glow: throbbing red at the forehead and both temples (head-bone space) ──
  // points float ~1.5 cm off the skin (out from the head centre), so depth testing hides the far side but not the glow itself
  const HC = new THREE.Vector3(0, 1.69, 0.03);
  const painPts = [[0, 1.76, 0.11, 1.0], [0.066, 1.71, 0.06, 0.8], [-0.066, 1.71, 0.06, 0.8]].map(([x, y, z, s]) => { const w = new THREE.Vector3(x, y, z); w.add(w.clone().sub(HC).normalize().multiplyScalar(0.015)); return { l: toLocal(w), s }; });
  const painSpr = painPts.map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow.material.map, color: '#FF2A1A', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.renderOrder = 21; scene.add(s); return s; });

  // ── glass-head materials ──
  const AN = H.anatomy, matOf = (g) => { let m = null; g.traverse((o) => { if (o.isMesh && !m) m = o.material; }); return m; };
  const tongueM = matOf(AN.parts.tongue), nerveM = matOf(AN.parts.nerves), brainM = AN.brainMat;
  const T0 = { c: tongueM.color.clone(), e: tongueM.emissive.clone(), i: tongueM.emissiveIntensity }, N0 = { e: nerveM.emissive.clone() }, B0 = { c: brainM.color.clone(), e: brainM.emissive.clone() };
  const HOT = new THREE.Color('#FF2A0A'), HOTC = new THREE.Color('#FF5A30'), ALARM = new THREE.Color('#FF5A14'), BRED = new THREE.Color('#FF2A2A');

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), hq = new THREE.Quaternion();
  const api = {
    sweat(t, k) {
      beads.visible = k > 0.001; if (!beads.visible) return;
      HB.updateWorldMatrix(true, false); HB.getWorldQuaternion(hq);
      spots.forEach((s, i) => {
        const a = ss((k * 1.4 - s.d * 0.5) * 2.2), r = 0.0015 * s.s * a;
        const nw = s.nrm.clone().applyQuaternion(hq);
        p.copy(s.l); HB.localToWorld(p); p.addScaledVector(nw, r * 0.3);
        q.setFromUnitVectors(Z, nw); sc.set(r, r * 1.15, r * 0.5); m4.compose(p, q, sc); beads.setMatrixAt(i, m4);
      });
      beads.instanceMatrix.needsUpdate = true;
    },
    tears(t, k) {
      tearMesh.visible = k > 0.001; if (!tearMesh.visible) return;
      HB.updateWorldMatrix(true, false); HB.getWorldQuaternion(hq);
      paths.forEach((path, e) => {
        const run = ss((k - 0.25) / 0.75 - e * 0.06) * (path.length - 1), well = ss(k / 0.3);
        for (let j = 0; j < NT; j++) {
          let r = 0, at;
          if (j === 0) { at = run; r = 0.0021 * well; }                                  // the drop itself (the trail is a tube, below)
          else { at = 0; r = 0; }
          const i0 = Math.floor(at), f = at - i0, a = path[Math.min(i0, path.length - 1)], b = path[Math.min(i0 + 1, path.length - 1)];
          p.copy(a).lerp(b, f); HB.localToWorld(p);
          const nw = new THREE.Vector3(Math.sign(eyeW[e].x) * 0.3, 0, 1).normalize().applyQuaternion(hq);
          q.setFromUnitVectors(Z, nw); sc.set(r * 0.85, r * (j === 0 ? 1.35 : 1.6), r * 0.55); m4.compose(p, q, sc); tearMesh.setMatrixAt(e * NT + j, m4);
        }
      });
      tearMesh.instanceMatrix.needsUpdate = true;
      // wet streak: a thin flattened tube along the path from the eye corner to the drop (rebuilt per frame)
      paths.forEach((path, e) => {
        const run = ss((k - 0.25) / 0.75 - e * 0.06) * (path.length - 1), old = streaks[e].geometry;
        const pts = []; for (let i = 0; i <= Math.ceil(run); i++) { const u = Math.min(i, run), i0 = Math.floor(u), f = u - i0;
          pts.push(path[i0].clone().lerp(path[Math.min(i0 + 1, path.length - 1)], f)); }
        if (pts.length < 2 || run < 0.3) { streaks[e].visible = false; return; }
        const curve = new THREE.CatmullRomCurve3(pts.map((q) => HB.localToWorld(q.clone())));
        streaks[e].geometry = new THREE.TubeGeometry(curve, 24, 0.0007, 8, false); old.dispose(); streaks[e].visible = true;
      });
    },
    flush(k) { uFlush.value = clamp(k); },
    /** headache: k 0..1, throbs ~1.2 Hz. depthTest on, so it sits on the skin (front/side cameras) */
    pain(t, k) {
      HB.updateWorldMatrix(true, false); const th = 0.65 + 0.35 * Math.pow(0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 1.2), 3);
      painSpr.forEach((s, i) => { s.visible = k > 0.001; if (!s.visible) return; s.position.copy(HB.localToWorld(painPts[i].l.clone()));
        s.material.opacity = 0.75 * clamp(k) * th; s.scale.setScalar((0.07 + 0.02 * th) * painPts[i].s); });
    },
    mouth(k, lips) { glow.material.opacity = 0.55 * clamp(k); glow.visible = k > 0.001; if (lips) glow.position.copy(lips); glow.scale.setScalar(0.05 + 0.03 * k); },
    head(t, { tongue = 0, nerves = 0, brain = 0, alarm = 0 } = {}) {
      tongueM.color.copy(T0.c).lerp(HOTC, 0.9 * tongue); tongueM.emissive.copy(T0.e).lerp(HOT, tongue); tongueM.emissiveIntensity = T0.i + 1.5 * tongue * (0.85 + 0.15 * Math.sin(t * 9));
      const pulse = 1 - alarm + alarm * (0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 2.2), 2));
      nerveM.emissive.copy(N0.e).lerp(ALARM, clamp(nerves * 1.5)); nerveM.emissiveIntensity = 0.15 + 4.0 * nerves * pulse; nerveM.color.set(nerves > 0.01 ? '#FF8A3A' : '#FFD54A');
      brain = Math.max(brain, 0.4 * alarm * (pulse - (1 - alarm)));   // the brain flashes along with the alarm
      brainM.color.copy(B0.c).lerp(BRED, 0.85 * brain); brainM.emissive.copy(B0.e).lerp(BRED, brain); brainM.emissiveIntensity = 0.16 + 1.0 * brain * (0.7 + 0.3 * pulse);
      AN.glow.material.color.copy(HOT); AN.glow.material.opacity = 0.6 * tongue;
    },
    reset(t = 0) { beads.visible = tearMesh.visible = glow.visible = false; painSpr.forEach((s) => { s.visible = false; }); streaks.forEach((s) => { s.visible = false; }); uFlush.value = 0; api.head(t, {}); AN.glow.material.opacity = 0; },
    debug: { front, spots, paths, eyeW },
  };
  api.reset();
  return api;
}
