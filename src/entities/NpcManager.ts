import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { OsmRoad, Vec2 } from '../types/game';

export interface NpcActor {
  id: string;
  role: 'civilian' | 'gang' | 'police';
  mesh: THREE.Group;
  x: number;
  z: number;
  heading: number;
  speed: number;
  health: number;
  maxHealth: number;
  targetX: number;
  targetZ: number;
  shootCooldown: number;
  alive: boolean;
}

export class NpcManager {
  npcs: NpcActor[] = [];
  private idCounter = 0;
  private npcGltfTemplate: THREE.Object3D | null = null;

  constructor(private scene: THREE.Scene) {
    this.loadNpcGltf();
  }

  private loadNpcGltf(): void {
    const loader = new GLTFLoader();
    loader.load(
      './assets/models/character_npc.glb',
      (gltf) => {
        const model = gltf.scene;
        model.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        this.npcGltfTemplate = model;
        for (const n of this.npcs) {
          this.replaceNpcMeshWithGltf(n);
        }
      },
      undefined,
      () => {
        // Keep fallback procedural mesh if GLTF fails
      }
    );
  }

  private replaceNpcMeshWithGltf(actor: NpcActor): void {
    if (!this.npcGltfTemplate) return;
    const cloned = SkeletonUtils.clone(this.npcGltfTemplate);
    cloned.scale.setScalar(1.0);
    const tint = actor.role === 'police' ? '#1d4ed8' : actor.role === 'gang' ? '#991b1b' : '#cbd5e1';
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mat = ((obj as THREE.Mesh).material as THREE.MeshStandardMaterial).clone();
        mat.color.set(tint);
        (obj as THREE.Mesh).material = mat;
      }
    });
    actor.mesh.clear();
    actor.mesh.add(cloned);
  }

  clear(): void {
    for (const n of this.npcs) {
      this.scene.remove(n.mesh);
    }
    this.npcs = [];
  }

  private createNpcMesh(role: NpcActor['role']): THREE.Group {
    const g = new THREE.Group();
    const shirtColor =
      role === 'police'
        ? '#1d4ed8'
        : role === 'gang'
          ? '#991b1b'
          : ['#f59e0b', '#0f766e', '#64748b', '#be185d', '#4338ca'][this.idCounter % 5];

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.34, 0.32),
      new THREE.MeshStandardMaterial({ color: '#b97b4c', roughness: 0.75 })
    );
    head.position.y = 1.52;
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.58, 0.24),
      new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.8 })
    );
    torso.position.y = 1.04;
    torso.castShadow = true;

    const legs = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.72, 0.22),
      new THREE.MeshStandardMaterial({ color: role === 'police' ? '#0f172a' : '#27272a', roughness: 0.85 })
    );
    legs.position.y = 0.36;
    legs.castShadow = true;

    g.add(head, torso, legs);

    if (role === 'police') {
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.12, 0.36),
        new THREE.MeshStandardMaterial({ color: '#0f172a' })
      );
      cap.position.y = 1.72;
      g.add(cap);
    }

    return g;
  }

  spawnCivilians(roads: OsmRoad[], count = 26): void {
    const valid = roads.filter((r) => r.points.length >= 2);
    if (valid.length === 0) return;

    for (let i = 0; i < count; i++) {
      const r = valid[(i * 7) % valid.length];
      const [x, z] = r.points[0];
      const [tx, tz] = r.points[r.points.length - 1];
      this.spawnOne('civilian', x + (Math.random() - 0.5) * 3, z + (Math.random() - 0.5) * 3, tx, tz);
    }
  }

  spawnMissionEnemies(positions: Vec2[]): NpcActor[] {
    const spawned: NpcActor[] = [];
    for (const p of positions) {
      spawned.push(this.spawnOne('gang', p.x, p.z, p.x, p.z));
    }
    return spawned;
  }

  spawnPoliceNear(px: number, pz: number): void {
    const policeCount = this.npcs.filter((n) => n.role === 'police' && n.alive).length;
    if (policeCount >= 4) return;
    const angle = Math.random() * Math.PI * 2;
    const sx = px + Math.cos(angle) * 36;
    const sz = pz + Math.sin(angle) * 36;
    this.spawnOne('police', sx, sz, px, pz);
  }

  private spawnOne(role: NpcActor['role'], x: number, z: number, tx: number, tz: number): NpcActor {
    const mesh = this.createNpcMesh(role);
    mesh.position.set(x, 0, z);
    this.scene.add(mesh);

    const maxHealth = role === 'civilian' ? 45 : role === 'gang' ? 75 : 90;
    const actor: NpcActor = {
      id: `npc_${this.idCounter++}`,
      role,
      mesh,
      x,
      z,
      heading: 0,
      speed: role === 'civilian' ? 2.1 : 4.2,
      health: maxHealth,
      maxHealth,
      targetX: tx,
      targetZ: tz,
      shootCooldown: 1 + Math.random(),
      alive: true
    };
    this.npcs.push(actor);
    return actor;
  }

  damageNpc(actor: NpcActor, dmg: number): boolean {
    if (!actor.alive) return false;
    actor.health -= dmg;
    if (actor.health <= 0) {
      actor.alive = false;
      actor.mesh.rotation.x = Math.PI / 2;
      actor.mesh.position.y = 0.25;
      return true;
    }
    return false;
  }

  update(
    dt: number,
    playerPos: THREE.Vector3,
    wantedLevel: number,
    onDamagePlayer: (dmg: number) => void
  ): void {
    if (wantedLevel > 0 && Math.random() < dt * 0.35 * wantedLevel) {
      this.spawnPoliceNear(playerPos.x, playerPos.z);
    }

    for (const n of this.npcs) {
      if (!n.alive) continue;

      if (n.role === 'police' && wantedLevel === 0) {
        n.role = 'civilian';
        n.speed = 2.1;
      }

      if (n.role === 'gang' || (n.role === 'police' && wantedLevel > 0)) {
        const dx = playerPos.x - n.x;
        const dz = playerPos.z - n.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 48) {
          n.heading = Math.atan2(dx, dz);
          if (dist > 9) {
            n.x += (dx / dist) * n.speed * dt;
            n.z += (dz / dist) * n.speed * dt;
          }
          n.shootCooldown -= dt;
          if (n.shootCooldown <= 0 && dist < 26) {
            n.shootCooldown = n.role === 'police' ? 1.35 : 1.75;
            if (Math.random() < 0.55) {
              onDamagePlayer(n.role === 'police' ? 9 : 7);
            }
          }
        }
      } else {
        // Civilian wandering
        const dx = n.targetX - n.x;
        const dz = n.targetZ - n.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 2.5) {
          n.targetX = n.x + (Math.random() - 0.5) * 70;
          n.targetZ = n.z + (Math.random() - 0.5) * 70;
        } else {
          n.heading = Math.atan2(dx, dz);
          n.x += (dx / dist) * n.speed * dt;
          n.z += (dz / dist) * n.speed * dt;
        }
      }

      n.mesh.position.set(n.x, 0, n.z);
      n.mesh.rotation.y = n.heading;
    }
  }
}
