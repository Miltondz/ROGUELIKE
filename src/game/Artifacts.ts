// ============================================================
// Artifact definitions & mechanical effects (20 relics).
// Every artifact modifies a rule, action, or risk-reward curve.
// ============================================================
import { ArtifactId, ArtifactRarity, Player, Tile, PointOfInterest, Terrain } from '../core/types';
import { AWAKEN_PER_TURNS } from '../core/constants';

export interface ArtifactDef {
  id: ArtifactId;
  name: string;
  rarity: ArtifactRarity;
  glyph: string;
  description: string;
  contribution: {
    attack?: number;
    maxHp?: number;
    maxMana?: number;
    magic?: number;
    vision?: number;
  };
}

export const ARTIFACTS: Record<ArtifactId, ArtifactDef> = {
  [ArtifactId.HollowLantern]: {
    id: ArtifactId.HollowLantern,
    name: 'Hollow Lantern',
    rarity: ArtifactRarity.Common,
    glyph: '☉',
    description:
      'A cold light that reveals what should stay hidden. Reveals POIs at REVEALED range and widens vision by 1.',
    contribution: { vision: 1 },
  },
  [ArtifactId.MossCrown]: {
    id: ArtifactId.MossCrown,
    name: 'Moss Crown',
    rarity: ArtifactRarity.Common,
    glyph: '❧',
    description: 'Woven from old forest. Restores 1 health whenever you step into a forest tile.',
    contribution: {},
  },
  [ArtifactId.CrownOfAsh]: {
    id: ArtifactId.CrownOfAsh,
    name: 'Crown of Ash',
    rarity: ArtifactRarity.Rare,
    glyph: '♛',
    description: 'Power bought with fragility. +3 Attack, -6 Maximum Health.',
    contribution: { attack: 3, maxHp: -6 },
  },
  [ArtifactId.BlindCompass]: {
    id: ArtifactId.BlindCompass,
    name: 'Blind Compass',
    rarity: ArtifactRarity.Rare,
    glyph: '✛',
    description: 'Points toward the nearest unresolved mystery without revealing its danger.',
    contribution: {},
  },
  [ArtifactId.BoneHeart]: {
    id: ArtifactId.BoneHeart,
    name: 'Bone Heart',
    rarity: ArtifactRarity.Legendary,
    glyph: '✚',
    description: 'Beats for the slain. Restores 3 health each time you defeat an enemy.',
    contribution: {},
  },
  [ArtifactId.CartographersLens]: {
    id: ArtifactId.CartographersLens,
    name: "Cartographer's Lens",
    rarity: ArtifactRarity.Common,
    glyph: '◎',
    description: 'On any Road tile, widens your vision by 1 additional tile.',
    contribution: {},
  },
  [ArtifactId.AshenBell]: {
    id: ArtifactId.AshenBell,
    name: 'Ashen Bell',
    rarity: ArtifactRarity.Common,
    glyph: '⍾',
    description: 'Using Defend rings out and cancels adjacent Charging enemy intents.',
    contribution: {},
  },
  [ArtifactId.MireBoots]: {
    id: ArtifactId.MireBoots,
    name: 'Mire Boots',
    rarity: ArtifactRarity.Common,
    glyph: '⌅',
    description: 'Restores 1 Magic every 4 steps taken inside Swamp tiles.',
    contribution: {},
  },
  [ArtifactId.TatteredMap]: {
    id: ArtifactId.TatteredMap,
    name: 'Tattered Map',
    rarity: ArtifactRarity.Common,
    glyph: '▤',
    description: 'Reveals one clue pointing toward a landmark at the start of each expedition.',
    contribution: {},
  },
  [ArtifactId.IronRosary]: {
    id: ArtifactId.IronRosary,
    name: 'Iron Rosary',
    rarity: ArtifactRarity.Common,
    glyph: '☩',
    description: 'Reduces the Awakening cost of your first site interaction each run by 1.',
    contribution: {},
  },
  [ArtifactId.EmberFlint]: {
    id: ArtifactId.EmberFlint,
    name: 'Ember Flint',
    rarity: ArtifactRarity.Rare,
    glyph: '🜂',
    description: 'Magic ignites targets, dealing 1 extra damage on their next turn.',
    contribution: {},
  },
  [ArtifactId.WardensEye]: {
    id: ArtifactId.WardensEye,
    name: "Warden's Eye",
    rarity: ArtifactRarity.Rare,
    glyph: '◉',
    description: 'Reveals exact enemy intents even when foes lurk outside detection range.',
    contribution: {},
  },
  [ArtifactId.GlassDagger]: {
    id: ArtifactId.GlassDagger,
    name: 'Glass Dagger',
    rarity: ArtifactRarity.Rare,
    glyph: '†',
    description: 'Your first Attack against an unaware or IDLE enemy deals +4 damage.',
    contribution: {},
  },
  [ArtifactId.SaltVial]: {
    id: ArtifactId.SaltVial,
    name: 'Salt Vial',
    rarity: ArtifactRarity.Rare,
    glyph: '◈',
    description: 'Knocking an enemy into a Mountain with Magic deals +2 damage and stuns it 1 turn.',
    contribution: {},
  },
  [ArtifactId.HearthEmber]: {
    id: ArtifactId.HearthEmber,
    name: 'Hearth Ember',
    rarity: ArtifactRarity.Rare,
    glyph: '❖',
    description: 'Increases extraction Ash rewards by +15% whenever you return alive.',
    contribution: {},
  },
  [ArtifactId.StagAntler]: {
    id: ArtifactId.StagAntler,
    name: 'Stag Antler',
    rarity: ArtifactRarity.Rare,
    glyph: 'ᛦ',
    description: 'Attacking immediately after moving deals +1 momentum damage.',
    contribution: {},
  },
  [ArtifactId.QuietCloak]: {
    id: ArtifactId.QuietCloak,
    name: 'Quiet Cloak',
    rarity: ArtifactRarity.Legendary,
    glyph: '⛨',
    description: 'Passive Awakening ticks every 5 turns instead of every 4.',
    contribution: {},
  },
  [ArtifactId.MirrorOfDust]: {
    id: ArtifactId.MirrorOfDust,
    name: 'Mirror of Dust',
    rarity: ArtifactRarity.Legendary,
    glyph: '⬡',
    description: 'Taking damage while Defending reflects half back to the attacker.',
    contribution: {},
  },
  [ArtifactId.ShrineVessel]: {
    id: ArtifactId.ShrineVessel,
    name: 'Shrine Vessel',
    rarity: ArtifactRarity.Legendary,
    glyph: '☍',
    description: 'Once per run, accepting a Shrine blessing also grants a Relic and Ore.',
    contribution: {},
  },
  [ArtifactId.CrownOfSilence]: {
    id: ArtifactId.CrownOfSilence,
    name: 'Crown of Silence',
    rarity: ArtifactRarity.Legendary,
    glyph: '♔',
    description: 'Delays the Awakening of the Warden for 6 turns after reaching 24.',
    contribution: {},
  },
};

export function hasArtifact(player: Player, id: ArtifactId): boolean {
  return player.artifacts.includes(id);
}

export function artifactVisionBonus(player: Player): number {
  let bonus = 0;
  for (const id of player.artifacts) bonus += ARTIFACTS[id].contribution.vision ?? 0;
  return bonus;
}

export function roadVisionBonus(player: Player, tile: Tile | null | undefined): number {
  return hasArtifact(player, ArtifactId.CartographersLens) && tile?.terrain === Terrain.Road ? 1 : 0;
}

export function awakenInterval(player: Player): number {
  return hasArtifact(player, ArtifactId.QuietCloak) ? AWAKEN_PER_TURNS + 1 : AWAKEN_PER_TURNS;
}

export function showsAllIntents(player: Player): boolean {
  return hasArtifact(player, ArtifactId.WardensEye);
}

/** Recompute derived combat stats from a base + equipped artifacts. */
export function recomputeStats(
  player: Player,
  base: { maxHp: number; attack: number; magic: number; maxMana: number },
): void {
  let maxHp = base.maxHp;
  let attack = base.attack;
  let magic = base.magic;
  let maxMana = base.maxMana;
  for (const id of player.artifacts) {
    const c = ARTIFACTS[id].contribution;
    maxHp += c.maxHp ?? 0;
    attack += c.attack ?? 0;
    magic += c.magic ?? 0;
    maxMana += c.maxMana ?? 0;
  }
  const hpLoss = player.maxHp - maxHp;
  player.maxHp = Math.max(1, maxHp);
  player.attack = Math.max(1, attack);
  player.magic = Math.max(0, magic);
  player.maxMana = Math.max(0, maxMana);
  player.hp = Math.max(1, Math.min(player.maxHp, player.hp - Math.max(0, hpLoss)));
  player.mana = Math.min(player.maxMana, player.mana);
}

/** Hook: called when the player enters a tile. Returns heal amount (0 if none). */
export function onEnterTile(player: Player, tile: Tile): number {
  if (hasArtifact(player, ArtifactId.MireBoots) && tile.terrain === Terrain.Swamp) {
    player.swampSteps = (player.swampSteps ?? 0) + 1;
    if (player.swampSteps % 4 === 0 && player.mana < player.maxMana) {
      player.mana = Math.min(player.maxMana, player.mana + 1);
    }
  }
  if (hasArtifact(player, ArtifactId.MossCrown) && tile.terrain === Terrain.Forest) {
    if (player.hp < player.maxHp) {
      player.hp = Math.min(player.maxHp, player.hp + 1);
      return 1;
    }
  }
  return 0;
}

/** Hook: called when an enemy is defeated. Returns heal amount. */
export function onEnemyDefeated(player: Player): number {
  if (hasArtifact(player, ArtifactId.BoneHeart)) {
    if (player.hp < player.maxHp) {
      player.hp = Math.min(player.maxHp, player.hp + 3);
      return 3;
    }
  }
  return 0;
}

/** Blind Compass: find nearest unresolved POI (or null). */
export function compassTarget(
  player: Player,
  pois: PointOfInterest[],
): PointOfInterest | null {
  if (!hasArtifact(player, ArtifactId.BlindCompass)) return null;
  let best: PointOfInterest | null = null;
  let bestD = Infinity;
  for (const p of pois) {
    if (p.resolved) continue;
    const d = Math.abs(p.x - player.x) + Math.abs(p.y - player.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** Hollow Lantern: POIs are shown at REVEALED instead of only DISCOVERED. */
export function revealsPoiEarly(player: Player): boolean {
  return hasArtifact(player, ArtifactId.HollowLantern);
}

export const ALL_ARTIFACT_IDS: ArtifactId[] = [
  ArtifactId.HollowLantern,
  ArtifactId.MossCrown,
  ArtifactId.CrownOfAsh,
  ArtifactId.BlindCompass,
  ArtifactId.BoneHeart,
  ArtifactId.CartographersLens,
  ArtifactId.AshenBell,
  ArtifactId.MireBoots,
  ArtifactId.TatteredMap,
  ArtifactId.IronRosary,
  ArtifactId.EmberFlint,
  ArtifactId.WardensEye,
  ArtifactId.GlassDagger,
  ArtifactId.SaltVial,
  ArtifactId.HearthEmber,
  ArtifactId.StagAntler,
  ArtifactId.QuietCloak,
  ArtifactId.MirrorOfDust,
  ArtifactId.ShrineVessel,
  ArtifactId.CrownOfSilence,
];
