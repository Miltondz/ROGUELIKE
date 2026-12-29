// ============================================================
// Tiny typed event emitter used to decouple systems & UI.
// ============================================================

export type Handler<T = any> = (payload: T) => void;

export class Emitter {
  private map = new Map<string, Set<Handler>>();

  on<T = any>(event: string, handler: Handler<T>): () => void {
    let set = this.map.get(event);
    if (!set) {
      set = new Set();
      this.map.set(event, set);
    }
    set.add(handler as Handler);
    return () => set!.delete(handler as Handler);
  }

  off(event: string, handler: Handler): void {
    this.map.get(event)?.delete(handler);
  }

  emit<T = any>(event: string, payload?: T): void {
    const set = this.map.get(event);
    if (!set) return;
    for (const h of set) h(payload);
  }

  clear(): void {
    this.map.clear();
  }
}

// Event name constants (string-union for safety).
export const EV = {
  STATE_CHANGED: 'state-changed',
  PLAYER_MOVED: 'player-moved',
  TILE_REVEALED: 'tile-revealed',
  CLUE_FOUND: 'clue-found',
  POI_DISCOVERED: 'poi-discovered',
  POI_RESOLVED: 'poi-resolved',
  AWAKENING_CHANGED: 'awakening-changed',
  PHASE_CHANGED: 'phase-changed',
  COMBAT_LOG: 'combat-log',
  ENEMY_DIED: 'enemy-died',
  DAMAGE: 'damage',
  HEAL: 'heal',
  TOAST: 'toast',
  INTERACT_AVAILABLE: 'interact-available',
  EXPEDITION_END: 'expedition-end',
  ARTIFACT_GAINED: 'artifact-gained',
  RESOURCE_FOUND: 'resource-found',
  MODE_CHANGED: 'mode-changed',
} as const;
