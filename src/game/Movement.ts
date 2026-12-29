// ============================================================
// Grid movement and click-to-move timing.
// The controller mutates only plain player coordinates and delegates
// turn resolution to the Game through hooks.
// ============================================================
import { AUTOMOVE_INTERVAL } from '../core/constants';
import { GameState, Terrain, Vec2 } from '../core/types';
import { findPath, tileAt } from './grid';

export interface MovementHooks {
  canAct(): boolean;
  getState(): GameState;
  onMoved(fromAuto: boolean): void;
  shouldStopAtInteraction(): boolean;
  shouldStopForThreat?(): boolean;
  onBumpEnemy?(enemyId: string): boolean;
  onClickEnemy?(enemyId: string): boolean;
  notify(text: string): void;
}

export class MovementController {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private path: Vec2[] = [];

  constructor(private hooks: MovementHooks) {}

  cancel(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.path = [];
  }

  movePlayer(dx: number, dy: number): boolean {
    if (!this.hooks.canAct()) return false;
    this.cancel();
    return this.step(dx, dy, false);
  }

  private step(dx: number, dy: number, fromAuto: boolean): boolean {
    if (!this.hooks.canAct()) return false;
    const state = this.hooks.getState();
    const x = state.player.x + dx;
    const y = state.player.y + dy;
    const tile = tileAt(state, x, y);
    if (!tile || tile.terrain === Terrain.Mountain) {
      if (!fromAuto) this.hooks.notify('Mountains block the way.');
      return false;
    }
    const enemy = state.enemies.find((e) => e.x === x && e.y === y);
    if (enemy) {
      if (!fromAuto && this.hooks.onBumpEnemy) return this.hooks.onBumpEnemy(enemy.id);
      if (!fromAuto) this.hooks.notify('An enemy blocks that tile.');
      return false;
    }
    state.player.defending = false;
    state.player.x = x;
    state.player.y = y;
    this.hooks.onMoved(fromAuto);
    return true;
  }

  private autoStep(): void {
    if (!this.path.length || !this.hooks.canAct()) {
      this.cancel();
      return;
    }
    const state = this.hooks.getState();
    const next = this.path.shift()!;
    const dx = next.x - state.player.x;
    const dy = next.y - state.player.y;
    if (Math.abs(dx) + Math.abs(dy) !== 1 || !this.step(dx, dy, true)) {
      this.cancel();
      return;
    }
    if (this.hooks.shouldStopAtInteraction()) {
      this.cancel();
      return;
    }
    if (this.path.length && this.hooks.shouldStopForThreat?.()) {
      this.cancel();
      this.hooks.notify('Threat nearby — movement halted.');
      return;
    }
    if (this.path.length && this.hooks.canAct()) {
      this.timer = setTimeout(() => this.autoStep(), AUTOMOVE_INTERVAL);
    } else {
      this.cancel();
    }
  }

  moveTo(x: number, y: number): boolean {
    if (!this.hooks.canAct()) return false;
    this.cancel();
    const state = this.hooks.getState();
    if (x === state.player.x && y === state.player.y) return false;
    const target = tileAt(state, x, y);
    if (!target || target.terrain === Terrain.Mountain) {
      this.hooks.notify('That tile is inaccessible.');
      return false;
    }
    const enemy = state.enemies.find((e) => e.x === x && e.y === y);
    if (enemy) {
      if (this.hooks.onClickEnemy) return this.hooks.onClickEnemy(enemy.id);
      this.hooks.notify('Select an adjacent enemy and use ATTACK.');
      return false;
    }
    const path = findPath(state, state.player, { x, y }, { ignorePlayer: true });
    if (!path || !path.length) {
      this.hooks.notify('No clear route to that tile.');
      return false;
    }
    this.path = path;
    this.autoStep();
    return true;
  }
}
