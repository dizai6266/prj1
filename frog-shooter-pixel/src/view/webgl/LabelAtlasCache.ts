export interface CachedLabelEntry {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  w: number;
  h: number;
}

/**
 * 静态/低频中文 UI 文本离线图集缓存器：
 * 首次遇到某段中文文案（如 "第1关·土拨鼠草坡" / "原皮土拨鼠 Lv.1"）时在离屏 Canvas 光栅化 1 次并上传至 GPU 子矩形，
 * 后续每帧均作为纯 WebGL 矩形随精灵合批绘制（0 DOM、0 逐帧 fillText 开销！）
 */
export class LabelAtlasCache {
  private static primaryFontFamily = 'NaiwaPixel';
  public readonly width = 1024;

  public static setPrimaryFontFamily(fontFamily: string): void {
    const clean = fontFamily.trim();
    if (clean.length > 0) {
      LabelAtlasCache.primaryFontFamily = clean;
    }
  }
  public readonly height = 2048;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly stripCanvas: HTMLCanvasElement;
  private readonly stripCtx: CanvasRenderingContext2D | null;
  private readonly map = new Map<string, CachedLabelEntry>();
  private curX = 2;
  private curY = 2;
  private shelfH = 0;
  public dirty = true;
  public needsFullUpload = true;
  public dirtyMinY = 0;
  public dirtyMaxY = 2048;
  private readonly onBeforeClear?: () => void;

  constructor(
    createCanvas: (w: number, h: number) => HTMLCanvasElement,
    onBeforeClear?: () => void
  ) {
    this.onBeforeClear = onBeforeClear;
    this.canvas = createCanvas(this.width, this.height);
    const c = this.canvas.getContext('2d');
    if (!c) throw new Error('2D context unavailable for LabelAtlasCache');
    this.ctx = c;
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.stripCanvas = createCanvas(this.width, 64);
    this.stripCtx = this.stripCanvas.getContext('2d');
  }

  public get source(): HTMLCanvasElement {
    return this.canvas;
  }

  public markClean(): void {
    this.dirty = false;
    this.needsFullUpload = false;
    this.dirtyMinY = this.height;
    this.dirtyMaxY = 0;
  }

  public extractDirtyStrip(): { y: number; canvas: HTMLCanvasElement } | null {
    if (!this.dirty || this.needsFullUpload || !this.stripCtx) return null;
    const y0 = Math.max(0, Math.min(this.height - 1, Math.floor(this.dirtyMinY)));
    const y1 = Math.max(y0 + 1, Math.min(this.height, Math.ceil(this.dirtyMaxY)));
    const sliceH = y1 - y0;
    if (sliceH <= 0 || sliceH > 512) return null;
    if (this.stripCanvas.height !== sliceH) {
      this.stripCanvas.height = sliceH;
    }
    this.stripCtx.clearRect(0, 0, this.width, sliceH);
    this.stripCtx.drawImage(this.canvas, 0, y0, this.width, sliceH, 0, 0, this.width, sliceH);
    return { y: y0, canvas: this.stripCanvas };
  }

  public clearAll(): void {
    this.map.clear();
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.curX = 2;
    this.curY = 2;
    this.shelfH = 0;
    this.dirty = true;
    this.needsFullUpload = true;
    this.dirtyMinY = 0;
    this.dirtyMaxY = this.height;
  }

  private static isDarkFillColor(hex: string): boolean {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return false;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum < 0.38;
  }

  public getOrBake(text: string, fontPx: number, colorHex: string, strokePx?: number): CachedLabelEntry {
    const isDarkFill = LabelAtlasCache.isDarkFillColor(colorHex);
    // Proportional slim stroke: never bloat small CJK characters, and NEVER put dark stroke around dark fill (#181425)!
    const effStroke =
      strokePx !== undefined && strokePx <= 0
        ? 0
        : isDarkFill
          ? 0.85
          : Math.max(1.15, Math.min(2.6, fontPx * 0.115));

    const key = `${text}|${fontPx}|${colorHex}|${effStroke.toFixed(2)}`;
    const hit = this.map.get(key);
    if (hit) return hit;

    const scale = 2;
    const px = Math.round(fontPx * scale);
    const fontStr = `400 ${px}px "${LabelAtlasCache.primaryFontFamily}", "NaiwaPixel", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", monospace`;
    this.ctx.font = fontStr;
    this.ctx.imageSmoothingEnabled = false;
    const metrics = this.ctx.measureText(text);
    const pad = Math.ceil(effStroke * scale) + 4;
    const boxW = Math.min(this.width - 4, Math.ceil(metrics.width) + pad * 2);
    const boxH = Math.ceil(px * 1.38) + pad * 2;

    if (this.curX + boxW + 2 > this.width) {
      this.curX = 2;
      this.curY += this.shelfH + 2;
      this.shelfH = 0;
    }
    if (this.curY + boxH + 2 > this.height) {
      this.onBeforeClear?.();
      this.clearAll();
    }

    const dx = this.curX;
    const dy = this.curY;
    this.ctx.save();
    this.ctx.font = fontStr;
    this.ctx.textBaseline = 'middle';
    this.ctx.textAlign = 'left';
    this.ctx.lineJoin = 'round';
    this.ctx.miterLimit = 2;
    if (effStroke > 0) {
      this.ctx.lineWidth = effStroke * scale;
      this.ctx.strokeStyle = isDarkFill ? 'rgba(255, 252, 230, 0.72)' : '#181425';
      this.ctx.strokeText(text, dx + pad, dy + boxH * 0.52);
    }
    this.ctx.fillStyle = colorHex;
    this.ctx.fillText(text, dx + pad, dy + boxH * 0.52);
    this.ctx.restore();

    const entry: CachedLabelEntry = {
      u0: dx / this.width,
      v0: dy / this.height,
      u1: (dx + boxW) / this.width,
      v1: (dy + boxH) / this.height,
      w: boxW / scale,
      h: boxH / scale
    };
    this.map.set(key, entry);
    this.curX += boxW + 3;
    if (boxH > this.shelfH) this.shelfH = boxH;
    this.dirtyMinY = Math.min(this.dirtyMinY, dy);
    this.dirtyMaxY = Math.max(this.dirtyMaxY, Math.min(this.height, dy + boxH + 1));
    this.dirty = true;
    return entry;
  }
}
