import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/Game';
import { attackEnemy, updateEnemyIntents } from '../src/game/Combat';
import { tileAt } from '../src/game/grid';
import { ArtifactId, POIType, Terrain } from '../src/core/types';

class MemoryStorage {
  data = new Map<string, string>();
  getItem(key: string): string | null { return this.data.get(key) ?? null; }
  setItem(key: string, value: string): void { this.data.set(key, value); }
  removeItem(key: string): void { this.data.delete(key); }
}

describe('permanent systems', () => {
  it('upgrades cost Ash and change the next expedition stats', () => {
    const game = new Game(new MemoryStorage());
    game.save.ash = 100;
    expect(game.upgrade('forge')).toBe(true);
    expect(game.save.upgrades.forge).toBe(1);
    expect(game.save.ash).toBe(94);
    game.startExpedition(42);
    expect(game.state.player.maxHp).toBe(22);
  });

  it('tower artifacts are equipped and secured by extraction', () => {
    const game = new Game(new MemoryStorage());
    game.startExpedition(42);
    const tower = game.state.pois.find((p) => p.type === POIType.ForgottenTower)!;
    const artifact = tower.rewardArtifact!;
    game.state.enemies = [];
    game.state.player.x = tower.x;
    game.state.player.y = tower.y;
    expect(game.resolvePoiChoice(tower.id, 'search')).toBe(true);
    expect(game.state.player.artifacts).toContain(artifact);
    game.state.player.x = game.state.expedition.startX;
    game.state.player.y = game.state.expedition.startY;
    expect(game.extract()).toBe(true);
    expect(game.save.unlockedArtifacts).toContain(artifact);
  });

  it('archives field notes across expeditions and reloads', () => {
    const storage = new MemoryStorage();
    const game = new Game(storage);
    game.startExpedition(314159);
    const clue = game.state.clues[0];
    const neighbor = [
      { x: clue.x + 1, y: clue.y }, { x: clue.x - 1, y: clue.y },
      { x: clue.x, y: clue.y + 1 }, { x: clue.x, y: clue.y - 1 },
    ].find((p) => tileAt(game.state, p.x, p.y)?.terrain !== Terrain.Mountain)!;
    game.state.enemies = [];
    game.state.player.x = neighbor.x;
    game.state.player.y = neighbor.y;
    expect(game.movePlayer(clue.x - neighbor.x, clue.y - neighbor.y)).toBe(true);
    expect(clue.discovered).toBe(true);
    const permanentId = `${game.state.seed}:${clue.id}`;
    expect(game.save.fieldNotes.some((note) => note.id === permanentId)).toBe(true);
    game.returnToSettlement();
    expect(game.getFieldNotes().some((note) => note.id === permanentId)).toBe(true);
    const reloaded = new Game(storage);
    expect(reloaded.getFieldNotes().some((note) => note.id === permanentId)).toBe(true);
  });

  it('death loses new loot but preserves earlier unlocks', () => {
    const game = new Game(new MemoryStorage());
    game.startExpedition(42);
    game.save.unlockedArtifacts = [ArtifactId.HollowLantern];
    game.state.player.artifacts = [];
    game.state.player.inventory.push({
      id: 'test-loot', kind: 'ARTIFACT', name: 'Bone Heart', artifactId: ArtifactId.BoneHeart,
    });
    const enemy = game.state.enemies[0];
    game.state.enemies = [enemy];
    enemy.hp = 99;
    enemy.maxHp = 99;
    enemy.state = 'HUNTING';
    const adjacent = [
      { x: enemy.x + 1, y: enemy.y }, { x: enemy.x - 1, y: enemy.y },
      { x: enemy.x, y: enemy.y + 1 }, { x: enemy.x, y: enemy.y - 1 },
    ].find((p) => tileAt(game.state, p.x, p.y)?.terrain !== Terrain.Mountain)!;
    game.state.player.x = adjacent.x;
    game.state.player.y = adjacent.y;
    game.state.player.hp = 1;
    updateEnemyIntents(game.state);
    expect(game.attack()).toBe(true);
    expect(game.mode).toBe('RESULT');
    expect(game.result?.success).toBe(false);
    expect(game.result?.artifactsLost).toContain(ArtifactId.BoneHeart);
    expect(game.save.unlockedArtifacts).toEqual([ArtifactId.HollowLantern]);
  });

  it('persists and resumes an active expedition across reloads', () => {
    const storage = new MemoryStorage();
    const game = new Game(storage);
    game.startExpedition(777);
    game.state.awakening = 7;
    game.state.turn = 9;
    game.defend();
    const reloaded = new Game(storage);
    expect(reloaded.hasSavedRun()).toBe(true);
    expect(reloaded.resumeExpedition()).toBe(true);
    expect(reloaded.mode).toBe('EXPEDITION');
    expect(reloaded.state.seed).toBe(777);
    expect(reloaded.state.turn).toBe(10);
    reloaded.state.player.x = reloaded.state.expedition.startX;
    reloaded.state.player.y = reloaded.state.expedition.startY;
    expect(reloaded.extract()).toBe(true);
    expect(new Game(storage).hasSavedRun()).toBe(false);
  });

  it('supports Broken Caravan repair and Strange Portal calming', () => {
    const game = new Game(new MemoryStorage());
    game.startExpedition(555);
    game.state.enemies = [];
    const caravan = game.state.pois.find((p) => p.type === POIType.BrokenCaravan)!;
    const portal = game.state.pois.find((p) => p.type === POIType.StrangePortal)!;
    expect(caravan).toBeDefined();
    expect(portal).toBeDefined();

    game.state.player.hp = 10;
    game.state.player.mana = 2;
    game.state.player.x = caravan.x;
    game.state.player.y = caravan.y;
    expect(game.resolvePoiChoice(caravan.id, 'repair')).toBe(true);
    expect(game.state.player.hp).toBe(16);
    expect(game.state.player.mana).toBe(4);

    game.state.awakening = 8;
    game.state.player.x = portal.x;
    game.state.player.y = portal.y;
    expect(game.resolvePoiChoice(portal.id, 'seal')).toBe(true);
    expect(game.state.awakening).toBeLessThan(8);
  });

  it('completes the Bone Stag contract by defeating the target', () => {
    const game = new Game(new MemoryStorage());
    game.startExpedition(2025, 'BONE_STAG');
    const stag = game.state.enemies.find((e) => e.isContractTarget)!;
    expect(stag).toBeDefined();
    game.state.enemies = [stag];
    game.state.player.x = stag.x + 1;
    game.state.player.y = stag.y;
    stag.hp = 1;
    expect(attackEnemy(game.state, stag.id).valid).toBe(true);
    expect(game.state.player.hasFragment).toBe(true);
    game.state.player.x = game.state.expedition.startX;
    game.state.player.y = game.state.expedition.startY;
    expect(game.extract()).toBe(true);
    expect(game.result?.success).toBe(true);
    expect(game.result?.message).toContain('Bone Stag');
  });

  it('activates new v1.0 artifact mechanics across combat, exploration, and extraction', () => {
    const game = new Game(new MemoryStorage());
    game.save.unlockedArtifacts = [
      ArtifactId.GlassDagger,
      ArtifactId.AshenBell,
      ArtifactId.IronRosary,
    ];
    game.save.equipped = [
      ArtifactId.GlassDagger,
      ArtifactId.AshenBell,
      ArtifactId.IronRosary,
    ];
    game.startExpedition(9001);

    // Glass Dagger bonus vs IDLE enemy
    const enemy = game.state.enemies[0];
    game.state.enemies = [enemy];
    enemy.state = 'IDLE';
    enemy.hp = 20;
    enemy.maxHp = 20;
    game.state.player.x = enemy.x + 1;
    game.state.player.y = enemy.y;
    expect(attackEnemy(game.state, enemy.id).valid).toBe(true);
    expect(enemy.hp).toBe(20 - (game.state.player.attack + 4));

    // Iron Rosary discounts first positive-cost POI Awakening by 1
    const camp = game.state.pois.find((p) => p.type === POIType.AbandonedCamp)!;
    game.state.awakening = 0;
    game.state.player.x = camp.x;
    game.state.player.y = camp.y;
    expect(game.resolvePoiChoice(camp.id, 'search')).toBe(true);
    expect(game.state.awakening).toBe(1);

    // Hearth Ember increases extraction Ash by +15%
    game.state.player.artifacts = [ArtifactId.HearthEmber];
    const withEmber = game.getExtractionPreview().ash;
    game.state.player.artifacts = [];
    const withoutEmber = game.getExtractionPreview().ash;
    expect(withEmber).toBeGreaterThan(withoutEmber);
  });
});
