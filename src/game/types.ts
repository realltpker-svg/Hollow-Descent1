export type WeaponType = 'sword' | 'greatsword' | 'daggers';
export type Rarity = 'common' | 'rare' | 'legendary';
export type EquipSlot = 'weapon' | 'helmet' | 'body' | 'boots';
export type EnemyType = 'skeleton' | 'assassin' | 'guardian' | 'boss';
export type GameScreen =
  | 'boot'
  | 'main'
  | 'character'
  | 'inventory'
  | 'forge'
  | 'difficulty'
  | 'settings'
  | 'playing'
  | 'paused'
  | 'death'
  | 'victory';

export type CombatState =
  | 'idle'
  | 'attack'
  | 'heavy'
  | 'ability'
  | 'dodge'
  | 'block'
  | 'parry'
  | 'stagger'
  | 'hurt'
  | 'dead';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Attributes {
  strength: number;
  dexterity: number;
  vitality: number;
  endurance: number;
}

export interface CombatStats {
  damage: number;
  armor: number;
  critChance: number;
  critDamage: number;
  attackSpeed: number;
  lifeSteal: number;
  maxHp: number;
  maxStamina: number;
  staminaRegen: number;
  moveSpeed: number;
}

export interface ItemAffix {
  key: keyof CombatStats | 'strength' | 'dexterity' | 'vitality' | 'endurance';
  value: number;
  label: string;
}

export interface ItemDef {
  id: string;
  name: string;
  slot: EquipSlot;
  rarity: Rarity;
  weaponType?: WeaponType;
  level: number;
  basePower: number;
  affixes: ItemAffix[];
  sellValue: number;
  salvageValue: number;
  upgradeLevel: number;
}

export interface WeaponProfile {
  type: WeaponType;
  name: string;
  damageMul: number;
  speedMul: number;
  range: number;
  arc: number;
  staminaLight: number;
  staminaHeavy: number;
  staminaAbility: number;
  knockback: number;
  stagger: number;
  critBonus: number;
  abilityName: string;
  abilityCooldown: number;
  combo: ComboStage[];
  heavy: ComboStage;
}

export interface ComboStage {
  damageMul: number;
  windup: number;
  active: number;
  recovery: number;
  range: number;
  arc: number;
  knockback: number;
  stagger: number;
  hitstop: number;
}

export type DropKind = 'gear' | 'gold' | 'potion';

export interface WorldDrop {
  x: number;
  y: number;
  kind: DropKind;
  item?: ItemDef;
  amount?: number;
  life: number;
  vx: number;
  vy: number;
  magnetDelay: number;
  bob: number;
}

export interface SaveData {
  version: number;
  attributes: Attributes;
  unspentPoints: number;
  level: number;
  xp: number;
  xpToLevel: number;
  gold: number;
  scraps: number;
  inventory: ItemDef[];
  equipped: Partial<Record<EquipSlot, string | null>>;
  /** Health potions carried between runs */
  potions: number;
  maxDifficulty: number;
  bossKills: number;
  bestTimeMs: number;
  settings: Settings;
  totalRuns: number;
  deaths: number;
}

export interface Settings {
  music: number;
  ambience: number;
  sfx: number;
  shake: boolean;
  damageNumbers: boolean;
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  vy: number;
  scale: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
  fade: boolean;
  glow?: boolean;
}
