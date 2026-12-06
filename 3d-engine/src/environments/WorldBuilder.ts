/**
 * WorldBuilder.ts
 * Constructs realistic, non-repetitive 3D environments inside one persistent scene:
 * - Natural Forest & Mountain landscapes (sculpted fbm terrain, stream water, multi-branch trees, ferns, eroded boulders)
 * - Indoor Architectural rooms (workshop, laboratory, hospital, home) with doorway portals connecting seamlessly to exteriors
 * - Urban / Industrial / Historical / Space / Ocean / Desert / Studio Void / Medical Macro environments
 */

import * as THREE from 'three';
import { fbm2D, hashFloat, hashString } from '../core/DeterministicRuntime.js';
import { PBRMaterialEngine } from '../materials/PBRMaterialEngine.js';
import { attachFoliageWindShader, createWaterShader } from '../materials/ShaderLibrary.js';
import { createBeveledBoxGeometry, createFernTuftGeometry, createProceduralTreeGroup, createRockGeometry } from '../objects/GeometryGenerator.js';
import type { AtmosphereEngine } from './AtmosphereEngine.js';
import type { EnvironmentBlueprint } from './EnvironmentDesigner.js';
import type { BuiltEnvironmentZone } from './EnvironmentRegistry.js';

export class WorldBuilder {
  private readonly matEngine: PBRMaterialEngine;

  constructor(matEngine = new PBRMaterialEngine()) {
    this.matEngine = matEngine;
  }

  public buildZone(bp: EnvironmentBlueprint, atmosphere?: AtmosphereEngine): BuiltEnvironmentZone {
    const group = new THREE.Group();
    group.name = `env_${bp.id}`;
    const [ox, oy, oz] = bp.origin;
    group.position.set(ox, oy, oz);
    const seed = hashString(bp.seed);

    const [W, H, D] = bp.sizeM;
    const cat = bp.category;

    const heightLocal = (lx: number, lz: number): number => {
      if (bp.terrainReliefM <= 0.001) return 0;
      // Flatten gently near center path/clearing so characters & buildings sit cleanly
      const distCenter = Math.hypot(lx, lz);
      const clearing = Math.min(1, Math.max(0, (distCenter - 3.5) / 5.5));
      const pathClear = Math.min(1, Math.max(0, (Math.abs(lx) - 1.6) / 2.4));
      const n = fbm2D(lx * 0.08, lz * 0.08, 4, 2.05, 0.52, seed);
      const ridge = Math.pow(Math.max(0, fbm2D(lx * 0.04 + 12, lz * 0.04 - 8, 3, 2.1, 0.5, seed + 99)), 1.6);
      return (n * 0.55 + ridge * 0.65) * bp.terrainReliefM * clearing * pathClear;
    };

    if (cat === 'studio-void') {
      const floorGeo = new THREE.PlaneGeometry(W, D);
      floorGeo.rotateX(-Math.PI / 2);
      const shadowMat = new THREE.ShadowMaterial({ opacity: 0.24 });
      const floor = new THREE.Mesh(floorGeo, shadowMat);
      floor.receiveShadow = true;
      group.add(floor);
      return { blueprint: bp, group, heightAt: () => oy };
    }

    if (cat === 'forest' || cat === 'mountain' || cat === 'desert' || cat === 'outdoor' || cat === 'ocean' || cat === 'historical' || cat === 'fantasy') {
      const segs = 96;
      const tGeo = new THREE.PlaneGeometry(W, D, segs, segs);
      tGeo.rotateX(-Math.PI / 2);
      const pos = tGeo.attributes.position as THREE.BufferAttribute;
      const colors = new Float32Array(pos.count * 3);
      const cSoil = new THREE.Color(cat === 'desert' ? '#D6B682' : '#5E4731');
      const cGrass = new THREE.Color(cat === 'desert' ? '#C7A167' : cat === 'mountain' ? '#516346' : '#3B652D');
      const cRock = new THREE.Color('#666862');
      const tmpC = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i);
        const lz = pos.getZ(i);
        const ly = heightLocal(lx, lz);
        pos.setY(i, ly);
        const trailMask = Math.exp(-Math.pow(lx / 1.8, 2));
        const rockMask = Math.min(1, Math.max(0, (ly - bp.terrainReliefM * 0.65) / Math.max(0.2, bp.terrainReliefM * 0.45)));
        tmpC.copy(cGrass).lerp(cSoil, trailMask * 0.62).lerp(cRock, rockMask);
        colors[i * 3] = tmpC.r;
        colors[i * 3 + 1] = tmpC.g;
        colors[i * 3 + 2] = tmpC.b;
      }
      tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      tGeo.computeVertexNormals();

      const terrainMat = this.matEngine.create({
        category: 'soil',
        color: cat === 'desert' ? '#EADBC2' : '#BCC8A2',
        secondaryColor: cat === 'desert' ? '#CBB492' : '#7D8E62',
        roughness: 0.94,
        repeat: [10, 10],
        seed: `${bp.id}-terrain`,
      }) as THREE.MeshPhysicalMaterial;
      terrainMat.vertexColors = true;
      const terrain = new THREE.Mesh(tGeo, terrainMat);
      terrain.receiveShadow = true;
      group.add(terrain);

      // Distant surrounding terrain horizon ring so world never ends in an abrupt sky drop-off
      const skirtGeo = new THREE.RingGeometry(Math.max(W, D) * 0.48, 175, 48, 4);
      skirtGeo.rotateX(-Math.PI / 2);
      const sPos = skirtGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sPos.count; i++) {
        const sx = sPos.getX(i);
        const sz = sPos.getZ(i);
        const r = Math.hypot(sx, sz);
        const outerK = Math.max(0, (r - Math.max(W, D) * 0.52) / 110);
        const ridge = Math.max(0, fbm2D(sx * 0.025, sz * 0.025, 3, 2.0, 0.55, seed + 511)) * 18.0;
        sPos.setY(i, ridge * outerK - 0.15);
      }
      skirtGeo.computeVertexNormals();
      const skirtMat = this.matEngine.create({
        category: 'soil',
        color: cat === 'desert' ? '#B99867' : '#3C5438',
        secondaryColor: cat === 'desert' ? '#96774C' : '#2C3F2B',
        roughness: 0.94,
        repeat: [16, 16],
        seed: `${bp.id}-horizon`,
      });
      const skirt = new THREE.Mesh(skirtGeo, skirtMat);
      skirt.receiveShadow = true;
      group.add(skirt);

      // Optional stream / water plane
      if (bp.waterLevelM != null || cat === 'ocean') {
        const wMat = createWaterShader();
        const wGeo = new THREE.PlaneGeometry(W, D, 48, 48);
        wGeo.rotateX(-Math.PI / 2);
        const water = new THREE.Mesh(wGeo, wMat);
        water.position.y = bp.waterLevelM ?? 0.05;
        water.userData.waterShader = wMat;
        group.add(water);
      }

      // Trees with wind shader & controlled jittered placement (keeping central path clear)
      if (bp.foliageCount > 0) {
        const barkMat = this.matEngine.create({ category: 'wood', color: '#5A412F', secondaryColor: '#3B281B', roughness: 0.9, repeat: [2, 5], seed: `${bp.id}-bark` });
        const foliageMat = this.matEngine.create({ category: 'foliage', color: '#3E6B33', secondaryColor: '#56853F', roughness: 0.9, clearcoat: 0, seed: `${bp.id}-leaf` }) as THREE.MeshPhysicalMaterial;
        if (atmosphere) {
          attachFoliageWindShader(foliageMat, atmosphere.windStrengthUniform, atmosphere.windTimeUniform);
        }

        const nTrees = bp.foliageCount;
        let placed = 0;
        for (let i = 0; placed < nTrees && i < nTrees * 6; i++) {
          const lx = (hashFloat(i * 3 + 1, seed + 11) - 0.5) * (W * 0.85);
          const lz = (hashFloat(i * 3 + 2, seed + 12) - 0.5) * (D * 0.85);
          // Keep central trail corridor clear so subjects/cameras travel unobstructed
          if (Math.abs(lx) < 2.3 && Math.abs(lz) < D * 0.45) continue;
          const treeH = 4.2 + hashFloat(i, seed + 13) * 3.8;
          const tree = createProceduralTreeGroup(treeH, seed + i * 17, barkMat, foliageMat);
          tree.position.set(lx, heightLocal(lx, lz) - 0.05, lz);
          tree.rotation.y = hashFloat(i, seed + 14) * Math.PI * 2;
          group.add(tree);
          placed++;
        }

        // Instanced organic forest fern & grass blade tufts (zero shiny cones)
        const fernMat = this.matEngine.create({ category: 'foliage', color: '#457335', secondaryColor: '#305224', roughness: 0.9, clearcoat: 0, doubleSide: true, seed: `${bp.id}-fern` }) as THREE.MeshPhysicalMaterial;
        if (atmosphere) {
          attachFoliageWindShader(fernMat, atmosphere.windStrengthUniform, atmosphere.windTimeUniform);
        }
        const fernGeo = createFernTuftGeometry(0.36, 0.42);
        const nFerns = Math.min(180, nTrees * 6);
        const ferns = new THREE.InstancedMesh(fernGeo, fernMat, nFerns);
        ferns.castShadow = true;
        ferns.receiveShadow = true;
        const dummy = new THREE.Object3D();
        for (let i = 0; i < nFerns; i++) {
          let lx = (hashFloat(i * 5 + 1, seed + 41) - 0.5) * (W * 0.82);
          const lz = (hashFloat(i * 5 + 2, seed + 42) - 0.5) * (D * 0.82);
          if (Math.abs(lx) < 1.35) lx += (lx >= 0 ? 1 : -1) * 1.4;
          const s = 0.65 + hashFloat(i, seed + 43) * 0.9;
          dummy.position.set(lx, heightLocal(lx, lz), lz);
          dummy.rotation.set((hashFloat(i, 44) - 0.5) * 0.2, hashFloat(i, 45) * 6.28, (hashFloat(i, 46) - 0.5) * 0.2);
          dummy.scale.set(s, s * 0.85, s);
          dummy.updateMatrix();
          ferns.setMatrixAt(i, dummy.matrix);
        }
        ferns.instanceMatrix.needsUpdate = true;
        group.add(ferns);
      }

      // Eroded boulders
      if (bp.rockCount > 0) {
        const rockMat = this.matEngine.create({ category: 'stone', color: '#696D70', secondaryColor: '#484B4E', seed: `${bp.id}-rocks` });
        for (let i = 0; i < bp.rockCount; i++) {
          let lx = (hashFloat(i * 4 + 1, seed + 71) - 0.5) * (W * 0.78);
          const lz = (hashFloat(i * 4 + 2, seed + 72) - 0.5) * (D * 0.78);
          if (Math.abs(lx) < 1.6) lx += (lx >= 0 ? 1 : -1) * 1.8;
          const r = 0.25 + hashFloat(i, seed + 73) * 0.65;
          const rock = new THREE.Mesh(createRockGeometry(r, seed + i * 29, 2), rockMat);
          rock.position.set(lx, heightLocal(lx, lz) + r * 0.28, lz);
          rock.rotation.set(hashFloat(i, 74) * 0.4, hashFloat(i, 75) * 6.28, 0);
          rock.castShadow = rock.receiveShadow = true;
          group.add(rock);
        }
      }
    } else if (cat === 'city' || cat === 'street') {
      // Genuine Urban City Street: asphalt road, lane markings, raised curbs, sidewalks, building facades & streetlamps
      const roadW = Math.min(7.2, W * 0.42);
      const sideWalkW = (W - roadW) * 0.5;
      const isRain = bp.atmosphere.particleKind === 'rain';

      const roadMat = this.matEngine.create({
        category: 'stone',
        color: isRain ? '#1C2027' : '#2C3038',
        secondaryColor: isRain ? '#111419' : '#22262D',
        roughness: isRain ? 0.24 : 0.78,
        clearcoat: isRain ? 0.75 : 0.0,
        clearcoatRoughness: isRain ? 0.14 : 0.6,
        repeat: [2, 8],
        seed: `${bp.id}-asphalt`,
      });
      roadMat.name = 'street_asphalt';
      const road = new THREE.Mesh(createBeveledBoxGeometry(roadW, 0.12, D, 0.004), roadMat);
      road.name = 'street_road_surface';
      road.position.set(0, -0.06, 0);
      road.receiveShadow = true;
      group.add(road);

      // Rain puddles with crisp specular clearcoat mirror sheen along curb gutters
      if (isRain) {
        const puddleMat = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color('#131820'),
          roughness: 0.03,
          metalness: 0.08,
          clearcoat: 1.0,
          clearcoatRoughness: 0.02,
          transparent: true,
          opacity: 0.72,
        });
        for (let pi = 0; pi < 9; pi++) {
          const pw = 0.75 + hashFloat(pi * 3, seed + 19) * 0.85;
          const pz = -D * 0.38 + (pi / 8) * D * 0.76;
          const px = (pi % 2 === 0 ? -1 : 1) * (roadW * 0.34 + hashFloat(pi, seed + 22) * 0.65);
          const pGeo = new THREE.CircleGeometry(pw, 20);
          pGeo.rotateX(-Math.PI / 2);
          const puddle = new THREE.Mesh(pGeo, puddleMat);
          puddle.name = `street_puddle_${pi}`;
          puddle.scale.set(1, 1, 1.5 + hashFloat(pi + 5, seed) * 0.9);
          puddle.position.set(px, 0.005, pz);
          puddle.receiveShadow = true;
          group.add(puddle);
        }
      }

      // Dashed yellow/white road center lines
      const stripeMat = this.matEngine.create({
        category: 'plaster',
        color: '#D8C98A',
        roughness: isRain ? 0.32 : 0.72,
        seed: `${bp.id}-stripe`,
      });
      for (let z = -D * 0.44; z <= D * 0.44; z += 3.2) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.006, 1.5), stripeMat);
        dash.name = 'road_marking';
        dash.position.set(0, 0.004, z);
        dash.receiveShadow = true;
        group.add(dash);
      }

      // Raised concrete curbs & sidewalks on both sides (-X and +X)
      const sidewalkMat = this.matEngine.create({
        category: 'stone',
        color: isRain ? '#3C414A' : '#6A6E75',
        secondaryColor: isRain ? '#2B2F36' : '#565A61',
        roughness: isRain ? 0.34 : 0.86,
        clearcoat: isRain ? 0.55 : 0.0,
        clearcoatRoughness: 0.22,
        repeat: [3, 10],
        seed: `${bp.id}-sidewalk`,
      });
      sidewalkMat.name = 'street_sidewalk_mat';
      for (const sx of [-1, 1] as const) {
        const sw = new THREE.Mesh(createBeveledBoxGeometry(sideWalkW, 0.24, D, 0.012), sidewalkMat);
        sw.name = sx < 0 ? 'sidewalk_left_floor' : 'sidewalk_right_floor';
        sw.position.set(sx * (roadW * 0.5 + sideWalkW * 0.5), -0.02, 0);
        sw.receiveShadow = true;
        group.add(sw);

        // Urban building facades along outer edge of each sidewalk
        const isNightStreet =
          isRain ||
          (bp.atmosphere?.fogDensity ?? 0) >= 0.02 ||
          new THREE.Color(bp.atmosphere?.skyZenith ?? '#385C8A').getHSL({ h: 0, s: 0, l: 0 }).l < 0.22;

        const facadeMat = this.matEngine.create({
          category: 'stone',
          color: sx < 0 ? '#504742' : '#4C4A46',
          secondaryColor: '#2E2B29',
          roughness: 0.88,
          repeat: [4, 3],
          seed: `${bp.id}-facade-${sx}`,
        });
        facadeMat.name = 'street_building_facade';
        const sillMat = this.matEngine.create({
          category: 'stone',
          color: '#2A2E35',
          roughness: 0.82,
          seed: `${bp.id}-sill-${sx}`,
        });
        const winGlassLitMat = this.matEngine.create({
          category: isNightStreet ? 'emissive' : 'metal',
          color: isNightStreet ? '#3A2E22' : '#1E2836',
          emissive: isNightStreet ? '#FFBA66' : '#000000',
          emissiveIntensity: isNightStreet ? 0.55 : 0,
          metalness: isNightStreet ? 0.05 : 0.24,
          roughness: 0.38,
          seed: `${bp.id}-bwin-lit-${sx}`,
        });
        const winGlassDarkMat = this.matEngine.create({
          category: 'metal',
          color: isNightStreet ? '#131922' : '#212D3C',
          metalness: 0.25,
          roughness: 0.36,
          seed: `${bp.id}-bwin-dark-${sx}`,
        });

        const segLen = 6.5;
        const countB = Math.max(3, Math.floor(D / segLen));
        for (let bi = 0; bi < countB; bi++) {
          const bH = 7.5 + hashFloat(bi * 7 + (sx > 0 ? 11 : 3), seed) * 5.2;
          const bW = Math.max(3.6, sideWalkW * 0.6);
          const bZ = -D * 0.5 + (bi + 0.5) * (D / countB);
          const bX = sx * (roadW * 0.5 + sideWalkW - bW * 0.35);
          // Flush continuous masonry buildings (no vertical alley cracks leaking horizon gaps)
          const bldg = new THREE.Mesh(createBeveledBoxGeometry(bW, bH, D / countB + 0.06, 0.02), facadeMat);
          bldg.name = `urban_building_${sx < 0 ? 'L' : 'R'}_${bi}`;
          bldg.position.set(bX, bH * 0.5, bZ);
          bldg.castShadow = bldg.receiveShadow = true;
          group.add(bldg);

          // Top architectural roof cornice + ground storefront base ledge
          const cornice = new THREE.Mesh(createBeveledBoxGeometry(bW + 0.18, 0.28, D / countB + 0.14, 0.02), sillMat);
          cornice.position.set(bX, bH + 0.08, bZ);
          const plinth = new THREE.Mesh(createBeveledBoxGeometry(bW + 0.08, 0.55, D / countB + 0.08, 0.015), sillMat);
          plinth.position.set(bX, 0.275, bZ);
          group.add(cornice, plinth);

          // Recessed framed windows with sills and dark timber mullions
          const faceX = bX - sx * (bW * 0.5 + 0.012);
          for (let row = 0; row < 2; row++) {
            for (let col = -1; col <= 1; col += 2) {
              if (hashFloat(bi * 19 + row * 5 + col, seed) < 0.18) continue;
              const isLit = isNightStreet && hashFloat(bi * 31 + row * 11 + col, seed) > 0.45;
              const wy = 2.0 + row * 2.55;
              const wz = bZ + col * 1.45;

              const frame = new THREE.Mesh(createBeveledBoxGeometry(0.09, 1.58, 1.28, 0.008), sillMat);
              frame.position.set(faceX + sx * 0.015, wy, wz);
              const sill = new THREE.Mesh(createBeveledBoxGeometry(0.16, 0.08, 1.38, 0.008), sillMat);
              sill.position.set(faceX - sx * 0.02, wy - 0.79, wz);
              const win = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.42), isLit ? winGlassLitMat : winGlassDarkMat);
              win.name = `building_window_${bi}_${row}`;
              win.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;
              win.position.set(faceX - sx * 0.032, wy, wz);
              const barV = new THREE.Mesh(createBeveledBoxGeometry(0.05, 1.44, 0.05, 0.002), sillMat);
              barV.position.set(faceX - sx * 0.036, wy, wz);
              const barH = new THREE.Mesh(createBeveledBoxGeometry(0.05, 0.05, 1.14, 0.002), sillMat);
              barH.position.set(faceX - sx * 0.036, wy, wz);
              group.add(frame, sill, win, barV, barH);
            }
          }
        }
      }

      // Extended urban ground skirt & far corridor backdrop structures so cameras never glimpse empty horizon gaps
      const groundSkirt = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), roadMat);
      groundSkirt.name = 'urban_horizon_skirt';
      groundSkirt.rotation.x = -Math.PI / 2;
      groundSkirt.position.y = -0.125;
      groundSkirt.receiveShadow = true;
      group.add(groundSkirt);

      const farMat = this.matEngine.create({
        category: 'stone',
        color: '#2F343D',
        secondaryColor: '#22262E',
        roughness: 0.9,
        repeat: [6, 3],
        seed: `${bp.id}-farblock`,
      });
      for (const endSign of [-1, 1] as const) {
        const endZ = endSign * (D * 0.5 + 14);
        for (let bx = -12; bx <= 12; bx += 6) {
          if (Math.abs(bx) < 2) continue; // Keep road centerline open for distant traffic spawns
          const fh = 8 + hashFloat(bx + endSign * 17, seed) * 6;
          const fb = new THREE.Mesh(createBeveledBoxGeometry(5.6, fh, 5.2, 0.02), farMat);
          fb.name = `urban_far_block_${endSign > 0 ? 'N' : 'S'}_${bx}`;
          fb.position.set(bx, fh * 0.5 - 0.1, endZ);
          group.add(fb);
        }
      }
    } else if (
      cat === 'indoor' ||
      cat === 'restaurant' ||
      cat === 'laboratory' ||
      cat === 'hospital' ||
      cat === 'industrial' ||
      cat === 'home' ||
      cat === 'underground'
    ) {
      // Architectural interior / restaurant / workshop / lab / tunnel enclosure with optional open doorway portals
      const isCleanLab = cat === 'laboratory' || cat === 'hospital';
      const isRest = cat === 'restaurant';
      const isUnder = cat === 'underground';
      const floorMat = this.matEngine.create({
        category: isCleanLab ? 'stone' : cat === 'home' || isRest ? 'wood' : 'stone',
        color: isCleanLab ? '#727C88' : isRest ? '#5C3C26' : cat === 'home' ? '#7E5A3C' : '#3C4148',
        roughness: isCleanLab ? 0.78 : isRest ? 0.68 : undefined,
        repeat: [4, 4],
        seed: `${bp.id}-floor`,
      });
      const wallMat = this.matEngine.create({
        category: isUnder ? 'stone' : 'plaster',
        color: isCleanLab ? '#2D3642' : isRest ? '#C9B398' : cat === 'industrial' ? '#565D66' : isUnder ? '#363A42' : '#DDD5C8',
        secondaryColor: isCleanLab ? '#222A34' : isRest ? '#A88E72' : cat === 'industrial' ? '#484E56' : '#CFC6B8',
        roughness: 0.9,
        repeat: [3, 1.5],
        seed: `${bp.id}-wall`,
      });
      const trimMat = this.matEngine.create({
        category: isRest ? 'wood' : 'metal',
        color: isRest ? '#3C2416' : '#333B44',
        seed: `${bp.id}-trim`,
      });

      const floor = new THREE.Mesh(createBeveledBoxGeometry(W, 0.12, D, 0.005), floorMat);
      floor.name = 'interior_floor';
      floor.position.set(0, -0.06, 0);
      floor.receiveShadow = true;
      group.add(floor);
      floorMat.name = 'interior_floor_mat';
      wallMat.name = 'interior_wall_mat';

      // Left & Right walls
      for (const sx of [-1, 1]) {
        const wall = new THREE.Mesh(createBeveledBoxGeometry(0.18, H, D, 0.005), wallMat);
        wall.name = sx < 0 ? 'interior_wall_left' : 'interior_wall_right';
        wall.position.set(sx * (W * 0.5), H * 0.5, 0);
        wall.castShadow = wall.receiveShadow = true;
        group.add(wall);

        if (isRest) {
          const wainscot = new THREE.Mesh(createBeveledBoxGeometry(0.05, 1.05, D - 0.1, 0.004), trimMat);
          wainscot.position.set(sx * (W * 0.5 - 0.11), 0.525, 0);
          group.add(wainscot);
        }
      }

      // Front & back walls: cut open doorway portals ONLY where explicitly requested by openPortals
      const doorW = Math.min(2.2, W * 0.36);
      const doorH = Math.min(2.6, H * 0.72);
      const sideW = (W - doorW) * 0.5;
      const portals = new Set(bp.openPortals ?? []);

      for (const [portalKey, sz] of [
        ['-z', -1],
        ['+z', 1],
      ] as const) {
        if (portals.has(portalKey)) {
          for (const sx of [-1, 1]) {
            const panel = new THREE.Mesh(createBeveledBoxGeometry(sideW, H, 0.18, 0.004), wallMat);
            panel.name = `portal_wall_${portalKey}_${sx < 0 ? 'L' : 'R'}`;
            panel.position.set(sx * (doorW * 0.5 + sideW * 0.5), H * 0.5, sz * (D * 0.5));
            panel.castShadow = panel.receiveShadow = true;
            group.add(panel);
          }
          const header = new THREE.Mesh(createBeveledBoxGeometry(doorW, H - doorH, 0.18, 0.004), wallMat);
          header.name = `portal_header_${portalKey}`;
          header.position.set(0, doorH + (H - doorH) * 0.5, sz * (D * 0.5));
          header.castShadow = header.receiveShadow = true;
          group.add(header);

          const casingTop = new THREE.Mesh(createBeveledBoxGeometry(doorW + 0.12, 0.1, 0.24, 0.004), trimMat);
          casingTop.position.set(0, doorH, sz * (D * 0.5));
          group.add(casingTop);
        } else {
          const solidWall = new THREE.Mesh(createBeveledBoxGeometry(W, H, 0.18, 0.005), wallMat);
          solidWall.name = `solid_wall_${portalKey}`;
          solidWall.position.set(0, H * 0.5, sz * (D * 0.5));
          solidWall.castShadow = solidWall.receiveShadow = true;
          group.add(solidWall);
        }
      }

      // Baseboards + architectural pilasters + curtain-framed window on -X wall
      const baseH = 0.14;
      for (const sx of [-1, 1]) {
        const bb = new THREE.Mesh(createBeveledBoxGeometry(0.04, baseH, D, 0.003), trimMat);
        bb.position.set(sx * (W * 0.5 - 0.1), baseH * 0.5, 0);
        group.add(bb);
        for (const pz of [-D * 0.25, D * 0.25]) {
          const pilaster = new THREE.Mesh(createBeveledBoxGeometry(0.09, H - 0.1, 0.22, 0.004), trimMat);
          pilaster.position.set(sx * (W * 0.5 - 0.1), H * 0.5, pz);
          pilaster.castShadow = true;
          group.add(pilaster);
        }
      }
      if (bp.includeWindow !== false) {
        const winFrame = new THREE.Mesh(createBeveledBoxGeometry(0.09, 1.62, 2.42, 0.004), trimMat);
        winFrame.position.set(-W * 0.5 + 0.11, H * 0.52, -D * 0.12);
        group.add(winFrame);
        const winPaneMat = this.matEngine.create({
          category: 'metal',
          color: isRest ? '#5B6A7A' : '#3E5166',
          metalness: 0.25,
          roughness: 0.22,
          emissive: isRest ? '#344150' : '#223142',
          emissiveIntensity: 0.16,
          seed: `${bp.id}-win`,
        });
        const winPane = new THREE.Mesh(new THREE.PlaneGeometry(2.16, 1.38), winPaneMat);
        winPane.rotation.y = Math.PI / 2;
        winPane.position.set(-W * 0.5 + 0.155, H * 0.52, -D * 0.12);
        group.add(winPane);

        // Interior window mullions & velvet drapery panels flanking window frame
        const vBar = new THREE.Mesh(createBeveledBoxGeometry(0.06, 1.4, 0.06, 0.003), trimMat);
        vBar.position.set(-W * 0.5 + 0.145, H * 0.52, -D * 0.12);
        const hBar = new THREE.Mesh(createBeveledBoxGeometry(0.06, 0.06, 2.2, 0.003), trimMat);
        hBar.position.set(-W * 0.5 + 0.145, H * 0.52, -D * 0.12);
        const drapeMat = this.matEngine.create({
          category: 'fabric',
          color: isRest ? '#4C2824' : '#323E4C',
          roughness: 0.9,
          sheen: 0.08,
          seed: `${bp.id}-drape`,
        });
        const drapeL = new THREE.Mesh(createBeveledBoxGeometry(0.11, 2.1, 0.32, 0.02), drapeMat);
        drapeL.position.set(-W * 0.5 + 0.16, H * 0.48, -D * 0.12 - 1.24);
        const drapeR = new THREE.Mesh(createBeveledBoxGeometry(0.11, 2.1, 0.32, 0.02), drapeMat);
        drapeR.position.set(-W * 0.5 + 0.16, H * 0.48, -D * 0.12 + 1.24);
        group.add(vBar, hBar, drapeL, drapeR);
      }

      // Structural ceiling slab + beams (prevents exposed sky gaps in upward/low-angle shots)
      const ceiling = new THREE.Mesh(createBeveledBoxGeometry(W, 0.12, D, 0.004), wallMat);
      ceiling.name = 'interior_ceiling';
      ceiling.position.set(0, H + 0.04, 0);
      ceiling.receiveShadow = true;
      group.add(ceiling);

      for (let i = -1; i <= 1; i++) {
        const beam = new THREE.Mesh(createBeveledBoxGeometry(W, 0.14, 0.22, 0.005), trimMat);
        beam.position.set(0, H - 0.07, i * (D * 0.28));
        beam.castShadow = true;
        group.add(beam);
      }
    } else if (cat === 'space') {
      // Orbital deck / asteroid field
      const rockMat = this.matEngine.create({ category: 'stone', color: '#4B4F59', seed: `${bp.id}-asteroid` });
      for (let i = 0; i < 16; i++) {
        const r = 0.35 + hashFloat(i, seed + 81) * 1.4;
        const m = new THREE.Mesh(createRockGeometry(r, seed + i * 31, 2), rockMat);
        m.position.set(
          (hashFloat(i * 3, seed + 82) - 0.5) * W,
          (hashFloat(i * 3 + 1, seed + 83) - 0.5) * H,
          (hashFloat(i * 3 + 2, seed + 84) - 0.5) * D
        );
        group.add(m);
      }
    }

    return {
      blueprint: bp,
      group,
      heightAt(wx: number, wz: number) {
        return oy + heightLocal(wx - ox, wz - oz);
      },
    };
  }
}
