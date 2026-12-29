// ============================================================
// Three-state fog of war: UNKNOWN -> REVEALED -> DISCOVERED.
// ============================================================
import { FogState, GameState, Tile } from '../core/types';
import { chebyshev, tileAt } from './grid';

export interface FogUpdate {
  revealed: Tile[];
  discovered: Tile[];
}

/** Update current visibility and reveal terrain around the player. */
export function updateFog(state: GameState, radius: number): FogUpdate {
  const revealed: Tile[] = [];
  const discovered: Tile[] = [];
  for (const tile of state.tiles) tile.visible = false;
  for (const tile of state.tiles) {
    if (chebyshev(tile, state.player) > radius) continue;
    tile.visible = true;
    if (tile.explored === FogState.Unknown) {
      tile.explored = FogState.Revealed;
      revealed.push(tile);
    }
  }
  const current = tileAt(state, state.player.x, state.player.y);
  if (current) {
    current.visible = true;
    if (current.explored !== FogState.Discovered) {
      current.explored = FogState.Discovered;
      discovered.push(current);
    }
  }
  return { revealed, discovered };
}

/** Reveal terrain without pretending the player has visited it. */
export function revealArea(state: GameState, center: { x: number; y: number }, radius: number): Tile[] {
  const changed: Tile[] = [];
  for (const tile of state.tiles) {
    if (chebyshev(tile, center) > radius) continue;
    if (tile.explored === FogState.Unknown) {
      tile.explored = FogState.Revealed;
      changed.push(tile);
    }
  }
  return changed;
}

export function markDiscovered(state: GameState, x: number, y: number): Tile | null {
  const tile = tileAt(state, x, y);
  if (!tile) return null;
  tile.explored = FogState.Discovered;
  tile.visible = true;
  return tile;
}
