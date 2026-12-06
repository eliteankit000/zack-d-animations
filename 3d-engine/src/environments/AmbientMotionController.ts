/**
 * AmbientMotionController.ts
 * Deterministic environmental life & atmospheric motion:
 * - Rising wisps of steam above hot restaurant dishes/cups
 * - Distant moving night traffic vehicles with warm headlights & red taillights
 * - Flickering/breathing practical restaurant warm lights
 */

import * as THREE from 'three';

export interface SteamEmitterSpec {
  origin: [number, number, number];
  count?: number;
}

export interface TrafficCarSpec {
  mesh: THREE.Group;
  laneX: number;
  startZ: number;
  endZ: number;
  speedMps: number;
  phaseOffsetSec: number;
}

export class AmbientMotionController {
  private readonly group = new THREE.Group();
  private readonly steamPuffs: Array<{ mesh: THREE.Mesh; origin: THREE.Vector3; idx: number }> = [];
  private readonly trafficCars: TrafficCarSpec[] = [];
  private readonly practicalFlickers: Array<{ light: THREE.PointLight; baseIntensity: number; seed: number }> = [];

  constructor() {
    this.group.name = 'ambientMotionController';
  }

  public installIntoScene(scene: THREE.Scene): void {
    scene.add(this.group);
  }

  public addSteamEmitter(spec: SteamEmitterSpec): void {
    const count = spec.count ?? 8;
    const geo = new THREE.SphereGeometry(0.01, 8, 6);
    const origin = new THREE.Vector3(...spec.origin);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#D6DCE2',
        transparent: true,
        opacity: 0.045,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = `steam_puff_${this.steamPuffs.length}`;
      this.group.add(mesh);
      this.steamPuffs.push({ mesh, origin, idx: i });
    }
  }

  public addDistantTrafficCar(
    laneX: number,
    startZ: number,
    endZ: number,
    speedMps: number,
    phaseOffsetSec = 0,
    carTemplate?: THREE.Object3D
  ): void {
    const car = new THREE.Group();
    car.name = `distant_traffic_${this.trafficCars.length}`;
    const forwardDir = endZ > startZ ? 1 : -1;

    if (carTemplate) {
      const clone = carTemplate.clone(true);
      clone.scale.set(0.68, 0.96, 0.8);
      if (forwardDir < 0) clone.rotation.y = Math.PI;
      car.add(clone);
    } else {
      const bodyMat = new THREE.MeshStandardMaterial({ color: '#1F2530', roughness: 0.42, metalness: 0.35 });
      const glassMat = new THREE.MeshStandardMaterial({ color: '#101620', roughness: 0.15, metalness: 0.25 });
      const tireMat = new THREE.MeshStandardMaterial({ color: '#111316', roughness: 0.85 });

      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.56, 4.15), bodyMat);
      chassis.position.y = 0.56;
      chassis.castShadow = true;
      car.add(chassis);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.48, 2.05), bodyMat);
      cabin.position.set(0, 1.05, -0.15 * forwardDir);
      cabin.castShadow = true;
      car.add(cabin);

      const glass = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.38, 2.12), glassMat);
      glass.position.copy(cabin.position);
      car.add(glass);

      for (const sx of [-0.82, 0.82]) {
        for (const sz of [-1.32, 1.32]) {
          const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 16), tireMat);
          wheel.rotation.z = Math.PI / 2;
          wheel.position.set(sx, 0.32, sz);
          car.add(wheel);
        }
      }
    }

    const headMat = new THREE.MeshStandardMaterial({ color: '#222222', emissive: '#FFF2CC', emissiveIntensity: 1.6, roughness: 0.2 });
    const tailMat = new THREE.MeshStandardMaterial({ color: '#221111', emissive: '#FF2A2A', emissiveIntensity: 1.4, roughness: 0.25 });
    for (const sx of [-0.55, 0.55]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.06), headMat);
      hl.position.set(sx, 0.55, forwardDir * 1.9);
      car.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.06), tailMat);
      tl.position.set(sx, 0.58, -forwardDir * 1.65);
      car.add(tl);
    }
    this.group.add(car);
    this.trafficCars.push({ mesh: car, laneX, startZ, endZ, speedMps, phaseOffsetSec });
  }

  public registerFlickerLight(light: THREE.PointLight, seed = 1): void {
    this.practicalFlickers.push({ light, baseIntensity: light.intensity, seed });
  }

  public update(timeSec: number): void {
    // 1. Steam plumes rising and dissipating smoothly
    for (const p of this.steamPuffs) {
      const period = 2.4;
      const u = ((timeSec / period + p.idx * 0.125) % 1 + 1) % 1;
      const dx = Math.sin(u * Math.PI * 2 + p.idx) * 0.02;
      const dz = Math.cos(u * Math.PI * 2 + p.idx * 0.7) * 0.018;
      p.mesh.position.set(p.origin.x + dx, p.origin.y + u * 0.24, p.origin.z + dz);
      const s = 0.45 + u * 0.9;
      p.mesh.scale.setScalar(s);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(u * Math.PI) * 0.055;
    }

    // 2. Distant traffic continuous flow
    for (const tc of this.trafficCars) {
      const dist = Math.abs(tc.endZ - tc.startZ);
      const dur = Math.max(2, dist / Math.max(1, tc.speedMps));
      const u = (((timeSec + tc.phaseOffsetSec) % dur) + dur) % dur / dur;
      const z = THREE.MathUtils.lerp(tc.startZ, tc.endZ, u);
      tc.mesh.position.set(tc.laneX, 0, z);
    }

    // 3. Subtle practical light warmth pulse
    for (const fl of this.practicalFlickers) {
      fl.light.intensity =
        fl.baseIntensity * (1 + Math.sin(timeSec * 4.3 + fl.seed) * 0.035 + Math.sin(timeSec * 9.7 + fl.seed * 2) * 0.015);
    }
  }
}
