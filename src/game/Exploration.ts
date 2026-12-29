// ============================================================
// Exploration interactions: clues, POI discovery, resources, and hooks.
// ============================================================
import {
  Clue,
  GameState,
  InventoryItem,
  PointOfInterest,
  Tile,
} from '../core/types';
import { onEnterTile, revealsPoiEarly } from './Artifacts';
import { markDiscovered, revealArea, updateFog } from './Fog';
import { manhattan, tileAt } from './grid';

export interface ExplorationUpdate {
  clues: Clue[];
  pois: PointOfInterest[];
  resources: InventoryItem[];
  healed: number;
  revealedTiles: Tile[];
}

/** Called after each completed player move or interaction. */
export function updateExploration(state: GameState, visionRadius: number, enteredTile = false): ExplorationUpdate {
  const update: ExplorationUpdate = { clues: [], pois: [], resources: [], healed: 0, revealedTiles: [] };
  const fog = updateFog(state, visionRadius);
  update.revealedTiles.push(...fog.revealed, ...fog.discovered);

  // Clues are learned from nearby revealed terrain, before their POI is found.
  for (const clue of state.clues) {
    if (clue.discovered) continue;
    const tile = tileAt(state, clue.x, clue.y);
    if (!tile || tile.explored === 'UNKNOWN') continue;
    if (manhattan(state.player, clue) <= visionRadius + 1) {
      clue.discovered = true;
      update.clues.push(clue);
    }
  }

  // A POI becomes known when visited or investigated from an adjacent tile.
  for (const poi of state.pois) {
    if (poi.state !== 'UNDISCOVERED') continue;
    const tile = tileAt(state, poi.x, poi.y);
    if (!tile || tile.explored === 'UNKNOWN') continue;
    if (manhattan(state.player, poi) <= 1) {
      poi.state = 'DISCOVERED';
      update.pois.push(poi);
    }
  }
  if (revealsPoiEarly(state.player)) {
    for (const poi of state.pois) {
      if (poi.state !== 'UNDISCOVERED') continue;
      const tile = tileAt(state, poi.x, poi.y);
      if (tile && tile.explored !== 'UNKNOWN') {
        poi.state = 'DISCOVERED';
        update.pois.push(poi);
      }
    }
  }

  // Step-on resources are consumed immediately and remain unsecured loot.
  const current = tileAt(state, state.player.x, state.player.y);
  if (current?.resource && !current.resource.taken) {
    current.resource.taken = true;
    const item: InventoryItem = {
      id: `resource-${current.x}-${current.y}-${state.turn}`,
      kind: 'RESOURCE',
      name: current.resource.type === 'HERB' ? 'Moss Herb' : current.resource.type === 'ORE' ? 'Grave Ore' : 'Old Relic',
      resourceType: current.resource.type,
    };
    state.player.inventory.push(item);
    update.resources.push(item);
    if (current.resource.type === 'HERB' && state.player.hp < state.player.maxHp) {
      const gained = Math.min(2, state.player.maxHp - state.player.hp);
      state.player.hp += gained;
      update.healed += gained;
    }
  }

  if (enteredTile && current) update.healed += onEnterTile(state.player, current);
  return update;
}

/** Tower overview and shrine revelations use this without marking visits. */
export function revealForOverview(state: GameState, radius: number): Tile[] {
  return revealArea(state, state.player, radius);
}

export function discoverPoi(state: GameState, poi: PointOfInterest): Tile | null {
  poi.state = 'DISCOVERED';
  return markDiscovered(state, poi.x, poi.y);
}
