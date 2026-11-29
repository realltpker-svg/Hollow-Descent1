import { WEAPONS } from '../constants';
import { chance, pick, rand, randInt, uid } from '../engine/math';
import type { CombatStats, EquipSlot, ItemAffix, ItemDef, Rarity, WeaponType } from '../types';

const WEAPON_NAMES: Record<WeaponType, string[]> = {
  sword: ['Ashen Blade', 'Crypt Saber', 'Hollow Edge', 'Grave Brand', 'Night Cleaver'],
  greatsword: ['Tomb Maul', 'Ruin Greatblade', 'Bone Reaver', 'Catacomb Edge', 'Wardenfall'],
  daggers: ['Shadow Needles', 'Widow Fangs', 'Whisper Blades', 'Ash Knives', 'Vein Cutters'],
};

const HELM_NAMES = ['Iron Visage', 'Hollow Helm', 'Bone Crest', 'Ash Circlet', 'Warden Mask'];
const BODY_NAMES = ['Riven Mail', 'Crypt Plate', 'Ashen Vestment', 'Hollow Carapace', 'Bone Harness'];
const BOOT_NAMES = ['Treader Boots', 'Ash Greaves', 'Silent Steps', 'Ruin Striders', 'Crypt Sabatons'];

const AFFIX_POOL: { key: ItemAffix['key']; label: string; min: number; max: number; weight: number }[] = [
  { key: 'damage', label: 'Damage', min: 2, max: 12, weight: 1.2 },
  { key: 'armor', label: 'Armor', min: 1, max: 10, weight: 1 },
  { key: 'critChance', label: 'Crit Chance', min: 0.02, max: 0.1, weight: 0.9 },
  { key: 'critDamage', label: 'Crit Damage', min: 0.08, max: 0.35, weight: 0.8 },
  { key: 'attackSpeed', label: 'Attack Speed', min: 0.03, max: 0.15, weight: 0.85 },
  { key: 'lifeSteal', label: 'Life Steal', min: 0.02, max: 0.08, weight: 0.7 },
  { key: 'maxHp', label: 'Max HP', min: 8, max: 40, weight: 1 },
  { key: 'maxStamina', label: 'Max Stamina', min: 5, max: 25, weight: 0.9 },
  { key: 'staminaRegen', label: 'Stamina Regen', min: 0.5, max: 3, weight: 0.7 },
  { key: 'moveSpeed', label: 'Move Speed', min: 4, max: 18, weight: 0.6 },
  { key: 'strength', label: 'Strength', min: 1, max: 4, weight: 0.8 },
  { key: 'dexterity', label: 'Dexterity', min: 1, max: 4, weight: 0.8 },
  { key: 'vitality', label: 'Vitality', min: 1, max: 4, weight: 0.7 },
  { key: 'endurance', label: 'Endurance', min: 1, max: 4, weight: 0.7 },
];

const LEGENDARY_BONUSES: { name: string; affixes: ItemAffix[] }[] = [
  {
    name: 'Crown of the Hollow',
    affixes: [
      { key: 'critChance', value: 0.12, label: 'Crit Chance' },
      { key: 'critDamage', value: 0.4, label: 'Crit Damage' },
      { key: 'dexterity', value: 3, label: 'Dexterity' },
    ],
  },
  {
    name: 'Plate of Undying',
    affixes: [
      { key: 'armor', value: 18, label: 'Armor' },
      { key: 'maxHp', value: 55, label: 'Max HP' },
      { key: 'lifeSteal', value: 0.06, label: 'Life Steal' },
    ],
  },
  {
    name: 'Stride of Embers',
    affixes: [
      { key: 'moveSpeed', value: 22, label: 'Move Speed' },
      { key: 'staminaRegen', value: 3.5, label: 'Stamina Regen' },
      { key: 'endurance', value: 3, label: 'Endurance' },
    ],
  },
  {
    name: 'Kingbreaker',
    affixes: [
      { key: 'damage', value: 22, label: 'Damage' },
      { key: 'strength', value: 4, label: 'Strength' },
      { key: 'critDamage', value: 0.25, label: 'Crit Damage' },
    ],
  },
  {
    name: 'Whisperdeath',
    affixes: [
      { key: 'attackSpeed', value: 0.2, label: 'Attack Speed' },
      { key: 'critChance', value: 0.15, label: 'Crit Chance' },
      { key: 'dexterity', value: 4, label: 'Dexterity' },
    ],
  },
];

export function rollRarity(diff: number, boss = false): Rarity {
  const leg = boss ? 0.28 + diff * 0.04 : 0.04 + diff * 0.015;
  const rare = boss ? 0.55 : 0.22 + diff * 0.03;
  const r = Math.random();
  if (r < leg) return 'legendary';
  if (r < leg + rare) return 'rare';
  return 'common';
}

function scaleAffix(base: number, rarity: Rarity, level: number, isPct: boolean) {
  const rMul = rarity === 'legendary' ? 1.55 : rarity === 'rare' ? 1.25 : 1;
  const lMul = 1 + (level - 1) * 0.08;
  const v = base * rMul * lMul;
  return isPct ? Math.round(v * 1000) / 1000 : Math.round(v);
}

function rollAffixes(rarity: Rarity, level: number, slot: EquipSlot): ItemAffix[] {
  const count = rarity === 'legendary' ? randInt(3, 4) : rarity === 'rare' ? randInt(2, 3) : randInt(1, 2);
  const pool = [...AFFIX_POOL];
  // Bias slot-appropriate affixes
  if (slot === 'weapon') {
    for (const a of pool) if (a.key === 'damage' || a.key === 'critChance' || a.key === 'attackSpeed') a.weight *= 1.6;
  }
  if (slot === 'helmet' || slot === 'body') {
    for (const a of pool) if (a.key === 'armor' || a.key === 'maxHp') a.weight *= 1.5;
  }
  if (slot === 'boots') {
    for (const a of pool) if (a.key === 'moveSpeed' || a.key === 'staminaRegen') a.weight *= 1.6;
  }
  const out: ItemAffix[] = [];
  for (let i = 0; i < count && pool.length; i++) {
    const total = pool.reduce((s, a) => s + a.weight, 0);
    let r = Math.random() * total;
    let idx = 0;
    for (let j = 0; j < pool.length; j++) {
      r -= pool[j]!.weight;
      if (r <= 0) { idx = j; break; }
    }
    const [picked] = pool.splice(idx, 1);
    if (!picked) break;
    const isPct = ['critChance', 'critDamage', 'attackSpeed', 'lifeSteal'].includes(picked.key);
    const raw = rand(picked.min, picked.max);
    out.push({
      key: picked.key,
      label: picked.label,
      value: scaleAffix(raw, rarity, level, isPct),
    });
  }
  return out;
}

export function generateItem(opts: {
  slot?: EquipSlot;
  weaponType?: WeaponType;
  level: number;
  rarity?: Rarity;
  difficulty?: number;
  boss?: boolean;
  forceLegendaryName?: string;
}): ItemDef {
  const difficulty = opts.difficulty ?? 1;
  const rarity = opts.rarity ?? rollRarity(difficulty, opts.boss);
  const slot = opts.slot ?? (chance(0.4) ? 'weapon' : pick(['helmet', 'body', 'boots'] as EquipSlot[]));
  let weaponType = opts.weaponType;
  if (slot === 'weapon' && !weaponType) weaponType = pick(['sword', 'greatsword', 'daggers']);

  let name: string;
  let affixes: ItemAffix[];

  if (rarity === 'legendary' && (opts.boss || chance(0.7))) {
    const leg = opts.forceLegendaryName
      ? LEGENDARY_BONUSES.find((l) => l.name === opts.forceLegendaryName) ?? pick(LEGENDARY_BONUSES)
      : pick(LEGENDARY_BONUSES);
    name = leg.name;
    affixes = leg.affixes.map((a) => ({ ...a }));
    // Ensure weapon legendaries have damage if weapon
    if (slot === 'weapon' && !affixes.some((a) => a.key === 'damage')) {
      affixes.unshift({ key: 'damage', value: 14 + difficulty * 3, label: 'Damage' });
    }
  } else {
    if (slot === 'weapon') name = pick(WEAPON_NAMES[weaponType!]);
    else if (slot === 'helmet') name = pick(HELM_NAMES);
    else if (slot === 'body') name = pick(BODY_NAMES);
    else name = pick(BOOT_NAMES);
    if (rarity === 'rare') name = `Rare ${name}`;
    affixes = rollAffixes(rarity, opts.level, slot);
  }

  const basePower = Math.round(
    (8 + opts.level * 3 + difficulty * 2) *
      (rarity === 'legendary' ? 1.6 : rarity === 'rare' ? 1.25 : 1) *
      (slot === 'weapon' ? 1.2 : 1),
  );

  const sell = Math.round(basePower * (rarity === 'legendary' ? 8 : rarity === 'rare' ? 4 : 1.5));
  const salvage = Math.round(basePower * (rarity === 'legendary' ? 3 : rarity === 'rare' ? 1.5 : 0.6));

  return {
    id: uid(),
    name,
    slot,
    rarity,
    weaponType: slot === 'weapon' ? weaponType : undefined,
    level: opts.level,
    basePower,
    affixes,
    sellValue: sell,
    salvageValue: Math.max(1, salvage),
    upgradeLevel: 0,
  };
}

export function starterWeapon(): ItemDef {
  return {
    id: uid(),
    name: WEAPONS.sword!.name,
    slot: 'weapon',
    rarity: 'common',
    weaponType: 'sword',
    level: 1,
    basePower: 10,
    affixes: [{ key: 'damage', value: 4, label: 'Damage' }],
    sellValue: 15,
    salvageValue: 3,
    upgradeLevel: 0,
  };
}

export function formatAffix(a: ItemAffix): string {
  const pct = ['critChance', 'critDamage', 'attackSpeed', 'lifeSteal'].includes(a.key);
  if (pct) return `+${Math.round(a.value * 100)}% ${a.label}`;
  return `+${a.value} ${a.label}`;
}

export function itemCombatBonus(item: ItemDef | null): Partial<CombatStats> & Partial<Record<'strength' | 'dexterity' | 'vitality' | 'endurance', number>> {
  const out: Record<string, number> = {};
  if (!item) return out;
  const upMul = 1 + item.upgradeLevel * 0.12;
  for (const a of item.affixes) {
    out[a.key] = (out[a.key] ?? 0) + a.value * upMul;
  }
  // Base power contributes mild damage/armor by slot
  if (item.slot === 'weapon') out.damage = (out.damage ?? 0) + item.basePower * 0.35 * upMul;
  else out.armor = (out.armor ?? 0) + item.basePower * 0.15 * upMul;
  return out;
}

export function upgradePreview(item: ItemDef) {
  const next = item.upgradeLevel + 1;
  const cost = Math.round(12 + item.basePower * 0.8 + next * 8 + (item.rarity === 'legendary' ? 20 : item.rarity === 'rare' ? 10 : 0));
  const mulNow = 1 + item.upgradeLevel * 0.12;
  const mulNext = 1 + next * 0.12;
  return { cost, next, mulNow, mulNext, powerGain: Math.round(item.basePower * (mulNext - mulNow)) };
}

export function applyUpgrade(item: ItemDef): ItemDef {
  return { ...item, upgradeLevel: item.upgradeLevel + 1 };
}

export function bossLoot(level: number, difficulty: number): ItemDef[] {
  return [
    generateItem({ level, difficulty, boss: true, rarity: 'legendary', slot: 'weapon' }),
    generateItem({ level, difficulty, boss: true, rarity: rollRarity(difficulty, true) }),
    generateItem({ level, difficulty, boss: true, rarity: 'rare' }),
  ];
}
