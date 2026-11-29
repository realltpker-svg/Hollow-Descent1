import { WEAPONS } from '../constants';
import type { Input } from '../engine/Input';
import { angleTo, approach, clamp, len, norm, pointInArc } from '../engine/math';
import type { AudioManager } from '../audio/AudioManager';
import type { CombatStats, ComboStage, Vec2, WeaponType } from '../types';
import { Entity } from './Entity';
import type { Enemy } from './Enemy';

export interface AttackHitEvent {
  target: Enemy;
  damage: number;
  crit: boolean;
  knock: Vec2;
  stagger: number;
  hitstop: number;
  kind: 'light' | 'heavy' | 'ability' | 'counter';
}

export class Player extends Entity {
  stats: CombatStats;
  weapon: WeaponType = 'sword';
  comboIndex = 0;
  comboWindow = 0;
  inputBuffer: 'light' | 'heavy' | 'ability' | null = null;
  dodgeDir: Vec2 = { x: 1, y: 0 };
  dodgeIFrames = 0;
  abilityCd = 0;
  blocking = false;
  parryWindow = 0;
  justParried = false;
  counterReady = 0;
  hitTargets = new Set<string>();
  currentStage: ComboStage | null = null;
  attackKind: 'light' | 'heavy' | 'ability' | 'counter' = 'light';
  trailAngle = 0;
  lifeStealAcc = 0;
  footT = 0;
  goldPickup = 0;
  abilityHitsLeft = 0;
  whirlT = 0;

  constructor(x: number, y: number, stats: CombatStats, weapon: WeaponType) {
    super('player', x, y, 14, stats.maxHp);
    this.team = 'player';
    this.stats = stats;
    this.weapon = weapon;
    this.maxHp = stats.maxHp;
    this.hp = stats.maxHp;
    this.maxStamina = stats.maxStamina;
    this.stamina = stats.maxStamina;
    this.armor = stats.armor;
  }

  applyStats(stats: CombatStats) {
    const ratio = this.maxHp > 0 ? this.hp / this.maxHp : 1;
    this.stats = stats;
    this.maxHp = stats.maxHp;
    this.hp = clamp(Math.round(stats.maxHp * ratio), 1, stats.maxHp);
    this.maxStamina = stats.maxStamina;
    this.armor = stats.armor;
  }

  profile() {
    return WEAPONS[this.weapon]!;
  }

  update(
    dt: number,
    input: Input,
    enemies: Enemy[],
    blocked: (x: number, y: number, r: number) => boolean,
    audio: AudioManager,
  ): AttackHitEvent[] {
    const hits: AttackHitEvent[] = [];
    this.animT += dt;
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.dodgeIFrames = Math.max(0, this.dodgeIFrames - dt);
    this.abilityCd = Math.max(0, this.abilityCd - dt);
    this.comboWindow = Math.max(0, this.comboWindow - dt);
    this.parryWindow = Math.max(0, this.parryWindow - dt);
    this.counterReady = Math.max(0, this.counterReady - dt);
    this.stateT = Math.max(0, this.stateT - dt);

    if (this.dead) return hits;

    // Stamina regen
    const busyAttack = this.state === 'attack' || this.state === 'heavy' || this.state === 'ability';
    if (!busyAttack && !this.blocking && this.state !== 'dodge') {
      this.stamina = Math.min(this.maxStamina, this.stamina + this.stats.staminaRegen * dt);
    } else if (this.blocking) {
      this.stamina = Math.min(this.maxStamina, this.stamina + this.stats.staminaRegen * 0.25 * dt);
    }

    if (this.state === 'stagger') {
      if (this.stateT <= 0) this.setState('idle');
      this.integrate(dt, blocked);
      return hits;
    }

    if (this.state === 'hurt') {
      if (this.stateT <= 0) this.setState('idle');
      this.integrate(dt, blocked);
      return hits;
    }

    // Buffer inputs
    if (input.attackPressed) this.inputBuffer = 'light';
    if (input.heavyPressed) this.inputBuffer = 'heavy';
    if (input.abilityPressed) this.inputBuffer = 'ability';

    // Dodge
    if (input.dodgePressed && this.state !== 'dodge' && this.stamina >= 18) {
      if (!busyAttack || this.attackPhase === 'recovery') {
        this.startDodge(input, audio);
        input.consumeDodge();
      }
    }

    // Block / Parry start
    if (input.blockHeld && !busyAttack && this.state !== 'dodge') {
      if (!this.blocking) {
        this.blocking = true;
        this.parryWindow = 0.18;
        this.setState('block');
      }
    } else if (!input.blockHeld && this.blocking) {
      this.blocking = false;
      if (this.state === 'block') this.setState('idle');
    }

    // Attack processing
    if (busyAttack) {
      hits.push(...this.tickAttack(dt, enemies, audio));
    } else if (this.state !== 'dodge' && !this.blocking) {
      this.tryStartBuffered(input, audio);
    } else if (this.blocking && this.counterReady > 0 && input.attackPressed) {
      this.startCounter(audio);
      input.consumeAttack();
    }

    // Movement
    if (this.state === 'dodge') {
      this.tickDodge(dt, blocked);
    } else if (!busyAttack || this.attackPhase === 'recovery') {
      const moveMul = busyAttack ? 0.35 : this.blocking ? 0.45 : 1;
      const sp = this.stats.moveSpeed * moveMul;
      if (len(input.move.x, input.move.y) > 0.1) {
        this.facing = Math.atan2(input.move.y, input.move.x);
        this.vx = approach(this.vx, input.move.x * sp, sp * 8 * dt);
        this.vy = approach(this.vy, input.move.y * sp, sp * 8 * dt);
        this.footT += dt * (sp / 40);
        if (this.footT > 0.32) {
          this.footT = 0;
          audio.footstep();
        }
      } else {
        this.vx = approach(this.vx, 0, sp * 10 * dt);
        this.vy = approach(this.vy, 0, sp * 10 * dt);
      }
      // Face nearest enemy when attacking intent
      const nearest = this.nearestEnemy(enemies, 140);
      if (nearest && (this.inputBuffer || busyAttack)) {
        this.facing = angleTo(this.pos, nearest.pos);
      }
    } else {
      this.vx *= 0.85;
      this.vy *= 0.85;
    }

    this.integrate(dt, blocked);
    return hits;
  }

  private tryStartBuffered(input: Input, audio: AudioManager) {
    const buf = this.inputBuffer;
    this.inputBuffer = null;
    if (!buf) return;
    if (buf === 'light') {
      input.consumeAttack();
      this.startLight(audio);
    } else if (buf === 'heavy') {
      input.consumeHeavy();
      this.startHeavy(audio);
    } else if (buf === 'ability') {
      input.consumeAbility();
      this.startAbility(audio);
    }
  }

  private startLight(audio: AudioManager) {
    const w = this.profile();
    const cost = w.staminaLight;
    if (this.stamina < cost * 0.5) return;
    if (this.comboWindow <= 0) this.comboIndex = 0;
    const stage = w.combo[Math.min(this.comboIndex, w.combo.length - 1)]!;
    this.stamina -= cost;
    this.currentStage = { ...stage };
    // Apply attack speed
    const sp = this.stats.attackSpeed * w.speedMul;
    this.currentStage.windup /= sp;
    this.currentStage.active /= sp;
    this.currentStage.recovery /= sp;
    this.attackKind = 'light';
    this.setState('attack');
    this.attackPhase = 'windup';
    this.attackTimer = this.currentStage.windup;
    this.attackTotal = this.currentStage.windup;
    this.hitTargets.clear();
    audio.swing(false);
  }

  private startHeavy(audio: AudioManager) {
    const w = this.profile();
    if (this.stamina < w.staminaHeavy * 0.6) return;
    this.stamina -= w.staminaHeavy;
    const stage = { ...w.heavy };
    const sp = this.stats.attackSpeed * w.speedMul;
    stage.windup /= sp;
    stage.active /= sp;
    stage.recovery /= sp;
    this.currentStage = stage;
    this.attackKind = 'heavy';
    this.setState('heavy');
    this.attackPhase = 'windup';
    this.attackTimer = stage.windup;
    this.attackTotal = stage.windup;
    this.hitTargets.clear();
    this.comboIndex = 0;
    audio.swing(true);
  }

  private startAbility(audio: AudioManager) {
    const w = this.profile();
    if (this.abilityCd > 0 || this.stamina < w.staminaAbility * 0.5) return;
    this.stamina -= w.staminaAbility;
    this.abilityCd = w.abilityCooldown;
    this.attackKind = 'ability';
    this.setState('ability');
    this.hitTargets.clear();
    audio.swing(true);

    if (w.type === 'sword') {
      // Whirlwind
      this.currentStage = {
        damageMul: 0.85, windup: 0.1, active: 0.55, recovery: 0.25,
        range: w.range + 10, arc: Math.PI * 2, knockback: 35, stagger: 14, hitstop: 0.03,
      };
      this.whirlT = 0;
      this.attackPhase = 'windup';
      this.attackTimer = 0.1;
      this.attackTotal = 0.1;
    } else if (w.type === 'greatsword') {
      // Ground Slam
      this.currentStage = {
        damageMul: 2.4, windup: 0.35, active: 0.15, recovery: 0.45,
        range: 95, arc: Math.PI * 2, knockback: 100, stagger: 60, hitstop: 0.12,
      };
      this.attackPhase = 'windup';
      this.attackTimer = 0.35;
      this.attackTotal = 0.35;
    } else {
      // Rapid Strikes — multi-hit
      this.abilityHitsLeft = 6;
      this.currentStage = {
        damageMul: 0.7, windup: 0.05, active: 0.06, recovery: 0.05,
        range: w.range + 6, arc: Math.PI * 0.7, knockback: 10, stagger: 6, hitstop: 0.02,
      };
      this.attackPhase = 'windup';
      this.attackTimer = 0.05;
      this.attackTotal = 0.05;
    }
  }

  private startCounter(audio: AudioManager) {
    const w = this.profile();
    this.currentStage = {
      damageMul: 2.2, windup: 0.05, active: 0.12, recovery: 0.22,
      range: w.range + 8, arc: Math.PI * 0.9, knockback: 90, stagger: 55, hitstop: 0.1,
    };
    this.attackKind = 'counter';
    this.blocking = false;
    this.counterReady = 0;
    this.setState('heavy');
    this.attackPhase = 'windup';
    this.attackTimer = 0.05;
    this.attackTotal = 0.05;
    this.hitTargets.clear();
    audio.swing(true);
  }

  private startDodge(input: Input, audio: AudioManager) {
    this.stamina -= 18;
    this.blocking = false;
    const d = len(input.move.x, input.move.y) > 0.1
      ? norm(input.move.x, input.move.y)
      : { x: Math.cos(this.facing), y: Math.sin(this.facing) };
    this.dodgeDir = d;
    this.facing = Math.atan2(d.y, d.x);
    this.setState('dodge', 0.32);
    this.dodgeIFrames = 0.18;
    this.invuln = 0.18;
    this.attackPhase = 'none';
    this.comboWindow = 0;
    audio.dodge();
  }

  private tickDodge(dt: number, blocked: (x: number, y: number, r: number) => boolean) {
    const speed = 320;
    this.vx = this.dodgeDir.x * speed;
    this.vy = this.dodgeDir.y * speed;
    this.integrate(dt, blocked);
    if (this.stateT <= 0) {
      this.setState('idle');
      this.vx *= 0.3;
      this.vy *= 0.3;
    }
  }

  private tickAttack(dt: number, enemies: Enemy[], audio: AudioManager): AttackHitEvent[] {
    const hits: AttackHitEvent[] = [];
    const stage = this.currentStage;
    if (!stage) {
      this.setState('idle');
      return hits;
    }

    this.attackTimer -= dt;
    this.trailAngle = this.facing;

    if (this.attackKind === 'ability' && this.weapon === 'sword' && this.attackPhase === 'active') {
      this.whirlT += dt;
      this.facing += dt * 14;
    }

    if (this.attackPhase === 'windup') {
      if (this.attackTimer <= 0) {
        this.attackPhase = 'active';
        this.attackTimer = stage.active;
        this.attackTotal = stage.active;
        this.hitTargets.clear();
      }
    } else if (this.attackPhase === 'active') {
      hits.push(...this.resolveHits(enemies, audio));

      // Rapid strikes chain
      if (this.attackKind === 'ability' && this.weapon === 'daggers' && this.attackTimer <= 0) {
        this.abilityHitsLeft -= 1;
        if (this.abilityHitsLeft > 0) {
          this.attackPhase = 'active';
          this.attackTimer = stage.active;
          this.hitTargets.clear();
          this.facing += 0.35;
          audio.swing(false);
        } else {
          this.attackPhase = 'recovery';
          this.attackTimer = 0.2;
        }
      } else if (this.attackTimer <= 0) {
        this.attackPhase = 'recovery';
        this.attackTimer = stage.recovery;
        this.attackTotal = stage.recovery;
      }
    } else if (this.attackPhase === 'recovery') {
      // Cancel into dodge / buffered attack
      if (this.inputBuffer === 'light' && this.attackKind === 'light') {
        const w = this.profile();
        if (this.comboIndex < w.combo.length - 1) {
          this.comboIndex += 1;
          this.comboWindow = 0.35;
          this.inputBuffer = null;
          this.startLight(audio);
          return hits;
        }
      }
      if (this.attackTimer <= 0) {
        if (this.attackKind === 'light') {
          this.comboIndex = Math.min(this.comboIndex + 1, this.profile().combo.length);
          this.comboWindow = 0.32;
          if (this.comboIndex >= this.profile().combo.length) this.comboIndex = 0;
        } else {
          this.comboIndex = 0;
          this.comboWindow = 0;
        }
        this.attackPhase = 'none';
        this.setState('idle');
        // Consume leftover buffer
        if (this.inputBuffer) {
          // will be picked next frame
        }
      }
    }

    return hits;
  }

  private resolveHits(enemies: Enemy[], audio: AudioManager): AttackHitEvent[] {
    const stage = this.currentStage!;
    const w = this.profile();
    const events: AttackHitEvent[] = [];
    const baseDmg = this.stats.damage * w.damageMul * stage.damageMul *
      (this.attackKind === 'counter' ? 1.15 : 1);

    for (const e of enemies) {
      if (e.dead || this.hitTargets.has(e.id)) continue;
      const inRange = pointInArc(
        this.x, this.y, this.facing, stage.range, stage.arc,
        e.x, e.y, e.radius,
      );
      // Ground slam / whirlwind full circle already handled via arc
      if (!inRange) continue;
      this.hitTargets.add(e.id);

      const critChance = this.stats.critChance + w.critBonus + (this.weapon === 'daggers' ? 0.05 : 0);
      const crit = Math.random() < critChance;
      const dmg = baseDmg * (crit ? this.stats.critDamage : 1);
      const dir = norm(e.x - this.x, e.y - this.y);
      const knock = {
        x: dir.x * stage.knockback,
        y: dir.y * stage.knockback,
      };
      const stagger = stage.stagger + this.stats.damage * 0.15 + (this.weapon === 'greatsword' ? 12 : 0);

      // Life steal
      if (this.stats.lifeSteal > 0) {
        const heal = Math.round(dmg * this.stats.lifeSteal);
        this.hp = Math.min(this.maxHp, this.hp + heal);
      }

      audio.hit(true, crit);
      events.push({
        target: e,
        damage: dmg,
        crit,
        knock,
        stagger,
        hitstop: stage.hitstop * (crit ? 1.4 : 1) * (this.attackKind === 'heavy' ? 1.3 : 1),
        kind: this.attackKind,
      });
    }
    return events;
  }

  receiveHit(
    damage: number,
    knock: Vec2,
    stagger: number,
    audio: AudioManager,
  ): { blocked: boolean; parried: boolean; dealt: number } {
    if (this.dead || this.dodgeIFrames > 0 || this.invuln > 0) {
      return { blocked: false, parried: false, dealt: 0 };
    }

    if (this.parryWindow > 0 && this.blocking) {
      this.parryWindow = 0;
      this.justParried = true;
      this.counterReady = 0.85;
      this.setState('parry', 0.25);
      this.invuln = 0.35;
      this.stamina = Math.min(this.maxStamina, this.stamina + 15);
      audio.parry();
      return { blocked: true, parried: true, dealt: 0 };
    }

    if (this.blocking && this.stamina > 5) {
      const cost = Math.min(this.stamina, 12 + damage * 0.15);
      this.stamina -= cost;
      const dealt = Math.max(1, Math.round(damage * 0.35));
      this.hp -= dealt;
      this.hitFlash = 0.1;
      this.vx += knock.x * 0.35;
      this.vy += knock.y * 0.35;
      audio.block();
      if (this.stamina < 5) {
        this.blocking = false;
        this.setState('stagger', 0.55);
      }
      if (this.hp <= 0) {
        this.hp = 0;
        this.dead = true;
        this.setState('dead');
      }
      return { blocked: true, parried: false, dealt };
    }

    const res = this.applyDamage(damage, knock, stagger);
    if (!res.killed && res.dealt > 0) {
      this.setState('hurt', 0.22);
      this.invuln = Math.max(this.invuln, 0.35);
      audio.hit(false, false);
    }
    if (res.killed) audio.death();
    return { blocked: false, parried: false, dealt: res.dealt };
  }

  nearestEnemy(enemies: Enemy[], range: number) {
    let best: Enemy | null = null;
    let bestD = range;
    for (const e of enemies) {
      if (e.dead) continue;
      const d = len(e.x - this.x, e.y - this.y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  private integrate(dt: number, blocked: (x: number, y: number, r: number) => boolean) {
    const nx = this.x + this.vx * dt;
    const ny = this.y + this.vy * dt;
    if (!blocked(nx, this.y, this.radius)) this.x = nx;
    else this.vx = 0;
    if (!blocked(this.x, ny, this.radius)) this.y = ny;
    else this.vy = 0;
    // Friction on knockback
    this.vx *= Math.pow(0.05, dt);
    this.vy *= Math.pow(0.05, dt);
  }
}
