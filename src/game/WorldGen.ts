// ============================================================
// Seeded, structured 20x20 world generation.
// No Three.js objects are created here: the result is plain data.
// ============================================================
import { RNG } from '../core/rng';
import {
  ArtifactId,
  Biome,
  Clue,
  ClueType,
  Enemy,
  EnemyType,
  FogState,
  GameState,
  PointOfInterest,
  POIType,
  ResourceType,
  SettlementUpgrades,
  Terrain,
  Tile,
} from '../core/types';
import { ALL_ARTIFACT_IDS, recomputeStats } from './Artifacts';
import { CONTRACTS } from './Contracts';
import { ContractId } from '../core/types';
import { baseStats, createDefaultSave } from './Settlement';
import { manhattan } from './grid';

const POI_INFO: Record<POIType, { name: string; description: string }> = {
  [POIType.AbandonedCamp]: {
    name: 'Abandoned Camp',
    description: 'A cold fire ring and a torn pack. Someone left in a hurry.',
  },
  [POIType.AncientShrine]: {
    name: 'Ancient Shrine',
    description: 'A stone altar hums with a light that does not belong to the day.',
  },
  [POIType.MonsterDen]: {
    name: 'Monster Den',
    description: 'Bones and broken branches mark the entrance to a den.',
  },
  [POIType.ForgottenTower]: {
    name: 'Forgotten Tower',
    description: 'A leaning tower. Something metallic glints inside.',
  },
  [POIType.AncientTemple]: {
    name: 'Ancient Temple',
    description: 'The Hollow Shrine. An ancient fragment rests beyond the door.',
  },
  [POIType.BrokenCaravan]: {
    name: 'Broken Caravan',
    description: 'Splintered wagon wheels and scattered crates beside the mud.',
  },
  [POIType.StrangePortal]: {
    name: 'Strange Portal',
    description: 'Two runic monoliths crackle around a tear in the pale air.',
  },
};

interface PathNode {
  x: number;
  y: number;
  g: number;
  f: number;
}

function keyOf(state: Pick<GameState, 'width'>, x: number, y: number): number {
  return y * state.width + x;
}

/** A* used only while generating roads; mountains may be carved through. */
function carveRoad(tiles: Tile[], width: number, height: number, from: { x: number; y: number }, to: { x: number; y: number }): void {
  const at = (x: number, y: number) => tiles[keyOf({ width }, x, y)];
  const open: PathNode[] = [{ x: from.x, y: from.y, g: 0, f: manhattan(from, to) }];
  const came = new Map<number, number>();
  const best = new Map<number, number>([[keyOf({ width }, from.x, from.y), 0]]);
  const closed = new Set<number>();
  let guard = 0;
  while (open.length && guard++ < 5000) {
    let bestIndex = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIndex].f) bestIndex = i;
    }
    const current = open.splice(bestIndex, 1)[0];
    const ck = keyOf({ width }, current.x, current.y);
    if (closed.has(ck)) continue;
    closed.add(ck);
    if (current.x === to.x && current.y === to.y) {
      let k = ck;
      const startK = keyOf({ width }, from.x, from.y);
      while (k !== startK) {
        const x = k % width;
        const y = Math.floor(k / width);
        if (!(x === from.x && y === from.y)) at(x, y).terrain = Terrain.Road;
        const previous = came.get(k);
        if (previous === undefined) break;
        k = previous;
      }
      return;
    }
    const neighbours = [
      { x: current.x + 1, y: current.y },
      { x: current.x - 1, y: current.y },
      { x: current.x, y: current.y + 1 },
      { x: current.x, y: current.y - 1 },
    ];
    for (const n of neighbours) {
      if (n.x < 0 || n.y < 0 || n.x >= width || n.y >= height) continue;
      const nk = keyOf({ width }, n.x, n.y);
      if (closed.has(nk)) continue;
      const terrain = at(n.x, n.y).terrain;
      const step = terrain === Terrain.Mountain ? 12 : terrain === Terrain.Swamp ? 4 : terrain === Terrain.Road ? 0.4 : 1;
      const ng = current.g + step;
      if (ng >= (best.get(nk) ?? Infinity)) continue;
      best.set(nk, ng);
      came.set(nk, ck);
      open.push({ x: n.x, y: n.y, g: ng, f: ng + manhattan(n, to) });
    }
  }
}

function reachable(tiles: Tile[], width: number, height: number, start: { x: number; y: number }): Set<number> {
  const seen = new Set<number>();
  const queue = [start];
  seen.add(keyOf({ width }, start.x, start.y));
  while (queue.length) {
    const cur = queue.shift()!;
    for (const d of [
      { x: 1, y: 0 },
      { x: -1, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: -1 },
    ]) {
      const x = cur.x + d.x;
      const y = cur.y + d.y;
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const k = keyOf({ width }, x, y);
      if (seen.has(k)) continue;
      if (tiles[k].terrain === Terrain.Mountain) continue;
      seen.add(k);
      queue.push({ x, y });
    }
  }
  return seen;
}

function directionName(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const vertical = dy < 0 ? 'north' : 'south';
  const horizontal = dx < 0 ? 'west' : 'east';
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return 'nearby';
  if (Math.abs(dx) <= Math.abs(dy) * 0.45) return vertical;
  if (Math.abs(dy) <= Math.abs(dx) * 0.45) return horizontal;
  return `${vertical}-${horizontal}`;
}

function clueText(type: ClueType, from: { x: number; y: number }, to: { x: number; y: number }): string {
  const dir = directionName(from, to);
  switch (type) {
    case ClueType.Smoke:
      return `Smoke drifts to the ${dir}. Something has made camp nearby.`;
    case ClueType.BirdCircles:
      return `Birds circle to the ${dir}. Something large is feeding.`;
    case ClueType.StrangeLight:
      return `A strange light flickers to the ${dir}, between the trees.`;
    case ClueType.BrokenTrees:
      return `Broken trees and deep tracks lead to the ${dir}.`;
  }
}

function makeEnemy(id: string, type: EnemyType, x: number, y: number, guardingDen?: string): Enemy {
  const stats: Record<EnemyType, { hp: number; attack: number }> = {
    [EnemyType.BoneStalker]: { hp: 9, attack: 3 },
    [EnemyType.Wraith]: { hp: 11, attack: 3 },
    [EnemyType.Cultist]: { hp: 9, attack: 2 },
    [EnemyType.Warden]: { hp: 28, attack: 5 },
  };
  return {
    id,
    type,
    x,
    y,
    hp: stats[type].hp,
    maxHp: stats[type].hp,
    attack: stats[type].attack,
    state: 'IDLE',
    defending: false,
    guardingDen,
  };
}

export function generateWorld(
  seed: number,
  upgrades: SettlementUpgrades = createDefaultSave().upgrades,
  equipped: ArtifactId[] = [],
  contractId: ContractId = 'HOLLOW_SHRINE',
): GameState {
  const contractDef = CONTRACTS[contractId] ?? CONTRACTS.HOLLOW_SHRINE;
  const rng = new RNG(seed);
  const width = 20;
  const height = 20;
  const tiles: Tile[] = [];

  // 1. Base terrain and coherent biome regions.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      tiles.push({
        x,
        y,
        terrain: Terrain.Forest,
        biome: Biome.Forest,
        explored: FogState.Unknown,
        visible: false,
        danger: 0,
      });
    }
  }

  const paintCluster = (type: Terrain, biome: Biome, size: number) => {
    let x = rng.int(2, width - 3);
    let y = rng.int(2, height - 3);
    for (let i = 0; i < size; i++) {
      if (x >= 0 && y >= 0 && x < width && y < height) {
        const tile = tiles[keyOf({ width }, x, y)];
        // Keep the future settlement area open and varied.
        if (!(x <= 3 && y >= 6 && y <= 13)) {
          tile.terrain = type;
          tile.biome = biome;
        }
      }
      const d = rng.direction();
      x = Math.max(1, Math.min(width - 2, x + d.x + (rng.bool(0.25) ? d.x : 0)));
      y = Math.max(1, Math.min(height - 2, y + d.y + (rng.bool(0.25) ? d.y : 0)));
    }
  };

  for (let i = 0; i < 5; i++) {
    paintCluster(Terrain.Mountain, Biome.Mountain, rng.int(9, 18));
  }
  for (let i = 0; i < 5; i++) {
    paintCluster(Terrain.Swamp, Biome.Swamp, rng.int(8, 16));
  }

  // 2. Settlement on the western edge, always connected by a carved route.
  const start = { x: rng.int(1, 2), y: rng.int(7, 12) };
  const startTile = tiles[keyOf({ width }, start.x, start.y)];
  startTile.terrain = Terrain.Settlement;
  startTile.biome = Biome.Forest;

  // Choose a distant temple, then carve a route so it is always accessible.
  const candidates: { x: number; y: number }[] = [];
  for (let y = 2; y < height - 2; y++) {
    for (let x = 7; x < width - 2; x++) {
      if (manhattan(start, { x, y }) >= 12) candidates.push({ x, y });
    }
  }
  const temple = candidates.length
    ? candidates.reduce((best, c) => {
        const score = manhattan(start, c) + rng.range(0, 5);
        const bestScore = manhattan(start, best) + 2.5;
        return score > bestScore ? c : best;
      })
    : { x: width - 3, y: height - 3 };
  carveRoad(tiles, width, height, start, temple);
  tiles[keyOf({ width }, temple.x, temple.y)].terrain = Terrain.Road;

  const poiTypes = [
    POIType.AbandonedCamp,
    POIType.AncientShrine,
    POIType.MonsterDen,
    POIType.ForgottenTower,
    POIType.AncientTemple,
    POIType.BrokenCaravan,
    POIType.StrangePortal,
  ];
  const pois: PointOfInterest[] = [];
  const occupied = new Set<number>([keyOf({ width }, start.x, start.y)]);

  const choosePoiSpot = (type: POIType, index: number) => {
    if (type === POIType.AncientTemple) return temple;
    const reach = reachable(tiles, width, height, start);
    let pool = tiles.filter((t) => {
      const k = keyOf({ width }, t.x, t.y);
      if (!reach.has(k) || occupied.has(k)) return false;
      if (t.terrain === Terrain.Mountain || t.terrain === Terrain.Settlement) return false;
      if (manhattan(start, t) < 4) return false;
      if (manhattan(temple, t) < 3) return false;
      return pois.every((p) => manhattan(p, t) >= 3) || index > 4;
    });
    if (pool.length < 3) {
      pool = tiles.filter((t) => {
        const k = keyOf({ width }, t.x, t.y);
        return reach.has(k) && !occupied.has(k) && t.terrain !== Terrain.Mountain && t.terrain !== Terrain.Settlement;
      });
    }
    // Prefer a non-road tile, but never reject an otherwise valid map.
    const nonRoad = pool.filter((t) => t.terrain !== Terrain.Road);
    const source = nonRoad.length ? nonRoad : pool;
    if (!source.length) return { x: temple.x, y: temple.y };
    return rng.pick(source);
  };

  let artifactCursor = rng.int(0, ALL_ARTIFACT_IDS.length - 1);
  for (let i = 0; i < poiTypes.length; i++) {
    const type = poiTypes[i];
    const pos = choosePoiSpot(type, i);
    const k = keyOf({ width }, pos.x, pos.y);
    occupied.add(k);
    const id = `poi-${i}`;
    const info = POI_INFO[type];
    const poi: PointOfInterest = {
      id,
      type,
      x: pos.x,
      y: pos.y,
      state: 'UNDISCOVERED',
      name: type === POIType.AncientTemple && contractId === 'LOST_CARTOGRAPHER'
        ? "Cartographer's Cache"
        : info.name,
      description: type === POIType.AncientTemple && contractId === 'LOST_CARTOGRAPHER'
        ? "The missing explorer's leather satchel rests beneath a cairn."
        : info.description,
      resolved: false,
    };
    if (type === POIType.ForgottenTower || type === POIType.AncientShrine || type === POIType.StrangePortal) {
      poi.rewardArtifact = ALL_ARTIFACT_IDS[artifactCursor % ALL_ARTIFACT_IDS.length];
      artifactCursor += 1;
    }
    pois.push(poi);
    tiles[k].poiId = id;
  }

  // 3. Environmental clues sit on approach tiles, never directly on a POI.
  const clues: Clue[] = [];
  const clueTypes: ClueType[] = [
    ClueType.Smoke,
    ClueType.BirdCircles,
    ClueType.StrangeLight,
    ClueType.BrokenTrees,
    ClueType.StrangeLight,
    ClueType.BrokenTrees,
    ClueType.BirdCircles,
  ];
  for (let i = 0; i < pois.length; i++) {
    const poi = pois[i];
    const reach = reachable(tiles, width, height, start);
    const near = tiles.filter((t) => {
      const k = keyOf({ width }, t.x, t.y);
      const d = manhattan(poi, t);
      return reach.has(k) && d >= 1 && d <= 4 && !occupied.has(k) && !t.clueId && t.terrain !== Terrain.Mountain;
    });
    const spot = near.length ? rng.pick(near) : tiles.find((t) => !occupied.has(keyOf({ width }, t.x, t.y)) && !t.clueId && t.terrain !== Terrain.Mountain);
    if (!spot) continue;
    const type = clueTypes[i % clueTypes.length];
    const id = `clue-${i}`;
    const clue: Clue = {
      id,
      type,
      x: spot.x,
      y: spot.y,
      text: clueText(type, spot, poi),
      discovered: false,
      pointsToPoi: poi.id,
    };
    clues.push(clue);
    spot.clueId = id;
    occupied.add(keyOf({ width }, spot.x, spot.y));
  }

  // 4. Small resources reward detours without creating an economy simulation.
  const reachForResources = reachable(tiles, width, height, start);
  for (const tile of tiles) {
    const k = keyOf({ width }, tile.x, tile.y);
    if (!reachForResources.has(k) || occupied.has(k) || tile.resource) continue;
    if (tile.terrain === Terrain.Mountain || tile.terrain === Terrain.Settlement) continue;
    if (!rng.bool(0.075)) continue;
    const type: ResourceType = tile.terrain === Terrain.Swamp ? 'HERB' : rng.bool(0.25) ? 'ORE' : 'HERB';
    tile.resource = { type, taken: false };
  }

  // 5. Enemies: one of each basic behavior, plus a roaming stalker.
  const enemies: Enemy[] = [];
  const enemyOccupied = new Set<number>();
  const addEnemyNear = (
    type: EnemyType,
    center: { x: number; y: number },
    guardingDen?: string,
    exact = false,
    minStartDist = 5,
    maxCenterDist = 4,
  ) => {
    const reach = reachable(tiles, width, height, start);
    let pool = tiles.filter((t) => {
      const k = keyOf({ width }, t.x, t.y);
      const fromStart = manhattan(start, t);
      return reach.has(k) && !enemyOccupied.has(k) && !(t.x === start.x && t.y === start.y) &&
        (exact
          ? t.x === center.x && t.y === center.y
          : fromStart >= minStartDist && manhattan(center, t) <= maxCenterDist && manhattan(center, t) >= 1);
    });
    if (!pool.length && !exact) {
      pool = tiles.filter((t) =>
        reach.has(keyOf({ width }, t.x, t.y)) &&
        !enemyOccupied.has(keyOf({ width }, t.x, t.y)) &&
        manhattan(start, t) >= Math.max(5, minStartDist));
    }
    if (!pool.length) return;
    const spot = exact ? pool[0] : rng.pick(pool);
    const id = `enemy-${enemies.length}`;
    enemies.push(makeEnemy(id, type, spot.x, spot.y, guardingDen));
    enemyOccupied.add(keyOf({ width }, spot.x, spot.y));
  };
  const den = pois.find((p) => p.type === POIType.MonsterDen)!;
  const tower = pois.find((p) => p.type === POIType.ForgottenTower)!;
  addEnemyNear(EnemyType.BoneStalker, den, den.id, true);
  addEnemyNear(EnemyType.Wraith, temple, undefined, false, 6, 4);
  addEnemyNear(EnemyType.Cultist, tower, undefined, false, 6, 4);
  addEnemyNear(EnemyType.BoneStalker, { x: start.x, y: start.y }, undefined, false, 5, 9);

  if (contractId === 'BONE_STAG') {
    const reach = reachable(tiles, width, height, start);
    const swampPool = tiles.filter((t) =>
      reach.has(keyOf({ width }, t.x, t.y)) &&
      t.terrain === Terrain.Swamp &&
      !enemyOccupied.has(keyOf({ width }, t.x, t.y)) &&
      manhattan(start, t) >= 10);
    const fallbackPool = tiles.filter((t) =>
      reach.has(keyOf({ width }, t.x, t.y)) &&
      t.terrain !== Terrain.Mountain &&
      !enemyOccupied.has(keyOf({ width }, t.x, t.y)) &&
      manhattan(start, t) >= 10);
    const spot = swampPool.length ? rng.pick(swampPool) : fallbackPool.length ? rng.pick(fallbackPool) : undefined;
    if (spot) {
      enemies.push({
        id: 'contract-bone-stag',
        type: EnemyType.BoneStalker,
        x: spot.x,
        y: spot.y,
        hp: 16,
        maxHp: 16,
        attack: 4,
        state: 'IDLE',
        defending: false,
        isContractTarget: true,
      });
      enemyOccupied.add(keyOf({ width }, spot.x, spot.y));
    }
  }

  // 6. Danger is data for the UI and enemy behavior, not a renderer concern.
  for (const tile of tiles) {
    let danger = tile.terrain === Terrain.Mountain ? 2 : tile.terrain === Terrain.Swamp ? 1 : 0;
    for (const enemy of enemies) {
      if (manhattan(tile, enemy) <= 2) danger += 2;
    }
    if (manhattan(tile, temple) <= 2) danger += 1;
    tile.danger = Math.min(3, danger);
  }

  const stats = baseStats(upgrades);
  const player = {
    x: start.x,
    y: start.y,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    attack: stats.attack,
    defense: stats.defense,
    magic: stats.magic,
    mana: stats.maxMana,
    maxMana: stats.maxMana,
    defending: false,
    artifacts: equipped.filter((id) => ALL_ARTIFACT_IDS.includes(id)).slice(0, 3),
    inventory: [],
    hasFragment: false,
    turnsOutside: 0,
  };
  recomputeStats(player, stats);
  player.hp = player.maxHp;
  player.mana = player.maxMana;

  return {
    seed,
    width,
    height,
    tiles,
    player,
    enemies,
    pois,
    clues,
    awakening: 0,
    turn: 0,
    expedition: {
      id: `expedition-${seed}`,
      name: contractDef.name,
      contract: contractDef.rumor,
      objective: contractDef.objective,
      contractId: contractDef.id,
      contractBonus: contractDef.bonusAsh,
      seed,
      startX: start.x,
      startY: start.y,
      templeX: temple.x,
      templeY: temple.y,
      discoveredPois: 0,
      totalPois: pois.length,
      defeatedEnemies: 0,
      cluesFound: 0,
      awakenedAtExtract: 0,
    },
  };
}

// Exported for tests and for connectivity checks.
export function isTerrainReachable(state: GameState, target: { x: number; y: number }): boolean {
  const start = { x: state.expedition.startX, y: state.expedition.startY };
  return reachable(state.tiles, state.width, state.height, start).has(keyOf(state, target.x, target.y));
}
