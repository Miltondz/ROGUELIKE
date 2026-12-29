// ============================================================
// Extraction and death rules. Permanent save mutation is explicit
// and kept out of the renderer and UI.
// ============================================================
import {
  ArtifactId,
  ExpeditionResult,
  GameState,
  SaveData,
} from '../core/types';
import { hasArtifact } from './Artifacts';
import { CONTRACTS } from './Contracts';
import { inventoryArtifactIds } from './Inventory';

export interface ExtractionPreview {
  ash: number;
  fragment: boolean;
  resources: number;
  artifacts: ArtifactId[];
  knowledge: number;
}

export function calculateExtraction(state: GameState): ExtractionPreview {
  const resources = state.player.inventory.filter((item) => item.kind === 'RESOURCE');
  const resourceValue = resources.reduce((sum, item) => {
    return sum + (item.resourceType === 'ORE' ? 2 : item.resourceType === 'RELIC' ? 3 : 1);
  }, 0);
  const contractBonus = state.expedition.contractBonus ?? 10;
  const baseAsh = 3 + state.expedition.discoveredPois * 2 + state.expedition.cluesFound +
    state.expedition.defeatedEnemies + (state.player.hasFragment ? contractBonus : 0) + resourceValue;
  const totalAsh = hasArtifact(state.player, ArtifactId.HearthEmber)
    ? baseAsh + Math.ceil(baseAsh * 0.15)
    : baseAsh;
  return {
    ash: totalAsh,
    fragment: state.player.hasFragment,
    resources: resources.length,
    artifacts: inventoryArtifactIds(state),
    knowledge: state.expedition.cluesFound + state.expedition.discoveredPois,
  };
}

export function applyExtraction(state: GameState, save: SaveData): ExpeditionResult {
  const preview = calculateExtraction(state);
  const secured = preview.artifacts.filter((id) => !save.unlockedArtifacts.includes(id));
  for (const id of secured) save.unlockedArtifacts.push(id);
  for (const id of save.unlockedArtifacts) {
    if (!save.discoveries.artifacts.includes(id)) save.discoveries.artifacts.push(id);
  }
  save.equipped = state.player.artifacts.filter((id) => save.unlockedArtifacts.includes(id)).slice(0, 3);
  save.ash += preview.ash;
  save.totalAshEarned += preview.ash;
  save.expeditionsCompleted += 1;
  if (preview.fragment) save.fragments += 1;
  state.expedition.awakenedAtExtract = state.awakening;
  return {
    success: true,
    ashGained: preview.ash,
    fragment: preview.fragment,
    artifactsSecured: secured,
    artifactsLost: [],
    resourcesSecured: preview.resources,
    resourcesLost: 0,
    knowledgeKept: true,
    message: preview.fragment
      ? (CONTRACTS[state.expedition.contractId ?? 'HOLLOW_SHRINE'].completionToast)
      : 'You return with knowledge and salvage. The contract remains unfinished.',
  };
}

export function applyDeath(state: GameState, save: SaveData): ExpeditionResult {
  const lost = new Set<ArtifactId>();
  for (const item of state.player.inventory) {
    if (item.kind === 'ARTIFACT' && item.artifactId && !save.unlockedArtifacts.includes(item.artifactId)) {
      lost.add(item.artifactId);
    }
  }
  for (const id of state.player.artifacts) {
    if (!save.unlockedArtifacts.includes(id)) lost.add(id);
  }
  const resourcesLost = state.player.inventory.filter((item) => item.kind === 'RESOURCE').length;
  const consolation = Math.min(3, Math.floor((state.expedition.cluesFound + state.expedition.discoveredPois) / 2));
  save.ash += consolation;
  save.totalAshEarned += consolation;
  return {
    success: false,
    ashGained: consolation,
    fragment: false,
    artifactsSecured: [],
    artifactsLost: Array.from(lost),
    resourcesSecured: 0,
    resourcesLost,
    knowledgeKept: true,
    message: 'Your unsecured loot is lost. Your field notes and permanent unlocks remain.',
  };
}
