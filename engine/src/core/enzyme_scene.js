// Enzyme "factory" macro (painkiller video, 2026-11-10): a lumpy COX enzyme in inflamed tissue fog pumps red
// prostaglandin molecules out of its active-site pocket; a blue ibuprofen molecule flies in and plugs the pocket, and
// production stops (molecules already made drift away, no new ones appear).
//   const EZ = enzymeScene(E, A);  EZ.update(t, { make, block, blockAt, drug })
//     make 0..1      production rate / visibility of the red molecules (0 = none yet)
//     block 0..1     progress of the blue ibuprofen flying into the pocket (1 = lodged, pocket glows blue)
//     blockAt        film time when the pocket got plugged: molecules "born" after it never appear (pure function of t)
//     drug 0..1      a few more blue ibuprofen molecules drifting in the fog
//   EZ.cam.wide / EZ.cam.close = [from, to]; render with camera(EZ.cam.fov) and EZ.look
//   Recolour for other stories: EZ.setColors({ product, blocker }) (e.g. any enzyme + inhibitor).
import * as THREE from 'three';
import { organMat } from './anatomy_body.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const back = (x) => { x = clamp(x); const c = 1.5; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const n3 = (v) => Math.sin(v.x * 3.1 + Math.sin(v.y * 2.3) * 1.4) * 0.5 + Math.sin(v.y * 4.2 + v.z * 1.9) * 0.3 + Math.sin(v.z * 5.3 - v.x * 2.7) * 0.2;

function softTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ball-and-stick molecules from 2D layouts (bond length 1)
const SPH = new THREE.SphereGeometry(1, 24, 16), CYL = new THREE.CylinderGeometry(1, 1, 1, 12, 1);
function molMats(pal) { const m = {}; for (const [k, c] of Object.entries(pal)) m[k] = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, emissive: c, emissiveIntensity: 0.25, transparent: true }); return m; }
function molecule(L, mats, s) {
  const g = new THREE.Group(); let cx = 0, cy = 0; L.atoms.forEach((p) => { cx += p[0]; cy += p[1]; }); cx /= L.atoms.length; cy /= L.atoms.length;
  const P = L.atoms.map((p, i) => V3((p[0] - cx) * s, (p[1] - cy) * s, (rnd(i * 3.3) - 0.5) * s * 0.3));
  P.forEach((p, i) => { const a = new THREE.Mesh(SPH, mats[L.el[i]]); a.position.copy(p); a.scale.setScalar((L.el[i] === 'O' ? 0.36 : 0.3) * s); g.add(a); });
  for (const [a, b] of L.bonds) { const d = P[b].clone().sub(P[a]); const c = new THREE.Mesh(CYL, mats.bond);
    c.quaternion.setFromUnitVectors(V3(0, 1, 0), d.clone().normalize()); c.position.copy(P[a]).add(P[b]).multiplyScalar(0.5); c.scale.set(s * 0.09, d.length(), s * 0.09); g.add(c); }
  g.userData.mats = mats; return g;
}
// prostaglandin-like: a 5-ring with two long zigzag chains (the "hairpin")
function prostaglandin() {
  const atoms = [], el = [], bonds = []; const add = (x, y, e = 'C', from = -1) => { atoms.push([x, y]); el.push(e); if (from >= 0) bonds.push([from, atoms.length - 1]); return atoms.length - 1; };
  const ring = []; for (let k = 0; k < 5; k++) { const a = (90 + 72 * k) * Math.PI / 180; ring.push(add(Math.cos(a) * 0.85, Math.sin(a) * 0.85)); }
  for (let k = 0; k < 5; k++) bonds.push([ring[k], ring[(k + 1) % 5]]);
  add(0, 1.85, 'O', ring[0]); add(-1.75, -1.05, 'O', ring[2]);
  let p = ring[1]; for (let k = 0; k < 6; k++) p = add(-0.8 - k * 0.87, 0.6 + (k % 2) * 0.5, 'C', p); add(-6.0, 1.6, 'O', p); add(-6.2, 0.1, 'O', p);
  p = ring[4]; for (let k = 0; k < 7; k++) p = add(0.8 + k * 0.87, 0.6 + (k % 2) * 0.5, 'C', p); add(6.9, 1.8, 'O', p);
  return { atoms, el, bonds };
}
// ibuprofen-like: benzene ring, isobutyl on one side, propionic acid on the other
function ibuprofen() {
  const atoms = [], el = [], bonds = []; const add = (x, y, e = 'C', from = -1) => { atoms.push([x, y]); el.push(e); if (from >= 0) bonds.push([from, atoms.length - 1]); return atoms.length - 1; };
  const ring = []; for (let k = 0; k < 6; k++) { const a = (60 * k) * Math.PI / 180; ring.push(add(Math.cos(a), Math.sin(a))); }
  for (let k = 0; k < 6; k++) bonds.push([ring[k], ring[(k + 1) % 6]]);
  let p = add(2.0, 0, 'C', ring[0]); p = add(2.5, 0.87, 'C', p); add(3.5, 0.87, 'C', p); add(2.0, 1.74, 'C', p);
  p = add(-2.0, 0, 'C', ring[3]); add(-2.5, -0.87, 'C', p); p = add(-2.5, 0.87, 'C', p); add(-2.0, 1.74, 'O', p); add(-3.5, 0.87, 'O', p);
  return { atoms, el, bonds };
}

export function enzymeScene(E, A = {}) {
  const scene = new THREE.Scene(); const BG = new THREE.Color('#2B0C1C');
  scene.background = BG.clone(); scene.fog = new THREE.FogExp2('#3A1022', 0.11);
  if (A.env && A.env.studio) { scene.environment = A.env.studio; scene.environmentIntensity = 0.2; }
  scene.add(new THREE.HemisphereLight('#F0B0C8', '#2A0A1A', 1.0));
  const key = new THREE.DirectionalLight('#FFE6EE', 2.2); key.position.set(2, 4, 3); scene.add(key);
  const rim = new THREE.DirectionalLight('#8FC8FF', 1.3); rim.position.set(-3, 1, -3); scene.add(rim);
  const pocketL = new THREE.PointLight('#FF3A2A', 3, 3, 1.6); scene.add(pocketL);

  // ── the enzyme: a lumpy protein blob with a pocket on its front-upper-right ──
  const PK = V3(0.42, 0.4, 0.81).normalize();                       // pocket direction
  const geo = new THREE.SphereGeometry(1, 160, 120); const p = geo.attributes.position, v = V3(0, 0, 0);
  for (let i = 0; i < p.count; i++) { v.set(p.getX(i), p.getY(i), p.getZ(i)); const d = v.dot(PK);
    const pocket = Math.exp(-Math.pow((1 - d) / 0.07, 2)) * 0.38;        // a deep dimple = the active site
    const k = 1 + 0.09 * n3(v.clone().multiplyScalar(1.6)) + 0.04 * n3(v.clone().multiplyScalar(4.1)) - pocket; p.setXYZ(i, v.x * k, v.y * k * 0.92, v.z * k); }
  geo.computeVertexNormals();
  const em = organMat('brain', { color: '#C99BD8', sheenColor: '#FFE0FF', emissive: '#2A0C30', ei: 0.3, n: 'porous', ns: 0.5, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 });
  em.side = THREE.FrontSide;
  const enzyme = new THREE.Mesh(geo, em); scene.add(enzyme);
  const POCKET = PK.clone().multiplyScalar(0.7);                     // bottom of the pocket (world)
  const MOUTH = PK.clone().multiplyScalar(1.02);
  pocketL.position.copy(PK.clone().multiplyScalar(1.4));
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: '#FF3A2A', transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.position.copy(PK.clone().multiplyScalar(0.92)); glow.scale.setScalar(0.75); scene.add(glow);

  // tissue around: soft cell blobs in the fog + drifting dust
  const cellM = organMat('brain', { color: '#B0587A', emissive: '#300818', ei: 0.3, n: 'wet', ns: 0.4 }); cellM.side = THREE.FrontSide;
  for (let i = 0; i < 9; i++) { const c = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), cellM); const a = rnd(i) * 6.28;
    c.position.set(Math.cos(a) * (3 + rnd(i + 5) * 2), (rnd(i + 9) - 0.5) * 4, -3 - rnd(i + 3) * 4); c.scale.set(1.2 + rnd(i + 1), 0.9 + rnd(i + 2), 1.1); scene.add(c); }
  const ND = 300, dp = new Float32Array(ND * 3), dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  scene.add(new THREE.Points(dgeo, new THREE.PointsMaterial({ map: softTex(), color: '#FFC0D8', size: 0.04, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending })));

  // ── molecules ──
  let PG_PAL = { C: '#FF3B2F', O: '#FFB08A', bond: '#FFD6C8' }, IB_PAL = { C: '#1F8FFF', O: '#BFE6FF', bond: '#DDF1FF' };
  const pgL = prostaglandin(), ibL = ibuprofen();
  const NP = 16, PER = 2.6, prods = Array.from({ length: NP }, () => { const g = molecule(pgL, molMats(PG_PAL), 0.07); scene.add(g); return g; });
  const plug = molecule(ibL, molMats(IB_PAL), 0.085); scene.add(plug);
  const NDR = 7, drugs = Array.from({ length: NDR }, () => { const g = molecule(ibL, molMats(IB_PAL), 0.075); scene.add(g); return g; });
  const setOp = (g, o) => { g.visible = o > 0.01; for (const m of Object.values(g.userData.mats)) m.opacity = o; };
  const RED = new THREE.Color('#FF3A2A'), BLUE = new THREE.Color('#2E8BFF');
  const side = V3(0, 1, 0).cross(PK).normalize(), up = PK.clone().cross(side).normalize();
  const PLUG0 = V3(3.2, 1.6, 2.2);

  return {
    scene,
    cam: { fov: 34, wide: [V3(1.3, 0.9, 6.4), V3(0.45, 0.55, 0)], close: [MOUTH.clone().add(V3(0.5, 0.3, 1.5)), MOUTH.clone().add(V3(0.15, 0.1, 0))] },
    look: { aperture: 0.0008, maxblur: 0.007, bloom: 0.3, bloomThreshold: 0.82, exposure: 0.92, vignette: 0.42, ao: 0 },
    setColors({ product, blocker } = {}) {
      if (product) for (const g of prods) for (const [k, m] of Object.entries(g.userData.mats)) if (product[k]) { m.color.set(product[k]); m.emissive.set(product[k]); }
      if (blocker) for (const g of [plug, ...drugs]) for (const [k, m] of Object.entries(g.userData.mats)) if (blocker[k]) { m.color.set(blocker[k]); m.emissive.set(blocker[k]); }
    },
    update(t, { make = 0, block = 0, blockAt = 1e9, drug = 0 } = {}) {
      // products: molecule i is born every PER s (staggered); it rises out of the pocket, then drifts away up-left
      prods.forEach((g, i) => {
        const ph = (i / NP) * PER, age = ((t - ph) % PER + PER) % PER, born = t - age;
        const life = age / PER, alive = born < blockAt - 0.05;
        const out = MOUTH.clone().addScaledVector(PK, 0.15 + life * 2.4)
          .addScaledVector(side, (rnd(i) - 0.5) * 1.6 * life + Math.sin(t * 1.3 + i) * 0.06)
          .addScaledVector(up, (rnd(i + 7) - 0.3) * 1.4 * life + Math.cos(t * 1.1 + i) * 0.06);
        g.position.copy(POCKET.clone().lerp(out, ss(age / 0.5)));
        g.rotation.set(t * 0.8 + i, t * 0.6 + i * 2, t * 0.4);
        setOp(g, alive ? make * ss(age / 0.35) * (1 - ss((life - 0.75) / 0.25)) : 0);
      });
      // the blocker flies in and lodges in the pocket
      const k = back(block); const mid = PLUG0.clone().lerp(MOUTH, 0.5).add(V3(0, 0.6, 0.4));
      const u = 1 - clamp(block); const pos = PLUG0.clone().multiplyScalar(u * u).addScaledVector(mid, 2 * u * clamp(block)).addScaledVector(MOUTH.clone().lerp(POCKET, 0.55), clamp(block) ** 2);
      plug.position.copy(block >= 1 ? MOUTH.clone().lerp(POCKET, 0.55 + 0.03 * Math.sin(t * 3)) : pos);
      plug.quaternion.setFromUnitVectors(V3(0, 0, 1), PK); plug.rotateZ((1 - k) * 4 + t * 0.3 * (1 - k));
      setOp(plug, ss(block * 4));
      drugs.forEach((g, i) => { const a = rnd(i + 40) * 6.28; g.position.set(1.2 + Math.cos(a) * 1.6 + Math.sin(t * 0.5 + i) * 0.2, (rnd(i + 41) - 0.3) * 2.4 + Math.sin(t * 0.7 + i) * 0.15, 0.8 + Math.sin(a) * 1.2);
        g.rotation.set(t * 0.5 + i, t * 0.7 + i, 0); setOp(g, ss(drug * 3 - i * 0.25)); });
      // pocket glow: red while making, blue once plugged
      const b = ss((block - 0.85) / 0.15);
      glow.material.color.copy(RED).lerp(BLUE, b); glow.material.opacity = (0.25 + 0.45 * make * (0.85 + 0.15 * Math.sin(t * 5))) * (1 - b) + 0.5 * b;
      pocketL.color.copy(RED).lerp(BLUE, b); pocketL.intensity = 1 + 2.5 * Math.max(make * (1 - b), b);
      scene.fog.color.set('#3A1022').lerp(new THREE.Color('#1E1430'), b * 0.6); scene.background.copy(scene.fog.color);
      for (let i = 0; i < ND; i++) { dp[i * 3] = (rnd(i) - 0.5) * 7 + Math.sin(t * 0.3 + i) * 0.2; dp[i * 3 + 1] = (rnd(i + 500) - 0.5) * 5 + ((t * 0.05 + rnd(i + 9)) % 0.5); dp[i * 3 + 2] = 2 - rnd(i + 900) * 7; }
      dgeo.attributes.position.needsUpdate = true;
      enzyme.rotation.y = Math.sin(t * 0.3) * 0.03;
    },
  };
}
