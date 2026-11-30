import { DEFAULT_SETTINGS, SAVE_KEY, SAVE_VERSION, START_POTIONS } from '../constants';
import type { Attributes, ItemDef, SaveData, Settings } from '../types';

export function defaultAttributes(): Attributes {
  return { strength: 5, dexterity: 5, vitality: 5, endurance: 5 };
}

export function createNewSave(): SaveData {
  return {
    version: SAVE_VERSION,
    attributes: defaultAttributes(),
    unspentPoints: 0,
    level: 1,
    xp: 0,
    xpToLevel: 100,
    gold: 50,
    scraps: 10,
    inventory: [],
    equipped: { weapon: null, helmet: null, body: null, boots: null },
    potions: START_POTIONS,
    maxDifficulty: 1,
    bossKills: 0,
    bestTimeMs: 0,
    settings: { ...DEFAULT_SETTINGS },
    totalRuns: 0,
    deaths: 0,
  };
}

function migrate(data: SaveData): SaveData {
  if (data.version < 2) {
    // Deep upgrade: everyone on v1 gets a fresh flask pack
    data.potions = START_POTIONS;
    data.version = 2;
  }
  if (typeof data.potions !== 'number' || Number.isNaN(data.potions)) {
    data.potions = START_POTIONS;
  }
  data.potions = Math.max(0, Math.floor(data.potions));
  data.version = SAVE_VERSION;
  return data;
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createNewSave();
    const parsed = JSON.parse(raw) as SaveData;
    if (!parsed || typeof parsed.version !== 'number') return createNewSave();
    // Accept v1 → migrate; reject unknown future formats by soft-resetting missing fields
    let data = parsed;
    data.settings = { ...DEFAULT_SETTINGS, ...data.settings };
    data.attributes = { ...defaultAttributes(), ...data.attributes };
    data.inventory = Array.isArray(data.inventory) ? data.inventory : [];
    data.equipped = { weapon: null, helmet: null, body: null, boots: null, ...data.equipped };
    data = migrate(data);
    persistSave(data);
    return data;
  } catch {
    return createNewSave();
  }
}

export function persistSave(data: SaveData) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    /* quota */
  }
}

export function resetSave(): SaveData {
  const data = createNewSave();
  persistSave(data);
  return data;
}

export function updateSettings(data: SaveData, patch: Partial<Settings>) {
  data.settings = { ...data.settings, ...patch };
  persistSave(data);
}

export function findItem(data: SaveData, id: string | null | undefined): ItemDef | null {
  if (!id) return null;
  return data.inventory.find((i) => i.id === id) ?? null;
}
