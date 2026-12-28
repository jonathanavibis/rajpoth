import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { OsmRoad, Vec2 } from '../types/game';

export interface NpcActor {
  id: string;
  role: 'civilian' | 'gang' | 'police';
  mesh: THREE.Group;
  mixer: THREE.AnimationMixer | null;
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
  onFootpath: boolean;
  footpathDir: 1 | -1;
}

export class NpcManager {
  npcs: NpcActor[] = [];
  private idCounter = 0;
  private npcGltfTemplate: THREE.Object3D | null = null;
  private npcAnimations: THREE.AnimationClip[] = [];

  constructor(private scene: THREE.Scene) {
    this.loadNpcGltf();
  }

  private loadNpcGltf(): void {
    const loader = new GLTFLoader();
    loader.load(
      './models/character_npc.glb',
      (gltf) => {
        const model = gltf.scene;
        model.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        this.npcGltfTemplate = model;
        this.npcAnimations = gltf.animations;
        for (const n of this.npcs) {
          this.replaceNpcMeshWithGltf(n);
        }
      },
      undefined,
      (err) => {
        console.error('Failed to load ./models/character_npc.glb:', err);
      }
    );
  }

  private replaceNpcMeshWithGltf(actor: NpcActor): void {
    if (!this.npcGltfTemplate) return;
    const cloned = SkeletonUtils.clone(this.npcGltfTemplate);
    cloned.scale.setScalar(1.0);

    const palette = ['#2563eb', '#0f766e', '#b45309', '#be185d', '#475569', '#065f46', '#7c2d12', '#1e40af'];
    const idx = Number(actor.id.split('_')[1]) || 0;
    const tint = actor.role === 'police' ? '#1d4ed8' : actor.role === 'gang' ? '#991b1b' : palette[idx % palette.length];

    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const srcMat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial;
        const mat = srcMat.clone();
        if (obj.name.toLowerCase().includes('joint')) {
          mat.color.set('#b87c4f');
        } else {
          mat.color.set(tint);
        }
        (obj as THREE.Mesh).material = mat;
      }
    });

    actor.mesh.clear();
    actor.mesh.add(cloned);

    // Attach AnimationMixer and play Walk clip
    if (this.npcAnimations.length > 0) {
      const mixer = new THREE.AnimationMixer(cloned);
      const walkClip =
        this.npcAnimations.find((c) => c.name.toLowerCase().includes('walk')) ||
        this.npcAnimations.find((c) => c.name.toLowerCase().includes('run')) ||
        this.npcAnimations[0];
      const action = mixer.clipAction(walkClip);
      action.timeScale = 0.85 + Math.random() * 0.35;
      action.time = Math.random() * walkClip.duration;
      action.play();
      actor.mixer = mixer;
    }
  }

  clear(): void {
    for (const n of this.npcs) {
      this.scene.remove(n.mesh);
    }
    this.npcs = [];
  }

  private createFallbackPlaceholder(): THREE.Group {
    const g = new THREE.Group();
    // Minimal invisible-friendly placeholder until Xbot.glb finishes loading
    const marker = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 1.7, 6),
      new THREE.MeshStandardMaterial({ color: '#64748b', transparent: true, opacity: 0.45 })
    );
    marker.position.y = 0.85;
    g.add(marker);
    return g;
  }

  /**
   * Spawns 32 animated GLTF NPCs walking up and down both footpaths of the
   * 200 m Khulna hero street (z = -95..+95, x = ±7.2m) right near spawn.
   */
  spawnCivilians(_roads: OsmRoad[], count = 32): void {
    const targetCount = Math.max(32, count);
    for (let i = 0; i < targetCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const dir: 1 | -1 = i % 4 < 2 ? 1 : -1;
      const fx = side * (7.2 + (i % 3) * 0.55);
      const fz = -92 + (i / targetCount) * 184;
      const actor = this.spawnOne('civilian', fx, fz, fx, dir === 1 ? 96 : -96);
      actor.onFootpath = true;
      actor.footpathDir = dir;
      actor.speed = 1.45 + Math.random() * 0.9;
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
    this.spawnOne('police', px + Math.cos(angle) * 32, pz + Math.sin(angle) * 32, px, pz);
  }

  private spawnOne(role: NpcActor['role'], x: number, z: number, tx: number, tz: number): NpcActor {
    const mesh = this.createFallbackPlaceholder();
    mesh.position.set(x, 0.16, z);
    this.scene.add(mesh);

    const maxHealth = role === 'civilian' ? 45 : role === 'gang' ? 75 : 90;
    const actor: NpcActor = {
      id: `npc_${this.idCounter++}`,
      role,
      mesh,
      mixer: null,
      x,
      z,
      heading: 0,
      speed: role === 'civilian' ? 1.8 : 3.8,
      health: maxHealth,
      maxHealth,
      targetX: tx,
      targetZ: tz,
      shootCooldown: 1 + Math.random(),
      alive: true,
      onFootpath: false,
      footpathDir: 1
    };
    this.npcs.push(actor);
    if (this.npcGltfTemplate) {
      this.replaceNpcMeshWithGltf(actor);
    }
    return actor;
  }

  damageNpc(actor: NpcActor, dmg: number): boolean {
    if (!actor.alive) return false;
    actor.health -= dmg;
    if (actor.health <= 0) {
      actor.alive = false;
      actor.mesh.rotation.x = Math.PI / 2;
      actor.mesh.position.y = 0.28;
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
      if (n.mixer) n.mixer.update(dt);

      if (n.role === 'police' && wantedLevel === 0) {
        n.role = 'civilian';
        n.speed = 1.8;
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
      } else if (n.onFootpath) {
        n.z += n.footpathDir * n.speed * dt;
        n.heading = n.footpathDir === 1 ? 0 : Math.PI;
        if (n.z > 96) n.footpathDir = -1;
        if (n.z < -96) n.footpathDir = 1;
      } else {
        const dx = n.targetX - n.x;
        const dz = n.targetZ - n.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 2.5) {
          n.targetX = n.x + (Math.random() - 0.5) * 60;
          n.targetZ = n.z + (Math.random() - 0.5) * 60;
        } else {
          n.heading = Math.atan2(dx, dz);
          n.x += (dx / dist) * n.speed * dt;
          n.z += (dz / dist) * n.speed * dt;
        }
      }

      n.mesh.position.set(n.x, n.onFootpath ? 0.16 : 0.0, n.z);
      n.mesh.rotation.y = n.heading;
    }
  }
}
