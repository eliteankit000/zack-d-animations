// Macro "inside the brain" synapse: a wet pink-violet neuron membrane (bottom), the presynaptic terminal (top), a glowing
// cleft between them, dendrite strands in the fog, and 8 cup-shaped adenosine receptors ("parking spots").
//   const SY = synapseScene(E, A); SY.update(t, { adenosine, caffeine, crash })
//   E.render(SY.scene, cam, { ...SY.look, focus: cam.position.distanceTo(to) })
//   adenosine 0..1  blue-teal adenosine molecules drift in and dock (docked receptors glow drowsy blue); also fills the cleft
//   caffeine  0..1  amber caffeine molecules slot into the receptors and block them; adenosine is knocked off / bounces on top
//   crash     0..1  caffeine leaves and a flood of adenosine docks everywhere at once
//   SY.cam.wide / SY.cam.close / SY.cam.top = [fromVec3, toVec3], SY.cam.fov = 38 (use camera(SY.cam.fov))
//   SY.receptors[i].socket = world position of receptor i's socket (for custom cameras)
import * as THREE from 'three';
import { organMat } from './anatomy_body.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const back = (x) => { x = clamp(x); const c = 1.4; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); }; // ease-out with overshoot
function rnd(i) { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function n2(x, z) { return Math.sin(x * 1.7 + Math.sin(z * 1.3) * 1.2) * 0.5 + Math.sin(z * 2.1 + x * 0.7) * 0.35 + Math.sin(x * 4.3 - z * 3.7) * 0.12; }

// soft round sprite texture (glows, dust)
let glowTex = null;
function softTex() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace; return glowTex;
}

// ── molecules: flat ball-and-stick layouts (bond length 1) ──
// purine = hexagon + pentagon sharing an edge
function purine() {
  const hex = [], pen = [];
  for (let k = 0; k < 6; k++) { const a = (30 + 60 * k) * Math.PI / 180; hex.push([Math.cos(a), Math.sin(a)]); }       // k0 = 30°, k1 = 90°, k2 = 150°, k3 = 210°, k4 = 270°, k5 = 330°
  const cx = 0.866 + 0.688; for (const d of [72, 0, -72]) { const a = d * Math.PI / 180; pen.push([cx + 0.851 * Math.cos(a), 0.851 * Math.sin(a)]); }
  const atoms = [...hex, ...pen]; // 0..5 hex, 6 = pen top (N7), 7 = C8, 8 = N9 (bottom)
  const bonds = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 6], [6, 7], [7, 8], [8, 5]];
  return { atoms, bonds };
}
const out = (p, cx, cy, d = 1) => { const l = Math.hypot(p[0] - cx, p[1] - cy); return [p[0] + (p[0] - cx) / l * d, p[1] + (p[1] - cy) / l * d]; };
// el: 'C' 'N' 'O' 'H' (H only drawn small)
function caffeineLayout() {
  const { atoms, bonds } = purine(), el = ['C', 'C', 'N', 'C', 'N', 'C', 'N', 'C', 'N'];
  const add = (p, e, from, dbl) => { atoms.push(p); el.push(e); bonds.push([from, atoms.length - 1, dbl ? 1 : 0]); return atoms.length - 1; };
  add(out(atoms[1], 0, 0), 'O', 1, true);          // C6=O
  add(out(atoms[2], 0, 0), 'C', 2);                // N1-CH3
  add(out(atoms[3], 0, 0), 'O', 3, true);          // C2=O
  add(out(atoms[4], 0, 0), 'C', 4);                // N3-CH3
  add(out(atoms[6], 1.554, 0), 'C', 6);            // N7-CH3
  return { atoms, bonds, el };
}
function adenosineLayout() {
  const { atoms, bonds } = purine(), el = ['C', 'C', 'N', 'C', 'N', 'C', 'N', 'C', 'N'];
  const add = (p, e, from) => { atoms.push(p); el.push(e); bonds.push([from, atoms.length - 1, 0]); return atoms.length - 1; };
  add(out(atoms[1], 0, 0), 'N', 1);                // C6-NH2
  // ribose ring hanging off N9
  const n9 = atoms[8], c1 = out(n9, 1.554, 0), dir = [(c1[0] - n9[0]), (c1[1] - n9[1])];
  const i1 = add(c1, 'C', 8);
  const rc = [c1[0] + dir[0] * 0.85, c1[1] + dir[1] * 0.85]; const base = Math.atan2(c1[1] - rc[1], c1[0] - rc[0]);
  const ring = [i1]; for (let k = 1; k < 5; k++) { const a = base + k * 72 * Math.PI / 180; atoms.push([rc[0] + 0.851 * Math.cos(a), rc[1] + 0.851 * Math.sin(a)]); el.push(k === 4 ? 'O' : 'C'); ring.push(atoms.length - 1); }
  for (let k = 0; k < 5; k++) bonds.push([ring[k], ring[(k + 1) % 5], 0]);
  add(out(atoms[ring[1]], rc[0], rc[1], 0.9), 'O', ring[1]);   // 2'-OH
  add(out(atoms[ring[2]], rc[0], rc[1], 0.9), 'O', ring[2]);   // 3'-OH
  const c5 = add(out(atoms[ring[3]], rc[0], rc[1], 0.95), 'C', ring[3]);
  add([atoms[c5][0] + 0.7, atoms[c5][1] - 0.7], 'O', c5);       // 5'-OH
  return { atoms, bonds, el };
}

const SPH = new THREE.SphereGeometry(1, 28, 18), CYL = new THREE.CylinderGeometry(1, 1, 1, 14, 1);
function moleculeMats(pal) {
  const m = {};
  for (const [k, c] of Object.entries(pal)) m[k] = new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.6, sheenColor: new THREE.Color('#ffffff'), emissive: c, emissiveIntensity: 0.22, transparent: true });
  return m;
}
/** a molecule group centred on its own centroid, scaled so bond length = s */
function buildMolecule(L, mats, s = 0.07) {
  const g = new THREE.Group(); let cx = 0, cy = 0; L.atoms.forEach((p) => { cx += p[0]; cy += p[1]; }); cx /= L.atoms.length; cy /= L.atoms.length;
  const P = L.atoms.map((p) => V3((p[0] - cx) * s, (p[1] - cy) * s, (rnd(p[0] * 9 + p[1] * 3) - 0.5) * s * 0.25));
  const R = { C: 0.3, N: 0.32, O: 0.34 };
  P.forEach((p, i) => { const a = new THREE.Mesh(SPH, mats[L.el[i]]); a.position.copy(p); a.scale.setScalar(R[L.el[i]] * s); g.add(a); });
  const up = V3(0, 1, 0);
  for (const [a, b, dbl] of L.bonds) {
    const pa = P[a], pb = P[b], d = pb.clone().sub(pa), len = d.length(), q = new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize());
    const side = V3(-d.y, d.x, 0).normalize().multiplyScalar(s * 0.09);
    for (const o of dbl ? [-1, 1] : [0]) {
      const c = new THREE.Mesh(CYL, mats.bond); c.quaternion.copy(q); c.position.copy(pa).add(pb).multiplyScalar(0.5).addScaledVector(side, o); c.scale.set(s * (dbl ? 0.065 : 0.09), len, s * (dbl ? 0.065 : 0.09)); g.add(c);
    }
  }
  g.userData.mats = mats; return g;
}

// receptor: a 5-lobed protein cup (lathe) with an open socket on top, stalk sunk into the membrane
function receptorGeo() {
  const pr = [[0.0, -0.16], [0.07, -0.16], [0.085, -0.04], [0.11, 0.03], [0.155, 0.1], [0.19, 0.17], [0.205, 0.215], [0.19, 0.25], [0.165, 0.258], [0.14, 0.235], [0.115, 0.19], [0.08, 0.15], [0.03, 0.135], [0.0, 0.133]];
  const g = new THREE.LatheGeometry(pr.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), 72);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
    const k = 1 + 0.1 * Math.cos(a * 5) * clamp((y + 0.05) / 0.2) + 0.03 * Math.sin(a * 13 + y * 40);
    p.setXYZ(i, x * k, y + 0.012 * Math.sin(a * 5 + 1), z * k);
  }
  g.computeVertexNormals(); return g;
}

export function synapseScene(E, A = {}) {
  const scene = new THREE.Scene(); const BG = new THREE.Color('#1B0A26');
  scene.background = BG.clone(); scene.fog = new THREE.FogExp2('#24102F', 0.15);
  if (A.env && A.env.studio) { scene.environment = A.env.studio; scene.environmentIntensity = 0.18; }

  // ── lights: warm pink top light from the terminal, cool violet fill, cyan rim ──
  scene.add(new THREE.HemisphereLight('#E9A7E0', '#2A0E3A', 1.0));
  const key = new THREE.DirectionalLight('#FFE0F0', 2.2); key.position.set(1.5, 4, 2.5); scene.add(key);
  const rim = new THREE.DirectionalLight('#7FD8FF', 1.6); rim.position.set(-2.5, 1.5, -3); scene.add(rim);
  const cleftL = new THREE.PointLight('#FF8FD0', 6, 6, 1.6); cleftL.position.set(0, 1.5, -1.2); scene.add(cleftL);
  const blueL = new THREE.PointLight('#4F7BFF', 0, 4, 1.5); blueL.position.set(0, 1.1, -0.4); scene.add(blueL);
  const ambL = new THREE.PointLight('#FF9A2E', 0, 4, 1.5); ambL.position.set(0, 1.1, -0.4); scene.add(ambL);

  // ── postsynaptic membrane (the neuron surface) ──
  const H = (x, z) => 0.05 * n2(x * 1.3, z * 1.3) - 0.02 * z;
  const mg = new THREE.PlaneGeometry(16, 16, 220, 220); mg.rotateX(-Math.PI / 2);
  { const p = mg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); p.setY(i, H(x, z) - Math.max(0, r - 3) * 0.12); } mg.computeVertexNormals(); }
  const mm = organMat('brain', { color: '#C77BB0', sheenColor: '#FFD2F0', emissive: '#3A0F36', ei: 0.3, n: 'porous', ns: 0.55, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.12 });
  mm.side = THREE.FrontSide; mm.normalMap = mm.normalMap.clone(); mm.normalMap.repeat.set(14, 14); mm.normalMap.needsUpdate = true;
  const membrane = new THREE.Mesh(mg, mm); scene.add(membrane);
  // small membrane proteins / bumps for scale
  const bumpGeo = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const bm = organMat('brain', { color: '#E4A6D2', emissive: '#40163A', ei: 0.25, n: 'wet', ns: 0.3 }); bm.side = THREE.FrontSide;
  const NBMP = 70, bumps = new THREE.InstancedMesh(bumpGeo, bm, NBMP); scene.add(bumps);

  // ── presynaptic terminal (big soft bulb overhead) with vesicles showing as glowing blisters ──
  const tg = new THREE.SphereGeometry(1, 128, 96); { const p = tg.attributes.position; for (let i = 0; i < p.count; i++) { const v = V3(p.getX(i), p.getY(i), p.getZ(i)); const k = 1 + 0.035 * n2(v.x * 4, v.z * 4 + v.y * 3); p.setXYZ(i, v.x * k, v.y * k, v.z * k); } tg.computeVertexNormals(); }
  const tm = organMat('brain', { color: '#A85C9C', sheenColor: '#FFC8F0', emissive: '#30082E', ei: 0.35, n: 'porous', ns: 0.45, roughness: 0.32, clearcoat: 1 });
  tm.side = THREE.FrontSide; tm.normalMap = tm.normalMap.clone(); tm.normalMap.repeat.set(10, 6); tm.normalMap.needsUpdate = true;
  const terminal = new THREE.Mesh(tg, tm); terminal.scale.set(3.2, 1.35, 2.6); terminal.position.set(0.1, 3.3, -0.9); scene.add(terminal);
  const vesM = new THREE.MeshPhysicalMaterial({ color: '#FFC4EC', emissive: '#FF8AD6', emissiveIntensity: 0.9, roughness: 0.2, clearcoat: 1, transparent: true, opacity: 0.85 });
  const NVES = 26, ves = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), vesM, NVES); scene.add(ves);

  // ── dendrite strands in the fog ──
  const dm = organMat('brain', { color: '#B66BA8', emissive: '#2C0A2A', ei: 0.3, n: 'fibre', ns: 0.5 }); dm.side = THREE.FrontSide;
  const strands = [
    [[-6, -0.6, -3.2], [-2, 0.4, -3.8], [1, 1.6, -4.4], [5, 2.8, -5.2]], [[-5, 3.4, -5.5], [-1.5, 2.2, -4.6], [2.5, 1.0, -3.6], [6, 0.4, -3.4]],
    [[-4.5, 0.2, -1.6], [-3.2, 1.2, -2.3], [-2.6, 2.6, -2.7], [-2.9, 4.5, -3.0]], [[3.2, -0.3, -1.2], [2.9, 0.9, -2.0], [3.4, 2.2, -2.6], [4.3, 3.8, -3.1]],
    [[-7, 1.6, -7], [-3, 1.1, -6.5], [1, 1.9, -6.8], [6, 1.2, -7.5]],
  ];
  strands.forEach((pts, i) => { if (i === 0 || i === 1 || i === 4) return; const c = new THREE.CatmullRomCurve3(pts.map((p) => V3(...p))); const r = [0.22, 0.28, 0.16, 0.18, 0.35][i]; const tube = new THREE.TubeGeometry(c, 80, r, 24, false); scene.add(new THREE.Mesh(tube, dm));
    for (let b = 0; b < 2; b++) { const p0 = c.getPoint(0.3 + b * 0.35), p1 = p0.clone().add(V3((rnd(i * 7 + b) - 0.5) * 2.2, 1.2 + rnd(i + b * 3), -0.6)); const cb = new THREE.CatmullRomCurve3([p0, p0.clone().lerp(p1, 0.5).add(V3(0.3, 0, 0)), p1]); scene.add(new THREE.Mesh(new THREE.TubeGeometry(cb, 30, r * 0.45, 14, false), dm)); } });

  // ── cleft glow sprites + floating dust ──
  const glows = [];
  for (let i = 0; i < 7; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex(), color: i % 2 ? '#FF7FCB' : '#B98CFF', transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    s.position.set((rnd(i + 3) - 0.5) * 3, 1.0 + rnd(i + 9) * 0.4, -0.4 - i * 0.6); s.scale.setScalar(2.2 + rnd(i) * 1.5); scene.add(s); glows.push(s); }
  const ND = 420, dp = new Float32Array(ND * 3), dseed = [];
  for (let i = 0; i < ND; i++) { dseed.push([(rnd(i) - 0.5) * 6, 0.1 + rnd(i + 500) * 2.1, 1.8 - rnd(i + 900) * 7, rnd(i + 1300) * 6.28]); }
  const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dgeo, new THREE.PointsMaterial({ map: softTex(), color: '#FFC6EE', size: 0.035, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
  scene.add(dust);

  // ── receptors ──
  const RP = [[-0.42, 0.78], [0.12, 0.98], [0.56, 0.58], [-0.12, 0.22], [0.4, 0.0], [-0.62, -0.22], [0.06, -0.58], [0.66, -0.66]];
  const rgeo = receptorGeo(), receptors = [];
  const socketGlowTex = softTex();
  RP.forEach(([x, z], i) => {
    const m = organMat('brain', { color: '#EBD3F3', sheenColor: '#FFFFFF', emissive: '#000000', ei: 1, n: 'wet', ns: 0.35, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1 }); m.side = THREE.FrontSide;
    const mesh = new THREE.Mesh(rgeo, m); const y = H(x, z); mesh.position.set(x, y, z); mesh.rotation.y = rnd(i * 3) * 6.28; mesh.scale.setScalar(0.74 + rnd(i * 5) * 0.08); scene.add(mesh);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: socketGlowTex, color: '#4F8BFF', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); glow.position.set(x, y + 0.17, z); glow.scale.setScalar(0.42); scene.add(glow);
    const socket = V3(x, y + 0.215 * mesh.scale.x, z);
    const out = V3(x, 0, z).normalize(); if (!isFinite(out.x)) out.set(1, 0, 0);
    receptors.push({ mesh, mat: m, glow, socket, out, order: [3, 6, 1, 4, 0, 7, 2, 5][i], corder: [1, 4, 6, 0, 3, 7, 5, 2][i] });
  });

  // ── molecules ──
  const AD_PAL = { C: '#58D2EA', N: '#3C7CF0', O: '#9FF1FF', bond: '#D8F6FF' }, CA_PAL = { C: '#FF9A2E', N: '#E8581A', O: '#FFD27A', bond: '#FFE6C4' };
  const adL = adenosineLayout(), caL = caffeineLayout();
  const mkA = () => { const g = buildMolecule(adL, moleculeMats(AD_PAL), 0.046); scene.add(g); return g; };
  const mkC = () => { const g = buildMolecule(caL, moleculeMats(CA_PAL), 0.052); scene.add(g); return g; };
  const dockA = receptors.map(() => mkA()), dockC = receptors.map(() => mkC());
  const NF = 26, freeA = Array.from({ length: NF }, () => mkA()), NFC = 8, freeC = Array.from({ length: NFC }, () => mkC());
  const setOp = (g, o) => { g.visible = o > 0.01; for (const m of Object.values(g.userData.mats)) m.opacity = o; };

  // spawn / exit points in the cleft
  const P0 = receptors.map((r, i) => V3(r.socket.x * 0.6 + (rnd(i + 40) - 0.5) * 1.2, 1.35 + rnd(i + 50) * 0.45, r.socket.z - 0.4 - rnd(i + 60) * 0.8));
  const Q0 = receptors.map((r, i) => V3(r.socket.x + (rnd(i + 70) > 0.5 ? 1 : -1) * (0.9 + rnd(i + 71) * 0.5), 1.1 + rnd(i + 72) * 0.5, r.socket.z + 0.6));
  const X0 = receptors.map((r, i) => V3(r.socket.x * 1.8 + (rnd(i + 80) - 0.5), 1.7 + rnd(i + 81) * 0.6, r.socket.z - 0.6));
  const qv = new THREE.Quaternion(), eul = new THREE.Euler();
  const bez = (a, b, k, lift, outv) => { const m = a.clone().lerp(b, 0.5); m.y += lift; if (outv) m.addScaledVector(outv, 0.25); const u = 1 - k; return a.clone().multiplyScalar(u * u).addScaledVector(m, 2 * u * k).addScaledVector(b, k * k); };
  // docked pose: molecule plane tilted up towards the camera, sitting in the cup
  const DOCKQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.4, 0, 0));
  const tumble = (g, t, i, k) => { eul.set(t * 0.7 + i, t * 0.5 + i * 2, t * 0.3); qv.setFromEuler(eul); g.quaternion.copy(qv).slerp(DOCKQ, k); };

  const BLUE = new THREE.Color('#3E7BFF'), AMB = new THREE.Color('#FF8A20'), BLK = new THREE.Color('#000000');
  const vm = new THREE.Matrix4(), vq = new THREE.Quaternion(), vs = new THREE.Vector3(), vp = new THREE.Vector3();

  // static instanced bits
  for (let i = 0; i < NBMP; i++) { let x, z, ok; let tries = 0; do { x = (rnd(i * 3 + tries) - 0.5) * 6; z = 1.6 - rnd(i * 5 + tries + 1) * 6.5; ok = RP.every(([a, b]) => Math.hypot(x - a, z - b) > 0.32); tries += 7; } while (!ok && tries < 70);
    const s = 0.03 + rnd(i + 200) * 0.06; vp.set(x, H(x, z) - 0.005, z); vs.set(s * 1.3, s * 0.7, s); vm.compose(vp, vq.identity(), vs); bumps.setMatrixAt(i, vm); }
  bumps.instanceMatrix.needsUpdate = true;

  return {
    scene, receptors,
    cam: { fov: 34, wide: [V3(0.05, 1.5, 4.0), V3(0, 0.2, -0.4)], close: [receptors[1].socket.clone().add(V3(0.2, 0.36, 0.95)), receptors[1].socket.clone().add(V3(0, 0.08, 0))], top: [V3(0.1, 2.3, 2.6), V3(0, 0.15, -0.2)] },
    look: { aperture: 0.0009, maxblur: 0.007, bloom: 0.32, bloomThreshold: 0.82, exposure: 0.92, vignette: 0.42, ao: 0 },
    /** recolour the docking ("adenosine") molecules + their receptor glow, e.g. green = an excitatory signal.
     *  pal = { C, N, O, bond } (omit = original blue), glow = receptor glow colour. Call per shot (it persists). */
    recolor(pal = AD_PAL, glow = '#3E7BFF') {
      for (const g of [...dockA, ...freeA]) for (const [k, m] of Object.entries(g.userData.mats)) { if (!pal[k]) continue; m.color.set(pal[k]); m.emissive.set(pal[k]); }
      BLUE.set(glow); blueL.color.set(glow);
    },
    /** recolour the blocking ("caffeine") molecules, e.g. amber alcohol. pal = { C, N, O, bond } */
    recolorBlocker(pal = CA_PAL, glow = '#FF8A20') {
      for (const g of [...dockC, ...freeC]) for (const [k, m] of Object.entries(g.userData.mats)) { if (!pal[k]) continue; m.color.set(pal[k]); m.emissive.set(pal[k]); }
      AMB.set(glow); ambL.color.set(glow);
    },
    /** flood 0..1: how much adenosine floods in during the crash (0 = the blockers just leave, e.g. milk washing capsaicin away)
     *  crowd 0..1: a free-floating crowd of docking molecules that never docks (recolour it: blue water, white milk proteins) */
    update(t, { adenosine = 0, caffeine = 0, crash = 0, flood = 1, crowd = 0 } = {}) {
      const nR = receptors.length; let blueSum = 0, ambSum = 0;
      receptors.forEach((r, i) => {
        // per-receptor progress (staggered so they fill one by one)
        const pa = ss(adenosine * (nR + 1.5) - r.order - 0.2);
        const crashOut = ss(crash * 2.2 - (i % 4) * 0.12);               // caffeine leaving (first half of crash)
        const crashIn = flood * back(crash * 2.0 - 0.55 - (r.order % 4) * 0.06);  // adenosine flooding in (second half)
        const qc = ss(caffeine * (nR + 1.5) - r.corder - 0.2);
        const cDock = qc * (1 - crashOut);
        const blocked = qc * (1 - ss(crash * 2.4 - 0.3));                // adenosine kept out while caffeine is there
        const aDock = Math.max(pa, crashIn);
        // adenosine molecule
        const A_ = dockA[i], wob = V3(Math.sin(t * 0.9 + i) * 0.08, Math.sin(t * 1.3 + i * 2) * 0.06, Math.cos(t * 0.7 + i) * 0.08);
        let pos = bez(P0[i].clone().add(wob), r.socket, back(aDock), 0.25, null);
        // knocked off / bouncing on top of a blocked cup
        const hop = Math.abs(Math.sin(t * 3.1 + i * 1.7));
        const B = r.socket.clone().addScaledVector(r.out, 0.16).add(V3(0, 0.27 + 0.16 * hop, 0.06));
        pos.lerp(B, blocked * (aDock > 0.02 || caffeine > 0 ? 1 : 0) * (pa > 0.02 ? 1 : ss(caffeine * 3 - 1)));
        A_.position.copy(pos); tumble(A_, t, i, aDock * (1 - blocked)); A_.rotateY(0.25 * Math.sin(i));
        const aVis = Math.max(ss(adenosine * 4 - r.order * 0.25), crashIn, blocked > 0.1 && adenosine > 0.05 ? 1 : 0);
        setOp(A_, aVis); A_.scale.setScalar(0.6 + 0.4 * aVis);
        // caffeine molecule
        const C_ = dockC[i]; const cw = V3(Math.sin(t * 1.1 + i) * 0.06, Math.cos(t * 0.8 + i) * 0.05, 0);
        let cp = bez(Q0[i].clone().add(cw), r.socket.clone().add(V3(0, 0.015, 0)), back(qc), 0.35, r.out);
        cp.lerp(X0[i].clone().add(cw), ss(crashOut));
        C_.position.copy(cp); tumble(C_, t * 1.2, i + 5, qc * (1 - crashOut)); setOp(C_, ss(qc * 3) * (1 - ss(crashOut * 1.3 - 0.3)));
        // receptor glow
        const sleepy = aDock * (1 - blocked), blk = cDock;
        r.mat.emissive.copy(BLK).lerp(BLUE, sleepy * 0.9).lerp(AMB, blk * 0.35); r.mat.emissiveIntensity = 0.12 + sleepy * 0.45;
        r.glow.material.color.copy(BLUE).lerp(AMB, blk / Math.max(1e-3, sleepy + blk));
        r.glow.material.opacity = clamp(sleepy * 0.5 + blk * 0.28) * (0.85 + 0.15 * Math.sin(t * 2 + i));
        r.glow.scale.setScalar(0.4 + 0.1 * sleepy);
        blueSum += sleepy; ambSum += blk;
      });
      blueL.intensity = blueSum * 0.6; ambL.intensity = ambSum * 0.45;
      // free-floating adenosine crowd: builds with adenosine, rushes down in the crash
      const level = Math.max(adenosine * 0.6, flood * ss(crash * 1.6 - 0.2), crowd);
      freeA.forEach((g, k) => {
        const vis = ss(level * NF * 1.1 - k); setOp(g, vis * (1 - 0.0)); g.scale.setScalar(0.85 + 0.2 * rnd(k));
        const a = rnd(k + 300) * 6.28, x = (rnd(k + 310) - 0.5) * 2.6, z = 0.5 - rnd(k + 320) * 3.4;
        const yUp = 0.75 + rnd(k + 330) * 0.95, yDn = 0.38 + rnd(k + 340) * 0.25, rush = flood * ss(crash * 1.8 - 0.4 - rnd(k + 350) * 0.3);
        g.position.set(x + Math.sin(t * 0.6 + a) * 0.18, yUp + (yDn - yUp) * rush + Math.sin(t * 0.9 + a) * 0.08, z + Math.cos(t * 0.5 + a) * 0.15);
        tumble(g, t, k + 20, 0);
      });
      freeC.forEach((g, k) => {
        const vis = ss(caffeine * NFC * 1.2 - k) * (1 - ss(crash * 2 - 0.2)); setOp(g, vis);
        const a = rnd(k + 400) * 6.28; g.position.set((rnd(k + 410) - 0.5) * 2.2 + Math.sin(t * 0.7 + a) * 0.2, 0.85 + rnd(k + 420) * 0.8 + Math.sin(t + a) * 0.08 + ss(crash * 2) * 0.8, 0.4 - rnd(k + 430) * 2.8);
        tumble(g, t * 1.1, k + 60, 0);
      });
      // ambience
      for (let i = 0; i < NVES; i++) { const a = rnd(i + 700) * 6.28, r = 0.3 + rnd(i + 710) * 0.85, x = Math.cos(a) * r * 2.6 + 0.1, z = Math.sin(a) * r * 1.6 - 0.6;
        const yy = 3.3 - 1.35 * Math.sqrt(Math.max(0, 1 - ((x - 0.1) / 3.2) ** 2 - ((z + 0.9) / 2.6) ** 2)) - 0.015;
        const s = 0.06 + rnd(i + 720) * 0.06; vp.set(x, yy, z); vs.set(s, s * (0.5 + 0.15 * Math.sin(t * 2 + i)), s); vm.compose(vp, vq.identity(), vs); ves.setMatrixAt(i, vm); }
      ves.instanceMatrix.needsUpdate = true; vesM.emissiveIntensity = 0.7 + 0.25 * Math.sin(t * 1.7);
      for (let i = 0; i < ND; i++) { const [x, y, z, ph] = dseed[i]; dp[i * 3] = x + Math.sin(t * 0.3 + ph) * 0.15; dp[i * 3 + 1] = y + Math.sin(t * 0.45 + ph * 2) * 0.1 + ((t * 0.04 + ph) % 0.3); dp[i * 3 + 2] = z + Math.cos(t * 0.25 + ph) * 0.15; }
      dgeo.attributes.position.needsUpdate = true;
      glows.forEach((s, i) => { s.material.opacity = 0.14 + 0.06 * Math.sin(t * 0.8 + i) + ss(crash) * 0.05; });
      cleftL.intensity = 5 + Math.sin(t * 1.3) * 0.8;
      // drowsy shift: when the brain is "sleepy" the whole scene leans a little bluer
      const sleepy = Math.max(adenosine * (1 - caffeine * 0.8), crash);
      scene.fog.color.set('#24102F').lerp(new THREE.Color('#141634'), sleepy * 0.5); scene.background.copy(scene.fog.color);
      mm.normalMap.offset.set(t * 0.003, 0);
    },
  };
}
