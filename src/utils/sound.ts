// Procedural Web Audio API sound effects (zero external assets)

const MUTE_KEY = 'reellines_muted_v1';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === 'true';
    } catch {
      this.muted = false;
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    try {
      localStorage.setItem(MUTE_KEY, String(mute));
    } catch {
      // ignore storage errors
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.12,
    delay = 0
  ) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playTick(urgent = false) {
    this.playTone(urgent ? 980 : 720, 0.045, 'triangle', urgent ? 0.08 : 0.04);
  }

  public playHint() {
    this.playTone(523.25, 0.14, 'sine', 0.09, 0);
    this.playTone(659.25, 0.18, 'sine', 0.08, 0.07);
  }

  public playCorrect() {
    // Warm major triad chime
    this.playTone(523.25, 0.18, 'triangle', 0.12, 0);
    this.playTone(659.25, 0.2, 'triangle', 0.12, 0.07);
    this.playTone(783.99, 0.28, 'triangle', 0.14, 0.14);
    this.playTone(1046.5, 0.36, 'sine', 0.1, 0.21);
  }

  public playWrong() {
    this.playTone(210, 0.18, 'sawtooth', 0.07, 0);
    this.playTone(155, 0.26, 'triangle', 0.09, 0.1);
  }

  public playStart() {
    this.playTone(392, 0.14, 'triangle', 0.1, 0);
    this.playTone(523.25, 0.22, 'triangle', 0.12, 0.08);
  }

  public playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.32, 'triangle', 0.12, idx * 0.09);
    });
  }
}

export const sound = new SoundEngine();
