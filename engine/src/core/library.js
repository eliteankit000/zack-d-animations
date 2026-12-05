// Stand-alone "hero" organ models (user-provided, from the internet, 2026-11-10). NOT aligned to heroMan/BodyParts3D:
// use them alone on the void for close-ups / macro beats (a floating brain, a liver turning), never inside the glass man.
//   PRELOAD.models.brainA = LIB.brain_arteries.url            (add the ones you need)
//   const m = libraryModel(A.models.brainA, 'brain_arteries')   → { group, mesh, mat, size }   group origin = model centre
//   scene.add(m.group); m.group.position.set(...)
// Untextured models get our wet-tissue organMat (recolour/glow via m.mat like any BODY material).
import * as THREE from 'three';
import { organMat } from './anatomy_body.js';

export const LIB = {
  brain_arteries:         { url: 'assets/models/library/brain_arteries.glb',         size: 0.17, textured: true,  note: 'brain + stylised bright red arteries; good from any side' },
  brain_vessels_skullcap: { url: 'assets/models/library/brain_vessels_skullcap.glb', size: 0.18, textured: true,  note: 'brain with red arteries + blue veins; a white skull cap covers one side: keep group.rotation.y about -0.6..+0.3 to see the brain, turn it ~2.5 rad for the cap (a "skull opens" reveal)' },
  liver_vessels:          { url: 'assets/models/library/liver_vessels.glb',          size: 0.22, textured: false, kind: 'liver', note: 'liver with hepatic vessels/vena cava stubs on top and a vessel tree below' },
  torso_organs:           { url: 'assets/models/library/torso_organs.glb',           size: 0.45, textured: false, kind: 'gut',   note: 'lungs + heart + stomach + intestines as ONE mesh (one material only)' },
};

/** centre, scale to real size (longest side = LIB[key].size m) and material the model. Clones the scene, so it can be used twice. */
export function libraryModel(gltf, key, { size, mat } = {}) {
  const info = LIB[key]; if (!info) throw new Error(`library model "${key}" unknown`);
  const root = gltf.scene.clone(true), group = new THREE.Group(); group.add(root);
  const m = mat || (info.textured ? null : organMat(info.kind || 'stomach'));
  let mesh = null;
  root.traverse((o) => {
    if (!o.isMesh) return; mesh = mesh || o;
    if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
    if (m) {
      // organMat's micro-normal map needs UVs: box-project if the mesh has none
      if (!o.geometry.attributes.uv) { const p = o.geometry.attributes.position, n = o.geometry.attributes.normal, uv = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
          const [u, v] = ax >= ay && ax >= az ? [p.getY(i), p.getZ(i)] : ay >= az ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)]; uv[i * 2] = u * 6; uv[i * 2 + 1] = v * 6; }
        o.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
      o.material = m;
    }
  });
  root.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(root), c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
  root.position.sub(c); group.scale.setScalar((size || info.size) / Math.max(s.x, s.y, s.z));
  return { group, mesh, mat: m || (mesh && mesh.material), size: size || info.size, info };
}
