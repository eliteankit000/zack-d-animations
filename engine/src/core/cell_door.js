// Macro "insulin unlocks the cell": a wet cell membrane seen from the blood side, receptor "locks" standing on it,
// glowing green insulin "keys" that drift in and dock, sugar doors (GLUT4) that iris open, and pink glucose rings
// (6-sided, like the real molecule) that get pulled down through the open doors.
//   const CD = cellScene(E)
//   CD.update(t, { sugar, insulin, open, soak })   all 0..1, pure function of t
//     sugar  = how many glucose rings float above the cell   insulin = keys arrive + dock
//     open   = doors iris open (green glow)                  soak    = glucose drawn in through the doors
//   CD.cam.wide / CD.cam.close = [from, to] · CD.cam.fov · render with { ...CD.look, focus }
import * as THREE from 'three';
import { organMat } from './anatomy_body.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
export const SUGAR = '#FF4FA0', INSULIN = '#3FE08A';
const GREEN_C = new THREE.Color('#3FCF7E');

function softTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const membraneY = (x, z) => 0.06 * Math.sin(x * 1.7 + z * 0.6) + 0.04 * Math.sin(z * 2.3 - x * 0.8) - 0.028 * (x * x + z * z);

export function cellScene(E) {
  const scene = new THREE.Scene(); const BG = new THREE.Color('#3A0A1C');
  scene.background = BG; scene.fog = new THREE.FogExp2('#4A0F24', 0.11);
  scene.add(new THREE.HemisphereLight('#FFC2D6', '#3A0A1C', 1.1));
  const key = new THREE.DirectionalLight('#FFE6EE', 2.4); key.position.set(1.8, 4, 2.2); scene.add(key);
  const rim = new THREE.DirectionalLight('#8FE8FF', 1.3); rim.position.set(-2.5, 1.2, -3); scene.add(rim);
  const greenL = new THREE.PointLight(INSULIN, 0, 5, 1.6); greenL.position.set(0, 0.7, 0); scene.add(greenL);

  // ── membrane: big bumpy wet sheet ──
  const mg = new THREE.PlaneGeometry(16, 16, 220, 220); mg.rotateX(-Math.PI / 2);
  { const p = mg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i);
    p.setY(i, membraneY(x, z) + 0.012 * Math.sin(x * 9 + Math.sin(z * 7)) * Math.cos(z * 8)); } mg.computeVertexNormals(); }
  const mm = organMat('stomach', { color: '#E7929F', sheenColor: '#FFD6DE', emissive: '#3A0A16', ei: 0.25, n: 'porous', ns: 0.5, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 });
  scene.add(new THREE.Mesh(mg, mm));

  // ── receptors (locks) + doors, on a jittered ring ──
  const recM = organMat('stomach', { color: '#D9C2F0', sheenColor: '#FFFFFF', emissive: '#22103A', ei: 0.25, n: 'wet', ns: 0.3, roughness: 0.26, clearcoat: 1 });
  const ringM = new THREE.MeshPhysicalMaterial({ color: '#E6A0B2', roughness: 0.25, clearcoat: 1, emissive: new THREE.Color(INSULIN), emissiveIntensity: 0 });
  const irisM = new THREE.MeshPhysicalMaterial({ color: '#C9707F', roughness: 0.35, clearcoat: 0.8, side: THREE.DoubleSide });
  const holeM = new THREE.MeshBasicMaterial({ color: '#12020A' });
  const glowTex = softTex();
  const units = [];
  const SPOTS = [[-1.25, 0.2], [0.1, -0.35], [1.35, 0.15], [-0.6, 1.3], [0.85, 1.25], [-1.9, 1.6], [2.0, 1.5], [-0.2, -1.6], [1.5, -1.4], [-1.6, -1.2]];
  SPOTS.forEach(([x, z], i) => {
    const y = membraneY(x, z), g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
    // lock: a Y-shaped protein: stalk + two arms ending in a cupped socket
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 0.34, 18), recM); stalk.position.y = 0.15; g.add(stalk);
    for (const s of [-1, 1]) { const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.2, 6, 14), recM); arm.position.set(0.09 * s, 0.39, 0); arm.rotation.z = -0.55 * s; g.add(arm); }
    const sock = V3(x, y + 0.5, z);
    // door: ring in the membrane beside the lock, with an iris that shrinks open
    const dx = x + 0.42 * (i % 2 ? -1 : 1), dz = z + 0.18, dy = membraneY(dx, dz);
    const door = new THREE.Group(); door.position.set(dx, dy + 0.01, dz); scene.add(door);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.045, 14, 36), ringM); ring.rotation.x = -Math.PI / 2; door.add(ring);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.14, 32), holeM); hole.rotation.x = -Math.PI / 2; hole.position.y = -0.005; door.add(hole);
    const iris = new THREE.Mesh(new THREE.CircleGeometry(0.15, 32), irisM); iris.rotation.x = -Math.PI / 2; iris.position.y = 0.012; door.add(iris);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: INSULIN, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    glow.position.y = 0.06; glow.scale.setScalar(0.7); door.add(glow);
    units.push({ sock, door: V3(dx, dy, dz), iris, glow, ringPhase: rnd(i * 3.3) });
  });

  // ── insulin keys: two short chains of green beads (A + B chain), glowing ──
  const insM = new THREE.MeshPhysicalMaterial({ color: '#7CF5B0', emissive: new THREE.Color(INSULIN), emissiveIntensity: 0.9, roughness: 0.2, clearcoat: 1, transparent: true });
  const bead = new THREE.SphereGeometry(0.038, 14, 10);
  const keys = units.map((u, i) => {
    const g = new THREE.Group(); scene.add(g);
    for (let c = 0; c < 2; c++) for (let b = 0; b < 5; b++) { const m = new THREE.Mesh(bead, insM); m.position.set((b - 2) * 0.05, c * 0.06 + 0.02 * Math.sin(b * 1.7 + c), 0.02 * Math.cos(b * 2.1)); g.add(m); }
    const from = V3(u.sock.x + (rnd(i) - 0.5) * 2.2, 2.2 + rnd(i + 5) * 1.0, u.sock.z + 1.2 + rnd(i + 9) * 1.2);
    return { g, from, delay: rnd(i * 4.4) * 0.35 };
  });

  // ── glucose rings: pink hexagon tubes + an O atom bead ──
  const NG = 70, gluM = new THREE.MeshPhysicalMaterial({ color: '#FF8CC4', emissive: new THREE.Color(SUGAR), emissiveIntensity: 0.65, roughness: 0.2, clearcoat: 1 });
  const hexG = new THREE.TorusGeometry(0.085, 0.022, 10, 6), oG = new THREE.SphereGeometry(0.03, 12, 8);
  const glu = [];
  for (let j = 0; j < NG; j++) {
    const g = new THREE.Group(); g.add(new THREE.Mesh(hexG, gluM)); const o = new THREE.Mesh(oG, gluM); o.position.set(0.085, 0, 0); g.add(o); scene.add(g);
    const home = V3((rnd(j * 1.3) - 0.5) * 5.5, 0.45 + rnd(j * 2.7) * 1.9, (rnd(j * 3.1) - 0.5) * 4.5 + 0.4);
    let best = 0, bd = 1e9; units.forEach((u, k) => { const d = u.door.distanceToSquared(home); if (d < bd) { bd = d; best = k; } });
    glu.push({ g, home, door: best, order: rnd(j * 6.1), spin: V3(rnd(j) * 2 - 1, rnd(j + 1) * 2 - 1, rnd(j + 2) * 2 - 1) });
  }
  // floating plasma dust
  const NDU = 260, dp = new Float32Array(NDU * 3); for (let i = 0; i < NDU; i++) dp.set([(rnd(i) - 0.5) * 9, rnd(i + 7) * 4, (rnd(i + 3) - 0.5) * 8], i * 3);
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  scene.add(new THREE.Points(dg, new THREE.PointsMaterial({ map: glowTex, color: '#FFB7CF', size: 0.03, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })));

  const api = {
    scene,
    cam: { fov: 34, wide: [V3(0.2, 2.1, 4.6), V3(0, 0.35, 0)], close: [V3(-0.6, 1.0, 1.9), V3(-0.3, 0.3, 0.3)], top: [V3(0.1, 3.4, 2.2), V3(0, 0.2, 0)] },
    look: { aperture: 0.0009, maxblur: 0.007, bloom: 0.32, bloomThreshold: 0.8, exposure: 0.95, vignette: 0.42, ao: 0 },
    update(t, { sugar = 1, insulin = 0, open = 0, soak = 0 } = {}) {
      // keys
      keys.forEach((k, i) => {
        const u = units[i], p = ss((insulin * 1.35 - k.delay) / 1.0);
        k.g.visible = insulin > 0.005;
        const pos = k.from.clone().lerp(u.sock.clone().add(V3(0, 0.03, 0)), p); pos.y += 0.15 * Math.sin(Math.PI * p) + (1 - p) * 0.05 * Math.sin(t * 2 + i);
        k.g.position.copy(pos); k.g.rotation.set((1 - p) * (t * 0.8 + i), (1 - p) * (t * 0.6 + i * 2), 0);
        insM.opacity = ss(insulin * 5);
      });
      // doors
      units.forEach((u, i) => {
        const o = ss(open * 1.25 - u.ringPhase * 0.25);
        u.iris.scale.setScalar(Math.max(0.001, 1 - o)); u.iris.visible = o < 0.99;
        u.glow.material.opacity = 0.55 * o * (0.85 + 0.15 * Math.sin(t * 6 + i));
      });
      ringM.emissiveIntensity = 0.45 * open; ringM.color.set('#E6A0B2').lerp(GREEN_C, 0.75 * open); greenL.intensity = 1.4 * open;
      // glucose
      glu.forEach((G, j) => {
        const vis = ss(sugar * 1.2 - G.order * 0.9);
        const s = ss((soak * 1.5 - G.order * 0.6) / 0.9);
        const d = units[G.door].door, bob = V3(0.08 * Math.sin(t * 0.9 + j), 0.06 * Math.sin(t * 1.3 + j * 2), 0.07 * Math.cos(t * 0.7 + j));
        const above = d.clone().add(V3(0, 0.22, 0));
        let p = G.home.clone().add(bob), sc = 1;
        if (s > 0) {
          const a = clamp(s / 0.75), b = clamp((s - 0.75) / 0.25);
          p = p.lerp(above, ss(a)); p.lerp(d.clone().add(V3(0, -0.12, 0)), ss(b)); sc = 1 - ss(b);
        }
        G.g.position.copy(p); G.g.rotation.set(t * 0.7 * G.spin.x + j, t * 0.9 * G.spin.y, t * 0.5 * G.spin.z);
        G.g.scale.setScalar(Math.max(0.001, vis * sc)); G.g.visible = vis * sc > 0.01;
      });
      gluM.emissiveIntensity = 0.65;
    },
  };
  api.update(0, {});
  return api;
}
