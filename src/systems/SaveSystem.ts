import { GameSettings, SaveState } from '../types/game';

const SAVE_KEY = 'rajpoth_save_v1';

export function getDefaultSettings(): GameSettings {
  return {
    language: 'en',
    quality: 'high',
    sensitivity: 1.0,
    masterVolume: 0.7,
    sfxVolume: 0.8,
    musicVolume: 0.6,
    invertY: false,
    characterNames: {
      inan: 'Inan',
      jonathan: 'Jonathan',
      rafi: 'Rafi'
    }
  };
}

export function createInitialSave(): SaveState {
  return {
    version: 1,
    regionId: 'khulna',
    activeCharacterId: 'inan',
    playerPos: { x: 0, y: 1.2, z: 0 },
    cash: 4500,
    bankBalance: 2000,
    health: 110,
    outfitIndex: 0,
    weapons: {
      unarmed: { owned: true, mag: 0, reserve: 0 },
      pistol: { owned: true, mag: 12, reserve: 36 },
      shotgun: { owned: false, mag: 6, reserve: 12 },
      rifle: { owned: false, mag: 30, reserve: 60 }
    },
    completedMissions: [],
    timeOfDay: 10.5,
    weather: 'clear',
    settings: getDefaultSettings()
  };
}

export function loadSave(): SaveState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SaveState;
    if (!parsed || parsed.version !== 1) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeSave(state: SaveState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}
