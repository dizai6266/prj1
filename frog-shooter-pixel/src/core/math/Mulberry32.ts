/**
 * Mulberry32 确定性伪随机数生成器（严禁在 src/core 内使用 Math.random()）
 */
export class Mulberry32 {
  private state: number;

  constructor(seed = 123456789) {
    this.state = seed >>> 0 || 1;
  }

  public setSeed(seed: number): void {
    this.state = seed >>> 0 || 1;
  }

  public getState(): number {
    return this.state >>> 0;
  }

  /** Returns deterministic float in [0, 1) */
  public nextFloat(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  public range(min: number, max: number): number {
    return min + this.nextFloat() * (max - min);
  }
}
