import { DEFAULT_SETTINGS, SAVE_KEY, SAVE_VERSION } from '../constants';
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
    maxDifficulty: 1,
    bossKills: 0,
    bestTimeMs: 0,
    settings: { ...DEFAULT_SETTINGS },
    totalRuns: 0,
    deaths: 0,
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createNewSave();
    const data = JSON.parse(raw) as SaveData;
    if (!data || data.version !== SAVE_VERSION) return createNewSave();
    data.settings = { ...DEFAULT_SETTINGS, ...data.settings };
    data.attributes = { ...defaultAttributes(), ...data.attributes };
    data.inventory = Array.isArray(data.inventory) ? data.inventory : [];
    data.equipped = { weapon: null, helmet: null, body: null, boots: null, ...data.equipped };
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
