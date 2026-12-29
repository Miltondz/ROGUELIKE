// ============================================================
// The Awakening — the world's rising tension (0..24).
// 0-5 SILENCE | 6-11 STIRRING | 12-17 THE HUNT | 18-23 ECLIPSE | 24+ WARDEN
// ============================================================
import { AwakeningPhase, Enemy, EnemyType, GameState, Terrain } from '../core/types';
import { AWAKENING_MAX } from '../core/constants';
import { manhattan } from './grid';

export interface PhaseInfo {
  phase: AwakeningPhase;
  label: string;
  blurb: string;
  /** 0..1 corruption tint used by the renderer */
  corruption: number;
}

export const PHASE_INFO: Record<AwakeningPhase, PhaseInfo> = {
  [AwakeningPhase.Silence]: {
    phase: AwakeningPhase.Silence,
    label: 'SILENCE',
    blurb: 'The world sleeps. Nothing stirs beyond the wind.',
    corruption: 0,
  },
  [AwakeningPhase.Stirring]: {
    phase: AwakeningPhase.Stirring,
    label: 'STIRRING',
    blurb: 'Something wakes. Creatures begin to drift and react.',
    corruption: 0.18,
  },
  [AwakeningPhase.TheHunt]: {
    phase: AwakeningPhase.TheHunt,
    label: 'THE HUNT',
    blurb: 'The hunt begins. Enemies grow aggressive and cruel.',
    corruption: 0.4,
  },
  [AwakeningPhase.Eclipse]: {
    phase: AwakeningPhase.Eclipse,
    label: 'ECLIPSE',
    blurb: 'The land corrupts. Strange threats surface in the dark.',
    corruption: 0.7,
  },
  [AwakeningPhase.WardenAwakens]: {
    phase: AwakeningPhase.WardenAwakens,
    label: 'THE WARDEN AWAKENS',
    blurb: 'The Warden opens its eyes. Flee, or be unmade.',
    corruption: 1,
  },
};

export function getPhase(awakening: number): AwakeningPhase {
  if (awakening >= 24) return AwakeningPhase.WardenAwakens;
  if (awakening >= 18) return AwakeningPhase.Eclipse;
  if (awakening >= 12) return AwakeningPhase.TheHunt;
  if (awakening >= 6) return AwakeningPhase.Stirring;
  return AwakeningPhase.Silence;
}

export function phaseIndex(phase: AwakeningPhase): number {
  const order = [
    AwakeningPhase.Silence,
    AwakeningPhase.Stirring,
    AwakeningPhase.TheHunt,
    AwakeningPhase.Eclipse,
    AwakeningPhase.WardenAwakens,
  ];
  return order.indexOf(phase);
}

/** Add awakening, returning whether the phase changed and the new phase. */
export function addAwakening(
  current: number,
  amount: number,
): { value: number; phase: AwakeningPhase; changed: boolean } {
  const before = getPhase(current);
  const value = Math.min(AWAKENING_MAX, Math.max(0, current + amount));
  const after = getPhase(value);
  return { value, phase: after, changed: before !== after };
}

export function phaseName(awakening: number): string {
  return PHASE_INFO[getPhase(awakening)].label;
}

/** Spawn the late-game threat once, at a distant reachable-looking tile. */
export function spawnWarden(state: GameState): Enemy | null {
  if (state.enemies.some((enemy) => enemy.type === EnemyType.Warden)) return null;
  const candidates = state.tiles
    .filter((tile) => tile.terrain !== Terrain.Mountain &&
      manhattan(tile, state.player) >= 7 &&
      !state.enemies.some((enemy) => enemy.x === tile.x && enemy.y === tile.y) &&
      !(tile.x === state.expedition.startX && tile.y === state.expedition.startY))
    .sort((a, b) => manhattan(b, state.player) - manhattan(a, state.player));
  const spot = candidates[0];
  if (!spot) return null;
  const warden: Enemy = {
    id: `warden-${state.seed}`,
    type: EnemyType.Warden,
    x: spot.x,
    y: spot.y,
    hp: 28,
    maxHp: 28,
    attack: 5,
    state: 'HUNTING',
    defending: false,
  };
  state.enemies.push(warden);
  return warden;
}
