// Gut "wakes up": travelling peristalsis rings along the colon (cecum → rectum), restless segmenting ripples in the
// small intestine, and a warm glow that travels down the colon toward the rectum. Subtle, anatomical, no cartoon.
//   const GM = gutMotion(BODY);           // BODY = bodyAnatomy(A, fit) with smallint + largeint loaded
//   every frame: GM.update(t, k)           // t = seconds, k = 0 (still gut) .. 1 (fully awake)
//   GM.mats.colon / GM.mats.small          // the two materials (colon gets its own; small = BODY.mats.gut)
import * as THREE from 'three';
import { organMat } from './anatomy_body.js';

// Colon centreline in BodyParts3D mm (x = patient left +, y = back +, z = up), cecum → ascending → transverse →
// descending → sigmoid → rectum. Fitted by mean-shift on largeint.obj (median wall distance 24 mm).
const COLON = [[-85, -115, 860], [-83, -118, 888], [-89, -119, 924], [-88, -120, 961], [-80, -125, 993], [-62, -138, 1014],
  [-34, -153, 1020], [3, -160, 1021], [38, -155, 1023], [62, -142, 1021], [78, -128, 1005], [88, -118, 977], [91, -113, 943],
  [84, -110, 908], [65, -106, 878], [39, -97, 859], [19, -83, 846], [8, -66, 828], [2, -48, 804], [0, -35, 780], [0, -30, 758]];

/** per-vertex arc parameter (0..1), vector to the tube axis and the axis tangent */
function colonAttrs(geo) {
  if (geo.attributes.aS) return;
  const P = COLON.map((p) => new THREE.Vector3(...p)), cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + P[i].distanceTo(P[i - 1]));
  const L = cum[cum.length - 1], pos = geo.attributes.position, n = pos.count;
  const aS = new Float32Array(n), aAx = new Float32Array(n * 3), aTg = new Float32Array(n * 3);
  const v = new THREE.Vector3(), ab = new THREE.Vector3(), q = new THREE.Vector3(), best = new THREE.Vector3(), tg = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i); let bd = 1e9, bs = 0;
    for (let j = 0; j < P.length - 1; j++) {
      ab.subVectors(P[j + 1], P[j]); const len2 = ab.lengthSq();
      const u = Math.min(1, Math.max(0, q.subVectors(v, P[j]).dot(ab) / len2));
      q.copy(P[j]).addScaledVector(ab, u); const d = q.distanceToSquared(v);
      if (d < bd) { bd = d; bs = (cum[j] + u * Math.sqrt(len2)) / L; best.copy(q); tg.copy(ab).normalize(); }
    }
    aS[i] = bs; aAx[i * 3] = best.x - v.x; aAx[i * 3 + 1] = best.y - v.y; aAx[i * 3 + 2] = best.z - v.z;
    aTg[i * 3] = tg.x; aTg[i * 3 + 1] = tg.y; aTg[i * 3 + 2] = tg.z;
  }
  geo.setAttribute('aS', new THREE.BufferAttribute(aS, 1));
  geo.setAttribute('aAx', new THREE.BufferAttribute(aAx, 3));
  geo.setAttribute('aTg', new THREE.BufferAttribute(aTg, 3));
  geo.userData.colonLen = L;
}

// colon: 3 contraction rings travelling cecum → rectum + a soft bolus bulge just ahead of each ring
const COLON_VS = /* glsl */`
attribute float aS; attribute vec3 aAx; attribute vec3 aTg;
uniform float uT, uK; varying float vGlow;
float ringC(float s) { float c = 0.5 + 0.5 * cos(6.2831853 * (s * 3.0 - uT * 0.32)); return pow(c, 10.0); }
float bulgeC(float s) { float c = 0.5 + 0.5 * cos(6.2831853 * (s * 3.0 - uT * 0.32) + 0.9); return pow(c, 6.0); }
float sq(float s) { return uK * (0.30 * ringC(s) - 0.10 * bulgeC(s)); }
`;
const COLON_BEGIN = /* glsl */`
#include <begin_vertex>
float sqv = sq(aS);
transformed += aAx * sqv;
float band = exp(-pow((aS - fract(uT * 0.2) * 1.15 + 0.05) / 0.05, 2.0));
vGlow = uK * (1.0 * band + 0.12 * ringC(aS));
`;
const COLON_NORMAL = /* glsl */`
#include <beginnormal_vertex>
{ float e = 0.004; float r = length(aAx);
  float dr = -r * (sq(aS + e) - sq(aS - e)) / (2.0 * e * ${'COLON_LEN'});   // d(radius)/d(arc mm)
  float sgn = dot(objectNormal, aAx) < 0.0 ? 1.0 : -1.0;                     // outer wall vs inner wall
  objectNormal = normalize(objectNormal - sgn * dr * 2.5 * aTg); }
`;
// small intestine: segmentation — a few travelling wave fields in mm space make short squeezing segments drift along
const SMALL_VS = /* glsl */`
uniform float uT, uK; varying float vGlow;
float segW(vec3 p) {
  float w = sin(dot(p, vec3(0.071, 0.020, 0.052)) - uT * 2.1) + sin(dot(p, vec3(-0.043, 0.061, 0.058)) - uT * 1.7 + 1.3)
          + sin(dot(p, vec3(0.055, -0.035, -0.066)) - uT * 2.6 + 2.1);
  return pow(clamp(w / 3.0 * 0.5 + 0.5, 0.0, 1.0), 4.0);
}
`;
const SMALL_BEGIN = /* glsl */`
#include <begin_vertex>
float cw = segW(position);
transformed -= objectNormal * uK * 4.0 * cw;
vGlow = uK * 0.35 * cw;
`;
const GLOW_FS = /* glsl */`
#include <emissivemap_fragment>
totalEmissiveRadiance += uGlowCol * vGlow;
`;

function hook(mat, vsHead, begin, normal, uni, key) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = vsHead + sh.vertexShader.replace('#include <begin_vertex>', begin);
    if (normal) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', normal);
    sh.fragmentShader = 'uniform vec3 uGlowCol; varying float vGlow;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', GLOW_FS);
  };
  mat.customProgramCacheKey = () => key;
}

/**
 * Animate the gut of a bodyAnatomy() (needs BODY.parts.gut built from smallint + largeint).
 * Returns { update(t, k), mats: { colon, small } }. k = 0 → static, untouched look; k = 1 → full peristalsis + glow.
 */
export function gutMotion(BODY, { glow = '#FF6A1E', glowColon = 1.8, glowSmall = 1.0 } = {}) {
  const gut = BODY.parts.gut; if (!gut) return { update() {}, mats: {} };
  // the two OBJ groups: the one with more vertices is the colon (largeint ≈ 51k verts, smallint ≈ 8k)
  const subs = gut.children.map((g) => { let n = 0; g.traverse((o) => { if (o.isMesh) n += o.geometry.attributes.position.count; }); return { g, n }; })
    .sort((a, b) => b.n - a.n);
  const U = { uT: { value: 0 }, uK: { value: 0 } };
  const colonU = { ...U, uGlowCol: { value: new THREE.Color(glow).multiplyScalar(glowColon) } };
  const smallU = { uT: U.uT, uK: U.uK, uGlowCol: { value: new THREE.Color(glow).multiplyScalar(glowSmall) } };
  const mats = {};
  if (subs[0]) {
    const colon = mats.colon = organMat('gut', { color: '#E3A08E', sheenColor: '#ffd8c8' });
    let L = 700;
    subs[0].g.traverse((o) => { if (o.isMesh) { colonAttrs(o.geometry); L = o.geometry.userData.colonLen || L; o.material = colon; } });
    hook(colon, COLON_VS, COLON_BEGIN, COLON_NORMAL.replace('COLON_LEN', L.toFixed(1)), colonU, 'gut-colon');
    BODY.mats.colon = colon;
  }
  if (subs[1]) {
    const small = mats.small = BODY.mats.gut;
    hook(small, SMALL_VS, SMALL_BEGIN, null, smallU, 'gut-small');
    small.needsUpdate = true;
  }
  const base = { colon: mats.colon?.emissiveIntensity ?? 0.2, small: mats.small?.emissiveIntensity ?? 0.2 };
  return {
    mats,
    update(t, k = 1) {
      U.uT.value = t; U.uK.value = k;
      // a slow, breathing warmth over the whole gut while it is active
      const br = 0.5 + 0.5 * Math.sin(t * 2.4);
      if (mats.colon) mats.colon.emissiveIntensity = base.colon + k * 0.1 * br;
      if (mats.small) mats.small.emissiveIntensity = base.small + k * 0.2 * (1 - br);
    },
  };
}
