import { expect, it } from 'vitest';
import { Game } from '../src/game/Game';
import { findPath } from '../src/game/grid';
import { nearestEnemy } from '../src/game/Combat';
import { POIType } from '../src/core/types';

it('playthrough: normal movement, combat, objective, and extraction work together', () => {
  const game = new Game();
  game.startExpedition(2024);
  const temple = game.state.pois.find((p) => p.type === POIType.AncientTemple)!;
  let guard = 0;

  const goTo = (x: number, y: number) => {
    while ((game.state.player.x !== x || game.state.player.y !== y) && guard++ < 400 && game.mode === 'EXPEDITION') {
      if (game.state.player.hp <= 0) return;
      const state = game.state;
      const path = findPath(state, state.player, { x, y }, { ignorePlayer: true, ignoreEnemies: true });
      const next = path?.[0];
      const blocking = next ? state.enemies.find((e) => e.x === next.x && e.y === next.y) : undefined;
      const adjacent = nearestEnemy(state, 1);
      const nearby = nearestEnemy(state, 4, true);
      const close = nearestEnemy(state, 2, true);
      const shouldFight = Boolean(blocking || close);

      if (shouldFight && nearby && state.player.mana >= 2) {
        game.magic();
      } else if (shouldFight && adjacent) {
        game.attack();
      } else if (shouldFight && close) {
        const fightPath = findPath(state, state.player, close, { ignorePlayer: true });
        const step = fightPath?.[0];
        if (step) game.movePlayer(step.x - state.player.x, step.y - state.player.y);
        else game.defend();
      } else if (next) {
        game.movePlayer(next.x - state.player.x, next.y - state.player.y);
      } else {
        game.defend();
      }
    }
  };

  goTo(temple.x, temple.y);
  expect(game.currentPoi?.id).toBe(temple.id);
  expect(game.resolvePoiChoice(temple.id, 'take')).toBe(true);
  expect(game.state.player.hasFragment).toBe(true);

  goTo(game.state.expedition.startX, game.state.expedition.startY);
  expect(game.isAtSettlement()).toBe(true);
  expect(game.extract()).toBe(true);
  expect(game.result?.success).toBe(true);
  expect(game.save.fragments).toBe(1);
});
