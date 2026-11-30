import { rand } from '../engine/math';
import type { FloatingText, Particle } from '../types';

export class VFX {
  particles: Particle[] = [];
  texts: FloatingText[] = [];
  trails: { x: number; y: number; angle: number; life: number; color: string; width: number }[] = [];
  flashes: { x: number; y: number; life: number; max: number; color: string; r: number }[] = [];
  rings: { x: number; y: number; life: number; max: number; color: string; r: number }[] = [];
  shake = 0;
  hitstop = 0;
  private textId = 0;

  update(dt: number) {
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      // Still update shake lightly
      this.shake = Math.max(0, this.shake - dt * 2);
      return true; // frozen
    }
    this.shake = Math.max(0, this.shake - dt * 4);

    for (const p of this.particles) {
      p.life -= dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    for (const t of this.texts) {
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= 0.98;
    }
    this.texts = this.texts.filter((t) => t.life > 0);

    for (const tr of this.trails) tr.life -= dt;
    this.trails = this.trails.filter((t) => t.life > 0);

    for (const f of this.flashes) f.life -= dt;
    this.flashes = this.flashes.filter((f) => f.life > 0);

    for (const r of this.rings) r.life -= dt;
    this.rings = this.rings.filter((r) => r.life > 0);

    return false;
  }

  burst(x: number, y: number, color: string, n = 12, speed = 120, size = 3) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const s = rand(speed * 0.3, speed);
      this.particles.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: rand(0.25, 0.55),
        maxLife: 0.55,
        size: rand(size * 0.5, size),
        color,
        gravity: 40,
        fade: true,
        glow: true,
      });
    }
  }

  sparks(x: number, y: number, dir: number, color = '#ffe6a0') {
    for (let i = 0; i < 8; i++) {
      const a = dir + rand(-0.8, 0.8);
      const s = rand(80, 200);
      this.particles.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: rand(0.15, 0.35),
        maxLife: 0.35,
        size: rand(1.5, 3.5),
        color,
        gravity: 20,
        fade: true,
        glow: true,
      });
    }
  }

  blood(x: number, y: number) {
    this.burst(x, y, '#7a1f2b', 10, 100, 2.5);
    this.burst(x, y, '#c23b4a', 6, 60, 2);
  }

  crit(x: number, y: number) {
    this.burst(x, y, '#ffd27a', 16, 180, 3.5);
    this.ring(x, y, '#ffb347', 40);
    this.flash(x, y, '#fff3c4', 28);
  }

  parry(x: number, y: number) {
    this.burst(x, y, '#9ad4ff', 20, 200, 3);
    this.ring(x, y, '#e8f6ff', 50);
    this.flash(x, y, '#ffffff', 36);
    this.addShake(0.35);
  }

  levelUp(x: number, y: number) {
    this.burst(x, y, '#d4af37', 24, 160, 4);
    this.ring(x, y, '#f5e6a3', 70);
    this.floatText(x, y - 30, 'LEVEL UP', '#ffd700', 1.4);
  }

  loot(x: number, y: number, color: string) {
    this.burst(x, y, color, 14, 90, 3);
    this.ring(x, y, color, 30);
  }

  death(x: number, y: number, color: string) {
    this.burst(x, y, color, 18, 140, 3.5);
    this.burst(x, y, '#1a1520', 10, 80, 4);
  }

  slam(x: number, y: number) {
    this.ring(x, y, '#c4a574', 90);
    this.burst(x, y, '#8a7355', 20, 160, 4);
    this.addShake(0.45);
  }

  weaponTrail(x: number, y: number, angle: number, color: string, width = 18) {
    this.trails.push({ x, y, angle, life: 0.12, color, width });
  }

  floatText(x: number, y: number, text: string, color: string, scale = 1) {
    this.texts.push({
      id: this.textId++,
      x, y,
      text,
      color,
      life: 0.85,
      maxLife: 0.85,
      vy: -42,
      scale,
    });
  }

  flash(x: number, y: number, color: string, r: number) {
    this.flashes.push({ x, y, life: 0.15, max: 0.15, color, r });
  }

  ring(x: number, y: number, color: string, r: number) {
    this.rings.push({ x, y, life: 0.35, max: 0.35, color, r });
  }

  addShake(amount: number) {
    this.shake = Math.min(1.2, this.shake + amount);
  }

  addHitstop(t: number) {
    // Cap so multi-hit combos don't lock the whole fight
    this.hitstop = Math.min(0.09, Math.max(this.hitstop, t));
  }

  torchEmber(x: number, y: number) {
    if (Math.random() > 0.4) return;
    this.particles.push({
      x: x + rand(-3, 3),
      y: y + rand(-3, 3),
      vx: rand(-8, 8),
      vy: rand(-30, -10),
      life: rand(0.4, 0.9),
      maxLife: 0.9,
      size: rand(1.2, 2.5),
      color: Math.random() > 0.5 ? '#ffb347' : '#ff6b35',
      gravity: -10,
      fade: true,
      glow: true,
    });
  }
}
