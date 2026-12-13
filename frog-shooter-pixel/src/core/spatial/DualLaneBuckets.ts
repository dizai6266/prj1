/**
 * 双车道 × 16 纵向切片空间分桶（预分配 Int32Array，全程 0 内存分配，将弹幕碰撞降至 O(N)）
 */
export const BUCKET_SLICES = 16;
export const BUCKET_HEIGHT = 55; // 覆盖 Y in [-40 .. 840]
const MAX_PER_CELL = 32;
const TOTAL_CELLS = 2 * BUCKET_SLICES;

export class DualLaneBuckets {
  private readonly counts = new Int32Array(TOTAL_CELLS);
  private readonly cells = new Int32Array(TOTAL_CELLS * MAX_PER_CELL);

  public clear(): void {
    this.counts.fill(0);
  }

  public yToSlice(y: number): number {
    const s = Math.floor((y + 40) / BUCKET_HEIGHT);
    return s < 0 ? 0 : s >= BUCKET_SLICES ? BUCKET_SLICES - 1 : s;
  }

  public insert(lane: 0 | 1, y: number, radius: number, poolIndex: number): void {
    const minS = this.yToSlice(y - radius);
    const maxS = this.yToSlice(y + radius);
    for (let s = minS; s <= maxS; s++) {
      const cellIdx = lane * BUCKET_SLICES + s;
      const c = this.counts[cellIdx];
      if (c < MAX_PER_CELL) {
        this.cells[cellIdx * MAX_PER_CELL + c] = poolIndex;
        this.counts[cellIdx] = c + 1;
      }
    }
  }

  public getCellCount(lane: 0 | 1, slice: number): number {
    return this.counts[lane * BUCKET_SLICES + slice];
  }

  public getCellEntry(lane: 0 | 1, slice: number, i: number): number {
    return this.cells[(lane * BUCKET_SLICES + slice) * MAX_PER_CELL + i];
  }
}
