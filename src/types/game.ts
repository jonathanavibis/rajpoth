export type Language = 'en' | 'bn';
export type GraphicsQuality = 'low' | 'medium' | 'high';
export type WeatherMode = 'clear' | 'monsoon' | 'foggy';

export interface Vec2 {
  x: number;
  z: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface LandmarkDef {
  id: string;
  name: string;
  nameBn: string;
  x: number;
  z: number;
  type: 'monument' | 'ghat' | 'industrial' | 'market' | 'tower' | 'park';
}

export interface RegionDef {
  id: string;
  name: string;
  nameBn: string;
  subtitle: string;
  subtitleBn: string;
  lat: number;
  lon: number;
  radius: number;
  compression: number;
  spawn: Vec3;
  boatSpawn: Vec3;
  riverName: string;
  highwayLinks: string[];
  landmarks: LandmarkDef[];
  themeColor: string;
  humidity: number;
}

export interface OsmRoad {
  id: string;
  name: string;
  kind: 'primary' | 'secondary' | 'street' | 'goli';
  width: number;
  points: [number, number][];
}

export interface OsmBuilding {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rot: number;
  style: 'commercial' | 'apartment' | 'shop' | 'industrial' | 'residential' | 'village';
}

export interface OsmRiver {
  id: string;
  name: string;
  width: number;
  points: [number, number][];
}

export interface StreetProp {
  id: string;
  kind: 'tea_stall' | 'signboard' | 'rickshaw_stand' | 'market_stall';
  x: number;
  z: number;
  labelBn: string;
}

export interface RegionChunk {
  cx: number;
  cz: number;
  roads: OsmRoad[];
  buildings: OsmBuilding[];
  rivers: OsmRiver[];
  props: StreetProp[];
}

export interface RegionMapData {
  regionId: string;
  name: string;
  nameBn: string;
  chunkSize: number;
  source: string;
  attribution: string;
  stats: {
    roads: number;
    buildings: number;
    rivers: number;
    props: number;
    chunks: number;
  };
  chunks: Record<string, RegionChunk>;
}

export interface CharacterStats {
  maxHealth: number;
  maxStamina: number;
  moveSpeed: number;
  sprintSpeed: number;
  swimSpeed: number;
  drivingSkill: number;
  weaponAccuracy: number;
}

export interface CharacterDef {
  id: 'inan' | 'jonathan' | 'rafi';
  defaultName: string;
  nameBn: string;
  role: string;
  roleBn: string;
  story: string;
  storyBn: string;
  shirtColor: string;
  pantsColor: string;
  skinColor: string;
  hairColor: string;
  stats: CharacterStats;
  startingCash: number;
}

export interface VehicleDef {
  id: string;
  name: string;
  nameBn: string;
  category: string;
  maxSpeed: number;
  reverseSpeed: number;
  acceleration: number;
  braking: number;
  turnRate: number;
  mass: number;
  maxHealth: number;
  fuelCapacity: number;
  fuelBurnRate: number;
  seats: number;
  dimensions: { w: number; h: number; l: number };
  colors: string[];
  accentColor: string;
  isWatercraft: boolean;
}

export interface WeaponDef {
  id: 'unarmed' | 'pistol' | 'shotgun' | 'rifle';
  name: string;
  nameBn: string;
  type: 'melee' | 'firearm';
  damage: number;
  fireRate: number;
  range: number;
  spread: number;
  magazineSize: number;
  reloadTime: number;
  pellets: number;
  price: number;
  ammoPrice: number;
  ammoPack: number;
  color: string;
}

export interface ShopDef {
  id: string;
  region: string;
  type: 'weapon' | 'food' | 'garage' | 'clothing' | 'bank';
  name: string;
  nameBn: string;
  x: number;
  z: number;
}

export interface MissionDef {
  id: string;
  region: string;
  category: 'delivery' | 'driving' | 'racing' | 'rescue' | 'gang';
  title: string;
  titleBn: string;
  description: string;
  descriptionBn: string;
  start: Vec2;
  checkpoints: Vec2[];
  enemies?: Vec2[];
  timeLimit: number;
  reward: number;
  wantedOnComplete: number;
  vehicleHint?: string;
}

export interface WeaponInventorySlot {
  owned: boolean;
  mag: number;
  reserve: number;
}

export interface GameSettings {
  language: Language;
  quality: GraphicsQuality;
  sensitivity: number;
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  invertY: boolean;
  characterNames: Record<'inan' | 'jonathan' | 'rafi', string>;
}

export interface SaveState {
  version: number;
  regionId: string;
  activeCharacterId: 'inan' | 'jonathan' | 'rafi';
  playerPos: Vec3;
  cash: number;
  bankBalance: number;
  health: number;
  outfitIndex: number;
  weapons: Record<string, WeaponInventorySlot>;
  completedMissions: string[];
  timeOfDay: number;
  weather: WeatherMode;
  settings: GameSettings;
}

export interface HudSnapshot {
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  cash: number;
  bankBalance: number;
  wantedLevel: number;
  regionName: string;
  characterName: string;
  characterId: 'inan' | 'jonathan' | 'rafi';
  weaponId: string;
  weaponName: string;
  mag: number;
  reserve: number;
  inVehicle: boolean;
  vehicleName: string;
  speedKmh: number;
  fuelPct: number;
  vehicleHealthPct: number;
  timeOfDay: number;
  weather: WeatherMode;
  fps: number;
  rendererBackend: string;
  activeMission: {
    title: string;
    objective: string;
    timeLeft: number;
    checkpointIndex: number;
    totalCheckpoints: number;
  } | null;
  nearbyPrompt: string | null;
}
