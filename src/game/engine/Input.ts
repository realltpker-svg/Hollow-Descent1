import type { Vec2 } from '../types';
import { len, norm } from './math';

export class Input {
  keys = new Set<string>();
  move: Vec2 = { x: 0, y: 0 };
  aim: Vec2 = { x: 1, y: 0 };
  attackPressed = false;
  heavyPressed = false;
  dodgePressed = false;
  blockHeld = false;
  abilityPressed = false;
  pausePressed = false;
  interactPressed = false;
  potionPressed = false;

  private attackBuf = 0;
  private heavyBuf = 0;
  private dodgeBuf = 0;
  private abilityBuf = 0;
  private potionBuf = 0;
  private moveSmoothed: Vec2 = { x: 0, y: 0 };

  // Touch
  private pointers = new Map<number, { x: number; y: number; role: 'move' | 'action' | 'none' }>();
  joyActive = false;
  joyOrigin: Vec2 = { x: 0, y: 0 };
  joyKnob: Vec2 = { x: 0, y: 0 };
  joyId: number | null = null;
  private actionId: number | null = null;

  canvas: HTMLCanvasElement;
  w = 0;
  h = 0;
  safeLeft = 0;
  safeRight = 0;
  safeBottom = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.bind();
    this.refreshSafe();
  }

  refreshSafe() {
    const s = getComputedStyle(document.documentElement);
    const read = (v: string) => parseFloat(s.getPropertyValue(v)) || 0;
    this.safeLeft = read('--sat-left') || 16;
    this.safeRight = read('--sat-right') || 16;
    this.safeBottom = read('--sat-bottom') || 16;
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.refreshSafe();
  }

  private bind() {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.code === 'KeyJ' || e.code === 'KeyZ') this.attackBuf = 0.2;
      if (e.code === 'KeyK' || e.code === 'KeyX') this.heavyBuf = 0.2;
      if (e.code === 'KeyL' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.dodgeBuf = 0.2;
      if (e.code === 'KeyI' || e.code === 'KeyC') this.abilityBuf = 0.2;
      if (e.code === 'KeyE') this.interactPressed = true;
      if (e.code === 'KeyH' || e.code === 'Digit1') this.potionBuf = 0.2;
      if (e.code === 'Escape' || e.code === 'KeyP') this.pausePressed = true;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));

    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this.onDown(e));
    c.addEventListener('pointermove', (e) => this.onMove(e));
    c.addEventListener('pointerup', (e) => this.onUp(e));
    c.addEventListener('pointercancel', (e) => this.onUp(e));
    c.addEventListener('contextmenu', (e) => e.preventDefault());

    // Prevent browser gestures during play
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('touchmove', (e) => {
      if ((e.target as HTMLElement).closest?.('#game-root')) e.preventDefault();
    }, { passive: false });
  }

  private local(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * this.w,
      y: ((e.clientY - r.top) / r.height) * this.h,
    };
  }

  private onDown(e: PointerEvent) {
    const p = this.local(e);
    this.canvas.setPointerCapture(e.pointerId);
    const leftZone = this.w * 0.42;
    if (p.x < leftZone && this.joyId === null) {
      this.joyId = e.pointerId;
      this.joyActive = true;
      this.joyOrigin = { ...p };
      this.joyKnob = { ...p };
      this.pointers.set(e.pointerId, { ...p, role: 'move' });
    } else if (this.actionId === null) {
      this.actionId = e.pointerId;
      this.pointers.set(e.pointerId, { ...p, role: 'action' });
      this.resolveActionTap(p, true);
    }
  }

  private onMove(e: PointerEvent) {
    const p = this.local(e);
    const info = this.pointers.get(e.pointerId);
    if (!info) return;
    info.x = p.x;
    info.y = p.y;
    if (e.pointerId === this.joyId) {
      this.joyKnob = { ...p };
    } else if (e.pointerId === this.actionId) {
      this.resolveActionHold(p);
    }
  }

  private onUp(e: PointerEvent) {
    const info = this.pointers.get(e.pointerId);
    if (!info) return;
    if (e.pointerId === this.joyId) {
      this.joyId = null;
      this.joyActive = false;
      this.joyKnob = { ...this.joyOrigin };
    }
    if (e.pointerId === this.actionId) {
      this.actionId = null;
      this.blockHeld = false;
    }
    this.pointers.delete(e.pointerId);
  }

  /** Right-side virtual buttons via relative drag from touch origin */
  private resolveActionTap(p: Vec2, down: boolean) {
    if (!down) return;
    // Map to button regions relative to right pad center
    const padCX = this.w - 110 - this.safeRight;
    const padCY = this.h - 120 - this.safeBottom;
    const dx = p.x - padCX;
    const dy = p.y - padCY;
    // Attack = center-ish / default tap near attack button
    // Buttons layout: Attack (center), Heavy (top), Dodge (left), Ability (right), Block (bottom)
    const attack = { x: 0, y: 0 };
    const heavy = { x: 0, y: -70 };
    const dodge = { x: -70, y: 10 };
    const ability = { x: 70, y: 10 };
    const block = { x: 0, y: 70 };
    const potion = { x: -70, y: 70 };
    const hits = [
      { n: 'attack', b: attack, r: 38 },
      { n: 'heavy', b: heavy, r: 32 },
      { n: 'dodge', b: dodge, r: 32 },
      { n: 'ability', b: ability, r: 32 },
      { n: 'block', b: block, r: 32 },
      { n: 'potion', b: potion, r: 30 },
    ];
    let best: string | null = null;
    let bestD = 9999;
    for (const h of hits) {
      const d = Math.hypot(dx - h.b.x, dy - h.b.y);
      if (d < h.r && d < bestD) {
        bestD = d;
        best = h.n;
      }
    }
    if (best === 'attack') this.attackBuf = 0.22;
    else if (best === 'heavy') this.heavyBuf = 0.22;
    else if (best === 'dodge') this.dodgeBuf = 0.22;
    else if (best === 'ability') this.abilityBuf = 0.22;
    else if (best === 'block') this.blockHeld = true;
    else if (best === 'potion') this.potionBuf = 0.22;
    else if (p.x > this.w * 0.55) this.attackBuf = 0.22; // fallback tap = attack
  }

  private resolveActionHold(p: Vec2) {
    const padCX = this.w - 110 - this.safeRight;
    const padCY = this.h - 120 - this.safeBottom;
    const dx = p.x - padCX;
    const dy = p.y - padCY;
    const block = { x: 0, y: 70 };
    this.blockHeld = Math.hypot(dx - block.x, dy - block.y) < 34;
  }

  update(dt: number) {
    // Keyboard movement
    let mx = 0;
    let my = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;

    // Joystick — convert screen drag to world-ish isometric movement
    if (this.joyActive) {
      const dx = this.joyKnob.x - this.joyOrigin.x;
      const dy = this.joyKnob.y - this.joyOrigin.y;
      const mag = Math.min(1, len(dx, dy) / 55);
      if (mag > 0.12) {
        // Screen space → approximate world: right-down is +x world-ish for iso feel
        // Use screen axes mapped to world movement along isometric axes
        const n = norm(dx, dy);
        // Convert screen direction to world: sx→(wx-wy), sy→(wx+wy)
        const wx = n.x * 0.707 + n.y * 0.707;
        const wy = -n.x * 0.707 + n.y * 0.707;
        mx = wx * mag;
        my = wy * mag;
      }
    }

    const mlen = len(mx, my);
    if (mlen > 1) {
      mx /= mlen;
      my /= mlen;
    }
    // Soft stick / key ramp so direction changes feel less snappy
    const blend = 1 - Math.pow(0.0004, dt);
    this.moveSmoothed.x += (mx - this.moveSmoothed.x) * blend;
    this.moveSmoothed.y += (my - this.moveSmoothed.y) * blend;
    if (Math.hypot(this.moveSmoothed.x, this.moveSmoothed.y) < 0.04 && mlen < 0.05) {
      this.moveSmoothed.x = 0;
      this.moveSmoothed.y = 0;
    }
    this.move.x = this.moveSmoothed.x;
    this.move.y = this.moveSmoothed.y;
    if (mlen > 0.15) {
      this.aim.x = mx;
      this.aim.y = my;
    }

    this.blockHeld = this.blockHeld || this.keys.has('KeyB') || this.keys.has('ControlLeft');

    this.attackPressed = this.attackBuf > 0;
    this.heavyPressed = this.heavyBuf > 0;
    this.dodgePressed = this.dodgeBuf > 0;
    this.abilityPressed = this.abilityBuf > 0;
    this.potionPressed = this.potionBuf > 0;
    this.attackBuf = Math.max(0, this.attackBuf - dt);
    this.heavyBuf = Math.max(0, this.heavyBuf - dt);
    this.dodgeBuf = Math.max(0, this.dodgeBuf - dt);
    this.abilityBuf = Math.max(0, this.abilityBuf - dt);
    this.potionBuf = Math.max(0, this.potionBuf - dt);
  }

  consumeAttack() { this.attackBuf = 0; this.attackPressed = false; }
  consumeHeavy() { this.heavyBuf = 0; this.heavyPressed = false; }
  consumeDodge() { this.dodgeBuf = 0; this.dodgePressed = false; }
  consumeAbility() { this.abilityBuf = 0; this.abilityPressed = false; }
  consumePotion() { this.potionBuf = 0; this.potionPressed = false; }
  consumePause() { const v = this.pausePressed; this.pausePressed = false; return v; }
  consumeInteract() { const v = this.interactPressed; this.interactPressed = false; return v; }

  getButtonLayout() {
    const padCX = this.w - 110 - this.safeRight;
    const padCY = this.h - 120 - this.safeBottom;
    return {
      padCX, padCY,
      attack: { x: padCX, y: padCY, r: 34 },
      heavy: { x: padCX, y: padCY - 70, r: 28 },
      dodge: { x: padCX - 70, y: padCY + 10, r: 28 },
      ability: { x: padCX + 70, y: padCY + 10, r: 28 },
      block: { x: padCX, y: padCY + 70, r: 28 },
      potion: { x: padCX - 70, y: padCY + 70, r: 26 },
      joy: {
        x: 90 + this.safeLeft,
        y: this.h - 100 - this.safeBottom,
        r: 58,
      },
    };
  }
}
