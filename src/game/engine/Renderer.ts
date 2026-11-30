import { RARITY_COLOR, WEAPONS } from '../constants';
import type { BoneKing } from '../entities/Boss';
import type { Enemy } from '../entities/Enemy';
import type { Player } from '../entities/Player';
import type { Input } from './Input';
import { worldToScreen } from './math';
import type { VFX } from '../vfx/Particles';
import type { Dungeon, Tile } from '../world/Dungeon';
import { getTileEntries } from '../world/Dungeon';
import type { WorldDrop } from '../types';

export class Renderer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  w = 0;
  h = 0;
  camX = 0;
  camY = 0;
  private lightCanvas: HTMLCanvasElement;
  private lightCtx: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.lightCanvas = document.createElement('canvas');
    this.lightCtx = this.lightCanvas.getContext('2d')!;
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.canvas.width = w * devicePixelRatio;
    this.canvas.height = h * devicePixelRatio;
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    this.lightCanvas.width = w;
    this.lightCanvas.height = h;
  }

  follow(x: number, y: number, dt: number) {
    // Slightly snappier follow so movement feels locked to the camera
    const lerp = 1 - Math.pow(0.00035, dt);
    this.camX += (x - this.camX) * lerp;
    this.camY += (y - this.camY) * lerp;
  }

  private s(wx: number, wy: number) {
    return worldToScreen(wx, wy, this.camX, this.camY, this.w / 2, this.h / 2);
  }

  render(opts: {
    dungeon: Dungeon;
    player: Player;
    enemies: Enemy[];
    boss: BoneKing | null;
    vfx: VFX;
    input: Input;
    drops: WorldDrop[];
    chests: { x: number; y: number; opened: boolean }[];
    roomName: string;
    shakeEnabled: boolean;
    showControls: boolean;
    time: number;
  }) {
    const { ctx } = this;
    const shake = opts.shakeEnabled ? opts.vfx.shake : 0;
    const sx = (Math.random() - 0.5) * shake * 14;
    const sy = (Math.random() - 0.5) * shake * 14;

    ctx.save();
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.translate(sx, sy);

    // Background void
    const bg = ctx.createLinearGradient(0, 0, 0, this.h);
    bg.addColorStop(0, '#0a0810');
    bg.addColorStop(1, '#120e18');
    ctx.fillStyle = bg;
    ctx.fillRect(-20, -20, this.w + 40, this.h + 40);

    this.drawDungeon(opts.dungeon, opts.time);
    this.drawChests(opts.chests);
    this.drawDrops(opts.drops, opts.time);

    // Depth-sort entities
    const sprites: { y: number; draw: () => void }[] = [];
    sprites.push({ y: opts.player.y, draw: () => this.drawPlayer(opts.player) });
    for (const e of opts.enemies) {
      if (e.dead && e.stateT > 1) continue;
      sprites.push({ y: e.y, draw: () => this.drawEnemy(e) });
    }
    if (opts.boss && !(opts.boss.dead && opts.boss.defeatedT > 3)) {
      sprites.push({ y: opts.boss.y, draw: () => this.drawBoss(opts.boss!) });
    }
    sprites.sort((a, b) => a.y - b.y);
    for (const s of sprites) s.draw();

    this.drawVfx(opts.vfx);
    this.drawLighting(opts.player, opts.dungeon, opts.boss, opts.time);
    ctx.restore();

    // HUD-ish room title is drawn by UI; controls here
    if (opts.showControls) this.drawTouchControls(opts.input, opts.player);
  }

  private drawDungeon(dungeon: Dungeon, time: number) {
    const step = 28;
    const entries = getTileEntries(dungeon);
    // Sort for painter's algorithm (iso)
    entries.sort((a, b) => (a.gx + a.gy) - (b.gx + b.gy));

    for (const { gx, gy, tile } of entries) {
      const wx = gx * step;
      const wy = gy * step;
      const p = this.s(wx, wy);
      // Culling
      if (p.x < -80 || p.x > this.w + 80 || p.y < -80 || p.y > this.h + 80) continue;
      this.drawTile(p.x, p.y, tile, gx, gy, time);
    }

    // Room ambient props via decor already; add torch lights markers
    for (const room of dungeon.rooms) {
      const torches = [
        { x: room.x + 40, y: room.y + 40 },
        { x: room.x + room.w - 40, y: room.y + 40 },
        { x: room.x + 40, y: room.y + room.h - 40 },
        { x: room.x + room.w - 40, y: room.y + room.h - 40 },
        { x: room.x + room.w * 0.5, y: room.y + 36 },
        { x: room.x + room.w * 0.5, y: room.y + room.h - 36 },
      ];
      for (const t of torches) {
        const p = this.s(t.x, t.y);
        if (p.x < -40 || p.x > this.w + 40 || p.y < -40 || p.y > this.h + 40) continue;
        this.drawTorch(p.x, p.y, time);
      }
      // Floor candles
      for (let i = 0; i < 3; i++) {
        const cx = room.x + room.w * (0.25 + i * 0.2);
        const cy = room.y + room.h * 0.72;
        const p = this.s(cx, cy);
        if (p.x < -20 || p.x > this.w + 20) continue;
        this.drawCandle(p.x, p.y, time + i);
      }
      // Ruined statues in boss/elite
      if (room.kind === 'boss' || room.kind === 'elite' || room.kind === 'entrance') {
        const st = this.s(room.x + room.w * 0.2, room.y + room.h * 0.3);
        this.drawStatue(st.x, st.y, room.kind === 'boss');
        if (room.kind === 'boss') {
          const st2 = this.s(room.x + room.w * 0.8, room.y + room.h * 0.3);
          this.drawStatue(st2.x, st2.y, true);
        }
      }
    }
  }

  private drawCandle(x: number, y: number, time: number) {
    const { ctx } = this;
    ctx.fillStyle = '#d8c8a0';
    ctx.fillRect(x - 2, y - 10, 4, 10);
    ctx.fillStyle = '#6a5040';
    ctx.beginPath();
    ctx.ellipse(x, y + 1, 5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    const flicker = 0.8 + Math.sin(time * 14) * 0.2;
    const g = ctx.createRadialGradient(x, y - 12, 0, x, y - 12, 14 * flicker);
    g.addColorStop(0, 'rgba(255,210,120,0.85)');
    g.addColorStop(1, 'rgba(255,100,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y - 12, 14 * flicker, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawTile(x: number, y: number, tile: Tile, gx: number, gy: number, _time: number) {
    const { ctx } = this;
    const hw = 30;
    const hh = 15;

    const diamond = () => {
      ctx.beginPath();
      ctx.moveTo(x, y - hh);
      ctx.lineTo(x + hw, y);
      ctx.lineTo(x, y + hh);
      ctx.lineTo(x - hw, y);
      ctx.closePath();
    };

    if (tile.kind === 'floor') {
      const base = 32 + (tile.variant % 3) * 5 + ((gx + gy) % 2) * 4;
      const grd = ctx.createLinearGradient(x - hw, y - hh, x + hw, y + hh);
      grd.addColorStop(0, `rgb(${base + 18},${base + 10},${base + 22})`);
      grd.addColorStop(0.5, `rgb(${base + 8},${base + 4},${base + 14})`);
      grd.addColorStop(1, `rgb(${base - 4},${base - 6},${base + 4})`);
      diamond();
      ctx.fillStyle = grd;
      ctx.fill();
      // mortar lines
      ctx.strokeStyle = 'rgba(8,6,12,0.45)';
      ctx.lineWidth = 1.2;
      diamond();
      ctx.stroke();
      // worn stone detail
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(x + ((gx * 7) % 9) - 4, y + ((gy * 5) % 5) - 1, 5, 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
      if (tile.variant === 2 || tile.variant === 4) {
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.moveTo(x - 10, y - 3);
        ctx.quadraticCurveTo(x - 2, y + 2, x + 9, y - 1);
        ctx.stroke();
      }
      // faint rune on some tiles
      if (tile.variant === 3) {
        ctx.strokeStyle = 'rgba(180,140,80,0.18)';
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, Math.PI * 2);
        ctx.moveTo(x, y - 5);
        ctx.lineTo(x, y + 5);
        ctx.stroke();
      }
    } else if (tile.kind === 'wall') {
      const h = 34 + (tile.variant % 2) * 6;
      // top
      diamond();
      const topG = ctx.createLinearGradient(x, y - hh, x, y + hh);
      topG.addColorStop(0, '#3a3348');
      topG.addColorStop(1, '#262030');
      ctx.fillStyle = topG;
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,100,70,0.2)';
      ctx.lineWidth = 1;
      diamond();
      ctx.stroke();
      // left face
      ctx.beginPath();
      ctx.moveTo(x - hw, y);
      ctx.lineTo(x, y + hh);
      ctx.lineTo(x, y + hh + h);
      ctx.lineTo(x - hw, y + h);
      ctx.closePath();
      ctx.fillStyle = '#141018';
      ctx.fill();
      // right face
      ctx.beginPath();
      ctx.moveTo(x + hw, y);
      ctx.lineTo(x, y + hh);
      ctx.lineTo(x, y + hh + h);
      ctx.lineTo(x + hw, y + h);
      ctx.closePath();
      ctx.fillStyle = '#1e1826';
      ctx.fill();
      // brick seams
      ctx.strokeStyle = 'rgba(90,70,50,0.2)';
      ctx.beginPath();
      ctx.moveTo(x - hw + 6, y + 8);
      ctx.lineTo(x - 4, y + hh + 4);
      ctx.moveTo(x + 4, y + hh + 10);
      ctx.lineTo(x + hw - 6, y + 12);
      ctx.stroke();
    } else if (tile.kind === 'pit') {
      diamond();
      const pit = ctx.createRadialGradient(x, y, 2, x, y, hw);
      pit.addColorStop(0, '#000');
      pit.addColorStop(1, '#1a1018');
      ctx.fillStyle = pit;
      ctx.fill();
      ctx.strokeStyle = 'rgba(80,40,40,0.55)';
      diamond();
      ctx.stroke();
    } else if (tile.kind === 'decor') {
      diamond();
      ctx.fillStyle = '#2a2434';
      ctx.fill();
      // ornate pillar
      ctx.fillStyle = '#2e2838';
      ctx.beginPath();
      ctx.ellipse(x, y + 2, 14, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      const shaft = ctx.createLinearGradient(x - 8, y, x + 8, y);
      shaft.addColorStop(0, '#2a2438');
      shaft.addColorStop(0.5, '#5a5068');
      shaft.addColorStop(1, '#2a2438');
      ctx.fillStyle = shaft;
      ctx.fillRect(x - 8, y - 52, 16, 54);
      // capital
      ctx.fillStyle = '#6a5e78';
      ctx.fillRect(x - 12, y - 56, 24, 6);
      ctx.beginPath();
      ctx.ellipse(x, y - 56, 12, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      // carved bands
      ctx.strokeStyle = 'rgba(196,165,116,0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x - 8, y - 40, 16, 4);
      ctx.strokeRect(x - 8, y - 20, 16, 4);
      // hanging chain
      ctx.strokeStyle = 'rgba(170,150,120,0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + 10, y - 50);
      for (let i = 0; i < 5; i++) {
        ctx.quadraticCurveTo(x + 14 + (i % 2) * -3, y - 42 + i * 7, x + 10, y - 38 + i * 7);
      }
      ctx.stroke();
      // bone fragment at base
      ctx.strokeStyle = '#b8aea0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 16, y + 4);
      ctx.quadraticCurveTo(x - 10, y, x - 4, y + 5);
      ctx.stroke();
    }
  }

  private drawTorch(x: number, y: number, time: number) {
    const { ctx } = this;
    ctx.fillStyle = '#2a2218';
    ctx.fillRect(x - 2, y - 18, 4, 18);
    const flicker = 0.85 + Math.sin(time * 12 + x) * 0.15;
    const grd = ctx.createRadialGradient(x, y - 22, 1, x, y - 22, 28 * flicker);
    grd.addColorStop(0, 'rgba(255,200,80,0.9)');
    grd.addColorStop(0.3, 'rgba(255,120,40,0.35)');
    grd.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(x, y - 22, 28 * flicker, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffcc66';
    ctx.beginPath();
    ctx.ellipse(x, y - 22, 3, 5 * flicker, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawStatue(x: number, y: number, grand: boolean) {
    const { ctx } = this;
    const h = grand ? 56 : 40;
    ctx.fillStyle = '#3a3545';
    ctx.beginPath();
    ctx.ellipse(x, y, 14, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a4558';
    ctx.fillRect(x - 8, y - h, 16, h);
    ctx.fillStyle = '#5a5470';
    ctx.beginPath();
    ctx.arc(x, y - h - 6, 10, 0, Math.PI * 2);
    ctx.fill();
    if (grand) {
      // crown remnant
      ctx.fillStyle = '#8a7040';
      ctx.fillRect(x - 8, y - h - 16, 16, 4);
      ctx.fillRect(x - 8, y - h - 22, 3, 6);
      ctx.fillRect(x + 5, y - h - 22, 3, 6);
      ctx.fillRect(x - 1.5, y - h - 24, 3, 8);
    }
  }

  private drawPlayer(p: Player) {
    const { ctx } = this;
    const s = this.s(p.x, p.y);
    const facing = p.facing;
    const bob = Math.sin(p.animT * (p.state === 'dodge' ? 20 : 8)) * (lenMove(p) > 20 ? 2 : 0);
    const y = s.y + bob;
    const x = s.x;
    const sc = 1.25;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.translate(-x, -y);

    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(x, s.y + 10, 18, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    if (p.dodgeIFrames > 0) ctx.globalAlpha = 0.55 + Math.sin(p.animT * 40) * 0.2;

    const flash = p.hitFlash > 0;
    const steel = flash ? '#ffffff' : '#6a7588';
    const steelDark = flash ? '#dde' : '#3a4458';
    const cloth = flash ? '#ffe0e0' : '#1e2430';
    const skin = flash ? '#fff' : '#c9a88a';
    const gold = '#c4a574';

    // Cape
    ctx.fillStyle = '#2a1520';
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 30);
    ctx.quadraticCurveTo(x - 22, y - 10, x - 14, y + 6);
    ctx.lineTo(x + 4, y - 8);
    ctx.closePath();
    ctx.fill();

    // Legs / greaves
    ctx.fillStyle = steelDark;
    ctx.beginPath();
    ctx.roundRect(x - 9, y - 8, 7, 16, 2);
    ctx.roundRect(x + 2, y - 8, 7, 16, 2);
    ctx.fill();
    ctx.fillStyle = gold;
    ctx.fillRect(x - 9, y + 2, 7, 2);
    ctx.fillRect(x + 2, y + 2, 7, 2);

    // Torso plate
    const plate = ctx.createLinearGradient(x - 12, y - 36, x + 12, y - 8);
    plate.addColorStop(0, steel);
    plate.addColorStop(0.5, steelDark);
    plate.addColorStop(1, '#2a3344');
    ctx.fillStyle = plate;
    ctx.beginPath();
    ctx.moveTo(x - 12, y - 32);
    ctx.lineTo(x + 12, y - 32);
    ctx.lineTo(x + 14, y - 12);
    ctx.lineTo(x + 8, y - 6);
    ctx.lineTo(x - 8, y - 6);
    ctx.lineTo(x - 14, y - 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = gold;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Chest crest
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(x, y - 28);
    ctx.lineTo(x + 5, y - 20);
    ctx.lineTo(x, y - 14);
    ctx.lineTo(x - 5, y - 20);
    ctx.closePath();
    ctx.fill();

    // Pauldrons
    ctx.fillStyle = steel;
    ctx.beginPath();
    ctx.ellipse(x - 13, y - 28, 7, 5, -0.4, 0, Math.PI * 2);
    ctx.ellipse(x + 13, y - 28, 7, 5, 0.4, 0, Math.PI * 2);
    ctx.fill();

    // Head + helm
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(x, y - 42, 8, 0, Math.PI * 2);
    ctx.fill();
    const helm = ctx.createLinearGradient(x, y - 56, x, y - 36);
    helm.addColorStop(0, '#8a95a8');
    helm.addColorStop(1, steelDark);
    ctx.fillStyle = helm;
    ctx.beginPath();
    ctx.arc(x, y - 44, 10, Math.PI * 1.05, Math.PI * 1.95);
    ctx.lineTo(x + 10, y - 38);
    ctx.lineTo(x - 10, y - 38);
    ctx.closePath();
    ctx.fill();
    // Visor slit
    ctx.fillStyle = '#0a0810';
    ctx.fillRect(x - 7, y - 44, 14, 3);
    // Crest
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.moveTo(x - 2, y - 52);
    ctx.lineTo(x, y - 64);
    ctx.lineTo(x + 2, y - 52);
    ctx.fill();
    ctx.fillRect(x - 11, y - 40, 22, 2);

    // Scarf / cloth under helm
    ctx.fillStyle = cloth;
    ctx.fillRect(x - 6, y - 36, 12, 4);

    this.drawWeapon(x, y - 22, facing, p);

    if (p.blocking) {
      // Shield
      ctx.save();
      ctx.translate(x - Math.cos(facing) * 10, y - 18 - Math.sin(facing) * 6);
      ctx.fillStyle = '#3a4558';
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = gold;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = gold;
      ctx.fillRect(-2, -6, 4, 12);
      ctx.restore();
      ctx.strokeStyle = 'rgba(180,200,255,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y - 20, 26, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (p.parryWindow > 0 && p.blocking) {
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y - 20, 28, 0, Math.PI * 2);
      ctx.stroke();
    }

    if ((p.state === 'attack' || p.state === 'heavy' || p.state === 'ability') && p.attackPhase === 'windup' && p.currentStage) {
      this.drawArc(x, s.y, facing, p.currentStage.range * 0.7, p.currentStage.arc, 'rgba(255,220,150,0.15)');
    }
    if (p.attackPhase === 'active' && p.currentStage) {
      this.drawArc(x, s.y, facing, p.currentStage.range * 0.75, p.currentStage.arc, 'rgba(255,180,80,0.22)');
    }

    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawWeapon(x: number, y: number, facing: number, p: Player) {
    const { ctx } = this;
    const w = WEAPONS[p.weapon]!;
    let swing = 0;
    if (p.attackPhase === 'active') swing = 1.2;
    else if (p.attackPhase === 'windup') swing = -0.6;
    else if (p.attackPhase === 'recovery') swing = 0.3;
    const ang = facing + swing - 0.4;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);

    if (p.weapon === 'sword') {
      ctx.fillStyle = '#2a2a32';
      ctx.fillRect(-2, -4, 4, 14);
      const grd = ctx.createLinearGradient(0, -36, 0, 0);
      grd.addColorStop(0, '#e8eef8');
      grd.addColorStop(1, '#8a9aaa');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.moveTo(0, -40);
      ctx.lineTo(4, -8);
      ctx.lineTo(-4, -8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c4a574';
      ctx.fillRect(-6, -8, 12, 3);
    } else if (p.weapon === 'greatsword') {
      ctx.fillStyle = '#1a1a22';
      ctx.fillRect(-3, -6, 6, 20);
      const grd = ctx.createLinearGradient(0, -56, 0, 0);
      grd.addColorStop(0, '#d0d8e8');
      grd.addColorStop(0.5, '#6a7388');
      grd.addColorStop(1, '#3a4050');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.moveTo(0, -58);
      ctx.lineTo(7, -10);
      ctx.lineTo(-7, -10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#8a7040';
      ctx.fillRect(-10, -12, 20, 4);
    } else {
      // daggers — dual
      ctx.fillStyle = '#c0c8d8';
      ctx.beginPath();
      ctx.moveTo(6, -22);
      ctx.lineTo(9, -4);
      ctx.lineTo(3, -4);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-8, -18);
      ctx.lineTo(-5, -2);
      ctx.lineTo(-11, -2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#4a2030';
      ctx.fillRect(4, -4, 4, 8);
      ctx.fillRect(-10, -2, 4, 8);
    }

    // Trail glow during active
    if (p.attackPhase === 'active') {
      ctx.strokeStyle = w.type === 'daggers' ? 'rgba(180,120,255,0.45)' : 'rgba(200,220,255,0.4)';
      ctx.lineWidth = w.type === 'greatsword' ? 6 : 3;
      ctx.beginPath();
      ctx.arc(0, 0, w.type === 'greatsword' ? 40 : 28, -2.2, -0.3);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawEnemy(e: Enemy) {
    const { ctx } = this;
    const s = this.s(e.x, e.y);
    if (e.dead) {
      ctx.globalAlpha = Math.max(0, 1 - (e as Enemy & { deathFade?: number }).animT * 0.5);
    }
    const flash = e.hitFlash > 0;
    const bob = Math.sin(e.animT * 6) * 1;

    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + 6, e.radius * 0.9, e.radius * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();

    // Telegraph
    if (e.state === 'attack' && e.attackPhase === 'windup') {
      const prog = e.telegraphProgress();
      const col = `rgba(255,80,60,${0.1 + prog * 0.25})`;
      this.drawArc(s.x, s.y, e.facing, e.attackActiveRange * 0.7, e.attackArc, col);
      // Warning glyph
      ctx.fillStyle = `rgba(255,100,80,${0.5 + prog * 0.5})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y - e.radius - 28, 4 + prog * 3, 0, Math.PI * 2);
      ctx.fill();
    }

    if (e.type === 'skeleton') this.drawSkeleton(s.x, s.y + bob, e, flash);
    else if (e.type === 'assassin') this.drawAssassin(s.x, s.y + bob, e, flash);
    else this.drawGuardian(s.x, s.y + bob, e, flash);

    // HP bar
    if (!e.dead && e.hp < e.maxHp) {
      const bw = 28;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(s.x - bw / 2, s.y - e.radius - 22, bw, 4);
      ctx.fillStyle = '#c23b4a';
      ctx.fillRect(s.x - bw / 2, s.y - e.radius - 22, bw * (e.hp / e.maxHp), 4);
    }

    ctx.globalAlpha = 1;
  }

  private drawSkeleton(x: number, y: number, e: Enemy, flash: boolean) {
    const { ctx } = this;
    const bone = flash ? '#fff' : '#d8d0c0';
    const shade = flash ? '#eee' : '#9a9080';
    // Legs
    ctx.strokeStyle = bone;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 5, y - 8);
    ctx.lineTo(x - 7, y + 6);
    ctx.moveTo(x + 5, y - 8);
    ctx.lineTo(x + 7, y + 6);
    ctx.stroke();
    // Pelvis / ribs
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.ellipse(x, y - 12, 9, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = bone;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(x - 7, y - 28 + i * 4);
      ctx.quadraticCurveTo(x, y - 26 + i * 4, x + 7, y - 28 + i * 4);
      ctx.stroke();
    }
    // Spine
    ctx.beginPath();
    ctx.moveTo(x, y - 30);
    ctx.lineTo(x, y - 12);
    ctx.stroke();
    // Skull
    ctx.fillStyle = bone;
    ctx.beginPath();
    ctx.arc(x, y - 38, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a0808';
    ctx.beginPath();
    ctx.ellipse(x - 3.5, y - 39, 2.2, 2.8, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 3.5, y - 39, 2.2, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade;
    ctx.fillRect(x - 4, y - 33, 8, 2);
    // Rusty sword + buckler remnant
    ctx.save();
    ctx.translate(x, y - 18);
    ctx.rotate(e.facing);
    ctx.fillStyle = '#6a5848';
    ctx.fillRect(6, -2, 26, 4);
    ctx.fillStyle = '#c4a574';
    ctx.fillRect(6, -5, 4, 10);
    ctx.fillStyle = '#4a5568';
    ctx.beginPath();
    ctx.arc(-8, 2, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawAssassin(x: number, y: number, e: Enemy, flash: boolean) {
    const { ctx } = this;
    const body = flash ? '#fff' : '#1a1c28';
    const accent = flash ? '#e0c0ff' : '#7a40b0';
    // Cloak
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 34);
    ctx.quadraticCurveTo(x - 20, y - 10, x - 8, y + 6);
    ctx.lineTo(x + 8, y + 6);
    ctx.quadraticCurveTo(x + 18, y - 10, x + 10, y - 34);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1;
    ctx.stroke();
    // Body
    ctx.fillStyle = '#2a2038';
    ctx.beginPath();
    ctx.roundRect(x - 7, y - 28, 14, 22, 4);
    ctx.fill();
    // Hooded head
    ctx.fillStyle = '#12101a';
    ctx.beginPath();
    ctx.arc(x, y - 36, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 34);
    ctx.quadraticCurveTo(x, y - 52, x + 10, y - 34);
    ctx.quadraticCurveTo(x, y - 30, x - 10, y - 34);
    ctx.fill();
    // Glowing eyes
    ctx.fillStyle = '#d080ff';
    ctx.shadowColor = '#a040ff';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(x - 3, y - 37, 1.5, 0, Math.PI * 2);
    ctx.arc(x + 3, y - 37, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    // Twin curved blades
    ctx.save();
    ctx.translate(x, y - 18);
    ctx.rotate(e.facing);
    ctx.fillStyle = '#e8d0ff';
    ctx.beginPath();
    ctx.moveTo(8, -8);
    ctx.quadraticCurveTo(28, -14, 32, -4);
    ctx.quadraticCurveTo(18, -6, 8, -4);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(8, 8);
    ctx.quadraticCurveTo(26, 14, 30, 4);
    ctx.quadraticCurveTo(16, 6, 8, 4);
    ctx.fill();
    ctx.restore();
  }

  private drawGuardian(x: number, y: number, e: Enemy, flash: boolean) {
    const { ctx } = this;
    const plate = flash ? '#fff' : '#4a5568';
    const dark = flash ? '#ccd' : '#2a303c';
    // Massive armored bulk
    const g = ctx.createLinearGradient(x - 16, y - 40, x + 16, y);
    g.addColorStop(0, plate);
    g.addColorStop(1, dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - 16, y - 36);
    ctx.lineTo(x + 16, y - 36);
    ctx.lineTo(x + 18, y - 8);
    ctx.lineTo(x + 12, y + 4);
    ctx.lineTo(x - 12, y + 4);
    ctx.lineTo(x - 18, y - 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c4a574';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Rivets
    ctx.fillStyle = '#c4a574';
    for (const [ox, oy] of [[-10, -28], [10, -28], [-10, -16], [10, -16]] as const) {
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Helm
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(x, y - 46, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = plate;
    ctx.beginPath();
    ctx.arc(x, y - 48, 11, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#0a0810';
    ctx.fillRect(x - 8, y - 48, 16, 4);
    // Horns
    ctx.fillStyle = '#c4a574';
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 52);
    ctx.lineTo(x - 20, y - 68);
    ctx.lineTo(x - 4, y - 54);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 10, y - 52);
    ctx.lineTo(x + 20, y - 68);
    ctx.lineTo(x + 4, y - 54);
    ctx.fill();
    // Tower mace
    ctx.save();
    ctx.translate(x, y - 20);
    ctx.rotate(e.facing);
    ctx.fillStyle = '#2a2020';
    ctx.fillRect(10, -4, 28, 8);
    ctx.fillStyle = '#6a5a4a';
    ctx.beginPath();
    ctx.moveTo(38, -12);
    ctx.lineTo(52, -8);
    ctx.lineTo(52, 8);
    ctx.lineTo(38, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a7040';
    ctx.fillRect(40, -6, 8, 12);
    ctx.restore();
  }

  private drawBoss(b: BoneKing) {
    const { ctx } = this;
    const s = this.s(b.x, b.y);
    const phase2 = b.phase === 2;
    const flash = b.hitFlash > 0 || b.crownFlash > 0;
    const pulse = 1 + Math.sin(b.animT * (phase2 ? 8 : 3)) * 0.03;

    // Aura
    const aura = ctx.createRadialGradient(s.x, s.y, 10, s.x, s.y, 70 * pulse);
    aura.addColorStop(0, phase2 ? 'rgba(180,40,40,0.35)' : 'rgba(100,70,40,0.25)');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 70 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + 10, 28, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Telegraph
    if (b.state === 'attack' && b.attackPhase === 'windup') {
      const prog = b.telegraphProgress();
      this.drawArc(s.x, s.y, b.facing, b.attackActiveRange * 0.72, b.attackArc, `rgba(255,60,40,${0.12 + prog * 0.3})`);
    }

    // Shockwaves
    for (const sw of b.shockwaves) {
      const p = this.s(sw.x, sw.y);
      ctx.strokeStyle = `rgba(255,160,80,${sw.life * 2})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      // approximate iso circle
      ctx.ellipse(p.x, p.y, sw.radius, sw.radius * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Body — massive skeletal king
    const body = flash ? '#ffffff' : phase2 ? '#d4c4b0' : '#c8bca8';
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.roundRect(s.x - 16 * pulse, s.y - 40, 32 * pulse, 36, 4);
    ctx.fill();

    // Corrupted armor
    ctx.fillStyle = phase2 ? '#4a1520' : '#3a3548';
    ctx.fillRect(s.x - 18, s.y - 38, 36, 12);
    ctx.fillRect(s.x - 14, s.y - 20, 28, 8);
    ctx.strokeStyle = phase2 ? '#ff4060' : '#c4a574';
    ctx.lineWidth = 2;
    ctx.strokeRect(s.x - 18, s.y - 38, 36, 12);

    // Head
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(s.x, s.y - 52, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = phase2 ? '#ff2040' : '#1a0808';
    ctx.beginPath();
    ctx.ellipse(s.x - 5, s.y - 54, 3, 4, 0, 0, Math.PI * 2);
    ctx.ellipse(s.x + 5, s.y - 54, 3, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crown
    ctx.fillStyle = phase2 ? '#ff4060' : '#d4af37';
    ctx.fillRect(s.x - 14, s.y - 66, 28, 5);
    for (let i = -2; i <= 2; i++) {
      ctx.fillRect(s.x + i * 6 - 2, s.y - 66 - (i === 0 ? 14 : 8), 4, i === 0 ? 14 : 8);
    }
    if (phase2) {
      ctx.fillStyle = 'rgba(255,40,60,0.5)';
      ctx.beginPath();
      ctx.arc(s.x, s.y - 78, 6 + Math.sin(b.animT * 10) * 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Massive weapon
    ctx.save();
    ctx.translate(s.x, s.y - 24);
    ctx.rotate(b.facing + (b.attackPhase === 'active' ? 1 : b.attackPhase === 'windup' ? -0.8 : 0));
    ctx.fillStyle = '#2a2030';
    ctx.fillRect(10, -4, 50, 8);
    ctx.fillStyle = phase2 ? '#8a2030' : '#5a5040';
    ctx.beginPath();
    ctx.moveTo(60, 0);
    ctx.lineTo(78, -14);
    ctx.lineTo(85, 0);
    ctx.lineTo(78, 14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Transform vortex
    if (b.transformT > 0) {
      ctx.strokeStyle = `rgba(255,50,50,${b.transformT / 2})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(s.x, s.y - 30, 40 + (2 - b.transformT) * 40, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (b.introT > 0) {
      ctx.fillStyle = `rgba(212,175,55,${Math.min(1, b.introT)})`;
      ctx.font = 'bold 18px Cinzel, Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('THE BONE KING', s.x, s.y - 100);
    }
  }

  private drawArc(x: number, y: number, facing: number, range: number, arc: number, color: string) {
    const { ctx } = this;
    // Approximate in screen space (not true iso) for readability
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, range, facing - arc / 2, facing + arc / 2);
    ctx.closePath();
    ctx.fill();
  }

  private drawChests(chests: { x: number; y: number; opened: boolean }[]) {
    const { ctx } = this;
    for (const c of chests) {
      const s = this.s(c.x, c.y);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + 6, 14, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c.opened ? '#3a3020' : '#8a6a30';
      ctx.fillRect(s.x - 12, s.y - 10, 24, 14);
      ctx.fillStyle = c.opened ? '#2a2010' : '#c4a574';
      ctx.fillRect(s.x - 12, s.y - 16, 24, 8);
      if (!c.opened) {
        ctx.fillStyle = '#ffd700';
        ctx.fillRect(s.x - 2, s.y - 12, 4, 6);
        const g = ctx.createRadialGradient(s.x, s.y - 8, 2, s.x, s.y - 8, 20);
        g.addColorStop(0, 'rgba(255,200,80,0.25)');
        g.addColorStop(1, 'rgba(255,200,80,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(s.x, s.y - 8, 20, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawDrops(drops: WorldDrop[], time: number) {
    const { ctx } = this;
    for (const d of drops) {
      const s = this.s(d.x, d.y);
      const bob = Math.sin(d.bob + time * 3) * 4;
      let col = '#9aa3b2';
      let label = '';
      if (d.kind === 'gear' && d.item) {
        col = RARITY_COLOR[d.item.rarity];
        label = d.item.rarity === 'legendary' ? '★' : d.item.rarity === 'rare' ? '◆' : '■';
      } else if (d.kind === 'gold') {
        col = '#ffd700';
        label = '◈';
      } else if (d.kind === 'potion') {
        col = '#e05070';
        label = '+';
      }
      const pulse = 18 + Math.sin(time * 5 + d.bob) * 3;
      const g = ctx.createRadialGradient(s.x, s.y + bob, 2, s.x, s.y + bob, pulse + 8);
      g.addColorStop(0, col);
      g.addColorStop(0.45, col + '88');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y + bob, pulse + 8, 0, Math.PI * 2);
      ctx.fill();

      if (d.kind === 'potion') {
        ctx.fillStyle = '#8a2030';
        ctx.beginPath();
        ctx.roundRect(s.x - 6, s.y - 10 + bob, 12, 16, 3);
        ctx.fill();
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(s.x - 5, s.y - 4 + bob, 10, 8, 2);
        ctx.fill();
        ctx.fillStyle = '#c4a574';
        ctx.fillRect(s.x - 3, s.y - 12 + bob, 6, 3);
      } else if (d.kind === 'gold') {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(s.x, s.y + bob, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff6c0';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(s.x - 8, s.y - 8 + bob, 16, 16, 3);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      if (label) {
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 10px Cinzel, Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, s.x, s.y + bob + (d.kind === 'potion' ? 2 : 0));
      }

      // Nameplate for gear so loot is obvious
      if (d.kind === 'gear' && d.item) {
        ctx.font = '10px Cinzel, Georgia, serif';
        ctx.fillStyle = col;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(d.item.name, s.x, s.y + bob - 14);
      }
    }
  }

  private drawVfx(vfx: VFX) {
    const { ctx } = this;
    for (const tr of vfx.trails) {
      const s = this.s(tr.x, tr.y);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(tr.angle);
      ctx.globalAlpha = tr.life * 4;
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = tr.width * tr.life * 8;
      ctx.beginPath();
      ctx.arc(0, 0, 24, -1, 0.5);
      ctx.stroke();
      ctx.restore();
    }
    for (const f of vfx.flashes) {
      const s = this.s(f.x, f.y);
      ctx.globalAlpha = f.life / f.max;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, f.r * (1 - f.life / f.max + 0.5), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    for (const r of vfx.rings) {
      const s = this.s(r.x, r.y);
      const t = 1 - r.life / r.max;
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3 * (1 - t);
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, r.r * t * 1.5 + 10, (r.r * t * 1.5 + 10) * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    for (const p of vfx.particles) {
      const s = this.s(p.x, p.y);
      ctx.globalAlpha = p.fade ? p.life / p.maxLife : 1;
      if (p.glow) {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, p.size * 2, 0, Math.PI * 2);
        ctx.globalAlpha *= 0.35;
        ctx.fill();
        ctx.globalAlpha = p.fade ? p.life / p.maxLife : 1;
      }
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    for (const t of vfx.texts) {
      const s = this.s(t.x, t.y);
      ctx.globalAlpha = Math.min(1, t.life * 2);
      ctx.font = `bold ${Math.round(14 * t.scale)}px Cinzel, Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 3;
      ctx.strokeText(t.text, s.x, s.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, s.x, s.y);
      ctx.globalAlpha = 1;
    }
  }

  private drawLighting(player: Player, dungeon: Dungeon, boss: BoneKing | null, time: number) {
    const { lightCtx } = this;
    const w = this.w;
    const h = this.h;
    lightCtx.clearRect(0, 0, w, h);
    lightCtx.fillStyle = 'rgba(8,5,14,0.58)';
    lightCtx.fillRect(0, 0, w, h);
    lightCtx.globalCompositeOperation = 'destination-out';

    const punch = (wx: number, wy: number, r: number, a: number) => {
      const s = this.s(wx, wy);
      const g = lightCtx.createRadialGradient(s.x, s.y, r * 0.08, s.x, s.y, r);
      g.addColorStop(0, `rgba(0,0,0,${a})`);
      g.addColorStop(0.55, `rgba(0,0,0,${a * 0.55})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = g;
      lightCtx.beginPath();
      lightCtx.arc(s.x, s.y, r, 0, Math.PI * 2);
      lightCtx.fill();
    };

    punch(player.x, player.y, 200, 0.92);
    for (const room of dungeon.rooms) {
      const torches = [
        { x: room.x + 40, y: room.y + 40 },
        { x: room.x + room.w - 40, y: room.y + 40 },
        { x: room.x + 40, y: room.y + room.h - 40 },
        { x: room.x + room.w - 40, y: room.y + room.h - 40 },
      ];
      for (const t of torches) {
        const flicker = 0.75 + Math.sin(time * 9 + t.x * 0.01) * 0.1;
        punch(t.x, t.y, 90 * flicker, 0.7);
      }
    }
    if (boss && !boss.dead) {
      punch(boss.x, boss.y, boss.phase === 2 ? 140 : 100, 0.55);
    }

    lightCtx.globalCompositeOperation = 'source-over';
    this.ctx.drawImage(this.lightCanvas, 0, 0);
  }

  drawTouchControls(input: Input, player: Player) {
    const { ctx } = this;
    const layout = input.getButtonLayout();
    // Joystick
    const j = layout.joy;
    ctx.fillStyle = 'rgba(20,16,28,0.45)';
    ctx.beginPath();
    ctx.arc(j.x, j.y, j.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(180,160,120,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    let knobX = j.x;
    let knobY = j.y;
    if (input.joyActive) {
      const dx = input.joyKnob.x - input.joyOrigin.x;
      const dy = input.joyKnob.y - input.joyOrigin.y;
      const m = Math.hypot(dx, dy) || 1;
      const c = Math.min(m, 48);
      knobX = j.x + (dx / m) * c;
      knobY = j.y + (dy / m) * c;
    }
    ctx.fillStyle = 'rgba(200,180,140,0.55)';
    ctx.beginPath();
    ctx.arc(knobX, knobY, 22, 0, Math.PI * 2);
    ctx.fill();

    const btn = (
      b: { x: number; y: number; r: number },
      label: string,
      color: string,
      cd = 0,
    ) => {
      ctx.fillStyle = 'rgba(16,12,22,0.55)';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
      if (cd > 0) {
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.arc(b.x, b.y, b.r, -Math.PI / 2, -Math.PI / 2 + cd * Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#e8e0d0';
      ctx.font = 'bold 11px Cinzel, Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, b.x, b.y);
    };

    const w = WEAPONS[player.weapon]!;
    btn(layout.attack, 'ATK', 'rgba(220,200,160,0.7)');
    btn(layout.heavy, 'HVY', 'rgba(200,120,80,0.7)');
    btn(layout.dodge, 'DODGE', 'rgba(120,180,220,0.7)');
    btn(layout.ability, w.abilityName.slice(0, 4).toUpperCase(), 'rgba(180,140,255,0.7)', player.abilityCd / w.abilityCooldown);
    btn(layout.block, 'BLOCK', player.blocking ? 'rgba(255,255,255,0.9)' : 'rgba(140,160,200,0.7)');
    if (layout.potion) btn(layout.potion, 'HP', 'rgba(224,80,112,0.85)');
  }
}

function lenMove(p: Player) {
  return Math.hypot(p.vx, p.vy);
}
