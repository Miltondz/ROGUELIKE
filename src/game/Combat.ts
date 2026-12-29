// ============================================================
// Turn-based, on-map combat. These functions only mutate plain state.
// The renderer observes the resulting state; it never decides turns.
// ============================================================
import {
  ArtifactId,
  Enemy,
  EnemyIntent,
  EnemyType,
  GameState,
  POIType,
  SettlementUpgrades,
} from '../core/types';
import { hasArtifact, onEnemyDefeated, showsAllIntents } from './Artifacts';
import { getPhase } from './Awakening';
import { AwakeningPhase } from '../core/types';
import { defendBonus } from './Settlement';
import { hasLineOfSight, isBlocked, manhattan, nextStepToward, tileAt } from './grid';

export type CombatEvent =
  | { kind: 'log'; text: string }
  | { kind: 'damage'; x: number; y: number; amount: number; target: 'player' | 'enemy' }
  | { kind: 'heal'; x: number; y: number; amount: number }
  | { kind: 'death'; enemyId: string };

export interface ActionResult {
  valid: boolean;
  events: CombatEvent[];
}

const log = (text: string): CombatEvent => ({ kind: 'log', text });
const damage = (x: number, y: number, amount: number, target: 'player' | 'enemy'): CombatEvent => ({
  kind: 'damage', x, y, amount, target,
});
const heal = (x: number, y: number, amount: number): CombatEvent => ({ kind: 'heal', x, y, amount });

function detectionRange(enemy: Enemy): number {
  switch (enemy.type) {
    case EnemyType.BoneStalker: return 4;
    case EnemyType.Wraith: return 5;
    case EnemyType.Cultist: return 5;
    case EnemyType.Warden: return 99;
  }
}

function removeEnemy(state: GameState, enemy: Enemy, events: CombatEvent[]): void {
  const index = state.enemies.indexOf(enemy);
  if (index >= 0) state.enemies.splice(index, 1);
  state.expedition.defeatedEnemies += 1;
  events.push({ kind: 'death', enemyId: enemy.id });
  events.push(log(`${enemy.type.replaceAll('_', ' ')} defeated.`));
  const restored = onEnemyDefeated(state.player);
  if (restored > 0) events.push(heal(state.player.x, state.player.y, restored));
  if (enemy.guardingDen) {
    const den = state.pois.find((p) => p.id === enemy.guardingDen);
    if (den && !den.resolved) {
      den.resolved = true;
      den.state = 'RESOLVED';
      events.push(log('The den is quiet now.'));
    }
  }
  if (enemy.isContractTarget && !state.player.hasFragment) {
    state.player.hasFragment = true;
    state.player.inventory.push({
      id: `trophy-${state.seed}`,
      kind: 'FRAGMENT',
      name: 'Bone Stag Antlers',
    });
    events.push(log('Bone Stag slain! Return to the settlement with its antlers.'));
  }
}

function hurtEnemy(state: GameState, enemy: Enemy, amount: number, events: CombatEvent[]): void {
  const reduction = enemy.type === EnemyType.Warden ? 1 : 0;
  const dealt = Math.max(1, amount - reduction);
  enemy.hp = Math.max(0, enemy.hp - dealt);
  events.push(damage(enemy.x, enemy.y, dealt, 'enemy'));
  events.push(log(`${enemy.type.replaceAll('_', ' ')} takes ${dealt} damage.`));
  if (enemy.hp <= 0) removeEnemy(state, enemy, events);
}

export function nearestEnemy(state: GameState, range = Infinity, requireLos = false): Enemy | null {
  let best: Enemy | null = null;
  let bestDistance = Infinity;
  for (const enemy of state.enemies) {
    const distance = manhattan(state.player, enemy);
    if (distance > range) continue;
    if (requireLos && !hasLineOfSight(state, state.player, enemy)) continue;
    if (distance < bestDistance) {
      best = enemy;
      bestDistance = distance;
    }
  }
  return best;
}

export function attackEnemy(state: GameState, enemyId: string): ActionResult {
  const events: CombatEvent[] = [];
  const enemy = state.enemies.find((e) => e.id === enemyId);
  if (!enemy) return { valid: false, events: [log('No target.')] };
  if (manhattan(state.player, enemy) > 1) {
    return { valid: false, events: [log('Move adjacent to attack.')] };
  }
  state.player.defending = false;
  let dmg = state.player.attack;
  if (hasArtifact(state.player, ArtifactId.GlassDagger) && enemy.state === 'IDLE') {
    dmg += 4;
    events.push(log('Glass Dagger strikes from the shadow (+4)!'));
  }
  if (hasArtifact(state.player, ArtifactId.StagAntler) && state.player.movedLastTurn) {
    dmg += 1;
    events.push(log('Stag Antler momentum (+1)!'));
  }
  events.push(log(`You strike the ${enemy.type.replaceAll('_', ' ')}.`));
  hurtEnemy(state, enemy, dmg, events);
  return { valid: true, events };
}

export function attackNearest(state: GameState): ActionResult {
  const enemy = nearestEnemy(state, 1);
  if (!enemy) return { valid: false, events: [log('No enemy adjacent.')] };
  return attackEnemy(state, enemy.id);
}

export function defend(state: GameState): ActionResult {
  const events: CombatEvent[] = [log('You brace for the next attack.')];
  state.player.defending = true;
  if (hasArtifact(state.player, ArtifactId.AshenBell)) {
    let calmed = 0;
    for (const enemy of state.enemies) {
      if (manhattan(state.player, enemy) <= 2 && enemy.intent?.action === 'CHARGE') {
        enemy.intent = { action: 'MOVE', targetX: state.player.x, targetY: state.player.y };
        calmed += 1;
      }
    }
    if (calmed > 0) events.push(log('The Ashen Bell breaks the charge!'));
  }
  return { valid: true, events };
}

export function castMagic(state: GameState, enemyId: string): ActionResult {
  const events: CombatEvent[] = [];
  const enemy = state.enemies.find((e) => e.id === enemyId);
  if (!enemy) return { valid: false, events: [log('No target.')] };
  if (state.player.mana < 2) return { valid: false, events: [log('Not enough magic.')] };
  if (manhattan(state.player, enemy) > 4 || !hasLineOfSight(state, state.player, enemy)) {
    return { valid: false, events: [log('No clear line for magic.')] };
  }
  state.player.mana -= 2;
  state.player.defending = false;
  events.push(log('You loose a bolt of ashen light.'));
  hurtEnemy(state, enemy, state.player.magic + 3, events);
  if (state.enemies.includes(enemy) && hasArtifact(state.player, ArtifactId.EmberFlint)) {
    enemy.burnTurns = 1;
    events.push(log('Ember Flint ignites the foe!'));
  }
  // The bolt pushes a living target one tile when there is room.
  if (state.enemies.includes(enemy)) {
    const dx = Math.sign(enemy.x - state.player.x);
    const dy = Math.sign(enemy.y - state.player.y);
    const pushX = enemy.x + (Math.abs(enemy.x - state.player.x) >= Math.abs(enemy.y - state.player.y) ? dx : 0);
    const pushY = enemy.y + (Math.abs(enemy.x - state.player.x) >= Math.abs(enemy.y - state.player.y) ? 0 : dy);
    const tile = tileAt(state, pushX, pushY);
    if (tile && tile.terrain !== 'MOUNTAIN' && !isBlocked(state, pushX, pushY, { ignoreId: enemy.id, ignorePlayer: true })) {
      enemy.x = pushX;
      enemy.y = pushY;
      events.push(log('The target is driven back.'));
    } else if (tile && tile.terrain === 'MOUNTAIN' && hasArtifact(state.player, ArtifactId.SaltVial)) {
      enemy.stunTurns = 1;
      events.push(log('Salt Vial slams the foe into stone (+2, Stunned)!'));
      hurtEnemy(state, enemy, 2, events);
    }
  }
  return { valid: true, events };
}

export function castNearestMagic(state: GameState): ActionResult {
  const enemy = nearestEnemy(state, 4, true);
  if (!enemy) return { valid: false, events: [log('No magical target in sight.')] };
  return castMagic(state, enemy.id);
}

/** Compute the intent shown to the player for the coming enemy phase. */
export function updateEnemyIntents(state: GameState): void {
  const phase = getPhase(state.awakening);
  for (const enemy of state.enemies) {
    const distance = manhattan(state.player, enemy);
    const detects = distance <= detectionRange(enemy);
    if (enemy.state === 'IDLE' && (detects || (phase !== AwakeningPhase.Silence && distance <= detectionRange(enemy) + 1))) {
      enemy.state = 'HUNTING';
    }
    if (enemy.state === 'IDLE' && !showsAllIntents(state.player)) {
      enemy.intent = undefined;
      continue;
    }
    if (distance > 9 && enemy.type !== EnemyType.Warden && !showsAllIntents(state.player)) {
      enemy.state = 'HUNTING';
      enemy.intent = undefined;
      continue;
    }
    enemy.state = distance <= 6 || enemy.type === EnemyType.Warden ? 'ENGAGED' : 'HUNTING';
    let intent: EnemyIntent;
    if (enemy.type === EnemyType.Cultist && distance >= 2 && distance <= 4 && hasLineOfSight(state, state.player, enemy)) {
      intent = { action: 'RANGED', targetX: state.player.x, targetY: state.player.y, damage: enemy.attack };
    } else if (enemy.type === EnemyType.BoneStalker && distance >= 2 && distance <= 4) {
      intent = { action: 'CHARGE', targetX: state.player.x, targetY: state.player.y, damage: enemy.attack + 1 };
    } else if (distance <= 1) {
      intent = { action: 'ATTACK', targetX: state.player.x, targetY: state.player.y, damage: enemy.attack };
    } else {
      intent = { action: 'MOVE', targetX: state.player.x, targetY: state.player.y };
    }
    enemy.intent = intent;
  }
}

function hurtPlayer(
  state: GameState,
  enemy: Enemy,
  baseDamage: number,
  events: CombatEvent[],
  upgrades: SettlementUpgrades,
  charge = false,
): void {
  let raw = Math.max(0, baseDamage - state.player.defense + (charge ? 1 : 0));
  if (state.player.defending) raw = Math.max(0, raw - (2 + defendBonus(upgrades)));
  const dealt = raw;
  state.player.hp = Math.max(0, state.player.hp - dealt);
  events.push(damage(state.player.x, state.player.y, dealt, 'player'));
  events.push(log(`${enemy.type.replaceAll('_', ' ')} hits you for ${dealt}.`));
  if (enemy.type === EnemyType.Wraith && dealt > 0) {
    const restored = Math.min(enemy.maxHp - enemy.hp, Math.ceil(dealt / 2));
    if (restored > 0) {
      enemy.hp += restored;
      events.push(heal(enemy.x, enemy.y, restored));
      events.push(log('The wraith absorbs life.'));
    }
  }
  if (state.player.defending && dealt > 0 && hasArtifact(state.player, ArtifactId.MirrorOfDust)) {
    const reflected = Math.max(1, Math.ceil(dealt / 2));
    events.push(log(`Mirror of Dust reflects ${reflected} damage!`));
    hurtEnemy(state, enemy, reflected, events);
  }
}

function moveEnemy(state: GameState, enemy: Enemy, steps: number, events: CombatEvent[], ghost = false): void {
  for (let i = 0; i < steps; i++) {
    if (manhattan(state.player, enemy) <= 1) return;
    const next = nextStepToward(state, enemy, state.player, {
      ignoreId: enemy.id,
      ignorePlayer: true,
      ignoreTerrain: ghost,
      ignoreEnemies: ghost,
    });
    if (!next || (next.x === state.player.x && next.y === state.player.y)) return;
    enemy.x = next.x;
    enemy.y = next.y;
  }
  events.push(log(`${enemy.type.replaceAll('_', ' ')} moves closer.`));
}

/** Resolve exactly one action per living enemy, using the intent already shown. */
export function resolveEnemyPhase(state: GameState, upgrades: SettlementUpgrades): CombatEvent[] {
  const events: CombatEvent[] = [];
  for (const enemy of [...state.enemies]) {
    if (state.player.hp <= 0) break;
    if (!state.enemies.includes(enemy) || !enemy.intent) continue;
    if ((enemy.burnTurns ?? 0) > 0) {
      enemy.burnTurns = (enemy.burnTurns ?? 1) - 1;
      events.push(log('Ember burns the foe.'));
      hurtEnemy(state, enemy, 1, events);
      if (!state.enemies.includes(enemy)) continue;
    }
    if ((enemy.stunTurns ?? 0) > 0) {
      enemy.stunTurns = (enemy.stunTurns ?? 1) - 1;
      events.push(log(`${enemy.type.replaceAll('_', ' ')} is stunned!`));
      continue;
    }
    const intent = enemy.intent;
    const distance = manhattan(state.player, enemy);
    switch (intent.action) {
      case 'MOVE':
        moveEnemy(state, enemy, 1, events, enemy.type === EnemyType.Wraith);
        break;
      case 'CHARGE': {
        moveEnemy(state, enemy, 2, events, enemy.type === EnemyType.Wraith);
        if (manhattan(state.player, enemy) <= 1) {
          hurtPlayer(state, enemy, enemy.attack, events, upgrades, true);
          events.push(log('The charge lands.'));
        }
        break;
      }
      case 'RANGED':
        if (distance <= 4 && hasLineOfSight(state, state.player, enemy)) {
          hurtPlayer(state, enemy, enemy.attack, events, upgrades);
        } else {
          moveEnemy(state, enemy, 1, events, enemy.type === EnemyType.Wraith);
        }
        break;
      case 'ATTACK':
        if (distance <= 1) hurtPlayer(state, enemy, enemy.attack, events, upgrades);
        else moveEnemy(state, enemy, 1, events, enemy.type === EnemyType.Wraith);
        break;
    }
  }
  state.player.defending = false;
  return events;
}

export function expectedEnemyDamage(state: GameState, enemy: Enemy, upgrades: SettlementUpgrades): number {
  if (!enemy.intent || enemy.intent.action === 'MOVE') return 0;
  const chargeBonus = enemy.intent.action === 'CHARGE' ? 1 : 0;
  let raw = Math.max(0, enemy.attack - state.player.defense + chargeBonus);
  if (state.player.defending) raw = Math.max(0, raw - (2 + defendBonus(upgrades)));
  return raw;
}

export function intentLabel(enemy: Enemy): string {
  if (!enemy.intent) return 'WATCHING';
  switch (enemy.intent.action) {
    case 'ATTACK': return 'ATTACK';
    case 'RANGED': return 'RANGED ATTACK';
    case 'CHARGE': return 'CHARGING';
    case 'MOVE': return 'MOVING';
  }
}

export function poiTypeName(type: POIType): string {
  return type.replaceAll('_', ' ');
}
