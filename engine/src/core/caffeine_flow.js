// Caffeine stream through the glass heroMan + bodyAnatomy (real BodyParts3D positions, default fit { s:1.06, x:0.005, y:0.074, z:0 }).
// Route (measured from the OBJ vertices in world space): mouth → esophagus → stomach → small intestine (absorbed)
//   → portal vein → liver → inferior vena cava → heart → aortic arch → both carotids → brain (u = 1: brain glows warm amber).
//   const CF = caffeineFlow(H, BODY); V.scene.add(CF.group)
//   CF.update(t, u)            t = seconds (particle motion), u = 0..1 progress of the stream head along the route
//   const { from, to } = CF.camFor(u); cam.position.copy(from); cam.lookAt(to)
//   CF.U = { mouth, eso, stomach, gut, liver, heart, arch, neck, brain }   u value of each landmark (for timing to the voice)
//   CF.seeThrough(['stomach','gut'], 0.5)   make organs the stream passes through see-through (call with 1 to restore)
//   opts: { color, count, tail (u span of the moving stream), trail (u span of the glowing wake), depthTest }
import * as THREE from 'three';
import { H as VIEW_H, RES } from './engine.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const sm = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// waypoints: [x, y, z, u, radius of the stream there (m)]
const TRUNK = [
  [0.004, 1.600, 0.165, 0.000, 0.004],   // lips
  [0.004, 1.590, 0.120, 0.035, 0.006],   // back of the mouth
  [0.004, 1.560, 0.098, 0.070, 0.004],   // throat
  [0.005, 1.500, 0.095, 0.110, 0.004],   // esophagus
  [0.006, 1.400, 0.075, 0.160, 0.004],
  [0.010, 1.310, 0.098, 0.205, 0.005],
  [0.024, 1.260, 0.123, 0.240, 0.006],   // into the stomach (cardia)
  [0.065, 1.250, 0.140, 0.275, 0.020],   // fundus / body
  [0.045, 1.200, 0.170, 0.305, 0.020],
  [0.000, 1.185, 0.175, 0.330, 0.012],   // pylorus → duodenum
  [-0.040, 1.130, 0.170, 0.360, 0.016],  // small intestine loops
  [0.045, 1.090, 0.180, 0.395, 0.016],
  [-0.050, 1.040, 0.180, 0.430, 0.016],
  [0.040, 0.995, 0.170, 0.465, 0.016],
  [0.000, 1.050, 0.120, 0.500, 0.008],   // absorbed → portal vein
  [-0.030, 1.150, 0.110, 0.535, 0.006],
  [-0.060, 1.240, 0.120, 0.570, 0.014],  // liver
  [-0.015, 1.300, 0.080, 0.610, 0.006],  // inferior vena cava
  [0.000, 1.350, 0.100, 0.640, 0.008],   // right atrium
  [0.028, 1.375, 0.130, 0.675, 0.016],   // heart
  [0.015, 1.420, 0.110, 0.705, 0.006],
  [-0.012, 1.452, 0.090, 0.735, 0.005],  // aortic arch
];
const LEFT = [[0.030, 1.490, 0.080, 0.775, 0.004], [0.044, 1.530, 0.075, 0.815, 0.004], [0.040, 1.578, 0.058, 0.855, 0.004],
  [0.026, 1.625, 0.072, 0.895, 0.004], [0.026, 1.665, 0.065, 0.930, 0.010], [0.012, 1.695, 0.070, 0.965, 0.022], [0.005, 1.700, 0.075, 1.0, 0.035]];
const RIGHT = [[-0.030, 1.490, 0.080, 0.775, 0.004], [-0.036, 1.525, 0.077, 0.815, 0.004], [-0.030, 1.578, 0.055, 0.855, 0.004],
  [-0.022, 1.625, 0.071, 0.895, 0.004], [-0.022, 1.665, 0.065, 0.930, 0.010], [-0.002, 1.695, 0.070, 0.965, 0.022], [0.005, 1.700, 0.075, 1.0, 0.035]];
const LANDMARK = { mouth: 0.0, eso: 0.13, stomach: 0.28, gut: 0.41, liver: 0.57, heart: 0.675, arch: 0.735, neck: 0.83, brain: 1.0 };

/** one branch: CatmullRom through the waypoints; u ↔ curve-t piecewise linear so landmarks land on their u */
function branch(pts) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => V3(p[0], p[1], p[2])), false, 'centripetal', 0.5);
  const us = pts.map((p) => p[3]), rs = pts.map((p) => p[4]), n = pts.length - 1;
  const seg = (u) => { u = Math.min(1, Math.max(0, u)); let i = 0; while (i < n - 1 && u > us[i + 1]) i++; return [i, (u - us[i]) / (us[i + 1] - us[i])]; };
  const tOf = (u) => { const [i, f] = seg(u); return (i + Math.min(1, Math.max(0, f))) / n; };
  const rOf = (u) => { const [i, f] = seg(u); const k = sm(0, 1, Math.min(1, Math.max(0, f))); return rs[i] + (rs[i + 1] - rs[i]) * k; };
  // curve-t → u (inverse), for the trail tube
  const uOfT = (t) => { const x = t * n, i = Math.min(n - 1, Math.floor(x)); return us[i] + (us[i + 1] - us[i]) * (x - i); };
  return { curve, tOf, rOf, uOfT, at: (u, out = new THREE.Vector3()) => curve.getPoint(tOf(u), out), tan: (u, out = new THREE.Vector3()) => curve.getTangent(tOf(u), out) };
}

// soft round glow sprite
let SPRITE = null;
function sprite() {
  if (SPRITE) return SPRITE;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (SPRITE = new THREE.CanvasTexture(c));
}

export function caffeineFlow(H, BODY, { color = '#FFB23F', count = 220, tail = 0.075, trail = 0.22, depthTest = false } = {}) {
  const group = new THREE.Group(); group.name = 'caffeineFlow';
  const L = branch([...TRUNK, ...LEFT]), R = branch([...TRUNK, ...RIGHT]);
  const col = new THREE.Color(color), hot = new THREE.Color('#FFE2A8');

  // ── particles: halo sprites (Points) + bright instanced cores ──
  const rnd = (i, k) => { const x = Math.sin(i * 91.7 + k * 47.3) * 43758.5453; return x - Math.floor(x); };
  const P = Array.from({ length: count }, (_, i) => ({ ph: rnd(i, 1), ang: rnd(i, 2) * 6.283, rad: Math.sqrt(rnd(i, 3)), spin: 0.6 + rnd(i, 4) * 1.6,
    sz: 0.6 + rnd(i, 5) * 0.8, br: i % 2 ? R : L, sp: 0.85 + rnd(i, 6) * 0.3 }));
  const pos = new Float32Array(count * 3), alp = new Float32Array(count), siz = new Float32Array(count);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('a', new THREE.BufferAttribute(alp, 1)); pg.setAttribute('s', new THREE.BufferAttribute(siz, 1));
  const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { map: { value: sprite() }, color: { value: col }, scale: { value: VIEW_H * RES * 0.5 }, size: { value: 0.0045 } },
    vertexShader: `attribute float a; attribute float s; varying float vA; uniform float scale; uniform float size;
      void main(){ vA = a; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = a > 0.001 ? size * s * projectionMatrix[1][1] * scale / -mv.z : 0.0; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 color; varying float vA;
      void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(color * 0.42 * t.r * vA, 1.0); }` });
  const points = new THREE.Points(pg, pm); points.frustumCulled = false; points.renderOrder = 20; group.add(points);

  const cm = new THREE.MeshBasicMaterial({ color: hot.clone().lerp(col, 0.35).multiplyScalar(0.9), transparent: true, depthWrite: false, depthTest, blending: THREE.AdditiveBlending, toneMapped: false });
  const cores = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.0009, 1), cm, count); cores.frustumCulled = false; cores.renderOrder = 21; group.add(cores);

  // ── glowing wake along the route (tube; fades out behind the stream head) ──
  const trailMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide,
    uniforms: { u: { value: 0 }, trail: { value: trail }, color: { value: col }, t: { value: 0 }, base: { value: 0.08 } },
    vertexShader: `attribute float pu; varying float vU; varying vec3 vN; varying vec3 vV;
      void main(){ vU = pu; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float u; uniform float trail; uniform vec3 color; uniform float t; uniform float base; varying float vU; varying vec3 vN; varying vec3 vV;
      void main(){ if (vU > u) discard;
        float k = smoothstep(u - trail, u, vU); float rim = pow(clamp(1.0 - abs(dot(vN, vV)), 0.0, 1.0), 1.5);
        float pulse = 0.75 + 0.25 * sin(vU * 160.0 - t * 9.0);
        float a = (base + 0.45 * k * k * pulse) * (0.35 + 0.65 * rim);
        gl_FragColor = vec4(color * a, 1.0); }` });
  for (const br of [L, R]) {
    const segs = 900, geo = new THREE.TubeGeometry(br.curve, segs, 0.0016, 8, false);
    const pu = new Float32Array(geo.attributes.position.count), ring = 9;
    for (let i = 0; i <= segs; i++) { const tt = br.curve.getUtoTmapping(i / segs); const uu = br.uOfT(tt); for (let j = 0; j < ring; j++) pu[i * ring + j] = uu; }
    geo.setAttribute('pu', new THREE.BufferAttribute(pu, 1));
    const m = new THREE.Mesh(geo, trailMat); m.frustumCulled = false; m.renderOrder = 19; group.add(m);
  }

  // brain glow (realHead brain inside heroMan + bodyAnatomy brain if shown)
  const brainMats = [H?.anatomy?.brainMat, BODY?.mats?.brain].filter(Boolean);
  const amber = new THREE.Color('#FF9A2E'); const orig = brainMats.map((m) => ({ e: m.emissive.clone(), i: m.emissiveIntensity, c: m.color.clone() }));
  const warmBase = new THREE.Color('#E8893A');
  // a soft warm light inside the head so the glow spills onto the skull
  const bl = new THREE.PointLight('#FFB04A', 0, 0.35, 2); bl.position.set(0.005, 1.69, 0.075); group.add(bl);

  const tmp = V3(0, 0, 0), tg = V3(0, 0, 0), a1 = V3(0, 0, 0), a2 = V3(0, 0, 0), up = V3(0, 0, 1), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V3(1, 1, 1);
  let lastU = 0;
  const api = {
    group, L, R, U: LANDMARK,
    update(t, u) {
      lastU = u; trailMat.uniforms.u.value = u; trailMat.uniforms.t.value = t;
      const fadeIn = sm(0.0, 0.02, u);
      for (let i = 0; i < count; i++) {
        const p = P[i];
        const ph = (p.ph + t * 0.55 * p.sp) % 1;             // 0 = tail end … 1 = stream head
        const pu = u - tail * (1 - ph);
        let a = sm(0, 0.25, ph) * (1 - sm(0.85, 1, ph) * 0.6) * fadeIn;
        if (pu < 0) a = 0;
        const br = pu > LANDMARK.arch ? p.br : L;              // single stream until the aortic arch, then splits
        br.at(Math.max(0, pu), tmp); br.tan(Math.max(0, pu), tg);
        a1.crossVectors(tg, Math.abs(tg.z) > 0.9 ? V3(1, 0, 0) : up).normalize(); a2.crossVectors(tg, a1).normalize();
        const ang = p.ang + t * p.spin, r = br.rOf(Math.max(0, pu)) * p.rad;
        tmp.addScaledVector(a1, Math.cos(ang) * r).addScaledVector(a2, Math.sin(ang) * r);
        if (pu > 0.97) a *= 1 - sm(0.97, 1.0, pu) * 0.7;      // melt into the brain glow
        pos[i * 3] = tmp.x; pos[i * 3 + 1] = tmp.y; pos[i * 3 + 2] = tmp.z; alp[i] = a; siz[i] = p.sz;
        S.setScalar(a > 0.02 ? 0.6 + 0.6 * a : 0.0001); M.compose(tmp, Q, S); cores.setMatrixAt(i, M);
      }
      pg.attributes.position.needsUpdate = pg.attributes.a.needsUpdate = pg.attributes.s.needsUpdate = true; cores.instanceMatrix.needsUpdate = true;
      const kb = sm(0.9, 1.0, u), pul = 0.85 + 0.15 * Math.sin(t * 4);
      brainMats.forEach((m, i) => { m.emissive.copy(orig[i].e).lerp(amber, kb); m.emissiveIntensity = orig[i].i + (0.75 * pul - orig[i].i) * kb;
        m.color.copy(orig[i].c).lerp(warmBase, 0.75 * kb); });
      bl.intensity = 1.2 * kb * pul;
      group.visible = u > 0.0001;
      return api;
    },
    /** reset the brain material (call when leaving the shot) */
    reset() { brainMats.forEach((m, i) => { m.emissive.copy(orig[i].e); m.emissiveIntensity = orig[i].i; m.color.copy(orig[i].c); }); bl.intensity = 0; },
    /** organs the stream runs through can be made see-through so the particles read inside them */
    seeThrough(list = ['stomach', 'gut', 'liver', 'heart'], op = 0.5) {
      for (const n of list) { const m = BODY?.mats?.[n]; if (!m) continue; if (m.userData.op0 == null) m.userData.op0 = { o: m.opacity, t: m.transparent, d: m.depthWrite };
        if (op >= 1) { m.opacity = m.userData.op0.o; m.transparent = m.userData.op0.t; m.depthWrite = m.userData.op0.d; } else { m.opacity = op; m.transparent = true; m.depthWrite = false; }
        m.needsUpdate = true; }
      return api;
    },
    /** stream-head position (world) */
    head(u = lastU, out = new THREE.Vector3()) { return L.at(u, out); },
    /** a camera that follows the stream: front three-quarter, closer in the narrow parts, wider over the gut */
    camFor(u) {
      const to = V3(0, 0, 0), k = V3(0, 0, 0);
      for (let i = -3; i <= 3; i++) { L.at(Math.min(1, Math.max(0, u + i * 0.012)), k); to.add(k); }   // smoothed look-at
      to.multiplyScalar(1 / 7);
      if (u > LANDMARK.arch) { const r = R.at(u, V3(0, 0, 0)), l = L.at(u, V3(0, 0, 0)); to.lerp(l.add(r).multiplyScalar(0.5), sm(LANDMARK.arch, LANDMARK.arch + 0.05, u)); }
      // [u, distance, side yaw (rad), height offset]
      const K = [[0, 0.42, 0.55, 0.02], [0.13, 0.55, 0.65, 0.02], [0.28, 0.6, 0.45, 0.03], [0.43, 0.72, 0.3, 0.04], [0.57, 0.62, 0.15, 0.03],
        [0.675, 0.5, 0.35, 0.02], [0.8, 0.5, 0.5, 0.01], [0.92, 0.46, 0.45, 0.02], [1.0, 0.5, 0.35, 0.03]];
      let j = 0; while (j < K.length - 2 && u > K[j + 1][0]) j++;
      const f = sm(K[j][0], K[j + 1][0], u), lp = (n) => K[j][n] + (K[j + 1][n] - K[j][n]) * f;
      const d = lp(1) * 1.4, yaw = lp(2), hy = lp(3);
      const from = V3(to.x + Math.sin(yaw) * d, to.y + hy + d * 0.08, to.z + Math.cos(yaw) * d);
      return { from, to, focus: from.distanceTo(to) };
    },
  };
  return api;
}
