/**
 * fetch-assets.mjs
 * Blender-free GLB/GLTF/HDRI asset downloader, glTF-Transform packer & validator.
 * Sources strictly open-licensed CC0 / CC BY / CC BY-SA / MIT models and HDRIs into assets/shared/.
 */
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHARED = path.join(ROOT, 'assets', 'shared');
const DIRS = ['models', 'models/animations', 'anatomy', 'mechanical', 'nature', 'interior', 'thriller', 'hdri', 'textures'];
for (const d of DIRS) fs.mkdirSync(path.join(SHARED, d), { recursive: true });

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    'draco3d.decoder': await draco3d.createDecoderModule(),
    'draco3d.encoder': await draco3d.createEncoderModule(),
    'meshopt.decoder': MeshoptDecoder,
    'meshopt.encoder': MeshoptEncoder,
  });

async function downloadFile(url, outPath, force = false) {
  if (!force && fs.existsSync(outPath) && fs.statSync(outPath).size > 100) {
    return;
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  let lastErr;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(new Error(`Timeout downloading ${url}`)), 25000);
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'zackd-asset-pipeline/3.1' },
        signal: ac.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} downloading ${url}`);
      const buf = Buffer.from(await res.arrayBuffer());
      clearTimeout(timer);
      fs.writeFileSync(outPath, buf);
      return;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      await new Promise((r) => setTimeout(r, 600));
    }
  }
  throw lastErr;
}

async function packPolyHavenGltfToGlb(phId, outGlbPath) {
  if (fs.existsSync(outGlbPath) && fs.statSync(outGlbPath).size > 1024) {
    return outGlbPath;
  }
  const metaRes = await fetch(`https://api.polyhaven.com/files/${phId}`, {
    headers: { 'User-Agent': 'zackd-asset-pipeline/3.1' },
    signal: AbortSignal.timeout(25000),
  });
  if (!metaRes.ok) throw new Error(`PolyHaven API ${metaRes.status} for ${phId}`);
  const meta = await metaRes.json();
  const gltfSpec = meta?.gltf?.['1k']?.gltf ?? meta?.gltf?.['2k']?.gltf;
  if (!gltfSpec?.url) throw new Error(`No 1k/2k gltf entry for PolyHaven ${phId}`);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `ph-${phId}-`));
  try {
    const gltfName = path.basename(new URL(gltfSpec.url).pathname);
    const gltfLocal = path.join(tmp, gltfName);
    await downloadFile(gltfSpec.url, gltfLocal, true);
    for (const [relPath, info] of Object.entries(gltfSpec.include ?? {})) {
      await downloadFile(info.url, path.join(tmp, relPath), true);
    }
    const doc = await io.read(gltfLocal);
    await doc.transform(dedup(), prune());
    await io.write(outGlbPath, doc);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return outGlbPath;
}

async function packRemoteGltfDirToGlb(baseUrl, gltfFile, extraFiles, outGlbPath) {
  if (fs.existsSync(outGlbPath) && fs.statSync(outGlbPath).size > 1024) {
    return outGlbPath;
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gltf-pack-'));
  try {
    await downloadFile(`${baseUrl}/${gltfFile}`, path.join(tmp, gltfFile), true);
    for (const f of extraFiles) {
      await downloadFile(`${baseUrl}/${f}`, path.join(tmp, f), true);
    }
    const doc = await io.read(path.join(tmp, gltfFile));
    await doc.transform(dedup(), prune());
    await io.write(outGlbPath, doc);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return outGlbPath;
}

function auditGlb(filePath) {
  const buf = fs.readFileSync(filePath);
  const sha256 = createHash('sha256').update(buf).digest('hex');
  return { fileSize: buf.length, sha256 };
}

async function inspectGlbStructure(filePath) {
  const doc = await io.read(filePath);
  const root = doc.getRoot();
  const meshes = root.listMeshes();
  const materials = root.listMaterials();
  const textures = root.listTextures();
  const animations = root.listAnimations();
  const skins = root.listSkins();
  let primitiveCount = 0;
  let totalVertices = 0;
  let totalTriangles = 0;
  let hasUVs = true;
  let hasNormals = true;
  for (const m of meshes) {
    for (const p of m.listPrimitives()) {
      primitiveCount++;
      const pos = p.getAttribute('POSITION');
      if (pos) totalVertices += pos.getCount();
      if (!p.getAttribute('TEXCOORD_0')) hasUVs = false;
      if (!p.getAttribute('NORMAL')) hasNormals = false;
      const idx = p.getIndices();
      totalTriangles += idx ? Math.floor(idx.getCount() / 3) : pos ? Math.floor(pos.getCount() / 3) : 0;
    }
  }
  return {
    meshCount: meshes.length,
    primitiveCount,
    totalVertices,
    totalTriangles,
    materialCount: materials.length,
    textureCount: textures.length,
    animationNames: animations.map((a) => a.getName()),
    skinCount: skins.length,
    jointCount: skins.reduce((s, sk) => s + sk.listJoints().length, 0),
    hasUVs,
    hasNormals,
  };
}

const DIRECT_GLBS = [
  // Characters
  { id: 'char-michelle', dir: 'models', file: 'Michelle.glb', url: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Michelle.glb', license: 'MIT / Three.js Examples (Mixamo)', category: 'character-model', tags: ['human', 'woman', 'female', 'maya', 'realistic'] },
  { id: 'char-soldier', dir: 'models', file: 'Soldier.glb', url: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Soldier.glb', license: 'MIT / Three.js Examples (Mixamo)', category: 'character-model', tags: ['human', 'man', 'male', 'alex', 'liam', 'realistic'] },
  { id: 'char-xbot', dir: 'models', file: 'Xbot.glb', url: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Xbot.glb', license: 'MIT / Three.js Examples', category: 'character-model', tags: ['human', 'mannequin', 'xray', 'medical', 'robot'] },
  { id: 'char-head-lps', dir: 'models', file: 'LeePerrySmith.glb', url: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/LeePerrySmith/LeePerrySmith.glb', license: 'CC BY 3.0 (Infinite Realities)', category: 'character-model', tags: ['head', 'face', 'scan', 'human'] },
  { id: 'char-fox', dir: 'nature', file: 'Fox.glb', url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Fox/glTF-Binary/Fox.glb', license: 'CC0 (Khronos Sample Assets)', category: 'character-model', tags: ['fox', 'animal', 'wildlife'] },
  { id: 'char-rpm-civilian', dir: 'models', file: 'rpm_char_4.glb', url: 'https://raw.githubusercontent.com/readyplayerme/animation-library-demo/master/Assets/Ready%20Player%20Me/Avatars/64e49ef0cb0dbe5f8449d1da/2fac66e374c947c41bc74325c6e3d934/64e49ef0cb0dbe5f8449d1da.glb', license: 'Apache-2.0 / CC-BY (ReadyPlayerMe SDK Sample)', category: 'character-model', tags: ['human', 'man', 'civilian', 'realistic', 'thriller'] },
  { id: 'char-rpm-officer', dir: 'models', file: 'rpm_char_2.glb', url: 'https://raw.githubusercontent.com/readyplayerme/animation-library-demo/master/Assets/Ready%20Player%20Me/Avatars/64e359ea58f50a12df573a70/2fac66e374c947c41bc74325c6e3d934/64e359ea58f50a12df573a70.glb', license: 'Apache-2.0 / CC-BY (ReadyPlayerMe SDK Sample)', category: 'character-model', tags: ['human', 'man', 'officer', 'detective', 'realistic'] },
  { id: 'char-rpm-casual2', dir: 'models', file: 'rpm_char_5.glb', url: 'https://raw.githubusercontent.com/readyplayerme/animation-library-demo/master/Assets/Ready%20Player%20Me/Avatars/64e49f0ce0d08c465057866c/2fac66e374c947c41bc74325c6e3d934/64e49f0ce0d08c465057866c.glb', license: 'Apache-2.0 / CC-BY (ReadyPlayerMe SDK Sample)', category: 'character-model', tags: ['human', 'man', 'casual', 'realistic'] },
  { id: 'char-rpm-witness', dir: 'models', file: 'rpm_char_3.glb', url: 'https://raw.githubusercontent.com/readyplayerme/animation-library-demo/master/Assets/Ready%20Player%20Me/Avatars/64e35a43c603b299c00dfeba/2fac66e374c947c41bc74325c6e3d934/64e35a43c603b299c00dfeba.glb', license: 'Apache-2.0 / CC-BY (ReadyPlayerMe SDK Sample)', category: 'character-model', tags: ['human', 'man', 'casual', 'listener', 'realistic'] },

  // Medical Anatomy (Real BodyParts3D / Z-Anatomy derived GLBs)
  { id: 'anat-heart', dir: 'anatomy', file: 'heart.glb', url: 'https://raw.githubusercontent.com/yakkun-shinchian/yakubon-3d-heart/main/public/models/heart.glb', license: 'CC BY-SA 2.1 JP (BodyParts3D / DBCLS)', category: 'object-model', tags: ['heart', 'organ', 'medical', 'cardiac'] },
  { id: 'anat-cardiovascular', dir: 'anatomy', file: 'cardiovascular_system.glb', url: 'https://raw.githubusercontent.com/SustainHawaii/anatomy-viewer/main/public/anatomy/processed/cardiovascular_system.glb', license: 'CC BY-SA 4.0 (Z-Anatomy)', category: 'object-model', tags: ['arteries', 'veins', 'vessels', 'medical', 'cardiovascular'] },
  { id: 'anat-skeleton', dir: 'anatomy', file: 'skeletal_system.glb', url: 'https://raw.githubusercontent.com/SustainHawaii/anatomy-viewer/main/public/anatomy/processed/skeletal_system.glb', license: 'CC BY-SA 4.0 (Z-Anatomy)', category: 'object-model', tags: ['skeleton', 'bones', 'ribcage', 'medical'] },
  { id: 'anat-brain', dir: 'anatomy', file: 'brain_cortex.glb', url: 'https://raw.githubusercontent.com/SustainHawaii/anatomy-viewer/main/public/anatomy/processed/brain_cortex.glb', license: 'CC BY-SA 4.0 (Z-Anatomy)', category: 'object-model', tags: ['brain', 'cortex', 'medical'] },

  // Mechanical & Product
  { id: 'mech-gears', dir: 'mechanical', file: 'gears.glb', url: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/gears.glb', license: 'MIT / Three.js Examples', category: 'object-model', tags: ['gears', 'mechanical', 'machine'] },
  { id: 'mech-steampunk-camera', dir: 'mechanical', file: 'steampunk_camera.glb', url: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/steampunk_camera.glb', license: 'MIT / Three.js Examples', category: 'object-model', tags: ['mechanical', 'camera', 'brass', 'product'] },
  { id: 'mech-watch', dir: 'mechanical', file: 'ChronographWatch.glb', url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/ChronographWatch/glTF-Binary/ChronographWatch.glb', license: 'CC0 / Khronos Sample Assets', category: 'object-model', tags: ['watch', 'mechanical', 'metal', 'product'] },

  // Vehicles & Micro-Detail Tableware / Street Props (Khronos Sample Assets CC0 / Apache-2.0)
  { id: 'veh-car-concept', dir: 'mechanical', file: 'CarConcept.glb', url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/CarConcept/glTF-Binary/CarConcept.glb', license: 'CC0 / Khronos Sample Assets', category: 'object-model', tags: ['car', 'vehicle', 'sedan', 'automotive'] },
  { id: 'food-dish-olives', dir: 'interior', file: 'IridescentDishWithOlives.glb', url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/IridescentDishWithOlives/glTF-Binary/IridescentDishWithOlives.glb', license: 'CC0 / Khronos Sample Assets', category: 'object-model', tags: ['food', 'plate', 'olives', 'restaurant'] },
  { id: 'food-fish-dish', dir: 'interior', file: 'BarramundiFish.glb', url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/BarramundiFish/glTF-Binary/BarramundiFish.glb', license: 'CC0 / Khronos Sample Assets', category: 'object-model', tags: ['food', 'fish', 'entree', 'restaurant'] },
  { id: 'prop-teacup-porcelain', dir: 'interior', file: 'DiffuseTransmissionTeacup.glb', url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/DiffuseTransmissionTeacup/glTF-Binary/DiffuseTransmissionTeacup.glb', license: 'CC0 / Khronos Sample Assets', category: 'object-model', tags: ['cup', 'tea', 'porcelain', 'restaurant'] },
  { id: 'prop-vase-flowers', dir: 'interior', file: 'GlassVaseFlowers.glb', url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/GlassVaseFlowers/glTF-Binary/GlassVaseFlowers.glb', license: 'CC0 / Khronos Sample Assets', category: 'object-model', tags: ['flowers', 'vase', 'decor', 'restaurant'] },
  { id: 'prop-candle-hurricane', dir: 'interior', file: 'GlassHurricaneCandleHolder.glb', url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/GlassHurricaneCandleHolder/glTF-Binary/GlassHurricaneCandleHolder.glb', license: 'CC0 / Khronos Sample Assets', category: 'object-model', tags: ['candle', 'glass', 'restaurant'] },
  { id: 'prop-traffic-cone', dir: 'nature', file: 'TrafficCone.glb', url: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/TrafficCone/glTF-Binary/TrafficCone.glb', license: 'CC0 / Khronos Sample Assets', category: 'object-model', tags: ['street', 'traffic', 'urban'] },

  // Interior / Everyday Props
  { id: 'prop-coffee-mug', dir: 'interior', file: 'coffeeMug.glb', url: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/coffeeMug.glb', license: 'MIT / Three.js Examples', category: 'object-model', tags: ['mug', 'cup', 'ceramic', 'container'] },
  { id: 'prop-sheen-chair', dir: 'interior', file: 'SheenChair.glb', url: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/SheenChair.glb', license: 'MIT / Three.js Examples', category: 'object-model', tags: ['chair', 'furniture', 'interior'] },
  { id: 'prop-barn-lamp', dir: 'interior', file: 'AnisotropyBarnLamp.glb', url: 'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/AnisotropyBarnLamp.glb', license: 'CC0 / Three.js Examples', category: 'object-model', tags: ['lamp', 'industrial', 'lighting'] },
];

const POLYHAVEN_MODELS = [
  { id: 'ph-wooden-table', phId: 'WoodenTable_01', dir: 'interior', file: 'WoodenTable_01.glb', tags: ['table', 'desk', 'wood', 'furniture'] },
  { id: 'ph-desk-lamp', phId: 'desk_lamp_arm_01', dir: 'interior', file: 'desk_lamp_arm_01.glb', tags: ['lamp', 'desk', 'interior'] },
  { id: 'ph-bookshelf', phId: 'wooden_bookshelf_worn', dir: 'interior', file: 'wooden_bookshelf_worn.glb', tags: ['bookshelf', 'shelf', 'wood', 'interior'] },
  { id: 'ph-potted-plant', phId: 'potted_plant_01', dir: 'interior', file: 'potted_plant_01.glb', tags: ['plant', 'pot', 'interior', 'botanical'] },
  { id: 'ph-books', phId: 'book_encyclopedia_set_01', dir: 'interior', file: 'book_encyclopedia_set_01.glb', tags: ['books', 'interior', 'props'] },
  { id: 'ph-fern', phId: 'fern_02', dir: 'nature', file: 'fern_02.glb', tags: ['fern', 'foliage', 'forest', 'nature'] },
  { id: 'ph-rock', phId: 'coast_rocks_02', dir: 'nature', file: 'coast_rocks_02.glb', tags: ['rock', 'boulder', 'stone', 'nature'] },
  { id: 'ph-wrench', phId: 'adjustable_wrench', dir: 'mechanical', file: 'adjustable_wrench.glb', tags: ['wrench', 'tool', 'metal', 'mechanical'] },
  // Thriller / Detective / Interior Evidence Props (CC0 Poly Haven)
  { id: 'prop-classic-laptop', phId: 'classic_laptop', dir: 'thriller', file: 'classic_laptop.glb', tags: ['laptop', 'computer', 'electronics', 'thriller'] },
  { id: 'prop-clipboard', phId: 'clipboard', dir: 'thriller', file: 'clipboard.glb', tags: ['clipboard', 'forensic', 'office', 'thriller'] },
  { id: 'prop-magnifying-glass', phId: 'magnifying_glass_01', dir: 'thriller', file: 'magnifying_glass_01.glb', tags: ['magnifying', 'forensic', 'clue', 'thriller'] },
  { id: 'prop-signal-flashlight', phId: 'signal_flashlight', dir: 'thriller', file: 'signal_flashlight.glb', tags: ['flashlight', 'police', 'thriller'] },
  { id: 'prop-office-notepads', phId: 'office_notepads', dir: 'thriller', file: 'office_notepads.glb', tags: ['notepad', 'paper', 'letters', 'thriller'] },
  { id: 'prop-binder-notebook', phId: 'binder_notebook', dir: 'thriller', file: 'binder_notebook.glb', tags: ['binder', 'casefile', 'office'] },
  { id: 'prop-round-spectacles', phId: 'round_spectacles', dir: 'thriller', file: 'round_spectacles.glb', tags: ['glasses', 'office', 'prop'] },
  { id: 'prop-armchair-01', phId: 'ArmChair_01', dir: 'thriller', file: 'ArmChair_01.glb', tags: ['chair', 'armchair', 'furniture'] },
  { id: 'prop-hanging-lamp', phId: 'hanging_industrial_lamp', dir: 'thriller', file: 'hanging_industrial_lamp.glb', tags: ['lamp', 'lighting', 'interior'] },
  { id: 'prop-picture-frame-01', phId: 'standing_picture_frame_01', dir: 'thriller', file: 'standing_picture_frame_01.glb', tags: ['frame', 'decor', 'interior'] },
  { id: 'prop-vintage-cabinet', phId: 'vintage_cabinet_01', dir: 'thriller', file: 'vintage_cabinet_01.glb', tags: ['cabinet', 'furniture', 'interior'] },
  // Restaurant, Food, Home & European Street Assets (CC0 Poly Haven)
  { id: 'prop-dining-table', phId: 'dining_table', dir: 'interior', file: 'dining_table.glb', tags: ['table', 'restaurant', 'dining', 'furniture'] },
  { id: 'prop-dining-chair', phId: 'dining_chair_02', dir: 'interior', file: 'dining_chair_02.glb', tags: ['chair', 'restaurant', 'dining', 'furniture'] },
  { id: 'prop-wooden-chair', phId: 'WoodenChair_01', dir: 'interior', file: 'WoodenChair_01.glb', tags: ['chair', 'restaurant', 'wood'] },
  { id: 'prop-bar-stool', phId: 'bar_chair_round_01', dir: 'interior', file: 'bar_chair_round_01.glb', tags: ['stool', 'bar', 'restaurant'] },
  { id: 'prop-chandelier', phId: 'Chandelier_01', dir: 'interior', file: 'Chandelier_01.glb', tags: ['chandelier', 'restaurant', 'lighting'] },
  { id: 'prop-wall-sconce', phId: 'industrial_wall_sconce', dir: 'interior', file: 'industrial_wall_sconce.glb', tags: ['sconce', 'wall', 'lighting'] },
  { id: 'prop-candleholders', phId: 'brass_candleholders', dir: 'interior', file: 'brass_candleholders.glb', tags: ['candle', 'brass', 'restaurant'] },
  { id: 'prop-chalkboard', phId: 'standing_chalkboard_01', dir: 'interior', file: 'standing_chalkboard_01.glb', tags: ['menu', 'chalkboard', 'restaurant'] },
  { id: 'prop-hanging-frame', phId: 'hanging_picture_frame_01', dir: 'interior', file: 'hanging_picture_frame_01.glb', tags: ['frame', 'painting', 'interior'] },
  { id: 'prop-sofa-02', phId: 'sofa_02', dir: 'interior', file: 'sofa_02.glb', tags: ['sofa', 'home', 'interior'] },
  { id: 'prop-pachira-plant', phId: 'pachira_aquatica_01', dir: 'interior', file: 'pachira_aquatica_01.glb', tags: ['plant', 'interior'] },
  { id: 'prop-mantel-clock', phId: 'mantel_clock_01', dir: 'interior', file: 'mantel_clock_01.glb', tags: ['clock', 'home', 'interior'] },
  { id: 'food-croissant', phId: 'croissant', dir: 'interior', file: 'croissant.glb', tags: ['food', 'bread', 'restaurant'] },
  { id: 'food-carrot-cake', phId: 'carrot_cake', dir: 'interior', file: 'carrot_cake.glb', tags: ['food', 'cake', 'restaurant'] },
  { id: 'prop-brass-goblets', phId: 'brass_goblets', dir: 'interior', file: 'brass_goblets.glb', tags: ['glass', 'goblet', 'restaurant'] },
  { id: 'prop-wine-bottles', phId: 'wine_bottles_01', dir: 'interior', file: 'wine_bottles_01.glb', tags: ['wine', 'bottle', 'restaurant', 'prop'] },
  { id: 'prop-ceiling-lamp', phId: 'modern_ceiling_lamp_01', dir: 'interior', file: 'modern_ceiling_lamp_01.glb', tags: ['lamp', 'restaurant', 'lighting'] },
  { id: 'prop-street-lamp', phId: 'street_lamp_01', dir: 'nature', file: 'street_lamp_01.glb', tags: ['streetlamp', 'street', 'night', 'lighting'] },
  { id: 'prop-street-lamp-02', phId: 'street_lamp_02', dir: 'nature', file: 'street_lamp_02.glb', tags: ['streetlamp', 'street', 'urban'] },
  { id: 'prop-apt-facade', phId: 'modular_urban_apartments_facade', dir: 'nature', file: 'modular_urban_apartments_facade.glb', tags: ['building', 'facade', 'street', 'city'] },
  { id: 'prop-fire-escape', phId: 'modular_fire_escape', dir: 'nature', file: 'modular_fire_escape.glb', tags: ['fireescape', 'building', 'street'] },
  { id: 'prop-road-barrier', phId: 'concrete_road_barrier_02', dir: 'nature', file: 'concrete_road_barrier_02.glb', tags: ['barrier', 'street', 'urban'] },
  { id: 'prop-manhole', phId: 'water_manhole_cover', dir: 'nature', file: 'water_manhole_cover.glb', tags: ['manhole', 'road', 'street'] },
  { id: 'prop-utility-box', phId: 'utility_box_01', dir: 'nature', file: 'utility_box_01.glb', tags: ['utility', 'street', 'urban'] },
  { id: 'prop-tree-small', phId: 'tree_small_02', dir: 'nature', file: 'tree_small_02.glb', tags: ['tree', 'street', 'nature'] },
  { id: 'prop-fire-hydrant', phId: 'fire_hydrant', dir: 'nature', file: 'fire_hydrant.glb', tags: ['hydrant', 'street', 'urban'] },
  { id: 'prop-trash-can', phId: 'metal_trash_can', dir: 'nature', file: 'metal_trash_can.glb', tags: ['trash', 'street', 'urban'] },
  { id: 'prop-street-bench', phId: 'painted_wooden_bench', dir: 'nature', file: 'painted_wooden_bench.glb', tags: ['bench', 'street', 'furniture'] },
];

const POLYHAVEN_TEXTURES = [
  'asphalt_02',
  'brick_pavement_02',
  'red_brick_plaster_patch_02',
  'brick_wall_005',
  'wooden_floor_02',
  'white_plaster_rough_01',
  'denim_fabric',
  'brown_leather',
];

const RPM_ANIMATIONS = [
  ['M_Standing_Idle_001.glb', 'idle/M_Standing_Idle_001.glb'],
  ['M_Standing_Idle_002.glb', 'idle/M_Standing_Idle_002.glb'],
  ['M_Standing_Idle_Var_002.glb', 'idle/M_Standing_Idle_Variations_002.glb'],
  ['M_Standing_Idle_Var_005.glb', 'idle/M_Standing_Idle_Variations_005.glb'],
  ['M_Walk_001.glb', 'locomotion/M_Walk_001.glb'],
  ['M_Walk_002.glb', 'locomotion/M_Walk_002.glb'],
  ['M_Jog_001.glb', 'locomotion/M_Jog_001.glb'],
  ['M_Run_001.glb', 'locomotion/M_Run_001.glb'],
  ['M_Talking_001.glb', 'expression/M_Talking_Variations_001.glb'],
  ['M_Talking_002.glb', 'expression/M_Talking_Variations_002.glb'],
  ['M_Talking_005.glb', 'expression/M_Talking_Variations_005.glb'],
  ['M_Expr_002.glb', 'expression/M_Standing_Expressions_002.glb'],
  ['M_Expr_004.glb', 'expression/M_Standing_Expressions_004.glb'],
  ['M_Expr_006.glb', 'expression/M_Standing_Expressions_006.glb'],
  ['M_Expr_011.glb', 'expression/M_Standing_Expressions_011.glb'],
];

const HDRIS = [
  { id: 'hdri-studio-small-09', file: 'studio_small_09_2k.hdr', url: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/studio_small_09_2k.hdr', license: 'CC0 (Poly Haven)' },
  { id: 'hdri-forest-slope', file: 'forest_slope_2k.hdr', url: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/forest_slope_2k.hdr', license: 'CC0 (Poly Haven)' },
  { id: 'hdri-industrial-workshop', file: 'machine_shop_01_2k.hdr', url: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/machine_shop_01_2k.hdr', license: 'CC0 (Poly Haven)' },
  { id: 'hdri-office-night', file: 'unfinished_office_night_2k.hdr', url: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/unfinished_office_night_2k.hdr', license: 'CC0 (Poly Haven)' },
  { id: 'hdri-solitude-night', file: 'solitude_night_2k.hdr', url: 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/2k/solitude_night_2k.hdr', license: 'CC0 (Poly Haven)' },
];

const manifest = { generatedAt: new Date().toISOString(), assets: [] };

// LeePerrySmith companion textures
await downloadFile('https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/LeePerrySmith/Map-COL.jpg', path.join(SHARED, 'models', 'Map-COL.jpg'));
await downloadFile('https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/LeePerrySmith/Infinite-Level_02_Tangent_SmoothUV.jpg', path.join(SHARED, 'models', 'Infinite-Level_02_Tangent_SmoothUV.jpg'));

for (const item of DIRECT_GLBS) {
  const outPath = path.join(SHARED, item.dir, item.file);
  console.log(`Downloading ${item.id} -> ${item.dir}/${item.file}`);
  await downloadFile(item.url, outPath);
  const hashInfo = auditGlb(outPath);
  const struct = await inspectGlbStructure(outPath);
  manifest.assets.push({ ...item, relativePath: `${item.dir}/${item.file}`, ...hashInfo, ...struct });
}

for (const [localName, rel] of RPM_ANIMATIONS) {
  const outPath = path.join(SHARED, 'models', 'animations', localName);
  console.log(`Downloading RPM animation ${localName}`);
  try {
    await downloadFile(`https://raw.githubusercontent.com/readyplayerme/animation-library/master/masculine/glb/${rel}`, outPath);
  } catch (err) {
    console.warn(`Skipped RPM anim ${localName}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

for (const hdr of HDRIS) {
  const outPath = path.join(SHARED, 'hdri', hdr.file);
  console.log(`Downloading HDRI ${hdr.file}`);
  try {
    await downloadFile(hdr.url, outPath);
    const hashInfo = auditGlb(outPath);
    manifest.assets.push({
      id: hdr.id,
      dir: 'hdri',
      file: hdr.file,
      relativePath: `hdri/${hdr.file}`,
      license: hdr.license,
      category: 'lighting-preset',
      tags: ['hdri', 'lighting'],
      ...hashInfo,
    });
  } catch (err) {
    console.warn(`Skipped HDRI ${hdr.file}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

for (const ph of POLYHAVEN_MODELS) {
  const outPath = path.join(SHARED, ph.dir, ph.file);
  console.log(`Packing PolyHaven CC0 ${ph.phId} -> ${ph.dir}/${ph.file}`);
  try {
    await packPolyHavenGltfToGlb(ph.phId, outPath);
    const hashInfo = auditGlb(outPath);
    const struct = await inspectGlbStructure(outPath);
    manifest.assets.push({
      id: ph.id,
      dir: ph.dir,
      file: ph.file,
      relativePath: `${ph.dir}/${ph.file}`,
      license: 'CC0 (Poly Haven)',
      category: 'object-model',
      tags: ph.tags,
      ...hashInfo,
      ...struct,
    });
  } catch (err) {
    console.warn(`Skipped PolyHaven ${ph.phId}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

const manifestPath = path.join(SHARED, 'asset-manifest.json');

for (const texId of POLYHAVEN_TEXTURES) {
  const texDir = path.join(SHARED, 'textures', texId);
  fs.mkdirSync(texDir, { recursive: true });
  const diffOut = path.join(texDir, 'diff.jpg');
  const norOut = path.join(texDir, 'nor.jpg');
  const roughOut = path.join(texDir, 'rough.jpg');
  if (fs.existsSync(diffOut) && fs.existsSync(norOut) && fs.existsSync(roughOut)) {
    manifest.assets.push({
      id: `tex-${texId}`,
      dir: `textures/${texId}`,
      file: 'diff.jpg',
      relativePath: `textures/${texId}/diff.jpg`,
      license: 'CC0 (Poly Haven)',
      category: 'texture',
      tags: ['pbr', 'texture', texId],
      ...auditGlb(diffOut),
    });
    continue;
  }
  console.log(`Downloading PolyHaven 1K PBR texture set -> textures/${texId}`);
  try {
    const metaRes = await fetch(`https://api.polyhaven.com/files/${texId}`, {
      headers: { 'User-Agent': 'zackd-asset-pipeline/3.1' },
      signal: AbortSignal.timeout(25000),
    });
    const meta = await metaRes.json();
    const diffUrl = meta.Diffuse?.['1k']?.jpg?.url || meta.Albedo?.['1k']?.jpg?.url;
    const norUrl = meta.nor_gl?.['1k']?.jpg?.url;
    const roughUrl = meta.Rough?.['1k']?.jpg?.url || meta.arm?.['1k']?.jpg?.url;
    if (diffUrl) await downloadFile(diffUrl, diffOut);
    if (norUrl) await downloadFile(norUrl, norOut);
    if (roughUrl) await downloadFile(roughUrl, roughOut);
    if (fs.existsSync(diffOut)) {
      manifest.assets.push({
        id: `tex-${texId}`,
        dir: `textures/${texId}`,
        file: 'diff.jpg',
        relativePath: `textures/${texId}/diff.jpg`,
        license: 'CC0 (Poly Haven)',
        category: 'texture',
        tags: ['pbr', 'texture', texId],
        ...auditGlb(diffOut),
      });
    }
  } catch (err) {
    console.warn(`Skipped texture ${texId}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
console.log(`Wrote ${manifest.assets.length} verified assets -> ${manifestPath}`);
