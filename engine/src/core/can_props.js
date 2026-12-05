// Energy-drink can for the ZackD engine (energy-drink video, 2026-11-10).
//   const C = energyCan();  scene.add(C.group)
//   group origin = centre of the can base, axis = +y. Real size: a slim 250 ml can, 13.4 cm tall, 5.3 cm across.
//   Our own design (no real brand): matte black sleeve, gold lightning bolt, the word ENERGY up the side.
//   C.setOpening(yaw)   turn the lid so the drinking hole faces the lips when the group is turned by `yaw` (the same yaw
//                       you give canAtLips); call once after you pick the hand yaw.
//   C.lipPoint(out)     world point on the lid rim at the drinking hole
//   canAtLips(C, lips, tilt, yaw)   put the drinking hole on `lips`, tipped toward the face by `tilt` rad (~1.1-1.4 = sip)
//   Grip for H.holdR: C.GRIP, with { curl: 0.5, thumb: 0.7 } so the fingers wrap outside the can.
import * as THREE from 'three';

const H = 0.134, R = 0.0265, RN = 0.0232, Y0 = 0.007, Y1 = 0.116, YT = 0.1305;

function labelTexture() {
  const W = 1024, Hh = 512, c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d');
  // u = around the can (two repeats so the bolt is always in view), v = up the can
  const bg = g.createLinearGradient(0, 0, 0, Hh); bg.addColorStop(0, '#16161C'); bg.addColorStop(0.5, '#0B0B10'); bg.addColorStop(1, '#16161C');
  g.fillStyle = bg; g.fillRect(0, 0, W, Hh);
  const GOLD = '#FFB23F';
  g.fillStyle = GOLD; g.fillRect(0, 10, W, 9); g.fillRect(0, Hh - 19, W, 9);
  for (let rep = 0; rep < 2; rep++) {
    const ox = rep * W / 2;
    // lightning bolt (big, slightly slanted)
    g.save(); g.translate(ox + 150, Hh / 2); g.fillStyle = GOLD; g.shadowColor = 'rgba(255,178,63,0.55)'; g.shadowBlur = 18;
    g.beginPath(); g.moveTo(28, -205); g.lineTo(-62, 18); g.lineTo(-6, 18); g.lineTo(-34, 205); g.lineTo(70, -36); g.lineTo(12, -36); g.lineTo(52, -205); g.closePath(); g.fill(); g.restore();
    // ENERGY written up the side
    g.save(); g.translate(ox + 330, Hh / 2); g.rotate(-Math.PI / 2); g.fillStyle = '#F4F1EA';
    g.font = '900 108px Inter, Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ENERGY', 0, 0);
    g.font = '700 34px Inter, Arial, sans-serif'; g.fillStyle = GOLD; g.fillText('250 ml', 0, 92); g.restore();
    // thin gold pin-stripes
    g.fillStyle = 'rgba(255,178,63,0.35)'; for (let k = 0; k < 3; k++) g.fillRect(ox + 420 + k * 14, 40, 4, Hh - 80);
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.wrapS = THREE.RepeatWrapping; return tex;
}

export function energyCan() {
  const group = new THREE.Group(); group.name = 'energyCan';
  const alu = new THREE.MeshPhysicalMaterial({ color: '#C9CED6', metalness: 1, roughness: 0.26, clearcoat: 0.3, envMapIntensity: 1.1 });
  const sleeveM = new THREE.MeshPhysicalMaterial({ map: labelTexture(), metalness: 0.55, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.12, envMapIntensity: 0.9 });

  // printed body (open cylinder, label UVs)
  const body = new THREE.Mesh(new THREE.CylinderGeometry(R, R, Y1 - Y0, 96, 1, true), sleeveM);
  body.position.y = (Y0 + Y1) / 2; group.add(body);
  // bare aluminium bottom dome + neck/shoulder, one lathe each
  const P0 = [], v = (arr, x, y) => arr.push(new THREE.Vector2(Math.max(1e-4, x), y));
  v(P0, 0, 0.004); v(P0, 0.017, 0.0035); v(P0, 0.0195, 0); for (let i = 1; i <= 6; i++) { const a = i / 6 * Math.PI / 2; v(P0, 0.0195 + (R - 0.0195) * Math.sin(a), Y0 * (1 - Math.cos(a))); } v(P0, R, Y0 + 0.0004);
  const aluD = alu.clone(); aluD.side = THREE.DoubleSide;                  // the concave base dome is seen from both sides
  const bottom = new THREE.Mesh(new THREE.LatheGeometry(P0, 96), aluD); group.add(bottom);
  const base = new THREE.Mesh(new THREE.CircleGeometry(0.0196, 48).rotateX(Math.PI / 2), aluD); base.position.y = 0.0002; group.add(base);
  const P1 = []; v(P1, R, Y1 - 0.0004); for (let i = 1; i <= 10; i++) { const k = i / 10, s = k * k * (3 - 2 * k); v(P1, R + (RN - R) * s, Y1 + (YT - 0.001 - Y1) * k); }
  v(P1, RN + 0.0006, YT + 0.0012); v(P1, RN + 0.0004, H - 0.0006); v(P1, RN - 0.0006, H); v(P1, RN - 0.0014, H - 0.0008); v(P1, RN - 0.0016, YT + 0.0004);
  const neck = new THREE.Mesh(new THREE.LatheGeometry(P1, 96), alu); group.add(neck);

  // lid (recessed disc) + drinking hole + pull tab, in their own group so the hole can face the lips
  const lid = new THREE.Group(); lid.position.y = YT; group.add(lid);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(RN - 0.0015, 64).rotateX(-Math.PI / 2), alu); lid.add(disc);
  const holeShape = new THREE.Shape(); { const hx = 0.0128, w = 0.0062, l = 0.0105; holeShape.absarc(hx, 0, w / 2, Math.PI / 2, -Math.PI / 2, true); holeShape.lineTo(hx - l, -w * 0.38); holeShape.absarc(hx - l, 0, w * 0.38, -Math.PI / 2, Math.PI / 2, true); holeShape.closePath(); }
  const hole = new THREE.Mesh(new THREE.ShapeGeometry(holeShape, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#07070A' }));
  hole.position.y = 0.0003; lid.add(hole);
  const tabShape = new THREE.Shape(); { const w = 0.0085; tabShape.absarc(0.004, 0, w / 2, Math.PI / 2, -Math.PI / 2, true); tabShape.lineTo(-0.012, -w / 2); tabShape.absarc(-0.012, 0, w / 2, -Math.PI / 2, Math.PI / 2, true); tabShape.closePath();
    const ring = new THREE.Path(); ring.absellipse(-0.0115, 0, 0.0028, 0.0022, 0, Math.PI * 2, false); tabShape.holes.push(ring); }
  const tab = new THREE.Mesh(new THREE.ExtrudeGeometry(tabShape, { depth: 0.0006, bevelEnabled: false }).rotateX(-Math.PI / 2), alu);
  tab.position.y = 0.0008; tab.rotation.z = 0.04; lid.add(tab);
  const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0016, 0.0012, 20), alu); rivet.position.y = 0.0008; lid.add(rivet);

  const tmp = new THREE.Vector3();
  const api = {
    group, body, lid, H, R, RN,
    GRIP: { hole: new THREE.Vector3(R + 0.006, 0.062, 0.006), f: new THREE.Vector3(0, 0, -1), s: new THREE.Vector3(0, 1, 0) },
    /** rotate the lid so the hole points along local (sin yaw, 0, -cos yaw), i.e. world -z once the group is turned by yaw */
    setOpening(yaw) { lid.rotation.y = Math.PI / 2 - yaw; return api; },
    lipPoint(out = new THREE.Vector3()) {
      tmp.set(RN - 0.0004, H - YT, 0); lid.updateWorldMatrix(true, false); return out.copy(lid.localToWorld(tmp));
    },
  };
  return api;
}

/** place the can so its drinking-hole rim touches `lips`, tipped toward the face by `tilt` rad (0 upright, ~1.2 a sip) */
export function canAtLips(C, lips, tilt = 1.1, yaw = 0) {
  const g = C.group; g.rotation.set(-tilt, yaw, 0, 'XYZ'); g.position.set(0, 0, 0); g.updateMatrixWorld(true);
  const lip = C.lipPoint(); g.position.copy(lips).sub(lip); g.updateMatrixWorld(true);
}
