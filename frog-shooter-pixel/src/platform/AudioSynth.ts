import { HeroId } from '../config/schema';
import { SfxKind } from './IPlatformAdapter';

/**
 * 严格节流的跨端 WebAudio 合成音效器（内置全音效独立冷却锁，彻底杜绝满屏清怪振荡器爆炸）
 */
export class AudioSynth {
  private ctx: AudioContext | null = null;
  private muted = false;
  private readonly cooldowns: Partial<Record<SfxKind, number>> = {};

  constructor(private readonly createCtxFn: () => AudioContext | null) {}

  public unlock(): void {
    if (!this.ctx) {
      try {
        this.ctx = this.createCtxFn();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public suspend(): void {
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend();
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    vol: number,
    delay = 0
  ): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  public play(kind: SfxKind, heroId: HeroId = 'basic', pitchVal = 0): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const nowMs = performance.now();
    const minGapMs: Partial<Record<SfxKind, number>> = {
      shoot: 58,
      hit: 48,
      coin: 65,
      lightning: 70,
      gate_tick: 52
    };
    const gap = minGapMs[kind] ?? 0;
    if (gap > 0 && nowMs - (this.cooldowns[kind] ?? 0) < gap) {
      return;
    }
    this.cooldowns[kind] = nowMs;

    switch (kind) {
      case 'shoot':
        if (heroId === 'agent') this.tone(1220, 310, 0.08, 'sawtooth', 0.065);
        else if (heroId === 'devil') this.tone(330, 140, 0.1, 'triangle', 0.085);
        else if (heroId === 'wizard') this.tone(680, 960, 0.085, 'sine', 0.065);
        else if (heroId === 'angel') this.tone(860, 1150, 0.075, 'triangle', 0.055);
        else this.tone(560, 250, 0.06, 'square', 0.05);
        break;
      case 'hit':
        this.tone(200, 90, 0.04, 'square', 0.038);
        break;
      case 'gate_tick': {
        const p = Math.min(1200, Math.max(300, 520 + pitchVal * 30));
        this.tone(p, p * 1.18, 0.055, 'sine', 0.07);
        break;
      }
      case 'gate_good':
        this.tone(523.25, 523.25, 0.08, 'triangle', 0.11, 0);
        this.tone(659.25, 659.25, 0.08, 'triangle', 0.11, 0.07);
        this.tone(783.99, 1046.5, 0.16, 'triangle', 0.13, 0.14);
        break;
      case 'gate_bad':
        this.tone(240, 125, 0.2, 'sawtooth', 0.11);
        break;
      case 'barrel_break':
        this.tone(180, 70, 0.11, 'square', 0.1, 0);
        this.tone(587.33, 880, 0.13, 'triangle', 0.12, 0.05);
        this.tone(880, 1174.66, 0.16, 'triangle', 0.12, 0.12);
        break;
      case 'shield':
        this.tone(660, 990, 0.2, 'sine', 0.08, 0);
        this.tone(990, 1320, 0.22, 'sine', 0.07, 0.08);
        break;
      case 'lightning':
        this.tone(920, 280, 0.075, 'sawtooth', 0.055);
        break;
      case 'hurt':
        this.tone(320, 108, 0.15, 'sawtooth', 0.11);
        break;
      case 'coin':
        this.tone(987.77, 1318.5, 0.09, 'sine', 0.065);
        break;
      case 'upgrade':
        this.tone(523.25, 659.25, 0.08, 'triangle', 0.1, 0);
        this.tone(659.25, 1046.5, 0.16, 'triangle', 0.12, 0.08);
        break;
      case 'boss_warn':
        for (let i = 0; i < 3; i++) {
          this.tone(440, 220, 0.22, 'sawtooth', 0.1, i * 0.28);
          this.tone(220, 440, 0.18, 'sawtooth', 0.08, i * 0.28 + 0.11);
        }
        break;
      case 'victory':
        [523.25, 659.25, 783.99, 1046.5].forEach((n, idx) =>
          this.tone(n, n, 0.15, 'triangle', 0.12, idx * 0.1)
        );
        this.tone(1046.5, 1318.5, 0.32, 'triangle', 0.14, 0.42);
        break;
      case 'defeat':
        [392, 349.23, 311.13, 261.63].forEach((n, idx) =>
          this.tone(n, n * 0.94, 0.18, 'sawtooth', 0.095, idx * 0.15)
        );
        break;
      case 'click':
        this.tone(720, 920, 0.04, 'sine', 0.055);
        break;
    }
  }
}
