import { HeroId } from '../../config/schema';
import { UltimateMemeId } from '../../core/economy/MetaProgression';
import { PixelAtlasManifest } from '../../../tools/build-pixel-atlas';
import { AudioSynth } from '../AudioSynth';
import {
  AdPlacement,
  BgmTrack,
  IPlatformAdapter,
  PointerSample,
  SfxKind,
  ViewportMetrics
} from '../IPlatformAdapter';

type WebkitWin = Window & { webkitAudioContext?: typeof AudioContext };

export class WebAdapter implements IPlatformAdapter {
  public readonly platformId = 'web' as const;
  private readonly canvas: HTMLCanvasElement;
  private readonly audio: AudioSynth;
  private lastVibrateMs = 0;
  public adProgressCallback: ((active: boolean, remainSec: number, placement: AdPlacement) => void) | null = null;

  constructor(canvasId = 'game-canvas') {
    const el = document.getElementById(canvasId) as HTMLCanvasElement | null;
    if (!el) throw new Error(`Missing #${canvasId}`);
    this.canvas = el;
    this.canvas.tabIndex = 0;
    this.canvas.style.outline = 'none';
    this.audio = new AudioSynth(() => {
      const Ctor = window.AudioContext || (window as WebkitWin).webkitAudioContext;
      return Ctor ? new Ctor() : null;
    });
  }

  public unlockAudio(): void {
    this.audio.unlock();
  }

  public getPrimaryCanvas(): HTMLCanvasElement {
    return this.canvas;
  }

  public createOffscreenCanvas(width: number, height: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c;
  }

  private safeProbeEl: HTMLDivElement | null = null;

  private readCssSafeAreaInsets(): { top: number; bottom: number } {
    if (typeof document === 'undefined' || !document.body) return { top: 0, bottom: 0 };
    if (!this.safeProbeEl) {
      const el = document.createElement('div');
      el.style.cssText =
        'position:fixed;left:-9999px;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
        'padding-top:env(safe-area-inset-top, 0px);padding-bottom:env(safe-area-inset-bottom, 0px);';
      document.body.appendChild(el);
      this.safeProbeEl = el;
    }
    const cs = window.getComputedStyle(this.safeProbeEl);
    const top = parseFloat(cs.paddingTop) || 0;
    const bottom = parseFloat(cs.paddingBottom) || 0;
    return {
      top: Number.isFinite(top) ? Math.max(0, Math.min(88, Math.round(top))) : 0,
      bottom: Number.isFinite(bottom) ? Math.max(0, Math.min(54, Math.round(bottom))) : 0
    };
  }

  public getViewportMetrics(): ViewportMetrics {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(280, rect.width || window.innerWidth);
    const h = Math.max(480, rect.height || window.innerHeight);
    // Cap DPR at 2.0 per mobile memory & fill-rate engineering standard (NEAREST pixel art stays 100% razor sharp!)
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2.0);
    const isDesktopFrame = window.innerWidth > 540;
    const isNativeAndroid = Boolean((window as unknown as { NaiwaNative?: unknown }).NaiwaNative);
    const cssInsets = this.readCssSafeAreaInsets();
    const topSafe = Math.max(isDesktopFrame ? 10 : isNativeAndroid ? 14 : 16, cssInsets.top);
    const bottomSafe = Math.max(isDesktopFrame ? 8 : 14, cssInsets.bottom);
    // Only simulate WeChat/Douyin capsule when explicitly requested via `?mockCapsule=1`!
    const mockCapsule =
      !isNativeAndroid &&
      typeof window !== 'undefined' &&
      typeof window.location?.search === 'string' &&
      window.location.search.includes('mockCapsule=1');
    const capsuleRect = mockCapsule
      ? {
          top: topSafe,
          bottom: topSafe + 30,
          right: w - 10,
          left: w - 92,
          width: 82,
          height: 30
        }
      : {
          top: topSafe,
          bottom: topSafe,
          right: w - 8,
          left: w - 8,
          width: 0,
          height: 0
        };
    return {
      screenWidth: w,
      screenHeight: h,
      dpr,
      safeArea: {
        top: topSafe,
        bottom: h - bottomSafe,
        left: 0,
        right: w,
        width: w,
        height: Math.max(120, h - topSafe - bottomSafe)
      },
      capsuleRect
    };
  }

  public async loadAtlasAssets(
    pngUrl: string,
    jsonUrl: string
  ): Promise<{ image: TexImageSource; manifest: PixelAtlasManifest }> {
    const [manifest, image] = await Promise.all([
      fetch(jsonUrl).then((r) => r.json() as Promise<PixelAtlasManifest>),
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = (e) => reject(e);
        img.src = pngUrl;
      })
    ]);
    return { image, manifest };
  }

  public loadImage(url: string): Promise<TexImageSource> {
    return new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = (e) => reject(e);
      img.src = url;
    });
  }

  public onPointer(cb: (ev: PointerSample) => void): void {
    const emit = (type: PointerSample['type'], e: PointerEvent) => {
      if (type === 'down') this.audio.unlock();
      const rect = this.canvas.getBoundingClientRect();
      cb({
        type,
        screenX: e.clientX - rect.left,
        screenY: e.clientY - rect.top,
        pointerId: e.pointerId
      });
    };
    this.canvas.addEventListener('pointerdown', (e) => {
      try {
        this.canvas.focus({ preventScroll: true });
      } catch {
        // Ignore if focus is unsupported
      }
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore on synthetic/non-capturable pointer events
      }
      emit('down', e);
    });
    window.addEventListener('pointermove', (e) => emit('move', e));
    window.addEventListener('pointerup', (e) => emit('up', e));
    window.addEventListener('pointercancel', (e) => emit('cancel', e));
  }

  public onResize(cb: () => void): void {
    window.addEventListener('resize', cb);
  }

  public onLifecycle(cb: (state: 'foreground' | 'background') => void): void {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.audio.suspend();
        cb('background');
      } else {
        this.audio.unlock();
        cb('foreground');
      }
    });
  }

  public loadStorage(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  public saveStorage(key: string, value: string): void {
    try {
      window.localStorage.setItem(key, value);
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
    const url = `./assets/audio/ult_${memeId}.mp3`;
    this.audio.playDecodedClip(
      `ult_${memeId}`,
      () =>
        fetch(url).then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.arrayBuffer();
        }),
      0.92
    );
  }

  public preloadMemeUltAudio(memeId: UltimateMemeId): void {
    const url = `./assets/audio/ult_${memeId}.mp3`;
    this.audio.preloadClip(`ult_${memeId}`, () =>
      fetch(url).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      })
    );
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  public vibrate(intensity: 'tick' | 'light' | 'confirm' | 'medium' | 'heavy'): void {
    const now = performance.now();
    // Priority-aware throttle: soft hit ticks pulse rhythmically (~88ms) and never block stronger UI/action haptics!
    const minGapMs =
      intensity === 'heavy'
        ? 30
        : intensity === 'medium'
          ? 42
          : intensity === 'confirm'
            ? 45
            : intensity === 'light'
              ? 48
              : 88;
    if (now - this.lastVibrateMs < minGapMs) return;
    this.lastVibrateMs = now;

    // 1. Prefer native Android amplitude-controlled VibrationEffect when running inside our APK
    const nativeBridge = (
      window as unknown as {
        NaiwaNative?: { haptic?: (ms: number, amp: number) => void; hapticHeavy?: () => void };
      }
    ).NaiwaNative;
    if (nativeBridge) {
      try {
        if (intensity === 'heavy' && nativeBridge.hapticHeavy) {
          nativeBridge.hapticHeavy();
          return;
        }
        if (nativeBridge.haptic) {
          if (intensity === 'tick') nativeBridge.haptic(6, 38);
          else if (intensity === 'light') nativeBridge.haptic(12, 78);
          else if (intensity === 'confirm') nativeBridge.haptic(18, 128);
          else if (intensity === 'medium') nativeBridge.haptic(24, 172);
          else nativeBridge.haptic(48, 255);
          return;
        }
      } catch {
        // fall through to navigator.vibrate
      }
    }

    // 2. Fallback to standard Web Vibration API
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      if (intensity === 'heavy') navigator.vibrate([28, 22, 52]);
      else if (intensity === 'medium') navigator.vibrate(22);
      else if (intensity === 'confirm') navigator.vibrate(15);
      else if (intensity === 'light') navigator.vibrate(10);
      else navigator.vibrate(5);
    }
  }

  public requestRewardedAd(placement: AdPlacement): Promise<boolean> {
    return new Promise((resolve) => {
      let remain = 1.6;
      this.adProgressCallback?.(true, remain, placement);
      const timer = window.setInterval(() => {
        remain = Number((remain - 0.1).toFixed(1));
        if (remain <= 0) {
          window.clearInterval(timer);
          this.adProgressCallback?.(false, 0, placement);
          resolve(true);
        } else {
          this.adProgressCallback?.(true, remain, placement);
        }
      }, 100);
    });
  }
}
