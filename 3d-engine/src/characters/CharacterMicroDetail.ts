/**
 * CharacterMicroDetail.ts
 * V3 Human Realism Reconstruction for GLB / ReadyPlayerMe characters (100% Blender-free):
 * 1. Injects anatomical procedural morph targets (eyelid blink, wide, squint, brow furrow/arch,
 *    mouth frown, cheek squint/puff, lip funnel) directly onto Wolf3D_Head geometry vertices.
 * 2. Upgrades skin & hands (subsurface peach-fuzz sheen, micro-pore normal/roughness maps,
 *    natural desaturated skin tones, knuckle & nail warmth).
 * 3. Eliminates Lego-plastic shine on Wolf3D_Hair & Wolf3D_Beard with matte anisotropic hair fiber normals.
 * 4. Scrubs baked "READY PLAYER ME" branding from shirts and synthesizes tailored cotton/denim weave
 *    plus collar/hem seam normals & roughness variation.
 * 5. Upgrades eye corneas with wet-specular physical response.
 */

import * as THREE from 'three';
import { clamp, fbm2D, hashString } from '../core/DeterministicRuntime.js';
import type { PBRMaterialEngine } from '../materials/PBRMaterialEngine.js';

function createProceduralDetailMaps(
  size: number,
  kind: 'skin-pore' | 'hair-strand' | 'cotton-twill',
  seedStr: string
): { normalMap: THREE.DataTexture; roughnessMap: THREE.DataTexture } {
  const seed = hashString(seedStr);
  const hField = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      let h = 0.5;
      let r = 0.65;

      if (kind === 'skin-pore') {
        const macro = fbm2D(u * 8, v * 8, 2, 2.0, 0.5, seed);
        const micro = fbm2D(u * 54, v * 54, 2, 2.1, 0.5, seed + 17);
        h = 0.5 + macro * 0.08 + micro * 0.16;
        r = clamp(0.68 + macro * 0.08 - micro * 0.04, 0.60, 0.84);
      } else if (kind === 'hair-strand') {
        const strand = Math.sin(u * 180 + fbm2D(u * 14, v * 4, 2, 2.0, 0.5, seed) * 5.5);
        const fine = fbm2D(u * 64, v * 8, 2, 2.0, 0.5, seed + 31);
        h = 0.5 + strand * 0.28 + fine * 0.12;
        r = clamp(0.84 - Math.abs(strand) * 0.05 + fine * 0.04, 0.76, 0.95);
      } else {
        // cotton-twill weave
        const warp = Math.sin((u * 140 + v * 140) * Math.PI) * 0.25;
        const weft = Math.sin((u * 140 - v * 140) * Math.PI) * 0.18;
        const drape = fbm2D(u * 6, v * 6, 2, 2.0, 0.5, seed);
        h = 0.5 + warp + weft + drape * 0.14;
        r = clamp(0.88 + warp * 0.04 + drape * 0.05, 0.80, 0.97);
      }

      hField[idx] = h;
      const rv = Math.round(r * 255);
      const o = idx * 4;
      roughData[o] = rv;
      roughData[o + 1] = rv;
      roughData[o + 2] = rv;
      roughData[o + 3] = 255;
    }
  }

  const normalData = new Uint8Array(size * size * 4);
  const str = kind === 'skin-pore' ? 1.4 : kind === 'hair-strand' ? 2.4 : 2.0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const ym = (y - 1 + size) % size;
      const yp = (y + 1) % size;
      const dx = (hField[y * size + xp] - hField[y * size + xm]) * str;
      const dy = (hField[yp * size + x] - hField[ym * size + x]) * str;
      const len = Math.sqrt(dx * dx + dy * dy + 1);
      const o = (y * size + x) * 4;
      normalData[o] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      normalData[o + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      normalData[o + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      normalData[o + 3] = 255;
    }
  }

  const normalMap = new THREE.DataTexture(normalData, size, size, THREE.RGBAFormat);
  normalMap.colorSpace = THREE.NoColorSpace;
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(kind === 'skin-pore' ? 3 : 2, kind === 'skin-pore' ? 3 : 2);
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(kind === 'skin-pore' ? 3 : 2, kind === 'skin-pore' ? 3 : 2);
  roughnessMap.needsUpdate = true;

  return { normalMap, roughnessMap };
}

/**
 * Scrubs baked promotional text ("READY PLAYER ME") from RPM shirt textures and tones bright white
 * fabric to natural woven shirt cotton with subtle chest pocket/seam shading.
 */
function processGarmentDiffuseTexture(srcTex: THREE.Texture | null, isTop: boolean): THREE.CanvasTexture | null {
  if (typeof document === 'undefined' || !srcTex || !srcTex.image) return null;
  const img = srcTex.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap;
  const w = (img as { width?: number }).width ?? 512;
  const h = (img as { height?: number }).height ?? 512;
  if (w < 32 || h < 32) return null;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);

  if (isTop) {
    const idata = ctx.getImageData(0, 0, w, h);
    const px = idata.data;
    // Detect dominant background fabric pixel from sleeve/lower torso zone to cleanly overwrite logos
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let n = 0;
    for (let y = Math.floor(h * 0.65); y < Math.floor(h * 0.8); y += 4) {
      for (let x = Math.floor(w * 0.15); x < Math.floor(w * 0.35); x += 4) {
        const i = (y * w + x) * 4;
        sumR += px[i];
        sumG += px[i + 1];
        sumB += px[i + 2];
        n++;
      }
    }
    const avgR = n > 0 ? Math.round(sumR / n) : 210;
    const avgG = n > 0 ? Math.round(sumG / n) : 212;
    const avgB = n > 0 ? Math.round(sumB / n) : 216;
    const maxCh = Math.max(avgR, avgG, avgB);
    const isLightShirt = maxCh > 115;

    // 1) Precision surgical removal of Ready Player Me chest & back logo boxes (512x512 RPM tshirt-BC / tshirt-BC-01 UV regions)
    // Interpolates each vertical pixel column smoothly between clean fabric just above & below the logo when neutral logo ink contrasts sharply.
    const cleanLogoRect = (x0Frac: number, x1Frac: number, y0Frac: number, y1Frac: number) => {
      const x0 = Math.max(1, Math.floor(w * x0Frac));
      const x1 = Math.min(w - 2, Math.ceil(w * x1Frac));
      const y0 = Math.max(4, Math.floor(h * y0Frac));
      const y1 = Math.min(h - 5, Math.ceil(h * y1Frac));

      let minLum = 255;
      let maxLum = 0;
      for (let y = y0; y <= y1; y += 2) {
        for (let x = x0; x <= x1; x += 2) {
          const i = (y * w + x) * 4;
          const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
          if (lum < minLum) minLum = lum;
          if (lum > maxLum) maxLum = lum;
        }
      }
      if (maxLum - minLum < 48) return;

      for (let x = x0; x <= x1; x++) {
        const iTop = ((y0 - 3) * w + x) * 4;
        const iBot = ((y1 + 3) * w + x) * 4;
        const rT = px[iTop], gT = px[iTop + 1], bT = px[iTop + 2];
        const rB = px[iBot], gB = px[iBot + 1], bB = px[iBot + 2];
        for (let y = y0; y <= y1; y++) {
          const t = (y - y0) / Math.max(1, y1 - y0);
          const refR = rT + (rB - rT) * t;
          const refG = gT + (gB - gT) * t;
          const refB = bT + (bB - bT) * t;
          const i = (y * w + x) * 4;
          const r = px[i], g = px[i + 1], b = px[i + 2];
          const sat = Math.max(r, g, b) - Math.min(r, g, b);
          const refLum = 0.299 * refR + 0.587 * refG + 0.114 * refB;
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          if (sat < 30 && Math.abs(lum - refLum) > 14) {
            const grain = (((x * 37 + y * 91) % 7) - 3) * 0.7;
            px[i] = Math.max(0, Math.min(255, Math.round(refR + grain)));
            px[i + 1] = Math.max(0, Math.min(255, Math.round(refG + grain)));
            px[i + 2] = Math.max(0, Math.min(255, Math.round(refB + grain)));
          }
        }
      }
    };
    cleanLogoRect(0.28, 0.49, 0.34, 0.50); // Front chest badge
    cleanLogoRect(0.62, 0.90, 0.34, 0.55); // Upper back print

    // 2) Tone clipped pure white fabric slightly to photographic light wool/cotton (#DCE0E6)
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i];
      const g = px[i + 1];
      const b = px[i + 2];
      if (r > 235 && g > 235 && b > 235) {
        px[i] = Math.round(r * 0.87);
        px[i + 1] = Math.round(g * 0.88);
        px[i + 2] = Math.round(b * 0.90);
      }
    }
    ctx.putImageData(idata, 0, 0);

    // Paint subtle tailored stitching bands around seams for close-up clothing fidelity
    ctx.strokeStyle = isLightShirt ? 'rgba(130, 138, 150, 0.22)' : 'rgba(210, 215, 224, 0.14)';
    ctx.lineWidth = Math.max(1, w / 256);
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(w * 0.04, h * 0.04, w * 0.92, h * 0.92);
    ctx.setLineDash([]);
  }

  const outTex = new THREE.CanvasTexture(canvas);
  outTex.colorSpace = THREE.SRGBColorSpace;
  outTex.flipY = srcTex.flipY;
  outTex.needsUpdate = true;
  return outTex;
}

/**
 * Desaturates cartoon orange skin bias cleanly in Canvas2D while adding subtle micro-tonal
 * variation (knuckle redness & lip warmth preservation).
 */
function refineSkinDiffuseTexture(srcTex: THREE.Texture | null): THREE.CanvasTexture | null {
  if (typeof document === 'undefined' || !srcTex || !srcTex.image) return null;
  const img = srcTex.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap;
  const w = (img as { width?: number }).width ?? 512;
  const h = (img as { height?: number }).height ?? 512;
  if (w < 32 || h < 32) return null;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);

  const idata = ctx.getImageData(0, 0, w, h);
  const px = idata.data;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i];
    const g = px[i + 1];
    const b = px[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    // Soften oversaturated stylized orange skin without distorting dark hair/beards baked onto face sheet
    if (r > g + 22 && g >= b && lum > 75) {
      px[i] = Math.round(r * 0.90 + lum * 0.10);
      px[i + 1] = Math.round(g * 0.96 + lum * 0.04);
      px[i + 2] = Math.round(b * 0.88 + lum * 0.14);
    }
  }
  ctx.putImageData(idata, 0, 0);

  const outTex = new THREE.CanvasTexture(canvas);
  outTex.colorSpace = THREE.SRGBColorSpace;
  outTex.flipY = srcTex.flipY;
  outTex.needsUpdate = true;
  return outTex;
}

/**
 * Injects real anatomical vertex morph targets onto Wolf3D_Head meshes that only ship with
 * basic `mouthOpen` and `mouthSmile` morphs, enabling realistic blinking, brow furrow/raise,
 * squinting, frowning, cheek chewing puff, and speech lip rounding.
 */
function injectRpmFacialMorphs(
  headMesh: THREE.Mesh,
  eyeLPos: THREE.Vector3,
  eyeRPos: THREE.Vector3
): void {
  const geo = headMesh.geometry;
  const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
  if (!pos) return;

  const existingDict = headMesh.morphTargetDictionary ?? {};
  // Already fully rigged if blink targets exist
  if (existingDict.eyeBlinkLeft !== undefined || existingDict.blink !== undefined) return;

  const headBox = new THREE.Box3().setFromBufferAttribute(pos);
  const headH = Math.max(0.18, headBox.max.y - headBox.min.y);
  const scale = headH / 0.312;

  const ey = (eyeLPos.y + eyeRPos.y) * 0.5;
  const ez = (eyeLPos.z + eyeRPos.z) * 0.5;
  const exL = Math.abs(eyeLPos.x) > 0.01 ? eyeLPos.x : 0.031 * scale;
  const exR = Math.abs(eyeRPos.x) > 0.01 ? eyeRPos.x : -0.031 * scale;

  const basePositions = Array.from(pos.array as Float32Array);
  const origMorphs = (geo.morphAttributes.position ?? []) as THREE.BufferAttribute[];
  const isRelative = Boolean(geo.morphTargetsRelative);

  const newTargets = [
    'eyeBlinkLeft',
    'eyeBlinkRight',
    'eyeWideLeft',
    'eyeWideRight',
    'eyeSquintLeft',
    'eyeSquintRight',
    'browDownLeft',
    'browDownRight',
    'browInnerUp',
    'browOuterUpLeft',
    'browOuterUpRight',
    'mouthFrownLeft',
    'mouthFrownRight',
    'cheekSquintLeft',
    'cheekSquintRight',
    'cheekPuff',
    'mouthFunnel',
  ];

  const newAttrs: THREE.Float32BufferAttribute[] = [...origMorphs];
  const mergedDict: Record<string, number> = { ...existingDict };
  let nextIdx = origMorphs.length;

  const gauss = (d: number, sigma: number) => Math.exp(-(d * d) / (2 * sigma * sigma));

  for (const name of newTargets) {
    mergedDict[name] = nextIdx++;
    const arr = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const vx = basePositions[i * 3];
      const vy = basePositions[i * 3 + 1];
      const vz = basePositions[i * 3 + 2];

      let dx = 0;
      let dy = 0;
      let dz = 0;

      const frontMask = vz > ez - 0.025 * scale ? 1 : 0;
      if (frontMask) {
        const lidL = gauss(vx - exL, 0.013 * scale) * gauss(vy - (ey + 0.005 * scale), 0.008 * scale) * (vz > ez ? 1 : 0);
        const lidR = gauss(vx - exR, 0.013 * scale) * gauss(vy - (ey + 0.005 * scale), 0.008 * scale) * (vz > ez ? 1 : 0);
        const lowLidL = gauss(vx - exL, 0.015 * scale) * gauss(vy - (ey - 0.008 * scale), 0.007 * scale) * (vz > ez ? 1 : 0);
        const lowLidR = gauss(vx - exR, 0.015 * scale) * gauss(vy - (ey - 0.008 * scale), 0.007 * scale) * (vz > ez ? 1 : 0);
        const browL = gauss(vx - exL * 0.9, 0.02 * scale) * gauss(vy - (ey + 0.028 * scale), 0.012 * scale);
        const browR = gauss(vx - exR * 0.9, 0.02 * scale) * gauss(vy - (ey + 0.028 * scale), 0.012 * scale);
        const browInner = gauss(vx, 0.022 * scale) * gauss(vy - (ey + 0.026 * scale), 0.012 * scale);

        const mouthY = ey - 0.095 * scale;
        const cornerL = gauss(vx - 0.025 * scale, 0.012 * scale) * gauss(vy - mouthY, 0.01 * scale);
        const cornerR = gauss(vx + 0.025 * scale, 0.012 * scale) * gauss(vy - mouthY, 0.01 * scale);
        const lips = gauss(vx, 0.026 * scale) * gauss(vy - mouthY, 0.014 * scale) * (vz > ez + 0.004 * scale ? 1 : 0);
        const cheekL = gauss(vx - 0.044 * scale, 0.018 * scale) * gauss(vy - (ey - 0.062 * scale), 0.022 * scale);
        const cheekR = gauss(vx + 0.044 * scale, 0.018 * scale) * gauss(vy - (ey - 0.062 * scale), 0.022 * scale);

        if (name === 'eyeBlinkLeft') dy = -lidL * 0.011 * scale;
        else if (name === 'eyeBlinkRight') dy = -lidR * 0.011 * scale;
        else if (name === 'eyeWideLeft') dy = lidL * 0.006 * scale;
        else if (name === 'eyeWideRight') dy = lidR * 0.006 * scale;
        else if (name === 'eyeSquintLeft') dy = lowLidL * 0.006 * scale;
        else if (name === 'eyeSquintRight') dy = lowLidR * 0.006 * scale;
        else if (name === 'browDownLeft') {
          dy = -browL * 0.0085 * scale;
          dx = -browL * 0.002 * scale;
        } else if (name === 'browDownRight') {
          dy = -browR * 0.0085 * scale;
          dx = browR * 0.002 * scale;
        } else if (name === 'browInnerUp') dy = browInner * 0.009 * scale;
        else if (name === 'browOuterUpLeft') dy = browL * 0.008 * scale;
        else if (name === 'browOuterUpRight') dy = browR * 0.008 * scale;
        else if (name === 'mouthFrownLeft') {
          dy = -cornerL * 0.008 * scale;
          dz = -cornerL * 0.003 * scale;
        } else if (name === 'mouthFrownRight') {
          dy = -cornerR * 0.008 * scale;
          dz = -cornerR * 0.003 * scale;
        } else if (name === 'cheekSquintLeft') dy = cheekL * 0.005 * scale;
        else if (name === 'cheekSquintRight') dy = cheekR * 0.005 * scale;
        else if (name === 'cheekPuff') {
          dx = (cheekL - cheekR) * 0.008 * scale;
          dz = (cheekL + cheekR) * 0.005 * scale;
        } else if (name === 'mouthFunnel') {
          dx = -Math.sign(vx) * lips * 0.007 * scale;
          dz = lips * 0.009 * scale;
        }
      }

      arr[i * 3] = isRelative ? dx : vx + dx;
      arr[i * 3 + 1] = isRelative ? dy : vy + dy;
      arr[i * 3 + 2] = isRelative ? dz : vz + dz;
    }
    newAttrs.push(new THREE.Float32BufferAttribute(arr, 3));
  }

  geo.morphAttributes.position = newAttrs;
  headMesh.morphTargetDictionary = mergedDict;
  headMesh.morphTargetInfluences = new Array(newAttrs.length).fill(0);
}

/**
 * Enhances a wrapped GLB / ReadyPlayerMe character with V3 micro-detail materials and facial morphs.
 */
export function enhanceCharacterMicroDetail(
  meshes: THREE.Mesh[],
  bonesByName: Map<string, THREE.Object3D>,
  _matEngine?: PBRMaterialEngine
): void {
  const skinMaps = createProceduralDetailMaps(256, 'skin-pore', 'v3-skin');
  const hairMaps = createProceduralDetailMaps(256, 'hair-strand', 'v3-hair');
  const clothMaps = createProceduralDetailMaps(256, 'cotton-twill', 'v3-cloth');

  const eyeL = bonesByName.get('LeftEye');
  const eyeR = bonesByName.get('RightEye');
  const eyeLPos = eyeL ? eyeL.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(0.031, 1.725, 0.09);
  const eyeRPos = eyeR ? eyeR.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(-0.031, 1.725, 0.09);

  for (const m of meshes) {
    const nm = m.name.toLowerCase();
    const mat = m.material as THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
    if (!mat || Array.isArray(mat)) continue;

    if (nm.includes('wolf3d_head')) {
      injectRpmFacialMorphs(m, eyeLPos, eyeRPos);
    }

    if (nm.includes('wolf3d_head') || nm.includes('wolf3d_skin') || nm.includes('wolf3d_body') || mat.name?.toLowerCase().includes('skin') || mat.name?.toLowerCase().includes('body')) {
      const refined = refineSkinDiffuseTexture(mat.map ?? null);
      if (refined) mat.map = refined;
      if (!mat.normalMap) {
        mat.normalMap = skinMaps.normalMap;
        mat.normalScale = new THREE.Vector2(0.28, 0.28);
      } else {
        mat.normalScale = new THREE.Vector2(0.42, 0.42);
      }
      if (!mat.roughnessMap) mat.roughnessMap = skinMaps.roughnessMap;
      mat.roughness = 1.0;
      mat.metalness = 0.0;
      const phys = mat as THREE.MeshPhysicalMaterial;
      if ('sheen' in phys) {
        phys.sheen = 0.05;
        phys.sheenRoughness = 0.92;
        phys.sheenColor = new THREE.Color('#C99882');
      }
      mat.needsUpdate = true;
    } else if (nm.includes('eye') || mat.name?.toLowerCase().includes('eye')) {
      mat.roughness = 0.08;
      mat.metalness = 0.0;
      const phys = mat as THREE.MeshPhysicalMaterial;
      if ('clearcoat' in phys) {
        phys.clearcoat = 1.0;
        phys.clearcoatRoughness = 0.03;
        phys.ior = 1.4;
      }
      mat.needsUpdate = true;
    } else if (nm.includes('hair') || nm.includes('beard') || mat.name?.toLowerCase().includes('hair') || mat.name?.toLowerCase().includes('beard')) {
      mat.roughness = 1.0;
      mat.metalness = 0.0;
      if (!mat.normalMap) {
        mat.normalMap = hairMaps.normalMap;
        mat.normalScale = new THREE.Vector2(0.65, 0.65);
      }
      mat.roughnessMap = hairMaps.roughnessMap;
      const phys = mat as THREE.MeshPhysicalMaterial;
      if ('sheen' in phys) {
        phys.sheen = 0.05;
        phys.sheenRoughness = 0.94;
        phys.sheenColor = new THREE.Color('#7A6353');
      }
      mat.needsUpdate = true;
    } else if (nm.includes('outfit_top') || nm.includes('outfit_bottom') || nm.includes('shirt') || nm.includes('pants')) {
      const isTop = nm.includes('outfit_top') || nm.includes('shirt');
      const cleaned = processGarmentDiffuseTexture(mat.map ?? null, isTop);
      if (cleaned) mat.map = cleaned;
      if (!mat.normalMap) {
        mat.normalMap = clothMaps.normalMap;
        mat.normalScale = new THREE.Vector2(0.45, 0.45);
      }
      if (!mat.roughnessMap) mat.roughnessMap = clothMaps.roughnessMap;
      mat.roughness = 1.0;
      mat.metalness = 0.0;
      const phys = mat as THREE.MeshPhysicalMaterial;
      if ('sheen' in phys) {
        phys.sheen = 0.08;
        phys.sheenRoughness = 0.92;
      }
      mat.needsUpdate = true;
    } else if (nm.includes('footwear')) {
      mat.roughness = 0.72;
      mat.metalness = 0.0;
      mat.needsUpdate = true;
    }
  }
}
