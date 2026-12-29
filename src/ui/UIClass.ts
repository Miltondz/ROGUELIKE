// ============================================================
// Vanilla TypeScript HTML/CSS UI. No React and no game-rule state.
// ============================================================
import { EV } from '../core/events';
import {
  ArtifactId,
  ClueType,
  ContractId,
  FogState,
  GameState,
  POIType,
  Terrain,
} from '../core/types';
import { AudioBus } from '../game/Audio';
import { ARTIFACTS, ALL_ARTIFACT_IDS, awakenInterval, compassTarget } from '../game/Artifacts';
import { PHASE_INFO } from '../game/Awakening';
import { expectedEnemyDamage, intentLabel, nearestEnemy } from '../game/Combat';
import { ALL_CONTRACT_IDS, CONTRACTS } from '../game/Contracts';
import { Game } from '../game/Game';
import { tileAt } from '../game/grid';
import {
  BUILDING_INFO,
  Building,
  canUpgrade,
  upgradeCost,
} from '../game/Settlement';
import { actorPortraitDataUrl } from '../gfx/ActorSprites';

type ModalKind = 'settlement' | 'poi' | 'extraction' | 'result' | 'help' | 'pause' | null;

const ICONS = {
  attack: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6"/><path d="m16 16 4 4"/><path d="m19 21 2-2"/></svg>',
  defend: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
  magic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 9.5 9.5 3 12l6.5 2.5L12 21l2.5-6.5L21 12l-6.5-2.5L12 3z"/></svg>',
  interact: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v4l2.5 2.5"/></svg>',
  extract: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" x2="4" y1="22" y2="15"/></svg>',
  cartographer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="16.2 7.8 14.1 14.1 7.8 16.2 9.9 9.9 16.2 7.8"/></svg>',
  forge: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c2 3 5 5 5 9a5 5 0 0 1-10 0c0-2 1-4 2.5-5.5C9.5 8 11 8 12 3z"/><path d="M5 20h14"/></svg>',
  shrine: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20h14"/><path d="M7 20V8l5-4 5 4v12"/><path d="M12 10v6"/><path d="M9.5 13h5"/></svg>',
  compass: '<svg viewBox="0 0 48 48" fill="none"><circle cx="24" cy="24" r="20" stroke="rgba(177,164,119,0.45)" stroke-width="1" stroke-dasharray="2 3"/><circle cx="24" cy="24" r="14" stroke="rgba(216,203,166,0.18)" stroke-width="0.75"/><path d="M24 24 L42 24 L31 19 Z" fill="currentColor"/><path d="M24 24 L42 24 L31 29 Z" fill="rgba(236,227,200,0.85)"/><circle cx="24" cy="24" r="2" fill="#ECE3C8"/></svg>',
  smoke: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M6 13c0-2 2-2 2-4s-2-2-2-4"/><path d="M10 12c0-1.5 1.5-2 1.5-3.5S10 6.5 10 5"/></svg>',
  birds: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2 7c1.5-2 3-2 4 0 1-2 2.5-2 4 0"/><path d="M7 11c1-1.4 2-1.4 3 0 1-1.4 2-1.4 3 0"/></svg>',
  light: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M8 2v12M2 8h12M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>',
  trees: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M4 13V6l3-3M10 13V8l3 2"/></svg>',
  heart: '<svg viewBox="0 0 12 12" fill="currentColor" shape-rendering="crispEdges"><path d="M2 2h3v1h2V2h3v1h1v3h-1v1H9v1H8v1H7v1H5V9H4V8H3V7H2V6H1V3h1V2z"/></svg>',
  gem: '<svg viewBox="0 0 12 12" fill="currentColor" shape-rendering="crispEdges"><path d="M5 1h2v1h1v1h1v2h1v2H9v2H8v1H7v1H5v-1H4V9H3V7H2V5h1V3h1V2h1V1z"/></svg>',
  swordPx: '<svg viewBox="0 0 12 12" fill="currentColor" shape-rendering="crispEdges"><path d="M9 1h2v2h-1v1H9v1H8v1H7v1H6v1h1v1H6v1H5V9H4v1H3v1H1V9h1V8h1V7H2V6h1V5h1v1h1V5h1V4h1V3h1V2h1V1z"/></svg>',
  shieldPx: '<svg viewBox="0 0 12 12" fill="currentColor" shape-rendering="crispEdges"><path d="M2 1h8v1h1v5h-1v2H9v1H8v1H7v1H5v-1H4v-1H3V9H2V7H1V2h1V1z"/></svg>',
  sparkPx: '<svg viewBox="0 0 12 12" fill="currentColor" shape-rendering="crispEdges"><path d="M5 1h2v3h3v2H7v3H5V6H2V4h3V1z"/></svg>',
};

function buildingIcon(building: Building): string {
  if (building === 'cartographer') return ICONS.cartographer;
  if (building === 'forge') return ICONS.forge;
  return ICONS.shrine;
}

function clueIcon(type: string): string {
  if (type === ClueType.Smoke) return ICONS.smoke;
  if (type === ClueType.BirdCircles) return ICONS.birds;
  if (type === ClueType.StrangeLight) return ICONS.light;
  return ICONS.trees;
}

function levelPips(level: number, max = 3): string {
  let out = `<span class="level-pips" aria-label="Level ${level} of ${max}">`;
  for (let i = 1; i <= max; i++) {
    out += `<span class="pip ${i <= level ? 'filled' : ''}"></span>`;
  }
  out += '</span>';
  return out;
}

function escapeAttr(text: string): string {
  return text.replace(/"/g, '&quot;');
}

export class UIClass {
  private game: Game;
  private audio: AudioBus;
  private root: HTMLElement;
  private overlay: HTMLElement;
  private modal: HTMLElement;
  private minimap: HTMLCanvasElement;
  private phaseBanner: HTMLElement;
  private bannerTimer: number | null = null;
  private selected = { x: 0, y: 0 };
  private modalKind: ModalKind = null;
  private helpReturn: ModalKind = null;
  private combatLog: string[] = [];
  private disposers: (() => void)[] = [];

  constructor(game: Game, root: HTMLElement, audio: AudioBus) {
    this.game = game;
    this.audio = audio;
    this.root = root;
    this.root.dataset.phase = this.game.phase;
    const awakenTicks = Array.from({ length: 24 }, (_, i) =>
      `<span class="aw-tick ${i === 5 || i === 11 || i === 17 || i === 23 ? 'major' : ''}" data-tick="${i + 1}"></span>`
    ).join('');
    this.root.innerHTML = `
      <aside id="hud-left-rail" class="hud-rail">
        <div id="hud-topleft" class="rail-section" data-low-hp="false">
          <div class="title-row">
            <div class="title">The Wanderer</div>
            <span class="title-flag" id="player-flag"></span>
          </div>
          <div class="stat-row">
            <span class="stat-icon hp-ico" aria-hidden="true">${ICONS.heart}</span>
            <div class="bar hp"><div class="fill" id="hp-fill"></div><div class="txt" id="hp-text"></div></div>
          </div>
          <div class="stat-row">
            <span class="stat-icon mana-ico" aria-hidden="true">${ICONS.gem}</span>
            <div class="bar mana"><div class="fill" id="mana-fill"></div><div class="txt" id="mana-text"></div></div>
          </div>
          <div class="hud-stats-line" id="player-stats"></div>
        </div>
        <div class="rail-divider" aria-hidden="true"><span>◆</span></div>
        <div id="info-panel" class="rail-section rail-grow">
          <div class="panel-heading">Survey</div>
          <div id="tile-info"></div>
          <div id="combat-log"></div>
        </div>
      </aside>
      <aside id="hud-right-rail" class="hud-rail">
        <div id="hud-topright" class="rail-section">
          <div class="title-row">
            <div class="title">The Awakening</div>
            <span class="aw-val" id="awaken-text">0 / 24</span>
          </div>
          <div class="bar awaken sr-bar"><div class="fill" id="awaken-fill"></div></div>
          <div class="awaken-ruler" aria-hidden="true">
            <div class="awaken-ticks" id="awaken-track">${awakenTicks}</div>
            <div class="awaken-marker" id="awaken-marker">▲</div>
          </div>
          <div class="awaken-footer">
            <div class="awaken-copy">
              <div class="phase-name" id="phase-name"></div>
              <div class="hud-meta-line" id="expedition-meta"></div>
              <div class="progress-line" id="expedition-progress"></div>
            </div>
            <div class="minimap-frame">
              <canvas id="minimap" width="20" height="20" aria-label="Cartography minimap"></canvas>
            </div>
          </div>
        </div>
        <div class="rail-divider" aria-hidden="true"><span>◆</span></div>
        <div id="side-panel" class="rail-section rail-grow">
          <div class="panel-heading">Field Notes</div>
          <div id="notes-list"></div>
        </div>
      </aside>
      <button type="button" id="interact-prompt" data-action="interact"></button>
      <div id="phase-banner" aria-live="polite"><div class="pb-title" id="pb-title"></div><div class="pb-sub" id="pb-sub"></div></div>
      <div id="toast-layer"></div>
      <div id="compass"><div class="arrow" id="compass-arrow">${ICONS.compass}</div><div class="dist" id="compass-dist"></div></div>
      <div id="touch-dpad" aria-label="Touch movement controls">
        <button type="button" class="dpad-btn up" data-action="move" data-dx="0" data-dy="-1" aria-label="Move north">▲</button>
        <button type="button" class="dpad-btn left" data-action="move" data-dx="-1" data-dy="0" aria-label="Move west">◀</button>
        <button type="button" class="dpad-btn right" data-action="move" data-dx="1" data-dy="0" aria-label="Move east">▶</button>
        <button type="button" class="dpad-btn down" data-action="move" data-dx="0" data-dy="1" aria-label="Move south">▼</button>
      </div>
      <footer id="hud-bottom">
        <div class="dock-row">
          <div class="action-group">
            <button class="ak-btn" id="action-attack" data-action="attack" title="Attack adjacent enemy (F / 1)"><span class="btn-key">F</span>${ICONS.attack}<span class="btn-lbl">Attack</span></button>
            <button class="ak-btn" id="action-defend" data-action="defend" title="Raise guard for the next blow (G / 2)"><span class="btn-key">G</span>${ICONS.defend}<span class="btn-lbl">Defend</span></button>
            <button class="ak-btn" id="action-magic" data-action="magic" title="Cast Ash Bolt at range, 2 MAG (Q / 3)"><span class="btn-key">Q</span>${ICONS.magic}<span class="btn-lbl">Magic <em class="btn-cost">2</em></span></button>
            <button class="ak-btn" id="action-interact" data-action="interact" title="Interact with site (E / Space)"><span class="btn-key">E</span>${ICONS.interact}<span class="btn-lbl">Site</span></button>
            <button class="ak-btn primary" id="action-extract" data-action="extract" title="Extract at settlement walls (X)"><span class="btn-key">X</span>${ICONS.extract}<span class="btn-lbl">Extract</span></button>
          </div>
          <div class="dock-divider" aria-hidden="true"></div>
          <div class="inv-slots" id="inventory"></div>
          <div class="dock-divider util-divider" aria-hidden="true"></div>
          <div class="dock-utils">
            <button type="button" class="util-btn" data-action="help" title="Field Guide (H)">Guide <span class="u-key">H</span></button>
            <button type="button" class="util-btn" id="sound-toggle" data-action="toggle-sound" title="Toggle sound (M)">SFX On</button>
          </div>
        </div>
      </footer>
      <div id="overlay"><div class="modal" id="modal"></div></div>
    `;
    this.overlay = this.root.querySelector('#overlay')!;
    this.modal = this.root.querySelector('#modal')!;
    this.minimap = this.root.querySelector('#minimap')!;
    this.phaseBanner = this.root.querySelector('#phase-banner')!;
    this.bindEvents();
    this.selected = { x: game.state.player.x, y: game.state.player.y };
    this.renderHUD();
    this.showSettlement();
  }

  private bindEvents(): void {
    this.disposers.push(this.game.events.on(EV.STATE_CHANGED, () => {
      this.renderHUD();
      if (this.modalKind === 'settlement') this.renderSettlement();
      if (this.modalKind === 'result') this.renderResult();
    }));
    this.disposers.push(this.game.events.on(EV.MODE_CHANGED, (mode: string) => this.renderMode(mode)));
    this.disposers.push(this.game.events.on(EV.TOAST, (payload: { text: string; kind: string }) => this.toast(payload.text, payload.kind)));
    this.disposers.push(this.game.events.on(EV.PHASE_CHANGED, () => this.showPhaseBanner()));
    this.disposers.push(this.game.events.on(EV.PLAYER_MOVED, (pos: { x: number; y: number }) => {
      this.selected = { x: pos.x, y: pos.y };
      this.renderInfo();
    }));
    this.disposers.push(this.game.events.on(EV.COMBAT_LOG, (text: string) => {
      this.combatLog.push(text);
      if (this.combatLog.length > 4) this.combatLog.shift();
      this.renderInfo();
    }));

    this.minimap.addEventListener('click', (event) => {
      const rect = this.minimap.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = Math.max(0, Math.min(this.game.state.width - 1, Math.floor(((event.clientX - rect.left) / rect.width) * this.game.state.width)));
      const y = Math.max(0, Math.min(this.game.state.height - 1, Math.floor(((event.clientY - rect.top) / rect.height) * this.game.state.height)));
      this.selectTile(x, y);
      if (this.game.mode === 'EXPEDITION' && this.game.canAct()) this.game.moveTo(x, y);
    });

    this.root.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      const button = target.closest('button') as HTMLButtonElement | null;
      if (!button) return;
      const action = button.dataset.action;
      if (action === 'move') {
        const dx = Number(button.dataset.dx);
        const dy = Number(button.dataset.dy);
        if (Number.isFinite(dx) && Number.isFinite(dy)) this.game.movePlayer(dx, dy);
        return;
      }
      if (action === 'attack') this.game.attack();
      if (action === 'defend') this.game.defend();
      if (action === 'magic') this.game.magic();
      if (action === 'interact') this.openInteraction();
      if (action === 'extract') {
        if (this.game.isAtSettlement()) this.showExtraction();
      }
      if (action === 'choice') {
        const poi = button.dataset.poi!;
        const choice = button.dataset.choice!;
        this.closeOverlay();
        this.game.resolvePoiChoice(poi, choice);
        this.renderHUD();
      }
      if (action === 'begin') this.game.startExpedition();
      if (action === 'resume-run') this.game.resumeExpedition();
      if (action === 'select-contract') {
        const cid = button.dataset.contract as ContractId | undefined;
        if (cid && CONTRACTS[cid]) this.game.setContract(cid);
      }
      if (action === 'begin-seed') {
        const input = this.modal.querySelector<HTMLInputElement>('#seed-input');
        const value = Number(input?.value);
        if (!input || input.value.trim() === '' || !Number.isFinite(value)) {
          this.toast('Enter a numeric seed.', 'info');
        } else {
          this.game.startExpedition((Math.floor(Math.abs(value)) || 1) >>> 0);
        }
      }
      if (action === 'upgrade') this.game.upgrade(button.dataset.building as Building);
      if (action === 'equip') this.game.equipArtifact(button.dataset.artifact as ArtifactId);
      if (action === 'help') this.showHelp();
      if (action === 'resume') this.closeOverlay();
      if (action === 'close') this.closeCurrentModal();
      if (action === 'extract-confirm') {
        this.closeOverlay();
        this.game.extract();
      }
      if (action === 'result-settlement') this.game.returnToSettlement();
      if (action === 'toggle-artifact') this.game.toggleArtifact(button.dataset.artifact as ArtifactId);
      if (action === 'toggle-sound') {
        this.audio.toggleMuted();
        this.syncSoundButton();
      }
    });

    window.addEventListener('keydown', this.handleKey);
  }

  private syncSoundButton(): void {
    const btn = this.root.querySelector<HTMLButtonElement>('#sound-toggle');
    if (btn) btn.textContent = this.audio.isMuted ? 'SFX Off' : 'SFX On';
  }

  private handleKey = (event: KeyboardEvent): void => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (key === 'm' && (event.target as HTMLElement | null)?.tagName !== 'INPUT') {
      event.preventDefault();
      this.audio.toggleMuted();
      this.syncSoundButton();
      return;
    }
    if (key === 'escape') {
      event.preventDefault();
      if (this.overlay.classList.contains('show')) {
        if (this.modalKind === 'settlement' || this.modalKind === 'result') return;
        this.closeCurrentModal();
      } else if (this.game.mode === 'EXPEDITION') {
        this.showPause();
      }
      return;
    }
    if (this.overlay.classList.contains('show')) {
      if (this.modalKind === 'poi' && (key === '1' || key === '2')) {
        const idx = key === '1' ? 0 : 1;
        const choices = this.modal.querySelectorAll<HTMLButtonElement>('.choice');
        if (choices[idx]) {
          event.preventDefault();
          choices[idx].click();
          return;
        }
      }
      if (key === 'enter' && (event.target as HTMLElement | null)?.id === 'seed-input') {
        event.preventDefault();
        this.modal.querySelector<HTMLButtonElement>('[data-action="begin-seed"]')?.click();
        return;
      }
      if (key === ' ' || key === 'enter') {
        event.preventDefault();
        const primary = this.modal.querySelector<HTMLButtonElement>('[data-primary="true"]');
        primary?.click();
      }
      return;
    }
    if (this.game.mode !== 'EXPEDITION') return;
    const directions: Record<string, [number, number]> = {
      w: [0, -1], arrowup: [0, -1],
      s: [0, 1], arrowdown: [0, 1],
      a: [-1, 0], arrowleft: [-1, 0],
      d: [1, 0], arrowright: [1, 0],
    };
    if (directions[key]) {
      event.preventDefault();
      const [dx, dy] = directions[key];
      this.game.movePlayer(dx, dy);
      return;
    }
    if (key === 'e' || key === ' ') {
      event.preventDefault();
      this.openInteraction();
      return;
    }
    if (key === 'f' || key === '1') {
      event.preventDefault();
      this.game.attack();
      return;
    }
    if (key === 'g' || key === '2') {
      event.preventDefault();
      this.game.defend();
      return;
    }
    if (key === 'q' || key === '3') {
      event.preventDefault();
      this.game.magic();
      return;
    }
    if (key === 'x' || key === 'r') {
      event.preventDefault();
      if (this.game.isAtSettlement()) this.showExtraction();
      else this.toast('Return to the settlement walls to extract.', 'info');
      return;
    }
    if (key === 'h') {
      event.preventDefault();
      this.showHelp();
    }
  };

  private showPhaseBanner(): void {
    const info = PHASE_INFO[this.game.phase];
    const title = this.phaseBanner.querySelector('#pb-title');
    const sub = this.phaseBanner.querySelector('#pb-sub');
    if (title) title.textContent = info.label;
    if (sub) sub.textContent = info.blurb;
    this.phaseBanner.classList.remove('show');
    // Force reflow so rapid phase jumps replay smoothly
    void this.phaseBanner.offsetWidth;
    this.phaseBanner.classList.add('show');
    if (this.bannerTimer !== null) window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => {
      this.phaseBanner.classList.remove('show');
      this.bannerTimer = null;
    }, 3250);
  }

  private renderMode(mode: string): void {
    this.renderHUD();
    if (mode === 'EXPEDITION') {
      this.closeOverlay();
      this.combatLog = [];
      this.selected = { x: this.game.state.player.x, y: this.game.state.player.y };
    } else if (mode === 'SETTLEMENT') {
      this.showSettlement();
    } else if (mode === 'RESULT') {
      this.renderResult();
    }
  }

  private openModal(kind: ModalKind, html: string): void {
    this.modalKind = kind;
    this.modal.innerHTML = html;
    this.overlay.classList.add('show');
    this.game.setUIBlocked(true);
    this.renderPrompt();
  }

  private closeOverlay(): void {
    this.overlay.classList.remove('show');
    this.modalKind = null;
    this.helpReturn = null;
    this.game.setUIBlocked(false);
    this.renderHUD();
  }

  private closeCurrentModal(): void {
    if (this.modalKind === 'help' && this.helpReturn) {
      const returnTo = this.helpReturn;
      this.helpReturn = null;
      if (returnTo === 'settlement') this.showSettlement();
      else if (returnTo === 'pause') this.showPause();
      else this.closeOverlay();
      return;
    }
    this.closeOverlay();
  }

  private showSettlement(): void {
    this.renderSettlement();
  }

  private renderSettlement(): void {
    const save = this.game.save;
    const buildings = (Object.keys(BUILDING_INFO) as Building[]).map((building) => {
      const info = BUILDING_INFO[building];
      const level = save.upgrades[building];
      const cost = upgradeCost(building, level);
      const disabled = !canUpgrade(save, building) ? 'disabled' : '';
      const label = cost === null ? 'Maxed' : `${cost} Ash`;
      return `<div class="building">
        <div class="building-main">
          <div class="building-emblem" aria-hidden="true">${buildingIcon(building)}</div>
          <div>
            <div class="b-name">${info.name} ${levelPips(level)}</div>
            <div class="b-effect">${info.description} ${info.effect(level)}</div>
          </div>
        </div>
        <button class="ak-btn" data-action="upgrade" data-building="${building}" ${disabled}>${label}</button>
      </div>`;
    }).join('');

    const artifacts = ALL_ARTIFACT_IDS.map((id) => {
      const artifact = ARTIFACTS[id];
      const unlocked = save.unlockedArtifacts.includes(id);
      const equipped = save.equipped.includes(id);
      if (!unlocked) {
        return `<div class="artifact-chip locked" title="Find this relic in towers and shrines">
          <span class="artifact-glyph">${artifact.glyph}</span>
          <span class="artifact-copy"><span class="artifact-name">${artifact.name}</span><span class="artifact-state">Undiscovered</span></span>
        </div>`;
      }
      return `<button class="artifact-chip ${equipped ? 'equipped' : ''}" data-action="equip" data-artifact="${id}" title="${escapeAttr(artifact.description)}">
        <span class="artifact-glyph">${artifact.glyph}</span>
        <span class="artifact-copy"><span class="artifact-name">${artifact.name}</span><span class="artifact-state">${equipped ? 'Equipped' : artifact.rarity}</span></span>
      </button>`;
    }).join('');

    const prevSeed = this.modal.querySelector<HTMLInputElement>('#seed-input')?.value ?? '';
    const d = save.discoveries;
    const totalPoiTypes = Object.values(POIType).length;
    const saved = this.game.getSavedRunSummary();
    const contract = CONTRACTS[this.game.selectedContract];
    const contractTabs = ALL_CONTRACT_IDS.map((cid) => {
      const def = CONTRACTS[cid];
      const active = cid === this.game.selectedContract;
      return `<button type="button" class="contract-tab ${active ? 'active' : ''}" data-action="select-contract" data-contract="${cid}">${def.shortLabel}</button>`;
    }).join('');
    const resumeRow = saved
      ? `<div class="row center"><button class="ak-btn primary" data-action="resume-run" data-primary="true">Resume Expedition</button><button class="ak-btn" data-action="begin">New Expedition</button><button class="ak-btn" data-action="help">Field Guide</button></div>
         <div class="contract-line">Saved run: ${saved.contractName} · Turn ${saved.turn} · Awakening ${saved.awakening}/24 · Seed ${saved.seed}</div>`
      : `<div class="row center"><button class="ak-btn primary" data-action="begin" data-primary="true">Begin Expedition</button><button class="ak-btn" data-action="help">Field Guide</button></div>`;

    this.openModal('settlement', `
      <div class="modal-header">
        <h1 class="hero-title">Ashen Kingdoms</h1>
        <div class="ornament-rule" aria-hidden="true">◆</div>
        <div class="big-sub">A Small Kingdom · A Wide Unknown</div>
        <div class="meta-strip">
          <span><span class="meta-key">Ash</span>${save.ash}</span>
          <span class="meta-sep">·</span>
          <span><span class="meta-key">Fragments</span>${save.fragments}</span>
          <span class="meta-sep">·</span>
          <span><span class="meta-key">Runs</span>${save.expeditionsCompleted}</span>
        </div>
        <div class="discovery-summary">Bestiary ${d.enemyTypes.length}/4 · Sites ${d.poiTypes.length}/${totalPoiTypes} · Clues ${d.clues.length}/4</div>
      </div>
      <h2>Settlement Upgrades <span>Permanent</span></h2>
      <div>${buildings}</div>
      <h2>Relics <span>${save.unlockedArtifacts.length}/${ALL_ARTIFACT_IDS.length} Unlocked · ${save.equipped.length}/3 Equipped</span></h2>
      <div class="artifact-grid compact">${artifacts}</div>
      <h2>Contract <span>+${contract.bonusAsh} Ash</span></h2>
      <div class="contract-tabs">${contractTabs}</div>
      <div class="contract-line">${contract.rumor} — ${contract.objective}</div>
      ${resumeRow}
      <div class="row seed-row">
        <input id="seed-input" type="number" min="1" step="1" placeholder="Optional numeric seed" aria-label="Optional numeric seed" />
        <button class="ak-btn" data-action="begin-seed">Launch Seed</button>
      </div>
    `);

    if (prevSeed) {
      const nextSeed = this.modal.querySelector<HTMLInputElement>('#seed-input');
      if (nextSeed) nextSeed.value = prevSeed;
    }
  }

  private showHelp(): void {
    this.helpReturn = this.modalKind === 'help' ? this.helpReturn : this.modalKind;
    this.openModal('help', `
      <div class="modal-header">
        <h1>Field Guide</h1>
        <div class="ornament-rule" aria-hidden="true">◆</div>
      </div>
      <h2>Explore</h2>
      <p>Move with WASD, arrow keys, or click a reachable tile (or the corner mini-map). Mountain ridges block passage. Your lantern reveals terrain; stepping onto a tile marks it discovered.</p>
      <p>Watch for rising smoke, circling crows, strange lights, and broken trees. Clues are recorded in Field Notes and point toward hidden landmarks.</p>
      <h2>Decide</h2>
      <p>Press E or Space (or click the prompt) near a point of interest. Use 1 / 2 to pick choices swiftly inside site encounters.</p>
      <h2>Survive</h2>
      <p>Walk into or click adjacent enemies to strike. Use F/1 to attack, G/2 to defend, Q/3 to cast ash bolts at range (2 MAG), X at the settlement walls to extract, H for this guide, and M to mute audio.</p>
      <p>The Awakening rises as you move and act. At 24, the Warden stirs—yet extraction at the settlement walls remains possible.</p>
      <div class="row center"><button class="ak-btn primary" data-action="close" data-primary="true">Close</button></div>
    `);
  }

  private showPause(): void {
    this.openModal('pause', `
      <div class="modal-header">
        <h1>Paused</h1>
        <div class="ornament-rule" aria-hidden="true">◆</div>
      </div>
      <p style="text-align:center">The ash settles in silence. Your expedition awaits your return.</p>
      <div class="row center">
        <button class="ak-btn primary" data-action="resume" data-primary="true">Resume</button>
        <button class="ak-btn" data-action="help">Field Guide</button>
      </div>
    `);
  }

  private openInteraction(): void {
    const interaction = this.game.getInteraction();
    if (!interaction) return;
    if (interaction.kind === 'extraction') this.showExtraction();
    else this.showPoi(interaction.poi);
  }

  private showPoi(poi: import('../core/types').PointOfInterest): void {
    if (poi.resolved) {
      this.openModal('poi', `
        <div class="modal-header">
          <h1>${poi.name}</h1>
          <div class="ornament-rule" aria-hidden="true">◆</div>
        </div>
        <p>${poi.description}</p>
        <p class="small">This site has already yielded what remained within.</p>
        <div class="row center"><button class="ak-btn" data-action="close" data-primary="true">Close</button></div>
      `);
      return;
    }
    let choices: { id: string; title: string; description: string; risk?: string }[] = [];
    switch (poi.type) {
      case POIType.AbandonedCamp:
        choices = [
          { id: 'search', title: 'Search the supplies', description: 'Gain herbs and ore. Noise raises Awakening by 2.', risk: 'Noisy' },
          { id: 'aid', title: 'Help the wounded explorer', description: 'Lose 3 HP, gain a herb, and reveal nearby locations.', risk: 'Costs HP' },
        ];
        break;
      case POIType.AncientShrine:
        choices = [
          { id: 'bless', title: 'Accept the blessing', description: 'Receive this shrine\'s artifact. Awakening +3.', risk: 'Awakening +3' },
          { id: 'desolate', title: 'Desolate the altar', description: 'Gain relic and ore, lose 2 HP. Awakening +4.', risk: 'Dangerous' },
        ];
        break;
      case POIType.MonsterDen:
        choices = [
          { id: 'face', title: 'Enter and face the creature', description: 'Engage the den enemy and prepare for combat.', risk: 'Combat' },
          { id: 'leave', title: 'Back away', description: 'Leave the den unresolved and keep exploring.', risk: 'No reward' },
        ];
        break;
      case POIType.ForgottenTower:
        choices = [
          { id: 'search', title: 'Search for the artifact', description: 'Take the tower\'s artifact. Awakening +2.', risk: 'Guarded' },
          { id: 'overview', title: 'Climb for an overview', description: 'Reveal terrain, nearby POIs, and recover 1 MAG. Awakening +1.', risk: 'Recon +1 MAG' },
        ];
        break;
      case POIType.BrokenCaravan:
        choices = [
          { id: 'salvage', title: 'Salvage materials', description: 'Recover ore and a relic from the splintered cart. Awakening +1.', risk: 'Loot' },
          { id: 'repair', title: 'Repair gear and rest', description: 'Restore 6 HP and 2 MAG using spare leather and salve. Awakening +1.', risk: 'Heal' },
        ];
        break;
      case POIType.StrangePortal:
        choices = [
          { id: 'seal', title: 'Seal the rift', description: 'Collapse the tear to calm the land (-3 Awakening) and salvage a relic.', risk: 'Calm -3' },
          { id: 'enter', title: 'Step through the rift', description: 'Claim an artifact and leap to an unvisited site. Awakening +4.', risk: 'Awakening +4' },
        ];
        break;
      case POIType.AncientTemple: {
        const isCartographer = this.game.state.expedition.contractId === 'LOST_CARTOGRAPHER';
        choices = [
          {
            id: 'take',
            title: isCartographer ? 'Take the encrypted ledger' : 'Take the ancient fragment',
            description: isCartographer
              ? 'Complete The Lost Cartographer and reveal nearby sites. Awakening +2.'
              : 'Complete The Hollow Shrine objective. Awakening +3.',
            risk: isCartographer ? 'Awakening +2' : 'Awakening +3',
          },
          { id: 'leave', title: 'Leave it untouched', description: 'Return later; this site remains unresolved.', risk: 'Incomplete' },
        ];
        break;
      }
    }
    const buttons = choices.map((choice, index) => `<button class="choice" data-action="choice" data-poi="${poi.id}" data-choice="${choice.id}" ${index === 0 ? 'data-primary="true"' : ''}>
      <div class="c-head"><span class="c-title"><span class="choice-key">${index + 1}</span>${choice.title}</span>${choice.risk ? `<span class="c-risk">${choice.risk}</span>` : ''}</div>
      <div class="c-desc">${choice.description}</div>
    </button>`).join('');
    this.openModal('poi', `
      <div class="modal-header">
        <h1>${poi.name}</h1>
        <div class="ornament-rule" aria-hidden="true">◆</div>
      </div>
      <p>${poi.description}</p>
      <p class="small">Choose deliberately—bold acts stir the region.</p>
      ${buttons}
      <div class="row center"><button class="ak-btn" data-action="close">Leave</button></div>
    `);
  }

  private showExtraction(): void {
    if (!this.game.isAtSettlement()) return;
    const preview = this.game.getExtractionPreview();
    this.openModal('extraction', `
      <div class="modal-header">
        <h1>Extract Rewards</h1>
        <div class="ornament-rule" aria-hidden="true">◆</div>
      </div>
      <p>The settlement walls stand before you. Returning now secures every relic and resource in your pack.</p>
      <div class="meta-strip">
        <span><span class="meta-key">Ash</span>+${preview.ash}</span>
        <span class="meta-sep">·</span>
        <span><span class="meta-key">Fragment</span>${preview.fragment ? 'Yes' : 'No'}</span>
        <span class="meta-sep">·</span>
        <span><span class="meta-key">Resources</span>${preview.resources}</span>
      </div>
      <p class="small" style="text-align:center">Discoveries kept: ${preview.knowledge} · Unsecured artifacts: ${preview.artifacts.length}</p>
      <div class="row center">
        <button class="ak-btn primary" data-action="extract-confirm" data-primary="true">Secure & Return</button>
        <button class="ak-btn" data-action="close">Not Yet</button>
      </div>
    `);
  }

  private renderResult(): void {
    const result = this.game.result;
    if (!result) return;
    const secured = result.artifactsSecured.map((id) => ARTIFACTS[id].name).join(', ') || 'None new';
    const lost = result.artifactsLost.map((id) => ARTIFACTS[id].name).join(', ') || 'None';
    this.openModal('result', `
      <div class="modal-header">
        <h1 class="${result.success ? '' : 'danger-title'}">${result.success ? 'Expedition Complete' : 'The Wanderer Falls'}</h1>
        <div class="ornament-rule" aria-hidden="true">◆</div>
      </div>
      <p style="text-align:center">${result.message}</p>
      <h2>Recovered</h2>
      <div class="meta-strip left">
        <span><span class="meta-key">Ash</span>+${result.ashGained}</span>
        <span class="meta-sep">·</span>
        <span><span class="meta-key">Fragment</span>${result.fragment ? 'Secured' : 'Lost'}</span>
        <span class="meta-sep">·</span>
        <span><span class="meta-key">Resources</span>${result.resourcesSecured}</span>
      </div>
      <p class="small">Artifacts secured: ${secured}</p>
      <h2>What Remains</h2>
      <p class="small">Field notes and permanent upgrades endure. ${result.success ? '' : `Lost artifacts: ${lost}. Lost resources: ${result.resourcesLost}.`}</p>
      <div class="row center">
        <button class="ak-btn primary" data-action="result-settlement" data-primary="true">Return to Settlement</button>
        <button class="ak-btn" data-action="begin">New Expedition</button>
      </div>
    `);
  }

  private toast(text: string, kind: string): void {
    const layer = this.root.querySelector('#toast-layer')!;
    const element = document.createElement('div');
    element.className = `toast ${kind === 'phase' ? 'phase' : ''}`;
    element.textContent = text;
    layer.appendChild(element);
    while (layer.children.length > 4) layer.firstElementChild?.remove();
    window.setTimeout(() => element.remove(), 3600);
  }

  selectTile(x: number, y: number): void {
    this.selected = { x, y };
    this.renderInfo();
  }

  private renderMinimap(): void {
    const ctx = this.minimap.getContext('2d');
    if (!ctx) return;
    const state = this.game.state;
    if (this.minimap.width !== state.width || this.minimap.height !== state.height) {
      this.minimap.width = state.width;
      this.minimap.height = state.height;
    }
    ctx.fillStyle = '#0C100E';
    ctx.fillRect(0, 0, state.width, state.height);

    for (const tile of state.tiles) {
      if (tile.explored === FogState.Unknown) continue;
      if (tile.explored === FogState.Revealed) {
        ctx.fillStyle = tile.terrain === Terrain.Mountain ? '#1B211D' : '#253129';
      } else {
        switch (tile.terrain) {
          case Terrain.Forest: ctx.fillStyle = tile.visible ? '#3F5841' : '#2C3D2F'; break;
          case Terrain.Mountain: ctx.fillStyle = '#4E564F'; break;
          case Terrain.Swamp: ctx.fillStyle = tile.visible ? '#2F463B' : '#22332B'; break;
          case Terrain.Road: ctx.fillStyle = tile.visible ? '#8C7E5A' : '#5E563E'; break;
          case Terrain.Settlement: ctx.fillStyle = '#D88D56'; break;
        }
      }
      ctx.fillRect(tile.x, tile.y, 1, 1);
    }

    // Discovered POIs
    for (const poi of state.pois) {
      if (poi.state === 'UNDISCOVERED') continue;
      if (poi.resolved) ctx.fillStyle = '#768075';
      else if (poi.type === POIType.AncientTemple) ctx.fillStyle = '#ECE3C8';
      else ctx.fillStyle = '#D88D56';
      ctx.fillRect(poi.x, poi.y, 1, 1);
    }

    // Visible enemies
    ctx.fillStyle = '#C97856';
    for (const enemy of state.enemies) {
      const tile = tileAt(state, enemy.x, enemy.y);
      if (tile?.visible) ctx.fillRect(enemy.x, enemy.y, 1, 1);
    }

    // The Wanderer beacon
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(state.player.x, state.player.y, 1, 1);
  }

  private renderHUD(): void {
    const state = this.game.state;
    const player = state.player;
    this.root.dataset.phase = this.game.phase;

    const setBar = (id: string, textId: string, value: number, max: number): void => {
      const fill = this.root.querySelector<HTMLElement>(`#${id}`);
      const text = this.root.querySelector<HTMLElement>(`#${textId}`);
      if (fill) fill.style.width = `${Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100))}%`;
      if (text) text.textContent = `${value} / ${max}`;
    };
    setBar('hp-fill', 'hp-text', player.hp, player.maxHp);
    setBar('mana-fill', 'mana-text', player.mana, player.maxMana);
    setBar('awaken-fill', 'awaken-text', state.awakening, 24);

    // Update 24-tick Awakening timeline ruler
    const ticks = this.root.querySelectorAll<HTMLElement>('#awaken-track .aw-tick');
    ticks.forEach((tick, idx) => {
      const n = idx + 1;
      tick.classList.remove('lit-olive', 'lit-dust', 'lit-ember', 'lit-rust');
      if (n <= state.awakening) {
        if (n <= 6) tick.classList.add('lit-olive');
        else if (n <= 12) tick.classList.add('lit-dust');
        else if (n <= 18) tick.classList.add('lit-ember');
        else tick.classList.add('lit-rust');
      }
    });
    const marker = this.root.querySelector<HTMLElement>('#awaken-marker');
    if (marker) {
      const pct = Math.max(0, Math.min(100, (state.awakening / 24) * 100));
      marker.style.left = `${pct}%`;
    }

    // Low HP / Shielded status cue (color + explicit label)
    const lowHp = player.hp / Math.max(1, player.maxHp) <= 0.35;
    const tl = this.root.querySelector<HTMLElement>('#hud-topleft');
    if (tl) tl.dataset.lowHp = lowHp ? 'true' : 'false';
    const flag = this.root.querySelector<HTMLElement>('#player-flag');
    if (flag) {
      if (lowHp) {
        flag.textContent = 'LOW HP';
        flag.className = 'title-flag danger';
      } else if (player.defending) {
        flag.textContent = 'GUARD';
        flag.className = 'title-flag';
      } else {
        flag.textContent = '';
        flag.className = 'title-flag';
      }
    }

    const stats = this.root.querySelector('#player-stats');
    if (stats) {
      stats.innerHTML =
        `<div class="stat-chip atk"><span class="sc-ico">${ICONS.swordPx}</span><span class="sc-val">${player.attack}</span><span class="sc-lbl">ATK</span></div>` +
        `<div class="stat-chip def"><span class="sc-ico">${ICONS.shieldPx}</span><span class="sc-val">${player.defense}</span><span class="sc-lbl">DEF</span></div>` +
        `<div class="stat-chip mag"><span class="sc-ico">${ICONS.sparkPx}</span><span class="sc-val">${player.magic}</span><span class="sc-lbl">MAG</span></div>`;
    }
    const phase = this.root.querySelector('#phase-name');
    if (phase) {
      const info = PHASE_INFO[this.game.phase];
      phase.textContent = info.label;
      phase.className = `phase-name phase-${this.game.phase}`;
    }
    const meta = this.root.querySelector('#expedition-meta');
    if (meta) {
      const interval = awakenInterval(player);
      const nextIn = interval - (player.turnsOutside % interval);
      meta.textContent = `T${state.turn} · +1 in ${nextIn}t · #${state.seed}`;
    }

    const progress = this.root.querySelector('#expedition-progress');
    if (progress) {
      const foundPois = state.pois.filter((p) => p.state !== 'UNDISCOVERED').length;
      const foundClues = state.clues.filter((c) => c.discovered).length;
      progress.textContent = `SITES ${foundPois}/${state.pois.length} · CLUES ${foundClues}`;
    }

    const canAct = this.game.canAct();
    const hasAdjEnemy = Boolean(nearestEnemy(state, 1));
    const hasRangedEnemy = Boolean(nearestEnemy(state, 4, true));
    const atSettlement = this.game.isAtSettlement();
    const hasLoot = player.hasFragment || player.inventory.length > 0;

    const attack = this.root.querySelector<HTMLButtonElement>('#action-attack');
    const defend = this.root.querySelector<HTMLButtonElement>('#action-defend');
    const magic = this.root.querySelector<HTMLButtonElement>('#action-magic');
    const interact = this.root.querySelector<HTMLButtonElement>('#action-interact');
    const extract = this.root.querySelector<HTMLButtonElement>('#action-extract');
    if (attack) {
      attack.disabled = !canAct || !hasAdjEnemy;
      attack.classList.toggle('ready-hot', canAct && hasAdjEnemy);
    }
    if (defend) defend.disabled = !canAct;
    if (magic) {
      const ready = canAct && player.mana >= 2 && hasRangedEnemy;
      magic.disabled = !ready;
      magic.classList.toggle('ready-hot', ready);
    }
    if (interact) interact.disabled = !canAct || !this.game.getInteraction();
    if (extract) {
      extract.disabled = !canAct || !atSettlement;
      extract.classList.toggle('ready-extract', canAct && atSettlement && hasLoot);
    }

    this.renderMinimap();
    this.renderInventory();
    this.renderNotes();
    this.renderInfo();
    this.renderPrompt();
    this.renderCompass();
  }

  private renderInventory(): void {
    const container = this.root.querySelector('#inventory');
    if (!container) return;
    const player = this.game.state.player;
    const owned = this.game.getInventoryArtifactIds();
    const slots: string[] = [];
    for (const id of owned) {
      const artifact = ARTIFACTS[id];
      const equipped = player.artifacts.includes(id);
      const rarityClass = `rarity-${artifact.rarity.toLowerCase()}`;
      const tip = escapeAttr(`${artifact.name} — ${artifact.description}`);
      slots.push(`<button class="inv-slot ${equipped ? 'has-fragment' : rarityClass}" data-action="toggle-artifact" data-artifact="${id}" data-tooltip="${tip}" aria-label="${escapeAttr(artifact.name)}">${artifact.glyph}<span class="tag">${equipped ? 'ON' : 'BAG'}</span></button>`);
    }
    for (let i = owned.length; i < 3; i++) slots.push('<span class="inv-slot empty" aria-hidden="true">·</span>');
    if (player.hasFragment) slots.push('<span class="inv-slot has-fragment" data-tooltip="Ancient Fragment — extract at the settlement to secure it">✦</span>');
    const resources = player.inventory.filter((item) => item.kind === 'RESOURCE').length;
    if (resources) slots.push(`<span class="inv-slot" data-tooltip="${resources} unsecured resource${resources === 1 ? '' : 's'} carried in your pack">◆<span class="tag">${resources}</span></span>`);
    container.innerHTML = slots.join('');
  }

  private renderNotes(): void {
    const container = this.root.querySelector('#notes-list');
    if (!container) return;
    const notes = this.game.getFieldNotes();
    if (!notes.length) {
      container.innerHTML = '<div class="subtle">No notes yet. Follow smoke, crows, lights, and broken trees.</div>';
      return;
    }
    const prefix = `${this.game.state.seed}:`;
    const current = notes.filter((n) => n.id.startsWith(prefix)).slice().reverse();
    const archive = notes.filter((n) => !n.id.startsWith(prefix)).slice().reverse();
    const renderNote = (note: (typeof notes)[number], archived: boolean): string =>
      `<div class="note ${archived ? 'archived' : ''}"><div class="meta">${clueIcon(note.type)}<span>${note.type.replace(/_/g, ' ')} · ${note.x},${note.y}</span></div>${note.text}</div>`;
    const parts: string[] = [];
    if (current.length) {
      parts.push(`<div class="notes-group-label">This Run · ${current.length}</div>`);
      parts.push(...current.map((n) => renderNote(n, false)));
    }
    if (archive.length) {
      parts.push(`<div class="notes-group-label">Archive · ${archive.length}</div>`);
      parts.push(...archive.map((n) => renderNote(n, true)));
    }
    container.innerHTML = parts.join('');
  }

  private renderInfo(): void {
    const container = this.root.querySelector('#tile-info');
    if (!container) return;
    const state: GameState = this.game.state;
    const tile = tileAt(state, this.selected.x, this.selected.y);
    if (!tile) {
      container.innerHTML = '<span class="subtle">Click a tile to survey it.</span>';
      return;
    }
    const poi = state.pois.find((p) => p.x === tile.x && p.y === tile.y && p.state !== 'UNDISCOVERED');
    const clue = state.clues.find((c) => c.x === tile.x && c.y === tile.y && c.discovered);
    const enemy = state.enemies.find((e) => e.x === tile.x && e.y === tile.y && tile.visible)
      ?? nearestEnemy(state, 1);
    const lines = tile.explored === FogState.Unknown
      ? [
        '<div class="pi-name">Uncharted</div>',
        '<div class="pi-meta">Beyond lantern range</div>',
      ]
      : [
        `<div class="pi-name">${poi?.name ?? tile.terrain.replace(/_/g, ' ')}</div>`,
        `<div class="pi-meta">${tile.explored} · Danger ${tile.danger}/3${tile.resource && !tile.resource.taken ? ` · ${tile.resource.type}` : ''}</div>`,
      ];
    if (poi) lines.push(`<div class="pi-desc">${poi.description}</div>`);
    if (clue) lines.push(`<div class="pi-desc">${clue.text}</div>`);
    if (enemy) {
      const portrait = actorPortraitDataUrl(enemy.type, 0);
      const hpPct = Math.max(4, Math.round((enemy.hp / Math.max(1, enemy.maxHp)) * 100));
      const dmg = expectedEnemyDamage(state, enemy, this.game.save.upgrades);
      const intentText = enemy.intent && enemy.intent.action !== 'MOVE'
        ? `${intentLabel(enemy)} · ${dmg > 0 ? `~${dmg} dmg` : 'Blocked'}`
        : intentLabel(enemy);
      const enemyName = enemy.isContractTarget ? 'Bone Stag (Target)' : enemy.type.replace(/_/g, ' ');
      lines.push(`
        <div class="pi-enemy-card">
          <div class="pi-portrait-frame">
            <img class="pi-portrait" src="${portrait}" alt="${enemyName}" />
          </div>
          <div class="pi-enemy-body">
            <div class="pi-enemy-title">${enemyName}</div>
            <div class="pi-enemy-bar"><span style="width:${hpPct}%"></span></div>
            <div class="pi-enemy-stats">HP ${enemy.hp}/${enemy.maxHp} · ATK ${enemy.attack}</div>
            <div class="pi-enemy-intent">${intentText}</div>
          </div>
        </div>
      `);
    }
    container.innerHTML = lines.join('');
    const log = this.root.querySelector<HTMLElement>('#combat-log');
    if (log) {
      log.innerHTML = this.combatLog.slice(-3).map((line) => `<div>${line}</div>`).join('');
      log.style.display = this.combatLog.length ? 'block' : 'none';
    }
  }

  private renderPrompt(): void {
    const prompt = this.root.querySelector<HTMLElement>('#interact-prompt');
    if (!prompt) return;
    const interaction = this.game.getInteraction();
    if (!interaction || this.overlay.classList.contains('show')) {
      prompt.style.display = 'none';
      return;
    }
    prompt.style.display = 'block';
    prompt.innerHTML = interaction.kind === 'extraction'
      ? '<b>E</b> Extract Rewards'
      : `<b>E</b> ${interaction.poi.resolved ? 'Review' : 'Investigate'} ${interaction.poi.name}`;
  }

  private renderCompass(): void {
    const compass = this.root.querySelector<HTMLElement>('#compass');
    if (!compass) return;
    const target = compassTarget(this.game.state.player, this.game.state.pois);
    if (!target || this.game.mode !== 'EXPEDITION') {
      compass.classList.remove('show');
      return;
    }
    compass.classList.add('show');
    const dx = target.x - this.game.state.player.x;
    const dy = target.y - this.game.state.player.y;
    const arrow = this.root.querySelector<HTMLElement>('#compass-arrow');
    if (arrow) arrow.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
    const distance = this.root.querySelector<HTMLElement>('#compass-dist');
    if (distance) distance.textContent = `${Math.abs(dx) + Math.abs(dy)} tiles`;
  }

  destroy(): void {
    if (this.bannerTimer !== null) window.clearTimeout(this.bannerTimer);
    window.removeEventListener('keydown', this.handleKey);
    for (const dispose of this.disposers) dispose();
    this.disposers = [];
  }
}
