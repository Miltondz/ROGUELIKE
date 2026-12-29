// ============================================================
// Procedural pixel-art textures. Drawn locally on small canvases
// and sampled with NearestFilter (sprites/tiles) or LinearFilter
// (soft glow/vignette masks). Zero external image assets.
//
// Core palette preserved:
//   Obsidian #171C19, Deep Moss #34483A, Olive #687C54,
//   Dust #B1A477, Bone #D8CBA6, Rust #A65C43
// Subtle derived tonal steps provide depth, AO, and lighting
// while honoring the muted ash-medieval mood.
// ============================================================
import * as THREE from 'three';
import { PALETTE } from '../core/constants';
import {
  ClueType,
  EnemyType,
  FogState,
  POIType,
  ResourceType,
  Terrain,
} from '../core/types';
import { actorTexture, disposeActorSprites, isActorKind } from './ActorSprites';

const C = {
  obsidian: PALETTE.obsidian, // #171C19
  void: '#101412',
  shadow: '#1E2521',
  mossDark: '#233027',
  deepMoss: PALETTE.deepMoss, // #34483A
  mossMid: '#465D47',
  olive: PALETTE.olive, // #687C54
  oliveLit: '#7F9366',
  earthDark: '#4D4533',
  earthMid: '#7A6E4E',
  dust: PALETTE.dust, // #B1A477
  bone: PALETTE.bone, // #D8CBA6
  boneLit: '#ECE3C8',
  rustDark: '#6A3626',
  rust: PALETTE.rust, // #A65C43
  rustLit: '#C97856',
  waterDeep: '#1E2B25',
  waterMid: '#2D4137',
  waterSheen: '#51695A',
  stoneDark: '#2C332E',
  stoneMid: '#49524B',
  stoneLit: '#768075',
  ember: '#D88D56',
} as const;

const textureCache = new Map<string, THREE.CanvasTexture>();

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function canvasTexture(
  key: string,
  size: number,
  draw: (ctx: CanvasRenderingContext2D, random: () => number) => void,
  pixelated = true,
): THREE.CanvasTexture {
  const cached = textureCache.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable');
  ctx.imageSmoothingEnabled = !pixelated;
  draw(ctx, rng(hash(key)));
  const texture = new THREE.CanvasTexture(canvas);
  if (pixelated) {
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
  } else {
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearFilter;
  }
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function pixel(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  rect(ctx, x, y, 1, 1, color);
}

/** Add a crisp 1px silhouette outline around non-transparent pixels. */
function applyOutline(ctx: CanvasRenderingContext2D, size: number, color: string): void {
  const img = ctx.getImageData(0, 0, size, size);
  const src = new Uint8ClampedArray(img.data);
  const [r, g, b] = hexToRgb(color);
  const hasAlpha = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return false;
    return src[(y * size + x) * 4 + 3] > 20;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      if (src[idx + 3] > 20) continue;
      if (hasAlpha(x - 1, y) || hasAlpha(x + 1, y) || hasAlpha(x, y - 1) || hasAlpha(x, y + 1)) {
        img.data[idx] = r;
        img.data[idx + 1] = g;
        img.data[idx + 2] = b;
        img.data[idx + 3] = 235;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function drawOvalShadow(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, alpha = 0.45): void {
  ctx.save();
  ctx.fillStyle = `rgba(12, 16, 14, ${alpha})`;
  for (let y = -ry; y <= ry; y++) {
    for (let x = -rx; x <= rx; x++) {
      if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1) {
        ctx.fillRect(Math.floor(cx + x), Math.floor(cy + y), 1, 1);
      }
    }
  }
  ctx.restore();
}

function drawPine(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number, subdued: boolean): void {
  const trunk = subdued ? '#1B221E' : '#3E3326';
  const darkCol = subdued ? '#18211C' : '#26382B';
  const hiCol = subdued ? '#223026' : '#4E724E';
  const tipCol = subdued ? '#2B3B2F' : '#739463';

  const h = Math.max(4, Math.round(7 * scale));
  // Minimal iconic tiered pine silhouette (inspired by He is Coming)
  rect(ctx, cx, cy - 1, 1, 2, trunk);
  for (let i = 0; i < h; i++) {
    const t = i / Math.max(1, h - 1);
    const tierSaw = i % 2 === 0 ? 0 : 1;
    const half = Math.max(0, Math.round(t * 2.7 * scale) + (i > 1 ? Math.round(tierSaw * scale * 0.5) : 0));
    const y = cy - h + i;
    if (half === 0) {
      pixel(ctx, cx, y, tipCol);
    } else {
      rect(ctx, cx - half, y, half * 2 + 1, 1, i > h * 0.55 ? darkCol : hiCol);
      rect(ctx, cx - half, y, Math.max(1, half), 1, i <= 2 ? tipCol : hiCol);
    }
  }
}

function drawMountainPeak(ctx: CanvasRenderingContext2D, baseX: number, baseY: number, w: number, h: number, subdued: boolean): void {
  const leftFace = subdued ? '#222825' : '#6A7168';
  const midFace = subdued ? '#191E1C' : '#414742';
  const rightFace = subdued ? '#121614' : '#242925';
  const ridge = subdued ? '#2E3531' : '#96907A';

  for (let row = 0; row < h; row++) {
    const t = row / Math.max(1, h - 1);
    const half = Math.max(0, Math.round((w * 0.48) * t));
    const y = baseY - h + row;
    if (half === 0) {
      pixel(ctx, baseX, y, ridge);
      continue;
    }
    const split = Math.round(half * 0.15);
    rect(ctx, baseX - half, y, half + split, 1, row < h * 0.35 ? leftFace : midFace);
    rect(ctx, baseX + split, y, half - split + 1, 1, rightFace);
    if (row < h * 0.28) {
      rect(ctx, baseX - Math.max(1, Math.round(half * 0.55)), y, Math.max(1, Math.round(half * 0.7)), 1, ridge);
    }
  }
  // Crisp flat base glyph line (Qud-inspired restraint)
  rect(ctx, baseX - Math.round(w * 0.5), baseY, w + 1, 1, subdued ? '#151917' : '#1A1F1C');
}

export function tileTexture(terrain: Terrain, fog: FogState, variant: number, corruption = 0): THREE.CanvasTexture {
  const corrStep = corruption >= 0.9 ? 2 : corruption > 0.15 ? 1 : 0;
  const key = `tile32g:${terrain}:${fog}:${variant}:${corrStep}`;
  return canvasTexture(key, 32, (ctx, random) => {
    if (fog === FogState.Unknown) {
      // Deep obsidian void with ultra-subtle cartographic corner ticks
      rect(ctx, 0, 0, 32, 32, '#0B0E0D');
      pixel(ctx, 0, 0, '#161B18');
      if (variant === 0) {
        pixel(ctx, 16, 16, '#141916');
      }
      return;
    }

    const revealed = fog === FogState.Revealed;

    if (revealed) {
      // Quiet dark glyphic memory of terrain
      rect(ctx, 0, 0, 32, 32, '#0F1311');
      switch (terrain) {
        case Terrain.Forest:
          drawPine(ctx, 9 + (variant % 3), 18, 0.9, true);
          drawPine(ctx, 22 - (variant % 2), 25, 0.85, true);
          break;
        case Terrain.Mountain:
          drawMountainPeak(ctx, 16, 25, 20, 16, true);
          break;
        case Terrain.Swamp:
          rect(ctx, 5, 11, 8, 1, '#1A2420');
          rect(ctx, 14, 19, 10, 1, '#1A2420');
          rect(ctx, 7, 24, 7, 1, '#17201C');
          break;
        case Terrain.Road:
          rect(ctx, 7, 0, 18, 32, '#1A1815');
          rect(ctx, 6, 0, 1, 32, '#131210');
          rect(ctx, 25, 0, 1, 32, '#131210');
          break;
        case Terrain.Settlement:
          rect(ctx, 5, 5, 22, 22, '#1B1F1C');
          rect(ctx, 10, 10, 12, 12, '#2B2620');
          rect(ctx, 14, 15, 4, 7, '#0B0E0D');
          break;
      }
      return;
    }

    // DISCOVERED — clean high-contrast glyphic ground so duo-tone silhouettes dominate
    switch (terrain) {
      case Terrain.Forest: {
        // Deep quiet obsidian-moss canvas with sparse iconic pines
        rect(ctx, 0, 0, 32, 32, '#101512');
        // Minimal ground grass blades (Qud-inspired rhythm)
        for (let i = 0; i < 6; i++) {
          const gx = 3 + Math.floor(random() * 25);
          const gy = 3 + Math.floor(random() * 25);
          pixel(ctx, gx, gy, '#223125');
          pixel(ctx, gx + 1, gy + 1, '#2D4230');
        }
        const layout = variant % 4;
        if (layout === 0) {
          drawPine(ctx, 9, 14, 0.95, false);
          drawPine(ctx, 23, 18, 0.85, false);
          drawPine(ctx, 14, 27, 1.05, false);
        } else if (layout === 1) {
          drawPine(ctx, 8, 22, 0.95, false);
          drawPine(ctx, 22, 13, 0.9, false);
        } else if (layout === 2) {
          drawPine(ctx, 16, 13, 0.9, false);
          drawPine(ctx, 9, 26, 0.95, false);
          drawPine(ctx, 24, 25, 0.8, false);
        } else {
          drawPine(ctx, 11, 16, 0.9, false);
          drawPine(ctx, 22, 24, 1.05, false);
        }
        break;
      }

      case Terrain.Mountain: {
        rect(ctx, 0, 0, 32, 32, '#0E1110');
        // Minimal twin stepped crags on dark stone base
        drawMountainPeak(ctx, 9 + (variant % 2), 23, 14, 12, false);
        drawMountainPeak(ctx, 23 - (variant % 2), 22, 13, 11, false);
        drawMountainPeak(ctx, 16, 28, 22, 19, false);
        // Tiny ash scree flecks
        pixel(ctx, 5, 28, '#4E554F');
        pixel(ctx, 27, 27, '#4E554F');
        break;
      }

      case Terrain.Swamp: {
        // Atmospheric dark marsh with repeating horizontal wave glyphs (Qud style)
        rect(ctx, 0, 0, 32, 32, '#0D1513');
        // Soft marsh basin patch
        rect(ctx, 3, 5, 26, 22, '#13211D');
        rect(ctx, 6, 8, 20, 16, '#172A24');
        // Rhythmic repeating wave lines
        const waveRows = [8, 13, 18, 23];
        for (let r = 0; r < waveRows.length; r++) {
          const wy = waveRows[r];
          const wx = 4 + ((r + variant) % 2) * 4;
          for (let k = 0; k < 2; k++) {
            const x0 = wx + k * 12;
            rect(ctx, x0, wy, 3, 1, '#345245');
            rect(ctx, x0 + 3, wy - 1, 3, 1, '#557A66');
            rect(ctx, x0 + 6, wy, 3, 1, '#345245');
          }
        }
        // Sparse dead-reed silhouettes
        const rx = 5 + (variant * 7) % 18;
        rect(ctx, rx, 9, 1, 6, '#5A6E4E');
        pixel(ctx, rx, 8, '#7A543E');
        rect(ctx, rx + 2, 11, 1, 4, '#46583E');
        break;
      }

      case Terrain.Road: {
        // Clean warm packed-earth trail framed in dark obsidian (He is Coming legibility)
        rect(ctx, 0, 0, 32, 32, '#101512');
        rect(ctx, 3, 0, 26, 32, '#3D3125');
        rect(ctx, 5, 0, 22, 32, '#594836');
        // Subtle crisp stone sleepers / horizontal road grain
        for (let y = 3 + (variant % 2); y < 31; y += 5) {
          rect(ctx, 6, y, 20, 1, '#443628');
          rect(ctx, 7 + ((y + variant) % 5), y - 2, 6, 1, '#75624B');
        }
        // Clean rim curbs
        rect(ctx, 3, 0, 1, 32, '#1C1712');
        rect(ctx, 28, 0, 1, 32, '#1C1712');
        // Tiny moss notches biting edges
        if (variant % 2 === 0) {
          rect(ctx, 3, 8, 2, 3, '#26382B');
          rect(ctx, 27, 21, 2, 3, '#26382B');
        } else {
          rect(ctx, 27, 6, 2, 3, '#26382B');
          rect(ctx, 3, 19, 2, 3, '#26382B');
        }
        break;
      }

      case Terrain.Settlement: {
        // Crisp iconic walled sanctuary courtyard
        rect(ctx, 0, 0, 32, 32, '#0E1210');
        rect(ctx, 2, 2, 28, 28, '#2C2822');
        rect(ctx, 4, 4, 24, 24, '#4B4133');
        // Minimal stone battlement frame
        rect(ctx, 2, 2, 28, 2, '#9C9074');
        rect(ctx, 2, 2, 2, 28, '#7A7059');
        rect(ctx, 28, 2, 2, 28, '#7A7059');
        rect(ctx, 2, 28, 9, 2, '#7A7059');
        rect(ctx, 21, 28, 9, 2, '#7A7059');
        // Merlons
        for (let m = 2; m < 29; m += 5) rect(ctx, m, 0, 3, 2, '#D8CBA6');
        // Central iconic hearth hall
        rect(ctx, 8, 7, 16, 12, '#111513');
        rect(ctx, 9, 8, 14, 5, '#A65C43');
        rect(ctx, 9, 7, 14, 1, '#C97856');
        rect(ctx, 11, 13, 10, 6, '#D8CBA6');
        rect(ctx, 14, 14, 4, 5, '#111513');
        rect(ctx, 15, 16, 2, 2, '#D88D56');
        // Path gate
        rect(ctx, 12, 24, 8, 8, '#7A6B52');
        rect(ctx, 14, 24, 4, 8, '#B1A477');
        break;
      }
    }

    // Ultra-faint tactical grid seam (helps tile counting without visual clutter)
    ctx.fillStyle = 'rgba(177, 164, 119, 0.06)';
    ctx.fillRect(0, 0, 32, 1);
    ctx.fillRect(0, 0, 1, 32);

    // Awakening corruption veins (vivid sparse rust cracks on dark ground)
    if (corrStep > 0) {
      const cracks = corrStep === 2 ? 4 : 2;
      for (let i = 0; i < cracks; i++) {
        let cx = Math.floor(random() * 26) + 3;
        let cy = Math.floor(random() * 26) + 3;
        const len = corrStep === 2 ? 10 : 5;
        for (let s = 0; s < len; s++) {
          pixel(ctx, cx, cy, s % 2 === 0 ? C.rust : C.rustLit);
          cx += Math.floor(random() * 3) - 1;
          cy += Math.floor(random() * 3) - 1;
          cx = Math.max(1, Math.min(30, cx));
          cy = Math.max(1, Math.min(30, cy));
        }
      }
    }
  });
}

export type SpriteKind =
  | 'player'
  | POIType
  | ClueType
  | EnemyType
  | `resource-${ResourceType}`;

export function spriteTexture(kind: SpriteKind): THREE.CanvasTexture {
  if (isActorKind(kind)) return actorTexture(kind, 0);
  return canvasTexture(`sprite32:${kind}`, 32, (ctx) => {
    ctx.clearRect(0, 0, 32, 32);
    let hasShadow = true;
    let shadowRx = 9;
    let shadowRy = 3;
    let shadowY = 27;

    switch (kind) {
      case POIType.AbandonedCamp: {
        shadowRx = 13;
        shadowRy = 4;
        shadowY = 26;
        // Weathered canvas ridge tent with guy lines & stakes
        rect(ctx, 3, 20, 17, 6, C.rustDark);
        rect(ctx, 5, 15, 13, 6, C.rust);
        rect(ctx, 7, 11, 9, 5, C.rustLit);
        rect(ctx, 9, 8, 5, 3, C.dust);
        // Ridge beam & tattered fabric folds
        rect(ctx, 11, 6, 2, 3, C.earthDark);
        rect(ctx, 8, 12, 1, 8, C.rustDark);
        rect(ctx, 15, 12, 1, 8, C.rustDark);
        // Open dark tent flap & bedroll peek
        rect(ctx, 9, 16, 6, 10, C.obsidian);
        rect(ctx, 10, 21, 4, 4, C.olive);
        pixel(ctx, 11, 21, C.oliveLit);
        // Wooden tent stakes
        rect(ctx, 2, 24, 2, 2, C.bone);
        rect(ctx, 19, 24, 2, 2, C.bone);

        // Supply crates & rolled sack beside tent
        rect(ctx, 2, 19, 5, 5, C.earthDark);
        rect(ctx, 2, 19, 5, 1, C.dust);
        rect(ctx, 3, 20, 3, 3, C.earthMid);
        pixel(ctx, 4, 21, C.bone);

        // Stone campfire ring with glowing logs & embers
        rect(ctx, 21, 23, 8, 3, C.stoneDark);
        rect(ctx, 22, 22, 6, 3, C.stoneMid);
        rect(ctx, 23, 22, 4, 2, C.earthDark);
        rect(ctx, 24, 20, 2, 3, C.rust);
        rect(ctx, 24, 18, 2, 3, C.ember);
        pixel(ctx, 25, 17, C.boneLit);
        pixel(ctx, 23, 19, C.ember);
        // Rising tiny ash wisps
        pixel(ctx, 26, 15, C.dust);
        pixel(ctx, 25, 12, C.bone);
        pixel(ctx, 27, 10, C.stoneLit);
        // Charred log bench
        rect(ctx, 22, 26, 6, 2, C.earthDark);
        rect(ctx, 22, 26, 5, 1, C.earthMid);
        break;
      }

      case POIType.AncientShrine: {
        shadowRx = 12;
        shadowRy = 3;
        shadowY = 27;
        // Stepped stone foundation
        rect(ctx, 3, 25, 26, 3, C.stoneDark);
        rect(ctx, 5, 22, 22, 3, C.stoneMid);
        rect(ctx, 6, 22, 20, 1, C.stoneLit);
        // Twin tall fluted bone columns
        rect(ctx, 6, 8, 4, 14, C.stoneMid);
        rect(ctx, 7, 8, 2, 14, C.bone);
        pixel(ctx, 7, 10, C.boneLit);
        pixel(ctx, 7, 16, C.boneLit);
        rect(ctx, 22, 8, 4, 14, C.stoneMid);
        rect(ctx, 23, 8, 2, 14, C.bone);
        pixel(ctx, 23, 10, C.boneLit);
        pixel(ctx, 23, 16, C.boneLit);
        // Column capitals
        rect(ctx, 5, 6, 6, 2, C.dust);
        rect(ctx, 21, 6, 6, 2, C.dust);
        // Weathered broken arch lintel
        rect(ctx, 4, 4, 10, 3, C.bone);
        rect(ctx, 18, 4, 10, 3, C.bone);
        rect(ctx, 12, 5, 8, 2, C.stoneMid);
        rect(ctx, 5, 3, 7, 1, C.boneLit);
        rect(ctx, 20, 3, 7, 1, C.boneLit);
        // Central mossy altar & levitating relic orb
        rect(ctx, 11, 17, 10, 5, C.stoneLit);
        rect(ctx, 12, 18, 8, 3, C.stoneDark);
        rect(ctx, 11, 16, 10, 1, C.oliveLit);
        rect(ctx, 14, 19, 4, 2, C.rust);
        // Glowing floating orb
        rect(ctx, 13, 9, 6, 6, C.dust);
        rect(ctx, 14, 10, 4, 4, C.boneLit);
        rect(ctx, 15, 11, 2, 2, C.ember);
        pixel(ctx, 15, 8, C.boneLit);
        pixel(ctx, 12, 11, C.bone);
        pixel(ctx, 19, 11, C.bone);
        // Creeping emerald-moss vines
        rect(ctx, 6, 11, 1, 7, C.olive);
        rect(ctx, 7, 15, 1, 4, C.oliveLit);
        rect(ctx, 25, 12, 1, 6, C.olive);
        rect(ctx, 24, 16, 1, 3, C.oliveLit);
        break;
      }

      case POIType.MonsterDen: {
        shadowRx = 14;
        shadowRy = 4;
        shadowY = 26;
        // Craggy rocky overhang mound
        rect(ctx, 2, 14, 28, 12, C.stoneDark);
        rect(ctx, 4, 9, 24, 8, C.stoneMid);
        rect(ctx, 7, 6, 18, 4, C.stoneLit);
        // Mossy grass cap
        rect(ctx, 6, 5, 19, 3, C.deepMoss);
        rect(ctx, 8, 5, 8, 2, C.olive);
        rect(ctx, 17, 6, 6, 2, C.oliveLit);
        // Pitch black cavern maw
        rect(ctx, 8, 14, 16, 12, C.void);
        rect(ctx, 10, 11, 12, 4, C.obsidian);
        // Massive curved rib-bone fangs framing entrance
        rect(ctx, 6, 12, 3, 6, C.bone);
        rect(ctx, 8, 10, 2, 3, C.boneLit);
        rect(ctx, 23, 12, 3, 6, C.bone);
        rect(ctx, 22, 10, 2, 3, C.boneLit);
        // Upper hanging tooth spikes
        rect(ctx, 11, 11, 2, 3, C.dust);
        rect(ctx, 19, 11, 2, 3, C.dust);
        // Glowing predator eyes peering from deep shadow
        rect(ctx, 12, 17, 2, 2, C.rustLit);
        rect(ctx, 18, 17, 2, 2, C.rustLit);
        pixel(ctx, 13, 17, C.ember);
        pixel(ctx, 18, 17, C.ember);
        // Scattered skulls & femur bones outside maw
        rect(ctx, 3, 24, 4, 3, C.bone);
        pixel(ctx, 4, 25, C.obsidian);
        pixel(ctx, 6, 25, C.obsidian);
        rect(ctx, 24, 24, 5, 2, C.dust);
        pixel(ctx, 24, 23, C.bone);
        pixel(ctx, 28, 25, C.bone);
        rect(ctx, 12, 25, 4, 1, C.bone);
        rect(ctx, 17, 26, 3, 1, C.dust);
        break;
      }

      case POIType.ForgottenTower: {
        shadowRx = 11;
        shadowRy = 3;
        shadowY = 27;
        // Heavy mossy stone foundation
        rect(ctx, 7, 23, 18, 5, C.stoneDark);
        rect(ctx, 8, 21, 16, 3, C.stoneMid);
        rect(ctx, 9, 21, 14, 1, C.stoneLit);
        // Tall weathered cylindrical masonry shaft
        rect(ctx, 10, 7, 12, 15, C.stoneMid);
        rect(ctx, 10, 7, 4, 15, C.stoneLit);
        rect(ctx, 19, 7, 3, 15, C.stoneDark);
        // Subtle ashlar stone brick lines
        for (let y = 9; y < 21; y += 3) {
          rect(ctx, 10, y, 12, 1, C.stoneDark);
        }
        // Flared battlement crown & merlons
        rect(ctx, 7, 5, 18, 3, C.dust);
        rect(ctx, 8, 5, 16, 1, C.boneLit);
        rect(ctx, 7, 2, 3, 3, C.bone);
        rect(ctx, 14, 2, 4, 3, C.bone);
        rect(ctx, 22, 2, 3, 3, C.bone);
        pixel(ctx, 8, 2, C.boneLit);
        pixel(ctx, 15, 2, C.boneLit);
        pixel(ctx, 23, 2, C.boneLit);
        // Glowing narrow watchman arrow-slit windows
        rect(ctx, 15, 10, 2, 5, C.obsidian);
        pixel(ctx, 15, 11, C.ember);
        pixel(ctx, 16, 12, C.boneLit);
        // Arched reinforced timber door
        rect(ctx, 13, 21, 6, 7, C.obsidian);
        rect(ctx, 14, 22, 4, 5, C.rustDark);
        rect(ctx, 15, 23, 2, 3, C.rust);
        pixel(ctx, 17, 24, C.dust);
        // Tall tattered rust pennant banner
        rect(ctx, 24, 1, 1, 7, C.earthMid);
        rect(ctx, 25, 2, 5, 3, C.rust);
        rect(ctx, 25, 2, 4, 1, C.rustLit);
        rect(ctx, 29, 3, 2, 2, C.rustDark);
        // Creeping olive ivy on left masonry
        rect(ctx, 10, 13, 2, 7, C.olive);
        rect(ctx, 11, 12, 2, 3, C.oliveLit);
        rect(ctx, 9, 17, 2, 3, C.deepMoss);
        break;
      }

      case POIType.AncientTemple: {
        // THE HOLLOW SHRINE — monumental stepped ziggurat sanctuary
        shadowRx = 15;
        shadowRy = 4;
        shadowY = 28;
        // Grand multi-tier stepped plinth
        rect(ctx, 1, 24, 30, 5, C.stoneDark);
        rect(ctx, 2, 24, 28, 1, C.stoneLit);
        rect(ctx, 3, 19, 26, 5, C.stoneMid);
        rect(ctx, 4, 19, 24, 1, C.dust);
        // Main sanctuary colonnade façade
        rect(ctx, 5, 10, 22, 10, C.dust);
        rect(ctx, 6, 10, 20, 1, C.boneLit);
        // Carved triangular pediment roof
        rect(ctx, 6, 6, 20, 4, C.bone);
        rect(ctx, 9, 4, 14, 2, C.boneLit);
        rect(ctx, 12, 2, 8, 2, C.boneLit);
        // Four grand carved bone pillars
        for (const px of [6, 10, 20, 24]) {
          rect(ctx, px, 10, 2, 11, C.boneLit);
          rect(ctx, px + 1, 10, 1, 11, C.dust);
        }
        // Monumental central sanctuary portal
        rect(ctx, 12, 12, 8, 14, C.void);
        rect(ctx, 13, 13, 6, 12, C.rustDark);
        rect(ctx, 14, 15, 4, 6, C.rust);
        rect(ctx, 15, 16, 2, 4, C.ember);
        pixel(ctx, 15, 17, C.boneLit);
        // Glowing carved sun/hollow seal in pediment
        rect(ctx, 14, 4, 4, 5, C.rust);
        rect(ctx, 13, 5, 6, 3, C.ember);
        rect(ctx, 15, 5, 2, 3, C.boneLit);
        // Central stone stair runner
        rect(ctx, 13, 24, 6, 5, C.dust);
        rect(ctx, 14, 24, 4, 5, C.bone);
        // Twin flanking stone braziers blazing ember-gold
        rect(ctx, 2, 18, 3, 6, C.stoneDark);
        rect(ctx, 2, 17, 3, 1, C.dust);
        rect(ctx, 2, 14, 3, 3, C.ember);
        pixel(ctx, 3, 13, C.boneLit);
        rect(ctx, 27, 18, 3, 6, C.stoneDark);
        rect(ctx, 27, 17, 3, 1, C.dust);
        rect(ctx, 27, 14, 3, 3, C.ember);
        pixel(ctx, 28, 13, C.boneLit);
        // Hanging ancient moss tendrils
        rect(ctx, 5, 10, 1, 5, C.olive);
        rect(ctx, 26, 10, 1, 4, C.olive);
        break;
      }

      case POIType.BrokenCaravan: {
        shadowRx = 14;
        shadowRy = 4;
        shadowY = 27;
        // Overturned wooden wagon bed & broken slats
        rect(ctx, 6, 15, 16, 8, C.earthMid);
        rect(ctx, 7, 14, 14, 2, C.dust);
        rect(ctx, 8, 17, 12, 5, C.earthDark);
        // Shattered hoop ribs arching up
        rect(ctx, 9, 9, 2, 6, C.bone);
        rect(ctx, 11, 8, 4, 2, C.boneLit);
        rect(ctx, 15, 10, 2, 5, C.dust);
        rect(ctx, 19, 11, 2, 4, C.dust);
        // Torn pale canvas tarp draped diagonally
        rect(ctx, 7, 11, 8, 4, C.bone);
        rect(ctx, 6, 14, 4, 3, C.dust);
        // Big snapped spoked wagon wheel leaning in front
        rect(ctx, 18, 18, 8, 8, C.earthDark);
        rect(ctx, 19, 17, 6, 10, C.earthMid);
        rect(ctx, 20, 19, 4, 6, C.obsidian);
        rect(ctx, 21, 18, 2, 8, C.dust);
        rect(ctx, 19, 21, 6, 2, C.dust);
        rect(ctx, 21, 21, 2, 2, C.boneLit);
        // Scattered cargo crate & spilled dust/iron
        rect(ctx, 2, 21, 6, 5, C.earthDark);
        rect(ctx, 2, 21, 6, 1, C.dust);
        rect(ctx, 3, 22, 4, 3, C.stoneMid);
        pixel(ctx, 26, 24, C.rust);
        pixel(ctx, 27, 25, C.ember);
        pixel(ctx, 4, 25, C.bone);
        break;
      }

      case POIType.StrangePortal: {
        shadowRx = 12;
        shadowRy = 4;
        shadowY = 27;
        // Stepped cracked stone plinth
        rect(ctx, 4, 24, 24, 4, C.stoneDark);
        rect(ctx, 6, 22, 20, 2, C.stoneMid);
        // Twin leaning runic monolith pillars
        rect(ctx, 5, 6, 5, 17, C.stoneMid);
        rect(ctx, 6, 6, 2, 16, C.bone);
        rect(ctx, 22, 6, 5, 17, C.stoneMid);
        rect(ctx, 24, 6, 2, 16, C.bone);
        // Runic notches glowing faintly
        pixel(ctx, 7, 10, C.ember);
        pixel(ctx, 7, 15, C.boneLit);
        pixel(ctx, 23, 12, C.ember);
        pixel(ctx, 23, 17, C.boneLit);
        // Overhead fractured stone lintel
        rect(ctx, 5, 4, 9, 3, C.dust);
        rect(ctx, 18, 4, 9, 3, C.dust);
        rect(ctx, 6, 3, 7, 1, C.boneLit);
        rect(ctx, 19, 3, 7, 1, C.boneLit);
        // Swirling rift vortex in the center
        rect(ctx, 11, 8, 10, 14, C.void);
        rect(ctx, 12, 9, 8, 12, C.rustDark);
        rect(ctx, 13, 10, 6, 10, C.rust);
        rect(ctx, 14, 11, 4, 8, C.ember);
        rect(ctx, 15, 13, 2, 4, C.boneLit);
        // Floating rift sparks
        pixel(ctx, 12, 7, C.boneLit);
        pixel(ctx, 19, 8, C.ember);
        pixel(ctx, 11, 18, C.bone);
        pixel(ctx, 20, 16, C.boneLit);
        break;
      }

      case ClueType.Smoke: {
        hasShadow = false;
        // Dramatic curling plume of camp smoke
        rect(ctx, 14, 22, 5, 5, C.stoneDark);
        rect(ctx, 11, 18, 7, 5, C.stoneMid);
        rect(ctx, 15, 13, 7, 6, C.dust);
        rect(ctx, 9, 9, 7, 5, C.bone);
        rect(ctx, 14, 4, 6, 5, C.boneLit);
        pixel(ctx, 21, 15, C.dust);
        pixel(ctx, 8, 6, C.stoneLit);
        pixel(ctx, 17, 2, C.bone);
        break;
      }

      case ClueType.BirdCircles: {
        hasShadow = false;
        // Four soaring black-winged crows circling an ember marker
        const drawBird = (bx: number, by: number, wing: string) => {
          rect(ctx, bx, by, 3, 1, wing);
          rect(ctx, bx + 3, by + 1, 2, 1, C.boneLit);
          rect(ctx, bx + 5, by, 3, 1, wing);
          pixel(ctx, bx + 1, by - 1, C.stoneLit);
          pixel(ctx, bx + 6, by - 1, C.stoneLit);
        };
        drawBird(4, 11, C.boneLit);
        drawBird(17, 6, C.boneLit);
        drawBird(19, 18, C.bone);
        drawBird(7, 21, C.dust);
        rect(ctx, 14, 14, 2, 2, C.rustLit);
        break;
      }

      case ClueType.StrangeLight: {
        hasShadow = false;
        // Luminous faceted wisp beacon
        rect(ctx, 15, 3, 2, 26, C.dust);
        rect(ctx, 3, 15, 26, 2, C.dust);
        rect(ctx, 12, 12, 8, 8, C.bone);
        rect(ctx, 13, 13, 6, 6, C.boneLit);
        rect(ctx, 14, 14, 4, 4, C.ember);
        rect(ctx, 15, 15, 2, 2, '#FFF7E0');
        // Diagonal star spark rays
        rect(ctx, 9, 9, 2, 2, C.oliveLit);
        rect(ctx, 21, 9, 2, 2, C.oliveLit);
        rect(ctx, 9, 21, 2, 2, C.oliveLit);
        rect(ctx, 21, 21, 2, 2, C.oliveLit);
        break;
      }

      case ClueType.BrokenTrees: {
        hasShadow = false;
        // Snapped massive pine trunks & pale splintered wood
        rect(ctx, 6, 13, 4, 14, C.earthDark);
        rect(ctx, 7, 13, 2, 14, C.rust);
        rect(ctx, 4, 10, 8, 4, C.olive);
        rect(ctx, 5, 9, 6, 2, C.oliveLit);
        // Fallen diagonal canopy trunk
        rect(ctx, 17, 9, 4, 16, C.earthDark);
        rect(ctx, 18, 9, 2, 16, C.rust);
        rect(ctx, 15, 15, 10, 4, C.olive);
        rect(ctx, 20, 12, 6, 3, C.mossMid);
        // Bright splintered bark shards
        rect(ctx, 8, 10, 2, 3, C.boneLit);
        rect(ctx, 18, 7, 2, 3, C.boneLit);
        rect(ctx, 13, 23, 3, 1, C.dust);
        pixel(ctx, 12, 22, C.bone);
        break;
      }

      case 'resource-HERB': {
        shadowRx = 7;
        shadowRy = 2;
        shadowY = 26;
        rect(ctx, 15, 14, 2, 11, C.deepMoss);
        rect(ctx, 7, 13, 9, 5, C.olive);
        rect(ctx, 8, 12, 7, 3, C.oliveLit);
        rect(ctx, 16, 15, 9, 5, C.olive);
        rect(ctx, 17, 14, 7, 3, C.oliveLit);
        rect(ctx, 11, 8, 10, 6, C.olive);
        rect(ctx, 12, 7, 8, 3, C.oliveLit);
        // Luminous white-gold medicinal blossoms
        rect(ctx, 14, 6, 3, 3, C.boneLit);
        pixel(ctx, 15, 7, C.ember);
        pixel(ctx, 9, 13, C.bone);
        pixel(ctx, 22, 15, C.bone);
        break;
      }

      case 'resource-ORE': {
        shadowRx = 9;
        shadowRy = 3;
        shadowY = 26;
        // Heavy jagged mineral boulder with gleaming amber/bone veins
        rect(ctx, 7, 15, 18, 11, C.stoneDark);
        rect(ctx, 9, 10, 14, 10, C.stoneMid);
        rect(ctx, 11, 7, 9, 6, C.stoneLit);
        rect(ctx, 13, 9, 6, 5, C.bone);
        rect(ctx, 14, 10, 3, 3, C.boneLit);
        rect(ctx, 10, 18, 3, 3, C.ember);
        pixel(ctx, 11, 18, C.boneLit);
        rect(ctx, 19, 16, 3, 4, C.rustLit);
        pixel(ctx, 20, 16, C.ember);
        break;
      }

      case 'resource-RELIC': {
        shadowRx = 8;
        shadowRy = 3;
        shadowY = 27;
        // Ornate ancient golden-bone reliquary urn with glowing seal
        rect(ctx, 10, 24, 12, 3, C.stoneMid);
        rect(ctx, 11, 9, 10, 15, C.dust);
        rect(ctx, 12, 9, 3, 15, C.boneLit);
        rect(ctx, 12, 6, 8, 3, C.boneLit);
        rect(ctx, 14, 4, 4, 2, C.rustLit);
        // Sculpted curved handles
        rect(ctx, 7, 12, 4, 6, C.bone);
        rect(ctx, 8, 13, 2, 4, C.obsidian);
        rect(ctx, 21, 12, 4, 6, C.bone);
        rect(ctx, 22, 13, 2, 4, C.obsidian);
        // Central blazing rust-ember sigil
        rect(ctx, 13, 13, 6, 7, C.rust);
        rect(ctx, 14, 14, 4, 5, C.ember);
        pixel(ctx, 15, 15, C.boneLit);
        break;
      }
    }

    // Crisp 1px obsidian outline makes every larger actor & landmark pop cleanly
    applyOutline(ctx, 32, C.void);

    // Rich grounded contact shadow underneath non-ethereal sprites
    if (hasShadow) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-over';
      drawOvalShadow(ctx, 16, shadowY, shadowRx, shadowRy, 0.52);
      ctx.restore();
    }
  });
}

export type IntentAction = 'MOVE' | 'ATTACK' | 'RANGED' | 'CHARGE';

export function intentTexture(action: IntentAction): THREE.CanvasTexture {
  return canvasTexture(`intent16:${action}`, 16, (ctx) => {
    ctx.clearRect(0, 0, 16, 16);
    const border = action === 'MOVE' ? C.oliveLit : action === 'RANGED' ? C.dust : C.rustLit;
    // Chamfered dark medallion badge
    rect(ctx, 2, 0, 12, 16, C.void);
    rect(ctx, 0, 2, 16, 12, C.void);
    rect(ctx, 1, 1, 14, 14, C.void);
    rect(ctx, 2, 2, 12, 12, C.obsidian);
    rect(ctx, 2, 1, 12, 1, border);
    rect(ctx, 2, 14, 12, 1, border);
    rect(ctx, 1, 2, 1, 12, border);
    rect(ctx, 14, 2, 1, 12, border);

    if (action === 'ATTACK') {
      // Sharp crossed strike exclamation blade
      rect(ctx, 7, 3, 2, 6, C.ember);
      pixel(ctx, 7, 3, C.boneLit);
      rect(ctx, 7, 11, 2, 2, C.boneLit);
    } else if (action === 'RANGED') {
      // Glowing arrow projectile
      rect(ctx, 3, 7, 8, 2, C.boneLit);
      rect(ctx, 8, 5, 2, 6, C.dust);
      rect(ctx, 10, 6, 2, 4, C.ember);
      pixel(ctx, 12, 7, C.boneLit);
    } else if (action === 'CHARGE') {
      // Bold double lunge chevron
      rect(ctx, 3, 4, 2, 2, C.ember);
      rect(ctx, 5, 6, 2, 4, C.ember);
      rect(ctx, 3, 10, 2, 2, C.ember);
      rect(ctx, 8, 4, 2, 2, C.boneLit);
      rect(ctx, 10, 6, 2, 4, C.boneLit);
      rect(ctx, 8, 10, 2, 2, C.boneLit);
    } else {
      // Quiet step chevron
      rect(ctx, 4, 7, 5, 2, C.oliveLit);
      rect(ctx, 7, 4, 2, 8, C.oliveLit);
      rect(ctx, 9, 6, 2, 4, C.oliveLit);
    }
  });
}

/** Soft radial glow texture for player lantern, temple braziers, and ash beacons. */
export function glowTexture(hexColor: string): THREE.CanvasTexture {
  return canvasTexture(`glow:${hexColor}`, 64, (ctx) => {
    const [r, g, b] = hexToRgb(hexColor);
    const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.52)`);
    grad.addColorStop(0.4, `rgba(${r}, ${g}, ${b}, 0.20)`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }, false);
}

/** Crisp tile reticle texture for hover and interactable highlights. */
export function reticleTexture(hexColor: string, style: 'corners' | 'ring' | 'dot'): THREE.CanvasTexture {
  return canvasTexture(`reticle:${hexColor}:${style}`, 32, (ctx) => {
    ctx.clearRect(0, 0, 32, 32);
    if (style === 'corners') {
      // Four carved corner brackets
      rect(ctx, 1, 1, 7, 2, hexColor);
      rect(ctx, 1, 1, 2, 7, hexColor);
      rect(ctx, 24, 1, 7, 2, hexColor);
      rect(ctx, 29, 1, 2, 7, hexColor);
      rect(ctx, 1, 29, 7, 2, hexColor);
      rect(ctx, 1, 24, 2, 7, hexColor);
      rect(ctx, 24, 29, 7, 2, hexColor);
      rect(ctx, 29, 24, 2, 7, hexColor);
    } else if (style === 'ring') {
      ctx.strokeStyle = hexColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(3, 3, 26, 26);
    } else {
      rect(ctx, 13, 13, 6, 6, hexColor);
      pixel(ctx, 15, 15, C.boneLit);
    }
  });
}

/** Ornate stone border texture around the 20x20 cartographic slab. */
export function borderFrameTexture(): THREE.CanvasTexture {
  return canvasTexture('border:slab', 32, (ctx, random) => {
    rect(ctx, 0, 0, 32, 32, C.stoneDark);
    for (let i = 0; i < 64; i++) {
      pixel(ctx, Math.floor(random() * 32), Math.floor(random() * 32), random() < 0.5 ? C.void : C.stoneMid);
    }
    rect(ctx, 0, 0, 32, 2, C.stoneLit);
    rect(ctx, 0, 30, 32, 2, C.void);
    // Subtle carved chevron notch every 16px
    pixel(ctx, 8, 1, C.dust);
    pixel(ctx, 24, 1, C.dust);
  });
}

/** Carved bronze-bone corner plaque for the 4 corners of the map slab. */
export function cornerPlaqueTexture(): THREE.CanvasTexture {
  return canvasTexture('border:corner', 16, (ctx) => {
    rect(ctx, 0, 0, 16, 16, C.stoneDark);
    rect(ctx, 1, 1, 14, 14, C.stoneMid);
    rect(ctx, 2, 2, 12, 12, C.obsidian);
    rect(ctx, 4, 4, 8, 8, C.earthDark);
    rect(ctx, 5, 5, 6, 6, C.dust);
    rect(ctx, 6, 6, 4, 4, C.obsidian);
    rect(ctx, 7, 7, 2, 2, C.rustLit);
    pixel(ctx, 3, 3, C.bone);
    pixel(ctx, 12, 3, C.bone);
    pixel(ctx, 3, 12, C.bone);
    pixel(ctx, 12, 12, C.bone);
  });
}

/** Curved melee crescent slash arc texture. */
export function slashArcTexture(hexColor = '#ECE3C8'): THREE.CanvasTexture {
  return canvasTexture(`vfx:slash:${hexColor}`, 32, (ctx) => {
    ctx.clearRect(0, 0, 32, 32);
    const [r, g, b] = hexToRgb(hexColor);
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const dx = x - 10;
        const dy = y - 16;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dx > 0 && dist > 10.5 && dist < 16.5) {
          const angle = Math.abs(Math.atan2(dy, dx));
          if (angle < 1.15) {
            const core = 1 - Math.abs(dist - 13.5) / 3;
            const tip = 1 - angle / 1.15;
            const alpha = Math.min(1, core * tip * 1.45);
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
    }
    // Bright crisp core pixels
    ctx.fillStyle = 'rgba(255, 248, 232, 0.9)';
    ctx.fillRect(23, 13, 1, 6);
    ctx.fillRect(22, 10, 1, 3);
    ctx.fillRect(22, 19, 1, 3);
  });
}

/** Expanding concentric ring for heal, discovery, defend aura, and phase shockwaves. */
export function shockwaveRingTexture(hexColor: string, thickness = 3): THREE.CanvasTexture {
  return canvasTexture(`vfx:ring:${hexColor}:${thickness}`, 64, (ctx) => {
    ctx.clearRect(0, 0, 64, 64);
    const [r, g, b] = hexToRgb(hexColor);
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const dx = x - 31.5;
        const dy = y - 31.5;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const diff = Math.abs(dist - 27);
        if (diff <= thickness) {
          const a = Math.pow(1 - diff / thickness, 1.5);
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  }, false);
}

/** Soft layered fog cloud wisp drifting slowly over unexplored frontiers. */
export function fogWispTexture(): THREE.CanvasTexture {
  return canvasTexture('vfx:fogwisp', 64, (ctx, random) => {
    ctx.clearRect(0, 0, 64, 64);
    for (let i = 0; i < 6; i++) {
      const cx = 18 + random() * 28;
      const cy = 22 + random() * 20;
      const rad = 14 + random() * 14;
      const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, rad);
      grad.addColorStop(0, 'rgba(130, 146, 128, 0.14)');
      grad.addColorStop(0.55, 'rgba(72, 90, 76, 0.06)');
      grad.addColorStop(1, 'rgba(23, 28, 25, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
    }
  }, false);
}

/** Soft directional cast shadow strip for mountains and thick forest borders. */
export function cliffShadowTexture(dir: 'top' | 'left'): THREE.CanvasTexture {
  return canvasTexture(`vfx:shadow:${dir}`, 16, (ctx) => {
    const grad = dir === 'top'
      ? ctx.createLinearGradient(0, 0, 0, 16)
      : ctx.createLinearGradient(0, 0, 16, 0);
    grad.addColorStop(0, 'rgba(8, 11, 9, 0.56)');
    grad.addColorStop(0.55, 'rgba(8, 11, 9, 0.18)');
    grad.addColorStop(1, 'rgba(8, 11, 9, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 16);
  }, false);
}

/** Delicate shimmering water highlight for swamp pools. */
export function waterShimmerTexture(): THREE.CanvasTexture {
  return canvasTexture('vfx:shimmer', 32, (ctx) => {
    ctx.clearRect(0, 0, 32, 32);
    rect(ctx, 7, 11, 6, 1, 'rgba(216, 203, 166, 0.55)');
    rect(ctx, 18, 20, 7, 1, 'rgba(216, 203, 166, 0.45)');
    rect(ctx, 12, 24, 4, 1, 'rgba(137, 157, 112, 0.5)');
    pixel(ctx, 9, 11, 'rgba(236, 227, 200, 0.85)');
  });
}

/** Glowing ash-bolt projectile texture. */
export function boltTexture(): THREE.CanvasTexture {
  return canvasTexture('vfx:bolt', 16, (ctx) => {
    ctx.clearRect(0, 0, 16, 16);
    const grad = ctx.createRadialGradient(8, 8, 1, 8, 8, 7);
    grad.addColorStop(0, 'rgba(255, 245, 214, 1)');
    grad.addColorStop(0.35, 'rgba(216, 141, 86, 0.85)');
    grad.addColorStop(0.7, 'rgba(166, 92, 67, 0.35)');
    grad.addColorStop(1, 'rgba(166, 92, 67, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 16);
  }, false);
}

/** Subtle dashed diamond target marker for hover destination. */
export function destinationDiamondTexture(hexColor = '#ECE3C8'): THREE.CanvasTexture {
  return canvasTexture(`vfx:diamond:${hexColor}`, 32, (ctx) => {
    ctx.clearRect(0, 0, 32, 32);
    ctx.strokeStyle = hexColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(16, 4);
    ctx.lineTo(28, 16);
    ctx.lineTo(16, 28);
    ctx.lineTo(4, 16);
    ctx.closePath();
    ctx.stroke();
    rect(ctx, 15, 15, 2, 2, hexColor);
  });
}

/** Solid white pixel-bar texture for compact on-map enemy health bars. */
export function solidWhiteTexture(): THREE.CanvasTexture {
  return canvasTexture('vfx:white', 4, (ctx) => {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 4, 4);
  });
}

/** Tiny carved stone / moss / bone decal variations scattered deterministically on tiles. */
export function groundDecalTexture(variant: number): THREE.CanvasTexture {
  return canvasTexture(`vfx:decal:${variant % 4}`, 24, (ctx) => {
    ctx.clearRect(0, 0, 24, 24);
    switch (variant % 4) {
      case 0: // Fallen cracked flagstone
        rect(ctx, 6, 11, 5, 3, C.stoneMid);
        rect(ctx, 6, 11, 4, 2, C.stoneLit);
        rect(ctx, 13, 14, 4, 2, C.stoneDark);
        pixel(ctx, 7, 11, C.bone);
        break;
      case 1: // Mossy pebble cluster
        rect(ctx, 9, 10, 3, 2, C.stoneDark);
        rect(ctx, 10, 9, 2, 1, C.oliveLit);
        rect(ctx, 14, 13, 2, 2, C.stoneMid);
        pixel(ctx, 14, 13, C.dust);
        break;
      case 2: // Tiny fallen leaves / amber ash flecks
        pixel(ctx, 7, 9, C.rust);
        pixel(ctx, 8, 9, C.rustLit);
        pixel(ctx, 15, 14, C.dust);
        pixel(ctx, 12, 16, C.rustDark);
        pixel(ctx, 17, 8, C.oliveLit);
        break;
      case 3: // Tiny pale bone splinter
        rect(ctx, 8, 12, 5, 1, C.bone);
        pixel(ctx, 7, 11, C.boneLit);
        pixel(ctx, 7, 13, C.bone);
        pixel(ctx, 13, 11, C.dust);
        pixel(ctx, 13, 13, C.dust);
        break;
    }
  });
}

export function disposeProceduralTextures(): void {
  for (const texture of textureCache.values()) texture.dispose();
  textureCache.clear();
  disposeActorSprites();
}
