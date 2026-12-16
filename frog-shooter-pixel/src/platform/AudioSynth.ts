import { HeroId } from '../config/schema';
import { UltimateMemeId } from '../core/economy/MetaProgression';
import { BgmTrack, SfxKind } from './IPlatformAdapter';

// MIDI note number -> Hz helper (0 = rest)
function midiHz(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

interface BgmPattern {
  bpm: number;
  stepsPerBeat: number;
  lead: readonly number[];
  leadWave: OscillatorType;
  leadVol: number;
  arp: readonly number[];
  arpVol: number;
  bass: readonly number[];
  bassVol: number;
  drums: readonly (0 | 1 | 2 | 3)[]; // 1=kick, 2=snare, 3=hihat
}

// 8 Distinct Original 16-Bit Chiptune BGM Loops (per-scene, per-chapter & Boss Rush; 0 external MB!)
const BGM_PATTERNS: Record<Exclude<BgmTrack, 'none'>, BgmPattern> = {
  // 1) 主页出击: Cheerful bouncy pond-adventure chiptune in C major
  lobby: {
    bpm: 118,
    stepsPerBeat: 2,
    leadWave: 'square',
    leadVol: 0.036,
    lead: [
      72, 0, 76, 79, 84, 0, 79, 76,
      74, 0, 77, 81, 79, 0, 76, 0,
      72, 74, 76, 79, 81, 0, 84, 81,
      79, 0, 76, 74, 72, 0, 0, 0
    ],
    arpVol: 0.018,
    arp: [
      60, 64, 67, 64, 60, 64, 67, 64,
      62, 65, 69, 65, 67, 71, 74, 71,
      60, 64, 67, 64, 65, 69, 72, 69,
      67, 71, 74, 71, 60, 64, 67, 0
    ],
    bassVol: 0.044,
    bass: [
      48, 0, 55, 0, 48, 0, 55, 0,
      50, 0, 57, 0, 55, 0, 50, 0,
      48, 0, 52, 0, 53, 0, 57, 0,
      55, 0, 50, 0, 48, 0, 55, 0
    ],
    drums: [
      1, 3, 2, 3, 1, 3, 2, 3,
      1, 3, 2, 3, 1, 3, 2, 2,
      1, 3, 2, 3, 1, 3, 2, 3,
      1, 3, 2, 3, 1, 2, 3, 3
    ]
  },

  // 2) 旱獭全谱: Playful cozy music-box gallery theme in F major
  codex: {
    bpm: 106,
    stepsPerBeat: 2,
    leadWave: 'triangle',
    leadVol: 0.048,
    lead: [
      77, 0, 81, 0, 84, 81, 79, 0,
      74, 0, 77, 79, 81, 0, 0, 0,
      86, 0, 84, 81, 79, 0, 77, 74,
      76, 79, 81, 79, 77, 0, 0, 0
    ],
    arpVol: 0.02,
    arp: [
      65, 69, 72, 69, 65, 69, 72, 69,
      62, 65, 69, 65, 65, 69, 72, 69,
      70, 74, 77, 74, 65, 69, 72, 69,
      60, 64, 67, 70, 65, 69, 72, 0
    ],
    bassVol: 0.04,
    bass: [
      53, 0, 48, 0, 53, 0, 48, 0,
      50, 0, 45, 0, 53, 0, 48, 0,
      46, 0, 53, 0, 53, 0, 48, 0,
      48, 0, 52, 0, 53, 0, 0, 0
    ],
    drums: [
      1, 0, 3, 0, 2, 0, 3, 0,
      1, 0, 3, 0, 2, 0, 3, 3,
      1, 0, 3, 0, 2, 0, 3, 0,
      1, 0, 3, 0, 2, 3, 0, 0
    ]
  },

  // 3) 兵工厂 & 科技实验室: Upbeat workshop / cyber-forge groove in A minor
  armory: {
    bpm: 124,
    stepsPerBeat: 2,
    leadWave: 'square',
    leadVol: 0.034,
    lead: [
      69, 0, 72, 76, 79, 0, 76, 72,
      74, 0, 76, 74, 72, 0, 71, 0,
      69, 72, 76, 81, 79, 0, 76, 74,
      76, 0, 72, 71, 69, 0, 0, 0
    ],
    arpVol: 0.02,
    arp: [
      57, 60, 64, 60, 57, 60, 64, 60,
      62, 65, 69, 65, 64, 68, 71, 68,
      57, 60, 64, 69, 60, 64, 67, 64,
      62, 65, 69, 64, 57, 60, 64, 0
    ],
    bassVol: 0.048,
    bass: [
      45, 45, 52, 45, 45, 45, 52, 48,
      50, 50, 57, 50, 52, 52, 56, 52,
      45, 45, 52, 45, 48, 48, 55, 48,
      50, 50, 52, 52, 45, 45, 52, 0
    ],
    drums: [
      1, 3, 2, 3, 1, 3, 2, 1,
      1, 3, 2, 3, 1, 2, 2, 3,
      1, 3, 2, 3, 1, 3, 2, 1,
      1, 3, 2, 2, 1, 2, 3, 3
    ]
  },

  // 4) 第1–3章（荷塘/夜市/火山）: Bright upbeat arcade shooter theme in G major
  battle_early: {
    bpm: 140,
    stepsPerBeat: 2,
    leadWave: 'square',
    leadVol: 0.042,
    lead: [
      79, 0, 83, 86, 91, 0, 86, 83,
      84, 83, 81, 0, 79, 76, 79, 0,
      74, 0, 79, 83, 86, 0, 84, 81,
      83, 0, 81, 78, 79, 0, 0, 0
    ],
    arpVol: 0.02,
    arp: [
      67, 71, 74, 71, 67, 71, 74, 79,
      60, 64, 67, 64, 67, 71, 74, 71,
      62, 66, 69, 66, 67, 71, 74, 71,
      62, 66, 69, 74, 67, 71, 74, 79
    ],
    bassVol: 0.052,
    bass: [
      43, 43, 55, 43, 43, 43, 55, 50,
      48, 48, 60, 48, 43, 43, 50, 47,
      50, 50, 62, 50, 43, 43, 55, 43,
      50, 50, 62, 50, 43, 50, 55, 50
    ],
    drums: [
      1, 3, 2, 3, 1, 1, 2, 3,
      1, 3, 2, 3, 1, 3, 2, 2,
      1, 3, 2, 3, 1, 1, 2, 3,
      1, 3, 2, 1, 1, 2, 2, 3
    ]
  },

  // 5) 第4–6章（海盗船/赛博/神殿）: Driving adventure arcade theme in E minor
  battle_mid: {
    bpm: 148,
    stepsPerBeat: 2,
    leadWave: 'square',
    leadVol: 0.044,
    lead: [
      76, 0, 79, 83, 88, 0, 86, 83,
      81, 83, 79, 0, 76, 74, 76, 0,
      79, 0, 83, 86, 91, 0, 88, 86,
      83, 0, 81, 79, 76, 0, 79, 0
    ],
    arpVol: 0.022,
    arp: [
      64, 67, 71, 67, 64, 67, 71, 76,
      62, 66, 69, 66, 64, 67, 71, 67,
      67, 71, 74, 71, 60, 64, 67, 72,
      62, 66, 69, 74, 64, 67, 71, 76
    ],
    bassVol: 0.056,
    bass: [
      40, 40, 52, 40, 40, 40, 52, 47,
      45, 45, 57, 45, 40, 40, 47, 50,
      43, 43, 55, 43, 48, 48, 60, 48,
      50, 50, 62, 50, 40, 47, 52, 47
    ],
    drums: [
      1, 3, 2, 3, 1, 1, 2, 3,
      1, 3, 2, 3, 1, 3, 2, 2,
      1, 3, 2, 3, 1, 1, 2, 3,
      1, 3, 2, 1, 1, 2, 2, 3
    ]
  },

  // 6) 第7–10章（云竹/魔菇/月球/机甲母舰）: High-octane sci-fi heroic sprint in F# minor
  battle_late: {
    bpm: 156,
    stepsPerBeat: 2,
    leadWave: 'sawtooth',
    leadVol: 0.038,
    lead: [
      78, 81, 85, 90, 0, 88, 85, 81,
      83, 85, 81, 78, 76, 78, 81, 0,
      78, 81, 85, 90, 92, 90, 88, 85,
      83, 81, 79, 78, 76, 80, 85, 0
    ],
    arpVol: 0.023,
    arp: [
      66, 69, 73, 78, 66, 69, 73, 78,
      62, 66, 69, 74, 64, 68, 71, 76,
      66, 69, 73, 78, 69, 73, 76, 81,
      62, 66, 69, 74, 61, 65, 68, 73
    ],
    bassVol: 0.058,
    bass: [
      42, 42, 54, 42, 42, 42, 54, 49,
      38, 38, 50, 38, 40, 40, 52, 40,
      42, 42, 54, 42, 45, 45, 57, 45,
      38, 38, 50, 38, 49, 49, 54, 49
    ],
    drums: [
      1, 1, 2, 3, 1, 1, 2, 3,
      1, 3, 2, 1, 1, 2, 2, 3,
      1, 1, 2, 3, 1, 1, 2, 3,
      1, 2, 1, 2, 2, 2, 1, 2
    ]
  },

  // 7) 历练副本（暴富淘金窟 / 魔王悬赏桩）: Hyper-rewarding frantic electro-gold rush in C# minor / E major
  trials: {
    bpm: 152,
    stepsPerBeat: 2,
    leadWave: 'square',
    leadVol: 0.044,
    lead: [
      84, 0, 84, 88, 91, 0, 88, 84,
      86, 0, 89, 86, 84, 81, 79, 0,
      84, 86, 88, 91, 96, 0, 91, 88,
      89, 88, 86, 83, 84, 0, 0, 0
    ],
    arpVol: 0.024,
    arp: [
      60, 64, 67, 72, 60, 64, 67, 72,
      65, 69, 72, 77, 67, 71, 74, 79,
      60, 64, 67, 72, 69, 72, 76, 81,
      65, 69, 72, 74, 67, 71, 74, 79
    ],
    bassVol: 0.056,
    bass: [
      48, 48, 60, 48, 48, 48, 60, 55,
      53, 53, 65, 53, 55, 55, 67, 55,
      48, 48, 60, 48, 45, 45, 57, 45,
      53, 53, 65, 53, 55, 55, 67, 60
    ],
    drums: [
      1, 3, 2, 1, 1, 3, 2, 3,
      1, 1, 2, 3, 1, 2, 2, 2,
      1, 3, 2, 1, 1, 3, 2, 3,
      1, 2, 1, 2, 1, 2, 2, 2
    ]
  },

  // 8) 头目 / 黑化魔王 Boss 战: Intense urgent dark-overlord 16-bit Boss Rush in D minor
  boss: {
    bpm: 162,
    stepsPerBeat: 2,
    leadWave: 'sawtooth',
    leadVol: 0.044,
    lead: [
      74, 77, 81, 86, 85, 81, 77, 0,
      74, 77, 81, 82, 81, 77, 76, 0,
      74, 81, 86, 89, 88, 86, 85, 81,
      82, 81, 79, 77, 76, 79, 81, 0
    ],
    arpVol: 0.025,
    arp: [
      62, 65, 69, 74, 61, 64, 69, 73,
      62, 65, 69, 70, 69, 65, 64, 69,
      62, 65, 69, 74, 67, 70, 74, 79,
      65, 69, 72, 69, 64, 69, 73, 76
    ],
    bassVol: 0.062,
    bass: [
      38, 38, 50, 38, 37, 37, 49, 37,
      38, 38, 50, 38, 45, 45, 57, 45,
      38, 38, 50, 38, 43, 43, 55, 43,
      41, 41, 53, 41, 45, 45, 57, 49
    ],
    drums: [
      1, 1, 2, 3, 1, 1, 2, 3,
      1, 3, 2, 1, 1, 2, 2, 2,
      1, 1, 2, 3, 1, 1, 2, 3,
      1, 2, 1, 2, 2, 2, 1, 2
    ]
  },

  // 9) 趣味过障 / 定时生存狂欢关: Fast playful carnival chiptune in F major (152 BPM)
  fun_carnival: {
    bpm: 152,
    stepsPerBeat: 2,
    leadWave: 'square',
    leadVol: 0.04,
    lead: [
      77, 81, 84, 0, 86, 84, 81, 77,
      79, 82, 86, 0, 84, 0, 79, 0,
      77, 81, 84, 89, 88, 86, 84, 81,
      82, 81, 79, 76, 77, 0, 84, 0
    ],
    arpVol: 0.022,
    arp: [
      65, 69, 72, 69, 65, 69, 72, 69,
      67, 70, 74, 70, 60, 64, 67, 70,
      65, 69, 72, 77, 70, 74, 77, 74,
      60, 64, 67, 70, 65, 69, 72, 69
    ],
    bassVol: 0.048,
    bass: [
      53, 0, 48, 0, 53, 0, 48, 53,
      55, 0, 50, 0, 48, 0, 52, 0,
      53, 0, 48, 0, 46, 0, 53, 0,
      48, 50, 52, 55, 53, 0, 48, 0
    ],
    drums: [
      1, 3, 2, 3, 1, 3, 2, 1,
      1, 3, 2, 3, 1, 2, 3, 2,
      1, 3, 2, 3, 1, 3, 2, 1,
      1, 2, 2, 3, 1, 3, 2, 3
    ]
  },

  // 10) 拆塔攻城 / 窄桥高压: Heavy heroic military march in E minor (146 BPM)
  siege_march: {
    bpm: 146,
    stepsPerBeat: 2,
    leadWave: 'sawtooth',
    leadVol: 0.038,
    lead: [
      76, 0, 76, 79, 83, 0, 81, 79,
      78, 0, 74, 78, 81, 0, 0, 0,
      76, 79, 83, 88, 86, 83, 81, 79,
      81, 79, 78, 74, 76, 0, 0, 0
    ],
    arpVol: 0.022,
    arp: [
      64, 67, 71, 67, 64, 67, 71, 67,
      62, 66, 69, 66, 62, 66, 69, 66,
      64, 67, 71, 76, 60, 64, 67, 72,
      62, 66, 69, 66, 64, 67, 71, 64
    ],
    bassVol: 0.056,
    bass: [
      40, 40, 47, 40, 40, 40, 47, 43,
      38, 38, 45, 38, 38, 38, 45, 42,
      40, 40, 47, 40, 36, 36, 43, 36,
      38, 38, 45, 38, 40, 40, 47, 40
    ],
    drums: [
      1, 3, 2, 1, 1, 3, 2, 2,
      1, 3, 2, 1, 1, 2, 2, 3,
      1, 3, 2, 1, 1, 3, 2, 2,
      1, 2, 1, 2, 2, 2, 1, 2
    ]
  },

  // 11) 魔王车轮战: Blazing high-octane Boss Rush gauntlet in F# minor (170 BPM)
  boss_rush: {
    bpm: 170,
    stepsPerBeat: 2,
    leadWave: 'sawtooth',
    leadVol: 0.044,
    lead: [
      78, 81, 85, 90, 88, 85, 81, 78,
      80, 83, 86, 85, 83, 80, 78, 0,
      78, 85, 90, 93, 92, 90, 88, 85,
      86, 85, 83, 81, 80, 83, 85, 0
    ],
    arpVol: 0.025,
    arp: [
      66, 69, 73, 78, 66, 69, 73, 78,
      68, 71, 74, 73, 64, 68, 71, 76,
      66, 69, 73, 78, 62, 66, 69, 74,
      64, 68, 71, 74, 61, 65, 68, 73
    ],
    bassVol: 0.062,
    bass: [
      42, 42, 54, 42, 42, 42, 54, 45,
      44, 44, 56, 44, 40, 40, 52, 40,
      42, 42, 54, 42, 38, 38, 50, 38,
      40, 40, 52, 40, 37, 37, 49, 42
    ],
    drums: [
      1, 1, 2, 3, 1, 1, 2, 1,
      1, 2, 2, 3, 1, 1, 2, 2,
      1, 1, 2, 3, 1, 1, 2, 1,
      1, 2, 1, 2, 2, 2, 1, 2
    ]
  }
};

/**
 * 严格节流的跨端 WebAudio 合成音效 + 16-bit 像素三轨配乐器 + 原声表情包大招播放器
 */
export class AudioSynth {
  private ctx: AudioContext | null = null;
  private masterOut: AudioNode | null = null;
  private bgmGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private muted = false;
  private suspended = false;
  private pitchJitterSeed = 0x517cc1b7;
  private readonly cooldowns: Partial<Record<SfxKind, number>> = {};

  // BGM lookahead sequencer state
  private currentBgm: BgmTrack = 'none';
  private bgmTimer: ReturnType<typeof setInterval> | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;
  private duckUntilTime = 0;

  // Cached decoded MP3 AudioBuffers + active voice source
  private readonly clipBuffers = new Map<string, AudioBuffer>();
  private readonly loadingClips = new Set<string>();
  private activeVoiceSource: AudioBufferSourceNode | null = null;

  constructor(private readonly createCtxFn: () => AudioContext | null) {}

  public unlock(): void {
    this.suspended = false;
    if (!this.ctx) {
      try {
        this.ctx = this.createCtxFn();
      } catch {
        this.ctx = null;
      }
      if (this.ctx) {
        if (typeof this.ctx.createDynamicsCompressor === 'function') {
          const comp = this.ctx.createDynamicsCompressor();
          comp.threshold.setValueAtTime(-14, this.ctx.currentTime);
          comp.knee.setValueAtTime(12, this.ctx.currentTime);
          comp.ratio.setValueAtTime(6, this.ctx.currentTime);
          comp.attack.setValueAtTime(0.003, this.ctx.currentTime);
          comp.release.setValueAtTime(0.15, this.ctx.currentTime);
          comp.connect(this.ctx.destination);
          this.masterOut = comp;
        } else {
          this.masterOut = this.ctx.destination;
        }
        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.setValueAtTime(this.muted ? 0 : 1, this.ctx.currentTime);
        this.bgmGain.connect(this.masterOut);
        this.ensureNoiseBuffer();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.muted && this.currentBgm !== 'none') {
      this.startBgmLoop();
    }
  }

  public suspend(): void {
    this.suspended = true;
    this.stopBgmLoop();
    this.stopActiveVoice();
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend();
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.bgmGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setValueAtTime(this.bgmGain.gain.value, now);
      this.bgmGain.gain.setTargetAtTime(m ? 0 : 1, now, 0.04);
    }
    if (m) {
      this.stopBgmLoop();
      this.stopActiveVoice();
    } else if (!this.suspended && this.currentBgm !== 'none') {
      this.unlock();
      this.startBgmLoop();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setBgm(track: BgmTrack): void {
    if (this.currentBgm === track) {
      if (!this.muted && !this.suspended && track !== 'none' && !this.bgmTimer && this.ctx) {
        this.startBgmLoop();
      }
      return;
    }
    this.currentBgm = track;
    this.stepIndex = 0;
    if (track === 'none' || this.muted || this.suspended) {
      this.stopBgmLoop();
      return;
    }
    if (this.ctx && this.ctx.state === 'running') {
      this.nextStepTime = this.ctx.currentTime + 0.06;
      this.startBgmLoop();
    }
  }

  public duckBgm(durationSec: number): void {
    if (!this.ctx || !this.bgmGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.duckUntilTime = Math.max(this.duckUntilTime, now + durationSec);
    this.bgmGain.gain.cancelScheduledValues(now);
    this.bgmGain.gain.setValueAtTime(this.bgmGain.gain.value, now);
    this.bgmGain.gain.linearRampToValueAtTime(0.22, now + 0.05);
    this.bgmGain.gain.setValueAtTime(0.22, this.duckUntilTime - 0.18);
    this.bgmGain.gain.linearRampToValueAtTime(1.0, this.duckUntilTime);
  }

  private ensureNoiseBuffer(): void {
    if (!this.ctx || this.noiseBuf) return;
    const sr = this.ctx.sampleRate || 44100;
    const len = Math.floor(sr * 0.18);
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    // Deterministic xorshift noise (no Math.random needed)
    let seed = 0x12345678;
    for (let i = 0; i < len; i++) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      data[i] = ((seed >>> 0) / 0xffffffff) * 2 - 1;
    }
    this.noiseBuf = buf;
  }

  private startBgmLoop(): void {
    if (this.bgmTimer || !this.ctx || this.currentBgm === 'none' || this.muted || this.suspended) return;
    this.nextStepTime = Math.max(this.nextStepTime, this.ctx.currentTime + 0.05);
    this.bgmTimer = setInterval(() => this.pumpBgm(), 80);
  }

  private stopBgmLoop(): void {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private pumpBgm(): void {
    if (this.muted || this.suspended || !this.ctx || !this.bgmGain || this.currentBgm === 'none') return;
    if (this.ctx.state !== 'running') return;
    const pat = BGM_PATTERNS[this.currentBgm];
    const stepDur = 60 / pat.bpm / pat.stepsPerBeat;
    const horizon = this.ctx.currentTime + 0.18;

    // Prevent runaway catch-up if tab was throttled
    if (this.nextStepTime < this.ctx.currentTime - 0.4) {
      this.nextStepTime = this.ctx.currentTime + 0.04;
    }

    while (this.nextStepTime < horizon) {
      const idx = this.stepIndex % pat.lead.length;
      const t = this.nextStepTime;

      const leadNote = pat.lead[idx];
      if (leadNote > 0) {
        this.bgmLeadRich(midiHz(leadNote), stepDur * 0.88, pat.leadWave, pat.leadVol, t);
      }
      const arpNote = pat.arp[idx];
      if (arpNote > 0) {
        this.bgmNote(midiHz(arpNote), stepDur * 0.56, 'triangle', pat.arpVol, t);
      }
      const bassNote = pat.bass[idx];
      if (bassNote > 0) {
        this.bgmNote(midiHz(bassNote), stepDur * 0.82, 'triangle', pat.bassVol * 1.12, t);
        // Warm sustained harmony pad every 4 steps (root + fifth) for lush arcade soundtrack fullness!
        if (idx % 4 === 0) {
          this.bgmPad(midiHz(bassNote + 12), stepDur * 3.6, pat.arpVol * 0.58, t);
          this.bgmPad(midiHz(bassNote + 19), stepDur * 3.6, pat.arpVol * 0.42, t);
        }
      }
      const drum = pat.drums[idx];
      if (drum === 1) {
        this.bgmKick(t, 0.082);
      } else if (drum === 2) {
        this.bgmSnare(t, 0.04);
      } else if (drum === 3) {
        this.bgmHat(t, 0.016);
      }

      this.nextStepTime += stepDur;
      this.stepIndex++;
    }
  }

  // Rich 16-bit Arcade Chorus Lead: dual detuned oscillators + warm lowpass filter envelope
  private bgmLeadRich(freq: number, dur: number, type: OscillatorType, vol: number, atTime: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    const maxCutoff = type === 'sawtooth' ? 2900 : 4200;
    lp.frequency.setValueAtTime(Math.min(maxCutoff, freq * 3.8), atTime);
    lp.frequency.exponentialRampToValueAtTime(Math.max(460, freq * 1.65), atTime + dur);
    lp.Q.setValueAtTime(1.2, atTime);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, atTime);
    g.gain.linearRampToValueAtTime(vol * 0.72, atTime + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, atTime + Math.max(0.04, dur));

    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    oscA.type = type;
    oscB.type = type === 'square' ? 'sawtooth' : 'triangle';
    oscA.frequency.setValueAtTime(freq, atTime);
    oscB.frequency.setValueAtTime(freq * 1.0045, atTime);

    oscA.connect(lp);
    oscB.connect(lp);
    lp.connect(g);
    g.connect(this.bgmGain);
    oscA.start(atTime);
    oscB.start(atTime);
    oscA.stop(atTime + dur + 0.03);
    oscB.stop(atTime + dur + 0.03);
  }

  private bgmPad(freq: number, dur: number, vol: number, atTime: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, atTime);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(920, atTime);
    g.gain.setValueAtTime(0.0001, atTime);
    g.gain.linearRampToValueAtTime(vol, atTime + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0006, atTime + Math.max(0.12, dur));
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.bgmGain);
    osc.start(atTime);
    osc.stop(atTime + dur + 0.04);
  }

  private bgmNote(freq: number, dur: number, type: OscillatorType, vol: number, atTime: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, atTime);
    g.gain.setValueAtTime(0.0001, atTime);
    g.gain.linearRampToValueAtTime(vol, atTime + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, atTime + Math.max(0.03, dur));
    osc.connect(g);
    g.connect(this.bgmGain);
    osc.start(atTime);
    osc.stop(atTime + dur + 0.02);
  }

  private bgmKick(atTime: number, vol: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, atTime);
    osc.frequency.exponentialRampToValueAtTime(42, atTime + 0.09);
    g.gain.setValueAtTime(vol, atTime);
    g.gain.exponentialRampToValueAtTime(0.001, atTime + 0.1);
    osc.connect(g);
    g.connect(this.bgmGain);
    osc.start(atTime);
    osc.stop(atTime + 0.11);
  }

  private bgmSnare(atTime: number, vol: number): void {
    if (!this.ctx || !this.bgmGain || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1100, atTime);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, atTime);
    g.gain.exponentialRampToValueAtTime(0.001, atTime + 0.09);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.bgmGain);
    src.start(atTime);
    src.stop(atTime + 0.1);
  }

  private bgmHat(atTime: number, vol: number): void {
    if (!this.ctx || !this.bgmGain || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(5800, atTime);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, atTime);
    g.gain.exponentialRampToValueAtTime(0.0008, atTime + 0.035);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.bgmGain);
    src.start(atTime);
    src.stop(atTime + 0.04);
  }

  private stopActiveVoice(): void {
    if (this.activeVoiceSource) {
      try {
        this.activeVoiceSource.stop();
      } catch {
        // already ended
      }
      this.activeVoiceSource = null;
    }
  }

  /**
   * Decodes (with in-memory cache) and plays an MP3 ArrayBuffer through WebAudio!
   */
  public playDecodedClip(key: string, loadArrayBuffer: () => Promise<ArrayBuffer>, vol = 0.85): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const cached = this.clipBuffers.get(key);
    if (cached) {
      this.playBuffer(cached, vol);
      return;
    }
    if (this.loadingClips.has(key)) return;
    this.loadingClips.add(key);

    loadArrayBuffer()
      .then((ab) => {
        if (!this.ctx) return null;
        return this.ctx.decodeAudioData(ab.slice(0));
      })
      .then((buf) => {
        this.loadingClips.delete(key);
        if (!buf) return;
        this.clipBuffers.set(key, buf);
        if (!this.muted && !this.suspended) {
          this.playBuffer(buf, vol);
        }
      })
      .catch(() => {
        this.loadingClips.delete(key);
      });
  }

  public preloadClip(key: string, loadArrayBuffer: () => Promise<ArrayBuffer>): void {
    if (!this.ctx || this.clipBuffers.has(key) || this.loadingClips.has(key)) return;
    this.loadingClips.add(key);
    loadArrayBuffer()
      .then((ab) => {
        if (!this.ctx) return null;
        return this.ctx.decodeAudioData(ab.slice(0));
      })
      .then((buf) => {
        this.loadingClips.delete(key);
        if (buf) this.clipBuffers.set(key, buf);
      })
      .catch(() => {
        this.loadingClips.delete(key);
      });
  }

  private playBuffer(buf: AudioBuffer, vol: number): void {
    if (!this.ctx || this.muted) return;
    this.stopActiveVoice();
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, this.ctx.currentTime);
    src.connect(g);
    g.connect(this.masterOut ?? this.ctx.destination);
    src.onended = () => {
      if (this.activeVoiceSource === src) this.activeVoiceSource = null;
    };
    this.activeVoiceSource = src;
    src.start(this.ctx.currentTime);
  }

  /**
   * 100% Original Procedural WebAudio Marmot Scream & Comedy Ultimate SFX (Zero external third-party MP3 samples!)
   */
  public playMemeUltSting(memeId: UltimateMemeId): void {
    if (this.muted || this.suspended) return;
    this.unlock();
    if (!this.ctx) return;
    this.duckBgm(1.85);

    if (memeId === 'laugh') {
      // 仰天咆哮·啊——！Formant-filtered hilarious prairie marmot "AAAAH!!" vocal scream + 3 golden shockwaves!
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const vib = this.ctx.createOscillator();
      const vibGain = this.ctx.createGain();
      const bp1 = this.ctx.createBiquadFilter();
      const bp2 = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(490, now);
      osc.frequency.linearRampToValueAtTime(640, now + 0.14);
      osc.frequency.setValueAtTime(620, now + 0.45);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.72);

      vib.type = 'sine';
      vib.frequency.setValueAtTime(22, now);
      vibGain.gain.setValueAtTime(18, now);
      vib.connect(vibGain);
      vibGain.connect(osc.frequency);

      // Vowel "AAAH" formant pair (F1 ~820Hz, F2 ~1380Hz)
      bp1.type = 'bandpass';
      bp1.frequency.setValueAtTime(840, now);
      bp1.Q.setValueAtTime(3.2, now);
      bp2.type = 'peaking';
      bp2.frequency.setValueAtTime(1420, now);
      bp2.gain.setValueAtTime(8, now);

      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.22, now + 0.045);
      env.gain.setValueAtTime(0.2, now + 0.52);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.75);

      osc.connect(bp1);
      bp1.connect(bp2);
      bp2.connect(env);
      env.connect(this.masterOut ?? this.ctx.destination);
      osc.start(now);
      vib.start(now);
      osc.stop(now + 0.78);
      vib.stop(now + 0.78);

      // 3 golden sonic wave booms
      this.tone(320, 660, 0.14, 'triangle', 0.12, 0.05);
      this.tone(420, 860, 0.14, 'triangle', 0.12, 0.2);
      this.tone(520, 1080, 0.22, 'triangle', 0.13, 0.36);
    } else if (memeId === 'boxing') {
      // 扒洞乱拳·咏春鼠: 5 rapid burrow-punch wind whips + crisp woody martial-arts impacts!
      for (let i = 0; i < 5; i++) {
        this.tone(240 - i * 16, 65, 0.08, 'square', 0.12, i * 0.085);
        this.tone(720 + i * 70, 220, 0.055, 'sawtooth', 0.07, i * 0.085);
        this.noiseBurst(0.045, 'bandpass', 1750 + i * 180, 0.065, i * 0.085);
      }
    } else if (memeId === 'glance') {
      // 死亡斜视·就这？Dramatic Vine-Boom + icy deadpan glare chime!
      this.tone(135, 34, 0.45, 'sine', 0.25, 0);
      this.tone(96, 30, 0.45, 'triangle', 0.15, 0);
      this.tone(1320, 1760, 0.28, 'sine', 0.09, 0.05);
      this.tone(135, 34, 0.38, 'sine', 0.2, 0.34);
    } else if (memeId === 'stare') {
      // 抱爪审视·真下头: Deep ominous double Vine-Boom + frosty crystal freeze!
      this.tone(110, 28, 0.55, 'sine', 0.26, 0);
      this.tone(82, 42, 0.65, 'sawtooth', 0.065, 0.02);
      this.noiseBurst(0.18, 'highpass', 3600, 0.05, 0.08);
      this.tone(105, 26, 0.5, 'sine', 0.22, 0.42);
    } else if (memeId === 'naishi') {
      // 草坪土堆·地洞嘲讽: Bouncy burrow pop-out "boing!" + comic squeak + detonation!
      this.tone(190, 560, 0.14, 'triangle', 0.17, 0);
      this.tone(560, 280, 0.14, 'triangle', 0.15, 0.12);
      this.tone(880, 1240, 0.08, 'sine', 0.11, 0.22);
      this.tone(150, 48, 0.36, 'sawtooth', 0.15, 0.3);
      this.noiseBurst(0.16, 'lowpass', 780, 0.09, 0.3);
    } else if (memeId === 'naishu') {
      // 六鼠旋风·挖地冲锋: Rapid cute marmot "squeak-squeak!" vortex spiral sweep!
      [740, 960, 1180, 1420, 1680, 1920].forEach((hz, i) => {
        this.tone(hz, hz * 1.24, 0.08, 'sine', 0.11, i * 0.05);
      });
      this.noiseBurst(0.26, 'bandpass', 1500, 0.06, 0.12);
      this.tone(320, 960, 0.38, 'sawtooth', 0.08, 0.18);
    } else if (memeId === 'rare_beam') {
      // rare_beam (巨型黄金脆萝卜): Crisp carrot crunch + divine ascending chord + meteor boom!
      this.noiseBurst(0.06, 'bandpass', 2400, 0.12, 0);
      this.noiseBurst(0.05, 'highpass', 3200, 0.09, 0.06);
      [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5].forEach((hz, i) => {
        this.tone(hz, hz * 1.02, 0.26, 'triangle', 0.095, 0.06 + i * 0.045);
      });
      this.tone(220, 52, 0.48, 'sawtooth', 0.12, 0.28);
      this.noiseBurst(0.24, 'lowpass', 620, 0.12, 0.28);
    }
  }

  private nextPitchJitter(range = 0.06): number {
    this.pitchJitterSeed ^= this.pitchJitterSeed << 13;
    this.pitchJitterSeed ^= this.pitchJitterSeed >>> 17;
    this.pitchJitterSeed ^= this.pitchJitterSeed << 5;
    const norm = ((this.pitchJitterSeed >>> 0) / 0xffffffff) * 2 - 1;
    return 1 + norm * range;
  }

  private noiseBurst(
    dur: number,
    filterType: BiquadFilterType,
    freq: number,
    vol: number,
    delay = 0
  ): void {
    if (this.muted || !this.ctx || !this.noiseBuf) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = dur > 0.17;
    const filt = this.ctx.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.setValueAtTime(freq, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, vol), now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + Math.max(0.03, dur));
    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.masterOut ?? this.ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.02);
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
    gain.connect(this.masterOut ?? this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  public play(kind: SfxKind, heroId: HeroId = 'basic', pitchVal = 0): void {
    if (this.muted || this.suspended) return;
    this.unlock();
    if (!this.ctx) return;

    const nowMs =
      typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
    const minGapMs: Partial<Record<SfxKind, number>> = {
      shoot: 58,
      hit: 48,
      coin: 65,
      lightning: 70,
      gate_tick: 52,
      explosion: 75,
      crit_hit: 55,
      shield_clang: 70
    };
    const gap = minGapMs[kind] ?? 0;
    if (gap > 0 && nowMs - (this.cooldowns[kind] ?? 0) < gap) {
      return;
    }
    this.cooldowns[kind] = nowMs;

    switch (kind) {
      case 'shoot': {
        const j = this.nextPitchJitter(0.06);
        if (heroId === 'agent' || heroId === 'mecha' || heroId === 'dj') {
          this.tone(1180 * j, 300 * j, 0.075, 'sawtooth', 0.055);
        } else if (heroId === 'devil' || heroId === 'dino' || heroId === 'abyss_dragon' || heroId === 'chef') {
          this.tone(310 * j, 118 * j, 0.095, 'triangle', 0.075);
          this.noiseBurst(0.05, 'lowpass', 720, 0.032);
        } else if (heroId === 'wizard' || heroId === 'thor' || heroId === 'cosmos_god') {
          this.tone(680 * j, 1020 * j, 0.08, 'sine', 0.06);
        } else if (heroId === 'angel' || heroId === 'astro' || heroId === 'neko_astro') {
          this.tone(860 * j, 1220 * j, 0.07, 'triangle', 0.05);
        } else if (heroId === 'wukong' || heroId === 'kungfu' || heroId === 'pirate' || heroId === 'reaper') {
          this.tone(440 * j, 185 * j, 0.07, 'square', 0.052);
          this.noiseBurst(0.04, 'bandpass', 1400, 0.028);
        } else {
          this.tone(560 * j, 250 * j, 0.058, 'square', 0.046);
        }
        break;
      }
      case 'hit': {
        const j = this.nextPitchJitter(0.06);
        this.tone(205 * j, 92 * j, 0.04, 'square', 0.034);
        break;
      }
      case 'explosion':
        this.tone(148, 34, 0.28, 'sine', 0.22, 0);
        this.tone(96, 28, 0.24, 'triangle', 0.14, 0.02);
        this.noiseBurst(0.24, 'lowpass', 620, 0.14, 0);
        this.noiseBurst(0.11, 'bandpass', 1450, 0.06, 0.015);
        break;
      case 'shield_clang':
        this.tone(920, 1480, 0.09, 'triangle', 0.095, 0);
        this.tone(1380, 1960, 0.12, 'sine', 0.075, 0.02);
        this.noiseBurst(0.05, 'highpass', 3200, 0.045, 0);
        break;
      case 'crit_hit': {
        const j = this.nextPitchJitter(0.05);
        this.tone(880 * j, 1320 * j, 0.065, 'triangle', 0.072, 0);
        this.tone(1320 * j, 1760 * j, 0.08, 'sine', 0.058, 0.025);
        break;
      }
      case 'boss_shatter':
        this.duckBgm(1.2);
        this.tone(135, 24, 0.55, 'sine', 0.28, 0);
        this.tone(180, 42, 0.36, 'sawtooth', 0.11, 0.04);
        this.noiseBurst(0.42, 'lowpass', 540, 0.18, 0);
        this.noiseBurst(0.26, 'bandpass', 1800, 0.08, 0.12);
        this.tone(660, 1320, 0.22, 'triangle', 0.09, 0.22);
        break;
      case 'vault_jackpot':
        [880, 1046.5, 1318.5, 1567.98, 2093].forEach((hz, i) => {
          this.tone(hz, hz * 1.06, 0.11, 'triangle', 0.085, i * 0.045);
        });
        this.noiseBurst(0.09, 'highpass', 4200, 0.04, 0.04);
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
      case 'boss_entrance_regular':
        // Heavy Beast-Mutant Boss stomp + ominous brass-horn fanfare!
        this.duckBgm(1.3);
        this.tone(110, 38, 0.32, 'sine', 0.24, 0);
        this.tone(98, 34, 0.34, 'sine', 0.22, 0.28);
        this.tone(196, 185, 0.24, 'sawtooth', 0.11, 0.18);
        this.tone(233.08, 220, 0.38, 'sawtooth', 0.13, 0.44);
        this.tone(146.83, 110, 0.42, 'square', 0.09, 0.44);
        break;
      case 'boss_entrance_dark':
        // EPIC Dark Hero Overlord Descent: sub-bass thunder + tritone dark organ chord + dramatic alarm!
        this.duckBgm(1.65);
        this.tone(130, 28, 0.55, 'sine', 0.28, 0);
        this.tone(146.83, 146.83, 0.34, 'sawtooth', 0.095, 0.08);
        this.tone(207.65, 207.65, 0.34, 'sawtooth', 0.09, 0.08); // eerie tritone!
        this.tone(293.66, 277.18, 0.55, 'sawtooth', 0.11, 0.36);
        this.tone(220, 207.65, 0.55, 'square', 0.08, 0.36);
        this.tone(587.33, 293.66, 0.26, 'sawtooth', 0.085, 0.62);
        this.tone(92, 26, 0.45, 'sine', 0.22, 0.72);
        break;
      case 'purify_win':
        // Angelic purification glissando + radiant major-7th victory fanfare!
        this.duckBgm(1.6);
        [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5, 1567.98].forEach((n, idx) =>
          this.tone(n, n * 1.01, 0.28, 'triangle', 0.11, idx * 0.075)
        );
        this.tone(1046.5, 1046.5, 0.55, 'sine', 0.11, 0.56);
        this.tone(1567.98, 1567.98, 0.55, 'sine', 0.09, 0.56);
        break;
      case 'stage_start':
        // Heroic arcade "READY GO!" start fanfare
        this.tone(523.25, 523.25, 0.08, 'square', 0.08, 0);
        this.tone(659.25, 659.25, 0.08, 'square', 0.08, 0.08);
        this.tone(783.99, 783.99, 0.08, 'square', 0.09, 0.16);
        this.tone(1046.5, 1046.5, 0.22, 'triangle', 0.12, 0.24);
        break;
      case 'level_up':
        // Sparkling Roguelike level-up chime!
        this.tone(587.33, 587.33, 0.07, 'triangle', 0.1, 0);
        this.tone(739.99, 739.99, 0.07, 'triangle', 0.1, 0.065);
        this.tone(880, 1174.66, 0.18, 'triangle', 0.12, 0.13);
        break;
      case 'tab_switch':
        this.tone(480, 720, 0.055, 'triangle', 0.065);
        break;
      case 'modal_open':
        this.tone(520, 860, 0.075, 'sine', 0.07);
        break;
      case 'armory_merge':
        // Satisfying blacksmith anvil clink + sparkling tier-up chord!
        this.tone(880, 1320, 0.07, 'square', 0.08, 0);
        this.tone(659.25, 987.77, 0.12, 'triangle', 0.11, 0.05);
        this.tone(1046.5, 1567.98, 0.22, 'triangle', 0.12, 0.12);
        break;
      case 'armory_disassemble':
        // Crisp metallic dismantle + coin clink
        this.tone(420, 180, 0.08, 'square', 0.075, 0);
        this.tone(987.77, 1318.5, 0.12, 'sine', 0.085, 0.07);
        break;
      case 'victory':
        this.duckBgm(1.1);
        [523.25, 659.25, 783.99, 1046.5].forEach((n, idx) =>
          this.tone(n, n, 0.15, 'triangle', 0.12, idx * 0.1)
        );
        this.tone(1046.5, 1318.5, 0.32, 'triangle', 0.14, 0.42);
        break;
      case 'defeat':
        this.duckBgm(1.1);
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
