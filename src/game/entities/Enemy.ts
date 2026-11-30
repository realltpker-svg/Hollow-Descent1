import type { AudioManager } from '../audio/AudioManager';
import { angleTo, angDiff, approach, chance, dist, len, norm, pointInArc, rand, uid } from '../engine/math';
import type { EnemyType, Vec2 } from '../types';
import { Entity } from './Entity';
import type { Player } from './Player';

export interface EnemyAttackEvent {
  damage: number;
  knock: Vec2;
  stagger: number;
  kind: string;
}

interface EnemyProfile {
  type: EnemyType;
  name: string;
  hp: number;
  damage: number;
  speed: number;
  radius: number;
  armor: number;
  aggro: number;
  attackRange: number;
  preferHeavy?: boolean;
  lightResist?: number;
  color: string;
  accent: string;
}

export const ENEMY_PROFILES: Record<Exclude<EnemyType, 'boss'>, EnemyProfile> = {
  skeleton: {
    type: 'skeleton',
    name: 'Skeleton Warrior',
    hp: 70,
    damage: 14,
    speed: 78,
    radius: 13,
    armor: 4,
    aggro: 280,
    attackRange: 48,
    color: '#c8c2b4',
    accent: '#6b7280',
  },
  assassin: {
    type: 'assassin',
    name: 'Hollow Assassin',
    hp: 48,
    damage: 11,
    speed: 130,
    radius: 11,
    armor: 2,
    aggro: 320,
    attackRange: 42,
    color: '#3d4454',
    accent: '#a855ff',
  },
  guardian: {
    type: 'guardian',
    name: 'Armored Guardian',
    hp: 140,
    damage: 22,
    speed: 48,
    radius: 18,
    armor: 22,
    aggro: 240,
    attackRange: 58,
    preferHeavy: true,
    lightResist: 0.45,
    color: '#5a6270',
    accent: '#c4a574',
  },
};

export class Enemy extends Entity {
  type: EnemyType;
  name: string;
  profile: EnemyProfile;
  damage: number;
  speed: number;
  aggro: number;
  attackRange: number;
  attackCd = 0;
  telegraph: string | null = null;
  telegraphT = 0;
  attackArc = Math.PI * 0.7;
  attackActiveRange = 48;
  attackDamageMul = 1;
  attackKnock = 40;
  attackStagger = 20;
  hitPlayerIds = new Set<string>();
  wanderT = 0;
  wanderDir: Vec2 = { x: 1, y: 0 };
  sepRadius = 28;
  xpValue = 1;
  goldValue = 5;
  difficulty = 1;
  windupDur = 0.35;
  activeDur = 0.15;
  recoveryDur = 0.4;
  lunge = false;
  lungeVel: Vec2 = { x: 0, y: 0 };

  constructor(type: Exclude<EnemyType, 'boss'>, x: number, y: number, difficulty: number) {
    const p = ENEMY_PROFILES[type];
    const hpScale = 1 + (difficulty - 1) * 0.35;
    const dmgScale = 1 + (difficulty - 1) * 0.22;
    super(uid(), x, y, p.radius, Math.round(p.hp * hpScale));
    this.type = type;
    this.name = p.name;
    this.profile = p;
    this.damage = p.damage * dmgScale;
    this.speed = p.speed;
    this.armor = p.armor + difficulty * 1.5;
    this.aggro = p.aggro;
    this.attackRange = p.attackRange;
    this.difficulty = difficulty;
    this.xpValue = type === 'guardian' ? 3 : type === 'assassin' ? 2 : 1;
    this.goldValue = type === 'guardian' ? 18 : type === 'assassin' ? 12 : 8;
    this.staggerRes = type === 'guardian' ? 0.35 : type === 'assassin' ? 0.1 : 0.15;
    this.knockbackResist = type === 'guardian' ? 0.45 : 0.1;
    this.attackCd = rand(0.2, 1.2);
  }

  update(
    dt: number,
    player: Player,
    blocked: (x: number, y: number, r: number) => boolean,
    others: Enemy[],
    audio: AudioManager,
  ): EnemyAttackEvent | null {
    this.animT += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.stateT = Math.max(0, this.stateT - dt);
    this.staggerBuild = Math.max(0, this.staggerBuild - dt * 25);

    if (this.dead) return null;

    if (this.state === 'stagger') {
      this.vx *= 0.9;
      this.vy *= 0.9;
      this.integrate(dt, blocked);
      if (this.stateT <= 0) this.setState('idle');
      return null;
    }

    if (this.state === 'hurt') {
      this.integrate(dt, blocked);
      if (this.stateT <= 0) this.setState('idle');
      return null;
    }

    let hit: EnemyAttackEvent | null = null;

    if (this.state === 'attack') {
      hit = this.tickAttack(dt, player, audio);
      this.integrate(dt, blocked);
      return hit;
    }

    const d = dist(this.pos, player.pos);
    const inAggro = d < this.aggro;

    if (!inAggro) {
      this.wander(dt);
      this.separate(others);
      this.integrate(dt, blocked);
      return null;
    }

    this.facing = angleTo(this.pos, player.pos);

    // Assassin repositions
    if (this.type === 'assassin' && d < 55 && chance(0.015)) {
      const away = norm(this.x - player.x, this.y - player.y);
      const side = { x: -away.y, y: away.x };
      this.vx = (away.x * 0.4 + side.x) * this.speed * 1.8;
      this.vy = (away.y * 0.4 + side.y) * this.speed * 1.8;
    }

    if (d > this.attackRange * 0.9) {
      const dir = norm(player.x - this.x, player.y - this.y);
      const sp = this.speed * (this.type === 'assassin' ? 1.15 : 1);
      this.vx = approach(this.vx, dir.x * sp, sp * 8 * dt);
      this.vy = approach(this.vy, dir.y * sp, sp * 8 * dt);
    } else {
      this.vx = approach(this.vx, 0, this.speed * 10 * dt);
      this.vy = approach(this.vy, 0, this.speed * 10 * dt);
      if (this.attackCd <= 0) this.beginAttack(player, audio);
    }

    this.separate(others);
    this.integrate(dt, blocked);
    return null;
  }

  private beginAttack(player: Player, audio: AudioManager) {
    this.setState('attack');
    this.attackPhase = 'windup';
    this.hitPlayerIds.clear();
    this.lunge = false;

    if (this.type === 'skeleton') {
      this.telegraph = chance(0.35) ? 'heavy' : 'slash';
      this.windupDur = this.telegraph === 'heavy' ? 0.45 : 0.28;
      this.activeDur = 0.14;
      this.recoveryDur = this.telegraph === 'heavy' ? 0.55 : 0.38;
      this.attackArc = this.telegraph === 'heavy' ? Math.PI * 0.5 : Math.PI * 0.75;
      this.attackActiveRange = this.attackRange + (this.telegraph === 'heavy' ? 8 : 0);
      this.attackDamageMul = this.telegraph === 'heavy' ? 1.6 : 1;
      this.attackKnock = this.telegraph === 'heavy' ? 70 : 35;
      this.attackStagger = this.telegraph === 'heavy' ? 40 : 18;
    } else if (this.type === 'assassin') {
      this.telegraph = chance(0.4) ? 'lunge' : 'flurry';
      this.windupDur = this.telegraph === 'lunge' ? 0.32 : 0.18;
      this.activeDur = this.telegraph === 'lunge' ? 0.16 : 0.22;
      this.recoveryDur = 0.35;
      this.attackArc = Math.PI * 0.55;
      this.attackActiveRange = this.telegraph === 'lunge' ? this.attackRange + 30 : this.attackRange;
      this.attackDamageMul = this.telegraph === 'lunge' ? 1.4 : 0.85;
      this.attackKnock = 25;
      this.attackStagger = 12;
      if (this.telegraph === 'lunge') {
        this.lunge = true;
        const dir = norm(player.x - this.x, player.y - this.y);
        this.lungeVel = { x: dir.x * 280, y: dir.y * 280 };
      }
    } else {
      // guardian
      this.telegraph = chance(0.5) ? 'smash' : 'sweep';
      this.windupDur = this.telegraph === 'smash' ? 0.55 : 0.4;
      this.activeDur = 0.18;
      this.recoveryDur = 0.7;
      this.attackArc = this.telegraph === 'sweep' ? Math.PI * 1.1 : Math.PI * 0.45;
      this.attackActiveRange = this.attackRange + 10;
      this.attackDamageMul = this.telegraph === 'smash' ? 1.8 : 1.2;
      this.attackKnock = this.telegraph === 'smash' ? 100 : 60;
      this.attackStagger = this.telegraph === 'smash' ? 55 : 30;
    }

    this.attackTimer = this.windupDur;
    this.telegraphT = this.windupDur;
    this.facing = angleTo(this.pos, player.pos);
    audio.swing(this.telegraph === 'heavy' || this.telegraph === 'smash');
  }

  private tickAttack(dt: number, player: Player, _audio: AudioManager): EnemyAttackEvent | null {
    this.attackTimer -= dt;
    this.telegraphT = Math.max(0, this.telegraphT - dt);
    let evt: EnemyAttackEvent | null = null;

    if (this.attackPhase === 'windup') {
      this.vx *= 0.85;
      this.vy *= 0.85;
      if (this.attackTimer <= 0) {
        this.attackPhase = 'active';
        this.attackTimer = this.activeDur;
        if (this.lunge) {
          this.vx = this.lungeVel.x;
          this.vy = this.lungeVel.y;
        }
      }
    } else if (this.attackPhase === 'active') {
      if (!this.hitPlayerIds.has(player.id) && !player.dead) {
        const hit = pointInArc(
          this.x, this.y, this.facing, this.attackActiveRange, this.attackArc,
          player.x, player.y, player.radius,
        );
        if (hit) {
          this.hitPlayerIds.add(player.id);
          const dir = norm(player.x - this.x, player.y - this.y);
          evt = {
            damage: this.damage * this.attackDamageMul,
            knock: { x: dir.x * this.attackKnock, y: dir.y * this.attackKnock },
            stagger: this.attackStagger,
            kind: this.telegraph ?? 'slash',
          };
        }
      }
      if (this.attackTimer <= 0) {
        this.attackPhase = 'recovery';
        this.attackTimer = this.recoveryDur;
        this.vx *= 0.3;
        this.vy *= 0.3;
      }
    } else if (this.attackPhase === 'recovery') {
      this.vx *= 0.9;
      this.vy *= 0.9;
      if (this.attackTimer <= 0) {
        this.setState('idle');
        this.attackPhase = 'none';
        this.telegraph = null;
        this.attackCd = this.type === 'assassin' ? rand(0.5, 1.1) : this.type === 'guardian' ? rand(1.1, 1.8) : rand(0.7, 1.4);
      }
    }
    return evt;
  }

  applyPlayerDamage(raw: number, knock: Vec2, stagger: number, kind: string) {
    let dmg = raw;
    if (this.profile.lightResist && kind === 'light') {
      dmg *= 1 - this.profile.lightResist;
    }
    // Guardians take extra from heavy/parry counter
    if (this.type === 'guardian' && (kind === 'heavy' || kind === 'counter')) {
      dmg *= 1.35;
      stagger *= 1.4;
    }
    return this.applyDamage(dmg, knock, stagger);
  }

  private wander(dt: number) {
    this.wanderT -= dt;
    if (this.wanderT <= 0) {
      this.wanderT = rand(1, 2.5);
      const a = rand(0, Math.PI * 2);
      this.wanderDir = { x: Math.cos(a), y: Math.sin(a) };
    }
    this.vx = approach(this.vx, this.wanderDir.x * this.speed * 0.35, this.speed * 3 * dt);
    this.vy = approach(this.vy, this.wanderDir.y * this.speed * 0.35, this.speed * 3 * dt);
    if (len(this.vx, this.vy) > 1) this.facing = Math.atan2(this.vy, this.vx);
  }

  private separate(others: Enemy[]) {
    let sx = 0;
    let sy = 0;
    for (const o of others) {
      if (o === this || o.dead) continue;
      const d = dist(this.pos, o.pos);
      if (d < this.sepRadius && d > 0) {
        const push = (this.sepRadius - d) / this.sepRadius;
        sx += ((this.x - o.x) / d) * push;
        sy += ((this.y - o.y) / d) * push;
      }
    }
    this.vx += sx * 28;
    this.vy += sy * 28;
  }

  private integrate(dt: number, blocked: (x: number, y: number, r: number) => boolean) {
    const nx = this.x + this.vx * dt;
    const ny = this.y + this.vy * dt;
    if (!blocked(nx, this.y, this.radius)) this.x = nx;
    else this.vx *= -0.3;
    if (!blocked(this.x, ny, this.radius)) this.y = ny;
    else this.vy *= -0.3;
  }

  /** Readable telegraph progress 0..1 during windup */
  telegraphProgress() {
    if (this.state !== 'attack' || this.attackPhase !== 'windup') return 0;
    return 1 - this.attackTimer / Math.max(0.01, this.windupDur);
  }
}

export function isEnemyFacingPlayer(e: Enemy, player: Player, arc = Math.PI * 0.9) {
  return Math.abs(angDiff(e.facing, angleTo(e.pos, player.pos))) < arc * 0.5;
}
