// ============================================================
// Optional procedural audio. No files, network requests, or assets.
// The game remains fully playable if WebAudio is unavailable.
// ============================================================

export type SoundName = 'move' | 'discover' | 'reward' | 'damage' | 'phase' | 'extract';

type AudioContextConstructor = new () => AudioContext;

export class AudioBus {
  private context: AudioContext | null = null;
  private muted = false;

  unlock(): void {
    if (this.muted) return;
    try {
      if (!this.context) {
        const scope = window as typeof window & { webkitAudioContext?: AudioContextConstructor };
        const Constructor = window.AudioContext ?? scope.webkitAudioContext;
        if (!Constructor) return;
        this.context = new Constructor();
      }
      if (this.context.state === 'suspended') void this.context.resume().catch(() => undefined);
    } catch {
      this.context = null;
    }
  }

  toggleMuted(): boolean {
    this.muted = !this.muted;
    if (!this.muted) this.unlock();
    return this.muted;
  }

  get isMuted(): boolean {
    return this.muted;
  }

  play(name: SoundName): void {
    if (this.muted) return;
    try {
      this.unlock();
      const context = this.context;
      if (!context || context.state !== 'running') return;
      const now = context.currentTime;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const frequencies: Record<SoundName, number> = {
        move: 180,
        discover: 420,
        reward: 620,
        damage: 110,
        phase: 72,
        extract: 520,
      };
      oscillator.type = name === 'damage' || name === 'phase' ? 'sawtooth' : 'square';
      oscillator.frequency.setValueAtTime(frequencies[name], now);
      if (name === 'reward' || name === 'extract') oscillator.frequency.exponentialRampToValueAtTime(frequencies[name] * 1.5, now + 0.12);
      gain.gain.setValueAtTime(0.018, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (name === 'phase' ? 0.35 : 0.16));
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(now);
      oscillator.stop(now + (name === 'phase' ? 0.36 : 0.17));
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
    } catch {
      // Visual feedback is the fallback; audio must never block gameplay.
    }
  }
}
