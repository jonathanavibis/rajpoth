import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import RAPIER from '@dimforge/rapier3d-compat';
import { OsmRoad, VehicleDef } from '../types/game';
import { PhysicsWorld } from '../core/PhysicsWorld';
import { InputState } from '../core/InputManager';

export interface ActiveVehicle {
  id: string;
  def: VehicleDef;
  mesh: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: THREE.Mesh[];
  body: RAPIER.RigidBody;
  health: number;
  fuel: number;
  speed: number;
  heading: number;
  steerAngle: number;
  isAI: boolean;
  aiRoad?: OsmRoad;
  aiSegIdx: number;
  aiDir: 1 | -1;
}

function buildVehicleMesh(def: VehicleDef, colorHex: string): { root: THREE.Group; bodyGroup: THREE.Group; wheels: THREE.Mesh[] } {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3, metalness: 0.45 });
  const accentMat = new THREE.MeshStandardMaterial({ color: def.accentColor, roughness: 0.42, metalness: 0.25 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.1, metalness: 0.88 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.2, metalness: 0.9 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.9 });
  const headMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });

  const { w, h, l } = def.dimensions;

  if (def.id === 'cng' || def.id === 'easy_bike') {
    const lower = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.42, l), bodyMat);
    lower.position.y = h * 0.28;
    lower.castShadow = true;
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.48, w * 0.52, l * 0.78, 10, 1, false, 0, Math.PI), accentMat);
    canopy.rotation.z = Math.PI / 2;
    canopy.rotation.y = Math.PI / 2;
    canopy.position.set(0, h * 0.52, -l * 0.06);
    canopy.castShadow = true;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, h * 0.32, 0.08), glassMat);
    windshield.position.set(0, h * 0.65, l * 0.38);
    windshield.rotation.x = -0.2;
    bodyGroup.add(lower, canopy, windshield);
  } else if (def.id === 'rickshaw') {
    const bed = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.24, l * 0.62), bodyMat);
    bed.position.set(0, 0.48, -l * 0.14);
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.48, w * 0.48, l * 0.38, 10, 1, false, 0, Math.PI), accentMat);
    hood.rotation.z = Math.PI / 2;
    hood.rotation.y = Math.PI / 2;
    hood.position.set(0, 0.72, -l * 0.26);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.4), tireMat);
    seat.position.set(0, 0.82, l * 0.22);
    bodyGroup.add(bed, hood, seat);
  } else if (def.id === 'motorcycle') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, h * 0.4, l * 0.78), bodyMat);
    frame.position.y = 0.54;
    frame.castShadow = true;
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.35, 6, 10), accentMat);
    tank.rotation.x = Math.PI / 2;
    tank.position.set(0, 0.82, 0.22);
    bodyGroup.add(frame, tank);
  } else if (def.id === 'boat') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.58, l), bodyMat);
    hull.position.y = h * 0.34;
    hull.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, h * 0.52, l * 0.44), accentMat);
    cabin.position.set(0, h * 0.78, -0.3);
    bodyGroup.add(hull, cabin);
  } else if (def.id === 'pickup' || def.id === 'truck') {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.7, l * 0.34), bodyMat);
    cab.position.set(0, h * 0.46, l * 0.28);
    cab.castShadow = true;
    const cargo = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.96, def.id === 'truck' ? h * 0.84 : h * 0.38, l * 0.58),
      def.id === 'truck' ? accentMat : bodyMat
    );
    cargo.position.set(0, def.id === 'truck' ? h * 0.52 : h * 0.32, -l * 0.2);
    cargo.castShadow = true;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, h * 0.28, 0.08), glassMat);
    windshield.position.set(0, h * 0.62, l * 0.45);
    bodyGroup.add(cab, cargo, windshield);
  } else {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.48, l), bodyMat);
    chassis.position.y = h * 0.35;
    chassis.castShadow = true;
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.88, h * 0.44, def.id === 'bus' ? l * 0.92 : l * 0.5),
      def.id === 'bus' ? accentMat : bodyMat
    );
    cabin.position.set(0, h * 0.74, def.id === 'bus' ? 0 : -l * 0.05);
    cabin.castShadow = true;
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.9, h * 0.3, def.id === 'bus' ? l * 0.86 : l * 0.44),
      glassMat
    );
    glass.position.set(0, h * 0.74, def.id === 'bus' ? 0 : -l * 0.05);
    bodyGroup.add(chassis, cabin, glass);
  }

  // Headlights, taillights & chrome bumper for land vehicles
  if (!def.isWatercraft) {
    const hlGeo = new THREE.BoxGeometry(0.22, 0.14, 0.06);
    const hlL = new THREE.Mesh(hlGeo, headMat);
    hlL.position.set(-w * 0.32, h * 0.34, l * 0.5);
    const hlR = new THREE.Mesh(hlGeo, headMat);
    hlR.position.set(w * 0.32, h * 0.34, l * 0.5);
    const tlL = new THREE.Mesh(hlGeo, tailMat);
    tlL.position.set(-w * 0.32, h * 0.36, -l * 0.5);
    const tlR = new THREE.Mesh(hlGeo, tailMat);
    tlR.position.set(w * 0.32, h * 0.36, -l * 0.5);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.12, 0.12), chromeMat);
    bumper.position.set(0, 0.24, l * 0.51);
    bodyGroup.add(hlL, hlR, tlL, tlR, bumper);

    const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 16);
    wheelGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.24, 10);
    rimGeo.rotateZ(Math.PI / 2);

    const positions: [number, number, number][] =
      def.id === 'motorcycle'
        ? [[0, 0.32, l * 0.34], [0, 0.32, -l * 0.34]]
        : def.id === 'cng' || def.id === 'rickshaw'
          ? [[0, 0.32, l * 0.36], [-w * 0.44, 0.32, -l * 0.32], [w * 0.44, 0.32, -l * 0.32]]
          : [
              [-w * 0.46, 0.32, l * 0.32],
              [w * 0.46, 0.32, l * 0.32],
              [-w * 0.46, 0.32, -l * 0.32],
              [w * 0.46, 0.32, -l * 0.32]
            ];
    for (const [wx, wy, wz] of positions) {
      const wm = new THREE.Mesh(wheelGeo, tireMat);
      const rim = new THREE.Mesh(rimGeo, chromeMat);
      wm.add(rim);
      wm.position.set(wx, wy, wz);
      wheels.push(wm);
      root.add(wm);
    }
  }

  root.add(bodyGroup);
  return { root, bodyGroup, wheels };
}

export class VehicleManager {
  vehicles: ActiveVehicle[] = [];
  private defsMap = new Map<string, VehicleDef>();
  private idCounter = 0;
  private sedanGltfTemplate: THREE.Group | null = null;

  constructor(private scene: THREE.Scene, private physics: PhysicsWorld, defs: VehicleDef[]) {
    for (const d of defs) {
      this.defsMap.set(d.id, d);
    }
    this.loadSedanGltf();
  }

  private loadSedanGltf(): void {
    const loader = new GLTFLoader();
    loader.load(
      './models/car_concept.glb',
      (gltf) => {
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const scale = 4.35 / Math.max(size.x, size.z, 0.001);
        model.scale.setScalar(scale);
        model.updateMatrixWorld(true);
        const box2 = new THREE.Box3().setFromObject(model);
        model.position.y -= box2.min.y;
        model.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        this.sedanGltfTemplate = model;
        // Upgrade any already-spawned sedan vehicles
        for (const v of this.vehicles) {
          if (v.def.id === 'sedan') {
            v.bodyGroup.clear();
            v.wheels.forEach((w) => (w.visible = false));
            v.bodyGroup.add(model.clone());
          }
        }
      },
      undefined,
      () => {
        // Fallback keeps procedural vehicle mesh
      }
    );
  }

  clear(removeFromPhysics = true): void {
    for (const v of this.vehicles) {
      this.scene.remove(v.mesh);
      if (removeFromPhysics) {
        this.physics.removeBody(v.body);
      }
    }
    this.vehicles = [];
  }

  spawnVehicle(defId: string, x: number, y: number, z: number, heading = 0, isAI = false, aiRoad?: OsmRoad): ActiveVehicle | null {
    const def = this.defsMap.get(defId);
    if (!def) return null;

    const color = def.colors[this.idCounter % def.colors.length];
    const { root, bodyGroup, wheels } = buildVehicleMesh(def, color);
    if (def.id === 'sedan' && this.sedanGltfTemplate) {
      bodyGroup.clear();
      wheels.forEach((w) => (w.visible = false));
      bodyGroup.add(this.sedanGltfTemplate.clone());
    }
    root.position.set(x, y, z);
    root.rotation.y = heading;
    this.scene.add(root);

    const body = this.physics.createDynamicBox(
      x,
      y + def.dimensions.h * 0.5,
      z,
      def.dimensions.w * 0.48,
      def.dimensions.h * 0.45,
      def.dimensions.l * 0.48,
      def.mass,
      false
    );

    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading);
    body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);

    const v: ActiveVehicle = {
      id: `veh_${this.idCounter++}`,
      def,
      mesh: root,
      bodyGroup,
      wheels,
      body,
      health: def.maxHealth,
      fuel: def.fuelCapacity,
      speed: 0,
      heading,
      steerAngle: 0,
      isAI,
      aiRoad,
      aiSegIdx: 0,
      aiDir: 1
    };
    this.vehicles.push(v);
    return v;
  }

  populateRegionVehicles(
    spawn: { x: number; z: number },
    boatSpawn: { x: number; y: number; z: number },
    roads: OsmRoad[]
  ): void {
    this.clear();

    // Guaranteed fleet aligned neatly along the 200 m Khulna hero street curb (real CarConcept.glb sedans + local vehicles)
    const starterSpecs: [string, number, number, number][] = [
      ['sedan', -2.8, -8, 0],
      ['sedan', 2.8, -24, Math.PI],
      ['sedan', -2.8, 18, 0],
      ['cng', 2.8, -4, Math.PI],
      ['motorcycle', -2.6, 4, 0],
      ['easy_bike', 2.8, 14, Math.PI],
      ['rickshaw', -2.8, -20, 0],
      ['pickup', 2.8, 32, Math.PI],
      ['bus', -2.8, -42, 0]
    ];
    for (const [id, x, z, h] of starterSpecs) {
      this.spawnVehicle(id, spawn.x + x, 0.25, spawn.z + z, h, false);
    }

    this.spawnVehicle('boat', boatSpawn.x, boatSpawn.y, boatSpawn.z, 0, false);

    const drivableRoads = roads.filter((r) => (r.kind === 'primary' || r.kind === 'secondary') && r.points.length >= 2);
    const aiTypes = ['cng', 'easy_bike', 'rickshaw', 'sedan', 'bus', 'truck', 'motorcycle'];
    for (let i = 0; i < Math.min(14, drivableRoads.length); i++) {
      const road = drivableRoads[i];
      const [x1, z1] = road.points[0];
      const [x2, z2] = road.points[1];
      const heading = Math.atan2(x2 - x1, z2 - z1);
      const leftX = -Math.cos(heading) * 2.1;
      const leftZ = Math.sin(heading) * 2.1;
      this.spawnVehicle(aiTypes[i % aiTypes.length], x1 + leftX, 0.25, z1 + leftZ, heading, true, road);
    }
  }

  findNearestVehicle(pos: THREE.Vector3, maxDist = 4.6): ActiveVehicle | null {
    let best: ActiveVehicle | null = null;
    let bestD = maxDist;
    for (const v of this.vehicles) {
      if (v.health <= 0) continue;
      const p = v.body.translation();
      const d = Math.hypot(p.x - pos.x, p.z - pos.z);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  drivePlayerVehicle(
    v: ActiveVehicle,
    dt: number,
    input: InputState,
    drivingSkill: number,
    inWater: boolean
  ): { speedKmh: number } {
    const def = v.def;
    const isBoat = def.isWatercraft;
    const canMove = isBoat ? inWater : !inWater || Math.abs(v.speed) > 4;
    const hasFuel = v.fuel > 0;

    if (hasFuel && canMove && Math.abs(input.moveY) > 0.05) {
      const accel = (input.moveY > 0 ? def.acceleration : def.braking) * drivingSkill;
      v.speed += input.moveY * accel * dt;
      v.fuel = Math.max(0, v.fuel - def.fuelBurnRate * dt * Math.abs(input.moveY));
    } else {
      v.speed *= Math.max(0, 1 - dt * 1.8);
    }

    const maxFwd = def.maxSpeed * drivingSkill;
    v.speed = Math.max(-def.reverseSpeed, Math.min(maxFwd, v.speed));

    v.steerAngle += (-input.moveX * 0.45 - v.steerAngle) * Math.min(1, dt * 10);
    if (Math.abs(v.speed) > 0.4) {
      const steerFactor = Math.min(1, Math.abs(v.speed) / 6);
      const dirSign = v.speed >= 0 ? 1 : -1;
      v.heading -= input.moveX * def.turnRate * steerFactor * dirSign * dt;
    }

    // Subtle suspension roll & pitch for fluid vehicle feel
    const targetRoll = input.moveX * Math.min(1, Math.abs(v.speed) / 16) * 0.07;
    const targetPitch = -input.moveY * 0.035;
    v.bodyGroup.rotation.z += (targetRoll - v.bodyGroup.rotation.z) * Math.min(1, dt * 8);
    v.bodyGroup.rotation.x += (targetPitch - v.bodyGroup.rotation.x) * Math.min(1, dt * 8);

    const vx = Math.sin(v.heading) * v.speed;
    const vz = Math.cos(v.heading) * v.speed;
    const curVel = v.body.linvel();
    const pos = v.body.translation();

    let vy = curVel.y;
    if (isBoat && inWater) {
      vy = (0.65 - pos.y) * 8.0;
    }

    v.body.setLinvel({ x: vx, y: vy, z: vz }, true);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), v.heading);
    v.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    v.body.setAngvel({ x: 0, y: 0, z: 0 }, true);

    return { speedKmh: Math.round(Math.abs(v.speed) * 3.6) };
  }

  updateAll(dt: number, playerPos: THREE.Vector3, activePlayerVehicle: ActiveVehicle | null): void {
    for (const v of this.vehicles) {
      if (v.isAI && v !== activePlayerVehicle && v.aiRoad && v.aiRoad.points.length >= 2) {
        this.updateAIVehicle(v, dt, playerPos);
      }

      const t = v.body.translation();
      const r = v.body.rotation();
      v.mesh.position.set(t.x, t.y - v.def.dimensions.h * 0.45, t.z);
      v.mesh.quaternion.set(r.x, r.y, r.z, r.w);

      // Spin wheels proportionally to speed
      const spin = v.speed * dt * 2.8;
      for (const w of v.wheels) {
        w.rotation.x += spin;
      }
    }
  }

  private updateAIVehicle(v: ActiveVehicle, dt: number, playerPos: THREE.Vector3): void {
    const road = v.aiRoad!;
    const pos = v.body.translation();

    if (Math.hypot(pos.x - playerPos.x, pos.z - playerPos.z) > 260) {
      v.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      return;
    }

    const nextIdx = v.aiSegIdx + v.aiDir;
    if (nextIdx < 0 || nextIdx >= road.points.length) {
      v.aiDir = v.aiDir === 1 ? -1 : 1;
      return;
    }

    const [txRaw, tzRaw] = road.points[nextIdx];
    const dxRaw = txRaw - pos.x;
    const dzRaw = tzRaw - pos.z;
    const segHeading = Math.atan2(dxRaw, dzRaw);
    const tx = txRaw - Math.cos(segHeading) * 2.1;
    const tz = tzRaw + Math.sin(segHeading) * 2.1;

    const dx = tx - pos.x;
    const dz = tz - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 4.5) {
      v.aiSegIdx = nextIdx;
      return;
    }

    let blocked = Math.hypot(playerPos.x - pos.x, playerPos.z - pos.z) < 6.5;
    if (!blocked) {
      const fwdX = Math.sin(v.heading);
      const fwdZ = Math.cos(v.heading);
      for (const other of this.vehicles) {
        if (other === v) continue;
        const op = other.body.translation();
        const odx = op.x - pos.x;
        const odz = op.z - pos.z;
        const odist = Math.hypot(odx, odz);
        if (odist < 7.5 && (odx * fwdX + odz * fwdZ) / (odist || 1) > 0.65) {
          blocked = true;
          break;
        }
      }
    }

    const targetSpeed = blocked ? 0 : Math.min(11, v.def.maxSpeed * 0.45);
    v.speed += (targetSpeed - v.speed) * Math.min(1, dt * 3);
    v.heading = Math.atan2(dx, dz);

    const vx = Math.sin(v.heading) * v.speed;
    const vz = Math.cos(v.heading) * v.speed;
    const curY = v.body.linvel().y;
    v.body.setLinvel({ x: vx, y: curY, z: vz }, true);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), v.heading);
    v.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
  }
}
