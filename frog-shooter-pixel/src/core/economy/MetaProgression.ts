import { ConfigRegistry } from '../../config/ConfigRegistry';
import {
  HeroId,
  MAX_CAMPAIGN_CHAPTER,
  MAX_CAMPAIGN_STAGE,
  UpgradeConfig,
  UpgradeId
} from '../../config/schema';
import {
  ARMORY_GRID_SIZE,
  ArmoryState,
  computeArmoryBonuses,
  createInitialArmoryState,
  EQUIP_SLOT_ORDER,
  EquipSlotType,
  MAX_EQUIP_LEVEL,
  normalizeArmoryState
} from '../armory/ArmorySystem';

export type UltimateMemeId = 'laugh' | 'boxing' | 'glance' | 'stare' | 'rare_beam' | 'naishi' | 'naishu';

export interface UltimateMemeDef {
  id: UltimateMemeId;
  name: string;
  shout: string;
  tag: string;
  desc: string;
  spriteKey: string;
  accentHex: string;
  /** Required cleared stage number to unlock (0 = unlocked from start; e.g. 3 = clear Stage 3 -> unlockedStage >= 4) */
  unlockClearStage: number;
}

export const ULTIMATE_MEME_ORDER: readonly UltimateMemeId[] = [
  'laugh',
  'boxing',
  'glance',
  'stare',
  'rare_beam',
  'naishi',
  'naishu'
];

export const ULTIMATE_MEME_DEFS: Record<UltimateMemeId, UltimateMemeDef> = {
  laugh: {
    id: 'laugh',
    name: '山头尖叫·啊啊啊',
    shout: '山头齐吼·弹幕震反！',
    tag: '弹反护盾',
    desc: '将全场Boss弹幕震反成追踪金弹 + 3道实体扩散声波环 + 圣盾与爆币',
    spriteKey: 'ult_laugh',
    accentHex: '#FACC15',
    unlockClearStage: 0
  },
  boxing: {
    id: 'boxing',
    name: '地洞猛冲·土拨拳',
    shout: '摆出架势·四记土拨重拳破防！',
    tag: '实体重拳',
    desc: '左右双道发射4记实体重拳横扫冲锋 · 3倍破锁2.2倍破盾击退',
    spriteKey: 'ult_boxing',
    accentHex: '#FF4D4F',
    unlockClearStage: 3
  },
  glance: {
    id: 'glance',
    name: '草原死亡凝视',
    shout: '惊鸿一瞥·定身点射处决！',
    tag: '锁头处决',
    desc: '定身敌群3.2秒 + 锁头狙击5道精准贯穿雷光 · 2.6倍斩杀杂兵',
    spriteKey: 'ult_glance',
    accentHex: '#C084FC',
    unlockClearStage: 7
  },
  stare: {
    id: 'stare',
    name: '抱爪审视',
    shout: '高冷审视·八连冰锥落雷！',
    tag: '寒霜冰锥',
    desc: '5秒全屏65%极寒减速 + 精准召唤8枚实体冰锥钉击敌群与Boss',
    spriteKey: 'ult_stare',
    accentHex: '#22D3EE',
    unlockClearStage: 12
  },
  rare_beam: {
    id: 'rare_beam',
    name: '彩虹金萝卜陨石',
    shout: '巨型萝卜降临·五连星陨轰炸！',
    tag: '轨道星陨',
    desc: '精准锁头空投5根巨型彩虹金萝卜陨石砸地重震 · 2倍破盾 + 6秒过载',
    spriteKey: 'ult_rare_beam',
    accentHex: '#F472B6',
    unlockClearStage: 20
  },
  naishi: {
    id: 'naishi',
    name: '黄金土堆·地洞炸弹',
    shout: '黄金土堆空投·嘲讽引爆！',
    tag: '实体嘲讽',
    desc: '战场实投3座实体黄金土堆嘲讽拉怪3.2秒 · 倒计时连环引爆 + 圣盾',
    spriteKey: 'ult_naishi',
    accentHex: '#F59E0B',
    unlockClearStage: 10
  },
  naishu: {
    id: 'naishu',
    name: '土拨鼠旋风·聚怪',
    shout: '六只小土拨鼠·冲锋撕咬！',
    tag: '实体鼠群',
    desc: '召唤6只实体小土拨鼠全屏追咬4秒 · 强力向中心聚怪并收尾聚爆',
    spriteKey: 'ult_naishu',
    accentHex: '#38BDF8',
    unlockClearStage: 16
  }
};

/** Required cleared stage number before each Tech Lab upgrade unlocks (legacy saves with lv > 1 stay unlocked!) */
export const TECH_UNLOCK_CLEAR_STAGE: Record<UpgradeId, number> = {
  atk: 1,   // 通关第 1 关解锁火力升级
  rate: 3,  // 通关第 3 关解锁射速强化
  squad: 5  // 通关第 5 关解锁开局人数
};

/** Required cleared stage number before each Armory slot unlocks (legacy saves with equipped gear stay unlocked!) */
export const ARMORY_SLOT_UNLOCK_CLEAR_STAGE: Record<EquipSlotType, number> = {
  blaster: 0, // 初始开放主武器槽
  ammo: 3,    // 通关第 3 关解锁弹药芯槽
  charm: 10,  // 通关第 10 关解锁幸运符槽
  ult: 15     // 通关第 15 关解锁表情包大招核槽
};

export const MAX_ULTIMATE_LEVEL = 10;

const ULTIMATE_BASE_UPGRADE_COST: Record<UltimateMemeId, number> = {
  laugh: 120,
  boxing: 180,
  glance: 260,
  stare: 380,
  rare_beam: 550,
  naishi: 320,
  naishu: 440
};

const ULTIMATE_BASE_BOSS_CAP: Record<UltimateMemeId, number> = {
  laugh: 0.21,
  boxing: 0.24,
  glance: 0.23,
  stare: 0.20,
  rare_beam: 0.28,
  naishi: 0.23,
  naishu: 0.22
};

export function createInitialUltimateLevels(): Record<UltimateMemeId, number> {
  return {
    laugh: 1,
    boxing: 1,
    glance: 1,
    stare: 1,
    rare_beam: 1,
    naishi: 1,
    naishu: 1
  };
}

export function getUltimateLevel(save: Readonly<SaveSnapshot>, id: UltimateMemeId): number {
  const raw = save.ultimateLevels?.[id];
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 1;
  return Math.max(1, Math.min(MAX_ULTIMATE_LEVEL, Math.floor(raw)));
}

export function getUltimateUpgradeCost(save: Readonly<SaveSnapshot>, id: UltimateMemeId): number {
  if (!isUltimateMemeUnlocked(save, id)) return 0;
  const lv = getUltimateLevel(save, id);
  if (lv >= MAX_ULTIMATE_LEVEL) return 0;
  const base = ULTIMATE_BASE_UPGRADE_COST[id] ?? 150;
  return Math.round(base * Math.pow(1.38, lv - 1));
}

export function getUltimateLevelDmgMult(save: Readonly<SaveSnapshot>, id: UltimateMemeId): number {
  const lv = getUltimateLevel(save, id);
  return Number((1.0 + (lv - 1) * 0.12).toFixed(2));
}

export function getUltimateBossHpCapPct(save: Readonly<SaveSnapshot>, id: UltimateMemeId): number {
  const lv = getUltimateLevel(save, id);
  const base = ULTIMATE_BASE_BOSS_CAP[id] ?? 0.21;
  return Number(Math.min(0.44, base + (lv - 1) * 0.018).toFixed(3));
}

export function getUltimateOverdriveBonusSec(save: Readonly<SaveSnapshot>, id: UltimateMemeId): number {
  const lv = getUltimateLevel(save, id);
  return Number(((lv - 1) * 0.22).toFixed(2));
}

export function upgradeUltimateMeme(
  save: SaveSnapshot,
  id: UltimateMemeId
): 'ok' | 'locked' | 'max' | 'no_coins' {
  if (!isUltimateMemeUnlocked(save, id)) return 'locked';
  const lv = getUltimateLevel(save, id);
  if (lv >= MAX_ULTIMATE_LEVEL) return 'max';
  const cost = getUltimateUpgradeCost(save, id);
  if (save.coins < cost) return 'no_coins';
  save.coins -= cost;
  if (!save.ultimateLevels) {
    save.ultimateLevels = createInitialUltimateLevels();
  }
  save.ultimateLevels[id] = lv + 1;
  return 'ok';
}

export function isUltimateMemeUnlocked(save: Readonly<SaveSnapshot>, id: UltimateMemeId): boolean {
  const req = ULTIMATE_MEME_DEFS[id]?.unlockClearStage ?? 0;
  return req <= 0 || save.unlockedStage > req || Boolean(save.clearedStages?.[req]);
}

export function isTechUpgradeUnlocked(save: Readonly<SaveSnapshot>, uid: UpgradeId): boolean {
  const req = TECH_UNLOCK_CLEAR_STAGE[uid] ?? 0;
  if (req <= 0) return true;
  if ((save.upgrades?.[uid] ?? 1) > 1) return true; // legacy compatibility
  return save.unlockedStage > req || Boolean(save.clearedStages?.[req]);
}

export function isArmorySlotUnlocked(save: Readonly<SaveSnapshot>, slot: EquipSlotType): boolean {
  const req = ARMORY_SLOT_UNLOCK_CLEAR_STAGE[slot] ?? 0;
  if (req <= 0) return true;
  if (save.armory?.equipped?.[slot]) return true; // legacy compatibility
  return save.unlockedStage > req || Boolean(save.clearedStages?.[req]);
}

export function getUnlockedArmorySlots(save: Readonly<SaveSnapshot>): EquipSlotType[] {
  const list = EQUIP_SLOT_ORDER.filter((s) => isArmorySlotUnlocked(save, s));
  return list.length > 0 ? list : ['blaster'];
}

export function getStageMilestoneUnlockNotices(clearedStageId: number): string[] {
  const notices: string[] = [];
  if (clearedStageId === 1) notices.push('科技【火力升级】已解锁');
  if (clearedStageId === 3) notices.push('大招【地洞猛冲·土拨拳】、科技【射速强化】与【弹药芯】已解锁');
  if (clearedStageId === 5) notices.push('科技【开局人数】已解锁');
  if (clearedStageId === 7) notices.push('大招【草原死亡凝视】已解锁');
  if (clearedStageId === 10) notices.push('兵工厂【幸运符】槽位已解锁');
  if (clearedStageId === 12) notices.push('大招【抱爪审视】已解锁');
  if (clearedStageId === 15) notices.push('兵工厂【表情包核】槽位已解锁');
  if (clearedStageId === 20) notices.push('至强大招【彩虹金萝卜陨石】已解锁');
  return notices;
}

export interface SaveMigrationReport {
  save: SaveSnapshot;
  refundedCoins: number;
  clampedItems: string[];
}

export type HeroFaction = 'basic' | 'arcane' | 'martial' | 'cyber' | 'omni';

export interface PatrolState {
  lastClaimAtMs: number;
  accumulatedSec: number;
}

export interface FreeSupplyState {
  stageAnchor: number;
  claimsAtStage: number;
  lastClaimAtMs: number;
}

export const FREE_SUPPLY_FULL_CHARGES = 3;
export const FREE_SUPPLY_RESET_MS = 180_000; // 3分钟或推进新关卡自动恢复全额次数

export interface HeroSaveState {
  unlocked: boolean;
  level: number;
}

export interface TutorialProgress {
  moved2D: boolean;
  chargedRedGate: boolean;
  castFirstUlt: boolean;
  mergedFirstGear: boolean;
}

export interface DailyLimitsState {
  dateKey: string;
  goldRushUsed: number;
  bountyUsed: number;
  armoryAd3Used: number;
}

export interface SaveSnapshot {
  coins: number;
  unlockedStage: number;
  selectedStage: number;
  clearedStages: Record<number, boolean>;
  muted: boolean;
  upgrades: Record<UpgradeId, number>;
  heroes: Record<HeroId, HeroSaveState>;
  armory: ArmoryState;
  tutorial: TutorialProgress;
  deployedLineup: HeroId[];
  patrol: PatrolState;
  freeSupply: FreeSupplyState;
  bountyBestDamage: number;
  bountyClaimedTiers: number[];
  selectedUltimate: UltimateMemeId;
  ultimateLevels: Record<UltimateMemeId, number>;
  /** v5.0 legacy per-hero ad mirror (kept for save compatibility) */
  heroAdProgress: Partial<Record<HeroId, number>>;
  /** v5.3: monotonic global cumulative flyer count (10 / 30 / 60 / 100 cumulative tiers, never resets!) */
  totalFlyersSent: number;
  /** v5.3: one-time 100-flyer grand prize claimed flag */
  claimedFlyer100Reward: boolean;
  /** v5.1: claimed 10-tier Prairie Fame Milestones (山头声望碑) */
  claimedMilestones: string[];
  /** v5.5: Villain Codex kill counts keyed by `mob:<id>` or `boss:<id>` */
  codexKills: Record<string, number>;
  /** v5.5: Claimed Villain Codex entry keys (each grants coins + permanent +0.5% Global ATK!) */
  claimedCodexEntries: string[];
  /** v5.7: Claimed per-chapter 3-tier progress chests (`ch<chapter>_3|7|10`) */
  claimedChapterChests: string[];
  /** v6.0.0 Wave A: persistent daily limits for Gold Rush, Bounty Trial & Armory Ad Box */
  dailyLimits?: DailyLimitsState;
}

export const FLYER_CUMULATIVE_TIERS = [10, 30, 60, 100] as const;
export const FLYER_GRAND_GOAL = 100;

export const MAX_HERO_LEVEL = 40;
export const MAX_LINEUP_SLOTS = 4;
export const PATROL_MAX_SECONDS = 12 * 3600;
export const DAILY_TRIAL_FREE_LIMIT = 3;
export const DAILY_TRIAL_AD_LIMIT = 2;
export const DAILY_ARMORY_AD_LIMIT = 3;

export function formatUtcDateKey(nowMs: number): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function syncDailyLimits(save: SaveSnapshot, dateKey: string): DailyLimitsState {
  if (!save.dailyLimits || save.dailyLimits.dateKey !== dateKey) {
    save.dailyLimits = {
      dateKey,
      goldRushUsed: 0,
      bountyUsed: 0,
      armoryAd3Used: 0
    };
  }
  return save.dailyLimits;
}

export function getTrialDailyQuota(
  save: Readonly<SaveSnapshot>,
  mode: 'gold_rush' | 'bounty',
  dateKey: string
): { used: number; freeLeft: number; adLeft: number; totalCap: number } {
  const dl = save.dailyLimits && save.dailyLimits.dateKey === dateKey ? save.dailyLimits : null;
  const used = dl ? (mode === 'gold_rush' ? dl.goldRushUsed : dl.bountyUsed) : 0;
  const freeLeft = Math.max(0, DAILY_TRIAL_FREE_LIMIT - used);
  const adUsed = Math.max(0, used - DAILY_TRIAL_FREE_LIMIT);
  const adLeft = Math.max(0, DAILY_TRIAL_AD_LIMIT - adUsed);
  return { used, freeLeft, adLeft, totalCap: DAILY_TRIAL_FREE_LIMIT + DAILY_TRIAL_AD_LIMIT };
}

export function consumeTrialEntry(
  save: SaveSnapshot,
  mode: 'gold_rush' | 'bounty',
  dateKey: string
): boolean {
  const dl = syncDailyLimits(save, dateKey);
  const cap = DAILY_TRIAL_FREE_LIMIT + DAILY_TRIAL_AD_LIMIT;
  if (mode === 'gold_rush') {
    if (dl.goldRushUsed >= cap) return false;
    dl.goldRushUsed++;
    return true;
  }
  if (dl.bountyUsed >= cap) return false;
  dl.bountyUsed++;
  return true;
}

export function getDailyArmoryAdRemaining(save: Readonly<SaveSnapshot>, dateKey: string): number {
  const dl = save.dailyLimits && save.dailyLimits.dateKey === dateKey ? save.dailyLimits : null;
  return Math.max(0, DAILY_ARMORY_AD_LIMIT - (dl?.armoryAd3Used ?? 0));
}

export function consumeDailyArmoryAd(save: SaveSnapshot, dateKey: string): boolean {
  const dl = syncDailyLimits(save, dateKey);
  if (dl.armoryAd3Used >= DAILY_ARMORY_AD_LIMIT) return false;
  dl.armoryAd3Used++;
  return true;
}

export type HeroAscensionTier = 0 | 1 | 2 | 3;

export interface HeroAscensionTierDef {
  tier: HeroAscensionTier;
  minLv: number;
  maxLv: number;
  reqClearStage: number;
  title: string;
  shortTag: string;
  colorHex: string;
  passiveDesc: string;
  critBonus: number;
  rateMult: number;
  bossDmgMult: number;
}

export const HERO_ASCENSION_TIERS: readonly HeroAscensionTierDef[] = [
  {
    tier: 0,
    minLv: 1,
    maxLv: 10,
    reqClearStage: 0,
    title: '凡胎初阶',
    shortTag: '初阶',
    colorHex: '#E2E8F0',
    passiveDesc: '经典原初形态',
    critBonus: 0,
    rateMult: 1.0,
    bossDmgMult: 1.0
  },
  {
    tier: 1,
    minLv: 11,
    maxLv: 20,
    reqClearStage: 20,
    title: '一阶·觉醒形态',
    shortTag: '一阶觉醒',
    colorHex: '#FDE047',
    passiveDesc: '暴击率 +5% · 解锁专属一阶饰件与星纹阵',
    critBonus: 0.05,
    rateMult: 1.0,
    bossDmgMult: 1.0
  },
  {
    tier: 2,
    minLv: 21,
    maxLv: 30,
    reqClearStage: 100,
    title: '二阶·超凡形态',
    shortTag: '二阶超凡',
    colorHex: '#38BDF8',
    passiveDesc: '暴击 +5% · 个人射速 +7% · 解锁独有像素背饰',
    critBonus: 0.05,
    rateMult: 1.07,
    bossDmgMult: 1.0
  },
  {
    tier: 3,
    minLv: 31,
    maxLv: 40,
    reqClearStage: 200,
    title: '三阶·五重战神',
    shortTag: '三阶战神',
    colorHex: '#F472B6',
    passiveDesc: '暴击 +5% · 射速 +7% · 破王 +12% · 神格光轮完全体',
    critBonus: 0.05,
    rateMult: 1.07,
    bossDmgMult: 1.12
  }
];

export function getHeroAscensionTier(level: number): HeroAscensionTier {
  const lv = Math.max(1, Math.floor(level || 1));
  if (lv >= 31) return 3;
  if (lv >= 21) return 2;
  if (lv >= 11) return 1;
  return 0;
}

export function isHeroBreakthroughLevel(level: number): boolean {
  const lv = Math.floor(level || 1);
  return lv === 10 || lv === 20 || lv === 30;
}

export function getHeroTierDef(level: number): HeroAscensionTierDef {
  return HERO_ASCENSION_TIERS[getHeroAscensionTier(level)];
}

/**
 * Returns the maximum hero level currently permitted by the player's cleared Ascension Stage gates:
 * - Before S20 cleared -> Lv.10 (Tier 0)
 * - S20 cleared, before S100 -> Lv.20 (Tier 1)
 * - S100 cleared, before S200 -> Lv.30 (Tier 2)
 * - S200+ cleared -> Lv.40 (Tier 3)
 */
export function getUnlockedHeroLevelCap(save: Readonly<SaveSnapshot>): number {
  let cap = HERO_ASCENSION_TIERS[0].maxLv;
  for (const tierDef of HERO_ASCENSION_TIERS) {
    if (
      tierDef.reqClearStage <= 0 ||
      save.unlockedStage > tierDef.reqClearStage ||
      Boolean(save.clearedStages?.[tierDef.reqClearStage])
    ) {
      cap = Math.max(cap, tierDef.maxLv);
    }
  }
  return Math.min(MAX_HERO_LEVEL, cap);
}

/**
 * Safely grants free/reward hero star-up levels (from Dark Boss purification, 100-flyer reward, or Milestones)
 * while STRICTLY respecting the player's current Ascension Stage cap (`getUnlockedHeroLevelCap`).
 * Any excess levels blocked by the Ascension cap are automatically converted into fair coin compensation!
 */
export function grantBoundedHeroStarUp(
  save: SaveSnapshot,
  heroId: HeroId,
  delta: number
): {
  appliedLevels: number;
  cappedLevels: number;
  compensatedCoins: number;
  newLevel: number;
  cap: number;
} {
  const hs = save.heroes[heroId];
  const cap = getUnlockedHeroLevelCap(save);
  const reqDelta = Math.max(0, Math.floor(delta));
  if (!hs?.unlocked || reqDelta <= 0) {
    return { appliedLevels: 0, cappedLevels: 0, compensatedCoins: 0, newLevel: hs?.level ?? 1, cap };
  }
  const curLv = Math.max(1, hs.level || 1);
  // Never downgrade a legacy save that was already above cap, and never exceed cap on new free star-ups
  const effectiveCeiling = Math.max(curLv, cap);
  const targetLv = Math.min(MAX_HERO_LEVEL, effectiveCeiling, curLv + reqDelta);
  const appliedLevels = Math.max(0, targetLv - curLv);
  const cappedLevels = Math.max(0, reqDelta - appliedLevels);
  hs.level = targetLv;

  let compensatedCoins = 0;
  if (cappedLevels > 0) {
    const refCost = getHeroCost(save, heroId);
    const unitComp = Math.max(800, Math.round((refCost > 0 ? refCost : 1800) * 0.65));
    compensatedCoins = unitComp * cappedLevels;
    save.coins += compensatedCoins;
  }
  return {
    appliedLevels,
    cappedLevels,
    compensatedCoins,
    newLevel: hs.level,
    cap
  };
}

export const HERO_FACTION_MAP: Record<HeroId, HeroFaction> = {
  basic: 'basic',
  angel: 'arcane',
  devil: 'arcane',
  wizard: 'arcane',
  pharaoh: 'arcane',
  wukong: 'martial',
  chef: 'martial',
  pirate: 'martial',
  agent: 'cyber',
  astro: 'cyber',
  mecha: 'cyber',
  caishen: 'martial',
  kungfu: 'martial',
  dj: 'cyber',
  thor: 'arcane',
  dino: 'martial',
  neko_astro: 'cyber',
  reaper: 'arcane',
  abyss_dragon: 'arcane',
  cosmos_god: 'omni'
};

export interface FactionBondView {
  faction: Exclude<HeroFaction, 'basic' | 'omni'>;
  name: string;
  count: number;
  tier: 0 | 2 | 3;
  desc: string;
  colorHex: string;
}

export interface LineupSynergyBonuses {
  atkMult: number;
  rateMult: number;
  critBonus: number;
  bossDmgMult: number;
  gateEnergyMult: number;
  ultChargeMult: number;
  coinMult: number;
  bonusShields: number;
  captainId: HeroId;
  captainDmgMult: number;
  activeBonds: FactionBondView[];
}

export interface PatrolRewardPreview {
  elapsedSec: number;
  coinsPerMin: number;
  coins: number;
  crates: number;
  fillPct: number;
  ready: boolean;
}

export interface BountyRankTier {
  index: number;
  name: string;
  colorHex: string;
  powerMult: number;
  coinMult: number;
  crates: number;
}

export const BOUNTY_RANK_TIERS: readonly BountyRankTier[] = [
  { index: 0, name: '青铜见习', colorHex: '#CD7F32', powerMult: 10, coinMult: 1.5, crates: 1 },
  { index: 1, name: '白银猎手', colorHex: '#CBD5E1', powerMult: 24, coinMult: 2.5, crates: 1 },
  { index: 2, name: '黄金破魔', colorHex: '#FACC15', powerMult: 48, coinMult: 4.0, crates: 2 },
  { index: 3, name: '钻石战神', colorHex: '#38BDF8', powerMult: 82, coinMult: 6.0, crates: 2 },
  { index: 4, name: '王者鼠神', colorHex: '#F43F5E', powerMult: 130, coinMult: 9.0, crates: 3 }
];

export const ALL_HERO_IDS: readonly HeroId[] = [
  'basic',
  'angel',
  'devil',
  'wukong',
  'chef',
  'agent',
  'pirate',
  'wizard',
  'pharaoh',
  'astro',
  'mecha',
  'caishen',
  'kungfu',
  'dj',
  'thor',
  'dino',
  'neko_astro',
  'reaper',
  'abyss_dragon',
  'cosmos_god'
];

export const SPECIAL_HERO_IDS: readonly HeroId[] = [
  'angel',
  'devil',
  'wukong',
  'chef',
  'agent',
  'pirate',
  'wizard',
  'pharaoh',
  'astro',
  'mecha',
  'caishen',
  'kungfu',
  'dj',
  'thor',
  'dino',
  'neko_astro',
  'reaper',
  'abyss_dragon',
  'cosmos_god'
];

const HERO_BASE_MULTI_FACTOR: Record<HeroId, number> = {
  basic: 1.0,
  angel: 2.15,
  devil: 1.75,
  wukong: 1.95,
  chef: 1.9,
  agent: 1.15,
  pirate: 2.1,
  wizard: 1.85,
  pharaoh: 2.0,
  astro: 1.95,
  mecha: 2.15,
  caishen: 2.05,
  kungfu: 2.1,
  dj: 2.15,
  thor: 2.25,
  dino: 2.1,
  neko_astro: 2.15,
  reaper: 2.28,
  abyss_dragon: 2.4,
  cosmos_god: 2.55
};

export function createInitialSave(): SaveSnapshot {
  const b = ConfigRegistry.bundle;
  const heroes = {} as Record<HeroId, HeroSaveState>;
  for (const hid of ALL_HERO_IDS) {
    heroes[hid] = {
      unlocked: b.heroes[hid]?.unlockedByDefault ?? hid === 'basic',
      level: 1
    };
  }
  return {
    coins: b.economy.startingCoins,
    unlockedStage: 1,
    selectedStage: 1,
    clearedStages: {},
    muted: false,
    upgrades: { atk: 1, squad: 1, rate: 1 },
    heroes,
    armory: createInitialArmoryState(),
    tutorial: {
      moved2D: false,
      chargedRedGate: false,
      castFirstUlt: false,
      mergedFirstGear: false
    },
    deployedLineup: ['basic'],
    patrol: { lastClaimAtMs: 0, accumulatedSec: 0 },
    freeSupply: { stageAnchor: 1, claimsAtStage: 0, lastClaimAtMs: 0 },
    bountyBestDamage: 0,
    bountyClaimedTiers: [],
    selectedUltimate: 'laugh',
    ultimateLevels: createInitialUltimateLevels(),
    heroAdProgress: {},
    totalFlyersSent: 0,
    claimedFlyer100Reward: false,
    claimedMilestones: [],
    codexKills: {},
    claimedCodexEntries: [],
    claimedChapterChests: []
  };
}

export function selectUltimateMeme(save: SaveSnapshot, id: UltimateMemeId): boolean {
  if (!ULTIMATE_MEME_ORDER.includes(id) || !isUltimateMemeUnlocked(save, id)) {
    return false;
  }
  save.selectedUltimate = id;
  return true;
}

export function migrateSaveWithReport(raw: unknown, nowMs = 0): SaveMigrationReport {
  const base = createInitialSave();
  if (!raw || typeof raw !== 'object') {
    base.patrol.lastClaimAtMs = nowMs;
    return { save: base, refundedCoins: 0, clampedItems: [] };
  }
  const srcRaw = raw as Partial<SaveSnapshot>;
  const bundle = ConfigRegistry.bundle;
  let refundedCoins = 0;
  const clampedItems: string[] = [];

  // 1. Upgrades (atk, squad, rate): clamp > cfg.maxLv & auto-refund exact cumulative spend
  const upgrades = {} as Record<UpgradeId, number>;
  const upgradeIds: readonly UpgradeId[] = ['atk', 'squad', 'rate'];
  for (const uid of upgradeIds) {
    const cfg = bundle.upgrades[uid];
    const rawVal = srcRaw.upgrades?.[uid];
    const rawLv =
      typeof rawVal === 'number' && Number.isFinite(rawVal)
        ? Math.max(1, Math.floor(rawVal))
        : base.upgrades[uid];
    if (cfg && rawLv > cfg.maxLv) {
      upgrades[uid] = cfg.maxLv;
      const safeEnd = Math.min(rawLv, 200);
      for (let lv = cfg.maxLv; lv < safeEnd; lv++) {
        refundedCoins += Math.round(cfg.baseCost * Math.pow(cfg.costGrowth, lv - 1));
      }
      clampedItems.push(`${cfg.name} Lv.${rawLv}→${cfg.maxLv}`);
    } else {
      upgrades[uid] = rawLv;
    }
  }

  // 2. Heroes: clamp > MAX_HERO_LEVEL & auto-refund exact cumulative spend
  const heroes = {} as Record<HeroId, HeroSaveState>;
  for (const hid of ALL_HERO_IDS) {
    const src = srcRaw.heroes?.[hid];
    const unlocked = hid === 'basic' ? true : Boolean(src?.unlocked ?? base.heroes[hid].unlocked);
    const rawHeroLv =
      typeof src?.level === 'number' && Number.isFinite(src.level)
        ? Math.max(1, Math.floor(src.level))
        : 1;
    let level = rawHeroLv;
    if (rawHeroLv > MAX_HERO_LEVEL) {
      level = MAX_HERO_LEVEL;
      const hCfg = bundle.heroes[hid];
      if (hCfg) {
        const safeEnd = Math.min(rawHeroLv, 200);
        for (let lv = MAX_HERO_LEVEL; lv < safeEnd; lv++) {
          refundedCoins += calcHeroUpgradeCostForLevel(hCfg.baseUpgradeCost, lv);
        }
        clampedItems.push(`${hCfg.name} ★${rawHeroLv}→★${MAX_HERO_LEVEL}`);
      }
    }
    heroes[hid] = { unlocked, level };
  }

  // 3. Armory items (equipped & grid): detect > MAX_EQUIP_LEVEL & refund 400 per excess level
  if (srcRaw.armory && typeof srcRaw.armory === 'object') {
    if (srcRaw.armory.equipped && typeof srcRaw.armory.equipped === 'object') {
      for (const slot of EQUIP_SLOT_ORDER) {
        const it = srcRaw.armory.equipped[slot];
        if (it && typeof it.level === 'number' && Number.isFinite(it.level)) {
          const rawItemLv = Math.floor(it.level);
          if (rawItemLv > MAX_EQUIP_LEVEL) {
            const safeExcess = Math.min(rawItemLv, 200) - MAX_EQUIP_LEVEL;
            refundedCoins += Math.round(400 * safeExcess);
            clampedItems.push(`装备 Lv.${rawItemLv}→${MAX_EQUIP_LEVEL}`);
          }
        }
      }
    }
    if (Array.isArray(srcRaw.armory.grid)) {
      const len = Math.min(ARMORY_GRID_SIZE, srcRaw.armory.grid.length);
      for (let i = 0; i < len; i++) {
        const it = srcRaw.armory.grid[i];
        if (it && typeof it.level === 'number' && Number.isFinite(it.level)) {
          const rawItemLv = Math.floor(it.level);
          if (rawItemLv > MAX_EQUIP_LEVEL) {
            const safeExcess = Math.min(rawItemLv, 200) - MAX_EQUIP_LEVEL;
            refundedCoins += Math.round(400 * safeExcess);
            clampedItems.push(`装备 Lv.${rawItemLv}→${MAX_EQUIP_LEVEL}`);
          }
        }
      }
    }
  }

  const clearedStages: Record<number, boolean> = {};
  if (srcRaw.clearedStages && typeof srcRaw.clearedStages === 'object') {
    for (const [k, v] of Object.entries(srcRaw.clearedStages)) {
      const n = Number(k);
      if (Number.isFinite(n) && v) clearedStages[n] = true;
    }
  }

  const claimedSet = new Set<number>();
  const maxBountyKey = MAX_CAMPAIGN_CHAPTER * 10 + (BOUNTY_RANK_TIERS.length - 1);
  if (Array.isArray(srcRaw.bountyClaimedTiers)) {
    for (const idx of srcRaw.bountyClaimedTiers) {
      if (typeof idx === 'number' && Number.isInteger(idx) && idx >= 0 && idx <= maxBountyKey) {
        claimedSet.add(idx);
      }
    }
  }

  // 4. Valid selectedUltimate (default 'laugh') & ultimateLevels (default Lv.1)
  const rawUlt = srcRaw.selectedUltimate;
  const selectedUltimate: UltimateMemeId =
    typeof rawUlt === 'string' && ULTIMATE_MEME_ORDER.includes(rawUlt as UltimateMemeId)
      ? (rawUlt as UltimateMemeId)
      : 'laugh';
  const ultimateLevels = createInitialUltimateLevels();
  if (srcRaw.ultimateLevels && typeof srcRaw.ultimateLevels === 'object') {
    for (const id of ULTIMATE_MEME_ORDER) {
      const v = srcRaw.ultimateLevels[id];
      if (typeof v === 'number' && Number.isFinite(v)) {
        ultimateLevels[id] = Math.max(1, Math.min(MAX_ULTIMATE_LEVEL, Math.floor(v)));
      }
    }
  }

  const baseCoins =
    typeof srcRaw.coins === 'number' && Number.isFinite(srcRaw.coins)
      ? Math.max(0, Math.floor(srcRaw.coins))
      : base.coins;

  const safeUnlockedStage =
    typeof srcRaw.unlockedStage === 'number' && Number.isFinite(srcRaw.unlockedStage)
      ? Math.max(1, Math.min(MAX_CAMPAIGN_STAGE, Math.floor(srcRaw.unlockedStage)))
      : base.unlockedStage;
  const rawSelectedStage =
    typeof srcRaw.selectedStage === 'number' && Number.isFinite(srcRaw.selectedStage)
      ? Math.max(1, Math.min(MAX_CAMPAIGN_STAGE, Math.floor(srcRaw.selectedStage)))
      : base.selectedStage;
  const safeSelectedStage = Math.min(safeUnlockedStage, rawSelectedStage);

  const heroAdProgress: Partial<Record<HeroId, number>> = {};
  let legacyFlyerSum = 0;
  let legacyFlyerMax = 0;
  if (srcRaw.heroAdProgress && typeof srcRaw.heroAdProgress === 'object') {
    for (const hid of ALL_HERO_IDS) {
      const v = srcRaw.heroAdProgress[hid];
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        const iv = Math.floor(v);
        heroAdProgress[hid] = iv;
        legacyFlyerSum += iv;
        if (iv > legacyFlyerMax) legacyFlyerMax = iv;
      }
    }
  }
  const hasGlobalFlyerField = typeof srcRaw.totalFlyersSent === 'number' && Number.isFinite(srcRaw.totalFlyersSent);
  const rawTotalFlyers =
    hasGlobalFlyerField && (srcRaw.totalFlyersSent as number) > 0
      ? Math.floor(srcRaw.totalFlyersSent as number)
      : 0;
  // Backward-compatible migration: ONLY sum legacy per-hero flyer counts on pre-v5.3 saves without `totalFlyersSent`!
  let unlockedAdMin = 0;
  for (const hid of ALL_HERO_IDS) {
    const hCfg = ConfigRegistry.bundle.heroes[hid];
    if (hCfg?.unlockMode === 'ad' && heroes[hid]?.unlocked) {
      unlockedAdMin = Math.max(unlockedAdMin, hCfg.unlockAdCount || 0);
    }
  }
  const totalFlyersSent = hasGlobalFlyerField
    ? Math.max(rawTotalFlyers, unlockedAdMin)
    : Math.max(legacyFlyerSum, legacyFlyerMax, unlockedAdMin);
  const claimedFlyer100Reward = Boolean(srcRaw.claimedFlyer100Reward);

  const safePatrolLastMs =
    typeof srcRaw.patrol?.lastClaimAtMs === 'number' &&
    Number.isFinite(srcRaw.patrol.lastClaimAtMs) &&
    srcRaw.patrol.lastClaimAtMs > 0
      ? Math.min(nowMs, srcRaw.patrol.lastClaimAtMs)
      : nowMs;
  const safeSupplyLastMs =
    typeof srcRaw.freeSupply?.lastClaimAtMs === 'number' &&
    Number.isFinite(srcRaw.freeSupply.lastClaimAtMs) &&
    srcRaw.freeSupply.lastClaimAtMs > 0
      ? Math.min(nowMs, srcRaw.freeSupply.lastClaimAtMs)
      : 0;

  const claimedMilestones = Array.isArray(srcRaw.claimedMilestones)
    ? Array.from(new Set(srcRaw.claimedMilestones.filter((m): m is string => typeof m === 'string' && m.length > 0)))
    : [];

  const codexKills: Record<string, number> = {};
  if (srcRaw.codexKills && typeof srcRaw.codexKills === 'object') {
    for (const [k, v] of Object.entries(srcRaw.codexKills)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        codexKills[k] = Math.floor(v);
      }
    }
  }
  // Retroactively seed defeated Bosses & classic mobs from clearedStages so returning players get instant Codex credit!
  for (const stgKey of Object.keys(clearedStages)) {
    const stgNum = Number(stgKey);
    if (!Number.isFinite(stgNum) || stgNum < 1) continue;
    const stgCfg = ConfigRegistry.bundle.stages[stgNum - 1];
    if (stgCfg?.bossId) {
      const bKey = `boss:${stgCfg.bossId}`;
      if (!codexKills[bKey]) codexKills[bKey] = 1;
      const bDef = ConfigRegistry.bundle.bosses[stgCfg.bossId];
      if (bDef?.summonType) {
        const mKey = `mob:${bDef.summonType}`;
        if (!codexKills[mKey]) codexKills[mKey] = 1;
      }
    }
  }
  const claimedCodexEntries = Array.isArray(srcRaw.claimedCodexEntries)
    ? Array.from(new Set(srcRaw.claimedCodexEntries.filter((k): k is string => typeof k === 'string' && k.length > 0)))
    : [];
  const claimedChapterChests = Array.isArray(srcRaw.claimedChapterChests)
    ? Array.from(new Set(srcRaw.claimedChapterChests.filter((k): k is string => typeof k === 'string' && k.length > 0)))
    : [];

  const rawDaily = srcRaw.dailyLimits;
  const dailyLimits: DailyLimitsState | undefined =
    rawDaily && typeof rawDaily === 'object' && typeof rawDaily.dateKey === 'string' && rawDaily.dateKey.length >= 8
      ? {
          dateKey: rawDaily.dateKey,
          goldRushUsed: typeof rawDaily.goldRushUsed === 'number' && Number.isFinite(rawDaily.goldRushUsed) ? Math.max(0, Math.floor(rawDaily.goldRushUsed)) : 0,
          bountyUsed: typeof rawDaily.bountyUsed === 'number' && Number.isFinite(rawDaily.bountyUsed) ? Math.max(0, Math.floor(rawDaily.bountyUsed)) : 0,
          armoryAd3Used: typeof rawDaily.armoryAd3Used === 'number' && Number.isFinite(rawDaily.armoryAd3Used) ? Math.max(0, Math.floor(rawDaily.armoryAd3Used)) : 0
        }
      : undefined;

  // 5. Add refundedCoins directly to save.coins
  const merged: SaveSnapshot = {
    coins: baseCoins + refundedCoins,
    unlockedStage: safeUnlockedStage,
    selectedStage: safeSelectedStage,
    clearedStages,
    muted: Boolean(srcRaw.muted ?? base.muted),
    upgrades,
    heroes,
    armory: normalizeArmoryState(srcRaw.armory),
    tutorial: {
      moved2D: Boolean(srcRaw.tutorial?.moved2D ?? base.tutorial.moved2D),
      chargedRedGate: Boolean(srcRaw.tutorial?.chargedRedGate ?? base.tutorial.chargedRedGate),
      castFirstUlt: Boolean(srcRaw.tutorial?.castFirstUlt ?? base.tutorial.castFirstUlt),
      mergedFirstGear: Boolean(srcRaw.tutorial?.mergedFirstGear ?? base.tutorial.mergedFirstGear)
    },
    deployedLineup: Array.isArray(srcRaw.deployedLineup) ? srcRaw.deployedLineup.slice() : [],
    patrol: {
      lastClaimAtMs: safePatrolLastMs,
      accumulatedSec:
        typeof srcRaw.patrol?.accumulatedSec === 'number' &&
        Number.isFinite(srcRaw.patrol.accumulatedSec) &&
        srcRaw.patrol.accumulatedSec >= 0
          ? Math.min(PATROL_MAX_SECONDS, srcRaw.patrol.accumulatedSec)
          : 0
    },
    freeSupply: {
      stageAnchor:
        typeof srcRaw.freeSupply?.stageAnchor === 'number' &&
        Number.isFinite(srcRaw.freeSupply.stageAnchor) &&
        srcRaw.freeSupply.stageAnchor >= 1
          ? Math.floor(srcRaw.freeSupply.stageAnchor)
          : safeUnlockedStage,
      claimsAtStage:
        typeof srcRaw.freeSupply?.claimsAtStage === 'number' &&
        Number.isFinite(srcRaw.freeSupply.claimsAtStage) &&
        srcRaw.freeSupply.claimsAtStage >= 0
          ? Math.floor(srcRaw.freeSupply.claimsAtStage)
          : 0,
      lastClaimAtMs: safeSupplyLastMs
    },
    bountyBestDamage:
      typeof srcRaw.bountyBestDamage === 'number' && Number.isFinite(srcRaw.bountyBestDamage)
        ? Math.max(0, Math.floor(srcRaw.bountyBestDamage))
        : 0,
    bountyClaimedTiers: Array.from(claimedSet).sort((a, b) => a - b),
    selectedUltimate,
    ultimateLevels,
    heroAdProgress,
    totalFlyersSent,
    claimedFlyer100Reward,
    claimedMilestones,
    codexKills,
    claimedCodexEntries,
    claimedChapterChests,
    ...(dailyLimits ? { dailyLimits } : {})
  };

  if (!isUltimateMemeUnlocked(merged, merged.selectedUltimate)) {
    merged.selectedUltimate = 'laugh';
  }

  if (merged.deployedLineup.length > 0) {
    merged.deployedLineup = sanitizeLineup(merged);
  } else {
    autoSelectStrongestLineup(merged);
  }

  return {
    save: merged,
    refundedCoins,
    clampedItems
  };
}

export function normalizeSaveSnapshot(
  raw: unknown,
  nowMs = 0
): SaveSnapshot {
  return migrateSaveWithReport(raw, nowMs).save;
}

export function evalUpgradeFormula(cfg: UpgradeConfig, level: number): number {
  const lv = Math.max(1, level);
  if (cfg.formula === 'exp_linear') {
    return Number((cfg.baseVal * Math.pow(cfg.expFactor, lv - 1) + (lv - 1) * cfg.linearStep).toFixed(2));
  }
  return Number((cfg.baseVal + (lv - 1) * cfg.linearStep).toFixed(3));
}

export function getUpgradeCost(save: Readonly<SaveSnapshot>, id: UpgradeId): number {
  const cfg = ConfigRegistry.bundle.upgrades[id];
  const lv = save.upgrades[id] || 1;
  if (lv >= cfg.maxLv) return 99999999;
  return Math.round(cfg.baseCost * Math.pow(cfg.costGrowth, lv - 1));
}

/**
 * v5.2 防膨胀分段英雄升星与十级突破费用曲线（锚定 S1..S300 通关金币收益）：
 * - Lv.1→9  (0阶): 1.24^(lv-1)
 * - Lv.10→11 (一阶突破): cost(9) * 1.45
 * - Lv.11→19 (1阶): cost(10) * 1.16^(lv-11)
 * - Lv.20→21 (二阶突破): cost(19) * 1.50
 * - Lv.21→29 (2阶): cost(20) * 1.13^(lv-21)
 * - Lv.30→31 (三阶突破): cost(29) * 1.50
 * - Lv.31→39 (3阶): cost(30) * 1.11^(lv-31)
 */
export function calcHeroUpgradeCostForLevel(baseUpgradeCost: number, currentLevel: number): number {
  const lv = Math.max(1, Math.floor(currentLevel || 1));
  if (lv <= 9) {
    return Math.round(baseUpgradeCost * Math.pow(1.24, lv - 1));
  }
  const c9 = baseUpgradeCost * Math.pow(1.24, 8);
  const c10 = c9 * 1.45; // Lv.10 -> 11 一阶突破费用
  if (lv === 10) return Math.round(c10);
  if (lv <= 19) {
    return Math.round(c10 * Math.pow(1.16, lv - 10));
  }
  const c19 = c10 * Math.pow(1.16, 9);
  const c20 = c19 * 1.5; // Lv.20 -> 21 二阶突破费用
  if (lv === 20) return Math.round(c20);
  if (lv <= 29) {
    return Math.round(c20 * Math.pow(1.13, lv - 20));
  }
  const c29 = c20 * Math.pow(1.13, 9);
  const c30 = c29 * 1.5; // Lv.30 -> 31 三阶突破费用
  if (lv === 30) return Math.round(c30);
  return Math.round(c30 * Math.pow(1.11, lv - 30));
}

export function getHeroCost(save: Readonly<SaveSnapshot>, heroId: HeroId): number {
  const cfg = ConfigRegistry.bundle.heroes[heroId];
  if (!cfg) return 0;
  const hs = save.heroes[heroId];
  if (!hs?.unlocked) {
    return heroId === 'basic' ? cfg.unlockCost : 0;
  }
  const lv = Math.max(1, hs.level || 1);
  if (lv >= MAX_HERO_LEVEL) return 0;
  return calcHeroUpgradeCostForLevel(cfg.baseUpgradeCost, lv);
}

export function canUpgradeHero(
  save: Readonly<SaveSnapshot>,
  heroId: HeroId
): {
  ok: boolean;
  reason?: 'locked' | 'max_level' | 'stage_locked' | 'insufficient_coins';
  level: number;
  nextLevel: number;
  isBreakthrough: boolean;
  nextTier: HeroAscensionTier;
  reqStage: number;
  cost: number;
} {
  const hs = save.heroes[heroId];
  const lv = Math.max(1, hs?.level || 1);
  const curTier = getHeroAscensionTier(lv);
  if (!hs?.unlocked) {
    return {
      ok: false,
      reason: 'locked',
      level: lv,
      nextLevel: lv,
      isBreakthrough: false,
      nextTier: curTier,
      reqStage: 0,
      cost: 0
    };
  }
  if (lv >= MAX_HERO_LEVEL) {
    return {
      ok: false,
      reason: 'max_level',
      level: lv,
      nextLevel: lv,
      isBreakthrough: false,
      nextTier: 3,
      reqStage: 0,
      cost: 0
    };
  }
  const nextLv = lv + 1;
  const nextTier = getHeroAscensionTier(nextLv);
  const isBreakthrough = nextTier > curTier;
  const reqStage = isBreakthrough ? HERO_ASCENSION_TIERS[nextTier].reqClearStage : 0;
  const cost = getHeroCost(save, heroId);
  if (isBreakthrough && reqStage > 0) {
    const clearedReq = save.unlockedStage > reqStage || Boolean(save.clearedStages?.[reqStage]);
    if (!clearedReq) {
      return {
        ok: false,
        reason: 'stage_locked',
        level: lv,
        nextLevel: nextLv,
        isBreakthrough: true,
        nextTier,
        reqStage,
        cost
      };
    }
  }
  if (save.coins < cost) {
    return {
      ok: false,
      reason: 'insufficient_coins',
      level: lv,
      nextLevel: nextLv,
      isBreakthrough,
      nextTier,
      reqStage,
      cost
    };
  }
  return {
    ok: true,
    level: lv,
    nextLevel: nextLv,
    isBreakthrough,
    nextTier,
    reqStage,
    cost
  };
}

export function upgradeHeroLevel(
  save: SaveSnapshot,
  heroId: HeroId
): { ok: boolean; prevLevel: number; newLevel: number; didBreakthrough: boolean; newTier: HeroAscensionTier } {
  const chk = canUpgradeHero(save, heroId);
  if (!chk.ok) {
    return {
      ok: false,
      prevLevel: chk.level,
      newLevel: chk.level,
      didBreakthrough: false,
      newTier: getHeroAscensionTier(chk.level)
    };
  }
  save.coins -= chk.cost;
  save.heroes[heroId].level = chk.nextLevel;
  return {
    ok: true,
    prevLevel: chk.level,
    newLevel: chk.nextLevel,
    didBreakthrough: chk.isBreakthrough,
    newTier: chk.nextTier
  };
}

export function getBaseDamage(save: Readonly<SaveSnapshot>): number {
  return evalUpgradeFormula(ConfigRegistry.bundle.upgrades.atk, save.upgrades.atk || 1) * getVillainCodexAtkMult(save);
}

export function getMetaFireRateMult(save: Readonly<SaveSnapshot>): number {
  return evalUpgradeFormula(ConfigRegistry.bundle.upgrades.rate, save.upgrades.rate || 1);
}

/**
 * v5.2 防膨胀分段成长 + 十级突破爆发倍率公式：
 * - Lv.10 ≈ 1.56x / Lv.11 突破跃升 ≈ 1.72x
 * - Lv.20 ≈ 2.19x（精准对齐旧版 Lv.15，确保一/二卷零膨胀）
 * - Lv.30 ≈ 2.77x / Lv.31 突破跃升 ≈ 2.99x
 * - Lv.40 ≈ 3.33x（温和补齐三卷 S220–S300 毕业战力，绝不失控）
 */
export function getHeroDamageMultAtLevel(heroId: HeroId, level: number): number {
  const cfg = ConfigRegistry.bundle.heroes[heroId];
  if (!cfg) return 1.0;
  const lv = Math.min(MAX_HERO_LEVEL, Math.max(1, Math.floor(level || 1)));
  const g = cfg.levelDmgGrowth;
  const s0 = Math.min(9, lv - 1) * (g * 0.85);
  const s1 = lv >= 11 ? 0.15 + Math.min(9, lv - 11) * (g * 0.45) : 0;
  const s2 = lv >= 21 ? 0.16 + Math.min(9, lv - 21) * (g * 0.4) : 0;
  const s3 = lv >= 31 ? 0.2 + Math.min(9, lv - 31) * (g * 0.35) : 0;
  return cfg.dmgMult * (1 + s0 + s1 + s2 + s3);
}

export function getHeroDamageMult(save: Readonly<SaveSnapshot>, heroId: HeroId): number {
  return getHeroDamageMultAtLevel(heroId, save.heroes[heroId]?.level || 1);
}

/**
 * 严格边际递减的过载光环公式（修复旧原型 +7%/只 超线性爆炸漏洞）
 * Neff = Nvis + (N - Nvis)^0.75,  OverloadMult = Neff / Nvis
 */
export function calcOverloadDamageMult(totalFrogs: number, visibleFrogs: number): number {
  const cap = ConfigRegistry.bundle.economy.visibleFrogCap;
  if (totalFrogs <= cap || visibleFrogs <= 0) return 1.0;
  const exp = ConfigRegistry.bundle.economy.overloadExponent;
  const effectiveCount = cap + Math.pow(totalFrogs - cap, exp);
  return effectiveCount / cap;
}

export interface FreeSupplyPreview {
  coins: number;
  baseCoins: number;
  fullChargesLeft: number;
  diminished: boolean;
}

/**
 * 免费补给收益预览（v4.6 去通胀重构）：
 * 彻底脱钩个人科技/英雄升级花费与满级占位值，严格锚定当前进度关 unlockedStage 的标准通关收益 clearBonus * 1.45。
 * 同关卡 3 分钟内前 3 次全额发放；超过后进入温和递减（50% -> 25%），推进新关卡或冷却满 3 分钟立即回满 3 次。
 */
export function getFreeSupplyPreview(save: Readonly<SaveSnapshot>, nowMs = 0): FreeSupplyPreview {
  const stageNum = Math.max(1, Math.min(MAX_CAMPAIGN_STAGE, Math.floor(save.unlockedStage || 1)));
  const stg = ConfigRegistry.getStage(stageNum);
  const baseCoins = Math.max(60, Math.round(stg.clearBonus * 1.45));

  const fs = save.freeSupply;
  const resetByStage = !fs || stageNum > (fs.stageAnchor || 1);
  const clockRolledBack = nowMs > 0 && Boolean(fs?.lastClaimAtMs) && (fs?.lastClaimAtMs ?? 0) > nowMs + 60_000;
  const resetByTime =
    nowMs > 0 &&
    Boolean(fs?.lastClaimAtMs) &&
    (clockRolledBack || nowMs - (fs?.lastClaimAtMs ?? 0) >= FREE_SUPPLY_RESET_MS);
  const effectiveClaims = resetByStage || resetByTime ? 0 : Math.max(0, fs?.claimsAtStage ?? 0);

  let mult = 1.0;
  if (effectiveClaims === FREE_SUPPLY_FULL_CHARGES) mult = 0.5;
  else if (effectiveClaims > FREE_SUPPLY_FULL_CHARGES) mult = 0.25;

  const coins = Math.max(30, Math.round(baseCoins * mult));
  return {
    coins,
    baseCoins,
    fullChargesLeft: Math.max(0, FREE_SUPPLY_FULL_CHARGES - effectiveClaims),
    diminished: effectiveClaims >= FREE_SUPPLY_FULL_CHARGES
  };
}

export function calcDynamicAdBoxCoins(save: Readonly<SaveSnapshot>, nowMs = 0): number {
  return getFreeSupplyPreview(save, nowMs).coins;
}

export function claimFreeSupply(save: SaveSnapshot, nowMs = 0): FreeSupplyPreview {
  const stageNum = Math.max(1, Math.min(MAX_CAMPAIGN_STAGE, Math.floor(save.unlockedStage || 1)));
  const preview = getFreeSupplyPreview(save, nowMs);
  const fs = save.freeSupply ?? { stageAnchor: stageNum, claimsAtStage: 0, lastClaimAtMs: 0 };
  const resetByStage = stageNum > (fs.stageAnchor || 1);
  const clockRolledBack = nowMs > 0 && fs.lastClaimAtMs > nowMs + 60_000;
  const resetByTime =
    nowMs > 0 && fs.lastClaimAtMs > 0 && (clockRolledBack || nowMs - fs.lastClaimAtMs >= FREE_SUPPLY_RESET_MS);
  const nextClaims = (resetByStage || resetByTime ? 0 : fs.claimsAtStage) + 1;

  save.coins += preview.coins;
  save.freeSupply = {
    stageAnchor: stageNum,
    claimsAtStage: nextClaims,
    lastClaimAtMs: nowMs > 0 ? nowMs : fs.lastClaimAtMs
  };
  return preview;
}

export function getUnlockedSpecialHeroes(save: Readonly<SaveSnapshot>): HeroId[] {
  return SPECIAL_HERO_IDS.filter((id) => save.heroes[id]?.unlocked);
}

export function sanitizeLineup(save: Readonly<SaveSnapshot>): HeroId[] {
  const out: HeroId[] = [];
  const seen = new Set<HeroId>();
  const src = Array.isArray(save.deployedLineup) ? save.deployedLineup : [];
  for (const hid of src) {
    if (out.length >= MAX_LINEUP_SLOTS) break;
    if (seen.has(hid)) continue;
    if (!ALL_HERO_IDS.includes(hid)) continue;
    if (!save.heroes?.[hid]?.unlocked) continue;
    seen.add(hid);
    out.push(hid);
  }
  if (out.length === 0) {
    out.push('basic');
  }
  return out;
}

export function toggleHeroInLineup(
  save: SaveSnapshot,
  heroId: HeroId
): 'added' | 'removed' | 'full' | 'locked' | 'last_one' {
  if (!save.heroes[heroId]?.unlocked) {
    return 'locked';
  }
  const lineup = sanitizeLineup(save);
  save.deployedLineup = lineup;
  const idx = lineup.indexOf(heroId);
  if (idx !== -1) {
    if (lineup.length <= 1) {
      return 'last_one';
    }
    lineup.splice(idx, 1);
    return 'removed';
  }
  if (lineup.length >= MAX_LINEUP_SLOTS) {
    return 'full';
  }
  lineup.push(heroId);
  return 'added';
}

export function setLineupCaptain(save: SaveSnapshot, heroId: HeroId): boolean {
  if (!save.heroes[heroId]?.unlocked) {
    return false;
  }
  const rest = sanitizeLineup(save).filter((id) => id !== heroId);
  save.deployedLineup = [heroId, ...rest].slice(0, MAX_LINEUP_SLOTS);
  return true;
}

export function autoSelectStrongestLineup(save: SaveSnapshot): HeroId[] {
  const b = ConfigRegistry.bundle;
  const unlocked = ALL_HERO_IDS.filter((hid) => save.heroes[hid]?.unlocked);
  if (unlocked.length === 0) {
    save.deployedLineup = ['basic'];
    return save.deployedLineup;
  }
  const scored = unlocked.map((hid) => {
    const cfg = b.heroes[hid];
    const interval = cfg?.fireInterval || 0.45;
    const pelletsFactor = Math.max(HERO_BASE_MULTI_FACTOR[hid] ?? 1.0, 1 + Math.max(0, (cfg?.pellets ?? 1) - 1) * 0.52);
    const pierceFactor = 1 + Math.min(4, cfg?.pierce ?? 0) * 0.14;
    const aoeFactor = (cfg?.aoeRadius ?? 0) > 0 ? 1 + Math.min(0.45, (cfg?.aoeMult ?? 0) * 0.55) : 1.0;
    const chainFactor = (cfg?.chainTargets ?? 0) > 0 ? 1 + Math.min(0.55, cfg.chainTargets * (cfg.chainMult || 0.5) * 0.22) : 1.0;
    const omniBonus = HERO_FACTION_MAP[hid] === 'omni' ? 1.24 : 1.0;
    const critFactor = cfg && cfg.critChance > 0 ? 1 + cfg.critChance * (Math.max(1.8, cfg.critMult) - 1) : 1.0;
    const score =
      ((hid === 'basic' ? 0.55 : 1.0) *
        getHeroDamageMult(save, hid) *
        pelletsFactor *
        pierceFactor *
        aoeFactor *
        chainFactor *
        critFactor *
        omniBonus) /
      interval;
    return { hid, score };
  });
  scored.sort((a, bItem) => bItem.score - a.score);
  save.deployedLineup = scored.slice(0, MAX_LINEUP_SLOTS).map((s) => s.hid);
  return save.deployedLineup;
}

export function computeLineupSynergies(save: Readonly<SaveSnapshot>): LineupSynergyBonuses {
  const lineup = sanitizeLineup(save);
  const counts: Record<Exclude<HeroFaction, 'basic' | 'omni'>, number> = {
    arcane: 0,
    martial: 0,
    cyber: 0
  };
  for (const hid of lineup) {
    const fac = HERO_FACTION_MAP[hid];
    if (fac === 'omni') {
      counts.arcane++;
      counts.martial++;
      counts.cyber++;
    } else if (fac !== 'basic') {
      counts[fac]++;
    }
  }

  let atkMult = 1.0;
  let rateMult = 1.0;
  let critBonus = 0;
  let bossDmgMult = 1.0;
  let gateEnergyMult = 1.0;
  let ultChargeMult = 1.0;
  let coinMult = 1.0;
  let bonusShields = 0;

  const activeBonds: FactionBondView[] = [];

  if (counts.arcane > 0) {
    if (counts.arcane >= 3) {
      atkMult *= 1.18;
      critBonus += 0.14;
      bonusShields += 1;
      activeBonds.push({
        faction: 'arcane',
        name: '神魔幻法',
        count: counts.arcane,
        tier: 3,
        desc: '全伤+18% 暴击+14% +1圣盾',
        colorHex: '#C084FC'
      });
    } else if (counts.arcane === 2) {
      atkMult *= 1.1;
      critBonus += 0.08;
      activeBonds.push({
        faction: 'arcane',
        name: '神魔幻法',
        count: counts.arcane,
        tier: 2,
        desc: '全伤+10% 暴击+8%',
        colorHex: '#C084FC'
      });
    } else {
      activeBonds.push({
        faction: 'arcane',
        name: '神魔幻法',
        count: counts.arcane,
        tier: 0,
        desc: '2件激活: 全伤+10% 暴击+8%',
        colorHex: '#C084FC'
      });
    }
  }

  if (counts.martial > 0) {
    if (counts.martial >= 3) {
      atkMult *= 1.15;
      bossDmgMult *= 1.38;
      coinMult *= 1.3;
      activeBonds.push({
        faction: 'martial',
        name: '奇侠猛攻',
        count: counts.martial,
        tier: 3,
        desc: '全伤+15% 破盾/头目+38% 掉币+30%',
        colorHex: '#FB923C'
      });
    } else if (counts.martial === 2) {
      bossDmgMult *= 1.22;
      coinMult *= 1.15;
      activeBonds.push({
        faction: 'martial',
        name: '奇侠猛攻',
        count: counts.martial,
        tier: 2,
        desc: '破盾/头目+22% 掉币+15%',
        colorHex: '#FB923C'
      });
    } else {
      activeBonds.push({
        faction: 'martial',
        name: '奇侠猛攻',
        count: counts.martial,
        tier: 0,
        desc: '2件激活: 破盾/头目+22% 掉币+15%',
        colorHex: '#FB923C'
      });
    }
  }

  if (counts.cyber > 0) {
    if (counts.cyber >= 3) {
      rateMult *= 1.24;
      gateEnergyMult *= 1.35;
      ultChargeMult *= 1.35;
      activeBonds.push({
        faction: 'cyber',
        name: '赛博星际',
        count: counts.cyber,
        tier: 3,
        desc: '攻速+24% 充门+35% 大招+35%',
        colorHex: '#38BDF8'
      });
    } else if (counts.cyber === 2) {
      rateMult *= 1.14;
      gateEnergyMult *= 1.22;
      ultChargeMult *= 1.18;
      activeBonds.push({
        faction: 'cyber',
        name: '赛博星际',
        count: counts.cyber,
        tier: 2,
        desc: '攻速+14% 充门+22% 大招+18%',
        colorHex: '#38BDF8'
      });
    } else {
      activeBonds.push({
        faction: 'cyber',
        name: '赛博星际',
        count: counts.cyber,
        tier: 0,
        desc: '2件激活: 攻速+14% 充门+22% 大招+18%',
        colorHex: '#38BDF8'
      });
    }
  }

  activeBonds.sort((a, b) => (b.tier !== a.tier ? b.tier - a.tier : b.count - a.count));

  return {
    atkMult,
    rateMult,
    critBonus,
    bossDmgMult,
    gateEnergyMult,
    ultChargeMult,
    coinMult,
    bonusShields,
    captainId: lineup[0] ?? 'basic',
    captainDmgMult: 1.2,
    activeBonds
  };
}

export function resolveSummonGateHero(
  save: Readonly<SaveSnapshot>,
  preferred?: HeroId
): HeroId {
  const lineup = sanitizeLineup(save);
  if (preferred && lineup.includes(preferred)) {
    return preferred;
  }
  const lineupSpecial = lineup.find((id) => id !== 'basic');
  if (lineupSpecial) {
    return lineupSpecial;
  }
  if (preferred && save.heroes[preferred]?.unlocked) {
    return preferred;
  }
  const pool = getUnlockedSpecialHeroes(save);
  return pool.length > 0 ? pool[pool.length - 1] : 'angel';
}

export const MAX_STARTING_SQUAD = 4;

/**
 * 局外「开局编队」Lv.5~10 不再挤占局内 10 鼠扩编空间，转为全军「精锐编队光环」：
 * - Lv.1~4：开局上阵 1~4 只主力土拨鼠英雄
 * - Lv.5~10：每级提供 +8% 全军基础伤害（最高 +48%）
 * - Lv.8+：开局额外自带 +1 层圣盾
 */
export function getEliteSquadAtkBonus(save: Readonly<SaveSnapshot>): number {
  const sqLv = Math.max(1, Math.min(10, Math.floor(save.upgrades.squad || 1)));
  return sqLv > MAX_STARTING_SQUAD ? Number(((sqLv - MAX_STARTING_SQUAD) * 0.08).toFixed(2)) : 0;
}

export function getEliteSquadStartShields(save: Readonly<SaveSnapshot>): number {
  const sqLv = Math.max(1, Math.min(10, Math.floor(save.upgrades.squad || 1)));
  return sqLv >= 8 ? 1 : 0;
}

export function buildStartingSquad(
  save: Readonly<SaveSnapshot>,
  hasAdAirdrop: boolean
): HeroId[] {
  const rawCount = Math.max(
    1,
    Math.round(evalUpgradeFormula(ConfigRegistry.bundle.upgrades.squad, save.upgrades.squad || 1))
  );
  const count = Math.min(MAX_STARTING_SQUAD, rawCount);
  const lineup = sanitizeLineup(save);
  const list: HeroId[] = [lineup[0] ?? 'basic'];
  for (let i = 1; i < count; i++) {
    if (i < lineup.length) {
      list.push(lineup[i]);
    } else {
      list.push('basic');
    }
  }
  if (hasAdAirdrop) {
    const extras = lineup.filter((id) => id !== 'basic');
    if (extras.length >= 2) {
      list.push(extras[0], extras[1]);
    } else if (extras.length === 1) {
      list.push(extras[0], extras[0] === 'devil' ? 'angel' : 'devil');
    } else {
      list.push('devil', 'angel');
    }
  }
  return list;
}

export function calcCombatPower(save: Readonly<SaveSnapshot>): number {
  const b = ConfigRegistry.bundle;
  const gear = computeArmoryBonuses(save.armory);
  const synergy = computeLineupSynergies(save);
  const eliteSquadMult = 1 + getEliteSquadAtkBonus(save);
  const baseDmg = getBaseDamage(save) * gear.atkMult * synergy.atkMult * eliteSquadMult;
  const rateMult = getMetaFireRateMult(save) * synergy.rateMult;
  const bossFactor = 1 + (synergy.bossDmgMult - 1) * 0.25;
  const squad = buildStartingSquad(save, false);

  let rawBounceSeries = 0;
  let bounceDecay = 1.0;
  for (let i = 0; i < gear.bounceCount; i++) {
    bounceDecay *= 0.55;
    rawBounceSeries += bounceDecay;
  }

  let startDps = 0;
  for (let idx = 0; idx < squad.length; idx++) {
    const hid = squad[idx];
    const cfg = b.heroes[hid];
    if (!cfg) continue;
    const hMult = getHeroDamageMult(save, hid);
    const captainMult = idx === 0 ? synergy.captainDmgMult : 1.0;
    const cc = Math.min(0.95, cfg.critChance + gear.critChanceBonus + synergy.critBonus);
    const critFactor = cc > 0 ? 1 + cc * (Math.max(1.8, cfg.critMult) - 1) : 1;
    const spreadEff = hid === 'basic' ? 0.72 : 0.45;
    const pelletGain = gear.bonusPellets * 0.5 * spreadEff;
    const multiFactor = (HERO_BASE_MULTI_FACTOR[hid] ?? 1.0) + pelletGain;
    const bounceFactor = hid === 'pharaoh' || hid === 'astro' ? 1.0 : 1.0 + rawBounceSeries * 0.42;
    startDps +=
      ((baseDmg * hMult * captainMult * bossFactor * critFactor * multiFactor * bounceFactor) /
        cfg.fireInterval) *
      rateMult;
  }
  const unlockedBonus = getUnlockedSpecialHeroes(save).length * 30;
  return Math.round(75 + startDps * (0.8 / 1.2) + unlockedBonus + gear.gearPowerBonus);
}

export function computePatrolRewards(
  save: Readonly<SaveSnapshot>,
  nowMs: number
): PatrolRewardPreview {
  const rawLastMs = save.patrol?.lastClaimAtMs ?? 0;
  const lastClaimAtMs = rawLastMs > nowMs + 60_000 ? nowMs : rawLastMs;
  const accumulatedSec = save.patrol?.accumulatedSec ?? 0;
  const rawElapsed = lastClaimAtMs > 0 ? Math.max(0, (nowMs - lastClaimAtMs) / 1000) : 0;
  const elapsedSec = Math.min(PATROL_MAX_SECONDS, Math.floor(rawElapsed + accumulatedSec));
  const chapter = Math.max(1, Math.min(MAX_CAMPAIGN_CHAPTER, Math.ceil(Math.max(1, save.unlockedStage) / 10)));
  const midStage = ConfigRegistry.getStage(Math.min(MAX_CAMPAIGN_STAGE, (chapter - 1) * 10 + 5));
  const coinsPerMin = Math.max(4, Math.round(midStage.clearBonus * 0.014));
  let coins = Math.floor((elapsedSec / 60) * coinsPerMin);
  if (elapsedSec >= 45 && coins < coinsPerMin) {
    coins = coinsPerMin;
  }
  const crates = Math.min(6, Math.floor(elapsedSec / (30 * 60)));
  const fillPct = Math.min(1, elapsedSec / PATROL_MAX_SECONDS);
  const ready = coins >= Math.max(10, Math.round(coinsPerMin * 0.75)) || crates > 0;
  return {
    elapsedSec,
    coinsPerMin,
    coins,
    crates,
    fillPct,
    ready
  };
}

export function claimPatrolRewards(
  save: SaveSnapshot,
  nowMs: number,
  mult = 1
): { coins: number; crates: number } {
  const preview = computePatrolRewards(save, nowMs);
  const safeMult = Math.max(1, mult);
  const coins = Math.round(preview.coins * safeMult);
  const crates = preview.crates;
  save.coins += coins;
  save.armory.pendingCrates += crates;
  save.patrol = {
    lastClaimAtMs: nowMs,
    accumulatedSec: 0
  };
  return { coins, crates };
}

export function getBountyTierThreshold(unlockedStage: number, tierIdx: number): number {
  const clampedIdx = Math.max(0, Math.min(BOUNTY_RANK_TIERS.length - 1, Math.floor(tierIdx)));
  const chapter = Math.max(1, Math.min(MAX_CAMPAIGN_CHAPTER, Math.ceil(Math.max(1, unlockedStage) / 10)));
  const anchor = ConfigRegistry.getStage(Math.min(MAX_CAMPAIGN_STAGE, (chapter - 1) * 10 + 5));
  return Math.round(anchor.recPower * BOUNTY_RANK_TIERS[clampedIdx].powerMult);
}

export function getBountyChapterTierKey(chapter: number, tierIdx: number): number {
  const ch = Math.max(1, Math.min(MAX_CAMPAIGN_CHAPTER, Math.floor(chapter || 1)));
  return ch === 1 ? tierIdx : ch * 10 + tierIdx;
}

export function evalBountyResult(
  save: Readonly<SaveSnapshot>,
  totalDamage: number,
  survivedSec = 45
): {
  rankIdx: number;
  rankName: string;
  rankColor: string;
  nextTierIdx: number;
  nextTargetDamage: number;
  baseCoins: number;
  newlyUnlockedTiers: number[];
  milestoneCoins: number;
  totalCrates: number;
  isNewRecord: boolean;
} {
  const dmg = Math.max(0, Math.round(totalDamage));
  const chapter = Math.max(1, Math.min(MAX_CAMPAIGN_CHAPTER, Math.ceil(Math.max(1, save.unlockedStage) / 10)));
  const anchor = ConfigRegistry.getStage(Math.min(MAX_CAMPAIGN_STAGE, (chapter - 1) * 10 + 5));

  let rankIdx = -1;
  for (let i = 0; i < BOUNTY_RANK_TIERS.length; i++) {
    if (dmg >= getBountyTierThreshold(save.unlockedStage, i)) {
      rankIdx = i;
    }
  }

  const rankName = rankIdx >= 0 ? BOUNTY_RANK_TIERS[rankIdx].name : '未入阶';
  const rankColor = rankIdx >= 0 ? BOUNTY_RANK_TIERS[rankIdx].colorHex : '#94A3B8';
  const nextTierIdx = rankIdx + 1 < BOUNTY_RANK_TIERS.length ? rankIdx + 1 : -1;
  const nextTargetDamage =
    nextTierIdx >= 0 ? getBountyTierThreshold(save.unlockedStage, nextTierIdx) : 0;

  // Anti-suicide farming: base coins & crate scale with actual combat performance!
  const bronzeThr = Math.max(1, getBountyTierThreshold(save.unlockedStage, 0));
  const effortRatio = Math.max(
    Math.min(1, dmg / bronzeThr),
    Math.min(1, Math.max(0, survivedSec) / 30)
  );
  const baseCoins = Math.max(12, Math.round(anchor.clearBonus * (0.2 + 1.4 * effortRatio)));
  const claimed = new Set<number>(save.bountyClaimedTiers ?? []);
  const newlyUnlockedTiers: number[] = [];
  let milestoneCoins = 0;
  let totalCrates = rankIdx >= 0 || survivedSec >= 18 ? 1 : 0;

  for (let i = 0; i <= rankIdx; i++) {
    const key = getBountyChapterTierKey(chapter, i);
    if (!claimed.has(key)) {
      newlyUnlockedTiers.push(key);
      milestoneCoins += Math.round(anchor.clearBonus * BOUNTY_RANK_TIERS[i].coinMult);
      totalCrates += BOUNTY_RANK_TIERS[i].crates;
    }
  }

  const isNewRecord = dmg > (save.bountyBestDamage || 0);

  return {
    rankIdx,
    rankName,
    rankColor,
    nextTierIdx,
    nextTargetDamage,
    baseCoins,
    newlyUnlockedTiers,
    milestoneCoins,
    totalCrates,
    isNewRecord
  };
}

export function getTechVisualTier(lv: number, maxLv: number): 1 | 2 | 3 | 4 {
  const ratio = maxLv > 0 ? lv / maxLv : 0;
  if (ratio >= 0.75) return 4;
  if (ratio >= 0.5) return 3;
  if (ratio >= 0.25) return 2;
  return 1;
}

const TECH_TIER_LABELS: Record<'atk' | 'squad' | 'rate', readonly [string, string, string, string]> = {
  atk: ['火药单弹', '穿甲双联弹', '重型烈焰弹', '轨道离子炮'],
  squad: ['轻步小旗', '先锋战旗', '金狮骑盾', '王者土拨大纛'],
  rate: ['单铜齿轮', '双涡轮发条', '蓝焰喷射机', '量子超频核']
};

export function getTechSpriteKey(key: 'atk' | 'squad' | 'rate', lv: number, maxLv: number): string {
  const tier = getTechVisualTier(lv, maxLv);
  return tier === 1 ? `tech_${key}` : `tech_${key}_t${tier}`;
}

export function getTechTierLabel(key: 'atk' | 'squad' | 'rate', lv: number, maxLv: number): string {
  return TECH_TIER_LABELS[key][getTechVisualTier(lv, maxLv) - 1];
}

// ============================================================================
// v5.0 Multi-Channel Hero Unlock APIs (Gold Direct-Buy & Cumulative Rewarded-Ad)
// ============================================================================

export function canBuyGoldHero(
  save: Readonly<SaveSnapshot>,
  heroId: HeroId
): {
  ok: boolean;
  reason?: 'already_unlocked' | 'not_gold_hero' | 'stage_locked' | 'insufficient_coins';
  reqStage: number;
  cost: number;
} {
  const cfg = ConfigRegistry.bundle.heroes[heroId];
  if (!cfg || cfg.unlockMode !== 'gold') {
    return { ok: false, reason: 'not_gold_hero', reqStage: 0, cost: 0 };
  }
  const reqStage = cfg.unlockStageReq || 0;
  const cost = Math.max(0, cfg.unlockCost || 0);
  if (save.heroes[heroId]?.unlocked) {
    return { ok: false, reason: 'already_unlocked', reqStage, cost };
  }
  const clearedReq = reqStage <= 0 || save.unlockedStage > reqStage || Boolean(save.clearedStages?.[reqStage]);
  if (!clearedReq) {
    return { ok: false, reason: 'stage_locked', reqStage, cost };
  }
  if (save.coins < cost) {
    return { ok: false, reason: 'insufficient_coins', reqStage, cost };
  }
  return { ok: true, reqStage, cost };
}

export function buyGoldHero(save: SaveSnapshot, heroId: HeroId): boolean {
  const chk = canBuyGoldHero(save, heroId);
  if (!chk.ok) return false;
  save.coins -= chk.cost;
  save.heroes[heroId] = { unlocked: true, level: Math.max(1, save.heroes[heroId]?.level || 1) };
  if (save.deployedLineup.length < MAX_LINEUP_SLOTS && !save.deployedLineup.includes(heroId)) {
    save.deployedLineup.push(heroId);
  }
  return true;
}

export function getGlobalFlyersSent(save: Readonly<SaveSnapshot>): number {
  return Math.max(0, Math.floor(save.totalFlyersSent || 0));
}

export function getAdHeroProgress(
  save: Readonly<SaveSnapshot>,
  heroId: HeroId
): {
  watched: number;
  required: number;
  unlocked: boolean;
  reqStage: number;
  stageLocked: boolean;
  globalTotal: number;
  readyToClaim: boolean;
} {
  const cfg = ConfigRegistry.bundle.heroes[heroId];
  const required = Math.max(0, cfg?.unlockAdCount || 0);
  const reqStage = Math.max(0, cfg?.unlockStageReq || 0);
  const unlocked = Boolean(save.heroes[heroId]?.unlocked);
  const stageLocked = !unlocked && reqStage > 0 && save.unlockedStage <= reqStage && !save.clearedStages?.[reqStage];
  const globalTotal = getGlobalFlyersSent(save);
  const watched = unlocked ? required : Math.min(required, globalTotal);
  const readyToClaim = !unlocked && !stageLocked && required > 0 && globalTotal >= required;
  return { watched, required, unlocked, reqStage, stageLocked, globalTotal, readyToClaim };
}

/**
 * 同步解锁所有已同时满足「前置通关关卡 + 全局累计喊麦数」的山头喊麦土拨鼠（绝不丢失、绝不冲突归零）。
 */
export function syncCumulativeAdHeroUnlocks(save: SaveSnapshot): HeroId[] {
  const newlyUnlocked: HeroId[] = [];
  const total = getGlobalFlyersSent(save);
  for (const hid of ALL_HERO_IDS) {
    const cfg = ConfigRegistry.bundle.heroes[hid];
    if (!cfg || cfg.unlockMode !== 'ad' || cfg.unlockAdCount <= 0) continue;
    if (save.heroes[hid]?.unlocked) continue;
    const reqStage = Math.max(0, cfg.unlockStageReq || 0);
    const stageLocked = reqStage > 0 && save.unlockedStage <= reqStage && !save.clearedStages?.[reqStage];
    if (!stageLocked && total >= cfg.unlockAdCount) {
      save.heroes[hid] = { unlocked: true, level: Math.max(1, save.heroes[hid]?.level || 1) };
      if (save.deployedLineup.length < MAX_LINEUP_SLOTS && !save.deployedLineup.includes(hid)) {
        save.deployedLineup.push(hid);
      }
      newlyUnlocked.push(hid);
    }
  }
  return newlyUnlocked;
}

/**
 * 全局累计传单 +1（任意激励补给/派发传单均永久计入 `totalFlyersSent`，支持 10 / 30 / 60 / 100 累计档位）。
 */
export function recordGlobalFlyerWatch(save: SaveSnapshot): {
  totalFlyers: number;
  newlyUnlocked: HeroId[];
} {
  const nextTotal = getGlobalFlyersSent(save) + 1;
  save.totalFlyersSent = nextTotal;
  if (!save.heroAdProgress) save.heroAdProgress = {};
  for (const hid of ALL_HERO_IDS) {
    const cfg = ConfigRegistry.bundle.heroes[hid];
    if (cfg?.unlockMode === 'ad' && cfg.unlockAdCount > 0) {
      save.heroAdProgress[hid] = Math.min(cfg.unlockAdCount, nextTotal);
    }
  }
  const newlyUnlocked = syncCumulativeAdHeroUnlocks(save);
  return { totalFlyers: nextTotal, newlyUnlocked };
}

export function recordAdHeroWatch(
  save: SaveSnapshot,
  heroId: HeroId
): {
  watched: number;
  required: number;
  unlockedNow: boolean;
  stageLocked: boolean;
  totalFlyers: number;
  newlyUnlocked: HeroId[];
} {
  const cfg = ConfigRegistry.bundle.heroes[heroId];
  if (!cfg || cfg.unlockMode !== 'ad' || cfg.unlockAdCount <= 0) {
    return {
      watched: 0,
      required: 0,
      unlockedNow: false,
      stageLocked: false,
      totalFlyers: getGlobalFlyersSent(save),
      newlyUnlocked: []
    };
  }
  const prog = getAdHeroProgress(save, heroId);
  if (prog.stageLocked) {
    return {
      watched: prog.watched,
      required: prog.required,
      unlockedNow: false,
      stageLocked: true,
      totalFlyers: prog.globalTotal,
      newlyUnlocked: []
    };
  }
  if (save.heroes[heroId]?.unlocked) {
    return {
      watched: cfg.unlockAdCount,
      required: cfg.unlockAdCount,
      unlockedNow: false,
      stageLocked: false,
      totalFlyers: prog.globalTotal,
      newlyUnlocked: []
    };
  }
  // If cumulative flyers already reached target before clearing stage gate, unlock immediately!
  if (prog.globalTotal >= cfg.unlockAdCount) {
    const unlocked = syncCumulativeAdHeroUnlocks(save);
    return {
      watched: cfg.unlockAdCount,
      required: cfg.unlockAdCount,
      unlockedNow: unlocked.includes(heroId),
      stageLocked: false,
      totalFlyers: prog.globalTotal,
      newlyUnlocked: unlocked
    };
  }
  const { totalFlyers, newlyUnlocked } = recordGlobalFlyerWatch(save);
  return {
    watched: Math.min(cfg.unlockAdCount, totalFlyers),
    required: cfg.unlockAdCount,
    unlockedNow: newlyUnlocked.includes(heroId),
    stageLocked: false,
    totalFlyers,
    newlyUnlocked
  };
}

export function claimFlyer100GrandReward(save: SaveSnapshot): {
  ok: boolean;
  coins: number;
  crates: number;
  upgradedHeroes: HeroId[];
} {
  if (save.claimedFlyer100Reward || getGlobalFlyersSent(save) < FLYER_GRAND_GOAL) {
    return { ok: false, coins: 0, crates: 0, upgradedHeroes: [] };
  }
  save.claimedFlyer100Reward = true;
  const coins = 25000;
  const crates = 5;
  save.coins += coins;
  save.armory.pendingCrates += crates;
  const upgradedHeroes: HeroId[] = [];
  for (const hid of ALL_HERO_IDS) {
    const cfg = ConfigRegistry.bundle.heroes[hid];
    if (cfg?.unlockMode === 'ad' && save.heroes[hid]?.unlocked) {
      const res = grantBoundedHeroStarUp(save, hid, 2);
      if (res.appliedLevels > 0) {
        upgradedHeroes.push(hid);
      }
    }
  }
  return { ok: true, coins, crates, upgradedHeroes };
}

// ============================================================================
// v5.1 10-Tier「山头声望碑」Long-Term Campaign Milestones (S10 -> S300)
// ============================================================================

export interface NaiwaMilestoneDef {
  id: string;
  reqClearStage: number;
  title: string;
  citizenBadge: string;
  coins: number;
  crates: number;
  allStarUp?: boolean;
  rewardNote: string;
}

export const NAIWA_MILESTONES: readonly NaiwaMilestoneDef[] = [
  { id: 'ms_s10', reqClearStage: 10, title: '山头发声·啊啊啊', citizenBadge: '无证尖叫见习鼠', coins: 600, crates: 2, rewardNote: '600币 + 2盲盒' },
  { id: 'ms_s30', reqClearStage: 30, title: '大喇叭喊麦·震慑草坡', citizenBadge: '山头喊麦专员', coins: 1800, crates: 3, rewardNote: '1.8K币 + 3盲盒' },
  { id: 'ms_s60', reqClearStage: 60, title: '脆萝卜战备·地洞囤粮', citizenBadge: '萝卜罐头品鉴官', coins: 4500, crates: 4, rewardNote: '4.5K币 + 4盲盒' },
  { id: 'ms_s100', reqClearStage: 100, title: '百关吼穿·绝不静音', citizenBadge: '草原地洞编外元老', coins: 12000, crates: 5, allStarUp: true, rewardNote: '12K币 + 5盲盒 + 全队★+1' },
  { id: 'ms_s130', reqClearStage: 130, title: '深渊蹦迪·声波超频', citizenBadge: '高音尖叫研究员', coins: 22000, crates: 5, rewardNote: '22K币 + 5盲盒' },
  { id: 'ms_s160', reqClearStage: 160, title: '胶带反封·恶霸闭嘴', citizenBadge: '银胶带纪律委员', coins: 36000, crates: 6, rewardNote: '36K币 + 6盲盒' },
  { id: 'ms_s200', reqClearStage: 200, title: '二卷屠神·萝卜吃撑', citizenBadge: '深渊囤粮大师兄', coins: 65000, crates: 6, allStarUp: true, rewardNote: '65K币 + 6盲盒 + 全队★+1' },
  { id: 'ms_s240', reqClearStage: 240, title: '星海巡逻·流动立牌', citizenBadge: '大草原星际先知', coins: 95000, crates: 7, rewardNote: '95K币 + 7盲盒' },
  { id: 'ms_s270', reqClearStage: 270, title: '五重战神·今夜星光', citizenBadge: '五重战神大祭司', coins: 140000, crates: 7, rewardNote: '140K币 + 7盲盒' },
  { id: 'ms_s300', reqClearStage: 300, title: '终焉齐吼·真我鼠皇', citizenBadge: '创世尖叫至尊鼠', coins: 250000, crates: 8, allStarUp: true, rewardNote: '250K币 + 8盲盒 + 全队★+1' }
];

export function isMilestoneReached(save: Readonly<SaveSnapshot>, ms: NaiwaMilestoneDef): boolean {
  return save.unlockedStage > ms.reqClearStage || Boolean(save.clearedStages?.[ms.reqClearStage]);
}

export function getClaimableMilestoneCount(save: Readonly<SaveSnapshot>): number {
  const claimed = new Set(save.claimedMilestones ?? []);
  let n = 0;
  for (const ms of NAIWA_MILESTONES) {
    if (!claimed.has(ms.id) && isMilestoneReached(save, ms)) n++;
  }
  return n;
}

export function claimNaiwaMilestone(
  save: SaveSnapshot,
  milestoneId: string
): { ok: boolean; def?: NaiwaMilestoneDef } {
  const def = NAIWA_MILESTONES.find((m) => m.id === milestoneId);
  if (!def) return { ok: false };
  if (!save.claimedMilestones) save.claimedMilestones = [];
  if (save.claimedMilestones.includes(def.id) || !isMilestoneReached(save, def)) {
    return { ok: false };
  }
  save.claimedMilestones.push(def.id);
  save.coins += def.coins;
  save.armory.pendingCrates += def.crates;
  if (def.allStarUp) {
    for (const hid of ALL_HERO_IDS) {
      if (save.heroes[hid]?.unlocked) {
        grantBoundedHeroStarUp(save, hid, 1);
      }
    }
  }
  return { ok: true, def };
}

// ============================================================================
// v5.5.0 Villain Codex (反派图鉴: 20 Mobs + 30 Bosses = 50 Entries -> +0.5% ATK each, max +25%!)
// ============================================================================

export const VILLAIN_CODEX_ATK_PER_ENTRY = 0.005;

export function getVillainCodexKey(kind: 'mob' | 'boss', id: string): string {
  return `${kind}:${id}`;
}

export function getVillainCodexAtkMult(save: Readonly<SaveSnapshot>): number {
  const claimed = save.claimedCodexEntries?.length ?? 0;
  return 1 + Math.min(50, Math.max(0, claimed)) * VILLAIN_CODEX_ATK_PER_ENTRY;
}

export function recordVillainKill(save: SaveSnapshot, kind: 'mob' | 'boss', id: string): boolean {
  if (!id) return false;
  if (!save.codexKills) save.codexKills = {};
  const key = getVillainCodexKey(kind, id);
  const wasNew = !save.codexKills[key];
  save.codexKills[key] = (save.codexKills[key] || 0) + 1;
  return wasNew;
}

export function getVillainKillCount(save: Readonly<SaveSnapshot>, kind: 'mob' | 'boss', id: string): number {
  return save.codexKills?.[getVillainCodexKey(kind, id)] || 0;
}

export function isVillainCodexClaimed(save: Readonly<SaveSnapshot>, kind: 'mob' | 'boss', id: string): boolean {
  const key = getVillainCodexKey(kind, id);
  return Boolean(save.claimedCodexEntries?.includes(key));
}

export function getVillainCodexRewardCoins(kind: 'mob' | 'boss', id: string): number {
  if (kind === 'mob') return 120;
  const bCfg = ConfigRegistry.bundle.bosses[id as keyof typeof ConfigRegistry.bundle.bosses];
  return bCfg?.bossTier === 'dark_hero' ? 500 : 350;
}

export function getClaimableVillainCodexCount(save: Readonly<SaveSnapshot>): number {
  const claimed = new Set(save.claimedCodexEntries ?? []);
  let n = 0;
  for (const mid of Object.keys(ConfigRegistry.bundle.monsters)) {
    const key = getVillainCodexKey('mob', mid);
    if ((save.codexKills?.[key] || 0) > 0 && !claimed.has(key)) n++;
  }
  for (const bid of Object.keys(ConfigRegistry.bundle.bosses)) {
    const key = getVillainCodexKey('boss', bid);
    if ((save.codexKills?.[key] || 0) > 0 && !claimed.has(key)) n++;
  }
  return n;
}

export function claimVillainCodexEntry(
  save: SaveSnapshot,
  kind: 'mob' | 'boss',
  id: string
): { ok: boolean; coins: number } {
  const key = getVillainCodexKey(kind, id);
  if ((save.codexKills?.[key] || 0) <= 0) return { ok: false, coins: 0 };
  if (!save.claimedCodexEntries) save.claimedCodexEntries = [];
  if (save.claimedCodexEntries.includes(key)) return { ok: false, coins: 0 };
  const coins = getVillainCodexRewardCoins(kind, id);
  save.claimedCodexEntries.push(key);
  save.coins += coins;
  return { ok: true, coins };
}

export function claimAllVillainCodexEntries(save: SaveSnapshot): { count: number; coins: number } {
  let count = 0;
  let coins = 0;
  for (const mid of Object.keys(ConfigRegistry.bundle.monsters)) {
    const r = claimVillainCodexEntry(save, 'mob', mid);
    if (r.ok) {
      count++;
      coins += r.coins;
    }
  }
  for (const bid of Object.keys(ConfigRegistry.bundle.bosses)) {
    const r = claimVillainCodexEntry(save, 'boss', bid);
    if (r.ok) {
      count++;
      coins += r.coins;
    }
  }
  return { count, coins };
}

// ============================================================================
// Per-Chapter 3-Tier Progress Chests (3 / 7 / 10 cleared per 10-stage cycle)
// & Next-Goal Short-Term Hook Banner Engine (1-2 stage motivation carrots!)
// ============================================================================

export const CHAPTER_CHEST_TIERS = [3, 7, 10] as const;
export type ChapterChestTier = (typeof CHAPTER_CHEST_TIERS)[number];

export function getChapterChestKey(chapter: number, tier: ChapterChestTier): string {
  return `ch${Math.max(1, Math.floor(chapter))}_${tier}`;
}

export function getChapterClearedCount(save: Readonly<SaveSnapshot>, chapter: number): number {
  const ch = Math.max(1, Math.min(30, Math.floor(chapter)));
  const start = (ch - 1) * 10 + 1;
  let cleared = 0;
  for (let s = start; s < start + 10; s++) {
    if (save.clearedStages?.[s] || save.unlockedStage > s) cleared++;
  }
  return cleared;
}

export function getChapterChestReward(
  chapter: number,
  tier: ChapterChestTier
): { coins: number; crates: number; label: string } {
  const ch = Math.max(1, Math.min(30, Math.floor(chapter)));
  const midStageId = Math.min(300, (ch - 1) * 10 + 5);
  const stg = ConfigRegistry.getStage(midStageId);
  const base = Math.max(45, stg.clearBonus);
  if (tier === 3) {
    return { coins: Math.round(base * 1.6), crates: 1, label: '铜箱' };
  }
  if (tier === 7) {
    return { coins: Math.round(base * 2.4), crates: 2, label: '银箱' };
  }
  return { coins: Math.round(base * 4.0), crates: 3, label: '金箱' };
}

export function isChapterChestClaimed(
  save: Readonly<SaveSnapshot>,
  chapter: number,
  tier: ChapterChestTier
): boolean {
  const key = getChapterChestKey(chapter, tier);
  return Boolean(save.claimedChapterChests?.includes(key));
}

export function canClaimChapterChest(
  save: Readonly<SaveSnapshot>,
  chapter: number,
  tier: ChapterChestTier
): boolean {
  if (isChapterChestClaimed(save, chapter, tier)) return false;
  return getChapterClearedCount(save, chapter) >= tier;
}

export function claimChapterChest(
  save: SaveSnapshot,
  chapter: number,
  tier: ChapterChestTier
): { ok: boolean; coins: number; crates: number; label: string } {
  if (!canClaimChapterChest(save, chapter, tier)) {
    return { ok: false, coins: 0, crates: 0, label: '' };
  }
  const key = getChapterChestKey(chapter, tier);
  if (!save.claimedChapterChests) save.claimedChapterChests = [];
  save.claimedChapterChests.push(key);
  const rw = getChapterChestReward(chapter, tier);
  save.coins += rw.coins;
  save.armory.pendingCrates += rw.crates;
  return { ok: true, coins: rw.coins, crates: rw.crates, label: rw.label };
}

export function getClaimableChapterChestCount(save: Readonly<SaveSnapshot>): number {
  const maxCh = Math.max(1, Math.min(30, Math.ceil(save.unlockedStage / 10)));
  let n = 0;
  for (let ch = 1; ch <= maxCh; ch++) {
    for (const tier of CHAPTER_CHEST_TIERS) {
      if (canClaimChapterChest(save, ch, tier)) n++;
    }
  }
  return n;
}

export function getNextHookBanner(save: Readonly<SaveSnapshot>): {
  text: string;
  accentHex: string;
  claimableChest?: { chapter: number; tier: ChapterChestTier };
} {
  const curStage = Math.max(1, Math.min(300, save.selectedStage));
  const curCh = Math.ceil(curStage / 10);

  // 1. Immediate dopamine: if any chest in current chapter is ready to claim, surface it first!
  for (const tier of CHAPTER_CHEST_TIERS) {
    if (canClaimChapterChest(save, curCh, tier)) {
      const rw = getChapterChestReward(curCh, tier);
      return {
        text: `第${curCh}章 ${tier}关${rw.label}可领！+${rw.coins}币 +${rw.crates}盲盒`,
        accentHex: '#FDE047',
        claimableChest: { chapter: curCh, tier }
      };
    }
  }

  const pos = ((curStage - 1) % 10) + 1;
  // 2. Highlight current special stage (Pos 6 / Pos 7 Fun Obstacle or Pos 10 Chapter Wall)
  if (pos === 6) {
    return {
      text: curCh % 2 === 1
        ? '本关趣味过障：躲路障电锯，冲终点狂轰黄金大宝箱！'
        : '本关障碍淘金：蛇形穿路障扫财迷，终点大宝箱爆金！',
      accentHex: '#38BDF8'
    };
  }
  if (pos === 7) {
    return {
      text: curCh % 2 === 1
        ? '本关激光机关冲刺！过关即开本章7关银箱(+2盲盒)！'
        : '本关流星雨身法挑战！过关即开本章7关银箱(+2盲盒)！',
      accentHex: '#67E8F9'
    };
  }
  if (pos === 10) {
    const bCfg = ConfigRegistry.bundle.bosses[ConfigRegistry.getStage(curStage).bossId];
    const purifyHero = bCfg?.purifyHeroId ? ConfigRegistry.bundle.heroes[bCfg.purifyHeroId]?.name : null;
    return {
      text: purifyHero
        ? `第十关大坎！攻克即净化【${purifyHero}】+ 开本章金箱(+3盲盒)！`
        : `第十关大坎！攻克享 +35% 赏金 + 开本章10关金箱(+3盲盒)！`,
      accentHex: '#FB7185'
    };
  }

  // 3. Look 1-3 stages ahead for the nearest exciting hook!
  const chEnd = curCh * 10;
  for (let s = curStage; s <= Math.min(300, curStage + 3, chEnd); s++) {
    const stg = ConfigRegistry.getStage(s);
    const bCfg = ConfigRegistry.bundle.bosses[stg.bossId];
    const dist = s - curStage;
    if (bCfg?.purifyHeroId && !save.heroes[bCfg.purifyHeroId]?.unlocked) {
      const hName = ConfigRegistry.bundle.heroes[bCfg.purifyHeroId].name;
      return {
        text: dist === 0
          ? `本关净化收编【${hName}】！击败黑化魔王免费入籍！`
          : `再过 ${dist} 关 → 第${s}关净化收编【${hName}】！`,
        accentHex: '#FDE047'
      };
    }
    const p = ((s - 1) % 10) + 1;
    if (p === 6 && dist > 0) {
      return {
        text: `再过 ${dist} 关 → 第${s}关【趣味过障·终点大宝箱】！`,
        accentHex: '#38BDF8'
      };
    }
    if (p === 10 && dist > 0) {
      return {
        text: `再过 ${dist} 关 → 第${s}关【章底大坎】开金箱领 +3 盲盒！`,
        accentHex: '#FB923C'
      };
    }
  }

  // 4. Fallback: nearest chapter chest tier (3 / 7 / 10)
  const cleared = getChapterClearedCount(save, curCh);
  const nextTier = CHAPTER_CHEST_TIERS.find((t) => cleared < t) ?? 10;
  const need = Math.max(1, nextTier - cleared);
  const rw = getChapterChestReward(curCh, nextTier);
  return {
    text: `再通 ${need} 关 → 解锁本章 ${nextTier}关${rw.label} (+${rw.crates}盲盒)！`,
    accentHex: '#4ADE80'
  };
}

// =========================================================================
// Offline Save Transfer Code (100% local, zero server required!)
// Format: SHUSHU1:<8-hex-fnv1a>:<base64(utf8(json))>
// =========================================================================
const SAVE_TRANSFER_PREFIX = 'SHUSHU1:';
const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function fnv1aHex(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function utf8BytesEncode(str: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let cp = str.charCodeAt(i);
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        cp = 0x10000 + ((cp - 0xd800) << 10) + (next - 0xdc00);
        i++;
      }
    }
    if (cp < 0x80) {
      bytes.push(cp);
    } else if (cp < 0x800) {
      bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    } else if (cp < 0x10000) {
      bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else {
      bytes.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f)
      );
    }
  }
  return new Uint8Array(bytes);
}

function utf8BytesDecode(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; ) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
    } else if ((b0 & 0xe0) === 0xc0 && i < bytes.length) {
      const b1 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
    } else if ((b0 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      out += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
    } else if ((b0 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      const cp = ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
      const u = cp - 0x10000;
      out += String.fromCharCode(0xd800 + (u >> 10), 0xdc00 + (u & 0x3ff));
    }
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const has1 = i + 1 < bytes.length;
    const has2 = i + 2 < bytes.length;
    const b1 = has1 ? bytes[i + 1] : 0;
    const b2 = has2 ? bytes[i + 2] : 0;
    out += BASE64_CHARS[b0 >> 2];
    out += BASE64_CHARS[((b0 & 3) << 4) | (b1 >> 4)];
    out += has1 ? BASE64_CHARS[((b1 & 15) << 2) | (b2 >> 6)] : '=';
    out += has2 ? BASE64_CHARS[b2 & 63] : '=';
  }
  return out;
}

function base64ToBytes(b64: string): Uint8Array | null {
  const clean = b64.replace(/\s+/g, '');
  if (clean.length === 0 || clean.length % 4 !== 0) return null;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = BASE64_CHARS.indexOf(clean[i]);
    const c1 = BASE64_CHARS.indexOf(clean[i + 1]);
    const p2 = clean[i + 2] === '=';
    const p3 = clean[i + 3] === '=';
    const c2 = p2 ? 0 : BASE64_CHARS.indexOf(clean[i + 2]);
    const c3 = p3 ? 0 : BASE64_CHARS.indexOf(clean[i + 3]);
    if (c0 < 0 || c1 < 0 || (!p2 && c2 < 0) || (!p3 && c3 < 0)) return null;
    out.push((c0 << 2) | (c1 >> 4));
    if (!p2) out.push(((c1 & 15) << 4) | (c2 >> 2));
    if (!p3) out.push(((c2 & 3) << 6) | c3);
  }
  return new Uint8Array(out);
}

export function encodeSaveTransferCode(save: SaveSnapshot): string {
  const json = JSON.stringify(save);
  const b64 = bytesToBase64(utf8BytesEncode(json));
  return `${SAVE_TRANSFER_PREFIX}${fnv1aHex(b64)}:${b64}`;
}

export type SaveTransferDecodeResult =
  | { ok: true; report: SaveMigrationReport }
  | { ok: false; error: string };

export function decodeSaveTransferCode(rawCode: string, nowMs = Date.now()): SaveTransferDecodeResult {
  const trimmed = (rawCode ?? '').trim();
  if (!trimmed) {
    return { ok: false, error: '请先粘贴存档码' };
  }

  let jsonText = '';
  if (trimmed.startsWith('{')) {
    jsonText = trimmed;
  } else {
    const compact = trimmed.replace(/\s+/g, '');
    if (!compact.startsWith(SAVE_TRANSFER_PREFIX)) {
      return { ok: false, error: '存档码格式不对（应以 SHUSHU1: 开头）' };
    }
    const rest = compact.slice(SAVE_TRANSFER_PREFIX.length);
    const colonIdx = rest.indexOf(':');
    if (colonIdx !== 8) {
      return { ok: false, error: '存档码不完整，请确认是否漏复制' };
    }
    const checksum = rest.slice(0, 8).toLowerCase();
    const b64 = rest.slice(9);
    if (fnv1aHex(b64) !== checksum) {
      return { ok: false, error: '存档码校验失败（可能漏字或被截断）' };
    }
    const bytes = base64ToBytes(b64);
    if (!bytes) {
      return { ok: false, error: '存档码解码失败，请重新复制完整内容' };
    }
    jsonText = utf8BytesDecode(bytes);
  }

  try {
    const parsed = JSON.parse(jsonText) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: '存档内容格式无效' };
    }
    const rec = parsed as Record<string, unknown>;
    if (
      typeof rec.coins !== 'number' &&
      typeof rec.unlockedStage !== 'number' &&
      typeof rec.heroes !== 'object'
    ) {
      return { ok: false, error: '未识别到有效的游戏存档数据' };
    }
    return { ok: true, report: migrateSaveWithReport(parsed, nowMs) };
  } catch {
    return { ok: false, error: '存档 JSON 解析失败，请检查是否复制完整' };
  }
}
