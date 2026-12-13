/**
 * 高清 Retina 动态视口管理器（彻底解决真机 WebView / APK 发糊与长宽比拉伸问题）
 *
 * 原理：
 * 1. 逻辑宽度固定为 450，逻辑高度根据容器真实宽高比动态计算（如 20:9 手机为 450×1000），1:1 正方像素绝不拉伸变形；
 * 2. 物理缓冲区乘满手机原生 devicePixelRatio（最高支持 3.5x，即 1080p/2K 满血物理像素渲染）；
 * 3. 绘制时通过 ctx.setTransform(scale, 0, 0, scale, 0, 0) 将逻辑坐标无损映射到物理像素。
 */
export class Viewport {
  public readonly logicW = 450;
  public logicH = 800;
  public squadY = 670;
  public dpr = 1;
  public physicalW = 450;
  public physicalH = 800;
  public scale = 1;

  public resize(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): void {
    const parent = canvas.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : canvas.getBoundingClientRect();
    const cssW = Math.max(280, rect.width || 450);
    const cssH = Math.max(480, rect.height || 800);

    // Full native Android OLED/Retina DPR (up to 3.5x for 1440p screens!)
    this.dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 3.5);
    this.physicalW = Math.round(cssW * this.dpr);
    this.physicalH = Math.round(cssH * this.dpr);

    // Keep 1:1 aspect ratio in logical space — zero stretching!
    this.logicH = Math.max(720, Math.min(1100, Math.round(this.logicW * (cssH / cssW))));
    this.squadY = this.logicH - 132;
    this.scale = this.physicalW / this.logicW;

    if (canvas.width !== this.physicalW || canvas.height !== this.physicalH) {
      canvas.width = this.physicalW;
      canvas.height = this.physicalH;
    }

    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
  }
}
