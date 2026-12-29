// ============================================================
// ASHEN KINGDOMS — core constants
// ============================================================

export const PALETTE = {
  obsidian: '#171C19',
  deepMoss: '#34483A',
  olive: '#687C54',
  dust: '#B1A477',
  bone: '#D8CBA6',
  rust: '#A65C43',
} as const;

export const MAP_W = 20;
export const MAP_H = 20;

// Base vision radius (tiles). Increased by Cartographer upgrades.
export const BASE_VISION_RADIUS = 3;

// Chunky pixel-art upscaling factor for the WebGL canvas.
export const PIXEL_SCALE = 3;

// World units visible vertically on the orthographic camera.
export const VIEW_SIZE = 16;

// Awakening thresholds.
export const AWAKENING_MAX = 24;

// Turn pacing: awakening rises by 1 every N turns spent outside.
export const AWAKEN_PER_TURNS = 4;

// Action lock duration (ms) to prevent double-input & let animations read.
export const ACTION_COOLDOWN = 130;

// Auto-move step interval (ms) when walking a clicked path.
export const AUTOMOVE_INTERVAL = 110;

export const SAVE_KEY = 'ashen-kingdoms-save-v1';
export const ACTIVE_RUN_KEY = 'ashen-kingdoms-active-run-v1';

export const TILE_SIZE = 1; // world units per tile
