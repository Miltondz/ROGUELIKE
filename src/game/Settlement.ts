// ============================================================
// Settlement progression and permanent statistics.
// ============================================================
import {
  ArtifactId,
  SaveData,
  SettlementUpgrades,
} from '../core/types';

export type Building = keyof SettlementUpgrades;

export const BUILDING_INFO: Record<
  Building,
  { name: string; description: string; effect: (level: number) => string }
> = {
  cartographer: {
    name: 'Cartographer',
    description: 'Wider vision and clearer field notes.',
    effect: (level) => `Vision +${level} tile${level === 1 ? '' : 's'}`,
  },
  forge: {
    name: 'Forge',
    description: 'A tougher Wanderer and a surer blade.',
    effect: (level) => `+${level * 2} max HP${level >= 2 ? `, +${level - 1} ATK` : ''}`,
  },
  shrine: {
    name: 'Shrine',
    description: 'Deeper magic and stronger ash bolts.',
    effect: (level) => `+${level * 2} max MAG${level >= 2 ? `, +${level - 1} MAGIC` : ''}`,
  },
};

export const UPGRADE_COSTS = [6, 12, 20] as const;

export function createDefaultSave(): SaveData {
  return {
    version: 1,
    seed: 1,
    ash: 0,
    upgrades: { cartographer: 0, forge: 0, shrine: 0 },
    unlockedArtifacts: [],
    equipped: [],
    discoveries: {
      poiTypes: [],
      enemyTypes: [],
      clues: [],
      biomes: [],
      artifacts: [],
    },
    expeditionsCompleted: 0,
    totalAshEarned: 0,
    fragments: 0,
    fieldNotes: [],
  };
}

export function upgradeCost(_building: Building, currentLevel: number): number | null {
  if (currentLevel >= UPGRADE_COSTS.length) return null;
  return UPGRADE_COSTS[currentLevel];
}

export function canUpgrade(save: SaveData, building: Building): boolean {
  const level = save.upgrades[building];
  const cost = upgradeCost(building, level);
  return cost !== null && save.ash >= cost;
}

/** Applies an upgrade immediately and returns false when it is not possible. */
export function applyUpgrade(save: SaveData, building: Building): boolean {
  if (!canUpgrade(save, building)) return false;
  const cost = upgradeCost(building, save.upgrades[building]);
  if (cost === null) return false;
  save.ash -= cost;
  save.upgrades[building] += 1;
  return true;
}

export interface BaseStats {
  maxHp: number;
  attack: number;
  defense: number;
  magic: number;
  maxMana: number;
}

export function baseStats(upgrades: SettlementUpgrades): BaseStats {
  const forge = upgrades.forge;
  const shrine = upgrades.shrine;
  return {
    maxHp: 20 + forge * 2,
    attack: 4 + Math.max(0, forge - 1),
    defense: 1,
    magic: 2 + Math.max(0, shrine - 1),
    maxMana: 6 + shrine * 2,
  };
}

export function visionBonus(upgrades: SettlementUpgrades): number {
  return upgrades.cartographer;
}

export function defendBonus(upgrades: SettlementUpgrades): number {
  // The forge's highest tier makes DEFEND genuinely stronger.
  return upgrades.forge >= 3 ? 1 : 0;
}

export function toggleEquipped(save: SaveData, id: ArtifactId): boolean {
  if (!save.unlockedArtifacts.includes(id)) return false;
  const index = save.equipped.indexOf(id);
  if (index >= 0) {
    save.equipped.splice(index, 1);
    return true;
  }
  if (save.equipped.length >= 3) return false;
  save.equipped.push(id);
  return true;
}
