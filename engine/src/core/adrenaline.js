// Adrenaline release + a realistic racing heartbeat, for the glass-body (bodyAnatomy) shots.
// BodyParts3D (c) DBCLS, CC BY-SA 2.1 JP (adrenals.obj = right + left adrenal gland, FMA15629 + FMA15630).
//   PRELOAD.obj needs 'adrenals' (+ 'arteries_all' / 'veins_all' for the particle paths).
//   const FX = adrenalineFX(A, BODY)        // adds itself to BODY's frame, same fit as the organs
//   FX.update(lt, k)                        // lt = seconds since the release began, k = 0..1 glow/release strength
//   FX.centers                              // world positions of the two glands (for camera aims)
//   fastHeart(BODY, t, 110)                 // double-thump beat at 110 bpm (returns the beat envelope 0..1 for SFX/flash sync)
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { organMat } from './anatomy_body.js';
import { H as RH, RES } from './engine.js';

function rnd(i) { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

let spriteTex = null;
function sprite() {
  if (spriteTex) return spriteTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  spriteTex = new THREE.CanvasTexture(c); spriteTex.colorSpace = THREE.SRGBColorSpace; return spriteTex;
}

/** all vertex positions of an OBJ group (BodyParts3D mm), optionally filtered */
function verts(obj, keep = () => true, every = 1) {
  const out = [];
  obj.traverse((o) => {
    if (!o.isMesh) return; const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i += every) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (keep(x, y, z)) out.push(x, y, z); }
  });
  return out;
}

/** rim-glow shell (additive fresnel) */
function rimMat(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(color) }, uK: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uCol; uniform float uK; varying vec3 vN; varying vec3 vV;
      void main(){ float f = pow(1.-abs(dot(normalize(vN),normalize(vV))), 1.8); gl_FragColor = vec4(uCol*(1.4+f), clamp((f*0.9+0.28)*uK, 0., 0.9)); }`,
    // drawn through whatever is in front (x-ray "this organ" highlight), normal blending so it stays orange on a light background
    transparent: true, depthWrite: false, depthTest: false, side: THREE.FrontSide,
  });
}

/**
 * Adrenal glands on top of the kidneys that glow hot yellow-orange and release bright hormone particles
 * which drift into the nearby vessels (aorta / vena cava / renal vessels) and stream up and down the body.
 * opts: { count = 700, life = 3.2, color = '#FFB23A', hot = '#FFE9A0' }
 */
export function adrenalineFX(A, BODY, opts = {}) {
  let { count = 700, life = 3.2, color = '#FF7A0A', hot = '#FFC23A', obj = 'adrenals', base = '#D69A3C', haloScale = 1 } = opts;
  const frame = BODY.group.children[0]; // BodyParts3D mm frame (rotation -90° x, scale 0.001*s)
  const group = new THREE.Group(); group.name = 'adrenalineFX'; frame.add(group);

  // ── the glands ──
  const gMat = organMat('pancreas', { color: base, emissive: color, ei: 0.12, n: 'lobule', ns: 0.7, roughness: 0.38, clearcoat: 1, sheenColor: '#ffe0a0' });
  const rim = rimMat(color), glands = new THREE.Group(); group.add(glands);
  const halves = [[], []]; // right (x<0 in BP? left/right split by x sign)
  A.obj[obj].traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone(); g.deleteAttribute('normal'); if (g.attributes.uv) g.deleteAttribute('uv');
    const m = mergeVertices(g, 1e-3); m.computeVertexNormals();
    const p = m.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) * 0.08 + p.getY(i) * 0.05; uv[i * 2 + 1] = p.getZ(i) * 0.08; }
    m.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    glands.add(new THREE.Mesh(m, gMat));
    const sh = new THREE.Mesh(m, rim); sh.renderOrder = 5; glands.add(sh);
  });
  const av = verts(A.obj[obj], () => true, 3);
  for (let i = 0; i < av.length; i += 3) halves[av[i] < 0 ? 0 : 1].push(av[i], av[i + 1], av[i + 2]);
  const centerOf = (a) => { const c = new THREE.Vector3(); for (let i = 0; i < a.length; i += 3) c.x += a[i], c.y += a[i + 1], c.z += a[i + 2]; return c.multiplyScalar(3 / Math.max(3, a.length)); };
  const cLocal = halves.map(centerOf);

  // soft halo sprites + small lights at each gland
  const halos = cLocal.map((c) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprite(), color, transparent: true, depthWrite: false, depthTest: false, opacity: 0 }));
    s.position.copy(c); s.scale.setScalar(70); s.renderOrder = 6; group.add(s); return s;
  });
  const lights = cLocal.map((c) => { const l = new THREE.PointLight(color, 0, 0.16, 2); l.position.copy(c); group.add(l); return l; });

  // ── particle paths: gland surface → nearest vessel → random walk along the vessel cloud ──
  const lo = new THREE.Vector3(-170, -200, 820), hi = new THREE.Vector3(170, 120, 1330);
  const inBox = (x, y, z) => x > lo.x && x < hi.x && y > lo.y && y < hi.y && z > lo.z && z < hi.z;
  let vv = [];
  for (const k of ['arteries_all', 'veins_all']) if (A.obj[k]) vv = vv.concat(verts(A.obj[k], inBox, 2));
  const CELL = 12, grid = new Map(), key = (x, y, z) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)},${Math.floor(z / CELL)}`;
  for (let i = 0; i < vv.length; i += 3) { const k = key(vv[i], vv[i + 1], vv[i + 2]); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(i); }
  const near = (x, y, z, r) => {
    const out = [], n = Math.ceil(r / CELL), cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), cz = Math.floor(z / CELL);
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (let c = -n; c <= n; c++) { const l = grid.get(`${cx + a},${cy + b},${cz + c}`); if (l) for (const j of l) out.push(j); }
    return out;
  };
  const STEPS = 16, SAMP = 48, paths = new Float32Array(count * SAMP * 3), speed = new Float32Array(count), birth = new Float32Array(count), size = new Float32Array(count);
  const tmp = new THREE.Vector3(), dir = new THREE.Vector3(), cand = new THREE.Vector3();
  for (let pi = 0; pi < count; pi++) {
    const side = pi % 2, H = halves[side], vi = Math.floor(rnd(pi * 3.1) * (H.length / 3)) * 3;
    const pts = [new THREE.Vector3(H[vi], H[vi + 1], H[vi + 2])];
    // nearest vessel vertex
    let best = -1, bd = 1e9;
    for (const r of [25, 50, 90]) { for (const j of near(pts[0].x, pts[0].y, pts[0].z, r)) { const d = tmp.set(vv[j], vv[j + 1], vv[j + 2]).distanceToSquared(pts[0]); if (d < bd) { bd = d; best = j; } } if (best >= 0) break; }
    if (best >= 0 && vv.length) {
      const cur = new THREE.Vector3(vv[best], vv[best + 1], vv[best + 2]);
      pts.push(pts[0].clone().lerp(cur, 0.5).add(new THREE.Vector3(0, -6, 4)), cur.clone());
      // mostly up or down the trunk, a bit outward
      dir.set((side ? 1 : -1) * 0.3 * rnd(pi * 7.7), 0, rnd(pi * 5.3) < 0.5 ? 1 : -1).normalize();
      for (let s = 0; s < STEPS; s++) {
        let bj = -1, bs = -1e9;
        for (const j of near(cur.x, cur.y, cur.z, 26)) {
          cand.set(vv[j] - cur.x, vv[j + 1] - cur.y, vv[j + 2] - cur.z); const d = cand.length(); if (d < 9 || d > 26) continue;
          const sc = cand.divideScalar(d).dot(dir) + rnd(pi * 31 + s * 7 + j * 0.001) * 0.35; if (sc > bs) { bs = sc; bj = j; }
        }
        if (bj < 0) break;
        const nx = new THREE.Vector3(vv[bj], vv[bj + 1], vv[bj + 2]);
        dir.lerp(nx.clone().sub(cur).normalize(), 0.45).normalize(); cur.copy(nx); pts.push(cur.clone());
      }
    } else pts.push(pts[0].clone().add(new THREE.Vector3(0, 0, 60)));
    if (pts.length < 2) pts.push(pts[0].clone().add(new THREE.Vector3(0, -5, 5)));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    for (let s = 0; s < SAMP; s++) { curve.getPoint(s / (SAMP - 1), tmp); tmp.toArray(paths, (pi * SAMP + s) * 3); }
    speed[pi] = 0.55 + rnd(pi * 1.7) * 0.6; birth[pi] = rnd(pi * 9.1) * life; size[pi] = 0.6 + rnd(pi * 2.9) * 0.8;
  }

  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), psz = new Float32Array(count), alp = new Float32Array(count);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('size', new THREE.BufferAttribute(psz, 1)); geo.setAttribute('alpha', new THREE.BufferAttribute(alp, 1));
  const pMat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: sprite() }, uScale: { value: 1 } },
    vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; uniform float uScale; varying vec3 vC; varying float vA;
      void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv; gl_PointSize = min(size * uScale / -mv.z, uScale * 2.6); }`,
    fragmentShader: `uniform sampler2D uMap; varying vec3 vC; varying float vA; void main(){ float a = texture2D(uMap, gl_PointCoord).r; float core = smoothstep(0.55, 0.95, a); gl_FragColor = vec4(vC*(1.0+0.9*core), a*vA); }`,
    transparent: true, depthWrite: false, depthTest: false, // seen through the glass body like the gland highlight
  });
  const points = new THREE.Points(geo, pMat); points.frustumCulled = false; points.renderOrder = 7; group.add(points);
  const cA = new THREE.Color(hot), cB = new THREE.Color(color), cc = new THREE.Color();

  const centers = cLocal.map((c) => c.clone());
  const api = {
    group, glands, points, mat: gMat, lights, halos,
    /** world-space centres of [right, left] gland (call after the scene's matrices are up to date) */
    get centers() { frame.updateWorldMatrix(true, false); return centers.map((c) => c.clone().applyMatrix4(frame.matrixWorld)); },
    /** recolour glow + particles on the fly (e.g. alcohol amber → acetaldehyde purple); call before update() */
    setColor(c, h = null) {
      color = c; if (h) hot = h; cA.set(hot); cB.set(color); rim.uniforms.uCol.value.set(color);
      halos.forEach((s) => s.material.color.set(color)); lights.forEach((l) => l.color.set(color)); return api;
    },
    /** lt: seconds since the release began · k: 0..1 strength (glow + how many particles are out) */
    update(lt, k) {
      k = Math.max(0, Math.min(1, k)); const flick = 0.85 + 0.15 * Math.sin(lt * 9.0) * Math.sin(lt * 3.7);
      gMat.emissiveIntensity = 0.12 + 2.0 * k * flick; gMat.emissive.set(color).lerp(cA, 0.35 * k);
      rim.uniforms.uK.value = 1.1 * k * flick;
      halos.forEach((h, i) => { h.material.opacity = 0.32 * k * flick; h.scale.setScalar((45 + 25 * k + 5 * Math.sin(lt * 5 + i)) * haloScale); });
      lights.forEach((l) => (l.intensity = 0.06 * k * flick));
      // viewport-height-dependent point scale (world size ≈ size * 4 mm)
      pMat.uniforms.uScale.value = RH * RES * 0.0055;
      for (let i = 0; i < count; i++) {
        const age = lt - birth[i];
        if (age < 0 || k <= 0.001) { psz[i] = 0; continue; }
        const L = life * (1.4 - speed[i] * 0.5), a = age % L, u = Math.min(1, (a / L) * speed[i] * 1.25);
        // ease out of the gland, then cruise
        const e = u < 0.12 ? (u / 0.12) * (u / 0.12) * 0.12 : u;
        const f = e * (SAMP - 1), s0 = Math.floor(f), s1 = Math.min(SAMP - 1, s0 + 1), w = f - s0, b0 = (i * SAMP + s0) * 3, b1 = (i * SAMP + s1) * 3;
        pos[i * 3] = paths[b0] + (paths[b1] - paths[b0]) * w; pos[i * 3 + 1] = paths[b0 + 1] + (paths[b1 + 1] - paths[b0 + 1]) * w; pos[i * 3 + 2] = paths[b0 + 2] + (paths[b1 + 2] - paths[b0 + 2]) * w;
        const fadeIn = Math.min(1, a / 0.25), fadeOut = 1 - Math.max(0, (u - 0.75) / 0.25), al = fadeIn * fadeOut * k;
        cc.copy(cA).lerp(cB, Math.min(1, u * 1.6)); col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b; alp[i] = al;
        psz[i] = size[i] * (1.15 - 0.4 * u);
      }
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = geo.attributes.size.needsUpdate = geo.attributes.alpha.needsUpdate = true;
      group.visible = true;
    },
  };
  api.update(0, 0);
  return api;
}

/**
 * Taubin (shrink-free Laplacian) smoothing of every mesh in a BodyParts3D part group — removes the CT-slice
 * "stair-step" ridges that show in close-ups. Works on a private copy of the geometry (the shared one is untouched).
 */
export function smoothPart(group, iters = 8, lambda = 0.5, mu = -0.53) {
  group.traverse((o) => {
    if (!o.isMesh || !o.geometry.index) return;
    const g = o.geometry.clone(), p = g.attributes.position, n = p.count, idx = g.index.array;
    const nb = Array.from({ length: n }, () => new Set());
    for (let i = 0; i < idx.length; i += 3) { const a = idx[i], b = idx[i + 1], c = idx[i + 2]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
    const adj = nb.map((s) => Int32Array.from(s)), P = p.array, D = new Float32Array(n * 3);
    const step = (f) => {
      for (let v = 0; v < n; v++) {
        const A = adj[v]; if (!A.length) { D[v * 3] = D[v * 3 + 1] = D[v * 3 + 2] = 0; continue; }
        let x = 0, y = 0, z = 0; for (const j of A) { x += P[j * 3]; y += P[j * 3 + 1]; z += P[j * 3 + 2]; }
        const k = 1 / A.length; D[v * 3] = x * k - P[v * 3]; D[v * 3 + 1] = y * k - P[v * 3 + 1]; D[v * 3 + 2] = z * k - P[v * 3 + 2];
      }
      for (let i = 0; i < n * 3; i++) P[i] += f * D[i];
    };
    for (let it = 0; it < iters; it++) { step(lambda); step(mu); }
    p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere(); o.geometry = g;
  });
}

/**
 * Realistic heartbeat at any rate: a small atrial kick then the big ventricular squeeze ("lub-dub"),
 * systole keeps ~the same length when the rate goes up (diastole shortens) — like a real heart.
 * Squeezes the heart around its centre (slight twist + vertical shortening), flashes the emissive with each thump,
 * and pushes a pulse into the arteries' emissive. Returns the beat envelope 0..1 (sync SFX / camera nudges to it).
 * opts: { amp = 1, flash = 1, arteries = true, smooth = 8 (Taubin passes, once), fibre = 0.12 (heart normal-map strength, null = leave) }
 */
export function fastHeart(BODY, t, bpm = 70, opts = {}) {
  const { amp = 1, flash = 1, arteries = true, smooth = 8, fibre = 0.12 } = opts;
  const h = BODY.parts.heart; if (!h) return 0;
  if (smooth && !h.userData.smoothed) { smoothPart(h, smooth); h.userData.smoothed = true; }
  // the box-projected 'fibre' normal map draws horizontal stripes on the heart in close-ups: keep it faint
  if (fibre != null && BODY.mats.heart) BODY.mats.heart.normalScale.setScalar(fibre);
  if (!h.userData.c) { h.parent.updateWorldMatrix(true, true); const b = new THREE.Box3().setFromObject(h); h.userData.c = h.parent.worldToLocal(b.getCenter(new THREE.Vector3())); }
  const P = 60 / bpm, tb = ((t % P) + P) % P;
  const g = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
  // atrial kick at 0, ventricular systole peak at 0.16 s (held ~0.12 s), relaxation tail
  const atr = g(tb, 0.0, 0.045) + g(tb, P, 0.045);
  const ven = tb < 0.16 ? g(tb, 0.16, 0.07) : Math.exp(-Math.pow((tb - 0.16) / 0.16, 2));
  const env = Math.min(1, 0.35 * atr + ven);
  // squeeze: shrink overall, shorten base→apex (BP z), slight wring
  const s = 1 - 0.055 * amp * ven + 0.018 * amp * atr, sz = 1 - 0.035 * amp * ven, c = h.userData.c;
  h.scale.set(s, s, s * sz);
  h.rotation.z = 0.035 * amp * ven;
  h.updateMatrix();
  // keep the centre still: position = c - R·S·c
  const off = c.clone().multiply(h.scale).applyEuler(h.rotation); h.position.copy(c).sub(off);
  if (BODY.mats.heart) BODY.mats.heart.emissiveIntensity = 0.3 + 0.5 * flash * env;
  if (arteries && BODY.mats.arteries) BODY.mats.arteries.emissiveIntensity = 0.35 + 0.35 * flash * Math.max(0, ven - 0.2);
  return env;
}
