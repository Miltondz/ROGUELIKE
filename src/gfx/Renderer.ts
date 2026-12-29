// ============================================================
// Three.js presentation layer. It observes GameState and never
// mutates game rules or turn order.
// ============================================================
import * as THREE from 'three';
import { PALETTE } from '../core/constants';
import { EV } from '../core/events';
import {
  ArtifactId,
  ClueType,
  EnemyType,
  FogState,
  GameState,
  POIType,
  Terrain,
  Vec2,
} from '../core/types';
import { Game } from '../game/Game';
import { findPath, manhattan, tileAt } from '../game/grid';
import {
  boltTexture,
  borderFrameTexture,
  cliffShadowTexture,
  cornerPlaqueTexture,
  destinationDiamondTexture,
  disposeProceduralTextures,
  fogWispTexture,
  glowTexture,
  groundDecalTexture,
  IntentAction,
  intentTexture,
  reticleTexture,
  shockwaveRingTexture,
  slashArcTexture,
  solidWhiteTexture,
  SpriteKind,
  spriteTexture,
  tileTexture,
  waterShimmerTexture,
} from './Textures';

import {
  ActorFrame,
  actorTexture,
  presenceRingTexture,
  tileFrameTexture,
} from './ActorSprites';

const INTERNAL_W = 960;
const INTERNAL_H = 540;
const MAP_VIEW_H = 21.8;
const ASH_COUNT = 64;
const FOG_WISP_COUNT = 12;

interface FloatPayload {
  x: number;
  y: number;
  amount: number;
  target?: 'player' | 'enemy';
}

interface BurstParticle {
  x: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface SlashVfx {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface RingVfx {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
}

interface BoltVfx {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  life: number;
  maxLife: number;
}

const _projVec = new THREE.Vector3();
const _rayPoint = new THREE.Vector3();
const _ndcVec = new THREE.Vector2();

export class GameRenderer {
  private game: Game;
  private canvas: HTMLCanvasElement;
  private onSelectTile: (x: number, y: number) => void;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.OrthographicCamera;

  private frameGroup = new THREE.Group();
  private terrainGroup = new THREE.Group();
  private depthGroup = new THREE.Group();
  private overlayGroup = new THREE.Group();
  private objectGroup = new THREE.Group();
  private characterGroup = new THREE.Group();
  private fogWispGroup = new THREE.Group();
  private vfxGroup = new THREE.Group();
  private effectGroup = new THREE.Group();

  private tileGeometry = new THREE.PlaneGeometry(1, 1);
  private spriteGeometry = new THREE.PlaneGeometry(1, 1);
  private unitMaterials: THREE.Material[] = [];
  private glowMaterials = new Map<string, THREE.MeshBasicMaterial>();
  private tileMaterials = new Map<string, THREE.MeshBasicMaterial>();
  private spriteMaterials = new Map<string, THREE.MeshBasicMaterial>();

  private tileMeshes: THREE.Mesh[] = [];
  private fogWisps: { mesh: THREE.Mesh; speed: number; baseZ: number; phase: number }[] = [];
  private shimmerMeshes: { mesh: THREE.Mesh; phase: number }[] = [];
  private ambientSprites: { mesh: THREE.Mesh; baseY: number; phase: number; kind: string }[] = [];
  private poiGlows: { mesh: THREE.Mesh; baseScale: number; phase: number }[] = [];

  private playerMesh: THREE.Mesh | null = null;
  private playerFacing = 1;
  private playerFrame: ActorFrame = 0;
  private playerLantern: THREE.Mesh;
  private playerDefendRing: THREE.Mesh;
  private playerLunge = { x: 0, z: 0 };
  private enemyMeshes = new Map<string, THREE.Mesh>();
  private enemyFlash = new Map<string, number>();
  private enemyGlows = new Map<string, THREE.Mesh>();
  private enemyRings = new Map<string, THREE.Mesh>();
  private enemyHpBars = new Map<string, { bg: THREE.Mesh; fill: THREE.Mesh; fillMat: THREE.MeshBasicMaterial }>();
  private enemyLunges = new Map<string, { x: number; z: number }>();
  private frameMaterials = new Map<string, THREE.MeshBasicMaterial>();
  private ringMaterials = new Map<string, THREE.MeshBasicMaterial>();

  private hoverReticle: THREE.Mesh;
  private selectReticle: THREE.Mesh;
  private destDiamond: THREE.Mesh;
  private pathGroup = new THREE.Group();
  private pathPool: THREE.Mesh[] = [];
  private atmosphereWash: THREE.Mesh;
  private atmosphereMat: THREE.MeshBasicMaterial;
  private hpBarBgMat: THREE.MeshBasicMaterial;
  private shadowTopMat: THREE.MeshBasicMaterial;
  private shadowLeftMat: THREE.MeshBasicMaterial;
  private shimmerMat: THREE.MeshBasicMaterial;
  private decalMats: THREE.MeshBasicMaterial[] = [];
  private nonVisibleMat: THREE.MeshBasicMaterial;

  private ashPoints: THREE.Points;
  private ashGeo: THREE.BufferGeometry;
  private ashMat: THREE.PointsMaterial;
  private ashSpeeds: Float32Array;
  private ashSeeds: Float32Array;

  private burstPoints: THREE.Points;
  private burstGeo: THREE.BufferGeometry;
  private burstMat: THREE.PointsMaterial;
  private bursts: BurstParticle[] = [];
  private readonly maxBursts = 72;

  private slashes: SlashVfx[] = [];
  private rings: RingVfx[] = [];
  private bolts: BoltVfx[] = [];

  private stateRef: GameState | null = null;
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private hoverTile: Vec2 | null = null;
  private prevPlayerPos: Vec2 = { x: 0, y: 0 };
  private shakeIntensity = 0;
  private hitFlashPlayer = 0;
  private reducedMotion = false;
  private frame = 0;
  private lastTime = 0;
  private elapsed = 0;
  private destroyed = false;
  private disposers: (() => void)[] = [];

  constructor(canvas: HTMLCanvasElement, game: Game, onSelectTile: (x: number, y: number) => void) {
    this.canvas = canvas;
    this.game = game;
    this.onSelectTile = onSelectTile;
    this.reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(INTERNAL_W, INTERNAL_H, false);
    this.renderer.setClearColor(new THREE.Color('#0A0D0C'), 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene.background = new THREE.Color('#0A0D0C');

    this.tileGeometry.rotateX(-Math.PI / 2);
    this.spriteGeometry.rotateX(-Math.PI / 2);

    this.scene.add(
      this.frameGroup,
      this.terrainGroup,
      this.depthGroup,
      this.overlayGroup,
      this.objectGroup,
      this.characterGroup,
      this.fogWispGroup,
      this.vfxGroup,
      this.effectGroup,
    );

    // Shared environmental materials
    this.hpBarBgMat = new THREE.MeshBasicMaterial({
      map: solidWhiteTexture(),
      color: new THREE.Color('#0B0F0D'),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.shadowTopMat = new THREE.MeshBasicMaterial({
      map: cliffShadowTexture('top'),
      transparent: true,
      depthWrite: false,
    });
    this.shadowLeftMat = new THREE.MeshBasicMaterial({
      map: cliffShadowTexture('left'),
      transparent: true,
      depthWrite: false,
    });
    this.shimmerMat = new THREE.MeshBasicMaterial({
      map: waterShimmerTexture(),
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.nonVisibleMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#0A0E0C'),
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    for (let v = 0; v < 4; v++) {
      const dm = new THREE.MeshBasicMaterial({
        map: groundDecalTexture(v),
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      this.decalMats.push(dm);
      this.unitMaterials.push(dm);
    }
    this.unitMaterials.push(this.hpBarBgMat, this.shadowTopMat, this.shadowLeftMat, this.shimmerMat, this.nonVisibleMat);

    // Player warm lantern aura halo
    const lanternMat = new THREE.MeshBasicMaterial({
      map: glowTexture('#D88D56'),
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.unitMaterials.push(lanternMat);
    this.playerLantern = new THREE.Mesh(this.spriteGeometry, lanternMat);
    this.playerLantern.scale.set(4.4, 1, 4.4);
    this.playerLantern.position.set(0, 0.03, 0);
    this.playerLantern.renderOrder = 2;
    this.overlayGroup.add(this.playerLantern);

    // Player defending shield ring aura
    const defendMat = new THREE.MeshBasicMaterial({
      map: shockwaveRingTexture('#899D70', 3.5),
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.unitMaterials.push(defendMat);
    this.playerDefendRing = new THREE.Mesh(this.spriteGeometry, defendMat);
    this.playerDefendRing.scale.set(1.68, 1, 1.68);
    this.playerDefendRing.visible = false;
    this.playerDefendRing.renderOrder = 3;
    this.overlayGroup.add(this.playerDefendRing);

    // Hover, selection & path destination reticles
    const hoverMat = new THREE.MeshBasicMaterial({
      map: reticleTexture('#ECE3C8', 'corners'),
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const selectMat = new THREE.MeshBasicMaterial({
      map: reticleTexture('#A65C43', 'ring'),
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const destMat = new THREE.MeshBasicMaterial({
      map: destinationDiamondTexture('#ECE3C8'),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.unitMaterials.push(hoverMat, selectMat, destMat);
    this.hoverReticle = new THREE.Mesh(this.spriteGeometry, hoverMat);
    this.hoverReticle.scale.set(1.02, 1, 1.02);
    this.hoverReticle.visible = false;
    this.hoverReticle.renderOrder = 4;
    this.selectReticle = new THREE.Mesh(this.spriteGeometry, selectMat);
    this.selectReticle.scale.set(1.0, 1, 1.0);
    this.selectReticle.visible = false;
    this.selectReticle.renderOrder = 3;
    this.destDiamond = new THREE.Mesh(this.spriteGeometry, destMat);
    this.destDiamond.scale.set(0.76, 1, 0.76);
    this.destDiamond.visible = false;
    this.destDiamond.renderOrder = 4;
    this.overlayGroup.add(this.selectReticle, this.hoverReticle, this.destDiamond, this.pathGroup);

    // Drifting translucent fog wisps layered softly across the map
    const wispTex = fogWispTexture();
    const wispMat = new THREE.MeshBasicMaterial({
      map: wispTex,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    this.unitMaterials.push(wispMat);
    for (let i = 0; i < FOG_WISP_COUNT; i++) {
      const m = new THREE.Mesh(this.spriteGeometry, wispMat);
      const sx = 4.2 + Math.random() * 3.8;
      const sz = 2.6 + Math.random() * 2.2;
      m.scale.set(sx, 1, sz);
      const bz = Math.random() * 20;
      m.position.set(Math.random() * 22 - 1, 0.28, bz);
      m.renderOrder = 5;
      this.fogWispGroup.add(m);
      this.fogWisps.push({
        mesh: m,
        speed: 0.14 + Math.random() * 0.2,
        baseZ: bz,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // Dynamic Awakening atmosphere color wash
    this.atmosphereMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#34483A'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.unitMaterials.push(this.atmosphereMat);
    this.atmosphereWash = new THREE.Mesh(this.spriteGeometry, this.atmosphereMat);
    this.atmosphereWash.scale.set(22, 1, 22);
    this.atmosphereWash.position.set(9.5, 0.36, 9.5);
    this.atmosphereWash.renderOrder = 6;
    this.effectGroup.add(this.atmosphereWash);

    // Ambient drifting ash particles
    const ashPositions = new Float32Array(ASH_COUNT * 3);
    this.ashSpeeds = new Float32Array(ASH_COUNT);
    this.ashSeeds = new Float32Array(ASH_COUNT);
    for (let i = 0; i < ASH_COUNT; i++) {
      ashPositions[i * 3] = Math.random() * 26 - 3;
      ashPositions[i * 3 + 1] = 0.5 + Math.random() * 2;
      ashPositions[i * 3 + 2] = Math.random() * 26 - 3;
      this.ashSpeeds[i] = 0.4 + Math.random() * 0.78;
      this.ashSeeds[i] = Math.random() * Math.PI * 2;
    }
    this.ashGeo = new THREE.BufferGeometry();
    this.ashGeo.setAttribute('position', new THREE.BufferAttribute(ashPositions, 3));
    this.ashMat = new THREE.PointsMaterial({
      color: new THREE.Color(PALETTE.dust),
      size: 2,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    this.ashPoints = new THREE.Points(this.ashGeo, this.ashMat);
    this.ashPoints.frustumCulled = false;
    this.ashPoints.renderOrder = 7;
    this.effectGroup.add(this.ashPoints);

    // Burst particle pool for combat/discovery/footstep juice
    this.burstGeo = new THREE.BufferGeometry();
    const bPos = new Float32Array(this.maxBursts * 3);
    const bCol = new Float32Array(this.maxBursts * 3);
    this.burstGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
    this.burstGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
    this.burstGeo.setDrawRange(0, 0);
    this.burstMat = new THREE.PointsMaterial({
      size: 3,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.burstPoints = new THREE.Points(this.burstGeo, this.burstMat);
    this.burstPoints.frustumCulled = false;
    this.burstPoints.renderOrder = 8;
    this.effectGroup.add(this.burstPoints);

    const aspect = INTERNAL_W / INTERNAL_H;
    this.camera = new THREE.OrthographicCamera(
      -MAP_VIEW_H * aspect / 2,
      MAP_VIEW_H * aspect / 2,
      MAP_VIEW_H / 2,
      -MAP_VIEW_H / 2,
      0.1,
      100,
    );
    this.camera.up.set(0, 0, -1);
    const initialTarget = this.cameraTarget(game.state);
    this.camera.position.set(initialTarget.x, 20, initialTarget.y);
    this.camera.lookAt(initialTarget.x, 0, initialTarget.y);

    this.resize();
    this.loadState(game.state);
    this.prevPlayerPos = { x: game.state.player.x, y: game.state.player.y };
    this.bindEvents();
    window.addEventListener('resize', this.resize);
    this.canvas.addEventListener('click', this.handleClick);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
    this.frame = requestAnimationFrame(this.animate);
  }

  private handleContextLost = (event: Event): void => {
    event.preventDefault();
    cancelAnimationFrame(this.frame);
  };

  private handleContextRestored = (): void => {
    if (!this.destroyed) {
      this.lastTime = 0;
      this.frame = requestAnimationFrame(this.animate);
    }
  };

  private bindEvents(): void {
    this.disposers.push(this.game.events.on(EV.STATE_CHANGED, () => this.sync(this.game.state)));
    this.disposers.push(this.game.events.on(EV.MODE_CHANGED, () => this.loadState(this.game.state)));
    this.disposers.push(this.game.events.on(EV.PLAYER_MOVED, () => {
      const p = this.game.state.player;
      if (this.prevPlayerPos.x !== p.x || this.prevPlayerPos.y !== p.y) {
        if (p.x < this.prevPlayerPos.x) this.playerFacing = -1;
        else if (p.x > this.prevPlayerPos.x) this.playerFacing = 1;
        this.spawnBurst(this.prevPlayerPos.x, this.prevPlayerPos.y + 0.15, '#B1A477', 3, 0.55);
        this.prevPlayerPos = { x: p.x, y: p.y };
      }
    }));
    this.disposers.push(this.game.events.on(EV.DAMAGE, (payload: FloatPayload) => {
      this.spawnFloat(payload, false);
      if (payload.amount > 0) {
        const player = this.game.state.player;
        const dist = manhattan(player, { x: payload.x, y: payload.y });
        this.shakeIntensity = Math.min(0.32, this.shakeIntensity + (payload.target === 'player' ? 0.22 : 0.12));

        if (payload.target === 'player') {
          this.hitFlashPlayer = 0.24;
          this.spawnSlash(player.x, player.y, Math.PI * 0.75, '#C97856', 1.35);
          this.spawnBurst(payload.x, payload.y, '#C97856', 9, 1.8);
          // Give nearest attacker a subtle directional recoil lunge
          const attacker = this.game.state.enemies.find((e) => manhattan(e, player) <= 2);
          if (attacker) {
            const dx = player.x - attacker.x;
            const dz = player.y - attacker.y;
            const len = Math.hypot(dx, dz) || 1;
            this.enemyLunges.set(attacker.id, { x: (dx / len) * 0.34, z: (dz / len) * 0.34 });
          }
        } else {
          const hitEnemy = this.game.state.enemies.find((e) => e.x === payload.x && e.y === payload.y);
          if (hitEnemy) this.enemyFlash.set(hitEnemy.id, 0.24);
          const dx = payload.x - player.x;
          const dz = payload.y - player.y;
          const angle = Math.atan2(dz, dx);
          if (dist >= 2) {
            // Ranged magic ash bolt + ember burst
            this.spawnBolt(player.x, player.y, payload.x, payload.y);
            this.spawnRing(payload.x, payload.y, '#D88D56', 0.4, 2.0, 0.38, 0.75);
          } else {
            // Crisp melee crescent slash + player lunge
            this.spawnSlash(payload.x, payload.y, angle, '#ECE3C8', 1.28);
            const len = Math.hypot(dx, dz) || 1;
            this.playerLunge.x = (dx / len) * 0.32;
            this.playerLunge.z = (dz / len) * 0.32;
          }
          this.spawnBurst(payload.x, payload.y, '#ECE3C8', 10, 1.9);
        }
      } else if (payload.target === 'player') {
        // Blocked blow ring
        this.spawnRing(payload.x, payload.y, '#899D70', 0.5, 1.7, 0.32, 0.75);
      }
    }));
    this.disposers.push(this.game.events.on(EV.HEAL, (payload: FloatPayload) => {
      this.spawnFloat(payload, true);
      this.spawnBurst(payload.x, payload.y, '#899D70', 8, 1.2);
      this.spawnRing(payload.x, payload.y, '#899D70', 0.45, 1.9, 0.48, 0.65);
    }));
    this.disposers.push(this.game.events.on(EV.ENEMY_DIED, (payload: { x: number; y: number }) => {
      this.shakeIntensity = Math.min(0.36, this.shakeIntensity + 0.18);
      this.spawnBurst(payload.x, payload.y, '#D88D56', 18, 2.4);
      this.spawnRing(payload.x, payload.y, '#C97856', 0.35, 2.6, 0.45, 0.8);
    }));
    this.disposers.push(this.game.events.on(EV.POI_DISCOVERED, (payload: { x?: number; y?: number }) => {
      if (typeof payload?.x === 'number' && typeof payload?.y === 'number') {
        this.spawnBurst(payload.x, payload.y, '#ECE3C8', 12, 1.8);
        this.spawnRing(payload.x, payload.y, '#ECE3C8', 0.5, 3.6, 0.65, 0.65);
      }
    }));
    this.disposers.push(this.game.events.on(EV.CLUE_FOUND, (payload: { x?: number; y?: number }) => {
      if (typeof payload?.x === 'number' && typeof payload?.y === 'number') {
        this.spawnBurst(payload.x, payload.y, '#B1A477', 8, 1.4);
        this.spawnRing(payload.x, payload.y, '#B1A477', 0.35, 2.6, 0.55, 0.55);
      }
    }));
    this.disposers.push(this.game.events.on(EV.RESOURCE_FOUND, () => {
      const p = this.game.state.player;
      this.spawnBurst(p.x, p.y, '#D88D56', 9, 1.5);
      this.spawnRing(p.x, p.y, '#D88D56', 0.35, 1.8, 0.38, 0.6);
    }));
    this.disposers.push(this.game.events.on(EV.PHASE_CHANGED, () => {
      this.shakeIntensity = Math.min(0.4, this.shakeIntensity + 0.28);
      const p = this.game.state.player;
      this.spawnRing(p.x, p.y, '#C97856', 0.8, 19.0, 0.9, 0.65);
    }));
  }

  private cameraTarget(state: GameState): { x: number; y: number } {
    return { x: (state.width - 1) / 2, y: (state.height - 1) / 2 };
  }

  private resize = (): void => {
    const desktop = window.innerWidth >= 900;
    const leftPad = desktop ? 228 : 0;
    const rightPad = desktop ? 244 : 0;
    const bottomPad = desktop ? 82 : 76;
    const availW = Math.max(1, window.innerWidth - leftPad - rightPad);
    const availH = Math.max(1, window.innerHeight - bottomPad);
    const scale = Math.min(availW / INTERNAL_W, availH / INTERNAL_H);
    const width = Math.max(1, Math.floor(INTERNAL_W * scale));
    const height = Math.max(1, Math.floor(INTERNAL_H * scale));
    this.canvas.style.inset = 'auto';
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.canvas.style.left = `${Math.floor(leftPad + (availW - width) / 2)}px`;
    this.canvas.style.top = `${Math.floor((availH - height) / 2)}px`;
  };

  private tileFromEvent(event: MouseEvent | PointerEvent): Vec2 | null {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    _ndcVec.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(_ndcVec, this.camera);
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, _rayPoint)) return null;
    const x = Math.round(_rayPoint.x);
    const y = Math.round(_rayPoint.z);
    if (x < 0 || y < 0 || x >= this.game.state.width || y >= this.game.state.height) return null;
    return { x, y };
  }

  private handlePointerMove = (event: PointerEvent): void => {
    if (this.game.mode !== 'EXPEDITION' || !this.game.canAct()) {
      this.hoverReticle.visible = false;
      this.destDiamond.visible = false;
      this.clearPathPreview();
      this.canvas.style.cursor = 'default';
      return;
    }
    const tile = this.tileFromEvent(event);
    if (!tile) {
      this.hoverTile = null;
      this.hoverReticle.visible = false;
      this.destDiamond.visible = false;
      this.clearPathPreview();
      this.canvas.style.cursor = 'default';
      return;
    }
    if (this.hoverTile && this.hoverTile.x === tile.x && this.hoverTile.y === tile.y) return;
    this.hoverTile = tile;
    this.updateHoverPreview(tile);
  };

  private handlePointerLeave = (): void => {
    this.hoverTile = null;
    this.hoverReticle.visible = false;
    this.destDiamond.visible = false;
    this.clearPathPreview();
    this.canvas.style.cursor = 'default';
  };

  private clearPathPreview(): void {
    for (const mesh of this.pathPool) mesh.visible = false;
    this.destDiamond.visible = false;
  }

  private updateHoverPreview(tile: Vec2): void {
    const state = this.game.state;
    const t = tileAt(state, tile.x, tile.y);
    if (!t) return;
    const blockedMountain = t.terrain === Terrain.Mountain && t.explored !== FogState.Unknown;
    const hasEnemy = state.enemies.some((e) => e.x === tile.x && e.y === tile.y && t.visible);

    this.hoverReticle.position.set(tile.x, 0.16, tile.y);
    const mat = this.hoverReticle.material as THREE.MeshBasicMaterial;
    if (hasEnemy) {
      mat.map = reticleTexture('#C97856', 'corners');
      mat.opacity = 0.95;
      this.canvas.style.cursor = 'crosshair';
    } else if (blockedMountain) {
      mat.map = reticleTexture('#6A3626', 'corners');
      mat.opacity = 0.65;
      this.canvas.style.cursor = 'not-allowed';
    } else {
      mat.map = reticleTexture('#ECE3C8', 'corners');
      mat.opacity = 0.88;
      this.canvas.style.cursor = (tile.x === state.player.x && tile.y === state.player.y) ? 'default' : 'pointer';
    }
    this.hoverReticle.visible = true;

    this.clearPathPreview();
    if (blockedMountain || hasEnemy || (tile.x === state.player.x && tile.y === state.player.y)) return;
    const path = findPath(state, state.player, tile, { ignorePlayer: true });
    if (!path || !path.length) return;
    this.destDiamond.position.set(tile.x, 0.11, tile.y);
    this.destDiamond.visible = true;

    const limit = Math.min(path.length - 1, 20);
    for (let i = 0; i < limit; i++) {
      const node = path[i];
      let dot = this.pathPool[i];
      if (!dot) {
        const dotMat = new THREE.MeshBasicMaterial({
          map: reticleTexture('#D8CBA6', 'dot'),
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
        });
        this.unitMaterials.push(dotMat);
        dot = new THREE.Mesh(this.spriteGeometry, dotMat);
        dot.scale.set(0.28, 1, 0.28);
        dot.renderOrder = 3;
        this.pathGroup.add(dot);
        this.pathPool.push(dot);
      }
      dot.position.set(node.x, 0.09, node.y);
      (dot.material as THREE.MeshBasicMaterial).opacity = Math.max(0.2, 0.56 - i * 0.022);
      dot.visible = true;
    }
  }

  private handleClick = (event: MouseEvent): void => {
    const tile = this.tileFromEvent(event);
    if (!tile) return;
    this.selectReticle.position.set(tile.x, 0.1, tile.y);
    this.selectReticle.visible = true;
    this.onSelectTile(tile.x, tile.y);
    if (this.game.mode === 'EXPEDITION' && this.game.canAct()) {
      this.game.moveTo(tile.x, tile.y);
      this.clearPathPreview();
    }
  };

  private materialForGlow(hexColor: string, opacity: number): THREE.MeshBasicMaterial {
    const key = `${hexColor}:${opacity}`;
    let material = this.glowMaterials.get(key);
    if (!material) {
      material = new THREE.MeshBasicMaterial({
        map: glowTexture(hexColor),
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.glowMaterials.set(key, material);
    }
    return material;
  }

  private buildMapFrame(state: GameState): void {
    if (this.frameGroup.children.length > 0) return;
    const borderMat = new THREE.MeshBasicMaterial({ map: borderFrameTexture() });
    const cornerMat = new THREE.MeshBasicMaterial({ map: cornerPlaqueTexture() });
    const shadowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#070A08') });
    const trimMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#B1A477'), transparent: true, opacity: 0.34 });
    this.unitMaterials.push(borderMat, cornerMat, shadowMat, trimMat);

    const w = state.width;
    const h = state.height;
    const cx = (w - 1) / 2;
    const cz = (h - 1) / 2;

    // Deep drop shadow under war-table slab
    const backing = new THREE.Mesh(this.spriteGeometry, shadowMat);
    backing.scale.set(w + 1.15, 1, h + 1.15);
    backing.position.set(cx + 0.18, -0.05, cz + 0.22);
    this.frameGroup.add(backing);

    // Carved stone rim
    const slab = new THREE.Mesh(this.spriteGeometry, borderMat);
    slab.scale.set(w + 0.56, 1, h + 0.56);
    slab.position.set(cx, -0.03, cz);
    this.frameGroup.add(slab);

    // Fine brass-bone inner inlay rule
    const inlay = new THREE.Mesh(this.spriteGeometry, trimMat);
    inlay.scale.set(w + 0.12, 1, h + 0.12);
    inlay.position.set(cx, -0.015, cz);
    this.frameGroup.add(inlay);

    // Four carved corner plaques
    const corners = [
      [-0.65, -0.65],
      [w - 0.35, -0.65],
      [-0.65, h - 0.35],
      [w - 0.35, h - 0.35],
    ];
    for (const [qx, qz] of corners) {
      const plaque = new THREE.Mesh(this.spriteGeometry, cornerMat);
      plaque.scale.set(0.58, 1, 0.58);
      plaque.position.set(qx, 0.01, qz);
      plaque.renderOrder = 1;
      this.frameGroup.add(plaque);
    }
  }

  private materialForTile(terrain: Terrain, fog: FogState, variant: number, corruption: number): THREE.MeshBasicMaterial {
    const corrStep = corruption >= 0.9 ? 2 : corruption > 0.15 ? 1 : 0;
    const key = `${terrain}:${fog}:${variant}:${corrStep}`;
    let material = this.tileMaterials.get(key);
    if (!material) {
      material = new THREE.MeshBasicMaterial({ map: tileTexture(terrain, fog, variant, corruption) });
      this.tileMaterials.set(key, material);
    }
    return material;
  }

  private materialForFrame(hexColor: string, opacity = 0.85): THREE.MeshBasicMaterial {
    const key = `${hexColor}:${opacity}`;
    let material = this.frameMaterials.get(key);
    if (!material) {
      material = new THREE.MeshBasicMaterial({
        map: tileFrameTexture(hexColor),
        transparent: true,
        opacity,
        depthWrite: false,
      });
      this.frameMaterials.set(key, material);
    }
    return material;
  }

  private materialForPresenceRing(hexColor: string): THREE.MeshBasicMaterial {
    let material = this.ringMaterials.get(hexColor);
    if (!material) {
      material = new THREE.MeshBasicMaterial({
        map: presenceRingTexture(hexColor),
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.ringMaterials.set(hexColor, material);
    }
    return material;
  }

  private materialForSprite(key: string, texture: THREE.Texture, unique = false): THREE.MeshBasicMaterial {
    if (unique) {
      // DoubleSide ensures negative scale.x (flipX facing) never back-face culls
      return new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    }
    let material = this.spriteMaterials.get(key);
    if (!material) {
      material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
      this.spriteMaterials.set(key, material);
    }
    return material;
  }

  private makeSprite(key: string, kind: SpriteKind, scale: number, x: number, y: number, height = 0.05, unique = false): THREE.Mesh {
    const mesh = new THREE.Mesh(
      this.spriteGeometry,
      this.materialForSprite(key, spriteTexture(kind), unique),
    );
    mesh.scale.set(scale, 1, scale);
    mesh.position.set(x, height, y);
    mesh.renderOrder = 2;
    return mesh;
  }

  private spawnBurst(x: number, z: number, hexColor: string, count: number, maxSpeed = 1.8): void {
    if (this.reducedMotion) return;
    const color = new THREE.Color(hexColor);
    for (let i = 0; i < count; i++) {
      if (this.bursts.length >= this.maxBursts) this.bursts.shift();
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.35 + Math.random() * maxSpeed;
      this.bursts.push({
        x: x + (Math.random() - 0.5) * 0.22,
        z: z + (Math.random() - 0.5) * 0.22,
        vx: Math.cos(angle) * speed,
        vz: Math.sin(angle) * speed,
        life: 0,
        maxLife: 0.32 + Math.random() * 0.35,
        color,
      });
    }
  }

  private spawnSlash(x: number, z: number, angle: number, hexColor: string, baseScale = 1.25): void {
    if (this.reducedMotion) return;
    const mat = new THREE.MeshBasicMaterial({
      map: slashArcTexture(hexColor),
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(this.spriteGeometry, mat);
    mesh.position.set(x, 0.26, z);
    mesh.rotation.y = -angle;
    mesh.scale.set(baseScale * 0.7, 1, baseScale * 0.7);
    mesh.renderOrder = 7;
    this.vfxGroup.add(mesh);
    this.slashes.push({ mesh, mat, life: 0, maxLife: 0.2, baseScale });
  }

  private spawnRing(x: number, z: number, hexColor: string, startScale: number, endScale: number, maxLife: number, baseOpacity = 0.75): void {
    if (this.reducedMotion) return;
    const mat = new THREE.MeshBasicMaterial({
      map: shockwaveRingTexture(hexColor, 3),
      transparent: true,
      opacity: baseOpacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(this.spriteGeometry, mat);
    mesh.position.set(x, 0.22, z);
    mesh.scale.set(startScale, 1, startScale);
    mesh.renderOrder = 6;
    this.vfxGroup.add(mesh);
    this.rings.push({ mesh, mat, life: 0, maxLife, startScale, endScale, baseOpacity });
  }

  private spawnBolt(startX: number, startZ: number, endX: number, endZ: number): void {
    if (this.reducedMotion) return;
    const mat = new THREE.MeshBasicMaterial({
      map: boltTexture(),
      transparent: true,
      opacity: 1,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(this.spriteGeometry, mat);
    mesh.position.set(startX, 0.28, startZ);
    mesh.scale.set(0.85, 1, 0.85);
    mesh.renderOrder = 7;
    this.vfxGroup.add(mesh);
    this.bolts.push({ mesh, mat, startX, startZ, endX, endZ, life: 0, maxLife: 0.18 });
  }

  private loadState(state: GameState): void {
    this.stateRef = state;
    this.terrainGroup.clear();
    this.depthGroup.clear();
    this.objectGroup.clear();
    for (const mesh of this.enemyMeshes.values()) (mesh.material as THREE.Material).dispose();
    for (const bar of this.enemyHpBars.values()) bar.fillMat.dispose();
    this.characterGroup.clear();
    this.tileMeshes = [];
    this.enemyMeshes.clear();
    this.enemyGlows.clear();
    this.enemyRings.clear();
    this.enemyHpBars.clear();
    this.enemyFlash.clear();
    this.enemyLunges.clear();
    this.ambientSprites = [];
    this.poiGlows = [];
    this.shimmerMeshes = [];
    this.clearPathPreview();
    this.selectReticle.visible = false;
    this.prevPlayerPos = { x: state.player.x, y: state.player.y };

    this.buildMapFrame(state);

    for (const tile of state.tiles) {
      const variant = (tile.x * 7 + tile.y * 13) % 4;
      const mesh = new THREE.Mesh(this.tileGeometry, this.materialForTile(tile.terrain, tile.explored, variant, 0));
      mesh.position.set(tile.x, 0, tile.y);
      mesh.renderOrder = 0;
      this.terrainGroup.add(mesh);
      this.tileMeshes.push(mesh);
    }

    if (!this.playerMesh) {
      this.playerMesh = this.makeSprite('player', 'player', 1.48, state.player.x, state.player.y, 0.16, true);
    } else {
      this.playerMesh.position.set(state.player.x, 0.16, state.player.y);
    }
    this.playerMesh.renderOrder = 4;
    this.characterGroup.add(this.playerMesh);
    this.sync(state, true);
  }

  private sync(state: GameState, force = false): void {
    if (this.stateRef !== state) {
      this.loadState(state);
      return;
    }
    const phase = this.game.phase;
    const corruption = phase === 'ECLIPSE' || phase === 'WARDEN_AWAKENS' ? 1 : phase === 'THE_HUNT' ? 0.35 : 0;

    // Atmosphere wash tone tracks Awakening tension
    if (phase === 'WARDEN_AWAKENS') {
      this.atmosphereMat.color.set('#A65C43');
      this.atmosphereMat.opacity = 0.12;
      this.ashMat.color.set('#C97856');
      this.ashMat.opacity = 0.72;
    } else if (phase === 'ECLIPSE') {
      this.atmosphereMat.color.set('#803E2C');
      this.atmosphereMat.opacity = 0.08;
      this.ashMat.color.set('#A65C43');
      this.ashMat.opacity = 0.58;
    } else if (phase === 'THE_HUNT') {
      this.atmosphereMat.color.set('#6A3626');
      this.atmosphereMat.opacity = 0.04;
      this.ashMat.color.set('#B1A477');
      this.ashMat.opacity = 0.45;
    } else {
      this.atmosphereMat.color.set('#34483A');
      this.atmosphereMat.opacity = 0;
      this.ashMat.color.set('#D8CBA6');
      this.ashMat.opacity = 0.34;
    }

    this.depthGroup.clear();
    this.shimmerMeshes = [];

    for (let i = 0; i < state.tiles.length; i++) {
      const tile = state.tiles[i];
      const mesh = this.tileMeshes[i];
      if (!mesh) continue;
      const variant = (tile.x * 7 + tile.y * 13) % 4;
      mesh.material = this.materialForTile(tile.terrain, tile.explored, variant, tile.explored === FogState.Discovered ? corruption : 0);

      if (tile.explored !== FogState.Unknown) {
        // Subtle dimming overlay for known-but-not-currently-visible tiles (crisp line of sight!)
        if (!tile.visible && tile.explored === FogState.Discovered) {
          const dim = new THREE.Mesh(this.spriteGeometry, this.nonVisibleMat);
          dim.position.set(tile.x, 0.012, tile.y);
          dim.renderOrder = 1;
          this.depthGroup.add(dim);
        }

        // Neighbor-aware cast shadows from mountains onto adjacent lower tiles
        if (tile.terrain !== Terrain.Mountain) {
          const north = tileAt(state, tile.x, tile.y - 1);
          const west = tileAt(state, tile.x - 1, tile.y);
          if (north && north.terrain === Terrain.Mountain && north.explored !== FogState.Unknown) {
            const st = new THREE.Mesh(this.spriteGeometry, this.shadowTopMat);
            st.position.set(tile.x, 0.015, tile.y);
            st.renderOrder = 1;
            this.depthGroup.add(st);
          }
          if (west && west.terrain === Terrain.Mountain && west.explored !== FogState.Unknown) {
            const sl = new THREE.Mesh(this.spriteGeometry, this.shadowLeftMat);
            sl.position.set(tile.x, 0.015, tile.y);
            sl.renderOrder = 1;
            this.depthGroup.add(sl);
          }
        }

        // Deterministic ground storytelling decals on discovered tiles
        if (tile.explored === FogState.Discovered && tile.terrain !== Terrain.Mountain && tile.terrain !== Terrain.Settlement) {
          const seed = (tile.x * 37 + tile.y * 91) % 13;
          if (seed === 0 || seed === 5) {
            const nearDen = state.pois.some((p) => p.type === POIType.MonsterDen && manhattan(p, tile) <= 2);
            const dv = nearDen ? 3 : seed % 3;
            const decal = new THREE.Mesh(this.spriteGeometry, this.decalMats[dv]);
            decal.scale.set(0.68, 1, 0.68);
            decal.position.set(tile.x + ((seed % 2) ? 0.14 : -0.14), 0.018, tile.y + 0.1);
            decal.renderOrder = 1;
            this.depthGroup.add(decal);
          }
        }

        // Animated water shimmer highlight on visible swamp tiles
        if (tile.visible && tile.terrain === Terrain.Swamp) {
          const shim = new THREE.Mesh(this.spriteGeometry, this.shimmerMat);
          shim.position.set(tile.x, 0.02, tile.y);
          shim.renderOrder = 1;
          this.depthGroup.add(shim);
          this.shimmerMeshes.push({ mesh: shim, phase: tile.x * 1.9 + tile.y * 2.7 });
        }
      }
    }

    this.objectGroup.clear();
    this.ambientSprites = [];
    this.poiGlows = [];

    // Warm hearth glow at the Settlement tile
    const startTile = tileAt(state, state.expedition.startX, state.expedition.startY);
    if (startTile && startTile.explored !== FogState.Unknown) {
      const hearth = new THREE.Mesh(this.spriteGeometry, this.materialForGlow('#D88D56', 0.36));
      hearth.scale.set(2.9, 1, 2.9);
      hearth.position.set(state.expedition.startX, 0.025, state.expedition.startY);
      hearth.renderOrder = 2;
      this.objectGroup.add(hearth);
      this.poiGlows.push({ mesh: hearth, baseScale: 2.9, phase: 0 });
    }

    for (const poi of state.pois) {
      if (poi.state === 'UNDISCOVERED') continue;
      const isTemple = poi.type === POIType.AncientTemple;
      const isShrine = poi.type === POIType.AncientShrine;
      const isPortal = poi.type === POIType.StrangePortal;
      const mesh = this.makeSprite(`poi:${poi.type}`, poi.type, isTemple ? 1.62 : 1.36, poi.x, poi.y, 0.055, poi.resolved);
      if (poi.resolved) {
        (mesh.material as THREE.MeshBasicMaterial).color.set('#8E8A7E');
        (mesh.material as THREE.MeshBasicMaterial).opacity = 0.78;
      }
      mesh.renderOrder = 2;
      this.objectGroup.add(mesh);

      // Subtle tactical square badge frame inspired by He is Coming overworld markers
      const frameColor = poi.resolved
        ? '#4B544E'
        : isTemple
          ? '#ECE3C8'
          : isPortal
            ? '#C97856'
            : poi.type === POIType.AbandonedCamp || poi.type === POIType.BrokenCaravan
              ? '#D88D56'
              : poi.type === POIType.MonsterDen
                ? '#A65C43'
                : '#91A3A2';
      const tileFrame = new THREE.Mesh(this.spriteGeometry, this.materialForFrame(frameColor, poi.resolved ? 0.42 : 0.72));
      tileFrame.scale.set(0.98, 1, 0.98);
      tileFrame.position.set(poi.x, 0.032, poi.y);
      tileFrame.renderOrder = 2;
      this.objectGroup.add(tileFrame);

      if ((isTemple || isShrine || isPortal) && !poi.resolved) {
        const gScale = isTemple ? 3.7 : isPortal ? 2.85 : 2.55;
        const halo = new THREE.Mesh(
          this.spriteGeometry,
          this.materialForGlow(
            isTemple ? '#D88D56' : isPortal ? '#C97856' : '#ECE3C8',
            isTemple ? 0.44 : isPortal ? 0.34 : 0.28,
          ),
        );
        halo.scale.set(gScale, 1, gScale);
        halo.position.set(poi.x, 0.028, poi.y);
        halo.renderOrder = 2;
        this.objectGroup.add(halo);
        this.poiGlows.push({ mesh: halo, baseScale: gScale, phase: poi.x + poi.y });
      }
    }

    for (const clue of state.clues) {
      if (!clue.discovered) continue;
      const mesh = this.makeSprite(`clue:${clue.type}`, clue.type, 0.92, clue.x + 0.2, clue.y + 0.2, 0.08);
      mesh.renderOrder = 3;
      this.objectGroup.add(mesh);
      if (clue.type === ClueType.Smoke || clue.type === ClueType.BirdCircles || clue.type === ClueType.StrangeLight) {
        this.ambientSprites.push({ mesh, baseY: clue.y + 0.2, phase: clue.x * 1.7 + clue.y * 0.9, kind: clue.type });
      }
    }

    for (const tile of state.tiles) {
      if (!tile.resource || tile.resource.taken || tile.explored === FogState.Unknown) continue;
      const kind = `resource-${tile.resource.type}` as SpriteKind;
      const mesh = this.makeSprite(kind, kind, 0.72, tile.x - 0.24, tile.y - 0.24, 0.075);
      mesh.renderOrder = 3;
      this.objectGroup.add(mesh);
    }

    // Remove enemy meshes that no longer exist or are no longer visible
    for (const [id, mesh] of this.enemyMeshes) {
      const enemy = state.enemies.find((e) => e.id === id);
      const tile = enemy ? tileAt(state, enemy.x, enemy.y) : null;
      if (!enemy || !tile?.visible) {
        const marker = mesh.userData.intentMesh as THREE.Mesh | undefined;
        if (marker) this.characterGroup.remove(marker);
        const tFrame = mesh.userData.tileFrame as THREE.Mesh | undefined;
        if (tFrame) this.characterGroup.remove(tFrame);
        const glow = this.enemyGlows.get(id);
        if (glow) {
          this.characterGroup.remove(glow);
          this.enemyGlows.delete(id);
        }
        const ring = this.enemyRings.get(id);
        if (ring) {
          this.characterGroup.remove(ring);
          this.enemyRings.delete(id);
        }
        const bar = this.enemyHpBars.get(id);
        if (bar) {
          this.characterGroup.remove(bar.bg, bar.fill);
          bar.fillMat.dispose();
          this.enemyHpBars.delete(id);
        }
        this.characterGroup.remove(mesh);
        (mesh.material as THREE.Material).dispose();
        this.enemyMeshes.delete(id);
      }
    }

    for (const enemy of state.enemies) {
      const tile = tileAt(state, enemy.x, enemy.y);
      if (!tile?.visible) continue;
      let mesh = this.enemyMeshes.get(enemy.id);
      const isWarden = enemy.type === EnemyType.Warden;
      if (!mesh) {
        const scale = isWarden ? 2.05 : 1.44;
        mesh = this.makeSprite(`enemy:${enemy.type}`, enemy.type, scale, enemy.x, enemy.y, 0.14, true);
        mesh.renderOrder = isWarden ? 4 : 3;
        mesh.userData.phase = (enemy.x * 3.1 + enemy.y * 1.7) % (Math.PI * 2);
        mesh.userData.frame = 0;
        this.enemyMeshes.set(enemy.id, mesh);
        this.characterGroup.add(mesh);

        // Tactical square threat marker frame around visible enemies
        const tFrame = new THREE.Mesh(
          this.spriteGeometry,
          this.materialForFrame(isWarden ? '#E69F5C' : '#C4684B', isWarden ? 0.92 : 0.7),
        );
        tFrame.scale.set(0.98, 1, 0.98);
        tFrame.position.set(enemy.x, 0.035, enemy.y);
        tFrame.renderOrder = 2;
        mesh.userData.tileFrame = tFrame;
        this.characterGroup.add(tFrame);

        if (isWarden || enemy.type === EnemyType.Wraith) {
          const eGlow = new THREE.Mesh(
            this.spriteGeometry,
            this.materialForGlow(isWarden ? '#C97856' : '#7F9366', isWarden ? 0.52 : 0.25),
          );
          eGlow.scale.set(isWarden ? 3.8 : 2.15, 1, isWarden ? 3.8 : 2.15);
          eGlow.position.set(enemy.x, 0.03, enemy.y);
          eGlow.renderOrder = 2;
          this.characterGroup.add(eGlow);
          this.enemyGlows.set(enemy.id, eGlow);
        }
      }

      // Swirling presence vortex ring under Warden, Wraith, or active hunters
      const wantsRing = isWarden || enemy.type === EnemyType.Wraith || enemy.state !== 'IDLE';
      let pRing = this.enemyRings.get(enemy.id);
      if (wantsRing && !pRing) {
        pRing = new THREE.Mesh(
          this.spriteGeometry,
          this.materialForPresenceRing(enemy.type === EnemyType.Wraith ? '#8CA172' : '#DC7D5C'),
        );
        const rScale = isWarden ? 2.15 : 1.56;
        pRing.scale.set(rScale, 1, rScale);
        pRing.position.set(enemy.x, 0.045, enemy.y + 0.14);
        pRing.renderOrder = 2;
        this.characterGroup.add(pRing);
        this.enemyRings.set(enemy.id, pRing);
      } else if (!wantsRing && pRing) {
        this.characterGroup.remove(pRing);
        this.enemyRings.delete(enemy.id);
      }
      mesh.userData.targetX = enemy.x;
      mesh.userData.targetZ = enemy.y;

      // On-map compact HP bar (visible whenever damaged or Warden)
      const showHp = enemy.hp < enemy.maxHp || enemy.type === EnemyType.Warden;
      let bar = this.enemyHpBars.get(enemy.id);
      if (showHp && !bar) {
        const fillMat = new THREE.MeshBasicMaterial({
          map: solidWhiteTexture(),
          color: new THREE.Color('#C97856'),
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
        });
        const bg = new THREE.Mesh(this.spriteGeometry, this.hpBarBgMat);
        const fill = new THREE.Mesh(this.spriteGeometry, fillMat);
        bg.scale.set(0.96, 1, 0.11);
        bg.renderOrder = 5;
        fill.renderOrder = 6;
        this.characterGroup.add(bg, fill);
        bar = { bg, fill, fillMat };
        this.enemyHpBars.set(enemy.id, bar);
      }
      if (bar) {
        const ratio = Math.max(0.05, enemy.hp / Math.max(1, enemy.maxHp));
        bar.bg.visible = showHp;
        bar.fill.visible = showHp;
        bar.fillMat.color.set(ratio > 0.55 ? '#B1A477' : '#C97856');
        bar.fill.scale.set(0.88 * ratio, 1, 0.065);
        bar.fill.userData.offsetX = -0.44 * (1 - ratio);
      }

      const oldIntent = mesh.userData.intent as string | undefined;
      const nextIntent = enemy.intent?.action;
      if (oldIntent !== nextIntent) {
        const old = mesh.userData.intentMesh as THREE.Mesh | undefined;
        if (old) this.characterGroup.remove(old);
        if (nextIntent) {
          const marker = new THREE.Mesh(
            this.spriteGeometry,
            this.materialForSprite(`intent:${nextIntent}`, intentTexture(nextIntent as IntentAction)),
          );
          marker.scale.set(0.5, 1, 0.5);
          marker.position.set(enemy.x + 0.44, 0.24, enemy.y - 0.48);
          marker.userData.enemyId = enemy.id;
          marker.renderOrder = 6;
          this.characterGroup.add(marker);
          mesh.userData.intentMesh = marker;
        } else {
          delete mesh.userData.intentMesh;
        }
        mesh.userData.intent = nextIntent;
      } else if (mesh.userData.intentMesh) {
        const marker = mesh.userData.intentMesh as THREE.Mesh;
        marker.position.set(enemy.x + 0.44, 0.24, enemy.y - 0.48);
      }
    }

    if (this.playerMesh) {
      this.playerMesh.userData.targetX = state.player.x;
      this.playerMesh.userData.targetZ = state.player.y;
      if (force) {
        this.playerMesh.position.set(state.player.x, 0.15, state.player.y);
        this.playerLantern.position.set(state.player.x, 0.03, state.player.y);
      }
    }

    // Hollow Lantern widens the player's warm light halo
    const hasLantern = state.player.artifacts.includes(ArtifactId.HollowLantern);
    const lanternScale = hasLantern ? 5.9 : 4.3;
    this.playerLantern.scale.set(lanternScale, 1, lanternScale);

    // Defend ring visibility
    this.playerDefendRing.visible = state.player.defending;
  }

  private spawnFloat(payload: FloatPayload, healing: boolean): void {
    const layer = document.getElementById('float-layer');
    if (!layer) return;
    _projVec.set(payload.x, 0.34, payload.y).project(this.camera);
    const scale = this.canvas.clientWidth / INTERNAL_W || 1;
    const element = document.createElement('div');
    const isBlock = !healing && payload.amount === 0;
    element.className = `float-text ${healing ? 'float-heal' : isBlock ? 'float-info' : payload.target === 'enemy' ? 'float-magic' : 'float-dmg'}`;
    element.textContent = healing
      ? `+${payload.amount}`
      : isBlock
        ? 'BLOCKED'
        : `−${payload.amount}`;
    element.style.left = `${this.canvas.offsetLeft + ((_projVec.x + 1) / 2) * INTERNAL_W * scale}px`;
    element.style.top = `${this.canvas.offsetTop + ((1 - _projVec.y) / 2) * INTERNAL_H * scale}px`;
    layer.appendChild(element);
    window.setTimeout(() => element.remove(), 950);
  }

  private animate = (time: number): void => {
    if (this.destroyed) return;
    const dt = Math.min(0.05, (time - this.lastTime) / 1000 || 0.016);
    this.lastTime = time;
    this.elapsed += dt;

    const state = this.game.state;
    const ease = 1 - Math.exp(-dt * 18);
    const lungeDecay = Math.exp(-dt * 16);

    // Player movement, lunge recoil, breathing bob & lantern flicker
    if (this.playerMesh) {
      this.playerLunge.x *= lungeDecay;
      this.playerLunge.z *= lungeDecay;
      const tx = (this.playerMesh.userData.targetX ?? state.player.x) + this.playerLunge.x;
      const tz = (this.playerMesh.userData.targetZ ?? state.player.y) + this.playerLunge.z;
      this.playerMesh.position.x += (tx - this.playerMesh.position.x) * ease;
      this.playerMesh.position.z += (tz - this.playerMesh.position.z) * ease;
      const bob = this.reducedMotion ? 0 : Math.sin(this.elapsed * 3.1) * 0.024;
      this.playerMesh.scale.set(1.48 * this.playerFacing, 1, 1.48 + bob);
      const nextPFrame: ActorFrame = this.reducedMotion ? 0 : (Math.floor(this.elapsed / 0.64) % 2) as ActorFrame;
      if (nextPFrame !== this.playerFrame) {
        this.playerFrame = nextPFrame;
        (this.playerMesh.material as THREE.MeshBasicMaterial).map = actorTexture('player', nextPFrame);
      }

      this.playerLantern.position.x = this.playerMesh.position.x;
      this.playerLantern.position.z = this.playerMesh.position.z;
      const lMat = this.playerLantern.material as THREE.MeshBasicMaterial;
      const flicker = this.reducedMotion ? 0 : Math.sin(this.elapsed * 7.2) * 0.045 + Math.cos(this.elapsed * 11.4) * 0.02;
      lMat.opacity = 0.42 + flicker;

      if (this.playerDefendRing.visible) {
        this.playerDefendRing.position.set(this.playerMesh.position.x, 0.08, this.playerMesh.position.z);
        const ds = 1.68 + (this.reducedMotion ? 0 : Math.sin(this.elapsed * 4) * 0.06);
        this.playerDefendRing.scale.set(ds, 1, ds);
      }

      const pMat = this.playerMesh.material as THREE.MeshBasicMaterial;
      if (this.hitFlashPlayer > 0) {
        this.hitFlashPlayer = Math.max(0, this.hitFlashPlayer - dt);
        pMat.color.set('#E6A387');
      } else {
        pMat.color.set('#FFFFFF');
      }
    }

    // Hover destination pulse
    if (this.destDiamond.visible && !this.reducedMotion) {
      const ds = 0.72 + Math.sin(this.elapsed * 4.2) * 0.06;
      this.destDiamond.scale.set(ds, 1, ds);
    }

    // Enemies: movement, lunge, bob, hit flash, glow pulse, HP bar sync
    for (const [id, mesh] of this.enemyMeshes) {
      const enemy = state.enemies.find((e) => e.id === id);
      if (!enemy) continue;
      const isWarden = enemy.type === EnemyType.Warden;
      const baseScale = isWarden ? 2.05 : 1.44;
      const lunge = this.enemyLunges.get(id);
      let lx = 0;
      let lz = 0;
      if (lunge) {
        lunge.x *= lungeDecay;
        lunge.z *= lungeDecay;
        lx = lunge.x;
        lz = lunge.z;
        if (Math.hypot(lx, lz) < 0.005) this.enemyLunges.delete(id);
      }
      mesh.position.x += ((mesh.userData.targetX ?? enemy.x) + lx - mesh.position.x) * ease;
      mesh.position.z += ((mesh.userData.targetZ ?? enemy.y) + lz - mesh.position.z) * ease;

      const phase = (mesh.userData.phase as number) || 0;
      const bob = this.reducedMotion ? 0 : Math.sin(this.elapsed * (enemy.type === EnemyType.Wraith ? 2.4 : 3.2) + phase) * (enemy.type === EnemyType.Wraith ? 0.052 : 0.024);
      const facing = state.player.x < enemy.x ? -1 : 1;
      mesh.scale.set(baseScale * facing, 1, baseScale + bob);

      // 2-frame idle animation staggered per creature
      const eMat = mesh.material as THREE.MeshBasicMaterial;
      const nextFrame: ActorFrame = this.reducedMotion ? 0 : (Math.floor((this.elapsed + phase) / 0.62) % 2) as ActorFrame;
      if (mesh.userData.frame !== nextFrame) {
        mesh.userData.frame = nextFrame;
        eMat.map = actorTexture(enemy.type, nextFrame);
      }

      const tFrame = mesh.userData.tileFrame as THREE.Mesh | undefined;
      if (tFrame) {
        tFrame.position.x = mesh.userData.targetX ?? enemy.x;
        tFrame.position.z = mesh.userData.targetZ ?? enemy.y;
      }

      const flash = this.enemyFlash.get(id) ?? 0;
      if (flash > 0) {
        this.enemyFlash.set(id, Math.max(0, flash - dt));
        eMat.color.set('#F5C8B5');
      } else {
        eMat.color.set('#FFFFFF');
      }

      const glow = this.enemyGlows.get(id);
      if (glow) {
        glow.position.x = mesh.position.x;
        glow.position.z = mesh.position.z;
        const gBase = isWarden ? 3.8 : 2.15;
        const pulse = this.reducedMotion ? 0 : Math.sin(this.elapsed * 3 + phase) * 0.2;
        glow.scale.set(gBase + pulse, 1, gBase + pulse);
      }

      const ring = this.enemyRings.get(id);
      if (ring) {
        ring.position.set(mesh.position.x, 0.045, mesh.position.z + 0.14);
        if (!this.reducedMotion) {
          ring.rotation.y += dt * (isWarden ? 0.95 : 0.65);
        }
      }

      const bar = this.enemyHpBars.get(id);
      if (bar && bar.bg.visible) {
        const yOff = isWarden ? 0.85 : 0.66;
        bar.bg.position.set(mesh.position.x, 0.24, mesh.position.z + yOff);
        bar.fill.position.set(mesh.position.x + (bar.fill.userData.offsetX ?? 0), 0.25, mesh.position.z + yOff);
      }

      const marker = mesh.userData.intentMesh as THREE.Mesh | undefined;
      if (marker) {
        const intentBob = this.reducedMotion ? 0 : Math.sin(this.elapsed * 4.5 + phase) * 0.036;
        marker.position.x += ((enemy.x + 0.44) - marker.position.x) * ease;
        marker.position.z += ((enemy.y - 0.48 + intentBob) - marker.position.z) * ease;
      }
    }

    // Ambient sprites, water shimmer, POI glows & drifting fog wisps
    if (!this.reducedMotion) {
      for (const item of this.ambientSprites) {
        if (item.kind === ClueType.Smoke) {
          item.mesh.position.z = item.baseY + Math.sin(this.elapsed * 1.4 + item.phase) * 0.05;
        } else if (item.kind === ClueType.BirdCircles) {
          item.mesh.position.z = item.baseY + Math.sin(this.elapsed * 2.1 + item.phase) * 0.055;
          item.mesh.rotation.y = Math.sin(this.elapsed * 1.3 + item.phase) * 0.2;
        } else if (item.kind === ClueType.StrangeLight) {
          const s = 0.92 + Math.sin(this.elapsed * 3.8 + item.phase) * 0.07;
          item.mesh.scale.set(s, 1, s);
        }
      }
      for (const g of this.poiGlows) {
        const s = g.baseScale + Math.sin(this.elapsed * 2.2 + g.phase) * 0.24;
        g.mesh.scale.set(s, 1, s);
      }
      this.shimmerMat.opacity = 0.24 + Math.sin(this.elapsed * 2.1) * 0.14;
      for (const wisp of this.fogWisps) {
        wisp.mesh.position.x += wisp.speed * dt;
        wisp.mesh.position.z = wisp.baseZ + Math.sin(this.elapsed * 0.35 + wisp.phase) * 0.4;
        if (wisp.mesh.position.x > 22.5) wisp.mesh.position.x = -3.5;
      }
    }

    // Slash arcs VFX
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.vfxGroup.remove(s.mesh);
        s.mat.dispose();
        this.slashes.splice(i, 1);
        continue;
      }
      const t = s.life / s.maxLife;
      const sc = s.baseScale * (0.72 + t * 0.55);
      s.mesh.scale.set(sc, 1, sc);
      s.mat.opacity = 1 - t * t;
    }

    // Shockwave / discovery / heal rings VFX
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.vfxGroup.remove(r.mesh);
        r.mat.dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const t = r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      const sc = r.startScale + (r.endScale - r.startScale) * eased;
      r.mesh.scale.set(sc, 1, sc);
      r.mat.opacity = r.baseOpacity * (1 - t);
    }

    // Ranged magic ash bolts VFX
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life += dt;
      if (b.life >= b.maxLife) {
        this.vfxGroup.remove(b.mesh);
        b.mat.dispose();
        this.bolts.splice(i, 1);
        continue;
      }
      const t = b.life / b.maxLife;
      b.mesh.position.x = b.startX + (b.endX - b.startX) * t;
      b.mesh.position.z = b.startZ + (b.endZ - b.startZ) * t;
      if (Math.random() < 0.7) {
        this.spawnBurst(b.mesh.position.x, b.mesh.position.z, '#D88D56', 1, 0.35);
      }
    }

    // Drifting ambient ash motes
    if (!this.reducedMotion) {
      const posAttr = this.ashGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const phaseBoost = this.game.phase === 'WARDEN_AWAKENS' ? 1.85 : this.game.phase === 'ECLIPSE' ? 1.5 : this.game.phase === 'THE_HUNT' ? 1.2 : 1;
      for (let i = 0; i < ASH_COUNT; i++) {
        const spd = this.ashSpeeds[i] * phaseBoost;
        arr[i * 3] += dt * spd * 0.72 + Math.sin(this.elapsed + this.ashSeeds[i]) * dt * 0.16;
        arr[i * 3 + 2] += dt * spd * 0.44;
        if (arr[i * 3] > 23) arr[i * 3] = -3;
        if (arr[i * 3 + 2] > 23) arr[i * 3 + 2] = -3;
      }
      posAttr.needsUpdate = true;
    }

    // Update impact/discovery/footstep burst particles
    if (this.bursts.length > 0) {
      const bp = this.burstGeo.getAttribute('position') as THREE.BufferAttribute;
      const bc = this.burstGeo.getAttribute('color') as THREE.BufferAttribute;
      const posArr = bp.array as Float32Array;
      const colArr = bc.array as Float32Array;
      let alive = 0;
      for (let i = this.bursts.length - 1; i >= 0; i--) {
        const p = this.bursts[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          this.bursts.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.vx *= Math.exp(-dt * 4);
        p.vz *= Math.exp(-dt * 4);
        const fade = 1 - p.life / p.maxLife;
        posArr[alive * 3] = p.x;
        posArr[alive * 3 + 1] = 0.25 + (1 - fade) * 0.45;
        posArr[alive * 3 + 2] = p.z;
        colArr[alive * 3] = p.color.r * fade;
        colArr[alive * 3 + 1] = p.color.g * fade;
        colArr[alive * 3 + 2] = p.color.b * fade;
        alive++;
      }
      this.burstGeo.setDrawRange(0, alive);
      bp.needsUpdate = true;
      bc.needsUpdate = true;
    } else if (this.burstGeo.drawRange.count !== 0) {
      this.burstGeo.setDrawRange(0, 0);
    }

    // Smooth camera tracking with micro screen shake
    const target = this.cameraTarget(state);
    const cameraEase = 1 - Math.exp(-dt * 10);
    this.camera.position.x += (target.x - this.camera.position.x) * cameraEase;
    this.camera.position.z += (target.y - this.camera.position.z) * cameraEase;

    let sx = 0;
    let sz = 0;
    if (!this.reducedMotion && this.shakeIntensity > 0.004) {
      sx = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      sz = (Math.random() - 0.5) * 2 * this.shakeIntensity;
      this.shakeIntensity *= Math.exp(-dt * 12);
    } else {
      this.shakeIntensity = 0;
    }
    this.camera.lookAt(this.camera.position.x + sx, 0, this.camera.position.z + sz);

    this.renderer.render(this.scene, this.camera);
    this.frame = requestAnimationFrame(this.animate);
  };

  destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frame);
    window.removeEventListener('resize', this.resize);
    this.canvas.removeEventListener('click', this.handleClick);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    for (const dispose of this.disposers) dispose();
    this.disposers = [];
    this.tileGeometry.dispose();
    this.spriteGeometry.dispose();
    this.ashGeo.dispose();
    this.ashMat.dispose();
    this.burstGeo.dispose();
    this.burstMat.dispose();
    for (const s of this.slashes) s.mat.dispose();
    for (const r of this.rings) r.mat.dispose();
    for (const b of this.bolts) b.mat.dispose();
    for (const material of this.unitMaterials) material.dispose();
    for (const material of this.glowMaterials.values()) material.dispose();
    for (const material of this.tileMaterials.values()) material.dispose();
    for (const material of this.spriteMaterials.values()) material.dispose();
    for (const material of this.frameMaterials.values()) material.dispose();
    for (const material of this.ringMaterials.values()) material.dispose();
    if (this.playerMesh) (this.playerMesh.material as THREE.Material).dispose();
    for (const mesh of this.enemyMeshes.values()) (mesh.material as THREE.Material).dispose();
    for (const bar of this.enemyHpBars.values()) bar.fillMat.dispose();
    this.glowMaterials.clear();
    this.tileMaterials.clear();
    this.spriteMaterials.clear();
    this.frameMaterials.clear();
    this.ringMaterials.clear();
    this.renderer.dispose();
    disposeProceduralTextures();
  }
}
