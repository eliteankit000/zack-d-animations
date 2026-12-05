/**
 * GeometryGenerator.ts
 * High-precision parametric and procedural 3D geometry builders:
 * - Beveled extrusions & involute spur gears
 * - Thick-walled lathe vessels
 * - Eroded geological rocks
 * - Multi-branch botanical trees & foliage clusters
 * - Anatomical / scientific organs & double-helix structures
 * - Automatic UV verification & LOD mesh builder
 */

import * as THREE from 'three';
import { fbm3D, hashFloat } from '../core/DeterministicRuntime.js';

/** Generate a precision beveled involute-style spur gear geometry with bore and spoke cutouts. */
export function createGearGeometry(
  pitchRadius = 0.25,
  teeth = 18,
  thickness = 0.045,
  boreRadius = 0.055,
  bevel = 0.004
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const addendum = (pitchRadius * 2.1) / teeth;
  const dedendum = (pitchRadius * 2.4) / teeth;
  const rOuter = pitchRadius + addendum;
  const rRoot = Math.max(boreRadius + 0.02, pitchRadius - dedendum);

  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.18;
    const a2 = a0 + step * 0.3;
    const a3 = a0 + step * 0.55;
    const a4 = a0 + step * 0.67;
    const pt = (r: number, a: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];
    if (i === 0) shape.moveTo(...pt(rRoot, a0));
    else shape.lineTo(...pt(rRoot, a0));
    shape.lineTo(...pt(rRoot, a1));
    shape.lineTo(...pt(rOuter, a2));
    shape.lineTo(...pt(rOuter, a3));
    shape.lineTo(...pt(rRoot, a4));
  }
  shape.closePath();

  // Center bore hole
  const bore = new THREE.Path();
  bore.absarc(0, 0, boreRadius, 0, Math.PI * 2, true);
  shape.holes.push(bore);

  // Lightening cutouts when pitchRadius is large enough
  if (pitchRadius > 0.14 && boreRadius < pitchRadius * 0.45) {
    const nHoles = 5;
    const holeDist = (rRoot + boreRadius) * 0.52;
    const holeR = (rRoot - boreRadius) * 0.22;
    if (holeR > 0.012) {
      for (let k = 0; k < nHoles; k++) {
        const ang = (k / nHoles) * Math.PI * 2;
        const p = new THREE.Path();
        p.absarc(Math.cos(ang) * holeDist, Math.sin(ang) * holeDist, holeR, 0, Math.PI * 2, true);
        shape.holes.push(p);
      }
    }
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 8,
  });
  geo.translate(0, 0, -thickness * 0.5);
  geo.computeVertexNormals();
  geo.deleteAttribute('uv');
  ensureBoxUVs(geo, 1 / Math.max(0.08, pitchRadius * 2));
  return geo;
}

/** Generate a beveled rounded box using ExtrudeGeometry for realistic edge specular highlights. */
export function createBeveledBoxGeometry(
  width: number,
  height: number,
  depth: number,
  bevelRadius = 0.008
): THREE.BufferGeometry {
  const b = Math.min(bevelRadius, width * 0.2, height * 0.2, depth * 0.2);
  const hw = Math.max(1e-4, width * 0.5 - b);
  const hh = Math.max(1e-4, height * 0.5 - b);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const innerDepth = Math.max(1e-4, depth - b * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: b,
    bevelThickness: b,
    steps: 1,
  });
  geo.translate(0, 0, -innerDepth * 0.5);
  geo.computeVertexNormals();
  geo.deleteAttribute('uv');
  ensureBoxUVs(geo, 1 / Math.max(0.15, Math.max(width, height, depth)));
  return geo;
}

/** Generate an eroded geological boulder/rock with multi-octave displaced icosahedron + planar base. */
export function createRockGeometry(radius = 0.5, seed = 42, detail = 3): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n1 = fbm3D(v.x * 1.8 / radius, v.y * 1.8 / radius, v.z * 1.8 / radius, 4, 2.05, 0.5, seed);
    const strata = Math.sin(v.y * 10 / radius + n1 * 3.0) * 0.06;
    const ridge = 1.0 + n1 * 0.34 + strata;
    v.multiplyScalar(ridge);
    // Slight natural ground settling on bottom
    if (v.y < -radius * 0.45) {
      v.y = -radius * 0.45 + (v.y + radius * 0.45) * 0.3;
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  ensureBoxUVs(geo, 1 / Math.max(0.1, radius * 2));
  return geo;
}

/** Generate a realistic thick-walled lathe vessel (flask, cup, bottle, beaker). */
export function createVesselGeometry(radius = 0.045, height = 0.14, wall = 0.0035, neckScale = 0.82): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const ir = Math.max(0.005, radius - wall);
  const baseH = wall * 2.2;
  pts.push(new THREE.Vector2(1e-4, baseH));
  pts.push(new THREE.Vector2(ir * 0.9, baseH));
  for (let i = 1; i <= 8; i++) {
    const u = i / 8;
    const r = ir * (0.9 + 0.1 * Math.sin(u * Math.PI * 0.5)) * (u > 0.72 ? 1 - (1 - neckScale) * ((u - 0.72) / 0.28) : 1);
    pts.push(new THREE.Vector2(r, baseH + u * (height - baseH - wall)));
  }
  // Rounded lip
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI - (i / 6) * Math.PI;
    const rCenter = (ir * neckScale + radius * neckScale) * 0.5;
    pts.push(new THREE.Vector2(rCenter + Math.cos(a) * wall * 0.5, height - wall * 0.5 + Math.sin(a) * wall * 0.5));
  }
  for (let i = 8; i >= 0; i--) {
    const u = i / 8;
    const r = radius * (u > 0.72 ? 1 - (1 - neckScale) * ((u - 0.72) / 0.28) : 1);
    pts.push(new THREE.Vector2(r, 0.003 + u * (height - wall - 0.003)));
  }
  pts.push(new THREE.Vector2(radius * 0.85, 0));
  pts.push(new THREE.Vector2(1e-4, 0));

  const geo = new THREE.LatheGeometry(pts.reverse(), 48);
  geo.computeVertexNormals();
  return geo;
}

/** Build a hierarchical procedural branching tree (trunk + primary/secondary limbs + foliage canopy clusters). */
export function createProceduralTreeGroup(
  heightM: number,
  seed: number,
  barkMat: THREE.Material,
  foliageMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  group.name = `tree_${seed}`;

  const trunkPts: THREE.Vector3[] = [];
  const trunkSteps = 6;
  for (let i = 0; i <= trunkSteps; i++) {
    const u = i / trunkSteps;
    const leanX = Math.sin(u * 2.2 + hashFloat(seed, 1) * 6.28) * heightM * 0.03 * u;
    const leanZ = Math.cos(u * 1.9 + hashFloat(seed, 2) * 6.28) * heightM * 0.03 * u;
    trunkPts.push(new THREE.Vector3(leanX, u * heightM * 0.68, leanZ));
  }
  const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
  const trunkGeo = new THREE.TubeGeometry(trunkCurve, 18, heightM * 0.042, 10, false);
  // Taper trunk radius upward
  const tPos = trunkGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tPos.count; i++) {
    const y = tPos.getY(i);
    const u = Math.max(0, Math.min(1, y / (heightM * 0.68)));
    const pt = trunkCurve.getPoint(u);
    const taper = 1.25 - u * 0.78 + (u < 0.12 ? (0.12 - u) * 3.0 : 0); // flared roots
    tPos.setX(i, pt.x + (tPos.getX(i) - pt.x) * taper);
    tPos.setZ(i, pt.z + (tPos.getZ(i) - pt.z) * taper);
  }
  trunkGeo.computeVertexNormals();
  const trunkMesh = new THREE.Mesh(trunkGeo, barkMat);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  group.add(trunkMesh);

  // Primary & secondary branches + leafy canopy tufts
  const nBranches = 7;
  for (let b = 0; b < nBranches; b++) {
    const uAttach = 0.48 + (b / (nBranches - 1)) * 0.48;
    const origin = trunkCurve.getPoint(uAttach);
    const az = b * 2.39996 + hashFloat(seed + b, 5) * 0.5;
    const len = heightM * (0.24 + hashFloat(seed + b, 6) * 0.16) * (1.15 - uAttach * 0.4);
    const tip = origin
      .clone()
      .add(new THREE.Vector3(Math.cos(az) * len, len * (0.45 + hashFloat(seed + b, 7) * 0.35), Math.sin(az) * len));
    const mid = origin.clone().lerp(tip, 0.5).add(new THREE.Vector3(0, len * 0.12, 0));
    const bCurve = new THREE.CatmullRomCurve3([origin, mid, tip]);
    const bGeo = new THREE.TubeGeometry(bCurve, 8, heightM * 0.015 * (1.2 - uAttach * 0.4), 7, false);
    const bMesh = new THREE.Mesh(bGeo, barkMat);
    bMesh.castShadow = true;
    bMesh.receiveShadow = true;
    group.add(bMesh);

    // Foliage canopy clusters at branch mid & tip (indexed SphereGeometry so normals interpolate smoothly)
    for (const frac of [0.65, 1.0]) {
      const cp = bCurve.getPoint(frac);
      const canopyR = heightM * (0.14 + hashFloat(seed + b * 11 + Math.round(frac * 10), 8) * 0.08);
      const cGeo = new THREE.SphereGeometry(canopyR, 16, 12);
      const cPos = cGeo.attributes.position as THREE.BufferAttribute;
      for (let vi = 0; vi < cPos.count; vi++) {
        const vx = cPos.getX(vi);
        const vy = cPos.getY(vi);
        const vz = cPos.getZ(vi);
        const jitter = 1 + fbm3D(vx * 5, vy * 5, vz * 5, 2, 2.0, 0.5, seed + b) * 0.26;
        cPos.setXYZ(vi, vx * jitter * 1.18, vy * jitter * 0.76, vz * jitter * 1.18);
      }
      cGeo.computeVertexNormals();
      const cluster = new THREE.Mesh(cGeo, foliageMat);
      cluster.position.copy(cp);
      cluster.castShadow = true;
      cluster.receiveShadow = true;
      group.add(cluster);
    }
  }

  // Crown canopy cap
  const crownGeo = new THREE.SphereGeometry(heightM * 0.22, 18, 12);
  crownGeo.scale(1.18, 0.82, 1.18);
  const crown = new THREE.Mesh(crownGeo, foliageMat);
  crown.position.copy(trunkCurve.getPoint(1)).add(new THREE.Vector3(0, heightM * 0.12, 0));
  crown.castShadow = true;
  crown.receiveShadow = true;
  group.add(crown);

  return group;
}

/** Build a splayed organic 6-frond forest fern/grass tuft geometry (never shiny cone primitives). */
export function createFernTuftGeometry(radius = 0.34, height = 0.42): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const fronds = 6;
  const segs = 4;

  let vOffset = 0;
  for (let f = 0; f < fronds; f++) {
    const az = (f / fronds) * Math.PI * 2 + (f % 2) * 0.22;
    const dx = Math.cos(az);
    const dz = Math.sin(az);
    const sx = -dz;
    const sz = dx;
    const fH = height * (0.8 + (f % 3) * 0.15);
    const fR = radius * (0.85 + (f % 2) * 0.25);

    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const archR = u * fR;
      const archY = Math.sin(u * Math.PI * 0.72) * fH;
      const halfW = (1 - u * 0.85) * 0.048;

      const cx = dx * archR;
      const cz = dz * archR;
      positions.push(cx - sx * halfW, archY, cz - sz * halfW);
      positions.push(cx + sx * halfW, archY, cz + sz * halfW);
      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, u, 1, u);

      if (s < segs) {
        const b = vOffset + s * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    vOffset += (segs + 1) * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Generate box-projected UVs when a geometry lacks UVs so PBR normal/roughness maps map cleanly. */
export function ensureBoxUVs(geo: THREE.BufferGeometry, uvScale = 1.0): void {
  if (geo.attributes.uv) return;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nrm = geo.attributes.normal as THREE.BufferAttribute;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nrm.getX(i));
    const ay = Math.abs(nrm.getY(i));
    const az = Math.abs(nrm.getZ(i));
    let u = 0;
    let v = 0;
    if (ax >= ay && ax >= az) {
      u = pos.getY(i);
      v = pos.getZ(i);
    } else if (ay >= az) {
      u = pos.getX(i);
      v = pos.getZ(i);
    } else {
      u = pos.getX(i);
      v = pos.getY(i);
    }
    uvs[i * 2] = u * uvScale;
    uvs[i * 2 + 1] = v * uvScale;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/** Wrap a high-detail mesh and a decimated proxy in a Three.js LOD node. */
export function buildGeometryLOD(
  highMesh: THREE.Mesh,
  lowMesh: THREE.Mesh,
  switchDistance = 12
): THREE.LOD {
  const lod = new THREE.LOD();
  lod.addLevel(highMesh, 0);
  lod.addLevel(lowMesh, switchDistance);
  return lod;
}
