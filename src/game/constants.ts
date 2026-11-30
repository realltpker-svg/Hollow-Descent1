import type { Settings, WeaponProfile } from './types';

export const SAVE_KEY = 'hollow-descent-v1';
export const SAVE_VERSION = 2;

/** Starting health potions for new / migrated saves */
export const START_POTIONS = 3;
/** Heal fraction of max HP per potion */
export const POTION_HEAL_FRAC = 0.42;
export const POTION_HEAL_FLAT = 35;

export const TILE = 48;
export const ISO_W = 64;
export const ISO_H = 32;

export const DEFAULT_SETTINGS: Settings = {
  music: 0.55,
  ambience: 0.4,
  sfx: 0.75,
  shake: true,
  damageNumbers: true,
};

export const RARITY_COLOR = {
  common: '#9aa3b2',
  rare: '#4ea1ff',
  legendary: '#ffb347',
} as const;

export const RARITY_GLOW = {
  common: 'rgba(154,163,178,0.25)',
  rare: 'rgba(78,161,255,0.45)',
  legendary: 'rgba(255,179,71,0.55)',
} as const;

export const WEAPONS: Record<string, WeaponProfile> = {
  sword: {
    type: 'sword',
    name: 'Iron Sword',
    damageMul: 1,
    speedMul: 1,
    range: 58,
    arc: Math.PI * 0.7,
    staminaLight: 10,
    staminaHeavy: 22,
    staminaAbility: 28,
    knockback: 42,
    stagger: 18,
    critBonus: 0.05,
    abilityName: 'Whirlwind',
    abilityCooldown: 8,
    combo: [
      { damageMul: 1.0, windup: 0.07, active: 0.12, recovery: 0.14, range: 60, arc: Math.PI * 0.75, knockback: 28, stagger: 12, hitstop: 0.028 },
      { damageMul: 1.15, windup: 0.06, active: 0.13, recovery: 0.15, range: 62, arc: Math.PI * 0.85, knockback: 34, stagger: 16, hitstop: 0.032 },
      { damageMul: 1.45, windup: 0.09, active: 0.14, recovery: 0.22, range: 66, arc: Math.PI * 0.95, knockback: 50, stagger: 26, hitstop: 0.045 },
    ],
    heavy: {
      damageMul: 2.15, windup: 0.24, active: 0.16, recovery: 0.36, range: 74, arc: Math.PI * 0.65, knockback: 82, stagger: 50, hitstop: 0.06,
    },
  },
  greatsword: {
    type: 'greatsword',
    name: 'Ruin Greatsword',
    damageMul: 1.55,
    speedMul: 0.78,
    range: 82,
    arc: Math.PI * 0.95,
    staminaLight: 15,
    staminaHeavy: 32,
    staminaAbility: 36,
    knockback: 70,
    stagger: 36,
    critBonus: 0,
    abilityName: 'Ground Slam',
    abilityCooldown: 10,
    combo: [
      { damageMul: 1.2, windup: 0.15, active: 0.16, recovery: 0.26, range: 78, arc: Math.PI * 0.9, knockback: 55, stagger: 28, hitstop: 0.04 },
      { damageMul: 1.45, windup: 0.17, active: 0.17, recovery: 0.3, range: 82, arc: Math.PI, knockback: 70, stagger: 36, hitstop: 0.05 },
      { damageMul: 1.85, windup: 0.2, active: 0.18, recovery: 0.4, range: 88, arc: Math.PI * 1.05, knockback: 95, stagger: 52, hitstop: 0.065 },
    ],
    heavy: {
      damageMul: 2.85, windup: 0.36, active: 0.2, recovery: 0.48, range: 94, arc: Math.PI * 0.8, knockback: 120, stagger: 72, hitstop: 0.08,
    },
  },
  daggers: {
    type: 'daggers',
    name: 'Twin Daggers',
    damageMul: 0.68,
    speedMul: 1.5,
    range: 46,
    arc: Math.PI * 0.58,
    staminaLight: 5,
    staminaHeavy: 14,
    staminaAbility: 22,
    knockback: 18,
    stagger: 8,
    critBonus: 0.18,
    abilityName: 'Rapid Strikes',
    abilityCooldown: 7,
    combo: [
      { damageMul: 0.9, windup: 0.035, active: 0.07, recovery: 0.07, range: 44, arc: Math.PI * 0.55, knockback: 12, stagger: 6, hitstop: 0.018 },
      { damageMul: 1.0, windup: 0.035, active: 0.07, recovery: 0.08, range: 46, arc: Math.PI * 0.6, knockback: 14, stagger: 7, hitstop: 0.02 },
      { damageMul: 1.3, windup: 0.045, active: 0.09, recovery: 0.12, range: 48, arc: Math.PI * 0.65, knockback: 24, stagger: 12, hitstop: 0.03 },
    ],
    heavy: {
      damageMul: 1.75, windup: 0.12, active: 0.11, recovery: 0.18, range: 52, arc: Math.PI * 0.5, knockback: 42, stagger: 22, hitstop: 0.04,
    },
  },
};

export const ATTR_LABELS = {
  strength: 'Strength',
  dexterity: 'Dexterity',
  vitality: 'Vitality',
  endurance: 'Endurance',
} as const;

export const ATTR_DESC = {
  strength: 'Melee damage & stagger',
  dexterity: 'Attack speed & crit chance',
  vitality: 'Maximum health',
  endurance: 'Stamina & recovery',
} as const;
