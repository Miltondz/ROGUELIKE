// ============================================================
// Inventory and artifact rule helpers. Plain data only.
// ============================================================
import {
  ArtifactId,
  GameState,
  InventoryItem,
  ResourceType,
  SettlementUpgrades,
} from '../core/types';
import { ALL_ARTIFACT_IDS, ARTIFACTS, recomputeStats } from './Artifacts';
import { baseStats } from './Settlement';

export interface ArtifactGrant {
  item: InventoryItem | null;
  duplicate: boolean;
}

export function makeResource(state: GameState, type: ResourceType): InventoryItem {
  return {
    id: `resource-${state.turn}-${state.player.inventory.length}`,
    kind: 'RESOURCE',
    name: type === 'ORE' ? 'Grave Ore' : type === 'RELIC' ? 'Old Relic' : 'Moss Herb',
    resourceType: type,
  };
}

export function addResource(state: GameState, type: ResourceType): InventoryItem {
  const item = makeResource(state, type);
  state.player.inventory.push(item);
  return item;
}

/** Grant an artifact, auto-equipping it when a slot is available. */
export function grantArtifact(
  state: GameState,
  id: ArtifactId | undefined,
  upgrades: SettlementUpgrades,
): ArtifactGrant {
  if (!id || !ALL_ARTIFACT_IDS.includes(id)) return { item: null, duplicate: false };
  const alreadyOwned = state.player.artifacts.includes(id) ||
    state.player.inventory.some((item) => item.kind === 'ARTIFACT' && item.artifactId === id);
  if (alreadyOwned) {
    const relic = addResource(state, 'RELIC');
    return { item: relic, duplicate: true };
  }
  const item: InventoryItem = {
    id: `artifact-${id}-${state.turn}`,
    kind: 'ARTIFACT',
    name: ARTIFACTS[id].name,
    artifactId: id,
  };
  state.player.inventory.push(item);
  const isCursedTradeoff = (ARTIFACTS[id].contribution.maxHp ?? 0) < 0;
  if (state.player.artifacts.length < 3 && !isCursedTradeoff) {
    state.player.artifacts.push(id);
    recomputeStats(state.player, baseStats(upgrades));
  }
  return { item, duplicate: false };
}

export function inventoryArtifactIds(state: GameState): ArtifactId[] {
  const ids = new Set<ArtifactId>(state.player.artifacts);
  for (const item of state.player.inventory) {
    if (item.kind === 'ARTIFACT' && item.artifactId) ids.add(item.artifactId);
  }
  return Array.from(ids);
}

/** Toggle an owned artifact. Returns false when it cannot be equipped. */
export function toggleArtifact(state: GameState, id: ArtifactId, upgrades: SettlementUpgrades): boolean {
  const equippedIndex = state.player.artifacts.indexOf(id);
  if (equippedIndex >= 0) {
    state.player.artifacts.splice(equippedIndex, 1);
    if (!state.player.inventory.some((item) => item.kind === 'ARTIFACT' && item.artifactId === id)) {
      state.player.inventory.push({
        id: `artifact-${id}-carried`,
        kind: 'ARTIFACT',
        name: ARTIFACTS[id].name,
        artifactId: id,
      });
    }
  } else {
    const owned = state.player.inventory.some((item) => item.kind === 'ARTIFACT' && item.artifactId === id);
    if (!owned || state.player.artifacts.length >= 3) return false;
    state.player.artifacts.push(id);
  }
  recomputeStats(state.player, baseStats(upgrades));
  return true;
}
