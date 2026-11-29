import { rand, randInt, uid } from '../engine/math';
import type { EnemyType, Vec2 } from '../types';
import { Enemy } from '../entities/Enemy';
import { BoneKing } from '../entities/Boss';

export type TileKind = 'floor' | 'wall' | 'pit' | 'decor' | 'door' | 'exit';

export interface Tile {
  kind: TileKind;
  variant: number;
}

export interface Chest {
  id: string;
  x: number;
  y: number;
  opened: boolean;
  room: number;
}

export interface RoomDef {
  id: number;
  name: string;
  x: number; // world origin
  y: number;
  w: number;
  h: number;
  kind: 'entrance' | 'combat' | 'treasure' | 'elite' | 'boss';
  cleared: boolean;
  spawnPoints: Vec2[];
  enemyPlan: { type: Exclude<EnemyType, 'boss'>; count: number }[];
  _grid?: { x0: number; y0: number; x1: number; y1: number; step: number };
}

export interface Dungeon {
  rooms: RoomDef[];
  tiles: Map<string, Tile>;
  chests: Chest[];
  entrances: { from: number; to: number; x: number; y: number }[];
  start: Vec2;
  bossRoom: number;
  difficulty: number;
}

const key = (x: number, y: number) => `${x},${y}`;

export function buildDungeon(difficulty: number): Dungeon {
  const rooms: RoomDef[] = [];
  const tiles = new Map<string, Tile>();
  const chests: Chest[] = [];

  // Layout: chain of 5 rooms along a winding path
  const layouts: Omit<RoomDef, 'cleared' | 'spawnPoints' | 'enemyPlan'>[] = [
    { id: 0, name: 'Crypt Entrance', x: 0, y: 0, w: 420, h: 360, kind: 'entrance' },
    { id: 1, name: 'Ossuary Hall', x: 480, y: -40, w: 480, h: 400, kind: 'combat' },
    { id: 2, name: 'Candle Vault', x: 1040, y: 40, w: 400, h: 380, kind: 'treasure' },
    { id: 3, name: 'Guardian Nave', x: 1520, y: -20, w: 460, h: 420, kind: 'elite' },
    { id: 4, name: "The King's Reliquary", x: 2080, y: 0, w: 520, h: 480, kind: 'boss' },
  ];

  for (const L of layouts) {
    const room: RoomDef = {
      ...L,
      cleared: L.kind === 'entrance',
      spawnPoints: [],
      enemyPlan: planEnemies(L.kind, difficulty),
    };
    carveRoom(tiles, room);
    decorateRoom(tiles, room);
    const startHint =
      room.kind === 'entrance'
        ? { x: room.x + room.w * 0.3, y: room.y + room.h * 0.55 }
        : null;
    room.spawnPoints = makeSpawns(room, startHint);
    if (room.kind === 'treasure' || room.kind === 'combat') {
      chests.push({
        id: uid(),
        x: room.x + room.w * 0.5,
        y: room.y + room.h * 0.35,
        opened: false,
        room: room.id,
      });
    }
    if (room.kind === 'elite') {
      chests.push({
        id: uid(),
        x: room.x + room.w * 0.7,
        y: room.y + room.h * 0.5,
        opened: false,
        room: room.id,
      });
    }
    rooms.push(room);
  }

  // Corridors between rooms
  for (let i = 0; i < rooms.length - 1; i++) {
    connectRooms(tiles, rooms[i]!, rooms[i + 1]!);
  }

  return {
    rooms,
    tiles,
    chests,
    entrances: [],
    start: { x: rooms[0]!.x + rooms[0]!.w * 0.3, y: rooms[0]!.y + rooms[0]!.h * 0.55 },
    bossRoom: 4,
    difficulty,
  };
}

function planEnemies(kind: RoomDef['kind'], diff: number) {
  if (kind === 'entrance') {
    return [{ type: 'skeleton' as const, count: 2 + Math.min(2, diff - 1) }];
  }
  if (kind === 'combat') {
    return [
      { type: 'skeleton' as const, count: 3 + Math.floor(diff / 2) },
      { type: 'assassin' as const, count: 1 + (diff > 2 ? 1 : 0) },
    ];
  }
  if (kind === 'treasure') {
    return [
      { type: 'assassin' as const, count: 2 },
      { type: 'skeleton' as const, count: 2 },
    ];
  }
  if (kind === 'elite') {
    return [
      { type: 'guardian' as const, count: 1 + (diff > 2 ? 1 : 0) },
      { type: 'skeleton' as const, count: 2 },
      { type: 'assassin' as const, count: 1 },
    ];
  }
  return []; // boss room handled separately
}

function carveRoom(tiles: Map<string, Tile>, room: RoomDef) {
  const step = 28;
  const x0 = Math.floor(room.x / step);
  const y0 = Math.floor(room.y / step);
  const x1 = Math.ceil((room.x + room.w) / step);
  const y1 = Math.ceil((room.y + room.h) / step);

  for (let gy = y0 - 1; gy <= y1 + 1; gy++) {
    for (let gx = x0 - 1; gx <= x1 + 1; gx++) {
      const edge = gx <= x0 || gx >= x1 || gy <= y0 || gy >= y1;
      const k = key(gx, gy);
      if (edge) {
        if (!tiles.has(k)) tiles.set(k, { kind: 'wall', variant: randInt(0, 3) });
      } else {
        tiles.set(k, { kind: 'floor', variant: randInt(0, 5) });
      }
    }
  }
  room._grid = { x0, y0, x1, y1, step }; // runtime helper
}

function decorateRoom(tiles: Map<string, Tile>, room: RoomDef) {
  const g = room._grid!;
  const place = (gx: number, gy: number, kind: TileKind) => {
    if (gx > g.x0 && gx < g.x1 && gy > g.y0 && gy < g.y1) {
      tiles.set(key(gx, gy), { kind, variant: randInt(0, 3) });
    }
  };
  // Pillars / ruins
  const pillars = room.kind === 'boss' ? 6 : room.kind === 'elite' ? 4 : 3;
  for (let i = 0; i < pillars; i++) {
    const gx = randInt(g.x0 + 2, g.x1 - 2);
    const gy = randInt(g.y0 + 2, g.y1 - 2);
    place(gx, gy, 'decor');
  }
  // Occasional pits in combat rooms
  if (room.kind === 'combat' || room.kind === 'elite') {
    for (let i = 0; i < 2; i++) {
      const gx = randInt(g.x0 + 3, g.x1 - 3);
      const gy = randInt(g.y0 + 3, g.y1 - 3);
      place(gx, gy, 'pit');
    }
  }
}

function connectRooms(tiles: Map<string, Tile>, a: RoomDef, b: RoomDef) {
  const step = 28;
  const ax = Math.floor((a.x + a.w) / step) - 1;
  const ay = Math.floor((a.y + a.h * 0.5) / step);
  const bx = Math.floor(b.x / step) + 1;
  const by = Math.floor((b.y + b.h * 0.5) / step);

  let x = ax;
  let y = ay;
  while (x !== bx || y !== by) {
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const k = key(x + ox, y + oy);
        const edge = Math.abs(ox) === 1 && Math.abs(oy) === 1;
        if (!edge) {
          tiles.set(k, { kind: Math.abs(ox) + Math.abs(oy) === 0 ? 'floor' : (oy === 0 || ox === 0 ? 'floor' : 'wall'), variant: 0 });
        }
      }
    }
    // Wider corridor floors
    for (let oy = -2; oy <= 2; oy++) {
      tiles.set(key(x, y + oy), { kind: 'floor', variant: 1 });
      // soft walls framing corridor
      if (Math.abs(oy) === 2) {
        const above = key(x, y + oy - 1);
        const below = key(x, y + oy + 1);
        if (!tiles.has(above)) tiles.set(above, { kind: 'wall', variant: 1 });
        if (!tiles.has(below)) tiles.set(below, { kind: 'wall', variant: 1 });
      }
    }
    if (x < bx) x++;
    else if (x > bx) x--;
    else if (y < by) y++;
    else if (y > by) y--;
  }
}

function makeSpawns(room: RoomDef, avoid: Vec2 | null = null): Vec2[] {
  const pts: Vec2[] = [];
  const minDist = room.kind === 'entrance' ? 160 : 100;
  let attempts = 0;
  while (pts.length < 8 && attempts < 80) {
    attempts += 1;
    const p = {
      x: room.x + room.w * rand(0.22, 0.82),
      y: room.y + room.h * rand(0.22, 0.82),
    };
    if (avoid) {
      const d = Math.hypot(p.x - avoid.x, p.y - avoid.y);
      if (d < minDist) continue;
    }
    pts.push(p);
  }
  // Fallback far side of room if avoid rejected too many
  while (pts.length < 8) {
    pts.push({
      x: room.x + room.w * rand(0.55, 0.85),
      y: room.y + room.h * rand(0.25, 0.75),
    });
  }
  return pts;
}

export function spawnRoomEnemies(dungeon: Dungeon, roomId: number): Enemy[] {
  const room = dungeon.rooms[roomId];
  if (!room || room.kind === 'boss') return [];
  const enemies: Enemy[] = [];
  let si = 0;
  const start =
    room.kind === 'entrance'
      ? { x: room.x + room.w * 0.3, y: room.y + room.h * 0.55 }
      : null;
  for (const plan of room.enemyPlan) {
    for (let i = 0; i < plan.count; i++) {
      let sp = room.spawnPoints[si % room.spawnPoints.length]!;
      si++;
      let x = sp.x + rand(-16, 16);
      let y = sp.y + rand(-16, 16);
      // Hard reject spawns inside the player's safe radius
      if (start) {
        for (let t = 0; t < 16 && Math.hypot(x - start.x, y - start.y) < 150; t++) {
          x = room.x + room.w * rand(0.6, 0.9);
          y = room.y + room.h * rand(0.18, 0.82);
        }
      }
      const enemy = new Enemy(plan.type, x, y, dungeon.difficulty);
      // Brief leash so entrance doesn't instantly swarm
      if (room.kind === 'entrance') enemy.attackCd = rand(0.8, 1.6);
      enemies.push(enemy);
    }
  }
  return enemies;
}

export function spawnBoss(dungeon: Dungeon): BoneKing {
  const room = dungeon.rooms[dungeon.bossRoom]!;
  return new BoneKing(room.x + room.w * 0.55, room.y + room.h * 0.5, dungeon.difficulty);
}

export function isBlocked(dungeon: Dungeon, x: number, y: number, radius: number): boolean {
  const step = 28;
  const pads = [
    [0, 0], [radius, 0], [-radius, 0], [0, radius], [0, -radius],
    [radius * 0.7, radius * 0.7], [-radius * 0.7, radius * 0.7],
  ];
  for (const [ox, oy] of pads) {
    const gx = Math.floor((x + ox) / step);
    const gy = Math.floor((y + oy) / step);
    const t = dungeon.tiles.get(key(gx, gy));
    if (!t || t.kind === 'wall' || t.kind === 'decor' || t.kind === 'pit') return true;
  }
  // Soft bounds: must be near some room or corridor (tile exists as floor)
  const gx = Math.floor(x / step);
  const gy = Math.floor(y / step);
  const t = dungeon.tiles.get(key(gx, gy));
  return !t || t.kind !== 'floor';
}

export function roomAt(dungeon: Dungeon, x: number, y: number): RoomDef | null {
  for (const r of dungeon.rooms) {
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
  }
  return null;
}

export function getTileEntries(dungeon: Dungeon) {
  const out: { gx: number; gy: number; tile: Tile }[] = [];
  for (const [k, tile] of dungeon.tiles) {
    const [xs, ys] = k.split(',');
    out.push({ gx: Number(xs), gy: Number(ys), tile });
  }
  return out;
}
