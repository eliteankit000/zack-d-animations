// Print a GLB's JSON summary (no code from the file is executed; it is parsed as data).
import fs from 'node:fs';
for (const f of process.argv.slice(2)) {
  const b = fs.readFileSync(f);
  const len = b.readUInt32LE(12), j = JSON.parse(b.slice(20, 20 + len).toString('utf8'));
  const acc = j.accessors || [];
  let verts = 0, tris = 0, mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const m of j.meshes || []) for (const p of m.primitives) {
    const a = acc[p.attributes.POSITION]; verts += a.count;
    if (a.min) for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], a.min[i]); mx[i] = Math.max(mx[i], a.max[i]); }
    tris += p.indices != null ? acc[p.indices].count / 3 : a.count / 3;
  }
  console.log('\n==', f.split(/[\\/]/).pop(), (b.length / 1048576).toFixed(1) + ' MB');
  console.log('asset:', JSON.stringify(j.asset));
  console.log('nodes:', (j.nodes || []).length, 'meshes:', (j.meshes || []).length, 'materials:', (j.materials || []).length, 'textures:', (j.textures || []).length, 'images:', (j.images || []).length, 'skins:', (j.skins || []).length, 'anims:', (j.animations || []).length);
  console.log('verts:', verts, 'tris:', Math.round(tris), 'bbox(mesh-local):', mn.map((v) => +v.toFixed(3)), mx.map((v) => +v.toFixed(3)));
  console.log('node names:', (j.nodes || []).slice(0, 25).map((n) => n.name).join(' | '));
  console.log('mesh names:', (j.meshes || []).slice(0, 25).map((n) => n.name).join(' | '));
  console.log('material names:', (j.materials || []).map((n) => n.name).join(' | '));
  console.log('node scales/rot (first 3):', JSON.stringify((j.nodes || []).slice(0, 3).map((n) => ({ s: n.scale, r: n.rotation, t: n.translation, m: n.matrix ? 'matrix' : undefined }))));
  console.log('extensions:', JSON.stringify(j.extensionsUsed || []), 'extras:', JSON.stringify(j.extras || j.asset.extras || {}));
}
