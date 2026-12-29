import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/Game';
import { generateWorld, isTerrainReachable } from '../src/game/WorldGen';
import { addAwakening } from '../src/game/Awakening';
import { attackEnemy, resolveEnemyPhase, updateEnemyIntents } from '../src/game/Combat';
import { updateExploration } from '../src/game/Exploration';
import { loadSave, saveGame, SaveStorage } from '../src/game/Persistence';
import { createDefaultSave } from '../src/game/Settlement';
import {
  ArtifactId,
  AwakeningPhase,
  ClueType,
  EnemyType,
  GameState,
  POIType,
  Terrain,
} from '../src/core/types';
import { tileAt } from '../src/game/grid';

class MemoryStorage implements SaveStorage {
  data = new Map<string, string>();
  getItem(key: string): string | null { return this.data.get(key) ?? null; }
  setItem(key: string, value: string): void { this.data.set(key, value); }
  removeItem(key: string): void { this.data.delete(key); }
}

function makeGame(seed = 12345): { game: Game; storage: MemoryStorage } {
  const storage = new MemoryStorage();
  const game = new Game(storage);
  game.startExpedition(seed);
  return { game, storage };
}

function walkableNeighbors(state: GameState, x: number, y: number): { x: number; y: number }[] {
  return [
    { x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 },
  ].filter((p) => {
    const tile = tileAt(state, p.x, p.y);
    return tile && tile.terrain !== Terrain.Mountain && !state.enemies.some((e) => e.x === p.x && e.y === p.y);
  });
}

describe('ASHEN KINGDOMS acceptance tests', () => {
  it('1. starts with a valid playable expedition', () => {
    const { game } = makeGame();
    expect(game.mode).toBe('EXPEDITION');
    expect(game.state.tiles).toHaveLength(400);
    expect(game.state.player.hp).toBeGreaterThan(0);
    expect(game.state.pois.some((p) => p.type === POIType.AncientTemple)).toBe(true);
  });

  it('2. moves the Wanderer by one grid tile', () => {
    const { game } = makeGame();
    const from = { x: game.state.player.x, y: game.state.player.y };
    const next = walkableNeighbors(game.state, from.x, from.y)[0];
    expect(next).toBeDefined();
    const dx = next!.x - from.x;
    const dy = next!.y - from.y;
    expect(game.movePlayer(dx, dy)).toBe(true);
    expect(game.state.player.x).toBe(next!.x);
    expect(game.state.player.y).toBe(next!.y);
  });

  it('3. does not allow movement through mountains', () => {
    const { game } = makeGame();
    const mountain = game.state.tiles.find((tile) => tile.terrain === Terrain.Mountain);
    expect(mountain).toBeDefined();
    if (!mountain) return;
    const adjacent = walkableNeighbors(game.state, mountain.x, mountain.y)[0];
    if (!adjacent) return;
    game.state.player.x = adjacent.x;
    game.state.player.y = adjacent.y;
    const dx = Math.sign(mountain.x - adjacent.x);
    const dy = Math.sign(mountain.y - adjacent.y);
    expect(game.movePlayer(dx, dy)).toBe(false);
    expect(game.state.player.x).toBe(adjacent.x);
    expect(game.state.player.y).toBe(adjacent.y);
  });

  it('4. different seeds produce different maps', () => {
    const a = generateWorld(111).tiles.map((t) => t.terrain).join(',');
    const b = generateWorld(112).tiles.map((t) => t.terrain).join(',');
    expect(a).not.toBe(b);
  });

  it('5. the same seed reproduces the same map', () => {
    const a = generateWorld(987654).tiles.map((t) => `${t.terrain}:${t.biome}`).join(',');
    const b = generateWorld(987654).tiles.map((t) => `${t.terrain}:${t.biome}`).join(',');
    expect(a).toBe(b);
  });

  it('6. fog has unknown, revealed, and discovered states', () => {
    const { game } = makeGame();
    const states = new Set(game.state.tiles.map((t) => t.explored));
    expect(states.has('UNKNOWN')).toBe(true);
    expect(states.has('REVEALED')).toBe(true);
    expect(states.has('DISCOVERED')).toBe(true);
  });

  it('7. nearby clues are discovered and available as field notes', () => {
    const { game } = makeGame();
    const clue = game.state.clues[0];
    game.state.player.x = clue.x;
    game.state.player.y = clue.y;
    updateExploration(game.state, game.visionRadius, false);
    expect(clue.discovered).toBe(true);
    expect(game.getFieldNotes().some((note) => note.text === clue.text)).toBe(true);
  });

  it('8. every point of interest is terrain-accessible', () => {
    for (const seed of [1, 42, 999, 12345]) {
      const state = generateWorld(seed);
      for (const poi of state.pois) {
        expect(isTerrainReachable(state, poi)).toBe(true);
      }
    }
  });

  it('9. POI choices have real consequences', () => {
    const { game } = makeGame();
    const camp = game.state.pois.find((p) => p.type === POIType.AbandonedCamp)!;
    game.state.enemies = [];
    game.state.player.x = camp.x;
    game.state.player.y = camp.y;
    const before = game.state.player.inventory.length;
    expect(game.resolvePoiChoice(camp.id, 'search')).toBe(true);
    expect(camp.resolved).toBe(true);
    expect(game.state.player.inventory.length).toBeGreaterThan(before);
    expect(game.state.awakening).toBeGreaterThan(0);
  });

  it('10. Awakening crosses phases at the documented thresholds', () => {
    expect(addAwakening(5, 1).phase).toBe(AwakeningPhase.Stirring);
    expect(addAwakening(11, 1).phase).toBe(AwakeningPhase.TheHunt);
    expect(addAwakening(17, 1).phase).toBe(AwakeningPhase.Eclipse);
    expect(addAwakening(23, 1).phase).toBe(AwakeningPhase.WardenAwakens);
  });

  it('11. enemies detect, telegraph, and attack the player', () => {
    const { game } = makeGame();
    const enemy = game.state.enemies[0];
    game.state.enemies = [enemy];
    game.state.player.x = enemy.x + 1;
    game.state.player.y = enemy.y;
    game.state.player.hp = 20;
    enemy.state = 'IDLE';
    updateEnemyIntents(game.state);
    expect(enemy.state).not.toBe('IDLE');
    expect(enemy.intent?.action).toBe('ATTACK');
    const hp = game.state.player.hp;
    resolveEnemyPhase(game.state, createDefaultSave().upgrades);
    expect(game.state.player.hp).toBeLessThan(hp);
  });

  it('12. combat ends when the target is defeated', () => {
    const { game } = makeGame();
    const enemy = game.state.enemies[0];
    game.state.enemies = [enemy];
    game.state.player.x = enemy.x + 1;
    game.state.player.y = enemy.y;
    enemy.hp = 1;
    const result = attackEnemy(game.state, enemy.id);
    expect(result.valid).toBe(true);
    expect(game.state.enemies).toHaveLength(0);
    expect(game.state.expedition.defeatedEnemies).toBe(1);
  });

  it('13. the temple objective can be completed', () => {
    const { game } = makeGame();
    const temple = game.state.pois.find((p) => p.type === POIType.AncientTemple)!;
    game.state.enemies = [];
    game.state.player.x = temple.x;
    game.state.player.y = temple.y;
    expect(game.resolvePoiChoice(temple.id, 'take')).toBe(true);
    expect(game.state.player.hasFragment).toBe(true);
    expect(game.state.player.inventory.some((i) => i.kind === 'FRAGMENT')).toBe(true);
  });

  it('14. returning to the settlement extracts rewards', () => {
    const { game } = makeGame();
    game.state.enemies = [];
    game.state.player.x = game.state.expedition.startX;
    game.state.player.y = game.state.expedition.startY;
    game.state.player.hasFragment = true;
    expect(game.extract()).toBe(true);
    expect(game.mode).toBe('RESULT');
    expect(game.result?.success).toBe(true);
    expect(game.save.ash).toBeGreaterThan(0);
    expect(game.save.fragments).toBe(1);
  });

  it('15. permanent progress survives a reload', () => {
    const storage = new MemoryStorage();
    const game = new Game(storage);
    game.save.seed = 24680;
    game.save.ash = 42;
    game.save.upgrades.forge = 2;
    game.save.unlockedArtifacts = [ArtifactId.HollowLantern];
    game.save.equipped = [ArtifactId.HollowLantern];
    game.save.discoveries.clues = [ClueType.Smoke];
    game.save.fragments = 2;
    expect(saveGame(game.save, storage)).toBe(true);
    const loaded = loadSave(storage);
    expect(loaded.seed).toBe(24680);
    expect(loaded.ash).toBe(42);
    expect(loaded.upgrades.forge).toBe(2);
    expect(loaded.equipped).toEqual([ArtifactId.HollowLantern]);
    expect(loaded.discoveries.clues).toEqual([ClueType.Smoke]);
    expect(loaded.fragments).toBe(2);
    const reloadedGame = new Game(storage);
    expect(reloadedGame.save.ash).toBe(42);
    expect(reloadedGame.save.upgrades.forge).toBe(2);
  });
});
