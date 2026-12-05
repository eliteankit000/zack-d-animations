// Coffee props for the ZackD engine.
//   const M = coffeeMug();  scene.add(M.group)
//   group origin = centre of the mug's base, mug axis = +y, handle on +x. Real size: 8.4 cm wide, 9.6 cm tall.
//   M.setLevel(k)      0 = empty … 1 = full (call any time; the coffee surface stays level with gravity when tilted
//                      and is clipped at the rim, so sips look right)
//   M.setSteam(t, k)   t = seconds (animates), k = 0..1 steam strength (fade it out while sipping). Call every frame
//                      after the mug is positioned.
//   M.H, M.R           mug height and outer radius (m); M.rimPoint(side, out) = world point on the rim
//                      (side = local direction, e.g. V3(0,0,-1) = the edge facing -z) for placing it at the lips.
import * as THREE from 'three';

const H = 0.096, R = 0.042, WALL = 0.0042, BASE = 0.008;
const IR = R - WALL;                                          // inner radius

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ── glaze: warm off-white with faint specks, a few pinholes, glaze pooling darker near the foot ──
// v runs by arc length along the lathe profile (0 = inside bottom centre … 1 = base centre); canvas y = (1 - v) * h.
// vFoot = where the outer wall meets the foot (below it: unglazed, warmer, matte).
function glazeMaps(vFoot, vInTop) {
  const map = canvasTex(1024, 1024, (g, w, h) => {
    const Y = (v) => (1 - v) * h;
    const gr = g.createLinearGradient(0, Y(0), 0, Y(1));
    gr.addColorStop(0, '#E4DCCF'); gr.addColorStop(vInTop * 0.6, '#EFE9DF'); gr.addColorStop(vInTop, '#F7F4EE'); gr.addColorStop(vFoot - 0.03, '#F4F0E8');
    gr.addColorStop(vFoot - 0.008, '#E9E0D2'); gr.addColorStop(vFoot, '#CDBDA4'); gr.addColorStop(1, '#BFAE94');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // faint iron specks (round, tiny) and a few lighter pinholes
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${90 + rnd(i) * 50},${70 + rnd(i + 3) * 35},${55 + rnd(i + 5) * 25},${0.06 + rnd(i + 7) * 0.18})`; g.beginPath(); g.arc(rnd(i + 11) * w, rnd(i + 13) * h, 0.5 + rnd(i + 9) * 0.9, 0, 7); g.fill(); }
    for (let i = 0; i < 50; i++) { g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.arc(rnd(i + 900) * w, rnd(i + 901) * h, 0.8 + rnd(i + 902) * 1.2, 0, 7); g.fill(); }
  });
  const rough = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = 'rgb(40,40,40)'; g.fillRect(0, 0, w, h);                   // ~0.16 base roughness (glossy glaze)
    for (let i = 0; i < 220; i++) { const v = 34 + rnd(i + 50) * 40; g.fillStyle = `rgba(${v},${v},${v},0.3)`; g.beginPath(); g.arc(rnd(i + 51) * w, rnd(i + 52) * h, 4 + rnd(i + 53) * 20, 0, 7); g.fill(); }
    g.fillStyle = 'rgb(185,185,185)'; g.fillRect(0, 0, w, (1 - vFoot) * h);   // unglazed foot ring = matte
  }, false);
  // very soft wobble in the glaze surface (hand-thrown feel), as a normal map from a smooth height field
  const nrm = (() => {
    const w = 512, h = 256, hf = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x / w * Math.PI * 2, v = y / h;
      hf[y * w + x] = 0.5 * Math.sin(u * 3 + v * 9) + 0.3 * Math.sin(u * 7 - v * 21 + 1.3) + 0.2 * Math.sin(u * 13 + v * 40 + 2.1) + 0.15 * Math.sin(v * 140 + Math.sin(u * 5) * 2);
    }
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, dx = hf[y * w + (x + 1) % w] - hf[y * w + (x + w - 1) % w], dy = hf[Math.min(h - 1, y + 1) * w + x] - hf[Math.max(0, y - 1) * w + x];
      const s = 0.35, nx = -dx * s, ny = -dy * s, nz = 1, l = Math.hypot(nx, ny, nz);
      im.data[i * 4] = (nx / l * 0.5 + 0.5) * 255; im.data[i * 4 + 1] = (ny / l * 0.5 + 0.5) * 255; im.data[i * 4 + 2] = (nz / l * 0.5 + 0.5) * 255; im.data[i * 4 + 3] = 255;
    }
    g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  })();
  return { map, rough, nrm };
}

// ── coffee surface: dark glossy centre, mottled tan crema ring hugging the wall ──
function cremaTex() {
  return canvasTex(512, 512, (g, w, h) => {
    const cx = w / 2, cy = h / 2, r = w / 2;
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, '#1E0D05'); gr.addColorStop(0.55, '#24110A'); gr.addColorStop(0.74, '#4A2612'); gr.addColorStop(0.86, '#8A5A30'); gr.addColorStop(0.95, '#B07D4A'); gr.addColorStop(1, '#9C6A3A');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // crema mottling + tiny bubbles in the ring
    for (let i = 0; i < 900; i++) {
      const a = rnd(i) * Math.PI * 2, d = r * (0.72 + Math.pow(rnd(i + 1), 0.5) * 0.28), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      g.fillStyle = rnd(i + 2) > 0.5 ? `rgba(196,150,100,${0.15 + rnd(i + 3) * 0.25})` : `rgba(70,35,15,${0.15 + rnd(i + 3) * 0.2})`;
      g.beginPath(); g.ellipse(x, y, 2 + rnd(i + 4) * 7, 1 + rnd(i + 5) * 3, a, 0, 7); g.fill();
    }
    for (let i = 0; i < 160; i++) { const a = rnd(i + 400) * 6.283, d = r * (0.8 + rnd(i + 401) * 0.18); g.strokeStyle = 'rgba(230,200,160,0.35)'; g.lineWidth = 1; g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1 + rnd(i + 402) * 2.2, 0, 7); g.stroke(); }
    // a faint swirl of crema drifting into the dark middle
    g.strokeStyle = 'rgba(140,90,50,0.18)'; g.lineWidth = 10; g.beginPath();
    for (let k = 0; k <= 60; k++) { const a = k / 60 * 4.2, d = r * (0.72 - k / 60 * 0.45); const x = cx + Math.cos(a + 0.6) * d, y = cy + Math.sin(a + 0.6) * d; k ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  });
}

// ── steam: camera-facing (cylindrical) wisps, animated noise, soft and subtle ──
const STEAM_VS = /* glsl */`
  uniform float uW, uH; varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 right = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
    vec3 wp = c + right * position.x * uW + vec3(0.0, 1.0, 0.0) * position.y * uH;
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  }`;
const STEAM_FS = /* glsl */`
  uniform float uT, uK, uSeed; varying vec2 vUv;
  float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
  void main() {
    float y = vUv.y, t = uT * 0.6 + uSeed * 10.0;
    // the column sways and curls more as it rises (domain-warped, so it reads as thin curling ribbons, not a light shaft)
    float sway = (fbm(vec2(y * 1.4 - t * 0.35, uSeed * 7.0)) - 0.5) * 0.7 * y + sin(y * 6.0 - t * 1.6 + uSeed * 6.0) * 0.06 * y;
    float x = (vUv.x - 0.5) - sway;
    float width = mix(0.05, 0.2, y);
    float col = exp(-x * x / (width * width));
    vec2 q = vec2(x * 5.0, y * 2.4 - t * 0.9);
    vec2 wq = q + vec2(fbm(q * 1.7 + t * 0.2), fbm(q * 1.7 + 4.3)) * 1.6;
    float r = fbm(wq);
    float ribbon = 1.0 - abs(sin((wq.x + r * 2.2) * 3.4));                  // thin bright filaments
    ribbon = pow(ribbon, 3.0) * smoothstep(0.35, 0.7, r);
    float haze = smoothstep(0.42, 0.85, r) * 0.35;
    float fade = smoothstep(0.0, 0.12, y) * (1.0 - smoothstep(0.35, 0.95, y));
    float a = col * (ribbon * 0.9 + haze) * fade * uK;
    if (a < 0.003) discard;
    gl_FragColor = vec4(vec3(1.0, 0.99, 0.98), a * 0.55);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// The depth/normal passes (GTAO, depth of field) draw every mesh with an override material and plain transforms:
// that would turn the billboard steam into a 1 m sheet and the unclipped coffee disc into a slab. Collapse such meshes
// to nothing in those passes (onBeforeRender runs before three computes the modelView matrix).
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
function skipOverride(mesh) {
  const prevB = mesh.onBeforeRender, saved = new THREE.Matrix4();
  let collapsed = false;
  mesh.onBeforeRender = function (r, scene, cam, geo, mat, grp) {
    prevB.call(this, r, scene, cam, geo, mat, grp);
    if (mat !== mesh.material) { saved.copy(mesh.matrixWorld); mesh.matrixWorld.copy(ZERO); collapsed = true; }
  };
  mesh.onAfterRender = function () { if (collapsed) { mesh.matrixWorld.copy(saved); collapsed = false; } };
}

export function coffeeMug({ color = '#F6F2EA' } = {}) {
  const group = new THREE.Group(); group.name = 'coffeeMug';

  // body: one closed lathe — inside bottom → inner wall → rounded lip → outer wall (slight belly) → foot ring → base
  const P = [], v2 = (x, y) => P.push(new THREE.Vector2(Math.max(1e-4, x), y));
  v2(0, BASE); for (let i = 1; i <= 6; i++) { const a = i / 6 * Math.PI / 2; v2(IR - 0.006 + Math.sin(a) * 0.006, BASE + 0.006 - Math.cos(a) * 0.006); }
  for (let i = 1; i <= 12; i++) v2(IR + 0.0003 * Math.sin(i / 12 * Math.PI), BASE + 0.006 + (H - 0.0021 - BASE - 0.006) * i / 12);
  const jInTop = P.length - 1;
  for (let i = 1; i <= 12; i++) { const a = Math.PI - i / 12 * Math.PI; v2(IR + WALL / 2 + Math.cos(a) * WALL / 2, H - 0.0021 + Math.sin(a) * 0.0021); } // round lip
  for (let i = 1; i <= 24; i++) { const k = i / 24, y = H - 0.0021 - k * (H - 0.0021 - 0.007); v2(R + 0.0007 * Math.sin(k * Math.PI) - 0.0012 * k * k, y); }
  const jFoot = P.length - 1;
  for (let i = 1; i <= 6; i++) { const a = i / 6 * Math.PI / 2; v2(R - 0.0012 - 0.003 + Math.cos(a) * 0.003, 0.004 + 0.003 * Math.sin(Math.PI / 2 - a) - 0.0015 * (1 - Math.cos(a))); }
  v2(R - 0.007, 0.0); v2(R - 0.011, 0.0); v2(R - 0.0125, 0.0018); v2(0, 0.0018);
  // arc-length v so texture detail isn't stretched where the profile has few points
  const cum = [0]; for (let j = 1; j < P.length; j++) cum.push(cum[j - 1] + P[j].distanceTo(P[j - 1]));
  const tot = cum[cum.length - 1], NP = P.length;
  // lathe faces point outward only when the profile runs base → up the outside → lip → down the inside: reverse it
  const SEG = 128, bodyGeo = new THREE.LatheGeometry(P.slice().reverse(), SEG); bodyGeo.computeVertexNormals();
  const uvA = bodyGeo.attributes.uv;
  for (let i = 0; i <= SEG; i++) for (let j = 0; j < NP; j++) uvA.setY(i * NP + j, cum[NP - 1 - j] / tot);
  uvA.needsUpdate = true;
  const T = glazeMaps(cum[jFoot] / tot, cum[jInTop] / tot);
  for (const t of [T.map, T.rough, T.nrm]) t.repeat.set(1, 1);
  const glaze = new THREE.MeshPhysicalMaterial({ color, map: T.map, roughness: 1.0, roughnessMap: T.rough, normalMap: T.nrm, normalScale: new THREE.Vector2(0.12, 0.12),
    clearcoat: 1.0, clearcoatRoughness: 0.06, sheen: 0.25, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.5, envMapIntensity: 1.15, ior: 1.52, specularIntensity: 0.6 });
  const body = new THREE.Mesh(bodyGeo, glaze); body.castShadow = body.receiveShadow = true; group.add(body);

  // handle: a D-shaped loop on +x, slightly flattened (oval section)
  const hc = new THREE.CatmullRomCurve3([
    new THREE.Vector3(R - 0.004, 0.077, 0), new THREE.Vector3(R + 0.012, 0.081, 0), new THREE.Vector3(R + 0.026, 0.072, 0),
    new THREE.Vector3(R + 0.031, 0.052, 0), new THREE.Vector3(R + 0.027, 0.031, 0), new THREE.Vector3(R + 0.014, 0.020, 0), new THREE.Vector3(R - 0.004, 0.019, 0)]);
  const hGeo = new THREE.TubeGeometry(hc, 64, 0.0058, 20, false);
  const handle = new THREE.Mesh(hGeo, glaze); handle.scale.z = 1.45; handle.castShadow = handle.receiveShadow = true; group.add(handle);
  for (const p of [hc.points[0], hc.points[6]]) { const cap = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 20, 12), glaze); cap.position.copy(p); cap.scale.z = 1.45; group.add(cap); }

  // coffee: a level disc, kept horizontal in world space and clipped at the rim plane
  const cmap = cremaTex();
  const coffeeMat = new THREE.MeshPhysicalMaterial({ map: cmap, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.9, side: THREE.DoubleSide });
  const rimU = { value: new THREE.Vector4(0, 1, 0, 1e9) };      // world plane: dot(n, p) > d  → discard
  coffeeMat.onBeforeCompile = (s) => {
    s.uniforms.uRim = rimU;
    s.vertexShader = 'varying vec3 vWP;\n' + s.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = 'uniform vec4 uRim; varying vec3 vWP;\n' + s.fragmentShader.replace('void main() {', 'void main() {\n if (dot(uRim.xyz, vWP) > uRim.w) discard;');
  };
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(IR - 0.0004, 96).rotateX(-Math.PI / 2), coffeeMat);
  coffee.matrixAutoUpdate = false; coffee.receiveShadow = true; group.add(coffee);
  let level = 0.8;
  const q = new THREE.Quaternion(), ax = new THREE.Vector3(), hz = new THREE.Vector3(), pz = new THREE.Vector3(), c0 = new THREE.Vector3(), mw = new THREE.Matrix4(), inv = new THREE.Matrix4();
  const UP = new THREE.Vector3(0, 1, 0);
  coffee.onBeforeRender = () => {
    // world-space level surface: centre on the mug axis, ellipse stretched by 1/cos(tilt) along the tilt direction
    group.updateWorldMatrix(true, false); group.getWorldQuaternion(q);
    ax.set(0, 1, 0).applyQuaternion(q);
    const gs = new THREE.Vector3(); group.getWorldScale(gs);
    const cosT = Math.max(0.2, ax.y);
    hz.set(ax.x, 0, ax.z); if (hz.lengthSq() < 1e-8) hz.set(1, 0, 0); hz.normalize(); pz.crossVectors(hz, UP).normalize();
    c0.set(0, BASE + 0.001 + (H - 0.006 - BASE) * level, 0); group.localToWorld(c0);
    const s = gs.x;
    mw.makeBasis(hz.clone().multiplyScalar(s / cosT), UP.clone().multiplyScalar(s), pz.clone().multiplyScalar(s)).setPosition(c0);
    coffee.matrixWorld.copy(mw);
    // rim plane (a hair below the lip so nothing pokes out)
    const rp = new THREE.Vector3(0, H - 0.0025, 0); group.localToWorld(rp);
    rimU.value.set(ax.x, ax.y, ax.z, ax.dot(rp));
  };
  skipOverride(coffee);

  // steam: three wisps rising from the surface
  const steam = new THREE.Group(); group.add(steam);
  const plane = new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, 0.5, 0);
  const wisps = [0, 1, 2].map((i) => {
    const m = new THREE.ShaderMaterial({ vertexShader: STEAM_VS, fragmentShader: STEAM_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, uK: { value: 1 }, uSeed: { value: i * 0.37 + 0.11 }, uW: { value: [0.085, 0.07, 0.06][i] }, uH: { value: [0.22, 0.18, 0.15][i] } } });
    const w = new THREE.Mesh(plane, m); w.frustumCulled = false; w.renderOrder = 10; skipOverride(w);
    w.position.set([0, 0.012, -0.012][i], 0, [0, -0.008, 0.01][i]); steam.add(w); return w;
  });
  const tmp = new THREE.Vector3();

  const api = {
    group, body, handle, coffee, steam, H, R, IR,
    setLevel(k) { level = THREE.MathUtils.clamp(k, 0, 1); coffee.visible = level > 0.01; return api; },
    setSteam(t, k = 1) {
      // wisps start at the coffee surface (the shader keeps them rising world-up even when the mug tilts)
      const sy = BASE + (H - 0.006 - BASE) * level;
      wisps.forEach((w, i) => { w.position.y = Math.max(sy, H * 0.75) - 0.004; w.material.uniforms.uT.value = t; w.material.uniforms.uK.value = k * [1, 0.75, 0.6][i]; w.visible = k > 0.01; });
      return api;
    },
    /** world position of a point on the lip: side = local horizontal direction (e.g. (0,0,-1)) */
    rimPoint(side = new THREE.Vector3(0, 0, -1), out = new THREE.Vector3()) {
      tmp.copy(side).setY(0).normalize().multiplyScalar(R - WALL / 2); tmp.y = H; group.updateWorldMatrix(true, false); return out.copy(group.localToWorld(tmp));
    },
  };
  api.setLevel(0.8); api.setSteam(0, 1);
  return api;
}

/** place the mug so its lip (the edge facing -z, i.e. the face) touches `lips` with the mug tilted by `tilt` rad
 *  (0 = upright, ~0.9 = a sip). yaw turns it so the handle can face the camera. */
export function mugAtLips(M, lips, tilt = 0.7, yaw = 0) {
  const g = M.group; g.rotation.set(-tilt, yaw, 0, 'XYZ');          // spin about the mug axis first, then tip toward the face
  g.position.set(0, 0, 0); g.updateMatrixWorld(true);
  const lip = M.rimPoint(new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw)));
  g.position.copy(lips).sub(lip); g.updateMatrixWorld(true);
}
