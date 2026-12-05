// Real head anatomy from BodyParts3D (c) The Database Center for Life Science, CC BY-SA 2.1 JP — credit it in the video description.
// OBJs (merged by tools/bp3d_merge.py) are in BodyParts3D millimetres: x = left-right, y = back(+)/front(-), z = up.
// realHead(A, fit) → { group, parts, setWiden(k), setCold(k), setWarm(k), setNerves(k), setTongue(k), glow, palateWorld() }
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const ORIGIN = new THREE.Vector3(0, -87, 1529);               // skull centre (mm, BP frame)
export const PARTS = ['brain', 'skull', 'arteries', 'nerves', 'tongue', 'softpalate'];

function mat(col, o = {}) { return new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.35, emissive: col, emissiveIntensity: 0.12, ...o }); }
function smoothGeo(geo) { if (geo.userData.merged) return geo.userData.merged; const g = geo.clone(); g.deleteAttribute('normal'); if (g.attributes.uv) g.deleteAttribute('uv'); const m = mergeVertices(g, 1e-3); m.computeVertexNormals(); geo.userData.merged = m; return m; }
function take(obj, m) { const g = new THREE.Group(); obj.traverse((o) => { if (o.isMesh) g.add(new THREE.Mesh(smoothGeo(o.geometry), m)); }); return g; }

export function realHead(A, fit = { x: 0, y: 0.065, z: 0.0, s: 1 }) {
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g);
  g.rotation.x = -Math.PI / 2;                                  // BP z-up → three y-up, front (-y) → +z
  g.scale.setScalar(0.001 * fit.s); g.position.set(fit.x, fit.y, fit.z);
  const inner = new THREE.Group(); inner.position.copy(ORIGIN).multiplyScalar(-1); g.add(inner);

  const boneM = mat('#D8E6EC', { emissive: '#9FDCF0', emissiveIntensity: 0.05, transparent: true, opacity: 0.22, depthWrite: false, roughness: 0.5 });
  const brainM = mat('#F28CA6', { emissiveIntensity: 0.22, sheen: 0.5, sheenColor: new THREE.Color('#ffd6e0') });
  const artM = mat('#E0263C', { emissiveIntensity: 0.3 }), nerveM = mat('#FFD54A', { emissive: '#FFC21A', emissiveIntensity: 0.15 });
  const tongueM = mat('#E46E86', { emissiveIntensity: 0.15 }), palM = mat('#F2A6B6', { emissiveIntensity: 0.15 });
  // arteries swell by pushing their surface out along the normal (uWiden in mm)
  const uW = { value: 0 };
  artM.onBeforeCompile = (sh) => { sh.uniforms.uWiden = uW; sh.vertexShader = 'uniform float uWiden;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normal * uWiden;'); };

  const P = {};
  P.brain = take(A.obj.brain, brainM); P.skull = take(A.obj.skull, boneM);
  P.arteries = new THREE.Group(); for (const k of ['carotid', 'circle', 'aca', 'mca', 'basilar']) if (A.obj[k]) P.arteries.add(take(A.obj[k], artM));
  P.nerves = take(A.obj.nerves, nerveM); P.tongue = take(A.obj.tongue, tongueM); P.softpalate = take(A.obj.softpalate, palM);
  P.skull.renderOrder = 2;
  for (const k of PARTS) inner.add(P[k]);

  // glow sprite on the roof of the mouth (hard palate ≈ x 0, y -140, z 1478 mm)
  const tex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = x.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: '#BFF4FF', transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
  glow.scale.setScalar(70); glow.position.set(0, -140, 1478); inner.add(glow);
  const ICE = new THREE.Color('#9FE8FF'), WARM = new THREE.Color('#FF9A3C'), PAL = new THREE.Color('#F2A6B6'), ART = new THREE.Color('#E0263C');
  const tongue0 = P.tongue.position.clone();
  return {
    group: root, parts: P, glow,
    setWiden(k) { uW.value = 1.6 * k; artM.emissiveIntensity = 0.3 + 0.6 * k; },
    setCold(k) { palM.emissive.copy(PAL).lerp(ICE, k); palM.emissiveIntensity = 0.15 + 0.9 * k; glow.material.color.copy(ICE); glow.material.opacity = 0.95 * k; },
    setWarm(k) { palM.emissive.copy(ICE).lerp(WARM, k); glow.material.color.copy(ICE).lerp(WARM, k); },
    setNerves(k) { nerveM.emissiveIntensity = 0.15 + 2.6 * k; },
    setTongue(k) { P.tongue.position.copy(tongue0).add(new THREE.Vector3(0, 0, 9 * k)); },   // +z (mm) = up toward the palate
    setArteryColor(c) { artM.color.copy(c); artM.emissive.copy(c); },
    reset() { this.setWiden(0); this.setCold(0); this.setNerves(0); this.setTongue(0); artM.color.copy(ART); artM.emissive.copy(ART); brainM.emissiveIntensity = 0.16; },
    brainMat: brainM, boneMat: boneM,
  };
}
