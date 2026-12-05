/**
 * PhysicsEngine.ts
 * Rapier3D WASM physics simulation engine with deterministic fixed-step pre-baking
 * into SimulationCache for order-independent Remotion frame evaluation.
 */

import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { CollisionManager } from './CollisionManager.js';
import { SimulationCache, type BodyPoseSnapshot } from './SimulationCache.js';

export type RigidBodyKind = 'dynamic' | 'fixed' | 'kinematic';

export interface RigidBodySpec {
  id: string;
  kind: RigidBodyKind;
  shape: 'box' | 'sphere' | 'capsule' | 'cylinder';
  position: [number, number, number];
  rotationQuat?: [number, number, number, number];
  halfExtents?: [number, number, number];
  radius?: number;
  height?: number;
  massKg?: number;
  friction?: number;
  restitution?: number;
  linearDamping?: number;
  angularDamping?: number;
  initialLinvel?: [number, number, number];
  initialAngvel?: [number, number, number];
  targetObject?: THREE.Object3D;
}

export interface RevoluteJointSpec {
  id: string;
  bodyA: string;
  bodyB: string;
  anchorA: [number, number, number];
  anchorB: [number, number, number];
  axis: [number, number, number];
  motorVelocityRadPerSec?: number;
  motorMaxForce?: number;
}

export class PhysicsEngine {
  private static rapierReady: Promise<void> | null = null;
  private world?: RAPIER.World;
  private readonly specs: RigidBodySpec[] = [];
  private readonly joints: RevoluteJointSpec[] = [];
  private readonly bodyHandles = new Map<string, RAPIER.RigidBody>();
  public readonly cache: SimulationCache;
  public readonly collisions = new CollisionManager();
  private gravity: [number, number, number] = [0, -9.81, 0];

  constructor(fixedDt = 1 / 60, gravity: [number, number, number] = [0, -9.81, 0]) {
    this.cache = new SimulationCache(fixedDt);
    this.gravity = gravity;
  }

  public static async ensureInitialized(): Promise<void> {
    if (!PhysicsEngine.rapierReady) {
      PhysicsEngine.rapierReady = RAPIER.init();
    }
    await PhysicsEngine.rapierReady;
  }

  public addRigidBody(spec: RigidBodySpec): void {
    this.specs.push(spec);
    this.collisions.register({
      id: spec.id,
      shape: spec.shape,
      halfExtents: spec.halfExtents,
      radius: spec.radius,
      height: spec.height,
      position: spec.position,
      isStatic: spec.kind === 'fixed',
    });
  }

  public addRevoluteJoint(joint: RevoluteJointSpec): void {
    this.joints.push(joint);
  }

  private buildRapierWorld(): void {
    this.world?.free();
    this.bodyHandles.clear();
    this.world = new RAPIER.World({ x: this.gravity[0], y: this.gravity[1], z: this.gravity[2] });
    this.world.timestep = this.cache.fixedDt;

    for (const s of this.specs) {
      const desc =
        s.kind === 'fixed'
          ? RAPIER.RigidBodyDesc.fixed()
          : s.kind === 'kinematic'
            ? RAPIER.RigidBodyDesc.kinematicPositionBased()
            : RAPIER.RigidBodyDesc.dynamic();
      desc.setTranslation(s.position[0], s.position[1], s.position[2]);
      if (s.rotationQuat) {
        desc.setRotation({ x: s.rotationQuat[0], y: s.rotationQuat[1], z: s.rotationQuat[2], w: s.rotationQuat[3] });
      }
      if (s.linearDamping != null) desc.setLinearDamping(s.linearDamping);
      if (s.angularDamping != null) desc.setAngularDamping(s.angularDamping);
      if (s.initialLinvel) desc.setLinvel(s.initialLinvel[0], s.initialLinvel[1], s.initialLinvel[2]);
      if (s.initialAngvel) desc.setAngvel({ x: s.initialAngvel[0], y: s.initialAngvel[1], z: s.initialAngvel[2] });

      const rb = this.world.createRigidBody(desc);

      let colDesc: RAPIER.ColliderDesc;
      if (s.shape === 'sphere') {
        colDesc = RAPIER.ColliderDesc.ball(s.radius ?? 0.2);
      } else if (s.shape === 'capsule') {
        colDesc = RAPIER.ColliderDesc.capsule((s.height ?? 0.5) * 0.5, s.radius ?? 0.15);
      } else if (s.shape === 'cylinder') {
        colDesc = RAPIER.ColliderDesc.cylinder((s.height ?? 0.5) * 0.5, s.radius ?? 0.2);
      } else {
        const [hx, hy, hz] = s.halfExtents ?? [0.25, 0.25, 0.25];
        colDesc = RAPIER.ColliderDesc.cuboid(hx, hy, hz);
      }

      colDesc.setFriction(s.friction ?? 0.6);
      colDesc.setRestitution(s.restitution ?? 0.2);
      if (s.massKg != null && s.massKg > 0) colDesc.setMass(s.massKg);
      this.world.createCollider(colDesc, rb);
      this.bodyHandles.set(s.id, rb);
    }

    for (const j of this.joints) {
      const a = this.bodyHandles.get(j.bodyA);
      const b = this.bodyHandles.get(j.bodyB);
      if (!a || !b) continue;
      const jd = RAPIER.JointData.revolute(
        { x: j.anchorA[0], y: j.anchorA[1], z: j.anchorA[2] },
        { x: j.anchorB[0], y: j.anchorB[1], z: j.anchorB[2] },
        { x: j.axis[0], y: j.axis[1], z: j.axis[2] }
      );
      const impulseJoint = this.world.createImpulseJoint(jd, a, b, true) as RAPIER.RevoluteImpulseJoint;
      if (j.motorVelocityRadPerSec != null) {
        impulseJoint.configureMotorVelocity(j.motorVelocityRadPerSec, j.motorMaxForce ?? 20.0);
      }
    }
  }

  /**
   * Deterministically simulate from t = 0 to durationSec at fixedDt and populate SimulationCache.
   * Subsequent random-order frame queries are 100% deterministic.
   */
  public async bakeSimulation(
    durationSec: number,
    onTickForce?: (tick: number, timeSec: number, bodies: Map<string, RAPIER.RigidBody>) => void
  ): Promise<void> {
    await PhysicsEngine.ensureInitialized();
    this.buildRapierWorld();
    this.cache.clear();

    const nTicks = Math.max(1, Math.ceil(durationSec / this.cache.fixedDt) + 1);
    for (let tick = 0; tick < nTicks; tick++) {
      const t = tick * this.cache.fixedDt;
      const snap = new Map<string, BodyPoseSnapshot>();
      for (const [id, rb] of this.bodyHandles) {
        const p = rb.translation();
        const r = rb.rotation();
        const lv = rb.linvel();
        const av = rb.angvel();
        snap.set(id, {
          position: [p.x, p.y, p.z],
          quaternion: [r.x, r.y, r.z, r.w],
          linvel: [lv.x, lv.y, lv.z],
          angvel: [av.x, av.y, av.z],
        });
      }
      this.cache.pushTick({ tick, timeSec: t, bodies: snap });

      if (onTickForce) onTickForce(tick, t, this.bodyHandles);
      this.world!.step();
    }
  }

  /** Apply cached physics transforms onto bound Three.js Object3D targets at arbitrary timeSec. */
  public evaluateAt(timeSec: number): Map<string, BodyPoseSnapshot> {
    const out = new Map<string, BodyPoseSnapshot>();
    for (const s of this.specs) {
      const pose = this.cache.sampleBodyPose(s.id, timeSec);
      if (!pose) continue;
      out.set(s.id, pose);
      this.collisions.updatePosition(s.id, pose.position);
      if (s.targetObject) {
        s.targetObject.position.set(...pose.position);
        s.targetObject.quaternion.set(...pose.quaternion);
        s.targetObject.updateMatrixWorld(true);
      }
    }
    return out;
  }

  public dispose(): void {
    this.world?.free();
    this.world = undefined;
    this.bodyHandles.clear();
  }
}
