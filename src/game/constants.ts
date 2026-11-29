import type { Settings, WeaponProfile } from './types';

export const SAVE_KEY = 'hollow-descent-v1';
export const SAVE_VERSION = 1;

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
      { damageMul: 1.0, windup: 0.08, active: 0.1, recovery: 0.16, range: 56, arc: Math.PI * 0.65, knockback: 28, stagger: 12, hitstop: 0.04 },
      { damageMul: 1.15, windup: 0.07, active: 0.11, recovery: 0.18, range: 58, arc: Math.PI * 0.75, knockback: 34, stagger: 16, hitstop: 0.05 },
      { damageMul: 1.4, windup: 0.1, active: 0.12, recovery: 0.28, range: 62, arc: Math.PI * 0.85, knockback: 48, stagger: 24, hitstop: 0.07 },
    ],
    heavy: {
      damageMul: 2.1, windup: 0.28, active: 0.14, recovery: 0.42, range: 70, arc: Math.PI * 0.55, knockback: 78, stagger: 48, hitstop: 0.1,
    },
  },
  greatsword: {
    type: 'greatsword',
    name: 'Ruin Greatsword',
    damageMul: 1.55,
    speedMul: 0.72,
    range: 78,
    arc: Math.PI * 0.9,
    staminaLight: 16,
    staminaHeavy: 34,
    staminaAbility: 38,
    knockback: 70,
    stagger: 36,
    critBonus: 0,
    abilityName: 'Ground Slam',
    abilityCooldown: 10,
    combo: [
      { damageMul: 1.2, windup: 0.18, active: 0.14, recovery: 0.32, range: 74, arc: Math.PI * 0.8, knockback: 55, stagger: 28, hitstop: 0.07 },
      { damageMul: 1.45, windup: 0.2, active: 0.15, recovery: 0.36, range: 78, arc: Math.PI * 0.95, knockback: 70, stagger: 36, hitstop: 0.08 },
      { damageMul: 1.8, windup: 0.24, active: 0.16, recovery: 0.48, range: 82, arc: Math.PI, knockback: 95, stagger: 50, hitstop: 0.11 },
    ],
    heavy: {
      damageMul: 2.8, windup: 0.42, active: 0.18, recovery: 0.58, range: 88, arc: Math.PI * 0.7, knockback: 120, stagger: 70, hitstop: 0.14,
    },
  },
  daggers: {
    type: 'daggers',
    name: 'Twin Daggers',
    damageMul: 0.62,
    speedMul: 1.45,
    range: 42,
    arc: Math.PI * 0.5,
    staminaLight: 6,
    staminaHeavy: 16,
    staminaAbility: 24,
    knockback: 18,
    stagger: 8,
    critBonus: 0.18,
    abilityName: 'Rapid Strikes',
    abilityCooldown: 7,
    combo: [
      { damageMul: 0.85, windup: 0.04, active: 0.06, recovery: 0.08, range: 40, arc: Math.PI * 0.45, knockback: 12, stagger: 6, hitstop: 0.025 },
      { damageMul: 0.95, windup: 0.04, active: 0.06, recovery: 0.09, range: 42, arc: Math.PI * 0.5, knockback: 14, stagger: 7, hitstop: 0.03 },
      { damageMul: 1.25, windup: 0.05, active: 0.08, recovery: 0.14, range: 44, arc: Math.PI * 0.55, knockback: 22, stagger: 12, hitstop: 0.045 },
    ],
    heavy: {
      damageMul: 1.7, windup: 0.14, active: 0.1, recovery: 0.22, range: 48, arc: Math.PI * 0.4, knockback: 40, stagger: 20, hitstop: 0.06,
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
