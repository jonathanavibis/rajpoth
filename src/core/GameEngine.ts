import * as THREE from 'three';
import regionsJson from '../data/regions.json';
import charactersJson from '../data/characters.json';
import vehiclesJson from '../data/vehicles.json';
import weaponsJson from '../data/weapons.json';
import shopsJson from '../data/shops.json';
import missionsJson from '../data/missions.json';
import jobsJson from '../data/jobs.json';
import politicsJson from '../data/politics.json';
import {
  CharacterDef,
  GameSettings,
  HudSnapshot,
  MissionDef,
  RegionDef,
  SaveState,
  ShopDef,
  Vec2,
  VehicleDef,
  WeaponDef,
  WeaponInventorySlot,
  WeatherMode
} from '../types/game';
import { GameRenderer } from './Renderer';
import { PhysicsWorld } from './PhysicsWorld';
import { createMaterialBank, MaterialBank } from './ProceduralAssets';
import { WorldStreamer } from './WorldStreamer';
import { InputManager } from './InputManager';
import { AudioEngine } from './AudioEngine';
import { PlayerController } from '../entities/PlayerController';
import { ActiveVehicle, VehicleManager } from '../entities/VehicleManager';
import { NpcManager } from '../entities/NpcManager';
import { MissionSystem } from '../systems/MissionSystem';
import { createInitialSave, loadSave, writeSave } from '../systems/SaveSystem';
import { t } from './i18n';

export type GameCallbacks = {
  onHudUpdate: (snap: HudSnapshot) => void;
  onToast: (msg: string) => void;
  onOpenShop: (shop: ShopDef) => void;
  onTogglePause: () => void;
  onToggleMap: () => void;
};

export class GameEngine {
  readonly regions = regionsJson as RegionDef[];
  readonly characters = charactersJson as CharacterDef[];
  readonly vehiclesData = vehiclesJson as VehicleDef[];
  readonly weaponsData = weaponsJson as WeaponDef[];
  readonly shopsData = shopsJson as ShopDef[];
  readonly missionsData = missionsJson as MissionDef[];
  readonly jobsData = jobsJson;
  readonly politicsData = politicsJson;

  playerXp = 0;
  playerLevel = 1;
  playerRating = 4.6;

  renderer: GameRenderer;
  physics: PhysicsWorld;
  materials!: MaterialBank;
  streamer!: WorldStreamer;
  input: InputManager;
  audio: AudioEngine;
  player!: PlayerController;
  vehicleMgr!: VehicleManager;
  npcMgr!: NpcManager;
  missionSys!: MissionSystem;

  saveState: SaveState;
  currentRegion!: RegionDef;
  activeVehicle: ActiveVehicle | null = null;
  activeWeaponIdx = 1;
  wantedLevel = 0;
  wantedDecayTimer = 0;
  gpsTarget: Vec2 | null = null;

  private fireCooldown = 0;
  private paused = true;
  private running = false;
  private lastTime = performance.now();
  private fps = 60;
  private hudTimer = 0;
  private tracerLines: { line: THREE.Line; ttl: number }[] = [];

  constructor(canvas: HTMLCanvasElement, private callbacks: GameCallbacks) {
    this.saveState = loadSave() ?? createInitialSave();
    this.renderer = new GameRenderer(canvas);
    this.physics = new PhysicsWorld();
    this.input = new InputManager(canvas);
    this.audio = new AudioEngine();
  }

  async init(): Promise<void> {
    await this.physics.init();
    await this.renderer.init(this.saveState.settings.quality);

    this.materials = createMaterialBank();
    this.renderer.setEnvironment(this.materials.envTexture);

    this.streamer = new WorldStreamer(this.renderer.scene, this.materials, this.physics);
    this.player = new PlayerController(this.renderer.scene, this.physics);
    this.vehicleMgr = new VehicleManager(this.renderer.scene, this.physics, this.vehiclesData);
    this.npcMgr = new NpcManager(this.renderer.scene);
    this.missionSys = new MissionSystem(this.renderer.scene, this.npcMgr);

    this.applySettings(this.saveState.settings);
    await this.loadRegion(this.saveState.regionId, true);

    this.running = true;
    this.lastTime = performance.now();
    requestAnimationFrame(this.loop);
  }

  async startNewGame(): Promise<void> {
    this.saveState = createInitialSave();
    this.missionSys.completedIds.clear();
    this.applySettings(this.saveState.settings);
    await this.loadRegion('khulna', false);
    this.setPaused(false);
  }

  async continueGame(): Promise<void> {
    const saved = loadSave();
    if (saved) {
      this.saveState = saved;
      this.missionSys.completedIds = new Set(saved.completedMissions);
      this.applySettings(saved.settings);
      await this.loadRegion(saved.regionId, true);
    }
    this.setPaused(false);
  }

  async loadRegion(regionId: string, useSavedPos = false): Promise<void> {
    const region = this.regions.find((r) => r.id === regionId) ?? this.regions[0];
    this.currentRegion = region;
    this.saveState.regionId = region.id;
    this.activeVehicle = null;
    this.wantedLevel = 0;

    this.player.clearPhysicsRef();
    this.vehicleMgr.clear(false);
    this.physics.resetWorld();
    await this.streamer.loadRegion(region, this.shopsData);

    const charDef = this.getActiveCharacterDef();
    const pos = useSavedPos && this.saveState.regionId === region.id ? this.saveState.playerPos : region.spawn;
    this.player.spawn(charDef, pos.x, pos.y + 0.5, pos.z, this.saveState.outfitIndex);
    this.player.health = useSavedPos ? Math.min(charDef.stats.maxHealth, this.saveState.health) : charDef.stats.maxHealth;
    this.equipWeapon(this.activeWeaponIdx);

    this.vehicleMgr.populateRegionVehicles(region.spawn, region.boatSpawn, this.streamer.getRoads());
    this.npcMgr.clear();
    this.npcMgr.spawnCivilians(this.streamer.getRoads(), this.saveState.settings.quality === 'low' ? 14 : 26);
    this.missionSys.loadForRegion(region.id, this.missionsData);

    this.renderer.setTimeOfDay(this.saveState.timeOfDay);
    this.setWeather(this.saveState.weather);
  }

  setPaused(p: boolean): void {
    this.paused = p;
    if (p) {
      this.input.exitPointerLock();
      this.audio.updateEngine(false, 0, 'car');
    } else {
      this.audio.resume();
    }
  }

  isPaused(): boolean {
    return this.paused;
  }

  applySettings(settings: GameSettings): void {
    this.saveState.settings = settings;
    this.renderer.applyQuality(settings.quality);
    this.streamer.setQuality(settings.quality);
    this.input.setSettings(settings.sensitivity, settings.invertY);
    this.audio.setVolumes(settings.masterVolume, settings.sfxVolume);
  }

  setWeather(weather: WeatherMode): void {
    this.saveState.weather = weather;
    this.renderer.setWeather(weather);
    this.audio.setRainLevel(weather === 'monsoon' ? 1 : 0);
  }

  getActiveCharacterDef(): CharacterDef {
    return this.characters.find((c) => c.id === this.saveState.activeCharacterId) ?? this.characters[0];
  }

  switchCharacter(id?: 'inan' | 'jonathan' | 'rafi'): void {
    const order: ('inan' | 'jonathan' | 'rafi')[] = ['inan', 'jonathan', 'rafi'];
    const nextId = id ?? order[(order.indexOf(this.saveState.activeCharacterId) + 1) % order.length];
    this.saveState.activeCharacterId = nextId;
    const def = this.getActiveCharacterDef();
    this.player.setCharacter(def);
    const displayName = this.saveState.settings.characterNames[nextId] || def.defaultName;
    this.callbacks.onToast(`${t(this.saveState.settings.language, 'switchChar')}: ${displayName}`);
  }

  equipWeapon(slotIdx: number): void {
    const w = this.weaponsData[slotIdx];
    if (!w) return;
    const inv = this.getWeaponSlot(w.id);
    if (!inv.owned) return;
    this.activeWeaponIdx = slotIdx;
    this.player.setWeaponVisual(w.id, w.color);
  }

  getWeaponSlot(weaponId: string): WeaponInventorySlot {
    if (!this.saveState.weapons[weaponId]) {
      this.saveState.weapons[weaponId] = { owned: false, mag: 0, reserve: 0 };
    }
    return this.saveState.weapons[weaponId];
  }

  saveProgress(): void {
    const p = this.getFocusPosition();
    this.saveState.playerPos = { x: p.x, y: Math.max(1.2, p.y), z: p.z };
    this.saveState.health = this.player.health;
    this.saveState.outfitIndex = this.player.getOutfitIndex();
    this.saveState.timeOfDay = this.renderer.getTimeOfDay();
    this.saveState.completedMissions = Array.from(this.missionSys.completedIds);
    writeSave(this.saveState);
    this.callbacks.onToast(t(this.saveState.settings.language, 'savedToast'));
  }

  getFocusPosition(): THREE.Vector3 {
    if (this.activeVehicle) {
      const t = this.activeVehicle.body.translation();
      return new THREE.Vector3(t.x, t.y, t.z);
    }
    return this.player.getPosition();
  }

  completeJob(jobId: string): void {
    const job = this.jobsData.find((j) => j.id === jobId);
    if (!job) return;
    const pay = Math.round(job.pay * (1 + (this.playerLevel - 1) * 0.12));
    this.saveState.cash += pay;
    this.playerXp += job.xp;
    this.playerRating = Math.min(5.0, Number((this.playerRating + 0.04).toFixed(2)));
    const nextLevelXp = this.playerLevel * 120;
    if (this.playerXp >= nextLevelXp) {
      this.playerXp -= nextLevelXp;
      this.playerLevel++;
      this.callbacks.onToast(`LEVEL UP! Level ${this.playerLevel} (+৳${pay})`);
    } else {
      this.callbacks.onToast(`${job.name}: +৳${pay} • +${job.xp} XP`);
    }
    this.audio.playChime(true);
    this.saveProgress();
  }

  // Shop actions
  performShopAction(action: string, payload?: string): void {
    const lang = this.saveState.settings.language;
    if (action === 'deposit') {
      const amt = Math.min(500, this.saveState.cash);
      if (amt > 0) {
        this.saveState.cash -= amt;
        this.saveState.bankBalance += amt;
        this.audio.playChime(true);
      }
    } else if (action === 'withdraw') {
      const amt = Math.min(500, this.saveState.bankBalance);
      if (amt > 0) {
        this.saveState.bankBalance -= amt;
        this.saveState.cash += amt;
        this.audio.playChime(true);
      }
    } else if (action === 'heal' && this.saveState.cash >= 80) {
      this.saveState.cash -= 80;
      this.player.health = Math.min(this.player.getDef().stats.maxHealth, this.player.health + 40);
      this.audio.playChime(true);
    } else if (action === 'repair' && this.saveState.cash >= 300) {
      this.saveState.cash -= 300;
      const targetVeh = this.activeVehicle || this.vehicleMgr.findNearestVehicle(this.getFocusPosition(), 15);
      if (targetVeh) {
        targetVeh.health = targetVeh.def.maxHealth;
        targetVeh.fuel = targetVeh.def.fuelCapacity;
      }
      this.audio.playChime(true);
    } else if (action === 'outfit' && this.saveState.cash >= 250) {
      this.saveState.cash -= 250;
      this.player.setOutfit(this.player.getOutfitIndex() + 1);
      this.audio.playChime(true);
    } else if (action === 'buy_weapon' && payload) {
      const w = this.weaponsData.find((x) => x.id === payload);
      if (!w) return;
      const slot = this.getWeaponSlot(w.id);
      if (!slot.owned && this.saveState.cash >= w.price) {
        this.saveState.cash -= w.price;
        slot.owned = true;
        slot.mag = w.magazineSize;
        slot.reserve = w.ammoPack;
        this.audio.playChime(true);
      } else if (slot.owned && this.saveState.cash >= w.ammoPrice) {
        this.saveState.cash -= w.ammoPrice;
        slot.reserve += w.ammoPack;
        this.audio.playChime(true);
      }
    } else {
      this.callbacks.onToast(lang === 'bn' ? 'পর্যাপ্ত টাকা নেই!' : 'Not enough Taka!');
    }
  }

  private loop = (now: number): void => {
    if (!this.running) return;
    requestAnimationFrame(this.loop);

    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);
    if (rawDt > 0) {
      this.fps = Math.round(this.fps * 0.9 + (1 / rawDt) * 0.1);
    }

    if (!this.paused) {
      this.stepSimulation(dt);
    } else if (this.currentRegion) {
      const t = now * 0.00018;
      const sp = this.currentRegion.spawn;
      this.renderer.camera.position.set(sp.x + Math.cos(t) * 28, 16, sp.z + Math.sin(t) * 28);
      this.renderer.camera.lookAt(sp.x, 3, sp.z);
    }

    this.renderer.render();
  };

  private stepSimulation(dt: number): void {
    const input = this.input.poll();
    if (input.pausePressed) {
      this.setPaused(true);
      this.callbacks.onTogglePause();
      return;
    }
    if (input.mapPressed) {
      this.setPaused(true);
      this.callbacks.onToggleMap();
      return;
    }
    if (input.switchCharPressed) {
      this.switchCharacter();
    }
    if (input.weaponSlotPressed !== null) {
      this.equipWeapon(input.weaponSlotPressed);
    }

    const focus = this.getFocusPosition();
    const inWater = this.streamer.isInWater(focus.x, focus.z);

    // Vehicle enter / exit
    if (input.vehicleTogglePressed) {
      if (this.activeVehicle) {
        const vp = this.activeVehicle.body.translation();
        const exitPos = new THREE.Vector3(vp.x - Math.cos(this.activeVehicle.heading) * 2.2, 0.6, vp.z + Math.sin(this.activeVehicle.heading) * 2.2);
        this.activeVehicle = null;
        this.player.setInVehicle(false, exitPos);
        this.audio.updateEngine(false, 0, 'car');
      } else {
        const nearVeh = this.vehicleMgr.findNearestVehicle(focus, 4.8);
        if (nearVeh) {
          this.activeVehicle = nearVeh;
          this.activeVehicle.isAI = false;
          this.player.setInVehicle(true);
        }
      }
    }

    let speedKmh = 0;
    if (this.activeVehicle) {
      this.player.yaw -= input.lookDeltaX;
      this.player.pitch = Math.max(-0.2, Math.min(0.9, this.player.pitch + input.lookDeltaY));
      const res = this.vehicleMgr.drivePlayerVehicle(
        this.activeVehicle,
        dt,
        input,
        this.player.getDef().stats.drivingSkill,
        inWater
      );
      speedKmh = res.speedKmh;
      this.audio.updateEngine(
        true,
        Math.min(1, Math.abs(this.activeVehicle.speed) / this.activeVehicle.def.maxSpeed),
        this.activeVehicle.def.category
      );
      if (input.hornPressed) {
        this.audio.playHorn(this.activeVehicle.def.category);
      }
    } else {
      this.player.update(dt, input, inWater);
      this.audio.updateEngine(false, 0, 'car');
    }

    // Weapons & Combat
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (input.fire && !this.activeVehicle && this.fireCooldown <= 0) {
      this.fireWeapon();
    }

    // Update tracer FX
    for (let i = this.tracerLines.length - 1; i >= 0; i--) {
      this.tracerLines[i].ttl -= dt;
      if (this.tracerLines[i].ttl <= 0) {
        this.renderer.scene.remove(this.tracerLines[i].line);
        this.tracerLines.splice(i, 1);
      }
    }

    // Step Physics, Vehicles, NPCs, World Streaming, Atmosphere
    this.physics.step(dt);
    const updatedFocus = this.getFocusPosition();
    this.vehicleMgr.updateAll(dt, updatedFocus, this.activeVehicle);
    this.streamer.update(updatedFocus.x, updatedFocus.z);
    this.renderer.updateAtmosphere(dt, updatedFocus);

    this.npcMgr.update(dt, updatedFocus, this.wantedLevel, (dmg) => {
      this.player.health -= dmg;
      if (this.player.health <= 0) {
        this.handlePlayerKnockedOut();
      }
    });

    // Wanted decay
    if (this.wantedLevel > 0) {
      this.wantedDecayTimer += dt;
      if (this.wantedDecayTimer > 22) {
        this.wantedLevel = Math.max(0, this.wantedLevel - 1);
        this.wantedDecayTimer = 0;
      }
    }

    // Nearby shop / mission interaction
    const nearbyShop = this.shopsData.find(
      (s) => s.region === this.currentRegion.id && Math.hypot(s.x - updatedFocus.x, s.z - updatedFocus.z) < 6.0
    );
    const nearbyMission = this.missionSys.findNearbyMission(updatedFocus.x, updatedFocus.z);
    const nearbyVeh = !this.activeVehicle ? this.vehicleMgr.findNearestVehicle(updatedFocus, 4.5) : null;

    if (input.interactPressed) {
      if (nearbyShop) {
        this.setPaused(true);
        this.callbacks.onOpenShop(nearbyShop);
      } else if (nearbyMission) {
        this.missionSys.startMission(nearbyMission);
        this.audio.playChime(true);
        const title = this.saveState.settings.language === 'bn' ? nearbyMission.titleBn : nearbyMission.title;
        this.callbacks.onToast(title);
      }
    }

    // Mission progression
    const mRes = this.missionSys.update(dt, updatedFocus.x, updatedFocus.z, this.saveState.settings.language);
    if (mRes && mRes.status === 'complete') {
      this.saveState.cash += mRes.reward;
      this.wantedLevel = Math.min(5, this.wantedLevel + mRes.wanted);
      this.audio.playChime(true);
      this.callbacks.onToast(`${t(this.saveState.settings.language, 'missionComplete')} +৳${mRes.reward}`);
    } else if (mRes && mRes.status === 'failed') {
      this.audio.playChime(false);
      this.callbacks.onToast(t(this.saveState.settings.language, 'missionFailed'));
    }

    // Third-person camera follow + speed FOV
    const speedRatio = this.activeVehicle ? Math.abs(this.activeVehicle.speed) / this.activeVehicle.def.maxSpeed : input.sprint ? 0.35 : 0;
    this.renderer.setSpeedFov(speedRatio, dt);

    const camDist = this.activeVehicle ? 8.4 : 5.2;
    const camHeight = this.activeVehicle ? 3.25 : 2.15;
    const cx = updatedFocus.x + Math.sin(this.player.yaw) * Math.cos(this.player.pitch) * camDist;
    const cy = Math.max(1.2, updatedFocus.y + camHeight + Math.sin(this.player.pitch) * camDist * 0.65);
    const cz = updatedFocus.z + Math.cos(this.player.yaw) * Math.cos(this.player.pitch) * camDist;
    this.renderer.camera.position.lerp(new THREE.Vector3(cx, cy, cz), Math.min(1, dt * 14));
    this.renderer.camera.lookAt(updatedFocus.x, updatedFocus.y + 1.4, updatedFocus.z);

    // Emit HUD update at ~15 Hz
    this.hudTimer += dt;
    if (this.hudTimer >= 0.066) {
      this.hudTimer = 0;
      const lang = this.saveState.settings.language;
      const wDef = this.weaponsData[this.activeWeaponIdx];
      const wSlot = this.getWeaponSlot(wDef.id);
      const charDef = this.getActiveCharacterDef();

      let nearbyPrompt: string | null = null;
      if (nearbyShop) nearbyPrompt = `${t(lang, 'openShop')} (${lang === 'bn' ? nearbyShop.nameBn : nearbyShop.name})`;
      else if (nearbyMission) nearbyPrompt = `${t(lang, 'startMission')}: ${lang === 'bn' ? nearbyMission.titleBn : nearbyMission.title}`;
      else if (nearbyVeh) nearbyPrompt = `${t(lang, 'enterVehicle')} (${lang === 'bn' ? nearbyVeh.def.nameBn : nearbyVeh.def.name})`;

      this.callbacks.onHudUpdate({
        health: Math.max(0, Math.round(this.player.health)),
        maxHealth: charDef.stats.maxHealth,
        stamina: Math.round(this.player.stamina),
        maxStamina: charDef.stats.maxStamina,
        cash: this.saveState.cash,
        bankBalance: this.saveState.bankBalance,
        wantedLevel: this.wantedLevel,
        regionName: lang === 'bn' ? this.currentRegion.nameBn : this.currentRegion.name,
        characterName: this.saveState.settings.characterNames[charDef.id] || charDef.defaultName,
        characterId: charDef.id,
        weaponId: wDef.id,
        weaponName: lang === 'bn' ? wDef.nameBn : wDef.name,
        mag: wSlot.mag,
        reserve: wSlot.reserve,
        inVehicle: Boolean(this.activeVehicle),
        vehicleName: this.activeVehicle ? (lang === 'bn' ? this.activeVehicle.def.nameBn : this.activeVehicle.def.name) : '',
        speedKmh,
        fuelPct: this.activeVehicle ? Math.round((this.activeVehicle.fuel / this.activeVehicle.def.fuelCapacity) * 100) : 100,
        vehicleHealthPct: this.activeVehicle ? Math.round((this.activeVehicle.health / this.activeVehicle.def.maxHealth) * 100) : 100,
        timeOfDay: this.renderer.getTimeOfDay(),
        weather: this.saveState.weather,
        fps: this.fps,
        rendererBackend: this.renderer.backendName,
        activeMission: this.missionSys.active
          ? {
              title: lang === 'bn' ? this.missionSys.active.def.titleBn : this.missionSys.active.def.title,
              objective: lang === 'bn' ? this.missionSys.active.def.descriptionBn : this.missionSys.active.def.description,
              timeLeft: Math.max(0, Math.ceil(this.missionSys.active.timeLeft)),
              checkpointIndex: this.missionSys.active.checkpointIdx + 1,
              totalCheckpoints: this.missionSys.active.def.checkpoints.length
            }
          : null,
        nearbyPrompt
      });
    }
  }

  private fireWeapon(): void {
    const w = this.weaponsData[this.activeWeaponIdx];
    const slot = this.getWeaponSlot(w.id);

    if (w.type === 'firearm') {
      if (slot.mag <= 0) {
        if (slot.reserve > 0) {
          const reloadAmt = Math.min(w.magazineSize, slot.reserve);
          slot.mag = reloadAmt;
          slot.reserve -= reloadAmt;
          this.fireCooldown = w.reloadTime;
        }
        return;
      }
      slot.mag--;
    }

    this.fireCooldown = 1 / w.fireRate;
    this.audio.playShot(w.id);

    const origin = this.player.getPosition().add(new THREE.Vector3(0, 1.35, 0));
    const dir = new THREE.Vector3(-Math.sin(this.player.yaw), -Math.sin(this.player.pitch) * 0.4, -Math.cos(this.player.yaw)).normalize();

    for (let p = 0; p < w.pellets; p++) {
      const spreadDir = dir.clone();
      spreadDir.x += (Math.random() - 0.5) * w.spread;
      spreadDir.z += (Math.random() - 0.5) * w.spread;
      spreadDir.normalize();

      const end = origin.clone().addScaledVector(spreadDir, w.range);

      // Check NPC hit
      for (const npc of this.npcMgr.npcs) {
        if (!npc.alive) continue;
        const toNpc = new THREE.Vector3(npc.x - origin.x, 1.0 - origin.y, npc.z - origin.z);
        const proj = toNpc.dot(spreadDir);
        if (proj > 0 && proj < w.range) {
          const closest = origin.clone().addScaledVector(spreadDir, proj);
          const distToRay = Math.hypot(npc.x - closest.x, npc.z - closest.z);
          if (distToRay < 0.85) {
            const killed = this.npcMgr.damageNpc(npc, w.damage);
            if (killed) {
              this.saveState.cash += npc.role === 'gang' ? 350 : 100;
              if (npc.role === 'civilian' || npc.role === 'police') {
                this.wantedLevel = Math.min(5, this.wantedLevel + 1);
                this.wantedDecayTimer = 0;
              }
            }
            break;
          }
        }
      }

      if (w.type === 'firearm') {
        const geo = new THREE.BufferGeometry().setFromPoints([origin, end]);
        const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#fde047' }));
        this.renderer.scene.add(line);
        this.tracerLines.push({ line, ttl: 0.06 });
      }
    }
  }

  private handlePlayerKnockedOut(): void {
    const lang = this.saveState.settings.language;
    this.saveState.cash = Math.max(0, this.saveState.cash - 400);
    this.wantedLevel = 0;
    this.activeVehicle = null;
    this.player.setInVehicle(false);
    this.player.health = this.player.getDef().stats.maxHealth;
    this.player.teleport(this.currentRegion.spawn.x, this.currentRegion.spawn.y + 0.5, this.currentRegion.spawn.z);
    this.callbacks.onToast(t(lang, 'wasted'));
  }

  dispose(): void {
    this.running = false;
    this.renderer.dispose();
    this.input.dispose();
  }
}
