import './style.css';
import { EV } from './core/events';
import { AudioBus } from './game/Audio';
import { Game } from './game/Game';
import { GameRenderer } from './gfx/Renderer';
import { UIClass } from './ui/UIClass';

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
const uiRoot = document.querySelector<HTMLElement>('#ui-root');
if (!canvas || !uiRoot) throw new Error('ASHEN KINGDOMS could not find its canvas or UI root.');

const game = new Game();
const audio = new AudioBus();
const ui = new UIClass(game, uiRoot, audio);
const renderer = new GameRenderer(canvas, game, (x, y) => ui.selectTile(x, y));

// Browsers require a user gesture before audio can start. Visual feedback is
// always present, even when the context is unavailable or still suspended.
const unlockAudio = () => audio.unlock();
window.addEventListener('pointerdown', unlockAudio, { once: true });
window.addEventListener('keydown', unlockAudio, { once: true });
game.events.on(EV.PLAYER_MOVED, () => audio.play('move'));
game.events.on(EV.CLUE_FOUND, () => audio.play('discover'));
game.events.on(EV.POI_DISCOVERED, () => audio.play('discover'));
game.events.on(EV.ARTIFACT_GAINED, () => audio.play('reward'));
game.events.on(EV.RESOURCE_FOUND, () => audio.play('reward'));
game.events.on(EV.DAMAGE, () => audio.play('damage'));
game.events.on(EV.PHASE_CHANGED, () => audio.play('phase'));
game.events.on(EV.EXPEDITION_END, (result: { success: boolean }) => audio.play(result.success ? 'extract' : 'damage'));

// Keep the objects alive for the lifetime of the page. Vite's full reload
// disposes them naturally; this also makes the ownership explicit.
void renderer;
void ui;
