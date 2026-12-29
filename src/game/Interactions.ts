// ============================================================
// POI choice rules. A choice returns a plain outcome for the
// controller to present; it does not own UI or rendering.
// ============================================================
import {
  ArtifactId,
  GameState,
  InventoryItem,
  PointOfInterest,
  POIType,
  ResourceType,
  SettlementUpgrades,
} from '../core/types';
import { hasArtifact } from './Artifacts';
import { revealArea } from './Fog';
import { addResource, grantArtifact } from './Inventory';

export interface InteractionOutcome {
  valid: boolean;
  leave: boolean;
  awakening: number;
  resolve: boolean;
  engageDen: boolean;
  revealPois: boolean;
  revealRadius: number;
  playerDamage: number;
  playerHealed: number;
  teleportTo?: { x: number; y: number };
  resourceItems: InventoryItem[];
  artifactItem?: InventoryItem;
  artifactId?: ArtifactId;
  fragmentItem?: InventoryItem;
  message?: string;
  messageKind: 'info' | 'reward' | 'phase';
}

function outcome(): InteractionOutcome {
  return {
    valid: true,
    leave: false,
    awakening: 0,
    resolve: false,
    engageDen: false,
    revealPois: false,
    revealRadius: 0,
    playerDamage: 0,
    playerHealed: 0,
    resourceItems: [],
    messageKind: 'info',
  };
}

function resources(state: GameState, result: InteractionOutcome, ...types: ResourceType[]): void {
  for (const type of types) result.resourceItems.push(addResource(state, type));
}

function artifact(
  state: GameState,
  result: InteractionOutcome,
  id: ArtifactId | undefined,
  upgrades: SettlementUpgrades,
): void {
  const grant = grantArtifact(state, id, upgrades);
  if (!grant.item) return;
  if (grant.duplicate) {
    result.resourceItems.push(grant.item);
    result.message = 'The artifact crumbles into an old relic.';
  } else {
    result.artifactItem = grant.item;
    result.artifactId = id;
  }
}

/** Apply a choice to plain state and describe the resulting presentation events. */
export function applyPoiChoice(
  state: GameState,
  poi: PointOfInterest,
  choice: string,
  upgrades: SettlementUpgrades,
): InteractionOutcome {
  const result = outcome();
  if (poi.resolved) return { ...result, valid: false };
  switch (`${poi.type}:${choice}`) {
    case `${POIType.AbandonedCamp}:search`:
      resources(state, result, 'HERB', 'ORE');
      result.resolve = true;
      result.awakening = 2;
      result.message = 'Supplies recovered. The noise carries.';
      result.messageKind = 'reward';
      break;
    case `${POIType.AbandonedCamp}:aid`:
      result.playerDamage = Math.min(3, state.player.hp - 1);
      state.player.hp = Math.max(1, state.player.hp - 3);
      resources(state, result, 'HERB');
      revealArea(state, state.player, 6);
      result.revealPois = true;
      result.revealRadius = 6;
      result.resolve = true;
      result.awakening = 1;
      result.message = 'You help the wanderer and mark nearby locations.';
      result.messageKind = 'reward';
      break;
    case `${POIType.AncientShrine}:bless`:
      artifact(state, result, poi.rewardArtifact, upgrades);
      if (hasArtifact(state.player, ArtifactId.ShrineVessel) && !state.player.shrineVesselUsed) {
        state.player.shrineVesselUsed = true;
        resources(state, result, 'RELIC', 'ORE');
        result.message = 'Shrine Vessel overflows with relic and ore.';
      } else {
        result.message = 'The old blessing settles into your bones.';
      }
      result.resolve = true;
      result.awakening = 3;
      result.messageKind = 'reward';
      break;
    case `${POIType.AncientShrine}:desolate`:
      resources(state, result, 'RELIC', 'ORE');
      result.playerDamage = Math.min(2, state.player.hp - 1);
      state.player.hp = Math.max(1, state.player.hp - 2);
      result.resolve = true;
      result.awakening = 4;
      result.message = 'The altar breaks. Something answers.';
      result.messageKind = 'phase';
      break;
    case `${POIType.ForgottenTower}:search`:
      artifact(state, result, poi.rewardArtifact, upgrades);
      result.resolve = true;
      result.awakening = 2;
      break;
    case `${POIType.ForgottenTower}:overview`:
      revealArea(state, state.player, 7);
      state.player.mana = Math.min(state.player.maxMana, state.player.mana + 1);
      result.revealPois = true;
      result.revealRadius = 7;
      result.resolve = true;
      result.awakening = 1;
      result.message = 'From the tower, the region opens before you (+1 MAG).';
      result.messageKind = 'reward';
      break;
    case `${POIType.MonsterDen}:face`:
      result.engageDen = true;
      result.awakening = 1;
      result.message = 'You enter the den. Weapons ready.';
      result.messageKind = 'phase';
      break;
    case `${POIType.BrokenCaravan}:salvage`:
      resources(state, result, 'ORE', 'RELIC');
      result.resolve = true;
      result.awakening = 1;
      result.message = 'You pry iron and a relic from the splintered cart.';
      result.messageKind = 'reward';
      break;
    case `${POIType.BrokenCaravan}:repair`: {
      const beforeHp = state.player.hp;
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + 6);
      state.player.mana = Math.min(state.player.maxMana, state.player.mana + 2);
      result.playerHealed = state.player.hp - beforeHp;
      result.resolve = true;
      result.awakening = 1;
      result.message = 'Patched leather and salve restore your strength (+6 HP, +2 MAG).';
      result.messageKind = 'reward';
      break;
    }
    case `${POIType.StrangePortal}:seal`:
      resources(state, result, 'RELIC');
      result.resolve = true;
      result.awakening = -3;
      result.message = 'The rift collapses into dust. The land grows quieter (-3 Awakening).';
      result.messageKind = 'reward';
      break;
    case `${POIType.StrangePortal}:enter`: {
      artifact(state, result, poi.rewardArtifact, upgrades);
      const targets = state.pois.filter((p) => p.id !== poi.id && !p.resolved && p.type !== POIType.AncientTemple);
      const dest = targets[0] ?? state.pois.find((p) => p.id !== poi.id && !p.resolved);
      if (dest) {
        result.teleportTo = { x: dest.x, y: dest.y };
        revealArea(state, dest, 3);
      }
      result.resolve = true;
      result.awakening = 4;
      result.message = result.teleportTo
        ? 'The rift spits you elsewhere. Something stirs violently (+4 Awakening).'
        : 'The rift fades after yielding its prize (+4 Awakening).';
      result.messageKind = 'phase';
      break;
    }
    case `${POIType.AncientTemple}:take`: {
      if (state.player.hasFragment) return { ...result, valid: false };
      state.player.hasFragment = true;
      const isCartographer = state.expedition.contractId === 'LOST_CARTOGRAPHER';
      const fragment: InventoryItem = {
        id: `fragment-${state.seed}`,
        kind: 'FRAGMENT',
        name: isCartographer ? 'Encrypted Ledger' : 'Ancient Fragment',
      };
      state.player.inventory.push(fragment);
      result.fragmentItem = fragment;
      result.resolve = true;
      result.awakening = isCartographer ? 2 : 3;
      if (isCartographer) {
        revealArea(state, state.player, 8);
        result.revealPois = true;
        result.revealRadius = 8;
        result.message = 'Encrypted ledger recovered! Nearby sites marked. Return to the settlement!';
      } else {
        result.message = 'Ancient Fragment acquired. Return to the settlement!';
      }
      result.messageKind = 'reward';
      break;
    }
    case `${POIType.MonsterDen}:leave`:
    case `${POIType.AncientTemple}:leave`:
    case `${POIType.BrokenCaravan}:leave`:
    case `${POIType.StrangePortal}:leave`:
      result.leave = true;
      break;
    default:
      result.valid = false;
  }
  if (result.awakening > 0 && hasArtifact(state.player, ArtifactId.IronRosary) && !state.player.firstPoiUsed) {
    state.player.firstPoiUsed = true;
    result.awakening = Math.max(0, result.awakening - 1);
  }
  return result;
}
