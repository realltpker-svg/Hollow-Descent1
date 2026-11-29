import type { CombatState, Vec2 } from '../types';

export abstract class Entity {
  id: string;
  x: number;
  y: number;
  vx = 0;
  vy = 0;
  radius: number;
  facing = 0;
  hp: number;
  maxHp: number;
  stamina = 100;
  maxStamina = 100;
  armor = 0;
  dead = false;
  state: CombatState = 'idle';
  stateT = 0;
  invuln = 0;
  staggerRes = 0;
  staggerBuild = 0;
  knockbackResist = 0;
  team: 'player' | 'enemy' = 'enemy';
  hitFlash = 0;
  z = 0;
  animT = 0;
  attackPhase: 'windup' | 'active' | 'recovery' | 'none' = 'none';
  attackTimer = 0;
  attackTotal = 0;
  blockedThisHit = false;

  constructor(id: string, x: number, y: number, radius: number, hp: number) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.radius = radius;
    this.hp = hp;
    this.maxHp = hp;
  }

  get pos(): Vec2 { return { x: this.x, y: this.y }; }

  setState(s: CombatState, t = 0) {
    this.state = s;
    this.stateT = t;
  }

  isBusy() {
    return ['attack', 'heavy', 'ability', 'dodge', 'stagger', 'dead', 'parry'].includes(this.state);
  }

  canAct() {
    return !this.dead && !['stagger', 'dead', 'hurt'].includes(this.state);
  }

  applyDamage(raw: number, knock: Vec2, stagger: number, ignoreArmor = false) {
    if (this.dead || this.invuln > 0) return { dealt: 0, killed: false, staggered: false };
    const reduction = ignoreArmor ? 0 : this.armor / (this.armor + 40);
    const dealt = Math.max(1, Math.round(raw * (1 - reduction)));
    this.hp -= dealt;
    this.hitFlash = 0.12;
    this.vx += knock.x * (1 - this.knockbackResist);
    this.vy += knock.y * (1 - this.knockbackResist);
    this.staggerBuild += stagger * (1 - this.staggerRes);
    let staggered = false;
    if (this.staggerBuild >= 100) {
      this.staggerBuild = 0;
      staggered = true;
      this.setState('stagger', 0.7);
      this.attackPhase = 'none';
    }
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      this.setState('dead', 0);
      return { dealt, killed: true, staggered };
    }
    return { dealt, killed: false, staggered };
  }
}
