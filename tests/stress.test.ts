import { expect, it } from 'vitest';
import { generateWorld, isTerrainReachable } from '../src/game/WorldGen';
import { ClueType, EnemyType, POIType, Terrain } from '../src/core/types';
import { Game } from '../src/game/Game';

it('stress: generation remains connected and unique over many seeds', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const state = generateWorld(seed);
    const poiKeys = state.pois.map((p) => `${p.x},${p.y}`);
    expect(new Set(poiKeys).size, `duplicate POI at seed ${seed}`).toBe(poiKeys.length);
    for (const poi of state.pois) expect(isTerrainReachable(state, poi), `unreachable POI at seed ${seed}`).toBe(true);
    expect(state.tiles.some((t) => t.terrain === Terrain.Forest)).toBe(true);
    expect(state.tiles.some((t) => t.terrain === Terrain.Mountain)).toBe(true);
    expect(state.tiles.some((t) => t.terrain === Terrain.Swamp)).toBe(true);
    expect(new Set(state.clues.map((c) => c.type))).toEqual(new Set(Object.values(ClueType)));
    expect(state.enemies.some((e) => e.type === EnemyType.BoneStalker)).toBe(true);
    expect(state.enemies.some((e) => e.type === EnemyType.Wraith)).toBe(true);
    expect(state.enemies.some((e) => e.type === EnemyType.Cultist)).toBe(true);
  }
});

it('stress: a full objective and extraction loop works without rendering', () => {
  const game = new Game();
  game.startExpedition(777);
  game.state.enemies = [];
  const temple = game.state.pois.find((p) => p.type === POIType.AncientTemple)!;
  game.state.player.x = temple.x;
  game.state.player.y = temple.y;
  expect(game.resolvePoiChoice(temple.id, 'take')).toBe(true);
  game.state.player.x = game.state.expedition.startX;
  game.state.player.y = game.state.expedition.startY;
  expect(game.extract()).toBe(true);
  expect(game.save.fragments).toBe(1);
  game.returnToSettlement();
  expect(game.mode).toBe('SETTLEMENT');
});
