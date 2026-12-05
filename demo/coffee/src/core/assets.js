// Loaded assets (models, HDRIs) — fetched once before the shots are built, then used synchronously.
//   await preload(E, { models: { hero: 'assets/models/Michelle.glb' }, hdri: { studio: 'assets/hdri/x.hdr' }, obj: { brain: 'assets/anatomy/brain.obj' } })
//   A.models.hero (gltf: { scene, animations }), A.env.studio (PMREM texture for scene.environment), A.hdr.studio (equirect for backgrounds), A.obj.brain (Group)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';

export const A = { models: {}, env: {}, hdr: {}, obj: {}, tex: {} };

export async function preload(E, list = {}) {
  const gl = new GLTFLoader(), rg = new RGBELoader(), ol = new OBJLoader(), tl = new THREE.TextureLoader();
  const pmrem = new THREE.PMREMGenerator(E.renderer);
  const jobs = [];
  for (const [k, url] of Object.entries(list.models || {})) jobs.push(gl.loadAsync(url).then((g) => (A.models[k] = g)));
  for (const [k, url] of Object.entries(list.hdri || {})) jobs.push(rg.loadAsync(url).then((t) => { t.mapping = THREE.EquirectangularReflectionMapping; A.hdr[k] = t; A.env[k] = pmrem.fromEquirectangular(t).texture; }));
  for (const [k, url] of Object.entries(list.obj || {})) jobs.push(ol.loadAsync(url).then((g) => (A.obj[k] = g)));
  for (const [k, url] of Object.entries(list.tex || {})) jobs.push(tl.loadAsync(url).then((t) => (A.tex[k] = t)));
  await Promise.all(jobs);
  return A;
}

/** find a bone by (partial, case-insensitive) name in a skinned glTF scene */
export function bone(root, name) {
  let hit = null; const n = name.toLowerCase();
  root.traverse((o) => { if (!hit && o.isBone && o.name.toLowerCase().replace(/^mixamorig:?/, '') === n) hit = o; });
  if (!hit) root.traverse((o) => { if (!hit && o.isBone && o.name.toLowerCase().includes(n)) hit = o; });
  return hit;
}
