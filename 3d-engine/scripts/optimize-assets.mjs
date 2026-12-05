/**
 * optimize-assets.mjs
 * Hardware-aware Blender-free GLB optimizer using @gltf-transform + meshoptimizer:
 * - Simplifies multi-million-triangle raw meshes to iGPU-safe budgets (keeps LOD detail crisp)
 * - Generates missing TEXCOORD_0 box UVs and vertex normals
 * - Compresses geometry with Meshopt where appropriate and updates asset-manifest.json
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, normals, prune, simplify, weld } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHARED = path.join(ROOT, 'assets', 'shared');

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule(),
    'meshopt.decoder': MeshoptDecoder,
    'meshopt.encoder': MeshoptEncoder,
  });

function countStats(doc) {
  let tris = 0;
  let verts = 0;
  let hasUVs = true;
  let hasNormals = true;
  for (const m of doc.getRoot().listMeshes()) {
    for (const p of m.listPrimitives()) {
      const pos = p.getAttribute('POSITION');
      if (pos) verts += pos.getCount();
      if (!p.getAttribute('TEXCOORD_0')) hasUVs = false;
      if (!p.getAttribute('NORMAL')) hasNormals = false;
      const idx = p.getIndices();
      tris += idx ? Math.floor(idx.getCount() / 3) : pos ? Math.floor(pos.getCount() / 3) : 0;
    }
  }
  return { verts, tris, hasUVs, hasNormals };
}

function addBoxUVsIfMissing(doc) {
  const buf = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      if (prim.getAttribute('TEXCOORD_0')) continue;
      const pos = prim.getAttribute('POSITION');
      if (!pos) continue;
      const nrm = prim.getAttribute('NORMAL');
      const count = pos.getCount();
      const uvArr = new Float32Array(count * 2);
      const p = [0, 0, 0];
      const n = [0, 1, 0];
      for (let i = 0; i < count; i++) {
        pos.getElement(i, p);
        if (nrm) nrm.getElement(i, n);
        const ax = Math.abs(n[0]);
        const ay = Math.abs(n[1]);
        const az = Math.abs(n[2]);
        if (ax >= ay && ax >= az) {
          uvArr[i * 2] = p[1];
          uvArr[i * 2 + 1] = p[2];
        } else if (ay >= az) {
          uvArr[i * 2] = p[0];
          uvArr[i * 2 + 1] = p[2];
        } else {
          uvArr[i * 2] = p[0];
          uvArr[i * 2 + 1] = p[1];
        }
      }
      const acc = doc.createAccessor().setType('VEC2').setArray(uvArr).setBuffer(buf);
      prim.setAttribute('TEXCOORD_0', acc);
    }
  }
}

const TARGET_TRIS = {
  'nature/pine_tree_01.glb': 45000,
  'nature/coast_rocks_02.glb': 14000,
  'anatomy/cardiovascular_system.glb': 110000,
  'anatomy/skeletal_system.glb': 85000,
  'anatomy/brain_cortex.glb': 55000,
  'anatomy/heart.glb': 75000,
  'interior/potted_plant_01.glb': 35000,
  'mechanical/ChronographWatch.glb': 45000,
};

const manifestPath = path.join(SHARED, 'asset-manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

for (const entry of manifest.assets) {
  if (!entry.relativePath.endsWith('.glb')) continue;
  const fullPath = path.join(SHARED, entry.relativePath);
  const targetMax = TARGET_TRIS[entry.relativePath];
  const needsGeoFix = !entry.hasUVs || !entry.hasNormals || (targetMax && entry.totalTriangles > targetMax);
  if (!needsGeoFix) continue;

  console.log(`Optimizing ${entry.relativePath} (tris=${entry.totalTriangles}, hasUVs=${entry.hasUVs}, hasNormals=${entry.hasNormals})...`);
  const doc = await io.read(fullPath);
  const before = countStats(doc);

  // Strip Draco extension if present so simplified clean binary writes reliably
  for (const ext of doc.getRoot().listExtensionsUsed()) {
    if (ext.extensionName === 'KHR_draco_mesh_compression') ext.dispose();
  }

  if (!before.hasNormals && !entry.skinCount) {
    await doc.transform(normals({ overwrite: false }));
  }

  if (targetMax && before.tris > targetMax) {
    const ratio = Math.max(0.002, Math.min(0.95, targetMax / before.tris));
    await doc.transform(
      weld({ tolerance: 0.0001 }),
      simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.015, lockBorder: false })
    );
  }

  await doc.transform(dedup(), prune());
  addBoxUVsIfMissing(doc);

  await io.write(fullPath, doc);
  const after = countStats(doc);
  const buf = fs.readFileSync(fullPath);
  entry.fileSize = buf.length;
  entry.sha256 = createHash('sha256').update(buf).digest('hex');
  entry.totalVertices = after.verts;
  entry.totalTriangles = after.tris;
  entry.hasUVs = after.hasUVs;
  entry.hasNormals = after.hasNormals;
  console.log(`  -> ${entry.relativePath}: ${before.tris} -> ${after.tris} tris, ${(buf.length / 1048576).toFixed(2)} MB, UVs=${after.hasUVs}`);
}

manifest.optimizedAt = new Date().toISOString();
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
console.log('Asset optimization complete.');
