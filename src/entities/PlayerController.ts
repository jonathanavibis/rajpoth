import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { CharacterDef } from '../types/game';
import { PhysicsWorld } from '../core/PhysicsWorld';
import { InputState } from '../core/InputManager';

const OUTFIT_COLORS = [null, '#0f172a', '#7c2d12', '#065f46', '#4c1d95'];

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export class PlayerController {
  readonly group = new THREE.Group();
  body: RAPIER.RigidBody | null = null;

  private bodyRoot = new THREE.Group();
  private torsoMesh!: THREE.Mesh;
  private legPivotL = new THREE.Group();
  private legPivotR = new THREE.Group();
  private armPivotL = new THREE.Group();
  private armPivotR = new THREE.Group();
  private headMesh!: THREE.Mesh;
  private weaponMesh!: THREE.Mesh;

  private def!: CharacterDef;
  private walkPhase = 0;
  private outfitIndex = 0;
  private smoothVelX = 0;
  private smoothVelZ = 0;
  private facingYaw = 0;

  // Rigged GLTF Character & AnimationMixer
  private gltfRoot: THREE.Group | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private actions: Record<string, THREE.AnimationAction> = {};
  private currentActionName = '';

  health = 110;
  stamina = 115;
  inWater = false;
  inVehicle = false;
  yaw = 0;
  pitch = 0.25;

  constructor(private scene: THREE.Scene, private physics: PhysicsWorld) {
    this.buildMesh();
    this.group.add(this.bodyRoot);
    this.scene.add(this.group);
    this.loadRiggedModel();
  }

  private loadRiggedModel(): void {
    const loader = new GLTFLoader();
    loader.load(
      './assets/models/character_rigged.glb',
      (gltf) => {
        const model = gltf.scene;
        model.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        model.scale.set(1.0, 1.0, 1.0);
        model.rotation.y = Math.PI;
        this.gltfRoot = model;
        this.bodyRoot.visible = false;
        this.group.add(model);

        this.mixer = new THREE.AnimationMixer(model);
        for (const clip of gltf.animations) {
          this.actions[clip.name] = this.mixer.clipAction(clip);
        }
        this.playAnim('Idle');
      },
      undefined,
      () => {
        // Keep fallback mesh if GLTF fails to load
      }
    );
  }

  private playAnim(name: string): void {
    if (this.currentActionName === name || !this.actions[name]) return;
    const prev = this.actions[this.currentActionName];
    const next = this.actions[name];
    next.reset().fadeIn(0.2).play();
    if (prev) prev.fadeOut(0.2);
    this.currentActionName = name;
  }

  private buildMesh(): void {
    const skinMat = new THREE.MeshStandardMaterial({ color: '#c68652', roughness: 0.6 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.72 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.82 });
    const hairMat = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.85 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5 });

    // Smooth sculpted head
    this.headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), skinMat);
    this.headMesh.position.y = 1.62;
    this.headMesh.castShadow = true;

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      hairMat
    );
    hair.position.y = 0.02;
    this.headMesh.add(hair);

    // Tapered torso
    this.torsoMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.62, 12), shirtMat);
    this.torsoMesh.position.y = 1.14;
    this.torsoMesh.scale.set(1.1, 1, 0.68);
    this.torsoMesh.castShadow = true;

    // Shoulder-pivoted arms
    const armGeo = new THREE.CapsuleGeometry(0.068, 0.36, 6, 10);
    const armMeshL = new THREE.Mesh(armGeo, shirtMat);
    armMeshL.position.y = -0.22;
    armMeshL.castShadow = true;
    const handL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), skinMat);
    handL.position.y = -0.45;
    this.armPivotL.position.set(-0.31, 1.38, 0);
    this.armPivotL.add(armMeshL, handL);

    const armMeshR = new THREE.Mesh(armGeo, shirtMat);
    armMeshR.position.y = -0.22;
    armMeshR.castShadow = true;
    const handR = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), skinMat);
    handR.position.y = -0.45;
    this.armPivotR.position.set(0.31, 1.38, 0);
    this.armPivotR.add(armMeshR, handR);

    this.weaponMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.11, 0.44),
      new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.65, roughness: 0.3 })
    );
    this.weaponMesh.position.set(0, -0.44, 0.22);
    this.weaponMesh.visible = false;
    this.armPivotR.add(this.weaponMesh);

    // Hip-pivoted legs + shoes
    const legGeo = new THREE.CapsuleGeometry(0.085, 0.48, 6, 10);
    const legMeshL = new THREE.Mesh(legGeo, pantsMat);
    legMeshL.position.y = -0.32;
    legMeshL.castShadow = true;
    const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.26), shoeMat);
    shoeL.position.set(0, -0.68, 0.04);
    this.legPivotL.position.set(-0.12, 0.78, 0);
    this.legPivotL.add(legMeshL, shoeL);

    const legMeshR = new THREE.Mesh(legGeo, pantsMat);
    legMeshR.position.y = -0.32;
    legMeshR.castShadow = true;
    const shoeR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.26), shoeMat);
    shoeR.position.set(0, -0.68, 0.04);
    this.legPivotR.position.set(0.12, 0.78, 0);
    this.legPivotR.add(legMeshR, shoeR);

    this.bodyRoot.add(this.headMesh, this.torsoMesh, this.armPivotL, this.armPivotR, this.legPivotL, this.legPivotR);
  }

  clearPhysicsRef(): void {
    this.body = null;
  }

  spawn(def: CharacterDef, x: number, y: number, z: number, outfitIdx = 0): void {
    this.def = def;
    this.outfitIndex = outfitIdx;
    this.health = def.stats.maxHealth;
    this.stamina = def.stats.maxStamina;
    if (this.body) {
      this.physics.removeBody(this.body);
    }
    this.body = this.physics.createCharacterBody(x, y, z);
    this.applyAppearance();
  }

  setCharacter(def: CharacterDef): void {
    const ratio = this.def ? this.health / this.def.stats.maxHealth : 1;
    this.def = def;
    this.health = Math.max(20, Math.round(def.stats.maxHealth * ratio));
    this.stamina = def.stats.maxStamina;
    this.applyAppearance();
  }

  setOutfit(idx: number): void {
    this.outfitIndex = idx % OUTFIT_COLORS.length;
    this.applyAppearance();
  }

  getOutfitIndex(): number {
    return this.outfitIndex;
  }

  setWeaponVisual(weaponId: string, color: string): void {
    if (weaponId === 'unarmed') {
      this.weaponMesh.visible = false;
    } else {
      this.weaponMesh.visible = true;
      (this.weaponMesh.material as THREE.MeshStandardMaterial).color.set(color);
      this.weaponMesh.scale.z = weaponId === 'pistol' ? 0.65 : weaponId === 'shotgun' ? 1.2 : 1.45;
    }
  }

  private applyAppearance(): void {
    if (!this.def) return;
    const shirtColor = OUTFIT_COLORS[this.outfitIndex] || this.def.shirtColor;
    (this.torsoMesh.material as THREE.MeshStandardMaterial).color.set(shirtColor);
    const armMat = (this.armPivotL.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
    armMat.color.set(shirtColor);
    const legMat = (this.legPivotL.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
    legMat.color.set(this.def.pantsColor);
    (this.headMesh.material as THREE.MeshStandardMaterial).color.set(this.def.skinColor);
  }

  setInVehicle(inside: boolean, exitPos?: THREE.Vector3): void {
    this.inVehicle = inside;
    this.group.visible = !inside;
    if (!this.body) return;
    if (inside) {
      this.body.setTranslation({ x: 0, y: -120, z: 0 }, true);
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    } else if (exitPos) {
      this.body.setTranslation({ x: exitPos.x, y: exitPos.y + 1.1, z: exitPos.z }, true);
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    }
  }

  getPosition(): THREE.Vector3 {
    if (!this.body) return new THREE.Vector3();
    const t = this.body.translation();
    return new THREE.Vector3(t.x, t.y - 0.88, t.z);
  }

  teleport(x: number, y: number, z: number): void {
    if (!this.body) return;
    this.body.setTranslation({ x, y: y + 0.95, z }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  }

  update(dt: number, input: InputState, inWater: boolean): void {
    this.yaw -= input.lookDeltaX;
    this.pitch = Math.max(-0.35, Math.min(1.05, this.pitch + input.lookDeltaY));

    if (this.inVehicle || !this.body) return;

    this.inWater = inWater;
    const isMovingInput = Math.abs(input.moveX) > 0.08 || Math.abs(input.moveY) > 0.08;
    const isSprinting = input.sprint && this.stamina > 4 && isMovingInput;
    if (isSprinting) {
      this.stamina = Math.max(0, this.stamina - dt * 22);
    } else {
      this.stamina = Math.min(this.def.stats.maxStamina, this.stamina + dt * 15);
    }

    const targetSpeed = inWater
      ? this.def.stats.swimSpeed
      : isSprinting
        ? this.def.stats.sprintSpeed
        : this.def.stats.moveSpeed;

    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    const wishX = (forwardX * input.moveY + rightX * input.moveX) * targetSpeed;
    const wishZ = (forwardZ * input.moveY + rightZ * input.moveX) * targetSpeed;

    // Fluid acceleration / deceleration smoothing
    const accelRate = isMovingInput ? 11 : 13;
    this.smoothVelX += (wishX - this.smoothVelX) * Math.min(1, dt * accelRate);
    this.smoothVelZ += (wishZ - this.smoothVelZ) * Math.min(1, dt * accelRate);

    const vel = this.body.linvel();
    let vy = vel.y;
    const pos = this.body.translation();

    if (inWater && pos.y < 1.15) {
      vy = (1.05 - pos.y) * 9.0;
    } else if (input.jump && Math.abs(vel.y) < 0.18 && pos.y < 1.38) {
      vy = 7.6;
    }

    this.body.setLinvel({ x: this.smoothVelX, y: vy, z: this.smoothVelZ }, true);

    const p = this.body.translation();
    this.group.position.set(p.x, p.y - 0.88, p.z);

    const horizSpeed = Math.hypot(this.smoothVelX, this.smoothVelZ);
    if (this.mixer) {
      this.mixer.update(dt);
      const targetAnim = horizSpeed < 0.35 ? 'Idle' : isSprinting ? 'Run' : 'Walk';
      this.playAnim(targetAnim);
    }

    if (horizSpeed > 0.35) {
      const targetRot = Math.atan2(this.smoothVelX, this.smoothVelZ);
      this.facingYaw = lerpAngle(this.facingYaw, targetRot, Math.min(1, dt * 14));
      this.group.rotation.y = this.facingYaw;

      if (!this.gltfRoot) {
        this.walkPhase += dt * (isSprinting ? 14.5 : 9.5);
        const swing = Math.sin(this.walkPhase) * (inWater ? 0.45 : isSprinting ? 0.82 : 0.62);
        this.legPivotL.rotation.x = swing;
        this.legPivotR.rotation.x = -swing;
        this.armPivotL.rotation.x = -swing * 0.78;
        this.armPivotR.rotation.x = this.weaponMesh.visible ? -1.35 : swing * 0.78;

        // Subtle forward lean & vertical stride bob
        this.bodyRoot.rotation.x = inWater ? 0.65 : isSprinting ? 0.14 : 0.05;
        this.bodyRoot.position.y = Math.abs(Math.cos(this.walkPhase)) * 0.06;
      }
    } else if (!this.gltfRoot) {
      this.legPivotL.rotation.x *= 0.82;
      this.legPivotR.rotation.x *= 0.82;
      this.armPivotL.rotation.x *= 0.82;
      this.armPivotR.rotation.x = this.weaponMesh.visible ? -1.25 : this.armPivotR.rotation.x * 0.82;
      this.bodyRoot.rotation.x *= 0.85;
      this.bodyRoot.position.y *= 0.85;
    }
  }

  getDef(): CharacterDef {
    return this.def;
  }
}
