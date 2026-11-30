import { ATTR_DESC, ATTR_LABELS, RARITY_COLOR, WEAPONS } from '../constants';
import { formatAffix, upgradePreview } from '../items/ItemGen';
import { compareItems, computeStats } from '../items/Stats';
import { findItem } from '../save/SaveSystem';
import type { Attributes, EquipSlot, GameScreen, ItemDef, SaveData, WeaponType } from '../types';
import type { Player } from '../entities/Player';
import type { BoneKing } from '../entities/Boss';

export interface UICallbacks {
  onStartRun: (difficulty: number) => void;
  onAllocate: (key: keyof Attributes) => void;
  onEquip: (itemId: string) => void;
  onUnequip: (slot: EquipSlot) => void;
  onSell: (itemId: string) => void;
  onSalvage: (itemId: string) => void;
  onUpgrade: (itemId: string) => void;
  onSetWeapon: (w: WeaponType) => void;
  onNavigate: (screen: GameScreen) => void;
  onResume: () => void;
  onRetry: () => void;
  onQuitToMenu: () => void;
  onSettings: (key: 'music' | 'ambience' | 'sfx', value: number) => void;
  onToggle: (key: 'shake' | 'damageNumbers', value: boolean) => void;
  onResetSave: () => void;
  onUsePotion: () => void;
}

export class UI {
  root: HTMLElement;
  overlay: HTMLElement;
  hud: HTMLElement;
  save: SaveData;
  screen: GameScreen = 'boot';
  selectedItemId: string | null = null;
  forgeItemId: string | null = null;
  callbacks!: UICallbacks;
  private selectedDiff = 1;

  constructor(root: HTMLElement, save: SaveData) {
    this.root = root;
    this.save = save;
    this.overlay = document.createElement('div');
    this.overlay.id = 'ui-overlay';
    this.hud = document.createElement('div');
    this.hud.id = 'hud';
    root.append(this.overlay, this.hud);
  }

  setCallbacks(cb: UICallbacks) {
    this.callbacks = cb;
  }

  setScreen(screen: GameScreen) {
    this.screen = screen;
    this.render();
  }

  updateSave(save: SaveData) {
    this.save = save;
  }

  render() {
    this.hud.classList.toggle('hidden', this.screen !== 'playing' && this.screen !== 'paused');
    if (this.screen === 'playing') {
      this.overlay.innerHTML = '';
      this.overlay.classList.add('pass-through');
      return;
    }
    this.overlay.classList.remove('pass-through');
    switch (this.screen) {
      case 'boot':
      case 'main': this.renderMain(); break;
      case 'character': this.renderCharacter(); break;
      case 'inventory': this.renderInventory(); break;
      case 'forge': this.renderForge(); break;
      case 'difficulty': this.renderDifficulty(); break;
      case 'settings': this.renderSettings(); break;
      case 'paused': this.renderPaused(); break;
      case 'death': this.renderDeath(); break;
      case 'victory': this.renderVictory(); break;
    }
  }

  updateHud(player: Player, boss: BoneKing | null, roomName: string, goldRun: number) {
    if (this.screen !== 'playing' && this.screen !== 'paused') return;
    const hpPct = player.hp / player.maxHp;
    const stPct = player.stamina / player.maxStamina;
    const w = WEAPONS[player.weapon]!;
    const cdPct = player.abilityCd / w.abilityCooldown;

    let bossHtml = '';
    if (boss && !boss.dead && boss.introT <= 0) {
      const bp = boss.hp / boss.maxHp;
      bossHtml = `
        <div class="boss-bar">
          <div class="boss-name">${boss.name}${boss.phase === 2 ? ' — Undying Wrath' : ''}</div>
          <div class="bar boss"><div style="width:${bp * 100}%"></div></div>
        </div>`;
    }

    this.hud.innerHTML = `
      ${bossHtml}
      <div class="hud-top">
        <div class="room-tag">${roomName}</div>
        <div class="run-gold">◈ ${this.save.gold + goldRun}</div>
      </div>
      <div class="hud-bars">
        <div class="bar hp"><div style="width:${hpPct * 100}%"></div></div>
        <div class="bar stamina"><div style="width:${stPct * 100}%"></div></div>
        <div class="ability-cd"><div style="width:${(1 - Math.min(1, cdPct)) * 100}%"></div><span>${w.abilityName}</span></div>
        <button class="potion-btn" id="hud-potion" title="Health Potion (H)">
          <span class="potion-icon"></span>
          <span class="potion-count">×${this.save.potions ?? 0}</span>
        </button>
      </div>
      <button class="hud-pause" id="hud-pause">☰</button>
    `;
    this.hud.querySelector('#hud-pause')?.addEventListener('click', () => this.callbacks.onNavigate('paused'));
    this.hud.querySelector('#hud-potion')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onUsePotion();
    });
  }

  private shell(title: string, body: string, back?: GameScreen) {
    this.overlay.innerHTML = `
      <div class="panel-shell">
        <div class="panel">
          <div class="panel-ornament"></div>
          <h1 class="panel-title">${title}</h1>
          <div class="panel-body">${body}</div>
          ${back ? `<button class="btn ghost" data-nav="${back}">Back</button>` : ''}
        </div>
      </div>`;
    this.bindNav();
  }

  private bindNav() {
    this.overlay.querySelectorAll('[data-nav]').forEach((el) => {
      el.addEventListener('click', () => {
        const s = (el as HTMLElement).dataset.nav as GameScreen;
        this.callbacks.onNavigate(s);
      });
    });
  }

  private renderMain() {
    this.overlay.innerHTML = `
      <div class="main-menu">
        <div class="menu-bg"></div>
        <div class="logo-wrap">
          <div class="logo-mark"></div>
          <h1 class="logo">HOLLOW<br/>DESCENT</h1>
          <p class="tagline">Descend. Fight. Ascend.</p>
        </div>
        <div class="menu-actions">
          <button class="btn primary" data-nav="difficulty">Enter the Crypt</button>
          <button class="btn" data-nav="character">Character</button>
          <button class="btn" data-nav="inventory">Inventory</button>
          <button class="btn" data-nav="forge">The Forge</button>
          <button class="btn" data-nav="settings">Settings</button>
        </div>
        <div class="menu-meta">
          <span>Lvl ${this.save.level}</span>
          <span>◈ ${this.save.gold}</span>
          <span>♥ ${this.save.potions ?? 0} potions</span>
          <span>Depth ${this.save.maxDifficulty}</span>
          <span>Boss Kills ${this.save.bossKills}</span>
        </div>
        <div class="controls-hint">
          Move: WASD · Attack: J/Z · Heavy: K/X · Dodge: Shift · Block: B · Ability: I/C · Potion: H · Chest: E
        </div>
      </div>`;
    this.bindNav();
  }

  private renderCharacter() {
    const stats = computeStats(this.save);
    const attrs = (Object.keys(ATTR_LABELS) as (keyof Attributes)[]).map((k) => `
      <div class="attr-row">
        <div>
          <strong>${ATTR_LABELS[k]}</strong>
          <small>${ATTR_DESC[k]}</small>
        </div>
        <div class="attr-val">${Math.floor(stats[k])}</div>
        <button class="btn tiny" data-attr="${k}" ${this.save.unspentPoints <= 0 ? 'disabled' : ''}>+</button>
      </div>`).join('');

    this.shell('Character', `
      <div class="char-grid">
        <div class="char-portrait">
          <div class="warrior-art"></div>
          <div>Level ${this.save.level}</div>
          <div class="xp-bar"><div style="width:${(this.save.xp / this.save.xpToLevel) * 100}%"></div></div>
          <div class="muted">${this.save.xp}/${this.save.xpToLevel} XP</div>
          <div class="points">Attribute Points: <strong>${this.save.unspentPoints}</strong></div>
        </div>
        <div>
          <h3>Attributes</h3>
          ${attrs}
          <h3>Combat Stats</h3>
          <div class="stat-grid">
            <div>Damage <b>${stats.damage.toFixed(1)}</b></div>
            <div>Armor <b>${stats.armor.toFixed(1)}</b></div>
            <div>Crit <b>${(stats.critChance * 100).toFixed(0)}%</b></div>
            <div>Crit Dmg <b>${(stats.critDamage * 100).toFixed(0)}%</b></div>
            <div>Atk Speed <b>${stats.attackSpeed.toFixed(2)}</b></div>
            <div>Life Steal <b>${(stats.lifeSteal * 100).toFixed(0)}%</b></div>
            <div>HP <b>${stats.maxHp}</b></div>
            <div>Stamina <b>${stats.maxStamina}</b></div>
          </div>
          <h3>Weapon Stance</h3>
          <div class="weapon-pick">
            ${(['sword', 'greatsword', 'daggers'] as WeaponType[]).map((w) => `
              <button class="btn tiny ${this.currentWeapon() === w ? 'primary' : ''}" data-weapon="${w}">${WEAPONS[w]!.name}</button>
            `).join('')}
          </div>
        </div>
      </div>
    `, 'main');

    this.overlay.querySelectorAll('[data-attr]').forEach((el) => {
      el.addEventListener('click', () => this.callbacks.onAllocate((el as HTMLElement).dataset.attr as keyof Attributes));
    });
    this.overlay.querySelectorAll('[data-weapon]').forEach((el) => {
      el.addEventListener('click', () => this.callbacks.onSetWeapon((el as HTMLElement).dataset.weapon as WeaponType));
    });
  }

  private currentWeapon(): WeaponType {
    const w = findItem(this.save, this.save.equipped.weapon);
    return w?.weaponType ?? 'sword';
  }

  private renderInventory() {
    const items = this.save.inventory;
    const selected = findItem(this.save, this.selectedItemId);
    const equipped = selected ? findItem(this.save, this.save.equipped[selected.slot]) : null;
    const cmp = selected ? compareItems(equipped?.id === selected.id ? null : equipped, selected) : [];

    const slots: EquipSlot[] = ['weapon', 'helmet', 'body', 'boots'];
    const eq = slots.map((s) => {
      const it = findItem(this.save, this.save.equipped[s]);
      return `<div class="eq-slot" data-slot="${s}">
        <span class="slot-label">${s}</span>
        <span class="slot-item" style="color:${it ? RARITY_COLOR[it.rarity] : '#666'}">${it ? it.name : '—'}</span>
      </div>`;
    }).join('');

    this.shell('Inventory', `
      <div class="potion-inv muted">Health Potions: <strong style="color:#e07090">×${this.save.potions ?? 0}</strong> · Use in-run with <kbd>H</kbd></div>
      <div class="inv-grid">
        <div class="eq-panel">${eq}</div>
        <div class="inv-list">
          ${items.length === 0 ? '<div class="muted">No gear yet. Kill enemies — loot magnetizes to you.</div>' : ''}
          ${items.map((it) => `
            <button class="inv-item ${this.selectedItemId === it.id ? 'selected' : ''}" data-item="${it.id}" style="border-color:${RARITY_COLOR[it.rarity]}">
              <span style="color:${RARITY_COLOR[it.rarity]}">${it.name}</span>
              <small>${it.slot}${it.upgradeLevel ? ` +${it.upgradeLevel}` : ''}</small>
            </button>`).join('')}
        </div>
        <div class="inv-detail">
          ${selected ? this.itemDetail(selected, cmp) : '<div class="muted">Select an item</div>'}
        </div>
      </div>
    `, 'main');

    this.overlay.querySelectorAll('[data-item]').forEach((el) => {
      el.addEventListener('click', () => {
        this.selectedItemId = (el as HTMLElement).dataset.item!;
        this.render();
      });
    });
    this.overlay.querySelector('#equip-btn')?.addEventListener('click', () => selected && this.callbacks.onEquip(selected.id));
    this.overlay.querySelector('#unequip-btn')?.addEventListener('click', () => selected && this.callbacks.onUnequip(selected.slot));
    this.overlay.querySelector('#sell-btn')?.addEventListener('click', () => selected && this.callbacks.onSell(selected.id));
    this.overlay.querySelector('#salvage-btn')?.addEventListener('click', () => selected && this.callbacks.onSalvage(selected.id));
  }

  private itemDetail(it: ItemDef, cmp: string[]) {
    const isEquipped = this.save.equipped[it.slot] === it.id;
    return `
      <h3 style="color:${RARITY_COLOR[it.rarity]}">${it.name}</h3>
      <div class="muted">${it.rarity} · ${it.slot}${it.weaponType ? ` · ${it.weaponType}` : ''} · Lv ${it.level}${it.upgradeLevel ? ` · +${it.upgradeLevel}` : ''}</div>
      <ul class="affix-list">${it.affixes.map((a) => `<li>${formatAffix(a)}</li>`).join('')}</ul>
      ${cmp.length ? `<div class="cmp"><div>vs equipped:</div>${cmp.map((c) => `<div class="${c.startsWith('+') ? 'up' : 'down'}">${c}</div>`).join('')}</div>` : ''}
      <div class="row-btns">
        ${isEquipped
          ? `<button class="btn" id="unequip-btn">Unequip</button>`
          : `<button class="btn primary" id="equip-btn">Equip</button>`}
        <button class="btn" id="sell-btn">Sell ◈${it.sellValue}</button>
        <button class="btn" id="salvage-btn">Salvage ✦${it.salvageValue}</button>
      </div>`;
  }

  private renderForge() {
    const items = this.save.inventory;
    const selected = findItem(this.save, this.forgeItemId);
    const preview = selected ? upgradePreview(selected) : null;

    this.shell('The Forge', `
      <div class="forge-wrap">
        <div class="forge-art"><div class="anvil"></div><p>✦ Scraps: ${this.save.scraps}</p></div>
        <div class="inv-list forge-list">
          ${items.map((it) => `
            <button class="inv-item ${this.forgeItemId === it.id ? 'selected' : ''}" data-item="${it.id}" style="border-color:${RARITY_COLOR[it.rarity]}">
              <span style="color:${RARITY_COLOR[it.rarity]}">${it.name}</span>
              <small>+${it.upgradeLevel}</small>
            </button>`).join('') || '<div class="muted">Nothing to forge</div>'}
        </div>
        <div class="forge-detail">
          ${selected && preview ? `
            <h3 style="color:${RARITY_COLOR[selected.rarity]}">${selected.name}</h3>
            <p>Upgrade to <strong>+${preview.next}</strong></p>
            <p class="muted">Affix strength increases by ~12% per level</p>
            <p>Power gain ≈ <strong>+${preview.powerGain}</strong></p>
            <p>Cost: <strong>✦ ${preview.cost}</strong></p>
            <button class="btn primary" id="upgrade-btn" ${this.save.scraps < preview.cost ? 'disabled' : ''}>Upgrade</button>
          ` : '<div class="muted">Select equipment to upgrade</div>'}
        </div>
      </div>
    `, 'main');

    this.overlay.querySelectorAll('[data-item]').forEach((el) => {
      el.addEventListener('click', () => {
        this.forgeItemId = (el as HTMLElement).dataset.item!;
        this.render();
      });
    });
    this.overlay.querySelector('#upgrade-btn')?.addEventListener('click', () => {
      if (selected) this.callbacks.onUpgrade(selected.id);
    });
  }

  private renderDifficulty() {
    const max = this.save.maxDifficulty;
    const buttons = Array.from({ length: max }, (_, i) => i + 1).map((d) => `
      <button class="btn diff ${this.selectedDiff === d ? 'primary' : ''}" data-diff="${d}">
        Depth ${d}${d === max && max > 1 ? ' ★' : ''}
        <small>${d === 1 ? 'The Forgotten Crypt' : `Enemies +${Math.round((d - 1) * 35)}% HP · Better loot`}</small>
      </button>`).join('');

    this.shell('Choose Depth', `
      <div class="diff-list">${buttons}</div>
      <button class="btn primary wide" id="start-run">Descend</button>
    `, 'main');

    this.overlay.querySelectorAll('[data-diff]').forEach((el) => {
      el.addEventListener('click', () => {
        this.selectedDiff = Number((el as HTMLElement).dataset.diff);
        this.render();
      });
    });
    this.overlay.querySelector('#start-run')?.addEventListener('click', () => {
      this.callbacks.onStartRun(this.selectedDiff);
    });
  }

  private renderSettings() {
    const s = this.save.settings;
    this.shell('Settings', `
      <label class="slider-row">Music <input type="range" min="0" max="1" step="0.05" data-vol="music" value="${s.music}"/></label>
      <label class="slider-row">Ambience <input type="range" min="0" max="1" step="0.05" data-vol="ambience" value="${s.ambience}"/></label>
      <label class="slider-row">Sound FX <input type="range" min="0" max="1" step="0.05" data-vol="sfx" value="${s.sfx}"/></label>
      <label class="check-row"><input type="checkbox" data-tog="shake" ${s.shake ? 'checked' : ''}/> Screen Shake</label>
      <label class="check-row"><input type="checkbox" data-tog="damageNumbers" ${s.damageNumbers ? 'checked' : ''}/> Damage Numbers</label>
      <button class="btn danger" id="reset-save">Reset All Progress</button>
      <div class="install-help">
        <h3>Install on iPhone</h3>
        <ol>
          <li>Open this game in Safari</li>
          <li>Tap the Share button</li>
          <li>Choose “Add to Home Screen”</li>
          <li>Confirm to install HOLLOW DESCENT</li>
        </ol>
      </div>
    `, 'main');

    this.overlay.querySelectorAll('[data-vol]').forEach((el) => {
      el.addEventListener('input', () => {
        const key = (el as HTMLInputElement).dataset.vol as 'music' | 'ambience' | 'sfx';
        this.callbacks.onSettings(key, Number((el as HTMLInputElement).value));
      });
    });
    this.overlay.querySelectorAll('[data-tog]').forEach((el) => {
      el.addEventListener('change', () => {
        const key = (el as HTMLInputElement).dataset.tog as 'shake' | 'damageNumbers';
        this.callbacks.onToggle(key, (el as HTMLInputElement).checked);
      });
    });
    this.overlay.querySelector('#reset-save')?.addEventListener('click', () => {
      if (confirm('Erase all Hollow Descent progress?')) this.callbacks.onResetSave();
    });
  }

  private renderPaused() {
    this.overlay.innerHTML = `
      <div class="panel-shell dim">
        <div class="panel">
          <h1 class="panel-title">Paused</h1>
          <button class="btn primary" id="resume">Resume</button>
          <button class="btn" data-nav="settings">Settings</button>
          <button class="btn" id="quit">Abandon Run</button>
        </div>
      </div>`;
    this.bindNav();
    this.overlay.querySelector('#resume')?.addEventListener('click', () => this.callbacks.onResume());
    this.overlay.querySelector('#quit')?.addEventListener('click', () => this.callbacks.onQuitToMenu());
  }

  private renderDeath() {
    this.overlay.innerHTML = `
      <div class="panel-shell dim">
        <div class="panel">
          <h1 class="panel-title blood">You Have Fallen</h1>
          <p class="muted">The crypt reclaims another soul. Run gold and loot are kept.</p>
          <p class="points">◈ ${this.save.gold} · ✦ ${this.save.scraps} · Lv ${this.save.level}</p>
          <button class="btn primary" id="retry">Rise Again</button>
          <button class="btn" id="quit">Return to Menu</button>
        </div>
      </div>`;
    this.overlay.querySelector('#retry')?.addEventListener('click', () => this.callbacks.onRetry());
    this.overlay.querySelector('#quit')?.addEventListener('click', () => this.callbacks.onQuitToMenu());
  }

  private renderVictory() {
    this.overlay.innerHTML = `
      <div class="panel-shell dim">
        <div class="panel victory">
          <h1 class="panel-title gold">The Bone King Falls</h1>
          <p>You emerge from the Forgotten Crypt, stronger than before.</p>
          <p class="muted">Higher depths now await. Loot secured.</p>
          <button class="btn primary" id="quit">Continue</button>
        </div>
      </div>`;
    this.overlay.querySelector('#quit')?.addEventListener('click', () => this.callbacks.onQuitToMenu());
  }
}
