import { HeroId } from '../../config/schema';
import { UltimateMemeId } from '../../core/economy/MetaProgression';
import { PixelAtlasManifest } from '../../../tools/build-pixel-atlas';
import { LabelAtlasCache } from '../../view/webgl/LabelAtlasCache';
import { AudioSynth } from '../AudioSynth';
import {
  AdPlacement,
  BgmTrack,
  IPlatformAdapter,
  PointerSample,
  SfxKind,
  ViewportMetrics
} from '../IPlatformAdapter';

// Minimal ambient typings for WeChat (wx) & Douyin (tt) Mini-Game runtime
interface MiniGameTouch {
  identifier: number;
  clientX: number;
  clientY: number;
}
interface MiniGameApi {
  createCanvas: () => HTMLCanvasElement;
  createImage: () => HTMLImageElement;
  getSystemInfoSync: () => {
    windowWidth: number;
    windowHeight: number;
    pixelRatio: number;
    safeArea?: { top: number; bottom: number; left: number; right: number; width: number; height: number };
  };
  getMenuButtonBoundingClientRect?: () => {
    top: number;
    bottom: number;
    left: number;
    right: number;
    width: number;
    height: number;
  };
  getFileSystemManager: () => {
    readFileSync: (filePath: string, encoding: string) => string;
  };
  onTouchStart: (cb: (e: { changedTouches: MiniGameTouch[] }) => void) => void;
  onTouchMove: (cb: (e: { changedTouches: MiniGameTouch[] }) => void) => void;
  onTouchEnd: (cb: (e: { changedTouches: MiniGameTouch[] }) => void) => void;
  onTouchCancel: (cb: (e: { changedTouches: MiniGameTouch[] }) => void) => void;
  onShow: (cb: (res?: Record<string, unknown>) => void) => void;
  onHide: (cb: () => void) => void;
  getStorageSync: (key: string) => string;
  setStorageSync: (key: string, val: string) => void;
  vibrateShort?: (opts: { type: 'light' | 'medium' | 'heavy' }) => void;
  createWebAudioContext?: () => AudioContext;
  getAudioContext?: () => AudioContext;
  createInnerAudioContext?: () => {
    src: string;
    volume: number;
    play: () => void;
    stop: () => void;
    destroy: () => void;
    onEnded?: (cb: () => void) => void;
    onError?: (cb: () => void) => void;
  };
  setInnerAudioOption?: (opts: { obeyMuteSwitch: boolean }) => void;
  loadFont?: (path: string) => string | null;
  createRewardedVideoAd?: (opts: { adUnitId: string }) => {
    load: () => Promise<void>;
    show: () => Promise<void>;
    onClose: (cb: (res?: { isEnded?: boolean }) => void) => void;
    offClose?: (cb: (res?: { isEnded?: boolean }) => void) => void;
    onError?: (cb: (err: unknown) => void) => void;
    offError?: (cb: (err: unknown) => void) => void;
  };
  loadSubpackage?: (opts: { name: string; success?: () => void; fail?: (e: unknown) => void }) => void;
}

export class MiniGameAdapter implements IPlatformAdapter {
  public readonly platformId: 'wechat' | 'douyin';
  private readonly api: MiniGameApi;
  private readonly mainCanvas: HTMLCanvasElement;
  private readonly audio: AudioSynth;
  private lastVibrateMs = 0;
  private adInFlight = false;
  private activeInnerVoice: ReturnType<NonNullable<MiniGameApi['createInnerAudioContext']>> | null = null;
  private readonly adPool = new Map<string, ReturnType<NonNullable<MiniGameApi['createRewardedVideoAd']>>>();
  private sceneSubpkgPromise: Promise<boolean> | null = null;

  constructor(platformId: 'wechat' | 'douyin', apiObj: unknown) {
    this.platformId = platformId;
    this.api = apiObj as MiniGameApi;
    // First call to createCanvas() in wx/tt returns the primary hardware on-screen canvas!
    this.mainCanvas = this.api.createCanvas();
    this.api.setInnerAudioOption?.({ obeyMuteSwitch: false });
    // Load compact subsetted pixel TTF font for authentic pixel typography on WeChat/Douyin mini-games!
    try {
      const loadedFamily = this.api.loadFont?.('assets/fonts/naiwa-pixel-mini.ttf');
      if (loadedFamily) {
        LabelAtlasCache.setPrimaryFontFamily(loadedFamily);
      }
    } catch {
      /* fallback safely to system font */
    }

    this.audio = new AudioSynth(() => {
      if (this.api.createWebAudioContext) return this.api.createWebAudioContext();
      if (this.api.getAudioContext) return this.api.getAudioContext();
      return null;
    });
  }

  public getPrimaryCanvas(): HTMLCanvasElement {
    return this.mainCanvas;
  }

  public createOffscreenCanvas(width: number, height: number): HTMLCanvasElement {
    const c = this.api.createCanvas();
    c.width = width;
    c.height = height;
    return c;
  }

  public getViewportMetrics(): ViewportMetrics {
    const sys = this.api.getSystemInfoSync();
    const w = sys.windowWidth;
    const h = sys.windowHeight;
    const dpr = Math.min(Math.max(sys.pixelRatio || 2, 1), 2.0);
    const safeArea = sys.safeArea ?? { top: 20, bottom: h - 12, left: 0, right: w, width: w, height: h - 32 };
    const capsuleRect = this.api.getMenuButtonBoundingClientRect
      ? this.api.getMenuButtonBoundingClientRect()
      : { top: safeArea.top + 4, bottom: safeArea.top + 36, left: w - 96, right: w - 10, width: 86, height: 32 };
    return { screenWidth: w, screenHeight: h, dpr, safeArea, capsuleRect };
  }

  public async loadAtlasAssets(
    pngPath: string,
    jsonPath: string
  ): Promise<{ image: TexImageSource; manifest: PixelAtlasManifest }> {
    const cleanJson = jsonPath.replace(/^\.\//, '');
    const cleanPng = pngPath.replace(/^\.\//, '');
    const rawText = this.api.getFileSystemManager().readFileSync(cleanJson, 'utf8');
    const manifest = JSON.parse(rawText) as PixelAtlasManifest;
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = this.api.createImage();
      img.onload = () => resolve(img);
      img.onerror = (e) => reject(e);
      img.src = cleanPng;
    });
    return { image, manifest };
  }

  private ensureSceneSubpackage(): Promise<boolean> {
    if (!this.sceneSubpkgPromise) {
      this.sceneSubpkgPromise = new Promise<boolean>((resolve) => {
        if (!this.api.loadSubpackage) {
          resolve(true);
          return;
        }
        this.api.loadSubpackage({
          name: 'subpkg_scenes',
          success: () => resolve(true),
          fail: () => {
            this.sceneSubpkgPromise = null;
            resolve(false);
          }
        });
      });
    }
    return this.sceneSubpkgPromise;
  }

  public async loadImage(url: string): Promise<TexImageSource> {
    let cleanPath = url.replace(/^\.\//, '');
    if (cleanPath.startsWith('assets/scenes/')) {
      const ok = await this.ensureSceneSubpackage();
      if (!ok) throw new Error('Scene subpackage unavailable');
      cleanPath = cleanPath.replace(/^assets\/scenes\//, 'subpkg_scenes/scenes/');
    }
    return new Promise<HTMLImageElement>((resolve, reject) => {
      const img = this.api.createImage();
      img.onload = () => resolve(img);
      img.onerror = (e) => reject(e);
      img.src = cleanPath;
    });
  }

  public onPointer(cb: (ev: PointerSample) => void): void {
    const bind = (
      fn: MiniGameApi['onTouchStart'],
      type: PointerSample['type']
    ) => {
      fn((e) => {
        if (type === 'down') this.audio.unlock();
        for (const t of e.changedTouches) {
          cb({ type, screenX: t.clientX, screenY: t.clientY, pointerId: t.identifier });
        }
      });
    };
    bind(this.api.onTouchStart.bind(this.api), 'down');
    bind(this.api.onTouchMove.bind(this.api), 'move');
    bind(this.api.onTouchEnd.bind(this.api), 'up');
    bind(this.api.onTouchCancel.bind(this.api), 'cancel');
  }

  public onResize(_cb: () => void): void {
    // Portrait-locked in game.json
  }

  private stopActiveInnerVoice(): void {
    if (!this.activeInnerVoice) return;
    const prev = this.activeInnerVoice;
    this.activeInnerVoice = null;
    try {
      prev.stop();
    } catch {
      // ignore
    }
    try {
      prev.destroy();
    } catch {
      // ignore
    }
  }

  public onLifecycle(cb: (state: 'foreground' | 'background') => void): void {
    this.api.onHide(() => {
      this.stopActiveInnerVoice();
      this.audio.suspend();
      cb('background');
    });
    this.api.onShow(() => {
      this.audio.unlock();
      cb('foreground');
    });
  }

  public loadStorage(key: string): string | null {
    try {
      const v = this.api.getStorageSync(key);
      return v || null;
    } catch {
      return null;
    }
  }

  public saveStorage(key: string, value: string): void {
    try {
      this.api.setStorageSync(key, value);
    } catch {
      // ignore
    }
  }

  public playSfx(kind: SfxKind, heroId?: HeroId, pitchVal?: number): void {
    this.audio.play(kind, heroId, pitchVal);
  }

  public setBgm(track: BgmTrack): void {
    this.audio.setBgm(track);
  }

  public playMemeUltAudio(memeId: UltimateMemeId): void {
    this.audio.playMemeUltSting(memeId);
    if (this.audio.isMuted() || !this.api.createInnerAudioContext) return;
    this.stopActiveInnerVoice();
    try {
      const inner = this.api.createInnerAudioContext();
      this.activeInnerVoice = inner;
      const cleanup = () => {
        if (this.activeInnerVoice === inner) this.activeInnerVoice = null;
        try {
          inner.destroy();
        } catch {
          // ignore
        }
      };
      inner.src = `assets/audio/ult_${memeId}.mp3`;
      inner.volume = 0.92;
      inner.onEnded?.(cleanup);
      inner.onError?.(cleanup);
      inner.play();
    } catch {
      // Fallback already played via AudioSynth sting
    }
  }

  public setMuted(muted: boolean): void {
    if (muted) this.stopActiveInnerVoice();
    this.audio.setMuted(muted);
  }

  public vibrate(intensity: 'tick' | 'light' | 'confirm' | 'medium' | 'heavy'): void {
    const now = Date.now();
    const minGapMs = intensity === 'tick' ? 110 : intensity === 'heavy' ? 40 : 60;
    if (now - this.lastVibrateMs < minGapMs) return;
    this.lastVibrateMs = now;
    const mapped: 'light' | 'medium' | 'heavy' =
      intensity === 'heavy'
        ? 'heavy'
        : intensity === 'medium' || intensity === 'confirm'
          ? 'medium'
          : 'light';
    this.api.vibrateShort?.({ type: mapped });
  }

  private resolveAdUnitId(placement: AdPlacement): string {
    const injected = (
      globalThis as unknown as { __NAIWA_AD_UNITS__?: Partial<Record<AdPlacement, string>> }
    ).__NAIWA_AD_UNITS__;
    const custom = injected?.[placement];
    if (typeof custom === 'string' && custom.trim().length > 0) {
      return custom.trim();
    }
    return `adunit-naiwa-${placement}`;
  }

  public async requestRewardedAd(placement: AdPlacement): Promise<boolean> {
    if (this.adInFlight) return false;
    if (!this.api.createRewardedVideoAd) {
      const allowDev = Boolean((globalThis as unknown as { __NAIWA_ALLOW_DEV_AD__?: boolean }).__NAIWA_ALLOW_DEV_AD__);
      return allowDev;
    }
    this.adInFlight = true;
    this.stopActiveInnerVoice();
    const adUnitId = this.resolveAdUnitId(placement);
    let ad = this.adPool.get(adUnitId);
    if (!ad) {
      ad = this.api.createRewardedVideoAd({ adUnitId });
      this.adPool.set(adUnitId, ad);
    }
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        this.adInFlight = false;
        ad!.offClose?.(handleClose);
        ad!.offError?.(handleError);
        this.audio.unlock();
        resolve(ok);
      };
      const handleClose = (res?: { isEnded?: boolean }) => {
        finish(!res || res.isEnded === true);
      };
      const handleError = () => {
        finish(false);
      };
      ad!.onClose(handleClose);
      ad!.onError?.(handleError);
      this.audio.suspend();
      ad!.show().catch(() => {
        ad!.load()
          .then(() => ad!.show())
          .catch(() => {
            finish(false);
          });
      });
    });
  }
}
