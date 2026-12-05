// Deep Dive sets: each returns { scene, update(t) } built around the origin; people stand on y = 0, facing +z.
import * as THREE from 'three';
import { rbox, ellipsoid, capsule, smin, sphere, mesh, rgb, noise3 } from './sdf.js';
import { lightRig } from './engine.js';
import { organMat } from './anatomy_body.js';

const detRand = (i) => { const x = Math.sin(i * 91.7 + 13.1) * 43758.5; return x - Math.floor(x); };
const std = (color, rough = 0.7, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
function canvasTex(w, h, draw, rep = [1, 1]) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = 8; return t; }
const shadowed = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
function sdfMesh(f, b, step, mat) { return shadowed(new THREE.Mesh(mesh(f, b, step), mat)); }

// ═════════════════════════ ZACKD STUDIO VOID (seamless sky-blue, real HDRI light) ═════════════════════════
/** the playbook's main look: a seamless sky-blue void, soft key from the upper left, cool rim, HDRI reflections.
 *  env = PMREM texture (A.env.studio). col = background colour (topic colour: blue default, white for dental, ...) */
export function studioVoid(env, col = '#62C6F2') {
  const scene = new THREE.Scene(); scene.environment = env; scene.environmentIntensity = 0.85;
  const top = new THREE.Color(col).offsetHSL(0, 0.02, 0.1), bot = new THREE.Color(col).offsetHSL(0, -0.05, -0.06);
  scene.background = canvasTex(16, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#' + top.getHexString()); gr.addColorStop(1, '#' + bot.getHexString()); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  scene.background.wrapS = scene.background.wrapT = THREE.ClampToEdgeWrapping; scene.background.repeat.set(1, 1);
  const key = new THREE.DirectionalLight('#FFF1E0', 2.4); key.position.set(-1.6, 3.2, 2.6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 8; key.shadow.bias = -0.0003; key.shadow.normalBias = 0.01;
  Object.assign(key.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1, near: 0.1, far: 10 }); key.target.position.set(0, 1.6, 0); scene.add(key, key.target);
  const rim = new THREE.DirectionalLight('#D8F0FF', 1.8); rim.position.set(2.2, 2.4, -2.2); scene.add(rim);
  const fill = new THREE.DirectionalLight('#BFE6FF', 0.5); fill.position.set(2, 1.2, 2.5); scene.add(fill);
  return { scene, key, rim };
}

/** the scanned head (Lee Perry-Smith, CC BY 3.0, Infinite Realities). Returns { group, skin (mesh), xray (mesh), bounds }
 *  group origin = centre of the head; the face looks along +z. setXray(k 0..1) cross-fades skin → glass. */
export function scanHead(gltf, col, nrm, xmat) {
  const src = gltf.scene.getObjectByProperty('type', 'Mesh'), geo = src.geometry.clone();
  geo.computeBoundingBox(); const bb = geo.boundingBox, c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
  const s = 0.36 / sz.y; geo.translate(-c.x, -c.y, -c.z); geo.scale(s, s, s);                    // bust ~36 cm (crown to chest)
  col.colorSpace = THREE.SRGBColorSpace;
  const skinM = new THREE.MeshPhysicalMaterial({ map: col, normalMap: nrm, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.52, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffc7b0'), clearcoat: 0.08, clearcoatRoughness: 0.6, transparent: true });
  const g = new THREE.Group(), skin = new THREE.Mesh(geo, skinM); skin.castShadow = true; skin.receiveShadow = true; g.add(skin);
  const xray = new THREE.Mesh(geo, xmat); xray.visible = false; g.add(xray);
  geo.computeBoundingBox();
  return { group: g, skin, xray, bounds: geo.boundingBox.clone(),
    setXray(k) { skin.visible = k < 0.999; skinM.opacity = 1 - k; skinM.depthWrite = k < 0.5; xray.visible = k > 0.001; xmat.uniforms.uS.value = k; } };
}

// ═════════════════════════ KITCHEN (warm low sun through a window) ═════════════════════════
export function kitchen(E) {
  const scene = new THREE.Scene(); scene.environment = E.envMap; scene.environmentIntensity = 0.3;
  scene.background = new THREE.Color('#E8DCCB'); scene.fog = new THREE.Fog('#E8DCCB', 8, 20);
  const planks = canvasTex(1024, 1024, (g, w, h) => { for (let i = 0; i < 8; i++) { const l = 150 + (i * 37) % 30; g.fillStyle = `rgb(${l + 20},${l - 18},${l - 60})`; g.fillRect(0, i * h / 8, w, h / 8); g.fillStyle = 'rgba(60,35,15,0.35)'; g.fillRect(0, i * h / 8, w, 3); for (let k = 0; k < 40; k++) { const s = i * 40 + k; g.fillStyle = 'rgba(80,50,25,0.08)'; g.fillRect(detRand(s) * w, i * h / 8 + detRand(s + 97) * h / 8, 120 + detRand(s + 211) * 200, 2); } } }, [6, 6]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), std('#ffffff', 0.55, { map: planks })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const wallM = std('#EFE3D0', 0.9), back = shadowed(new THREE.Mesh(new THREE.BoxGeometry(14, 4, 0.2), wallM)); back.position.set(0, 2, -2.2); scene.add(back);
  const side = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.2, 4, 8), wallM)); side.position.set(-3, 2, 1.5); scene.add(side);
  // window in the back wall: bright sky panel + frame
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.3), new THREE.MeshBasicMaterial({ color: new THREE.Color('#DDEEFF').multiplyScalar(1.6) })); sky.position.set(1.3, 2.05, -2.09); scene.add(sky);
  const frM = std('#FFFFFF', 0.4); for (const [w, h, x, y] of [[1.75, 0.08, 1.3, 2.74], [1.75, 0.08, 1.3, 1.36], [0.08, 1.4, 0.42, 2.05], [0.08, 1.4, 2.18, 2.05], [0.05, 1.3, 1.3, 2.05]]) { const b = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), frM)); b.position.set(x, y, -2.05); scene.add(b); }
  // counter run with rounded doors, worktop, sink, kettle, plant
  const cab = std('#5F8F7E', 0.55), top = new THREE.MeshPhysicalMaterial({ color: '#F2EEE6', roughness: 0.25, clearcoat: 0.6 });
  const run = sdfMesh((p) => rbox(p, [0, 0.45, 0], [1.6, 0.45, 0.32], 0.03), [[-1.7, -0.02, -0.4], [1.7, 0.94, 0.4]], 0.02, cab); run.position.set(0.2, 0, -1.75); scene.add(run);
  for (let i = 0; i < 5; i++) { const d = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.7, 0.02), std('#6FA08E', 0.5))); d.position.set(-1.05 + i * 0.63, 0.47, -1.42); scene.add(d); const k = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 8), std('#E2C27A', 0.3, { metalness: 0.8 })); k.position.set(-0.83 + i * 0.63, 0.72, -1.4); scene.add(k); }
  const wt = shadowed(new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.05, 0.72), top)); wt.position.set(0.2, 0.93, -1.75); scene.add(wt);
  const kettle = sdfMesh((p) => smin(ellipsoid(p, [0, 0.12, 0], [0.11, 0.12, 0.11]), capsule(p, [0.09, 0.12, 0], [0.17, 0.2, 0], 0.018), 0.03), [[-0.15, -0.02, -0.15], [0.22, 0.28, 0.15]], 0.008, new THREE.MeshPhysicalMaterial({ color: '#D9534F', roughness: 0.3, clearcoat: 1 })); kettle.position.set(-0.9, 0.95, -1.7); scene.add(kettle);
  const pot = sdfMesh((p) => capsule(p, [0, 0, 0], [0, 0.16, 0], 0.09, 0.11), [[-0.13, -0.1, -0.13], [0.13, 0.28, 0.13]], 0.01, std('#C8734A', 0.6)); pot.position.set(1.5, 1.04, -1.7); scene.add(pot);
  for (let i = 0; i < 9; i++) { const l = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), std('#5E9A50', 0.6))); l.scale.set(0.6, 1.6, 0.4); l.position.set(1.5 + Math.sin(i * 2.4) * 0.08, 1.33 + (i % 3) * 0.04, -1.7 + Math.cos(i * 2.4) * 0.08); l.rotation.z = Math.sin(i * 2.4) * 0.7; scene.add(l); }
  const L = lightRig(scene, { key: '#FFD9AE', keyI: 4.2, keyPos: [2.6, 3.2, -4], target: [0.3, 0.8, 0], rimCol: '#CFE0FF', rimI: 1.2, hemiI: 0.75, shadowBox: 3.2 });
  const fill = new THREE.DirectionalLight('#FFF1E2', 1.1); fill.position.set(-1, 2.5, 4); scene.add(fill);
  return { scene, lights: L, update() {} };
}

// ═════════════════════════ X-RAY STAGE ═════════════════════════
/** glass x-ray body material: cyan fresnel edges, transparent middle */
export function xrayMaterial(color = '#4FD1E8', strength = 1) {
  return new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(color) }, uS: { value: strength } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 uCol; uniform float uS; varying vec3 vN; varying vec3 vV; void main(){ vec3 n = vN / max(length(vN), 1e-5); vec3 v = vV / max(length(vV), 1e-5); float f = pow(clamp(1.0 - abs(dot(n, v)), 0.0, 1.0), 2.2); vec3 c = uCol * (0.06 + f * 1.6) * uS; if (any(isnan(c))) c = vec3(0.0); gl_FragColor = vec4(max(c, vec3(0.0)), 1.0); }',
  });
}
/** see-through glass for x-ray on a LIGHT background (video 09 look): white-cyan fresnel rim, normal blending.
 *  Same uniforms as xrayMaterial (uCol, uS) so shots can recolour it the same way. */
export function glassMaterial(color = '#E9FBFF', strength = 1) {
  return new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(color) }, uS: { value: strength } }, transparent: true, depthWrite: false,
    // skinning-aware (works on the rigged hero, which ShaderMaterial gets USE_SKINNING for automatically)
    vertexShader: '#include <common>\n#include <skinning_pars_vertex>\nvarying vec3 vN; varying vec3 vV; void main(){\n#include <beginnormal_vertex>\n#include <skinbase_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>\n vec4 mv = modelViewMatrix * vec4(transformed, 1.0); vN = normalize(normalMatrix * objectNormal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 uCol; uniform float uS; varying vec3 vN; varying vec3 vV; void main(){ vec3 n = vN / max(length(vN), 1e-5); vec3 v = vV / max(length(vV), 1e-5); float f = pow(clamp(1.0 - abs(dot(n, v)), 0.0, 1.0), 2.0); float a = clamp((0.08 + 0.85 * f) * uS, 0.0, 1.0); gl_FragColor = vec4(uCol * (0.85 + 0.35 * f), a); }',
  });
}
export function xrayStage(E) {
  const scene = new THREE.Scene();
  scene.background = canvasTex(64, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0B1A30'); gr.addColorStop(1, '#03070F'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  scene.add(new THREE.HemisphereLight('#9FD9FF', '#05080F', 0.6));
  const k = new THREE.DirectionalLight('#DDF4FF', 2.2); k.position.set(2, 3, 3); scene.add(k);
  const grid = new THREE.GridHelper(20, 40, '#1F6F88', '#123A4A'); grid.material.transparent = true; grid.material.opacity = 0.35; scene.add(grid);
  return { scene, update() {} };
}
/** bones + organs to put inside a Human's torso (add to human.spine). Returns { group, stomach, heart } */
export function insides() {
  const g = new THREE.Group();
  const bone = new THREE.MeshStandardMaterial({ color: '#E6F7FF', emissive: '#7FDDF2', emissiveIntensity: 0.28, roughness: 0.4 });
  const spineGeo = new THREE.CylinderGeometry(0.018, 0.02, 0.03, 16);
  for (let i = 0; i < 17; i++) { const v = new THREE.Mesh(spineGeo, bone); v.position.set(0, -0.05 + i * 0.034, -0.085 + Math.sin(i / 16 * Math.PI) * 0.015); g.add(v); }
  for (let i = 0; i < 9; i++) { const r = 0.12 + Math.sin(Math.min(1, i / 4) * 1.4) * 0.05 - (i > 5 ? (i - 5) * 0.012 : 0); const rib = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0085, 8, 48, Math.PI * 1.55), bone); rib.rotation.set(Math.PI / 2 + 0.3, 0, Math.PI * 0.725); rib.scale.set(1.2, 0.85, 1); rib.position.set(0, 0.47 - i * 0.04, -0.02); g.add(rib); }
  const sternum = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.18, 6, 12), bone); sternum.position.set(0, 0.33, 0.1); g.add(sternum);
  for (const s of [-1, 1]) { const cl = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.14, 6, 12), bone); cl.rotation.z = Math.PI / 2 + s * 0.15; cl.position.set(s * 0.09, 0.47, 0.06); g.add(cl); }
  const pelvis = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 10, 40, Math.PI), bone); pelvis.rotation.x = Math.PI / 2 + 0.6; pelvis.position.set(0, -0.06, 0); g.add(pelvis);
  const organ = (col) => new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.3, emissive: col, emissiveIntensity: 0.18 });
  const stomach = new THREE.Mesh(mesh((p) => { let d = capsule(p, [-0.02, 0.1, 0], [-0.07, 0.02, 0.01], 0.045, 0.06); d = smin(d, capsule(p, [-0.07, 0.02, 0.01], [0.03, -0.03, 0.02], 0.06, 0.045), 0.04); d = smin(d, capsule(p, [0.03, -0.03, 0.02], [0.07, 0.02, 0.02], 0.045, 0.028), 0.03); return smin(d, capsule(p, [-0.02, 0.1, 0], [-0.01, 0.2, -0.02], 0.016), 0.02); }, [[-0.15, -0.11, -0.09], [0.13, 0.24, 0.1]], 0.005), organ('#E87A8C'));
  stomach.position.set(0.03, 0.14, 0.02); g.add(stomach);
  const heart = new THREE.Mesh(mesh((p) => smin(smin(sphere(p, [-0.018, 0.02, 0], 0.035), sphere(p, [0.018, 0.02, 0], 0.035), 0.02), ellipsoid(p, [0, -0.02, 0], [0.04, 0.05, 0.035]), 0.03), [[-0.07, -0.08, -0.06], [0.07, 0.07, 0.06]], 0.004), organ('#D62839'));
  heart.position.set(0.025, 0.36, 0.03); heart.rotation.z = -0.4; g.add(heart);
  const lungs = [];
  for (const s of [-1, 1]) { const lung = new THREE.Mesh(mesh((p) => ellipsoid(p, [0, 0, 0], [0.06, 0.11, 0.07]), [[-0.08, -0.13, -0.09], [0.08, 0.13, 0.09]], 0.008), new THREE.MeshPhysicalMaterial({ color: '#F2A3AE', roughness: 0.6, transparent: true, opacity: 0.45, emissive: '#F2A3AE', emissiveIntensity: 0.1 })); lung.position.set(s * 0.085, 0.36, 0); g.add(lung); lungs.push(lung); }
  g.position.y = 0.04; return { group: g, stomach, heart, lungs };
}

// ═════════════════════════ X-RAY HEAD (add to a Human's .head) ═════════════════════════
/** skull, brain, arteries (can widen), nerves, palate, tongue, an ice-cream bite. Coordinates are in head space
 *  (head origin at the neck; brain centre ≈ [0, 0.165, -0.01]; mouth ≈ [0, 0.04, 0.07]).
 *  Returns { group, brain, skull, palate, tongue, bite, setWiden(k 0..1), setCold(k), setNerves(k), setWarm(k) } */
export function headInsides() {
  const g = new THREE.Group();
  const organ = (col, ei = 0.18) => new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.3, emissive: col, emissiveIntensity: ei });
  const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), xrayMaterial('#CFF6FF', 0.75)); skull.scale.set(0.1, 0.112, 0.108); skull.position.set(0, 0.165, -0.008); g.add(skull);
  const jawPts = []; for (let i = 0; i <= 24; i++) { const a = -Math.PI * 0.42 + i / 24 * Math.PI * 0.84; jawPts.push(new THREE.Vector3(Math.sin(a) * 0.072, 0.012 - Math.cos(a) * 0.01, 0.0 + Math.cos(a) * 0.075)); }
  const jaw = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(jawPts), 40, 0.007, 8), new THREE.MeshStandardMaterial({ color: '#E6F7FF', emissive: '#7FDDF2', emissiveIntensity: 0.3, roughness: 0.4 })); g.add(jaw);
  const brain = new THREE.Mesh(mesh((p) => {
    let d = ellipsoid(p, [0, 0.168, -0.012], [0.086, 0.07, 0.096]);
    d = smin(d, ellipsoid(p, [0, 0.12, -0.07], [0.05, 0.03, 0.035]), 0.03);                 // cerebellum
    d += 0.0035 * Math.sin(p[0] * 120 + 3 * noise3(p[0] * 40, p[1] * 40, p[2] * 40)) * Math.sin(p[2] * 110) + 0.0025 * noise3(p[0] * 70, p[1] * 70, p[2] * 70);
    return p[1] > 0.13 ? Math.max(d, 0.0035 - Math.abs(p[0])) : d;                            // split between the two halves
  }, [[-0.1, 0.08, -0.12], [0.1, 0.25, 0.1]], 0.003), organ('#F2A0B4', 0.22));
  g.add(brain);
  // arteries: carotids up the neck → the circle at the base of the brain → front (anterior) and side branches
  const curves = [];
  for (const s of [-1, 1]) {
    curves.push([[s * 0.03, -0.07, 0.0], [s * 0.026, 0.02, 0.012], [s * 0.016, 0.085, 0.022], [s * 0.006, 0.1, 0.045], [s * 0.006, 0.15, 0.075], [s * 0.006, 0.21, 0.07], [s * 0.006, 0.245, 0.02], [s * 0.006, 0.24, -0.05]]);
    curves.push([[s * 0.016, 0.085, 0.022], [s * 0.05, 0.11, 0.015], [s * 0.075, 0.15, -0.005], [s * 0.08, 0.19, -0.04]]);
  }
  const art = organ('#E0263C', 0.35), LEV = 8, artMeshes = [];
  curves.forEach((c) => {
    const cv = new THREE.CatmullRomCurve3(c.map((v) => new THREE.Vector3(...v))), geos = [];
    for (let l = 0; l < LEV; l++) geos.push(new THREE.TubeGeometry(cv, 64, 0.0032 * (1 + l / (LEV - 1) * 1.3), 10));
    const m = new THREE.Mesh(geos[0], art); m.userData.geos = geos; g.add(m); artMeshes.push(m);
  });
  // small vessels just above the palate (they get chilled first)
  const small = new THREE.MeshPhysicalMaterial({ color: '#E0263C', roughness: 0.35, clearcoat: 0.8, emissive: '#E0263C', emissiveIntensity: 0.35 });
  for (const s of [-1, 1]) { const cv = new THREE.CatmullRomCurve3([[s * 0.016, 0.075, 0.0], [s * 0.014, 0.068, 0.04], [s * 0.012, 0.066, 0.085]].map((v) => new THREE.Vector3(...v))); g.add(new THREE.Mesh(new THREE.TubeGeometry(cv, 30, 0.0028, 8), small)); }
  // nerves (yellow): from the side of the head to the forehead and down to the palate
  const nerveM = new THREE.MeshStandardMaterial({ color: '#FFD84A', emissive: '#FFC21A', emissiveIntensity: 0.2, roughness: 0.4 });
  for (const s of [-1, 1]) for (const c of [[[s * 0.045, 0.085, -0.01], [s * 0.05, 0.13, 0.06], [s * 0.035, 0.2, 0.098]], [[s * 0.045, 0.085, -0.01], [s * 0.03, 0.075, 0.03], [s * 0.02, 0.068, 0.07]]]) {
    const cv = new THREE.CatmullRomCurve3(c.map((v) => new THREE.Vector3(...v))); g.add(new THREE.Mesh(new THREE.TubeGeometry(cv, 30, 0.0019, 6), nerveM));
  }
  const palate = new THREE.Mesh(mesh((p) => rbox(p, [0, 0, 0], [0.034, 0.005, 0.045], 0.005), [[-0.045, -0.012, -0.055], [0.045, 0.012, 0.055]], 0.003), organ('#F4B6C2', 0.25));
  palate.position.set(0, 0.06, 0.05); g.add(palate);
  const tongue = new THREE.Mesh(mesh((p) => ellipsoid(p, [0, 0, 0], [0.03, 0.012, 0.05]), [[-0.04, -0.02, -0.06], [0.04, 0.02, 0.06]], 0.003), organ('#E8788E', 0.2));
  tongue.position.set(0, 0.03, 0.045); g.add(tongue);
  const bite = new THREE.Mesh(new THREE.SphereGeometry(0.016, 24, 16), new THREE.MeshPhysicalMaterial({ color: '#FFE3EC', roughness: 0.3, clearcoat: 1, emissive: '#FFD0E0', emissiveIntensity: 0.35 }));
  bite.position.set(0, 0.043, 0.07); bite.scale.set(1.2, 0.7, 1); g.add(bite);
  // a soft glow sprite on the palate (cold = icy white-cyan, warm = orange)
  const glowTex = canvasTex(128, 128, (c, w, h) => { const r = c.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = r; c.fillRect(0, 0, w, h); });
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#BFF4FF', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); glow.position.set(0, 0.062, 0.05); glow.scale.setScalar(0.12); g.add(glow);
  const ICE = new THREE.Color('#9FE8FF'), RED = new THREE.Color('#E0263C'), PAL = new THREE.Color('#F4B6C2'), WARM = new THREE.Color('#FF9A3C');
  return {
    group: g, brain, skull, palate, tongue, bite, glow, arteries: artMeshes, artMat: art,
    setWiden(k) { const l = Math.round(Math.max(0, Math.min(1, k)) * (LEV - 1)); artMeshes.forEach((m) => (m.geometry = m.userData.geos[l])); art.emissiveIntensity = 0.35 + 0.5 * k; },
    setCold(k) { small.color.copy(RED).lerp(ICE, k); small.emissive.copy(RED).lerp(ICE, k); palate.material.emissive.copy(PAL).lerp(ICE, k); palate.material.emissiveIntensity = 0.25 + 0.6 * k; glow.material.color.copy(ICE); glow.material.opacity = 0.9 * k; },
    setWarm(k) { palate.material.emissive.copy(ICE).lerp(WARM, k); small.color.copy(ICE).lerp(RED, k); small.emissive.copy(ICE).lerp(RED, k); glow.material.color.copy(ICE).lerp(WARM, k); },
    setNerves(k) { nerveM.emissiveIntensity = 0.2 + 2.2 * k; },
  };
}

// ═════════════════════════ ICE-CREAM CONE (prop) ═════════════════════════
/** upright cone, origin at the bottom tip; ~0.2 tall. Place it each frame at a hand's world position. */
export function iceCream() {
  const g = new THREE.Group();
  const waffle = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#D9A15A'; c.fillRect(0, 0, w, h); c.strokeStyle = '#A8702F'; c.lineWidth = 7; for (let i = -w; i < w * 2; i += 40) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.stroke(); c.beginPath(); c.moveTo(i, h); c.lineTo(i + h, 0); c.stroke(); } }, [2, 2]);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.13, 32, 1, true), new THREE.MeshStandardMaterial({ map: waffle, roughness: 0.8, side: THREE.DoubleSide })); cone.rotation.x = Math.PI; cone.position.y = 0.065; cone.castShadow = true; g.add(cone);
  const cream = (col, y, r) => { const m = new THREE.Mesh(mesh((p) => { let d = sphere(p, [0, 0, 0], r); d += 0.004 * noise3(p[0] * 60, p[1] * 60, p[2] * 60); return smin(d, capsule(p, [r * 0.6, -r * 0.3, r * 0.4], [r * 0.65, -r * 0.9, r * 0.45], r * 0.18), 0.01); }, [[-r - 0.01, -r - 0.02, -r - 0.01], [r + 0.01, r + 0.01, r + 0.01]], 0.003), new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.45, clearcoat: 0.4, sheen: 0.5, sheenColor: new THREE.Color('#ffffff') })); m.position.y = y; m.castShadow = true; g.add(m); return m; };
  cream('#F7B6C8', 0.14, 0.046); cream('#FFF4E2', 0.19, 0.038);
  return g;
}

// ═════════════════════════ BLOOD VESSEL (macro) ═════════════════════════
export function vessel(E) {
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#2A0508'); scene.fog = new THREE.FogExp2('#3A070C', 0.09);
  const tubeGeo = new THREE.CylinderGeometry(1.6, 1.6, 40, 160, 320, true); const pos = tubeGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), a = Math.atan2(z, x), n = 1 + 0.07 * noise3(Math.cos(a) * 3, y * 0.6, Math.sin(a) * 3) + 0.025 * noise3(Math.cos(a) * 9, y * 2.2, Math.sin(a) * 9) + 0.015 * Math.sin(y * 3 + a * 5); pos.setXYZ(i, x * n, y, z * n); }
  tubeGeo.computeVertexNormals();
  // wall: wet tissue with a cobblestone (endothelium) micro-normal, tiled along the tube
  const wm = organMat('artery', { color: '#A3162A', emissive: '#4A0812', ei: 0.45, n: 'lobule', ns: 0.7, roughness: 0.28 }); wm.side = THREE.BackSide;
  wm.normalMap = wm.normalMap.clone(); wm.normalMap.repeat.set(10, 60); wm.normalMap.needsUpdate = true;
  const wall = new THREE.Mesh(tubeGeo, wm); wall.rotation.x = Math.PI / 2; scene.add(wall);
  // red blood cell: a true biconcave disc (thick rim, dimpled middle), one closed lathe
  const prof = [], R = 0.32;
  for (let i = 0; i <= 40; i++) { const r = i / 40 * R, t = r / R; prof.push(new THREE.Vector2(Math.max(1e-4, r), 0.048 * Math.sqrt(Math.max(0, 1 - t * t)) * (0.32 + 2.0 * t * t - 1.12 * t * t * t * t))); }
  for (let i = 40; i >= 0; i--) { const p = prof[i]; prof.push(new THREE.Vector2(p.x, -p.y)); }
  const cellGeo = new THREE.LatheGeometry(prof, 64); cellGeo.computeVertexNormals();
  const rbc = new THREE.MeshPhysicalMaterial({ color: '#C8142C', roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.18, emissive: '#4C0410', emissiveIntensity: 0.45, side: THREE.DoubleSide, sheen: 0.7, sheenRoughness: 0.4, sheenColor: new THREE.Color('#ff7a8a') });
  const N = 70, inst = new THREE.InstancedMesh(cellGeo, rbc, N * 2), seeds = [];
  for (let i = 0; i < N; i++) seeds.push([detRand(i * 5) * Math.PI * 2, 0.45 + detRand(i * 5 + 1) * 0.85, detRand(i * 5 + 2) * 26, detRand(i * 5 + 3) * 6, detRand(i * 5 + 4) * 6]);
  scene.add(inst);
  // a few white blood cells (bumpy, pale) and platelets (small pale discs)
  const wbcGeo = new THREE.IcosahedronGeometry(0.28, 5); { const p = wbcGeo.attributes.position; for (let i = 0; i < p.count; i++) { const v0 = new THREE.Vector3().fromBufferAttribute(p, i); const k = 1 + 0.12 * noise3(v0.x * 14, v0.y * 14, v0.z * 14); p.setXYZ(i, v0.x * k, v0.y * k, v0.z * k); } wbcGeo.computeVertexNormals(); }
  const wbc = new THREE.InstancedMesh(wbcGeo, new THREE.MeshPhysicalMaterial({ color: '#F1E6EA', roughness: 0.45, clearcoat: 0.6, sheen: 0.8, sheenColor: new THREE.Color('#ffffff'), emissive: '#3a2a2e', emissiveIntensity: 0.3 }), 3); scene.add(wbc);
  const plt = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 16, 10), new THREE.MeshPhysicalMaterial({ color: '#E8D79E', roughness: 0.4, sheen: 0.5, emissive: '#3a3010', emissiveIntensity: 0.3 }), 40); scene.add(plt);
  const wseeds = [0, 1, 2].map((i) => [i * 2.1, 0.7 + i * 0.25, 4 + i * 9]), pseeds = Array.from({ length: 40 }, (_, i) => [rand(i) * 6.28, 0.3 + rand(i + 40) * 1.1, rand(i + 80) * 26]);
  function rand(i) { const x = Math.sin(i * 91.7 + 13.1) * 43758.5; return x - Math.floor(x); }
  const l2 = new THREE.PointLight('#FF8A70', 10, 7, 1.8); scene.add(l2);
  const NB = 60, bub = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 20, 14), new THREE.MeshPhysicalMaterial({ color: '#CFE3EA', roughness: 0.1, transparent: true, opacity: 0.55, emissive: '#7FA6B4', emissiveIntensity: 0.35 }), NB); bub.count = 0; scene.add(bub);
  const bseeds = []; for (let i = 0; i < NB; i++) bseeds.push([detRand(300 + i * 4) * Math.PI * 2, 0.3 + detRand(300 + i * 4 + 1) * 1.0, detRand(300 + i * 4 + 2) * 24, 0.4 + detRand(300 + i * 4 + 3) * 1.2]);
  const RED = new THREE.Color('#D8243A'), DARK = new THREE.Color('#5E0E1C');
  // "cold" look (brain freeze): vessel walls and fog shift toward icy blue-violet, bubbles become ice crystals
  const WALL = new THREE.Color('#B8283A'), WALLE = new THREE.Color('#5A0A14'), FOG = new THREE.Color('#3A070C'), BG = new THREE.Color('#2A0508');
  const COLDW = new THREE.Color('#7A5C9A'), COLDE = new THREE.Color('#1E3A66'), COLDF = new THREE.Color('#1A2A48'), COLDC = new THREE.Color('#9AB8E8');
  const l1 = new THREE.PointLight('#FFB0A0', 32, 14, 1.4); scene.add(l1); scene.add(new THREE.HemisphereLight('#FF6B6B', '#300308', 0.9));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(0.5, 0.5, 0.5);
  return {
    scene, light: l1,
    /** co2 0..1 fills the vessel with grey CO2 bubbles; dark 0..1 turns the cells from bright to dark red (less oxygen) */
    update(t, camZ = 0, co2 = 0, dark = 0, cold = 0) {
      rbc.color.copy(RED).lerp(DARK, dark).lerp(COLDC, cold * 0.55);
      wall.material.color.copy(WALL).lerp(COLDW, cold); wall.material.emissive.copy(WALLE).lerp(COLDE, cold);
      scene.fog.color.copy(FOG).lerp(COLDF, cold); scene.background.copy(BG).lerp(COLDF, cold * 0.8);
      bub.material.color.set(cold > 0 ? '#F2FCFF' : '#CFE3EA');
      bub.count = Math.floor(NB * co2);
      for (let i = 0; i < bub.count; i++) { const [a, r, z0, sz] = bseeds[i]; v.set(Math.cos(a + t * 0.2) * r, Math.sin(a + t * 0.2) * r + Math.sin(t * 2 + i) * 0.05, camZ - 1.5 - ((z0 + t * 1.8) % 24)); q.identity(); sc.setScalar(sz); m.compose(v, q, sc); bub.setMatrixAt(i, m); }
      bub.instanceMatrix.needsUpdate = true; sc.setScalar(0.5);
      l1.position.set(0.2, 0.3, camZ - 3.5);
      inst.count = N;
      seeds.forEach(([a, r, z0, rx, ry], i) => {
        const z = camZ - 2.2 - ((z0 + t * 2.2) % 26); e.set(rx + t * 0.6, ry + t * 0.4, 0); q.setFromEuler(e); v.set(Math.cos(a + t * 0.1) * r, Math.sin(a + t * 0.1) * r, z);
        sc.setScalar(0.42 + 0.18 * ((i * 37) % 10) / 10); m.compose(v, q, sc); inst.setMatrixAt(i, m);
      });
      inst.instanceMatrix.needsUpdate = true; sc.setScalar(1);
      sc.setScalar(0.6); wseeds.forEach(([a, r, z0], i) => { v.set(Math.cos(a + t * 0.05) * r, Math.sin(a + t * 0.05) * r, camZ - 2 - ((z0 + t * 1.4) % 26)); q.setFromEuler(e.set(t * 0.3 + i, t * 0.2, 0)); m.compose(v, q, sc); wbc.setMatrixAt(i, m); });
      wbc.instanceMatrix.needsUpdate = true; wbc.material.color.set(cold > 0 ? '#E8F4FF' : '#F1E6EA');
      sc.setScalar(1); pseeds.forEach(([a, r, z0], i) => { v.set(Math.cos(a + t * 0.15) * r, Math.sin(a + t * 0.15) * r, camZ - 1.2 - ((z0 + t * 2.6) % 26)); q.identity(); m.compose(v, q, sc); plt.setMatrixAt(i, m); });
      plt.instanceMatrix.needsUpdate = true;
      l2.position.set(-0.5, -0.4, camZ - 1.2);
      wm.normalMap.offset.set(0, t * 0.02);
    },
  };
}
