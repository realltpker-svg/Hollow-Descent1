import type { Attributes, CombatStats, EquipSlot, ItemDef, SaveData } from '../types';
import { findItem } from '../save/SaveSystem';
import { itemCombatBonus } from './ItemGen';

export function computeStats(save: SaveData): CombatStats & Attributes {
  const attr: Attributes = { ...save.attributes };
  const bonus: Record<string, number> = {};

  for (const slot of Object.keys(save.equipped) as EquipSlot[]) {
    const item = findItem(save, save.equipped[slot]);
    const b = itemCombatBonus(item);
    for (const [k, v] of Object.entries(b)) {
      bonus[k] = (bonus[k] ?? 0) + (v as number);
    }
  }

  attr.strength += bonus.strength ?? 0;
  attr.dexterity += bonus.dexterity ?? 0;
  attr.vitality += bonus.vitality ?? 0;
  attr.endurance += bonus.endurance ?? 0;

  const damage = 8 + attr.strength * 2.2 + (bonus.damage ?? 0);
  const armor = 2 + attr.vitality * 0.4 + (bonus.armor ?? 0);
  const critChance = Math.min(0.65, 0.05 + attr.dexterity * 0.008 + (bonus.critChance ?? 0));
  const critDamage = 1.5 + attr.dexterity * 0.015 + (bonus.critDamage ?? 0);
  const attackSpeed = 1 + attr.dexterity * 0.012 + (bonus.attackSpeed ?? 0);
  const lifeSteal = Math.min(0.25, bonus.lifeSteal ?? 0);
  const maxHp = Math.round(100 + attr.vitality * 18 + (bonus.maxHp ?? 0));
  const maxStamina = Math.round(80 + attr.endurance * 10 + (bonus.maxStamina ?? 0));
  const staminaRegen = 18 + attr.endurance * 1.4 + (bonus.staminaRegen ?? 0);
  const moveSpeed = 115 + attr.endurance * 1.5 + (bonus.moveSpeed ?? 0);

  return {
    ...attr,
    damage,
    armor,
    critChance,
    critDamage,
    attackSpeed,
    lifeSteal,
    maxHp,
    maxStamina,
    staminaRegen,
    moveSpeed,
  };
}

export function xpForKill(enemyPower: number, difficulty: number) {
  return Math.round(12 + enemyPower * 4 + difficulty * 6);
}

export function grantXp(save: SaveData, amount: number): { leveled: boolean; levels: number } {
  save.xp += amount;
  let levels = 0;
  while (save.xp >= save.xpToLevel) {
    save.xp -= save.xpToLevel;
    save.level += 1;
    save.unspentPoints += 3;
    save.xpToLevel = Math.round(100 * Math.pow(1.25, save.level - 1));
    levels += 1;
  }
  return { leveled: levels > 0, levels };
}

export function compareItems(a: ItemDef | null, b: ItemDef | null): string[] {
  if (!b) return [];
  const lines: string[] = [];
  const ba = itemCombatBonus(a);
  const bb = itemCombatBonus(b);
  const keys = new Set([...Object.keys(ba), ...Object.keys(bb)]);
  for (const k of keys) {
    const dv = (bb[k as keyof typeof bb] ?? 0) - (ba[k as keyof typeof ba] ?? 0);
    if (Math.abs(dv) < 0.001) continue;
    const pct = ['critChance', 'critDamage', 'attackSpeed', 'lifeSteal'].includes(k);
    const label = k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
    const sign = dv > 0 ? '+' : '';
    lines.push(`${sign}${pct ? `${Math.round(dv * 100)}%` : Math.round(dv * 10) / 10} ${label}`);
  }
  return lines;
}
