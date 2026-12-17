import { HeroId } from '../config/schema';
import { UltimateMemeId } from '../core/economy/MetaProgression';
import { PixelAtlasManifest } from '../../tools/build-pixel-atlas';

export type BgmTrack =
  | 'none'
  | 'lobby'
  | 'codex'
  | 'armory'
  | 'battle_early'
  | 'battle_mid'
  | 'battle_late'
  | 'fun_carnival'
  | 'siege_march'
  | 'boss_rush'
  | 'trials'
  | 'boss';

export interface RectBox {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
}

export interface ViewportMetrics {
  screenWidth: number;
  screenHeight: number;
  dpr: number;
  safeArea: RectBox;
  capsuleRect: RectBox | null;
}

export type AdPlacement =
  | 'lobby_free_coins'
  | 'pre_run_airdrop'
  | 'near_miss_revive'
  | 'triple_settle_coins'
  | 'hero_unlock';

export type SfxKind =
  | 'shoot'
  | 'hit'
  | 'gate_tick'
  | 'gate_good'
  | 'gate_bad'
  | 'barrel_break'
  | 'shield'
  | 'lightning'
  | 'hurt'
  | 'coin'
  | 'upgrade'
  | 'boss_warn'
  | 'boss_entrance_regular'
  | 'boss_entrance_dark'
  | 'purify_win'
  | 'stage_start'
  | 'level_up'
  | 'tab_switch'
  | 'modal_open'
  | 'armory_merge'
  | 'armory_disassemble'
  | 'victory'
  | 'defeat'
  | 'click'
  | 'explosion'
  | 'shield_clang'
  | 'crit_hit'
  | 'boss_shatter'
  | 'vault_jackpot';

export interface PointerSample {
  type: 'down' | 'move' | 'up' | 'cancel';
  screenX: number;
  screenY: number;
  pointerId: number;
}

export type HapticIntensity = 'tick' | 'light' | 'confirm' | 'medium' | 'heavy';

export interface IPlatformAdapter {
  readonly platformId: 'web' | 'wechat' | 'douyin';
  getPrimaryCanvas(): HTMLCanvasElement;
  createOffscreenCanvas(width: number, height: number): HTMLCanvasElement;
  getViewportMetrics(): ViewportMetrics;
  loadAtlasAssets(
    pngUrl: string,
    jsonUrl: string
  ): Promise<{ image: TexImageSource; manifest: PixelAtlasManifest }>;
  loadImage?(url: string): Promise<TexImageSource>;
  onPointer(cb: (ev: PointerSample) => void): void;
  onResize(cb: () => void): void;
  onLifecycle(cb: (state: 'foreground' | 'background') => void): void;
  loadStorage(key: string): string | null;
  saveStorage(key: string, value: string): void;
  playSfx(kind: SfxKind, heroId?: HeroId, pitchVal?: number): void;
  setBgm(track: BgmTrack): void;
  playMemeUltAudio(memeId: UltimateMemeId): void;
  preloadMemeUltAudio?(memeId: UltimateMemeId): void;
  setMuted(muted: boolean): void;
  vibrate(intensity: HapticIntensity): void;
  requestRewardedAd(placement: AdPlacement): Promise<boolean>;
  openSaveTransferDialog?(
    mode: 'export' | 'import',
    initialCode: string,
    onImport?: (code: string) => { ok: boolean; message: string }
  ): void;
}
