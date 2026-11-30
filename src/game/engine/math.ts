import type { Vec2 } from '../types';

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const approach = (cur: number, target: number, step: number) =>
  cur < target ? Math.min(cur + step, target) : Math.max(cur - step, target);

export const len = (x: number, y: number) => Math.hypot(x, y);
export const norm = (x: number, y: number): Vec2 => {
  const l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l };
};
export const dist = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
export const angleTo = (from: Vec2, to: Vec2) => Math.atan2(to.y - from.y, to.x - from.x);
export const angDiff = (a: number, b: number) => {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a: number, b: number) => Math.floor(rand(a, b + 1));
export const chance = (p: number) => Math.random() < p;
export const pick = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)]!;
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

/** World (cartesian top-down) → screen isometric */
export function worldToScreen(wx: number, wy: number, camX: number, camY: number, cx: number, cy: number) {
  const x = (wx - camX) - (wy - camY);
  const y = ((wx - camX) + (wy - camY)) * 0.5;
  return { x: cx + x, y: cy + y };
}

export function screenToWorld(sx: number, sy: number, camX: number, camY: number, cx: number, cy: number) {
  const x = sx - cx;
  const y = sy - cy;
  const wx = (x + y * 2) * 0.5 + camX;
  const wy = (y * 2 - x) * 0.5 + camY;
  return { x: wx, y: wy };
}

export function circleHit(ax: number, ay: number, ar: number, bx: number, by: number, br: number) {
  const dx = ax - bx;
  const dy = ay - by;
  const r = ar + br;
  return dx * dx + dy * dy <= r * r;
}

export function pointInArc(
  ox: number, oy: number, facing: number, range: number, arc: number,
  px: number, py: number, pr = 0,
) {
  const dx = px - ox;
  const dy = py - oy;
  const d = Math.hypot(dx, dy);
  // Allow point-blank hits (overlap) — previously d < 4 rejected close targets and felt broken
  if (d > range + pr) return false;
  if (d <= pr + 10) return true;
  const ang = Math.atan2(dy, dx);
  return Math.abs(angDiff(facing, ang)) <= arc * 0.5 + 0.08;
}
