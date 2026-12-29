// ============================================================
// Grid utilities: walkability, neighbours, BFS pathfinding.
// Pure functions over GameState — no Three.js here.
// ============================================================
import { GameState, Terrain, Tile, Vec2 } from '../core/types';

export function tileAt(state: GameState, x: number, y: number): Tile | null {
  if (x < 0 || y < 0 || x >= state.width || y >= state.height) return null;
  return state.tiles[y * state.width + x];
}

export function inBounds(state: GameState, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < state.width && y < state.height;
}

export function isWalkableTerrain(tile: Tile | null): boolean {
  if (!tile) return false;
  return tile.terrain !== Terrain.Mountain;
}

/** Is a tile blocked for an entity moving there? */
export function isBlocked(
  state: GameState,
  x: number,
  y: number,
  opts: { ignoreTerrain?: boolean; ignoreId?: string; ignorePlayer?: boolean; ignoreEnemies?: boolean } = {},
): boolean {
  const tile = tileAt(state, x, y);
  if (!tile) return true;
  if (!opts.ignoreTerrain && tile.terrain === Terrain.Mountain) return true;
  // enemy occupancy
  if (!opts.ignoreEnemies) {
    for (const e of state.enemies) {
      if (e.id === opts.ignoreId) continue;
      if (e.x === x && e.y === y) return true;
    }
  }
  if (!opts.ignorePlayer) {
    if (state.player.x === x && state.player.y === y) return true;
  }
  return false;
}

export function manhattan(a: Vec2, b: Vec2): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function chebyshev(a: Vec2, b: Vec2): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

const DIRS = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/**
 * BFS to find the first step from start toward goal.
 * Returns the next tile to move into, or null if unreachable / already there.
 */
export function nextStepToward(
  state: GameState,
  start: Vec2,
  goal: Vec2,
  opts: { ignoreTerrain?: boolean; ignoreId?: string; ignorePlayer?: boolean; ignoreEnemies?: boolean } = {},
): Vec2 | null {
  if (start.x === goal.x && start.y === goal.y) return null;
  const key = (x: number, y: number) => y * state.width + x;
  const visited = new Set<number>([key(start.x, start.y)]);
  const prev = new Map<number, number>();
  const queue: Vec2[] = [start];
  let found = false;
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur.x === goal.x && cur.y === goal.y) {
      found = true;
      break;
    }
    for (const d of DIRS) {
      const nx = cur.x + d.x;
      const ny = cur.y + d.y;
      if (!inBounds(state, nx, ny)) continue;
      const k = key(nx, ny);
      if (visited.has(k)) continue;
      // goal tile itself is allowed even if occupied (we want to path adjacent)
      const isGoal = nx === goal.x && ny === goal.y;
      if (!isGoal && isBlocked(state, nx, ny, opts)) continue;
      visited.add(k);
      prev.set(k, key(cur.x, cur.y));
      queue.push({ x: nx, y: ny });
    }
  }
  if (!found) return null;
  // walk back from goal to start
  let curK = key(goal.x, goal.y);
  const startK = key(start.x, start.y);
  if (curK === startK) return null;
  let stepK = curK;
  while (prev.get(stepK) !== startK) {
    const p = prev.get(stepK);
    if (p === undefined) return null;
    stepK = p;
  }
  return { x: stepK % state.width, y: Math.floor(stepK / state.width) };
}

/** Full path (list of tiles, excluding start) from start to goal. */
export function findPath(
  state: GameState,
  start: Vec2,
  goal: Vec2,
  opts: { ignoreTerrain?: boolean; ignoreId?: string; ignorePlayer?: boolean; ignoreEnemies?: boolean } = {},
): Vec2[] | null {
  if (start.x === goal.x && start.y === goal.y) return [];
  const key = (x: number, y: number) => y * state.width + x;
  const visited = new Set<number>([key(start.x, start.y)]);
  const prev = new Map<number, number>();
  const queue: Vec2[] = [start];
  let found = false;
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur.x === goal.x && cur.y === goal.y) {
      found = true;
      break;
    }
    for (const d of DIRS) {
      const nx = cur.x + d.x;
      const ny = cur.y + d.y;
      if (!inBounds(state, nx, ny)) continue;
      const k = key(nx, ny);
      if (visited.has(k)) continue;
      const isGoal = nx === goal.x && ny === goal.y;
      if (!isGoal && isBlocked(state, nx, ny, opts)) continue;
      visited.add(k);
      prev.set(k, key(cur.x, cur.y));
      queue.push({ x: nx, y: ny });
    }
  }
  if (!found) return null;
  const path: Vec2[] = [];
  let curK = key(goal.x, goal.y);
  const startK = key(start.x, start.y);
  while (curK !== startK) {
    path.unshift({ x: curK % state.width, y: Math.floor(curK / state.width) });
    const p = prev.get(curK);
    if (p === undefined) return null;
    curK = p;
  }
  return path;
}

/** Simple line-of-sight (Bresenham) ignoring terrain for ranged checks. */
export function hasLineOfSight(state: GameState, a: Vec2, b: Vec2): boolean {
  let x0 = a.x;
  let y0 = a.y;
  const x1 = b.x;
  const y1 = b.y;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let guard = 0;
  while (guard++ < 100) {
    if (x0 === x1 && y0 === y1) return true;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
    // mountains block sight
    const t = tileAt(state, x0, y0);
    if (t && t.terrain === Terrain.Mountain && !(x0 === x1 && y0 === y1)) {
      // allow the endpoints themselves
      if (!(x0 === a.x && y0 === a.y)) return false;
    }
  }
  return true;
}
