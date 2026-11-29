import { AudioManager } from './audio/AudioManager';
import { WEAPONS } from './constants';
import { Input } from './engine/Input';
import { Renderer } from './engine/Renderer';
import { dist, rand } from './engine/math';
import { BoneKing, createBossAdds } from './entities/Boss';
import { Enemy } from './entities/Enemy';
import { Player } from './entities/Player';
import { applyUpgrade, bossLoot, generateItem, starterWeapon } from './items/ItemGen';
import { computeStats, grantXp, xpForKill } from './items/Stats';
import { findItem, loadSave, persistSave, resetSave } from './save/SaveSystem';
import type { Attributes, EquipSlot, GameScreen, ItemDef, SaveData, WeaponType } from './types';
import { UI } from './ui/UI';
import { VFX } from './vfx/Particles';
import {
  buildDungeon,
  isBlocked,
  roomAt,
  spawnBoss,
  spawnRoomEnemies,
  type Dungeon,
} from './world/Dungeon';

export class Game {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  save: SaveData;
  audio: AudioManager;
  input: Input;
  renderer: Renderer;
  ui: UI;
  vfx = new VFX();

  player: Player | null = null;
  enemies: Enemy[] = [];
  boss: BoneKing | null = null;
  dungeon: Dungeon | null = null;
  drops: { x: number; y: number; item: ItemDef; life: number }[] = [];
  spawnedRooms = new Set<number>();
  difficulty = 1;
  runGold = 0;
  runScraps = 0;
  runStart = 0;
  pendingLoot: ItemDef[] = [];
  screen: GameScreen = 'boot';
  time = 0;
  lastRoomName = '';
  godMode = false;
  private lastTs = 0;
  private autoSaveT = 0;
  private lastGearKey = '';

  constructor(root: HTMLElement) {
    this.root = root;
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'game-canvas';
    this.canvas.tabIndex = 0;
    root.appendChild(this.canvas);
    this.canvas.focus();
    root.addEventListener('pointerdown', () => this.canvas.focus());

    this.save = loadSave();
    this.ensureStarter();
    this.audio = new AudioManager(this.save.settings);
    this.input = new Input(this.canvas);
    this.renderer = new Renderer(this.canvas);
    this.ui = new UI(root, this.save);
    this.wireUI();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 200));

    // Unlock audio on first gesture
    const unlock = () => {
      void this.audio.unlock();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);

    this.setScreen('main');
    this.loop(0);
  }

  private ensureStarter() {
    if (this.save.inventory.length === 0) {
      const w = starterWeapon();
      this.save.inventory.push(w);
      this.save.equipped.weapon = w.id;
      const body = generateItem({ slot: 'body', level: 1, rarity: 'common' });
      this.save.inventory.push(body);
      this.save.equipped.body = body.id;
      persistSave(this.save);
    } else if (!this.save.equipped.body) {
      // Older saves: auto-equip first body piece if present
      const body = this.save.inventory.find((i) => i.slot === 'body');
      if (body) {
        this.save.equipped.body = body.id;
        persistSave(this.save);
      }
    }
  }

  private wireUI() {
    this.ui.setCallbacks({
      onStartRun: (d) => this.startRun(d),
      onAllocate: (k) => this.allocate(k),
      onEquip: (id) => this.equip(id),
      onUnequip: (slot) => this.unequip(slot),
      onSell: (id) => this.sell(id),
      onSalvage: (id) => this.salvage(id),
      onUpgrade: (id) => this.upgrade(id),
      onSetWeapon: (w) => this.setWeaponType(w),
      onNavigate: (s) => this.setScreen(s),
      onResume: () => this.setScreen('playing'),
      onRetry: () => this.startRun(this.difficulty),
      onQuitToMenu: () => {
        this.commitRunCurrency();
        this.setScreen('main');
      },
      onSettings: (key, value) => {
        this.save.settings[key] = value;
        this.audio.setSettings(this.save.settings);
        persistSave(this.save);
        this.ui.updateSave(this.save);
      },
      onToggle: (key, value) => {
        this.save.settings[key] = value;
        persistSave(this.save);
        this.ui.updateSave(this.save);
      },
      onResetSave: () => {
        this.save = resetSave();
        this.ensureStarter();
        this.ui.updateSave(this.save);
        this.audio.setSettings(this.save.settings);
        this.setScreen('main');
      },
    });
  }

  private resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.resize(w, h);
    this.input.resize(w, h);
  }

  setScreen(screen: GameScreen) {
    this.screen = screen;
    this.ui.updateSave(this.save);
    this.ui.setScreen(screen);
    if (screen === 'main') this.audio.setBossMusic(false);
  }

  private startRun(difficulty: number) {
    void this.audio.unlock();
    this.difficulty = difficulty;
    this.dungeon = buildDungeon(difficulty);
    this.enemies = [];
    this.boss = null;
    this.drops = [];
    this.spawnedRooms = new Set();
    this.runGold = 0;
    this.runScraps = 0;
    this.pendingLoot = [];
    this.runStart = performance.now();
    this.vfx = new VFX();
    this.save.totalRuns += 1;

    const stats = computeStats(this.save);
    const weaponItem = findItem(this.save, this.save.equipped.weapon);
    const weapon: WeaponType = weaponItem?.weaponType ?? 'sword';
    const params = new URLSearchParams(location.search);
    const skipBoss = params.has('boss');
    this.godMode = params.has('god');
    const start = skipBoss
      ? {
          x: this.dungeon.rooms[4]!.x + this.dungeon.rooms[4]!.w * 0.3,
          y: this.dungeon.rooms[4]!.y + this.dungeon.rooms[4]!.h * 0.55,
        }
      : this.dungeon.start;
    this.player = new Player(start.x, start.y, stats, weapon);
    this.player.invuln = skipBoss ? 0 : 1.25;
    this.renderer.camX = this.player.x;
    this.renderer.camY = this.player.y;
    this.lastGearKey = '';

    if (skipBoss) {
      this.populateRoom(4);
      this.player.hp = this.player.maxHp;
    } else {
      this.populateRoom(0);
    }
    persistSave(this.save);
    this.setScreen('playing');
    this.audio.startMusic(skipBoss);
  }

  private populateRoom(roomId: number) {
    if (!this.dungeon || this.spawnedRooms.has(roomId)) return;
    this.spawnedRooms.add(roomId);
    const room = this.dungeon.rooms[roomId];
    if (!room) return;
    if (room.kind === 'boss') {
      this.boss = spawnBoss(this.dungeon);
      this.audio.bossRoar();
      this.audio.setBossMusic(true);
    } else {
      this.enemies.push(...spawnRoomEnemies(this.dungeon, roomId));
    }
  }

  private allocate(key: keyof Attributes) {
    if (this.save.unspentPoints <= 0) return;
    this.save.unspentPoints -= 1;
    this.save.attributes[key] += 1;
    persistSave(this.save);
    this.ui.updateSave(this.save);
    this.ui.render();
    this.audio.ui();
  }

  private equip(id: string) {
    const item = findItem(this.save, id);
    if (!item) return;
    this.save.equipped[item.slot] = id;
    persistSave(this.save);
    this.ui.updateSave(this.save);
    this.ui.render();
    this.audio.ui();
  }

  private unequip(slot: EquipSlot) {
    if (slot === 'weapon') return; // always keep a weapon conceptually — allow unequip but keep last
    this.save.equipped[slot] = null;
    persistSave(this.save);
    this.ui.updateSave(this.save);
    this.ui.render();
  }

  private sell(id: string) {
    const idx = this.save.inventory.findIndex((i) => i.id === id);
    if (idx < 0) return;
    const item = this.save.inventory[idx]!;
    if (this.save.equipped[item.slot] === id) this.save.equipped[item.slot] = null;
    this.save.gold += item.sellValue;
    this.save.inventory.splice(idx, 1);
    this.ui.selectedItemId = null;
    persistSave(this.save);
    this.ui.updateSave(this.save);
    this.ui.render();
    this.audio.ui();
  }

  private salvage(id: string) {
    const idx = this.save.inventory.findIndex((i) => i.id === id);
    if (idx < 0) return;
    const item = this.save.inventory[idx]!;
    if (this.save.equipped[item.slot] === id) this.save.equipped[item.slot] = null;
    this.save.scraps += item.salvageValue;
    this.save.inventory.splice(idx, 1);
    this.ui.selectedItemId = null;
    persistSave(this.save);
    this.ui.updateSave(this.save);
    this.ui.render();
    this.audio.forge();
  }

  private upgrade(id: string) {
    const item = findItem(this.save, id);
    if (!item) return;
    const preview = { cost: Math.round(12 + item.basePower * 0.8 + (item.upgradeLevel + 1) * 8 + (item.rarity === 'legendary' ? 20 : item.rarity === 'rare' ? 10 : 0)) };
    if (this.save.scraps < preview.cost) return;
    this.save.scraps -= preview.cost;
    const idx = this.save.inventory.findIndex((i) => i.id === id);
    this.save.inventory[idx] = applyUpgrade(item);
    persistSave(this.save);
    this.ui.updateSave(this.save);
    this.ui.render();
    this.audio.forge();
    this.vfx.burst(0, 0, '#ffb347', 8); // decorative
  }

  private setWeaponType(w: WeaponType) {
    // If player has a weapon of that type equipped or in inventory, prefer it; else spawn temp stance via creating item
    let item = this.save.inventory.find((i) => i.slot === 'weapon' && i.weaponType === w);
    if (!item) {
      item = generateItem({ slot: 'weapon', weaponType: w, level: this.save.level, rarity: 'common' });
      item.name = WEAPONS[w]!.name;
      this.save.inventory.push(item);
    }
    this.save.equipped.weapon = item.id;
    persistSave(this.save);
    this.ui.updateSave(this.save);
    this.ui.render();
    this.audio.ui();
  }

  private commitRunCurrency() {
    this.save.gold += this.runGold;
    this.save.scraps += this.runScraps;
    for (const loot of this.pendingLoot) {
      this.save.inventory.push(loot);
    }
    this.runGold = 0;
    this.runScraps = 0;
    this.pendingLoot = [];
    persistSave(this.save);
  }

  private loop = (ts: number) => {
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (ts - (this.lastTs || ts)) / 1000);
    this.lastTs = ts;
    this.time += dt;
    this.autoSaveT += dt;

    if (this.screen === 'playing') {
      this.updatePlay(dt);
    } else if (this.screen === 'paused') {
      this.input.update(dt);
      if (this.input.consumePause()) this.setScreen('playing');
    }

    this.draw();

    if (this.autoSaveT > 8) {
      this.autoSaveT = 0;
      persistSave(this.save);
    }
  };

  private updatePlay(dt: number) {
    if (!this.player || !this.dungeon) return;
    this.input.update(dt);

    if (this.input.consumePause()) {
      this.setScreen('paused');
      return;
    }

    const frozen = this.vfx.update(dt);
    const simDt = frozen ? 0 : dt;

    const blocked = (x: number, y: number, r: number) => isBlocked(this.dungeon!, x, y, r);

    // Refresh player stats when gear/attrs change
    const gearKey = JSON.stringify(this.save.equipped) + this.save.level + JSON.stringify(this.save.attributes);
    if (gearKey !== this.lastGearKey) {
      this.lastGearKey = gearKey;
      this.player.applyStats(computeStats(this.save));
    }
    if (this.godMode) {
      this.player.stats.damage = Math.max(this.player.stats.damage, 120);
      this.player.invuln = 1;
    }
    const weaponItem = findItem(this.save, this.save.equipped.weapon);
    if (weaponItem?.weaponType) this.player.weapon = weaponItem.weaponType;

    // Player combat
    if (simDt > 0) {
      const hitEvents = this.player.update(simDt, this.input, this.livingEnemies(), blocked, this.audio);
      for (const ev of hitEvents) {
        const res = ev.target.applyPlayerDamage(ev.damage, ev.knock, ev.stagger, ev.kind);
        this.vfx.blood(ev.target.x, ev.target.y);
        this.vfx.sparks(ev.target.x, ev.target.y, this.player.facing);
        this.vfx.weaponTrail(this.player.x, this.player.y, this.player.facing, '#c8d4e8', ev.kind === 'heavy' ? 24 : 14);
        if (ev.crit) {
          this.vfx.crit(ev.target.x, ev.target.y);
          if (this.save.settings.damageNumbers) this.vfx.floatText(ev.target.x, ev.target.y - 20, `${Math.round(ev.damage)}!`, '#ffd27a', 1.3);
        } else if (this.save.settings.damageNumbers) {
          this.vfx.floatText(ev.target.x, ev.target.y - 16, `${Math.round(ev.damage)}`, '#f0e6d8');
        }
        this.vfx.addHitstop(ev.hitstop);
        this.vfx.addShake(ev.kind === 'heavy' || ev.kind === 'counter' ? 0.35 : ev.crit ? 0.25 : 0.12);
        if (ev.kind === 'ability' && this.player.weapon === 'greatsword') this.vfx.slam(this.player.x, this.player.y);

        if (res.killed) this.onEnemyKilled(ev.target);
      }

      // Interact chests / loot
      if (this.input.consumeInteract() || this.input.attackPressed) {
        this.tryInteract();
      }

      // Enemies
      const living = this.enemies.filter((e) => !e.dead);
      for (const e of living) {
        const atk = e.update(simDt, this.player, blocked, living, this.audio);
        if (atk) {
          const res = this.player.receiveHit(atk.damage, atk.knock, atk.stagger, this.audio);
          if (res.parried) {
            this.vfx.parry(this.player.x, this.player.y);
            e.setState('stagger', 0.85);
            e.attackPhase = 'none';
          } else if (res.dealt > 0 && this.save.settings.damageNumbers) {
            this.vfx.floatText(this.player.x, this.player.y - 24, `${res.dealt}`, '#ff6b6b');
            this.vfx.addShake(0.2);
          }
        }
      }

      // Boss
      if (this.boss) {
        if (!this.boss.dead) {
          const batk = this.boss.update(simDt, this.player, blocked, living, this.audio);
          if (this.boss.wantsSummon()) {
            const adds = createBossAdds(this.boss, this.difficulty);
            this.enemies.push(...adds);
            this.vfx.ring(this.boss.x, this.boss.y, '#ff4060', 80);
          }
          if (batk) {
            const res = this.player.receiveHit(batk.damage, batk.knock, batk.stagger, this.audio);
            if (res.parried) {
              this.vfx.parry(this.player.x, this.player.y);
              this.boss.setState('stagger', 0.7);
              this.boss.attackPhase = 'none';
            } else if (res.dealt > 0) {
              this.vfx.addShake(0.35);
            }
          }
          const sw = this.boss.checkShockwaveHit(this.player);
          if (sw) {
            this.player.receiveHit(sw.damage, sw.knock, sw.stagger, this.audio);
            this.vfx.addShake(0.4);
          }
        } else {
          this.boss.defeatedT += simDt;
        }
      }

      // Torch embers
      if (Math.random() < 0.3) {
        const room = roomAt(this.dungeon, this.player.x, this.player.y);
        if (room) this.vfx.torchEmber(room.x + 40, room.y + 40);
      }

      // Pickup loot
      this.pickupLoot(simDt);

      // Room transitions / spawn
      const room = roomAt(this.dungeon, this.player.x, this.player.y);
      if (room) {
        this.lastRoomName = room.name;
        this.populateRoom(room.id);
        if (!room.cleared && room.kind !== 'boss') {
          const roomEnemies = this.enemies.filter((e) => !e.dead && roomAt(this.dungeon!, e.x, e.y)?.id === room.id);
          if (roomEnemies.length === 0 && this.spawnedRooms.has(room.id)) {
            room.cleared = true;
          }
        }
      }

      if (this.player.dead) {
        this.save.deaths += 1;
        this.commitRunCurrency();
        this.audio.death();
        this.setScreen('death');
        return;
      }

      if (this.boss?.dead && this.boss.defeatedT > 1.8) {
        this.onBossDefeated();
        return;
      }
    }

    this.renderer.follow(this.player.x, this.player.y - 10, dt);
    this.ui.updateHud(this.player, this.boss, this.lastRoomName || 'The Forgotten Crypt', this.runGold);
  }

  private livingEnemies(): Enemy[] {
    const list = this.enemies.filter((e) => !e.dead);
    if (this.boss && !this.boss.dead) list.push(this.boss);
    return list;
  }

  private onEnemyKilled(e: Enemy) {
    this.vfx.death(e.x, e.y, e.profile?.color ?? '#c8c2b4');
    this.audio.hit(true, false);
    const xp = xpForKill(e.xpValue, this.difficulty);
    const { leveled } = grantXp(this.save, xp);
    if (leveled) {
      this.vfx.levelUp(this.player!.x, this.player!.y);
      this.audio.levelUp();
    }
    this.runGold += e.goldValue + Math.round(rand(0, this.difficulty * 4));
    this.runScraps += Math.round(rand(0, 2));

    // Loot drop chance
    if (Math.random() < 0.22 + this.difficulty * 0.03) {
      const item = generateItem({
        level: this.save.level,
        difficulty: this.difficulty,
      });
      this.drops.push({ x: e.x, y: e.y, item, life: 45 });
      this.vfx.loot(e.x, e.y, item.rarity === 'legendary' ? '#ffb347' : item.rarity === 'rare' ? '#4ea1ff' : '#9aa3b2');
      this.audio.loot(item.rarity);
    }
    persistSave(this.save);
  }

  private onBossDefeated() {
    if (!this.boss || !this.player) return;
    this.vfx.death(this.boss.x, this.boss.y, '#d4af37');
    this.vfx.slam(this.boss.x, this.boss.y);
    this.audio.bossRoar();
    grantXp(this.save, xpForKill(30, this.difficulty));
    this.runGold += 150 + this.difficulty * 40;
    this.runScraps += 15 + this.difficulty * 5;
    const loot = bossLoot(this.save.level, this.difficulty);
    for (const item of loot) {
      this.vfx.loot(this.boss.x, this.boss.y, '#ffb347');
      this.audio.loot(item.rarity);
    }
    this.pendingLoot.push(...loot);

    this.save.bossKills += 1;
    if (this.difficulty >= this.save.maxDifficulty) {
      this.save.maxDifficulty = this.difficulty + 1;
    }
    const elapsed = performance.now() - this.runStart;
    if (!this.save.bestTimeMs || elapsed < this.save.bestTimeMs) this.save.bestTimeMs = elapsed;

    this.commitRunCurrency();
    this.audio.setBossMusic(false);
    this.setScreen('victory');
  }

  private tryInteract() {
    if (!this.player || !this.dungeon) return;
    for (const c of this.dungeon.chests) {
      if (c.opened) continue;
      if (dist(this.player.pos, c) < 40) {
        c.opened = true;
        const item = generateItem({
          level: this.save.level,
          difficulty: this.difficulty,
          rarity: Math.random() < 0.15 ? 'rare' : undefined,
        });
        this.drops.push({ x: c.x, y: c.y - 10, item, life: 60 });
        this.runGold += 20 + this.difficulty * 8;
        this.vfx.loot(c.x, c.y, '#ffd700');
        this.audio.loot(item.rarity);
        break;
      }
    }
  }

  private pickupLoot(dt: number) {
    if (!this.player) return;
    for (const d of this.drops) {
      d.life -= dt;
      if (dist(this.player.pos, d) < 36) {
        this.pendingLoot.push(d.item);
        this.vfx.floatText(d.x, d.y, d.item.name, d.item.rarity === 'legendary' ? '#ffb347' : '#e8e0d0', 0.9);
        this.audio.loot(d.item.rarity);
        d.life = -1;
      }
    }
    this.drops = this.drops.filter((d) => d.life > 0);
  }

  private draw() {
    if (this.screen === 'playing' || this.screen === 'paused' || this.screen === 'death' || this.screen === 'victory') {
      if (this.dungeon && this.player) {
        this.renderer.render({
          dungeon: this.dungeon,
          player: this.player,
          enemies: this.enemies,
          boss: this.boss,
          vfx: this.vfx,
          input: this.input,
          drops: this.drops,
          chests: this.dungeon.chests,
          roomName: this.lastRoomName,
          shakeEnabled: this.save.settings.shake,
          showControls: this.screen === 'playing',
          time: this.time,
        });
      }
    } else {
      // Clear canvas behind menus with atmospheric void
      const ctx = this.renderer.ctx;
      const w = this.renderer.w;
      const h = this.renderer.h;
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#0b0912');
      g.addColorStop(1, '#16101c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  }
}
