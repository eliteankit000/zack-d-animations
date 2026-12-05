// Candy props for the ZackD engine (sugar video, 2026-11-09).
//   const B = candyBag();  scene.add(B.group)
//   group origin = centre of the bag, bag axis = +y (opening at +y, crimped seam at -y), front face +z, side seams ±x.
//   Real size: 13 cm wide, 19 cm tall, ~4.5 cm thick in the middle. No text, no brand: our own candy print.
//   B.W, B.H, B.T            sizes (m) · B.mouth(out) = world centre of the opening
//   B.pour(t, k, target)      jelly beans tumble from the opening to `target` (world, e.g. the lips); k 0..1 = pour amount.
//                             Pure function of t. Call every frame after the bag is placed (hides the beans when k = 0).
//   bagAtLips(B, lips, tilt, yaw)   place the bag so its opening sits at `lips`, tipped by `tilt` rad (0 upright … ~2.0 pour)
import * as THREE from 'three';

const W = 0.13, H = 0.19, T = 0.045;
const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const sstep = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ── the print: hot pink → purple, a cream wave band, a pile of drawn candies, little stars ──
function printTex() {
  return canvasTex(1024, 1536, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#FF3E9A'); gr.addColorStop(0.55, '#D02D9E'); gr.addColorStop(1, '#6A2BC2');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // diagonal soft stripes
    g.save(); g.globalAlpha = 0.1; g.fillStyle = '#ffffff';
    for (let i = -10; i < 20; i++) { g.beginPath(); g.moveTo(i * 120, 0); g.lineTo(i * 120 + 50, 0); g.lineTo(i * 120 + 50 - h * 0.5, h); g.lineTo(i * 120 - h * 0.5, h); g.fill(); }
    g.restore();
    // cream wave band across the middle
    g.fillStyle = '#FFF1D6'; g.beginPath(); g.moveTo(0, h * 0.42);
    for (let x = 0; x <= w; x += 8) g.lineTo(x, h * 0.42 + Math.sin(x / w * Math.PI * 2.2) * 40);
    for (let x = w; x >= 0; x -= 8) g.lineTo(x, h * 0.56 + Math.sin(x / w * Math.PI * 2.2 + 0.6) * 40);
    g.fill();
    // candies drawn on the band and below: round swirl candies + wrapped candies + beans
    const cols = ['#FF4040', '#FFC21A', '#36C46A', '#2E9BFF', '#FF8A1F', '#B455FF'];
    const swirl = (x, y, r, c) => {
      g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.strokeStyle = '#ffffff'; g.lineWidth = r * 0.22; g.beginPath();
      for (let a = 0; a < 12; a += 0.1) { const rr = r * a / 12; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(x - r * 0.35, y - r * 0.4, r * 0.28, r * 0.16, -0.6, 0, 7); g.fill();
    };
    const wrapped = (x, y, r, c, a) => {
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c;
      g.beginPath(); g.moveTo(-r, 0); g.lineTo(-r * 1.9, -r * 0.6); g.lineTo(-r * 1.9, r * 0.6); g.fill();
      g.beginPath(); g.moveTo(r, 0); g.lineTo(r * 1.9, -r * 0.6); g.lineTo(r * 1.9, r * 0.6); g.fill();
      g.beginPath(); g.ellipse(0, 0, r, r * 0.75, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.ellipse(-r * 0.3, -r * 0.3, r * 0.35, r * 0.15, -0.4, 0, 7); g.fill();
      g.restore();
    };
    const bean = (x, y, r, c, a) => {
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, r * 1.5, r, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(-r * 0.5, -r * 0.4, r * 0.6, r * 0.22, 0, 0, 7); g.fill(); g.restore();
    };
    for (let i = 0; i < 26; i++) {
      const x = 80 + rnd(i) * (w - 160), y = h * 0.6 + rnd(i + 40) * h * 0.33, c = cols[i % cols.length], k = i % 3;
      if (k === 0) swirl(x, y, 46 + rnd(i + 3) * 26, c); else if (k === 1) wrapped(x, y, 36 + rnd(i + 5) * 18, c, rnd(i + 7) * 3); else bean(x, y, 22 + rnd(i + 9) * 10, c, rnd(i + 11) * 3);
    }
    swirl(w * 0.3, h * 0.49, 92, '#FF4040'); swirl(w * 0.7, h * 0.48, 80, '#2E9BFF'); wrapped(w * 0.5, h * 0.5, 60, '#FFC21A', 0.3);
    // stars on the pink
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 18; i++) {
      const x = rnd(i + 70) * w, y = h * 0.05 + rnd(i + 90) * h * 0.32, r = 8 + rnd(i + 99) * 16;
      g.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5, rr = k % 2 ? r * 0.42 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill();
    }
    // crimp zones (top + bottom): ribbed lighter band
    for (const [y0, y1] of [[0, h * 0.06], [h * 0.94, h]]) {
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, y0, w, y1 - y0);
      g.fillStyle = 'rgba(0,0,0,0.12)'; for (let x = 0; x < w; x += 14) g.fillRect(x, y0, 5, y1 - y0);
    }
  });
}

// ── crinkles: random crease lines in a height field → normal map + roughness ──
function crinkleMaps() {
  const w = 512, h = 768, hf = new Float32Array(w * h);
  for (let i = 0; i < 70; i++) {
    const x0 = rnd(i * 3) * w, y0 = rnd(i * 3 + 1) * h, a = rnd(i * 3 + 2) * Math.PI, L = 60 + rnd(i + 500) * 260, s = (rnd(i + 600) - 0.5) * 2;
    const dx = Math.cos(a), dy = Math.sin(a);
    for (let y = Math.max(0, y0 - L); y < Math.min(h, y0 + L); y++) for (let x = Math.max(0, x0 - L); x < Math.min(w, x0 + L); x++) {
      const px = x - x0, py = y - y0, along = px * dx + py * dy, across = -px * dy + py * dx;
      if (Math.abs(along) > L) continue;
      const fall = 1 - Math.abs(along) / L; hf[y * w + x] += s * fall * Math.exp(-Math.abs(across) / 5);
    }
  }
  const nc = document.createElement('canvas'); nc.width = w; nc.height = h; const g = nc.getContext('2d'), im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, dx = hf[y * w + Math.min(w - 1, x + 1)] - hf[y * w + Math.max(0, x - 1)], dy = hf[Math.min(h - 1, y + 1) * w + x] - hf[Math.max(0, y - 1) * w + x];
    const nx = -dx * 1.4, ny = -dy * 1.4, l = Math.hypot(nx, ny, 1);
    im.data[i * 4] = (nx / l * 0.5 + 0.5) * 255; im.data[i * 4 + 1] = (ny / l * 0.5 + 0.5) * 255; im.data[i * 4 + 2] = 255 / l; im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0); const nrm = new THREE.CanvasTexture(nc);
  return { nrm };
}

/** one face of the pouch: u -1..1 across, v -1..1 up; side = +1 front, -1 back */
function pouchFace(side) {
  const NU = 40, NV = 60, pos = [], uv = [], idx = [];
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
    const u = i / NU * 2 - 1, v = j / NV * 2 - 1;
    const seamU = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u), 5)));              // pinched at the side seams
    const bottom = sstep(-1, -0.78, v);                                               // crimped bottom
    const top = 0.55 + 0.45 * (1 - sstep(0.7, 1, v));                                 // torn-open top stays open
    const bulge = 1 - 0.25 * v * v;
    const z = side * (T / 2) * seamU * bottom * top * bulge;
    const x = u * (W / 2) * (1 - 0.03 * (1 - bottom)), y = v * (H / 2);
    pos.push(x, y, z); uv.push(side > 0 ? (u + 1) / 2 : 1 - (u + 1) / 2, (v + 1) / 2);
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d = c + 1;
    if (side > 0) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

export function candyBag() {
  const group = new THREE.Group(); group.name = 'candyBag';
  const map = printTex(), { nrm } = crinkleMaps();
  const outer = new THREE.MeshPhysicalMaterial({ map, normalMap: nrm, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.22, metalness: 0.25,
    clearcoat: 1, clearcoatRoughness: 0.12, side: THREE.FrontSide });
  const inner = new THREE.MeshPhysicalMaterial({ color: '#D9DDE3', metalness: 0.9, roughness: 0.28, normalMap: nrm, normalScale: new THREE.Vector2(0.8, 0.8), side: THREE.BackSide });
  for (const s of [1, -1]) {
    const g = pouchFace(s);
    const o = new THREE.Mesh(g, outer); o.castShadow = o.receiveShadow = true; group.add(o);
    const i = new THREE.Mesh(g, inner); group.add(i);
  }
  // a few beans resting in the opening (seen when it tips toward camera)
  const beanGeo = new THREE.SphereGeometry(1, 20, 14); beanGeo.scale(0.0095, 0.006, 0.006);
  const COLS = ['#E8202A', '#FFC400', '#2DBE5A', '#1F7BFF', '#FF7A0F', '#9B3BFF', '#FF4FA8', '#FFFFFF'];
  const beanMat = new THREE.MeshPhysicalMaterial({ roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05, sheen: 0.3 });
  const N = 34, beans = new THREE.InstancedMesh(beanGeo, beanMat, N); beans.frustumCulled = false; beans.castShadow = true;
  const col = new THREE.Color(); for (let i = 0; i < N; i++) beans.setColorAt(i, col.set(COLS[i % COLS.length]));
  beans.instanceColor.needsUpdate = true;
  const scene0 = new THREE.Group(); scene0.name = 'beansWorld';     // beans live in world space (not parented to the bag)
  scene0.add(beans);
  const dummy = new THREE.Object3D(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const api = {
    group, beans: scene0, W, H, T, outer,
    mouth(out = new THREE.Vector3()) { group.updateWorldMatrix(true, false); return out.copy(group.localToWorld(tmp.set(0, H / 2 - 0.004, 0))); },
    /** beans falling from the opening to `target`. k 0..1 pour amount (rate + count) */
    pour(t, k, target) {
      const on = k > 0.01; scene0.visible = on; if (!on) return api;
      group.updateWorldMatrix(true, false);
      const m0 = api.mouth(new THREE.Vector3());
      const axis = tmp2.set(0, 1, 0).transformDirection(group.matrixWorld);
      for (let i = 0; i < N; i++) {
        const rate = 1.6, ph = ((t * rate + rnd(i * 7.3)) % 1 + 1) % 1, live = rnd(i * 3.9) < k;
        if (!live) { dummy.scale.setScalar(0); dummy.updateMatrix(); beans.setMatrixAt(i, dummy.matrix); continue; }
        // start a little inside the opening, spread across its width; leave along the bag axis, then fall
        const sx = (rnd(i * 5.1) - 0.5) * W * 0.55, sz = (rnd(i * 2.3) - 0.5) * T * 0.4;
        const start = m0.clone().add(tmp.set(sx, 0, sz).applyQuaternion(group.getWorldQuaternion(new THREE.Quaternion())));
        const end = target.clone().add(tmp.set((rnd(i * 1.7) - 0.5) * 0.02, (rnd(i * 4.1) - 0.5) * 0.008, -0.01));
        const p = start.clone().lerp(end, ph).addScaledVector(axis, 0.035 * Math.sin(Math.PI * ph));
        p.y += 0.012 * Math.sin(Math.PI * ph);
        const vis = ph < 0.92;
        dummy.position.copy(p); dummy.rotation.set(t * 9 + i, t * 7 + i * 2, i); dummy.scale.setScalar(vis ? 1 : 0); dummy.updateMatrix();
        beans.setMatrixAt(i, dummy.matrix);
      }
      beans.instanceMatrix.needsUpdate = true; return api;
    },
  };
  api.pour(0, 0, new THREE.Vector3());
  return api;
}

/** opening at `lips` (slightly in front), bag tipped toward the face by `tilt` (0 upright … ~2.0 pouring), turned by `yaw` */
export function bagAtLips(B, lips, tilt = 1.9, yaw = 0, gap = 0.02) {
  const g = B.group; g.rotation.set(-tilt, yaw, 0, 'XYZ'); g.position.set(0, 0, 0); g.updateMatrixWorld(true);
  const m = B.mouth(new THREE.Vector3());
  g.position.copy(lips).add(new THREE.Vector3(0, 0, gap)).sub(m); g.updateMatrixWorld(true);
}
