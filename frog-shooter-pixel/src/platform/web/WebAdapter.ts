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
    // 100% original procedural WebAudio marmot scream & comedy sting (zero external copyrighted MP3s!)
    this.audio.playMemeUltSting(memeId);
  }

  public preloadMemeUltAudio(_memeId: UltimateMemeId): void {
    // No external MP3 fetch needed — procedural AudioSynth plays with 0ms latency!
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

  public openSaveTransferDialog(
    mode: 'export' | 'import',
    initialCode: string,
    onImport?: (code: string) => { ok: boolean; message: string }
  ): void {
    const existing = document.getElementById('shushu-save-transfer-modal');
    if (existing) existing.remove();

    const nativeBridge = (
      window as unknown as {
        NaiwaNative?: {
          copyText?: (text: string) => boolean;
          readClipboard?: () => string;
        };
      }
    ).NaiwaNative;

    const copyToClipboard = async (text: string): Promise<boolean> => {
      try {
        if (nativeBridge?.copyText && nativeBridge.copyText(text)) return true;
      } catch {
        // fallback below
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch {
        // fallback below
      }
      try {
        textarea.focus();
        textarea.select();
        return document.execCommand('copy');
      } catch {
        return false;
      }
    };

    const readFromClipboard = async (): Promise<string> => {
      try {
        if (nativeBridge?.readClipboard) {
          const v = nativeBridge.readClipboard();
          if (v) return v;
        }
      } catch {
        // fallback below
      }
      try {
        if (navigator.clipboard && navigator.clipboard.readText) {
          return await navigator.clipboard.readText();
        }
      } catch {
        // fallback below
      }
      return '';
    };

    const overlay = document.createElement('div');
    overlay.id = 'shushu-save-transfer-modal';
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:99999;background:rgba(8,10,20,0.86);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;font-family:system-ui,-apple-system,sans-serif;';

    const card = document.createElement('div');
    card.style.cssText =
      'width:min(420px,100%);background:#1b2036;border:3px solid #facc15;border-radius:12px;padding:16px;box-sizing:border-box;color:#f8fafc;box-shadow:0 16px 40px rgba(0,0,0,0.65);';

    const title = document.createElement('div');
    title.textContent = mode === 'export' ? '离线导出存档码（免联网）' : '离线导入存档码（覆盖当前进度）';
    title.style.cssText = 'font-size:17px;font-weight:800;color:#fde047;margin-bottom:8px;text-align:center;';

    const hint = document.createElement('div');
    hint.textContent =
      mode === 'export'
        ? '直接复制下方存档码发给微信/备忘录，换手机、换包名或跨 HTML/APK 都能离线恢复进度。'
        : '粘贴之前导出的 SHUSHU1:... 存档码后点「确认导入」，将立即恢复全部关卡、金币与英雄！';
    hint.style.cssText = 'font-size:13px;line-height:1.45;color:#cbd5e1;margin-bottom:10px;';

    const textarea = document.createElement('textarea');
    textarea.value = mode === 'export' ? initialCode : '';
    textarea.readOnly = mode === 'export';
    textarea.placeholder = mode === 'import' ? '长按粘贴 SHUSHU1:... 存档码' : '';
    textarea.spellcheck = false;
    textarea.style.cssText =
      'width:100%;height:132px;background:#0f1324;color:#e2e8f0;border:2px solid #475569;border-radius:8px;padding:10px;box-sizing:border-box;font-family:ui-monospace,monospace;font-size:12px;resize:none;word-break:break-all;outline:none;';

    const status = document.createElement('div');
    status.style.cssText = 'min-height:20px;font-size:13px;font-weight:700;margin:8px 0 12px;text-align:center;color:#4ade80;';

    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;';

    const mkBtn = (label: string, bg: string, fg: string): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      btn.style.cssText = `flex:1;min-width:110px;height:44px;border:none;border-radius:8px;background:${bg};color:${fg};font-size:15px;font-weight:800;cursor:pointer;`;
      return btn;
    };

    const close = () => {
      window.removeEventListener('keydown', onKeyDown, true);
      overlay.remove();
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        close();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);

    const stopBubble = (ev: Event) => ev.stopPropagation();
    overlay.addEventListener('pointerdown', stopBubble);
    overlay.addEventListener('pointermove', stopBubble);
    overlay.addEventListener('pointerup', stopBubble);
    overlay.addEventListener('touchstart', stopBubble, { passive: true });
    overlay.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (ev.target === overlay) close();
    });

    if (mode === 'export') {
      const copyBtn = mkBtn('一键复制存档码', '#facc15', '#181425');
      copyBtn.addEventListener('click', () => {
        void copyToClipboard(initialCode).then((ok) => {
          status.style.color = ok ? '#4ade80' : '#fbbf24';
          status.textContent = ok
            ? '已复制到剪贴板！可直接发给好友或粘贴迁移。'
            : '请长按上方文本框全选并手动复制。';
        });
      });
      const closeBtn = mkBtn('关闭', '#334155', '#f8fafc');
      closeBtn.addEventListener('click', close);
      btnRow.append(copyBtn, closeBtn);
      void copyToClipboard(initialCode).then((ok) => {
        if (ok) status.textContent = '已自动复制存档码到剪贴板！';
      });
    } else {
      const pasteBtn = mkBtn('从剪贴板粘贴', '#38bdf8', '#0f172a');
      pasteBtn.addEventListener('click', () => {
        void readFromClipboard().then((txt) => {
          if (txt) {
            textarea.value = txt.trim();
            status.style.color = '#38bdf8';
            status.textContent = '已粘贴剪贴板内容，请点「确认导入」。';
          } else {
            status.style.color = '#fbbf24';
            status.textContent = '剪贴板为空或无权限，请长按文本框手动粘贴。';
          }
        });
      });
      const importBtn = mkBtn('确认导入存档', '#22c55e', '#052e16');
      importBtn.addEventListener('click', () => {
        if (!onImport) return;
        const res = onImport(textarea.value);
        status.style.color = res.ok ? '#4ade80' : '#fb7185';
        status.textContent = res.message;
        if (res.ok) {
          window.setTimeout(close, 550);
        }
      });
      const cancelBtn = mkBtn('取消', '#334155', '#f8fafc');
      cancelBtn.addEventListener('click', close);
      btnRow.append(pasteBtn, importBtn, cancelBtn);
    }

    card.append(title, hint, textarea, status, btnRow);
    overlay.append(card);
    document.body.append(overlay);
  }
}
