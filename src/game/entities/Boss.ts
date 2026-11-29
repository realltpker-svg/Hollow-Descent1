import type { AudioManager } from '../audio/AudioManager';
import { angleTo, approach, dist, norm, pointInArc, rand } from '../engine/math';
import type { Vec2 } from '../types';
import { Enemy } from './Enemy';
import type { Player } from './Player';

export type BossPattern =
  | 'combo'
  | 'overhead'
  | 'sweep'
  | 'shockwave'
  | 'summon'
  | 'rage_combo';

export interface BossAttackEvent {
  damage: number;
  knock: Vec2;
  stagger: number;
  kind: string;
  shockwave?: { x: number; y: number; radius: number; maxRadius: number };
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  damage: number;
  life: number;
  hitPlayer: boolean;
}

export class BoneKing extends Enemy {
  phase: 1 | 2 = 1;
  transformed = false;
  transformT = 0;
  pattern: BossPattern | null = null;
  patternStep = 0;
  introT = 2.2;
  defeatedT = 0;
  shockwaves: Shockwave[] = [];
  summonCount = 0;
  maxSummons = 3;
  arenaCenter: Vec2;
  glow = 0;
  crownFlash = 0;

  constructor(x: number, y: number, difficulty: number) {
    super('guardian', x, y, difficulty);
    this.id = 'bone-king';
    this.type = 'boss';
    this.name = 'The Bone King';
    this.radius = 26;
    this.maxHp = Math.round(420 * (1 + (difficulty - 1) * 0.4));
    this.hp = this.maxHp;
    this.damage = 20 * (1 + (difficulty - 1) * 0.25);
    this.armor = 14 + difficulty * 2;
    this.speed = 62;
    this.aggro = 9999;
    this.attackRange = 72;
    this.staggerRes = 0.55;
    this.knockbackResist = 0.65;
    this.xpValue = 25;
    this.goldValue = 120;
    this.sepRadius = 40;
    this.arenaCenter = { x, y };
    this.attackCd = 1.5;
  }

  override update(
    dt: number,
    player: Player,
    blocked: (x: number, y: number, r: number) => boolean,
    _others: Enemy[],
    audio: AudioManager,
  ): BossAttackEvent | null {
    this.animT += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.stateT = Math.max(0, this.stateT - dt);
    this.crownFlash = Math.max(0, this.crownFlash - dt);
    this.glow = approach(this.glow, this.phase === 2 ? 1 : 0.35, dt);

    // Update shockwaves
    for (const sw of this.shockwaves) {
      sw.life -= dt;
      sw.radius = Math.min(sw.maxRadius, sw.radius + (sw.maxRadius / 0.45) * dt);
    }
    this.shockwaves = this.shockwaves.filter((s) => s.life > 0);

    if (this.dead) {
      this.defeatedT += dt;
      return null;
    }

    if (this.introT > 0) {
      this.introT -= dt;
      this.facing = angleTo(this.pos, player.pos);
      return null;
    }

    // Phase transition
    if (this.phase === 1 && this.hp <= this.maxHp * 0.5 && !this.transformed) {
      this.transformed = true;
      this.phase = 2;
      this.transformT = 2.0;
      this.setState('stagger', 2.0);
      this.attackPhase = 'none';
      this.invuln = 2.0;
      this.crownFlash = 2;
      this.speed = 78;
      this.damage *= 1.15;
      audio.bossRoar();
      audio.setBossMusic(true);
      return null;
    }

    if (this.transformT > 0) {
      this.transformT -= dt;
      this.integrateBoss(dt, blocked);
      return null;
    }

    if (this.state === 'stagger') {
      this.integrateBoss(dt, blocked);
      if (this.stateT <= 0) this.setState('idle');
      return null;
    }

    let evt: BossAttackEvent | null = null;

    if (this.state === 'attack') {
      evt = this.tickBossAttack(dt, player, audio);
      this.integrateBoss(dt, blocked);
      return evt;
    }

    this.facing = angleTo(this.pos, player.pos);
    const d = dist(this.pos, player.pos);

    if (d > this.attackRange * 0.9) {
      const dir = norm(player.x - this.x, player.y - this.y);
      this.vx = approach(this.vx, dir.x * this.speed, this.speed * 5 * dt);
      this.vy = approach(this.vy, dir.y * this.speed, this.speed * 5 * dt);
    } else {
      this.vx = approach(this.vx, 0, this.speed * 6 * dt);
      this.vy = approach(this.vy, 0, this.speed * 6 * dt);
    }

    if (this.attackCd <= 0 && d < 160) {
      this.choosePattern(player, audio);
    }

    this.integrateBoss(dt, blocked);
    return null;
  }

  private choosePattern(player: Player, audio: AudioManager) {
    const d = dist(this.pos, player.pos);
    const options: BossPattern[] = [];
    if (d < 90) {
      options.push('combo', 'overhead', 'sweep');
      if (this.phase === 2) options.push('rage_combo');
    }
    if (d < 140) options.push('shockwave');
    if (this.phase === 2 && this.summonCount < this.maxSummons) options.push('summon');

    this.pattern = options[Math.floor(Math.random() * options.length)] ?? 'combo';
    this.patternStep = 0;
    this.setState('attack');
    this.attackPhase = 'windup';
    this.hitPlayerIds.clear();

    switch (this.pattern) {
      case 'combo':
        this.windupDur = this.phase === 2 ? 0.28 : 0.36;
        this.activeDur = 0.14;
        this.recoveryDur = 0.25;
        this.attackArc = Math.PI * 0.8;
        this.attackActiveRange = 78;
        this.attackDamageMul = 1;
        this.attackKnock = 50;
        this.attackStagger = 25;
        this.telegraph = 'combo';
        break;
      case 'rage_combo':
        this.windupDur = 0.2;
        this.activeDur = 0.12;
        this.recoveryDur = 0.15;
        this.attackArc = Math.PI * 0.9;
        this.attackActiveRange = 82;
        this.attackDamageMul = 0.95;
        this.attackKnock = 45;
        this.attackStagger = 22;
        this.telegraph = 'rage';
        break;
      case 'overhead':
        this.windupDur = 0.65;
        this.activeDur = 0.16;
        this.recoveryDur = 0.85;
        this.attackArc = Math.PI * 0.4;
        this.attackActiveRange = 88;
        this.attackDamageMul = 1.85;
        this.attackKnock = 110;
        this.attackStagger = 60;
        this.telegraph = 'overhead';
        break;
      case 'sweep':
        this.windupDur = 0.42;
        this.activeDur = 0.2;
        this.recoveryDur = 0.55;
        this.attackArc = Math.PI * 1.3;
        this.attackActiveRange = 85;
        this.attackDamageMul = 1.25;
        this.attackKnock = 85;
        this.attackStagger = 35;
        this.telegraph = 'sweep';
        break;
      case 'shockwave':
        this.windupDur = 0.6;
        this.activeDur = 0.1;
        this.recoveryDur = 0.9;
        this.attackArc = Math.PI * 2;
        this.attackActiveRange = 40;
        this.attackDamageMul = 1.1;
        this.telegraph = 'shockwave';
        break;
      case 'summon':
        this.windupDur = 0.8;
        this.activeDur = 0.2;
        this.recoveryDur = 0.5;
        this.telegraph = 'summon';
        break;
    }

    this.attackTimer = this.windupDur;
    this.telegraphT = this.windupDur;
    this.facing = angleTo(this.pos, player.pos);
    audio.swing(true);
  }

  private tickBossAttack(dt: number, player: Player, audio: AudioManager): BossAttackEvent | null {
    this.attackTimer -= dt;
    this.telegraphT = Math.max(0, this.telegraphT - dt);
    let evt: BossAttackEvent | null = null;

    if (this.attackPhase === 'windup') {
      this.vx *= 0.8;
      this.vy *= 0.8;
      // Track player slightly during early windup
      if (this.pattern !== 'overhead' && this.attackTimer > this.windupDur * 0.35) {
        this.facing = angleTo(this.pos, player.pos);
      }
      if (this.attackTimer <= 0) {
        this.attackPhase = 'active';
        this.attackTimer = this.activeDur;
        if (this.pattern === 'shockwave') {
          const maxR = this.phase === 2 ? 160 : 120;
          this.shockwaves.push({
            x: this.x, y: this.y, radius: 20, maxRadius: maxR,
            damage: this.damage * 1.2, life: 0.5, hitPlayer: false,
          });
          audio.shockwave();
        }
        if (this.pattern === 'summon') {
          this.summonCount += 1;
          audio.bossRoar();
        }
      }
    } else if (this.attackPhase === 'active') {
      if (this.pattern !== 'shockwave' && this.pattern !== 'summon') {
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
              kind: this.telegraph ?? 'boss',
            };
          }
        }
      }
      if (this.attackTimer <= 0) {
        // Multi-hit combo chaining
        if ((this.pattern === 'combo' || this.pattern === 'rage_combo') && this.patternStep < (this.pattern === 'rage_combo' ? 3 : 2)) {
          this.patternStep += 1;
          this.hitPlayerIds.clear();
          this.attackPhase = 'windup';
          this.windupDur = this.pattern === 'rage_combo' ? 0.16 : 0.22;
          this.attackTimer = this.windupDur;
          this.telegraphT = this.windupDur;
          this.facing = angleTo(this.pos, player.pos);
          audio.swing(false);
        } else {
          this.attackPhase = 'recovery';
          this.attackTimer = this.recoveryDur;
        }
      }
    } else if (this.attackPhase === 'recovery') {
      this.vx *= 0.88;
      this.vy *= 0.88;
      if (this.attackTimer <= 0) {
        this.setState('idle');
        this.attackPhase = 'none';
        this.telegraph = null;
        this.pattern = null;
        this.attackCd = this.phase === 2 ? rand(0.7, 1.2) : rand(1.1, 1.8);
      }
    }

    return evt;
  }

  checkShockwaveHit(player: Player): BossAttackEvent | null {
    for (const sw of this.shockwaves) {
      if (sw.hitPlayer || player.dead) continue;
      const d = dist(player.pos, sw);
      if (d < sw.radius + player.radius && d > sw.radius - 28) {
        sw.hitPlayer = true;
        const dir = norm(player.x - sw.x, player.y - sw.y);
        return {
          damage: sw.damage,
          knock: { x: dir.x * 90, y: dir.y * 90 },
          stagger: 40,
          kind: 'shockwave',
        };
      }
    }
    return null;
  }

  wantsSummon(): boolean {
    return this.pattern === 'summon' && this.attackPhase === 'active' && this.attackTimer < 0.05;
  }

  private integrateBoss(dt: number, blocked: (x: number, y: number, r: number) => boolean) {
    const nx = this.x + this.vx * dt;
    const ny = this.y + this.vy * dt;
    if (!blocked(nx, this.y, this.radius)) this.x = nx;
    else this.vx = 0;
    if (!blocked(this.x, ny, this.radius)) this.y = ny;
    else this.vy = 0;
  }
}

export function createBossAdds(boss: BoneKing, difficulty: number): Enemy[] {
  const adds: Enemy[] = [];
  const n = Math.min(2, boss.maxSummons - (boss.summonCount - 1));
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2);
    const e = new Enemy('skeleton', boss.x + Math.cos(a) * 70, boss.y + Math.sin(a) * 70, difficulty);
    e.hp = Math.round(e.hp * 0.7);
    e.maxHp = e.hp;
    adds.push(e);
  }
  return adds;
}
