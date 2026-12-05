// Realistic anatomy materials + the full-body BodyParts3D set aligned to the MPFB hero (heroMan).
// BodyParts3D (c) The Database Center for Life Science, CC BY-SA 2.1 JP — credit it in the video description.
//   const BODY = bodyAnatomy(A, { fit }); scene.add(BODY.group)
//   BODY.show(['heart','lungs',...]) · BODY.parts.heart (Group) · BODY.mats.artery … · BODY.setPulse(k) heart beat · BODY.setFlow(t) vessel shimmer
//   organMat(kind) → a realistic MeshPhysicalMaterial (wet, sheen, procedural micro-normal): 'artery' 'vein' 'nerve' 'heart'
//   'lung' 'liver' 'stomach' 'gut' 'kidney' 'bone' 'brain' 'cord' 'pancreas' 'spleen' 'bladder' 'diaphragm'
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// ── procedural textures (generated once) ──
const texCache = {};
function canvasTex(key, w, h, draw, colorSpace = THREE.NoColorSpace, rep = [1, 1]) {
  if (texCache[key]) return texCache[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.colorSpace = colorSpace; t.anisotropy = 8;
  return (texCache[key] = t);
}
function rnd(i) { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
/** height field → normal map (tangent space) */
function normalFrom(heightFn, w, h, strength = 2.5) {
  const H = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) H[y * w + x] = heightFn(x, y);
  return (g) => {
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const hl = H[y * w + ((x - 1 + w) % w)], hr = H[y * w + ((x + 1) % w)], hu = H[((y - 1 + h) % h) * w + x], hd = H[((y + 1) % h) * w + x];
      let nx = (hl - hr) * strength, ny = (hu - hd) * strength, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const i = (y * w + x) * 4; img.data[i] = (nx * 0.5 + 0.5) * 255; img.data[i + 1] = (ny * 0.5 + 0.5) * 255; img.data[i + 2] = (nz * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  };
}
// smooth value noise
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const r = (a, b) => rnd(((a % s) + s) % s * 57 + (((b % s) + s) % s) * 131 + s);
  return (r(xi, yi) * (1 - u) + r(xi + 1, yi) * u) * (1 - v) + (r(xi, yi + 1) * (1 - u) + r(xi + 1, yi + 1) * u) * v;
}
const fbm = (x, y, s) => vnoise(x, y, s) * 0.55 + vnoise(x * 2, y * 2, s * 2) * 0.28 + vnoise(x * 4, y * 4, s * 4) * 0.17;
const N = {
  wet: () => canvasTex('n_wet', 256, 256, normalFrom((x, y) => fbm(x / 16, y / 16, 16), 256, 256, 3)),
  fibre: () => canvasTex('n_fibre', 256, 256, normalFrom((x, y) => 0.5 + 0.5 * Math.sin(y * 0.9 + fbm(x / 32, y / 8, 8) * 4) * 0.6 + fbm(x / 8, y / 32, 32) * 0.4, 256, 256, 2.2)),
  porous: () => canvasTex('n_por', 256, 256, normalFrom((x, y) => { let v = fbm(x / 10, y / 10, 26); return Math.pow(v, 2.2); }, 256, 256, 4)),
  lobule: () => canvasTex('n_lob', 256, 256, normalFrom((x, y) => { const v = fbm(x / 20, y / 20, 13); return Math.abs(Math.sin(v * 9)); }, 256, 256, 2)),
};

const DEF = {
  artery:   { color: '#B5121F', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.35, sheenColor: '#ff8a8a', emissive: '#4a0006', ei: 0.35, n: 'wet', ns: 0.35 },
  vein:     { color: '#3B3F9A', roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.15, sheen: 0.35, sheenColor: '#9aa0ff', emissive: '#0b0d3a', ei: 0.35, n: 'wet', ns: 0.35 },
  nerve:    { color: '#F1E2B0', roughness: 0.5, clearcoat: 0.3, sheen: 0.8, sheenColor: '#ffffff', emissive: '#5a4510', ei: 0.15, n: 'fibre', ns: 0.6 },
  cord:     { color: '#F3E7C2', roughness: 0.5, clearcoat: 0.3, sheen: 0.8, sheenColor: '#ffffff', emissive: '#4a3a10', ei: 0.12, n: 'fibre', ns: 0.5 },
  heart:    { color: '#A3202B', roughness: 0.35, clearcoat: 0.9, clearcoatRoughness: 0.2, sheen: 0.4, sheenColor: '#ff9090', emissive: '#3a0508', ei: 0.3, n: 'fibre', ns: 0.45 },
  lung:     { color: '#E9939C', roughness: 0.55, clearcoat: 0.4, sheen: 0.7, sheenColor: '#ffd0d8', emissive: '#4a1018', ei: 0.18, n: 'porous', ns: 0.5, opacity: 0.88 },
  liver:    { color: '#7A2A22', roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.15, sheen: 0.3, sheenColor: '#d07060', emissive: '#200604', ei: 0.25, n: 'lobule', ns: 0.35 },
  stomach:  { color: '#E58A8E', roughness: 0.38, clearcoat: 0.9, sheen: 0.5, sheenColor: '#ffc0c8', emissive: '#40121a', ei: 0.2, n: 'wet', ns: 0.4 },
  gut:      { color: '#E6A0A0', roughness: 0.4, clearcoat: 0.9, sheen: 0.5, sheenColor: '#ffd0d0', emissive: '#40141a', ei: 0.2, n: 'wet', ns: 0.4 },
  kidney:   { color: '#8E2C2C', roughness: 0.32, clearcoat: 1, sheen: 0.3, emissive: '#2a0606', ei: 0.25, n: 'wet', ns: 0.3 },
  pancreas: { color: '#E8B38E', roughness: 0.5, clearcoat: 0.6, sheen: 0.4, emissive: '#3a2010', ei: 0.15, n: 'lobule', ns: 0.6 },
  spleen:   { color: '#6E2440', roughness: 0.35, clearcoat: 0.9, sheen: 0.3, emissive: '#200610', ei: 0.25, n: 'wet', ns: 0.3 },
  bladder:  { color: '#E9C0A8', roughness: 0.4, clearcoat: 0.8, sheen: 0.4, emissive: '#3a2418', ei: 0.15, n: 'wet', ns: 0.3 },
  diaphragm:{ color: '#B8484C', roughness: 0.45, clearcoat: 0.6, sheen: 0.5, emissive: '#30080c', ei: 0.2, n: 'fibre', ns: 0.6, opacity: 0.75 },
  bone:     { color: '#DCCFB2', roughness: 0.6, clearcoat: 0.25, sheen: 0.2, emissive: '#2a2418', ei: 0.06, n: 'porous', ns: 0.3, opacity: 0.72 },
  brain:    { color: '#EDA2B0', roughness: 0.4, clearcoat: 0.7, sheen: 0.6, sheenColor: '#ffd6e0', emissive: '#4a1824', ei: 0.18, n: 'wet', ns: 0.3 },
};
/** a realistic organ material (each call = new instance so it can be animated independently) */
export function organMat(kind, over = {}) {
  const d = { ...DEF[kind] || DEF.stomach, ...over };
  const m = new THREE.MeshPhysicalMaterial({ color: d.color, roughness: d.roughness, clearcoat: d.clearcoat ?? 0.5, clearcoatRoughness: d.clearcoatRoughness ?? 0.25,
    sheen: d.sheen ?? 0.3, sheenRoughness: 0.5, sheenColor: new THREE.Color(d.sheenColor || '#ffffff'), emissive: d.emissive, emissiveIntensity: d.ei ?? 0.2,
    normalMap: N[d.n || 'wet'](), normalScale: new THREE.Vector2(d.ns ?? 0.4, d.ns ?? 0.4), side: THREE.DoubleSide });
  if (d.opacity != null && d.opacity < 1) { m.transparent = true; m.opacity = d.opacity; m.depthWrite = false; }
  m.userData.kind = kind; return m;
}

function smoothGeo(geo) { if (geo.userData.merged) return geo.userData.merged; const g = geo.clone(); g.deleteAttribute('normal'); if (g.attributes.uv) g.deleteAttribute('uv'); const m = mergeVertices(g, 1e-3); m.computeVertexNormals(); geo.userData.merged = m; return m; }
/** BodyParts3D OBJ → mesh with triplanar-ish UVs (box projection) so the normal maps have something to follow */
function prep(obj, mat, uvScale = 0.06) {
  const g = new THREE.Group();
  obj.traverse((o) => {
    if (!o.isMesh) return;
    const geo = smoothGeo(o.geometry);
    const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      let u, v; if (ax >= ay && ax >= az) { u = p.getY(i); v = p.getZ(i); } else if (ay >= az) { u = p.getX(i); v = p.getZ(i); } else { u = p.getX(i); v = p.getY(i); }
      uv[i * 2] = u * uvScale; uv[i * 2 + 1] = v * uvScale;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const m = new THREE.Mesh(geo, mat); m.castShadow = false; m.receiveShadow = false; g.add(m);
  });
  return g;
}

// which OBJ key → which material kind
export const BODY_PARTS = {
  heart: ['heartwall', 'heart'], lungs: ['lungR', 'lungL', 'lung'], liver: ['liver'], stomach: ['stomach'], gut: ['smallint', 'largeint'],
  kidneys: ['kidneyR', 'kidneyL'], esophagus: ['esophagus'], trachea: ['trachea'], diaphragm: ['diaphragm'],
  bones: ['ribcage', 'spine', 'pelvis', 'skull', 'mandible'], cord: ['spinalcord'], arteries: ['arteries_all'], veins: ['veins_all'],
  pancreas: ['pancreas'], spleen: ['spleen'], bladder: ['bladder'], brain: ['brain'], nerves: ['nervous', 'nerves'],
};
const KIND = { heart: 'heart', lungs: 'lung', liver: 'liver', stomach: 'stomach', gut: 'gut', kidneys: 'kidney', esophagus: 'stomach', trachea: 'bone',
  diaphragm: 'diaphragm', bones: 'bone', cord: 'cord', arteries: 'artery', veins: 'vein', pancreas: 'pancreas', spleen: 'spleen', bladder: 'bladder', brain: 'brain', nerves: 'nerve' };

/**
 * The whole-body anatomy aligned to heroMan (feet at y = 0, faces +z).
 * fit = { s, y, x, z }: BodyParts3D mm → world m:  world = (x_bp, z_bp, -y_bp) * 0.001 * s + (x, y, z)
 * Only parts whose OBJ is in A.obj are built. Returns { group, parts, mats, show(list|'all'), setPulse(k), setFlow(t) }
 */
export function bodyAnatomy(A, fit = { s: 1.06, x: 0.005, y: 0.074, z: 0 }) {
  const group = new THREE.Group(), parts = {}, mats = {};
  const g = new THREE.Group(); g.rotation.x = -Math.PI / 2; g.scale.setScalar(0.001 * fit.s); g.position.set(fit.x, fit.y, fit.z); group.add(g);
  for (const [name, keys] of Object.entries(BODY_PARTS)) {
    const objs = keys.filter((k) => A.obj[k]); if (!objs.length) continue;
    const mat = mats[name] = organMat(KIND[name]); const pg = new THREE.Group(); pg.name = name;
    for (const k of objs) pg.add(prep(A.obj[k].clone(), mat));
    g.add(pg); parts[name] = pg;
  }
  const heartBase = parts.heart ? parts.heart.scale.clone() : null;
  return {
    group, parts, mats,
    show(list = 'all') { for (const [n, p] of Object.entries(parts)) p.visible = list === 'all' || list.includes(n); return this; },
    /** heart beat 0..1 (scales the heart around its own centre) */
    setPulse(k) {
      if (!parts.heart) return; const h = parts.heart;
      if (!h.userData.c) { const b = new THREE.Box3().setFromObject(h); const c = b.getCenter(new THREE.Vector3()); h.userData.c = h.parent.worldToLocal(c.clone()); }
      const s = 1 + 0.06 * k, c = h.userData.c; h.scale.setScalar(s); h.position.copy(c).multiplyScalar(1 - s);
      mats.heart.emissiveIntensity = 0.3 + 0.5 * k;
    },
    /** subtle living shimmer on vessels (moves the normal map) */
    setFlow(t) { for (const k of ['arteries', 'veins']) if (mats[k]) mats[k].normalMap.offset.set(0, -t * 0.4); },
  };
}
