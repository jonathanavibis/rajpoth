import * as THREE from 'three';
import { Language, MissionDef, Vec2 } from '../types/game';
import { NpcActor, NpcManager } from '../entities/NpcManager';

export interface ActiveMissionState {
  def: MissionDef;
  checkpointIdx: number;
  timeLeft: number;
  enemies: NpcActor[];
}

export class MissionSystem {
  private regionMissions: MissionDef[] = [];
  private startMarkers = new Map<string, THREE.Mesh>();
  private checkpointRing: THREE.Mesh;
  active: ActiveMissionState | null = null;
  completedIds = new Set<string>();

  constructor(private scene: THREE.Scene, private npcManager: NpcManager) {
    this.checkpointRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.2, 0.25, 10, 28),
      new THREE.MeshBasicMaterial({ color: '#facc15' })
    );
    this.checkpointRing.rotation.x = Math.PI / 2;
    this.checkpointRing.position.y = 0.35;
    this.checkpointRing.visible = false;
    this.scene.add(this.checkpointRing);
  }

  loadForRegion(regionId: string, allMissions: MissionDef[]): void {
    this.clearMarkers();
    this.active = null;
    this.checkpointRing.visible = false;
    this.regionMissions = allMissions.filter((m) => m.region === regionId);

    for (const m of this.regionMissions) {
      const mat = new THREE.MeshBasicMaterial({
        color: this.completedIds.has(m.id) ? '#10b981' : '#f97316',
        transparent: true,
        opacity: 0.85
      });
      const marker = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 3.2, 16), mat);
      marker.position.set(m.start.x, 1.6, m.start.z);
      this.scene.add(marker);
      this.startMarkers.set(m.id, marker);
    }
  }

  clearMarkers(): void {
    for (const mesh of this.startMarkers.values()) {
      this.scene.remove(mesh);
    }
    this.startMarkers.clear();
  }

  findNearbyMission(px: number, pz: number): MissionDef | null {
    if (this.active) return null;
    for (const m of this.regionMissions) {
      if (Math.hypot(px - m.start.x, pz - m.start.z) < 5.0) {
        return m;
      }
    }
    return null;
  }

  startMission(def: MissionDef): void {
    const enemies = def.enemies ? this.npcManager.spawnMissionEnemies(def.enemies) : [];
    this.active = {
      def,
      checkpointIdx: 0,
      timeLeft: def.timeLimit,
      enemies
    };
    const cp = def.checkpoints[0];
    this.checkpointRing.position.set(cp.x, 0.35, cp.z);
    this.checkpointRing.visible = true;
  }

  getActiveTarget(): Vec2 | null {
    if (!this.active) return null;
    return this.active.def.checkpoints[this.active.checkpointIdx] ?? null;
  }

  getRegionMissions(): MissionDef[] {
    return this.regionMissions;
  }

  update(
    dt: number,
    px: number,
    pz: number,
    lang: Language
  ): { status: 'ongoing' | 'complete' | 'failed'; reward: number; wanted: number; title: string } | null {
    if (!this.active) return null;
    const st = this.active;
    st.timeLeft -= dt;
    const title = lang === 'bn' ? st.def.titleBn : st.def.title;

    if (st.timeLeft <= 0) {
      this.active = null;
      this.checkpointRing.visible = false;
      return { status: 'failed', reward: 0, wanted: 0, title };
    }

    const cp = st.def.checkpoints[st.checkpointIdx];
    const dist = Math.hypot(px - cp.x, pz - cp.z);
    const enemiesCleared = st.enemies.every((e) => !e.alive);

    if (dist < 5.5 && (st.checkpointIdx < st.def.checkpoints.length - 1 || enemiesCleared)) {
      st.checkpointIdx++;
      if (st.checkpointIdx >= st.def.checkpoints.length) {
        const reward = st.def.reward;
        const wanted = st.def.wantedOnComplete;
        this.completedIds.add(st.def.id);
        const marker = this.startMarkers.get(st.def.id);
        if (marker) {
          (marker.material as THREE.MeshBasicMaterial).color.set('#10b981');
        }
        this.active = null;
        this.checkpointRing.visible = false;
        return { status: 'complete', reward, wanted, title };
      } else {
        const nextCp = st.def.checkpoints[st.checkpointIdx];
        this.checkpointRing.position.set(nextCp.x, 0.35, nextCp.z);
      }
    }

    return { status: 'ongoing', reward: 0, wanted: 0, title };
  }
}
