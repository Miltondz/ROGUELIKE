// ============================================================
// Crisp 64x64 duo-tone pixel-art actor silhouettes (2 idle
// frames each), inspired by He is Coming & Caves of Qud.
// Uses angular polygon/curve drawing + negative-space cutouts
// + hard alpha thresholding so edges stay razor-sharp with zero
// anti-aliased blur. Zero external image assets.
// ============================================================
import * as THREE from 'three';
import { EnemyType } from '../core/types';

export type ActorKind = 'player' | EnemyType;
export type ActorFrame = 0 | 1;

const ACTOR_SIZE = 64;
const actorTexCache = new Map<string, THREE.CanvasTexture>();
const actorUrlCache = new Map<string, string>();
const fxTexCache = new Map<string, THREE.CanvasTexture>();

const PAL = {
  void: '#0A0D0C',
  olive: '#8CA172',
  oliveDark: '#556947',
  bone: '#E0D5B6',
  boneLit: '#F3EBD1',
  boneShade: '#9E926C',
  rust: '#C4684B',
  rustDark: '#7C3926',
  rustLit: '#DC7D5C',
  ember: '#E69F5C',
  wraith: '#7E966C',
  wraithLit: '#A6BA8E',
} as const;

type Pt = [number, number];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function poly(ctx: CanvasRenderingContext2D, pts: Pt[], color: string): void {
  if (pts.length < 3) return;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function cutPoly(ctx: CanvasRenderingContext2D, pts: Pt[]): void {
  if (pts.length < 3) return;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function strokeSeg(ctx: CanvasRenderingContext2D, pts: Pt[], width: number, color: string): void {
  if (pts.length < 2) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
  ctx.restore();
}

function cutSeg(ctx: CanvasRenderingContext2D, pts: Pt[], width: number): void {
  if (pts.length < 2) return;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = width;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
  ctx.restore();
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/** Snap anti-aliased canvas pixels to hard crisp pixel-art edges and add a 1px void outline. */
function crispifyAndOutline(ctx: CanvasRenderingContext2D, size: number, outlineHex: string): void {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  const total = size * size;
  const solid = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    const a = d[i * 4 + 3];
    if (a >= 115) {
      d[i * 4 + 3] = 255;
      solid[i] = 1;
    } else {
      d[i * 4 + 3] = 0;
    }
  }
  const [or, og, ob] = hexToRgb(outlineHex);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      if (solid[idx]) continue;
      const n =
        (x > 0 && solid[idx - 1]) ||
        (x < size - 1 && solid[idx + 1]) ||
        (y > 0 && solid[idx - size]) ||
        (y < size - 1 && solid[idx + size]);
      if (n) {
        const p = idx * 4;
        d[p] = or;
        d[p + 1] = og;
        d[p + 2] = ob;
        d[p + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

function fillGroundShadow(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = 'rgba(6, 9, 8, 0.72)';
  for (let y = -ry; y <= ry; y++) {
    for (let x = -rx; x <= rx; x++) {
      if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1) {
        ctx.fillRect(Math.floor(cx + x), Math.floor(cy + y), 1, 1);
      }
    }
  }
  ctx.restore();
}

function drawWanderer(ctx: CanvasRenderingContext2D, frame: ActorFrame): void {
  const b = frame === 1 ? -1.5 : 0; // subtle breathing shift
  const capeTip = frame === 1 ? 5 : 8;
  const lanternSwing = frame === 1 ? 1.5 : 0;

  // Dramatic billowing hooded cloak sweeping left (heroic He is Coming silhouette)
  poly(ctx, [
    [29, 17 + b], [37, 20 + b], [39, 34], [38, 49], [33, 52],
    [30, 45], [27, 54], [21, 52], [18, 56], [13, 53],
    [capeTip, 47 - b], [14, 34], [19, 23 + b],
  ], PAL.olive);

  // Darker inner cloak shadow rim for two-tone sculpted mass
  poly(ctx, [
    [19, 25 + b], [14, 35], [capeTip, 47 - b], [13, 53], [18, 56],
    [21, 49], [23, 39], [26, 29 + b],
  ], PAL.oliveDark);

  // Sharp negative-space vertical cloak slashes / folds
  cutPoly(ctx, [[22, 34], [25, 34], [20, 50], [17, 49]]);
  cutPoly(ctx, [[30, 36], [32, 36], [33, 50], [31, 50]]);

  // Armored boots in athletic 3/4 forward stride
  poly(ctx, [[24, 49], [29, 49], [27, 58], [20, 59], [20, 56], [23, 55]], PAL.boneShade);
  poly(ctx, [[33, 49], [38, 49], [41, 57], [43, 58], [35, 59], [34, 56]], PAL.bone);
  cutSeg(ctx, [[29, 51], [33, 51]], 2);

  // Sculpted torso tunic & belted sash highlight
  poly(ctx, [[24, 24 + b], [38, 23 + b], [37, 38], [24, 39]], PAL.olive);
  poly(ctx, [[26, 24 + b], [33, 24 + b], [31, 36], [25, 36]], PAL.bone);
  dot(ctx, 24, 34 + b, 13, 2.5, PAL.void);
  dot(ctx, 29, 33 + b, 4, 4, PAL.boneLit);
  dot(ctx, 30, 34 + b, 2, 2, PAL.void);

  // Trailing bone scarf flying diagonally behind shoulder
  poly(ctx, [
    [24, 19 + b], [39, 19 + b], [38, 24 + b], [23, 24 + b],
  ], PAL.bone);
  poly(ctx, [
    [24, 21 + b], [12, 28 + frame], [8, 34 + frame], [14, 32 + frame], [21, 25 + b],
  ], PAL.boneLit);

  // Pointed traveler hood / cowl facing right
  poly(ctx, [
    [20, 14 + b], [25, 6 + b], [33, 5 + b], [40, 11 + b], [41, 18 + b],
    [35, 22 + b], [23, 21 + b],
  ], PAL.bone);
  poly(ctx, [
    [25, 6 + b], [33, 5 + b], [39, 10 + b], [33, 10 + b], [26, 11 + b],
  ], PAL.boneLit);
  // Deep negative-space cowl face shadow
  cutPoly(ctx, [
    [30, 12 + b], [39, 12 + b], [38, 19 + b], [29, 19 + b],
  ]);
  // Crisp glowing eyes inside cowl
  dot(ctx, 33, 15 + b, 2, 2, PAL.boneLit);
  dot(ctx, 37, 15 + b, 2, 2, PAL.boneLit);

  // Buckled left travel shield/satchel strapped on hip
  poly(ctx, [[17, 29 + b], [24, 27 + b], [24, 40 + b], [16, 40 + b], [15, 34 + b]], PAL.oliveDark);
  strokeSeg(ctx, [[17, 29 + b], [23, 28 + b], [23, 39 + b], [16, 39 + b]], 1.4, PAL.bone);

  // Tall angled iron-shod lantern staff held forward
  strokeSeg(ctx, [[43, 58], [48 + lanternSwing * 0.4, 10 + b]], 2.6, PAL.boneShade);
  strokeSeg(ctx, [[43, 58], [47.5 + lanternSwing * 0.4, 11 + b]], 1.1, PAL.boneLit);
  // Hand gripping shaft
  dot(ctx, 41, 30 + b, 5, 4, PAL.bone);

  // Crook arm & hanging diamond brass lantern
  const lx = 53 + lanternSwing;
  const ly = 16 + b;
  strokeSeg(ctx, [[48 + lanternSwing * 0.4, 11 + b], [lx, 11 + b], [lx, ly - 3]], 1.6, PAL.bone);
  poly(ctx, [[lx, ly - 4], [lx + 5, ly + 2], [lx, ly + 9], [lx - 5, ly + 2]], PAL.rustLit);
  poly(ctx, [[lx, ly - 2], [lx + 3, ly + 2], [lx, ly + 6], [lx - 3, ly + 2]], PAL.ember);
  dot(ctx, lx - 1, ly + 1, 2, 2, PAL.boneLit);
}

function drawBoneStalker(ctx: CanvasRenderingContext2D, frame: ActorFrame): void {
  const lunge = frame === 1 ? -1.5 : 0;
  const jawOpen = frame === 1 ? 3 : 0;

  // Whipping barbed bone tail curling sharply up
  strokeSeg(ctx, [
    [13, 32], [6, 26 - frame * 2], [5, 16 - frame * 2], [11, 12 - frame * 2],
  ], 2.5, PAL.boneShade);
  poly(ctx, [[10, 10 - frame * 2], [16, 13 - frame * 2], [10, 16 - frame * 2]], PAL.boneLit);

  // Powerful hind skeletal leg coiled to leap
  poly(ctx, [[12, 29], [21, 28], [18, 41], [11, 46], [10, 56], [15, 57], [15, 47], [22, 41]], PAL.boneShade);
  poly(ctx, [[9, 55], [16, 55], [19, 58], [9, 58]], PAL.rust);

  // Deeply arched predatory spine & thoracic ribcage
  poly(ctx, [
    [13, 28], [22, 20 + lunge], [35, 19 + lunge], [41, 26 + lunge],
    [39, 37], [27, 36], [19, 35],
  ], PAL.bone);
  poly(ctx, [
    [18, 22 + lunge], [34, 19 + lunge], [39, 24 + lunge], [22, 25 + lunge],
  ], PAL.boneLit);

  // Razor dorsal spine fins along back
  poly(ctx, [[18, 21 + lunge], [20, 13 + lunge], [23, 20 + lunge]], PAL.boneLit);
  poly(ctx, [[25, 19 + lunge], [28, 10 + lunge], [31, 19 + lunge]], PAL.boneLit);
  poly(ctx, [[32, 19 + lunge], [36, 12 + lunge], [38, 21 + lunge]], PAL.boneLit);

  // Dramatic negative-space hollow rib cutouts
  cutPoly(ctx, [[22, 26 + lunge], [24, 26 + lunge], [22, 34], [20, 34]]);
  cutPoly(ctx, [[26, 26 + lunge], [28.5, 26 + lunge], [26.5, 34], [24, 34]]);
  cutPoly(ctx, [[31, 26 + lunge], [33.5, 26 + lunge], [32, 35], [29.5, 35]]);
  cutPoly(ctx, [[35.5, 27 + lunge], [37.5, 27 + lunge], [36.5, 35], [34.5, 35]]);

  // Front planted leg + raised slashing foreclaw
  poly(ctx, [[34, 34], [39, 35], [37, 56], [42, 57], [41, 52], [41, 36]], PAL.bone);
  poly(ctx, [[35, 55], [43, 55], [45, 58], [35, 58]], PAL.rust);
  // Secondary raised claw lunging forward
  strokeSeg(ctx, [
    [39, 32], [46, 37 - frame * 3], [52, 43 - frame * 5],
  ], 3, PAL.boneShade);
  poly(ctx, [[51, 41 - frame * 5], [58, 43 - frame * 5], [54, 47 - frame * 5]], PAL.rustLit);

  // Elongated wolf-skull snapping forward with huge negative-space jaw gap
  poly(ctx, [
    [38, 21 + lunge], [45, 13 + lunge], [55, 16 + lunge], [61, 23 + lunge],
    [59, 26 + lunge], [44, 27 + lunge],
  ], PAL.boneLit);
  // Upper jagged fangs
  poly(ctx, [[51, 26 + lunge], [52.5, 30 + lunge], [54, 26 + lunge]], PAL.boneLit);
  poly(ctx, [[56, 25 + lunge], [57.5, 29 + lunge], [59, 25 + lunge]], PAL.boneLit);
  // Hinged lower jaw
  poly(ctx, [
    [43, 28 + lunge], [58, 29 + jawOpen + lunge], [56, 33 + jawOpen + lunge],
    [42, 32 + lunge],
  ], PAL.boneShade);
  // Lower fangs
  poly(ctx, [[49, 29 + jawOpen * 0.6], [51, 25 + jawOpen * 0.6], [52.5, 29 + jawOpen * 0.6]], PAL.boneLit);
  // Swept-back sharp ear horn
  poly(ctx, [[42, 16 + lunge], [37, 8 + lunge], [46, 13 + lunge]], PAL.bone);
  // Fierce eye socket cutout + blazing rust iris
  cutPoly(ctx, [[46, 17 + lunge], [52, 18 + lunge], [50, 22 + lunge], [45, 21 + lunge]]);
  dot(ctx, 48, 18 + lunge, 3, 2.5, PAL.rustLit);
  dot(ctx, 49, 18.5 + lunge, 1.5, 1.5, PAL.ember);
}

function drawWraith(ctx: CanvasRenderingContext2D, frame: ActorFrame): void {
  const floatY = frame === 1 ? -2 : 0;
  const sway = frame === 1 ? 2.5 : -2.5;

  // Swirling spectral shroud expanding into sharp jagged tendrils
  poly(ctx, [
    [32, 6 + floatY], [44, 15 + floatY], [49, 31 + floatY],
    [46 + sway, 46], [51 + sway, 54], [43 + sway, 49],
    [41, 59], [36, 48], [32 - sway * 0.4, 61], [27, 47],
    [22 + sway * 0.5, 57], [19, 46], [12 + sway, 54], [17, 36 + floatY],
    [15, 21 + floatY], [22, 12 + floatY],
  ], PAL.wraith);

  // Two-tone inner billowing fold
  poly(ctx, [
    [32, 9 + floatY], [22, 18 + floatY], [18, 36 + floatY],
    [25, 42 + floatY], [28, 28 + floatY], [35, 18 + floatY],
  ], PAL.wraithLit);

  // Negative-space vertical shroud tears
  cutPoly(ctx, [[23, 39 + floatY], [26, 39 + floatY], [24, 52], [22, 50]]);
  cutPoly(ctx, [[37, 38 + floatY], [40, 38 + floatY], [41, 52], [38, 50]]);
  cutPoly(ctx, [[30, 42 + floatY], [33, 42 + floatY], [32, 56], [30, 54]]);

  // Glowing hollow soul furnace inside chest cavity
  cutPoly(ctx, [[26, 26 + floatY], [38, 26 + floatY], [34, 38 + floatY], [30, 38 + floatY]]);
  poly(ctx, [[32, 27 + floatY], [36, 32 + floatY], [32, 37 + floatY], [28, 32 + floatY]], PAL.rust);
  poly(ctx, [[32, 29 + floatY], [34.5, 32 + floatY], [32, 35 + floatY], [29.5, 32 + floatY]], PAL.ember);
  dot(ctx, 31.5, 31 + floatY, 1.5, 1.5, PAL.boneLit);

  // Elongated outstretched spectral claws sweeping wide
  poly(ctx, [
    [19, 22 + floatY], [9, 19 + floatY - frame * 2], [4, 24 + floatY - frame * 2],
    [10, 24 + floatY - frame * 2], [5, 29 + floatY - frame * 2], [11, 27 + floatY],
    [18, 29 + floatY],
  ], PAL.bone);
  poly(ctx, [
    [45, 22 + floatY], [55, 17 + floatY - frame * 2], [60, 22 + floatY - frame * 2],
    [54, 23 + floatY - frame * 2], [59, 28 + floatY - frame * 2], [52, 26 + floatY],
    [46, 29 + floatY],
  ], PAL.bone);

  // Tall haunting pale cracked bone mask
  poly(ctx, [
    [32, 7 + floatY], [40, 12 + floatY], [39, 22 + floatY],
    [32, 27 + floatY], [25, 22 + floatY], [24, 12 + floatY],
  ], PAL.boneLit);
  // Subtle curved horn crown on mask
  poly(ctx, [[26, 11 + floatY], [22, 4 + floatY], [29, 9 + floatY]], PAL.bone);
  poly(ctx, [[38, 11 + floatY], [42, 4 + floatY], [35, 9 + floatY]], PAL.bone);
  // Long weeping negative-space eye sockets
  cutPoly(ctx, [[27, 14 + floatY], [30.5, 15 + floatY], [30, 21 + floatY], [27.5, 20 + floatY]]);
  cutPoly(ctx, [[37, 14 + floatY], [33.5, 15 + floatY], [34, 21 + floatY], [36.5, 20 + floatY]]);
  dot(ctx, 28.5, 16 + floatY, 1.5, 2, PAL.ember);
  dot(ctx, 34.5, 16 + floatY, 1.5, 2, PAL.ember);
}

function drawCultist(ctx: CanvasRenderingContext2D, frame: ActorFrame): void {
  const pulse = frame === 1 ? -2 : 0;

  // Tall sweeping inquisitor crimson-rust silhouette
  poly(ctx, [
    [29, 3 + frame * 0.5], [38, 16], [42, 28], [46, 55],
    [37, 58], [32, 55], [27, 59], [16, 55], [20, 30], [21, 18],
  ], PAL.rust);

  // Darker trailing hem shadow
  poly(ctx, [
    [21, 18], [20, 30], [16, 55], [22, 57], [26, 36], [26, 20],
  ], PAL.rustDark);

  // Sharp negative-space ritual fold cuts
  cutPoly(ctx, [[22, 40], [24, 40], [21, 55], [19, 55]]);
  cutPoly(ctx, [[37, 39], [39, 39], [42, 55], [40, 55]]);

  // Ceremonial bone stole down center with hollow sun sigil
  poly(ctx, [[27, 23], [35, 23], [37, 56], [25, 56]], PAL.bone);
  cutPoly(ctx, [[29, 28], [33, 28], [31, 35]]);
  cutPoly(ctx, [[31, 38], [34, 43], [31, 48], [28, 43]]);
  dot(ctx, 30, 42, 2, 2, PAL.rustLit);

  // Sculpted sharp peaked hood with deep shadow opening
  poly(ctx, [
    [29, 3], [39, 17], [38, 25], [21, 25], [20, 17],
  ], PAL.rustLit);
  cutPoly(ctx, [[24, 15], [35, 15], [34, 24], [25, 24]]);
  dot(ctx, 26.5, 18, 2.5, 2.5, PAL.boneLit);
  dot(ctx, 31.5, 18, 2.5, 2.5, PAL.boneLit);

  // Raised chanting left arm
  poly(ctx, [[21, 26], [11, 21 + pulse], [8, 25 + pulse], [14, 30 + pulse], [22, 33]], PAL.rust);
  poly(ctx, [[8, 23 + pulse], [6, 17 + pulse], [11, 19 + pulse], [13, 24 + pulse]], PAL.boneLit);

  // Tall crooked ritual staff held on right
  strokeSeg(ctx, [[47, 58], [50, 17]], 2.6, PAL.boneShade);
  strokeSeg(ctx, [[50, 17], [55, 11], [51, 5], [45, 9], [48, 16]], 2.2, PAL.bone);
  // Hand gripping staff
  dot(ctx, 43, 30, 5, 4, PAL.bone);

  // Floating geometric blazing ash-diamond above staff ring
  const fy = 10 + pulse;
  poly(ctx, [[50, fy - 7], [55, fy], [50, fy + 6], [45, fy]], PAL.rustLit);
  poly(ctx, [[50, fy - 4], [53, fy], [50, fy + 4], [47, fy]], PAL.ember);
  dot(ctx, 49, fy - 1, 2, 2, PAL.boneLit);
}

function drawWarden(ctx: CanvasRenderingContext2D, frame: ActorFrame): void {
  const b = frame === 1 ? -1.5 : 0;
  const sw = frame === 1 ? -2 : 0;

  // Flowing tattered boss war-cape billowing diagonally behind right leg
  poly(ctx, [
    [22, 19 + b], [42, 19 + b], [48, 36], [53, 55], [44, 52],
    [39, 57], [25, 55], [16, 57], [18, 39],
  ], PAL.rustDark);

  // Heavy wide-planted armored greaves
  poly(ctx, [[19, 43], [27, 43], [24, 59], [16, 60], [16, 55]], PAL.rust);
  poly(ctx, [[34, 43], [42, 43], [46, 60], [37, 60], [36, 55]], PAL.rust);
  cutSeg(ctx, [[27, 46], [35, 46]], 2.5);
  // Greave bone knee ridges
  poly(ctx, [[21, 46], [25, 46], [23, 51]], PAL.boneLit);
  poly(ctx, [[36, 46], [40, 46], [38, 51]], PAL.boneLit);

  // Towering spiked boss pauldrons
  poly(ctx, [[10, 17 + b], [22, 16 + b], [22, 28 + b], [8, 25 + b]], PAL.rustLit);
  poly(ctx, [[9, 17 + b], [5, 11 + b], [15, 16 + b]], PAL.boneLit);
  poly(ctx, [[40, 16 + b], [52, 17 + b], [54, 25 + b], [40, 28 + b]], PAL.rustLit);
  poly(ctx, [[47, 16 + b], [57, 11 + b], [53, 17 + b]], PAL.boneLit);

  // Broad gothic cuirass & blazing hollow furnace chest core
  poly(ctx, [
    [19, 17 + b], [43, 17 + b], [39, 41], [31, 46], [23, 41],
  ], PAL.rust);
  poly(ctx, [
    [22, 18 + b], [40, 18 + b], [36, 37], [26, 37],
  ], PAL.rustLit);
  // Carved chest rib plates & glowing furnace core
  cutPoly(ctx, [[25, 22 + b], [37, 22 + b], [35, 34 + b], [27, 34 + b]]);
  poly(ctx, [[31, 22 + b], [35, 28 + b], [31, 34 + b], [27, 28 + b]], PAL.ember);
  dot(ctx, 29.5, 26 + b, 3, 4 + (frame === 1 ? 1 : 0), PAL.boneLit);
  // Armored horizontal cross-ribs across furnace
  dot(ctx, 24, 25 + b, 14, 1.5, PAL.rust);
  dot(ctx, 25, 30 + b, 12, 1.5, PAL.rust);

  // Pointed gothic greathelm with sweeping monumental bone horns
  poly(ctx, [
    [25, 8 + b], [31, 4 + b], [37, 8 + b], [38, 17 + b], [31, 20 + b], [24, 17 + b],
  ], PAL.rustLit);
  // Monumental curved stag/bull horns
  poly(ctx, [[25, 11 + b], [17, 7 + b], [12, 2 + b], [18, 2 + b], [26, 8 + b]], PAL.boneLit);
  poly(ctx, [[37, 11 + b], [45, 7 + b], [50, 2 + b], [44, 2 + b], [36, 8 + b]], PAL.boneLit);
  // Dark T-visor slit with blazing ivory eyes
  cutPoly(ctx, [[26, 12 + b], [36, 12 + b], [36, 14.5 + b], [32, 14.5 + b], [32, 18 + b], [30, 18 + b], [30, 14.5 + b], [26, 14.5 + b]]);
  dot(ctx, 27, 12.5 + b, 2.5, 1.5, PAL.boneLit);
  dot(ctx, 32.5, 12.5 + b, 2.5, 1.5, PAL.boneLit);

  // Left massive kite shield bearing carved hollow-sun emblem (matching reference duel vibe)
  poly(ctx, [
    [4, 24 + b], [19, 24 + b], [19, 39 + b], [11.5, 51 + b], [4, 39 + b],
  ], PAL.rustLit);
  poly(ctx, [
    [6, 26 + b], [17, 26 + b], [17, 38 + b], [11.5, 48 + b], [6, 38 + b],
  ], PAL.rustDark);
  poly(ctx, [[11.5, 29 + b], [15, 34 + b], [11.5, 39 + b], [8, 34 + b]], PAL.boneLit);
  cutPoly(ctx, [[11.5, 32 + b], [13, 34 + b], [11.5, 36 + b], [10, 34 + b]]);

  // Colossal runed greatsword held diagonally outward ready to cleave
  strokeSeg(ctx, [[47, 45 + sw * 0.4], [51, 38 + sw * 0.4]], 3.2, PAL.boneShade); // grip
  poly(ctx, [
    [44, 35 + sw * 0.4], [56, 40 + sw * 0.4], [54, 43 + sw * 0.4], [42, 38 + sw * 0.4],
  ], PAL.boneLit); // flared crossguard
  // Sweeping broad tapered blade angled powerfully upward-right
  poly(ctx, [
    [48, 36 + sw * 0.4], [56, 10 + sw], [61, 4 + sw], [61, 13 + sw], [53, 38 + sw * 0.4],
  ], PAL.bone);
  poly(ctx, [
    [51, 35 + sw * 0.4], [58, 10 + sw], [61, 4 + sw], [56, 12 + sw],
  ], PAL.boneLit);
  cutSeg(ctx, [[52, 31 + sw * 0.4], [57, 15 + sw]], 1.4);
  dot(ctx, 44, 46 + sw * 0.4, 4, 4, PAL.ember); // blazing pommel
}

function drawActorCanvas(kind: ActorKind, frame: ActorFrame): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = ACTOR_SIZE;
  canvas.height = ACTOR_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable');
  ctx.clearRect(0, 0, ACTOR_SIZE, ACTOR_SIZE);
  ctx.imageSmoothingEnabled = true;

  switch (kind) {
    case 'player':
      drawWanderer(ctx, frame);
      crispifyAndOutline(ctx, ACTOR_SIZE, PAL.void);
      fillGroundShadow(ctx, 32, 58, 16, 4);
      break;
    case EnemyType.BoneStalker:
      drawBoneStalker(ctx, frame);
      crispifyAndOutline(ctx, ACTOR_SIZE, PAL.void);
      fillGroundShadow(ctx, 31, 58, 19, 4);
      break;
    case EnemyType.Wraith:
      drawWraith(ctx, frame);
      crispifyAndOutline(ctx, ACTOR_SIZE, PAL.void);
      break;
    case EnemyType.Cultist:
      drawCultist(ctx, frame);
      crispifyAndOutline(ctx, ACTOR_SIZE, PAL.void);
      fillGroundShadow(ctx, 32, 58, 16, 4);
      break;
    case EnemyType.Warden:
      drawWarden(ctx, frame);
      crispifyAndOutline(ctx, ACTOR_SIZE, PAL.void);
      fillGroundShadow(ctx, 31, 59, 22, 4);
      break;
  }
  return canvas;
}

export function isActorKind(kind: string): kind is ActorKind {
  return (
    kind === 'player' ||
    kind === EnemyType.BoneStalker ||
    kind === EnemyType.Wraith ||
    kind === EnemyType.Cultist ||
    kind === EnemyType.Warden
  );
}

/** High-contrast 64x64 duo-tone sprite texture with 2 idle animation frames. */
export function actorTexture(kind: ActorKind, frame: ActorFrame = 0): THREE.CanvasTexture {
  const key = `actor64:${kind}:${frame}`;
  const cached = actorTexCache.get(key);
  if (cached) return cached;

  const canvas = drawActorCanvas(kind, frame);
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  actorTexCache.set(key, texture);
  return texture;
}

/** Cached PNG data URL reusing the exact crisp 64x64 actor silhouette for the UI Survey card. */
export function actorPortraitDataUrl(kind: ActorKind, frame: ActorFrame = 0): string {
  const key = `${kind}:${frame}`;
  const cached = actorUrlCache.get(key);
  if (cached) return cached;
  const url = drawActorCanvas(kind, frame).toDataURL('image/png');
  actorUrlCache.set(key, url);
  return url;
}

/** Sharp 1px tactical tile border frame inspired by He is Coming overworld badges. */
export function tileFrameTexture(hexColor: string): THREE.CanvasTexture {
  const key = `frame:${hexColor}`;
  const cached = fxTexCache.get(key);
  if (cached) return cached;
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable');
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = hexColor;
  // Crisp square outline with slight chamfered corners
  ctx.fillRect(2, 0, 28, 1);
  ctx.fillRect(2, 31, 28, 1);
  ctx.fillRect(0, 2, 1, 28);
  ctx.fillRect(31, 2, 1, 28);
  // Subtle corner reinforcement
  ctx.fillRect(1, 1, 2, 1);
  ctx.fillRect(1, 1, 1, 2);
  ctx.fillRect(29, 1, 2, 1);
  ctx.fillRect(30, 1, 1, 2);
  ctx.fillRect(1, 30, 2, 1);
  ctx.fillRect(1, 29, 1, 2);
  ctx.fillRect(29, 30, 2, 1);
  ctx.fillRect(30, 29, 1, 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  fxTexCache.set(key, tex);
  return tex;
}

/** Broken vortex energy ring drawn beneath enemies & boss (honoring the red duel ring reference). */
export function presenceRingTexture(hexColor: string): THREE.CanvasTexture {
  const key = `vortex:${hexColor}`;
  const cached = fxTexCache.get(key);
  if (cached) return cached;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable');
  ctx.clearRect(0, 0, size, size);
  const [r, g, b] = hexToRgb(hexColor);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - 31.5;
      const dy = y - 31.5;
      const dist = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      // Outer broken sweeping double arc
      const arc1 = Math.sin(angle * 2 + 0.5) > -0.25 && dist > 23.5 && dist < 27.5;
      const arc2 = Math.sin(angle * 2 - 1.4) > 0.15 && dist > 18 && dist < 21;
      if (arc1) {
        const taper = Math.max(0, Math.sin(angle * 2 + 0.5) + 0.25) / 1.25;
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(0.4 + taper * 0.55).toFixed(2)})`;
        ctx.fillRect(x, y, 1, 1);
      } else if (arc2) {
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.45)`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  fxTexCache.set(key, tex);
  return tex;
}

export function disposeActorSprites(): void {
  for (const t of actorTexCache.values()) t.dispose();
  for (const t of fxTexCache.values()) t.dispose();
  actorTexCache.clear();
  fxTexCache.clear();
  actorUrlCache.clear();
}
