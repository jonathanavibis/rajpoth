import * as THREE from 'three';
import {
  GraphicsQuality,
  OsmBuilding,
  OsmRiver,
  OsmRoad,
  RegionChunk,
  RegionDef,
  RegionMapData,
  ShopDef
} from '../types/game';
import { createSignboardTexture, MaterialBank } from './ProceduralAssets';
import { PhysicsWorld } from './PhysicsWorld';
import { HeroStreetBuilder } from './HeroStreetBuilder';

interface LoadedChunk {
  key: string;
  group: THREE.Group;
  rivers: OsmRiver[];
}

export class WorldStreamer {
  private mapData: RegionMapData | null = null;
  private activeChunks = new Map<string, LoadedChunk>();
  private rootGroup = new THREE.Group();
  private landmarkGroup = new THREE.Group();
  private groundMesh: THREE.Mesh;
  private currentRegion: RegionDef | null = null;
  private regionShops: ShopDef[] = [];
  private allRoads: OsmRoad[] = [];
  private allRivers: OsmRiver[] = [];
  private chunkRadius = 2;
  private signalMats: { red: THREE.MeshBasicMaterial; amber: THREE.MeshBasicMaterial; green: THREE.MeshBasicMaterial } | null = null;
  private signalTimer = 0;
  trafficSignalState: 'green' | 'amber' | 'red' = 'green';
  private heroStreet: HeroStreetBuilder;

  constructor(
    private scene: THREE.Scene,
    private materials: MaterialBank,
    private physics: PhysicsWorld
  ) {
    this.groundMesh = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), this.materials.ground);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.receiveShadow = true;
    this.scene.add(this.groundMesh);
    this.scene.add(this.rootGroup);
    this.scene.add(this.landmarkGroup);
    this.heroStreet = new HeroStreetBuilder(this.scene, this.materials);
  }

  setQuality(quality: GraphicsQuality): void {
    this.chunkRadius = quality === 'low' ? 1 : 2;
  }

  async loadRegion(region: RegionDef, shops: ShopDef[]): Promise<RegionMapData> {
    this.clear();
    this.currentRegion = region;
    this.regionShops = shops.filter((s) => s.region === region.id);

    const res = await fetch(`./data/regions/${region.id}.json`);
    if (!res.ok) {
      throw new Error(`Failed to load region data for ${region.id}`);
    }
    const data: RegionMapData = await res.json();
    this.mapData = data;

    this.allRoads = [];
    this.allRivers = [];
    for (const chunk of Object.values(data.chunks)) {
      this.allRoads.push(...chunk.roads);
      this.allRivers.push(...chunk.rivers);
    }

    this.buildLandmarksAndShops(region, this.regionShops);
    if (region.id === 'khulna') {
      this.heroStreet.build();
    } else {
      this.heroStreet.group.clear();
    }
    this.update(region.spawn.x, region.spawn.z);
    return data;
  }

  clear(): void {
    for (const [key, loaded] of this.activeChunks.entries()) {
      this.rootGroup.remove(loaded.group);
      this.physics.removeChunkBuildings(key);
    }
    this.activeChunks.clear();
    this.landmarkGroup.clear();
    this.allRoads = [];
    this.allRivers = [];
    this.mapData = null;
  }

  update(playerX: number, playerZ: number): void {
    // Cycle traffic signals every ~8s
    this.signalTimer += 0.016;
    const cycle = this.signalTimer % 18;
    const nextState: 'green' | 'amber' | 'red' = cycle < 8 ? 'green' : cycle < 10 ? 'amber' : 'red';
    if (nextState !== this.trafficSignalState && this.signalMats) {
      this.trafficSignalState = nextState;
      this.signalMats.red.color.set(nextState === 'red' ? '#ef4444' : '#3b1515');
      this.signalMats.amber.color.set(nextState === 'amber' ? '#f59e0b' : '#3d2e10');
      this.signalMats.green.color.set(nextState === 'green' ? '#22c55e' : '#0f361e');
    }

    if (!this.mapData) return;
    const cs = this.mapData.chunkSize;
    const pcx = Math.floor(playerX / cs);
    const pcz = Math.floor(playerZ / cs);

    const needed = new Set<string>();
    for (let dx = -this.chunkRadius; dx <= this.chunkRadius; dx++) {
      for (let dz = -this.chunkRadius; dz <= this.chunkRadius; dz++) {
        const key = `${pcx + dx},${pcz + dz}`;
        if (this.mapData.chunks[key]) {
          needed.add(key);
        }
      }
    }

    for (const [key, loaded] of this.activeChunks.entries()) {
      if (!needed.has(key)) {
        this.rootGroup.remove(loaded.group);
        this.physics.removeChunkBuildings(key);
        this.activeChunks.delete(key);
      }
    }

    for (const key of needed) {
      if (!this.activeChunks.has(key)) {
        this.buildChunk(key, this.mapData.chunks[key]);
      }
    }
  }

  private isProtectedClearZone(x: number, z: number, pad = 13): boolean {
    if (this.currentRegion) {
      // Keep the 200 m Khulna hero street corridor clear of random overlapping OSM buildings
      if (this.currentRegion.id === 'khulna' && Math.abs(x) < 26 && Math.abs(z) < 104) return true;
      if (Math.hypot(x - this.currentRegion.spawn.x, z - this.currentRegion.spawn.z) < pad + 5) return true;
      if (Math.hypot(x - this.currentRegion.boatSpawn.x, z - this.currentRegion.boatSpawn.z) < pad + 3) return true;
      for (const lm of this.currentRegion.landmarks) {
        if (Math.hypot(x - lm.x, z - lm.z) < pad + 4) return true;
      }
    }
    for (const s of this.regionShops) {
      if (Math.hypot(x - s.x, z - s.z) < pad) return true;
    }
    return false;
  }

  private buildChunk(key: string, chunk: RegionChunk): void {
    const group = new THREE.Group();

    // 1. Roads with raised sidewalks/curbs, smooth junction discs, streetlights & trees
    for (const road of chunk.roads) {
      const mat =
        road.kind === 'primary'
          ? this.materials.roadPrimary
          : road.kind === 'goli'
            ? this.materials.roadGoli
            : this.materials.roadSecondary;
      const yOffset = road.kind === 'primary' ? 0.05 : road.kind === 'goli' ? 0.03 : 0.04;

      for (let i = 0; i < road.points.length - 1; i++) {
        const [x1, z1] = road.points[i];
        const [x2, z2] = road.points[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len = Math.hypot(dx, dz);
        if (len < 0.5) continue;

        const angle = -Math.atan2(dx, dz);
        const mx = (x1 + x2) * 0.5;
        const mz = (z1 + z2) * 0.5;

        // Sidewalk / curb border under primary & secondary roads
        if (road.kind === 'primary' || road.kind === 'secondary') {
          const curb = new THREE.Mesh(new THREE.PlaneGeometry(road.width + 2.8, len + 1.2), this.materials.sidewalk);
          curb.rotation.x = -Math.PI / 2;
          curb.rotation.z = angle;
          curb.position.set(mx, 0.02, mz);
          curb.receiveShadow = true;
          group.add(curb);
        }

        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(road.width, len), mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.rotation.z = angle;
        mesh.position.set(mx, yOffset, mz);
        mesh.receiveShadow = true;
        group.add(mesh);

        // Smooth intersection pad at segment joints
        if (i > 0 && road.kind !== 'goli') {
          const joint = new THREE.Mesh(new THREE.CircleGeometry(road.width * 0.52, 12), mat);
          joint.rotation.x = -Math.PI / 2;
          joint.position.set(x1, yOffset + 0.002, z1);
          joint.receiveShadow = true;
          group.add(joint);
        }
      }

      // Streetlights, overhead wires & roadside trees
      if ((road.kind === 'primary' || road.kind === 'secondary') && road.points.length >= 2) {
        const [x1, z1] = road.points[0];
        const [x2, z2] = road.points[road.points.length - 1];
        const len = Math.hypot(x2 - x1, z2 - z1);
        if (len > 22) {
          const nx = -(z2 - z1) / len;
          const nz = (x2 - x1) / len;
          const sideOff = road.width * 0.5 + 1.45;
          const p1 = new THREE.Vector3(x1 + nx * sideOff, 6.4, z1 + nz * sideOff);
          const p2 = new THREE.Vector3(x2 + nx * sideOff, 6.4, z2 + nz * sideOff);

          for (const p of [p1, p2]) {
            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 6.5, 8), this.materials.poleMetal);
            pole.position.set(p.x, 3.25, p.z);
            pole.castShadow = true;
            const arm = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.08), this.materials.poleMetal);
            arm.position.set(p.x - nx * 0.65, 6.35, p.z - nz * 0.65);
            const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 0.22), this.materials.streetLampGlow);
            lamp.position.set(p.x - nx * 1.25, 6.28, p.z - nz * 1.25);
            group.add(pole, arm, lamp);
          }

          const mid = p1.clone().lerp(p2, 0.5);
          mid.y -= 0.75;
          const wireGeo = new THREE.BufferGeometry().setFromPoints([p1, mid, p2]);
          group.add(new THREE.Line(wireGeo, this.materials.wireMat));

          // Tropical tree on opposite sidewalk (with LOD)
          const tx = (x1 + x2) * 0.5 - nx * (sideOff + 1.2);
          const tz = (z1 + z2) * 0.5 - nz * (sideOff + 1.2);
          if (!this.isProtectedClearZone(tx, tz, 6)) {
            const lod = new THREE.LOD();
            const hiTree = new THREE.Group();
            const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 3.4, 8), this.materials.treeBark);
            trunk.position.y = 1.7;
            trunk.castShadow = true;
            const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1, 1), this.materials.treeCanopy);
            crown1.position.y = 4.2;
            crown1.castShadow = true;
            const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4, 1), this.materials.treePalm);
            crown2.position.set(0.6, 4.9, -0.3);
            hiTree.add(trunk, crown1, crown2);

            const loTree = new THREE.Group();
            const loTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 3.2, 5), this.materials.treeBark);
            loTrunk.position.y = 1.6;
            const loCrown = new THREE.Mesh(new THREE.ConeGeometry(2.2, 3.2, 6), this.materials.treeCanopy);
            loCrown.position.y = 4.2;
            loTree.add(loTrunk, loCrown);

            lod.addLevel(hiTree, 0);
            lod.addLevel(loTree, 95);
            lod.position.set(tx, 0, tz);
            group.add(lod);
          }
        }
      }
    }

    // 2. Rivers
    for (const rv of chunk.rivers) {
      for (let i = 0; i < rv.points.length - 1; i++) {
        const [x1, z1] = rv.points[i];
        const [x2, z2] = rv.points[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len = Math.hypot(dx, dz);
        if (len < 1) continue;
        const water = new THREE.Mesh(new THREE.PlaneGeometry(rv.width, len + 10), this.materials.riverWater);
        water.rotation.x = -Math.PI / 2;
        water.rotation.z = -Math.atan2(dx, dz);
        water.position.set((x1 + x2) * 0.5, 0.08, (z1 + z2) * 0.5);
        group.add(water);
      }
    }

    // 3. Buildings (Instanced by zone style + architectural parapet & rooftop tanks)
    const validBuildings: OsmBuilding[] = [];
    const byStyle: Record<'commercial' | 'apartment' | 'shop' | 'industrial' | 'residential' | 'village', OsmBuilding[]> = {
      commercial: [],
      apartment: [],
      shop: [],
      industrial: [],
      residential: [],
      village: []
    };

    for (const b of chunk.buildings) {
      if (this.isProtectedClearZone(b.x, b.z, Math.max(b.w, b.d) * 0.5 + 4)) continue;
      validBuildings.push(b);
      const st = byStyle[b.style] ? b.style : 'shop';
      byStyle[st].push(b);
    }

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
    const dummy = new THREE.Object3D();

    const addInstancedStyle = (list: OsmBuilding[], mat: THREE.Material, roofMat: THREE.Material) => {
      if (list.length === 0) return;
      const inst = new THREE.InstancedMesh(boxGeo, mat, list.length);
      inst.castShadow = true;
      inst.receiveShadow = true;

      const parapetInst = new THREE.InstancedMesh(boxGeo, roofMat, list.length);
      const tankInst = new THREE.InstancedMesh(cylGeo, this.materials.roofConcrete, list.length);

      list.forEach((b, i) => {
        dummy.position.set(b.x, b.h * 0.5, b.z);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.rotation.set(0, b.rot || 0, 0);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(b.x, b.h + 0.22, b.z);
        dummy.scale.set(b.w + 0.45, 0.44, b.d + 0.45);
        dummy.updateMatrix();
        parapetInst.setMatrixAt(i, dummy.matrix);

        // Rooftop water tank (signature Bangladesh skyline detail)
        dummy.position.set(b.x + b.w * 0.2, b.h + 1.05, b.z - b.d * 0.2);
        dummy.scale.set(1.2, 1.3, 1.2);
        dummy.updateMatrix();
        tankInst.setMatrixAt(i, dummy.matrix);
      });

      inst.instanceMatrix.needsUpdate = true;
      parapetInst.instanceMatrix.needsUpdate = true;
      tankInst.instanceMatrix.needsUpdate = true;
      group.add(inst, parapetInst, tankInst);
    };

    addInstancedStyle(byStyle.commercial, this.materials.buildingCommercial, this.materials.roofConcrete);
    addInstancedStyle(byStyle.apartment, this.materials.buildingApartment, this.materials.roofConcrete);
    addInstancedStyle(byStyle.shop, this.materials.buildingShop, this.materials.roofTin);
    addInstancedStyle(byStyle.industrial, this.materials.buildingShop, this.materials.roofTin);
    addInstancedStyle(byStyle.residential, this.materials.buildingApartment, this.materials.roofConcrete);
    addInstancedStyle(byStyle.village, this.materials.woodStall, this.materials.roofTin);

    this.physics.addChunkBuildings(key, validBuildings);

    // 4. Street Props (Tea stalls, crisp Bangla signboards, rickshaw stands)
    for (const p of chunk.props.slice(0, 12)) {
      if (p.kind === 'tea_stall' || p.kind === 'market_stall') {
        const stall = new THREE.Group();
        const base = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.15, 1.8), this.materials.woodStall);
        base.position.y = 0.58;
        base.castShadow = true;
        const bench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.45, 0.5), this.materials.woodStall);
        bench.position.set(0, 0.23, 1.35);
        const canopy = new THREE.Mesh(
          new THREE.BoxGeometry(3.5, 0.14, 2.5),
          p.kind === 'tea_stall' ? this.materials.tarpaulinGreen : this.materials.tarpaulinBlue
        );
        canopy.position.y = 2.45;
        canopy.castShadow = true;
        const signMat = new THREE.MeshBasicMaterial({
          map: createSignboardTexture(p.labelBn, p.kind === 'tea_stall' ? '#065f46' : '#1e3a8a', 'চা • সিঙ্গারা • স্টোর')
        });
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.85), signMat);
        sign.position.set(0, 2.02, 1.26);
        stall.add(base, bench, canopy, sign);
        stall.position.set(p.x, 0, p.z);
        group.add(stall);
      } else if (p.kind === 'signboard') {
        const boardGroup = new THREE.Group();
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.8, 8), this.materials.poleMetal);
        post.position.y = 1.9;
        const frame = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.1, 0.14), this.materials.poleMetal);
        frame.position.y = 3.35;
        const signMat = new THREE.MeshBasicMaterial({
          map: createSignboardTexture(p.labelBn, '#1e3a8a', 'বাংলাদেশ বাণিজ্যিক কেন্দ্র'),
          side: THREE.DoubleSide
        });
        const board = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 0.96), signMat);
        board.position.set(0, 3.35, 0.09);
        boardGroup.add(post, frame, board);
        boardGroup.position.set(p.x, 0, p.z);
        group.add(boardGroup);
      } else {
        const stand = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 2.6), this.materials.tarpaulinBlue);
        stand.position.set(p.x, 2.6, p.z);
        group.add(stand);
      }
    }

    this.rootGroup.add(group);
    this.activeChunks.set(key, { key, group, rivers: chunk.rivers });
  }

  private buildLandmarksAndShops(region: RegionDef, shops: ShopDef[]): void {
    // Live Traffic Signal Gantry near central junction
    this.signalMats = {
      red: new THREE.MeshBasicMaterial({ color: '#3b1515' }),
      amber: new THREE.MeshBasicMaterial({ color: '#3d2e10' }),
      green: new THREE.MeshBasicMaterial({ color: '#22c55e' })
    };
    const sigGroup = new THREE.Group();
    const sigPole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 6.2, 8), this.materials.poleMetal);
    sigPole.position.y = 3.1;
    const sigBox = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.85, 0.48), new THREE.MeshStandardMaterial({ color: '#111827' }));
    sigBox.position.set(0, 5.1, 0.25);
    const lRed = new THREE.Mesh(new THREE.CircleGeometry(0.18, 12), this.signalMats.red);
    lRed.position.set(0, 5.6, 0.51);
    const lAmber = new THREE.Mesh(new THREE.CircleGeometry(0.18, 12), this.signalMats.amber);
    lAmber.position.set(0, 5.1, 0.51);
    const lGreen = new THREE.Mesh(new THREE.CircleGeometry(0.18, 12), this.signalMats.green);
    lGreen.position.set(0, 4.6, 0.51);
    sigGroup.add(sigPole, sigBox, lRed, lAmber, lGreen);
    sigGroup.position.set(region.spawn.x + 12, 0, region.spawn.z - 12);
    this.landmarkGroup.add(sigGroup);

    // Pedestrian Foot Overbridge across main avenue
    const bridge = new THREE.Group();
    const deck = new THREE.Mesh(new THREE.BoxGeometry(18, 0.5, 3.2), this.materials.roofConcrete);
    deck.position.y = 5.4;
    deck.castShadow = true;
    const rail1 = new THREE.Mesh(new THREE.BoxGeometry(18, 1.1, 0.15), this.materials.poleMetal);
    rail1.position.set(0, 6.1, 1.5);
    const rail2 = rail1.clone();
    rail2.position.z = -1.5;
    const stairL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 5.4, 2.8), this.materials.roofConcrete);
    stairL.position.set(-8.6, 2.7, 0);
    const stairR = stairL.clone();
    stairR.position.x = 8.6;
    bridge.add(deck, rail1, rail2, stairL, stairR);
    bridge.position.set(region.spawn.x, 0, region.spawn.z + 28);
    this.landmarkGroup.add(bridge);

    // Fictional Political Rally Stage & Flags in Dhaka / Khulna
    if (region.id === 'dhaka' || region.id === 'khulna') {
      const stage = new THREE.Group();
      const flagColor = region.id === 'dhaka' ? '#047857' : '#dc2626';
      const plat = new THREE.Mesh(new THREE.BoxGeometry(9, 1.1, 5), this.materials.woodStall);
      plat.position.y = 0.55;
      const backdrop = new THREE.Mesh(
        new THREE.PlaneGeometry(8.6, 3.2),
        new THREE.MeshBasicMaterial({
          map: createSignboardTexture(
            region.id === 'dhaka' ? 'সোনার দেশ দল (কাল্পনিক)' : 'জাতীয় নাগরিক ফ্রন্ট (কাল্পনিক)',
            flagColor,
            'শান্তিপূর্ণ নাগরিক সমাবেশ'
          ),
          side: THREE.DoubleSide
        })
      );
      backdrop.position.set(0, 2.7, -2.3);
      for (const fx of [-4, 4]) {
        const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 5.2, 6), this.materials.poleMetal);
        fp.position.set(fx, 2.6, 2.1);
        const flag = new THREE.Mesh(
          new THREE.PlaneGeometry(1.8, 1.1),
          new THREE.MeshBasicMaterial({ color: flagColor, side: THREE.DoubleSide })
        );
        flag.position.set(fx + 0.9, 4.6, 2.1);
        stage.add(fp, flag);
      }
      stage.add(plat, backdrop);
      stage.position.set(region.id === 'dhaka' ? 15 : -40, 0, region.id === 'dhaka' ? -85 : -30);
      this.landmarkGroup.add(stage);
    }

    for (const lm of region.landmarks) {
      const g = new THREE.Group();
      if (lm.id === 'parliament') {
        // Iconic National Parliament Complex (Dhaka)
        const pool = new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 0.25, 24), this.materials.riverWater);
        pool.position.y = 0.12;
        const core = new THREE.Mesh(
          new THREE.CylinderGeometry(16, 17, 22, 8),
          new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.72 })
        );
        core.position.y = 11;
        core.castShadow = true;
        const crown = new THREE.Mesh(
          new THREE.CylinderGeometry(10, 12, 6, 8),
          new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.68 })
        );
        crown.position.y = 24.5;
        g.add(pool, core, crown);
      } else if (lm.id === 'khan-jahan-ali-bridge') {
        const bDeck = new THREE.Mesh(new THREE.BoxGeometry(82, 1.6, 12), this.materials.roofConcrete);
        bDeck.position.y = 7.2;
        bDeck.castShadow = true;
        for (const px of [-26, 0, 26]) {
          const pylon = new THREE.Mesh(new THREE.BoxGeometry(2.6, 22, 2.6), this.materials.buildingCommercial);
          pylon.position.set(px, 11, 0);
          g.add(pylon);
        }
        g.add(bDeck);
      } else if (lm.type === 'monument') {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(5, 5.8, 1.2, 16), this.materials.roofConcrete);
        base.position.y = 0.6;
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.8, 12, 1.8), this.materials.buildingCommercial);
        pillar.position.y = 6.6;
        const arch = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.45, 10, 24, Math.PI), this.materials.roofTin);
        arch.position.y = 10.2;
        g.add(base, pillar, arch);
      } else if (lm.type === 'ghat') {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(16, 0.85, 6.5), this.materials.woodStall);
        pier.position.y = 0.42;
        g.add(pier);
      } else if (lm.type === 'industrial') {
        const hall = new THREE.Mesh(new THREE.BoxGeometry(18, 9, 12), this.materials.buildingShop);
        hall.position.y = 4.5;
        const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, 24, 12), this.materials.buildingApartment);
        chimney.position.set(6, 12, 0);
        g.add(hall, chimney);
      } else if (lm.type === 'tower') {
        const tower = new THREE.Mesh(new THREE.BoxGeometry(14, 36, 14), this.materials.buildingCommercial);
        tower.position.y = 18;
        g.add(tower);
      } else {
        const pavilion = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 0.4, 16), this.materials.tarpaulinGreen);
        pavilion.position.y = 3.2;
        g.add(pavilion);
      }
      g.position.set(lm.x, 0, lm.z);
      this.landmarkGroup.add(g);
    }

    const typeColors: Record<ShopDef['type'], string> = {
      weapon: '#991b1b',
      food: '#065f46',
      garage: '#1d4ed8',
      clothing: '#6b21a8',
      bank: '#b45309'
    };

    for (const s of shops) {
      const sg = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(6.8, 4.4, 5.8), this.materials.buildingShop);
      body.position.y = 2.2;
      body.castShadow = true;
      const awning = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.25, 1.8), this.materials.tarpaulinBlue);
      awning.position.set(0, 3.3, 3.4);
      sg.add(body, awning);

      const signMat = new THREE.MeshBasicMaterial({
        map: createSignboardTexture(s.nameBn, typeColors[s.type], s.name),
        side: THREE.DoubleSide
      });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 1.65), signMat);
      sign.position.set(0, 5.05, 2.95);
      sg.add(sign);

      const beacon = new THREE.Mesh(
        new THREE.TorusGeometry(1.15, 0.14, 10, 24),
        new THREE.MeshBasicMaterial({ color: typeColors[s.type] })
      );
      beacon.rotation.x = Math.PI / 2;
      beacon.position.set(0, 0.14, 4.5);
      sg.add(beacon);

      sg.position.set(s.x, 0, s.z);
      this.landmarkGroup.add(sg);
    }
  }

  isInWater(x: number, z: number): boolean {
    for (const rv of this.allRivers) {
      for (let i = 0; i < rv.points.length - 1; i++) {
        const [x1, z1] = rv.points[i];
        const [x2, z2] = rv.points[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const len2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / len2));
        const px = x1 + t * dx;
        const pz = z1 + t * dz;
        if (Math.hypot(x - px, z - pz) < rv.width * 0.5) {
          return true;
        }
      }
    }
    return false;
  }

  getRoads(): OsmRoad[] {
    return this.allRoads;
  }

  getRivers(): OsmRiver[] {
    return this.allRivers;
  }

  getMapData(): RegionMapData | null {
    return this.mapData;
  }
}
