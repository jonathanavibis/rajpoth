import RAPIER from '@dimforge/rapier3d-compat';
import { OsmBuilding } from '../types/game';

export class PhysicsWorld {
  world!: RAPIER.World;
  private chunkColliders = new Map<string, RAPIER.Collider[]>();

  async init(): Promise<void> {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -18.0, z: 0 });

    // Global flat terrain ground collider
    const groundBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const groundCollider = RAPIER.ColliderDesc.cuboid(1200, 0.5, 1200).setTranslation(0, -0.5, 0);
    this.world.createCollider(groundCollider, groundBody);
  }

  resetWorld(): void {
    this.chunkColliders.clear();
    this.world = new RAPIER.World({ x: 0, y: -18.0, z: 0 });
    const groundBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const groundCollider = RAPIER.ColliderDesc.cuboid(1200, 0.5, 1200).setTranslation(0, -0.5, 0);
    this.world.createCollider(groundCollider, groundBody);
  }

  addChunkBuildings(key: string, buildings: OsmBuilding[]): void {
    if (this.chunkColliders.has(key)) return;
    const colliders: RAPIER.Collider[] = [];
    for (const b of buildings) {
      const desc = RAPIER.ColliderDesc.cuboid(b.w * 0.5, b.h * 0.5, b.d * 0.5).setTranslation(b.x, b.h * 0.5, b.z);
      colliders.push(this.world.createCollider(desc));
    }
    this.chunkColliders.set(key, colliders);
  }

  removeChunkBuildings(key: string): void {
    const list = this.chunkColliders.get(key);
    if (!list) return;
    for (const c of list) {
      this.world.removeCollider(c, false);
    }
    this.chunkColliders.delete(key);
  }

  createDynamicBox(
    x: number,
    y: number,
    z: number,
    hx: number,
    hy: number,
    hz: number,
    mass: number,
    lockRotations = false
  ): RAPIER.RigidBody {
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setLinearDamping(0.45)
      .setAngularDamping(1.8);
    if (lockRotations) bodyDesc.lockRotations();
    const body = this.world.createRigidBody(bodyDesc);
    const col = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setMass(mass).setFriction(0.6);
    this.world.createCollider(col, body);
    return body;
  }

  createCharacterBody(x: number, y: number, z: number): RAPIER.RigidBody {
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setLinearDamping(0.15)
      .lockRotations();
    const body = this.world.createRigidBody(bodyDesc);
    const col = RAPIER.ColliderDesc.capsule(0.5, 0.38).setFriction(0.0);
    this.world.createCollider(col, body);
    return body;
  }

  removeBody(body: RAPIER.RigidBody): void {
    this.world.removeRigidBody(body);
  }

  step(dt: number): void {
    this.world.timestep = Math.min(dt, 0.05);
    this.world.step();
  }
}
