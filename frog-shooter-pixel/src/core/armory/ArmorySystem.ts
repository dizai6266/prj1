export type EquipSlotType = 'blaster' | 'ammo' | 'charm' | 'ult';

export const EQUIP_SLOT_ORDER: readonly EquipSlotType[] = ['blaster', 'ammo', 'charm', 'ult'];
export const ARMORY_GRID_COLS = 4;
export const ARMORY_GRID_ROWS = 3;
export const ARMORY_GRID_SIZE = ARMORY_GRID_COLS * ARMORY_GRID_ROWS; // 12 cells (3x4)
export const MAX_EQUIP_LEVEL = 18;

export interface ArmoryItem {
  uid: number;
  slot: EquipSlotType;
  level: number;
}

export interface ArmoryState {
  nextUid: number;
  pendingCrates: number;
  craftCount: number;
  equipped: Record<EquipSlotType, ArmoryItem | null>;
  grid: (ArmoryItem | null)[];
}

export interface ArmoryCombatBonuses {
  atkMult: number;
  bonusPellets: number;
  frostSlowPct: number;
  frostDuration: number;
  bounceCount: number;
  critChanceBonus: number;
  xpGainMult: number;
  startingShields: number;
  ultDamageMult: number;
  ultChargeMult: number;
  ultOverdriveSec: number;
  gearPowerBonus: number;
}

export interface RarityVisual {
  tierName: string;
  colorHex: string;
  r: number;
  g: number;
  b: number;
}

const RARITY_TABLE: readonly RarityVisual[] = [
  { tierName: '普通', colorHex: '#E2E8F0', r: 0.89, g: 0.91, b: 0.94 }, // Lv.1
  { tierName: '精良', colorHex: '#4ADE80', r: 0.29, g: 0.87, b: 0.5 },  // Lv.2
  { tierName: '稀有', colorHex: '#38BDF8', r: 0.22, g: 0.74, b: 0.97 }, // Lv.3
  { tierName: '史诗', colorHex: '#C084FC', r: 0.75, g: 0.52, b: 0.99 }, // Lv.4
  { tierName: '传说', colorHex: '#FACC15', r: 0.98, g: 0.8, b: 0.08 },  // Lv.5
  { tierName: '神话', colorHex: '#FB7185', r: 0.98, g: 0.44, b: 0.52 }, // Lv.6
  { tierName: '曜金', colorHex: '#F59E0B', r: 0.96, g: 0.62, b: 0.04 }, // Lv.7
  { tierName: '曜金', colorHex: '#F59E0B', r: 0.96, g: 0.62, b: 0.04 }, // Lv.8
  { tierName: '曜金', colorHex: '#F59E0B', r: 0.96, g: 0.62, b: 0.04 }, // Lv.9
  { tierName: '不朽', colorHex: '#F43F5E', r: 0.96, g: 0.25, b: 0.37 }, // Lv.10
  { tierName: '不朽', colorHex: '#F43F5E', r: 0.96, g: 0.25, b: 0.37 }, // Lv.11
  { tierName: '不朽', colorHex: '#22D3EE', r: 0.13, g: 0.83, b: 0.93 }, // Lv.12 (Radiant Apex)
  { tierName: '虚空', colorHex: '#E879F9', r: 0.91, g: 0.47, b: 0.98 }, // Lv.13 (Vol.2 Void)
  { tierName: '虚空', colorHex: '#E879F9', r: 0.91, g: 0.47, b: 0.98 }, // Lv.14
  { tierName: '虚空', colorHex: '#FB7185', r: 0.98, g: 0.44, b: 0.52 }, // Lv.15
  { tierName: '星海', colorHex: '#FDE047', r: 0.99, g: 0.88, b: 0.28 }, // Lv.16 (Vol.3 Starlight)
  { tierName: '星海', colorHex: '#67E8F9', r: 0.40, g: 0.91, b: 0.98 }, // Lv.17
  { tierName: '创世', colorHex: '#FEF08A', r: 1.00, g: 0.94, b: 0.54 }  // Lv.18 (Cosmic Apex)
];

export const SLOT_META: Record<
  EquipSlotType,
  { slotLabel: string; baseName: string; spriteKey: string; tierNames: readonly [string, string, string, string] }
> = {
  blaster: {
    slotLabel: '主武器',
    baseName: '激射鼠炮',
    spriteKey: 'eq_blaster',
    tierNames: ['萝卜水枪', '突击鼠步枪', '双管加特林', '星际离子巨炮']
  },
  ammo: {
    slotLabel: '弹药芯',
    baseName: '极寒弹芯',
    spriteKey: 'eq_ammo',
    tierNames: ['冰晶单弹', '双联极寒弹', '霜火榴弹匣', '量子聚变弹仓']
  },
  charm: {
    slotLabel: '幸运符',
    baseName: '四叶鼠符',
    spriteKey: 'eq_charm',
    tierNames: ['嫩芽鼠符', '翡翠圣鼠符', '黄金星月徽', '宇宙王冠圣符']
  },
  ult: {
    slotLabel: '表情包核',
    baseName: '大招核心',
    spriteKey: 'eq_ult',
    tierNames: ['微光星核', '棱镜大招核', '烈焰星轮核', '虹光超新星核']
  }
};

export function getArmoryVisualTier(level: number): 1 | 2 | 3 | 4 {
  if (level >= 10) return 4;
  if (level >= 7) return 3;
  if (level >= 4) return 2;
  return 1;
}

export function getArmoryItemSpriteKey(slot: EquipSlotType, level: number): string {
  const tier = getArmoryVisualTier(level);
  const base = SLOT_META[slot].spriteKey;
  return tier === 1 ? base : `${base}_t${tier}`;
}

export function createInitialArmoryState(): ArmoryState {
  return {
    nextUid: 1,
    pendingCrates: 2,
    craftCount: 0,
    equipped: {
      blaster: null,
      ammo: null,
      charm: null,
      ult: null
    },
    grid: new Array<ArmoryItem | null>(ARMORY_GRID_SIZE).fill(null)
  };
}

export function normalizeArmoryState(raw?: Partial<ArmoryState>): ArmoryState {
  const base = createInitialArmoryState();
  if (!raw) return base;
  const isValidSlot = (s: unknown): s is EquipSlotType =>
    typeof s === 'string' && (EQUIP_SLOT_ORDER as readonly string[]).includes(s);
  const clampItem = (it?: ArmoryItem | null, expectedSlot?: EquipSlotType): ArmoryItem | null => {
    if (!it || !isValidSlot(it.slot)) return null;
    if (expectedSlot && it.slot !== expectedSlot) return null;
    const rawUid = typeof it.uid === 'number' && Number.isFinite(it.uid) ? Math.max(1, Math.floor(it.uid)) : 1;
    const rawLv = typeof it.level === 'number' && Number.isFinite(it.level) ? Math.floor(it.level) : 1;
    return {
      uid: rawUid,
      slot: it.slot,
      level: Math.max(1, Math.min(MAX_EQUIP_LEVEL, rawLv))
    };
  };
  const grid = new Array<ArmoryItem | null>(ARMORY_GRID_SIZE).fill(null);
  if (Array.isArray(raw.grid)) {
    for (let i = 0; i < ARMORY_GRID_SIZE && i < raw.grid.length; i++) {
      grid[i] = clampItem(raw.grid[i]);
    }
  }
  return {
    nextUid:
      typeof raw.nextUid === 'number' && Number.isFinite(raw.nextUid) && raw.nextUid >= 1
        ? Math.floor(raw.nextUid)
        : base.nextUid,
    pendingCrates:
      typeof raw.pendingCrates === 'number' && Number.isFinite(raw.pendingCrates) && raw.pendingCrates >= 0
        ? Math.floor(raw.pendingCrates)
        : base.pendingCrates,
    craftCount:
      typeof raw.craftCount === 'number' && Number.isFinite(raw.craftCount) && raw.craftCount >= 0
        ? Math.floor(raw.craftCount)
        : base.craftCount,
    equipped: {
      blaster: clampItem(raw.equipped?.blaster, 'blaster'),
      ammo: clampItem(raw.equipped?.ammo, 'ammo'),
      charm: clampItem(raw.equipped?.charm, 'charm'),
      ult: clampItem(raw.equipped?.ult, 'ult')
    },
    grid
  };
}

export function getRarityVisual(level: number): RarityVisual {
  const idx = Math.max(0, Math.min(RARITY_TABLE.length - 1, level - 1));
  return RARITY_TABLE[idx];
}

export function getItemSummary(item: Readonly<ArmoryItem>): {
  title: string;
  effectText: string;
  spriteKey: string;
  colorHex: string;
} {
  const meta = SLOT_META[item.slot];
  const rar = getRarityVisual(item.level);
  const lv = item.level;
  let effectText = '';
  if (item.slot === 'blaster') {
    const atkPct = Math.round(lv * 6);
    const pel = lv >= 10 ? 2 : lv >= 4 ? 1 : 0;
    effectText = pel > 0 ? `火力+${atkPct}% · 散射弹道+${pel}` : `火力+${atkPct}%`;
  } else if (item.slot === 'ammo') {
    const slow = Math.round(Math.min(0.45, 0.14 + lv * 0.025) * 100);
    const bounce = lv >= 15 ? 3 : lv >= 8 ? 2 : lv >= 3 ? 1 : 0;
    const shredPct = lv >= 13 ? (lv - 12) * 4 : 0;
    if (shredPct > 0) {
      effectText = `冰缓${slow}% · 弹射+${bounce}次 · 破甲+${shredPct}%`;
    } else {
      effectText = bounce > 0 ? `冰缓${slow}% · 弹射+${bounce}次` : `命中附带冰缓${slow}%`;
    }
  } else if (item.slot === 'charm') {
    const crit = Number((lv * 1.8).toFixed(1));
    const sh = lv >= 10 ? 2 : lv >= 4 ? 1 : 0;
    effectText = sh > 0 ? `暴击+${crit}% · 开局圣盾+${sh}` : `暴击+${crit}% · 经验+${lv * 6}%`;
  } else {
    const dmgPct = Math.round(lv * 6);
    const chgPct = Math.round(lv * 6);
    effectText = `表情包大招威力+${dmgPct}% · 充能+${chgPct}%`;
  }
  const tierIdx = getArmoryVisualTier(lv) - 1;
  return {
    title: `${rar.tierName}·${meta.tierNames[tierIdx]} Lv.${lv}`,
    effectText,
    spriteKey: getArmoryItemSpriteKey(item.slot, lv),
    colorHex: rar.colorHex
  };
}

const CHAPTER_CRAFT_CAP: readonly number[] = [
  140, 240, 360, 520, 720, 980, 1320, 1750, 2300, 3000, // Ch.1-10 (Vol.1)
  3800, 4700, 5700, 6900, 8200, 9600, 11200, 13000, 15000, 17200, // Ch.11-20 (Vol.2)
  19800, 22600, 25800, 29400, 33500, 38000, 43000, 48500, 54500, 61000 // Ch.21-30 (Vol.3)
];

/**
 * 兵工厂金币铸造盲盒定价：与当前已解锁章节（1~30章）的保底掉落等级对齐，
 * 杜绝后期低价白嫖高阶神装的数值崩坏。
 */
export function getCraftCoinCost(armory: Readonly<ArmoryState>, unlockedStage = 1): number {
  const ch = Math.max(1, Math.min(30, Math.ceil(Math.max(1, unlockedStage) / 10)));
  const cap = CHAPTER_CRAFT_CAP[ch - 1];
  if (ch === 1) {
    return Math.min(cap, 45 + armory.craftCount * 10);
  }
  const ramp = Math.min(1, 0.78 + Math.min(4, armory.craftCount) * 0.055);
  return Math.round(cap * ramp);
}

export function countEmptyGridCells(armory: Readonly<ArmoryState>): number {
  let empty = 0;
  for (const cell of armory.grid) {
    if (!cell) empty++;
  }
  return empty;
}

/**
 * 章节保底掉落等级（防 300 关低阶废铁卡死 3x4 工作台）：
 * Ch.1-2 -> Lv.1, ..., Ch.10 -> Lv.9, Ch.11-20 -> Lv.10..13, Ch.21-30 -> Lv.14..16
 */
export function getChapterMinDropLevel(unlockedStage: number): number {
  const ch = Math.max(1, Math.min(30, Math.ceil(Math.max(1, unlockedStage) / 10)));
  if (ch <= 10) return Math.max(1, ch - 1);
  if (ch <= 20) return 9 + Math.ceil((ch - 10) * 0.4); // 10..13
  return Math.min(MAX_EQUIP_LEVEL - 2, 13 + Math.ceil((ch - 20) * 0.3)); // 14..16
}

/**
 * 自动将工作台中低于当前章节保底等级的旧装备免费提阶至 minLevel，消除跨章废件占格死锁
 */
export function autoPromoteOutdatedGridItems(armory: ArmoryState, minLevel: number): number {
  const floorLv = Math.max(1, Math.min(MAX_EQUIP_LEVEL, Math.floor(minLevel)));
  if (floorLv <= 1) return 0;
  let promoted = 0;
  for (let i = 0; i < armory.grid.length; i++) {
    const cell = armory.grid[i];
    if (cell && cell.level < floorLv) {
      cell.level = floorLv;
      promoted++;
    }
  }
  return promoted;
}

function freeWorkbenchSlotOnFullGrid(
  armory: ArmoryState,
  allowedSlots?: readonly EquipSlotType[],
  unlockedStage = 1
): { freed: boolean; recycledCoins: number } {
  // 1. If any two grid items share the same level < MAX_EQUIP_LEVEL (even across different slots),
  // fuse them into level + 1 (preferring lowest level pair first to preserve top gear!).
  let pairA = -1;
  let pairB = -1;
  let pairLv = Infinity;
  for (let i = 0; i < armory.grid.length; i++) {
    const a = armory.grid[i];
    if (!a || a.level >= MAX_EQUIP_LEVEL || a.level >= pairLv) continue;
    for (let j = i + 1; j < armory.grid.length; j++) {
      const b = armory.grid[j];
      if (b && b.level === a.level) {
        pairA = i;
        pairB = j;
        pairLv = a.level;
        break;
      }
    }
  }

  if (pairA !== -1 && pairB !== -1) {
    const itemA = armory.grid[pairA]!;
    const itemB = armory.grid[pairB]!;
    const eqLvA = armory.equipped[itemA.slot]?.level ?? 0;
    const eqLvB = armory.equipped[itemB.slot]?.level ?? 0;
    // Upgrade whichever slot benefits equipped progression more, and free the other slot!
    const keepIdx = eqLvA <= eqLvB ? pairA : pairB;
    const clearIdx = keepIdx === pairA ? pairB : pairA;
    armory.grid[keepIdx]!.level = Math.min(MAX_EQUIP_LEVEL, armory.grid[keepIdx]!.level + 1);
    armory.grid[clearIdx] = null;
    quickMergeAndEquipAll(armory, allowedSlots);
    return { freed: true, recycledCoins: 0 };
  }

  // 2. Auto-equip any strictly better items first (strictly respecting unlocked slots!)
  for (let i = 0; i < armory.grid.length; i++) {
    tryAutoEquipBetter(armory, i, allowedSlots);
  }
  if (countEmptyGridCells(armory) > 0) {
    return { freed: true, recycledCoins: 0 };
  }

  // 3. Otherwise (e.g. 12 distinct unmergeable levels or excess Lv.12 max items sitting in grid),
  // automatically recycle the lowest-level (tie-breaker: oldest uid) redundant grid cell WITH fair coin refund!
  let victimIdx = -1;
  let victimLv = Infinity;
  let victimUid = Infinity;
  for (let i = 0; i < armory.grid.length; i++) {
    const cell = armory.grid[i];
    if (!cell) continue;
    if (cell.level < victimLv || (cell.level === victimLv && cell.uid < victimUid)) {
      victimLv = cell.level;
      victimUid = cell.uid;
      victimIdx = i;
    }
  }

  if (victimIdx !== -1) {
    const victim = armory.grid[victimIdx]!;
    const refund = getDisassembleCoinValue(victim, unlockedStage);
    armory.grid[victimIdx] = null;
    return { freed: true, recycledCoins: refund };
  }
  return { freed: false, recycledCoins: 0 };
}

/**
 * 装备拆解返币：严格锚定章节抽盒成本的 35%（且 Ch.1 首抽基准 28 币 < 45 币），
 * 确保任意章节、任意等级均无法通过「抽盒→拆解」倒挂刷币。
 */
export function getDisassembleCoinValue(item: Readonly<ArmoryItem>, unlockedStage = 1): number {
  const ch = Math.max(1, Math.min(30, Math.ceil(Math.max(1, unlockedStage) / 10)));
  const floorLv = getChapterMinDropLevel(unlockedStage);
  const baseCap = CHAPTER_CRAFT_CAP[ch - 1];
  const baseRefund = ch === 1 ? 28 : Math.max(40, Math.round(baseCap * 0.35));
  const delta = item.level - floorLv;
  if (delta <= 0) {
    return Math.max(18, Math.round(baseRefund * Math.pow(0.82, Math.abs(delta))));
  }
  return Math.round(baseRefund * Math.pow(1.48, Math.min(6, delta)));
}

export function disassembleArmoryGridItem(
  armory: ArmoryState,
  gridIndex: number,
  unlockedStage = 1
): { item: ArmoryItem; coins: number } | null {
  if (!Number.isInteger(gridIndex) || gridIndex < 0 || gridIndex >= ARMORY_GRID_SIZE) {
    return null;
  }
  const item = armory.grid[gridIndex];
  if (!item) return null;
  armory.grid[gridIndex] = null;
  const coins = getDisassembleCoinValue(item, unlockedStage);
  return { item, coins };
}

/**
 * 将工作台现有装备按「品阶从高到低 + 部位有序」整齐排齐到前排，空格留在末尾。
 */
export function sortAndCompactArmoryGrid(armory: ArmoryState): void {
  const items: ArmoryItem[] = [];
  for (let i = 0; i < armory.grid.length; i++) {
    const cell = armory.grid[i];
    if (cell) items.push(cell);
    armory.grid[i] = null;
  }
  const slotRank: Record<EquipSlotType, number> = { blaster: 0, ammo: 1, charm: 2, ult: 3 };
  items.sort((a, b) => {
    if (b.level !== a.level) return b.level - a.level;
    if (slotRank[a.slot] !== slotRank[b.slot]) return slotRank[a.slot] - slotRank[b.slot];
    return a.uid - b.uid;
  });
  for (let i = 0; i < items.length && i < armory.grid.length; i++) {
    armory.grid[i] = items[i];
  }
}

/**
 * 一键整理（合并 + 排齐 + 保护性清理最低阶旧装）：
 * 1. 先执行全自动合成与穿戴（严格校验已解锁槽位）并按品阶排齐工作台；
 * 2. 严格保护所有高阶合成坯（距离当前已穿戴仅差 1 级及以上的 `cell.level >= eqLv - 1` 绝不误卖）；
 * 3. 若空格不足 3 格，仅从最低等级的淘汰旧装（`level <= eqLv - 2` 或满阶溢出重复件）中逐件回收，
 *    腾满 3 格即止，绝不把整个工作台装备全部卖光！
 * 4. 极端死锁兜底：若清理后依然 0 空格，仅回收最底层的 1 件腾格。
 */
export function recycleRedundantGridItems(
  armory: ArmoryState,
  unlockedStage = 1,
  allowedSlots?: readonly EquipSlotType[]
): { count: number; coins: number } {
  quickMergeAndEquipAll(armory, allowedSlots);
  sortAndCompactArmoryGrid(armory);
  let count = 0;
  let coins = 0;
  const TARGET_EMPTY_CELLS = 3;

  if (countEmptyGridCells(armory) < TARGET_EMPTY_CELLS) {
    // Collect ONLY strictly low-tier trash (<= eqLv - 2) or excess MAX_EQUIP_LEVEL duplicates, lowest level first!
    const safeCandidates: { idx: number; item: ArmoryItem }[] = [];
    for (let i = 0; i < armory.grid.length; i++) {
      const cell = armory.grid[i];
      if (!cell) continue;
      const eqLv = armory.equipped[cell.slot]?.level ?? 0;
      const isExcessMax = cell.level >= MAX_EQUIP_LEVEL && eqLv >= MAX_EQUIP_LEVEL;
      const isLowTrash = eqLv >= 2 && cell.level <= eqLv - 2;
      if (isExcessMax || isLowTrash) {
        safeCandidates.push({ idx: i, item: cell });
      }
    }
    safeCandidates.sort((a, b) => {
      if (a.item.level !== b.item.level) return a.item.level - b.item.level;
      return a.item.uid - b.item.uid;
    });

    for (const cand of safeCandidates) {
      if (countEmptyGridCells(armory) >= TARGET_EMPTY_CELLS) break;
      coins += getDisassembleCoinValue(cand.item, unlockedStage);
      count++;
      armory.grid[cand.idx] = null;
    }

    // Emergency deadlock guard ONLY when 0 empty cells remain: recycle at most 1 lowest-level item (never wipe board!)
    if (countEmptyGridCells(armory) === 0) {
      let victimIdx = -1;
      let victimLv = Infinity;
      let victimUid = Infinity;
      for (let i = 0; i < armory.grid.length; i++) {
        const cell = armory.grid[i];
        if (!cell) continue;
        if (cell.level < victimLv || (cell.level === victimLv && cell.uid < victimUid)) {
          victimLv = cell.level;
          victimUid = cell.uid;
          victimIdx = i;
        }
      }
      if (victimIdx !== -1) {
        const victim = armory.grid[victimIdx]!;
        coins += getDisassembleCoinValue(victim, unlockedStage);
        count++;
        armory.grid[victimIdx] = null;
      }
    }
    sortAndCompactArmoryGrid(armory);
  }
  return { count, coins };
}

/**
 * 在 3x4 工作台生成一件装备；前 2 次必定掉落同款激射鼠炮以确保新手 100% 体验首次拖拽合成！
 * 集成章节保底自动提阶 + 满格自动合成/跨槽升阶/冗余熔炼腾格保护，确保 100% 零死锁永不返回 null。
 */
export function spawnArmoryItem(
  armory: ArmoryState,
  deterministicRoll: number,
  minLevel = 1,
  allowedSlots?: readonly EquipSlotType[],
  unlockedStage = 1
): { gridIndex: number; item: ArmoryItem; recycledCoins: number } | null {
  const floorLv = Math.max(1, Math.min(MAX_EQUIP_LEVEL, Math.floor(minLevel)));
  let recycledCoins = 0;

  if (floorLv > 1) {
    autoPromoteOutdatedGridItems(armory, floorLv);
  }
  if (countEmptyGridCells(armory) === 0) {
    quickMergeAndEquipAll(armory, allowedSlots);
  }
  if (countEmptyGridCells(armory) === 0) {
    const freedRes = freeWorkbenchSlotOnFullGrid(armory, allowedSlots, unlockedStage);
    recycledCoins += freedRes.recycledCoins;
  }

  let emptyIdx = -1;
  for (let i = 0; i < armory.grid.length; i++) {
    if (!armory.grid[i]) {
      emptyIdx = i;
      break;
    }
  }
  if (emptyIdx === -1) {
    // Ultimate safety fallback: clear index 0 so spawn can never fail
    emptyIdx = 0;
    armory.grid[0] = null;
  }

  let slot: EquipSlotType;
  let level = floorLv;

  const slotPool = allowedSlots && allowedSlots.length > 0 ? allowedSlots : EQUIP_SLOT_ORDER;
  if (armory.craftCount < 2 && slotPool.includes('blaster')) {
    slot = 'blaster';
    level = floorLv;
  } else {
    const h = Math.abs(deterministicRoll | 0);
    slot = slotPool[h % slotPool.length];
    if ((h >>> 4) % 100 < 22 && armory.craftCount >= 4) {
      level = Math.min(MAX_EQUIP_LEVEL, floorLv + 1);
    }
  }

  const item: ArmoryItem = {
    uid: armory.nextUid++,
    slot,
    level
  };
  armory.grid[emptyIdx] = item;
  armory.craftCount++;
  return { gridIndex: emptyIdx, item, recycledCoins };
}

export function tryAutoEquipBetter(
  armory: ArmoryState,
  gridIdx: number,
  allowedSlots?: readonly EquipSlotType[]
): boolean {
  const item = armory.grid[gridIdx];
  if (!item) return false;
  if (allowedSlots && !allowedSlots.includes(item.slot)) return false;
  const cur = armory.equipped[item.slot];
  if (!cur) {
    armory.equipped[item.slot] = item;
    armory.grid[gridIdx] = null;
    return true;
  }
  if (item.level > cur.level) {
    armory.equipped[item.slot] = item;
    armory.grid[gridIdx] = cur;
    return true;
  }
  return false;
}

export type MergeMoveOutcome = 'merged' | 'equipped' | 'swapped' | 'moved' | 'noop';

export function dragGridToGrid(
  armory: ArmoryState,
  fromIdx: number,
  toIdx: number
): MergeMoveOutcome {
  if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= ARMORY_GRID_SIZE || toIdx >= ARMORY_GRID_SIZE) {
    return 'noop';
  }
  const src = armory.grid[fromIdx];
  if (!src) return 'noop';
  const dst = armory.grid[toIdx];

  if (!dst) {
    armory.grid[toIdx] = src;
    armory.grid[fromIdx] = null;
    return 'moved';
  }

  if (src.slot === dst.slot && src.level === dst.level && dst.level < MAX_EQUIP_LEVEL) {
    dst.level += 1;
    armory.grid[fromIdx] = null;
    return 'merged';
  }

  armory.grid[toIdx] = src;
  armory.grid[fromIdx] = dst;
  return 'swapped';
}

export function dragGridToEquipSlot(
  armory: ArmoryState,
  fromIdx: number,
  targetSlot: EquipSlotType,
  allowedSlots?: readonly EquipSlotType[]
): MergeMoveOutcome {
  if (allowedSlots && !allowedSlots.includes(targetSlot)) return 'noop';
  const src = armory.grid[fromIdx];
  if (!src || src.slot !== targetSlot) return 'noop';

  const cur = armory.equipped[targetSlot];
  if (!cur) {
    armory.equipped[targetSlot] = src;
    armory.grid[fromIdx] = null;
    return 'equipped';
  }

  if (cur.slot === src.slot && cur.level === src.level && cur.level < MAX_EQUIP_LEVEL) {
    cur.level += 1;
    armory.grid[fromIdx] = null;
    return 'merged';
  }

  armory.equipped[targetSlot] = src;
  armory.grid[fromIdx] = cur;
  return 'equipped';
}

export function findFirstMergePair(
  armory: Readonly<ArmoryState>,
  allowedSlots?: readonly EquipSlotType[]
): { fromIdx: number; toIdx: number; toEquipSlot?: EquipSlotType } | null {
  // Check grid-to-equipped direct merge first!
  for (let i = 0; i < armory.grid.length; i++) {
    const g = armory.grid[i];
    if (!g || g.level >= MAX_EQUIP_LEVEL) continue;
    if (allowedSlots && !allowedSlots.includes(g.slot)) continue;
    const eq = armory.equipped[g.slot];
    if (eq && eq.level === g.level) {
      return { fromIdx: i, toIdx: -1, toEquipSlot: g.slot };
    }
  }
  // Check grid-to-grid merge pair
  for (let i = 0; i < armory.grid.length; i++) {
    const a = armory.grid[i];
    if (!a || a.level >= MAX_EQUIP_LEVEL) continue;
    for (let j = i + 1; j < armory.grid.length; j++) {
      const b = armory.grid[j];
      if (b && a.slot === b.slot && a.level === b.level) {
        return { fromIdx: i, toIdx: j };
      }
    }
  }
  return null;
}

export function quickMergeAndEquipAll(
  armory: ArmoryState,
  allowedSlots?: readonly EquipSlotType[]
): number {
  let actions = 0;
  let guard = 0;
  while (guard++ < 64) {
    const pair = findFirstMergePair(armory, allowedSlots);
    if (!pair) break;
    if (pair.toEquipSlot) {
      dragGridToEquipSlot(armory, pair.fromIdx, pair.toEquipSlot, allowedSlots);
    } else {
      dragGridToGrid(armory, pair.fromIdx, pair.toIdx);
    }
    actions++;
  }
  for (let i = 0; i < armory.grid.length; i++) {
    if (tryAutoEquipBetter(armory, i, allowedSlots)) actions++;
  }
  return actions;
}

export function computeArmoryBonuses(armory?: Readonly<ArmoryState>): ArmoryCombatBonuses {
  if (!armory) {
    return {
      atkMult: 1.0,
      bonusPellets: 0,
      frostSlowPct: 0,
      frostDuration: 0,
      bounceCount: 0,
      critChanceBonus: 0,
      xpGainMult: 1.0,
      startingShields: 0,
      ultDamageMult: 1.0,
      ultChargeMult: 1.0,
      ultOverdriveSec: 4.0,
      gearPowerBonus: 0
    };
  }

  const blLv = armory.equipped.blaster?.level ?? 0;
  const amLv = armory.equipped.ammo?.level ?? 0;
  const chLv = armory.equipped.charm?.level ?? 0;
  const ulLv = armory.equipped.ult?.level ?? 0;

  const ammoShredAtk = amLv >= 13 ? (amLv - 12) * 0.04 : 0;
  const atkMult = 1 + blLv * 0.06 + ammoShredAtk;
  const bonusPellets = blLv >= 10 ? 2 : blLv >= 4 ? 1 : 0;
  const frostSlowPct = amLv > 0 ? Math.min(0.45, 0.14 + amLv * 0.025) : 0;
  const frostDuration = amLv > 0 ? 1.6 + amLv * 0.16 : 0;
  const bounceCount = amLv >= 15 ? 3 : amLv >= 8 ? 2 : amLv >= 3 ? 1 : 0;
  const critChanceBonus = chLv * 0.018;
  const xpGainMult = 1 + chLv * 0.06;
  const startingShields = chLv >= 10 ? 2 : chLv >= 4 ? 1 : 0;
  const ultDamageMult = 1 + ulLv * 0.06;
  const ultChargeMult = 1 + ulLv * 0.06;
  const ultOverdriveSec = 4.0 + ulLv * 0.25;

  const gearPowerBonus =
    (blLv > 0 ? Math.round(19 * Math.pow(1.32, blLv - 1)) : 0) +
    (amLv > 0 ? Math.round(22 * Math.pow(1.32, amLv - 1)) : 0) +
    (chLv > 0 ? Math.round(20 * Math.pow(1.32, chLv - 1)) : 0) +
    (ulLv > 0 ? Math.round(27 * Math.pow(1.32, ulLv - 1)) : 0);

  return {
    atkMult,
    bonusPellets,
    frostSlowPct,
    frostDuration,
    bounceCount,
    critChanceBonus,
    xpGainMult,
    startingShields,
    ultDamageMult,
    ultChargeMult,
    ultOverdriveSec,
    gearPowerBonus
  };
}
