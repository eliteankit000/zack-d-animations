// Beer props for the ZackD engine (alcohol video, 2026-11-10).
//   const G = beerGlass();  scene.add(G.group)
//   group origin = centre of the glass base, axis = +y. Real size: a 15 cm shaker pint, 8.6 cm across the rim.
//   G.setLevel(k)        0 = empty … 1 = full. The beer surface stays level with gravity when tilted (world-plane clip)
//                        and has a 1.3 cm foam head; it is clipped at the rim so sips look right.
//   G.update(t)          animates the rising bubbles (call every frame after placing the glass)
//   G.H, G.R, G.R0       height, rim radius, base radius (m); G.rimPoint(side) = world point on the rim
//   glassAtLips(G, lips, tilt, yaw)   put the rim edge facing the face on `lips`, tipped by `tilt` rad
//   Grip for H.holdR: G.GRIP (fingers wrap the glass body from its +x side, index finger on top).
import * as THREE from 'three';

const H = 0.15, R = 0.043, R0 = 0.031, WALL = 0.0028, BASE = 0.012;
const rAt = (y) => R0 + (R - R0) * (y / H);                       // outer radius at height y (straight taper)
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
function skipOverride(mesh) {                                     // see coffee_props.js: hide from AO/depth override passes
  const prevB = mesh.onBeforeRender, saved = new THREE.Matrix4(); let collapsed = false;
  mesh.onBeforeRender = function (r, s, c, g, mat, grp) { prevB.call(this, r, s, c, g, mat, grp); if (mat !== mesh.material) { saved.copy(mesh.matrixWorld); mesh.matrixWorld.copy(ZERO); collapsed = true; } };
  mesh.onAfterRender = function () { if (collapsed) { mesh.matrixWorld.copy(saved); collapsed = false; } };
}
const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// other drinks (chili video): beerGlass({ beer: '#F4F1EA', foam: '#FBFAF6', foamH: 0, opacity: 1, glow: 0.06, bubbles: false }) = milk;
// water = { beer: '#8FD3F4', foam: '#CDEFFF', foamH: 0, opacity: 0.32, glow: 0.05, bubbles: false }
export function beerGlass({ beer = '#B85A00', foam = '#FFF6E2', foamH = 0.012, opacity = 0.9, glow = 0.38, bubbles = true, topRough = 0.75 } = {}) {
  const group = new THREE.Group(); group.name = 'beerGlass';

  // ── glass: closed lathe (outer wall → rounded lip → inner wall → thick base) ──
  const P = [], v2 = (x, y) => P.push(new THREE.Vector2(Math.max(1e-4, x), y));
  v2(0, 0); v2(R0 - 0.003, 0); for (let i = 1; i <= 4; i++) { const a = i / 4 * Math.PI / 2; v2(R0 - 0.003 + Math.sin(a) * 0.003, 0.003 - Math.cos(a) * 0.003); }
  for (let i = 1; i <= 16; i++) { const y = 0.003 + (H - 0.0015 - 0.003) * i / 16; v2(rAt(y), y); }
  for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI; v2(R - WALL / 2 + Math.cos(a) * WALL / 2, H - 0.0015 + Math.sin(a) * 0.0015); }
  for (let i = 1; i <= 12; i++) { const y = H - 0.0015 - (H - 0.0015 - BASE) * i / 12; v2(rAt(y) - WALL, y); }
  v2(0, BASE);
  const geo = new THREE.LatheGeometry(P, 96); geo.computeVertexNormals();
  const glassM = new THREE.MeshPhysicalMaterial({ color: '#F4FBFF', roughness: 0.04, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.02,
    transparent: true, opacity: 0.06, envMapIntensity: 0.55, specularIntensity: 0.5, ior: 1.5, side: THREE.FrontSide, depthWrite: false });
  const glass = new THREE.Mesh(geo, glassM); glass.renderOrder = 8; group.add(glass);
  // a brighter fresnel shell so the silhouette and rim read against skin and sky
  const rimM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.FrontSide,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1. - abs(dot(vN, vV)), 3.0); gl_FragColor = vec4(vec3(1.0), 0.45 * f); }' });
  const shell = new THREE.Mesh(geo, rimM); shell.renderOrder = 9; group.add(shell); skipOverride(shell);

  // ── beer body: inner lathe, clipped above a world-level plane; top band = foam ──
  const lvl = { value: new THREE.Vector4(0, 1, 0, 1e9) }, rimU = { value: new THREE.Vector4(0, 1, 0, 1e9) };
  const BP = []; const b2 = (x, y) => BP.push(new THREE.Vector2(Math.max(1e-4, x), y));
  b2(0, BASE + 0.0004); for (let i = 0; i <= 16; i++) { const y = BASE + 0.0004 + (H - 0.002 - BASE) * i / 16; b2(rAt(y) - WALL - 0.0004, y); } b2(0, H - 0.002);
  const bGeo = new THREE.LatheGeometry(BP.slice().reverse(), 96); bGeo.computeVertexNormals();
  const beerM = new THREE.MeshPhysicalMaterial({ color: beer, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity,
    emissive: new THREE.Color(beer), emissiveIntensity: glow, side: THREE.DoubleSide, depthWrite: false });
  beerM.customProgramCacheKey = () => 'beer' + foamH;
  const foamC = new THREE.Color(foam);
  beerM.onBeforeCompile = (s) => {
    s.uniforms.uLvl = lvl; s.uniforms.uRim = rimU; s.uniforms.uFoam = { value: foamC };
    s.vertexShader = 'varying vec3 vWP;\n' + s.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = 'uniform vec4 uLvl; uniform vec4 uRim; uniform vec3 uFoam; varying vec3 vWP;\n' + s.fragmentShader
      .replace('void main() {', 'void main() {\n float hb = uLvl.w - dot(uLvl.xyz, vWP); if (hb < 0.0 || dot(uRim.xyz, vWP) > uRim.w) discard;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n float fm = ' + (foamH > 0 ? `1.0 - smoothstep(${(foamH - 0.0015).toFixed(4)}, ${(foamH + 0.0015).toFixed(4)}, hb)` : '0.0') + '; diffuseColor.rgb = mix(diffuseColor.rgb * (0.75 + 0.35 * smoothstep(0.0, 0.08, hb)), uFoam, fm); diffuseColor.a = mix(diffuseColor.a, 1.0, fm);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= (1.0 - fm);');
  };
  const beerMesh = new THREE.Mesh(bGeo, beerM); beerMesh.renderOrder = 6; group.add(beerMesh); skipOverride(beerMesh);
  // foam top: a level disc (ellipse when tilted), clipped at the rim plane
  const topM = new THREE.MeshPhysicalMaterial({ color: foam, roughness: topRough, sheen: 1, sheenColor: new THREE.Color('#ffffff'), side: THREE.DoubleSide,
    transparent: opacity < 0.9, opacity: opacity < 0.9 ? Math.min(1, opacity + 0.25) : 1 });
  topM.onBeforeCompile = (s) => {
    s.uniforms.uRim = rimU;
    s.vertexShader = 'varying vec3 vWP;\n' + s.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = 'uniform vec4 uRim; varying vec3 vWP;\n' + s.fragmentShader.replace('void main() {', 'void main() {\n if (dot(uRim.xyz, vWP) > uRim.w) discard;');
  };
  const top = new THREE.Mesh(new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2), topM); top.matrixAutoUpdate = false; top.renderOrder = 7; group.add(top); skipOverride(top);

  // rising bubbles (tiny bright specks inside the beer)
  const NB = 70, bub = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: '#FFE7B0', transparent: true, opacity: 0.75 }), NB);
  bub.renderOrder = 7; bub.frustumCulled = false; group.add(bub);
  const bs = []; for (let i = 0; i < NB; i++) bs.push([rnd(i) * 6.283, Math.sqrt(rnd(i + 99)) * 0.8, rnd(i + 7), 0.3 + rnd(i + 3) * 0.7, 0.0005 + rnd(i + 5) * 0.0006]);
  const bd = new THREE.Object3D();

  let level = 0.85; const q = new THREE.Quaternion(), ax = new THREE.Vector3(), hz = new THREE.Vector3(), pz = new THREE.Vector3(), c0 = new THREE.Vector3(), mw = new THREE.Matrix4();
  const UP = new THREE.Vector3(0, 1, 0), gs = new THREE.Vector3(), tmp = new THREE.Vector3();
  const surfY = () => BASE + (H - 0.004 - BASE) * level;
  const place = () => {
    group.updateWorldMatrix(true, false); group.getWorldQuaternion(q); group.getWorldScale(gs);
    ax.set(0, 1, 0).applyQuaternion(q); const cosT = Math.max(0.2, ax.y);
    hz.set(ax.x, 0, ax.z); if (hz.lengthSq() < 1e-8) hz.set(1, 0, 0); hz.normalize(); pz.crossVectors(hz, UP).normalize();
    c0.set(0, surfY(), 0); group.localToWorld(c0);
    lvl.value.set(0, 1, 0, c0.y);
    const r = (rAt(surfY()) - WALL) * gs.x;
    mw.makeBasis(hz.clone().multiplyScalar(r / cosT), UP.clone().multiplyScalar(gs.x), pz.clone().multiplyScalar(r)).setPosition(c0);
    top.matrixWorld.copy(mw);
    const rp = new THREE.Vector3(0, H - 0.002, 0); group.localToWorld(rp); rimU.value.set(ax.x, ax.y, ax.z, ax.dot(rp));
  };
  top.onBeforeRender = (() => { const prev = top.onBeforeRender; return function (...a) { place(); prev.apply(this, a); }; })();
  beerMesh.onBeforeRender = (() => { const prev = beerMesh.onBeforeRender; return function (...a) { place(); prev.apply(this, a); }; })();

  const api = {
    group, glass, beer: beerMesh, top, bubbles: bub, H, R, R0, BASE,
    GRIP: { hole: new THREE.Vector3(rAt(0.07) + 0.006, 0.07, 0.006), f: new THREE.Vector3(0, 0, -1), s: new THREE.Vector3(0, 1, 0) },
    setLevel(k) { level = THREE.MathUtils.clamp(k, 0, 1); beerMesh.visible = top.visible = level > 0.01; bub.visible = bubbles && level > 0.01; return api; },
    update(t) {
      const sy = surfY() - 0.016;
      for (let i = 0; i < NB; i++) { const [a, rr, ph, sp, s] = bs[i]; const y = BASE + 0.004 + ((ph + t * 0.18 * sp) % 1) * Math.max(0.001, sy - BASE - 0.004);
        const r = (rAt(y) - WALL - 0.003) * rr; bd.position.set(Math.cos(a) * r, y, Math.sin(a) * r); bd.scale.setScalar(s); bd.updateMatrix(); bub.setMatrixAt(i, bd.matrix); }
      bub.instanceMatrix.needsUpdate = true; return api;
    },
    rimPoint(side = new THREE.Vector3(0, 0, -1), out = new THREE.Vector3()) {
      tmp.copy(side).setY(0).normalize().multiplyScalar(R - WALL / 2); tmp.y = H; group.updateWorldMatrix(true, false); return out.copy(group.localToWorld(tmp));
    },
  };
  api.setLevel(0.85); api.update(0);
  return api;
}

/** place the glass so its rim edge facing the face touches `lips`, tipped toward the face by `tilt` rad (0 upright, ~1.0 a sip) */
export function glassAtLips(G, lips, tilt = 0.8, yaw = 0) {
  const g = G.group; g.rotation.set(-tilt, yaw, 0, 'XYZ'); g.position.set(0, 0, 0); g.updateMatrixWorld(true);
  const lip = G.rimPoint(new THREE.Vector3(Math.sin(yaw), 0, -Math.cos(yaw)));
  g.position.copy(lips).sub(lip); g.updateMatrixWorld(true);
}
