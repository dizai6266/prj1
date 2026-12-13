import { HeroId } from '../types';

type WebkitWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

class SoundFXClass {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastShootTime = 0;
  private lastHitTime = 0;
  private lastGateTickTime = 0;

  public init(): void {
    const AudioCtor = window.AudioContext || (window as WebkitWindow).webkitAudioContext;
    if (!AudioCtor) return;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtor();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'sine',
    vol = 0.1,
    delay = 0
  ): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  public playShoot(heroType: HeroId): void {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (t - this.lastShootTime < 0.055) return;
    this.lastShootTime = t;

    if (heroType === 'agent') {
      this.tone(1250, 320, 0.09, 'sawtooth', 0.07);
    } else if (heroType === 'devil') {
      this.tone(340, 140, 0.11, 'triangle', 0.09);
    } else if (heroType === 'wizard') {
      this.tone(680, 980, 0.09, 'sine', 0.07);
    } else if (heroType === 'angel') {
      this.tone(880, 1180, 0.08, 'triangle', 0.06);
    } else {
      this.tone(580, 260, 0.065, 'triangle', 0.06);
    }
  }

  public playHit(): void {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (t - this.lastHitTime < 0.045) return;
    this.lastHitTime = t;
    this.tone(210, 95, 0.045, 'square', 0.04);
  }

  public playGateTick(val: number): void {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (t - this.lastGateTickTime < 0.05) return;
    this.lastGateTickTime = t;
    const pitch = Math.min(1200, Math.max(300, 520 + val * 28));
    this.tone(pitch, pitch * 1.18, 0.06, 'sine', 0.07);
  }

  public playGateCollect(isGood: boolean): void {
    this.init();
    if (isGood) {
      this.tone(523.25, 523.25, 0.09, 'triangle', 0.12, 0);
      this.tone(659.25, 659.25, 0.09, 'triangle', 0.12, 0.07);
      this.tone(783.99, 1046.5, 0.18, 'triangle', 0.14, 0.14);
    } else {
      this.tone(240, 130, 0.22, 'sawtooth', 0.12, 0);
    }
  }

  public playBarrelBreak(): void {
    this.init();
    this.tone(180, 70, 0.12, 'square', 0.11, 0);
    this.tone(587.33, 880, 0.14, 'triangle', 0.13, 0.05);
    this.tone(880, 1174.66, 0.18, 'triangle', 0.13, 0.13);
  }

  public playShieldPulse(): void {
    this.init();
    this.tone(660, 990, 0.22, 'sine', 0.09, 0);
    this.tone(990, 1320, 0.25, 'sine', 0.07, 0.08);
  }

  public playLightning(): void {
    if (this.muted || !this.ctx) return;
    this.tone(920, 280, 0.08, 'sawtooth', 0.06);
  }

  public playFrogLost(): void {
    this.init();
    this.tone(320, 110, 0.16, 'sawtooth', 0.11);
  }

  public playCoin(): void {
    this.init();
    this.tone(987.77, 1318.5, 0.1, 'sine', 0.07);
  }

  public playUpgrade(): void {
    this.init();
    this.tone(523.25, 659.25, 0.09, 'triangle', 0.11, 0);
    this.tone(659.25, 1046.5, 0.18, 'triangle', 0.13, 0.08);
  }

  public playBossWarning(): void {
    this.init();
    for (let i = 0; i < 3; i++) {
      this.tone(440, 220, 0.24, 'sawtooth', 0.11, i * 0.3);
      this.tone(220, 440, 0.2, 'sawtooth', 0.09, i * 0.3 + 0.12);
    }
  }

  public playVictory(): void {
    this.init();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i++) {
      this.tone(notes[i], notes[i], 0.16, 'triangle', 0.13, i * 0.11);
    }
    this.tone(1046.5, 1318.5, 0.35, 'triangle', 0.15, 0.45);
  }

  public playDefeat(): void {
    this.init();
    const notes = [392, 349.23, 311.13, 261.63];
    for (let i = 0; i < notes.length; i++) {
      this.tone(notes[i], notes[i] * 0.94, 0.2, 'sawtooth', 0.1, i * 0.16);
    }
  }

  public playClick(): void {
    this.init();
    this.tone(700, 900, 0.045, 'sine', 0.06);
  }
}

export const SoundFX = new SoundFXClass();
