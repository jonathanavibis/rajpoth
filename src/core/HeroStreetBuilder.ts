import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createSignboardTexture, MaterialBank } from './ProceduralAssets';

const SHOP_SIGNS_BN: [string, string, string][] = [
  ['রূপসা হার্ডওয়্যার ও ইলেকট্রিক', '#1e3a8a', 'Rupsha Hardware'],
  ['মামার চা ও সিঙ্গারা', '#065f46', 'Mamar Cha & Snacks'],
  ['ডাকবাংলা ফার্মেসি', '#991b1b', 'Dakbangla Pharmacy'],
  ['সুন্দরবন বস্ত্রালয়', '#6b21a8', 'Sundarban Fabrics'],
  ['ভাই ভাই মোবাইল কেয়ার', '#0f766e', 'Bhai Bhai Mobile'],
  ['খুলনা বেকারি ও সুইটস', '#92400e', 'Khulna Bakery'],
  ['মেঘনা বই ঘর', '#1e40af', 'Meghna Book House'],
  ['পদ্মা ট্রাস্ট ব্যাংক', '#b45309', 'Padma Trust Bank']
];

export class HeroStreetBuilder {
  readonly group = new THREE.Group();
  private loader = new GLTFLoader();

  constructor(private scene: THREE.Scene, private materials: MaterialBank) {
    this.scene.add(this.group);
  }

  build(): void {
    this.group.clear();

    // 1. 200 m Asphalt Main Road (x: -5.6..+5.6, z: -100..+100)
    const road = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 200), this.materials.roadPrimary);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.06, 0);
    road.receiveShadow = true;
    this.group.add(road);

    // Crisp lane markings (white edge lines + dashed yellow center + zebra crosswalks)
    const whiteMat = new THREE.MeshBasicMaterial({ color: '#f1f5f9' });
    const yellowMat = new THREE.MeshBasicMaterial({ color: '#facc15' });

    for (const ex of [-5.2, 5.2]) {
      const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 200), whiteMat);
      edge.rotation.x = -Math.PI / 2;
      edge.position.set(ex, 0.075, 0);
      this.group.add(edge);
    }

    for (let z = -96; z <= 96; z += 7) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 3.6), yellowMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(0, 0.075, z);
      this.group.add(dash);
    }

    for (const cz of [-28, 32]) {
      for (let x = -4.2; x <= 4.2; x += 1.05) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 2.8), whiteMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(x, 0.078, cz);
        this.group.add(stripe);
      }
    }

    // 2. Raised Concrete Footpaths on both sides (width 4.0m, y = 0.16m)
    for (const side of [-1, 1]) {
      const walk = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.16, 200), this.materials.sidewalk);
      walk.position.set(side * 7.6, 0.08, 0);
      walk.receiveShadow = true;
      walk.castShadow = false;
      this.group.add(walk);

      // Curb trim
      const curb = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.2, 200),
        new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.88 })
      );
      curb.position.set(side * 5.65, 0.1, 0);
      curb.receiveShadow = true;
      this.group.add(curb);
    }

    // 3. Aligned Rows of Shophouses / Buildings facing the road on both sides
    const wallMats = [
      this.materials.buildingApartment,
      this.materials.buildingCommercial,
      this.materials.buildingShop
    ];
    let signIdx = 0;

    for (const side of [-1, 1]) {
      for (let z = -88; z <= 88; z += 16) {
        const floors = 2 + ((Math.abs(z) / 16 + (side > 0 ? 1 : 0)) % 3);
        const h = floors * 3.6;
        const w = 10.5;
        const d = 13.8;
        const bx = side * (9.8 + w * 0.5);

        const bldg = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMats[signIdx % wallMats.length]);
        bldg.position.set(bx, h * 0.5, z);
        bldg.castShadow = true;
        bldg.receiveShadow = true;
        this.group.add(bldg);

        // Parapet roofline
        const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.55, d + 0.4), this.materials.roofConcrete);
        parapet.position.set(bx, h + 0.27, z);
        this.group.add(parapet);

        // Ground-floor shop awning + crisp Bangla signboard facing the road
        const [bn, bg, en] = SHOP_SIGNS_BN[signIdx % SHOP_SIGNS_BN.length];
        signIdx++;

        const awning = new THREE.Mesh(
          new THREE.BoxGeometry(1.9, 0.16, d * 0.78),
          signIdx % 2 === 0 ? this.materials.tarpaulinGreen : this.materials.tarpaulinBlue
        );
        awning.position.set(side * 9.0, 3.35, z);
        awning.castShadow = true;
        this.group.add(awning);

        const signMat = new THREE.MeshBasicMaterial({
          map: createSignboardTexture(bn, bg, en),
          side: THREE.DoubleSide
        });
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(d * 0.62, 1.35), signMat);
        sign.position.set(side * 9.65, 4.35, z);
        sign.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        this.group.add(sign);
      }
    }

    // 4. Streetlights & Overhead Utility Wires (aligned cleanly on outer curb)
    for (let z = -80; z <= 80; z += 32) {
      for (const side of [-1, 1]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.6, 8), this.materials.poleMetal);
        pole.position.set(side * 5.95, 3.3, z);
        pole.castShadow = true;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.08), this.materials.poleMetal);
        arm.position.set(side * 5.15, 6.5, z);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.24), this.materials.streetLampGlow);
        lamp.position.set(side * 4.45, 6.42, z);
        this.group.add(pole, arm, lamp);
      }
    }

    // 5. Real Poly Haven CC0 glTF Street Props
    this.loadPolyHavenBarrierProps();
    this.loadPolyHavenCartProps();
  }

  private loadPolyHavenBarrierProps(): void {
    this.loader.load(
      './models/barrier/concrete_road_barrier_1k.gltf',
      (gltf) => {
        const template = gltf.scene;
        template.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        for (const z of [-45, -18, 12, 42, 68]) {
          const clone = template.clone();
          clone.position.set(-5.1, 0.06, z);
          clone.rotation.y = Math.PI / 2;
          clone.scale.setScalar(1.0);
          this.group.add(clone);
        }
      },
      undefined,
      (err) => console.error('Failed to load barrier glTF:', err)
    );
  }

  private loadPolyHavenCartProps(): void {
    this.loader.load(
      './models/coffeecart/CoffeeCart_01_1k.gltf',
      (gltf) => {
        const template = gltf.scene;
        template.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        const placements: [number, number, number][] = [
          [-8.2, -10, Math.PI / 2],
          [8.2, -22, -Math.PI / 2],
          [-8.2, 18, Math.PI / 2],
          [8.2, 26, -Math.PI / 2]
        ];
        for (const [x, z, rot] of placements) {
          const clone = template.clone();
          clone.position.set(x, 0.16, z);
          clone.rotation.y = rot;
          clone.scale.setScalar(1.1);
          this.group.add(clone);
        }
      },
      undefined,
      (err) => console.error('Failed to load coffee cart glTF:', err)
    );
  }
}
