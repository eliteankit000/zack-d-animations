// Chili pepper prop for the ZackD engine (chili video, 2026-11-10).
//   const C = chiliPepper();  scene.add(C.group)
//   group origin = where the stem meets the pod; the pod runs along local +x to the tip (real size: 8.5 cm, 1.9 cm wide),
//   curving gently down (-y). The stem sticks out along -x.
//   C.setBite(k)        0 = whole … ~0.7: that fraction of the pod is bitten off the tip end (clean cut, pale flesh + seeds inside)
//   C.endLocal()        local point at the current (bitten) end of the pod, on its centre line
//   C.axisLocal()       local direction of the pod at that end (unit)
//   chiliAtLips(C, lips, dir, roll, inside)   put the current end `inside` m past the lips, pod pointing along world `dir`
//                                            (from the hand to the mouth); roll turns the pod about its own axis
//   Grip for H.holdR: C.GRIP (fist around the shoulder, index finger toward the tip). Use { curl: 0.85, thumb: 0.8 }.
import * as THREE from 'three';

const L = 0.1, R = 0.0115, BEND = 0.016;
const centre = (u) => new THREE.Vector3(L * u, -BEND * u * u, 0.003 * Math.sin(u * 3.1));
const radius = (u) => R * Math.min(1, 0.62 + 0.38 * Math.sin(Math.min(1, u / 0.12) * Math.PI / 2)) * Math.pow(Math.max(0, 1 - u), 0.72) * (1 + 0.25 * u * (1 - u));

export function chiliPepper({ color = '#C9150D', flesh = '#F4B27A', green = '#3E7A1F' } = {}) {
  const group = new THREE.Group(); group.name = 'chili';

  // ── pod: a swept tube with a varying radius and 3 soft lobes ──
  const NU = 72, NV = 32, pos = [], uv = [], idx = [];
  for (let i = 0; i <= NU; i++) {
    const u = i / NU, c = centre(u), c2 = centre(Math.min(1, u + 0.01)), c1 = centre(Math.max(0, u - 0.01));
    const T = c2.sub(c1).normalize(), N = new THREE.Vector3(0, 1, 0).sub(T.clone().multiplyScalar(T.y)).normalize(), B = T.clone().cross(N);
    const r = radius(u);
    for (let j = 0; j <= NV; j++) {
      const a = j / NV * Math.PI * 2, lobe = 1 + 0.07 * Math.cos(3 * a + u * 2.5) + 0.015 * Math.sin(11 * a + u * 30);
      const p = c.clone().addScaledVector(N, Math.cos(a) * r * lobe).addScaledVector(B, Math.sin(a) * r * lobe);
      pos.push(p.x, p.y, p.z); uv.push(u, j / NV);
    }
  }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }   // outward-facing
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();

  const cut = { value: 2.0 }, fleshC = { value: new THREE.Color(flesh) };
  const podM = new THREE.MeshPhysicalMaterial({ color, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06, sheen: 0.3, sheenColor: new THREE.Color('#ff9a7a'),
    emissive: new THREE.Color(color), emissiveIntensity: 0.06, side: THREE.DoubleSide });
  podM.onBeforeCompile = (s) => {
    s.uniforms.uCut = cut; s.uniforms.uFlesh = fleshC;
    s.vertexShader = 'varying vec2 vUv2;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vUv2 = uv;');
    s.fragmentShader = 'uniform float uCut; uniform vec3 uFlesh; varying vec2 vUv2;\n' + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n if (!gl_FrontFacing) diffuseColor.rgb = uFlesh;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n if (!gl_FrontFacing) totalEmissiveRadiance = uFlesh * 0.12;');
  };
  podM.customProgramCacheKey = () => 'chiliPod';
  const pod = new THREE.Mesh(geo, podM); pod.castShadow = true; group.add(pod);

  // the cut face: a pale disc with a ring of seeds, placed at the bite
  const capM = new THREE.MeshPhysicalMaterial({ color: flesh, roughness: 0.45, clearcoat: 0.6, side: THREE.DoubleSide });
  const cap = new THREE.Mesh(new THREE.CircleGeometry(1, 40), capM); cap.visible = false; group.add(cap);
  const rim = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40), new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, clearcoat: 0.8, side: THREE.DoubleSide }));
  rim.position.z = 0.0005; cap.add(rim);
  const seedM = new THREE.MeshPhysicalMaterial({ color: '#FFF1C8', roughness: 0.35, clearcoat: 0.5 });
  for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2, s = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), seedM);
    s.scale.set(0.16, 0.11, 0.05); s.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0.01); s.rotation.z = a; cap.add(s); }
  const core = new THREE.Mesh(new THREE.CircleGeometry(0.22, 20), new THREE.MeshPhysicalMaterial({ color: '#FBE6B8', roughness: 0.5, side: THREE.DoubleSide })); core.position.z = 0.008; cap.add(core);

  // ── calyx (5 green lobes hugging the shoulder) + curved stem ──
  const gM = new THREE.MeshPhysicalMaterial({ color: green, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.2 });
  const calyx = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), gM);
  { const p = calyx.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
      const lob = 0.82 + 0.18 * Math.pow(Math.abs(Math.cos(a * 2.5)), 0.6); p.setXYZ(i, x * lob, y, z * lob); } calyx.geometry.computeVertexNormals(); }
  calyx.rotation.z = Math.PI / 2; calyx.scale.set(R * 1.1, R * 0.75, R * 1.1); calyx.position.set(0.006, 0, 0); group.add(calyx);
  const sc = new THREE.CatmullRomCurve3([new THREE.Vector3(0.002, 0, 0), new THREE.Vector3(-0.012, 0.002, 0), new THREE.Vector3(-0.022, 0.007, 0.001), new THREE.Vector3(-0.028, 0.014, 0.002)]);
  const stem = new THREE.Mesh(new THREE.TubeGeometry(sc, 24, 0.0021, 12, false), gM); group.add(stem);
  const stemEnd = new THREE.Mesh(new THREE.CircleGeometry(0.0021, 12), new THREE.MeshPhysicalMaterial({ color: '#B9C77A', roughness: 0.6, side: THREE.DoubleSide }));
  stemEnd.position.copy(sc.getPoint(1)); stemEnd.lookAt(sc.getPoint(1).add(sc.getTangent(1))); group.add(stemEnd);

  let bite = 0;
  const api = {
    group, pod, cap, L, R,
    // fingers lie along the pod's +y surface (like beerGlass.GRIP: the hole is beside the object, not on its axis)
    GRIP: { hole: new THREE.Vector3(0.03, R + 0.008, 0), f: new THREE.Vector3(0, 0, 1), s: new THREE.Vector3(1, 0, 0) },
    setBite(k) {
      const ring = Math.round((1 - THREE.MathUtils.clamp(k, 0, 0.95)) * NU);   // cut on a ring (the bite is a geometry draw range, so AO/depth passes agree)
      bite = 1 - ring / NU; const u = 1 - bite; geo.setDrawRange(0, ring >= NU ? Infinity : ring * NV * 6);
      cap.visible = ring < NU;
      if (cap.visible) { const c = centre(u), t = api.axisLocal(), r = radius(u) * 1.02; cap.position.copy(c); cap.scale.setScalar(r);
        cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), t); }
      return api;
    },
    endLocal() { return centre(1 - bite); },
    axisLocal() { const u = 1 - bite; return centre(Math.min(1, u + 0.01)).sub(centre(Math.max(0, u - 0.01))).normalize(); },
  };
  api.setBite(0);
  return api;
}

/** put the pod's current end `inside` metres past `lips` (world), the pod pointing along `dir` (world, hand → mouth) */
export function chiliAtLips(C, lips, dir, roll = 0, inside = 0.006) {
  const g = C.group, d = dir.clone().normalize();
  // local end axis → world dir, then roll about it
  const q = new THREE.Quaternion().setFromUnitVectors(C.axisLocal(), d);
  // keep the pod's "up" (local +y) as close to world up as possible before rolling
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q), want = new THREE.Vector3(0, 1, 0).sub(d.clone().multiplyScalar(d.y)).normalize();
  let ang = Math.atan2(up.clone().cross(want).dot(d), up.dot(want));
  q.premultiply(new THREE.Quaternion().setFromAxisAngle(d, ang + roll));
  g.quaternion.copy(q); g.position.set(0, 0, 0); g.updateMatrixWorld(true);
  const end = C.endLocal().applyQuaternion(q);
  g.position.copy(lips).addScaledVector(d, inside).sub(end); g.updateMatrixWorld(true);
}
