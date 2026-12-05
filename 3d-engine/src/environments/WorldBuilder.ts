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
    } else if (
      cat === 'indoor' ||
      cat === 'laboratory' ||
      cat === 'hospital' ||
      cat === 'industrial' ||
      cat === 'home' ||
      cat === 'city' ||
      cat === 'street' ||
      cat === 'underground'
    ) {
      // Architectural interior / workshop / lab enclosure with open doorway portals on -Z and +Z
      const isCleanLab = cat === 'laboratory' || cat === 'hospital';
      const floorMat = this.matEngine.create({
        category: isCleanLab ? 'stone' : cat === 'home' ? 'wood' : 'stone',
        color: isCleanLab ? '#727C88' : cat === 'home' ? '#7E5A3C' : '#4C5259',
        roughness: isCleanLab ? 0.78 : undefined,
        repeat: [4, 4],
        seed: `${bp.id}-floor`,
      });
      const wallMat = this.matEngine.create({
        category: 'plaster',
        color: isCleanLab ? '#2D3642' : cat === 'industrial' ? '#565D66' : '#DDD5C8',
        secondaryColor: isCleanLab ? '#222A34' : cat === 'industrial' ? '#484E56' : '#CFC6B8',
        roughness: 0.9,
        repeat: [3, 1.5],
        seed: `${bp.id}-wall`,
      });
      const trimMat = this.matEngine.create({ category: 'metal', color: '#333B44', seed: `${bp.id}-trim` });

      const floor = new THREE.Mesh(createBeveledBoxGeometry(W, 0.12, D, 0.005), floorMat);
      floor.position.set(0, -0.06, 0);
      floor.receiveShadow = true;
      group.add(floor);

      // Left & Right walls
      for (const sx of [-1, 1]) {
        const wall = new THREE.Mesh(createBeveledBoxGeometry(0.18, H, D, 0.005), wallMat);
        wall.position.set(sx * (W * 0.5), H * 0.5, 0);
        wall.castShadow = wall.receiveShadow = true;
        group.add(wall);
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
            panel.position.set(sx * (doorW * 0.5 + sideW * 0.5), H * 0.5, sz * (D * 0.5));
            panel.castShadow = panel.receiveShadow = true;
            group.add(panel);
          }
          const header = new THREE.Mesh(createBeveledBoxGeometry(doorW, H - doorH, 0.18, 0.004), wallMat);
          header.position.set(0, doorH + (H - doorH) * 0.5, sz * (D * 0.5));
          header.castShadow = header.receiveShadow = true;
          group.add(header);

          const casingTop = new THREE.Mesh(createBeveledBoxGeometry(doorW + 0.12, 0.1, 0.24, 0.004), trimMat);
          casingTop.position.set(0, doorH, sz * (D * 0.5));
          group.add(casingTop);
        } else {
          // Solid rear/front architectural wall with framed recessed window or wainscot trim
          const solidWall = new THREE.Mesh(createBeveledBoxGeometry(W, H, 0.18, 0.005), wallMat);
          solidWall.position.set(0, H * 0.5, sz * (D * 0.5));
          solidWall.castShadow = solidWall.receiveShadow = true;
          group.add(solidWall);
        }
      }

      // Baseboards along walls + framed studio/daylight window on -X wall
      const baseH = 0.14;
      for (const sx of [-1, 1]) {
        const bb = new THREE.Mesh(createBeveledBoxGeometry(0.04, baseH, D, 0.003), trimMat);
        bb.position.set(sx * (W * 0.5 - 0.1), baseH * 0.5, 0);
        group.add(bb);
      }
      if (bp.includeWindow !== false) {
        const winFrame = new THREE.Mesh(createBeveledBoxGeometry(0.08, 1.45, 2.05, 0.004), trimMat);
        winFrame.position.set(-W * 0.5 + 0.11, H * 0.52, -D * 0.12);
        group.add(winFrame);
        const winPaneMat = this.matEngine.create({
          category: 'emissive',
          color: '#DDF2FF',
          emissive: '#B6DFFF',
          emissiveIntensity: 0.45,
          roughness: 0.1,
          seed: `${bp.id}-win`,
        });
        const winPane = new THREE.Mesh(new THREE.PlaneGeometry(1.88, 1.28), winPaneMat);
        winPane.rotation.y = Math.PI / 2;
        winPane.position.set(-W * 0.5 + 0.155, H * 0.52, -D * 0.12);
        group.add(winPane);
      }

      // Structural ceiling beams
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
