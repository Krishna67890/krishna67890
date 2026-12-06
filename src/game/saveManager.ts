import {
  DEFAULT_EDITABLE_CONFIG,
  DEFAULT_SETTINGS,
  calculateLevelFromXp,
} from '../data/krishnaData';
import { getInstitutionAnchor } from './nashikCityCoords';
import { GameProgressState, GameSettings, SaveSlotSummary, WorldId } from '../types/game';

const SLOT_KEY_PREFIX = 'krishna_journey_v4_slot_';
const ACTIVE_SLOT_KEY = 'krishna_journey_v4_active_slot';
const SETTINGS_KEY = 'krishna_journey_v4_settings';

export function createInitialProgress(slotId = 1): GameProgressState {
  const anchor1 = getInstitutionAnchor(1, DEFAULT_EDITABLE_CONFIG.spectrumBranchId);
  return {
    slotId,
    savedAt: new Date().toISOString(),
    currentWorld: 1,
    unlockedWorlds: [1],
    discoveredWorlds: [1],
    activeGpsTargetId: 1,
    playerPosition: [...anchor1.spawnOnFoot],
    playerYaw: Math.PI,
    carPosition: [...anchor1.parkingSpot],
    carYaw: -Math.PI / 2,
    carFuel: 100,
    isDriving: false,
    activeVehicleCategory: 'personal_sedan',
    personalCarColor: '#1d4ed8',
    health: 100,
    maxHealth: 100,
    stamina: 100,
    credits: 1500,
    wantedLevel: 0,
    visitedFriendHouses: [],
    xp: 0,
    level: 1,
    skillPoints: 2,
    unlockedSkills: [],
    completedMissions: [],
    missionProgress: {},
    collectedMemories: [],
    inspectedProjects: [],
    unlockedAchievements: [],
    defeatedBosses: [],
    builtBlockCoords: [],
    customization: {
      outfitStyle: 'school',
      shirtColor: '#f8fafc',
      pantsColor: '#1e293b',
      accentColor: '#f59e0b',
      hairStyle: 'classic',
      glasses: false,
      customPhotoDataUrl: null,
    },
    editableConfig: { ...DEFAULT_EDITABLE_CONFIG },
    stats: {
      memoriesCollected: 0,
      terminalsInspected: 0,
      puzzlesSolved: 0,
      bossesDefeated: 0,
      blocksBuilt: 0,
      arcadeGamesPlayed: 0,
      distanceWalked: 0,
      distanceDriven: 0,
      playTimeSeconds: 0,
    },
  };
}

export function saveGameToSlot(progress: GameProgressState): GameProgressState {
  const normalized: GameProgressState = {
    ...progress,
    level: calculateLevelFromXp(progress.xp),
    savedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(`${SLOT_KEY_PREFIX}${normalized.slotId}`, JSON.stringify(normalized));
    localStorage.setItem(ACTIVE_SLOT_KEY, String(normalized.slotId));
  } catch (err) {
    console.warn('Could not persist save slot to localStorage:', err);
  }
  return normalized;
}

export function loadGameFromSlot(slotId: number): GameProgressState | null {
  try {
    const raw = localStorage.getItem(`${SLOT_KEY_PREFIX}${slotId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GameProgressState>;
    const base = createInitialProgress(slotId);
    const validWorld =
      parsed.currentWorld && parsed.currentWorld >= 1 && parsed.currentWorld <= 6
        ? parsed.currentWorld
        : 1;
    const validGps =
      parsed.activeGpsTargetId && parsed.activeGpsTargetId >= 1 && parsed.activeGpsTargetId <= 6
        ? parsed.activeGpsTargetId
        : validWorld;
    return {
      ...base,
      ...parsed,
      currentWorld: validWorld as WorldId,
      activeGpsTargetId: validGps as WorldId,
      unlockedWorlds: (parsed.unlockedWorlds ?? [1]).filter((w) => w >= 1 && w <= 6) as WorldId[],
      discoveredWorlds: (parsed.discoveredWorlds ?? [1]).filter((w) => w >= 1 && w <= 6) as WorldId[],
      carPosition:
        Array.isArray(parsed.carPosition) && parsed.carPosition.length === 3
          ? parsed.carPosition
          : base.carPosition,
      carYaw: typeof parsed.carYaw === 'number' ? parsed.carYaw : base.carYaw,
      carFuel: typeof parsed.carFuel === 'number' ? parsed.carFuel : 100,
      isDriving: Boolean(parsed.isDriving),
      activeVehicleCategory: parsed.activeVehicleCategory ?? 'personal_sedan',
      personalCarColor:
        typeof parsed.personalCarColor === 'string' && parsed.personalCarColor.startsWith('#')
          ? parsed.personalCarColor
          : '#1d4ed8',
      health: typeof parsed.health === 'number' ? parsed.health : 100,
      maxHealth: typeof parsed.maxHealth === 'number' ? parsed.maxHealth : 100,
      stamina: typeof parsed.stamina === 'number' ? parsed.stamina : 100,
      credits: typeof parsed.credits === 'number' ? parsed.credits : 1500,
      wantedLevel:
        parsed.wantedLevel === 1 || parsed.wantedLevel === 2 || parsed.wantedLevel === 3
          ? parsed.wantedLevel
          : 0,
      visitedFriendHouses: Array.isArray(parsed.visitedFriendHouses)
        ? parsed.visitedFriendHouses
        : [],
      customization: { ...base.customization, ...(parsed.customization ?? {}) },
      editableConfig: { ...base.editableConfig, ...(parsed.editableConfig ?? {}) },
      stats: { ...base.stats, ...(parsed.stats ?? {}) },
      level: calculateLevelFromXp(parsed.xp ?? 0),
    };
  } catch {
    return null;
  }
}

export function getActiveSlotId(): number {
  try {
    const raw = localStorage.getItem(ACTIVE_SLOT_KEY);
    const id = raw ? Number(raw) : 1;
    return id >= 1 && id <= 3 ? id : 1;
  } catch {
    return 1;
  }
}

export function getLatestSave(): GameProgressState | null {
  const active = loadGameFromSlot(getActiveSlotId());
  if (active) return active;
  for (const id of [1, 2, 3]) {
    const found = loadGameFromSlot(id);
    if (found) return found;
  }
  return null;
}

export function listSaveSlotSummaries(): Array<SaveSlotSummary | null> {
  return [1, 2, 3].map((slotId) => {
    const data = loadGameFromSlot(slotId);
    if (!data) return null;
    return {
      slotId,
      savedAt: data.savedAt,
      currentWorld: data.currentWorld,
      level: data.level,
      xp: data.xp,
      completedMissionsCount: data.completedMissions.length,
    };
  });
}

export function deleteSaveSlot(slotId: number): void {
  try {
    localStorage.removeItem(`${SLOT_KEY_PREFIX}${slotId}`);
  } catch {
    // ignore
  }
}

export function resetAllProgress(): void {
  try {
    for (const id of [1, 2, 3]) {
      localStorage.removeItem(`${SLOT_KEY_PREFIX}${id}`);
    }
    localStorage.removeItem(ACTIVE_SLOT_KEY);
  } catch {
    // ignore
  }
}

function isTouchCapableDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    'ontouchstart' in window ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
      window.matchMedia?.('(pointer: coarse)')?.matches
  );
}

export function loadSettings(): GameSettings {
  const touchDefault = DEFAULT_SETTINGS.showTouchControls || isTouchCapableDevice();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS, showTouchControls: touchDefault };
    return { ...DEFAULT_SETTINGS, showTouchControls: touchDefault, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS, showTouchControls: touchDefault };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function ensureWorldUnlocked(progress: GameProgressState, worldId: WorldId): GameProgressState {
  const nextUnlocked = progress.unlockedWorlds.includes(worldId)
    ? progress.unlockedWorlds
    : ([...progress.unlockedWorlds, worldId].sort((a, b) => a - b) as WorldId[]);
  return {
    ...progress,
    unlockedWorlds: nextUnlocked,
  };
}
