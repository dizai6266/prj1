import { ConfigRegistry, getBountyStageId, isBountyStageId } from '../config/ConfigRegistry';
import {
  formatStageMutatorsLabel,
  getCampaignChapterZone,
  getPaintedSceneForTheme,
  getStageMutators,
  getStageRuleMeta,
  getStageRuleMode,
  STAGE_MUTATORS
} from '../core/lore/NaiwaChronicles';
import {
  BossId,
  HeroClass,
  HeroId,
  MAX_CAMPAIGN_CHAPTER,
  MAX_CAMPAIGN_STAGE,
  MonsterId,
  MonsterTrait,
  UpgradeId
} from '../config/schema';
import {
  ARMORY_GRID_COLS,
  ARMORY_GRID_ROWS,
  ARMORY_GRID_SIZE,
  computeArmoryBonuses,
  countEmptyGridCells,
  disassembleArmoryGridItem,
  dragGridToEquipSlot,
  dragGridToGrid,
  EQUIP_SLOT_ORDER,
  EquipSlotType,
  findFirstMergePair,
  getArmoryItemSpriteKey,
  getChapterMinDropLevel,
  getCraftCoinCost,
  getDisassembleCoinValue,
  getItemSummary,
  getRarityVisual,
  MAX_EQUIP_LEVEL,
  quickMergeAndEquipAll,
  recycleRedundantGridItems,
  SLOT_META,
  spawnArmoryItem,
  tryAutoEquipBetter
} from '../core/armory/ArmorySystem';
import {
  CombatWorld,
  FIXED_DT,
  GateInstance,
  getBossFactionAffinity,
  getStageCycleMeta,
  MAX_SQUAD_FROGS,
  MonsterSlot,
  PLAYFIELD_H,
  PLAYFIELD_W,
  ROAD_CENTER,
  ROAD_LEFT,
  ROAD_RIGHT
} from '../core/combat/CombatWorld';
import { COMBO_EVO_DEFS, getComboPartnerHint, ROGUE_SKILL_DEFS, ROGUE_SKILL_ORDER, RogueSkillId } from '../core/combat/RogueSkills';
import {
  ALL_HERO_IDS,
  ARMORY_SLOT_UNLOCK_CLEAR_STAGE,
  autoSelectStrongestLineup,
  BOUNTY_RANK_TIERS,
  buyGoldHero,
  calcCombatPower,
  calcOverloadDamageMult,
  canBuyGoldHero,
  canClaimChapterChest,
  canUpgradeHero,
  CHAPTER_CHEST_TIERS,
  claimAllVillainCodexEntries,
  claimChapterChest,
  claimFlyer100GrandReward,
  claimFreeSupply,
  claimNaiwaMilestone,
  claimPatrolRewards,
  claimVillainCodexEntry,
  computeLineupSynergies,
  computePatrolRewards,
  consumeDailyArmoryAd,
  consumeTrialEntry,
  DAILY_ARMORY_AD_LIMIT,
  decodeSaveTransferCode,
  encodeSaveTransferCode,
  evalBountyResult,
  evalUpgradeFormula,
  FLYER_GRAND_GOAL,
  formatUtcDateKey,
  FREE_SUPPLY_FULL_CHARGES,
  getAdHeroProgress,
  getBountyTierThreshold,
  getChapterChestReward,
  getChapterClearedCount,
  getClaimableChapterChestCount,
  getClaimableMilestoneCount,
  getClaimableVillainCodexCount,
  getDailyArmoryAdRemaining,
  getEliteSquadAtkBonus,
  getFreeSupplyPreview,
  getGlobalFlyersSent,
  getTrialDailyQuota,
  getHeroAscensionTier,
  getHeroCost,
  getHeroDamageMult,
  getHeroDamageMultAtLevel,
  getHeroTierDef,
  getNextHookBanner,
  getStageMilestoneUnlockNotices,
  getTechSpriteKey,
  getTechTierLabel,
  getUltimateBossHpCapPct,
  getUltimateLevel,
  getVillainCodexAtkMult,
  getVillainCodexRewardCoins,
  getVillainKillCount,
  recordAdHeroWatch,
  recordGlobalFlyerWatch,
  recordVillainKill,
  syncCumulativeAdHeroUnlocks,
  getUltimateLevelDmgMult,
  getUltimateUpgradeCost,
  getUnlockedArmorySlots,
  getUpgradeCost,
  getUnlockedHeroLevelCap,
  grantBoundedHeroStarUp,
  HERO_ASCENSION_TIERS,
  HERO_FACTION_MAP,
  HeroAscensionTier,
  isArmorySlotUnlocked,
  isChapterChestClaimed,
  isMilestoneReached,
  isTechUpgradeUnlocked,
  isUltimateMemeUnlocked,
  isVillainCodexClaimed,
  MAX_HERO_LEVEL,
  MAX_LINEUP_SLOTS,
  MAX_ULTIMATE_LEVEL,
  migrateSaveWithReport,
  NAIWA_MILESTONES,
  normalizeSaveSnapshot,
  PATROL_MAX_SECONDS,
  sanitizeLineup,
  SaveSnapshot,
  selectUltimateMeme,
  setLineupCaptain,
  TECH_UNLOCK_CLEAR_STAGE,
  toggleHeroInLineup,
  ULTIMATE_MEME_DEFS,
  ULTIMATE_MEME_ORDER,
  UltimateMemeId,
  upgradeHeroLevel,
  upgradeUltimateMeme,
  VILLAIN_CODEX_ATK_PER_ENTRY
} from '../core/economy/MetaProgression';
import { formatCompactNum } from '../core/math/FormatCompact';
import { AdPlacement, BgmTrack, IPlatformAdapter, PointerSample } from '../platform/IPlatformAdapter';
import { PixelBatcher } from '../view/webgl/PixelBatcher';

const SAVE_STORAGE_KEY = 'naiwa_pixel_commercial_v2';

interface HitRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  onClick: () => void;
}

interface BoxRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface FloatNumFx {
  active: boolean;
  x: number;
  y: number;
  text: string;
  isCrit: boolean;
  r: number;
  g: number;
  b: number;
  life: number;
  maxLife: number;
}

interface PuffFx {
  active: boolean;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  scale: number;
}

interface RingFx {
  active: boolean;
  x: number;
  y: number;
  sprite: 'vfx_shield_ring' | 'vfx_fire_ring' | 'vfx_ice_ring';
  maxSize: number;
  life: number;
  maxLife: number;
}

interface ArcFx {
  active: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
}

interface MagnetDropFx {
  active: boolean;
  sprite: 'vfx_coin' | 'vfx_xp_gem';
  x: number;
  y: number;
  life: number;
}

interface QueuedPropGlow {
  isLine: boolean;
  sprite: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  r: number;
  g: number;
  b: number;
  a: number;
}

// Parallel v4.0 CombatWorld & Entity Contract Views
interface ChiliZoneView {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  timer: number;
  maxTimer: number;
}

interface HazardZoneView {
  active: boolean;
  kind: 'lava_geyser' | 'lane_portal';
  lane: 0 | 1;
  x: number;
  y: number;
  radius: number;
  timer: number;
  maxTimer: number;
  triggered: boolean;
}

type ExtendedGateView = GateInstance & {
  oscillateAmp?: number;
  isMystery?: boolean;
  isMaxed?: boolean;
  mysteryStepsLeft?: number;
  lockHp?: number;
  maxLockHp?: number;
};

type ExtendedMonsterView = MonsterSlot & {
  trait?: MonsterTrait;
  isSplitChild?: boolean;
};

interface ExtendedWorldFields {
  chiliZones?: readonly ChiliZoneView[];
  hazards?: readonly HazardZoneView[];
  pickedSkills?: Partial<Record<RogueSkillId, number>>;
  liveDps?: number;
  estimateCurrentDps?: () => number;
  estimateSingleTargetDps?: () => number;
  activeUltimateId?: UltimateMemeId;
  memeUltCutinTimer?: number;
  memeUltMaxTimer?: number;
  memeUltFreezeTimer?: number;
}

interface LobbyLayoutMetrics {
  headerY: number;
  headerH: number;
  headerBottom: number;
  navH: number;
  navY: number;
  deckY: number;
  deckH: number;
  cardY: number;
  cardH: number;
  bannerY: number;
  bannerH: number;
  ctaY: number;
  ctaH: number;
  dioramaY: number;
  dioramaH: number;
}

type UiScreenMode = 'lobby' | 'playing' | 'near_miss_revive' | 'purifying' | 'result';
type LobbyTabId = 'battle' | 'armory' | 'wardrobe' | 'upgrades';

const HERO_PURIFY_STAGE: Partial<Record<HeroId, number>> = {
  angel: 2,
  devil: 5,
  wukong: 10,
  chef: 20,
  agent: 30,
  pirate: 40,
  wizard: 50,
  pharaoh: 60,
  astro: 70,
  mecha: 80,
  abyss_dragon: 200,
  cosmos_god: 300
};

const MONSTER_TRAIT_CODEX: Record<
  MonsterTrait,
  { tag: string; colorHex: string; mech: string; counter: string }
> = {
  none: {
    tag: '集群突进',
    colorHex: '#CBD5E1',
    mech: '沿赛道直线逼近，成群结队压迫防线。',
    counter: '范围爆伤或穿透弹道可高效清场。'
  },
  front_shield: {
    tag: '前盾减伤',
    colorHex: '#38BDF8',
    mech: '正面举盾抵挡大量伤害，耐打抗推进。',
    counter: '悟空、武僧、厨神等破盾/灼烧英雄克制。'
  },
  splitter: {
    tag: '亡语分裂',
    colorHex: '#A78BFA',
    mech: '被击破后立刻分裂为多只小怪继续冲锋。',
    counter: '留出范围爆炸或链电英雄瞬间清扫残体。'
  },
  treasure: {
    tag: '宝箱暴币',
    colorHex: '#FDE047',
    mech: '逃跑速度较快，但击破后爆出巨额金币。',
    counter: '优先横向走位集火拦截，切勿放跑！'
  },
  vampire: {
    tag: '吸魂回血',
    colorHex: '#F43F5E',
    mech: '周围155码内每有友军阵亡，立即恢复12%生命值。',
    counter: '高爆发点杀优先清理，防止在怪海里无限回血。'
  },
  jester: {
    tag: '折线闪避',
    colorHex: '#E879F9',
    mech: '每1.85秒高速横向变道，专门躲避直线弹道。',
    counter: '散射扇形弹、追踪导弹或冰冻减速完美克制。'
  },
  aura_shield: {
    tag: '圣盾光环',
    colorHex: '#34D399',
    mech: '展开翡翠庇护环，为125码内所有反派提供30%减伤。',
    counter: '第一优先级集火秒杀，打断光环后杂兵脆如纸！'
  },
  flyer: {
    tag: '高速蛇行',
    colorHex: '#FB923C',
    mech: '低空振翅高速蛇形突进，极易突破侧翼。',
    counter: '提早横向拉位迎击，搭配电弧或减速控场。'
  },
  bomber: {
    tag: '亡语爆雷',
    colorHex: '#F97316',
    mech: '阵亡瞬间在原地留下一圈滚烫红油爆雷陷阱。',
    counter: '保持中远距离点爆，切忌贴脸击杀硬吃余焰。'
  },
  frost_ranged: {
    tag: '极寒冰锥',
    colorHex: '#67E8F9',
    mech: '远程连发三叉冰锥弹幕，压制土拨鼠走位空间。',
    counter: '观察弹幕缝隙微调站位，或开大招清空弹幕。'
  },
  heavy_shield: {
    tag: '双联重盾',
    colorHex: '#60A5FA',
    mech: '正面重装甲高达55%减伤，堪称移动壁垒。',
    counter: '功夫系破盾英雄（悟空/武僧/厨神）可造成1.85倍破甲伤！'
  },
  stealth: {
    tag: '隐身突袭',
    colorHex: '#C084FC',
    mech: '上半屏半透明潜行接近，越过中线后骤然现形加速冲刺！',
    counter: '紧盯淡紫色虚影提前压血，现形前将其击溃。'
  }
};

const BOSS_PHASE_MECH_CN: Record<string, string> = {
  none: '常规狂暴移速与弹幕加速',
  escort_phalanx: '召唤大批反派护卫方阵填满赛道',
  cross_laser: '蓄力发射贯通赛道的交叉激光射线',
  meteor_rain: '召唤全屏陨石红圈持续轰炸',
  homing_swarm: '齐射高密度追踪弹幕封锁走位',
  gravity_vortex: '展开引力漩涡扰乱走位并强袭',
  weakness_shield: '展开终焉破防盾，击碎后虚弱+50%伤'
};

const HERO_MAX_STAR = MAX_HERO_LEVEL;
const WARDROBE_CARD_H = 108;
const WARDROBE_CARD_STRIDE = 114;
const WARDROBE_DECK_HEADER_H = 194;

const FACTION_TAG_META: Record<
  'basic' | 'arcane' | 'martial' | 'cyber' | 'omni',
  { label: string; fullName: string; bondDesc: string; colorHex: string; iconKey: string }
> = {
  basic: {
    label: '基础',
    fullName: '基础新兵',
    bondDesc: '通用底座 · 灵活补位不占羁绊，吃满散射与弹射加成',
    colorHex: '#CBD5E1',
    iconKey: 'ui_sword'
  },
  arcane: {
    label: '奥术',
    fullName: '奥术秘法',
    bondDesc: '2只:全伤+10% 暴击+8% · 3只:全伤+18% 暴击+14% +1圣盾',
    colorHex: '#F0ABFC',
    iconKey: 'ui_spark'
  },
  martial: {
    label: '功夫',
    fullName: '功夫大厨',
    bondDesc: '2只:破盾/魔王+22% 掉币+15% · 3只:全伤+15% 破盾+38% 掉币+30%',
    colorHex: '#FBBF24',
    iconKey: 'ui_sword'
  },
  cyber: {
    label: '赛博',
    fullName: '赛博星际',
    bondDesc: '2只:攻速+14% 充门+22% 大招+18% · 3只:攻速+24% 充门+35% 大招+35%',
    colorHex: '#38BDF8',
    iconKey: 'ui_bolt'
  },
  omni: {
    label: '全能',
    fullName: '星海全能',
    bondDesc: '万能神格 · 同时计入奥术/功夫/赛博三大羁绊各 +1!',
    colorHex: '#FEF08A',
    iconKey: 'ui_crown'
  }
};

const HERO_CLASS_META: Record<HeroClass, { label: string; colorHex: string }> = {
  striker: { label: '强攻', colorHex: '#FB7185' },
  aoe: { label: '群攻', colorHex: '#FBBF24' },
  control: { label: '控场', colorHex: '#67E8F9' },
  support: { label: '辅助', colorHex: '#4ADE80' }
};

const HERO_CODEX_META: Record<HeroId, { rarity: string; skillLine1: string; skillLine2: string }> = {
  basic: {
    rarity: '初始新兵',
    skillLine1: '经典精准单发步枪 · 高频稳定均衡连射',
    skillLine2: '完美吃满兵工厂散射弹道、冰缓与弹射加成'
  },
  angel: {
    rarity: '史诗土拨鼠',
    skillLine1: '穿透光束三向圣羽扇形齐射 · 覆盖双路敌群',
    skillLine2: '每7秒自动生成圣盾护体免伤，攻守兼备'
  },
  devil: {
    rarity: '史诗土拨鼠',
    skillLine1: '烈焰三叉地狱火穿透3敌 · 命中炸开范围火环',
    skillLine2: '附加持续烈焰灼伤，群体清杂与压血极强'
  },
  wukong: {
    rarity: '史诗土拨鼠',
    skillLine1: '金箍棒横扫月牙气刃穿透4敌 · 自带强力暴击',
    skillLine2: '自带轻微顿挫与高效破除前排能量盾'
  },
  chef: {
    rarity: '史诗土拨鼠',
    skillLine1: '抛掷爆辣红油减速锅 · 命中大范围热油溅射',
    skillLine2: '在路面留存持续灼烧减速区，控场清潮利器'
  },
  agent: {
    rarity: '传说土拨鼠',
    skillLine1: '红外激光狙击穿透弹 · 自带48%高额暴击',
    skillLine2: '单发倍率全军冠绝，专克高血木桶与关底魔王'
  },
  pirate: {
    rarity: '传说土拨鼠',
    skillLine1: '子母重炮霰弹轰击 · 命中炸裂5颗爆裂弹片',
    skillLine2: '全屏溅射清场并附带额外金币掠夺收益'
  },
  wizard: {
    rarity: '传说土拨鼠',
    skillLine1: '奥术法球命中触发3连跳紫电连锁闪电',
    skillLine2: '无视地形跨道弹跳，隔道电翻全场怪物'
  },
  pharaoh: {
    rarity: '神话土拨鼠',
    skillLine1: '发射圣甲虫追踪回旋光轮 · 往返二次穿透切割',
    skillLine2: '超高命中频次，能快速将红门射绿并破除铁锁'
  },
  astro: {
    rarity: '神话土拨鼠',
    skillLine1: '冰冻奇点射线持续减速 · 释放零重力黑洞场',
    skillLine2: '强力吸附聚拢周围敌群，完美配合范围AOE收割'
  },
  mecha: {
    rarity: '神话土拨鼠',
    skillLine1: '重装双发追踪导弹齐射 · 必中锁定绝不空弹',
    skillLine2: '极速连射并加速全队表情包大招充能'
  },
  caishen: {
    rarity: '市集特邀·传说',
    skillLine1: '双发金元宝穿透聚财 · 命中24%爆出额外金币',
    skillLine2: '高暴击与打金辅助兼具，草原地洞市集头牌'
  },
  kungfu: {
    rarity: '市集特邀·传说',
    skillLine1: '超高速三连双截棍旋风波 · 全队顶尖出手频次',
    skillLine2: '轻松灌爆射击门与近身潮水怪，爆发手感极爽'
  },
  dj: {
    rarity: '市集特邀·传说',
    skillLine1: '三向扩散霓虹音浪脉冲 · 范围减速+跨道电链',
    skillLine2: '自带全队+8%攻速光环，控场兼顾节奏增幅'
  },
  thor: {
    rarity: '市集特邀·神话',
    skillLine1: '天降雷神之锤4穿透重击 · 炸开巨额雷暴圈',
    skillLine2: '附带4连跳高频雷链，二卷深渊异界攻坚王牌'
  },
  dino: {
    rarity: '同好传单·趣味',
    skillLine1: '双股炽焰吐息穿透2敌 · 轻型清杂灼烧副手',
    skillLine2: '第12关开放 · 全服累计10份传单永久入籍'
  },
  neko_astro: {
    rarity: '同好传单·辅助',
    skillLine1: '双发星光猫爪弹射 · 赛博系轻型护盾副手',
    skillLine2: '每12秒生成轻盾 · 第35关且累计30份传单入籍'
  },
  reaper: {
    rarity: '同好传单·补刀',
    skillLine1: '回旋死神镰刀3穿透往返切割 · 奥术补刀副手',
    skillLine2: '对35%以下残血+25%斩杀 · 第75关且累计60份入籍'
  },
  abyss_dragon: {
    rarity: '二卷终极·至尊',
    skillLine1: '双龙交错穿透龙息 · 兼备爆燃/电链与周期圣盾',
    skillLine2: '对多阶段魔王破防盾伤害×1.6，200关荣誉化身'
  },
  cosmos_god: {
    rarity: '三卷创世·神格',
    skillLine1: '三发追踪星辰神矛5穿透 · 全屏星爆+4连雷链',
    skillLine2: '全能万能羁绊（三系全+1），300关终极荣耀'
  }
};

const STAGE_AFFIX_LABEL: Record<string, { name: string; color: string }> = {
  frost_wind: { name: '词缀·极寒逆风', color: '#67E8F9' },
  grav_pulse: { name: '词缀·重力脉冲', color: '#C084FC' },
  shadow_rift: { name: '词缀·暗影裂隙', color: '#F472B6' },
  frenzy_tide: { name: '词缀·狂潮加速', color: '#FB923C' }
};

type AscBackAnim = 'wing' | 'pulse' | 'steady';
type HeroGaitKind = 'hop' | 'float' | 'stomp' | 'groove';

interface HeroAnimProfile {
  gait: HeroGaitKind;
  idleRate: number;
  idleAmp: number;
  baseLift: number;
  walkAmp: number;
  idleTilt: number;
  walkTilt: number;
  bankMult: number;
  bankMax: number;
  squashAmp: number;
  recoilTilt: number;
  recoilSquash: number;
  recoilDrop: number;
  frameRateIdle: number;
  wingRate: number;
  wingAmp: number;
}

interface HeroAscensionLookDef {
  rgb: readonly [number, number, number];
  backAnim: AscBackAnim;
  backLocalY: number;
  headgear?: 'bandana' | 'pheasant';
  headOffset?: readonly [number, number];
  t1Name: string;
  t2Name: string;
  t3Name: string;
}

const HERO_ANIM_PROFILE: Record<HeroId, HeroAnimProfile> = {
  // 1. 敏捷跃动系（轻快弹跳、利落稳健）
  basic:        { gait: 'hop',    idleRate: 3.8, idleAmp: 2.0, baseLift: 0.0, walkAmp: 4.2, idleTilt: 0.025, walkTilt: 0.055, bankMult: 0.00032, bankMax: 0.09, squashAmp: 0.040, recoilTilt: 0.075, recoilSquash: 0.12, recoilDrop: 2.6, frameRateIdle: 2.8, wingRate: 4.0, wingAmp: 0.00 },
  kungfu:       { gait: 'hop',    idleRate: 4.4, idleAmp: 1.8, baseLift: 0.0, walkAmp: 3.6, idleTilt: 0.022, walkTilt: 0.048, bankMult: 0.00030, bankMax: 0.08, squashAmp: 0.036, recoilTilt: 0.085, recoilSquash: 0.13, recoilDrop: 2.4, frameRateIdle: 3.4, wingRate: 4.0, wingAmp: 0.00 },
  chef:         { gait: 'hop',    idleRate: 4.1, idleAmp: 2.1, baseLift: 0.0, walkAmp: 3.8, idleTilt: 0.028, walkTilt: 0.052, bankMult: 0.00030, bankMax: 0.08, squashAmp: 0.042, recoilTilt: 0.070, recoilSquash: 0.12, recoilDrop: 2.5, frameRateIdle: 3.0, wingRate: 4.0, wingAmp: 0.00 },
  agent:        { gait: 'hop',    idleRate: 3.2, idleAmp: 1.1, baseLift: 0.0, walkAmp: 2.4, idleTilt: 0.012, walkTilt: 0.026, bankMult: 0.00024, bankMax: 0.06, squashAmp: 0.022, recoilTilt: 0.042, recoilSquash: 0.08, recoilDrop: 1.8, frameRateIdle: 2.4, wingRate: 4.5, wingAmp: 0.00 },
  // 2. 节拍律动系（赛博电音踩点）
  dj:           { gait: 'groove', idleRate: 5.4, idleAmp: 2.4, baseLift: 0.0, walkAmp: 3.5, idleTilt: 0.032, walkTilt: 0.046, bankMult: 0.00028, bankMax: 0.08, squashAmp: 0.045, recoilTilt: 0.060, recoilSquash: 0.11, recoilDrop: 2.4, frameRateIdle: 3.8, wingRate: 5.4, wingAmp: 0.00 },
  // 3. 厚重威仪系（沉稳踏步、炮火/雷锤厚重后坐）
  pirate:       { gait: 'stomp',  idleRate: 3.0, idleAmp: 1.4, baseLift: 0.0, walkAmp: 3.0, idleTilt: 0.026, walkTilt: 0.050, bankMult: 0.00028, bankMax: 0.07, squashAmp: 0.036, recoilTilt: 0.090, recoilSquash: 0.13, recoilDrop: 2.8, frameRateIdle: 2.4, wingRate: 3.6, wingAmp: 0.00 },
  caishen:      { gait: 'stomp',  idleRate: 3.1, idleAmp: 1.5, baseLift: 0.0, walkAmp: 2.6, idleTilt: 0.018, walkTilt: 0.034, bankMult: 0.00022, bankMax: 0.06, squashAmp: 0.032, recoilTilt: 0.055, recoilSquash: 0.10, recoilDrop: 2.0, frameRateIdle: 2.5, wingRate: 3.6, wingAmp: 0.00 },
  thor:         { gait: 'stomp',  idleRate: 3.0, idleAmp: 1.4, baseLift: 0.0, walkAmp: 2.8, idleTilt: 0.018, walkTilt: 0.036, bankMult: 0.00024, bankMax: 0.06, squashAmp: 0.030, recoilTilt: 0.082, recoilSquash: 0.12, recoilDrop: 2.5, frameRateIdle: 2.5, wingRate: 4.0, wingAmp: 0.00 },
  dino:         { gait: 'stomp',  idleRate: 3.3, idleAmp: 1.8, baseLift: 0.0, walkAmp: 3.4, idleTilt: 0.026, walkTilt: 0.048, bankMult: 0.00028, bankMax: 0.08, squashAmp: 0.048, recoilTilt: 0.088, recoilSquash: 0.14, recoilDrop: 3.0, frameRateIdle: 2.7, wingRate: 3.8, wingAmp: 0.00 },
  // 4. 腾云/浮空/神格悬浮系（丝滑零抖动浮空、优雅侧倾、羽翼舒展）
  wukong:       { gait: 'float',  idleRate: 3.6, idleAmp: 2.4, baseLift: 2.6, walkAmp: 3.0, idleTilt: 0.020, walkTilt: 0.038, bankMult: 0.00036, bankMax: 0.09, squashAmp: 0.024, recoilTilt: 0.068, recoilSquash: 0.10, recoilDrop: 2.0, frameRateIdle: 2.6, wingRate: 4.0, wingAmp: 0.00 },
  angel:        { gait: 'float',  idleRate: 3.0, idleAmp: 2.8, baseLift: 4.2, walkAmp: 3.2, idleTilt: 0.014, walkTilt: 0.024, bankMult: 0.00038, bankMax: 0.09, squashAmp: 0.018, recoilTilt: 0.045, recoilSquash: 0.07, recoilDrop: 1.5, frameRateIdle: 2.0, wingRate: 3.6, wingAmp: 0.055 },
  devil:        { gait: 'float',  idleRate: 3.5, idleAmp: 2.4, baseLift: 3.4, walkAmp: 3.0, idleTilt: 0.020, walkTilt: 0.036, bankMult: 0.00040, bankMax: 0.10, squashAmp: 0.024, recoilTilt: 0.065, recoilSquash: 0.09, recoilDrop: 1.9, frameRateIdle: 2.4, wingRate: 4.4, wingAmp: 0.060 },
  wizard:       { gait: 'float',  idleRate: 2.8, idleAmp: 2.6, baseLift: 3.6, walkAmp: 3.0, idleTilt: 0.015, walkTilt: 0.024, bankMult: 0.00032, bankMax: 0.08, squashAmp: 0.018, recoilTilt: 0.052, recoilSquash: 0.08, recoilDrop: 1.6, frameRateIdle: 2.2, wingRate: 3.4, wingAmp: 0.00 },
  pharaoh:      { gait: 'float',  idleRate: 2.6, idleAmp: 2.2, baseLift: 3.2, walkAmp: 2.6, idleTilt: 0.012, walkTilt: 0.020, bankMult: 0.00028, bankMax: 0.07, squashAmp: 0.016, recoilTilt: 0.042, recoilSquash: 0.07, recoilDrop: 1.4, frameRateIdle: 2.0, wingRate: 3.4, wingAmp: 0.048 },
  astro:        { gait: 'float',  idleRate: 2.4, idleAmp: 3.2, baseLift: 4.5, walkAmp: 3.6, idleTilt: 0.022, walkTilt: 0.032, bankMult: 0.00044, bankMax: 0.11, squashAmp: 0.016, recoilTilt: 0.050, recoilSquash: 0.07, recoilDrop: 1.6, frameRateIdle: 2.0, wingRate: 3.2, wingAmp: 0.00 },
  mecha:        { gait: 'float',  idleRate: 3.2, idleAmp: 1.4, baseLift: 2.8, walkAmp: 2.0, idleTilt: 0.008, walkTilt: 0.018, bankMult: 0.00034, bankMax: 0.08, squashAmp: 0.012, recoilTilt: 0.036, recoilSquash: 0.06, recoilDrop: 1.5, frameRateIdle: 2.0, wingRate: 4.2, wingAmp: 0.00 },
  neko_astro:   { gait: 'float',  idleRate: 2.9, idleAmp: 3.0, baseLift: 4.2, walkAmp: 3.5, idleTilt: 0.026, walkTilt: 0.038, bankMult: 0.00042, bankMax: 0.10, squashAmp: 0.022, recoilTilt: 0.055, recoilSquash: 0.08, recoilDrop: 1.7, frameRateIdle: 2.4, wingRate: 3.6, wingAmp: 0.00 },
  reaper:       { gait: 'float',  idleRate: 2.3, idleAmp: 2.8, baseLift: 4.0, walkAmp: 3.2, idleTilt: 0.016, walkTilt: 0.028, bankMult: 0.00040, bankMax: 0.10, squashAmp: 0.016, recoilTilt: 0.058, recoilSquash: 0.08, recoilDrop: 1.6, frameRateIdle: 1.9, wingRate: 3.2, wingAmp: 0.050 },
  abyss_dragon: { gait: 'float',  idleRate: 2.8, idleAmp: 2.8, baseLift: 4.2, walkAmp: 3.2, idleTilt: 0.014, walkTilt: 0.026, bankMult: 0.00036, bankMax: 0.09, squashAmp: 0.018, recoilTilt: 0.052, recoilSquash: 0.08, recoilDrop: 1.6, frameRateIdle: 2.1, wingRate: 3.6, wingAmp: 0.055 },
  cosmos_god:   { gait: 'float',  idleRate: 2.2, idleAmp: 3.0, baseLift: 5.0, walkAmp: 3.4, idleTilt: 0.008, walkTilt: 0.015, bankMult: 0.00030, bankMax: 0.07, squashAmp: 0.012, recoilTilt: 0.032, recoilSquash: 0.05, recoilDrop: 1.2, frameRateIdle: 1.8, wingRate: 3.0, wingAmp: 0.044 }
};

const HERO_ASCENSION_LOOK: Record<HeroId, HeroAscensionLookDef> = {
  basic:        { rgb: [1.0, 0.84, 0.22], backAnim: 'pulse',  backLocalY: -9,  headgear: 'bandana',  headOffset: [0.0, -24.5], t1Name: '热血红头带 + 黄金星纹阵', t2Name: '双联战术火箭推进背包', t3Name: '大笑光轮 + 战术浮游炮阵' },
  angel:        { rgb: [1.0, 0.92, 0.42], backAnim: 'wing',   backLocalY: -10, t1Name: '双重圣光环 + 飘落羽光', t2Name: '六翼炽天使光羽大背饰', t3Name: '圣殿金色日轮完全体' },
  devil:        { rgb: [1.0, 0.28, 0.22], backAnim: 'wing',   backLocalY: -10, t1Name: '烈焰燃角 + 熔岩裂纹阵', t2Name: '巨型蝠翼烈焰魔翼', t3Name: '炼狱火环 + 燃魂双柱' },
  wukong:       { rgb: [1.0, 0.72, 0.16], backAnim: 'steady', backLocalY: -9,  headgear: 'pheasant', headOffset: [0.0, -32.0], t1Name: '紫金凤凰双雉鸡长翎', t2Name: '七彩筋斗云 + 齐天战旗', t3Name: '四面齐天靠旗 + 金箍神轮' },
  chef:         { rgb: [1.0, 0.56, 0.18], backAnim: 'steady', backLocalY: -10, t1Name: '特级厨神金龙纹 + 锅气金烟', t2Name: '发光双金勺 + 烈焰龙环', t3Name: '黄金龙魂厨神光轮' },
  agent:        { rgb: [0.18, 0.88, 1.0], backAnim: 'pulse',  backLocalY: -10, t1Name: '全息扫描目镜 + 枪口蓝焰', t2Name: '双联黑科技无人机光翼', t3Name: '红外卫星锁定全息神环' },
  pirate:       { rgb: [0.98, 0.42, 0.28], backAnim: 'steady', backLocalY: -8, t1Name: '金镶骷髅船长徽 + 炮口金焰', t2Name: '黑珍珠双门舰炮 + 红披风', t3Name: '黄金罗盘巨轮光阵' },
  wizard:       { rgb: [0.76, 0.42, 1.0], backAnim: 'steady', backLocalY: -11, t1Name: '星纹紫电冠 + 悬浮奥术符', t2Name: '三本旋转奥术魔导书阵', t3Name: '六芒星雷电神环完全体' },
  pharaoh:      { rgb: [1.0, 0.82, 0.2],  backAnim: 'wing',   backLocalY: -10, t1Name: '太阳神黄金日盘冠', t2Name: '黄金圣甲虫巨翼', t3Name: '悬浮金字塔 + 日蚀神轮' },
  astro:        { rgb: [0.42, 0.92, 1.0], backAnim: 'pulse',  backLocalY: -9,  t1Name: '彩虹星云面罩 + 迷你卫星', t2Name: '星际喷射翼 + 土星光环', t3Name: '引力黑洞视界 + 三星环绕' },
  mecha:        { rgb: [0.96, 0.28, 0.46], backAnim: 'pulse', backLocalY: -10, t1Name: '黄金三叉V天线 + 胸核超频', t2Name: '六片蓝红光束浮游翼', t3Name: '全弹发射浮游炮超频光环' },
  caishen:      { rgb: [1.0, 0.86, 0.18], backAnim: 'steady', backLocalY: -11, t1Name: '金翅乌纱光 + 聚宝金气', t2Name: '日进斗金聚宝盆 + 元宝环', t3Name: '黄金铜钱太极巨轮' },
  kungfu:       { rgb: [1.0, 0.52, 0.16], backAnim: 'steady', backLocalY: -10, headgear: 'bandana',  headOffset: [0.0, -25.5], t1Name: '燃魂红头巾 + 气功金焰拳', t2Name: '金红太极八卦 + 双棍龙影', t3Name: '盘旋金龙武魂神轮' },
  dj:           { rgb: [0.18, 0.92, 1.0], backAnim: 'pulse',  backLocalY: -9,  t1Name: '霓虹激光耳机 + 频谱光条', t2Name: '悬浮赛博音响墙 + 均衡器翼', t3Name: '黑胶唱片全息光盘节拍阵' },
  thor:         { rgb: [0.35, 0.82, 1.0], backAnim: 'steady', backLocalY: -9,  t1Name: '振翅银翼雷盔 + 雷锤电弧', t2Name: '阿斯加德绯红战袍 + 雷电翼', t3Name: '彩虹桥极光雷霆神环' },
  dino:         { rgb: [1.0, 0.44, 0.24], backAnim: 'steady', backLocalY: -8,  t1Name: '炽焰尖角龙脊冠 + 双爪火环', t2Name: '燃火霸王龙骨刺 + 烈焰龙尾', t3Name: '远古火山熔核龙王神环' },
  neko_astro:   { rgb: [0.98, 0.52, 0.82], backAnim: 'pulse', backLocalY: -10, t1Name: '粉金招财大铃 + 霓虹猫耳光', t2Name: '粉蓝星云猫耳光环 + 双星尾', t3Name: '招财星河圆月神轮' },
  reaper:       { rgb: [0.76, 0.34, 1.0], backAnim: 'wing',   backLocalY: -10, t1Name: '幽冥紫焰眼 + 魂灯燃魂', t2Name: '撕裂幽冥黑紫骨翼 + 魂火', t3Name: '猩红血月魔环 + 双影镰' },
  abyss_dragon: { rgb: [0.22, 0.96, 0.62], backAnim: 'wing',  backLocalY: -10, t1Name: '翡翠龙皇犄角冠 + 龙珠双焰', t2Name: '黑金翠玉真龙双翼 + 盘龙尾', t3Name: '深渊翡翠龙魂巨轮完全体' },
  cosmos_god:   { rgb: [0.96, 0.88, 1.0], backAnim: 'wing',   backLocalY: -11, t1Name: '创世十二星芒神冠', t2Name: '神圣星云银河大光翼', t3Name: '全宇宙星盘神格天轮完全体' }
};

type BossIntroChoreo =
  | 'slam'
  | 'wukong_flash'
  | 'mecha_orbit'
  | 'dragon_rift'
  | 'cosmos_singularity'
  | 'angel_feathers'
  | 'devil_fissure'
  | 'agent_snipers'
  | 'wizard_rune'
  | 'pirate_salvo'
  | 'chef_boil'
  | 'pharaoh_storm'
  | 'astro_warp';

interface BossIntroShowcaseDef {
  choreo: BossIntroChoreo;
  introQuote: string;
  refusalQuote: string;
  joinQuote: string;
}

const BOSS_INTRO_SHOWCASE: Partial<Record<BossId, BossIntroShowcaseDef>> = {
  dark_angel: { choreo: 'angel_feathers', introQuote: '血羽遮天！圣光已经被我倒着装了！', refusalQuote: '别拿圣光晃我！我才不跟着尖叫！', joinQuote: '啊啊啊！天使护盾原地续杯！' },
  dark_devil: { choreo: 'devil_fissure', introQuote: '熔岩开席！今天把你们烤成草原脆串！', refusalQuote: '放开本魔！绝对不签入籍协议！', joinQuote: '真香！三叉地狱火为您开路！' },
  dark_wukong: { choreo: 'wukong_flash', introQuote: '俺老鼠一棒敲碎你的空气墙！', refusalQuote: '休想给俺戴紧箍咒！放开！', joinQuote: '山头齐吼！齐天大圣正式入编！' },
  dark_chef: { choreo: 'chef_boil', introQuote: '特级爆辣毒汤出锅！全军加麻加辣！', refusalQuote: '我的锅还没刷！别想感化我！', joinQuote: '开火啦！秘制脆萝卜为您炒翻全场！' },
  dark_agent: { choreo: 'agent_snipers', introQuote: '四重红外锁头！你们的走位已被看穿！', refusalQuote: '墨镜碎了都不认！我才不加入土拨鼠军团！', joinQuote: '代号00鼠！激光狙击听候差遣！' },
  dark_pirate: { choreo: 'pirate_salvo', introQuote: '黑珍珠号全炮齐鸣！把脆萝卜罐头交出来！', refusalQuote: '海盗绝不打工！别拿胶带贴我！', joinQuote: '船长入伙！双倍金币统统进兜！' },
  dark_wizard: { choreo: 'wizard_rune', introQuote: '紫电法阵展开！尝尝精神污染高压电！', refusalQuote: '我的魔导书还在念咒！住手！', joinQuote: '奥术土拨鼠归位！隔道电翻反派！' },
  dark_pharaoh: { choreo: 'pharaoh_storm', introQuote: '千年沙暴降临！金字塔里禁止大喊大叫！', refusalQuote: '法老绝不低头！别扯我绷带！', joinQuote: '太阳神认证！山头我最能喊！' },
  dark_astro: { choreo: 'astro_warp', introQuote: '零重力星环跃迁！地球人准备漂浮吧！', refusalQuote: '信号中断！拒绝接收山头尖叫信号！', joinQuote: '星际土拨鼠入籍！黑洞聚怪为您服务！' },
  dark_mecha: { choreo: 'mecha_orbit', introQuote: '逻辑模块已烧毁！五重战神全弹发射！', refusalQuote: '系统过载！绝不向大笑奥义屈服！', joinQuote: '高达土拨鼠重启！追踪导弹已锁定！' },
  dark_abyss_dragon: { choreo: 'dragon_rift', introQuote: '二卷终焉裂隙！龙炎烤熟一切土拨鼠！', refusalQuote: '深渊龙皇绝不屈服！嘶吼也没用？！', joinQuote: '深渊龙皇归顺！破盾双龙为您开道！' },
  dark_cosmos_god: { choreo: 'cosmos_singularity', introQuote: '宇宙尽头，唯余四阶段静音魔神！', refusalQuote: '连宇宙都要被吼穿了吗？我不服！', joinQuote: '星海创世鼠入籍！三系全能共鸣！' }
};

export class GameApp {
  private readonly world = new CombatWorld();
  private batcher!: PixelBatcher;
  private save: SaveSnapshot = normalizeSaveSnapshot(null, Date.now());

  private screenMode: UiScreenMode = 'lobby';
  private lobbyTab: LobbyTabId = 'battle';
  private wardrobeScrollY = 0;
  private wardrobeScrollVel = 0;
  private codexMode: 'heroes' | 'villains' = 'heroes';
  private wardrobeFilter: 'all' | 'purify' | 'gold' | 'ad' = 'all';
  private villainFilter: 'all' | 'mobs' | 'bosses' = 'all';
  private isGoldRushRun = false;
  private isBountyRun = false;
  private hasAdAirdrop = false;
  private revivedThisRun = false;
  private nearMissTimer = 5.0;
  private lastSettleCoins = 0;
  private lastDroppedCrates = 0;
  private lastBountyDamage = 0;
  private lastBountySummary: ReturnType<typeof evalBountyResult> | null = null;
  private tripleClaimed = false;
  private showTelemetry = false;
  private desktopKeyboardActive =
    typeof window !== 'undefined' &&
    !Boolean((window as unknown as { NaiwaNative?: unknown }).NaiwaNative) &&
    (window.innerWidth > 540 || Boolean(window.matchMedia?.('(pointer: fine)')?.matches));
  private showSettingsModal = false;
  private showPatrolModal = false;
  private showTrialsModal = false;
  private showUltModal = false;
  private showMilestoneModal = false;
  private detailHeroId: HeroId | null = null;
  private detailVillain: { kind: 'mob' | 'boss'; id: string } | null = null;
  private showStageSelectModal = false;
  private stageSelectChapter = 1;
  private isBattlePaused = false;

  // Auto-fading pickup coin pill state
  private coinHudWakeTimer = 0;
  private lastObservedRunCoins = 0;

  // Purification Cutscene State (12 Dark Hero Bosses -> 4-Act 4.2s Cinematic Ritual!)
  private purifyScene = {
    bossId: 'dark_angel' as BossId,
    heroId: 'angel' as HeroId,
    timer: 0,
    flashTriggered: false,
    shatterTriggered: false,
    wasNewUnlock: true,
    newLevel: 1,
    allHeroesStarUp: false
  };
  private readonly purifyShards: {
    active: boolean;
    subX0: number;
    subY0: number;
    subX1: number;
    subY1: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    w: number;
    h: number;
    rot: number;
    vRot: number;
    life: number;
    maxLife: number;
  }[] = Array.from({ length: 12 }, () => ({
    active: false,
    subX0: 0,
    subY0: 0,
    subX1: 0.25,
    subY1: 0.33,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    w: 24,
    h: 24,
    rot: 0,
    vRot: 0,
    life: 0,
    maxLife: 1.15
  }));

  // v5.2 Hero 10-Level Ascension Breakthrough Ceremony Modal State (2.4s golden evolution!)
  private ascensionFx = {
    active: false,
    heroId: 'basic' as HeroId,
    prevLevel: 10,
    newLevel: 11,
    newTier: 1 as HeroAscensionTier,
    timer: 0,
    duration: 2.4,
    burstFired: false
  };

  // Lobby Full-Screen Open-Air Naiwa Diorama State
  private lobbyDummy = {
    x: 225,
    vx: 118,
    hp: 120,
    maxHp: 120,
    hitFlash: 0,
    respawnTimer: 0
  };
  private lobbySquadOffX = 0;
  private lobbySquadVelX = 96;
  private readonly lobbyBullets: { active: boolean; x: number; y: number; vy: number; kind: HeroId }[] = Array.from(
    { length: 16 },
    () => ({ active: false, x: 0, y: 0, vy: -340, kind: 'basic' })
  );
  private lobbyFireTimer = 0.22;
  private lobbyFlipTimer = 0;
  private readonly lobbyHeroRecoil: number[] = [0, 0, 0, 0];
  private lobbyCheerText = '啊啊啊！点我后空翻冲鸭！';

  // Armory 3x4 Workbench Drag-and-Drop State
  private readonly armoryGridRects: BoxRect[] = Array.from({ length: ARMORY_GRID_SIZE }, () => ({
    x: 0,
    y: 0,
    w: 0,
    h: 0
  }));
  private readonly armoryEquipRects: Record<EquipSlotType, BoxRect> = {
    blaster: { x: 0, y: 0, w: 0, h: 0 },
    ammo: { x: 0, y: 0, w: 0, h: 0 },
    charm: { x: 0, y: 0, w: 0, h: 0 },
    ult: { x: 0, y: 0, w: 0, h: 0 }
  };
  private dragArmoryIdx = -1;
  private selectedArmoryIdx = -1;
  private dragPointerX = 0;
  private dragPointerY = 0;
  private inspectedLine1 = '';
  private inspectedLine2 = '';
  private openCrateBtnRect: BoxRect = { x: 0, y: 0, w: 0, h: 0 };

  // Dynamic Character Animation & Tutorial State
  private prevSquadX = ROAD_CENTER;
  private prevSquadY = 668;
  private squadVelX = 0;
  private squadVelY = 0;
  private squadWalkPhase = 0;
  private footDustTimer = 0;
  private cumulative2DMove = 0;
  private redGateSlowMoTimer = 0;
  private redGateSpotlightUsed = false;

  // Zero-GC Deferred Additive Character Prop-Glow Queue (All 11 Heroes + 10 Dark Bosses + Mechanics!)
  private readonly propGlowPool: QueuedPropGlow[] = Array.from({ length: 320 }, () => ({
    isLine: false,
    sprite: 'vfx_glow_orb',
    x: 0,
    y: 0,
    w: 20,
    h: 20,
    rot: 0,
    r: 1,
    g: 1,
    b: 1,
    a: 1
  }));
  private propGlowCount = 0;

  // Simulated Ad Overlay, Boss Entrance Intro & Toast (100% WebGL)
  private adOverlay = { active: false, remainSec: 0, placement: 'lobby_free_coins' as AdPlacement };
  private toast = { text: '', timer: 0 };
  private bossIntro = {
    active: false,
    timer: 0,
    duration: 1.55,
    bossId: 'mutant_slime' as BossId,
    bossName: '',
    isDarkHero: false,
    purifyHeroName: '',
    slamTriggered: false
  };
  private bossDeathFx = {
    active: false,
    timer: 0,
    duration: 1.85,
    x: 225,
    y: 180,
    bossId: 'mutant_slime' as BossId,
    bossName: '',
    spriteKey: 'boss_mutant_slime_0',
    isDarkHero: false,
    targetSpan: 120,
    shattered: false,
    nextPopTimer: 0
  };
  private readonly bossShards: {
    active: boolean;
    subX0: number;
    subY0: number;
    subX1: number;
    subY1: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    w: number;
    h: number;
    rot: number;
    vRot: number;
    life: number;
    maxLife: number;
  }[] = Array.from({ length: 16 }, () => ({
    active: false,
    subX0: 0,
    subY0: 0,
    subX1: 0.25,
    subY1: 0.25,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    w: 24,
    h: 24,
    rot: 0,
    vRot: 0,
    life: 0,
    maxLife: 1.1
  }));

  // Timing & Telemetry
  private paused = false;
  private accumulator = 0;
  private lastTs = 0;
  private animTime = 0;
  private roadScroll = 0;
  private readonly loadingScenes = new Set<string>();
  private readonly sceneRetryMap = new Map<string, number>();
  private lastPointerMoveTs = 0;
  private screenShake = 0;
  private hitStopTimer = 0;
  private fps = 60;
  private fpsFrames = 0;
  private fpsClock = 0;
  private currentDpr = 2;

  // Layout & Safe-Area coordinates
  private viewW = PLAYFIELD_W;
  private viewH = PLAYFIELD_H;
  private playOffsetY = 0;
  private topHudY = 12;
  private bottomPad = 14;
  private capsuleLeftX = 342;

  // Input & UI Hit Regions (Multi-touch safe: separate movement pointer vs button pointer!)
  private readonly buttons: HitRect[] = [];
  private pointerDown = false;
  private activeMovePointerId: number | null = null;
  private activeBtnPointerId: number | null = null;
  private isRequestingAd = false;
  private lastLogicalX = 225;
  private lastLogicalY = 400;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragMoved = false;
  private scrollDragDist = 0;
  private pressedBtnId = '';

  // Pre-allocated Zero-GC FX Pools
  private readonly floatPool: FloatNumFx[] = Array.from({ length: 64 }, () => ({
    active: false,
    x: 0,
    y: 0,
    text: '',
    isCrit: false,
    r: 1,
    g: 1,
    b: 1,
    life: 0,
    maxLife: 0.65
  }));
  private floatCursor = 0;

  private readonly puffPool: PuffFx[] = Array.from({ length: 44 }, () => ({
    active: false,
    x: 0,
    y: 0,
    life: 0,
    maxLife: 0.24,
    scale: 1.5
  }));
  private readonly ringPool: RingFx[] = Array.from({ length: 24 }, () => ({
    active: false,
    x: 0,
    y: 0,
    sprite: 'vfx_fire_ring',
    maxSize: 110,
    life: 0,
    maxLife: 0.25
  }));
  private readonly arcPool: ArcFx[] = Array.from({ length: 24 }, () => ({
    active: false,
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 0,
    life: 0
  }));
  private readonly dropPool: MagnetDropFx[] = Array.from({ length: 48 }, () => ({
    active: false,
    sprite: 'vfx_coin',
    x: 0,
    y: 0,
    life: 0
  }));
  private readonly muzzlePool: { active: boolean; x: number; y: number; life: number }[] = Array.from(
    { length: 28 },
    () => ({ active: false, x: 0, y: 0, life: 0 })
  );

  constructor(private readonly platform: IPlatformAdapter) {}

  public async boot(atlasPngUrl: string, atlasJsonUrl: string): Promise<void> {
    this.loadSave();
    this.platform.setMuted(this.save.muted);

    const canvas = this.platform.getPrimaryCanvas();
    this.batcher = new PixelBatcher(canvas, (w, h) => this.platform.createOffscreenCanvas(w, h));
    const { image, manifest } = await this.platform.loadAtlasAssets(atlasPngUrl, atlasJsonUrl);
    this.batcher.initAtlas(image, manifest);

    this.syncViewport();
    this.platform.onResize(() => this.syncViewport());
    this.platform.onLifecycle((st) => {
      this.paused = st === 'background';
      if (this.paused) {
        if (this.screenMode === 'playing' && !this.world.isFinished && this.world.bossVictoryDelayTimer <= 0) {
          this.isBattlePaused = true;
        }
        this.pointerDown = false;
        this.activeMovePointerId = null;
        this.activeBtnPointerId = null;
        this.pressedBtnId = '';
        this.dragArmoryIdx = -1;
        this.dragMoved = false;
      } else {
        this.lastTs = 0;
        this.sceneRetryMap.clear();
      }
    });
    this.platform.onPointer((ev) => this.handlePointer(ev));

    if ('adProgressCallback' in this.platform) {
      (
        this.platform as unknown as {
          adProgressCallback: (active: boolean, remain: number, pl: AdPlacement) => void;
        }
      ).adProgressCallback = (active, remainSec, placement) => {
        this.adOverlay.active = active;
        this.adOverlay.remainSec = remainSec;
        this.adOverlay.placement = placement;
      };
    }

    const raf =
      typeof requestAnimationFrame !== 'undefined'
        ? requestAnimationFrame
        : (fn: (t: number) => void) => setTimeout(() => fn(Date.now()), 16);
    const loop = (ts: number) => {
      this.tick(ts);
      raf(loop);
    };
    raf(loop);
  }

  public nudgeTargetPos(dx: number, dy: number): void {
    if (
      this.screenMode === 'playing' &&
      !this.isBattlePaused &&
      !this.adOverlay.active &&
      !this.showSettingsModal &&
      this.world.pendingDraftChoices.length === 0
    ) {
      this.world.setTargetPos(this.world.targetX + dx, this.world.targetY + dy);
      this.recordTutorial2DMove(Math.abs(dx) + Math.abs(dy));
    }
  }

  public nudgeTargetX(dx: number): void {
    this.nudgeTargetPos(dx, 0);
  }

  private hasBlockingLobbyModal(): boolean {
    return (
      this.showSettingsModal ||
      this.showPatrolModal ||
      this.showTrialsModal ||
      this.showUltModal ||
      this.showMilestoneModal ||
      this.ascensionFx.active ||
      this.detailHeroId !== null ||
      this.detailVillain !== null ||
      this.showStageSelectModal
    );
  }

  public handleDesktopMove(dirX: number, dirY: number, dt: number, slowPrecision = false): void {
    this.desktopKeyboardActive = true;
    if (this.adOverlay.active || this.showSettingsModal) return;
    if (this.screenMode === 'playing') {
      const speed = slowPrecision ? 210 : 460;
      this.nudgeTargetPos(dirX * speed * dt, dirY * speed * dt);
      return;
    }
    if (
      this.screenMode === 'lobby' &&
      this.lobbyTab === 'wardrobe' &&
      !this.hasBlockingLobbyModal() &&
      dirY !== 0
    ) {
      this.scrollDrawer(dirY * 520 * dt);
    }
  }

  public triggerKeyboardShortcut(key: string): void {
    this.desktopKeyboardActive = true;
    if (this.adOverlay.active || this.isRequestingAd) return;

    const k = key.length === 1 ? key.toLowerCase() : key;

    // 1. Global Hotkeys (work across all screens, even inside modals!)
    if (k === 'm') {
      this.save.muted = !this.save.muted;
      this.platform.setMuted(this.save.muted);
      this.persistSave();
      this.showToast(this.save.muted ? '音效与配乐已静音 (按 M 恢复)' : '音效与配乐已开启');
      return;
    }
    if (k === 'F3') {
      this.showTelemetry = !this.showTelemetry;
      this.platform.playSfx('click');
      return;
    }
    if (k === 'Escape') {
      if (this.handleBackAction()) {
        this.platform.playSfx('click');
      }
      return;
    }

    // 2. Combat Mode Shortcuts
    if (this.screenMode === 'playing') {
      if (this.showSettingsModal) return;
      if (this.world.pendingDraftChoices.length > 0) {
        const idx = k === '1' ? 0 : k === '2' ? 1 : k === '3' ? 2 : -1;
        if (idx >= 0 && idx < this.world.pendingDraftChoices.length) {
          this.selectRogueDraftCard(this.world.pendingDraftChoices[idx]);
        }
        return;
      }
      if (this.isBattlePaused) {
        if (k === 'p' || k === ' ' || k === 'Enter') {
          this.isBattlePaused = false;
          this.platform.playSfx('click');
        } else if (k === 'r') {
          this.isBattlePaused = false;
          if (this.isBountyRun) this.startBountyBattle();
          else if (this.isGoldRushRun) this.startGoldRushBattle();
          else this.startBattle();
        } else if (k === 'q') {
          this.retreatAndSettleToLobby();
        }
        return;
      }
      if (k === 'p') {
        this.isBattlePaused = true;
        this.platform.playSfx('click');
        return;
      }
      if ((k === ' ' || k === 'j' || k === 'k') && this.world.canTriggerUltimate()) {
        this.castActiveUltimate();
      }
      return;
    }

    // 3. Result Screen Shortcuts (Space/Enter = Next/Retry, Q = Return to Lobby)
    if (this.screenMode === 'result') {
      if (k === ' ' || k === 'Enter') {
        if (this.isBountyRun) {
          this.startBountyBattle();
        } else if (this.isGoldRushRun) {
          this.startGoldRushBattle();
        } else {
          if (this.world.isVictory && this.world.stage.id < MAX_CAMPAIGN_STAGE) {
            this.save.selectedStage = this.world.stage.id + 1;
            this.persistSave();
          }
          this.startBattle();
        }
      } else if (k === 'q') {
        this.isBountyRun = false;
        this.isGoldRushRun = false;
        this.lobbyTab = this.save.armory.pendingCrates > 0 ? 'armory' : 'battle';
        this.screenMode = 'lobby';
        this.platform.playSfx('click');
      }
      return;
    }

    // 4. Lobby Shortcuts (when no blocking modal is open)
    if (this.screenMode !== 'lobby' || this.hasBlockingLobbyModal()) return;

    const tabHotkeys: Record<string, LobbyTabId> = {
      '1': 'battle',
      '2': 'armory',
      '3': 'wardrobe',
      '4': 'upgrades'
    };
    if (tabHotkeys[k]) {
      const targetTab = tabHotkeys[k];
      if (targetTab !== 'armory') this.selectedArmoryIdx = -1;
      if (this.lobbyTab !== targetTab) {
        this.lobbyTab = targetTab;
        this.platform.playSfx('tab_switch');
      }
      return;
    }

    if (k === 'u') {
      this.closeAllLobbyModals();
      this.showUltModal = true;
      this.platform.playSfx('click');
      return;
    }

    if (this.lobbyTab === 'battle') {
      if (k === 'ArrowLeft') {
        if (this.save.selectedStage > 1) {
          this.save.selectedStage--;
          this.persistSave();
          this.platform.playSfx('click');
        }
      } else if (k === 'ArrowRight') {
        if (this.save.selectedStage < this.save.unlockedStage) {
          this.save.selectedStage++;
          this.persistSave();
          this.platform.playSfx('click');
        }
      } else if (k === ' ' || k === 'Enter') {
        this.startBattle();
      } else if (k === 'g') {
        this.openStageSelectModal();
        this.platform.playSfx('click');
      }
      return;
    }

    if (this.lobbyTab === 'wardrobe') {
      if (k === 'q' && this.codexMode !== 'heroes') {
        this.codexMode = 'heroes';
        this.wardrobeScrollY = 0;
        this.wardrobeScrollVel = 0;
        this.platform.playSfx('tab_switch');
      } else if (k === 'e' && this.codexMode !== 'villains') {
        this.codexMode = 'villains';
        this.wardrobeScrollY = 0;
        this.wardrobeScrollVel = 0;
        this.platform.playSfx('tab_switch');
      } else if (k === 'PageUp') {
        this.scrollDrawer(-260);
      } else if (k === 'PageDown') {
        this.scrollDrawer(260);
      }
    }
  }

  public scrollDrawer(dy: number): void {
    if (
      this.screenMode === 'lobby' &&
      this.lobbyTab === 'wardrobe' &&
      !this.adOverlay.active &&
      !this.hasBlockingLobbyModal()
    ) {
      this.wardrobeScrollY = Math.max(0, Math.min(this.getWardrobeMaxScroll(), this.wardrobeScrollY + dy));
    }
  }

  private getExtWorld(): CombatWorld & ExtendedWorldFields {
    return this.world as CombatWorld & ExtendedWorldFields;
  }

  private getLiveDps(): number {
    const ext = this.getExtWorld();
    if (typeof ext.liveDps === 'number' && ext.liveDps > 0) {
      return ext.liveDps;
    }
    if (typeof ext.estimateCurrentDps === 'function') {
      return ext.estimateCurrentDps();
    }
    if (typeof ext.estimateSingleTargetDps === 'function') {
      return ext.estimateSingleTargetDps();
    }
    return 0;
  }

  /**
   * Native Android Back gesture / key handler:
   * Closes modals first -> toggles pause during combat -> returns false ONLY on root Lobby so double-back exit fires safely!
   */
  public handleBackAction(): boolean {
    if (this.adOverlay.active || this.isRequestingAd) return true;
    if (this.showSettingsModal) {
      this.showSettingsModal = false;
      return true;
    }
    if (this.screenMode === 'playing') {
      if (this.world.pendingDraftChoices.length > 0) return true;
      this.isBattlePaused = !this.isBattlePaused;
      return true;
    }
    if (this.screenMode === 'near_miss_revive') {
      this.settleRun(false);
      return true;
    }
    if (this.screenMode === 'result') {
      this.isBountyRun = false;
      this.isGoldRushRun = false;
      this.screenMode = 'lobby';
      return true;
    }
    if (this.screenMode === 'purifying') {
      return true;
    }
    if (this.screenMode === 'lobby') {
      if (this.hasBlockingLobbyModal()) {
        this.closeAllLobbyModals();
        return true;
      }
      if (this.lobbyTab !== 'battle') {
        this.lobbyTab = 'battle';
        return true;
      }
    }
    return false;
  }

  private closeAllLobbyModals(): void {
    this.showPatrolModal = false;
    this.showTrialsModal = false;
    this.showUltModal = false;
    this.showMilestoneModal = false;
    this.ascensionFx.active = false;
    this.showSettingsModal = false;
    this.detailHeroId = null;
    this.detailVillain = null;
    this.showStageSelectModal = false;
  }

  private resolveSprite(primary: string, fallback: string): string {
    return this.batcher.getFrame(primary) ? primary : fallback;
  }

  private drawPixelIcon(
    key: string,
    cx: number,
    cy: number,
    size: number,
    r = 1,
    g = 1,
    b = 1,
    a = 1
  ): void {
    const sp = this.batcher.getFrame(key) ? key : 'vfx_sparkle_4pt';
    this.batcher.drawSprite(sp, cx, cy, size, size, 0.5, 0.5, 0, r, g, b, a);
  }

  private drawIconLabel(
    iconKey: string,
    text: string,
    x: number,
    y: number,
    fontPx: number,
    color: string,
    align: 'left' | 'center' | 'right' = 'center',
    iconSize = Math.max(16, fontPx + 2),
    alpha = 1,
    maxWidth?: number
  ): void {
    const b = this.batcher;
    const gap = 4;
    const entry = b.labelCache.getOrBake(text, fontPx, color, 3);
    const availTextW = maxWidth && maxWidth > 0 ? Math.max(24, maxWidth - iconSize - gap) : undefined;
    const fittedTextW = availTextW ? Math.min(entry.w, availTextW) : entry.w;
    const totalW = iconSize + gap + fittedTextW;
    let startX = x;
    if (align === 'center') {
      startX = x - totalW * 0.5;
    } else if (align === 'right') {
      startX = x - totalW;
    }
    this.drawPixelIcon(iconKey, startX + iconSize * 0.5, y, iconSize, 1, 1, 1, alpha);
    b.drawLabel(text, startX + iconSize + gap, y, fontPx, color, 'left', alpha, 3, availTextW);
  }

  /**
   * 桌面 Web / 离线 HTML 专属像素机械键帽小角标（仅 desktopKeyboardActive 时绘制，手机/APK 零干扰）
   */
  private drawKeyCapBadge(
    keyLabel: string,
    anchorX: number,
    anchorY: number,
    anchor: 'tl' | 'tr' | 'bl' | 'br' | 'tc' = 'tl',
    highlight = false,
    alpha = 1
  ): void {
    if (!this.desktopKeyboardActive || alpha <= 0.02) return;
    const b = this.batcher;
    const textHex = highlight ? '#FDE047' : '#F1F5F9';
    const entry = b.labelCache.getOrBake(keyLabel, 13, textHex, 2);
    const w = Math.max(20, Math.min(72, Math.ceil(entry.w) + 10));
    const h = 19;
    let x = anchorX;
    let y = anchorY;
    if (anchor === 'tr') {
      x = anchorX - w;
    } else if (anchor === 'bl') {
      y = anchorY - h;
    } else if (anchor === 'br') {
      x = anchorX - w;
      y = anchorY - h;
    } else if (anchor === 'tc') {
      x = Math.round(anchorX - w * 0.5);
    }
    x = Math.round(x);
    y = Math.round(y);
    // 16-bit mechanical keycap: dark rim + raised key face + 1px bright bevel + 2px 3D bottom lip
    b.drawRect(x, y, w, h, 0.04, 0.06, 0.11, 0.94 * alpha);
    b.drawRect(x + 1, y + 1, w - 2, h - 4, 0.15, 0.2, 0.3, 0.96 * alpha);
    b.drawRect(
      x + 1,
      y + 1,
      w - 2,
      1,
      highlight ? 0.99 : 0.62,
      highlight ? 0.88 : 0.72,
      highlight ? 0.32 : 0.86,
      0.92 * alpha
    );
    b.drawRect(x + 1, y + h - 3, w - 2, 2, 0.08, 0.11, 0.17, 0.98 * alpha);
    b.drawLabel(keyLabel, x + w * 0.5, y + 8, 13, textHex, 'center', alpha, 2, w - 4);
  }

  private resolveBossSprite(bossId: BossId, frameBit: number): string {
    const b = this.batcher;
    if (b.getFrame(`boss_${bossId}_${frameBit}`)) return `boss_${bossId}_${frameBit}`;
    if (b.getFrame(`boss_${bossId}_0`)) return `boss_${bossId}_0`;
    switch (bossId) {
      case 'mutant_lava':
      case 'mutant_starship':
        return this.resolveSprite(`boss_mutant_golem_${frameBit}`, 'boss_mutant_slime_0');
      case 'mutant_anchor':
      case 'mutant_ape':
        return this.resolveSprite(`boss_mutant_armor_${frameBit}`, 'boss_mutant_slime_0');
      case 'mutant_mummy':
        return this.resolveSprite(`boss_mutant_shroom_${frameBit}`, 'boss_mutant_slime_0');
      default:
        return this.resolveSprite(`boss_mutant_slime_${frameBit}`, 'boss_mutant_slime_0');
    }
  }

  private formatBitmapText(val: number): string {
    if (this.batcher.getFrame('font_K')) {
      return formatCompactNum(val);
    }
    return `${Math.round(val)}`;
  }

  private getLobbyLayout(): LobbyLayoutMetrics {
    const headerY = this.topHudY;
    const headerH = 44;
    const headerBottom = headerY + headerH;
    const navH = 64;
    const navY = this.viewH - this.bottomPad - navH;
    const deckY = headerBottom + 8;
    const deckH = Math.max(300, navY - deckY - 8);

    const cardY = headerBottom + 10;
    const cardH = 64;
    const bannerY = cardY + cardH + 6;
    const bannerH = 52;
    const ctaH = 74;
    const ctaY = navY - 86;
    const dioramaY = bannerY + bannerH + 6;
    const dioramaH = Math.max(220, ctaY - dioramaY - 8);

    return {
      headerY,
      headerH,
      headerBottom,
      navH,
      navY,
      deckY,
      deckH,
      cardY,
      cardH,
      bannerY,
      bannerH,
      ctaY,
      ctaH,
      dioramaY,
      dioramaH
    };
  }

  private getFilteredWardrobeHeroes(): HeroId[] {
    const all = ConfigRegistry.bundle.heroOrder;
    if (this.wardrobeFilter === 'all') return all;
    return all.filter((hid) => {
      const m = ConfigRegistry.bundle.heroes[hid]?.unlockMode ?? 'purify';
      if (this.wardrobeFilter === 'purify') return m === 'default' || m === 'purify' || m === 'milestone';
      return m === this.wardrobeFilter;
    });
  }

  private getFilteredVillainEntries(): { kind: 'mob' | 'boss'; id: string }[] {
    const out: { kind: 'mob' | 'boss'; id: string }[] = [];
    if (this.villainFilter === 'all' || this.villainFilter === 'mobs') {
      for (const mid of Object.keys(ConfigRegistry.bundle.monsters)) {
        out.push({ kind: 'mob', id: mid });
      }
    }
    if (this.villainFilter === 'all' || this.villainFilter === 'bosses') {
      for (const bid of Object.keys(ConfigRegistry.bundle.bosses)) {
        out.push({ kind: 'boss', id: bid });
      }
    }
    return out;
  }

  private getVillainFirstStage(kind: 'mob' | 'boss', id: string): number {
    const stages = ConfigRegistry.bundle.stages;
    if (kind === 'boss') {
      for (const st of stages) {
        if (st.bossId === id) return st.id;
      }
      return 1;
    }
    for (const st of stages) {
      if (st.events.some((ev) => ev.type === 'monsters' && ev.monsterId === id)) {
        return st.id;
      }
    }
    return 1;
  }

  private getWardrobeMaxScroll(): number {
    const lay = this.getLobbyLayout();
    const contentH = Math.max(160, lay.deckH - WARDROBE_DECK_HEADER_H - 8);
    if (this.codexMode === 'villains') {
      const count = this.getFilteredVillainEntries().length;
      return Math.max(0, count * WARDROBE_CARD_STRIDE - contentH + 12);
    }
    const heroCount = this.getFilteredWardrobeHeroes().length + (this.wardrobeFilter === 'ad' ? 1 : 0);
    const totalListH = heroCount * WARDROBE_CARD_STRIDE;
    return Math.max(0, totalListH - contentH + 12);
  }

  private getDioramaHeroPos(index: number, total: number, centerY: number): { x: number; y: number } {
    if (total <= 1) {
      return { x: 225, y: centerY };
    }
    if (total <= 3) {
      const ox = (index - (total - 1) * 0.5) * 76;
      return { x: 225 + ox, y: centerY - Math.abs(index - (total - 1) * 0.5) * 10 };
    }
    if (total <= 7) {
      const backCount = Math.ceil(total / 2);
      const frontCount = total - backCount;
      if (index < backCount) {
        const ox = (index - (backCount - 1) * 0.5) * 66;
        return { x: 225 + ox, y: centerY - 34 };
      }
      const fi = index - backCount;
      const ox = (fi - (frontCount - 1) * 0.5) * 70;
      return { x: 225 + ox, y: centerY + 28 };
    }
    // 8..11 Naiwas: 3-tier open-air amphitheater showcase clear of side quick-supply orbs
    const r0 = 4;
    const r1 = 4;
    const r2 = total - r0 - r1;
    if (index < r0) {
      const ox = (index - (r0 - 1) * 0.5) * 66;
      return { x: 225 + ox, y: centerY - 68 };
    }
    if (index < r0 + r1) {
      const mi = index - r0;
      const ox = (mi - (r1 - 1) * 0.5) * 68;
      return { x: 225 + ox, y: centerY - 10 };
    }
    const fi = index - r0 - r1;
    const ox = (fi - Math.max(0, (r2 - 1) * 0.5)) * 74;
    return { x: 225 + ox, y: centerY + 46 };
  }

  private recordTutorial2DMove(dist: number): void {
    if (!this.save.tutorial.moved2D) {
      this.cumulative2DMove += dist;
      if (this.cumulative2DMove >= 60) {
        this.save.tutorial.moved2D = true;
        this.persistSave();
      }
    }
  }

  private loadSave(): void {
    const raw = this.platform.loadStorage(SAVE_STORAGE_KEY) ?? this.platform.loadStorage('naiwa_pixel_commercial_v1');
    if (!raw) {
      this.save = normalizeSaveSnapshot(null, Date.now());
      return;
    }
    try {
      const parsed = JSON.parse(raw) as unknown;
      const report = migrateSaveWithReport(parsed, Date.now());
      this.save = report.save;
      if (report.refundedCoins > 0 || report.clampedItems.length > 0) {
        this.persistSave();
        this.showToast(
          `旧档兼容：超限等级已适配并退还 ${formatCompactNum(report.refundedCoins)} 金币！`,
          5.5
        );
      }
    } catch {
      this.save = normalizeSaveSnapshot(null, Date.now());
    }
  }

  private persistSave(): void {
    this.platform.saveStorage(SAVE_STORAGE_KEY, JSON.stringify(this.save));
  }

  private showToast(msg: string, duration = 2.0): void {
    this.toast.text = msg;
    this.toast.timer = duration;
  }

  private syncViewport(): void {
    const m = this.platform.getViewportMetrics();
    this.currentDpr = m.dpr;
    this.viewW = PLAYFIELD_W;
    this.viewH = Math.max(
      PLAYFIELD_H,
      Math.min(1060, Math.round(PLAYFIELD_W * (m.screenHeight / Math.max(1, m.screenWidth))))
    );
    this.playOffsetY = Math.round((this.viewH - PLAYFIELD_H) * 0.52);

    const scaleToLogical = this.viewW / Math.max(1, m.screenWidth);
    if (m.capsuleRect) {
      this.topHudY = Math.max(10, Math.round(m.capsuleRect.top * scaleToLogical));
      this.capsuleLeftX = Math.min(this.viewW - 108, Math.round(m.capsuleRect.left * scaleToLogical) - 8);
    } else {
      this.topHudY = Math.max(12, Math.round(m.safeArea.top * scaleToLogical));
      this.capsuleLeftX = this.viewW - 108;
    }

    const safeBottomPx = Math.max(
      0,
      (m.screenHeight - m.safeArea.bottom) * (this.viewW / Math.max(1, m.screenWidth))
    );
    this.bottomPad = Math.max(10, Math.min(34, Math.round(safeBottomPx)));

    const physW = Math.round(m.screenWidth * m.dpr);
    const physH = Math.round(m.screenHeight * m.dpr);
    this.batcher.resizeViewport(this.platform.getPrimaryCanvas(), physW, physH, this.viewW, this.viewH);
  }

  private hitBox(r: BoxRect, lx: number, ly: number): boolean {
    return r.w > 0 && lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h;
  }

  private handlePointer(ev: PointerSample): void {
    const m = this.platform.getViewportMetrics();
    const lx = (ev.screenX / Math.max(1, m.screenWidth)) * this.viewW;
    const ly = (ev.screenY / Math.max(1, m.screenHeight)) * this.viewH;

    if (this.adOverlay.active || this.isRequestingAd) return;

    if (ev.type === 'down') {
      const lay = this.getLobbyLayout();
      const wardrobeListTop = lay.deckY + WARDROBE_DECK_HEADER_H;
      const inWardrobeList =
        !this.hasBlockingLobbyModal() &&
        this.screenMode === 'lobby' &&
        this.lobbyTab === 'wardrobe' &&
        ly >= wardrobeListTop &&
        ly <= lay.deckY + lay.deckH;

      // 1. Check top-to-bottom UI hit regions first (independent pointerId so tapping Ult never breaks Left-Thumb drag!)
      // NOTE: Inside the scrollable wardrobe list, DO NOT return early when a card button is pressed —
      // allow the same pointer to seamlessly turn into a vertical scroll gesture (and cancel the tap if dragged > 10px)!
      for (let i = this.buttons.length - 1; i >= 0; i--) {
        const b = this.buttons[i];
        if (lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h) {
          this.pressedBtnId = b.id;
          this.activeBtnPointerId = ev.pointerId;
          if (inWardrobeList && b.y >= wardrobeListTop - 12) {
            break;
          }
          // Tactile press-down micro-snap on real interactive buttons (skip passive modal backdrop/panel catchers)
          if (!b.id.endsWith('_backdrop') && !b.id.endsWith('_panel')) {
            this.platform.vibrate('tick');
          }
          return;
        }
      }

      this.pointerDown = true;
      this.activeMovePointerId = ev.pointerId;
      this.lastLogicalX = lx;
      this.lastLogicalY = ly;
      this.dragStartX = lx;
      this.dragStartY = ly;
      this.dragMoved = false;
      this.scrollDragDist = 0;
      this.wardrobeScrollVel = 0;
      this.dragPointerX = lx;
      this.dragPointerY = ly;

      // 2. Check Armory 3x4 Merge Workbench tap-to-select & item pickup
      if (!this.hasBlockingLobbyModal() && this.screenMode === 'lobby' && this.lobbyTab === 'armory') {
        for (let idx = 0; idx < ARMORY_GRID_SIZE; idx++) {
          const cellItem = this.save.armory.grid[idx];
          if (cellItem && this.hitBox(this.armoryGridRects[idx], lx, ly)) {
            this.dragArmoryIdx = idx;
            this.selectedArmoryIdx = idx;
            this.dragStartX = lx;
            this.dragStartY = ly;
            this.dragMoved = false;
            const info = getItemSummary(cellItem);
            this.inspectedLine1 = `已选中【${info.title}】`;
            this.inspectedLine2 = info.effectText;
            return;
          }
        }
        // Tapping an empty grid cell clears selection cleanly
        for (let idx = 0; idx < ARMORY_GRID_SIZE; idx++) {
          if (!this.save.armory.grid[idx] && this.hitBox(this.armoryGridRects[idx], lx, ly)) {
            this.selectedArmoryIdx = -1;
            return;
          }
        }
      }

      // 3. In-Battle 2D Touch Anchor: record touch origin cleanly without 35% teleport jump!
      this.lastPointerMoveTs = Date.now();
    } else if (ev.type === 'move' && this.pointerDown && (this.activeMovePointerId === null || ev.pointerId === this.activeMovePointerId)) {
      const nowMoveTs = Date.now();
      const moveDt = Math.max(0.008, Math.min(0.08, (nowMoveTs - (this.lastPointerMoveTs || nowMoveTs)) / 1000));
      this.lastPointerMoveTs = nowMoveTs;
      const dx = lx - this.lastLogicalX;
      const dy = ly - this.lastLogicalY;
      this.scrollDragDist += Math.abs(dx) + Math.abs(dy);
      this.lastLogicalX = lx;
      this.lastLogicalY = ly;
      this.dragPointerX = lx;
      this.dragPointerY = ly;

      if (this.dragArmoryIdx >= 0) {
        if (Math.hypot(lx - this.dragStartX, ly - this.dragStartY) > 10) {
          this.dragMoved = true;
        }
        return;
      }

      if (
        !this.showSettingsModal &&
        !this.isBattlePaused &&
        this.screenMode === 'playing' &&
        this.world.pendingDraftChoices.length === 0
      ) {
        this.world.setTargetPos(this.world.targetX + dx * 1.18, this.world.targetY + dy * 1.18);
        this.recordTutorial2DMove(Math.abs(dx) + Math.abs(dy));
      } else if (
        !this.hasBlockingLobbyModal() &&
        this.screenMode === 'lobby' &&
        this.lobbyTab === 'wardrobe' &&
        this.dragStartY >= this.getLobbyLayout().deckY + WARDROBE_DECK_HEADER_H
      ) {
        const maxScroll = this.getWardrobeMaxScroll();
        this.wardrobeScrollY = Math.max(0, Math.min(maxScroll, this.wardrobeScrollY - dy));
        const instVel = -dy / moveDt;
        this.wardrobeScrollVel = Math.max(-1800, Math.min(1800, this.wardrobeScrollVel * 0.45 + instVel * 0.55));
        if (this.scrollDragDist > 10) {
          this.pressedBtnId = '';
          this.activeBtnPointerId = null;
        }
      }
    } else if (ev.type === 'up' || ev.type === 'cancel') {
      if (this.dragArmoryIdx >= 0 && (this.activeMovePointerId === null || ev.pointerId === this.activeMovePointerId)) {
        if (ev.type === 'up') {
          this.finishArmoryDrop(lx, ly);
        }
        this.dragArmoryIdx = -1;
        this.dragMoved = false;
        this.pointerDown = false;
        this.activeMovePointerId = null;
        return;
      }

      if (this.pressedBtnId && (this.activeBtnPointerId === null || ev.pointerId === this.activeBtnPointerId)) {
        if (ev.type === 'up') {
          for (let i = this.buttons.length - 1; i >= 0; i--) {
            const b = this.buttons[i];
            if (b.id === this.pressedBtnId && lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h) {
              const isPassive = b.id.endsWith('_backdrop') || b.id.endsWith('_panel');
              if (!isPassive) {
                this.platform.playSfx('click');
                const isHeavyBtn = b.id === 'btn_cast_ult';
                const isConfirmBtn =
                  b.id === 'btn_start_battle' ||
                  b.id === 'btn_res_next' ||
                  b.id.startsWith('buy_') ||
                  b.id.startsWith('pick_rogue_') ||
                  b.id === 'btn_armory_craft' ||
                  b.id === 'btn_armory_quick' ||
                  b.id === 'btn_armory_ad3' ||
                  b.id === 'btn_armory_sel_equip' ||
                  b.id === 'btn_armory_sel_disassemble' ||
                  b.id === 'btn_orb_free_supply' ||
                  b.id === 'btn_patrol_claim' ||
                  b.id === 'btn_patrol_double' ||
                  b.id === 'btn_trial_gold_rush' ||
                  b.id === 'btn_trial_bounty' ||
                  b.id === 'btn_detail_upgrade' ||
                  b.id.startsWith('btn_upgrade_ult_') ||
                  b.id === 'btn_revive_now' ||
                  b.id === 'btn_triple';
                this.platform.vibrate(isHeavyBtn ? 'heavy' : isConfirmBtn ? 'confirm' : 'light');
              }
              b.onClick();
              break;
            }
          }
        }
        this.pressedBtnId = '';
        this.activeBtnPointerId = null;
      }

      if (this.activeMovePointerId === null || ev.pointerId === this.activeMovePointerId) {
        this.pointerDown = false;
        this.activeMovePointerId = null;
      }
    }
  }

  private finishArmoryDrop(lx: number, ly: number): void {
    const fromIdx = this.dragArmoryIdx;
    const item = this.save.armory.grid[fromIdx];
    if (!item) return;

    // Pure tap (no drag movement > 10px) -> keep cleanly selected without phantom drag!
    if (!this.dragMoved) {
      const info = getItemSummary(item);
      this.selectedArmoryIdx = fromIdx;
      this.platform.playSfx('click');
      this.inspectedLine1 = `已选中【${info.title}】`;
      this.inspectedLine2 = info.effectText;
      return;
    }

    // 1. Check drop onto Top Equipment Slots (strictly respecting slot unlock stage!)
    const unlockedSlots = getUnlockedArmorySlots(this.save);
    for (const slot of EQUIP_SLOT_ORDER) {
      const rect = this.armoryEquipRects[slot];
      if (this.hitBox(rect, lx, ly)) {
        if (!unlockedSlots.includes(slot)) {
          this.showToast(`该装备槽位尚未解锁！推进关卡即可开启`);
          return;
        }
        const res = dragGridToEquipSlot(this.save.armory, fromIdx, slot, unlockedSlots);
        if (res === 'merged') {
          const eq = this.save.armory.equipped[slot]!;
          const info = getItemSummary(eq);
          this.save.tutorial.mergedFirstGear = true;
          this.platform.playSfx('upgrade');
          this.spawnPuff(rect.x + rect.w * 0.5, rect.y + rect.h * 0.5, 2.2);
          this.inspectedLine1 = `槽位直接升阶【${info.title}】`;
          this.inspectedLine2 = info.effectText;
          this.showToast(`神装升阶：${info.title}！`);
          if (this.selectedArmoryIdx >= 0 && !this.save.armory.grid[this.selectedArmoryIdx]) {
            this.selectedArmoryIdx = -1;
          }
          this.persistSave();
          return;
        } else if (res === 'equipped') {
          const eq = this.save.armory.equipped[slot]!;
          const info = getItemSummary(eq);
          this.platform.playSfx('upgrade');
          this.inspectedLine1 = `已穿戴【${info.title}】`;
          this.inspectedLine2 = info.effectText;
          if (this.selectedArmoryIdx >= 0 && !this.save.armory.grid[this.selectedArmoryIdx]) {
            this.selectedArmoryIdx = -1;
          }
          this.persistSave();
          return;
        }
      }
    }

    // 2. Check drop onto 3x4 Grid Cells!
    for (let toIdx = 0; toIdx < ARMORY_GRID_SIZE; toIdx++) {
      const rect = this.armoryGridRects[toIdx];
      if (this.hitBox(rect, lx, ly)) {
        const res = dragGridToGrid(this.save.armory, fromIdx, toIdx);
        if (res === 'merged') {
          const mergedItem = this.save.armory.grid[toIdx]!;
          const info = getItemSummary(mergedItem);
          this.save.tutorial.mergedFirstGear = true;
          const autoEquipped = tryAutoEquipBetter(this.save.armory, toIdx);
          this.platform.playSfx('armory_merge');
          this.spawnPuff(rect.x + rect.w * 0.5, rect.y + rect.h * 0.5, 2.4);
          this.inspectedLine1 = `合成高阶【${info.title}】`;
          this.inspectedLine2 = autoEquipped ? `${info.effectText}（已自动穿戴！）` : info.effectText;
          this.showToast(`合成神装：${info.title}！`);
          if (this.selectedArmoryIdx >= 0 && !this.save.armory.grid[this.selectedArmoryIdx]) {
            this.selectedArmoryIdx = -1;
          }
          this.persistSave();
        } else if (res === 'moved' || res === 'swapped') {
          this.platform.playSfx('click');
          if (this.selectedArmoryIdx >= 0 && !this.save.armory.grid[this.selectedArmoryIdx]) {
            this.selectedArmoryIdx = -1;
          }
          this.persistSave();
        }
        return;
      }
    }
  }

  private spawnPuff(x: number, y: number, scale = 1.6): void {
    for (const pf of this.puffPool) {
      if (!pf.active) {
        pf.active = true;
        pf.x = x;
        pf.y = y;
        pf.life = 0.24;
        pf.maxLife = 0.24;
        pf.scale = scale;
        return;
      }
    }
  }

  private spawnRing(
    x: number,
    y: number,
    sprite: 'vfx_shield_ring' | 'vfx_fire_ring' | 'vfx_ice_ring',
    maxSize: number,
    duration = 0.28
  ): void {
    for (const rg of this.ringPool) {
      if (!rg.active) {
        rg.active = true;
        rg.x = x;
        rg.y = y;
        rg.sprite = sprite;
        rg.maxSize = maxSize;
        rg.life = duration;
        rg.maxLife = duration;
        return;
      }
    }
  }

  private getActiveUltimateDef() {
    const ultId = this.getExtWorld().activeUltimateId ?? this.save.selectedUltimate ?? 'laugh';
    return ULTIMATE_MEME_DEFS[ultId] ?? ULTIMATE_MEME_DEFS.laugh;
  }

  private selectRogueDraftCard(skillId: RogueSkillId): void {
    const def = ROGUE_SKILL_DEFS[skillId];
    const wasFirstUltGuidePending = !this.save.tutorial.castFirstUlt;
    this.world.pickRogueSkill(skillId);
    this.platform.playSfx('upgrade');

    // Step 3 Onboarding: First time picking a Naiwa Insight card, gift 100% Ultimate charge so player immediately tries Active Ultimate!
    if (wasFirstUltGuidePending && this.world.ultCastCount === 0) {
      this.world.ultCharge = 100;
      this.showToast(`领悟草原兵法【${def.title}】！右下角表情包大招已充满！`);
    } else {
      this.showToast(`草原顿悟：${def.title}！`);
    }
  }

  private castActiveUltimate(): void {
    if (!this.world.triggerUltimate()) return;
    if (!this.save.tutorial.castFirstUlt) {
      this.save.tutorial.castFirstUlt = true;
      this.persistSave();
    }
    const ultDef = this.getActiveUltimateDef();
    this.platform.playMemeUltAudio(ultDef.id);
    this.platform.vibrate('heavy');
    this.screenShake = ultDef.id === 'rare_beam' ? 15 : 12;
    this.showToast(ultDef.shout, 2.4);

    const oy = this.playOffsetY;
    const bursts =
      ultDef.id === 'boxing'
        ? [
            [110, 480],
            [340, 440],
            [160, 350],
            [290, 310],
            [225, 220]
          ]
        : ultDef.id === 'rare_beam'
          ? [
              [225, 520],
              [225, 390],
              [225, 260],
              [170, 320],
              [280, 320]
            ]
          : [
              [130, 260],
              [320, 290],
              [225, 420],
              [150, 520],
              [310, 490]
            ];
    for (let i = 0; i < bursts.length; i++) {
      const [bx, by] = bursts[i];
      this.spawnPuff(bx, by + oy, 2.6);
      const ringSp: 'vfx_shield_ring' | 'vfx_fire_ring' | 'vfx_ice_ring' =
        ultDef.id === 'glance' || ultDef.id === 'stare'
          ? 'vfx_ice_ring'
          : ultDef.id === 'laugh'
            ? 'vfx_shield_ring'
            : ultDef.id === 'boxing'
              ? 'vfx_fire_ring'
              : i % 2 === 0
                ? 'vfx_shield_ring'
                : 'vfx_ice_ring';
      this.spawnRing(bx, by + oy, ringSp, 185, 0.36);
    }
  }

  private beginRunForStage(stageId: number, goldRush: boolean, bounty = false): void {
    this.isGoldRushRun = goldRush;
    this.isBountyRun = bounty || isBountyStageId(stageId);
    this.closeAllLobbyModals();
    const seed = ((Date.now() & 0x7fffffff) ^ (stageId * 7919)) >>> 0;
    this.world.resetRun(stageId, this.save, seed, this.hasAdAirdrop);
    this.hasAdAirdrop = false;
    this.revivedThisRun = false;
    this.tripleClaimed = false;
    this.isBattlePaused = false;
    this.lastDroppedCrates = 0;
    this.lastBountyDamage = 0;
    this.lastBountySummary = null;
    this.coinHudWakeTimer = goldRush ? 999 : 0;
    this.lastObservedRunCoins = this.world.runCoins;
    this.accumulator = 0;
    this.prevSquadX = this.world.squadX;
    this.prevSquadY = this.world.squadY;
    this.squadVelX = 0;
    this.squadVelY = 0;
    this.redGateSlowMoTimer = 0;
    this.redGateSpotlightUsed = false;
    this.bossIntro.active = false;
    this.bossIntro.timer = 0;
    this.bossIntro.slamTriggered = false;
    this.bossDeathFx.active = false;
    this.bossDeathFx.timer = 0;
    this.bossDeathFx.shattered = false;
    for (const sh of this.bossShards) sh.active = false;
    this.screenMode = 'playing';
    this.platform.playSfx('stage_start');
    this.platform.preloadMemeUltAudio?.(this.save.selectedUltimate);

    for (const f of this.floatPool) f.active = false;
    for (const p of this.puffPool) p.active = false;
    for (const r of this.ringPool) r.active = false;
    for (const a of this.arcPool) a.active = false;
    for (const d of this.dropPool) d.active = false;
  }

  private startBattle(): void {
    this.beginRunForStage(this.save.selectedStage, false, false);
  }

  private startGoldRushBattle(): void {
    const ch = Math.max(1, Math.min(MAX_CAMPAIGN_CHAPTER, Math.ceil(this.save.unlockedStage / 10)));
    const goldRushId = 9000 + ch;
    this.beginRunForStage(goldRushId, true, false);
    this.showToast(`进入第 ${ch} 阶黄金萝卜矿洞！尽情横扫财迷仓鼠赢金币与神秘地洞盲盒！`);
  }

  private startBountyBattle(): void {
    const bountyId = getBountyStageId(this.save.unlockedStage);
    this.beginRunForStage(bountyId, false, true);
    this.showToast('进入静音魔神试炼！45秒极限叠门轰杀冲段位！');
  }

  private retreatAndSettleToLobby(): void {
    if (this.world.bossVictoryDelayTimer > 0) return;
    this.isBattlePaused = false;
    this.bossIntro.active = false;
    this.bossIntro.timer = 0;
    this.bossDeathFx.active = false;
    this.bossDeathFx.timer = 0;
    for (const sh of this.bossShards) sh.active = false;
    // In Bounty Mode, settle properly via evalBountyResult so earned damage & rank milestones are never wiped!
    if (this.isBountyRun || this.world.isBountyMode) {
      this.settleRun(false);
      return;
    }
    this.isGoldRushRun = false;
    this.isBountyRun = false;
    const earnedCoins = this.world.runCoins;
    // Anti-exploit: require real engagement (>= 15s AND >= 15 kills) before awarding a retreat consolation crate!
    const earnedCrates = this.world.time >= 15 && this.world.runKills >= 15 ? 1 : 0;
    this.save.coins += earnedCoins;
    this.save.armory.pendingCrates += earnedCrates;
    this.persistSave();
    this.screenMode = 'lobby';
    if (earnedCoins > 0 || earnedCrates > 0) {
      this.showToast(
        `已安全撤退：带回 +${formatCompactNum(earnedCoins)}币${earnedCrates > 0 ? ' +1盲盒' : ''}！`
      );
    } else {
      this.showToast('已安全返回营地');
    }
  }

  private spawnFloatNumber(x: number, y: number, text: string, isCrit: boolean, r = 1, g = 1, b = 1): void {
    const slot = this.floatPool[this.floatCursor];
    this.floatCursor = (this.floatCursor + 1) % this.floatPool.length;
    slot.active = true;
    slot.x = x + ((this.floatCursor % 5) - 2) * 4;
    slot.y = y;
    slot.text = text;
    slot.isCrit = isCrit;
    slot.r = r;
    slot.g = g;
    slot.b = b;
    slot.life = 0.62;
    slot.maxLife = 0.62;
  }

  private consumeWorldEvents(): void {
    const evs = this.world.events;
    const oy = this.playOffsetY;

    for (let i = 0; i < evs.length; i++) {
      const ev = evs.at(i);
      switch (ev.kind) {
        case 'HERO_FIRED':
          this.platform.playSfx('shoot', ev.heroId);
          for (const mz of this.muzzlePool) {
            if (!mz.active) {
              mz.active = true;
              mz.x = ev.x;
              mz.y = ev.y + oy;
              mz.life = 0.045;
              break;
            }
          }
          break;
        case 'ENTITY_DAMAGED':
          this.platform.playSfx(ev.flag ? 'crit_hit' : 'hit');
          if (ev.flag) {
            this.spawnFloatNumber(
              ev.x,
              ev.y + oy - 16,
              `+${this.formatBitmapText(ev.value)}!`,
              true,
              1.0,
              0.88,
              0.25
            );
          } else if (ev.value >= 16 || i % 2 === 0) {
            this.spawnFloatNumber(ev.x, ev.y + oy - 12, this.formatBitmapText(ev.value), false, 1, 1, 1);
          }
          break;
        case 'MONSTER_KILLED':
        case 'COIN_PICKUP':
          this.platform.playSfx('coin');
          this.coinHudWakeTimer = 2.2;
          if (ev.kind === 'MONSTER_KILLED') {
            this.platform.vibrate('light');
            this.spawnPuff(ev.x, ev.y + oy, 1.6);
            if (ev.text) {
              const wasNewMob = recordVillainKill(this.save, 'mob', ev.text);
              if (wasNewMob) {
                const mName = ConfigRegistry.bundle.monsters[ev.text as MonsterId]?.name;
                if (mName) {
                  this.showToast(`图鉴新收录【${mName}】！回图鉴领赏+0.5%攻`);
                }
                this.persistSave();
              }
            }
          }
          for (const dp of this.dropPool) {
            if (!dp.active) {
              dp.active = true;
              dp.sprite = 'vfx_coin';
              dp.x = ev.x - 6;
              dp.y = ev.y + oy;
              dp.life = 0.55;
              break;
            }
          }
          break;
        case 'XP_GAINED':
          for (const dp of this.dropPool) {
            if (!dp.active) {
              dp.active = true;
              dp.sprite = 'vfx_xp_gem';
              dp.x = ev.x + 6;
              dp.y = ev.y + oy;
              dp.life = 0.52;
              break;
            }
          }
          break;
        case 'LEVEL_UP_READY':
          this.platform.playSfx('level_up');
          break;
        case 'GATE_STEP_UP':
          this.platform.playSfx('gate_tick', 'basic', ev.value);
          if (ev.flag && !this.save.tutorial.chargedRedGate) {
            this.save.tutorial.chargedRedGate = true;
            this.redGateSlowMoTimer = 0;
            this.persistSave();
            this.showToast('红门已射成绿门，快撞上去收编！');
          }
          break;
        case 'GATE_UPGRADED': {
          this.platform.playSfx('upgrade');
          this.platform.playSfx('gate_good');
          this.platform.vibrate('confirm');
          this.spawnRing(ev.x, ev.y + oy, 'vfx_shield_ring', 74, 0.32);
          this.spawnPuff(ev.x, ev.y + oy, 1.85);
          if (ev.flag && !this.save.tutorial.chargedRedGate) {
            this.save.tutorial.chargedRedGate = true;
            this.redGateSlowMoTimer = 0;
            this.persistSave();
          }
          if (ev.text) {
            const clean = ev.text.endsWith('!') || ev.text.endsWith('！') ? ev.text : `${ev.text}！`;
            this.showToast(clean);
          }
          break;
        }
        case 'GATE_COLLECTED':
          this.platform.playSfx(ev.flag ? 'gate_good' : 'gate_bad');
          this.platform.vibrate('medium');
          this.showToast(ev.text);
          break;
        case 'BARREL_BROKEN':
          this.platform.playSfx(ev.text.includes('宝箱') ? 'vault_jackpot' : 'barrel_break');
          this.platform.vibrate('confirm');
          this.coinHudWakeTimer = 2.2;
          this.showToast(`击破木桶：${ev.text}`);
          this.spawnPuff(ev.x, ev.y + oy, 2.4);
          break;
        case 'SHIELD_GAINED':
        case 'SHIELD_BLOCKED':
          this.platform.playSfx(ev.kind === 'SHIELD_BLOCKED' ? 'shield_clang' : 'shield');
          if (ev.kind === 'SHIELD_BLOCKED') {
            this.platform.vibrate('medium');
          }
          for (const rg of this.ringPool) {
            if (!rg.active) {
              rg.active = true;
              rg.x = ev.x;
              rg.y = ev.y + oy;
              rg.sprite = 'vfx_shield_ring';
              rg.maxSize = 132;
              rg.life = 0.3;
              rg.maxLife = 0.3;
              break;
            }
          }
          break;
        case 'SQUAD_HURT': {
          this.platform.playSfx('hurt');
          this.platform.vibrate('heavy');
          this.screenShake = Math.max(this.screenShake, 10);
          this.hitStopTimer = Math.max(this.hitStopTimer, 0.03);
          const lossCnt = Math.max(1, Math.round(ev.value || 1));
          this.spawnFloatNumber(ev.x, ev.y + oy - 22, `-${lossCnt}`, false, 1, 0.32, 0.32);
          break;
        }
        case 'AOE_RING':
        case 'FROST_RING':
        case 'EXPLOSION':
          if (ev.kind === 'EXPLOSION') {
            this.platform.playSfx('explosion');
            this.screenShake = Math.max(this.screenShake, 5.5);
            this.spawnPuff(ev.x, ev.y + oy, 2.0);
          }
          for (const rg of this.ringPool) {
            if (!rg.active) {
              rg.active = true;
              rg.x = ev.x;
              rg.y = ev.y + oy;
              rg.sprite = ev.kind === 'FROST_RING' ? 'vfx_ice_ring' : 'vfx_fire_ring';
              rg.maxSize = Math.max(88, ev.value * 2);
              rg.life = 0.24;
              rg.maxLife = 0.24;
              break;
            }
          }
          break;
        case 'CHAIN_ARC':
          this.platform.playSfx('lightning');
          for (const ac of this.arcPool) {
            if (!ac.active) {
              ac.active = true;
              ac.x1 = ev.x;
              ac.y1 = ev.y + oy;
              ac.x2 = ev.x2;
              ac.y2 = ev.y2 + oy;
              ac.life = 0.13;
              break;
            }
          }
          break;
        case 'ULTIMATE_CAST': {
          const ultDef = this.getActiveUltimateDef();
          const ex = ev.x > 0 ? ev.x : ROAD_CENTER;
          const ey = ev.y > 0 ? ev.y + oy : 340 + oy;
          this.screenShake = Math.max(this.screenShake, 8);
          this.platform.vibrate('medium');
          const ringKey: 'vfx_shield_ring' | 'vfx_fire_ring' | 'vfx_ice_ring' =
            ultDef.id === 'glance' || ultDef.id === 'stare'
              ? 'vfx_ice_ring'
              : ultDef.id === 'boxing' || ultDef.id === 'naishi'
                ? 'vfx_fire_ring'
                : 'vfx_shield_ring';
          this.spawnRing(ex, ey, ringKey, 165, 0.32);
          if (ev.text) {
            this.showToast(ev.text, 2.0);
          }
          break;
        }
        case 'ULT_IMPACT': {
          const ix = ev.x;
          const iy = ev.y + oy;
          const tier = Math.max(1, Math.min(3, Math.round(ev.value || 1)));
          const shakeAmt = tier >= 3 ? 15 : tier === 2 ? 9.5 : 5.5;
          this.screenShake = Math.max(this.screenShake, shakeAmt);
          if (ev.flag) {
            this.hitStopTimer = Math.max(this.hitStopTimer, tier >= 3 ? 0.036 : 0.024);
          }
          this.platform.vibrate(tier >= 3 ? 'heavy' : tier === 2 ? 'medium' : 'light');
          const isIce = ev.heroId === 'astro' || ev.heroId === 'wizard';
          const isFire = ev.heroId === 'wukong' || ev.heroId === 'chef' || ev.heroId === 'mecha';
          const rKey: 'vfx_shield_ring' | 'vfx_fire_ring' | 'vfx_ice_ring' = isIce
            ? 'vfx_ice_ring'
            : isFire
              ? 'vfx_fire_ring'
              : 'vfx_shield_ring';
          this.spawnRing(ix, iy, rKey, tier >= 3 ? 132 : tier === 2 ? 92 : 62, tier >= 3 ? 0.34 : 0.24);
          this.spawnPuff(ix, iy, tier >= 3 ? 2.1 : tier === 2 ? 1.5 : 1.05);
          if (tier >= 3) {
            this.platform.playSfx('explosion');
          } else if (tier === 2) {
            this.platform.playSfx('crit_hit');
          }
          break;
        }
        case 'BOSS_WARNING': {
          const bCfg = ConfigRegistry.bundle.bosses[this.world.boss.bossId];
          const isDark = bCfg.bossTier === 'dark_hero';
          const purifyName =
            isDark && bCfg.purifyHeroId ? ConfigRegistry.bundle.heroes[bCfg.purifyHeroId].name : '';
          this.bossIntro.active = true;
          this.bossIntro.duration = isDark ? 3.0 : 2.1;
          this.bossIntro.timer = this.bossIntro.duration;
          this.bossIntro.bossId = this.world.boss.bossId;
          this.bossIntro.bossName = this.world.boss.name;
          this.bossIntro.isDarkHero = isDark;
          this.bossIntro.purifyHeroName = purifyName;
          this.bossIntro.slamTriggered = false;
          // Freeze Boss combat cleanly during showcase so bespoke entrance choreography plays in full!
          this.world.bossIntroFreezeTimer = isDark ? 1.85 : 0.95;
          if (isDark) {
            this.platform.playSfx('boss_entrance_dark');
            this.screenShake = 9;
          } else {
            this.platform.playSfx('boss_entrance_regular');
            this.screenShake = 5;
          }
          this.platform.vibrate('medium');
          break;
        }
        case 'BOSS_ENRAGED':
          this.platform.playSfx('boss_warn');
          this.screenShake = 6;
          this.showToast('魔王进入狂暴阶段！小心弹幕！');
          break;
        case 'BOSS_DEFEATED': {
          const bId = (ev.text || this.world.boss.bossId) as BossId;
          const bCfg = ConfigRegistry.bundle.bosses[bId] ?? ConfigRegistry.bundle.bosses.mutant_slime;
          const wasNewBoss = recordVillainKill(this.save, 'boss', bId);
          if (wasNewBoss) {
            this.persistSave();
          }
          const isDark = ev.flag || bCfg.bossTier === 'dark_hero';
          const span = isDark
            ? Math.max(134, Math.round(bCfg.radius * 2.22))
            : Math.max(114, Math.round(bCfg.radius * 2.15));
          this.bossIntro.active = false;
          this.bossDeathFx.active = true;
          this.bossDeathFx.duration = 1.85;
          this.bossDeathFx.timer = 1.85;
          this.bossDeathFx.x = ev.x;
          this.bossDeathFx.y = ev.y + oy;
          this.bossDeathFx.bossId = bId;
          this.bossDeathFx.bossName = bCfg.name;
          this.bossDeathFx.spriteKey = this.resolveBossSprite(bId, 0);
          this.bossDeathFx.isDarkHero = isDark;
          this.bossDeathFx.targetSpan = span;
          this.bossDeathFx.shattered = false;
          this.bossDeathFx.nextPopTimer = 0.02;
          for (const sh of this.bossShards) sh.active = false;
          this.screenShake = Math.max(this.screenShake, 10);
          this.platform.playSfx('boss_shatter');
          this.platform.vibrate('heavy');
          break;
        }
        case 'RUN_ENDED':
          this.handleRunEnded(ev.flag);
          break;
      }
    }
    evs.clear();

    if (this.world.runCoins > this.lastObservedRunCoins) {
      this.lastObservedRunCoins = this.world.runCoins;
      this.coinHudWakeTimer = 2.2;
    }
  }

  private handleRunEnded(victory: boolean): void {
    this.isBattlePaused = false;
    if (this.isGoldRushRun || this.isBountyRun) {
      this.settleRun(victory);
      return;
    }
    const econ = ConfigRegistry.bundle.economy;
    if (!victory && !this.revivedThisRun) {
      const bossNearMiss =
        this.world.boss.active && this.world.boss.hp / this.world.boss.maxHp <= econ.nearMissBossHpPct;
      const bossRushNearMiss = this.world.stageRuleMode === 'boss_rush' && this.world.bossRushIndex >= 1;
      const lateRoadNearMiss = this.world.time >= this.world.stage.duration * 0.65;
      if (bossNearMiss || bossRushNearMiss || lateRoadNearMiss) {
        this.platform.playSfx('defeat');
        this.nearMissTimer = 5.0;
        this.screenMode = 'near_miss_revive';
        return;
      }
    }
    this.settleRun(victory);
  }

  private settleRun(victory: boolean): void {
    this.isBattlePaused = false;
    const stg = this.world.stage;

    // Dedicated Echo Boss Bounty Settlement (anti-suicide scaled by actual damage & survival time!)
    if (this.isBountyRun || isBountyStageId(stg.id)) {
      const totalDmg = Math.max(0, Math.round(this.world.bountyTotalDamage));
      const summary = evalBountyResult(this.save, totalDmg, this.world.time);
      this.platform.playSfx(victory || summary.rankIdx >= 0 ? 'victory' : 'defeat');
      this.lastBountyDamage = totalDmg;
      this.lastBountySummary = summary;
      if (summary.isNewRecord) {
        this.save.bountyBestDamage = totalDmg;
      }
      for (const tierIdx of summary.newlyUnlockedTiers) {
        if (!this.save.bountyClaimedTiers.includes(tierIdx)) {
          this.save.bountyClaimedTiers.push(tierIdx);
        }
      }
      this.lastSettleCoins = summary.baseCoins + summary.milestoneCoins;
      this.lastDroppedCrates = summary.totalCrates;
      this.save.coins += this.lastSettleCoins;
      this.save.armory.pendingCrates += summary.totalCrates;
      this.persistSave();
      this.screenMode = 'result';
      return;
    }

    // Dedicated Gold Rush Farming Harvest Settlement (defeat scales with progress — no 3s suicide farming!)
    if (this.isGoldRushRun || (stg.id >= 9000 && !isBountyStageId(stg.id))) {
      const progRatio = Math.min(1, this.world.time / Math.max(1, stg.duration));
      this.platform.playSfx(victory || progRatio >= 0.45 ? 'victory' : 'defeat');
      const harvestBonus = victory ? stg.clearBonus : Math.round(stg.clearBonus * 0.45 * progRatio);
      const harvestCrates = victory ? 2 : progRatio >= 0.4 || this.world.runKills >= 15 ? 1 : 0;
      this.lastDroppedCrates = harvestCrates;
      this.save.armory.pendingCrates += harvestCrates;
      this.lastSettleCoins = this.world.runCoins + harvestBonus;
      this.save.coins += this.lastSettleCoins;
      this.persistSave();
      this.screenMode = 'result';
      return;
    }

    const bCfg = ConfigRegistry.bundle.bosses[stg.bossId];
    const isFirstClear = !this.save.clearedStages[stg.id];
    const wasFrontierMilestone = isFirstClear;
    let bonus = 0;
    let cratesEarned = 0;
    let triggerPurifyCutscene = false;

    if (victory) {
      this.platform.playSfx('victory');
      const cycleMeta = getStageCycleMeta(stg.id);
      bonus += Math.round(stg.clearBonus * cycleMeta.rewardMult);
      cratesEarned = isFirstClear ? 2 : 1;
      if (isFirstClear) {
        bonus += Math.round(stg.firstBonus * (cycleMeta.role === 'chapter_wall' ? 1.25 : 1.0));
        this.save.clearedStages[stg.id] = true;
      }
      if (this.save.unlockedStage <= stg.id) {
        this.save.unlockedStage = Math.min(MAX_CAMPAIGN_STAGE, stg.id + 1);
      }

      // 10 Dark Hero Bosses: Holy Purification Free Unlock OR Milestone Star-Up Reward (ONLY when Boss was actually defeated!)
      if (bCfg.bossTier === 'dark_hero' && bCfg.purifyHeroId && this.world.bossKillTime > 0) {
        const hid = bCfg.purifyHeroId;
        const hs = this.save.heroes[hid];
        if (!hs.unlocked) {
          hs.unlocked = true;
          hs.level = Math.max(1, Math.min(HERO_MAX_STAR, hs.level || 1));
          if (sanitizeLineup(this.save).length < MAX_LINEUP_SLOTS) {
            toggleHeroInLineup(this.save, hid);
          }
          this.purifyScene = {
            bossId: stg.bossId,
            heroId: hid,
            timer: 0,
            flashTriggered: false,
            shatterTriggered: false,
            wasNewUnlock: true,
            newLevel: hs.level,
            allHeroesStarUp: false
          };
          for (const sh of this.purifyShards) sh.active = false;
          triggerPurifyCutscene = true;
        } else if (wasFrontierMilestone && (stg.id === 100 || hs.level < HERO_MAX_STAR)) {
          let allStarUp = false;
          let totalApplied = 0;
          let totalCompCoins = 0;
          const ascCap = getUnlockedHeroLevelCap(this.save);
          if (stg.id === 100) {
            allStarUp = true;
            for (const heroId of ALL_HERO_IDS) {
              if (this.save.heroes[heroId]?.unlocked) {
                const res = grantBoundedHeroStarUp(this.save, heroId, 1);
                totalApplied += res.appliedLevels;
                totalCompCoins += res.compensatedCoins;
              }
            }
          } else {
            const res = grantBoundedHeroStarUp(this.save, hid, 1);
            totalApplied = res.appliedLevels;
            totalCompCoins = res.compensatedCoins;
          }
          if (totalApplied > 0) {
            this.purifyScene = {
              bossId: stg.bossId,
              heroId: hid,
              timer: 0,
              flashTriggered: false,
              shatterTriggered: false,
              wasNewUnlock: false,
              newLevel: hs.level,
              allHeroesStarUp: allStarUp
            };
            for (const sh of this.purifyShards) sh.active = false;
            triggerPurifyCutscene = true;
          } else if (totalCompCoins > 0) {
            const hName = ConfigRegistry.bundle.heroes[hid]?.name ?? '土拨鼠';
            this.showToast(`【${hName}】已达当前进阶上限 Lv.${ascCap}，净化升星折算 +${formatCompactNum(totalCompCoins)} 币补偿！`, 4.0);
          }
        }
      }
    } else {
      this.platform.playSfx('defeat');
      if (this.world.runKills >= 5) {
        cratesEarned = 1;
      }
    }

    this.lastDroppedCrates = cratesEarned;
    this.save.armory.pendingCrates += cratesEarned;
    this.lastSettleCoins = this.world.runCoins + bonus;
    this.save.coins += this.lastSettleCoins;
    const autoFlyerUnlocks = victory ? syncCumulativeAdHeroUnlocks(this.save) : [];
    this.persistSave();
    if (triggerPurifyCutscene) {
      this.platform.playSfx('purify_win');
    } else if (autoFlyerUnlocks.length > 0) {
      const names = autoFlyerUnlocks.map((h) => ConfigRegistry.bundle.heroes[h]?.name || h).join('、');
      this.showToast(`累计喊麦达标！【${names}】永久入籍编队！`, 4.5);
    } else if (victory && isFirstClear) {
      const unlocks = getStageMilestoneUnlockNotices(stg.id);
      if (unlocks.length > 0) {
        this.showToast(`解锁新内容：${unlocks.join(' · ')}！`, 4.5);
      }
    }
    this.screenMode = triggerPurifyCutscene ? 'purifying' : 'result';
  }

  private openStageSelectModal(): void {
    this.closeAllLobbyModals();
    this.stageSelectChapter = Math.max(1, Math.min(MAX_CAMPAIGN_CHAPTER, Math.ceil(this.save.selectedStage / 10)));
    this.showStageSelectModal = true;
  }

  private ensurePaintedSceneLoaded(sceneKey: string): void {
    const retries = this.sceneRetryMap.get(sceneKey) ?? 0;
    if (this.batcher.hasSceneTexture(sceneKey) || this.loadingScenes.has(sceneKey) || retries >= 3) {
      return;
    }
    if (!this.platform.loadImage) return;
    this.loadingScenes.add(sceneKey);
    this.platform
      .loadImage(`./assets/scenes/${sceneKey}.jpg`)
      .then((img) => {
        this.loadingScenes.delete(sceneKey);
        this.sceneRetryMap.delete(sceneKey);
        this.batcher.uploadSceneTexture(sceneKey, img);
      })
      .catch(() => {
        this.loadingScenes.delete(sceneKey);
        this.sceneRetryMap.set(sceneKey, retries + 1);
      });
  }

  private syncSceneBgm(): void {
    if (this.paused || this.adOverlay.active) {
      this.platform.setBgm('none');
      return;
    }
    let desired: BgmTrack = 'lobby';
    if (this.screenMode === 'playing') {
      if (this.isBattlePaused) {
        desired = 'none';
      } else if (this.isBountyRun || this.isGoldRushRun) {
        desired = this.isBountyRun ? 'boss' : 'trials';
      } else if (this.world.stageRuleMode === 'boss_rush') {
        desired = 'boss_rush';
      } else if (this.world.boss.active) {
        desired = 'boss';
      } else if (this.world.stageRuleMode === 'obstacle_vault' || this.world.stageRuleMode === 'timed_survival') {
        desired = 'fun_carnival';
      } else if (this.world.stageRuleMode === 'siege_towers' || this.world.stageRuleMode === 'narrow_bridge') {
        desired = 'siege_march';
      } else {
        const ch = Math.ceil(this.world.stage.id / 10);
        desired = ch <= 3 ? 'battle_early' : ch <= 6 ? 'battle_mid' : 'battle_late';
      }
    } else if (this.screenMode === 'lobby') {
      if (this.showTrialsModal) desired = 'trials';
      else if (this.lobbyTab === 'wardrobe') desired = 'codex';
      else if (this.lobbyTab === 'armory' || this.lobbyTab === 'upgrades') desired = 'armory';
      else desired = 'lobby';
    } else if (this.screenMode === 'purifying') {
      desired = 'codex';
    } else {
      desired = 'lobby';
    }
    this.platform.setBgm(desired);
  }

  private tick(ts: number): void {
    if (this.paused) return;
    this.syncSceneBgm();
    if (!this.lastTs) this.lastTs = ts;
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;

    this.animTime += dt;
    this.fpsFrames++;
    this.fpsClock += dt;
    if (this.fpsClock >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsClock);
      this.fpsFrames = 0;
      this.fpsClock = 0;
    }

    if (this.toast.timer > 0) this.toast.timer = Math.max(0, this.toast.timer - dt);
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 28);

    // Smooth native-feel inertial coasting for Wardrobe hero list scrolling
    if (
      !this.pointerDown &&
      Math.abs(this.wardrobeScrollVel) > 6 &&
      this.screenMode === 'lobby' &&
      this.lobbyTab === 'wardrobe' &&
      !this.hasBlockingLobbyModal()
    ) {
      const maxScroll = this.getWardrobeMaxScroll();
      const nextY = this.wardrobeScrollY + this.wardrobeScrollVel * dt;
      if (nextY <= 0) {
        this.wardrobeScrollY = 0;
        this.wardrobeScrollVel = 0;
      } else if (nextY >= maxScroll) {
        this.wardrobeScrollY = maxScroll;
        this.wardrobeScrollVel = 0;
      } else {
        this.wardrobeScrollY = nextY;
        this.wardrobeScrollVel *= Math.exp(-dt * 8.0);
      }
    } else if (!this.pointerDown) {
      this.wardrobeScrollVel = 0;
    }

    if (this.screenMode === 'playing' && !this.adOverlay.active && !this.isRequestingAd && !this.showSettingsModal) {
      // Freeze combat physics & Boss intro/shatter animations cleanly while Pause or Supply Draft is open!
      if (!this.isBattlePaused && this.world.pendingDraftChoices.length === 0) {
        if (this.bossIntro.active) {
          this.bossIntro.timer = Math.max(0, this.bossIntro.timer - dt);
          const elapsed = this.bossIntro.duration - this.bossIntro.timer;
          if (
            !this.bossIntro.slamTriggered &&
            this.world.boss.active &&
            elapsed >= 0.46 &&
            this.world.boss.y >= this.world.boss.targetY - 18
          ) {
            this.bossIntro.slamTriggered = true;
            const bx = this.world.boss.x;
            const by = Math.max(85, this.world.boss.y) + this.playOffsetY;
            this.screenShake = Math.max(this.screenShake, this.bossIntro.isDarkHero ? 15 : 10);
            this.platform.vibrate('heavy');
            this.spawnRing(
              bx,
              by + 16,
              this.bossIntro.isDarkHero ? 'vfx_fire_ring' : 'vfx_shield_ring',
              this.bossIntro.isDarkHero ? 220 : 170,
              0.45
            );
            this.spawnPuff(bx - 36, by + 28, 1.9);
            this.spawnPuff(bx + 36, by + 28, 1.9);
            this.spawnPuff(bx - 16, by + 36, 1.5);
            this.spawnPuff(bx + 16, by + 36, 1.5);
          }
          if (this.bossIntro.timer <= 0) {
            this.bossIntro.active = false;
          }
        }
        if (this.bossDeathFx.active) {
          const df = this.bossDeathFx;
          df.timer = Math.max(0, df.timer - dt);
          const elapsed = df.duration - df.timer;

          if (!df.shattered && elapsed < 0.72) {
            df.nextPopTimer -= dt;
            if (df.nextPopTimer <= 0) {
              df.nextPopTimer = 0.13;
              const ang = elapsed * 23.0;
              const rad = df.targetSpan * (0.18 + ((elapsed * 7) % 0.28));
              const px = df.x + Math.cos(ang) * rad;
              const py = df.y + Math.sin(ang) * rad * 0.85;
              this.spawnPuff(px, py, 2.0);
              this.spawnRing(px, py, df.isDarkHero ? 'vfx_fire_ring' : 'vfx_shield_ring', 92, 0.28);
              this.screenShake = Math.max(this.screenShake, 6.5);
              this.platform.playSfx('barrel_break');
              this.platform.vibrate('confirm');
            }
          }

          if (!df.shattered && elapsed >= 0.72) {
            df.shattered = true;
            this.screenShake = Math.max(this.screenShake, df.isDarkHero ? 18 : 14);
            this.platform.vibrate('heavy');
            this.platform.playSfx(df.isDarkHero ? 'purify_win' : 'victory');
            this.spawnRing(df.x, df.y, 'vfx_fire_ring', df.targetSpan * 2.3, 0.52);
            this.spawnRing(df.x, df.y, 'vfx_shield_ring', df.targetSpan * 1.8, 0.42);
            for (let p = 0; p < 6; p++) {
              const a = (p / 6) * Math.PI * 2;
              this.spawnPuff(df.x + Math.cos(a) * 38, df.y + Math.sin(a) * 32, 2.4);
            }
            let coinsSpawned = 0;
            for (const dp of this.dropPool) {
              if (!dp.active && coinsSpawned < 10) {
                dp.active = true;
                dp.sprite = 'vfx_coin';
                const a = (coinsSpawned / 10) * Math.PI * 2;
                dp.x = df.x + Math.cos(a) * (24 + (coinsSpawned % 3) * 18);
                dp.y = df.y + Math.sin(a) * (18 + (coinsSpawned % 3) * 14);
                dp.life = 0.85;
                coinsSpawned++;
              }
            }
            const fr = this.batcher.getFrame(df.spriteKey);
            const maxSide = fr ? Math.max(1, fr.w, fr.h) : 100;
            const drawW = fr ? (fr.w / maxSide) * df.targetSpan : df.targetSpan;
            const drawH = fr ? (fr.h / maxSide) * df.targetSpan : df.targetSpan;
            const cellW = drawW * 0.25;
            const cellH = drawH * 0.25;
            for (let row = 0; row < 4; row++) {
              for (let col = 0; col < 4; col++) {
                const idx = row * 4 + col;
                const sh = this.bossShards[idx];
                const ox = (col - 1.5) * cellW;
                const oy = (row - 1.5) * cellH;
                const dirLen = Math.max(1, Math.hypot(ox, oy));
                const speed = 155 + ((idx * 47) % 140);
                sh.active = true;
                sh.subX0 = col * 0.25;
                sh.subY0 = row * 0.25;
                sh.subX1 = (col + 1) * 0.25;
                sh.subY1 = (row + 1) * 0.25;
                sh.x = df.x + ox;
                sh.y = df.y + oy;
                sh.vx = (ox / dirLen) * speed + Math.sin(idx * 2.7) * 45;
                sh.vy = (oy / dirLen) * speed - 135 - (idx % 4) * 28;
                sh.w = cellW * 1.08;
                sh.h = cellH * 1.08;
                sh.rot = 0;
                sh.vRot = (col < 2 ? -1 : 1) * (5.5 + (idx % 5) * 2.1);
                sh.life = 1.1;
                sh.maxLife = 1.1;
              }
            }
          }

          if (df.shattered) {
            for (const sh of this.bossShards) {
              if (!sh.active) continue;
              sh.life = Math.max(0, sh.life - dt);
              sh.x += sh.vx * dt;
              sh.y += sh.vy * dt;
              sh.vy += 490 * dt;
              sh.vx *= 1 - Math.min(0.4, dt * 1.2);
              sh.rot += sh.vRot * dt;
              if (sh.life <= 0) sh.active = false;
            }
          }
          if (df.timer <= 0) {
            df.active = false;
            for (const sh of this.bossShards) sh.active = false;
          }
        }
        if (this.coinHudWakeTimer > 0) {
          this.coinHudWakeTimer = Math.max(0, this.coinHudWakeTimer - dt);
        }

        // Step 2 Onboarding: Trigger smooth 0.34x Tactical Slow-Mo when first negative red gate arrives!
        if (!this.save.tutorial.chargedRedGate && !this.redGateSpotlightUsed) {
          for (const gp of this.world.gatePairs) {
            if (
              gp.active &&
              gp.y >= 95 &&
              gp.y <= 260 &&
              ((gp.gates[0].shootable && gp.gates[0].value < 0) || (gp.gates[1].shootable && gp.gates[1].value < 0))
            ) {
              this.redGateSpotlightUsed = true;
              this.redGateSlowMoTimer = 3.6;
              break;
            }
          }
        }
        if (this.redGateSlowMoTimer > 0) {
          this.redGateSlowMoTimer = Math.max(0, this.redGateSlowMoTimer - dt);
        }
        if (this.hitStopTimer > 0) {
          this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
        }

        const timeScale = this.hitStopTimer > 0 ? 0.08 : this.redGateSlowMoTimer > 0 ? 0.34 : 1.0;
        const simDt = dt * timeScale;

        this.roadScroll += 136 * simDt;
        this.accumulator += simDt;
        let steps = 0;
        while (this.accumulator >= FIXED_DT && steps < 4) {
          this.world.step(FIXED_DT);
          this.consumeWorldEvents();
          this.accumulator -= FIXED_DT;
          steps++;
        }
        // P0-3 Safety Net: never allow a full event buffer to silently drop RUN_ENDED!
        if (this.world.isFinished && this.screenMode === 'playing') {
          this.handleRunEnded(this.world.isVictory);
        }

        // Update dynamic squad velocity & lively waddle cycle!
        const vx = (this.world.squadX - this.prevSquadX) / Math.max(0.001, dt);
        const vy = (this.world.squadY - this.prevSquadY) / Math.max(0.001, dt);
        this.prevSquadX = this.world.squadX;
        this.prevSquadY = this.world.squadY;
        this.squadVelX += (vx - this.squadVelX) * Math.min(1, dt * 14);
        this.squadVelY += (vy - this.squadVelY) * Math.min(1, dt * 14);

        const moveSpd = Math.hypot(this.squadVelX, this.squadVelY);
        const phaseRate = moveSpd > 22 ? 12.5 + Math.min(6, moveSpd * 0.015) : 5.2;
        this.squadWalkPhase += dt * phaseRate;

        if (moveSpd > 95) {
          this.footDustTimer -= dt;
          if (this.footDustTimer <= 0) {
            this.footDustTimer = 0.11;
            this.spawnPuff(
              this.world.squadX + Math.sin(this.animTime * 37) * 14,
              this.world.squadY + this.playOffsetY + 18,
              0.85
            );
          }
        }
        this.updateVisualFx(dt);
      }
    } else if (this.screenMode === 'lobby') {
      this.roadScroll += 48 * dt;
      if (this.ascensionFx.active) {
        this.ascensionFx.timer += dt;
        if (!this.ascensionFx.burstFired && this.ascensionFx.timer >= 0.85) {
          this.ascensionFx.burstFired = true;
          this.platform.playSfx('purify_win');
          this.platform.vibrate('heavy');
          this.screenShake = 9;
          for (let k = 0; k < 6; k++) {
            this.spawnPuff(225 + (k - 2.5) * 24, this.viewH * 0.4 + ((k % 2) - 0.5) * 28, 2.2);
          }
        }
      }
      this.updateLobbyDiorama(dt);
      this.updateVisualFx(dt);
    } else if (this.screenMode === 'near_miss_revive' && !this.adOverlay.active && !this.isRequestingAd) {
      this.nearMissTimer -= dt;
      if (this.nearMissTimer <= 0) {
        this.settleRun(false);
      }
    } else if (this.screenMode === 'purifying' && !this.adOverlay.active) {
      this.purifyScene.timer += dt;
      this.squadWalkPhase += dt * 7.5;
      const cx = 225;
      const cy = Math.round(this.viewH * 0.39);
      // Act 2 Climax (t = 2.50s): Shatter Dark Boss shell into 12 real spinning sprite shards!
      if (!this.purifyScene.shatterTriggered && this.purifyScene.timer >= 2.5) {
        this.purifyScene.shatterTriggered = true;
        this.platform.playSfx('barrel_break');
        this.platform.vibrate('heavy');
        this.screenShake = 12;
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 4; c++) {
            const sh = this.purifyShards[r * 4 + c];
            const ang = Math.atan2(r - 1, c - 1.5) + (c % 2 === 0 ? 0.2 : -0.2);
            const spd = 175 + ((r * 5 + c * 7) % 120);
            sh.active = true;
            sh.subX0 = c / 4;
            sh.subX1 = (c + 1) / 4;
            sh.subY0 = r / 3;
            sh.subY1 = (r + 1) / 3;
            sh.x = cx + (c - 1.5) * 26;
            sh.y = cy + (r - 1) * 26;
            sh.vx = Math.cos(ang) * spd;
            sh.vy = Math.sin(ang) * spd - 120;
            sh.w = 34;
            sh.h = 38;
            sh.rot = 0;
            sh.vRot = (c % 2 === 0 ? 1 : -1) * (6 + r * 2.5);
            sh.maxLife = 1.25;
            sh.life = 1.25;
          }
        }
        for (let k = 0; k < 7; k++) {
          this.spawnPuff(cx + (k - 3) * 24, cy + ((k % 2) - 0.5) * 26, 2.5);
        }
      }
      if (!this.purifyScene.flashTriggered && this.purifyScene.timer >= 2.65) {
        this.purifyScene.flashTriggered = true;
        this.platform.playSfx('upgrade');
      }
      for (const sh of this.purifyShards) {
        if (!sh.active) continue;
        sh.life -= dt;
        if (sh.life <= 0) {
          sh.active = false;
          continue;
        }
        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        sh.vy += 420 * dt;
        sh.rot += sh.vRot * dt;
      }
      this.updateVisualFx(dt);
    }

    this.renderFrame();
  }

  private getDioramaHeroList(): HeroId[] {
    const lineup = sanitizeLineup(this.save);
    return lineup.length > 0 ? lineup.slice(0, MAX_LINEUP_SLOTS) : ['basic'];
  }

  private updateLobbyDiorama(dt: number): void {
    if (this.lobbyFlipTimer > 0) {
      this.lobbyFlipTimer = Math.max(0, this.lobbyFlipTimer - dt);
    }
    for (let i = 0; i < this.lobbyHeroRecoil.length; i++) {
      if (this.lobbyHeroRecoil[i] > 0) {
        this.lobbyHeroRecoil[i] = Math.max(0, this.lobbyHeroRecoil[i] - dt * 4.8);
      }
    }
    this.squadWalkPhase += dt * 7.2;

    if (this.lobbyTab !== 'battle') return;

    const lay = this.getLobbyLayout();
    const dummyY = lay.dioramaY + 38;
    const centerGroundY = lay.dioramaY + Math.round(lay.dioramaH * 0.62);

    const dm = this.lobbyDummy;
    if (dm.hitFlash > 0) dm.hitFlash = Math.max(0, dm.hitFlash - dt);
    if (dm.respawnTimer > 0) {
      dm.respawnTimer -= dt;
      if (dm.respawnTimer <= 0) {
        dm.hp = dm.maxHp;
      }
    } else {
      // Constant-speed brisk arcade ping-pong patrol (zero sine-wave corner stall!)
      dm.x += dm.vx * dt;
      if (dm.x <= 148) {
        dm.x = 148;
        dm.vx = 118;
      } else if (dm.x >= 302) {
        dm.x = 302;
        dm.vx = -118;
      }
    }

    // Brisk responsive squad strafing actively chasing & lining up shots under the patrolling dummy!
    const targetOffX = Math.max(-56, Math.min(56, (dm.x - 225) * 0.78));
    const desiredVx = Math.max(-108, Math.min(108, (targetOffX - this.lobbySquadOffX) * 5.2));
    const maxDeltaV = 760 * dt;
    const dv = Math.max(-maxDeltaV, Math.min(maxDeltaV, desiredVx - this.lobbySquadVelX));
    this.lobbySquadVelX += dv;
    this.lobbySquadOffX = Math.max(-56, Math.min(56, this.lobbySquadOffX + this.lobbySquadVelX * dt));

    const heroList = this.getDioramaHeroList();

    this.lobbyFireTimer -= dt;
    if (this.lobbyFireTimer <= 0 && dm.respawnTimer <= 0) {
      this.lobbyFireTimer = 0.22;
      const shooterIdx = Math.floor(this.animTime * 7) % heroList.length;
      const hid = heroList[shooterIdx] ?? 'basic';
      const pos = this.getDioramaHeroPos(shooterIdx, heroList.length, centerGroundY);
      if (shooterIdx < this.lobbyHeroRecoil.length) {
        this.lobbyHeroRecoil[shooterIdx] = 0.85;
      }

      for (const lb of this.lobbyBullets) {
        if (!lb.active) {
          lb.active = true;
          lb.x = pos.x + this.lobbySquadOffX;
          lb.y = pos.y - 24;
          lb.vy = -340;
          lb.kind = hid;
          break;
        }
      }
    }

    for (const lb of this.lobbyBullets) {
      if (!lb.active) continue;
      lb.y += lb.vy * dt;
      if (dm.respawnTimer <= 0 && Math.abs(lb.y - dummyY) < 22 && Math.abs(lb.x - dm.x) < 30) {
        lb.active = false;
        dm.hp -= 28;
        dm.hitFlash = 0.1;
        if (dm.hp <= 0) {
          dm.respawnTimer = 0.65;
          this.spawnPuff(dm.x, dummyY, 1.8);
        }
        continue;
      }
      if (lb.y < lay.dioramaY + 8) {
        lb.active = false;
      }
    }
  }

  private updateVisualFx(dt: number): void {
    const oy = this.playOffsetY;
    for (const f of this.floatPool) {
      if (!f.active) continue;
      f.y -= 34 * dt;
      f.life -= dt;
      if (f.life <= 0) f.active = false;
    }
    for (const p of this.puffPool) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) p.active = false;
    }
    for (const r of this.ringPool) {
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) r.active = false;
    }
    for (const a of this.arcPool) {
      if (!a.active) continue;
      a.life -= dt;
      if (a.life <= 0) a.active = false;
    }
    for (const m of this.muzzlePool) {
      if (!m.active) continue;
      m.life -= dt;
      if (m.life <= 0) m.active = false;
    }
    for (const d of this.dropPool) {
      if (!d.active) continue;
      d.life -= dt;
      d.x += (this.world.squadX - d.x) * Math.min(1, dt * 10);
      d.y += (this.world.squadY + oy - d.y) * Math.min(1, dt * 10);
      if (d.life <= 0) d.active = false;
    }
  }

  private registerButton(id: string, x: number, y: number, w: number, h: number, onClick: () => void): boolean {
    this.buttons.push({ id, x, y, w, h, onClick });
    return this.pressedBtnId === id;
  }

  private registerClippedButton(
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    clipTop: number,
    clipBottom: number,
    onClick: () => void
  ): boolean {
    const cy0 = Math.max(y, clipTop);
    const cy1 = Math.min(y + h, clipBottom);
    if (cy1 - cy0 < 16) return false;
    this.buttons.push({ id, x, y: cy0, w, h: cy1 - cy0, onClick });
    return this.pressedBtnId === id;
  }

  /**
   * 灵动土拨鼠角色动作渲染器（全 20 款英雄「一鼠一策」专属动作 + 刚体父子级联进阶配饰）：
   * 悬浮 / 轻跃 / 重踏 / 电音踩点 四大步态体系 + 平滑速度混合 + 零漂移刚体矩阵绑定配饰
   */
  private drawAnimatedNaiwa(
    hid: HeroId,
    cx: number,
    groundY: number,
    baseScale: number,
    phaseOffset: number,
    recoil: number,
    velX: number,
    velY: number,
    flipProgress = 0,
    overrideTier?: HeroAscensionTier
  ): number {
    const b = this.batcher;
    const ascTier: HeroAscensionTier =
      overrideTier !== undefined ? overrideTier : getHeroAscensionTier(this.save.heroes[hid]?.level || 1);
    const tierScale = ascTier === 3 ? 1.14 : ascTier === 2 ? 1.1 : ascTier === 1 ? 1.05 : 1.0;
    const effScale = baseScale * tierScale;
    const look = HERO_ASCENSION_LOOK[hid];
    const prof = HERO_ANIM_PROFILE[hid];
    const [lr, lg, lb] = look.rgb;

    const speed = Math.hypot(velX, velY);
    const moveBlend = Math.min(1, Math.max(0, (speed - 10) / 95));
    const t = this.animTime;
    const ph = this.squadWalkPhase + phaseOffset;

    // Frame Selection: attack thrust (_4) when firing; floating heroes use smooth 2-frame breath; grounded heroes step cleanly when moving
    const useAttackPose = recoil > 0.22 && Boolean(b.getFrame(`hero_${hid}_4`));
    let frameIdx = 1;
    if (useAttackPose) {
      frameIdx = 4;
    } else if (prof.gait === 'float') {
      frameIdx = Math.floor(t * prof.frameRateIdle + phaseOffset) % 2 === 0 ? 1 : 3;
    } else if (moveBlend > 0.25) {
      frameIdx = Math.floor(Math.abs(ph)) % 4;
    } else {
      frameIdx = Math.floor(t * prof.frameRateIdle * 0.65 + phaseOffset) % 2 === 0 ? 1 : 3;
    }

    const spKey = b.getFrame(`hero_${hid}_${frameIdx}`)
      ? `hero_${hid}_${frameIdx}`
      : b.getFrame(`hero_${hid}_0`)
        ? `hero_${hid}_0`
        : 'hero_basic_0';
    const fr = b.getFrame(spKey);
    if (!fr) return groundY - 34 * effScale;

    const stepSin = Math.sin(ph * Math.PI * 0.5);
    const hopWave = Math.abs(stepSin);

    let hopPx = 0;
    let breathWave = 0;
    if (prof.gait === 'float') {
      const floatWave = Math.sin(t * prof.idleRate + phaseOffset);
      const amp = prof.idleAmp * (1 - moveBlend) + prof.walkAmp * moveBlend;
      hopPx = prof.baseLift + floatWave * amp;
      breathWave = floatWave;
    } else if (prof.gait === 'groove') {
      const beat = Math.pow(Math.max(0, Math.sin(t * prof.idleRate + phaseOffset)), 1.6);
      const amp = prof.idleAmp * (1 - moveBlend) + prof.walkAmp * moveBlend;
      hopPx = beat * amp;
      breathWave = beat * 2 - 1;
    } else if (prof.gait === 'stomp') {
      const idleWave = Math.abs(Math.sin(t * prof.idleRate + phaseOffset));
      const walkStomp = Math.pow(hopWave, 0.72);
      hopPx = idleWave * prof.idleAmp * (1 - moveBlend) + walkStomp * prof.walkAmp * moveBlend;
      breathWave = (walkStomp * moveBlend + idleWave * (1 - moveBlend)) * 2 - 1;
    } else {
      const idleWave = Math.abs(Math.sin(t * prof.idleRate + phaseOffset));
      hopPx = idleWave * prof.idleAmp * (1 - moveBlend) + hopWave * prof.walkAmp * moveBlend;
      breathWave = (hopWave * moveBlend + idleWave * (1 - moveBlend)) * 2 - 1;
    }

    const bank = Math.max(-prof.bankMax, Math.min(prof.bankMax, velX * prof.bankMult));
    const idleSway = Math.sin(t * (prof.idleRate * 0.8) + phaseOffset) * prof.idleTilt;
    const walkSway = stepSin * prof.walkTilt;
    let rot = idleSway * (1 - moveBlend) + walkSway * moveBlend + bank - recoil * prof.recoilTilt;

    const jelly = breathWave * prof.squashAmp;
    let sx = (1 - jelly * 0.65) * (1 + recoil * prof.recoilSquash);
    let sy = (1 + jelly * 0.85) * (1 - recoil * prof.recoilSquash * 0.85);

    if (flipProgress > 0) {
      const arc = Math.sin(flipProgress * Math.PI);
      hopPx += arc * 26;
      rot += (1 - flipProgress) * Math.PI * 2;
      sx *= 1 + arc * 0.1;
      sy *= 1 + arc * 0.1;
    }

    const shadowScale = Math.max(0.66, 1 - Math.max(0, hopPx) * 0.015);
    b.drawSprite('shadow_oval', cx, groundY + 15 * effScale, 30 * effScale * shadowScale, 10 * effScale * shadowScale);

    const drawX = cx;
    const drawY = groundY - hopPx + recoil * prof.recoilDrop;
    const finalScaleX = effScale * sx;
    const finalScaleY = effScale * sy;

    // Rigid 2D Local-to-World Parent Transform around hero pivot (drawX, drawY) so ALL accessories stay 100% welded!
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    const toWorldX = (lx: number, ly: number) => drawX + lx * finalScaleX * cosR - ly * finalScaleY * sinR;
    const toWorldY = (lx: number, ly: number) => drawY + lx * finalScaleX * sinR + ly * finalScaleY * cosR;

    // v5.2.1 RIGIDLY-PARENTED BEHIND-BODY BESPOKE ASCENSION LAYER
    // 1) Tier 1+ Ground Aura Sigil (planted cleanly on ground plane)
    if (ascTier >= 1 && b.getFrame('asc_aura_sigil')) {
      const sigPulse = 1 + Math.sin(t * 3.6 + phaseOffset) * 0.04;
      const sigW = (ascTier === 3 ? 58 : ascTier === 2 ? 52 : 46) * effScale * sigPulse;
      const sigH = sigW * 0.42;
      b.setAdditive(true);
      b.drawSprite('asc_aura_sigil', drawX, groundY + 13 * effScale, sigW, sigH, 0.5, 0.5, 0, lr, lg, lb, ascTier === 3 ? 0.82 : 0.62);
      b.setAdditive(false);
    }
    // 2) Tier 3 Divine God-Wheel (centered rigidly behind torso, slow stately rotation)
    if (ascTier === 3 && b.getFrame('asc_god_wheel')) {
      const whSz = 60 * effScale * (1 + Math.sin(t * 3.2 + phaseOffset) * 0.03);
      const wx = toWorldX(0, -11);
      const wy = toWorldY(0, -11);
      b.setAdditive(true);
      b.drawSprite('asc_god_wheel', wx, wy, whSz, whSz, 0.5, 0.5, rot + t * 0.72 + phaseOffset, lr, lg, lb, 0.7);
      b.setAdditive(false);
    }
    // 3) Tier 2+ Unique Hero Back-Piece (100% locked to hero transform: bRot === rot, zero upside-down spin / detached bob!)
    if (ascTier >= 2) {
      const backKey = `asc_back_${hid}`;
      const bFr = b.getFrame(backKey);
      if (bFr) {
        const tierBackBoost = ascTier === 3 ? 1.12 : 1.03;
        let bScX = finalScaleX * tierBackBoost;
        let bScY = finalScaleY * tierBackBoost;
        if (look.backAnim === 'wing' && prof.wingAmp > 0) {
          const flap = Math.sin(t * prof.wingRate + phaseOffset);
          bScX *= 1 + flap * prof.wingAmp;
          bScY *= 1 - flap * prof.wingAmp * 0.42;
        } else if (look.backAnim === 'pulse') {
          const hum = Math.sin(t * prof.wingRate + phaseOffset) * 0.025;
          bScX *= 1 + hum;
          bScY *= 1 + hum;
        } else {
          const steadyBreath = Math.sin(t * prof.idleRate + phaseOffset) * 0.015;
          bScX *= 1 + steadyBreath;
          bScY *= 1 + steadyBreath;
        }
        const bx = toWorldX(0, look.backLocalY);
        const by = toWorldY(0, look.backLocalY);
        b.drawSprite(backKey, bx, by, bFr.w * bScX, bFr.h * bScY, 0.5, 0.5, rot);
      }
    }

    // Core Hero Body Sprite (foot-aligned so hats/halos/plumes rise cleanly above while every marmot shares the exact same ground & eye line!)
    const footAlignOffsetY = (54 - fr.h) * 0.42 * finalScaleY;
    b.drawSprite(spKey, drawX, drawY + footAlignOffsetY, fr.w * finalScaleX, fr.h * finalScaleY, 0.5, 0.58, rot);

    // 4) Tier 1+ Bespoke Headgear (pixel-calibrated local anchor + rigidly welded to body rotation — zero sliding off forehead!)
    if (ascTier >= 1 && look.headgear === 'pheasant' && b.getFrame('asc_head_pheasant')) {
      const pf = b.getFrame('asc_head_pheasant')!;
      const [hx, hy] = look.headOffset ?? [4.5, -31.5];
      const wx = toWorldX(hx, hy);
      const wy = toWorldY(hx, hy);
      const plumeBreathe = 1 + Math.sin(t * 4.2 + phaseOffset) * 0.03;
      b.drawSprite(
        'asc_head_pheasant',
        wx,
        wy,
        pf.w * finalScaleX * 0.9 * plumeBreathe,
        pf.h * finalScaleY * 0.9,
        0.5,
        0.84,
        rot
      );
    } else if (ascTier >= 1 && look.headgear === 'bandana' && b.getFrame('asc_head_bandana')) {
      const bf = b.getFrame('asc_head_bandana')!;
      const [hx, hy] = look.headOffset ?? [2.0, -26.5];
      const wx = toWorldX(hx, hy);
      const wy = toWorldY(hx, hy);
      b.drawSprite(
        'asc_head_bandana',
        wx,
        wy,
        bf.w * finalScaleX * 0.88,
        bf.h * finalScaleY * 0.88,
        0.45,
        0.5,
        rot
      );
    }

    this.enqueueHeroPropGlows(hid, drawX, drawY, finalScaleX, finalScaleY, rot, phaseOffset, recoil, ascTier);
    const headgearExtra = ascTier >= 1 && look.headgear === 'pheasant' ? 9 : 0;
    return drawY - (fr.h * 0.58 + headgearExtra) * finalScaleY;
  }

  private pushPropGlow(
    sprite: string,
    x: number,
    y: number,
    w: number,
    h: number,
    rot: number,
    r: number,
    g: number,
    b: number,
    a: number
  ): void {
    if (this.propGlowCount >= this.propGlowPool.length || a <= 0.02) return;
    const slot = this.propGlowPool[this.propGlowCount++];
    slot.isLine = false;
    slot.sprite = sprite;
    slot.x = x;
    slot.y = y;
    slot.w = w;
    slot.h = h;
    slot.rot = rot;
    slot.r = r;
    slot.g = g;
    slot.b = b;
    slot.a = a;
  }

  private pushPropLaser(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    thickness: number,
    r: number,
    g: number,
    b: number,
    a: number
  ): void {
    if (this.propGlowCount >= this.propGlowPool.length || a <= 0.02) return;
    const slot = this.propGlowPool[this.propGlowCount++];
    slot.isLine = true;
    slot.x = x1;
    slot.y = y1;
    slot.w = x2;
    slot.h = y2;
    slot.rot = thickness;
    slot.r = r;
    slot.g = g;
    slot.b = b;
    slot.a = a;
  }

  private flushPropGlows(alreadyAdditive = false): void {
    if (this.propGlowCount === 0) return;
    const b = this.batcher;
    if (!alreadyAdditive) b.setAdditive(true);
    for (let i = 0; i < this.propGlowCount; i++) {
      const g = this.propGlowPool[i];
      if (g.isLine) {
        b.drawLine(g.x, g.y, g.w, g.h, g.rot, g.r, g.g, g.b, g.a);
      } else {
        b.drawSprite(g.sprite, g.x, g.y, g.w, g.h, 0.5, 0.5, g.rot, g.r, g.g, g.b, g.a);
      }
    }
    this.propGlowCount = 0;
    if (!alreadyAdditive) b.setAdditive(false);
  }

  /**
   * 为全部 20 款 F1 沙雕土拨鼠英雄重新像素级测绘校准的 Additive 发光道具特效！
   * 全部坐标均根据 20 只 F1 土拨鼠 10px 局部坐标网格实测（右手持枪/杖/叉/镰刀/锤，左手厨神炒锅/财神元宝，星神双掌星核等！）
   */
  private enqueueHeroPropGlows(
    hid: HeroId,
    cx: number,
    cy: number,
    scX: number,
    scY: number,
    rot: number,
    seedOff: number,
    recoil: number,
    ascTier: HeroAscensionTier = 0
  ): void {
    const t = this.animTime;
    const sc = (scX + scY) * 0.5;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);

    const toWorldX = (lx: number, ly: number) => cx + lx * scX * cosR - ly * scY * sinR;
    const toWorldY = (lx: number, ly: number) => cy + lx * scX * sinR + ly * scY * cosR;

    // Basic hero: crisp firing muzzle burst at right-facing SMG (+16, -2) when shooting, plus headband aura after Lv.11+!
    if (hid === 'basic') {
      if (recoil > 0.08) {
        const mx = toWorldX(16, -2);
        const my = toWorldY(16, -2);
        this.pushPropGlow('vfx_muzzle', mx, my, (14 + recoil * 12) * sc, (14 + recoil * 12) * sc, rot + t * 18, 1.0, 0.92, 0.45, Math.min(0.95, recoil * 1.6));
      }
      if (ascTier === 0) return;
      const [lr, lg, lb] = HERO_ASCENSION_LOOK[hid].rgb;
      if (ascTier >= 2) {
        const orbCnt = ascTier === 3 ? 3 : 2;
        const centerX = toWorldX(0, -10);
        const centerY = toWorldY(0, -10);
        for (let oi = 0; oi < orbCnt; oi++) {
          const a = t * (ascTier === 3 ? 2.6 : 2.1) + seedOff + (oi / orbCnt) * Math.PI * 2;
          const ox = centerX + Math.cos(a) * 28 * sc;
          const oy = centerY + Math.sin(a) * 11 * sc;
          this.pushPropGlow('vfx_sparkle_4pt', ox, oy, (ascTier === 3 ? 14 : 11) * sc, (ascTier === 3 ? 14 : 11) * sc, a * 1.4, lr, lg, lb, 0.88);
        }
      }
      // Ascended basic marmot: golden headband emblem glint centered cleanly on forehead (0, -24)
      const gx = toWorldX(0, -24);
      const gy = toWorldY(0, -24);
      this.pushPropGlow('vfx_sparkle_4pt', gx, gy, 12 * sc, 12 * sc, rot + t * 2.2, 1.0, 0.9, 0.35, 0.86);
      return;
    }

    // Hero-Specific Orbiting Ascension Star Motes (centered rigidly on hero torso via toWorldX/Y!)
    if (ascTier >= 2) {
      const [lr, lg, lb] = HERO_ASCENSION_LOOK[hid].rgb;
      const orbCnt = ascTier === 3 ? 3 : 2;
      const centerX = toWorldX(0, -10);
      const centerY = toWorldY(0, -10);
      for (let oi = 0; oi < orbCnt; oi++) {
        const a = t * (ascTier === 3 ? 2.6 : 2.1) + seedOff + (oi / orbCnt) * Math.PI * 2;
        const ox = centerX + Math.cos(a) * 28 * sc;
        const oy = centerY + Math.sin(a) * 11 * sc;
        this.pushPropGlow('vfx_sparkle_4pt', ox, oy, (ascTier === 3 ? 14 : 11) * sc, (ascTier === 3 ? 14 : 11) * sc, a * 1.4, lr, lg, lb, 0.88);
      }
    }

    const pulse = 0.76 + 0.24 * Math.sin(t * 7.5 + seedOff * 2.1);

    if (hid === 'angel') {
      // F1 Angel Marmot: centered golden halo (0, -35) + right star wand (+19, -7) + feathered wings (-19/-11, +19/-11)
      const hx = toWorldX(0, -35);
      const hy = toWorldY(0, -35);
      this.pushPropGlow('vfx_glow_orb', hx, hy, 34 * sc * pulse, 18 * sc * pulse, rot, 1.0, 0.88, 0.32, 0.58);
      this.pushPropGlow('vfx_halo_glow', hx, hy, 26 * sc, 10 * sc, rot, 1.0, 0.96, 0.72, 0.92 * pulse);

      const wandX = toWorldX(19, -7);
      const wandY = toWorldY(19, -7);
      this.pushPropGlow('vfx_glow_orb', wandX, wandY, (22 + recoil * 8) * sc * pulse, (22 + recoil * 8) * sc * pulse, 0, 1.0, 0.94, 0.48, 0.78);
      this.pushPropGlow('vfx_sparkle_4pt', wandX, wandY, 14 * sc, 14 * sc, t * 4.2, 1.0, 1.0, 0.85, 0.94);

      const lx = toWorldX(-19, -11);
      const ly = toWorldY(-19, -11);
      const rx = toWorldX(19, -14);
      const ry = toWorldY(19, -14);
      const spT1 = (t * 1.4 + seedOff) % 1;
      const spT2 = (t * 1.4 + seedOff + 0.5) % 1;
      this.pushPropGlow('vfx_sparkle_4pt', lx - 2 * sc, ly - spT1 * 14 * sc, 11 * sc, 11 * sc, t * 2, 1.0, 0.95, 0.55, Math.sin(spT1 * Math.PI) * 0.88);
      this.pushPropGlow('vfx_sparkle_4pt', rx + 2 * sc, ry - spT2 * 14 * sc, 10 * sc, 10 * sc, -t * 2, 1.0, 1.0, 0.85, Math.sin(spT2 * Math.PI) * 0.84);
    } else if (hid === 'devil') {
      // F1 Devil Marmot: flaming pitchfork on RIGHT (+22, -13) + twin devil horns (-7,-29)/(+6,-29)
      const px = toWorldX(22, -13);
      const py = toWorldY(22, -13);
      const flicker = 0.82 + 0.26 * Math.sin(t * 21 + seedOff * 5);
      this.pushPropGlow('vfx_glow_orb', px, py, (34 + recoil * 8) * sc * flicker, (34 + recoil * 8) * sc * flicker, 0, 1.0, 0.28, 0.12, 0.74);
      this.pushPropGlow('vfx_flame_wisp', px, py - 4 * sc, 15 * sc, 20 * sc * flicker, rot + Math.sin(t * 17 + seedOff) * 0.14, 1.0, 0.85, 0.35, 0.94);
      const emT = (t * 1.8 + seedOff) % 1;
      this.pushPropGlow('vfx_glow_orb', px + Math.sin(t * 9 + seedOff) * 4 * sc, py - 8 * sc - emT * 15 * sc, 8 * sc * (1 - emT * 0.5), 8 * sc * (1 - emT * 0.5), 0, 1.0, 0.65, 0.18, Math.sin(emT * Math.PI) * 0.88);
      this.pushPropGlow('vfx_glow_orb', toWorldX(-7, -29), toWorldY(-7, -29), 11 * sc, 11 * sc, 0, 1.0, 0.25, 0.2, 0.52);
      this.pushPropGlow('vfx_glow_orb', toWorldX(6, -29), toWorldY(6, -29), 11 * sc, 11 * sc, 0, 1.0, 0.25, 0.2, 0.52);
    } else if (hid === 'wukong') {
      // F1 Wukong Marmot: centered golden circlet (0, -29) + true diagonal Ruyi Jingu Bang tips (+23,-10) & (-19,+8)!
      const bandX = toWorldX(0, -29);
      const bandY = toWorldY(0, -29);
      this.pushPropGlow('vfx_halo_glow', bandX, bandY, 22 * sc, 8 * sc, rot, 1.0, 0.88, 0.28, 0.86 * pulse);
      this.pushPropGlow('vfx_sparkle_4pt', bandX, bandY - 2 * sc, 11 * sc, 11 * sc, t * 3 + seedOff, 1.0, 0.96, 0.55, 0.92);

      const tip1X = toWorldX(23, -10);
      const tip1Y = toWorldY(23, -10);
      const tip2X = toWorldX(-19, 8);
      const tip2Y = toWorldY(-19, 8);
      this.pushPropGlow('vfx_glow_orb', tip1X, tip1Y, (26 + recoil * 8) * sc * pulse, (26 + recoil * 8) * sc * pulse, 0, 1.0, 0.72, 0.14, 0.82);
      this.pushPropGlow('vfx_sparkle_4pt', tip1X, tip1Y, 14 * sc, 14 * sc, t * 4.5, 1.0, 0.95, 0.45, 0.94);
      this.pushPropGlow('vfx_glow_orb', tip2X, tip2Y, 20 * sc * pulse, 20 * sc * pulse, 0, 1.0, 0.68, 0.12, 0.7);
      this.pushPropGlow('vfx_sparkle_4pt', tip2X, tip2Y, 10 * sc, 10 * sc, -t * 4.5, 1.0, 0.92, 0.4, 0.84);
    } else if (hid === 'chef') {
      // F1 Chef Marmot: blazing wok fire on LEFT (-20, -17) + gleaming spatula on RIGHT (+20, -21) + chef hat steam (1, -33)
      const wokX = toWorldX(-20, -17);
      const wokY = toWorldY(-20, -17);
      const flamePulse = 0.84 + 0.24 * Math.sin(t * 19 + seedOff * 4);
      this.pushPropGlow('vfx_glow_orb', wokX, wokY, 30 * sc * flamePulse, 24 * sc, 0, 1.0, 0.42, 0.12, 0.78);
      this.pushPropGlow('vfx_flame_wisp', wokX, wokY - 6 * sc, 15 * sc, 20 * sc * flamePulse, rot + Math.sin(t * 14 + seedOff) * 0.15, 1.0, 0.78, 0.26, 0.95);
      const spatX = toWorldX(20, -21);
      const spatY = toWorldY(20, -21);
      this.pushPropGlow('vfx_sparkle_4pt', spatX, spatY, 13 * sc, 13 * sc, t * 4.8, 0.92, 0.98, 1.0, 0.9 * pulse);
      const steamT = (t * 1.35 + seedOff) % 1;
      this.pushPropGlow('vfx_sparkle_4pt', wokX + Math.sin(t * 6 + seedOff) * 4 * sc, wokY - 10 * sc - steamT * 14 * sc, 11 * sc, 11 * sc, t * 2.4, 1.0, 0.92, 0.52, Math.sin(steamT * Math.PI) * 0.9);
    } else if (hid === 'agent') {
      // F1 Agent Marmot: cool sunglasses glint sweep (0, -18) + right-pointing SMG muzzle (+16, -3) & rightward laser!
      const sweep = Math.sin(t * 4.2 + seedOff * 2.3);
      if (sweep > 0.15) {
        const gx = toWorldX((sweep - 0.5) * 8, -18);
        const gy = toWorldY((sweep - 0.5) * 8, -18);
        this.pushPropGlow('vfx_sparkle_4pt', gx, gy, 13 * sc, 10 * sc, 0, 0.42, 0.96, 1.0, (sweep - 0.15) * 1.1);
      }
      const mx = toWorldX(16, -3);
      const my = toWorldY(16, -3);
      const laserEndX = toWorldX(56, -3);
      const laserEndY = toWorldY(56, -3);
      this.pushPropGlow('vfx_glow_orb', mx, my, (18 + recoil * 12) * sc, (18 + recoil * 12) * sc, 0, 0.2, 0.88, 1.0, 0.72);
      this.pushPropLaser(mx, my, laserEndX, laserEndY, 1.8, 1.0, 0.18, 0.32, 0.48);
    } else if (hid === 'pirate') {
      // F1 Pirate Marmot: right-pointing blunderbuss cannon (+19, -2) + eyepatch glint (+7, -18) + skull hat (-1, -28)
      const fuseX = toWorldX(19, -2);
      const fuseY = toWorldY(19, -2);
      const sparkFlicker = 0.78 + 0.3 * Math.sin(t * 24 + seedOff * 3.7);
      this.pushPropGlow('vfx_glow_orb', fuseX, fuseY, (24 + recoil * 10) * sc * sparkFlicker, (24 + recoil * 10) * sc * sparkFlicker, 0, 1.0, 0.68, 0.18, 0.78);
      this.pushPropGlow('vfx_sparkle_4pt', fuseX, fuseY - 2 * sc, 14 * sc * sparkFlicker, 14 * sc * sparkFlicker, t * 9, 1.0, 0.94, 0.48, 0.96);

      const eyeX = toWorldX(7, -18);
      const eyeY = toWorldY(7, -18);
      this.pushPropGlow('vfx_glow_orb', eyeX, eyeY, 11 * sc, 11 * sc, 0, 1.0, 0.16, 0.28, 0.7 * pulse);
      this.pushPropGlow('vfx_sparkle_4pt', toWorldX(-1, -28), toWorldY(-1, -28), 11 * sc, 11 * sc, 0, 1.0, 0.92, 0.55, 0.8 * pulse);
    } else if (hid === 'wizard') {
      // F1 Wizard Marmot: right-hand arcane crystal staff tip (+19, -15) + wizard hat tip (-6, -33)
      const wx = toWorldX(19, -15);
      const wy = toWorldY(19, -15);
      this.pushPropGlow('vfx_glow_orb', wx, wy, (36 + recoil * 8) * sc * pulse, (36 + recoil * 8) * sc * pulse, 0, 0.78, 0.42, 1.0, 0.74);
      this.pushPropGlow('vfx_glow_orb', wx, wy, 18 * sc, 18 * sc, 0, 0.45, 0.94, 1.0, 0.95);
      const snapRot = Math.floor((t + seedOff) * 15) * 1.57;
      this.pushPropGlow('vfx_lightning_mini', wx, wy, 20 * sc, 20 * sc, snapRot, 0.75, 0.96, 1.0, 0.92);

      const orbAng = t * 3.4 + seedOff * 1.7;
      this.pushPropGlow('vfx_sparkle_4pt', cx + Math.cos(orbAng) * 23 * sc, cy - 8 * sc + Math.sin(orbAng) * 10 * sc, 12 * sc, 12 * sc, orbAng, 0.78, 0.62, 1.0, 0.85);
    } else if (hid === 'pharaoh') {
      // F1 Pharaoh Marmot: right-hand golden Ankh staff (+19, -14) + centered cobra crown (0, -28)
      const ankhX = toWorldX(19, -14);
      const ankhY = toWorldY(19, -14);
      this.pushPropGlow('vfx_glow_orb', ankhX, ankhY, (34 + recoil * 8) * sc * pulse, (34 + recoil * 8) * sc * pulse, 0, 1.0, 0.84, 0.22, 0.76);
      this.pushPropGlow('vfx_halo_glow', ankhX, ankhY, 22 * sc, 22 * sc, t * 2.2, 0.28, 0.95, 0.98, 0.92 * pulse);
      this.pushPropGlow('vfx_glow_orb', ankhX, ankhY, 14 * sc, 14 * sc, 0, 1.0, 0.96, 0.62, 0.94);

      const crownX = toWorldX(0, -28);
      const crownY = toWorldY(0, -28);
      this.pushPropGlow('vfx_sparkle_4pt', crownX, crownY, 13 * sc, 13 * sc, 0, 1.0, 0.9, 0.35, 0.92 * pulse);
    } else if (hid === 'astro') {
      // F1 Astro Marmot: glass helmet rim (0, -19) + right-pointing gravity gun (+14, -2) + orbiting satellite
      const visX = toWorldX(0, -19);
      const visY = toWorldY(0, -19);
      this.pushPropGlow('vfx_glow_orb', visX, visY, 24 * sc, 16 * sc, rot, 0.38, 0.88, 1.0, 0.46 * pulse);
      this.pushPropGlow('vfx_halo_glow', visX, visY - 3 * sc, 22 * sc, 10 * sc, rot, 0.72, 0.58, 1.0, 0.72);

      const gunX = toWorldX(14, -2);
      const gunY = toWorldY(14, -2);
      this.pushPropGlow('vfx_glow_orb', gunX, gunY, (24 + recoil * 10) * sc * pulse, (24 + recoil * 10) * sc * pulse, 0, 0.55, 0.36, 1.0, 0.82);
      this.pushPropGlow('vfx_glow_orb', gunX, gunY, 12 * sc, 12 * sc, 0, 0.38, 0.96, 1.0, 0.95);

      const satAng = t * 3.8 + seedOff * 2.0;
      this.pushPropGlow('vfx_sparkle_4pt', cx + Math.cos(satAng) * 24 * sc, cy - 6 * sc + Math.sin(satAng) * 11 * sc, 12 * sc, 12 * sc, -satAng, 0.48, 0.96, 1.0, 0.92);
    } else if (hid === 'mecha') {
      // F1 Mecha Marmot: chest reactor (0, +2) + V-fin crest (0, -28) + shoulder thrusters (-16,-6)/(+16,-6) + right cannon (+18,+1)
      const coreX = toWorldX(0, 2);
      const coreY = toWorldY(0, 2);
      this.pushPropGlow('vfx_glow_orb', coreX, coreY, (20 + recoil * 8) * sc * pulse, (20 + recoil * 8) * sc * pulse, 0, 0.15, 0.94, 1.0, 0.86);

      const vfinX = toWorldX(0, -28);
      const vfinY = toWorldY(0, -28);
      this.pushPropGlow('vfx_sparkle_4pt', vfinX, vfinY, 15 * sc, 12 * sc, rot, 1.0, 0.82, 0.25, 0.94 * pulse);

      const shLX = toWorldX(-16, -6);
      const shLY = toWorldY(-16, -6);
      const shRX = toWorldX(16, -6);
      const shRY = toWorldY(16, -6);
      this.pushPropGlow('vfx_flame_wisp', shLX, shLY, 12 * sc, 16 * sc * pulse, rot - 0.35, 1.0, 0.26, 0.42, 0.86);
      this.pushPropGlow('vfx_flame_wisp', shRX, shRY, 12 * sc, 16 * sc * pulse, rot + 0.35, 0.22, 0.92, 1.0, 0.86);
    } else if (hid === 'caishen') {
      // F1 Caishen Marmot: golden ingot on LEFT (-18, -6) + golden ruyi on RIGHT (+19, -7) + official hat jewel (0, -30)
      const ingX = toWorldX(-18, -6);
      const ingY = toWorldY(-18, -6);
      this.pushPropGlow('vfx_glow_orb', ingX, ingY, 26 * sc * pulse, 20 * sc * pulse, 0, 1.0, 0.84, 0.18, 0.78);
      this.pushPropGlow('vfx_sparkle_4pt', ingX, ingY - 2 * sc, 13 * sc, 13 * sc, t * 4, 1.0, 0.96, 0.52, 0.94);
      this.pushPropGlow('vfx_sparkle_4pt', toWorldX(19, -7), toWorldY(19, -7), 12 * sc, 12 * sc, -t * 3, 1.0, 0.88, 0.32, 0.9 * pulse);
      this.pushPropGlow('vfx_glow_orb', toWorldX(0, -30), toWorldY(0, -30), 16 * sc, 12 * sc, 0, 1.0, 0.78, 0.2, 0.64 * pulse);
    } else if (hid === 'kungfu') {
      // F1 Kungfu Marmot: swinging dual nunchuck chi tips (-16, +4) & (+19, -4)!
      const n1X = toWorldX(-16, 4);
      const n1Y = toWorldY(-16, 4);
      const n2X = toWorldX(19, -4);
      const n2Y = toWorldY(19, -4);
      this.pushPropGlow('vfx_glow_orb', n1X, n1Y, (18 + recoil * 8) * sc * pulse, 18 * sc * pulse, 0, 1.0, 0.72, 0.18, 0.72);
      this.pushPropGlow('vfx_glow_orb', n2X, n2Y, (22 + recoil * 8) * sc * pulse, 22 * sc * pulse, 0, 1.0, 0.84, 0.28, 0.78);
      this.pushPropGlow('vfx_sparkle_4pt', n2X, n2Y, 13 * sc, 13 * sc, t * 4.5, 1.0, 0.92, 0.42, 0.9 * pulse);
    } else if (hid === 'dj') {
      // F1 DJ Marmot: neon headphone headband (0, -23) + left earcup (-12, -19) + right soundwave blaster (+14, -1)
      const visX = toWorldX(0, -23);
      const visY = toWorldY(0, -23);
      this.pushPropGlow('vfx_halo_glow', visX, visY, 22 * sc, 8 * sc, rot, 0.18, 0.94, 1.0, 0.84 * pulse);
      const beat = 0.82 + 0.28 * Math.abs(Math.sin(t * 10 + seedOff));
      this.pushPropGlow('vfx_glow_orb', toWorldX(-12, -19), toWorldY(-12, -19), 14 * sc * beat, 14 * sc * beat, 0, 0.92, 0.32, 0.98, 0.74);
      const tbX = toWorldX(14, -1);
      const tbY = toWorldY(14, -1);
      this.pushPropGlow('vfx_glow_orb', tbX, tbY, (24 + recoil * 8) * sc * beat, 20 * sc * beat, 0, 0.18, 0.94, 1.0, 0.8);
      this.pushPropGlow('vfx_sparkle_4pt', tbX, tbY, 13 * sc * beat, 13 * sc * beat, t * 5, 0.96, 0.35, 0.88, 0.92);
    } else if (hid === 'thor') {
      // F1 Thor Marmot: crackling Mjolnir warhammer on RIGHT (+21, -4) + Viking helmet crest (0, -30)
      const hamX = toWorldX(21, -4);
      const hamY = toWorldY(21, -4);
      this.pushPropGlow('vfx_glow_orb', hamX, hamY, (32 + recoil * 8) * sc * pulse, (32 + recoil * 8) * sc * pulse, 0, 0.26, 0.86, 1.0, 0.82);
      const snapRot = Math.floor((t + seedOff) * 16) * 1.57;
      this.pushPropGlow('vfx_lightning_mini', hamX, hamY, 22 * sc, 22 * sc, snapRot, 0.65, 0.96, 1.0, 0.94);
      this.pushPropGlow('vfx_sparkle_4pt', toWorldX(0, -30), toWorldY(0, -30), 13 * sc, 11 * sc, rot, 0.85, 0.96, 1.0, 0.88 * pulse);
    } else if (hid === 'dino') {
      // F1 Dino Marmot: right-pointing flamethrower barrel (+19, -1) + dino skull crest (-1, -27)
      const flick = 0.84 + 0.24 * Math.sin(t * 20 + seedOff * 4);
      const muzX = toWorldX(19, -1);
      const muzY = toWorldY(19, -1);
      this.pushPropGlow('vfx_glow_orb', muzX, muzY, (24 + recoil * 10) * sc * flick, 20 * sc * flick, 0, 1.0, 0.44, 0.12, 0.8);
      this.pushPropGlow('vfx_flame_wisp', muzX + 3 * sc, muzY - 2 * sc, 13 * sc, 16 * sc * flick, rot + 0.42, 1.0, 0.72, 0.22, 0.94);
      this.pushPropGlow('vfx_glow_orb', toWorldX(-1, -27), toWorldY(-1, -27), 15 * sc, 11 * sc, 0, 1.0, 0.42, 0.14, 0.52 * pulse);
    } else if (hid === 'neko_astro') {
      // F1 Neko Astro Marmot: right-pointing pink-gold star blaster (+15, -1) + twin cat-ear helmet glints (-9,-27)/(+8,-27)
      const wX = toWorldX(15, -1);
      const wY = toWorldY(15, -1);
      this.pushPropGlow('vfx_glow_orb', wX, wY, (24 + recoil * 8) * sc * pulse, (24 + recoil * 8) * sc * pulse, 0, 0.98, 0.48, 0.86, 0.78);
      this.pushPropGlow('vfx_sparkle_4pt', wX, wY, 14 * sc, 14 * sc, t * 4, 1.0, 0.95, 0.55, 0.95);
      this.pushPropGlow('vfx_sparkle_4pt', toWorldX(-9, -27), toWorldY(-9, -27), 10 * sc, 10 * sc, t * 3, 1.0, 0.65, 0.9, 0.84 * pulse);
      this.pushPropGlow('vfx_sparkle_4pt', toWorldX(8, -27), toWorldY(8, -27), 10 * sc, 10 * sc, -t * 3, 1.0, 0.65, 0.9, 0.84 * pulse);
    } else if (hid === 'reaper') {
      // F1 Reaper Marmot: right-side cyan-violet crescent scythe blade (+19, -9) + hooded shadow aura (0, -23)
      const scX2 = toWorldX(19, -9);
      const scY2 = toWorldY(19, -9);
      this.pushPropGlow('vfx_glow_orb', scX2, scY2, (32 + recoil * 8) * sc * pulse, (32 + recoil * 8) * sc * pulse, 0, 0.52, 0.86, 1.0, 0.78);
      this.pushPropGlow('vfx_sparkle_4pt', scX2, scY2, 15 * sc, 15 * sc, t * 5, 0.82, 0.75, 1.0, 0.94);
      this.pushPropGlow('vfx_glow_orb', toWorldX(0, -23), toWorldY(0, -23), 15 * sc * pulse, 13 * sc * pulse, 0, 0.58, 0.22, 0.92, 0.44);
    } else if (hid === 'abyss_dragon') {
      // F1 Abyss Dragon Marmot: blazing right-hand dragon trident (+22, -17) + twin dragon horns (-7,-29)/(+6,-29)
      const orbX = toWorldX(22, -17);
      const orbY = toWorldY(22, -17);
      this.pushPropGlow('vfx_glow_orb', orbX, orbY, (34 + recoil * 8) * sc * pulse, (34 + recoil * 8) * sc * pulse, 0, 1.0, 0.36, 0.16, 0.84);
      this.pushPropGlow('vfx_flame_wisp', orbX, orbY - 3 * sc, 14 * sc, 18 * sc * pulse, rot + 0.22, 1.0, 0.72, 0.22, 0.92);
      this.pushPropGlow('vfx_sparkle_4pt', toWorldX(-7, -29), toWorldY(-7, -29), 11 * sc, 11 * sc, rot, 1.0, 0.84, 0.28, 0.88 * pulse);
      this.pushPropGlow('vfx_sparkle_4pt', toWorldX(6, -29), toWorldY(6, -29), 11 * sc, 11 * sc, -rot, 0.22, 0.96, 0.62, 0.88 * pulse);
    } else if (hid === 'cosmos_god') {
      // F1 Cosmos God Marmot: BOTH levitating cosmic orbs (-21,-13) & (+21,-13) + radiant 12-star halo (0,-33) + orbiting star!
      const orbLX = toWorldX(-21, -13);
      const orbLY = toWorldY(-21, -13);
      const orbRX = toWorldX(21, -13);
      const orbRY = toWorldY(21, -13);
      this.pushPropGlow('vfx_glow_orb', orbLX, orbLY, 26 * sc * pulse, 26 * sc * pulse, 0, 0.38, 0.82, 1.0, 0.84);
      this.pushPropGlow('vfx_sparkle_4pt', orbLX, orbLY, 14 * sc, 14 * sc, t * 5, 1.0, 0.95, 0.62, 0.95);
      this.pushPropGlow('vfx_glow_orb', orbRX, orbRY, 26 * sc * pulse, 26 * sc * pulse, 0, 0.88, 0.45, 1.0, 0.84);
      this.pushPropGlow('vfx_sparkle_4pt', orbRX, orbRY, 14 * sc, 14 * sc, -t * 5, 1.0, 0.95, 0.62, 0.95);
      const hX = toWorldX(0, -33);
      const hY = toWorldY(0, -33);
      this.pushPropGlow('vfx_halo_glow', hX, hY, 32 * sc, 13 * sc, rot, 1.0, 0.9, 0.55, 0.9 * pulse);
      const stAng = t * 4.2 + seedOff;
      this.pushPropGlow('vfx_sparkle_4pt', cx + Math.cos(stAng) * 26 * sc, cy - 12 * sc + Math.sin(stAng) * 11 * sc, 13 * sc, 13 * sc, stAng, 0.48, 0.94, 1.0, 0.92);
    }

    // Universal Equipped Armory Elemental Visuals on Leading Special Marmots (basic already returned above)
    const amLv = this.save.armory.equipped.ammo?.level ?? 0;
    if (amLv > 0 && (seedOff === 0 || seedOff < 1.8)) {
      const iceAng = -t * 3.1 + seedOff;
      const ix = cx + Math.cos(iceAng) * 21 * sc;
      const iy = cy + 3 * sc + Math.sin(iceAng) * 8 * sc;
      this.pushPropGlow('vfx_sparkle_4pt', ix, iy, 12 * sc, 12 * sc, iceAng, 0.4, 0.92, 1.0, 0.82);
    }
  }

  private renderFrame(): void {
    this.buttons.length = 0;
    this.propGlowCount = 0;
    const b = this.batcher;
    b.beginFrame(0.07, 0.1, 0.15);

    const shakeX = this.screenShake > 0.2 ? (Math.random() - 0.5) * this.screenShake : 0;
    const shakeY = this.screenShake > 0.2 ? (Math.random() - 0.5) * this.screenShake : 0;

    // 1. High-Res AI-Painted Seamless 16-Bit Scene Background (with instant procedural tile fallback!)
    const activeStage =
      this.screenMode === 'lobby' ? ConfigRegistry.getStage(this.save.selectedStage) : this.world.stage;
    const paintedScene = getPaintedSceneForTheme(activeStage.themeId);
    this.ensurePaintedSceneLoaded(paintedScene.sceneKey);
    const hasPaintedScene = b.hasSceneTexture(paintedScene.sceneKey);
    if (hasPaintedScene) {
      b.drawSceneTiled(
        paintedScene.sceneKey,
        this.roadScroll + shakeY,
        shakeX,
        600,
        paintedScene.tint[0],
        paintedScene.tint[1],
        paintedScene.tint[2],
        1
      );
    } else {
      const roadKey = this.resolveSprite(`road_${activeStage.themeId}`, 'road_lilypad');
      const tileDrawW = 450;
      const tileDrawH = 256;
      const scrollOff = Math.floor(this.roadScroll) % tileDrawH;
      for (let ty = -tileDrawH + scrollOff; ty < this.viewH + tileDrawH; ty += tileDrawH) {
        b.drawSprite(roadKey, 225 + shakeX, ty + tileDrawH * 0.5 + shakeY, tileDrawW, tileDrawH);
      }
    }
    this.renderMapFrameAndBossAura(activeStage.themeId, shakeX, shakeY, hasPaintedScene);

    // v6.0.0 Wave A Narrow Bridge Abyssal Chasm Margins & 16-Bit Riveted Stone-Iron Guardrails!
    if (this.screenMode !== 'lobby' && this.world.stageRuleMode === 'narrow_bridge') {
      const leftWallW = Math.max(0, this.world.corridorMinX - 18);
      const rightWallX = this.world.corridorMaxX + 18;
      const rightWallW = Math.max(0, this.viewW - rightWallX);
      b.drawRect(0, 0, Math.max(0, leftWallW - 18), this.viewH, 0.03, 0.04, 0.08, 0.88);
      b.drawRect(rightWallX + 18, 0, Math.max(0, rightWallW - 18), this.viewH, 0.03, 0.04, 0.08, 0.88);
      const railSp = this.resolveSprite('prop_bridge_rail', 'solid_white');
      const railH = 64;
      const railOff = Math.floor(this.roadScroll) % railH;
      for (let ry = -railH + railOff; ry < this.viewH + railH; ry += railH) {
        b.drawSprite(railSp, leftWallW - 12 + shakeX, ry + railH * 0.5, 24, railH);
        b.drawSprite(railSp, rightWallX + 12 + shakeX, ry + railH * 0.5, -24, railH);
      }
    }

    if (this.screenMode !== 'lobby') {
      this.renderBattleEntities(shakeX, shakeY);
    }

    // 2. Screen-specific Zero-DOM Big-Font Pixel UI Stack
    if (this.screenMode === 'lobby') {
      this.renderLobbyHeader();
      this.renderLobbyPage();
    } else if (this.screenMode === 'playing') {
      this.renderCombatHud();
      if (this.world.pendingDraftChoices.length > 0) {
        this.renderRogueDraftModal();
      } else if (this.isBattlePaused) {
        this.renderBattlePauseModal();
      }
    } else if (this.screenMode === 'near_miss_revive') {
      this.renderCombatHud();
      this.renderNearMissReviveModal();
    } else if (this.screenMode === 'purifying') {
      this.renderPurificationCutscene();
    } else if (this.screenMode === 'result') {
      this.renderResultModal();
    }

    // 3. Lobby Modals (Patrol, Trials, Meme Ultimate, 10-Tier Naiwa Milestones, Hero Codex, Stage Select, Ascension Ceremony, Settings)
    if (this.screenMode === 'lobby' && this.ascensionFx.active) {
      this.renderAscensionCeremonyModal();
    } else if (this.screenMode === 'lobby' && this.showPatrolModal) {
      this.renderPatrolModal();
    } else if (this.screenMode === 'lobby' && this.showTrialsModal) {
      this.renderTrialsModal();
    } else if (this.screenMode === 'lobby' && this.showUltModal) {
      this.renderUltPickerModal();
    } else if (this.screenMode === 'lobby' && this.showMilestoneModal) {
      this.renderMilestoneModal();
    } else if (this.screenMode === 'lobby' && this.detailHeroId !== null) {
      this.renderHeroDetailModal();
    } else if (this.screenMode === 'lobby' && this.detailVillain !== null) {
      this.renderVillainDetailModal();
    } else if (this.screenMode === 'lobby' && this.showStageSelectModal) {
      this.renderStageSelectModal();
    }
    if (this.showSettingsModal) {
      this.renderSettingsModal();
    }

    // 4. Optional Live FPS Telemetry Pill (default off, toggleable in Pause & Settings Modals)
    if (this.showTelemetry) {
      const dc = Math.max(1, b.drawCallsThisFrame || 1);
      const ty =
        this.screenMode === 'lobby'
          ? this.getLobbyLayout().navY - 28
          : this.viewH - this.bottomPad - 36;
      b.drawNineSlice('ui_panel_dark', 12, ty, 172, 24, 6, 1.5, 1, 1, 1, 0.78);
      b.drawLabel(`${this.fps}FPS · ${dc}DC · ${this.currentDpr.toFixed(1)}x`, 98, ty + 12, 13, '#67E8F9', 'center', 1, 3, 158);
    }

    // 5. Simulated Rewarded Ad Overlay, Boss Shatter Victory Banner & Cinematic Boss Entrance Intro (Topmost Layer!)
    if (
      this.bossDeathFx.active &&
      this.bossDeathFx.shattered &&
      this.screenMode === 'playing' &&
      !this.isBattlePaused
    ) {
      const df = this.bossDeathFx;
      const elapsed = df.duration - df.timer;
      const postT = Math.min(1, Math.max(0, (elapsed - 0.72) / 1.13));
      const banIn = Math.min(1, postT / 0.22);
      const banOut = postT > 0.78 ? Math.max(0, 1 - (postT - 0.78) / 0.22) : 1;
      const banA = banIn * banOut;
      if (banA > 0.02) {
        const banY = Math.round(df.y + 42);
        b.drawNineSlice(df.isDarkHero ? 'ui_btn_purple' : 'ui_btn_gold', 95, banY - 22, 260, 44, 6, 2, 1, 1, 1, 0.96 * banA);
        b.drawLabel(
          df.isDarkHero ? '笑破防了 · 当场感化入籍!' : '无了！首领已原地散架!',
          225,
          banY,
          18,
          df.isDarkHero ? '#FDE047' : '#181425',
          'center',
          banA
        );
      }
    }
    if (
      this.bossIntro.active &&
      this.screenMode === 'playing' &&
      !this.isBattlePaused &&
      this.world.pendingDraftChoices.length === 0 &&
      this.world.memeUltPendingImpactTimer <= 0
    ) {
      this.renderBossIntroOverlay();
    }
    if (this.adOverlay.active) {
      this.renderAdOverlay();
    }

    // 6. Non-Overlapping Event Toast Banner (mutex with Boss/SuperEvo/MidEvent top banners -> zero 4-layer stack!)
    const combatBannerBusy =
      (this.screenMode === 'playing' || this.screenMode === 'near_miss_revive') &&
      ((this.world.bossPhaseBannerTimer > 0 && this.world.boss.active) ||
        this.world.superEvoBannerTimer > 0 ||
        (this.world.midEventBannerTimer > 0 && !this.world.boss.active));
    if (this.toast.timer > 0 && !combatBannerBusy) {
      const alpha = Math.min(1, this.toast.timer * 3);
      const inCombat = this.screenMode === 'playing' || this.screenMode === 'near_miss_revive';
      const hasTopCombatBar = this.world.boss.active || this.isBountyRun || this.world.isBountyMode;
      const toastFont = this.toast.text.length > 22 ? 14 : 15;
      if (inCombat) {
        // Coin pill is fixed at topHudY + (hasTopCombatBar ? 140 : 66) with h = 32 (bottom = 172 or 98).
        // Place compact battle toast cleanly below with 8px breathing room -> zero overlap & zero HUD jitter!
        const toastY = this.topHudY + (hasTopCombatBar ? 178 : 108);
        const toastH = 34;
        const estW = Math.min(416, Math.max(192, Math.round(this.toast.text.length * (toastFont * 0.96) + 38)));
        const toastX = Math.round((this.viewW - estW) * 0.5);
        b.drawNineSlice('ui_panel_dark', toastX, toastY, estW, toastH, 6, 1.5, 1, 1, 1, alpha * 0.88);
        b.drawLabel(this.toast.text, 225, toastY + toastH * 0.5, toastFont, '#FDE047', 'center', alpha, 3, estW - 20);
      } else {
        const toastY = this.topHudY + 54;
        b.drawNineSlice('ui_panel_dark', 14, toastY, 422, 40, 6, 2, 1, 1, 1, alpha * 0.94);
        b.drawLabel(this.toast.text, 225, toastY + 20, this.toast.text.length > 24 ? 14 : 16, '#FDE047', 'center', alpha, 3, 400);
      }
    }

    b.flush();
  }

  private renderBattleEntities(shakeX: number, shakeY: number): void {
    const b = this.batcher;
    const w = this.world;
    const extW = this.getExtWorld();
    const oy = this.playOffsetY + shakeY;
    const sqX = w.squadX + shakeX;
    const sqY = w.squadY + oy;
    const mobFrameBit = Math.floor(this.animTime * 7) % 2;

    // 1. Chef Naiwa Chili Oil Burn Pools on the Road
    if (extW.chiliZones) {
      const chiliSp = this.resolveSprite('vfx_chili_pool', 'vfx_fire_ring');
      for (const cz of extW.chiliZones) {
        if (!cz.active) continue;
        const cx = cz.x + shakeX;
        const cy = cz.y + oy;
        const lifeRatio = Math.min(1, Math.max(0.22, cz.timer / Math.max(0.4, cz.maxTimer)));
        const pulse = 0.94 + 0.08 * Math.sin(this.animTime * 9 + cz.x);
        const diam = cz.radius * 2 * pulse;
        b.drawSprite(chiliSp, cx, cy, diam, diam * 0.74, 0.5, 0.5, this.animTime * 0.8, 1.0, 0.45, 0.14, 0.78 * lifeRatio);
        this.pushPropGlow('vfx_flame_wisp', cx + Math.sin(this.animTime * 7) * (cz.radius * 0.35), cy - 6, 18, 24, 0, 1.0, 0.62, 0.18, 0.72 * lifeRatio);
      }
    }

    // 2. Chapter Hazards: Lava Geyser Eruptions & Lane Teleport Portals
    if (extW.hazards) {
      const warnSp = this.resolveSprite('vfx_hazard_warn', 'vfx_fire_ring');
      const portalSp = this.resolveSprite('vfx_portal_ring', 'vfx_shield_ring');
      for (const hz of extW.hazards) {
        if (!hz.active) continue;
        const hx = hz.x + shakeX;
        const hy = hz.y + oy;
        const diam = Math.max(44, hz.radius * 2);
        if (hz.kind === 'lava_geyser') {
          if (!hz.triggered && hz.timer > 0) {
            const remRatio = Math.max(0.08, Math.min(1, hz.timer / Math.max(0.2, hz.maxTimer)));
            const blink = 0.65 + 0.35 * Math.sin(this.animTime * 18);
            b.drawSprite(warnSp, hx, hy, diam, diam, 0.5, 0.5, 0, 1.0, 0.25, 0.18, 0.82 * blink);
            b.drawSprite(warnSp, hx, hy, diam * remRatio, diam * remRatio, 0.5, 0.5, -this.animTime * 3, 1.0, 0.85, 0.25, 0.92);
            this.drawIconLabel('ui_skull', '岩浆预警', hx, hy - hz.radius - 12, 13, '#FDE047');
          } else if (hz.triggered) {
            const flare = 0.9 + 0.15 * Math.sin(this.animTime * 24);
            b.drawSprite('vfx_fire_ring', hx, hy, diam * 1.15 * flare, diam * 0.9 * flare, 0.5, 0.5, this.animTime * 5, 1.0, 0.35, 0.1, 0.92);
            this.pushPropGlow('vfx_glow_orb', hx, hy, diam * 1.4, diam * 1.4, 0, 1.0, 0.4, 0.1, 0.82);
            this.pushPropGlow('vfx_flame_wisp', hx, hy - 14, diam * 0.72, diam * 1.28 * flare, 0, 1.0, 0.82, 0.25, 0.96);
            this.pushPropGlow('vfx_flame_wisp', hx - 12, hy - 6, diam * 0.48, diam * 0.95, -0.2, 1.0, 0.5, 0.14, 0.88);
            this.pushPropGlow('vfx_flame_wisp', hx + 12, hy - 6, diam * 0.48, diam * 0.95, 0.2, 1.0, 0.5, 0.14, 0.88);
          }
        } else {
          // 'lane_portal': Swirling purple-cyan vortex
          b.drawSprite(portalSp, hx, hy, diam * 1.12, diam * 1.12, 0.5, 0.5, this.animTime * 3.6, 0.76, 0.38, 1.0, 0.88);
          b.drawSprite(portalSp, hx, hy, diam * 0.72, diam * 0.72, 0.5, 0.5, -this.animTime * 5.2, 0.22, 0.95, 1.0, 0.92);
          this.pushPropGlow('vfx_glow_orb', hx, hy, diam * 0.95, diam * 0.95, 0, 0.58, 0.42, 1.0, 0.65);
        }
      }
    }

    // 2b. Cohesive 16-Bit Pixel Battlefield Props (Barricades, Saw Blades, Flipping Coins, Floor Pads, Barrels, Siege Bunkers!)
    for (const ob of w.obstacles) {
      if (!ob.active) continue;
      const ox = ob.x + shakeX;
      const oyPos = ob.y + oy;
      if (ob.kind === 'barricade') {
        const bw = ob.w;
        const bh = Math.max(36, Math.round(ob.h * 1.48));
        b.drawSprite('shadow_oval', ox, oyPos + bh * 0.36, bw + 10, 14, 0.5, 0.5, 0, 1, 1, 1, 0.56);
        b.drawSprite(this.resolveSprite('prop_barricade', 'ui_panel_dark'), ox, oyPos, bw, bh);
        const beacon = 0.45 + 0.55 * Math.sin(this.animTime * 14 + ob.id);
        this.pushPropGlow('vfx_glow_orb', ox - bw * 0.41, oyPos - bh * 0.34, 15, 15, 0, 1.0, 0.22, 0.22, 0.8 * beacon);
        this.pushPropGlow('vfx_glow_orb', ox + bw * 0.41, oyPos - bh * 0.34, 15, 15, 0, 1.0, 0.22, 0.22, 0.8 * beacon);
        if (ob.safeLane === 0 || ob.safeLane === 1) {
          const safeX = ob.safeLane === 0 ? ROAD_LEFT + 72 : ROAD_RIGHT - 72;
          const safePulse = 0.52 + 0.36 * Math.sin(this.animTime * 10);
          b.drawLabel('安全道', safeX + shakeX, oyPos, 13, '#4ADE80', 'center', safePulse);
        }
      } else if (ob.kind === 'saw_blade') {
        const d = ob.radius * 2.45;
        b.drawSprite('shadow_oval', ox, oyPos + ob.radius * 0.65, d * 0.9, 12, 0.5, 0.5, 0, 1, 1, 1, 0.52);
        b.drawSprite(this.resolveSprite('prop_saw_blade', 'vfx_fire_ring'), ox, oyPos, d, d, 0.5, 0.5, ob.rot);
        this.pushPropGlow('vfx_sparkle_4pt', ox, oyPos, 18, 18, -ob.rot * 1.5, 1.0, 0.35, 0.28, 0.72);
      } else if (ob.kind === 'coin_orb') {
        // Crisp flipping 16-bit embossed coin + floor shadow, ZERO bullet-like yellow glow orb!
        const bob = Math.sin(this.animTime * 7 + ob.id) * 2.5;
        const flipPhase = Math.floor(this.animTime * 6 + ob.id) % 4;
        const coinSp = flipPhase === 1 || flipPhase === 3 ? this.resolveSprite('prop_coin_flip', 'vfx_coin') : 'vfx_coin';
        b.drawSprite('shadow_oval', ox, oyPos + 12, 18, 6, 0.5, 0.5, 0, 1, 1, 1, 0.48);
        b.drawSprite(coinSp, ox, oyPos + bob, 24, 24);
        if (flipPhase === 0) {
          this.pushPropGlow('vfx_sparkle_4pt', ox - 5, oyPos + bob - 6, 11, 11, 0, 1.0, 0.98, 0.8, 0.78);
        }
      } else if (ob.kind === 'boost_pad') {
        // Road-recessed 16-bit steel accelerator grate (blends into asphalt, zero floating UI panel!)
        const pulse = 0.85 + 0.15 * Math.sin(this.animTime * 11 + ob.id);
        b.drawSprite(this.resolveSprite('prop_boost_pad', 'ui_panel_cyan'), ox, oyPos, ob.w + 8, ob.h + 2);
        this.pushPropGlow('vfx_glow_orb', ox, oyPos, ob.w * 0.95 * pulse, ob.h * 0.9 * pulse, 0, 0.18, 0.92, 1.0, 0.34);
      } else if (ob.kind === 'turret_pad') {
        // Road-recessed 16-bit octagonal mechanical turret deployment dock!
        const pulse = 0.88 + 0.12 * Math.sin(this.animTime * 9 + ob.id);
        b.drawSprite(this.resolveSprite('prop_turret_pad', 'ui_btn_gold'), ox, oyPos, 54, 48);
        b.drawSprite('vfx_shield_ring', ox, oyPos, 46 * pulse, 46 * pulse, 0.5, 0.5, this.animTime * 2.4, 0.25, 0.88, 1.0, 0.42);
        b.drawLabel('立牌炮', ox, oyPos + 30, 13, '#FDE047');
      } else if (ob.kind === 'explosive_barrel') {
        // 3/4 cylindrical 16-bit pressurized hazard drum (rounded silhouette, never a flat square!)
        const pulse = 0.92 + 0.08 * Math.sin(this.animTime * 12 + ob.id);
        const flash = ob.hitFlash > 0 ? 1 : 0;
        b.drawSprite('shadow_oval', ox, oyPos + 19, 34, 11, 0.5, 0.5, 0, 1, 1, 1, 0.55);
        b.drawSprite(
          this.resolveSprite('prop_exp_barrel', 'eq_crate'),
          ox,
          oyPos,
          40 * pulse,
          46 * pulse,
          0.5,
          0.5,
          0,
          flash ? 1.35 : 1,
          flash ? 1.2 : 1,
          flash ? 0.9 : 1,
          1
        );
        this.pushPropGlow('vfx_glow_orb', ox, oyPos - 2, 34 * pulse, 34 * pulse, 0, 1.0, 0.45, 0.12, 0.36);
      } else if (ob.kind === 'enemy_tower') {
        // Hand-pixeled 16-bit armored military pillbox bunker (mg / flame / laser)!
        const flash = ob.hitFlash > 0 ? 1 : 0;
        const isLaser = ob.towerKind === 'laser';
        const isFlame = ob.towerKind === 'flame';
        const cR = isLaser ? 0.2 : isFlame ? 1.0 : 0.96;
        const cG = isLaser ? 0.92 : isFlame ? 0.52 : 0.28;
        const cB = isLaser ? 1.0 : isFlame ? 0.14 : 0.34;
        const towerSp = this.resolveSprite(
          isLaser ? 'prop_tower_laser' : isFlame ? 'prop_tower_flame' : 'prop_tower_mg',
          'eq_crate'
        );
        const recoil = ob.fireTimer > (isLaser ? 2.95 : 2.35) ? -3 : 0;
        b.drawSprite('shadow_oval', ox, oyPos + 24, 64, 18, 0.5, 0.5, 0, 1, 1, 1, 0.6);
        b.drawSprite(
          towerSp,
          ox,
          oyPos + recoil,
          64,
          64,
          0.5,
          0.5,
          0,
          flash ? 1.35 : 1,
          flash ? 1.25 : 1,
          flash ? 1.15 : 1,
          1
        );
        const charging = ob.fireTimer < 0.72;
        if (charging) {
          const chPulse = 0.7 + 0.3 * Math.sin(this.animTime * 28);
          this.pushPropGlow('vfx_glow_orb', ox, oyPos + 4, 48 * chPulse, 48 * chPulse, 0, cR, cG, cB, 0.62 * chPulse);
        }
        // Compact crisp Tower HP bar
        const hpRatio = Math.max(0, Math.min(1, ob.hp / Math.max(1, ob.maxHp)));
        b.drawRect(ox - 28, oyPos - 38, 56, 7, 0.06, 0.07, 0.12, 0.92);
        b.drawRect(ox - 27, oyPos - 37, Math.round(54 * hpRatio), 5, cR, cG, cB, 0.98);
        b.drawLabel(isLaser ? '激光堡' : isFlame ? '喷火堡' : '机枪堡', ox, oyPos - 46, 13, '#FFF9DB');
      }
    }

    // 2b-ii. Deployed Dual Shoulder 16-Bit Tripod Mini-Turrets while standeeTurretTimer > 0!
    if (w.standeeTurretTimer > 0) {
      const turretY = Math.max(430, Math.min(640, w.squadY - 12)) + oy;
      const mounts = [ROAD_LEFT + 22 + shakeX, ROAD_RIGHT - 22 + shakeX];
      const kick = Math.sin(this.animTime * 28) * 2.2;
      const turSp = this.resolveSprite('prop_standee_turret', 'hero_dj_0');
      for (let mi = 0; mi < mounts.length; mi++) {
        const mx = mounts[mi];
        b.drawSprite('shadow_oval', mx, turretY + 20, 34, 10, 0.5, 0.5, 0, 1, 1, 1, 0.58);
        b.drawSprite(turSp, mx, turretY + kick * 0.5, 44, 48);
        this.pushPropGlow('vfx_sparkle_4pt', mx, turretY - 22 + kick * 0.5, 18, 18, this.animTime * 14, 0.35, 0.95, 1.0, 0.82);
      }
    }

    // 2c. Pos 6 Finale: 16-Bit Gilded Ruby-Clasp Giant Golden Vault Chest Pinata!
    if (w.funVaultChest.active) {
      const vc = w.funVaultChest;
      const vx = vc.x + shakeX;
      const vy = vc.y + oy;
      const hitJitter = vc.hitFlash > 0 ? Math.sin(this.animTime * 110) * 4 : 0;
      const pulse = 1.0 + Math.sin(this.animTime * 8) * 0.04 + (vc.hitFlash > 0 ? 0.08 : 0);
      const pct = Math.max(0, Math.min(1, vc.hp / Math.max(1, vc.maxHp)));
      b.drawSprite('vfx_shield_ring', vx, vy + 4, 134 * pulse, 134 * pulse, 0.5, 0.5, this.animTime * 2.2, 1.0, 0.85, 0.2, 0.65);
      this.pushPropGlow('vfx_glow_orb', vx, vy, 148 * pulse, 148 * pulse, 0, 1.0, 0.82, 0.18, 0.55);
      const chestKey = this.resolveSprite(pct < 0.55 ? 'prop_vault_chest_1' : 'prop_vault_chest_0', 'eq_crate');
      b.drawSprite(chestKey, vx + hitJitter, vy, 108 * pulse, 94 * pulse, 0.5, 0.5, 0, 1, 1, 1, 1, vc.hitFlash > 0 ? 0.25 : 0);
      // Vault HP Bar & Zero-GC Bitmap Countdown
      const barW = 190;
      const barX = vx - barW * 0.5;
      const barY = vy - 68;
      b.drawNineSlice('ui_panel_dark', barX - 6, barY - 22, barW + 12, 42, 6, 1.5, 1, 1, 1, 0.92);
      b.drawLabel('终点黄金大宝箱', barX + 6, barY - 10, 13, '#FDE047', 'left');
      b.drawBitmapNumber(`${vc.timer.toFixed(1)}`, barX + barW - 6, barY - 10, 1.55, 1, 0.94, 0.45, 1, 'right');
      b.drawRect(barX, barY + 2, barW, 12, 0.1, 0.08, 0.14, 0.95);
      b.drawRect(barX + 2, barY + 4, (barW - 4) * pct, 8, 1.0, 0.82, 0.16, 1);
    }

    // Soft 2D Squad Ground Ring (skipped when squad is pure basic gun Naiwas with no overdrive)
    if (w.overdriveTimer > 0 || w.frogs.some((f) => f.type !== 'basic')) {
      b.drawSprite(
        'vfx_ice_ring',
        sqX,
        sqY + 10,
        78,
        36,
        0.5,
        0.5,
        0,
        0.65,
        0.98,
        0.78,
        w.overdriveTimer > 0 ? 0.55 : 0.24
      );
    }

    // Boss Bottom Breach Line & 2D Aimed Crimson Telegraph Laser
    if (w.boss.active) {
      const warnPulse = 0.35 + 0.35 * Math.sin(this.animTime * 10);
      const breachY = PLAYFIELD_H - 34 + oy;
      b.drawLine(24, breachY, PLAYFIELD_W - 24, breachY, 3, 1, 0.25, 0.3, warnPulse);
      if (w.boss.telegraphTimer > 0) {
        const bx = w.boss.x + shakeX;
        const by = w.boss.y + oy + 34;
        const aimScreenY = w.boss.aimY + oy;
        b.drawLine(bx, by, w.boss.aimX, aimScreenY, 4, 1, 0.08, 0.3, 0.8);
        const fanSpread = w.boss.enraged ? 86 : 56;
        const fanAlpha = w.boss.enraged ? 0.58 : 0.42;
        b.drawLine(bx, by, w.boss.aimX - fanSpread, aimScreenY, 2.5, 1, 0.22, 0.22, fanAlpha);
        b.drawLine(bx, by, w.boss.aimX + fanSpread, aimScreenY, 2.5, 1, 0.22, 0.22, fanAlpha);
      }
    }

    // Dual Choice Gates (with Mystery Cyber Blindbox & Padlock Chain Armor support!)
    for (const gp of w.gatePairs) {
      if (!gp.active) continue;
      for (const g of gp.gates) {
        if (g.collected) continue;
        this.renderSingleGate(g as ExtendedGateView, gp.y + oy, shakeX);
      }
    }

    // Barrels
    for (const br of w.barrels) {
      if (!br.active) continue;
      const bx = br.x + shakeX;
      const by = br.y + oy;
      b.drawSprite('shadow_oval', bx, by + 22, 46, 14);
      const spName = br.isTrial ? 'barrel_gold' : 'barrel_wood';
      const squash = br.hitFlash > 0 ? 1.13 : 1.0;
      const jitterX = br.hitFlash > 0 ? Math.sin(this.animTime * 90) * 3.5 : 0;
      // Zero-whitewash impact feedback on barrels too (elastic squash + jitter + impact spark)!
      b.drawSprite(spName, bx + jitterX, by, 48 * squash, 52 / squash, 0.5, 0.5, 0, 1, 1, 1, 1, 0);
      if (br.hitFlash > 0) {
        this.pushPropGlow('vfx_sparkle_4pt', bx + jitterX, by + 12, 22, 22, this.animTime * 16, 1.0, 0.94, 0.45, 0.92);
      }
      b.drawBitmapNumber(this.formatBitmapText(Math.ceil(br.hp)), bx, by + 2, 2.0, 1, 1, 1, 1, 'center');
      b.drawNineSlice(br.isTrial ? 'ui_btn_purple' : 'ui_panel_dark', bx - 56, by - 50, 112, 24, 6, 1.5);
      b.drawLabel(br.reward.label, bx, by - 38, 13, '#FDE047', 'center');
    }

    // Monsters (4-Tier Visual Scale Hierarchy: Splitlings vs Weak Fodder vs Standard vs Mutated Elites!)
    const frontShieldSp = this.resolveSprite('ui_front_shield', 'vfx_ice_ring');
    for (const rawM of w.monsters) {
      if (!rawM.active) continue;
      const m = rawM as ExtendedMonsterView;
      const trait = m.trait ?? 'none';
      const mx = m.x + shakeX;
      const my = m.y + oy;

      const isSplitling = Boolean(m.isSplitChild) || m.radius <= 12;
      const isMutatedElite =
        !isSplitling &&
        (m.radius >= 18 || trait === 'splitter' || trait === 'front_shield' || trait === 'treasure');
      const isWeakFodder = !isSplitling && !isMutatedElite && m.radius <= 15;
      const mobScale = isSplitling ? 0.82 : isWeakFodder ? 1.02 : isMutatedElite ? 1.26 : 1.1;

      if (isMutatedElite) {
        // Distinct imposing elite shadow + foreshortened elite ground indicator ring
        b.drawSprite('shadow_oval', mx, my + m.radius * 0.94, m.radius * 2.55, 14);
        const eliteRingSp =
          trait === 'front_shield' ? 'vfx_ice_ring' : trait === 'treasure' ? 'vfx_shield_ring' : 'vfx_fire_ring';
        const er = trait === 'front_shield' ? 0.25 : 1.0;
        const eg = trait === 'treasure' ? 0.88 : trait === 'front_shield' ? 0.92 : 0.35;
        const eb = trait === 'treasure' ? 0.2 : trait === 'front_shield' ? 1.0 : 0.55;
        b.drawSprite(
          eliteRingSp,
          mx,
          my + m.radius * 0.82,
          m.radius * 2.4,
          13,
          0.5,
          0.5,
          0,
          er,
          eg,
          eb,
          0.38
        );
      } else {
        const shW = isSplitling ? m.radius * 1.8 : isWeakFodder ? m.radius * 1.92 : m.radius * 2.1;
        const shH = isSplitling ? 7 : isWeakFodder ? 9 : 10;
        b.drawSprite('shadow_oval', mx, my + m.radius * 0.84, shW, shH);
      }

      if (trait === 'treasure') {
        const gPulse = 0.85 + 0.2 * Math.sin(this.animTime * 11 + m.id);
        this.pushPropGlow('vfx_glow_orb', mx, my, m.radius * 2.6 * gPulse, m.radius * 2.6 * gPulse, 0, 1.0, 0.88, 0.22, 0.65);
        const ang1 = this.animTime * 4.5 + m.id;
        this.pushPropGlow(
          'vfx_sparkle_4pt',
          mx + Math.cos(ang1) * (m.radius + 6),
          my - 6 + Math.sin(ang1) * 8,
          15,
          15,
          ang1,
          1.0,
          0.96,
          0.48,
          0.95
        );
        this.pushPropGlow(
          'vfx_sparkle_4pt',
          mx - Math.cos(ang1) * (m.radius * 0.7),
          my - m.radius - 6,
          13,
          13,
          -ang1,
          1.0,
          0.9,
          0.3,
          0.9
        );
      }

      const spKey = b.getFrame(`mob_${m.type}_${mobFrameBit}`)
        ? `mob_${m.type}_${mobFrameBit}`
        : b.getFrame(`mob_${m.type}_0`)
          ? `mob_${m.type}_0`
          : `mob_slime_${mobFrameBit}`;
      const fr = b.getFrame(spKey);
      if (fr) {
        const hitRatio = m.hitFlash > 0 ? Math.min(1, m.hitFlash / 0.12) : 0;
        const hitJitterX = hitRatio > 0 ? Math.sin(this.animTime * 96 + m.id * 3.1) * hitRatio * 3.2 : 0;
        const hitRecoilY = hitRatio > 0 ? -hitRatio * 3.4 : 0;
        const sq = hitRatio > 0 ? 1.0 + hitRatio * 0.16 : 1.0 + Math.sin(this.animTime * 9 + m.id) * 0.04;
        const chilled = m.chillTimer > 0;
        const isStealthCloaked = trait === 'stealth' && m.y < 265;
        if (trait === 'aura_shield') {
          const auraPulse = 0.94 + Math.sin(this.animTime * 6 + m.id) * 0.08;
          b.drawSprite('vfx_shield_ring', mx, my + 4, 240 * auraPulse, 240 * auraPulse, 0.5, 0.5, this.animTime * 1.1, 0.22, 0.92, 0.62, 0.24);
        }
        b.drawSprite(
          spKey,
          mx + hitJitterX,
          my + hitRecoilY,
          fr.w * mobScale * sq,
          (fr.h * mobScale) / sq,
          0.5,
          0.55,
          Math.sin(this.animTime * 8 + m.id) * (isMutatedElite ? 0.05 : 0.075),
          chilled ? 0.55 : isStealthCloaked ? 0.72 : 1,
          chilled ? 0.92 : isStealthCloaked ? 0.58 : 1,
          trait === 'treasure' && !chilled ? 0.72 : 1,
          isStealthCloaked ? 0.38 : 1,
          0
        );
        if (hitRatio > 0.12) {
          const sparkX = mx + hitJitterX * 1.4;
          const sparkY = my + m.radius * 0.34;
          const sparkSz = (16 + hitRatio * 8) * mobScale;
          this.pushPropGlow(
            'vfx_sparkle_4pt',
            sparkX,
            sparkY,
            sparkSz,
            sparkSz,
            this.animTime * 18 + m.id,
            1.0,
            0.94,
            0.55,
            0.92 * hitRatio
          );
        }
      }

      if (trait === 'front_shield' || trait === 'heavy_shield') {
        const isHeavy = trait === 'heavy_shield';
        const shY = my + m.radius * (isHeavy ? 0.64 : 0.6);
        const shW = Math.max(isHeavy ? 38 : 30, m.radius * (isHeavy ? 2.65 : 2.35));
        b.drawSprite(
          frontShieldSp,
          mx,
          shY,
          shW,
          isHeavy ? 17 : 14,
          0.5,
          0.5,
          0,
          isHeavy ? 0.65 : 0.35,
          isHeavy ? 0.85 : 0.95,
          1.0,
          0.96
        );
        this.pushPropGlow(
          'vfx_glow_orb',
          mx,
          shY,
          shW * 1.16,
          isHeavy ? 20 : 17,
          0,
          isHeavy ? 0.45 : 0.2,
          isHeavy ? 0.78 : 0.9,
          1.0,
          isHeavy ? 0.62 : 0.52
        );
      }

      if (m.laughTimer > 0) {
        const lPulse = 0.88 + Math.sin(this.animTime * 22 + m.id) * 0.16;
        this.pushPropGlow('vfx_glow_orb', mx, my, m.radius * 2.5 * lPulse, m.radius * 2.5 * lPulse, 0, 1.0, 0.86, 0.22, 0.62);
        b.drawLabel('哈!', mx + Math.sin(this.animTime * 24 + m.id) * 6, my - m.radius - 18, 15, '#FDE047');
      }

      if (m.dashState === 1) {
        // Flashing crimson lock-on sightline before high-speed lunge!
        const pulse = 0.55 + Math.sin(this.animTime * 36) * 0.35;
        b.setAdditive(true);
        b.drawLine(mx, my, m.aimX + shakeX, m.aimY + oy, 3, 1.0, 0.22, 0.28, pulse);
        b.drawSprite('vfx_fire_ring', mx, my, 46, 46, 0.5, 0.5, this.animTime * 10, 1.0, 0.25, 0.25, pulse);
        b.setAdditive(false);
        b.drawLabel('!', mx, my - m.radius - 16, 16, '#FF5252');
      }

      if (m.hp < m.maxHp || isMutatedElite) {
        const bw = isMutatedElite ? 38 : 30;
        const barTop = my - m.radius * (isMutatedElite ? 1.15 : 1.0) - 12;
        b.drawRect(mx - bw * 0.5, barTop, bw, 5, 0.08, 0.08, 0.12, 0.88);
        const pct = Math.max(0, m.hp / m.maxHp);
        b.drawRect(
          mx - bw * 0.5 + 1,
          barTop + 1,
          (bw - 2) * pct,
          3,
          trait === 'treasure' ? 1.0 : m.chillTimer > 0 ? 0.25 : trait === 'splitter' ? 0.92 : 1.0,
          trait === 'treasure' ? 0.86 : m.chillTimer > 0 ? 0.85 : trait === 'splitter' ? 0.38 : 0.32,
          trait === 'treasure' ? 0.2 : m.chillTimer > 0 ? 1.0 : trait === 'splitter' ? 0.85 : 0.32,
          1
        );
      }
    }

    // Boss (All 20 Bosses: 10 Enlarged Chapter Chieftains + 10 Grand Corrupted Dark Hero Overlords!)
    if (w.boss.active) {
      const bs = w.boss;
      const bCfg = ConfigRegistry.bundle.bosses[bs.bossId];
      const isDarkHero = bCfg.bossTier === 'dark_hero';
      const phaseScaleBoost = w.bossPhase === 4 ? 1.26 : w.bossPhase === 3 ? 1.2 : w.bossPhase === 2 ? 1.12 : 1.0;
      const targetSpan = Math.round(
        (isDarkHero ? Math.max(134, bs.radius * 2.22) : Math.max(114, bs.radius * 2.15)) * phaseScaleBoost
      );
      const bx = bs.x + shakeX;
      const groundBy = bs.y + oy;

      // v5.2 Cinematic Bespoke Boss Entrance Choreographies (12 Unique Dark Hero Entrances + Regular Sky-Slam!)
      let introDropX = 0;
      let introDropY = 0;
      let introAlpha = 1.0;
      let introScale = 1.0;
      let shadowScale = 1.0;
      if (this.bossIntro.active) {
        const elapsed = this.bossIntro.duration - this.bossIntro.timer;
        const showcase = BOSS_INTRO_SHOWCASE[bs.bossId];
        const choreo: BossIntroChoreo = showcase?.choreo ?? 'slam';
        const arriveDur = isDarkHero ? 1.15 : 0.62;
        const tA = Math.max(0, Math.min(1, elapsed / arriveDur));

        if (choreo === 'wukong_flash') {
          // 筋斗云三道残影闪现 + 金箍棒天降红金光柱劈地!
          if (elapsed < 0.72) {
            const dashIdx = Math.floor(elapsed / 0.24);
            introDropX = dashIdx === 0 ? -120 : dashIdx === 1 ? 120 : 0;
            introDropY = -120 * (1 - tA);
            introAlpha = 0.55;
            b.setAdditive(true);
            b.drawLine(bx - 120, groundBy - 40, bx + 120, groundBy - 10, 6, 1.0, 0.78, 0.16, 0.72);
            b.drawSprite('vfx_glow_orb', bx + introDropX, groundBy + introDropY, 96, 96, 0.5, 0.5, 0, 1.0, 0.65, 0.15, 0.65);
            b.setAdditive(false);
          } else if (elapsed < 1.25) {
            const pSlam = Math.min(1, (elapsed - 0.72) / 0.26);
            introDropY = -(1 - pSlam * pSlam) * 180;
            b.setAdditive(true);
            b.drawRect(bx - 22, 0, 44, groundBy + 60, 1.0, 0.75, 0.15, (1 - pSlam * 0.5) * 0.65);
            b.drawSprite('vfx_fire_ring', bx, groundBy + 24, 180 * pSlam + 40, 80 * pSlam + 20, 0.5, 0.5, this.animTime * 8, 1.0, 0.65, 0.12, 0.9);
            b.setAdditive(false);
          }
        } else if (choreo === 'mecha_orbit') {
          // 太空轨道尾焰空降 + 双肩炮台交叉红光激光扫屏!
          const easeIn = Math.min(1, tA * 1.4);
          introDropY = -(1 - easeIn * easeIn) * 260;
          b.setAdditive(true);
          if (easeIn < 0.95) {
            b.drawLine(bx, groundBy + introDropY, bx, -40, 34, 0.22, 0.88, 1.0, 0.62);
            b.drawLine(bx, groundBy + introDropY, bx, -40, 14, 1.0, 0.35, 0.45, 0.88);
          } else {
            const sw = Math.sin((elapsed - 0.8) * 6.5) * 140;
            b.drawLine(bx - 36, groundBy, ROAD_CENTER + sw, PLAYFIELD_H, 4, 1.0, 0.18, 0.32, 0.78);
            b.drawLine(bx + 36, groundBy, ROAD_CENTER - sw, PLAYFIELD_H, 4, 0.22, 0.92, 1.0, 0.78);
          }
          b.setAdditive(false);
        } else if (choreo === 'dragon_rift') {
          // 紫黑深渊裂隙撕裂 + 8字盘旋俯冲吐息震屏!
          b.setAdditive(true);
          const riftW = Math.sin(Math.min(1, elapsed / 1.4) * Math.PI) * 210;
          if (riftW > 8) {
            b.drawLine(bx - riftW * 0.5, groundBy - 35, bx + riftW * 0.5, groundBy - 25, 16, 0.55, 0.12, 0.92, 0.78);
            b.drawLine(bx - riftW * 0.4, groundBy - 35, bx + riftW * 0.4, groundBy - 25, 5, 0.28, 0.98, 0.65, 0.95);
          }
          b.setAdditive(false);
          if (tA < 1) {
            introDropX = Math.sin(tA * Math.PI * 2) * (1 - tA) * 115;
            introDropY = -(1 - tA) * 130;
            introScale = 0.55 + tA * 0.55;
          }
        } else if (choreo === 'cosmos_singularity') {
          // 暗星奇点坍缩 + 8颗星辰向心内爆 + 三重神环展开!
          const pColl = Math.min(1, elapsed / 0.85);
          b.setAdditive(true);
          for (let s = 0; s < 8; s++) {
            const sa = (s / 8) * Math.PI * 2 + elapsed * 4.5;
            const sr = (1 - pColl) * 185;
            b.drawSprite('vfx_sparkle_4pt', bx + Math.cos(sa) * sr, groundBy + Math.sin(sa) * sr, 24, 24, 0.5, 0.5, elapsed * 10, 0.95, 0.82, 1.0, 0.92);
          }
          b.drawSprite('vfx_ice_ring', bx, groundBy, 240 * (1.2 - pColl * 0.5), 240 * (1.2 - pColl * 0.5), 0.5, 0.5, -elapsed * 5, 0.78, 0.35, 1.0, 0.82);
          b.setAdditive(false);
          introScale = 0.25 + Math.min(1, pColl * 1.15) * 0.82;
          introAlpha = Math.min(1, pColl * 1.4);
        } else if (choreo === 'agent_snipers') {
          // 四道红外狙击线交叉锁定 + 墨镜蓝光瞬移现身!
          b.setAdditive(true);
          const conv = Math.min(1, elapsed / 0.9);
          for (let k = 0; k < 4; k++) {
            const ox2 = (k < 2 ? -1 : 1) * (220 * (1 - conv));
            const sx2 = k % 2 === 0 ? 12 : PLAYFIELD_W - 12;
            const sy2 = k < 2 ? 40 : 340;
            b.drawLine(sx2, sy2, bx + ox2, groundBy, 3, 1.0, 0.16, 0.26, 0.82);
          }
          b.setAdditive(false);
          introAlpha = elapsed < 0.72 ? (Math.floor(elapsed * 20) % 2 === 0 ? 0.35 : 0.08) : 1.0;
        } else if (choreo === 'wizard_rune' || choreo === 'pharaoh_storm' || choreo === 'astro_warp') {
          // 法阵雷电召唤 / 沙暴凝聚 / 星环跃迁
          const colR = choreo === 'pharaoh_storm' ? 1.0 : choreo === 'astro_warp' ? 0.35 : 0.75;
          const colG = choreo === 'pharaoh_storm' ? 0.82 : choreo === 'astro_warp' ? 0.88 : 0.32;
          const colB = choreo === 'pharaoh_storm' ? 0.22 : 1.0;
          b.setAdditive(true);
          b.drawSprite('vfx_shield_ring', bx, groundBy + 18, 220 * tA + 30, 110 * tA + 18, 0.5, 0.5, elapsed * 6, colR, colG, colB, 0.9);
          for (let k = 0; k < 6; k++) {
            const ka = (k / 6) * Math.PI * 2 + elapsed * 5;
            const kr = (1 - tA) * 140 + 24;
            b.drawSprite('vfx_lightning_mini', bx + Math.cos(ka) * kr, groundBy + Math.sin(ka) * kr * 0.6, 26, 26, 0.5, 0.5, elapsed * 12, colR, colG, colB, 0.85);
          }
          b.setAdditive(false);
          introScale = 0.4 + tA * 0.6;
          introAlpha = 0.3 + tA * 0.7;
        } else if (choreo === 'angel_feathers' || choreo === 'devil_fissure' || choreo === 'pirate_salvo' || choreo === 'chef_boil') {
          // 血羽旋落 / 熔岩地裂 / 舰炮齐鸣 / 毒锅双弹跳
          const easeIn = tA * tA;
          introDropY = choreo === 'devil_fissure' ? (1 - easeIn) * 80 : -(1 - easeIn) * 210;
          if (choreo === 'chef_boil' && elapsed > 0.65 && elapsed < 1.25) {
            introDropY = -Math.abs(Math.sin((elapsed - 0.65) * 11)) * 42;
          }
          b.setAdditive(true);
          b.drawSprite(
            'vfx_fire_ring',
            bx,
            groundBy + 24,
            190 * tA + 40,
            84 * tA + 20,
            0.5,
            0.5,
            elapsed * 5,
            1.0,
            choreo === 'pirate_salvo' ? 0.72 : 0.28,
            choreo === 'angel_feathers' ? 0.52 : 0.16,
            0.85
          );
          b.setAdditive(false);
        } else {
          // Classic Sky-Slam Drop for regular mutant chieftains
          if (elapsed < 0.55) {
            const t = Math.max(0, Math.min(1, elapsed / 0.55));
            const easeIn = t * t * t;
            introDropY = -(1 - easeIn) * 230;
            shadowScale = 0.35 + 0.65 * easeIn;
            const warnRingSz = targetSpan * (1.35 - 0.35 * easeIn);
            b.drawSprite('vfx_shield_ring', bx, groundBy + Math.round(targetSpan * 0.34), warnRingSz, warnRingSz * 0.42, 0.5, 0.5, this.animTime * 4, 1.0, 0.62, 0.24, 0.78);
          } else if (elapsed < 0.82) {
            const bounceT = (elapsed - 0.55) / 0.27;
            introDropY = Math.sin(bounceT * Math.PI) * 12;
          }
        }
        shadowScale = Math.max(0.35, Math.min(1.0, tA));
      }
      const bxDraw = bx + introDropX;
      const by = groundBy + introDropY;

      b.drawSprite(
        'shadow_oval',
        bx,
        groundBy + Math.round(targetSpan * 0.39),
        Math.round(targetSpan * 1.04 * shadowScale),
        Math.round((isDarkHero ? 30 : 25) * shadowScale)
      );

      this.enqueueBossPropGlows(bs.bossId, isDarkHero, bCfg.colorHex, bx, by, targetSpan);

      // v4.9 草原银胶带沉默: slap pixel silver duct tape right across Boss's mouth when silenced!
      if (w.bossSilenceTimer > 0 && b.getFrame('vfx_duct_tape')) {
        b.drawSprite('vfx_duct_tape', bx, by + 6, Math.round(targetSpan * 0.56), Math.round(targetSpan * 0.28), 0.5, 0.5, Math.sin(this.animTime * 18) * 0.08);
      }
      if (bs.phaseArmorTimer > 0) {
        const ap = 1 + Math.sin(this.animTime * 22) * 0.1;
        const armorSz = targetSpan * 1.32 * ap;
        b.drawSprite('vfx_shield_ring', bx, by + 4, armorSz, armorSz, 0.5, 0.5, -this.animTime * 5.2, 1.0, 0.85, 0.25, 0.94);
        this.pushPropGlow('vfx_glow_orb', bx, by + 4, armorSz * 1.15, armorSz * 1.15, 0, 0.35, 0.92, 1.0, 0.38);
      } else if (w.bossPhase >= 2 || bs.enraged) {
        const isP4 = w.bossPhase === 4;
        const isP3 = w.bossPhase === 3;
        const ep = 1 + Math.sin(this.animTime * (isP4 ? 22 : isP3 ? 18 : 14)) * 0.09;
        const ringSz = targetSpan * (isP4 ? 1.42 : isP3 ? 1.32 : 1.22) * ep;
        b.drawSprite(
          'vfx_fire_ring',
          bx,
          by + 6,
          ringSz,
          ringSz,
          0.5,
          0.5,
          this.animTime * (isP4 ? 6.5 : isP3 ? 5.2 : 3.8),
          1,
          isP4 ? 0.22 : isP3 ? 0.52 : 0.22,
          isP4 ? 0.92 : isP3 ? 0.14 : 0.48,
          0.95
        );
        if (w.bossPhase >= 2) {
          b.drawSprite(
            'vfx_shield_ring',
            bx,
            by + 4,
            ringSz * 1.14,
            ringSz * 1.14,
            0.5,
            0.5,
            -this.animTime * (isP4 ? 5.6 : 4.4),
            isP4 ? 1.0 : isP3 ? 1.0 : 0.95,
            isP4 ? 0.88 : isP3 ? 0.86 : 0.28,
            isP4 ? 0.28 : isP3 ? 0.2 : 0.92,
            0.82
          );
          if (isP4) {
            b.drawSprite(
              'vfx_ice_ring',
              bx,
              by + 4,
              ringSz * 1.26,
              ringSz * 1.26,
              0.5,
              0.5,
              this.animTime * 4.8,
              0.82,
              0.24,
              1.0,
              0.68
            );
          }
          this.pushPropGlow(
            'vfx_glow_orb',
            bx,
            by + 2,
            targetSpan * (isP4 ? 1.62 : 1.45),
            targetSpan * (isP4 ? 1.62 : 1.45),
            0,
            isP4 ? 0.95 : 1.0,
            isP4 ? 0.22 : isP3 ? 0.55 : 0.22,
            isP4 ? 1.0 : isP3 ? 0.15 : 0.68,
            isP4 ? 0.42 : 0.34
          );
        }
      }

      const bKey = this.resolveBossSprite(bs.bossId, mobFrameBit);
      const fr = b.getFrame(bKey);
      if (fr) {
        const hitRatio = bs.hitFlash > 0 ? Math.min(1, bs.hitFlash / 0.16) : 0;
        const hitJitterX = hitRatio > 0 ? Math.sin(this.animTime * 88) * hitRatio * 3.8 : 0;
        const hitRecoilY = hitRatio > 0 ? -hitRatio * 4.5 : 0;
        const chilled = bs.chillTimer > 0;
        const tintR = chilled ? 0.55 : 1.0;
        const tintG = chilled ? 0.92 : w.bossPhase === 4 ? 0.52 : w.bossPhase === 3 ? 0.62 : w.bossPhase === 2 ? 0.74 : bs.enraged && !isDarkHero ? 0.78 : 1.0;
        const tintB = chilled ? 1.0 : w.bossPhase === 4 ? 0.88 : w.bossPhase === 3 ? 0.58 : w.bossPhase === 2 ? 0.86 : bs.enraged && !isDarkHero ? 0.78 : 1.0;
        const maxSide = Math.max(1, fr.w, fr.h);
        const baseScale = targetSpan / maxSide;
        const breath = 1.0 + Math.sin(this.animTime * (bs.enraged ? 10.5 : 5.4)) * 0.03;
        const landSquash =
          this.bossIntro.active &&
          this.bossIntro.duration - this.bossIntro.timer >= 0.46 &&
          this.bossIntro.duration - this.bossIntro.timer < 0.72
            ? 1.14
            : 1.0;
        const drawW = fr.w * baseScale * (breath + hitRatio * 0.08) * landSquash * introScale;
        const drawH = ((fr.h * baseScale) / ((1 + hitRatio * 0.06) * landSquash)) * introScale;
        b.drawSprite(
          bKey,
          bxDraw + hitJitterX,
          by + hitRecoilY,
          drawW,
          drawH,
          0.5,
          0.55,
          Math.sin(this.animTime * 5.2) * 0.045,
          tintR,
          tintG,
          tintB,
          introAlpha,
          0
        );
        // Zero-whitewash kinetic impact sparks sizzling along the Boss's front edge!
        if (hitRatio > 0.1) {
          const sideSign = Math.sin(this.animTime * 42) >= 0 ? 1 : -1;
          const spX = bx + sideSign * (targetSpan * 0.16) + hitJitterX * 1.3;
          const spY = by + targetSpan * 0.24;
          const spSz = 24 + hitRatio * 14;
          this.pushPropGlow('vfx_sparkle_4pt', spX, spY, spSz, spSz, this.animTime * 16, 1.0, 0.94, 0.45, 0.96 * hitRatio);
          this.pushPropGlow(
            'vfx_glow_orb',
            spX,
            spY,
            spSz * 1.15,
            spSz * 1.15,
            0,
            1.0,
            0.78,
            0.25,
            0.42 * hitRatio
          );
        }
      }
    }

    // Boss Defeated Multi-Stage Explosion & 16-Piece Real Pixel-Sprite Shatter Animation (ALL Bosses!)
    if (this.bossDeathFx.active) {
      const df = this.bossDeathFx;
      const elapsed = df.duration - df.timer;
      if (!df.shattered) {
        // Phase 1 (0.00s..0.72s): Boss swells & violently trembles with crackling golden/crimson fissure sparks
        const buildT = Math.min(1, elapsed / 0.72);
        const bx = df.x + shakeX + Math.sin(this.animTime * 95) * (4 + buildT * 6);
        const by = df.y + shakeY + Math.cos(this.animTime * 82) * (3 + buildT * 4);
        const swell = 1.0 + buildT * 0.22 + Math.sin(this.animTime * 42) * 0.05;
        const fr = b.getFrame(df.spriteKey);
        if (fr) {
          const maxSide = Math.max(1, fr.w, fr.h);
          const sc = (df.targetSpan / maxSide) * swell;
          b.drawSprite(
            df.spriteKey,
            bx,
            by,
            fr.w * sc,
            fr.h * sc,
            0.5,
            0.55,
            Math.sin(this.animTime * 48) * (0.1 + buildT * 0.18),
            1.0,
            1.0 - buildT * 0.25,
            1.0 - buildT * 0.35,
            1.0,
            0
          );
        }
        // Crackling energy core & spark stars erupting from fractures (without washing sprite white!)
        this.pushPropGlow(
          'vfx_glow_orb',
          bx,
          by,
          df.targetSpan * (0.65 + buildT * 0.8),
          df.targetSpan * (0.65 + buildT * 0.8),
          0,
          df.isDarkHero ? 0.95 : 1.0,
          df.isDarkHero ? 0.45 : 0.72,
          df.isDarkHero ? 1.0 : 0.2,
          0.42 + buildT * 0.38
        );
        for (let s = 0; s < 4; s++) {
          const a = this.animTime * 9 + s * 1.57;
          const r = df.targetSpan * (0.28 + buildT * 0.22);
          this.pushPropGlow(
            'vfx_sparkle_4pt',
            bx + Math.cos(a) * r,
            by + Math.sin(a) * r,
            24 + buildT * 18,
            24 + buildT * 18,
            this.animTime * 14 + s,
            1.0,
            0.94,
            0.45,
            0.95
          );
        }
      } else {
        // Phase 2 (0.72s..1.85s): 16 REAL sliced Boss sprite chunks flying & spinning outward under gravity!
        const postT = Math.min(1, (elapsed - 0.72) / 1.13);
        for (const sh of this.bossShards) {
          if (!sh.active) continue;
          const a = Math.min(1, (sh.life / sh.maxLife) * 1.45);
          b.drawSpriteSubRect(
            df.spriteKey,
            sh.subX0,
            sh.subY0,
            sh.subX1,
            sh.subY1,
            sh.x + shakeX,
            sh.y + shakeY,
            sh.w,
            sh.h,
            sh.rot,
            1,
            1,
            1,
            a,
            0
          );
        }
        // Expanding glowing victory flash during breathing buffer (victory banner renders on topmost overlay layer in renderFrame!)
        if (postT < 0.35) {
          const flashA = (1 - postT / 0.35) * 0.42;
          this.pushPropGlow('vfx_glow_orb', df.x, df.y, df.targetSpan * 2.8, df.targetSpan * 2.8, 0, 1.0, 0.92, 0.45, flashA);
        }
      }
    }

    // Full-Screen AAA 16-Bit Plasma Lasers (Armored Screen-Edge Emitter, Tightening Lock-On Rails & Multi-Layer Rippling Beam!)
    const emitterSp = this.resolveSprite('vfx_laser_emitter', 'ui_panel_dark');
    const beamSp = this.resolveSprite('vfx_laser_beam', 'vfx_glow_orb');
    for (const eh of w.enemyHazards) {
      if (!eh.active) continue;
      if (eh.telegraphTimer > 0) {
        const prog = Math.max(0, Math.min(1, 1 - eh.telegraphTimer / Math.max(0.05, eh.maxTelegraph)));
        const pulse = 0.6 + Math.sin(this.animTime * 36) * 0.35;
        const slideIn = Math.min(1, prog * 3.2);
        if (eh.kind === 'laser_col') {
          const lx = eh.x + shakeX;
          const emitY = this.topHudY + 56 * slideIn - 18;
          const halfW = eh.width * 0.5;
          const lockHalfW = halfW * (1 - prog * 0.72);
          // Subtle danger corridor wash (soft, never a crude opaque red block!)
          b.drawRect(lx - halfW, emitY, eh.width, this.viewH - emitY, 0.88, 0.08, 0.22, 0.08 + prog * 0.14);
          // Converging twin lock-on targeting rails + scrolling dashed caution ticks
          b.setAdditive(true);
          b.drawLine(lx - halfW, emitY, lx - halfW, this.viewH, 1.5, 1.0, 0.28, 0.42, 0.52);
          b.drawLine(lx + halfW, emitY, lx + halfW, this.viewH, 1.5, 1.0, 0.28, 0.42, 0.52);
          b.drawLine(lx - lockHalfW, emitY + 12, lx - lockHalfW, this.viewH, 2.2, 1.0, 0.82, 0.32, 0.78 * pulse);
          b.drawLine(lx + lockHalfW, emitY + 12, lx + lockHalfW, this.viewH, 2.2, 1.0, 0.82, 0.32, 0.78 * pulse);
          const dashOff = (this.animTime * 220) % 44;
          for (let dy = emitY + 24 + dashOff; dy < this.viewH; dy += 44) {
            b.drawLine(lx, dy, lx, dy + 16, 2 + prog * 2, 1.0, 0.92, 0.55, 0.55 * pulse);
          }
          // Spinning muzzle charge orb at the armored emitter aperture
          const chargeR = 16 + prog * 32;
          b.drawSprite('vfx_shield_ring', lx, emitY + 14, chargeR, chargeR, 0.5, 0.5, this.animTime * 10, 1.0, 0.32, 0.48, 0.85);
          b.drawSprite('vfx_glow_orb', lx, emitY + 14, chargeR * 1.25, chargeR * 1.25, 0.5, 0.5, 0, 1.0, 0.85, 0.38, 0.55 + prog * 0.4);
          b.setAdditive(false);
          // Armored 16-bit orbital plasma emitter mounted cleanly at top edge!
          b.drawSprite(emitterSp, lx, emitY, Math.max(48, eh.width * 0.9), 34);
          b.drawLabel('!', lx, emitY + 34, 18, '#FDE047');
        } else if (eh.kind === 'laser_row') {
          const ly = eh.y + oy + shakeY;
          const halfW = eh.width * 0.5;
          const lockHalfW = halfW * (1 - prog * 0.72);
          const emitX0 = 18 * slideIn - 4;
          const emitX1 = this.viewW - 18 * slideIn + 4;
          b.drawRect(emitX0, ly - halfW, emitX1 - emitX0, eh.width, 0.88, 0.08, 0.22, 0.08 + prog * 0.14);
          b.setAdditive(true);
          b.drawLine(emitX0, ly - halfW, emitX1, ly - halfW, 1.5, 1.0, 0.28, 0.42, 0.52);
          b.drawLine(emitX0, ly + halfW, emitX1, ly + halfW, 1.5, 1.0, 0.28, 0.42, 0.52);
          b.drawLine(emitX0 + 12, ly - lockHalfW, emitX1 - 12, ly - lockHalfW, 2.2, 1.0, 0.82, 0.32, 0.78 * pulse);
          b.drawLine(emitX0 + 12, ly + lockHalfW, emitX1 - 12, ly + lockHalfW, 2.2, 1.0, 0.82, 0.32, 0.78 * pulse);
          const chargeR = 14 + prog * 28;
          b.drawSprite('vfx_glow_orb', emitX0 + 14, ly, chargeR, chargeR, 0.5, 0.5, 0, 1.0, 0.85, 0.38, 0.65 + prog * 0.3);
          b.drawSprite('vfx_glow_orb', emitX1 - 14, ly, chargeR, chargeR, 0.5, 0.5, 0, 1.0, 0.85, 0.38, 0.65 + prog * 0.3);
          b.setAdditive(false);
          b.drawSprite(emitterSp, emitX0, ly, Math.max(44, eh.width * 0.9), 30, 0.5, 0.5, -Math.PI * 0.5);
          b.drawSprite(emitterSp, emitX1, ly, Math.max(44, eh.width * 0.9), 30, 0.5, 0.5, Math.PI * 0.5);
        } else {
          const rx = eh.x + shakeX;
          const ry = eh.y + oy + shakeY;
          const d = eh.radius * 2;
          b.setAdditive(true);
          b.drawSprite('vfx_fire_ring', rx, ry, d, d, 0.5, 0.5, this.animTime * 7, 1.0, 0.22, 0.28, 0.78);
          b.drawSprite('vfx_glow_orb', rx, ry, d * (0.2 + prog * 0.8), d * (0.2 + prog * 0.8), 0.5, 0.5, 0, 1.0, 0.3, 0.18, 0.34 + prog * 0.34);
          b.setAdditive(false);
        }
      } else {
        const activeFade = Math.min(1, eh.activeTimer / Math.max(0.05, eh.maxActive * 0.38));
        const throb = 0.92 + 0.14 * Math.sin(this.animTime * 58);
        const segLen = 96;
        const beamScroll = (this.animTime * 920) % segLen;
        if (eh.kind === 'laser_col') {
          const lx = eh.x + shakeX;
          const emitY = this.topHudY + 38;
          const beamW = eh.width * 1.48 * throb * (0.45 + 0.55 * activeFade);
          b.setAdditive(true);
          // Tiled scrolling 16-bit animated plasma beam sheath + rippling core!
          for (let sy = emitY - segLen + beamScroll; sy < this.viewH + segLen; sy += segLen) {
            b.drawSprite(beamSp, lx, sy + segLen * 0.5, beamW, segLen + 4, 0.5, 0.5, 0, 1, 1, 1, 0.96 * activeFade);
          }
          // Traveling horizontal plasma shockwave rings racing down the beam!
          const ringOff = (this.animTime * 540) % 130;
          for (let ry = emitY + ringOff; ry < this.viewH; ry += 130) {
            b.drawSprite('vfx_shield_ring', lx, ry, beamW * 1.12, 24, 0.5, 0.5, 0, 1.0, 0.75, 0.88, 0.78 * activeFade);
          }
          // Intense muzzle plasma flare at emitter nozzle!
          b.drawSprite('vfx_glow_orb', lx, emitY + 14, beamW * 1.5, beamW * 1.2, 0.5, 0.5, 0, 1.0, 0.88, 0.62, 0.92 * activeFade);
          b.drawSprite('vfx_sparkle_4pt', lx, emitY + 16, beamW * 1.35, beamW * 1.35, 0.5, 0.5, this.animTime * 18, 1.0, 0.96, 0.85, 0.95 * activeFade);
          b.setAdditive(false);
          b.drawSprite(emitterSp, lx, emitY - 4, Math.max(48, eh.width * 0.9), 34);
        } else if (eh.kind === 'laser_row') {
          const ly = eh.y + oy + shakeY;
          const emitX0 = 14;
          const emitX1 = this.viewW - 14;
          const beamW = eh.width * 1.48 * throb * (0.45 + 0.55 * activeFade);
          b.setAdditive(true);
          // Rotated 90-degree scrolling 16-bit plasma beam across the entire width!
          for (let sx = emitX0 - segLen + beamScroll; sx < emitX1 + segLen; sx += segLen) {
            b.drawSprite(beamSp, sx + segLen * 0.5, ly, beamW, segLen + 4, 0.5, 0.5, Math.PI * 0.5, 1, 1, 1, 0.96 * activeFade);
          }
          const ringOff = (this.animTime * 540) % 110;
          for (let rx = emitX0 + ringOff; rx < emitX1; rx += 110) {
            b.drawSprite('vfx_shield_ring', rx, ly, 22, beamW * 1.12, 0.5, 0.5, 0, 1.0, 0.75, 0.88, 0.78 * activeFade);
          }
          b.drawSprite('vfx_glow_orb', emitX0 + 12, ly, beamW * 1.25, beamW * 1.25, 0.5, 0.5, 0, 1.0, 0.88, 0.62, 0.9 * activeFade);
          b.drawSprite('vfx_glow_orb', emitX1 - 12, ly, beamW * 1.25, beamW * 1.25, 0.5, 0.5, 0, 1.0, 0.88, 0.62, 0.9 * activeFade);
          b.setAdditive(false);
          b.drawSprite(emitterSp, emitX0 - 4, ly, Math.max(44, eh.width * 0.9), 30, 0.5, 0.5, -Math.PI * 0.5);
          b.drawSprite(emitterSp, emitX1 + 4, ly, Math.max(44, eh.width * 0.9), 30, 0.5, 0.5, Math.PI * 0.5);
        } else {
          const rx = eh.x + shakeX;
          const ry = eh.y + oy + shakeY;
          const d = eh.radius * 2.25;
          b.setAdditive(true);
          b.drawSprite('vfx_fire_ring', rx, ry, d, d, 0.5, 0.5, this.animTime * 14, 1.0, 0.55, 0.18, 0.96 * activeFade);
          b.drawSprite('vfx_glow_orb', rx, ry, d * 0.85, d * 0.85, 0.5, 0.5, 0, 1.0, 0.88, 0.42, 0.85 * activeFade);
          b.setAdditive(false);
        }
      }
    }

    // Player Bullets (Wave A: toned-down additive trail alpha 0.30..0.38 so enemy projectiles stay 100% crisp!)
    // Pass A: Crisp Additive Energy Wakes / Laser Streaks behind projectiles
    b.setAdditive(true);
    for (const bul of w.bullets) {
      if (!bul.active) continue;
      const bx = bul.x + shakeX;
      const by = bul.y + oy;
      const spd = Math.hypot(bul.vx, bul.vy) || 540;
      const nx = bul.vx / spd;
      const ny = bul.vy / spd;
      const k = bul.kind;
      const tier = bul.ascTier || 0;
      const tW = tier === 3 ? 1.48 : tier === 2 ? 1.3 : tier === 1 ? 1.16 : 1.0;
      const tLen = tier === 3 ? 1.36 : tier === 2 ? 1.22 : tier === 1 ? 1.12 : 1.0;
      if (k === 'wukong') {
        b.drawLine(bx, by, bx - nx * 22 * tLen, by - ny * 22 * tLen, 8.5 * tW, 1.0, 0.72, 0.14, 0.3);
        b.drawSprite('vfx_glow_orb', bx, by + 2, 28 * tW, 18 * tW, 0.5, 0.5, 0, 1.0, 0.84, 0.22, 0.32);
      } else if (k === 'agent') {
        b.drawLine(bx, by - 4, bx - nx * 30 * tLen, by - ny * 30 * tLen, 4.2 * tW, 0.2, 0.92, 1.0, 0.38);
        b.drawLine(bx, by - 4, bx - nx * 18 * tLen, by - ny * 18 * tLen, 2.0 * tW, 0.92, 0.98, 1.0, 0.48);
      } else if (k === 'dj') {
        const waveP = 1 + 0.18 * Math.sin(this.animTime * 28 + bul.y * 0.08);
        b.drawSprite('vfx_glow_orb', bx, by, 24 * waveP * tW, 16 * waveP * tW, 0.5, 0.5, 0, 0.95, 0.28, 0.88, 0.3);
      } else if (k === 'devil' || k === 'dino' || k === 'abyss_dragon') {
        b.drawLine(bx, by, bx - nx * 22 * tLen, by - ny * 22 * tLen, 7 * tW, 1.0, 0.42, 0.12, 0.34);
        b.drawSprite('vfx_glow_orb', bx, by, 22 * tW, 22 * tW, 0.5, 0.5, 0, 1.0, 0.55, 0.16, 0.3);
      } else if (k === 'thor' || k === 'wizard' || k === 'astro' || k === 'cosmos_god' || k === 'neko_astro') {
        const isGoldBlue = k === 'cosmos_god' || k === 'thor';
        b.drawLine(bx, by, bx - nx * 22 * tLen, by - ny * 22 * tLen, 5.2 * tW, isGoldBlue ? 0.35 : 0.72, isGoldBlue ? 0.88 : 0.45, 1.0, 0.34);
        b.drawSprite('vfx_glow_orb', bx, by, 21 * tW, 21 * tW, 0.5, 0.5, 0, isGoldBlue ? 0.45 : 0.78, isGoldBlue ? 0.92 : 0.52, 1.0, 0.28);
      } else if (k === 'reaper' || k === 'pharaoh') {
        const isReap = k === 'reaper';
        b.drawSprite('vfx_glow_orb', bx, by, 26 * tW, 26 * tW, 0.5, 0.5, 0, isReap ? 0.78 : 1.0, isReap ? 0.26 : 0.85, isReap ? 1.0 : 0.22, 0.32);
      } else if (k === 'caishen' || k === 'angel' || k === 'kungfu') {
        b.drawLine(bx, by, bx - nx * 16 * tLen, by - ny * 16 * tLen, 4.8 * tW, 1.0, 0.88, 0.28, 0.32);
      } else if (k === 'mecha' || k === 'pirate' || k === 'chef') {
        b.drawLine(bx, by, bx - nx * 16 * tLen, by - ny * 16 * tLen, 4.5 * tW, 1.0, 0.58, 0.22, 0.32);
      } else {
        b.drawLine(bx, by, bx - nx * 12 * tLen, by - ny * 12 * tLen, 3.2 * tW, 1.0, 0.92, 0.48, tier >= 1 ? 0.34 : 0.26);
      }
      if (tier >= 2) {
        const [lr, lg, lb] = HERO_ASCENSION_LOOK[k].rgb;
        b.drawSprite('vfx_sparkle_4pt', bx - nx * 10, by - ny * 10, tier === 3 ? 14 : 10, tier === 3 ? 14 : 10, 0.5, 0.5, this.animTime * 12, lr, lg, lb, tier === 3 ? 0.54 : 0.38);
      }
    }
    b.setAdditive(false);

    // Pass B: Crisp Pixel-Art Projectile Sprites with Bespoke Rotation / Spin / Pulse / Tier Scale
    for (const bul of w.bullets) {
      if (!bul.active) continue;
      const k = bul.kind;
      const tier = bul.ascTier || 0;
      const tierBulBoost = tier === 3 ? 1.18 : tier === 2 ? 1.1 : tier === 1 ? 1.04 : 1.0;
      const isSpinner = k === 'pharaoh' || k === 'reaper' || k === 'kungfu' || k === 'thor';
      const baseRot = bul.vx !== 0 || bul.vy > 0 ? Math.atan2(bul.vx, -bul.vy) : 0;
      const rot = isSpinner ? this.animTime * (k === 'reaper' ? -18 : 16) : baseRot;
      const pKey = this.resolveSprite(`proj_${k}`, 'proj_basic');
      const fr = b.getFrame(pKey);
      if (fr) {
        const sc =
          (k === 'wukong'
            ? 1.38
            : k === 'dj'
              ? 1.28 + 0.12 * Math.sin(this.animTime * 28 + bul.y * 0.08)
              : k === 'reaper' || k === 'cosmos_god' || k === 'abyss_dragon'
                ? 1.32
                : 1.25) * tierBulBoost;
        b.drawSprite(pKey, bul.x + shakeX, bul.y + oy, fr.w * sc, fr.h * sc, 0.5, 0.5, rot);
      }
    }

    // Magnetic Coins (crisp spinning 16-bit gold coins!), XP Gems & Smoke Puffs
    for (const d of this.dropPool) {
      if (!d.active) continue;
      if (d.sprite === 'vfx_coin') {
        const sp = Math.floor(this.animTime * 9 + d.x) % 3 === 0 ? this.resolveSprite('prop_coin_flip', 'vfx_coin') : 'vfx_coin';
        b.drawSprite(sp, d.x, d.y, 18, 18);
      } else {
        b.drawSprite(d.sprite, d.x, d.y, 14, 14);
      }
    }
    for (const p of this.puffPool) {
      if (!p.active) continue;
      const stage = Math.min(2, Math.floor((1 - p.life / p.maxLife) * 3));
      b.drawSprite(`vfx_puff_${stage}`, p.x, p.y, 20 * p.scale, 20 * p.scale);
    }

    // TOP PRIORITY COMBAT LAYER (Wave A B-07): Enemy & Boss Projectiles ABOVE player bullets & smoke!
    for (const bp of w.bossProjectiles) {
      if (!bp.active) continue;
      const px = bp.x + shakeX;
      const py = bp.y + oy;
      if (bp.kind === 'homing') {
        const ang = Math.atan2(bp.vy, bp.vx);
        const tailX = px - Math.cos(ang) * 16;
        const tailY = py - Math.sin(ang) * 16;
        b.setAdditive(true);
        b.drawLine(tailX, tailY, px, py, 5, 1.0, 0.14, 0.45, 0.78);
        b.drawSprite('vfx_glow_orb', px, py, 24, 24, 0.5, 0.5, 0, 1.0, 0.18, 0.52, 0.55);
        b.setAdditive(false);
        b.drawSprite(this.resolveSprite('proj_enemy_homing', 'proj_boss'), px, py, 20, 20, 0.5, 0.5, ang - Math.PI * 0.5);
      } else if (bp.kind === 'spiral') {
        b.drawSprite(this.resolveSprite('proj_enemy_spiral', 'proj_boss'), px, py, 18, 18, 0.5, 0.5, this.animTime * 11);
      } else if (bp.kind === 'spore') {
        b.drawSprite(this.resolveSprite('proj_enemy_spore', 'proj_boss'), px, py, 17, 17, 0.5, 0.5, -this.animTime * 9);
      } else if (bp.kind === 'heavy' || bp.damage >= 2) {
        const pulseH = 1 + 0.08 * Math.sin(this.animTime * 18 + bp.x);
        b.setAdditive(true);
        b.drawSprite('vfx_glow_orb', px, py, 30 * pulseH, 30 * pulseH, 0.5, 0.5, 0, 1.0, 0.14, 0.34, 0.6);
        b.setAdditive(false);
        b.drawSprite(this.resolveSprite('proj_enemy_heavy', 'proj_boss'), px, py, 24 * pulseH, 24 * pulseH, 0.5, 0.5, this.animTime * 6);
      } else {
        b.drawSprite('proj_boss', px, py, 18, 18, 0.5, 0.5, this.animTime * 8);
      }
    }

    // Overload Evolution Golden Aura + Overdrive Aura + Holy Shield
    const overloadMult = calcOverloadDamageMult(w.totalFrogCount, w.frogs.length);
    if (overloadMult > 1.01 || w.overdriveTimer > 0) {
      b.drawSprite(
        w.overdriveTimer > 0 ? 'vfx_fire_ring' : 'vfx_shield_ring',
        sqX,
        sqY + 4,
        122,
        122,
        0.5,
        0.5,
        -this.animTime * 3.0,
        1.0,
        0.82,
        0.2,
        w.overdriveTimer > 0 ? 0.72 : 0.45
      );
    }
    if (w.shieldCharges > 0) {
      const sp = 1 + Math.sin(this.animTime * 6) * 0.04;
      b.drawSprite('vfx_shield_ring', sqX, sqY + 2, 108 * sp, 108 * sp, 0.5, 0.5, this.animTime * 1.8);
    }

    // v4.9.3 护体金萝卜飞轮 (Orbiting Milk-Egg Blades)
    if (w.orbitBladeCount > 0) {
      const count = w.orbitBladeCount;
      const orbSp = b.getFrame('ult_rare_beam_0') ? 'ult_rare_beam_0' : 'vfx_glow_orb';
      for (let k = 0; k < count; k++) {
        const ang = w.orbitAngle + (k / count) * Math.PI * 2;
        const bx = sqX + Math.cos(ang) * 78;
        const by = sqY + Math.sin(ang) * 78 * 0.82;
        this.pushPropGlow('vfx_glow_orb', bx, by, 34, 34, 0, 1.0, 0.86, 0.24, 0.62);
        b.drawSprite(orbSp, bx, by, 24, 24, 0.5, 0.5, ang * 2.2);
      }
    }

    // Wave A 3C: Crisp Center Core Hitbox Ring + Invulnerability Blink Feedback!
    b.drawSprite('vfx_shield_ring', sqX, sqY + 6, 30, 18, 0.5, 0.5, 0, 0.32, 0.96, 1.0, 0.42);
    const invulnBlinkSkip = w.invulnTimer > 0 && Math.floor(this.animTime * 22) % 2 === 0;
    if (w.invulnTimer > 0) {
      b.drawSprite('vfx_shield_ring', sqX, sqY + 2, 114, 114, 0.5, 0.5, -this.animTime * 7, 1.0, 0.92, 0.42, 0.72);
    }

    // Lively 5-Frame Animated Authentic Naiwa Squad (All 20 Heroes + In-Run ★2 Gold / ★3 Legend Star Evolution Aura!)
    if (!invulnBlinkSkip) {
      for (let i = 0; i < w.frogs.length; i++) {
        const f = w.frogs[i];
        const fx = sqX + f.offsetX;
        const fy = sqY + f.offsetY;
        const tierScale = f.tier === 3 ? 1.0 : f.tier === 2 ? 0.94 : 0.88;
        if (f.tier >= 2) {
          const tp = 0.88 + 0.12 * Math.sin(this.animTime * 8 + i);
          if (f.tier === 3) {
            this.pushPropGlow('vfx_shield_ring', fx, fy + 8, 46 * tp, 24 * tp, this.animTime * 3.5, 0.35, 0.96, 1.0, 0.72);
            this.pushPropGlow('vfx_glow_orb', fx, fy + 2, 48 * tp, 48 * tp, 0, 1.0, 0.86, 0.22, 0.36);
          } else {
            this.pushPropGlow('vfx_glow_orb', fx, fy + 6, 40 * tp, 24 * tp, 0, 1.0, 0.84, 0.18, 0.42);
          }
        }
        const headTopY = this.drawAnimatedNaiwa(
          f.type,
          fx,
          fy,
          tierScale,
          i * 0.85,
          f.recoil,
          this.squadVelX,
          this.squadVelY
        );
        if (f.tier === 2) {
          this.drawPixelIcon('ui_star', fx, Math.round(headTopY - 7), 11);
        } else if (f.tier === 3) {
          const sy3 = Math.round(headTopY - 7);
          this.drawPixelIcon('ui_star', fx - 6, sy3, 11);
          this.drawPixelIcon('ui_star', fx + 6, sy3, 11);
        }
      }
    }

    // Batched Additive VFX Pass
    b.setAdditive(true);
    this.flushPropGlows(true);
    for (const mz of this.muzzlePool) {
      if (mz.active) b.drawSprite('vfx_muzzle', mz.x, mz.y, 18, 18, 0.5, 0.5, this.animTime * 20);
    }
    for (const rg of this.ringPool) {
      if (!rg.active) continue;
      const t = 1 - rg.life / rg.maxLife;
      const sz = rg.maxSize * (0.25 + 0.75 * t);
      b.drawSprite(rg.sprite, rg.x, rg.y, sz, sz, 0.5, 0.5, 0, 1, 1, 1, 1 - t);
    }
    for (const ac of this.arcPool) {
      if (!ac.active) continue;
      const mx = (ac.x1 + ac.x2) * 0.5 + Math.sin(this.animTime * 60) * 10;
      const my = (ac.y1 + ac.y2) * 0.5;
      b.drawLine(ac.x1, ac.y1, mx, my, 4, 0.85, 0.45, 1.0, 0.9);
      b.drawLine(mx, my, ac.x2, ac.y2, 4, 0.85, 0.45, 1.0, 0.9);
      b.drawLine(ac.x1, ac.y1, mx, my, 1.8, 1, 1, 1, 1);
      b.drawLine(mx, my, ac.x2, ac.y2, 1.8, 1, 1, 1, 1);
    }
    b.setAdditive(false);

    // Outlined Pixel Bitmap Damage Numbers
    for (const fn of this.floatPool) {
      if (!fn.active) continue;
      const a = Math.min(1, (fn.life / fn.maxLife) * 1.5);
      const sc = fn.isCrit ? 2.2 : 1.65;
      b.drawBitmapNumber(fn.text, fn.x, fn.y, sc, fn.r, fn.g, fn.b, a, 'center');
    }

    // Interactive In-Battle Onboarding Guides (Steps 1 & 2)
    this.renderBattleOnboardingGuides(sqX, sqY, oy);

    // Epic Animated Naiwa Meme Ultimate Cut-In & Freeze Field Overlay
    this.renderUltimateMemeOverlay();
  }

  /**
   * v5.4.0 零糊屏实体化战场大招演出：
   * 1. 彻底取消全屏黑幕/定身PPT/大面积色块污染！改为左上角 0.65s 轻巧滑入像素特写徽章条（不挡走位与弹幕）；
   * 2. 逐个按真实物理坐标渲染 CombatWorld.ultEntities 中的全部 8 类战场实体（弹反金弹、扩散声波环、四记重拳、
   *    锁头狙击准星+审判雷光、冰锥落点+冰矛、轨道金萝卜陨石、3座倒计时嘲讽黄金土堆、6只追咬小土拨鼠）！
   */
  private renderUltimateMemeOverlay(): void {
    const b = this.batcher;
    const extW = this.getExtWorld();
    const freezeTimer = extW.memeUltFreezeTimer ?? 0;
    const cutinTimer = extW.memeUltCutinTimer ?? 0;
    const ultEntities = this.world.ultEntities;

    let hasEntity = false;
    for (let i = 0; i < ultEntities.length; i++) {
      if (ultEntities[i].active) {
        hasEntity = true;
        break;
      }
    }
    if (freezeTimer <= 0 && cutinTimer <= 0 && !hasEntity) return;

    const ultId = extW.activeUltimateId ?? this.save.selectedUltimate ?? 'laugh';
    const def = ULTIMATE_MEME_DEFS[ultId] ?? ULTIMATE_MEME_DEFS.laugh;
    const t = this.animTime;
    const oy = this.playOffsetY;

    // Ultra-clean subtle frost border shimmer ONLY on road edges during freeze/slow (ZERO full-screen fog pollution!)
    if (freezeTimer > 0) {
      const edgeA = Math.min(0.42, 0.14 + freezeTimer * 0.08);
      b.drawRect(ROAD_LEFT - 2, oy, 4, PLAYFIELD_H, 0.28, 0.88, 1.0, edgeA);
      b.drawRect(ROAD_RIGHT - 2, oy, 4, PLAYFIELD_H, 0.28, 0.88, 1.0, edgeA);
    }

    // 1. Render REAL Physical Battlefield Ultimate Entities at exact 60Hz coordinates!
    for (let i = 0; i < ultEntities.length; i++) {
      const ue = ultEntities[i];
      if (!ue.active || ue.delay > 0) continue;
      const ux = ue.x;
      const uy = ue.y + oy;

      if (ue.kind === 'sonic_wave') {
        // Marmot Scream Acoustic Wave: expanding golden ring + 6 radial screaming soundwave arcs!
        const p = 1 - Math.max(0, ue.timer) / Math.max(0.01, ue.maxTimer);
        const alpha = Math.sin(Math.min(1, p) * Math.PI) * 0.92;
        const d = ue.radius * 2;
        const arcSp = this.resolveSprite('vfx_sonic_arc', 'vfx_shield_ring');
        b.setAdditive(true);
        b.drawSprite('vfx_shield_ring', ux, uy, d, d * 0.86, 0.5, 0.5, t * 4, 1.0, 0.88, 0.2, alpha * 0.72);
        for (let ai = 0; ai < 6; ai++) {
          const ang = (ai / 6) * Math.PI * 2 + p * 0.7;
          const ax = ux + Math.cos(ang) * ue.radius * 0.94;
          const ay = uy + Math.sin(ang) * ue.radius * 0.82;
          b.drawSprite(arcSp, ax, ay, 36 + p * 16, 18 + p * 8, 0.5, 0.5, ang + Math.PI * 0.5, 1.0, 0.92, 0.35, alpha);
        }
        b.setAdditive(false);
      } else if (ue.kind === 'reflected_orb') {
        b.setAdditive(true);
        b.drawLine(ux - ue.vx * 0.04, uy - ue.vy * 0.04, ux, uy, 6, 1.0, 0.88, 0.22, 0.88);
        b.drawSprite('vfx_glow_orb', ux, uy, 28, 28, 0.5, 0.5, 0, 1.0, 0.92, 0.28, 0.95);
        b.drawSprite('vfx_sparkle_4pt', ux, uy, 16, 16, 0.5, 0.5, t * 12, 1.0, 1.0, 0.82, 0.98);
        b.setAdditive(false);
      } else if (ue.kind === 'giant_fist') {
        // Marmot Burrow-Dash Punch: blazing Marmot Paw shockwave trail + punch sprite!
        const fIdx = Math.floor(t * 14 + i) % 4;
        const fSp = this.resolveSprite(`ult_boxing_${fIdx}`, 'ult_boxing');
        const pawSp = this.resolveSprite('vfx_marmot_paw', 'vfx_fire_ring');
        b.setAdditive(true);
        b.drawLine(ux, uy + 58, ux, uy - 12, 14, 1.0, 0.42, 0.14, 0.72);
        b.drawSprite(pawSp, ux, uy - 20, 44, 44, 0.5, 0.5, Math.sin(t * 18 + i) * 0.16, 1.0, 0.78, 0.24, 0.92);
        b.drawSprite(pawSp, ux, uy + 24, 34, 34, 0.5, 0.5, 0, 1.0, 0.52, 0.14, 0.58);
        b.drawSprite('vfx_fire_ring', ux, uy - 14, 86, 46, 0.5, 0.5, t * 10, 1.0, 0.62, 0.16, 0.82);
        b.setAdditive(false);
        b.drawSprite(fSp, ux, uy, 64, 64, 0.5, 0.5, Math.sin(t * 28 + i) * 0.12);
      } else if (ue.kind === 'sniper_lock') {
        if (ue.phase === 0) {
          // Crisp locking crosshair directly on Boss/Elite target (zero clutter!)
          const p = 1 - Math.max(0, ue.timer) / Math.max(0.01, ue.maxTimer);
          const r = 34 - p * 12;
          b.drawLine(ux - r, uy, ux - r * 0.4, uy, 3, 0.96, 0.24, 0.65, 0.95);
          b.drawLine(ux + r * 0.4, uy, ux + r, uy, 3, 0.96, 0.24, 0.65, 0.95);
          b.drawLine(ux, uy - r, ux, uy - r * 0.4, 3, 0.96, 0.24, 0.65, 0.95);
          b.drawLine(ux, uy + r * 0.4, ux, uy + r, 3, 0.96, 0.24, 0.65, 0.95);
          b.setAdditive(true);
          b.drawSprite('vfx_shield_ring', ux, uy, r * 2.1, r * 2.1, 0.5, 0.5, t * 7, 0.85, 0.35, 1.0, 0.85);
          b.setAdditive(false);
        } else {
          // Razor-sharp vertical judgment bolt striking target!
          const fa = Math.max(0, ue.timer / 0.16);
          b.setAdditive(true);
          b.drawLine(ux, oy, ux, uy, 14 * fa + 2, 0.78, 0.28, 1.0, 0.9 * fa);
          b.drawLine(ux, oy, ux, uy, 5 * fa + 1, 0.92, 0.98, 1.0, fa);
          b.drawSprite('vfx_lightning_mini', ux, uy, 48, 48, 0.5, 0.5, t * 20, 0.9, 0.72, 1.0, fa);
          b.setAdditive(false);
        }
      } else if (ue.kind === 'icicle_drop') {
        const tx = ue.targetX;
        const ty = ue.targetY + oy;
        if (ue.phase === 0) {
          // Crisp tiny ground frost target + falling crystal icicle spear
          b.setAdditive(true);
          b.drawSprite('vfx_ice_ring', tx, ty, 38, 22, 0.5, 0.5, t * 6, 0.32, 0.94, 1.0, 0.76);
          b.drawLine(ux, uy - 24, ux, uy + 14, 7, 0.36, 0.94, 1.0, 0.95);
          b.drawLine(ux, uy - 18, ux, uy + 14, 3, 0.92, 0.98, 1.0, 1.0);
          b.setAdditive(false);
        } else {
          const fa = Math.max(0, ue.timer / 0.14);
          b.setAdditive(true);
          b.drawSprite('vfx_ice_ring', tx, ty, 78, 52, 0.5, 0.5, t * 8, 0.42, 0.96, 1.0, fa);
          b.setAdditive(false);
        }
      } else if (ue.kind === 'egg_meteor') {
        // Rainbow Golden Carrot Meteor: golden carrot shower burst on impact!
        const tx = ue.targetX;
        const ty = ue.targetY + oy;
        if (ue.phase === 0) {
          const p = 1 - Math.max(0, ue.timer) / Math.max(0.01, ue.maxTimer);
          const fIdx = Math.floor(t * 10 + i) % 4;
          const eggSp = this.resolveSprite(`ult_rare_beam_${fIdx}`, 'ult_rare_beam');
          b.setAdditive(true);
          b.drawSprite('vfx_fire_ring', tx, ty, 64 * (1.2 - p * 0.4), 34 * (1.2 - p * 0.4), 0.5, 0.5, t * 9, 1.0, 0.58, 0.22, 0.85);
          b.drawLine(ux + 28, uy - 64, ux, uy, 12, 1.0, 0.78, 0.25, 0.8);
          b.setAdditive(false);
          b.drawSprite(eggSp, ux, uy, 56, 56, 0.5, 0.5, p * 4.2);
        } else {
          const fa = Math.max(0, ue.timer / 0.22);
          const prog = 1 - fa;
          const carSp = this.resolveSprite('vfx_carrot_spark', 'vfx_sparkle_4pt');
          b.setAdditive(true);
          b.drawSprite('vfx_fire_ring', tx, ty, 130 * (1.25 - fa * 0.4), 100 * (1.25 - fa * 0.4), 0.5, 0.5, t * 10, 1.0, 0.62, 0.22, fa);
          b.setAdditive(false);
          for (let ci = 0; ci < 5; ci++) {
            const ang = (ci / 5) * Math.PI * 2 + i * 0.8;
            const dist = 16 + prog * 48;
            b.drawSprite(carSp, tx + Math.cos(ang) * dist, ty + Math.sin(ang) * dist * 0.72, 18, 22, 0.5, 0.5, ang + prog * 4, 1, 1, 1, Math.min(1, fa * 1.4));
          }
        }
      } else if (ue.kind === 'taunt_totem') {
        const fIdx = Math.floor(t * 9 + i) % 4;
        const tSp = this.resolveSprite(`ult_naishi_${fIdx}`, 'ult_naishi');
        const urgent = ue.timer < 0.75;
        const hop = Math.abs(Math.sin(t * (urgent ? 18 : 10) + i * 1.3)) * (urgent ? 10 : 6);
        b.drawSprite('shadow_oval', ux, uy + 20, 44, 12, 0.5, 0.5, 0, 1, 1, 1, 0.65);
        b.drawSprite('vfx_puff_1', ux - 18, uy + 14, 22, 22, 0.5, 0.5, t * 4, 1, 1, 1, 0.52);
        b.drawSprite('vfx_puff_1', ux + 18, uy + 14, 22, 22, 0.5, 0.5, -t * 4, 1, 1, 1, 0.52);
        b.setAdditive(true);
        b.drawSprite('vfx_fire_ring', ux, uy + 14, 78 + Math.sin(t * 10) * 8, 38, 0.5, 0.5, t * 3, 1.0, urgent ? 0.28 : 0.78, 0.14, 0.72);
        b.setAdditive(false);
        b.drawSprite(tSp, ux, uy - hop, 56, 56, 0.5, 0.5, Math.sin(t * 9 + i) * 0.1);
        const secLeft = Math.max(1, Math.ceil(ue.timer));
        b.drawNineSlice(urgent ? 'ui_btn_red' : 'ui_panel_dark', ux - 14, uy - 44 - hop, 28, 20, 6, 1.5);
        b.drawLabel(`${secLeft}`, ux, uy - 34 - hop, 13, urgent ? '#FFFFFF' : '#FDE047');
      } else if (ue.kind === 'milk_rat') {
        const fIdx = Math.floor(t * 15 + i) % 4;
        const rSp = this.resolveSprite(`ult_naishu_${fIdx}`, 'ult_naishu');
        const hop = Math.abs(Math.sin(t * 20 + i)) * 7;
        const flipRot = Math.max(-0.28, Math.min(0.28, ue.vx * 0.0008));
        // Prairie sprint dust puff behind charging baby marmots!
        b.drawSprite('vfx_puff_1', ux - ue.vx * 0.03, uy + 10 - ue.vy * 0.03, 20, 20, 0.5, 0.5, t * 8 + i, 1, 1, 1, 0.56);
        b.drawSprite('shadow_oval', ux, uy + 16, 28, 8, 0.5, 0.5, 0, 1, 1, 1, 0.55);
        b.drawSprite(rSp, ux, uy - hop, 44, 44, 0.5, 0.5, flipRot);
      } else if (ue.kind === 'balloon_chariot') {
        // Super-Weapon Evo ⑦: 16-Bit 流动气球冲锋战车！
        const rumble = Math.sin(t * 28 + i) * 2.0;
        b.setAdditive(true);
        b.drawSprite('vfx_glow_orb', ux, uy + 34, 54, 78, 0.5, 0.5, 0, 1.0, 0.62, 0.16, 0.65);
        b.drawSprite('vfx_fire_ring', ux, uy - 12, 82, 42, 0.5, 0.5, t * 8, 1.0, 0.84, 0.22, 0.72);
        b.setAdditive(false);
        b.drawSprite('shadow_oval', ux, uy + 24, 66, 18, 0.5, 0.5, 0, 1, 1, 1, 0.65);
        b.drawSprite(this.resolveSprite('prop_balloon_chariot', 'hero_caishen_0'), ux + rumble * 0.4, uy, 72, 62);
      } else if (ue.kind === 'lunar_tide') {
        // Super-Weapon Evo ⑧: 地洞星环引力黑洞（修复死键名！）
        const frac = Math.max(0, Math.min(1, ue.timer / Math.max(0.1, ue.maxTimer)));
        const swirlR = ue.maxRadius * (0.72 + 0.32 * frac);
        const portalSp = this.resolveSprite('vfx_portal_ring', 'vfx_shield_ring');
        b.setAdditive(true);
        b.drawSprite(portalSp, ux, uy, swirlR * 1.9, swirlR * 1.9, 0.5, 0.5, t * 4.5, 0.58, 0.34, 1.0, 0.78);
        b.drawSprite(portalSp, ux, uy, swirlR * 1.15, swirlR * 1.15, 0.5, 0.5, -t * 6.8, 0.22, 0.88, 1.0, 0.86);
        b.drawSprite('vfx_glow_orb', ux, uy, 88, 88, 0.5, 0.5, 0, 1.0, 0.88, 0.32, 0.65);
        b.setAdditive(false);
        b.drawSprite(this.resolveSprite('ult_rare_beam_0', 'hero_astro_0'), ux, uy, 46, 46, 0.5, 0.5, Math.sin(t * 5) * 0.14);
      }
    }

    // 2. Dramatic 1.35s Arcade Meme Close-Up Cut-In (full comedic punch + live non-blocking battlefield!)
    if (cutinTimer > 0) {
      const maxT = Math.max(0.8, extW.memeUltMaxTimer ?? 1.35);
      const elapsed = Math.max(0, maxT - cutinTimer);
      const p = Math.min(1, elapsed / maxT);
      const enterT = Math.min(1, elapsed / 0.14);
      const enterEase = 1 - Math.pow(1 - enterT, 3);
      const exitAlpha = p > 0.8 ? Math.max(0, 1 - (p - 0.8) / 0.2) : 1;
      const stripAlpha = Math.min(1, enterT * 1.4) * exitAlpha;

      // Accent RGB from def.accentHex
      const hex = parseInt(def.accentHex.slice(1), 16) || 0xfde047;
      const ar = ((hex >> 16) & 255) / 255;
      const ag = ((hex >> 8) & 255) / 255;
      const ab = (hex & 255) / 255;

      // Keep cut-in in upper-middle cinema band so player can ALWAYS still see & steer squad at bottom!
      const stripH = 192;
      const stripY = Math.round(this.viewH * 0.27);
      const centerY = stripY + stripH * 0.5;
      const openH = Math.max(8, Math.round(stripH * enterEase));
      const openY = Math.round(centerY - openH * 0.5);

      // Subtle dramatic dim band & vibrant speedline cinema bar
      b.drawRect(0, 0, this.viewW, this.viewH, 0.02, 0.03, 0.08, 0.34 * stripAlpha);
      b.drawRect(0, openY, this.viewW, openH, 0.06, 0.07, 0.14, 0.9 * stripAlpha);
      // Scrolling arcade speedlines across the cut-in strip
      for (let li = 0; li < 7; li++) {
        const ly = openY + 14 + ((li * 26) % Math.max(20, openH - 22));
        const lw = 76 + (li % 3) * 52;
        const speed = 640 + (li % 4) * 180;
        const lx = ((elapsed * speed + li * 97) % (this.viewW + lw)) - lw;
        b.drawRect(lx, ly, lw, li % 2 === 0 ? 4 : 2, ar, ag, ab, (0.28 + (li % 2) * 0.16) * stripAlpha);
      }
      // Crisp top & bottom glowing cinema borders
      b.drawRect(0, openY, this.viewW, 4, ar, ag, ab, 0.98 * stripAlpha);
      b.drawRect(0, openY + openH - 4, this.viewW, 4, ar, ag, ab, 0.98 * stripAlpha);
      b.drawRect(0, openY + 4, this.viewW, 2, 1, 1, 1, 0.55 * stripAlpha);
      b.drawRect(0, openY + openH - 6, this.viewW, 2, 1, 1, 1, 0.55 * stripAlpha);

      // Per-ultimate bespoke comedy close-up motion!
      const gifRate = ultId === 'glance' || ultId === 'stare' ? 4.2 : ultId === 'naishu' ? 14 : 9.5;
      const gifFrameIdx = Math.floor(elapsed * gifRate) % 4;
      const spKey = this.resolveSprite(`${def.spriteKey}_${gifFrameIdx}`, this.resolveSprite(def.spriteKey, 'hero_basic_0'));

      let picX = 114 + (1 - enterEase) * -130;
      let picY = centerY + 2;
      let picW = 166;
      let picH = 166;
      let picRot = 0;

      if (ultId === 'laugh') {
        // 捧腹大笑：夸张上下震动 + 弹性缩放笑抖
        const shake = Math.sin(elapsed * 34);
        picY += Math.abs(shake) * -11;
        const sc = 1.04 + 0.12 * Math.abs(shake);
        picW = Math.round(166 * sc);
        picH = Math.round(166 * sc);
        picRot = shake * 0.13;
      } else if (ultId === 'boxing') {
        // 地洞猛冲·土拨拳：左右马步冲拳横移
        const thrust = Math.sin(elapsed * 26);
        picX += thrust * 18;
        picRot = thrust * 0.14;
      } else if (ultId === 'glance') {
        // 惊鸿一瞥：经典三连阶梯死鱼眼怼脸逼近！
        const step = elapsed < 0.36 ? 0 : elapsed < 0.72 ? 1 : 2;
        const zoom = step === 0 ? 0.92 : step === 1 ? 1.18 : 1.42;
        picW = Math.round(164 * zoom);
        picH = Math.round(164 * zoom);
        picX += step * 10;
        picRot = step === 2 ? -0.05 : 0;
      } else if (ultId === 'stare') {
        // 抱胸审视：冰蓝冷压缓慢放大
        const zoom = 0.94 + p * 0.36;
        picW = Math.round(166 * zoom);
        picH = Math.round(166 * zoom);
      } else if (ultId === 'rare_beam') {
        // 彩虹金萝卜陨石：彩虹光晕弹跳升空怼脸
        const hop = Math.abs(Math.sin(elapsed * 16)) * 16;
        picY -= hop;
        const sc = 1.02 + 0.1 * Math.sin(elapsed * 18);
        picW = Math.round(168 * sc);
        picH = Math.round(168 * sc);
        picRot = Math.sin(elapsed * 14) * 0.16;
      } else if (ultId === 'naishi') {
        // 黄金土堆·地洞炸弹：天降砸下弹性压扁
        const dropT = Math.min(1, elapsed / 0.22);
        const dropOff = (1 - dropT) * (1 - dropT) * -110;
        const squash = dropT >= 1 ? Math.sin((elapsed - 0.22) * 24) * Math.exp(-(elapsed - 0.22) * 3.5) * 0.2 : 0;
        picY += dropOff;
        picW = Math.round(164 * (1 + squash));
        picH = Math.round(164 * (1 - squash));
      } else if (ultId === 'naishu') {
        // 土拨鼠旋风：高速左右鬼畜摇摆
        const wig = Math.sin(elapsed * 38);
        picX += wig * 14;
        picY += Math.abs(wig) * -8;
        picRot = wig * 0.22;
      }

      // Radiant backdrop aura behind the giant animated pixel meme close-up
      b.setAdditive(true);
      b.drawSprite('vfx_glow_orb', picX, picY, 210, 210, 0.5, 0.5, 0, ar, ag, ab, 0.72 * stripAlpha);
      b.drawSprite('vfx_shield_ring', picX, picY, 178, 178, 0.5, 0.5, elapsed * 5.2, ar, ag, ab, 0.55 * stripAlpha);
      b.setAdditive(false);

      // Giant crisp 4-frame animated pixel meme close-up!
      b.drawSprite(spKey, picX, picY, picW, picH, 0.5, 0.5, picRot, 1, 1, 1, exitAlpha);

      // Right-side bold arcade callout card (name + Lv + iconic shout)
      const textX = Math.round(210 + (1 - enterEase) * 140);
      const ultLv = getUltimateLevel(this.save, ultId);
      b.drawNineSlice('ui_btn_gold', textX, centerY - 62, 118, 24, 5, 1.5, 1, 1, 1, exitAlpha);
      b.drawLabel(`表情包大招 Lv.${ultLv}`, textX + 59, centerY - 50, 13, '#181425', 'center', exitAlpha, 2, 112);

      b.drawLabel(def.name, textX, centerY - 14, 24, def.accentHex, 'left', exitAlpha, 4, 224);
      b.drawRect(textX, centerY + 6, 214, 2, ar, ag, ab, 0.85 * exitAlpha);
      b.drawLabel(def.shout, textX, centerY + 28, 16, '#FFF9DB', 'left', exitAlpha, 3, 224);
      b.drawLabel(def.tag, textX, centerY + 54, 13, '#94A3B8', 'left', exitAlpha, 2, 224);
    }
  }

  private enqueueBossPropGlows(
    bossId: BossId,
    isDarkHero: boolean,
    colorHex: string,
    bx: number,
    by: number,
    span: number
  ): void {
    const b = this.batcher;
    const pulseA = 1 + Math.sin(this.animTime * 8) * 0.08;

    if (!isDarkHero) {
      const hexVal = parseInt(colorHex.slice(1), 16) || 0x22c55e;
      const cr = ((hexVal >> 16) & 255) / 255;
      const cg = ((hexVal >> 8) & 255) / 255;
      const cb = (hexVal & 255) / 255;

      const isFireTheme = bossId === 'mutant_lava' || bossId === 'mutant_glutton' || bossId === 'mutant_armor';
      const isIceTechTheme = bossId === 'mutant_golem' || bossId === 'mutant_starship';
      const ringSp = isFireTheme ? 'vfx_fire_ring' : isIceTechTheme ? 'vfx_ice_ring' : 'vfx_shield_ring';

      // Foreshortened warlord ground aura ring underneath + rotating back aura ring
      b.drawSprite(
        ringSp,
        bx,
        by + span * 0.31,
        span * 1.14 * pulseA,
        span * 0.46 * pulseA,
        0.5,
        0.5,
        0,
        cr,
        cg,
        cb,
        0.8
      );
      b.drawSprite(
        ringSp,
        bx,
        by + 4,
        span * 1.06 * pulseA,
        span * 1.06 * pulseA,
        0.5,
        0.5,
        this.animTime * 1.9,
        cr,
        cg,
        cb,
        0.48
      );

      // Core warlord back-glow + orbiting warlord sparks
      this.pushPropGlow('vfx_glow_orb', bx, by - 4, span * 0.92 * pulseA, span * 0.92 * pulseA, 0, cr, cg, cb, 0.52);
      const orbAng = this.animTime * 3.4;
      const rx = span * 0.48;
      const ry = span * 0.22;
      this.pushPropGlow(
        'vfx_sparkle_4pt',
        bx + Math.cos(orbAng) * rx,
        by + 6 + Math.sin(orbAng) * ry,
        19,
        19,
        orbAng * 2,
        Math.min(1, cr + 0.25),
        Math.min(1, cg + 0.25),
        Math.min(1, cb + 0.25),
        0.92
      );
      this.pushPropGlow(
        'vfx_sparkle_4pt',
        bx - Math.cos(orbAng) * rx,
        by - 8 - Math.sin(orbAng) * ry,
        17,
        17,
        -orbAng * 2,
        1.0,
        0.94,
        0.55,
        0.86
      );

      // Bespoke thematic accents across all 10 Chieftains
      if (bossId === 'mutant_lava' || bossId === 'mutant_glutton') {
        this.pushPropGlow('vfx_flame_wisp', bx - span * 0.3, by - 14, 24, 34 * pulseA, -0.18, 1.0, 0.72, 0.22, 0.92);
        this.pushPropGlow('vfx_flame_wisp', bx + span * 0.3, by - 14, 24, 34 * pulseA, 0.18, 1.0, 0.52, 0.14, 0.9);
      } else if (bossId === 'mutant_starship' || bossId === 'mutant_golem') {
        const snap = Math.floor(this.animTime * 14) * 1.57;
        this.pushPropGlow('vfx_lightning_mini', bx - span * 0.32, by - 10, 24, 24, snap, cr, Math.min(1, cg + 0.2), 1.0, 0.9);
        this.pushPropGlow('vfx_flame_wisp', bx + span * 0.32, by - 10, 20, 28 * pulseA, 0.28, cr, cg, 1.0, 0.86);
      } else if (bossId === 'mutant_mummy' || bossId === 'mutant_shroom') {
        this.pushPropGlow('vfx_halo_glow', bx, by - span * 0.36, 52 * pulseA, 20 * pulseA, 0, cr, cg, cb, 0.88);
      } else {
        // mutant_slime, mutant_armor, mutant_anchor, mutant_ape
        this.pushPropGlow('vfx_glow_orb', bx - span * 0.28, by - 12, 34 * pulseA, 34 * pulseA, 0, cr, cg, cb, 0.72);
        this.pushPropGlow('vfx_glow_orb', bx + span * 0.28, by - 12, 34 * pulseA, 34 * pulseA, 0, cr, cg, cb, 0.72);
      }
      return;
    }

    // Pixel-calibrated F1 Dark Corrupted Marmot Boss VFX across ALL 12 Dark Bosses (verified against dark_boss_vfx_grid.png!)
    const sc = span / 126;
    if (bossId === 'dark_angel') {
      b.drawSprite('vfx_shield_ring', bx, by + 6, 148 * sc * pulseA, 148 * sc * pulseA, 0.5, 0.5, this.animTime * 1.8, 1.0, 0.22, 0.42, 0.84);
      this.pushPropGlow('vfx_halo_glow', bx, by - 49 * sc, 54 * sc * pulseA, 22 * sc * pulseA, 0, 1.0, 0.24, 0.42, 0.92);
      this.pushPropGlow('vfx_glow_orb', bx + 34 * sc, by - 6 * sc, 42 * sc * pulseA, 42 * sc * pulseA, 0, 1.0, 0.32, 0.48, 0.82);
      this.pushPropGlow('vfx_sparkle_4pt', bx - 46 * sc, by - 14 * sc + Math.sin(this.animTime * 5) * 8, 22 * sc, 22 * sc, this.animTime * 3, 1.0, 0.35, 0.52, 0.92);
      this.pushPropGlow('vfx_sparkle_4pt', bx + 46 * sc, by - 14 * sc - Math.sin(this.animTime * 5) * 8, 22 * sc, 22 * sc, -this.animTime * 3, 1.0, 0.82, 0.3, 0.92);
    } else if (bossId === 'dark_devil') {
      // Right-hand blazing pitchfork (+40*sc, -16*sc) + twin devil horns (-12/-44, +12/-44)
      b.drawSprite('vfx_fire_ring', bx, by + 8, 154 * sc * pulseA, 154 * sc * pulseA, 0.5, 0.5, -this.animTime * 3.0, 1.0, 0.48, 0.12, 0.88);
      this.pushPropGlow('vfx_glow_orb', bx + 40 * sc, by - 16 * sc, 64 * sc * pulseA, 64 * sc * pulseA, 0, 1.0, 0.45, 0.1, 0.85);
      this.pushPropGlow('vfx_flame_wisp', bx + 40 * sc, by - 24 * sc, 28 * sc, 38 * sc * pulseA, 0.12, 1.0, 0.88, 0.3, 0.96);
      this.pushPropGlow('vfx_flame_wisp', bx - 12 * sc, by - 46 * sc, 15 * sc, 22 * sc, -0.22, 1.0, 0.55, 0.15, 0.86);
      this.pushPropGlow('vfx_flame_wisp', bx + 12 * sc, by - 46 * sc, 15 * sc, 22 * sc, 0.22, 1.0, 0.55, 0.15, 0.86);
    } else if (bossId === 'dark_wukong') {
      // Centered headband (0, -40*sc) + true diagonal staff tips (+44*sc, -12*sc) & (-36*sc, +18*sc)
      b.drawSprite('vfx_fire_ring', bx, by + 6, 152 * sc * pulseA, 152 * sc * pulseA, 0.5, 0.5, this.animTime * 2.8, 0.78, 0.32, 1.0, 0.86);
      this.pushPropGlow('vfx_halo_glow', bx, by - 40 * sc, 54 * sc * pulseA, 20 * sc * pulseA, 0, 1.0, 0.42, 0.88, 0.92);
      this.pushPropGlow('vfx_glow_orb', bx + 44 * sc, by - 12 * sc, 50 * sc * pulseA, 50 * sc * pulseA, 0, 0.76, 0.38, 1.0, 0.88);
      this.pushPropGlow('vfx_glow_orb', bx - 36 * sc, by + 18 * sc, 44 * sc * pulseA, 44 * sc * pulseA, 0, 1.0, 0.68, 0.2, 0.84);
    } else if (bossId === 'dark_chef') {
      // Left toxic wok flames (-42*sc, -24*sc) + right glowing spatula (+42*sc, -30*sc)
      b.drawSprite('vfx_fire_ring', bx, by + 8, 150 * sc * pulseA, 150 * sc * pulseA, 0.5, 0.5, -this.animTime * 2.4, 0.42, 0.96, 0.24, 0.86);
      this.pushPropGlow('vfx_flame_wisp', bx - 42 * sc, by - 24 * sc, 28 * sc, 38 * sc * pulseA, -0.15, 0.58, 1.0, 0.28, 0.94);
      this.pushPropGlow('vfx_glow_orb', bx - 42 * sc, by - 18 * sc, 52 * sc * pulseA, 44 * sc * pulseA, 0, 0.32, 0.92, 0.18, 0.72);
      this.pushPropGlow('vfx_sparkle_4pt', bx + 42 * sc, by - 30 * sc, 24 * sc, 24 * sc, this.animTime * 5, 0.72, 1.0, 0.48, 0.94);
    } else if (bossId === 'dark_agent') {
      // Right-facing cyan SMG muzzle (+34*sc, -2*sc) + crimson shades glint (+4*sc, -26*sc)
      b.drawSprite('vfx_ice_ring', bx, by + 6, 146 * sc, 146 * sc, 0.5, 0.5, this.animTime * 2.6, 0.15, 0.92, 1.0, 0.82);
      this.pushPropGlow('vfx_glow_orb', bx + 34 * sc, by - 2 * sc, 48 * sc * pulseA, 48 * sc * pulseA, 0, 0.15, 0.9, 1.0, 0.86);
      this.pushPropGlow('vfx_lightning_mini', bx + 36 * sc, by - 2 * sc, 26 * sc, 26 * sc, Math.floor(this.animTime * 16) * 1.57, 0.2, 0.95, 1.0, 0.9);
      this.pushPropGlow('vfx_sparkle_4pt', bx + 4 * sc, by - 26 * sc, 22 * sc, 16 * sc, 0, 1.0, 0.14, 0.36, 0.95);
    } else if (bossId === 'dark_pirate') {
      // Right-facing blunderbuss cannon (+42*sc, -2*sc) + eyepatch crimson glint (+14*sc, -26*sc)
      b.drawSprite('vfx_shield_ring', bx, by + 6, 152 * sc * pulseA, 152 * sc * pulseA, 0.5, 0.5, -this.animTime * 2.1, 0.25, 0.88, 0.92, 0.84);
      this.pushPropGlow('vfx_glow_orb', bx + 42 * sc, by - 2 * sc, 54 * sc * pulseA, 54 * sc * pulseA, 0, 0.25, 0.92, 0.96, 0.86);
      this.pushPropGlow('vfx_sparkle_4pt', bx + 14 * sc, by - 26 * sc, 22 * sc, 18 * sc, this.animTime * 6, 1.0, 0.2, 0.34, 0.95);
    } else if (bossId === 'dark_pharaoh') {
      // Right-hand golden Ankh (+40*sc, -18*sc) + cobra crown (0, -42*sc)
      b.drawSprite('vfx_shield_ring', bx, by + 6, 154 * sc * pulseA, 154 * sc * pulseA, 0.5, 0.5, this.animTime * 2.3, 1.0, 0.78, 0.18, 0.88);
      this.pushPropGlow('vfx_halo_glow', bx + 40 * sc, by - 18 * sc, 46 * sc * pulseA, 46 * sc * pulseA, this.animTime * 3, 1.0, 0.86, 0.24, 0.92);
      this.pushPropGlow('vfx_glow_orb', bx, by - 42 * sc, 48 * sc * pulseA, 30 * sc * pulseA, 0, 1.0, 0.82, 0.2, 0.82);
    } else if (bossId === 'dark_astro') {
      // Right-facing void blaster (+30*sc, -2*sc) + helmet rim (0, -34*sc) + orbiting satellite
      b.drawSprite('vfx_ice_ring', bx, by + 6, 156 * sc * pulseA, 156 * sc * pulseA, 0.5, 0.5, -this.animTime * 2.9, 0.68, 0.38, 1.0, 0.88);
      this.pushPropGlow('vfx_glow_orb', bx + 30 * sc, by - 2 * sc, 54 * sc * pulseA, 54 * sc * pulseA, 0, 0.62, 0.32, 1.0, 0.82);
      this.pushPropGlow('vfx_halo_glow', bx, by - 34 * sc, 48 * sc * pulseA, 22 * sc * pulseA, 0, 0.45, 0.92, 1.0, 0.76);
      const orbA = this.animTime * 3.8;
      this.pushPropGlow('vfx_sparkle_4pt', bx + Math.cos(orbA) * 56 * sc, by + Math.sin(orbA) * 26 * sc, 22 * sc, 22 * sc, -orbA, 0.38, 0.96, 1.0, 0.95);
    } else if (bossId === 'dark_mecha') {
      // Crimson chest core (0, +6*sc) + V-fin (0, -44*sc) + shoulder thrusters (-38/-12, +38/-12)
      b.drawSprite('vfx_fire_ring', bx, by + 6, 160 * sc * pulseA, 160 * sc * pulseA, 0.5, 0.5, this.animTime * 3.5, 1.0, 0.18, 0.38, 0.9);
      this.pushPropGlow('vfx_glow_orb', bx, by + 6 * sc, 52 * sc * pulseA, 52 * sc * pulseA, 0, 1.0, 0.25, 0.35, 0.92);
      this.pushPropGlow('vfx_sparkle_4pt', bx, by - 44 * sc, 28 * sc, 22 * sc, 0, 1.0, 0.84, 0.28, 0.94 * pulseA);
      this.pushPropGlow('vfx_flame_wisp', bx - 38 * sc, by - 12 * sc, 24 * sc, 34 * sc * pulseA, -0.3, 1.0, 0.22, 0.42, 0.94);
      this.pushPropGlow('vfx_flame_wisp', bx + 38 * sc, by - 12 * sc, 24 * sc, 34 * sc * pulseA, 0.3, 1.0, 0.22, 0.42, 0.94);
    } else if (bossId === 'dark_abyss_dragon') {
      // Dedicated Dark Abyss Dragon Marmot Boss: right-hand crimson trident (+44*sc, -26*sc) + twin horns (-14/-44, +12/-44)
      b.drawSprite('vfx_fire_ring', bx, by + 6, 164 * sc * pulseA, 164 * sc * pulseA, 0.5, 0.5, -this.animTime * 3.2, 0.96, 0.18, 0.38, 0.9);
      this.pushPropGlow('vfx_glow_orb', bx + 44 * sc, by - 26 * sc, 62 * sc * pulseA, 62 * sc * pulseA, 0, 1.0, 0.24, 0.32, 0.88);
      this.pushPropGlow('vfx_flame_wisp', bx + 44 * sc, by - 34 * sc, 26 * sc, 38 * sc * pulseA, 0.22, 1.0, 0.48, 0.18, 0.96);
      this.pushPropGlow('vfx_sparkle_4pt', bx - 14 * sc, by - 44 * sc, 20 * sc, 20 * sc, this.animTime * 4, 1.0, 0.32, 0.45, 0.92);
      this.pushPropGlow('vfx_sparkle_4pt', bx + 12 * sc, by - 44 * sc, 20 * sc, 20 * sc, -this.animTime * 4, 0.82, 0.32, 1.0, 0.92);
    } else if (bossId === 'dark_cosmos_god') {
      // Dedicated Dark Cosmos God Marmot Boss: galactic halo (0, -46*sc) + BOTH levitating void orbs (-46,-14) & (+46,-14)!
      b.drawSprite('vfx_shield_ring', bx, by + 6, 168 * sc * pulseA, 168 * sc * pulseA, 0.5, 0.5, this.animTime * 2.5, 0.72, 0.36, 1.0, 0.9);
      this.pushPropGlow('vfx_halo_glow', bx, by - 46 * sc, 66 * sc * pulseA, 26 * sc * pulseA, 0, 0.88, 0.58, 1.0, 0.94);
      this.pushPropGlow('vfx_glow_orb', bx - 46 * sc, by - 14 * sc, 54 * sc * pulseA, 54 * sc * pulseA, 0, 0.88, 0.32, 1.0, 0.88);
      this.pushPropGlow('vfx_glow_orb', bx + 46 * sc, by - 14 * sc, 54 * sc * pulseA, 54 * sc * pulseA, 0, 0.38, 0.86, 1.0, 0.88);
      const orbA = this.animTime * 3.6;
      this.pushPropGlow('vfx_sparkle_4pt', bx + Math.cos(orbA) * 60 * sc, by + Math.sin(orbA) * 28 * sc, 24 * sc, 24 * sc, orbA, 1.0, 0.92, 0.58, 0.96);
    } else {
      // dark_wizard: right-hand emerald-cyan staff crystal (+38*sc, -18*sc) + arcane lightning
      b.drawSprite('vfx_shield_ring', bx, by + 6, 152 * sc * pulseA, 152 * sc * pulseA, 0.5, 0.5, -this.animTime * 2.2, 0.2, 0.95, 0.65, 0.85);
      this.pushPropGlow('vfx_glow_orb', bx + 38 * sc, by - 18 * sc, 62 * sc * pulseA, 62 * sc * pulseA, 0, 0.18, 0.95, 0.85, 0.84);
      this.pushPropGlow('vfx_lightning_mini', bx + 38 * sc, by - 18 * sc, 32 * sc, 32 * sc, Math.floor(this.animTime * 15) * 1.57, 0.75, 0.45, 1.0, 0.95);
      const orbA = this.animTime * 3.2;
      this.pushPropGlow('vfx_sparkle_4pt', bx + Math.cos(orbA) * 52 * sc, by + Math.sin(orbA) * 24 * sc, 20 * sc, 20 * sc, orbA, 0.35, 1.0, 0.72, 0.9);
    }
  }

  private renderBattleOnboardingGuides(sqX: number, sqY: number, oy: number): void {
    const b = this.batcher;
    const w = this.world;
    if (this.isBattlePaused || w.pendingDraftChoices.length > 0) return;

    // Step 1: 2D Free Movement Figure-8 Hand Guide (>= 14px crisp label)
    if (!this.save.tutorial.moved2D && w.time < 9.0) {
      const t = this.animTime * 3.0;
      const hx = ROAD_CENTER + Math.sin(t) * 95;
      const hy = sqY - 35 + Math.sin(t * 2) * 42;
      const guideY = Math.min(this.viewH - this.bottomPad - 46, sqY + 42);
      b.drawNineSlice('ui_panel_dark', 16, guideY, 418, 36, 6, 1.5, 1, 1, 1, 0.9);
      const step1Text = this.desktopKeyboardActive
        ? '新手第1步：按 WASD / 方向键 或 拖拽全屏走位！'
        : '新手第1步：按住全屏任意方向走位（无空气墙！）';
      this.drawIconLabel('ui_spark', step1Text, 225, guideY + 18, 14, '#FDE047', 'center', 16, 1, 398);
      if (!this.desktopKeyboardActive) {
        b.drawSprite('ui_hand', hx + 8, hy + 10, 30, 32);
      }
    }

    // Step 2: Shoot Red Gate Green Tactical Slow-Mo Spotlight (>= 14px crisp label, HUD-safe clamp!)
    if (!this.save.tutorial.chargedRedGate) {
      for (const gp of w.gatePairs) {
        if (!gp.active) continue;
        for (const rawG of gp.gates) {
          const g = rawG as ExtendedGateView;
          if (!g.collected && !g.isMystery && g.shootable && g.value < 0 && gp.y >= 40 && gp.y <= 460) {
            const gx = g.x + g.w * 0.5;
            const gy = gp.y + oy;
            const pulse = 0.65 + 0.35 * Math.sin(this.animTime * 10);
            b.drawLine(sqX, sqY - 26, gx, gy + 34, 3.5, 1, 0.9, 0.2, 0.75 * pulse);
            const bannerW = 264;
            const bannerX = Math.max(10, Math.min(this.viewW - bannerW - 10, gx - bannerW * 0.5));
            const bannerY = Math.max(this.topHudY + 84, gy - 72);
            b.drawNineSlice('ui_btn_gold', bannerX, bannerY, bannerW, 34, 6, 1.5);
            this.drawIconLabel('ui_bolt', '移到下方射击：把红门射绿再吃！', bannerX + bannerW * 0.5, bannerY + 17, 14, '#181425');
            return;
          }
        }
      }
    }
  }

  private renderSingleGate(g: ExtendedGateView, cy: number, shakeX: number): void {
    const b = this.batcher;
    const hitJit = g.hitFlash > 0 ? Math.sin(this.animTime * 88) * 2.2 : 0;
    const x = g.x + 5 + shakeX + hitJit;
    const w = g.w - 10;
    const h = 70;
    const top = cy - h * 0.5;
    // Crisp tactile hit highlight without washing out gate digits!
    const flash = g.hitFlash > 0 ? Math.min(0.28, g.hitFlash * 0.28) : 0;

    if (g.isMystery) {
      const mysPanel = this.resolveSprite('gate_mystery', 'ui_btn_purple');
      b.drawNineSlice(mysPanel, x, top, w, h, 6, 2, 1, 1, 1, 1, flash);
      const pulseAlpha = 0.82 + 0.18 * Math.sin(this.animTime * 9);
      b.drawLabel('??? 神秘地洞门', x + w * 0.5, cy - 9, 18, '#FDE047', 'center', pulseAlpha, 3, w - 12);

      const totalDots = 3;
      const stepsLeft = Math.max(0, Math.min(totalDots, g.mysteryStepsLeft ?? totalDots));
      const decodedCount = totalDots - stepsLeft;
      const stepPct = Math.min(1, g.energyProgress / Math.max(1, g.energyPerStep));
      for (let d = 0; d < totalDots; d++) {
        const dx = x + w * 0.5 - 22 + d * 22;
        const isDecoded = d < decodedCount;
        const isCurrent = d === decodedCount;
        b.drawRect(dx - 7, cy + 10, 14, 7, 0.08, 0.12, 0.2, 0.92);
        if (isDecoded) {
          b.drawRect(dx - 6, cy + 11, 12, 5, 0.3, 0.96, 0.58, 1);
        } else if (isCurrent && stepPct > 0.02) {
          b.drawRect(dx - 6, cy + 11, Math.max(2, 12 * stepPct), 5, 0.98, 0.86, 0.25, 1);
        }
      }
      b.drawLabel(`射击破译 (${stepsLeft})`, x + w * 0.5, cy + 25, 13, '#A5F3FC');
    } else {
      const isHero = g.kind === 'hero_unlocked' || g.kind === 'hero_promote';
      const isPromote = g.kind === 'hero_promote';
      const isFrenzyRisk = g.kind === 'frenzy' && !g.isMaxed;
      const isMaxed = Boolean(g.isMaxed);
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 8.0 + g.lane * 1.7);

      const isSquadFull = this.world.totalFrogCount >= MAX_SQUAD_FROGS;
      const isFullMorphGate =
        isSquadFull && ((g.kind === 'add_frog' && g.value > 0) || g.kind === 'mult_frog');
      const hasBasicToPromote =
        isFullMorphGate &&
        this.world.frogs.some((f) => f.type === 'basic') &&
        this.save.deployedLineup.some((id) => id !== 'basic' && this.save.heroes[id]?.unlocked);
      const hasStarRoom = isFullMorphGate && this.world.frogs.some((f) => f.tier < 3);

      if (isMaxed) {
        const maxPanel = b.getFrame('gate_max') ? 'gate_max' : 'ui_panel_cyan';
        const maxAlpha = 0.70 + 0.05 * pulse;
        const tintR = maxPanel === 'gate_max' ? 0.94 + 0.06 * pulse : 0.76 + 0.24 * pulse;
        const tintG = 0.99;
        const tintB = maxPanel === 'gate_max' ? 0.96 + 0.04 * (1 - pulse) : 0.86 + 0.14 * (1 - pulse);
        b.drawNineSlice(maxPanel, x, top, w, h, 6, 2, tintR, tintG, tintB, maxAlpha, Math.max(flash, 0.12 * pulse));
        b.drawRect(x + 8, top + 2, w - 16, 2, 1.0, 0.92, 0.36, 0.82);
        b.drawRect(x + 8, top + h - 4, w - 16, 2, 0.42, 0.96, 1.0, 0.82);

        // Pulsing golden outer glow + twinkling star glints on the top corners
        this.pushPropGlow(
          'vfx_glow_orb',
          x + w * 0.5,
          cy,
          w * (1.06 + 0.08 * pulse),
          h * (1.28 + 0.1 * pulse),
          0,
          1.0,
          0.86,
          0.28,
          0.34 + 0.12 * pulse
        );
        this.pushPropGlow('vfx_glow_orb', x + 12, top + 10, 34, 34, 0, 0.35, 0.96, 1.0, 0.44);
        this.pushPropGlow('vfx_glow_orb', x + w - 12, top + 10, 34, 34, 0, 1.0, 0.88, 0.32, 0.44);

        const twL = 0.68 + 0.32 * Math.sin(this.animTime * 9.6 + g.lane);
        const twR = 0.68 + 0.32 * Math.cos(this.animTime * 8.9 + g.lane);
        this.pushPropGlow('vfx_sparkle_4pt', x + 9, top + 7, 18 * twL, 18 * twL, this.animTime * 3.4, 1.0, 0.95, 0.42, 0.94 * twL);
        this.pushPropGlow('vfx_sparkle_4pt', x + w - 9, top + 7, 18 * twR, 18 * twR, -this.animTime * 3.4, 0.52, 0.98, 1.0, 0.94 * twR);
      } else if (isFullMorphGate) {
        // Dynamic Golden Promotion / Star-Evolution Gate when squad is already 10/10!
        const morphPanel = b.getFrame('gate_max') ? 'gate_max' : 'ui_btn_gold';
        b.drawNineSlice(morphPanel, x, top, w, h, 6, 2, 1, 0.96, 0.72, 0.96, flash);
        b.drawRect(x + 8, top + 2, w - 16, 2, 1.0, 0.92, 0.36, 0.85);
      } else {
        const panelKey = isHero
          ? 'gate_hero'
          : isFrenzyRisk
            ? 'gate_neg'
            : g.kind === 'boss_slayer' || g.kind === 'ult_charge'
              ? 'ui_btn_purple'
              : g.value >= 0
                ? 'gate_pos'
                : 'gate_neg';
        b.drawNineSlice(panelKey, x, top, w, h, 6, 2, 1, 1, 1, 1, flash);
      }

      if (isHero) {
        const fIdx = Math.floor(this.animTime * 6) % 4;
        const spKey = b.getFrame(`hero_${g.heroType}_${fIdx}`)
          ? `hero_${g.heroType}_${fIdx}`
          : b.getFrame(`hero_${g.heroType}_0`)
            ? `hero_${g.heroType}_0`
            : 'hero_basic_0';
        const fr = b.getFrame(spKey);
        if (fr) {
          const hSc = w < 145 ? 0.58 : 0.72;
          b.drawSprite(spKey, x + (w < 145 ? 24 : 28), isMaxed ? cy - 3 : cy + 4, fr.w * hSc, fr.h * hSc);
        }
        const hName = ConfigRegistry.bundle.heroes[g.heroType]?.name ?? '土拨鼠';
        const hTextX = x + (w < 145 ? 46 : 52);
        const hMaxW = Math.max(44, w - (w < 145 ? 52 : 58));
        if (isPromote) {
          const pct = Math.max(25, Math.round(g.value || 40));
          b.drawLabel(`觉醒晋升${pct}%`, hTextX, isMaxed ? cy - 16 : cy - 11, 13, '#FDE047', 'left', 1, 3, hMaxW);
          b.drawLabel(hName, hTextX, isMaxed ? cy + 2 : cy + 10, 15, '#FFF9DB', 'left', 1, 3, hMaxW);
        } else {
          b.drawLabel('召唤助战', hTextX, isMaxed ? cy - 16 : cy - 10, 13, isMaxed ? '#FDE047' : '#FFF9DB', 'left', 1, 3, hMaxW);
          b.drawLabel(hName, hTextX, isMaxed ? cy + 2 : cy + 11, 15, isMaxed ? '#FFF9DB' : '#FDE047', 'left', 1, 3, hMaxW);
        }
      } else {
        const sign = g.value > 0 ? '+' : '';
        const valText = this.formatBitmapText(g.value);
        const titleY = isMaxed ? cy - 18 : cy - 12;
        const numY = isMaxed ? cy + 1 : cy + 9;
        const titleHex = isMaxed ? (pulse > 0.5 ? '#FDE047' : '#FFF9DB') : '#FFF9DB';
        const nr = 1.0;
        const ng = isMaxed ? 0.97 : 1.0;
        const nb = isMaxed ? 0.62 : 1.0;

        if (g.kind === 'add_frog') {
          const addTitle = !isFullMorphGate
            ? '鼠鼠增援'
            : hasBasicToPromote
              ? '晋升王牌'
              : hasStarRoom
                ? '升星进化'
                : '满星充能';
          b.drawLabel(addTitle, x + w * 0.5, titleY, 14, isFullMorphGate ? '#FDE047' : titleHex, 'center');
          b.drawBitmapNumber(`${sign}${valText}`, x + w * 0.5, numY, isMaxed ? 2.25 : 2.4, nr, isFullMorphGate ? 0.94 : ng, isFullMorphGate ? 0.36 : nb, 1, 'center');
        } else if (g.kind === 'mult_frog') {
          const multTitle = !isFullMorphGate
            ? '军团翻倍'
            : hasBasicToPromote
              ? '全员晋升'
              : hasStarRoom
                ? '全队升星'
                : '满星圣盾';
          b.drawLabel(multTitle, x + w * 0.5, titleY, 14, '#FDE047', 'center');
          b.drawBitmapNumber(`x${valText}`, x + w * 0.5, numY, isMaxed ? 2.35 : 2.5, 1, 0.94, 0.36, 1, 'center');
        } else if (g.kind === 'rate') {
          b.drawLabel('攻速强化', x + w * 0.5, titleY, 14, titleHex, 'center');
          b.drawBitmapNumber(`${sign}${valText}%`, x + w * 0.5, numY, isMaxed ? 2.1 : 2.2, nr, ng, nb, 1, 'center');
        } else if (g.kind === 'atk') {
          b.drawLabel('火力强化', x + w * 0.5, titleY, 14, titleHex, 'center');
          b.drawBitmapNumber(`${sign}${valText}%`, x + w * 0.5, numY, isMaxed ? 2.1 : 2.2, nr, ng, nb, 1, 'center');
        } else if (g.kind === 'spread') {
          b.drawLabel('散射弹道', x + w * 0.5, isMaxed ? titleY : cy - 11, 14, '#FDE047', 'center');
          b.drawBitmapNumber('+1', x + w * 0.5, isMaxed ? numY : cy + 10, isMaxed ? 2.25 : 2.4, 1, 0.92, 0.34, 1, 'center');
        } else if (g.kind === 'crit') {
          b.drawLabel('暴击激光', x + w * 0.5, isMaxed ? titleY : cy - 11, 14, isMaxed ? '#FDE047' : '#67E8F9', 'center');
          b.drawBitmapNumber(`+${valText}%`, x + w * 0.5, isMaxed ? numY : cy + 10, isMaxed ? 2.1 : 2.2, isMaxed ? 1 : 0.6, 0.96, isMaxed ? 0.65 : 1, 1, 'center');
        } else if (g.kind === 'pierce') {
          b.drawLabel('贯通穿透', x + w * 0.5, titleY, 14, '#FDA4AF', 'center');
          b.drawBitmapNumber(`+${valText}`, x + w * 0.5, numY, isMaxed ? 2.2 : 2.35, 1, 0.85, 0.88, 1, 'center');
        } else if (g.kind === 'ricochet') {
          b.drawLabel('折跃弹射', x + w * 0.5, titleY, 14, '#67E8F9', 'center');
          b.drawBitmapNumber(`+${valText}`, x + w * 0.5, numY, isMaxed ? 2.2 : 2.35, 0.6, 0.96, 1, 1, 'center');
        } else if (g.kind === 'shield') {
          b.drawLabel('圣盾护体', x + w * 0.5, titleY, 14, '#FDE047', 'center');
          b.drawBitmapNumber(`+${valText}`, x + w * 0.5, numY, isMaxed ? 2.2 : 2.35, 1, 0.96, 0.62, 1, 'center');
        } else if (g.kind === 'ult_charge') {
          b.drawLabel('绝技充能', x + w * 0.5, titleY, 14, '#FDE047', 'center');
          b.drawBitmapNumber(`+${valText}%`, x + w * 0.5, numY, isMaxed ? 2.0 : 2.1, 1, 0.92, 0.38, 1, 'center');
        } else if (g.kind === 'boss_slayer') {
          b.drawLabel('魔王破甲', x + w * 0.5, titleY, 14, '#FDE047', 'center');
          b.drawBitmapNumber(`+${valText}%`, x + w * 0.5, numY, isMaxed ? 2.05 : 2.15, 1, 0.88, 0.42, 1, 'center');
        } else if (g.kind === 'frenzy') {
          b.drawLabel(isMaxed ? '无损狂暴终伤' : '狂暴终伤(-20%鼠)', x + w * 0.5, titleY, 13, isMaxed ? '#FDE047' : '#FCA5A5', 'center', 1, 3, w - 12);
          b.drawBitmapNumber(`+${valText}%`, x + w * 0.5, numY, isMaxed ? 2.05 : 2.15, 1, isMaxed ? 0.95 : 0.78, isMaxed ? 0.42 : 0.78, 1, 'center');
        }
      }

      if (isMaxed && (g.lockHp ?? 0) <= 0) {
        b.drawRect(x + 10, top + h - 19, w - 20, 14, 0.05, 0.14, 0.22, 0.78);
        b.drawLabel('★MAX 满级穿透', x + w * 0.5, top + h - 12, 13, pulse > 0.45 ? '#FDE047' : '#67E8F9', 'center', 1, 3, w - 22);
      } else if (g.shootable && (g.lockHp ?? 0) <= 0) {
        const bx = x + 14;
        const bw = w - 28;
        const by = top + h - 10;
        b.drawRect(bx, by, bw, 5, 0.06, 0.08, 0.12, 0.8);
        const pct = Math.min(1, g.energyProgress / Math.max(1, g.energyPerStep));
        b.drawRect(bx + 1, by + 1, Math.max(2, (bw - 2) * pct), 3, 0.98, 0.82, 0.15, 1);
      }
    }

    // Padlock Chain Gate Armor Bar when lockHp > 0
    const lockHp = g.lockHp ?? 0;
    if (lockHp > 0) {
      const maxLock = Math.max(lockHp, g.maxLockHp ?? lockHp);
      const lockPct = Math.max(0, Math.min(1, lockHp / Math.max(1, maxLock)));
      b.drawRect(x + 3, top + 3, w - 6, h - 6, 0.05, 0.06, 0.1, 0.46);
      if (b.getFrame('ui_lock_chain')) {
        b.drawSprite('ui_lock_chain', x + w * 0.5, cy, 28, 28);
      }
      const barY = top - 22;
      b.drawNineSlice('ui_panel_dark', x + 2, barY, w - 4, 22, 6, 1.5);
      b.drawRect(x + 6, barY + 4, (w - 12) * lockPct, 14, 0.95, 0.62, 0.14, 0.92);
      this.drawIconLabel('ui_lock', `击碎铁锁 ${formatCompactNum(Math.ceil(lockHp))}`, x + w * 0.5, barY + 11, 13, '#FFF9DB', 'center', 14, 1, w - 12);
    }
  }

  // ============================================================================
  // 2. FULL-PAGE 4-TAB LOBBY ARCHITECTURE (Zero <13px Fonts!)
  // ============================================================================

  private renderLobbyHeader(): void {
    const b = this.batcher;
    const y = this.topHudY;
    const h = 44;

    // Left Settings Button (52x44px)
    const pSet = this.registerButton('btn_lobby_settings', 10, y, 52, h, () => {
      const next = !this.showSettingsModal;
      this.closeAllLobbyModals();
      this.showSettingsModal = next;
    });
    b.drawNineSlice('ui_panel_dark', 10, y + (pSet ? 2 : 0), 52, h, 6, 2);
    b.drawLabel('设置', 36, y + 22 + (pSet ? 2 : 0), 15, '#FFF9DB');

    // Middle-Left Coin Pill & Combat Power Pill (expands cleanly on native Android APK where capsule is hidden!)
    const hasCapsule = (this.platform.getViewportMetrics().capsuleRect?.width ?? 0) > 0;
    const rightLimit = hasCapsule ? Math.min(this.viewW - 108, this.capsuleLeftX) : this.viewW - 10;
    const availW = Math.max(180, rightLimit - 68);
    const coinW = Math.floor((availW - 6) * 0.49);
    const pwrW = availW - 6 - coinW;
    const pillFont = coinW < 110 ? 14 : 16;

    // Coin Pill (crisp gold text + ui_coin pixel icon)
    b.drawNineSlice('ui_panel_dark', 68, y, coinW, h, 6, 2);
    this.drawIconLabel('ui_coin', formatCompactNum(this.save.coins), 68 + coinW * 0.5, y + 22, pillFont, '#FDE047', 'center', pillFont + 2, 1, coinW - 12);

    // Combat Power Pill (crisp cyan text + ui_bolt pixel icon)
    const pwrX = 68 + coinW + 6;
    const power = calcCombatPower(this.save);
    b.drawNineSlice('ui_panel_dark', pwrX, y, pwrW, h, 6, 2);
    this.drawIconLabel('ui_bolt', formatCompactNum(power), pwrX + pwrW * 0.5, y + 22, pillFont, '#67E8F9', 'center', pillFont + 2, 1, pwrW - 12);

    // Simulated Mini-Game Capsule indicator ONLY on Web preview (hidden on native Android APK!)
    if (this.platform.platformId === 'web' && hasCapsule) {
      b.drawNineSlice('ui_panel_dark', this.viewW - 96, y + 5, 86, 34, 6, 1.5, 1, 1, 1, 0.52);
      b.drawLabel('••• | ◎', this.viewW - 53, y + 22, 13, '#C0CBDC');
    }
  }

  private renderLobbyPage(): void {
    const lay = this.getLobbyLayout();

    if (this.lobbyTab === 'battle') {
      this.renderLobbyBattleTab(lay);
    } else if (this.lobbyTab === 'armory') {
      this.renderLobbyArmoryTab(lay);
    } else if (this.lobbyTab === 'wardrobe') {
      this.renderLobbyWardrobeTab(lay);
    } else {
      this.renderLobbyTechTab(lay);
    }

    this.renderLobbyBottomNav(lay);
  }

  private renderLobbyBottomNav(lay: LobbyLayoutMetrics): void {
    const b = this.batcher;
    const navY = lay.navY;
    const navH = lay.navH;

    const unlockedArmorySlots = getUnlockedArmorySlots(this.save);
    const hasMergePair = findFirstMergePair(this.save.armory, unlockedArmorySlots) !== null;
    const needsWorkbenchCleanup = !hasMergePair && countEmptyGridCells(this.save.armory) === 0;
    const armoryCount =
      this.save.armory.pendingCrates + (hasMergePair || needsWorkbenchCleanup ? 1 : 0);

    // Count ONLY genuinely actionable heroes: unlocked & stage-eligible upgrades/breakthroughs, stage-unlocked affordable gold-market heroes, OR claimable cumulative flyer heroes/100-prize!
    let wardrobeAffordable = 0;
    for (const hid of ConfigRegistry.bundle.heroOrder) {
      if (canUpgradeHero(this.save, hid).ok || canBuyGoldHero(this.save, hid).ok || getAdHeroProgress(this.save, hid).readyToClaim) {
        wardrobeAffordable++;
      }
    }
    if (!this.save.claimedFlyer100Reward && getGlobalFlyersSent(this.save) >= FLYER_GRAND_GOAL) {
      wardrobeAffordable++;
    }
    wardrobeAffordable += getClaimableVillainCodexCount(this.save);

    let techAffordable = 0;
    for (const uid of ConfigRegistry.bundle.upgradeOrder) {
      if (!isTechUpgradeUnlocked(this.save, uid)) continue;
      const cfg = ConfigRegistry.bundle.upgrades[uid];
      const lv = this.save.upgrades[uid] || 1;
      if (lv < cfg.maxLv && this.save.coins >= getUpgradeCost(this.save, uid)) {
        techAffordable++;
      }
    }

    const patrolPreview = computePatrolRewards(this.save, Date.now());
    const claimableMilestones = getClaimableMilestoneCount(this.save);
    const claimableChapterChests = getClaimableChapterChestCount(this.save);
    const battleBadge =
      this.lobbyTab !== 'battle'
        ? (patrolPreview.ready || patrolPreview.crates > 0 ? 1 : 0) + claimableMilestones + claimableChapterChests
        : 0;

    const tabs: { id: LobbyTabId; iconKey: string; label: string; activeStyle: string; darkText: boolean; badgeCount: number }[] = [
      { id: 'battle', iconKey: 'ui_sword', label: '出击', activeStyle: 'ui_btn_gold', darkText: true, badgeCount: battleBadge },
      { id: 'armory', iconKey: 'ui_anvil', label: '兵工厂', activeStyle: 'ui_panel_cyan', darkText: false, badgeCount: armoryCount },
      { id: 'wardrobe', iconKey: 'ui_book', label: '图鉴', activeStyle: 'ui_btn_purple', darkText: false, badgeCount: wardrobeAffordable },
      { id: 'upgrades', iconKey: 'ui_flask', label: '科技', activeStyle: 'ui_btn_green', darkText: false, badgeCount: techAffordable }
    ];

    const tabW = 104;
    const gap = 6;
    const startX = Math.round((this.viewW - (tabW * 4 + gap * 3)) * 0.5);

    for (let i = 0; i < tabs.length; i++) {
      const tb = tabs[i];
      const tx = startX + i * (tabW + gap);
      const isAct = this.lobbyTab === tb.id;
      const drawY = isAct ? navY - 4 : navY;
      const drawH = isAct ? navH + 4 : navH;

      this.registerButton(`nav_${tb.id}`, tx, drawY, tabW, drawH, () => {
        this.closeAllLobbyModals();
        if (tb.id !== 'armory') this.selectedArmoryIdx = -1;
        if (this.lobbyTab !== tb.id) {
          this.platform.playSfx('tab_switch');
        }
        this.lobbyTab = tb.id;
      });

      b.drawNineSlice(isAct ? tb.activeStyle : 'ui_panel_card', tx, drawY, tabW, drawH, 6, 2);
      this.drawIconLabel(
        tb.iconKey,
        tb.label,
        tx + tabW * 0.5,
        drawY + drawH * 0.5,
        16,
        isAct && tb.darkText ? '#181425' : '#FFFFFF'
      );

      if (tb.badgeCount > 0) {
        const bx = tx + tabW - 22;
        const by = drawY - 5;
        b.drawNineSlice('ui_btn_red', bx, by, 22, 22, 6, 1.5);
        b.drawLabel(`${Math.min(99, tb.badgeCount)}`, bx + 11, by + 11, 13, '#FFFFFF');
      }
      this.drawKeyCapBadge(String(i + 1), tx + 3, drawY - 5, 'tl', isAct);
    }

    // Step 4 Tutorial Pointer anchored directly above bottom Armory dock tab (zero overlap with Ult/Milestone!)
    if (
      this.lobbyTab === 'battle' &&
      !this.save.tutorial.mergedFirstGear &&
      Object.keys(this.save.clearedStages).length > 0 &&
      armoryCount > 0
    ) {
      const armTabCenterX = startX + 1 * (tabW + gap) + tabW * 0.5;
      const bob = Math.sin(this.animTime * 8) * 3;
      const tipW = 212;
      const tipX = Math.max(12, armTabCenterX - tipW * 0.5);
      const tipY = lay.navY - 40 + bob;
      b.drawNineSlice('ui_btn_gold', tipX, tipY, tipW, 34, 6, 1.5);
      this.drawIconLabel('ui_anvil', '去【兵工厂】开盲盒合神装!', tipX + tipW * 0.5, tipY + 17, 14, '#181425', 'center', 16, 1, tipW - 14);
    }
  }

  private renderLobbyBattleTab(lay: LobbyLayoutMetrics): void {
    const b = this.batcher;
    const stg = ConfigRegistry.getStage(this.save.selectedStage);
    const power = calcCombatPower(this.save);

    // 1. Big Stage Selector Card (h = 64px)
    const cy = lay.cardY;
    b.drawNineSlice('ui_panel_dark', 10, cy, 430, lay.cardH, 6, 2);

    const canPrev = this.save.selectedStage > 1;
    const canNext = this.save.selectedStage < this.save.unlockedStage;

    const pPrev = this.registerButton('btn_prev_stg', 14, cy + 4, 56, 56, () => {
      if (canPrev) {
        this.save.selectedStage--;
        this.persistSave();
      }
    });
    b.drawNineSlice(canPrev ? 'ui_panel_card' : 'ui_btn_gray', 14, cy + 4 + (pPrev && canPrev ? 2 : 0), 56, 56, 6, 2);
    b.drawLabel('<', 42, cy + 32, 22, canPrev ? '#FFF9DB' : '#8B9BB4');
    if (canPrev) this.drawKeyCapBadge('A', 16, cy + 58 + (pPrev ? 2 : 0), 'bl', false);

    const pNext = this.registerButton('btn_next_stg', 380, cy + 4, 56, 56, () => {
      if (canNext) {
        this.save.selectedStage++;
        this.persistSave();
      } else {
        this.showToast('通关当前关卡即可解锁下一关！');
      }
    });
    b.drawNineSlice(canNext ? 'ui_panel_card' : 'ui_btn_gray', 380, cy + 4 + (pNext && canNext ? 2 : 0), 56, 56, 6, 2);
    b.drawLabel('>', 408, cy + 32, 22, canNext ? '#FFF9DB' : '#8B9BB4');
    if (canNext) this.drawKeyCapBadge('D', 434, cy + 58 + (pNext ? 2 : 0), 'br', false);

    // Clickable center Stage Banner -> Flexible Stage Selector Modal (full 30 chapters!)
    const pStageSel = this.registerButton('btn_open_stage_select', 76, cy + 4, 298, 56, () => {
      this.openStageSelectModal();
    });
    b.drawNineSlice('ui_panel_card', 76, cy + 4 + (pStageSel ? 1 : 0), 298, 56, 6, 1.5, 1, 1, 1, 0.72);
    this.drawKeyCapBadge('G', 372, cy + 6 + (pStageSel ? 1 : 0), 'tr', false);
    const bareName = stg.name.replace(/^第\d+关[·\s-]*/, '');
    const bannerLabel = `第${this.save.selectedStage}关 · ${bareName}`;
    const titleFont = bannerLabel.length > 12 ? 14 : 16;
    this.drawIconLabel('ui_map', bannerLabel, 225, cy + 21 + (pStageSel ? 1 : 0), titleFont, '#FFF9DB', 'center', titleFont + 2, 1, 276);

    const cycleMeta = getStageCycleMeta(this.save.selectedStage);
    const ruleMeta = getStageRuleMeta(this.save.selectedStage);
    const displayBadge =
      ruleMeta.mode !== 'standard_push' && cycleMeta.role !== 'chapter_wall'
        ? ruleMeta.badge
        : cycleMeta.badge;
    const pwrColor =
      ruleMeta.mode !== 'standard_push' && cycleMeta.role !== 'chapter_wall'
        ? ruleMeta.colorHex
        : cycleMeta.role === 'chapter_wall'
          ? '#FB7185'
          : power >= stg.recPower
            ? '#4ADE80'
            : power >= stg.recPower * 0.78
              ? '#FB923C'
              : '#FF6B6B';
    b.drawLabel(`[${displayBadge}] 推荐战力 ${formatCompactNum(stg.recPower)}`, 225, cy + 46 + (pStageSel ? 1 : 0), 14, pwrColor, 'center', 1, 3, 280);

    // 2. Boss & Mode Preview Banner (h = 52px) — Previews Pos 6 Vault, Timed Survival, Boss Rush, or Chapter Boss!
    const by = lay.bannerY;
    const bossCfg = ConfigRegistry.bundle.bosses[stg.bossId];
    const isDarkHero = !cycleMeta.isVaultFinale && ruleMeta.mode !== 'timed_survival' && bossCfg.bossTier === 'dark_hero';
    b.drawNineSlice(
      cycleMeta.isVaultFinale || ruleMeta.mode === 'timed_survival'
        ? 'ui_panel_cyan'
        : isDarkHero || ruleMeta.mode === 'boss_rush'
          ? 'ui_btn_purple'
          : 'ui_panel_dark',
      10,
      by,
      430,
      lay.bannerH,
      6,
      2
    );

    if (cycleMeta.isVaultFinale) {
      const chestPulse = 0.94 + Math.sin(this.animTime * 6) * 0.08;
      b.drawSprite('vfx_shield_ring', 40, by + 26, 48 * chestPulse, 48 * chestPulse, 0.5, 0.5, this.animTime * 1.8, 1.0, 0.85, 0.2, 0.72);
      b.drawSprite(this.resolveSprite('prop_vault_chest_0', 'eq_crate'), 40, by + 26, 44, 38);
      this.drawIconLabel('ui_chest', `趣味关 · ${cycleMeta.badge}（终点大宝箱）`, 72, by + 16, 15, '#FDE047', 'left', 16, 1, 354);
      b.drawLabel('无常规魔王！蛇形绕路障吃金币串，终点狂轰黄金大宝箱！', 72, by + 37, 13, '#FFF9DB', 'left', 1, 3, 354);
    } else if (ruleMeta.mode === 'timed_survival') {
      const spPulse = 0.94 + Math.sin(this.animTime * 7) * 0.08;
      b.drawSprite('vfx_shield_ring', 40, by + 26, 48 * spPulse, 48 * spPulse, 0.5, 0.5, this.animTime * 2.2, 0.98, 0.86, 0.22, 0.78);
      this.drawPixelIcon('ui_bolt', 40, by + 26, 30);
      this.drawIconLabel('ui_bolt', `特殊玩法 · ${ruleMeta.badge}（坚守 26 秒）`, 72, by + 16, 15, '#FDE047', 'left', 16, 1, 354);
      b.drawLabel('扛住 26 秒高密精英怪潮即直接通关！全怪金币掉落 +35%！', 72, by + 37, 13, '#FFF9DB', 'left', 1, 3, 354);
    } else if (ruleMeta.mode === 'boss_rush') {
      const rushCnt = stg.id >= 101 ? 3 : 2;
      const bossFrame = Math.floor(this.animTime * 4) % 2;
      const bossSp = this.resolveBossSprite(stg.bossId, bossFrame);
      b.drawSprite('vfx_shield_ring', 40, by + 26, 52, 52, 0.5, 0.5, this.animTime * 2.4, 0.96, 0.45, 0.72, 0.78);
      b.drawSprite(bossSp, 40, by + 26, 44, 44);
      this.drawIconLabel('ui_skull', `魔王车轮战 · 连续单挑 ${rushCnt} 位魔王`, 72, by + 16, 15, '#FDE047', 'left', 16, 1, 354);
      b.drawLabel(`零杂兵开局即战！每斩一位立送护盾+怒气+战术三选一！`, 72, by + 37, 13, '#FFF9DB', 'left', 1, 3, 354);
    } else {
      const bossHex = parseInt(bossCfg.colorHex.slice(1), 16) || 0x22c55e;
      const bCr = ((bossHex >> 16) & 255) / 255;
      const bCg = ((bossHex >> 8) & 255) / 255;
      const bCb = (bossHex & 255) / 255;

      const bossFrame = Math.floor(this.animTime * 4) % 2;
      const bossSp = this.resolveBossSprite(stg.bossId, bossFrame);
      const bossFr = b.getFrame(bossSp);
      const previewSpan = isDarkHero ? 52 : 48;
      b.drawSprite('vfx_shield_ring', 40, by + 26, previewSpan + 4, previewSpan + 4, 0.5, 0.5, this.animTime * 1.6, bCr, bCg, bCb, 0.62);
      this.pushPropGlow('vfx_glow_orb', 40, by + 26, previewSpan + 10, previewSpan + 10, 0, bCr, bCg, bCb, 0.5);
      if (bossFr) {
        const pMax = Math.max(1, bossFr.w, bossFr.h);
        b.drawSprite(bossSp, 40, by + 26, (bossFr.w / pMax) * previewSpan, (bossFr.h / pMax) * previewSpan);
      } else {
        b.drawSprite(bossSp, 40, by + 26, previewSpan, previewSpan);
      }

      const bossAff = getBossFactionAffinity(stg.bossId, stg.id);
      this.drawIconLabel(isDarkHero ? 'ui_skull' : 'ui_sword', bossCfg.name, 72, by + 16, 16, '#FFF9DB', 'left', 17, 1, bossAff ? 204 : 350);
      if (bossAff) {
        b.drawLabel(`弱:${bossAff.weakLabel}+30% 抗:${bossAff.resistLabel}-20%`, 432, by + 16, 13, '#67E8F9', 'right', 1, 3, 154);
      }

      const isFirstClearPending = !this.save.clearedStages[stg.id];
      if (bossCfg.purifyHeroId) {
        const heroCfg = ConfigRegistry.bundle.heroes[bossCfg.purifyHeroId];
        const heroSaved = this.save.heroes[bossCfg.purifyHeroId];
        if (!heroSaved?.unlocked) {
          this.drawIconLabel('ui_spark', `首通净化免费解锁【${heroCfg.name}】`, 72, by + 37, 14, '#FDE047', 'left');
        } else if (isFirstClearPending) {
          this.drawIconLabel('ui_star', `首通圣光净化【${heroCfg.name} 免费升星 ★+1】`, 72, by + 37, 14, '#67E8F9', 'left');
        } else {
          b.drawLabel(`已感化通关 · 复刷奖 +${formatCompactNum(stg.clearBonus)}币 + 盲盒`, 72, by + 37, 14, '#8FD18E', 'left');
        }
      } else {
        const firstTotal = Math.round(stg.clearBonus * cycleMeta.rewardMult) + stg.firstBonus;
        const rewardLine = isFirstClearPending
          ? `首通大奖 +${formatCompactNum(firstTotal)}币 + 神秘地洞盲盒`
          : `通关奖励 +${formatCompactNum(Math.round(stg.clearBonus * cycleMeta.rewardMult))}币 + 神秘地洞盲盒`;
        b.drawLabel(rewardLine, 72, by + 37, 14, isFirstClearPending ? '#FDE047' : '#8FD18E', 'left');
      }
    }

    // 3. Compact 58px Chapter 3-Chest Progress Strip + Next-Goal Motivation Carrot (ZERO overlap with Diorama & Orbs!)
    const dy = lay.dioramaY;
    const dh = lay.dioramaH;
    const stripY = dy;
    const stripH = 58;
    const curCh = cycleMeta.chapter;
    const chCleared = getChapterClearedCount(this.save, curCh);
    const chZone = getCampaignChapterZone(curCh);
    const nextHook = getNextHookBanner(this.save);
    const curMuts = getStageMutators(this.save.selectedStage);
    const mutBanner = formatStageMutatorsLabel(this.save.selectedStage);

    b.drawNineSlice('ui_panel_dark', 10, stripY, 430, stripH, 6, 1.5, 1, 1, 1, 0.9);
    const totalClaimableChests = getClaimableChapterChestCount(this.save);
    const curChHasClaimable = CHAPTER_CHEST_TIERS.some((t) => canClaimChapterChest(this.save, curCh, t));
    // Row 1 (y = stripY + 14): If past chapter has unclaimed chests, offer instant 1-tap claim (zero ghost red dot!)
    if (totalClaimableChests > 0 && !curChHasClaimable) {
      this.registerButton('btn_claim_all_past_chests', 14, stripY + 2, 422, 24, () => {
        let sumCoins = 0;
        let sumCrates = 0;
        let sumCount = 0;
        for (let chI = 1; chI <= MAX_CAMPAIGN_CHAPTER; chI++) {
          for (const t of CHAPTER_CHEST_TIERS) {
            if (canClaimChapterChest(this.save, chI, t)) {
              const r = claimChapterChest(this.save, chI, t);
              if (r.ok) {
                sumCoins += r.coins;
                sumCrates += r.crates;
                sumCount++;
              }
            }
          }
        }
        if (sumCount > 0) {
          this.persistSave();
          this.platform.playSfx('vault_jackpot');
          this.platform.vibrate('confirm');
          this.showToast(`一键领完 ${sumCount} 个往期宝箱！+${formatCompactNum(sumCoins)}币 +${sumCrates}盲盒`);
        }
      });
      b.drawNineSlice('ui_btn_gold', 14, stripY + 2, 422, 23, 4, 1.2);
      this.drawIconLabel('ui_chest', `有 ${totalClaimableChests} 个往期章节宝箱待领 · 点击一键全领!`, 225, stripY + 14, 13, '#181425', 'center', 14, 1, 408);
    } else if (nextHook.claimableChest || curMuts.length === 0) {
      this.drawIconLabel('ui_spark', nextHook.text, 225, stripY + 14, 13, nextHook.accentHex, 'center', 14, 1, 412);
    } else {
      const mutColor = STAGE_MUTATORS[curMuts[0]].colorHex;
      this.drawIconLabel('ui_bolt', `本关词条 ${mutBanner}`, 225, stripY + 14, 13, mutColor, 'center', 14, 1, 412);
    }

    // Row 2 (y = stripY + 28..54): Left 30-Zone Progress + Right 3 Clickable Milestone Chests (3/7/10!)
    b.drawLabel(`第${curCh}章·${chZone} (${chCleared}/10)`, 18, stripY + 41, 13, '#CBD5E1', 'left', 1, 3, 184);
    for (let ti = 0; ti < CHAPTER_CHEST_TIERS.length; ti++) {
      const tier = CHAPTER_CHEST_TIERS[ti];
      const cx = 208 + ti * 74;
      const cyChest = stripY + 28;
      const cw = 70;
      const chBtn = 26;
      const ready = canClaimChapterChest(this.save, curCh, tier);
      const claimed = isChapterChestClaimed(this.save, curCh, tier);
      const rw = getChapterChestReward(curCh, tier);
      const bounce = ready ? Math.sin(this.animTime * 9 + ti) * 1.5 : 0;

      this.registerButton(`btn_ch_chest_${curCh}_${tier}`, cx, cyChest, cw, chBtn, () => {
        if (ready) {
          const res = claimChapterChest(this.save, curCh, tier);
          if (res.ok) {
            this.persistSave();
            this.platform.playSfx('upgrade');
            this.platform.vibrate('confirm');
            this.showToast(`开启第${curCh}章 ${tier}关${res.label}！+${formatCompactNum(res.coins)}币 +${res.crates}盲盒`);
          }
        } else if (claimed) {
          this.showToast(`第${curCh}章 ${tier}关${rw.label}已领取！`);
        } else {
          this.showToast(`本章累计通关 ${tier} 关可领${rw.label}（+${formatCompactNum(rw.coins)}币 +${rw.crates}盲盒，当前 ${chCleared}/${tier}）`);
        }
      });

      b.drawNineSlice(
        ready ? 'ui_btn_gold' : claimed ? 'ui_panel_cyan' : 'ui_panel_card',
        cx,
        cyChest + bounce,
        cw,
        chBtn,
        4,
        1.2
      );
      const chestLabel = claimed ? `${tier}✓` : ready ? `领${rw.label}` : `${tier}关箱`;
      b.drawLabel(
        chestLabel,
        cx + cw * 0.5,
        cyChest + 13 + bounce,
        13,
        ready ? '#181425' : claimed ? '#4ADE80' : '#E2E8F0',
        'center',
        1,
        3,
        cw - 6
      );
    }

    // 3b. Giant Open-Air Animated Naiwa Squad Diorama (cleanly positioned below 58px Chapter Chest Strip!)
    const dioTop = dy + stripH + 4;
    const dioH = Math.max(160, dh - stripH - 4);
    const dummyY = dioTop + 26;
    const centerGroundY = dioTop + Math.round(dioH * 0.62);
    const heroList = this.getDioramaHeroList();

    // Subtle open-air spotlight ring tracking live squad center (only when special heroes are present!)
    if (heroList.some((h) => h !== 'basic')) {
      b.drawSprite('vfx_shield_ring', 225 + this.lobbySquadOffX, centerGroundY + 14, 210, 78, 0.5, 0.5, 0, 0.45, 0.95, 0.72, 0.24);
    }

    // Patrolling target dummy monster at top of open-air diorama (zero whitewash!)
    const dm = this.lobbyDummy;
    if (dm.respawnTimer <= 0) {
      b.drawSprite('shadow_oval', dm.x, dummyY + 16, 40, 11);
      const dmSp = `mob_slime_${Math.floor(this.animTime * 6) % 2}`;
      const dHit = dm.hitFlash > 0 ? Math.min(1, dm.hitFlash / 0.1) : 0;
      const dSq = dHit > 0 ? 1.0 + dHit * 0.22 : 1.0 + Math.sin(this.animTime * 8) * 0.06;
      const dJit = dHit > 0 ? Math.sin(this.animTime * 90) * dHit * 2.6 : 0;
      b.drawSprite(dmSp, dm.x + dJit, dummyY - dHit * 2.5, 36 * dSq, 34 / dSq, 0.5, 0.5, 0, 1, 1, 1, 1, 0);
      if (dHit > 0.15) {
        this.pushPropGlow('vfx_sparkle_4pt', dm.x + dJit, dummyY + 8, 16 * dHit + 6, 16 * dHit + 6, this.animTime * 15, 1, 0.94, 0.5, 0.9 * dHit);
      }
      b.drawRect(dm.x - 20, dummyY - 24, 40, 5, 0.08, 0.08, 0.12, 0.88);
      b.drawRect(dm.x - 19, dummyY - 23, 38 * Math.max(0, dm.hp / dm.maxHp), 3, 1, 0.35, 0.35, 1);
    }

    for (const lb of this.lobbyBullets) {
      if (lb.active) {
        const pSp = this.resolveSprite(`proj_${lb.kind}`, 'proj_basic');
        b.drawSprite(pSp, lb.x, lb.y, 13, 15);
      }
    }

    // Deployed 4-Slot Lineup briskly strafing & chasing the patrolling dummy with crisp stride + live firing recoil!
    const flipPct = this.lobbyFlipTimer > 0 ? this.lobbyFlipTimer / 0.68 : 0;

    let capPosX = 225 + this.lobbySquadOffX;
    let capHeadTopY = centerGroundY - 46;
    const baseShowScale = heroList.length > 3 ? 1.12 : 1.22;
    for (let i = 0; i < heroList.length; i++) {
      const hid = heroList[i];
      const pos = this.getDioramaHeroPos(i, heroList.length, centerGroundY);
      const hRecoil = this.lobbyHeroRecoil[i] ?? 0;
      const drawHeroX = pos.x + this.lobbySquadOffX;
      const hTop = this.drawAnimatedNaiwa(hid, drawHeroX, pos.y, baseShowScale, i * 0.95, hRecoil, this.lobbySquadVelX, 0, flipPct);
      if (i === 0) {
        capPosX = drawHeroX;
        capHeadTopY = hTop;
        if (hid !== 'basic') {
          const cPulse = 0.8 + 0.2 * Math.sin(this.animTime * 6.5);
          this.pushPropGlow('vfx_halo_glow', capPosX, capHeadTopY - 8, 38 * cPulse, 18 * cPulse, 0, 1.0, 0.9, 0.28, 0.88);
          this.pushPropGlow(
            'vfx_sparkle_4pt',
            capPosX + 16,
            capHeadTopY - 14,
            16 * cPulse,
            16 * cPulse,
            this.animTime * 3.2,
            1.0,
            0.96,
            0.45,
            0.95
          );
        }
      }
    }
    this.flushPropGlows();
    this.drawPixelIcon('ui_crown', capPosX, Math.round(capHeadTopY - 12 - Math.sin(this.animTime * 3.6) * 2), 20);

    for (const p of this.puffPool) {
      if (p.active) {
        const st = Math.min(2, Math.floor((1 - p.life / p.maxLife) * 3));
        b.drawSprite(`vfx_puff_${st}`, p.x, p.y, 20 * p.scale, 20 * p.scale);
      }
    }

    // Tap anywhere in Diorama center (below Chapter Chest Strip!) -> Fun 360° celebratory backflip + cheer popup!
    this.registerButton('btn_naiwa_diorama', 88, dioTop + 8, 274, Math.max(80, dioH - 46), () => {
      this.lobbyFlipTimer = 0.68;
      const cheers = [
        '啊啊啊！整片草原我最能喊！',
        '今夜星光闪闪，金币进兜满满！',
        '路边塞传单意外捡到 +1 币！',
        '别笑了再笑空气墙都要裂了！',
        '银胶带封不住本鼠后空翻！',
        '82年特级脆萝卜罐头就位，开啃！'
      ];
      this.lobbyCheerText = cheers[Math.floor(this.animTime * 13) % cheers.length];
      this.save.coins += 1;
      this.persistSave();
      this.platform.playSfx('gate_good');
      this.spawnPuff(225, centerGroundY - 12, 2.0);
      this.spawnFloatNumber(225, centerGroundY - 46, '+1', true, 1.0, 0.9, 0.25);
    });

    for (const fn of this.floatPool) {
      if (!fn.active) continue;
      const a = Math.min(1, (fn.life / fn.maxLife) * 1.5);
      b.drawBitmapNumber(fn.text, fn.x, fn.y, 2.2, fn.r, fn.g, fn.b, a, 'center');
    }

    // Bottom of open-air diorama: Celebratory Cheer Pill while flipping, otherwise Meme Ultimate Switcher + 10-Tier 「山头声望碑」!
    if (this.lobbyFlipTimer > 0) {
      b.drawNineSlice('ui_panel_dark', 105, dy + dh - 34, 240, 30, 6, 1.5, 1, 1, 1, 0.86);
      b.drawLabel(this.lobbyCheerText, 225, dy + dh - 19, 14, '#FDE047');
    } else {
      const curUlt = ULTIMATE_MEME_DEFS[this.save.selectedUltimate] ?? ULTIMATE_MEME_DEFS.laugh;
      const pillY = dy + dh - 34;
      const pillH = 32;
      const ultPillX = 20;
      const ultPillW = 232;
      const pUltPill = this.registerButton('btn_diorama_ult_picker', ultPillX, pillY, ultPillW, pillH, () => {
        this.closeAllLobbyModals();
        this.showUltModal = true;
      });
      b.drawNineSlice('ui_btn_purple', ultPillX, pillY + (pUltPill ? 1 : 0), ultPillW, pillH, 6, 1.5);
      this.drawIconLabel(
        'ui_star',
        `大招：${curUlt.name}`,
        ultPillX + ultPillW * 0.5,
        pillY + pillH * 0.5 + (pUltPill ? 1 : 0),
        13,
        '#FFF9DB'
      );
      this.drawKeyCapBadge('U', ultPillX + ultPillW - 4, pillY + 6 + (pUltPill ? 1 : 0), 'tr', false);

      // Right Pill: 10-Tier 「山头声望碑」 Milestones with live claimable red badge!
      const msClaimable = getClaimableMilestoneCount(this.save);
      const msPillX = 260;
      const msPillW = 170;
      const pMsPill = this.registerButton('btn_diorama_milestones', msPillX, pillY, msPillW, pillH, () => {
        this.closeAllLobbyModals();
        this.showMilestoneModal = true;
      });
      b.drawNineSlice(
        msClaimable > 0 ? 'ui_btn_gold' : 'ui_panel_cyan',
        msPillX,
        pillY + (pMsPill ? 1 : 0),
        msPillW,
        pillH,
        6,
        1.5
      );
      this.drawIconLabel(
        'ui_trophy',
        '山头声望碑',
        msPillX + msPillW * 0.5,
        pillY + pillH * 0.5 + (pMsPill ? 1 : 0),
        14,
        msClaimable > 0 ? '#181425' : '#FFF9DB'
      );
      if (msClaimable > 0) {
        b.drawNineSlice('ui_btn_red', msPillX + msPillW - 18, pillY - 6, 22, 20, 6, 1.5);
        b.drawLabel(`${msClaimable}`, msPillX + msPillW - 7, pillY + 4, 13, '#FFFFFF');
      }
    }

    // Floating Side Quick-Supply Orbs inside Diorama Margins (cleanly below 58px Chapter Chest Strip!)
    const orbMidY = Math.max(dioTop + 76, dioTop + Math.round(dioH * 0.44));
    const nowMs = Date.now();
    const freeSupply = getFreeSupplyPreview(this.save, nowMs);
    const patrol = computePatrolRewards(this.save, nowMs);

    // Top-Left Orb: Flowing Standee Patrol (68x68px, pulsing when ready!)
    const lx = 12;
    const patrolOrbY = orbMidY - 74;
    const patrolPulse = patrol.ready ? Math.sin(this.animTime * 7.5) * 2 : 0;
    const pPatrol = this.registerButton('btn_orb_patrol', lx, patrolOrbY, 68, 68, () => {
      this.closeAllLobbyModals();
      this.showPatrolModal = true;
    });
    b.drawNineSlice(
      patrol.ready ? 'ui_panel_cyan' : 'ui_panel_card',
      lx - patrolPulse * 0.5,
      patrolOrbY - patrolPulse * 0.5 + (pPatrol ? 2 : 0),
      68 + patrolPulse,
      68 + patrolPulse,
      6,
      2
    );
    b.drawSprite('eq_crate', lx + 34, patrolOrbY + 20, 24, 24);
    b.drawLabel('地洞囤粮', lx + 34, patrolOrbY + 42, 13, '#FFFFFF', 'center', 1, 3, 60);
    b.drawLabel(`+${formatCompactNum(patrol.coins)}`, lx + 34, patrolOrbY + 57, 13, '#FDE047', 'center', 1, 3, 60);
    if (patrol.crates > 0 || patrol.ready) {
      b.drawNineSlice('ui_btn_red', lx + 48, patrolOrbY - 4, 22, 22, 6, 1.5);
      b.drawLabel(patrol.crates > 0 ? `${Math.min(99, patrol.crates)}` : '!', lx + 59, patrolOrbY + 7, 13, '#FFFFFF');
    }

    // Bottom-Left Orb: 82-Year Peach Can Supply (68x68px, anchored to unlockedStage clearBonus!)
    const freeOrbY = orbMidY + 6;
    const pFree = this.registerButton('btn_orb_free_supply', lx, freeOrbY, 68, 68, () => {
      if (this.isRequestingAd) return;
      this.isRequestingAd = true;
      void this.platform
        .requestRewardedAd('lobby_free_coins')
        .then((ok) => {
          if (ok) {
            const claimed = claimFreeSupply(this.save, Date.now());
            const fly = recordGlobalFlyerWatch(this.save);
            this.persistSave();
            this.platform.playSfx('upgrade');
            const nextPreview = getFreeSupplyPreview(this.save, Date.now());
            const unlockNote =
              fly.newlyUnlocked.length > 0
                ? ` · 累计喊麦解锁【${fly.newlyUnlocked.map((h) => ConfigRegistry.bundle.heroes[h]?.name || h).join('、')}】！`
                : '';
            const extra =
              nextPreview.fullChargesLeft > 0
                ? `（本关满罐余${nextPreview.fullChargesLeft}/${FREE_SUPPLY_FULL_CHARGES}）`
                : '（推新关或3分钟后补满）';
            this.showToast(`82年脆萝卜罐头 +${formatCompactNum(claimed.coins)} 币 · 累计喊麦${fly.totalFlyers}份${extra}${unlockNote}`);
          }
        })
        .finally(() => {
          this.isRequestingAd = false;
        });
    });
    b.drawNineSlice(freeSupply.diminished ? 'ui_panel_card' : 'ui_btn_gold', lx, freeOrbY + (pFree ? 2 : 0), 68, 68, 6, 2);
    b.drawSprite('vfx_coin', lx + 34, freeOrbY + 19, 22, 22);
    const freeTextHex = freeSupply.diminished ? '#CBD5E1' : '#181425';
    b.drawLabel('脆萝卜罐头', lx + 34, freeOrbY + 41, 13, freeTextHex, 'center', 1, 3, 60);
    b.drawLabel(`+${formatCompactNum(freeSupply.coins)}`, lx + 34, freeOrbY + 57, 13, freeSupply.diminished ? '#FDE047' : '#181425', 'center', 1, 3, 60);
    if (freeSupply.fullChargesLeft > 0) {
      b.drawNineSlice('ui_btn_green', lx + 46, freeOrbY - 4, 24, 20, 6, 1.5);
      b.drawLabel(`${freeSupply.fullChargesLeft}`, lx + 58, freeOrbY + 6, 13, '#FFF9DB');
    }

    // Right Orb(s): Pandora Milk Crates xN (when pendingCrates > 0) & Pre-run Airdrop (68x68px)
    const rx = this.viewW - 12 - 68;
    const crates = this.save.armory.pendingCrates;
    if (crates > 0) {
      const crateOrbY = orbMidY - 74;
      const cPulse = Math.sin(this.animTime * 7.5) * 2;
      const pCrateOrb = this.registerButton('btn_orb_crates', rx, crateOrbY, 68, 68, () => {
        this.lobbyTab = 'armory';
        this.showToast('点击下方【开盲盒】合成神装！');
      });
      b.drawNineSlice(
        'ui_panel_cyan',
        rx - cPulse * 0.5,
        crateOrbY - cPulse * 0.5 + (pCrateOrb ? 2 : 0),
        68 + cPulse,
        68 + cPulse,
        6,
        2
      );
      b.drawSprite('eq_crate', rx + 34, crateOrbY + 23, 28, 28);
      b.drawLabel(`盲盒×${Math.min(99, crates)}`, rx + 34, crateOrbY + 52, 13, '#FFFFFF', 'center', 1, 3, 60);
      b.drawNineSlice('ui_btn_red', rx + 48, crateOrbY - 4, 22, 22, 6, 1.5);
      b.drawLabel(`${Math.min(99, crates)}`, rx + 59, crateOrbY + 7, 13, '#FFFFFF');

      const dropOrbY = orbMidY + 6;
      this.renderAirdropOrb(rx, dropOrbY);
    } else {
      this.renderAirdropOrb(rx, orbMidY - 34);
    }

    // 4. Dual Thumb-Zone Bottom CTA Row (h = 74px: Left Trials Hall + Right Campaign Battle!)
    const ctaH = lay.ctaH;
    const ctaY = lay.ctaY;
    const pulse = Math.sin(this.animTime * 5.2) * 2.5;

    // Left Trials Hall Button (x = 14, w = 146, h = 74, ui_btn_gold)
    const trialsX = 14;
    const trialsW = 146;
    const pTrials = this.registerButton('btn_open_trials', trialsX, ctaY, trialsW, ctaH, () => {
      this.closeAllLobbyModals();
      this.showTrialsModal = true;
    });
    b.drawNineSlice('ui_btn_gold', trialsX, ctaY + (pTrials ? 2 : 0), trialsW, ctaH, 6, 2);
    this.drawIconLabel('ui_trophy', '历练副本', trialsX + trialsW * 0.5, ctaY + 26, 18, '#181425');
    b.drawLabel('矿洞 · 魔神试炼', trialsX + trialsW * 0.5, ctaY + 52, 13, '#181425');

    // Right Campaign CTA (x = 168, w = 268, h = 74, ui_btn_green)
    const ctaX = 168;
    const ctaW = 268;
    const ctaCenterX = ctaX + ctaW * 0.5;
    const pStart = this.registerButton('btn_start_battle', ctaX, ctaY, ctaW, ctaH, () => this.startBattle());
    b.drawNineSlice(
      'ui_btn_green',
      ctaX - pulse * 0.5,
      ctaY - pulse * 0.5 + (pStart ? 2 : 0),
      ctaW + pulse,
      ctaH + pulse,
      6,
      2
    );
    if (this.hasAdAirdrop) {
      this.drawIconLabel('ui_play', '开始突击', ctaCenterX, ctaY + 27, 23, '#FFFFFF');
      this.drawIconLabel('ui_bolt', '空投双英雄已挂载', ctaCenterX, ctaY + 54, 13, '#FDE047');
    } else {
      this.drawIconLabel('ui_play', '开始突击', ctaCenterX, ctaY + ctaH * 0.5, 23, '#FFFFFF');
    }
    this.drawKeyCapBadge('空格', ctaX + ctaW - 6, ctaY + ctaH - 5 + (pStart ? 2 : 0), 'br', true);

    // First-run onboarding hand pointing cleanly to Primary Campaign CTA without blocking
    if (!this.save.tutorial.moved2D && Object.keys(this.save.clearedStages).length === 0) {
      const bob = Math.sin(this.animTime * 8) * 5;
      b.drawSprite('ui_hand', ctaX + ctaW - 26, ctaY + 52 + bob, 30, 32);
    }
  }

  private renderAirdropOrb(rx: number, ry: number): void {
    const b = this.batcher;
    const pDrop = this.registerButton('btn_orb_airdrop', rx, ry, 68, 68, () => {
      if (this.hasAdAirdrop) {
        this.showToast('战前空投已就绪，点击【开始突击】立即生效！');
        return;
      }
      if (this.isRequestingAd) return;
      this.isRequestingAd = true;
      void this.platform
        .requestRewardedAd('pre_run_airdrop')
        .then((ok) => {
          if (ok) {
            this.hasAdAirdrop = true;
            const fly = recordGlobalFlyerWatch(this.save);
            this.persistSave();
            this.platform.playSfx('upgrade');
            this.showToast(`战前空投就绪：双英雄助战 + 开局高能大招！（累计喊麦 ${fly.totalFlyers} 份）`);
          }
        })
        .finally(() => {
          this.isRequestingAd = false;
        });
    });
    b.drawNineSlice(this.hasAdAirdrop ? 'ui_btn_green' : 'ui_btn_purple', rx, ry + (pDrop ? 2 : 0), 68, 68, 6, 2);
    const ultDef = ULTIMATE_MEME_DEFS[this.save.selectedUltimate] ?? ULTIMATE_MEME_DEFS.laugh;
    b.drawSprite(this.resolveSprite(ultDef.spriteKey, 'hero_basic_0'), rx + 34, ry + 20, 26, 26);
    b.drawLabel(this.hasAdAirdrop ? '已挂载' : '战前空投', rx + 34, ry + 42, 13, '#FFF9DB', 'center', 1, 3, 60);
    b.drawLabel('+25%攻', rx + 34, ry + 57, 13, '#FDE047', 'center', 1, 3, 60);
  }

  // ============================================================================
  // TAB 2: [兵工厂] DEDICATED FULL-SCREEN MERGE ARMORY
  // ============================================================================

  private renderLobbyArmoryTab(lay: LobbyLayoutMetrics): void {
    const b = this.batcher;
    const arm = this.save.armory;
    const isActivelyDragging = this.dragArmoryIdx >= 0 && this.dragMoved;
    const draggedItem = isActivelyDragging ? arm.grid[this.dragArmoryIdx] : null;
    const minDropLv = getChapterMinDropLevel(this.save.unlockedStage);

    if (this.selectedArmoryIdx >= 0 && !arm.grid[this.selectedArmoryIdx]) {
      this.selectedArmoryIdx = -1;
    }

    b.drawNineSlice('ui_panel_dark', 10, lay.deckY, 430, lay.deckH, 6, 2);

    // 1. Top 4 Equipped Gear Slots enlarged to 98 x 90px (14px slot name + 15px Lv.X badge)
    const eqW = 98;
    const eqH = 90;
    const eqGap = 6;
    const eqStartX = Math.round((this.viewW - (eqW * 4 + eqGap * 3)) * 0.5);
    const eqY = lay.deckY + 8;

    for (let i = 0; i < EQUIP_SLOT_ORDER.length; i++) {
      const slot = EQUIP_SLOT_ORDER[i];
      const meta = SLOT_META[slot];
      const eq = arm.equipped[slot];
      const slotUnlocked = isArmorySlotUnlocked(this.save, slot);
      const reqStage = ARMORY_SLOT_UNLOCK_CLEAR_STAGE[slot];
      const ex = eqStartX + i * (eqW + eqGap);
      this.armoryEquipRects[slot] = { x: ex, y: eqY, w: eqW, h: eqH };

      const canReceiveDrag =
        slotUnlocked &&
        draggedItem !== null &&
        draggedItem.slot === slot &&
        (!eq || (eq.level === draggedItem.level && eq.level < MAX_EQUIP_LEVEL) || eq.level < draggedItem.level);

      const panelKey = !slotUnlocked ? 'ui_panel_dark' : canReceiveDrag ? 'ui_btn_green' : eq ? 'ui_panel_cyan' : 'ui_panel_card';
      b.drawNineSlice(panelKey, ex, eqY, eqW, eqH, 6, 2);

      b.drawLabel(meta.slotLabel, ex + eqW * 0.5, eqY + 16, 14, !slotUnlocked ? '#64748B' : eq ? '#FFF9DB' : '#8B9BB4');

      if (!slotUnlocked) {
        this.drawPixelIcon('ui_lock', ex + eqW * 0.5, eqY + 46, 28, 0.82, 0.84, 0.9, 0.85);
        b.drawLabel(`第${reqStage}关解锁`, ex + eqW * 0.5, eqY + 75, 13, '#94A3B8');
      } else if (eq) {
        const rar = getRarityVisual(eq.level);
        const eqSp = this.resolveSprite(getArmoryItemSpriteKey(eq.slot, eq.level), meta.spriteKey);
        b.drawSprite(eqSp, ex + eqW * 0.5, eqY + 46, 38, 38);
        if (eq.level >= 2) {
          this.pushPropGlow('vfx_glow_orb', ex + eqW * 0.5, eqY + 46, 48, 48, 0, rar.r, rar.g, rar.b, 0.48);
          this.pushPropGlow('vfx_sparkle_4pt', ex + eqW * 0.5 + 16, eqY + 32, 13, 13, this.animTime * 2.5 + i, rar.r, rar.g, rar.b, 0.85);
        }
        b.drawLabel(`${rar.tierName} Lv.${eq.level}`, ex + eqW * 0.5, eqY + 75, 13, rar.colorHex, 'center', 1, 3, eqW - 14);
      } else {
        b.drawSprite(meta.spriteKey, ex + eqW * 0.5, eqY + 46, 32, 32, 0.5, 0.5, 0, 0.4, 0.45, 0.55, 0.5);
        b.drawLabel('待穿戴', ex + eqW * 0.5, eqY + 75, 14, '#64748B');
      }

      this.registerButton(`inspect_eq_${slot}`, ex, eqY, eqW, eqH, () => {
        this.selectedArmoryIdx = -1;
        if (!slotUnlocked) {
          this.inspectedLine1 = `【${meta.slotLabel}】槽位未解锁`;
          this.inspectedLine2 = `通关第 ${reqStage} 关后解锁该装备槽与掉落`;
          this.showToast(`通关第 ${reqStage} 关解锁【${meta.slotLabel}】！`);
        } else if (eq) {
          const info = getItemSummary(eq);
          this.inspectedLine1 = `已穿戴【${info.title}】`;
          this.inspectedLine2 = info.effectText;
        } else {
          this.inspectedLine1 = `【${meta.slotLabel}】槽位为空`;
          this.inspectedLine2 = `点选工作台装备可穿戴或拆解返币（当前保底 Lv.${minDropLv}）`;
        }
      });
    }

    // 2. Clear 56px Selected Item Action Strip (穿戴 & 拆解返币) / Total Gear Bonus Inspector Strip
    const stripY = eqY + eqH + 6;
    const stripH = 56;
    b.drawNineSlice('ui_panel_card', 18, stripY, 414, stripH, 6, 1.5);
    const bonuses = computeArmoryBonuses(arm);
    const selItem = this.selectedArmoryIdx >= 0 ? arm.grid[this.selectedArmoryIdx] : null;

    if (selItem) {
      const selInfo = getItemSummary(selItem);
      const selSp = this.resolveSprite(
        getArmoryItemSpriteKey(selItem.slot, selItem.level),
        SLOT_META[selItem.slot].spriteKey
      );
      b.drawSprite(selSp, 38, stripY + 28, 30, 30);

      const eqCur = arm.equipped[selItem.slot];
      const unlockedSlots = getUnlockedArmorySlots(this.save);
      const canQuickEquip = unlockedSlots.includes(selItem.slot) && (!eqCur || selItem.level > eqCur.level);
      const maxStatChars = canQuickEquip ? 13 : 17;
      const shortStat =
        selInfo.effectText.length > maxStatChars
          ? `${selInfo.effectText.slice(0, maxStatChars - 1)}…`
          : selInfo.effectText;

      b.drawLabel(selInfo.title, 58, stripY + 18, 13, '#FDE047', 'left', 1, 3, canQuickEquip ? 178 : 234);
      b.drawLabel(shortStat, 58, stripY + 40, 13, '#A5F3FC', 'left', 1, 3, canQuickEquip ? 178 : 234);

      if (canQuickEquip) {
        const pEquip = this.registerButton('btn_armory_sel_equip', 244, stripY + 7, 66, 42, () => {
          const sIdx = this.selectedArmoryIdx;
          const targetItem = sIdx >= 0 ? arm.grid[sIdx] : null;
          if (!targetItem) {
            this.selectedArmoryIdx = -1;
            return;
          }
          const curUnlocked = getUnlockedArmorySlots(this.save);
          if (!curUnlocked.includes(targetItem.slot)) {
            this.showToast('该装备槽位尚未解锁！');
            return;
          }
          const info = getItemSummary(targetItem);
          const res = dragGridToEquipSlot(arm, sIdx, targetItem.slot, curUnlocked);
          if (res === 'equipped' || res === 'merged') {
            this.platform.playSfx('upgrade');
            this.inspectedLine1 = `已穿戴【${info.title}】`;
            this.inspectedLine2 = info.effectText;
            this.showToast(`已穿戴【${info.title}】！`);
            this.selectedArmoryIdx = -1;
            this.persistSave();
          }
        });
        b.drawNineSlice('ui_btn_green', 244, stripY + 7 + (pEquip ? 1 : 0), 66, 42, 6, 1.5);
        this.drawIconLabel('ui_up', '穿戴', 277, stripY + 28 + (pEquip ? 1 : 0), 14, '#FFFFFF');
      }

      const disX = canQuickEquip ? 314 : 298;
      const disW = canQuickEquip ? 114 : 130;
      const disCoins = getDisassembleCoinValue(selItem, this.save.unlockedStage);
      const pDis = this.registerButton('btn_armory_sel_disassemble', disX, stripY + 7, disW, 42, () => {
        const sIdx = this.selectedArmoryIdx;
        const targetItem = sIdx >= 0 ? arm.grid[sIdx] : null;
        if (!targetItem) {
          this.selectedArmoryIdx = -1;
          return;
        }
        const info = getItemSummary(targetItem);
        const res = disassembleArmoryGridItem(arm, sIdx, this.save.unlockedStage);
        if (res) {
          this.save.coins += res.coins;
          this.platform.playSfx('armory_disassemble');
          const gr = this.armoryGridRects[sIdx];
          if (gr && gr.w > 0) {
            this.spawnPuff(gr.x + gr.w * 0.5, gr.y + gr.h * 0.5, 2.1);
          }
          this.selectedArmoryIdx = -1;
          this.inspectedLine1 = `已拆解【${info.title}】`;
          this.inspectedLine2 = `返还金币 +${formatCompactNum(res.coins)} · 工作台已腾出空位`;
          this.showToast(`已拆解【${info.title}】，返还 +${formatCompactNum(res.coins)} 金币！`);
          this.persistSave();
        }
      });
      b.drawNineSlice('ui_btn_red', disX, stripY + 7 + (pDis ? 1 : 0), disW, 42, 6, 1.5);
      this.drawIconLabel(
        'ui_trash',
        `拆解+${formatCompactNum(disCoins)}`,
        disX + disW * 0.5,
        stripY + 28 + (pDis ? 1 : 0),
        13,
        '#FFF9DB',
        'center',
        14,
        1,
        disW - 10
      );
    } else if (this.inspectedLine1) {
      b.drawLabel(this.inspectedLine1, 225, stripY + 18, 14, '#FDE047', 'center', 1, 3, 396);
      b.drawLabel(this.inspectedLine2 || '点击装备可穿戴/拆解返币，拖拽同级装备即可合成！', 225, stripY + 40, 13, '#A5F3FC', 'center', 1, 3, 396);
    } else if (bonuses.gearPowerBonus > 0) {
      b.drawLabel(
        `神装总加成：火力+${Math.round((bonuses.atkMult - 1) * 100)}% · 弹道+${bonuses.bonusPellets} · 暴击+${Math.round(bonuses.critChanceBonus * 100)}%`,
        225,
        stripY + 18,
        14,
        '#FDE047',
        'center',
        1,
        3,
        396
      );
      b.drawLabel(
        `冰缓${Math.round(bonuses.frostSlowPct * 100)}% · 弹射+${bonuses.bounceCount} · 圣盾+${bonuses.startingShields} · 大招+${Math.round((bonuses.ultDamageMult - 1) * 100)}%`,
        225,
        stripY + 40,
        13,
        '#A5F3FC',
        'center',
        1,
        3,
        396
      );
    } else {
      this.drawIconLabel('ui_spark', `章节保底掉落 Lv.${minDropLv} · 最高可合至 Lv.${MAX_EQUIP_LEVEL} 不朽神装`, 225, stripY + 18, 14, '#FDE047', 'center', 16, 1, 396);
      b.drawLabel('点击装备可穿戴/拆解返币，拖拽两件同级装备合成升阶！', 225, stripY + 40, 13, '#E2E8F0', 'center', 1, 3, 396);
    }

    // 3. Enlarged 3 x 4 Drag-and-Drop Merge Workbench (responsive height so never overlaps bottom actions!)
    const actionH = 60;
    const actionY = lay.deckY + lay.deckH - actionH - 8;
    const gridAreaTop = stripY + stripH + 6;
    const gridAreaH = Math.max(220, actionY - gridAreaTop - 6);
    const cellW = 98;
    const colGap = 6;
    const rowGap = 6;
    const cellH = Math.min(104, Math.max(70, Math.floor((gridAreaH - rowGap * (ARMORY_GRID_ROWS - 1)) / ARMORY_GRID_ROWS)));
    const totalGridH = cellH * ARMORY_GRID_ROWS + rowGap * (ARMORY_GRID_ROWS - 1);
    const gridStartY = gridAreaTop + Math.max(0, Math.floor((gridAreaH - totalGridH) * 0.5));
    const gridStartX = Math.round((this.viewW - (cellW * ARMORY_GRID_COLS + colGap * (ARMORY_GRID_COLS - 1))) * 0.5);

    for (let r = 0; r < ARMORY_GRID_ROWS; r++) {
      for (let c = 0; c < ARMORY_GRID_COLS; c++) {
        const idx = r * ARMORY_GRID_COLS + c;
        const cx = gridStartX + c * (cellW + colGap);
        const cy = gridStartY + r * (cellH + rowGap);
        this.armoryGridRects[idx] = { x: cx, y: cy, w: cellW, h: cellH };

        const cellItem = arm.grid[idx];
        const isMergeTarget =
          draggedItem !== null &&
          idx !== this.dragArmoryIdx &&
          cellItem !== null &&
          cellItem.slot === draggedItem.slot &&
          cellItem.level === draggedItem.level &&
          cellItem.level < MAX_EQUIP_LEVEL;
        const isSelected = idx === this.selectedArmoryIdx && cellItem !== null && !this.dragMoved;

        const bgKey = isMergeTarget
          ? 'ui_btn_gold'
          : isSelected
            ? 'ui_panel_cyan'
            : cellItem
              ? 'ui_panel_card'
              : 'ui_panel_dark';
        b.drawNineSlice(bgKey, cx, cy, cellW, cellH, 6, 2);

        if (isSelected) {
          b.drawRect(cx + 3, cy + 2, cellW - 6, 2, 1.0, 0.88, 0.28, 0.96);
          b.drawRect(cx + 3, cy + cellH - 4, cellW - 6, 2, 1.0, 0.88, 0.28, 0.96);
        }

        if (cellItem && !(isActivelyDragging && idx === this.dragArmoryIdx)) {
          const meta = SLOT_META[cellItem.slot];
          const rar = getRarityVisual(cellItem.level);
          const cellSp = this.resolveSprite(getArmoryItemSpriteKey(cellItem.slot, cellItem.level), meta.spriteKey);
          b.drawSprite(cellSp, cx + cellW * 0.5, cy + cellH * 0.4, 44, 44);
          if (cellItem.level >= 2 || isSelected) {
            this.pushPropGlow(
              'vfx_glow_orb',
              cx + cellW * 0.5,
              cy + cellH * 0.4,
              isSelected ? 62 : 54,
              isSelected ? 62 : 54,
              0,
              isSelected ? 1.0 : rar.r,
              isSelected ? 0.9 : rar.g,
              isSelected ? 0.35 : rar.b,
              isSelected ? 0.52 : 0.42
            );
          }
          b.drawLabel(
            `${rar.tierName} Lv.${cellItem.level}`,
            cx + cellW * 0.5,
            cy + cellH - 16,
            13,
            isMergeTarget ? '#181425' : rar.colorHex,
            'center',
            1,
            3,
            cellW - 14
          );

          if (isSelected) {
            b.drawNineSlice('ui_btn_gold', cx + cellW - 22, cy + 2, 20, 20, 4, 1);
            b.drawLabel('✓', cx + cellW - 12, cy + 12, 13, '#181425');
          }
        }
      }
    }
    this.flushPropGlows();

    // 4. Bottom Action Row (h = 60px big buttons, 16px text, chapter minDropLv & chapter craft pricing!)
    const craftCost = getCraftCoinCost(arm, this.save.unlockedStage);
    const hasFreeCrate = arm.pendingCrates > 0;
    this.openCrateBtnRect = { x: 18, y: actionY, w: 146, h: actionH };

    const pCraft = this.registerButton('btn_armory_craft', 18, actionY, 146, actionH, () => {
      const floorLv = getChapterMinDropLevel(this.save.unlockedStage);
      const unlockedSlots = getUnlockedArmorySlots(this.save);
      if (arm.pendingCrates > 0) {
        arm.pendingCrates--;
        const res = spawnArmoryItem(arm, (Date.now() ^ (arm.nextUid * 2654435761)) | 0, floorLv, unlockedSlots, this.save.unlockedStage);
        if (res) {
          if (res.recycledCoins > 0) this.save.coins += res.recycledCoins;
          const info = getItemSummary(res.item);
          const gr = this.armoryGridRects[res.gridIndex];
          this.spawnPuff(gr.x + gr.w * 0.5, gr.y + gr.h * 0.5, 2.0);
          this.platform.playSfx('barrel_break');
          this.inspectedLine1 = `开出【${info.title}】`;
          this.inspectedLine2 = info.effectText;
          if (this.selectedArmoryIdx >= 0 && !arm.grid[this.selectedArmoryIdx]) {
            this.selectedArmoryIdx = -1;
          }
          this.persistSave();
        }
      } else if (this.save.coins >= craftCost) {
        this.save.coins -= craftCost;
        const res = spawnArmoryItem(arm, (Date.now() ^ (arm.nextUid * 2246822519)) | 0, floorLv, unlockedSlots, this.save.unlockedStage);
        if (res) {
          if (res.recycledCoins > 0) this.save.coins += res.recycledCoins;
          const info = getItemSummary(res.item);
          const gr = this.armoryGridRects[res.gridIndex];
          this.spawnPuff(gr.x + gr.w * 0.5, gr.y + gr.h * 0.5, 2.0);
          this.platform.playSfx('coin');
          this.inspectedLine1 = `打造【${info.title}】`;
          this.inspectedLine2 = info.effectText;
          if (this.selectedArmoryIdx >= 0 && !arm.grid[this.selectedArmoryIdx]) {
            this.selectedArmoryIdx = -1;
          }
          this.persistSave();
        }
      } else {
        this.showToast(`金币不足（需 ${formatCompactNum(craftCost)} 币）`);
      }
    });

    b.drawNineSlice(
      hasFreeCrate ? 'ui_btn_green' : this.save.coins >= craftCost ? 'ui_btn_gold' : 'ui_btn_gray',
      18,
      actionY + (pCraft ? 2 : 0),
      146,
      actionH,
      6,
      2
    );
    if (hasFreeCrate) {
      this.drawIconLabel('ui_crate', `开盲盒(${arm.pendingCrates})`, 91, actionY + 30, 15, '#FFFFFF', 'center', 17, 1, 134);
    } else {
      this.drawIconLabel(
        'ui_anvil',
        `打造(${formatCompactNum(craftCost)})`,
        91,
        actionY + 30,
        15,
        this.save.coins >= craftCost ? '#181425' : '#FFFFFF',
        'center',
        17,
        1,
        134
      );
    }

    // Quick Auto-Merge / Full-Workbench Auto-Recycle Button (respecting unlocked slots & chapter-scaled coin refund!)
    const unlockedSlotsForBtn = getUnlockedArmorySlots(this.save);
    const isFullUnmergeable =
      countEmptyGridCells(arm) === 0 && findFirstMergePair(arm, unlockedSlotsForBtn) === null;
    const pQuick = this.registerButton('btn_armory_quick', 170, actionY, 120, actionH, () => {
      const curUnlocked = getUnlockedArmorySlots(this.save);
      if (countEmptyGridCells(arm) === 0 && findFirstMergePair(arm, curUnlocked) === null) {
        const res = recycleRedundantGridItems(arm, this.save.unlockedStage, curUnlocked);
        if (this.selectedArmoryIdx >= 0 && !arm.grid[this.selectedArmoryIdx]) {
          this.selectedArmoryIdx = -1;
        }
        if (res.count > 0) {
          this.save.coins += res.coins;
          this.platform.playSfx('upgrade');
          this.inspectedLine1 = `已排齐工作台并清理 ${res.count} 件最低阶旧装`;
          this.inspectedLine2 = `已保留高阶合成坯 · 回收 +${formatCompactNum(res.coins)} 币！`;
          this.showToast(`一键整理：保留高阶坯，仅清理 ${res.count} 件最低阶旧装 +${formatCompactNum(res.coins)} 币！`);
          this.persistSave();
        } else {
          this.platform.playSfx('upgrade');
          this.inspectedLine1 = '已自动穿戴最优装备并按品阶排齐工作台';
          this.inspectedLine2 = '所有高阶合成坯均已安全保留！';
          this.showToast('一键整理完成：已按品阶排齐并保留全部高阶合成坯！');
          this.persistSave();
        }
        return;
      }

      const cnt = quickMergeAndEquipAll(arm, curUnlocked);
      if (this.selectedArmoryIdx >= 0 && !arm.grid[this.selectedArmoryIdx]) {
        this.selectedArmoryIdx = -1;
      }
      if (cnt > 0) {
        this.save.tutorial.mergedFirstGear = true;
        this.platform.playSfx('upgrade');
        this.showToast(`一键完成 ${cnt} 次合成与穿戴！`);
        this.persistSave();
      } else {
        this.showToast('当前暂无可合成或更高阶装备');
      }
    });
    b.drawNineSlice(isFullUnmergeable ? 'ui_btn_gold' : 'ui_panel_cyan', 170, actionY + (pQuick ? 2 : 0), 120, actionH, 6, 2);
    this.drawIconLabel(
      isFullUnmergeable ? 'ui_recycle' : 'ui_spark',
      isFullUnmergeable ? '一键整理' : '一键合成',
      230,
      actionY + 30,
      16,
      isFullUnmergeable ? '#181425' : '#FFFFFF'
    );

    // Ad Armory Supply Box (Wave A: persisted daily cap = 3, drops 2x floorLv gear to close arbitrage exploit!)
    const ad3DateKey = formatUtcDateKey(Date.now());
    const ad3FullLeft = getDailyArmoryAdRemaining(this.save, ad3DateKey);
    const pAdChest = this.registerButton('btn_armory_ad3', 296, actionY, 136, actionH, () => {
      if (this.isRequestingAd) return;
      if (ad3FullLeft <= 0) {
        this.showToast(`今日免费装备箱已领满 ${DAILY_ARMORY_AD_LIMIT} 次，明日重置！`);
        return;
      }
      this.isRequestingAd = true;
      void this.platform
        .requestRewardedAd('lobby_free_coins')
        .then((ok) => {
          if (ok && consumeDailyArmoryAd(this.save, formatUtcDateKey(Date.now()))) {
            const floorLv = getChapterMinDropLevel(this.save.unlockedStage);
            const curUnlocked = getUnlockedArmorySlots(this.save);
            if (countEmptyGridCells(arm) < 2) quickMergeAndEquipAll(arm, curUnlocked);
            let spawned = 0;
            for (let k = 0; k < 2; k++) {
              const r = spawnArmoryItem(arm, (Date.now() + k * 7919) | 0, floorLv, curUnlocked, this.save.unlockedStage);
              if (r) {
                if (r.recycledCoins > 0) this.save.coins += r.recycledCoins;
                spawned++;
              }
            }
            const fly = recordGlobalFlyerWatch(this.save);
            this.platform.playSfx('upgrade');
            this.showToast(`免费装备箱开出 ${spawned} 件 Lv.${floorLv} 装备！（累计喊麦 ${fly.totalFlyers} 份）`);
            this.persistSave();
          }
        })
        .finally(() => {
          this.isRequestingAd = false;
        });
    });
    b.drawNineSlice(ad3FullLeft > 0 ? 'ui_btn_purple' : 'ui_btn_gray', 296, actionY + (pAdChest ? 2 : 0), 136, actionH, 6, 2);
    this.drawIconLabel('ui_chest', ad3FullLeft > 0 ? `高阶箱(${ad3FullLeft})` : '已领完', 364, actionY + 30, 16, '#FFF9DB');

    for (const p of this.puffPool) {
      if (p.active) {
        const st = Math.min(2, Math.floor((1 - p.life / p.maxLife) * 3));
        b.drawSprite(`vfx_puff_${st}`, p.x, p.y, 20 * p.scale, 20 * p.scale);
      }
    }

    // Floating Ghost Sprite while actively dragging an item
    if (draggedItem) {
      const meta = SLOT_META[draggedItem.slot];
      const rar = getRarityVisual(draggedItem.level);
      const dragSp = this.resolveSprite(getArmoryItemSpriteKey(draggedItem.slot, draggedItem.level), meta.spriteKey);
      b.drawSprite(dragSp, this.dragPointerX, this.dragPointerY - 10, 52, 52);
      b.drawLabel(`Lv.${draggedItem.level}`, this.dragPointerX, this.dragPointerY + 24, 16, rar.colorHex);
    }

    // Step 4 Onboarding Animated Hand Guide on the Armory Workbench
    if (!this.save.tutorial.mergedFirstGear && !draggedItem) {
      const pair = findFirstMergePair(arm);
      if (pair) {
        const srcR = this.armoryGridRects[pair.fromIdx];
        const dstR = pair.toEquipSlot ? this.armoryEquipRects[pair.toEquipSlot] : this.armoryGridRects[pair.toIdx];
        const t = (this.animTime * 1.15) % 1;
        const hx = srcR.x + srcR.w * 0.5 + (dstR.x + dstR.w * 0.5 - (srcR.x + srcR.w * 0.5)) * t;
        const hy = srcR.y + srcR.h * 0.5 + (dstR.y + dstR.h * 0.5 - (srcR.y + srcR.h * 0.5)) * t;
        b.drawLine(srcR.x + srcR.w * 0.5, srcR.y + srcR.h * 0.5, dstR.x + dstR.w * 0.5, dstR.y + dstR.h * 0.5, 3, 1, 0.9, 0.2, 0.65);
        b.drawSprite('ui_hand', hx + 8, hy + 10, 30, 32);
      } else if (hasFreeCrate) {
        const bob = Math.sin(this.animTime * 8) * 5;
        b.drawSprite(
          'ui_hand',
          this.openCrateBtnRect.x + this.openCrateBtnRect.w * 0.8,
          this.openCrateBtnRect.y + 38 + bob,
          30,
          32
        );
      }
    }
  }

  // ============================================================================
  // TAB 3: [图鉴] 4-SLOT LINEUP / FACTION SYNERGY DECK + 11-NAIWA HERO CODEX
  // ============================================================================

  private renderLobbyWardrobeTab(lay: LobbyLayoutMetrics): void {
    const b = this.batcher;
    b.drawNineSlice('ui_panel_dark', 10, lay.deckY, 430, lay.deckH, 6, 2);

    // 1. Sleek 144px Header Deck with Top-Left 2-Mode Switch: [旱獭全谱] / [反派图鉴] (zero extra vertical height!)
    const lineup = sanitizeLineup(this.save);
    const synergies = computeLineupSynergies(this.save);
    const deckTop = lay.deckY + 6;
    const deckBoxH = 144;
    b.drawNineSlice('ui_panel_card', 16, deckTop, 418, deckBoxH, 6, 2);

    const claimableVillains = getClaimableVillainCodexCount(this.save);

    const pModeHero = this.registerButton('btn_codex_mode_heroes', 22, deckTop + 4, 104, 30, () => {
      if (this.codexMode !== 'heroes') {
        this.codexMode = 'heroes';
        this.wardrobeScrollY = 0;
        this.wardrobeScrollVel = 0;
        this.platform.playSfx('tab_switch');
      }
    });
    b.drawNineSlice(
      this.codexMode === 'heroes' ? 'ui_btn_gold' : 'ui_panel_dark',
      22,
      deckTop + 4 + (pModeHero ? 1 : 0),
      104,
      30,
      6,
      1.5
    );
    this.drawIconLabel(
      'ui_book',
      '旱獭全谱',
      74,
      deckTop + 19 + (pModeHero ? 1 : 0),
      13,
      this.codexMode === 'heroes' ? '#181425' : '#CBD5E1',
      'center',
      14,
      1,
      94
    );
    this.drawKeyCapBadge('Q', 22, deckTop - 8 + (pModeHero ? 1 : 0), 'tl', this.codexMode === 'heroes');

    const pModeVillain = this.registerButton('btn_codex_mode_villains', 130, deckTop + 4, 110, 30, () => {
      if (this.codexMode !== 'villains') {
        this.codexMode = 'villains';
        this.wardrobeScrollY = 0;
        this.wardrobeScrollVel = 0;
        this.platform.playSfx('tab_switch');
      }
    });
    b.drawNineSlice(
      this.codexMode === 'villains' ? 'ui_btn_purple' : 'ui_panel_dark',
      130,
      deckTop + 4 + (pModeVillain ? 1 : 0),
      110,
      30,
      6,
      1.5
    );
    this.drawIconLabel(
      'ui_skull',
      '反派图鉴',
      185,
      deckTop + 19 + (pModeVillain ? 1 : 0),
      13,
      this.codexMode === 'villains' ? '#FDE047' : '#CBD5E1',
      'center',
      14,
      1,
      96
    );
    this.drawKeyCapBadge('E', 130, deckTop - 8 + (pModeVillain ? 1 : 0), 'tl', this.codexMode === 'villains');
    if (claimableVillains > 0) {
      b.drawNineSlice('ui_btn_red', 222, deckTop, 22, 18, 4, 1);
      b.drawLabel(
        claimableVillains > 9 ? '9+' : `${claimableVillains}`,
        233,
        deckTop + 9,
        13,
        '#FFFFFF'
      );
    }

    if (this.codexMode === 'villains') {
      this.renderVillainCodexSection(lay, deckTop, deckBoxH, claimableVillains);
      return;
    }

    const pSwapUlt = this.registerButton('btn_wardrobe_ult_picker', 246, deckTop + 4, 84, 30, () => {
      this.closeAllLobbyModals();
      this.showUltModal = true;
    });
    b.drawNineSlice('ui_btn_purple', 246, deckTop + 4 + (pSwapUlt ? 1 : 0), 84, 30, 6, 1.5);
    this.drawIconLabel('ui_star', '换大招', 288, deckTop + 19 + (pSwapUlt ? 1 : 0), 13, '#FFF9DB');
    this.drawKeyCapBadge('U', 246, deckTop - 8 + (pSwapUlt ? 1 : 0), 'tl', false);

    const pAuto = this.registerButton('btn_auto_lineup', 334, deckTop + 4, 94, 30, () => {
      autoSelectStrongestLineup(this.save);
      this.persistSave();
      this.platform.playSfx('upgrade');
      const capId = sanitizeLineup(this.save)[0] ?? 'basic';
      const capName = ConfigRegistry.bundle.heroes[capId]?.name ?? '主力鼠';
      this.showToast(`已自动编入最强阵容！队长：【${capName}】`);
    });
    b.drawNineSlice('ui_btn_gold', 334, deckTop + 4 + (pAuto ? 1 : 0), 94, 30, 6, 1.5);
    this.drawIconLabel('ui_spark', '一键最强', 381, deckTop + 19 + (pAuto ? 1 : 0), 13, '#181425');

    // 4 Spacious Lineup Slots (86x74px each, gap = 6px) with scissor-clipped normalized sprites & crisp top/bottom badges!
    const slotW = 86;
    const slotH = 74;
    const slotGap = 6;
    const slotStartX = Math.round((this.viewW - (slotW * MAX_LINEUP_SLOTS + slotGap * (MAX_LINEUP_SLOTS - 1))) * 0.5);
    const slotY = deckTop + 37;

    for (let s = 0; s < MAX_LINEUP_SLOTS; s++) {
      const sx = slotStartX + s * (slotW + slotGap);
      const slotHero = lineup[s];
      const isCapSlot = s === 0;

      const pSlot = this.registerButton(`btn_lineup_slot_${s}`, sx, slotY, slotW, slotH, () => {
        if (!slotHero) {
          this.showToast('点击下方已解锁土拨鼠的【上阵】按钮加入编队！');
          return;
        }
        const hName = ConfigRegistry.bundle.heroes[slotHero]?.name ?? '主力鼠';
        if (isCapSlot) {
          this.detailHeroId = slotHero;
          return;
        }
        if (setLineupCaptain(this.save, slotHero)) {
          this.persistSave();
          this.platform.playSfx('upgrade');
          this.showToast(`已任命【${hName}】为队长（全队攻击+20%）！`);
        }
      });

      const sy = slotY + (pSlot ? 1 : 0);
      if (isCapSlot) {
        b.drawNineSlice('ui_panel_cyan', sx, sy, slotW, slotH, 6, 2);
        b.drawRect(sx + 2, sy + 1, slotW - 4, 2, 1.0, 0.88, 0.28, 0.95);
        b.drawRect(sx + 2, sy + slotH - 3, slotW - 4, 2, 1.0, 0.88, 0.28, 0.95);
      } else {
        b.drawNineSlice('ui_panel_dark', sx, sy, slotW, slotH, 6, 1.5, 1, 1, 1, slotHero ? 0.96 : 0.72);
      }

      if (slotHero) {
        const lv = this.save.heroes[slotHero]?.level ?? 1;
        const sAscTier = getHeroAscensionTier(lv);
        const sTierScale = sAscTier === 3 ? 1.14 : sAscTier === 2 ? 1.1 : sAscTier === 1 ? 1.05 : 1.0;
        // All 20 marmot heroes share normalized body height in atlas -> keep uniform scale across lineup slots!
        const fitScale = (slotHero === 'wukong' && sAscTier >= 1 ? 0.60 : 0.65) / sTierScale;
        // Scissor-clip hero sprite strictly to middle portrait zone so plumes/wings NEVER overlap top/bottom badges!
        b.setScissorLogical(sx + 3, sy + 18, slotW - 6, slotH - 34);
        this.drawAnimatedNaiwa(slotHero, sx + slotW * 0.5, sy + 49, fitScale, s * 0.95, 0, 0, 0);
        this.flushPropGlows();
        b.clearScissor();

        b.drawRect(sx + 14, sy + slotH - 16, slotW - 28, 14, 0.05, 0.08, 0.14, 0.9);
        b.drawLabel(`★${lv}`, sx + slotW * 0.5, sy + slotH - 9, 13, isCapSlot ? '#FDE047' : '#FFF9DB');
      } else {
        b.drawLabel('+ 空位', sx + slotW * 0.5, sy + 44, 13, '#64748B');
      }

      // Draw crisp slot role header ON TOP with dark backing strip so text is 100% readable!
      b.drawRect(sx + 4, sy + 2, slotW - 8, 16, 0.05, 0.08, 0.15, 0.78);
      if (isCapSlot) {
        this.drawIconLabel('ui_crown', '队长', sx + slotW * 0.5, sy + 10, 13, '#FDE047', 'center', 13);
      } else {
        b.drawLabel(`主力${s + 1}`, sx + slotW * 0.5, sy + 10, 13, '#A5F3FC');
      }
    }

    // Active Faction Bond Bar (h = 26px, 13px crisp text with auto-fit maxWidth)
    const bondY = deckTop + 114;
    b.drawNineSlice('ui_panel_dark', 22, bondY, 406, 26, 6, 1.5);
    const activeBonds = synergies.activeBonds.filter((bd) => bd.tier >= 2);
    if (activeBonds.length > 0) {
      const b0 = activeBonds[0];
      const cleanName0 = b0.name.replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '');
      const cleanName1 = activeBonds[1]?.name.replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '') ?? '';
      const bondText =
        activeBonds.length === 1
          ? `${cleanName0}(${b0.count}): ${b0.desc}`
          : `${cleanName0}(${b0.count}) · ${cleanName1}(${activeBonds[1].count}) 双羁绊!`;
      this.drawIconLabel(FACTION_TAG_META[b0.faction].iconKey, bondText, 225, bondY + 13, 13, b0.colorHex || '#FDE047', 'center', 15, 1, 392);
    } else {
      this.drawIconLabel(
        'ui_spark',
        '同系2/3只激活羁绊：奥术 · 功夫 · 赛博',
        225,
        bondY + 13,
        13,
        '#94A3B8',
        'center',
        15,
        1,
        392
      );
    }

    // 1b. v5.1 Abstract 草原土拨鼠 4-Channel Hero Filter Pills cleanly separated below Synergy Deck
    const filterY = deckTop + deckBoxH + 4;
    const filterSpecs: readonly { id: 'all' | 'purify' | 'gold' | 'ad'; label: string }[] = [
      { id: 'all', label: `全部(${ConfigRegistry.bundle.heroOrder.length})` },
      { id: 'purify', label: '灵魂感化' },
      { id: 'gold', label: '地洞市集' },
      { id: 'ad', label: '山头喊麦' }
    ];
    const fw = 98;
    const fg = 4;
    const fx0 = 22;
    for (let fi = 0; fi < filterSpecs.length; fi++) {
      const fs = filterSpecs[fi];
      const fx = fx0 + fi * (fw + fg);
      const active = this.wardrobeFilter === fs.id;
      const pF = this.registerButton(`wardrobe_filter_${fs.id}`, fx, filterY, fw, 32, () => {
        if (this.wardrobeFilter !== fs.id) {
          this.wardrobeFilter = fs.id;
          this.wardrobeScrollY = 0;
          this.wardrobeScrollVel = 0;
          this.platform.playSfx('click');
        }
      });
      b.drawNineSlice(active ? 'ui_btn_gold' : 'ui_panel_dark', fx, filterY + (pF ? 1 : 0), fw, 32, 6, 1.5);
      b.drawLabel(fs.label, fx + fw * 0.5, filterY + 16 + (pF ? 1 : 0), 13, active ? '#181425' : '#CBD5E1', 'center', 1, 3, fw - 10);
      // Per-filter red dot indicator (zero mystery ghost dots!)
      if (fs.id !== 'all') {
        let dotReady = false;
        if (fs.id === 'ad' && !this.save.claimedFlyer100Reward && getGlobalFlyersSent(this.save) >= FLYER_GRAND_GOAL) {
          dotReady = true;
        } else {
          for (const hId of ALL_HERO_IDS) {
            const hc = ConfigRegistry.bundle.heroes[hId];
            if ((hc?.unlockMode || 'purify') !== fs.id) continue;
            const hst = this.save.heroes[hId];
            if (hst?.unlocked && canUpgradeHero(this.save, hId).ok) {
              dotReady = true;
              break;
            }
            if (!hst?.unlocked && fs.id === 'gold' && canBuyGoldHero(this.save, hId).ok) {
              dotReady = true;
              break;
            }
            if (!hst?.unlocked && fs.id === 'ad' && getAdHeroProgress(this.save, hId).readyToClaim) {
              dotReady = true;
              break;
            }
          }
        }
        if (dotReady) {
          b.drawRect(fx + fw - 10, filterY + 3, 7, 7, 0.96, 0.24, 0.34, 1);
        }
      }
    }

    // 2. Scrollable 20-Naiwa Codex Roster below the 180px Deck
    const contentY = lay.deckY + WARDROBE_DECK_HEADER_H;
    const contentH = Math.max(160, lay.deckH - WARDROBE_DECK_HEADER_H - 8);
    const maxScroll = this.getWardrobeMaxScroll();
    if (this.wardrobeScrollY > maxScroll) this.wardrobeScrollY = maxScroll;

    b.setScissorLogical(14, contentY, 422, contentH);

    const heroes = this.getFilteredWardrobeHeroes();
    for (let i = 0; i < heroes.length; i++) {
      const hid = heroes[i];
      const cfg = ConfigRegistry.bundle.heroes[hid];
      const hs = this.save.heroes[hid];
      const isUnlocked = hs?.unlocked === true;
      const isMaxStar = isUnlocked && hs.level >= HERO_MAX_STAR;
      const cost = getHeroCost(this.save, hid);
      const canBuy = canUpgradeHero(this.save, hid).ok;
      const pStage = HERO_PURIFY_STAGE[hid] ?? 2;
      const factionKey = HERO_FACTION_MAP[hid] ?? 'basic';
      const fMeta = FACTION_TAG_META[factionKey];
      const inLineup = isUnlocked && lineup.includes(hid);
      const isCaptain = isUnlocked && lineup[0] === hid;
      const ry = contentY + i * WARDROBE_CARD_STRIDE - this.wardrobeScrollY;

      if (ry + WARDROBE_CARD_H < contentY - 12 || ry > contentY + contentH + 12) continue;

      b.drawNineSlice('ui_panel_card', 16, ry, 418, WARDROBE_CARD_H, 6, 2);

      // Clickable Portrait & Info Zone (viewport-clipped hitbox -> zero partial-card click deadzone!)
      this.registerClippedButton(
        `detail_hero_${hid}`,
        20,
        ry + 6,
        isUnlocked ? 212 : 292,
        WARDROBE_CARD_H - 12,
        contentY,
        contentY + contentH,
        () => {
          this.closeAllLobbyModals();
          this.detailHeroId = hid;
        }
      );

      // 64x64 Preview Frame: Scissor-clipped & tier-normalized so plumes/wings NEVER escape portrait frame!
      b.drawNineSlice('ui_panel_dark', 24, ry + 12, 64, 64, 6, 1.5);
      const pTop = Math.max(contentY, ry + 14);
      const pBot = Math.min(contentY + contentH, ry + 74);
      if (pBot > pTop) {
        b.setScissorLogical(26, pTop, 60, pBot - pTop);
        if (isUnlocked) {
          const cAscTier = getHeroAscensionTier(hs?.level || 1);
          const cTierScale = cAscTier === 3 ? 1.14 : cAscTier === 2 ? 1.1 : cAscTier === 1 ? 1.05 : 1.0;
          const pScale = (hid === 'wukong' && cAscTier >= 1 ? 0.68 : 0.78) / cTierScale;
          this.drawAnimatedNaiwa(hid, 56, ry + 55, pScale, i * 1.05, 0, 0, 0);
          this.flushPropGlows();
        } else {
          const spKey = b.getFrame(`hero_${hid}_0`) ? `hero_${hid}_0` : 'hero_basic_0';
          const fr = b.getFrame(spKey);
          b.drawSprite('shadow_oval', 56, ry + 65, 26, 8, 0.5, 0.5, 0, 1, 1, 1, 0.55);
          if (fr) {
            const bob = Math.abs(Math.sin(this.animTime * 2.6 + i)) * 1.5;
            const sc = Math.min(0.84, 48 / Math.max(1, fr.w, fr.h));
            b.drawSprite(spKey, 56, Math.round(ry + 52 - bob), fr.w * sc, fr.h * sc, 0.5, 0.58, 0, 0.24, 0.25, 0.31, 0.96);
          }
          this.drawPixelIcon('ui_lock', 76, ry + 64, 18);
        }
        b.setScissorLogical(14, contentY, 422, contentH);
      }
      // Subtle crisp corner hint right below portrait
      b.drawRect(24, ry + 79, 64, 18, 0.06, 0.14, 0.24, 0.92);
      b.drawLabel('点看详情', 56, ry + 88, 13, '#67E8F9');

      // Line 1 (TOP FULL-WIDTH ROW ABOVE BUTTONS, y = ry + 19): Hero Name + ★Lv + Ascension Tier Tag (330px wide — ZERO button collision!)
      const hTierDef = getHeroTierDef(hs?.level || 1);
      if (isUnlocked) {
        const tierSuffix = hTierDef.tier > 0 ? ` [${hTierDef.shortTag}]` : '';
        b.drawLabel(
          `${cfg.name} ★${hs.level}${tierSuffix}`,
          94,
          ry + 19,
          15,
          hTierDef.tier > 0 ? hTierDef.colorHex : '#FDE047',
          'left',
          1,
          3,
          328
        );
      } else {
        b.drawLabel(cfg.name, 94, ry + 19, 16, '#CBD5E1', 'left', 1, 3, 210);
        this.drawIconLabel('ui_lock', '未获取', 422, ry + 19, 13, '#94A3B8', 'right', 14);
      }

      // Line 2 (y = ry + 53): Class + Role Tag (strictly inside x = 94..230 when unlocked!)
      const cMeta = HERO_CLASS_META[cfg.heroClass ?? 'striker'];
      if (isUnlocked) {
        b.drawLabel(`[${cMeta.label}·${fMeta.label}] ${cfg.roleTag}`, 94, ry + 53, 13, cMeta.colorHex, 'left', 1, 3, 136);
      } else {
        const shortSkill = cfg.desc.length > 8 ? `${cfg.desc.slice(0, 8)}…` : cfg.desc;
        b.drawLabel(`[${cMeta.label}·${fMeta.label}] ${shortSkill}`, 94, ry + 53, 13, cMeta.colorHex, 'left', 1, 3, 214);
      }

      // Line 3 (y = ry + 81): DPS & Deployment status when unlocked vs Multi-channel Unlock Requirement when locked!
      const unlockMode = cfg.unlockMode || 'purify';
      const goldChk = unlockMode === 'gold' ? canBuyGoldHero(this.save, hid) : null;
      const adProg = unlockMode === 'ad' ? getAdHeroProgress(this.save, hid) : null;
      if (isUnlocked) {
        const effPellets =
          hid === 'angel' ||
          hid === 'mecha' ||
          hid === 'caishen' ||
          hid === 'kungfu' ||
          hid === 'dj' ||
          hid === 'dino' ||
          hid === 'neko_astro' ||
          hid === 'abyss_dragon' ||
          hid === 'cosmos_god'
            ? Math.max(1, cfg.pellets)
            : 1;
        const dpsRatio = ((getHeroDamageMult(this.save, hid) * effPellets) / cfg.fireInterval).toFixed(1);
        const deployNote = isCaptain ? '队长+20%' : inLineup ? '出战中' : '待命';
        b.drawLabel(
          `秒伤 ${dpsRatio}x · ${deployNote}`,
          94,
          ry + 81,
          13,
          isCaptain ? '#FDE047' : inLineup ? '#4ADE80' : '#94A3B8',
          'left',
          1,
          3,
          136
        );
      } else if (unlockMode === 'gold') {
        const reqStg = cfg.unlockStageReq || 1;
        this.drawIconLabel(
          'ui_coin',
          goldChk?.reason === 'stage_locked'
            ? `第${reqStg}关开市集·${formatCompactNum(cfg.unlockCost)}`
            : `市集招徕·${formatCompactNum(cfg.unlockCost)}币`,
          94,
          ry + 81,
          13,
          '#FDE047',
          'left',
          14,
          1,
          214
        );
      } else if (unlockMode === 'ad' && adProg) {
        this.drawIconLabel(
          'ui_play',
          adProg.stageLocked
            ? `第${adProg.reqStage}关开 · 累计${adProg.watched}/${adProg.required}份`
            : adProg.readyToClaim
              ? `已达标 ${adProg.required}/${adProg.required}份 · 点此领`
              : `累计喊麦 ${adProg.watched}/${adProg.required}份`,
          94,
          ry + 81,
          13,
          adProg.readyToClaim ? '#4ADE80' : adProg.stageLocked ? '#94A3B8' : '#67E8F9',
          'left',
          14,
          1,
          214
        );
      } else {
        this.drawIconLabel('ui_spark', `通第${pStage}关感化魔王入籍`, 94, ry + 81, 13, '#F472B6', 'left', 14, 1, 214);
      }

      // Unlocked Hero Lineup Toggle Button BELOW Line 1 (74x48px at x = 236, y = ry + 41)
      if (isUnlocked) {
        const depX = 236;
        const depY = ry + 41;
        const depW = 74;
        const depH = 48;
        const pDep = this.registerClippedButton(
          `toggle_lineup_${hid}`,
          depX,
          depY,
          depW,
          depH,
          contentY,
          contentY + contentH,
          () => {
            if (isCaptain) {
              this.showToast('当前为出战队长（全队攻击+20%）');
              return;
            }
            const res = toggleHeroInLineup(this.save, hid);
            if (res === 'added') {
              this.persistSave();
              this.platform.playSfx('upgrade');
              this.showToast(`【${cfg.name}】已上阵！点上方头像可设队长`);
            } else if (res === 'removed') {
              this.persistSave();
              this.platform.playSfx('click');
              this.showToast(`【${cfg.name}】已换下`);
            } else if (res === 'full') {
              this.showToast('编队已满4只！点击已上阵可换下，或点上方【一键最强】');
            } else if (res === 'last_one') {
              this.showToast('编队至少需要保留 1 只出战土拨鼠！');
            }
          }
        );
        const depStyle = isCaptain ? 'ui_btn_gold' : inLineup ? 'ui_panel_cyan' : 'ui_panel_card';
        const depColor = isCaptain ? '#181425' : inLineup ? '#FFFFFF' : '#4ADE80';
        b.drawNineSlice(depStyle, depX, depY + (pDep ? 1 : 0), depW, depH, 6, 1.5);
        if (isCaptain) {
          this.drawIconLabel('ui_crown', '队长', depX + depW * 0.5, depY + depH * 0.5 + (pDep ? 1 : 0), 13, depColor, 'center', 14, 1, depW - 8);
        } else {
          b.drawLabel(
            inLineup ? '已上阵' : '+ 上阵',
            depX + depW * 0.5,
            depY + depH * 0.5 + (pDep ? 1 : 0),
            13,
            depColor,
            'center',
            1,
            3,
            depW - 8
          );
        }
      }

      // 108 x 52px Right Action Button BELOW Line 1 (x = 316, y = ry + 39)
      const btnX = 316;
      const btnY = ry + 39;
      const btnW = 108;
      const btnH = 52;
      this.registerClippedButton(`buy_hero_${hid}`, btnX, btnY, btnW, btnH, contentY, contentY + contentH, () => {
          if (!isUnlocked) {
            if (unlockMode === 'gold') {
              const chk = canBuyGoldHero(this.save, hid);
              if (chk.ok && buyGoldHero(this.save, hid)) {
                this.persistSave();
                this.platform.playSfx('upgrade');
                this.showToast(`市集招徕成功！【${cfg.name}】永久入籍编队！`);
              } else if (chk.reason === 'stage_locked') {
                this.showToast(`通关第 ${chk.reqStage} 关后即可在地洞市集招徕【${cfg.name}】！`);
              } else {
                this.showToast(`金币不足（需 ${formatCompactNum(chk.cost)} 币招徕【${cfg.name}】）`);
              }
              return;
            }
            if (unlockMode === 'ad') {
              const curAd = getAdHeroProgress(this.save, hid);
              if (curAd.stageLocked) {
                this.showToast(`通关第 ${curAd.reqStage} 关解锁【${cfg.name}】（当前累计喊麦 ${curAd.globalTotal}/${curAd.required} 份永久保留！）`);
                return;
              }
              if (curAd.readyToClaim) {
                const res = recordAdHeroWatch(this.save, hid);
                this.persistSave();
                this.platform.playSfx('upgrade');
                if (res.unlockedNow) {
                  this.showToast(`累计喊麦达标！【${cfg.name}】永久入籍编队！`);
                }
                return;
              }
              if (this.isRequestingAd) return;
              this.isRequestingAd = true;
              void this.platform
                .requestRewardedAd('hero_unlock')
                .then((ok) => {
                  if (!ok) return;
                  const res = recordAdHeroWatch(this.save, hid);
                  this.persistSave();
                  this.platform.playSfx('upgrade');
                  if (res.unlockedNow) {
                    this.showToast(`累计 ${res.totalFlyers} 份传单达成！【${cfg.name}】永久入籍编队！`);
                  } else {
                    this.showToast(`全局累计喊麦 +1（${res.totalFlyers}/${res.required} 份），全档互通永不归零！`);
                  }
                })
                .finally(() => {
                  this.isRequestingAd = false;
                });
              return;
            }
            if (this.save.unlockedStage >= pStage) {
              this.save.selectedStage = pStage;
              this.persistSave();
              this.lobbyTab = 'battle';
            }
            this.showToast(`通关第 ${pStage} 关击败并净化魔王即可收编【${cfg.name}】！`);
            return;
          }
          const upgChk = canUpgradeHero(this.save, hid);
          if (upgChk.reason === 'max_level') {
            this.showToast(`【${cfg.name}】已达最高 ★${HERO_MAX_STAR} 五重战神满阶！`);
            return;
          }
          if (upgChk.reason === 'stage_locked') {
            this.showToast(`通关第 ${upgChk.reqStage} 关即可为【${cfg.name}】突破至${HERO_ASCENSION_TIERS[upgChk.nextTier].title}！`);
            return;
          }
          if (!upgChk.ok) {
            this.showToast(`金币不足（需 ${formatCompactNum(upgChk.cost)} 币）`);
            return;
          }
          const uRes = upgradeHeroLevel(this.save, hid);
          if (uRes.ok) {
            this.persistSave();
            this.platform.playSfx('upgrade');
            if (uRes.didBreakthrough) {
              this.startAscensionCeremony(hid, uRes.prevLevel, uRes.newLevel, uRes.newTier);
            } else {
              this.showToast(`【${cfg.name}】升至 ★${uRes.newLevel}！`);
            }
          }
        });

      const rowUpgChk = isUnlocked ? canUpgradeHero(this.save, hid) : null;
      if (!isUnlocked) {
        if (unlockMode === 'gold') {
          const canGold = goldChk?.ok === true;
          b.drawNineSlice(canGold ? 'ui_btn_gold' : 'ui_btn_gray', btnX, btnY, btnW, btnH, 6, 2);
          b.drawLabel(
            goldChk?.reason === 'stage_locked' ? `通第${cfg.unlockStageReq}关` : '市集招徕',
            btnX + btnW * 0.5,
            btnY + 17,
            14,
            canGold ? '#181425' : '#E2E8F0',
            'center',
            1,
            3,
            btnW - 10
          );
          this.drawIconLabel('ui_coin', formatCompactNum(cfg.unlockCost), btnX + btnW * 0.5, btnY + 37, 13, canGold ? '#181425' : '#FDE047', 'center', 14, 1, btnW - 10);
        } else if (unlockMode === 'ad' && adProg) {
          b.drawNineSlice(
            adProg.readyToClaim ? 'ui_btn_gold' : adProg.stageLocked ? 'ui_btn_gray' : 'ui_btn_purple',
            btnX,
            btnY,
            btnW,
            btnH,
            6,
            2
          );
          if (adProg.stageLocked) {
            this.drawIconLabel('ui_lock', `通第${adProg.reqStage}关`, btnX + btnW * 0.5, btnY + 17, 13, '#CBD5E1', 'center', 14, 1, btnW - 10);
            b.drawLabel(`累计${adProg.watched}/${adProg.required}`, btnX + btnW * 0.5, btnY + 37, 13, '#94A3B8', 'center', 1, 3, btnW - 10);
          } else if (adProg.readyToClaim) {
            this.drawIconLabel('ui_star', '立即入籍', btnX + btnW * 0.5, btnY + 17, 14, '#181425', 'center', 14, 1, btnW - 10);
            b.drawLabel(`${adProg.required}/${adProg.required}份`, btnX + btnW * 0.5, btnY + 37, 13, '#181425', 'center', 1, 3, btnW - 10);
          } else {
            this.drawIconLabel('ui_play', '大喇叭喊麦', btnX + btnW * 0.5, btnY + 17, 13, '#FDE047', 'center', 14, 1, btnW - 10);
            b.drawLabel(`累计${adProg.watched}/${adProg.required}`, btnX + btnW * 0.5, btnY + 37, 13, '#FFFFFF', 'center', 1, 3, btnW - 10);
          }
        } else {
          b.drawNineSlice('ui_btn_gray', btnX, btnY, btnW, btnH, 6, 2);
          this.drawIconLabel('ui_lock', '未获取', btnX + btnW * 0.5, btnY + 17, 14, '#CBD5E1', 'center', 14, 1, btnW - 10);
          b.drawLabel(`第${pStage}关感化`, btnX + btnW * 0.5, btnY + 37, 13, '#94A3B8', 'center', 1, 3, btnW - 10);
        }
      } else if (isMaxStar) {
        b.drawNineSlice('ui_panel_cyan', btnX, btnY, btnW, btnH, 6, 2);
        b.drawLabel(`★${HERO_MAX_STAR} 满阶`, btnX + btnW * 0.5, btnY + 26, 15, '#FDE047', 'center', 1, 3, btnW - 10);
      } else if (rowUpgChk?.isBreakthrough) {
        const btReady = rowUpgChk.ok;
        const btLocked = rowUpgChk.reason === 'stage_locked';
        b.drawNineSlice(btReady ? 'ui_btn_gold' : 'ui_btn_gray', btnX, btnY, btnW, btnH, 6, 2);
        b.drawLabel(
          btLocked ? `通第${rowUpgChk.reqStage}关` : `${rowUpgChk.nextTier}阶突破!`,
          btnX + btnW * 0.5,
          btnY + 17,
          14,
          btReady ? '#181425' : '#FDE047',
          'center',
          1,
          3,
          btnW - 10
        );
        this.drawIconLabel('ui_coin', formatCompactNum(cost), btnX + btnW * 0.5, btnY + 37, 13, btReady ? '#181425' : '#FFF9DB', 'center', 14, 1, btnW - 10);
      } else {
        b.drawNineSlice(canBuy ? 'ui_btn_green' : 'ui_btn_gray', btnX, btnY, btnW, btnH, 6, 2);
        b.drawLabel('升星强化', btnX + btnW * 0.5, btnY + 17, 15, '#FFFFFF', 'center', 1, 3, btnW - 10);
        this.drawIconLabel('ui_coin', formatCompactNum(cost), btnX + btnW * 0.5, btnY + 37, 14, '#FFF9DB', 'center', 14, 1, btnW - 10);
      }
    }

    // 4th Cumulative Flyer Tier Card (100 Flyers Grand Prize): visible in [路边传单] OR when claimable in [全部] (no ghost red dot!)
    const flyer100ReadyInAll =
      this.wardrobeFilter === 'all' && !this.save.claimedFlyer100Reward && getGlobalFlyersSent(this.save) >= FLYER_GRAND_GOAL;
    if (this.wardrobeFilter === 'ad' || flyer100ReadyInAll) {
      const grandRy = contentY + heroes.length * WARDROBE_CARD_STRIDE - this.wardrobeScrollY;
      if (grandRy + WARDROBE_CARD_H >= contentY - 12 && grandRy <= contentY + contentH + 12) {
        const gTotal = getGlobalFlyersSent(this.save);
        const gCapped = Math.min(FLYER_GRAND_GOAL, gTotal);
        const gClaimed = this.save.claimedFlyer100Reward;
        const gReady = !gClaimed && gTotal >= FLYER_GRAND_GOAL;

        b.drawNineSlice(gReady ? 'ui_panel_cyan' : 'ui_panel_card', 16, grandRy, 418, WARDROBE_CARD_H, 6, 2);
        b.drawNineSlice('ui_panel_dark', 24, grandRy + 12, 64, 64, 6, 1.5);
        b.drawSprite('eq_crate', 56, grandRy + 44, 38, 38);
        b.drawRect(24, grandRy + 79, 64, 18, 0.14, 0.1, 0.24, 0.92);
        b.drawLabel('100档礼', 56, grandRy + 88, 13, '#FDE047');

        b.drawLabel('山头百次喊麦终极大礼', 94, grandRy + 19, 15, '#FDE047', 'left', 1, 3, 326);
        b.drawLabel('喊麦土拨鼠全员+2★ · 2.5W币 + 5盲盒', 94, grandRy + 51, 13, '#A5F3FC', 'left', 1, 3, 214);
        this.drawIconLabel(
          'ui_play',
          `全档累计 ${gCapped}/${FLYER_GRAND_GOAL} 份（10/30/60/100）`,
          94,
          grandRy + 81,
          13,
          gClaimed ? '#4ADE80' : gReady ? '#FDE047' : '#CBD5E1',
          'left',
          14,
          1,
          214
        );

        const gBtnX = 316;
        const gBtnY = grandRy + 39;
        const gBtnW = 108;
        const gBtnH = 52;
        this.registerClippedButton('btn_flyer_100_grand', gBtnX, gBtnY, gBtnW, gBtnH, contentY, contentY + contentH, () => {
          if (gClaimed) {
            this.showToast('百次喊麦终极大礼已领取，感谢草原模范喊麦员！');
            return;
          }
            if (gReady) {
              const prize = claimFlyer100GrandReward(this.save);
              if (prize.ok) {
                this.persistSave();
                this.platform.playSfx('upgrade');
                this.showToast(`百次喊麦大礼到账：+2.5W币 +5盲盒，已入籍喊麦土拨鼠全部 +2★！`, 4.0);
              }
              return;
            }
            if (this.isRequestingAd) return;
            this.isRequestingAd = true;
            void this.platform
              .requestRewardedAd('hero_unlock')
              .then((ok) => {
                if (!ok) return;
                const res = recordGlobalFlyerWatch(this.save);
                this.persistSave();
                this.platform.playSfx('upgrade');
                const unlockTxt =
                  res.newlyUnlocked.length > 0
                    ? ` · 解锁【${res.newlyUnlocked.map((h) => ConfigRegistry.bundle.heroes[h]?.name || h).join('、')}】！`
                    : '';
                this.showToast(`全局累计喊麦 +1（${res.totalFlyers}/100 份），永不归零！${unlockTxt}`);
              })
              .finally(() => {
                this.isRequestingAd = false;
              });
          });
        b.drawNineSlice(gClaimed ? 'ui_btn_gray' : gReady ? 'ui_btn_gold' : 'ui_btn_purple', gBtnX, gBtnY, gBtnW, gBtnH, 6, 2);
        if (gClaimed) {
          b.drawLabel('已领取', gBtnX + gBtnW * 0.5, gBtnY + 26, 15, '#94A3B8', 'center', 1, 3, gBtnW - 10);
        } else if (gReady) {
          this.drawIconLabel('ui_chest', '领百份礼', gBtnX + gBtnW * 0.5, gBtnY + 17, 13, '#181425', 'center', 14, 1, gBtnW - 10);
          b.drawLabel('100/100', gBtnX + gBtnW * 0.5, gBtnY + 37, 13, '#181425', 'center', 1, 3, gBtnW - 10);
        } else {
          this.drawIconLabel('ui_play', '大喇叭喊麦', gBtnX + gBtnW * 0.5, gBtnY + 17, 13, '#FDE047', 'center', 14, 1, gBtnW - 10);
          b.drawLabel(`累计${gCapped}/100`, gBtnX + gBtnW * 0.5, gBtnY + 37, 13, '#FFFFFF', 'center', 1, 3, gBtnW - 10);
        }
      }
    }

    this.flushPropGlows();
    b.clearScissor();

    // Subtle crisp vertical scrollbar thumb along right edge so players can see scroll range cleanly
    if (maxScroll > 2) {
      const trackX = 435;
      const trackY = contentY + 4;
      const trackH = Math.max(24, contentH - 8);
      const totalH = contentH + maxScroll;
      const thumbH = Math.max(28, Math.round((contentH / totalH) * trackH));
      const thumbY = trackY + Math.round((this.wardrobeScrollY / maxScroll) * (trackH - thumbH));
      b.drawRect(trackX, trackY, 4, trackH, 0.15, 0.2, 0.3, 0.45);
      b.drawRect(trackX, thumbY, 4, thumbH, 0.4, 0.88, 0.98, 0.88);
    }
  }

  private renderVillainCodexSection(
    lay: LobbyLayoutMetrics,
    deckTop: number,
    deckBoxH: number,
    claimableCount: number
  ): void {
    const b = this.batcher;
    const allMobs = Object.keys(ConfigRegistry.bundle.monsters);
    const allBosses = Object.keys(ConfigRegistry.bundle.bosses);
    const totalMobs = allMobs.length;
    const totalBosses = allBosses.length;
    const totalEntries = totalMobs + totalBosses;

    let discoveredMobs = 0;
    for (const mid of allMobs) {
      if (getVillainKillCount(this.save, 'mob', mid) > 0) discoveredMobs++;
    }
    let discoveredBosses = 0;
    for (const bid of allBosses) {
      if (getVillainKillCount(this.save, 'boss', bid) > 0) discoveredBosses++;
    }
    const discoveredTotal = discoveredMobs + discoveredBosses;
    const claimedTotal = Math.min(totalEntries, this.save.claimedCodexEntries?.length ?? 0);
    const atkBonusPct = (getVillainCodexAtkMult(this.save) - 1) * 100;

    // Top-right button: [一键领赏(N)] when claimable > 0, else collection status pill
    if (claimableCount > 0) {
      const pClaimAll = this.registerButton('btn_villain_claim_all', 246, deckTop + 4, 182, 30, () => {
        const res = claimAllVillainCodexEntries(this.save);
        if (res.count > 0) {
          this.persistSave();
          this.platform.playSfx('upgrade');
          this.platform.vibrate('confirm');
          const addPct = (res.count * VILLAIN_CODEX_ATK_PER_ENTRY * 100).toFixed(1);
          this.showToast(`一键领赏 ${res.count} 项！+${formatCompactNum(res.coins)}币 · 永久攻击+${addPct}%`);
        }
      });
      b.drawNineSlice('ui_btn_gold', 246, deckTop + 4 + (pClaimAll ? 1 : 0), 182, 30, 6, 1.5);
      this.drawIconLabel(
        'ui_chest',
        `一键领赏(${claimableCount})`,
        337,
        deckTop + 19 + (pClaimAll ? 1 : 0),
        13,
        '#181425',
        'center',
        15,
        1,
        172
      );
    } else {
      b.drawNineSlice('ui_panel_dark', 246, deckTop + 4, 182, 30, 6, 1.5);
      this.drawIconLabel(
        'ui_star',
        `已收录 ${claimedTotal}/${totalEntries}`,
        337,
        deckTop + 19,
        13,
        '#67E8F9',
        'center',
        14,
        1,
        172
      );
    }

    // Summary Box inside 144px Deck (y = deckTop + 38..deckTop + 139)
    b.drawNineSlice('ui_panel_dark', 22, deckTop + 38, 406, 100, 6, 1.5);
    b.drawLabel(
      `反派百科 · 已遇 ${discoveredTotal}/${totalEntries}（小怪 ${discoveredMobs}/${totalMobs} · 首领 ${discoveredBosses}/${totalBosses}）`,
      225,
      deckTop + 53,
      13,
      '#E2E8F0',
      'center',
      1,
      3,
      394
    );

    // Collection Progress Bar
    const barX = 30;
    const barY = deckTop + 67;
    const barW = 390;
    const barH = 18;
    const ratio = totalEntries > 0 ? Math.max(0, Math.min(1, claimedTotal / totalEntries)) : 0;
    b.drawRect(barX, barY, barW, barH, 0.06, 0.08, 0.14, 0.96);
    b.drawRect(barX + 2, barY + 2, Math.round((barW - 4) * ratio), barH - 4, 0.22, 0.78, 0.96, 1);
    b.drawLabel(
      `图鉴收录进度 ${claimedTotal}/${totalEntries}（${Math.round(ratio * 100)}%）`,
      225,
      barY + 9,
      13,
      '#FFF9DB'
    );

    // Permanent ATK Bonus Banner
    this.drawIconLabel(
      'ui_sword',
      `永久全军攻击加成：+${atkBonusPct.toFixed(1)}%（满50图鉴 +25.0%）`,
      225,
      deckTop + 104,
      14,
      '#FDE047',
      'center',
      15,
      1,
      394
    );
    b.drawLabel(
      '首杀反派解锁词条，领赏即享金币与永久全军攻击加成！',
      225,
      deckTop + 126,
      13,
      '#94A3B8',
      'center',
      1,
      3,
      394
    );

    // 3 Filter Pills right below Deck (exact same filterY as Hero Codex!)
    const filterY = deckTop + deckBoxH + 4;
    const vFilters: readonly { id: 'all' | 'mobs' | 'bosses'; label: string }[] = [
      { id: 'all', label: `全部(${totalEntries})` },
      { id: 'mobs', label: `小怪(${totalMobs})` },
      { id: 'bosses', label: `首领(${totalBosses})` }
    ];
    const fw = 132;
    const fg = 5;
    const fx0 = 22;
    for (let fi = 0; fi < vFilters.length; fi++) {
      const fs = vFilters[fi];
      const fx = fx0 + fi * (fw + fg);
      const active = this.villainFilter === fs.id;
      const pF = this.registerButton(`villain_filter_${fs.id}`, fx, filterY, fw, 32, () => {
        if (this.villainFilter !== fs.id) {
          this.villainFilter = fs.id;
          this.wardrobeScrollY = 0;
          this.wardrobeScrollVel = 0;
          this.platform.playSfx('click');
        }
      });
      b.drawNineSlice(active ? 'ui_btn_gold' : 'ui_panel_dark', fx, filterY + (pF ? 1 : 0), fw, 32, 6, 1.5);
      b.drawLabel(fs.label, fx + fw * 0.5, filterY + 16 + (pF ? 1 : 0), 13, active ? '#181425' : '#CBD5E1', 'center', 1, 3, fw - 10);
    }

    // Scrollable Villain Roster
    const contentY = lay.deckY + WARDROBE_DECK_HEADER_H;
    const contentH = Math.max(160, lay.deckH - WARDROBE_DECK_HEADER_H - 8);
    const maxScroll = this.getWardrobeMaxScroll();
    if (this.wardrobeScrollY > maxScroll) this.wardrobeScrollY = maxScroll;

    b.setScissorLogical(14, contentY, 422, contentH);

    const entries = this.getFilteredVillainEntries();
    const frameBit = Math.floor(this.animTime * 4) % 2;

    for (let i = 0; i < entries.length; i++) {
      const ent = entries[i];
      const ry = contentY + i * WARDROBE_CARD_STRIDE - this.wardrobeScrollY;
      if (ry + WARDROBE_CARD_H < contentY - 12 || ry > contentY + contentH + 12) continue;

      const kills = getVillainKillCount(this.save, ent.kind, ent.id);
      const discovered = kills > 0;
      const claimed = isVillainCodexClaimed(this.save, ent.kind, ent.id);
      const claimable = discovered && !claimed;
      const rewardCoins = getVillainCodexRewardCoins(ent.kind, ent.id);

      const isBoss = ent.kind === 'boss';
      const mCfg = !isBoss ? ConfigRegistry.bundle.monsters[ent.id as MonsterId] : null;
      const bCfg = isBoss ? ConfigRegistry.bundle.bosses[ent.id as BossId] : null;
      const name = isBoss ? bCfg?.name ?? ent.id : mCfg?.name ?? ent.id;
      const isDarkHero = isBoss && bCfg?.bossTier === 'dark_hero';

      b.drawNineSlice(claimable ? 'ui_panel_cyan' : 'ui_panel_card', 16, ry, 418, WARDROBE_CARD_H, 6, 2);

      this.registerClippedButton(
        `detail_villain_${ent.kind}_${ent.id}`,
        20,
        ry + 6,
        290,
        WARDROBE_CARD_H - 12,
        contentY,
        contentY + contentH,
        () => {
          this.closeAllLobbyModals();
          this.detailVillain = { kind: ent.kind, id: ent.id };
        }
      );

      // 64x64 Scissor-clipped Villain Sprite Box
      b.drawNineSlice('ui_panel_dark', 24, ry + 12, 64, 64, 6, 1.5);
      const pTop = Math.max(contentY, ry + 14);
      const pBot = Math.min(contentY + contentH, ry + 74);
      if (pBot > pTop) {
        b.setScissorLogical(26, pTop, 60, pBot - pTop);
        const spKey = isBoss
          ? this.resolveBossSprite(ent.id as BossId, frameBit)
          : b.getFrame(`mob_${ent.id}_${frameBit}`)
            ? `mob_${ent.id}_${frameBit}`
            : b.getFrame(`mob_${ent.id}_0`)
              ? `mob_${ent.id}_0`
              : 'mob_slime_0';
        const fr = b.getFrame(spKey);
        if (fr) {
          const maxDim = Math.max(1, fr.w, fr.h);
          const sc = Math.min(1.25, 52 / maxDim);
          const bob = Math.abs(Math.sin(this.animTime * 3.4 + i)) * 2;
          if (discovered) {
            b.drawSprite(spKey, 56, Math.round(ry + 45 - bob), fr.w * sc, fr.h * sc, 0.5, 0.5, 0, 1, 1, 1, 1);
          } else {
            b.drawSprite(spKey, 56, Math.round(ry + 45 - bob), fr.w * sc, fr.h * sc, 0.5, 0.5, 0, 0.16, 0.18, 0.25, 0.94);
            this.drawPixelIcon('ui_lock', 74, ry + 62, 16);
          }
        }
        b.setScissorLogical(14, contentY, 422, contentH);
      }

      b.drawRect(24, ry + 79, 64, 18, 0.06, 0.14, 0.24, 0.92);
      b.drawLabel(discovered ? '点看详情' : '未遭遇', 56, ry + 88, 13, discovered ? '#67E8F9' : '#94A3B8');

      // Line 1 (y = ry + 19): Villain Name + Tier Tag
      const nameColor = !discovered
        ? '#94A3B8'
        : isDarkHero
          ? '#FDE047'
          : isBoss
            ? '#FFA8A8'
            : '#FFF9DB';
      b.drawLabel(name, 94, ry + 19, 15, nameColor, 'left', 1, 3, 232);
      const badgeText = isDarkHero ? '黑化魔王' : isBoss ? '星域首领' : '反派小怪';
      const badgeColor = isDarkHero ? '#E879F9' : isBoss ? '#FB923C' : '#67E8F9';
      b.drawLabel(badgeText, 422, ry + 19, 13, badgeColor, 'right', 1, 3, 86);

      // Line 2 (y = ry + 51): Trait / Phase Mechanism summary
      if (isBoss && bCfg) {
        const phases = bCfg.maxPhases || 2;
        const m2 = BOSS_PHASE_MECH_CN[bCfg.phase2Mechanic || 'escort_phalanx'] || '强化弹幕';
        const m2Short = m2.length > 10 ? `${m2.slice(0, 10)}…` : m2;
        b.drawLabel(`[${phases}阶段] ${m2Short}`, 94, ry + 51, 13, '#67E8F9', 'left', 1, 3, 214);
      } else if (mCfg) {
        const tInfo = MONSTER_TRAIT_CODEX[mCfg.trait] ?? MONSTER_TRAIT_CODEX.none;
        const mechShort = tInfo.mech.length > 11 ? `${tInfo.mech.slice(0, 11)}…` : tInfo.mech;
        b.drawLabel(`[${tInfo.tag}] ${mechShort}`, 94, ry + 51, 13, tInfo.colorHex, 'left', 1, 3, 214);
      }

      // Line 3 (y = ry + 81): Kill count & Affinity / First Stage
      const firstStg = this.getVillainFirstStage(ent.kind, ent.id);
      if (discovered) {
        const aff = isBoss ? getBossFactionAffinity(ent.id as BossId, 30) : null;
        const subLine = aff
          ? `已击破 ${kills} 次 · 弱${aff.weakLabel}+30%`
          : `已击破 ${kills} 次 · 首现第${firstStg}关`;
        b.drawLabel(subLine, 94, ry + 81, 13, '#4ADE80', 'left', 1, 3, 214);
      } else {
        b.drawLabel(`首现第 ${firstStg} 关 · 击败解锁`, 94, ry + 81, 13, '#94A3B8', 'left', 1, 3, 214);
      }

      // Right Action Button (x = 316, y = ry + 39, w = 108, h = 52)
      const btnX = 316;
      const btnY = ry + 39;
      const btnW = 108;
      const btnH = 52;
      this.registerClippedButton(
        `claim_villain_${ent.kind}_${ent.id}`,
        btnX,
        btnY,
        btnW,
        btnH,
        contentY,
        contentY + contentH,
        () => {
          if (claimable) {
            const res = claimVillainCodexEntry(this.save, ent.kind, ent.id);
            if (res.ok) {
              this.persistSave();
              this.platform.playSfx('upgrade');
              this.platform.vibrate('confirm');
              this.showToast(`收录【${name}】成功！+${formatCompactNum(res.coins)}币 · 永久攻击+0.5%`);
            }
          } else {
            this.closeAllLobbyModals();
            this.detailVillain = { kind: ent.kind, id: ent.id };
          }
        }
      );

      if (claimable) {
        b.drawNineSlice('ui_btn_gold', btnX, btnY, btnW, btnH, 6, 2);
        b.drawLabel('首遇领赏', btnX + btnW * 0.5, btnY + 17, 14, '#181425', 'center', 1, 3, btnW - 10);
        this.drawIconLabel('ui_coin', `+${rewardCoins}`, btnX + btnW * 0.5, btnY + 37, 13, '#181425', 'center', 14, 1, btnW - 10);
      } else if (claimed) {
        b.drawNineSlice('ui_panel_cyan', btnX, btnY, btnW, btnH, 6, 1.5);
        b.drawLabel('✓ 已收录', btnX + btnW * 0.5, btnY + 17, 14, '#4ADE80', 'center', 1, 3, btnW - 10);
        b.drawLabel('攻+0.5%', btnX + btnW * 0.5, btnY + 37, 13, '#FDE047', 'center', 1, 3, btnW - 10);
      } else {
        b.drawNineSlice('ui_btn_gray', btnX, btnY, btnW, btnH, 6, 2);
        b.drawLabel('未遭遇', btnX + btnW * 0.5, btnY + 17, 14, '#CBD5E1', 'center', 1, 3, btnW - 10);
        this.drawIconLabel('ui_coin', `+${rewardCoins}`, btnX + btnW * 0.5, btnY + 37, 13, '#FDE047', 'center', 14, 1, btnW - 10);
      }
    }

    this.flushPropGlows();
    b.clearScissor();

    if (maxScroll > 2) {
      const trackX = 435;
      const trackY = contentY + 4;
      const trackH = Math.max(24, contentH - 8);
      const totalH = contentH + maxScroll;
      const thumbH = Math.max(28, Math.round((contentH / totalH) * trackH));
      const thumbY = trackY + Math.round((this.wardrobeScrollY / maxScroll) * (trackH - thumbH));
      b.drawRect(trackX, trackY, 4, trackH, 0.15, 0.2, 0.3, 0.45);
      b.drawRect(trackX, thumbY, 4, thumbH, 0.4, 0.88, 0.98, 0.88);
    }
  }

  // ============================================================================
  // TAB 4: [科技] FULL-SCREEN LEGION TECH LAB (Evolving 4-Tier Silhouettes!)
  // ============================================================================

  private renderLobbyTechTab(lay: LobbyLayoutMetrics): void {
    const b = this.batcher;
    b.drawNineSlice('ui_panel_dark', 10, lay.deckY, 430, lay.deckH, 6, 2);
    this.drawIconLabel('ui_flask', '军团科技实验室 · 永久强化全军基础战力', 225, lay.deckY + 22, 16, '#8FD18E');

    const order = ConfigRegistry.bundle.upgradeOrder;
    const summaryH = 80;
    const summaryY = lay.deckY + lay.deckH - summaryH - 10;
    const listTop = lay.deckY + 44;
    const cardH = Math.min(118, Math.max(96, Math.floor((summaryY - listTop - 24) / 3)));
    const availListH = Math.max(cardH * 3 + 12, summaryY - listTop - 8);
    const gap = Math.min(18, Math.max(6, Math.floor((availListH - cardH * 3) / 2)));

    const fallbackIcons: Record<UpgradeId, string> = {
      atk: this.resolveSprite('tech_atk', 'vfx_fire_ring'),
      squad: this.resolveSprite('tech_squad', 'hero_basic_0'),
      rate: this.resolveSprite('tech_rate', 'vfx_lightning_mini')
    };

    for (let i = 0; i < order.length; i++) {
      const uid = order[i];
      const cfg = ConfigRegistry.bundle.upgrades[uid];
      const lv = this.save.upgrades[uid] || 1;
      const cost = getUpgradeCost(this.save, uid);
      const isMax = lv >= cfg.maxLv;
      const techUnlocked = isTechUpgradeUnlocked(this.save, uid);
      const reqStage = TECH_UNLOCK_CLEAR_STAGE[uid];
      const canBuy = techUnlocked && !isMax && this.save.coins >= cost;
      const ry = listTop + i * (cardH + gap);

      const techSp = this.resolveSprite(getTechSpriteKey(uid, lv, cfg.maxLv), fallbackIcons[uid]);
      const tierLabel = getTechTierLabel(uid, lv, cfg.maxLv);

      b.drawNineSlice(techUnlocked ? 'ui_panel_card' : 'ui_panel_dark', 16, ry, 418, cardH, 6, 2);
      b.drawNineSlice('ui_panel_dark', 24, ry + 26, 62, 62, 6, 1.5);
      if (techUnlocked) {
        b.drawSprite(techSp, 55, ry + 57, 44, 44);
      } else {
        b.drawSprite(techSp, 55, ry + 57, 44, 44, 0.5, 0.5, 0, 0.35, 0.38, 0.45, 0.65);
        this.drawPixelIcon('ui_lock', 55, ry + 57, 26);
      }

      // 16px Tech Title with Lv.X/Max (strictly clear of right button at x=308)
      b.drawLabel(
        techUnlocked ? `${cfg.name} Lv.${lv}/${cfg.maxLv}` : `${cfg.name}（未解锁）`,
        94,
        ry + 22,
        16,
        techUnlocked ? '#FDE047' : '#94A3B8',
        'left',
        1,
        3,
        208
      );

      // 13px Evolving Weapon/Gear Tier Silhouette Name
      b.drawLabel(
        techUnlocked ? `当前形态: ${tierLabel}` : `通关第 ${reqStage} 关后解锁强化`,
        94,
        ry + 45,
        13,
        techUnlocked ? '#67E8F9' : '#CBD5E1',
        'left',
        1,
        3,
        208
      );

      // 13px Current -> Next stat preview (compact + maxWidth=208, zero overlap with upgrade button!)
      const curVal = evalUpgradeFormula(cfg, lv);
      const nextVal = evalUpgradeFormula(cfg, Math.min(cfg.maxLv, lv + 1));
      const sqBonusPct = Math.round(getEliteSquadAtkBonus(this.save) * 100);
      const nextSqBonusPct = lv >= 4 ? Math.min(48, (lv + 1 - 4) * 8) : 0;
      const squadLine =
        lv < 4
          ? `开局主力 ${lv}只 → ${lv + 1}只`
          : isMax
            ? `4主力·全伤+48%·开局+1盾`
            : lv === 4
              ? `4主力 → 精锐全伤+8%`
              : `4主力 伤+${sqBonusPct}%→+${nextSqBonusPct}%${lv === 7 ? '+1盾' : ''}`;
      const statLine =
        uid === 'atk'
          ? `伤害 ${formatCompactNum(curVal)} → ${isMax ? '已满级' : formatCompactNum(nextVal)}`
          : uid === 'squad'
            ? squadLine
            : `攻速 +${Math.round((curVal - 1) * 100)}% → ${isMax ? '已满级' : `+${Math.round((nextVal - 1) * 100)}%`}`;
      b.drawLabel(statLine, 94, ry + 68, 13, techUnlocked ? '#8FD18E' : '#64748B', 'left', 1, 3, 208);

      // Level Progress Bar
      const barW = 202;
      const pct = Math.min(1, lv / Math.max(1, cfg.maxLv));
      b.drawRect(94, ry + 88, barW, 10, 0.06, 0.09, 0.14, 0.92);
      b.drawRect(95, ry + 89, Math.max(4, (barW - 2) * pct), 8, techUnlocked ? 0.22 : 0.35, techUnlocked ? 0.88 : 0.4, techUnlocked ? 0.55 : 0.48, 1);

      // 114 x 58px Upgrade Button (x = 308, zero overlap with left text column!)
      const btnX = 308;
      const btnY = ry + 30;
      const btnW = 114;
      const btnH = 58;
      this.registerButton(`buy_upg_${uid}`, btnX, btnY, btnW, btnH, () => {
        if (!techUnlocked) {
          this.showToast(`通关第 ${reqStage} 关解锁【${cfg.name}】！`);
          return;
        }
        if (isMax) return;
        if (this.save.coins < cost) {
          this.showToast(`金币不足（需 ${formatCompactNum(cost)} 币）`);
          return;
        }
        this.save.coins -= cost;
        this.save.upgrades[uid]++;
        this.persistSave();
        this.platform.playSfx('upgrade');
      });
      b.drawNineSlice(canBuy ? 'ui_btn_green' : 'ui_btn_gray', btnX, btnY, btnW, btnH, 6, 2);
      if (!techUnlocked) {
        this.drawIconLabel('ui_lock', '未解锁', btnX + btnW * 0.5, btnY + 19, 15, '#CBD5E1');
        b.drawLabel(`通第${reqStage}关`, btnX + btnW * 0.5, btnY + 41, 14, '#FDE047');
      } else if (isMax) {
        b.drawLabel('已满级', btnX + btnW * 0.5, btnY + 29, 17, '#FFFFFF');
      } else {
        b.drawLabel('升级强化', btnX + btnW * 0.5, btnY + 19, 17, '#FFFFFF');
        this.drawIconLabel('ui_coin', formatCompactNum(cost), btnX + btnW * 0.5, btnY + 41, 16, '#FFF9DB');
      }
    }

    // Bottom 80px Total Combat Power Breakdown Card (15px+ text)
    const power = calcCombatPower(this.save);
    const gear = computeArmoryBonuses(this.save.armory);
    const unlockedHeroes = ALL_HERO_IDS.filter((id) => this.save.heroes[id]?.unlocked).length;
    b.drawNineSlice('ui_panel_cyan', 16, summaryY, 418, summaryH, 6, 2);
    this.drawIconLabel(
      'ui_bolt',
      `总战力 ${formatCompactNum(power)} · 已解锁英雄 ${unlockedHeroes}/${ALL_HERO_IDS.length}`,
      225,
      summaryY + 25,
      17,
      '#FDE047'
    );
    b.drawLabel(
      `神装倍率 ×${gear.atkMult.toFixed(2)} (+${formatCompactNum(gear.gearPowerBonus)}) · 满编 10 鼠同步强攻`,
      225,
      summaryY + 55,
      15,
      '#FFF9DB'
    );
  }

  // ============================================================================
  // 3. FRAMELESS BATTLE HUD & TACTICAL PAUSE MODAL
  // ============================================================================

  private renderCombatHud(): void {
    const b = this.batcher;
    const w = this.world;
    const vpMetrics = this.platform.getViewportMetrics();
    const hasHardwareCapsule = (vpMetrics.capsuleRect?.width ?? 0) > 0;
    const capBottomLogical = hasHardwareCapsule
      ? Math.round(((vpMetrics.capsuleRect!.bottom) / Math.max(1, vpMetrics.screenHeight)) * this.viewH)
      : 0;
    const topSafeY = hasHardwareCapsule ? Math.max(this.topHudY, capBottomLogical + 4) : this.topHudY;
    const isBounty = this.isBountyRun || w.isBountyMode;
    const bountyLimit = Math.max(1, w.bountyTimeLimit || 45);
    const bountyRemSec = Math.ceil(Math.max(0, bountyLimit - w.time));
    const isSurvival = !isBounty && !this.isGoldRushRun && w.stageRuleMode === 'timed_survival';
    const isBossRush = !isBounty && !this.isGoldRushRun && w.stageRuleMode === 'boss_rush';
    const isSiege = !isBounty && !this.isGoldRushRun && w.stageRuleMode === 'siege_towers';
    const stgPct = isBounty
      ? Math.min(1, w.time / bountyLimit)
      : isSurvival
        ? Math.min(1, (w.survivalDuration - w.survivalTimeLeft) / Math.max(1, w.survivalDuration))
        : isBossRush
          ? Math.min(1, (w.bossRushIndex + (w.boss.active ? 1 - w.boss.hp / Math.max(1, w.boss.maxHp) : 0)) / Math.max(1, w.bossRushTotal))
          : w.boss.active
            ? 1
            : Math.min(1, w.time / Math.max(1, w.stage.duration));

    // 1. Top Edge-Flush STAGE PROGRESS Ribbon (h = 16px capsule-safe, static label + zero-GC bitmap numbers!)
    const barRibbonH = 16;
    b.drawRect(0, topSafeY, this.viewW, barRibbonH, 0.04, 0.07, 0.12, 0.86);
    const fillW = Math.max(8, this.viewW * stgPct);
    const barR = isBounty || isBossRush ? 0.96 : this.isGoldRushRun || isSurvival ? 0.98 : w.boss.active ? 0.98 : 0.28;
    const barG = isBounty || isBossRush ? 0.36 : this.isGoldRushRun || isSurvival ? 0.82 : w.boss.active ? 0.26 : 0.88;
    const barB = isBounty || isBossRush ? 0.72 : this.isGoldRushRun || isSurvival ? 0.18 : w.boss.active ? 0.34 : 0.56;
    b.drawRect(0, topSafeY, fillW, barRibbonH, barR, barG, barB, 0.96);
    b.drawRect(0, topSafeY, fillW, 3, 1.0, 0.96, 0.55, 0.85);

    // Draw Supply Milestone markers along the top Stage Progress bar!
    const milestones = isBounty ? [0.31, 0.62] : isBossRush ? [] : w.supplyMilestonePcts;
    for (let mi = 0; mi < milestones.length; mi++) {
      const mx = Math.round(this.viewW * milestones[mi]);
      const reached = stgPct >= milestones[mi];
      b.drawRect(mx - 4, topSafeY + 2, 8, 12, reached ? 1.0 : 0.18, reached ? 0.88 : 0.24, reached ? 0.22 : 0.34, 0.98);
      b.drawRect(mx - 2, topSafeY + 4, 4, 8, reached ? 1.0 : 0.95, reached ? 1.0 : 0.82, reached ? 0.72 : 0.32, 1);
    }
    // Right-end Boss Skull checkpoint icon (never occluded by WeChat capsule!)
    this.drawPixelIcon(isSurvival ? 'ui_bolt' : 'ui_skull', this.viewW - 12, topSafeY + 8, 14);
    if (isBounty) {
      b.drawLabel(`魔神试炼 LV.${w.boss.demonTier}`, 10, topSafeY + 8, 13, '#FFF9DB', 'left', 1, 3, 152);
    } else if (isSurvival) {
      b.drawLabel('生存倒计时', 10, topSafeY + 8, 13, '#FFF9DB', 'left', 1, 3, 96);
      b.drawBitmapNumber(`${Math.ceil(w.survivalTimeLeft)}`, 92, topSafeY + 8, 1.45, 1, 0.96, 0.55, 1, 'left');
    } else if (isBossRush) {
      b.drawLabel(`魔王车轮 ${w.bossRushIndex + 1}/${w.bossRushTotal}`, 10, topSafeY + 8, 13, '#FFF9DB', 'left', 1, 3, 142);
    } else if (isSiege && !w.boss.active) {
      b.drawLabel(`拆塔 ${w.towersDestroyed}/${w.towersTotal}`, 10, topSafeY + 8, 13, '#FFF9DB', 'left', 1, 3, 142);
    } else if (w.boss.active) {
      b.drawLabel('魔王决战!', 10, topSafeY + 8, 13, '#FFF9DB', 'left', 1, 3, 142);
    } else {
      b.drawLabel('关卡进度', 10, topSafeY + 8, 13, '#FFF9DB', 'left', 1, 3, 76);
      b.drawBitmapNumber(`${Math.round(stgPct * 100)}%`, 74, topSafeY + 8, 1.45, 1, 0.96, 0.65, 1, 'left');
    }

    // 2. Single 44px Core Battle Row (y = topSafeY + 20)
    const rowY = topSafeY + 20;

    // Left: Pause Button (52 x 46px, crisp ui_pause pixel icon — blocked during Boss shatter victory buffer!)
    const pPause = this.registerButton('btn_battle_pause', 10, rowY, 52, 46, () => {
      if (
        this.screenMode === 'playing' &&
        w.pendingDraftChoices.length === 0 &&
        w.bossVictoryDelayTimer <= 0 &&
        !w.isFinished
      ) {
        this.isBattlePaused = !this.isBattlePaused;
      }
    });
    b.drawNineSlice('ui_panel_dark', 10, rowY + (pPause ? 2 : 0), 52, 46, 6, 1.5, 1, 1, 1, 0.82);
    this.drawPixelIcon('ui_pause', 36, rowY + 23 + (pPause ? 2 : 0), 22);
    this.drawKeyCapBadge('P', 62, rowY + 46 + (pPause ? 2 : 0), 'br', false);

    // Right: Squad counter pill with crisp pixel Naiwa sprite (respecting mini-game capsule offset)
    const hasCapsuleHud = (this.platform.getViewportMetrics().capsuleRect?.width ?? 0) > 0;
    const rightEdge =
      this.platform.platformId === 'web' || !hasCapsuleHud
        ? this.viewW - 10
        : Math.min(this.viewW - 10, this.capsuleLeftX - 4);
    const squadPillW = hasCapsuleHud && this.platform.platformId !== 'web' ? 96 : 108;
    const squadPillX = rightEdge - squadPillW;
    b.drawNineSlice('ui_panel_dark', squadPillX, rowY + 1, squadPillW, 44, 6, 1.5, 1, 1, 1, 0.82);
    this.drawIconLabel('hero_basic_0', `${w.totalFrogCount}/10`, squadPillX + squadPillW * 0.5, rowY + 23, 16, '#8FD18E', 'center', 20, 1, squadPillW - 10);

    // Center: Stage / Gold Rush / Bounty label (auto-fitted to midW so capsule mode never overflows!)
    const midX = 68;
    const midW = Math.max(120, squadPillX - midX - 6);
    b.drawNineSlice('ui_panel_dark', midX, rowY + 1, midW, 44, 6, 1.5, 1, 1, 1, 0.72);
    const bountyRem = bountyRemSec;
    const topMidText = isBounty
      ? (midW < 180 ? `魔神试炼 ${bountyRemSec}s` : `静音魔神试炼 · ${bountyRemSec}s`)
      : this.isGoldRushRun
        ? '黄金萝卜矿洞'
        : isSurvival
          ? `定时生存 · ${Math.ceil(w.survivalTimeLeft)}s`
          : isBossRush
            ? `魔王车轮 · ${w.bossRushIndex + 1}/${w.bossRushTotal}`
            : w.boss.active
              ? '真假土拨鼠决战'
              : w.stageRuleMode !== 'standard_push'
                ? `第${w.stage.id}关·${getStageRuleMeta(w.stage.id).badge}`
                : `第 ${w.stage.id} 关`;
    const topMidIcon = isBounty ? 'ui_skull' : this.isGoldRushRun ? 'ui_coin' : w.boss.active ? 'ui_skull' : 'ui_map';
    const topMidColor = isBounty
      ? bountyRem <= 10
        ? '#FDE047'
        : '#F472B6'
      : this.isGoldRushRun || w.boss.active
        ? '#FDE047'
        : '#FFF9DB';
    const topMidFont = midW < 180 ? 14 : 17;
    this.drawIconLabel(topMidIcon, topMidText, midX + midW * 0.5, rowY + 23, topMidFont, topMidColor, 'center', topMidFont + 2, 1, midW - 12);

    // 3. Echo Boss Bounty Live Damage & Rank Progress Bar (h = 54px) OR Normal 50px Boss HP Bar
    if (isBounty) {
      const bx = Math.round((this.viewW - 394) * 0.5);
      const by = topSafeY + 64;
      b.drawNineSlice('ui_btn_purple', bx, by, 394, 54, 6, 2, 1, 1, 1, 0.94);

      const totalDmg = Math.max(0, Math.round(w.bountyTotalDamage || 0));
      let curRankName = '未入阶';
      let curRankColor = '#94A3B8';
      let prevTarget = 0;
      let nextRankName = BOUNTY_RANK_TIERS[0]?.name ?? '青铜见习';
      let nextTargetDamage = getBountyTierThreshold(this.save.unlockedStage, 0);
      let reachedMax = true;
      for (let t = 0; t < BOUNTY_RANK_TIERS.length; t++) {
        const tier = BOUNTY_RANK_TIERS[t];
        const thr = getBountyTierThreshold(this.save.unlockedStage, t);
        if (totalDmg >= thr) {
          curRankName = tier.name;
          curRankColor = tier.colorHex;
          prevTarget = thr;
        } else {
          nextRankName = tier.name;
          nextTargetDamage = thr;
          reachedMax = false;
          break;
        }
      }

      this.drawIconLabel('ui_bolt', `累计伤害 · 【${curRankName}】`, bx + 12, by + 15, 14, '#FDE047', 'left', 16, 1, 210);
      b.drawBitmapNumber(formatCompactNum(totalDmg), bx + 382, by + 15, 1.85, 1, 0.92, 0.32, 1, 'right');

      const barX = bx + 12;
      const barY = by + 29;
      const barW = 370;
      const barH = 19;
      b.drawRect(barX, barY, barW, barH, 0.07, 0.06, 0.1, 0.95);
      const span = Math.max(1, nextTargetDamage - prevTarget);
      const rankPct = reachedMax ? 1 : Math.max(0, Math.min(1, (totalDmg - prevTarget) / span));
      b.drawRect(barX + 2, barY + 2, (barW - 4) * rankPct, barH - 4, 0.96, 0.78, 0.18, 1);
      const barLabel = reachedMax
        ? `已达最高段位【${curRankName}】全力冲榜!`
        : `下一档 ${nextRankName}: ${formatCompactNum(nextTargetDamage)}`;
      b.drawLabel(barLabel, 225, barY + 9, 14, reachedMax ? curRankColor : '#FFFFFF');
    } else if (w.boss.active) {
      const bCfg = ConfigRegistry.bundle.bosses[w.boss.bossId];
      const isDarkHero = bCfg.bossTier === 'dark_hero';
      const bx = Math.round((this.viewW - 394) * 0.5);
      const by = topSafeY + 64;
      b.drawNineSlice(isDarkHero ? 'ui_btn_purple' : 'ui_panel_dark', bx, by, 394, 50, 6, 2, 1, 1, 1, 0.92);

      const bossIcon = w.boss.phaseArmorTimer > 0 ? 'ui_shield' : w.bossPhase >= 2 || w.boss.enraged ? 'ui_bolt' : isDarkHero ? 'ui_skull' : 'ui_sword';
      const phasePrefix =
        w.boss.phaseArmorTimer > 0
          ? '霸体转阶·'
          : w.bossPhase === 4
            ? '阶段IV 魔神·'
            : w.bossPhase === 3
              ? '阶段III 终焉·'
              : w.bossPhase === 2
                ? '阶段II 狂暴·'
                : '阶段I·';
      const bossAffHud = getBossFactionAffinity(w.boss.bossId, w.stage.id);
      const affSuffix = bossAffHud ? ` · 弱${bossAffHud.weakLabel}+30%` : '';
      this.drawIconLabel(
        bossIcon,
        `${phasePrefix}${w.boss.name}${affSuffix}`,
        bx + 12,
        by + 13,
        14,
        w.boss.phaseArmorTimer > 0
          ? '#67E8F9'
          : w.bossPhase === 4
            ? '#E879F9'
            : w.bossPhase === 3
              ? '#FDE047'
              : w.bossPhase === 2
                ? '#F472B6'
                : isDarkHero
                  ? '#FDE047'
                  : '#FFA8A8',
        'left',
        16,
        1,
        304
      );

      // 18px Thick Health Bar with Phase-Lock Gold Notches & Phase 1/2/3/4 Color Shifts!
      const barX = bx + 12;
      const barY = by + 26;
      const barW = 370;
      const barH = 18;
      b.drawRect(barX, barY, barW, barH, 0.07, 0.06, 0.1, 0.95);
      const hpPct = Math.max(0, Math.min(1, w.boss.hp / Math.max(1, w.boss.maxHp)));
      const fillR = w.boss.phaseArmorTimer > 0 ? 1.0 : w.bossPhase === 4 ? 0.92 : w.bossPhase === 3 ? 1.0 : w.bossPhase === 2 ? 0.96 : isDarkHero ? 0.95 : 1.0;
      const fillG = w.boss.phaseArmorTimer > 0 ? 0.82 : w.bossPhase === 4 ? 0.22 : w.bossPhase === 3 ? 0.48 : w.bossPhase === 2 ? 0.22 : isDarkHero ? 0.18 : 0.32;
      const fillB = w.boss.phaseArmorTimer > 0 ? 0.2 : w.bossPhase === 4 ? 0.98 : w.bossPhase === 3 ? 0.14 : w.bossPhase === 2 ? 0.62 : isDarkHero ? 0.52 : 0.25;
      b.drawRect(
        barX + 2,
        barY + 2,
        (barW - 4) * hpPct,
        barH - 4,
        fillR,
        fillG,
        fillB,
        1
      );
      // Draw data-driven Phase-Lock Notch markers & Phase Pips (1/2/3/4) on Boss HP bar!
      const maxP = w.boss.maxPhases || 2;
      for (let pi = 0; pi < maxP; pi++) {
        const pipX = bx + 382 - (maxP - pi) * 14;
        const pipY = by + 9;
        const filled = pi < maxP - (w.bossPhase - 1);
        b.drawRect(
          pipX,
          pipY,
          10,
          10,
          filled ? 1.0 : 0.25,
          filled ? (w.bossPhase === 4 ? 0.35 : w.bossPhase === 3 ? 0.85 : 0.35) : 0.28,
          filled ? (w.bossPhase === 4 ? 0.98 : 0.25) : 0.36,
          0.96
        );
      }
      if (maxP >= 2) {
        const n1x = Math.round(barX + 2 + (barW - 4) * (bCfg.phase2HpPct || 0.58));
        b.drawRect(n1x - 1, barY + 1, 3, barH - 2, 1.0, 0.92, 0.3, 0.95);
      }
      if (maxP >= 3) {
        const n2x = Math.round(barX + 2 + (barW - 4) * (bCfg.phase3HpPct || 0.28));
        b.drawRect(n2x - 1, barY + 1, 3, barH - 2, 1.0, 0.92, 0.3, 0.95);
      }
      if (maxP >= 4) {
        const n3x = Math.round(barX + 2 + (barW - 4) * (bCfg.phase4HpPct || 0.22));
        b.drawRect(n3x - 1, barY + 1, 3, barH - 2, 0.94, 0.45, 1.0, 0.98);
      }
      if (w.boss.stunVulnerabilityTimer > 0) {
        b.drawLabel('破防虚弱! 全队+50%伤害', barX + 10, barY + 9, 13, '#181425', 'left');
        b.drawBitmapNumber(`${w.boss.stunVulnerabilityTimer.toFixed(1)}`, barX + barW - 10, barY + 9, 1.5, 0.1, 0.08, 0.14, 1, 'right');
      } else if (w.boss.phaseArmorTimer > 0) {
        b.drawLabel('霸体狂暴觉醒中!', 225, barY + 9, 14, '#181425');
      } else {
        b.drawBitmapNumber(
          `${formatCompactNum(Math.ceil(w.boss.hp))}/${formatCompactNum(w.boss.maxHp)}`,
          225,
          barY + 9,
          1.6,
          1,
          1,
          1,
          1,
          'center'
        );
      }

      // v5.0 Phase-3 Weakness Break Shield Golden Bar right below Boss HP bar!
      if (w.boss.weakShieldHp > 0 && w.boss.weakShieldMaxHp > 0) {
        const sY = by + 52;
        const shPct = Math.max(0, Math.min(1, w.boss.weakShieldHp / w.boss.weakShieldMaxHp));
        b.drawRect(barX, sY, barW, 18, 0.14, 0.08, 0.04, 0.95);
        b.drawRect(barX + 2, sY + 2, (barW - 4) * shPct, 14, 1.0, 0.84, 0.18, 1);
        b.drawLabel('终焉破防盾 · 击碎虚弱+50%!', barX + 10, sY + 9, 13, '#181425', 'left');
        b.drawBitmapNumber(`${w.boss.weakShieldTimer.toFixed(1)}`, barX + barW - 10, sY + 9, 1.45, 0.1, 0.08, 0.14, 1, 'right');
      }
    } else if (w.stage.affix && w.stage.affix !== 'none' && STAGE_AFFIX_LABEL[w.stage.affix]) {
      const af = STAGE_AFFIX_LABEL[w.stage.affix];
      b.drawNineSlice('ui_panel_dark', 152, topSafeY + 64, 146, 26, 6, 1.5, 1, 1, 1, 0.78);
      b.drawLabel(af.name, 225, topSafeY + 77, 13, af.color);
    }

    // 4. Fixed-Position Auto-Fading Pickup Coin Pill (rock-steady Y, zero jump & zero overlap with combat toast!)
    const wake = this.coinHudWakeTimer;
    const coinAlpha = this.isGoldRushRun
      ? 0.98
      : wake > 0.6
        ? 0.95
        : wake > 0
          ? 0.25 + 0.7 * (wake / 0.6)
          : 0.25;
    const popScale = wake > 1.95 && wake <= 2.25 ? 1 + 0.15 * ((wake - 1.95) / 0.25) : 1.0;
    const baseCoinW = 114;
    const baseCoinH = 32;
    const cw = Math.round(baseCoinW * popScale);
    const ch = Math.round(baseCoinH * popScale);
    const cx = 12 - Math.round((cw - baseCoinW) * 0.5);
    // Boss-mode Coin Pill sits at topSafeY + 140 (strictly below Phase-3 Weakness Shield Bar 116..134 -> ZERO overlap!)
    const cy = topSafeY + (w.boss.active || isBounty ? 140 : 66) - Math.round((ch - baseCoinH) * 0.5);
    b.drawNineSlice('ui_panel_dark', cx, cy, cw, ch, 6, 1.5, 1, 1, 1, coinAlpha * 0.85);
    this.drawPixelIcon('ui_coin', cx + 18, cy + ch * 0.5, 17, coinAlpha);
    b.drawBitmapNumber(formatCompactNum(w.runCoins), cx + cw - 10, cy + ch * 0.5, 1.75, 0.99, 0.88, 0.28, coinAlpha, 'right');

    // 4b. v5.1 Boss Phase-2 / Phase-3 / Phase-4 Transformation Arcade Banner & Dynamic Mid-Stage Twist Banner!
    if (w.bossPhaseBannerTimer > 0 && w.boss.active) {
      const alpha = Math.min(1, w.bossPhaseBannerTimer * 2.2);
      const bY = topSafeY + 216;
      const isP4 = w.bossPhase === 4;
      const isP3 = w.bossPhase === 3;
      b.drawRect(0, bY, this.viewW, 74, isP4 ? 0.28 : isP3 ? 0.34 : 0.26, 0.04, isP4 ? 0.36 : isP3 ? 0.08 : 0.22, 0.9 * alpha);
      b.drawRect(0, bY, this.viewW, 4, 1.0, isP4 ? 0.38 : isP3 ? 0.82 : 0.32, isP4 ? 0.98 : isP3 ? 0.16 : 0.62, alpha);
      b.drawRect(0, bY + 70, this.viewW, 4, 1.0, isP4 ? 0.38 : isP3 ? 0.82 : 0.32, isP4 ? 0.98 : isP3 ? 0.16 : 0.62, alpha);
      this.drawIconLabel(
        'ui_bolt',
        isP4
          ? `四阶段·五重战神暴走 · ${w.boss.name}`
          : isP3
            ? `三阶段终焉暴走 · ${w.boss.name}`
            : `二阶段狂暴觉醒 · ${w.boss.name}`,
        225,
        bY + 24,
        16,
        isP4 ? '#F0ABFC' : '#FDE047',
        'center',
        18,
        alpha,
        420
      );
      b.drawLabel(w.bossPhaseBannerText || '召唤护卫 · 终焉螺旋弹幕解禁!', 225, bY + 52, 14, '#FFE4E6', 'center', alpha, 3, 420);
    } else if (w.superEvoBannerTimer > 0) {
      const alpha = Math.min(1, w.superEvoBannerTimer * 2.0);
      const eY = topSafeY + 148;
      b.drawRect(18, eY, this.viewW - 36, 56, 0.14, 0.06, 0.26, 0.92 * alpha);
      b.drawRect(18, eY, this.viewW - 36, 3, 1.0, 0.84, 0.2, alpha);
      b.drawRect(18, eY + 53, this.viewW - 36, 3, 1.0, 0.84, 0.2, alpha);
      this.drawIconLabel('ui_star', w.superEvoBannerText, 225, eY + 28, 16, '#FDE047', 'center', 18, alpha, this.viewW - 52);
    } else if (w.midEventBannerTimer > 0 && !w.boss.active) {
      const alpha = Math.min(1, w.midEventBannerTimer * 2.0);
      const eY = topSafeY + 150;
      b.drawRect(22, eY, this.viewW - 44, 52, 0.08, 0.12, 0.22, 0.88 * alpha);
      b.drawRect(22, eY, this.viewW - 44, 3, 0.98, 0.78, 0.18, alpha);
      b.drawRect(22, eY + 49, this.viewW - 44, 3, 0.98, 0.78, 0.18, alpha);
      this.drawIconLabel('ui_spark', w.midEventBannerText, 225, eY + 26, 15, '#FDE047', 'center', 17, alpha, this.viewW - 60);
    }

    // 4c. Zero-Interruption Floating Boss Speech Bubble (1.8-2.6s comic micro-quip above Boss!)
    if (w.boss.active && w.bossSpeechTimer > 0 && w.bossSpeechText && !this.bossIntro.active) {
      const spA = Math.min(1, w.bossSpeechTimer * 2.2);
      const bubW = Math.min(276, Math.max(168, w.bossSpeechText.length * 14 + 28));
      const bubX = Math.max(12, Math.min(this.viewW - bubW - 12, Math.round(w.boss.x - bubW * 0.5)));
      const bubY = Math.max(topSafeY + 122, Math.round(w.boss.y + this.playOffsetY - w.boss.radius - 44));
      b.drawNineSlice('ui_panel_dark', bubX, bubY, bubW, 30, 6, 1.5, 1, 1, 1, 0.9 * spA);
      b.drawLabel(w.bossSpeechText, bubX + bubW * 0.5, bubY + 15, 13, '#FDE047', 'center', spA, 3, bubW - 14);
    }

    // 4d. Bottom-Left Active Super-Weapon & Boost Pad Status Pills (zero clutter, clear visual progression!)
    if (this.screenMode === 'playing' && !this.isBattlePaused) {
      let pillBottomY = this.viewH - this.bottomPad - (this.showTelemetry ? 66 : 36);
      if (w.activeSuperEvos.length > 0) {
        const evoDef = COMBO_EVO_DEFS.find((c) => c.id === w.activeSuperEvos[w.activeSuperEvos.length - 1]);
        if (evoDef) {
          b.drawNineSlice('ui_btn_purple', 12, pillBottomY, 178, 28, 6, 1.5, 1, 1, 1, 0.9);
          this.drawIconLabel('ui_spark', `超武·${evoDef.name}`, 101, pillBottomY + 14, 13, '#FDE047', 'center', 14, 1, 166);
          pillBottomY -= 32;
        }
      }
      if (w.standeeTurretTimer > 0) {
        b.drawNineSlice('ui_btn_gold', 12, pillBottomY, 166, 26, 6, 1.5, 1, 1, 1, 0.92);
        this.drawIconLabel('ui_spark', `立牌机关炮 ${w.standeeTurretTimer.toFixed(1)}s`, 95, pillBottomY + 13, 13, '#181425', 'center', 14, 1, 154);
        pillBottomY -= 30;
      }
      if (w.boostPadTimer > 0) {
        b.drawNineSlice('ui_panel_cyan', 12, pillBottomY, 152, 26, 6, 1.5, 1, 1, 1, 0.9);
        this.drawIconLabel('ui_bolt', `加速狂飙 ${w.boostPadTimer.toFixed(1)}s`, 88, pillBottomY + 13, 13, '#FFF9DB', 'center', 14, 1, 140);
      }
    }

    // 5. Enlarged Bottom-Right Active Naiwa Meme Ultimate Button (88 x 88px, above bottomPad!)
    if (this.screenMode === 'playing' && !this.isBattlePaused && w.pendingDraftChoices.length === 0) {
      const uw = 88;
      const uh = 88;
      const ux = this.viewW - 14 - uw;
      const uy = this.viewH - this.bottomPad - 14 - uh;
      const ready = w.canTriggerUltimate();
      const pulse = ready ? Math.sin(this.animTime * 10) * 3.5 : 0;
      const ultDef = this.getActiveUltimateDef();
      const ultFIdx = ready ? Math.floor(this.animTime * 6) % 4 : 0;
      const ultSp = this.resolveSprite(`${ultDef.spriteKey}_${ultFIdx}`, this.resolveSprite(ultDef.spriteKey, 'hero_basic_0'));

      const pressed = this.registerButton('btn_cast_ult', ux, uy, uw, uh, () => {
        if (ready) {
          this.castActiveUltimate();
        } else {
          this.showToast(`【${ultDef.name}】表情包大招充能中 (${Math.floor(w.ultCharge)}%)，杀怪加速充能！`);
        }
      });

      b.drawNineSlice(
        ready ? 'ui_btn_gold' : 'ui_panel_dark',
        ux - pulse * 0.5,
        uy - pulse * 0.5 + (pressed ? 2 : 0),
        uw + pulse,
        uh + pulse,
        6,
        2
      );
      if (!ready) {
        const fillH = Math.round((uh - 8) * (w.ultCharge / 100));
        b.drawRect(ux + 4, uy + uh - 4 - fillH, uw - 8, fillH, 0.95, 0.65, 0.12, 0.38);
      }
      b.drawSprite(
        ultSp,
        ux + uw * 0.5,
        uy + 33,
        52,
        52,
        0.5,
        0.5,
        ready ? Math.sin(this.animTime * 14) * 0.12 : 0
      );
      if (ready) {
        b.drawLabel(ultDef.name, ux + uw * 0.5, uy + 72, 13, '#181425', 'center', 1, 3, uw - 10);
      } else {
        b.drawBitmapNumber(`${Math.floor(w.ultCharge)}%`, ux + uw * 0.5, uy + 72, 1.75, 0.99, 0.88, 0.28, 1, 'center');
      }
      if (this.desktopKeyboardActive) {
        this.drawKeyCapBadge(ready ? '空格 释放' : '空格', ux + uw * 0.5, uy - 22, 'tc', ready);
        // Subtle auto-fading desktop movement hint in bottom-left AFTER Step 1 tutorial finishes (zero overlap!)
        if (this.save.tutorial.moved2D && w.time < 8.5) {
          const hintAlpha = w.time < 6.8 ? 0.88 : Math.max(0, (8.5 - w.time) / 1.7) * 0.88;
          if (hintAlpha > 0.04) {
            const hy = this.viewH - this.bottomPad - 30;
            b.drawRect(10, hy - 3, 214, 25, 0.04, 0.06, 0.11, 0.62 * hintAlpha);
            this.drawKeyCapBadge('WASD', 14, hy, 'tl', false, hintAlpha);
            b.drawLabel('移动', 68, hy + 9, 13, '#E2E8F0', 'left', hintAlpha, 2);
            this.drawKeyCapBadge('Shift', 106, hy, 'tl', false, hintAlpha);
            b.drawLabel('慢走躲弹', 158, hy + 9, 13, '#A5F3FC', 'left', hintAlpha, 2);
          }
        }
      }

      // Step 3 Onboarding Hand pointing cleanly to the lower-left of the 88x88 Meme Ultimate Button (zero overlap with [空格]!)
      if (ready && !this.save.tutorial.castFirstUlt) {
        const bob = Math.sin(this.animTime * 9) * 5;
        b.drawNineSlice('ui_btn_red', ux - 182, uy + 30, 174, 38, 6, 1.5);
        this.drawIconLabel('ui_star', '点此放表情包大招 ›', ux - 95, uy + 49, 14, '#FFFFFF');
        b.drawSprite('ui_hand', ux + 24, uy + 68 + bob, 30, 32);
      }
    }
  }

  private renderBattlePauseModal(): void {
    const b = this.batcher;
    const w = this.world;
    const ext = this.getExtWorld();

    b.drawRect(0, 0, this.viewW, this.viewH, 0.03, 0.05, 0.1, 0.82);
    this.registerButton('pause_backdrop', 0, 0, this.viewW, this.viewH, () => {
      /* block click-through */
    });

    const pw = 390;
    const ph = 470;
    const px = Math.round((this.viewW - pw) * 0.5);
    const py = Math.round((this.viewH - ph) * 0.5);

    b.drawNineSlice('ui_panel_dark', px, py, pw, ph, 6, 2);
    b.drawNineSlice('ui_panel_cyan', px + 14, py + 12, pw - 28, 44, 6, 2);
    this.drawIconLabel(
      'ui_pause',
      this.isBountyRun
        ? '战术暂停 · 静音魔神试炼'
        : this.isGoldRushRun
          ? '战术暂停 · 黄金萝卜矿洞'
          : `战术暂停 · 第 ${w.stage.id} 关`,
      225,
      py + 34,
      20,
      '#FFF9DB'
    );

    // Live Combat Stats Row (16px)
    const dps = this.getLiveDps();
    b.drawNineSlice('ui_panel_card', px + 14, py + 64, pw - 28, 52, 6, 1.5);
    b.drawLabel('实时秒伤', px + 74, py + 79, 14, '#A5F3FC');
    b.drawLabel(formatCompactNum(dps), px + 74, py + 101, 16, '#67E8F9');

    b.drawLabel('本局击杀', 225, py + 79, 14, '#E2E8F0');
    b.drawLabel(`${w.runKills}`, 225, py + 101, 16, '#FFFFFF');

    b.drawLabel('本局金币', px + pw - 74, py + 79, 14, '#FFF9DB');
    b.drawLabel(formatCompactNum(w.runCoins), px + pw - 74, py + 101, 16, '#FDE047');

    // Acquired Naiwa Insight Skills Section
    const skY = py + 124;
    const skH = 188;
    b.drawNineSlice('ui_panel_card', px + 14, skY, pw - 28, skH, 6, 1.5);
    this.drawIconLabel('ui_spark', '已领悟草原兵法', 225, skY + 18, 16, '#FDE047');

    const pickedList: { id: RogueSkillId; count: number }[] = [];
    if (ext.pickedSkills) {
      for (const sid of ROGUE_SKILL_ORDER) {
        const cnt = ext.pickedSkills[sid] ?? 0;
        if (cnt > 0) pickedList.push({ id: sid, count: cnt });
      }
    }

    if (pickedList.length === 0) {
      b.drawLabel('暂未领悟草原兵法', 225, skY + 86, 15, '#C0CBDC');
      b.drawLabel('推进关卡节点触发三选一顿悟!', 225, skY + 114, 15, '#67E8F9');
    } else {
      const colW = 172;
      const cellH = 34;
      for (let i = 0; i < pickedList.length && i < 8; i++) {
        const entry = pickedList[i];
        const def = ROGUE_SKILL_DEFS[entry.id];
        const col = i % 2;
        const row = Math.floor(i / 2);
        const cx = px + 20 + col * (colW + 6);
        const cy = skY + 34 + row * (cellH + 4);
        b.drawNineSlice('ui_panel_dark', cx, cy, colW, cellH, 6, 1.5);
        b.drawSprite(this.resolveSprite(def.spriteKey, 'vfx_xp_gem'), cx + 18, cy + 17, 22, 22);
        b.drawLabel(`${def.title} ×${entry.count}`, cx + 34, cy + 17, 13, def.accentHex, 'left', 1, 3, colW - 40);
      }
    }

    // Toggle Buttons Row (h = 54px, 16px)
    const togY = py + 322;
    const togW = 176;
    const pMute = this.registerButton('btn_pause_mute', px + 14, togY, togW, 54, () => {
      this.save.muted = !this.save.muted;
      this.platform.setMuted(this.save.muted);
      this.persistSave();
    });
    b.drawNineSlice('ui_panel_card', px + 14, togY + (pMute ? 2 : 0), togW, 54, 6, 2);
    this.drawIconLabel(
      this.save.muted ? 'ui_sound_off' : 'ui_sound_on',
      `音效: ${this.save.muted ? '关' : '开'}`,
      px + 14 + togW * 0.5,
      togY + 27,
      16,
      this.save.muted ? '#FF6B6B' : '#8FD18E'
    );
    this.drawKeyCapBadge('M', px + 14 + togW - 4, togY + 4 + (pMute ? 2 : 0), 'tr', false);

    const pFps = this.registerButton('btn_pause_fps', px + pw - 14 - togW, togY, togW, 54, () => {
      this.showTelemetry = !this.showTelemetry;
    });
    b.drawNineSlice('ui_panel_card', px + pw - 14 - togW, togY + (pFps ? 2 : 0), togW, 54, 6, 2);
    this.drawIconLabel(
      'ui_bolt',
      `帧率显示: ${this.showTelemetry ? '开' : '关'}`,
      px + pw - 14 - togW * 0.5,
      togY + 27,
      16,
      this.showTelemetry ? '#67E8F9' : '#C0CBDC'
    );
    this.drawKeyCapBadge('F3', px + pw - 18, togY + 4 + (pFps ? 2 : 0), 'tr', false);

    // Bottom Action Buttons (h = 62px, 20px font)
    const actY = py + 390;
    const pResume = this.registerButton('btn_pause_resume', px + 14, actY, togW, 62, () => {
      this.isBattlePaused = false;
    });
    b.drawNineSlice('ui_btn_green', px + 14, actY + (pResume ? 2 : 0), togW, 62, 6, 2);
    this.drawIconLabel('ui_play', '继续战斗', px + 14 + togW * 0.5, actY + 31, 20, '#FFFFFF');
    this.drawKeyCapBadge('空格', px + 14 + togW - 4, actY + 58 + (pResume ? 2 : 0), 'br', true);

    const pRetreat = this.registerButton('btn_pause_retreat', px + pw - 14 - togW, actY, togW, 62, () => {
      this.retreatAndSettleToLobby();
    });
    b.drawNineSlice('ui_btn_red', px + pw - 14 - togW, actY + (pRetreat ? 2 : 0), togW, 62, 6, 2);
    this.drawIconLabel('ui_shield', '结算回城', px + pw - 14 - togW * 0.5, actY + 31, 20, '#FFFFFF');
    this.drawKeyCapBadge('Q', px + pw - 18, actY + 58 + (pRetreat ? 2 : 0), 'br', false);

    if (this.desktopKeyboardActive) {
      b.drawNineSlice('ui_panel_dark', px + 10, py + ph + 8, pw - 20, 28, 6, 1.5, 1, 1, 1, 0.88);
      b.drawLabel('R 重开本关 · Esc 继续 · Shift 慢走躲弹', 225, py + ph + 22, 13, '#CBD5E1', 'center', 1, 2, pw - 32);
    }
  }

  // ============================================================================
  // ROGUELIKE DRAFT, SETTINGS/GUIDE, REVIVE, PURIFICATION & RESULT MODALS (>=13px!)
  // ============================================================================

  private renderRogueDraftModal(): void {
    const b = this.batcher;
    const choices = this.world.pendingDraftChoices;
    const ext = this.getExtWorld();
    b.drawRect(0, 0, this.viewW, this.viewH, 0.04, 0.06, 0.12, 0.84);
    this.registerButton('draft_backdrop', 0, 0, this.viewW, this.viewH, () => {
      /* block click-through */
    });

    const panelH = 442;
    const panelY = Math.round((this.viewH - panelH) * 0.5);
    b.drawNineSlice('ui_panel_dark', 14, panelY, 422, panelH, 6, 2);
    b.drawNineSlice('ui_btn_gold', 35, panelY - 18, 380, 38, 6, 2);
    const waveTag = this.world.supplyMilestonesClaimed <= 1 ? '中场顿悟·草原兵法' : '决战前灵光一闪';
    this.drawIconLabel('ui_spark', `${waveTag} · 12流派三选一`, 225, panelY + 1, 15, '#181425', 'center', 17, 1, 360);
    const hasComboOption = choices.some((sid) => getComboPartnerHint(sid, ext.pickedSkills) !== null);
    b.drawLabel(
      hasComboOption ? '已为你锁死「超武合体」槽位，不点高亮卡血亏！' : '草原地洞秘传兵法 · 攻击/控场/生存随机顿悟！',
      225,
      panelY + 38,
      13,
      hasComboOption ? '#FDE047' : '#67E8F9',
      'center',
      1,
      3,
      398
    );

    for (let i = 0; i < choices.length; i++) {
      const sid = choices[i];
      const def = ROGUE_SKILL_DEFS[sid];
      const curStack = ext.pickedSkills?.[sid] ?? 0;
      const comboEvo = getComboPartnerHint(sid, ext.pickedSkills);
      const cy = panelY + 62 + i * 118;
      const pressed = this.registerButton(`pick_rogue_${sid}`, 26, cy, 398, 110, () => {
        this.selectRogueDraftCard(sid);
      });

      b.drawNineSlice(comboEvo ? 'ui_panel_cyan' : 'ui_panel_card', 26, cy + (pressed ? 2 : 0), 398, 110, 6, 2);
      b.drawNineSlice('ui_panel_dark', 36, cy + 23, 64, 64, 6, 1.5);
      b.drawSprite(this.resolveSprite(def.spriteKey, 'vfx_xp_gem'), 68, cy + 55, 40, 40);
      this.drawKeyCapBadge(String(i + 1), 29, cy + 3 + (pressed ? 2 : 0), 'tl', Boolean(comboEvo));

      b.drawNineSlice(comboEvo ? 'ui_btn_gold' : 'ui_btn_purple', 108, cy + 13, 64, 26, 6, 1.5);
      b.drawLabel(comboEvo ? '超武必出' : def.tag, 140, cy + 26, 13, comboEvo ? '#181425' : '#FFF9DB', 'center', 1, 3, 56);

      const stackNote = curStack > 0 ? ` ★×${curStack + 1}` : '';
      b.drawLabel(`${def.title}${stackNote}`, 178, cy + 26, 16, def.accentHex, 'left', 1, 3, 162);

      b.drawNineSlice(comboEvo ? 'ui_btn_gold' : 'ui_btn_green', 346, cy + 11, 68, 30, 6, 1.5);
      const draftBtnTxt = this.desktopKeyboardActive
        ? `[${i + 1}]${comboEvo ? '进化' : '选择'}`
        : comboEvo
          ? '进化!'
          : '选择';
      b.drawLabel(draftBtnTxt, 380, cy + 26, 13, comboEvo ? '#181425' : '#FFFFFF', 'center', 1, 3, 62);

      // 2-line wrapped description strictly inside x=108..412 (maxWidth = 304px -> ZERO off-screen overflow!)
      if (comboEvo) {
        b.drawLabel(`超武进化→【${comboEvo.name}】`, 108, cy + 59, 13, '#FDE047', 'left', 1, 3, 304);
        b.drawLabel(comboEvo.desc, 108, cy + 83, 13, '#FFF9DB', 'left', 1, 3, 304);
      } else if (def.desc.length > 20) {
        const splitIdx = Math.ceil(def.desc.length * 0.52);
        b.drawLabel(def.desc.slice(0, splitIdx), 108, cy + 59, 13, '#E2E8F0', 'left', 1, 3, 304);
        b.drawLabel(def.desc.slice(splitIdx), 108, cy + 83, 13, '#CBD5E1', 'left', 1, 3, 304);
      } else {
        b.drawLabel(def.desc, 108, cy + 70, 14, '#E2E8F0', 'left', 1, 3, 304);
      }
    }
  }

  private renderPatrolModal(): void {
    const b = this.batcher;
    b.drawRect(0, 0, this.viewW, this.viewH, 0.03, 0.05, 0.09, 0.84);

    const pw = 394;
    const ph = 356;
    const px = Math.round((this.viewW - pw) * 0.5);
    const py = Math.round((this.viewH - ph) * 0.5);

    this.registerButton('btn_patrol_backdrop', 0, 0, this.viewW, this.viewH, () => {
      this.showPatrolModal = false;
    });
    this.registerButton('btn_patrol_panel', px, py, pw, ph, () => {});

    b.drawNineSlice('ui_panel_dark', px, py, pw, ph, 6, 2);
    b.drawNineSlice('ui_panel_cyan', px + 14, py - 18, pw - 62, 38, 6, 2);
    this.drawIconLabel('ui_chest', '地洞囤粮巡逻箱', px + 14 + (pw - 62) * 0.5, py + 1, 18, '#FFF9DB', 'center', 18, 1, pw - 78);

    const pClose = this.registerButton('btn_patrol_close', px + pw - 42, py - 18, 44, 44, () => {
      this.showPatrolModal = false;
    });
    b.drawNineSlice('ui_btn_red', px + pw - 42, py - 18 + (pClose ? 2 : 0), 44, 44, 6, 1.5);
    b.drawLabel('✕', px + pw - 20, py + 4 + (pClose ? 2 : 0), 18, '#FFFFFF');
    this.drawKeyCapBadge('Esc', px + pw + 2, py - 28 + (pClose ? 2 : 0), 'tr', false);

    const p = computePatrolRewards(this.save, Date.now());
    b.drawLabel(
      `每分钟 +${formatCompactNum(p.coinsPerMin)} 币 · 每30分 +1 神秘地洞盲盒`,
      225,
      py + 46,
      14,
      '#A5F3FC'
    );

    const totalMins = Math.floor(p.elapsedSec / 60);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    const maxHrs = Math.round(PATROL_MAX_SECONDS / 3600);
    b.drawLabel(`已巡逻 ${hrs}时${mins}分 / 上限${maxHrs}小时`, 225, py + 76, 15, '#E2E8F0');

    const barX = px + 26;
    const barY = py + 96;
    const barW = pw - 52;
    const barH = 18;
    const fillPct = Math.max(0, Math.min(1, p.fillPct));
    b.drawRect(barX, barY, barW, barH, 0.06, 0.09, 0.14, 0.94);
    b.drawRect(barX + 2, barY + 2, Math.max(4, Math.round((barW - 4) * fillPct)), barH - 4, 0.18, 0.88, 0.62, 1);
    b.drawLabel(`${Math.round(fillPct * 100)}%`, 225, barY + 9, 13, '#FFFFFF');

    // Big Reward Preview Box
    const boxY = py + 128;
    const boxH = 130;
    b.drawNineSlice('ui_panel_card', px + 22, boxY, pw - 44, boxH, 6, 2);
    b.drawLabel('当前累计可领取战利品', 225, boxY + 20, 15, '#CBD5E1');

    const leftCx = px + 112;
    const rightCx = px + pw - 112;
    b.drawSprite('vfx_coin', leftCx, boxY + 60, 36, 36);
    this.drawIconLabel('ui_coin', `${formatCompactNum(p.coins)} 金币`, leftCx, boxY + 102, 18, '#FDE047');

    b.drawSprite('eq_crate', rightCx, boxY + 60, 38, 38);
    this.drawIconLabel('ui_crate', `${p.crates} 神秘地洞盲盒`, rightCx, boxY + 102, 17, '#67E8F9');

    // Bottom Action Row (h = 58px, 17px font)
    const canClaim = p.coins > 0 || p.crates > 0;
    const btnY = py + 278;
    const btnW = 168;
    const btnH = 58;

    const pClaim = this.registerButton('btn_patrol_claim', px + 22, btnY, btnW, btnH, () => {
      if (!canClaim) {
        this.showToast('土拨鼠巡逻队正在草原囤粮中，稍后再来领打赏吧！');
        return;
      }
      const got = claimPatrolRewards(this.save, Date.now(), 1);
      this.persistSave();
      this.platform.playSfx('upgrade');
      this.showToast(
        `地洞囤粮巡逻收益到账：+${formatCompactNum(got.coins)}币${got.crates > 0 ? ` +${got.crates}盲盒` : ''}！`
      );
      this.showPatrolModal = false;
    });
    b.drawNineSlice(canClaim ? 'ui_btn_green' : 'ui_btn_gray', px + 22, btnY + (pClaim ? 2 : 0), btnW, btnH, 6, 2);
    this.drawIconLabel('ui_chest', '立即领取', px + 22 + btnW * 0.5, btnY + 29 + (pClaim ? 2 : 0), 17, '#FFFFFF');

    const pDouble = this.registerButton('btn_patrol_double', px + pw - 22 - btnW, btnY, btnW, btnH, () => {
      if (!canClaim) {
        this.showToast('暂无可领取立牌打赏，请稍候再来！');
        return;
      }
      if (this.isRequestingAd) return;
      this.isRequestingAd = true;
      void this.platform
        .requestRewardedAd('lobby_free_coins')
        .then((ok) => {
          if (ok) {
            const got = claimPatrolRewards(this.save, Date.now(), 2);
            const fly = recordGlobalFlyerWatch(this.save);
            this.persistSave();
            this.platform.playSfx('upgrade');
            this.showToast(
              `双倍收益 +${formatCompactNum(got.coins)}币${got.crates > 0 ? ` +${got.crates}盲盒` : ''} · 累计喊麦${fly.totalFlyers}份！`
            );
            this.showPatrolModal = false;
          }
        })
        .finally(() => {
          this.isRequestingAd = false;
        });
    });
    b.drawNineSlice(
      canClaim ? 'ui_btn_gold' : 'ui_btn_gray',
      px + pw - 22 - btnW,
      btnY + (pDouble ? 2 : 0),
      btnW,
      btnH,
      6,
      2
    );
    this.drawIconLabel(
      'ui_play',
      '双倍金币领取',
      px + pw - 22 - btnW * 0.5,
      btnY + 29 + (pDouble ? 2 : 0),
      17,
      canClaim ? '#181425' : '#FFFFFF'
    );
  }

  private renderTrialsModal(): void {
    const b = this.batcher;
    b.drawRect(0, 0, this.viewW, this.viewH, 0.03, 0.05, 0.09, 0.86);

    const pw = 406;
    const ph = 412;
    const px = Math.round((this.viewW - pw) * 0.5);
    const py = Math.round((this.viewH - ph) * 0.5);

    this.registerButton('btn_trials_backdrop', 0, 0, this.viewW, this.viewH, () => {
      this.showTrialsModal = false;
    });
    this.registerButton('btn_trials_panel', px, py, pw, ph, () => {});

    b.drawNineSlice('ui_panel_dark', px, py, pw, ph, 6, 2);
    this.drawIconLabel('ui_trophy', '历练挑战大厅', 225, py + 30, 22, '#FDE047');

    const pClose = this.registerButton('btn_trials_close', px + pw - 52, py + 8, 44, 44, () => {
      this.showTrialsModal = false;
    });
    b.drawNineSlice('ui_btn_red', px + pw - 52, py + 8 + (pClose ? 2 : 0), 44, 44, 6, 1.5);
    b.drawLabel('✕', px + pw - 30, py + 30 + (pClose ? 2 : 0), 18, '#FFFFFF');
    this.drawKeyCapBadge('Esc', px + pw - 8, py - 4 + (pClose ? 2 : 0), 'tr', false);

    const ch = Math.max(1, Math.min(MAX_CAMPAIGN_CHAPTER, Math.ceil(this.save.unlockedStage / 10)));
    const todayKey = formatUtcDateKey(Date.now());
    const goldQuota = getTrialDailyQuota(this.save, 'gold_rush', todayKey);
    const bountyQuota = getTrialDailyQuota(this.save, 'bounty', todayKey);

    // Card 1 (h = 148px): 黄金萝卜矿洞 (Daily 3 Free + 2 Ad!)
    const c1Y = py + 62;
    b.drawNineSlice('ui_panel_card', px + 16, c1Y, pw - 32, 148, 6, 2);
    b.drawSprite('vfx_coin', px + 44, c1Y + 28, 26, 26);
    b.drawLabel(`黄金萝卜矿洞（第${ch}阶矿脉）`, px + 62, c1Y + 28, 17, '#FDE047', 'left', 1, 3, pw - 86);
    b.drawLabel(
      `34秒扫财迷仓鼠 · 免费余${goldQuota.freeLeft}次 / 广告增次余${goldQuota.adLeft}次`,
      225,
      c1Y + 62,
      13,
      '#E2E8F0',
      'center',
      1,
      3,
      pw - 48
    );

    const goldLocked = goldQuota.freeLeft <= 0 && goldQuota.adLeft <= 0;
    const goldNeedsAd = goldQuota.freeLeft <= 0 && goldQuota.adLeft > 0;
    const pGold = this.registerButton('btn_trial_gold_rush', 135, c1Y + 84, 180, 52, () => {
      if (goldLocked) {
        this.showToast('今日黄金矿洞次数已用完，明日零点重置！');
        return;
      }
      if (goldNeedsAd) {
        if (this.isRequestingAd) return;
        this.isRequestingAd = true;
        void this.platform
          .requestRewardedAd('lobby_free_coins')
          .then((ok) => {
            if (ok && consumeTrialEntry(this.save, 'gold_rush', formatUtcDateKey(Date.now()))) {
              recordGlobalFlyerWatch(this.save);
              this.persistSave();
              this.showTrialsModal = false;
              this.startGoldRushBattle();
            }
          })
          .finally(() => {
            this.isRequestingAd = false;
          });
        return;
      }
      if (consumeTrialEntry(this.save, 'gold_rush', todayKey)) {
        this.persistSave();
        this.showTrialsModal = false;
        this.startGoldRushBattle();
      }
    });
    b.drawNineSlice(goldLocked ? 'ui_btn_gray' : 'ui_btn_gold', 135, c1Y + 84 + (pGold ? 2 : 0), 180, 52, 6, 2);
    this.drawIconLabel(
      goldNeedsAd ? 'ui_play' : 'ui_coin',
      goldLocked ? '今日已用完' : goldNeedsAd ? `广告增次(${goldQuota.adLeft})` : `下井采金(${goldQuota.freeLeft})`,
      225,
      c1Y + 110 + (pGold ? 2 : 0),
      16,
      goldLocked ? '#CBD5E1' : '#181425'
    );

    // Card 2 (h = 170px): 大笑魔神试炼 (Daily 3 Free + 2 Ad!)
    const c2Y = py + 224;
    b.drawNineSlice('ui_panel_card', px + 16, c2Y, pw - 32, 170, 6, 2);
    this.drawIconLabel('ui_skull', `静音魔神试炼（LV.${ch} 阶魔神）`, 225, c2Y + 24, 17, '#F472B6', 'center', 18, 1, pw - 48);
    b.drawLabel(
      `45秒魔神弹幕战 · 免费余${bountyQuota.freeLeft}次 / 广告增次余${bountyQuota.adLeft}次`,
      225,
      c2Y + 52,
      13,
      '#E2E8F0',
      'center',
      1,
      3,
      pw - 48
    );

    const bestDmg = this.save.bountyBestDamage || 0;
    let nextRankName = BOUNTY_RANK_TIERS[0]?.name ?? '青铜见习';
    let nextTarget = getBountyTierThreshold(this.save.unlockedStage, 0);
    let allMaxed = true;
    for (let t = 0; t < BOUNTY_RANK_TIERS.length; t++) {
      const thr = getBountyTierThreshold(this.save.unlockedStage, t);
      if (bestDmg < thr) {
        nextRankName = BOUNTY_RANK_TIERS[t].name;
        nextTarget = thr;
        allMaxed = false;
        break;
      }
    }
    const recLine = allMaxed
      ? `最高 ${formatCompactNum(bestDmg)} · 已登顶最高段位!`
      : `最高 ${formatCompactNum(bestDmg)} · 距[${nextRankName}] ${formatCompactNum(nextTarget)}`;
    b.drawLabel(recLine, 225, c2Y + 80, 13, '#67E8F9', 'center', 1, 3, pw - 48);

    const bountyLocked = bountyQuota.freeLeft <= 0 && bountyQuota.adLeft <= 0;
    const bountyNeedsAd = bountyQuota.freeLeft <= 0 && bountyQuota.adLeft > 0;
    const pBounty = this.registerButton('btn_trial_bounty', 135, c2Y + 104, 180, 52, () => {
      if (bountyLocked) {
        this.showToast('今日魔神试炼次数已用完，明日零点重置！');
        return;
      }
      if (bountyNeedsAd) {
        if (this.isRequestingAd) return;
        this.isRequestingAd = true;
        void this.platform
          .requestRewardedAd('lobby_free_coins')
          .then((ok) => {
            if (ok && consumeTrialEntry(this.save, 'bounty', formatUtcDateKey(Date.now()))) {
              recordGlobalFlyerWatch(this.save);
              this.persistSave();
              this.showTrialsModal = false;
              this.startBountyBattle();
            }
          })
          .finally(() => {
            this.isRequestingAd = false;
          });
        return;
      }
      if (consumeTrialEntry(this.save, 'bounty', todayKey)) {
        this.persistSave();
        this.showTrialsModal = false;
        this.startBountyBattle();
      }
    });
    b.drawNineSlice(bountyLocked ? 'ui_btn_gray' : 'ui_btn_purple', 135, c2Y + 104 + (pBounty ? 2 : 0), 180, 52, 6, 2);
    this.drawIconLabel(
      bountyNeedsAd ? 'ui_play' : 'ui_skull',
      bountyLocked ? '今日已用完' : bountyNeedsAd ? `广告增次(${bountyQuota.adLeft})` : `挑战魔神(${bountyQuota.freeLeft})`,
      225,
      c2Y + 130 + (pBounty ? 2 : 0),
      16,
      '#FFF9DB'
    );
  }

  private renderMilestoneModal(): void {
    const b = this.batcher;
    b.drawRect(0, 0, this.viewW, this.viewH, 0.03, 0.04, 0.09, 0.88);

    const pw = 424;
    const ph = 556;
    const px = Math.round((this.viewW - pw) * 0.5);
    const py = Math.round((this.viewH - ph) * 0.5);

    this.registerButton('btn_milestone_backdrop', 0, 0, this.viewW, this.viewH, () => {
      this.showMilestoneModal = false;
    });
    this.registerButton('btn_milestone_panel', px, py, pw, ph, () => {});

    b.drawNineSlice('ui_panel_dark', px, py, pw, ph, 6, 2);
    b.drawNineSlice('ui_panel_cyan', px + 14, py + 12, pw - 74, 44, 6, 2);
    this.drawIconLabel('ui_trophy', '山头声望碑 · 十阶远征碑', px + 14 + (pw - 74) * 0.5, py + 34, 18, '#FFF9DB');

    const pClose = this.registerButton('btn_milestone_close', px + pw - 54, py + 12, 44, 44, () => {
      this.showMilestoneModal = false;
    });
    b.drawNineSlice('ui_btn_red', px + pw - 54, py + 12 + (pClose ? 2 : 0), 44, 44, 6, 1.5);
    b.drawLabel('✕', px + pw - 32, py + 34 + (pClose ? 2 : 0), 18, '#FFFFFF');
    this.drawKeyCapBadge('Esc', px + pw - 10, py - 2 + (pClose ? 2 : 0), 'tr', false);

    const claimedCnt = (this.save.claimedMilestones || []).length;
    b.drawLabel(
      `当前进度：第 ${this.save.unlockedStage} 关  ·  已领功勋 ${claimedCnt}/${NAIWA_MILESTONES.length}`,
      225,
      py + 72,
      14,
      '#67E8F9'
    );

    // 2 columns x 5 rows = ALL 10 Milestones visible cleanly at once (zero overflow, centered with maxWidth!)
    const colW = 196;
    const rowH = 86;
    const gapX = 8;
    const gapY = 8;
    const startX = px + Math.round((pw - (colW * 2 + gapX)) * 0.5);
    const startY = py + 88;

    for (let i = 0; i < NAIWA_MILESTONES.length; i++) {
      const m = NAIWA_MILESTONES[i];
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = startX + col * (colW + gapX);
      const cy = startY + row * (rowH + gapY);

      const reached = isMilestoneReached(this.save, m);
      const claimed = (this.save.claimedMilestones || []).includes(m.id);
      const canClaim = reached && !claimed;

      b.drawNineSlice(canClaim ? 'ui_panel_cyan' : 'ui_panel_card', cx, cy, colW, rowH, 6, 1.5);
      b.drawLabel(`S${m.reqClearStage}·${m.title}`, cx + colW * 0.5, cy + 16, 13, claimed ? '#8FD18E' : '#FDE047', 'center', 1, 3, colW - 14);
      b.drawLabel(`${m.rewardNote}`, cx + colW * 0.5, cy + 37, 13, '#E2E8F0', 'center', 1, 3, colW - 14);

      const btnX = cx + 10;
      const btnY = cy + 51;
      const btnW = colW - 20;
      const btnH = 28;
      const pMs = this.registerButton(`btn_claim_ms_${m.id}`, btnX, btnY, btnW, btnH, () => {
        if (claimed) return;
        if (!reached) {
          this.showToast(`通关第 ${m.reqClearStage} 关获封【${m.citizenBadge}】即可领功勋！`);
          return;
        }
        const res = claimNaiwaMilestone(this.save, m.id);
        if (res.ok && res.def) {
          this.persistSave();
          this.platform.playSfx('upgrade');
          this.showToast(`获封【${res.def.citizenBadge}】：${res.def.rewardNote}！`);
        }
      });
      b.drawNineSlice(
        canClaim ? 'ui_btn_gold' : claimed ? 'ui_btn_green' : 'ui_btn_gray',
        btnX,
        btnY + (pMs ? 1 : 0),
        btnW,
        btnH,
        6,
        1.5
      );
      b.drawLabel(
        canClaim ? '领功勋+领证' : claimed ? `✓ ${m.citizenBadge}` : `通第 ${m.reqClearStage} 关解锁`,
        btnX + btnW * 0.5,
        btnY + 14 + (pMs ? 1 : 0),
        13,
        canClaim ? '#181425' : '#FFFFFF'
      );
    }
  }

  private renderUltPickerModal(): void {
    const b = this.batcher;
    b.drawRect(0, 0, this.viewW, this.viewH, 0.03, 0.04, 0.09, 0.86);

    const pw = 420;
    const ph = 648;
    const px = Math.round((this.viewW - pw) * 0.5);
    const py = Math.round((this.viewH - ph) * 0.5);

    this.registerButton('btn_ult_backdrop', 0, 0, this.viewW, this.viewH, () => {
      this.showUltModal = false;
    });
    this.registerButton('btn_ult_panel', px, py, pw, ph, () => {});

    b.drawNineSlice('ui_panel_dark', px, py, pw, ph, 6, 2);
    this.drawIconLabel('ui_star', '表情包大招·修炼', px + 116, py + 28, 16, '#FDE047');

    // Coin pill inside header so players see coins live while cultivating ultimates
    b.drawNineSlice('ui_panel_card', px + pw - 166, py + 11, 108, 34, 6, 1.5);
    this.drawIconLabel('ui_coin', formatCompactNum(this.save.coins), px + pw - 112, py + 28, 14, '#FDE047', 'center', 16);

    const pClose = this.registerButton('btn_ult_close', px + pw - 52, py + 8, 44, 44, () => {
      this.showUltModal = false;
    });
    b.drawNineSlice('ui_btn_red', px + pw - 52, py + 8 + (pClose ? 2 : 0), 44, 44, 6, 1.5);
    b.drawLabel('✕', px + pw - 30, py + 30 + (pClose ? 2 : 0), 18, '#FFFFFF');
    this.drawKeyCapBadge('Esc', px + pw - 8, py - 4 + (pClose ? 2 : 0), 'tr', false);

    const cardStartY = py + 54;
    const cardW = pw - 24;
    const cardH = 78;
    const cardStride = 83;

    for (let i = 0; i < ULTIMATE_MEME_ORDER.length; i++) {
      const id = ULTIMATE_MEME_ORDER[i];
      const def = ULTIMATE_MEME_DEFS[id];
      const ultUnlocked = isUltimateMemeUnlocked(this.save, id);
      const isEquipped = ultUnlocked && this.save.selectedUltimate === id;
      const ultLv = getUltimateLevel(this.save, id);
      const dmgPct = Math.round(getUltimateLevelDmgMult(this.save, id) * 100);
      const bossCapPct = Math.round(getUltimateBossHpCapPct(this.save, id) * 100);
      const upgCost = getUltimateUpgradeCost(this.save, id);
      const isMaxLv = ultUnlocked && ultLv >= MAX_ULTIMATE_LEVEL;
      const canUpgrade = ultUnlocked && !isMaxLv && upgCost > 0 && this.save.coins >= upgCost;
      const cx = px + 12;
      const cy = cardStartY + i * cardStride;

      b.drawNineSlice(isEquipped ? 'ui_panel_cyan' : ultUnlocked ? 'ui_panel_card' : 'ui_panel_dark', cx, cy, cardW, cardH, 6, 2);

      // Left 64x64 crisp 16-bit pixel animated GIF portrait (tap portrait to audition its iconic voice!)
      const hexVal = parseInt(def.accentHex.slice(1), 16) || 0xfacc15;
      const cr = ((hexVal >> 16) & 255) / 255;
      const cg = ((hexVal >> 8) & 255) / 255;
      const cb = (hexVal & 255) / 255;

      b.drawNineSlice('ui_panel_dark', cx + 8, cy + 10, 58, 58, 6, 1.5);
      const fIdx = Math.floor(this.animTime * (id === 'glance' || id === 'stare' ? 2.4 : 6.5)) % 4;
      const spKey = this.resolveSprite(`${def.spriteKey}_${fIdx}`, this.resolveSprite(def.spriteKey, 'hero_basic_0'));
      if (ultUnlocked) {
        const auraPulse = 0.85 + 0.15 * Math.sin(this.animTime * 6 + i);
        this.pushPropGlow('vfx_glow_orb', cx + 37, cy + 39, 58 * auraPulse, 58 * auraPulse, 0, cr, cg, cb, isEquipped ? 0.56 : 0.34);
        b.drawSprite(spKey, cx + 37, cy + 39, 52, 52);
      } else {
        b.drawSprite(spKey, cx + 37, cy + 39, 52, 52, 0.5, 0.5, 0, 0.32, 0.35, 0.42, 0.7);
        this.drawPixelIcon('ui_lock', cx + 37, cy + 39, 22);
      }
      this.registerButton(`btn_audition_ult_${id}`, cx + 8, cy + 10, 58, 58, () => {
        this.platform.playMemeUltAudio(id);
        this.showToast(`试听大招音效：【${def.name}】`);
      });

      // Middle: Name + Lv + Live Cultivated Stats + Clean Effect Line (strictly inside cx+72..cx+290!)
      const textX = cx + 72;
      const titleLine = ultUnlocked ? `${def.name} Lv.${ultLv}` : `${def.name} [${def.tag}]`;
      b.drawLabel(titleLine, textX, cy + 17, 15, ultUnlocked ? def.accentHex : '#94A3B8', 'left', 1, 3, 216);

      const statsLine = ultUnlocked
        ? `威力${dmgPct}% · Boss上限${bossCapPct}%`
        : `通关第 ${def.unlockClearStage} 关解锁`;
      b.drawLabel(statsLine, textX, cy + 39, 13, ultUnlocked ? '#67E8F9' : '#FDE047', 'left', 1, 3, 216);

      const shortDesc = def.desc.length > 15 ? `${def.desc.slice(0, 14)}…` : def.desc;
      b.drawLabel(shortDesc, textX, cy + 61, 13, ultUnlocked ? '#E2E8F0' : '#64748B', 'left', 1, 3, 216);

      // Right: Stacked [Equip/Active] (31px) + [Cultivate/Upgrade] (31px) strictly INSIDE cardH=78!
      const bx = cx + cardW - 100;
      const bw = 92;
      if (!ultUnlocked) {
        const by = cy + 15;
        const pLock = this.registerButton(`btn_pick_ult_${id}`, bx, by, bw, 48, () => {
          this.showToast(`通关第 ${def.unlockClearStage} 关解锁【${def.name}】！`);
        });
        b.drawNineSlice('ui_btn_gray', bx, by + (pLock ? 1 : 0), bw, 48, 6, 1.5);
        this.drawIconLabel('ui_lock', `通第${def.unlockClearStage}关`, bx + bw * 0.5, by + 24 + (pLock ? 1 : 0), 13, '#FDE047', 'center', 13, 1, bw - 8);
      } else {
        // Top Button: Equip / Active (92x31 at cy+6..37)
        const eqY = cy + 6;
        const pPick = this.registerButton(`btn_pick_ult_${id}`, bx, eqY, bw, 31, () => {
          this.platform.playMemeUltAudio(id);
          if (this.save.selectedUltimate === id) {
            this.showToast(`当前已装备【${def.name}】Lv.${ultLv}！`);
            return;
          }
          selectUltimateMeme(this.save, id);
          this.persistSave();
          this.showToast(`已切换大招：【${def.name}】Lv.${ultLv}！`);
        });
        b.drawNineSlice(isEquipped ? 'ui_btn_gold' : 'ui_btn_green', bx, eqY + (pPick ? 1 : 0), bw, 31, 6, 1.5);
        b.drawLabel(isEquipped ? '✓ 使用中' : '切换装备', bx + bw * 0.5, eqY + 15 + (pPick ? 1 : 0), 13, isEquipped ? '#181425' : '#FFFFFF', 'center', 1, 3, bw - 8);

        // Bottom Button: Cultivate / Upgrade with Coins (92x31 at cy+41..72 — 6px clear inside cardH=78!)
        const upY = cy + 41;
        const pUpg = this.registerButton(`btn_upgrade_ult_${id}`, bx, upY, bw, 31, () => {
          const res = upgradeUltimateMeme(this.save, id);
          if (res === 'ok') {
            const newLv = getUltimateLevel(this.save, id);
            this.persistSave();
            this.platform.playSfx('level_up');
            this.spawnPuff(cx + 37, cy + 39, 2.2);
            this.showToast(`【${def.name}】修炼至 Lv.${newLv}！威力与Boss上限提升！`);
          } else if (res === 'max') {
            this.showToast(`【${def.name}】已修炼至满级 Lv.${MAX_ULTIMATE_LEVEL}！`);
          } else if (res === 'no_coins') {
            this.showToast(`金币不足（需 ${formatCompactNum(upgCost)} 币修炼）`);
          }
        });
        b.drawNineSlice(
          isMaxLv ? 'ui_panel_cyan' : canUpgrade ? 'ui_btn_purple' : 'ui_btn_gray',
          bx,
          upY + (pUpg ? 1 : 0),
          bw,
          31,
          6,
          1.5
        );
        if (isMaxLv) {
          b.drawLabel('★满级', bx + bw * 0.5, upY + 15 + (pUpg ? 1 : 0), 13, '#FDE047');
        } else {
          this.drawIconLabel(
            'ui_up',
            `升${formatCompactNum(upgCost)}`,
            bx + bw * 0.5,
            upY + 15 + (pUpg ? 1 : 0),
            13,
            canUpgrade ? '#FFF9DB' : '#CBD5E1',
            'center',
            13,
            1,
            bw - 8
          );
        }
      }
    }

    this.flushPropGlows();
  }

  private renderHeroDetailModal(): void {
    const hid = this.detailHeroId;
    if (!hid) return;
    const b = this.batcher;
    const cfg = ConfigRegistry.bundle.heroes[hid];
    const hs = this.save.heroes[hid];
    const isUnlocked = hs?.unlocked === true;
    const lv = hs?.level ?? 1;
    const isMaxStar = isUnlocked && lv >= HERO_MAX_STAR;
    const cost = getHeroCost(this.save, hid);
    const canBuy = canUpgradeHero(this.save, hid).ok;
    const unlockStage = HERO_PURIFY_STAGE[hid] ?? 2;
    const factionKey = HERO_FACTION_MAP[hid] ?? 'basic';
    const fMeta = FACTION_TAG_META[factionKey];
    const codex = HERO_CODEX_META[hid];
    const lineup = sanitizeLineup(this.save);
    const inLineup = isUnlocked && lineup.includes(hid);
    const isCaptain = isUnlocked && lineup[0] === hid;

    b.drawRect(0, 0, this.viewW, this.viewH, 0.03, 0.04, 0.09, 0.88);

    const pw = 416;
    const ph = 598;
    const px = Math.round((this.viewW - pw) * 0.5);
    const py = Math.round((this.viewH - ph) * 0.5);

    this.registerButton('btn_hero_detail_backdrop', 0, 0, this.viewW, this.viewH, () => {
      this.detailHeroId = null;
    });
    this.registerButton('btn_hero_detail_panel', px, py, pw, ph, () => {});

    b.drawNineSlice('ui_panel_dark', px, py, pw, ph, 6, 2);
    b.drawNineSlice('ui_panel_cyan', px + 14, py + 12, pw - 74, 44, 6, 2);
    this.drawIconLabel('ui_book', '旱獭全谱 · 英雄档案', px + 14 + (pw - 74) * 0.5, py + 34, 18, '#FFF9DB');

    const pClose = this.registerButton('btn_hero_detail_close', px + pw - 54, py + 12, 44, 44, () => {
      this.detailHeroId = null;
    });
    b.drawNineSlice('ui_btn_red', px + pw - 54, py + 12 + (pClose ? 2 : 0), 44, 44, 6, 1.5);
    b.drawLabel('✕', px + pw - 32, py + 34 + (pClose ? 2 : 0), 18, '#FFFFFF');
    this.drawKeyCapBadge('Esc', px + pw - 10, py - 2 + (pClose ? 2 : 0), 'tr', false);

    // Huge Animated Pixel Close-Up Showcase Box (156x168px hero close-up)
    const boxX = px + 18;
    const boxY = py + 64;
    const boxW = pw - 36;
    const boxH = 182;
    const heroCx = boxX + boxW * 0.5;
    const heroCy = boxY + boxH * 0.54;
    b.drawNineSlice('ui_panel_card', boxX, boxY, boxW, boxH, 6, 2);

    // Bespoke glow aura ONLY for special heroes (hid !== 'basic')!
    if (hid !== 'basic') {
      const hexVal = parseInt(cfg.colorHex.slice(1), 16) || 0xfacc15;
      const cr = ((hexVal >> 16) & 255) / 255;
      const cg = ((hexVal >> 8) & 255) / 255;
      const cb = (hexVal & 255) / 255;
      const auraPulse = 0.92 + 0.08 * Math.sin(this.animTime * 5.2);
      b.drawSprite(
        'vfx_shield_ring',
        heroCx,
        heroCy + 4,
        152 * auraPulse,
        152 * auraPulse,
        0.5,
        0.5,
        this.animTime * 1.4,
        cr,
        cg,
        cb,
        0.48
      );
      this.pushPropGlow('vfx_glow_orb', heroCx, heroCy, 168 * auraPulse, 168 * auraPulse, 0, cr, cg, cb, 0.45);
    }

    // Live Animated Close-Up Hero Showcase (scissor-clipped & tier-normalized so T3 plumes/wings/wheel NEVER overflow title bar!)
    const curAscTier = getHeroAscensionTier(lv);
    const detTierScale = curAscTier === 3 ? 1.14 : curAscTier === 2 ? 1.1 : curAscTier === 1 ? 1.05 : 1.0;
    b.setScissorLogical(boxX + 4, boxY + 4, boxW - 8, boxH - 8);
    if (isUnlocked) {
      const showScale = (hid === 'wukong' && curAscTier >= 1 ? 1.82 : 2.02) / detTierScale;
      this.drawAnimatedNaiwa(hid, heroCx, boxY + 124, showScale, 0, 0, 0, 0, 0, curAscTier);
    } else {
      const frameIdx = Math.floor(this.animTime * 6) % 4;
      const spKey = b.getFrame(`hero_${hid}_${frameIdx}`)
        ? `hero_${hid}_${frameIdx}`
        : b.getFrame(`hero_${hid}_0`)
          ? `hero_${hid}_0`
          : 'hero_basic_0';
      const fr = b.getFrame(spKey);
      const hop = Math.abs(Math.sin(this.animTime * 4.5)) * 4;
      b.drawSprite('shadow_oval', heroCx, boxY + 154, 92, 22, 0.5, 0.5, 0, 1, 1, 1, 0.65);
      if (fr) {
        const sc = Math.min(2.3, 134 / Math.max(1, fr.h));
        b.drawSprite(spKey, heroCx, Math.round(boxY + 114 - hop), fr.w * sc, fr.h * sc, 0.5, 0.58, 0, 0.72, 0.72, 0.72, 1);
      }
    }
    this.flushPropGlows();
    b.clearScissor();

    // Top-Left Ascension Tier Pill inside Showcase Box
    const dTierDef = getHeroTierDef(lv);
    b.drawNineSlice('ui_panel_dark', boxX + 8, boxY + 8, 96, 26, 6, 1.5);
    b.drawLabel(dTierDef.shortTag, boxX + 56, boxY + 21, 13, dTierDef.colorHex);

    // Subtle badge at top-right of showcase box when locked (accurate per unlockMode!)
    if (!isUnlocked) {
      const lockBadgeText = cfg.unlockMode === 'gold' ? '市集待购' : cfg.unlockMode === 'ad' ? '传单待领' : '待感化';
      b.drawNineSlice('ui_panel_dark', boxX + boxW - 102, boxY + 8, 94, 26, 6, 1.5);
      this.drawIconLabel('ui_lock', lockBadgeText, boxX + boxW - 55, boxY + 21, 13, '#F472B6');
    } else if (isCaptain) {
      b.drawNineSlice('ui_btn_gold', boxX + boxW - 92, boxY + 8, 84, 26, 6, 1.5);
      this.drawIconLabel('ui_crown', '队长', boxX + boxW - 50, boxY + 21, 13, '#181425');
    }

    // Hero Name (22px #FDE047) & Class / Rarity / Faction Badge (14px)
    const dClassMeta = HERO_CLASS_META[cfg.heroClass ?? 'striker'];
    b.drawLabel(cfg.name, 225, py + 262, 22, '#FDE047');
    this.drawIconLabel(
      fMeta.iconKey,
      `[${dClassMeta.label}] ${codex.rarity} · ${fMeta.fullName} · ${cfg.roleTag}`,
      225,
      py + 286,
      13,
      dClassMeta.colorHex
    );

    // Unlock Status / Source (14px)
    const dUnlockMode = cfg.unlockMode || 'purify';
    const dGoldChk = dUnlockMode === 'gold' ? canBuyGoldHero(this.save, hid) : null;
    const dAdProg = dUnlockMode === 'ad' ? getAdHeroProgress(this.save, hid) : null;
    if (hid === 'basic') {
      this.drawIconLabel('ui_star', `初始解锁 · Lv.${lv}/${HERO_MAX_STAR}`, 225, py + 308, 14, '#8FD18E');
    } else if (isUnlocked) {
      this.drawIconLabel('ui_star', `已入籍 · Lv.${lv}/${HERO_MAX_STAR}`, 225, py + 308, 14, '#4ADE80');
    } else if (dUnlockMode === 'gold') {
      this.drawIconLabel(
        'ui_coin',
        dGoldChk?.reason === 'stage_locked'
          ? `通关第 ${cfg.unlockStageReq} 关开放地洞市集 · ${formatCompactNum(cfg.unlockCost)} 币`
          : `地洞市集招徕 · 需 ${formatCompactNum(cfg.unlockCost)} 金币`,
        225,
        py + 308,
        14,
        '#FDE047'
      );
    } else if (dUnlockMode === 'ad' && dAdProg) {
      this.drawIconLabel(
        'ui_play',
        dAdProg.stageLocked
          ? `通第 ${dAdProg.reqStage} 关开放 · 当前累计 ${dAdProg.watched}/${dAdProg.required} 份`
          : dAdProg.readyToClaim
            ? `累计喊麦已达标 ${dAdProg.required}/${dAdProg.required} 份 · 点下方入籍`
            : `全档累计同好传单 · 进度 ${dAdProg.watched}/${dAdProg.required} 份`,
        225,
        py + 308,
        14,
        dAdProg.readyToClaim ? '#4ADE80' : dAdProg.stageLocked ? '#94A3B8' : '#67E8F9',
        'center',
        15,
        1,
        pw - 36
      );
    } else {
      this.drawIconLabel('ui_lock', `未获取 · 通关第 ${unlockStage} 关感化入籍`, 225, py + 308, 14, '#F472B6');
    }

    // Complete Concrete Numeric Stats Panel (2-line wrapped bondDesc + maxWidth safety rail -> ZERO overflow!)
    const stX = px + 18;
    const stY = py + 324;
    const stW = pw - 36;
    const stH = 204;
    const stMaxTextW = stW - 26;
    b.drawNineSlice('ui_panel_card', stX, stY, stW, stH, 6, 1.5);

    const curMult = getHeroDamageMult(this.save, hid);
    const nextMult = getHeroDamageMultAtLevel(hid, Math.min(HERO_MAX_STAR, lv + 1));
    const lookDef = HERO_ASCENSION_LOOK[hid];
    const nextAscPreview =
      curAscTier === 0
        ? `Lv.11 进阶外显: ${lookDef.t1Name}`
        : curAscTier === 1
          ? `Lv.21 进阶外显: ${lookDef.t2Name}`
          : curAscTier === 2
            ? `Lv.31 终极外显: ${lookDef.t3Name}`
            : `已觉醒完全体: ${lookDef.t3Name}`;
    const multLine =
      isUnlocked && !isMaxStar
        ? `当前攻击倍率: x${curMult.toFixed(2)}  (下级 x${nextMult.toFixed(2)})`
        : `当前攻击倍率: x${curMult.toFixed(2)}${isMaxStar ? ' (五重战神满阶)' : ''}`;
    b.drawLabel(multLine, stX + 14, stY + 17, 14, '#FDE047', 'left', 1, 3, stMaxTextW);
    b.drawLabel(
      `射速间隔: ${cfg.fireInterval.toFixed(2)}s (${(1 / cfg.fireInterval).toFixed(1)}发/秒) · ${dTierDef.title}`,
      stX + 14,
      stY + 39,
      13,
      '#A5F3FC',
      'left',
      1,
      3,
      stMaxTextW
    );
    b.drawLabel(nextAscPreview, stX + 14, stY + 61, 13, '#F472B6', 'left', 1, 3, stMaxTextW);

    const bondParts = fMeta.bondDesc.split(' · ');
    const bondLine1 = bondParts.length >= 2 ? `系别羁绊: ${bondParts[0]}` : `系别羁绊: ${fMeta.bondDesc}`;
    const bondLine2 = bondParts.length >= 2 ? `高阶羁绊: ${bondParts.slice(1).join(' · ')}` : '';
    b.drawLabel(bondLine1, stX + 14, stY + 83, 13, fMeta.colorHex, 'left', 1, 3, stMaxTextW);
    if (bondLine2) {
      b.drawLabel(bondLine2, stX + 14, stY + 102, 13, fMeta.colorHex, 'left', 1, 3, stMaxTextW);
    }

    b.drawRect(stX + 12, stY + 117, stW - 24, 1, 0.35, 0.45, 0.6, 0.45);
    b.drawLabel('专属技能:', stX + 14, stY + 133, 14, '#FDE047', 'left');
    b.drawLabel(codex.skillLine1, stX + 14, stY + 157, 13, '#FFFFFF', 'left', 1, 3, stMaxTextW);
    b.drawLabel(codex.skillLine2, stX + 14, stY + 180, 13, '#CBD5E1', 'left', 1, 3, stMaxTextW);

    // Direct Action Buttons at Bottom of Modal (h = 50px)
    const btnY = py + 536;
    const btnH = 50;
    if (isUnlocked) {
      const w1 = 116;
      const w2 = 116;
      const w3 = 136;
      const x1 = px + 18;
      const x2 = x1 + w1 + 6;
      const x3 = x2 + w2 + 6;

      // Button 1: [出战 / 下阵]
      const pDep = this.registerButton('btn_detail_toggle_lineup', x1, btnY, w1, btnH, () => {
        const res = toggleHeroInLineup(this.save, hid);
        if (res === 'added') {
          this.persistSave();
          this.platform.playSfx('upgrade');
          this.showToast(`【${cfg.name}】已加入出战阵容！`);
        } else if (res === 'removed') {
          this.persistSave();
          this.platform.playSfx('click');
          this.showToast(`【${cfg.name}】已下阵休整`);
        } else if (res === 'full') {
          this.showToast('出战阵容已满4只！请先下阵其他土拨鼠');
        } else if (res === 'last_one') {
          this.showToast('编队至少需要保留 1 只出战土拨鼠！');
        }
      });
      b.drawNineSlice(inLineup ? 'ui_panel_cyan' : 'ui_btn_green', x1, btnY + (pDep ? 1 : 0), w1, btnH, 6, 1.5);
      b.drawLabel(inLineup ? '下阵' : '出战', x1 + w1 * 0.5, btnY + 25 + (pDep ? 1 : 0), 16, '#FFFFFF');

      // Button 2: [设为队长]
      const pCap = this.registerButton('btn_detail_set_captain', x2, btnY, w2, btnH, () => {
        if (isCaptain) {
          this.showToast(`【${cfg.name}】当前已是出战队长（全队攻击 +20%）`);
          return;
        }
        if (setLineupCaptain(this.save, hid)) {
          this.persistSave();
          this.platform.playSfx('upgrade');
          this.showToast(`已任命【${cfg.name}】为队长（全队攻击 +20%）！`);
        }
      });
      b.drawNineSlice(isCaptain ? 'ui_btn_gold' : 'ui_btn_purple', x2, btnY + (pCap ? 1 : 0), w2, btnH, 6, 1.5);
      this.drawIconLabel(
        'ui_crown',
        isCaptain ? '当前队长' : '设为队长',
        x2 + w2 * 0.5,
        btnY + 25 + (pCap ? 1 : 0),
        15,
        isCaptain ? '#181425' : '#FFF9DB'
      );

      // Button 3: [升级 / 突破] with 10-level Breakthrough Ceremony!
      const detUpgChk = canUpgradeHero(this.save, hid);
      const pUpg = this.registerButton('btn_detail_upgrade', x3, btnY, w3, btnH, () => {
        if (detUpgChk.reason === 'max_level') {
          this.showToast(`【${cfg.name}】已达最高 ★${HERO_MAX_STAR} 五重战神满阶！`);
          return;
        }
        if (detUpgChk.reason === 'stage_locked') {
          this.showToast(`通关第 ${detUpgChk.reqStage} 关即可为【${cfg.name}】突破至${HERO_ASCENSION_TIERS[detUpgChk.nextTier].title}！`);
          return;
        }
        if (!detUpgChk.ok) {
          this.showToast(`金币不足（需 ${formatCompactNum(detUpgChk.cost)} 币）`);
          return;
        }
        const uRes = upgradeHeroLevel(this.save, hid);
        if (uRes.ok) {
          this.persistSave();
          this.platform.playSfx('upgrade');
          if (uRes.didBreakthrough) {
            this.startAscensionCeremony(hid, uRes.prevLevel, uRes.newLevel, uRes.newTier);
          } else {
            this.showToast(`【${cfg.name}】升至 Lv.${uRes.newLevel}！`);
          }
        }
      });
      b.drawNineSlice(
        isMaxStar
          ? 'ui_panel_cyan'
          : detUpgChk.isBreakthrough
            ? detUpgChk.ok
              ? 'ui_btn_gold'
              : 'ui_btn_gray'
            : canBuy
              ? 'ui_btn_green'
              : 'ui_btn_gray',
        x3,
        btnY + (pUpg ? 1 : 0),
        w3,
        btnH,
        6,
        1.5
      );
      if (isMaxStar) {
        b.drawLabel('五重战神满阶', x3 + w3 * 0.5, btnY + 25 + (pUpg ? 1 : 0), 14, '#FDE047');
      } else if (detUpgChk.isBreakthrough) {
        const btLabel =
          detUpgChk.reason === 'stage_locked' ? `通第${detUpgChk.reqStage}关突破` : `${detUpgChk.nextTier}阶突破!`;
        b.drawLabel(btLabel, x3 + w3 * 0.5, btnY + 15 + (pUpg ? 1 : 0), 13, detUpgChk.ok ? '#181425' : '#FDE047');
        this.drawIconLabel('ui_coin', formatCompactNum(cost), x3 + w3 * 0.5, btnY + 36 + (pUpg ? 1 : 0), 14, detUpgChk.ok ? '#181425' : '#FFF9DB');
      } else {
        b.drawLabel('升级强化', x3 + w3 * 0.5, btnY + 15 + (pUpg ? 1 : 0), 14, '#FFFFFF');
        this.drawIconLabel('ui_coin', formatCompactNum(cost), x3 + w3 * 0.5, btnY + 36 + (pUpg ? 1 : 0), 14, '#FFF9DB');
      }
    } else if (dUnlockMode === 'gold') {
      const canGold = dGoldChk?.ok === true;
      const pGoldBuy = this.registerButton('btn_detail_gold_buy', px + 18, btnY, pw - 36, btnH, () => {
        if (canGold && buyGoldHero(this.save, hid)) {
          this.persistSave();
          this.platform.playSfx('upgrade');
          this.showToast(`市集招徕成功！【${cfg.name}】永久入籍编队！`);
        } else if (dGoldChk?.reason === 'stage_locked') {
          this.showToast(`通关第 ${cfg.unlockStageReq} 关后即可在地洞市集招徕！`);
        } else {
          this.showToast(`金币不足（需 ${formatCompactNum(cfg.unlockCost)} 币）`);
        }
      });
      b.drawNineSlice(canGold ? 'ui_btn_gold' : 'ui_btn_gray', px + 18, btnY + (pGoldBuy ? 1 : 0), pw - 36, btnH, 6, 2);
      this.drawIconLabel(
        'ui_coin',
        dGoldChk?.reason === 'stage_locked'
          ? `通第 ${cfg.unlockStageReq} 关开放 · ${formatCompactNum(cfg.unlockCost)} 币招徕`
          : `市集招徕 · ${formatCompactNum(cfg.unlockCost)} 金币`,
        225,
        btnY + 25 + (pGoldBuy ? 1 : 0),
        16,
        canGold ? '#181425' : '#FDE047'
      );
    } else if (dUnlockMode === 'ad' && dAdProg) {
      const pAdBuy = this.registerButton('btn_detail_ad_unlock', px + 18, btnY, pw - 36, btnH, () => {
        if (dAdProg.stageLocked) {
          this.showToast(`通关第 ${dAdProg.reqStage} 关后即可入籍【${cfg.name}】（累计喊麦 ${dAdProg.globalTotal}/${dAdProg.required} 份永久保留！）`);
          return;
        }
        if (dAdProg.readyToClaim) {
          const res = recordAdHeroWatch(this.save, hid);
          this.persistSave();
          this.platform.playSfx('upgrade');
          if (res.unlockedNow) {
            this.showToast(`累计喊麦达标！【${cfg.name}】永久入籍编队！`);
          }
          return;
        }
        if (this.isRequestingAd) return;
        this.isRequestingAd = true;
        void this.platform
          .requestRewardedAd('hero_unlock')
          .then((ok) => {
            if (!ok) return;
            const res = recordAdHeroWatch(this.save, hid);
            this.persistSave();
            this.platform.playSfx('upgrade');
            if (res.unlockedNow) {
              this.showToast(`累计 ${res.totalFlyers} 份传单达成！【${cfg.name}】永久入籍编队！`);
            } else {
              this.showToast(`全局累计喊麦 +1（${res.totalFlyers}/${res.required} 份），全档互通永不归零！`);
            }
          })
          .finally(() => {
            this.isRequestingAd = false;
          });
      });
      b.drawNineSlice(
        dAdProg.readyToClaim ? 'ui_btn_gold' : dAdProg.stageLocked ? 'ui_btn_gray' : 'ui_btn_purple',
        px + 18,
        btnY + (pAdBuy ? 1 : 0),
        pw - 36,
        btnH,
        6,
        2
      );
      this.drawIconLabel(
        dAdProg.readyToClaim ? 'ui_star' : dAdProg.stageLocked ? 'ui_lock' : 'ui_play',
        dAdProg.stageLocked
          ? `通关第 ${dAdProg.reqStage} 关解锁（已累计 ${dAdProg.watched}/${dAdProg.required}）`
          : dAdProg.readyToClaim
            ? `累计达标 · 立即免费入籍`
            : `派发同好传单（累计 ${dAdProg.watched}/${dAdProg.required} 份）`,
        225,
        btnY + 25 + (pAdBuy ? 1 : 0),
        15,
        dAdProg.readyToClaim ? '#181425' : dAdProg.stageLocked ? '#CBD5E1' : '#FDE047',
        'center',
        16,
        1,
        pw - 52
      );
    } else {
      const pLock = this.registerButton('btn_detail_locked', px + 18, btnY, pw - 36, btnH, () => {
        if (this.save.unlockedStage >= unlockStage) {
          this.save.selectedStage = unlockStage;
          this.persistSave();
          this.detailHeroId = null;
          this.lobbyTab = 'battle';
          this.showToast(`已定位至第 ${unlockStage} 关，击败魔王净化解锁【${cfg.name}】！`);
        } else {
          this.showToast(`通关第 ${unlockStage} 关击败黑化魔王即可免费净化解锁！`);
        }
      });
      b.drawNineSlice('ui_btn_gray', px + 18, btnY + (pLock ? 1 : 0), pw - 36, btnH, 6, 2);
      this.drawIconLabel(
        'ui_lock',
        `未获取 · 通关第 ${unlockStage} 关净化`,
        225,
        btnY + 25 + (pLock ? 1 : 0),
        16,
        '#CBD5E1'
      );
    }
  }

  private renderVillainDetailModal(): void {
    const dv = this.detailVillain;
    if (!dv) return;
    const b = this.batcher;
    const isBoss = dv.kind === 'boss';
    const mCfg = !isBoss ? ConfigRegistry.bundle.monsters[dv.id as MonsterId] : null;
    const bCfg = isBoss ? ConfigRegistry.bundle.bosses[dv.id as BossId] : null;
    if (!mCfg && !bCfg) {
      this.detailVillain = null;
      return;
    }

    const name = isBoss ? bCfg!.name : mCfg!.name;
    const kills = getVillainKillCount(this.save, dv.kind, dv.id);
    const discovered = kills > 0;
    const claimed = isVillainCodexClaimed(this.save, dv.kind, dv.id);
    const claimable = discovered && !claimed;
    const rewardCoins = getVillainCodexRewardCoins(dv.kind, dv.id);
    const firstStage = this.getVillainFirstStage(dv.kind, dv.id);
    const isDarkHero = isBoss && bCfg!.bossTier === 'dark_hero';

    b.drawRect(0, 0, this.viewW, this.viewH, 0.03, 0.04, 0.09, 0.88);

    const pw = 416;
    const ph = 598;
    const px = Math.round((this.viewW - pw) * 0.5);
    const py = Math.round((this.viewH - ph) * 0.5);

    this.registerButton('btn_villain_detail_backdrop', 0, 0, this.viewW, this.viewH, () => {
      this.detailVillain = null;
    });
    this.registerButton('btn_villain_detail_panel', px, py, pw, ph, () => {});

    b.drawNineSlice('ui_panel_dark', px, py, pw, ph, 6, 2);
    b.drawNineSlice(isBoss ? 'ui_btn_purple' : 'ui_panel_cyan', px + 14, py + 12, pw - 74, 44, 6, 2);
    this.drawIconLabel(
      isBoss ? 'ui_skull' : 'ui_book',
      isBoss ? '反派图鉴 · 魔王档案' : '反派图鉴 · 怪物档案',
      px + 14 + (pw - 74) * 0.5,
      py + 34,
      18,
      '#FFF9DB'
    );

    const pClose = this.registerButton('btn_villain_detail_close', px + pw - 54, py + 12, 44, 44, () => {
      this.detailVillain = null;
    });
    b.drawNineSlice('ui_btn_red', px + pw - 54, py + 12 + (pClose ? 2 : 0), 44, 44, 6, 1.5);
    b.drawLabel('✕', px + pw - 32, py + 34 + (pClose ? 2 : 0), 18, '#FFFFFF');
    this.drawKeyCapBadge('Esc', px + pw - 10, py - 2 + (pClose ? 2 : 0), 'tr', false);

    // Showcase Box (380x182)
    const boxX = px + 18;
    const boxY = py + 64;
    const boxW = pw - 36;
    const boxH = 182;
    const cx = boxX + boxW * 0.5;
    const cy = boxY + boxH * 0.52;
    b.drawNineSlice('ui_panel_card', boxX, boxY, boxW, boxH, 6, 2);

    const hexStr = isBoss ? bCfg!.colorHex : (MONSTER_TRAIT_CODEX[mCfg!.trait]?.colorHex ?? '#67E8F9');
    const hexVal = parseInt(hexStr.slice(1), 16) || 0xf43f5e;
    const cr = ((hexVal >> 16) & 255) / 255;
    const cg = ((hexVal >> 8) & 255) / 255;
    const cb = (hexVal & 255) / 255;
    const pulse = 0.92 + 0.08 * Math.sin(this.animTime * 4.8);
    b.drawSprite('vfx_shield_ring', cx, cy + 4, 152 * pulse, 152 * pulse, 0.5, 0.5, this.animTime * 1.2, cr, cg, cb, 0.44);
    this.pushPropGlow('vfx_glow_orb', cx, cy, 168 * pulse, 168 * pulse, 0, cr, cg, cb, 0.42);
    this.flushPropGlows();

    const frameBit = Math.floor(this.animTime * 4) % 2;
    const spKey = isBoss
      ? this.resolveBossSprite(dv.id as BossId, frameBit)
      : b.getFrame(`mob_${dv.id}_${frameBit}`)
        ? `mob_${dv.id}_${frameBit}`
        : b.getFrame(`mob_${dv.id}_0`)
          ? `mob_${dv.id}_0`
          : 'mob_slime_0';
    const fr = b.getFrame(spKey);
    b.setScissorLogical(boxX + 4, boxY + 4, boxW - 8, boxH - 8);
    b.drawSprite('shadow_oval', cx, boxY + 156, 98, 22, 0.5, 0.5, 0, 1, 1, 1, 0.65);
    if (fr) {
      const targetMax = isBoss ? 140 : 122;
      const sc = Math.min(2.6, targetMax / Math.max(1, fr.w, fr.h));
      const bob = Math.abs(Math.sin(this.animTime * 3.6)) * 4;
      if (discovered) {
        b.drawSprite(spKey, cx, Math.round(cy - bob), fr.w * sc, fr.h * sc, 0.5, 0.5, 0, 1, 1, 1, 1);
      } else {
        b.drawSprite(spKey, cx, Math.round(cy - bob), fr.w * sc, fr.h * sc, 0.5, 0.5, 0, 0.16, 0.18, 0.25, 0.95);
        this.drawPixelIcon('ui_lock', cx, cy, 42);
      }
    }
    b.clearScissor();

    // Name & Tier Strip
    b.drawLabel(name, 225, py + 266, 20, isDarkHero ? '#FDE047' : isBoss ? '#FFA8A8' : '#FFF9DB', 'center', 1, 3, 368);
    const subTag = isDarkHero
      ? `黑化土拨鼠首领 · ${bCfg!.maxPhases || 3} 阶段 · 首现第 ${firstStage} 关`
      : isBoss
        ? `星域大魔王 · ${bCfg!.maxPhases || 2} 阶段 · 首现第 ${firstStage} 关`
        : `${MONSTER_TRAIT_CODEX[mCfg!.trait]?.tag ?? '反派小怪'} · 首现第 ${firstStage} 关`;
    b.drawLabel(subTag, 225, py + 292, 14, '#67E8F9', 'center', 1, 3, 376);

    // Stats Card
    const statY = py + 312;
    b.drawNineSlice('ui_panel_card', px + 18, statY, pw - 36, 62, 6, 1.5);
    if (isBoss && bCfg) {
      const aff = getBossFactionAffinity(dv.id as BossId, 30);
      b.drawLabel(
        `移速 ${Math.round(bCfg.speed)}  ·  攻速间隔 ${bCfg.attackInterval.toFixed(1)}s  ·  已击破 ${kills} 次`,
        225,
        statY + 20,
        13,
        '#E2E8F0',
        'center',
        1,
        3,
        366
      );
      b.drawLabel(
        aff
          ? `第21关起流派克制：弱【${aff.weakLabel}+30%】 · 抗【${aff.resistLabel}-20%】`
          : '全流派均衡受击，可自由搭配最强阵容迎战！',
        225,
        statY + 44,
        13,
        aff ? '#FDE047' : '#94A3B8',
        'center',
        1,
        3,
        366
      );
    } else if (mCfg) {
      b.drawLabel(
        `基础生命 ${formatCompactNum(mCfg.baseHp)}  ·  移速 ${Math.round(mCfg.speed)}  ·  掉币 ${mCfg.coins}`,
        225,
        statY + 20,
        13,
        '#E2E8F0',
        'center',
        1,
        3,
        366
      );
      b.drawLabel(
        `已累计击破 ${kills} 只  ·  图鉴收录永久加成：全军攻击 +0.5%`,
        225,
        statY + 44,
        13,
        '#4ADE80',
        'center',
        1,
        3,
        366
      );
    }

    // Mechanism & Counter Tactics Box
    const loreY = py + 382;
    b.drawNineSlice('ui_panel_card', px + 18, loreY, pw - 36, 134, 6, 1.5);
    this.drawIconLabel('ui_spark', '战斗机制与克制攻略', px + 30, loreY + 20, 15, '#FDE047', 'left', 16);

    if (isBoss && bCfg) {
      const p2Desc = BOSS_PHASE_MECH_CN[bCfg.phase2Mechanic || 'escort_phalanx'] || '强化弹幕压制';
      const p3Desc =
        (bCfg.maxPhases || 2) >= 3
          ? BOSS_PHASE_MECH_CN[bCfg.phase3Mechanic || 'weakness_shield'] || '展开终焉破防盾'
          : '二阶段狂暴后移速与弹幕频率大幅提升';
      const p4Desc =
        (bCfg.maxPhases || 2) >= 4
          ? `四阶段终极形态：${BOSS_PHASE_MECH_CN[bCfg.phase4Mechanic || 'cross_laser'] || '全屏陨石与激光齐发'}`
          : bCfg.purifyHeroId
            ? `击败后触发圣光净化，免费解锁【${ConfigRegistry.bundle.heroes[bCfg.purifyHeroId]?.name ?? '土拨鼠'}】！`
            : '建议留好表情包大招与破盾输出，在破防盾阶段一波灌伤！';
      b.drawLabel(`二阶段：${p2Desc}`, px + 30, loreY + 48, 13, '#E2E8F0', 'left', 1, 3, 356);
      b.drawLabel(`三阶段：${p3Desc}`, px + 30, loreY + 76, 13, '#67E8F9', 'left', 1, 3, 356);
      b.drawLabel(p4Desc, px + 30, loreY + 106, 13, '#4ADE80', 'left', 1, 3, 356);
    } else if (mCfg) {
      const tInfo = MONSTER_TRAIT_CODEX[mCfg.trait] ?? MONSTER_TRAIT_CODEX.none;
      b.drawLabel(`专属词条：【${tInfo.tag}】`, px + 30, loreY + 48, 14, tInfo.colorHex, 'left', 1, 3, 356);
      b.drawLabel(tInfo.mech, px + 30, loreY + 76, 13, '#E2E8F0', 'left', 1, 3, 356);
      b.drawLabel(`应对技巧：${tInfo.counter}`, px + 30, loreY + 106, 13, '#4ADE80', 'left', 1, 3, 356);
    }

    // Bottom CTA Button
    const btnY = py + 528;
    const btnH = 52;
    if (claimable) {
      const pClaim = this.registerButton('btn_villain_detail_claim', px + 18, btnY, pw - 36, btnH, () => {
        const res = claimVillainCodexEntry(this.save, dv.kind, dv.id);
        if (res.ok) {
          this.persistSave();
          this.platform.playSfx('upgrade');
          this.platform.vibrate('confirm');
          this.showToast(`收录【${name}】成功！+${formatCompactNum(res.coins)}币 · 永久攻击+0.5%`);
        }
      });
      b.drawNineSlice('ui_btn_gold', px + 18, btnY + (pClaim ? 1 : 0), pw - 36, btnH, 6, 2);
      this.drawIconLabel(
        'ui_chest',
        `领取首遇赏金 +${rewardCoins}币 · 永久攻击 +0.5%`,
        225,
        btnY + 26 + (pClaim ? 1 : 0),
        15,
        '#181425',
        'center',
        16,
        1,
        pw - 52
      );
    } else if (claimed) {
      const pDone = this.registerButton('btn_villain_detail_done', px + 18, btnY, pw - 36, btnH, () => {
        this.detailVillain = null;
      });
      b.drawNineSlice('ui_panel_cyan', px + 18, btnY + (pDone ? 1 : 0), pw - 36, btnH, 6, 2);
      this.drawIconLabel(
        'ui_star',
        '已永久收录 · 全军攻击 +0.5% 已生效（点此返回）',
        225,
        btnY + 26 + (pDone ? 1 : 0),
        14,
        '#4ADE80',
        'center',
        16,
        1,
        pw - 52
      );
    } else {
      const pGo = this.registerButton('btn_villain_detail_go', px + 18, btnY, pw - 36, btnH, () => {
        if (this.save.unlockedStage >= firstStage) {
          this.save.selectedStage = firstStage;
          this.persistSave();
          this.detailVillain = null;
          this.lobbyTab = 'battle';
          this.showToast(`已定位至第 ${firstStage} 关，击败【${name}】解锁图鉴赏金！`);
        } else {
          this.showToast(`推进至第 ${firstStage} 关即可遭遇【${name}】！`);
        }
      });
      b.drawNineSlice('ui_btn_gray', px + 18, btnY + (pGo ? 1 : 0), pw - 36, btnH, 6, 2);
      this.drawIconLabel(
        'ui_map',
        this.save.unlockedStage >= firstStage
          ? `前往第 ${firstStage} 关讨伐 · 首赏 +${rewardCoins}币`
          : `尚未遭遇 · 将于第 ${firstStage} 关现身`,
        225,
        btnY + 26 + (pGo ? 1 : 0),
        15,
        '#FDE047',
        'center',
        16,
        1,
        pw - 52
      );
    }
  }

  private renderStageSelectModal(): void {
    const b = this.batcher;
    b.drawRect(0, 0, this.viewW, this.viewH, 0.03, 0.04, 0.09, 0.88);

    const pw = 416;
    const ph = 584;
    const px = Math.round((this.viewW - pw) * 0.5);
    const py = Math.round((this.viewH - ph) * 0.5);

    this.registerButton('btn_stage_sel_backdrop', 0, 0, this.viewW, this.viewH, () => {
      this.showStageSelectModal = false;
    });
    this.registerButton('btn_stage_sel_panel', px, py, pw, ph, () => {});

    b.drawNineSlice('ui_panel_dark', px, py, pw, ph, 6, 2);
    b.drawNineSlice('ui_panel_cyan', px + 14, py + 12, pw - 74, 44, 6, 2);
    this.drawIconLabel('ui_map', '关卡速选 · 300关三卷征程', px + 14 + (pw - 74) * 0.5, py + 34, 19, '#FFF9DB');

    const pClose = this.registerButton('btn_stage_sel_close', px + pw - 54, py + 12, 44, 44, () => {
      this.showStageSelectModal = false;
    });
    b.drawNineSlice('ui_btn_red', px + pw - 54, py + 12 + (pClose ? 2 : 0), 44, 44, 6, 1.5);
    b.drawLabel('✕', px + pw - 32, py + 34 + (pClose ? 2 : 0), 18, '#FFFFFF');
    this.drawKeyCapBadge('Esc', px + pw - 10, py - 2 + (pClose ? 2 : 0), 'tr', false);

    // v5.0 3-Volume Selector Tabs (第一卷 1-100 | 第二卷 101-200 | 第三卷 201-300)
    const curChClamped = Math.max(1, Math.min(MAX_CAMPAIGN_CHAPTER, this.stageSelectChapter));
    const curVol = Math.ceil(curChClamped / 10); // 1, 2, 3
    const volTabs = [
      { vol: 1, label: '一卷 1-100' },
      { vol: 2, label: '二卷 101-200' },
      { vol: 3, label: '三卷 201-300' }
    ];
    const vw = 124;
    const vg = 6;
    const vx0 = px + Math.round((pw - (vw * 3 + vg * 2)) * 0.5);
    const vy0 = py + 62;
    for (let vi = 0; vi < volTabs.length; vi++) {
      const vt = volTabs[vi];
      const vx = vx0 + vi * (vw + vg);
      const isCurVol = vt.vol === curVol;
      const volLocked = (vt.vol - 1) * 100 + 1 > this.save.unlockedStage;
      const pVol = this.registerButton(`btn_sel_vol_${vt.vol}`, vx, vy0, vw, 34, () => {
        this.stageSelectChapter = (vt.vol - 1) * 10 + 1;
      });
      b.drawNineSlice(isCurVol ? 'ui_btn_gold' : volLocked ? 'ui_btn_gray' : 'ui_panel_card', vx, vy0 + (pVol ? 1 : 0), vw, 34, 6, 1.5);
      b.drawLabel(vt.label, vx + vw * 0.5, vy0 + 17 + (pVol ? 1 : 0), 13, isCurVol ? '#181425' : volLocked ? '#94A3B8' : '#FFF9DB', 'center', 1, 3, vw - 10);
    }

    // Chapter Selector Grid (2 rows x 5 cols, 10 chapters inside active Volume!)
    const chW = 74;
    const chH = 42;
    const chGapX = 5;
    const chGapY = 6;
    const chStartX = px + Math.round((pw - (chW * 5 + chGapX * 4)) * 0.5);
    const chStartY = py + 104;
    const chOffset = (curVol - 1) * 10;

    for (let cIdx = 1; cIdx <= 10; cIdx++) {
      const ch = chOffset + cIdx;
      const col = (cIdx - 1) % 5;
      const row = Math.floor((cIdx - 1) / 5);
      const cx = chStartX + col * (chW + chGapX);
      const cy = chStartY + row * (chH + chGapY);
      const chFirstStage = (ch - 1) * 10 + 1;
      const chLocked = chFirstStage > this.save.unlockedStage;
      const isCurCh = ch === curChClamped;

      const pCh = this.registerButton(`btn_sel_ch_${ch}`, cx, cy, chW, chH, () => {
        this.stageSelectChapter = ch;
      });
      const chBg = isCurCh ? 'ui_btn_gold' : chLocked ? 'ui_btn_gray' : 'ui_panel_card';
      b.drawNineSlice(chBg, cx, cy + (pCh ? 1 : 0), chW, chH, 6, 1.5);
      const chColor = isCurCh ? '#181425' : chLocked ? '#94A3B8' : '#FFF9DB';
      if (chLocked) {
        this.drawIconLabel('ui_lock', `${ch}章`, cx + chW * 0.5, cy + chH * 0.5 + (pCh ? 1 : 0), 13, chColor, 'center', 12, 1, chW - 8);
      } else {
        b.drawLabel(`第${ch}章`, cx + chW * 0.5, cy + chH * 0.5 + (pCh ? 1 : 0), 14, chColor, 'center', 1, 3, chW - 8);
      }
    }

    // Chapter Subtitle Banner (30 unique non-repeating ecological combat zones + Volume tactical tier!)
    const chIdx = curChClamped;
    const startStg = (chIdx - 1) * 10 + 1;
    const endStg = chIdx * 10;
    const zoneName = getCampaignChapterZone(chIdx);
    const volTierTag = chIdx <= 10 ? '一卷·单词条战线' : chIdx <= 20 ? '二卷·双词条异变' : '三卷·星海高阶战线';
    const subY = py + 204;
    b.drawNineSlice('ui_panel_card', px + 14, subY, pw - 28, 36, 6, 1.5);
    b.drawLabel(`第${chIdx}章 · ${zoneName} · ${volTierTag}`, 225, subY + 18, 14, '#67E8F9', 'center', 1, 3, pw - 40);

    // Stage Grid (2 rows x 5 cols, 72x56px buttons for the 10 stages of stageSelectChapter)
    const stW = 72;
    const stH = 56;
    const stGapX = 7;
    const stGapY = 10;
    const stStartX = px + Math.round((pw - (stW * 5 + stGapX * 4)) * 0.5);
    const stStartY = py + 248;

    for (let i = 0; i < 10; i++) {
      const stage = startStg + i;
      const col = i % 5;
      const row = Math.floor(i / 5);
      const sx = stStartX + col * (stW + stGapX);
      const sy = stStartY + row * (stH + stGapY);

      const isLocked = stage > this.save.unlockedStage;
      const isCleared = stage < this.save.unlockedStage || Boolean(this.save.clearedStages[stage]);
      const isSelected = stage === this.save.selectedStage;
      const stMeta = getStageCycleMeta(stage);
      const stRule = getStageRuleMode(stage);
      const isFunStage = stMeta.role === 'fun_obstacle' || stMeta.role === 'fun_gimmick';
      const isSpecialRule = stRule !== 'standard_push' && !isFunStage;
      const isWallStage = stMeta.role === 'chapter_wall';
      const isBossStage = stage % 5 === 0;

      const pStg = this.registerButton(`btn_sel_stage_${stage}`, sx, sy, stW, stH, () => {
        if (isLocked) {
          this.showToast(`通关第 ${stage - 1} 关即可解锁第 ${stage} 关！`);
          return;
        }
        this.save.selectedStage = stage;
        this.persistSave();
        this.showStageSelectModal = false;
        const selBadge = stRule !== 'standard_push' && !isWallStage ? getStageRuleMeta(stage).badge : stMeta.badge;
        this.showToast(`已切换至第 ${stage} 关（${selBadge}）！`);
      });

      const stBg = isSelected
        ? 'ui_btn_gold'
        : isLocked
          ? 'ui_btn_gray'
          : isWallStage
            ? 'ui_btn_red'
            : isFunStage
              ? 'ui_panel_cyan'
              : stRule === 'boss_rush'
                ? 'ui_btn_purple'
                : isBossStage
                  ? 'ui_btn_purple'
                  : 'ui_panel_card';
      b.drawNineSlice(stBg, sx, sy + (pStg ? 1 : 0), stW, stH, 6, 1.5);

      const numColor = isSelected ? '#181425' : isLocked ? '#94A3B8' : '#FFF9DB';
      b.drawLabel(`${stage}`, sx + stW * 0.5, sy + 19 + (pStg ? 1 : 0), 17, numColor);
      if (isFunStage && !isLocked) {
        b.drawLabel(stMeta.pos === 6 ? '过障' : '机关', sx + stW * 0.5, sy + 41 + (pStg ? 1 : 0), 13, isSelected ? '#181425' : '#FDE047');
        if (isCleared) this.drawPixelIcon('ui_star', sx + stW - 11, sy + 11 + (pStg ? 1 : 0), 12);
        continue;
      }
      if (isSpecialRule && !isLocked) {
        const shortTag =
          stRule === 'narrow_bridge'
            ? '窄桥'
            : stRule === 'open_plaza'
              ? '广场'
              : stRule === 'siege_towers'
                ? '拆塔'
                : stRule === 'timed_survival'
                  ? '生存'
                  : '车轮';
        b.drawLabel(shortTag, sx + stW * 0.5, sy + 41 + (pStg ? 1 : 0), 13, isSelected ? '#181425' : getStageRuleMeta(stage).colorHex);
        if (isCleared) this.drawPixelIcon('ui_star', sx + stW - 11, sy + 11 + (pStg ? 1 : 0), 12);
        continue;
      }
      if (isWallStage && !isLocked) {
        b.drawLabel(isCleared ? '大坎✓' : '大坎', sx + stW * 0.5, sy + 41 + (pStg ? 1 : 0), 13, isSelected ? '#181425' : '#FDE047');
        continue;
      }

      const iconY = sy + 42 + (pStg ? 1 : 0);
      if (isLocked) {
        this.drawPixelIcon('ui_lock', sx + stW * 0.5, iconY, 16);
      } else if (isBossStage && isCleared) {
        this.drawPixelIcon('ui_crown', sx + stW * 0.5 - 10, iconY, 16);
        this.drawPixelIcon('ui_star', sx + stW * 0.5 + 10, iconY, 16);
      } else if (isBossStage) {
        this.drawPixelIcon('ui_crown', sx + stW * 0.5, iconY, 16);
      } else if (isCleared) {
        this.drawPixelIcon('ui_star', sx + stW * 0.5, iconY, 16);
      } else {
        b.drawLabel('当前', sx + stW * 0.5, iconY, 13, isSelected ? '#181425' : '#4ADE80');
      }
    }

    // Legend & 2-Line Chapter Boss Preview Strip (zero card overflow even on longest Boss/Hero names!)
    const legY = py + 388;
    b.drawNineSlice('ui_panel_card', px + 14, legY, pw - 28, 92, 6, 1.5);
    this.drawIconLabel('ui_crown', '魔王关(逢5/10)', px + 90, legY + 18, 13, '#FDE047');
    this.drawIconLabel('ui_star', '已通关', 225, legY + 18, 13, '#4ADE80');
    this.drawIconLabel('ui_lock', '未解锁', px + pw - 80, legY + 18, 13, '#94A3B8');

    const endStageCfg = ConfigRegistry.getStage(endStg);
    const chBossCfg = ConfigRegistry.bundle.bosses[endStageCfg.bossId];
    b.drawLabel(`本章关底魔王：${chBossCfg.name}`, 225, legY + 46, 14, '#F0ABFC', 'center', 1, 3, pw - 48);
    const bossSubHint = chBossCfg.purifyHeroId
      ? `首通净化免费解锁【${ConfigRegistry.bundle.heroes[chBossCfg.purifyHeroId].name}】`
      : `关底推荐战力 ${formatCompactNum(endStageCfg.recPower)} · 击败掉神秘地洞盲盒`;
    b.drawLabel(bossSubHint, 225, legY + 71, 13, '#67E8F9', 'center', 1, 3, pw - 48);

    // Bottom Quick Button: Jump to Latest Stage
    const latestStage = Math.max(1, this.save.unlockedStage);
    const qY = py + 494;
    const pLatest = this.registerButton('btn_stage_jump_latest', px + 20, qY, pw - 40, 58, () => {
      this.save.selectedStage = latestStage;
      this.persistSave();
      this.showStageSelectModal = false;
      this.showToast(`已跳转至最新关卡（第 ${latestStage} 关）！`);
    });
    b.drawNineSlice('ui_btn_green', px + 20, qY + (pLatest ? 2 : 0), pw - 40, 58, 6, 2);
    this.drawIconLabel('ui_play', `跳至最新关 (第 ${latestStage} 关)`, 225, qY + 29 + (pLatest ? 2 : 0), 18, '#FFFFFF');
  }

  private renderSettingsModal(): void {
    const b = this.batcher;
    b.drawRect(0, 0, this.viewW, this.viewH, 0.03, 0.05, 0.09, 0.86);

    const pw = 414;
    const ph = 532;
    const px = Math.round((this.viewW - pw) * 0.5);
    const py = Math.round((this.viewH - ph) * 0.5);

    this.registerButton('btn_settings_backdrop', 0, 0, this.viewW, this.viewH, () => {
      this.showSettingsModal = false;
    });
    this.registerButton('btn_settings_panel', px, py, pw, ph, () => {});

    b.drawNineSlice('ui_panel_dark', px, py, pw, ph, 6, 2);
    b.drawNineSlice('ui_btn_gold', 95, py - 18, 260, 38, 6, 2);
    this.drawIconLabel('ui_book', '游戏设置与核心指南', 225, py + 1, 18, '#181425');

    // Toggle Buttons Row (Sound Mute & FPS Telemetry, 52px tall, 16px font)
    const togY = py + 32;
    const togW = 186;
    const pMute = this.registerButton('btn_set_mute', px + 16, togY, togW, 52, () => {
      this.save.muted = !this.save.muted;
      this.platform.setMuted(this.save.muted);
      this.persistSave();
    });
    b.drawNineSlice('ui_panel_card', px + 16, togY + (pMute ? 2 : 0), togW, 52, 6, 2);
    this.drawIconLabel(
      this.save.muted ? 'ui_sound_off' : 'ui_sound_on',
      `音效: ${this.save.muted ? '静音' : '开启'}`,
      px + 16 + togW * 0.5,
      togY + 26,
      16,
      this.save.muted ? '#FF6B6B' : '#8FD18E'
    );
    this.drawKeyCapBadge('M', px + 16 + togW - 4, togY + 4 + (pMute ? 2 : 0), 'tr', false);

    const pFps = this.registerButton('btn_set_fps', px + pw - 16 - togW, togY, togW, 52, () => {
      this.showTelemetry = !this.showTelemetry;
    });
    b.drawNineSlice('ui_panel_card', px + pw - 16 - togW, togY + (pFps ? 2 : 0), togW, 52, 6, 2);
    this.drawIconLabel(
      'ui_bolt',
      `帧率: ${this.showTelemetry ? '显示' : '隐藏'}`,
      px + pw - 16 - togW * 0.5,
      togY + 26,
      16,
      this.showTelemetry ? '#67E8F9' : '#C0CBDC'
    );
    this.drawKeyCapBadge('F3', px + pw - 20, togY + 4 + (pFps ? 2 : 0), 'tr', false);

    // Offline Save Transfer Row (Export / Import Save Code - 100% local, zero server!)
    const saveY = py + 94;
    const pExport = this.registerButton('btn_save_export', px + 16, saveY, togW, 52, () => {
      const code = encodeSaveTransferCode(this.save);
      if (this.platform.openSaveTransferDialog) {
        this.platform.openSaveTransferDialog('export', code);
      } else {
        this.showToast('当前小游戏平台暂不支持文本弹窗导出', 3.0);
      }
    });
    b.drawNineSlice('ui_btn_blue', px + 16, saveY + (pExport ? 2 : 0), togW, 52, 6, 2);
    this.drawIconLabel('ui_chest', '导出存档码', px + 16 + togW * 0.5, saveY + 26, 16, '#FFF9DB');

    const pImport = this.registerButton('btn_save_import', px + pw - 16 - togW, saveY, togW, 52, () => {
      if (!this.platform.openSaveTransferDialog) {
        this.showToast('当前小游戏平台暂不支持文本弹窗导入', 3.0);
        return;
      }
      this.platform.openSaveTransferDialog('import', '', (rawCode) => {
        const res = decodeSaveTransferCode(rawCode, Date.now());
        if (!res.ok) {
          return { ok: false, message: res.error };
        }
        this.save = res.report.save;
        this.platform.setMuted(this.save.muted);
        this.persistSave();
        this.showSettingsModal = false;
        this.platform.playSfx('upgrade');
        const refundNote =
          res.report.refundedCoins > 0 ? `（超限折返 ${formatCompactNum(res.report.refundedCoins)} 币）` : '';
        this.showToast(`存档导入成功！已恢复至第 ${this.save.unlockedStage} 关${refundNote}`, 4.5);
        return { ok: true, message: `导入成功！已恢复至第 ${this.save.unlockedStage} 关！` };
      });
    });
    b.drawNineSlice('ui_btn_gold', px + pw - 16 - togW, saveY + (pImport ? 2 : 0), togW, 52, 6, 2);
    this.drawIconLabel('ui_upgrade', '导入存档码', px + pw - 16 - togW * 0.5, saveY + 26, 16, '#181425');

    const tips = [
      ['1. 全屏自由 2D 走位 · 电脑键位', '触屏拖动或 WASD/方向键走位，按住Shift慢走躲弹，空格放大招！'],
      ['2. 电脑快捷操作一览', '1~4切主城页 · Q/E切图鉴 · 1/2/3三选一 · P/Esc暂停 · M静音！'],
      ['3. 强化门射至★MAX满级穿透', '把门射至★MAX即变色满级，子弹直接打穿轰杀门后怪！'],
      ['4. 兵工厂点选拆解 & 拖拽合神装', '点选格子可一键穿戴或拆解返币，同级拖拽合成18阶！']
    ];
    for (let i = 0; i < tips.length; i++) {
      const ty = py + 158 + i * 70;
      b.drawNineSlice('ui_panel_card', px + 16, ty, pw - 32, 62, 6, 1.5);
      b.drawLabel(tips[i][0], px + 28, ty + 19, 15, '#FDE047', 'left', 1, 3, pw - 56);
      b.drawLabel(tips[i][1], px + 28, ty + 43, 13, '#E2E8F0', 'left', 1, 3, pw - 56);
    }

    const pClose = this.registerButton('btn_close_settings', 115, py + 452, 220, 56, () => {
      this.showSettingsModal = false;
    });
    b.drawNineSlice('ui_btn_green', 115, py + 452 + (pClose ? 2 : 0), 220, 56, 6, 2);
    this.drawIconLabel('ui_play', '返回游戏', 225, py + 480, 20, '#FFFFFF');
    this.drawKeyCapBadge('Esc', 331, py + 504 + (pClose ? 2 : 0), 'br', false);
  }

  private renderNearMissReviveModal(): void {
    const b = this.batcher;
    const w = this.world;
    b.drawRect(0, 0, this.viewW, this.viewH, 0.04, 0.05, 0.09, 0.82);
    this.registerButton('revive_backdrop', 0, 0, this.viewW, this.viewH, () => {
      /* block click-through */
    });

    const cy = Math.round(this.viewH * 0.5) - 148;
    b.drawNineSlice('ui_panel_dark', 26, cy, 398, 296, 6, 2);
    b.drawNineSlice('ui_btn_red', 100, cy - 18, 250, 38, 6, 2);
    this.drawIconLabel('ui_skull', '差点就笑到最后了！', 225, cy + 1, 19, '#FFFFFF');

    const bossPct = w.boss.active ? Math.max(1, Math.round((w.boss.hp / w.boss.maxHp) * 100)) : 25;
    b.drawLabel(
      w.boss.active ? `大魔王就剩 ${bossPct}% 血还在嘴硬！` : '离关底大魔王就差临门一脚了！',
      225,
      cy + 52,
      19,
      '#FDE047'
    );
    b.drawBitmapNumber(`${Math.ceil(this.nearMissTimer)}S`, 225, cy + 108, 4.2, 1, 0.35, 0.35, 1);

    const pRev = this.registerButton('btn_revive_now', 44, cy + 158, 362, 64, () => {
      if (this.isRequestingAd || this.screenMode !== 'near_miss_revive') return;
      this.isRequestingAd = true;
      void this.platform
        .requestRewardedAd('near_miss_revive')
        .then((ok) => {
          if (ok && this.screenMode === 'near_miss_revive') {
            recordGlobalFlyerWatch(this.save);
            this.persistSave();
            this.revivedThisRun = true;
            this.world.reviveRun();
            this.world.ultCharge = 100;
            this.screenMode = 'playing';
            this.platform.playSfx('upgrade');
            this.showToast('仰卧起坐复活成功！表情包大招已充满！');
          }
        })
        .finally(() => {
          this.isRequestingAd = false;
        });
    });
    b.drawNineSlice('ui_btn_gold', 44, cy + 158 + (pRev ? 2 : 0), 362, 64, 6, 2);
    this.drawIconLabel('ui_play', '仰卧起坐满血复活 + 满格大招', 225, cy + 190, 19, '#181425');

    this.registerButton('btn_skip_revive', 125, cy + 236, 200, 44, () => this.settleRun(false));
    b.drawLabel('算了躺平领盒饭 ›', 225, cy + 258, 15, '#8B9BB4');
  }

  private startAscensionCeremony(
    heroId: HeroId,
    prevLevel: number,
    newLevel: number,
    newTier: HeroAscensionTier
  ): void {
    this.ascensionFx = {
      active: true,
      heroId,
      prevLevel,
      newLevel,
      newTier,
      timer: 0,
      duration: 2.4,
      burstFired: false
    };
    this.platform.playSfx('upgrade');
  }

  private renderAscensionCeremonyModal(): void {
    const b = this.batcher;
    const af = this.ascensionFx;
    if (!af.active) return;
    const t = af.timer;
    const cfg = ConfigRegistry.bundle.heroes[af.heroId];
    const look = HERO_ASCENSION_LOOK[af.heroId];
    const [lr, lg, lb] = look.rgb;
    const tierDef = HERO_ASCENSION_TIERS[af.newTier];
    const prevTier = Math.max(0, af.newTier - 1) as HeroAscensionTier;
    const prevMult = getHeroDamageMultAtLevel(af.heroId, af.prevLevel);
    const newMult = getHeroDamageMultAtLevel(af.heroId, af.newLevel);
    const cx = 225;
    const cy = Math.round(this.viewH * 0.39);

    b.drawRect(0, 0, this.viewW, this.viewH, 0.02, 0.03, 0.08, 0.92);
    this.registerButton('asc_backdrop', 0, 0, this.viewW, this.viewH, () => {
      if (t >= 1.35) this.ascensionFx.active = false;
    });

    const headline =
      t < 0.85
        ? `十级进阶蓄力中 · 【${cfg.name}】突破临界!`
        : `进阶成功! 【${cfg.name}】晋升${tierDef.title}!`;
    b.drawNineSlice('ui_btn_gold', 20, this.topHudY + 26, 410, 44, 6, 2);
    this.drawIconLabel('ui_spark', headline, 225, this.topHudY + 48, 15, '#181425');

    if (t < 0.85) {
      // Act 1 (0.00..0.85s): Old tier charges up in converging golden/theme rings!
      const prog = t / 0.85;
      b.setAdditive(true);
      b.drawSprite('vfx_shield_ring', cx, cy, 240 - prog * 120, 240 - prog * 120, 0.5, 0.5, t * 6, lr, lg, lb, 0.92);
      b.drawSprite('vfx_glow_orb', cx, cy, 110 + prog * 140, 110 + prog * 140, 0.5, 0.5, 0, 1.0, 0.92, 0.45, 0.45 + prog * 0.5);
      b.setAdditive(false);
      this.drawAnimatedNaiwa(af.heroId, cx + Math.sin(t * 60) * prog * 4, cy + 16, 2.25, 0, 0, 0, 0, 0, prevTier);
      this.flushPropGlows();
    } else {
      // Act 2 (0.85s+): Explosive radial bloom -> New bespoke Wings / Banners / Crown / God-Wheel snap onto Hero!
      const postT = t - 0.85;
      if (postT < 0.9) {
        const p2 = postT / 0.9;
        b.setAdditive(true);
        b.drawSprite('vfx_shield_ring', cx, cy, 90 + p2 * 260, 90 + p2 * 260, 0.5, 0.5, postT * 3, lr, lg, lb, 1 - p2);
        for (let s = 0; s < 12; s++) {
          const sa = (s / 12) * Math.PI * 2 + postT * 1.2;
          const sr = 36 + p2 * 155;
          b.drawSprite('vfx_sparkle_4pt', cx + Math.cos(sa) * sr, cy + Math.sin(sa) * sr, 24 * (1 - p2 * 0.4), 24 * (1 - p2 * 0.4), 0.5, 0.5, postT * 7, lr, lg, lb, 1 - p2);
        }
        b.setAdditive(false);
      }
      if (postT < 0.32) {
        b.drawRect(0, 0, this.viewW, this.viewH, 1.0, 0.96, 0.8, (1 - postT / 0.32) * 0.68);
      }

      const flipPct = postT < 0.65 ? 1 - postT / 0.65 : 0;
      const newTierSc = af.newTier === 3 ? 1.14 : af.newTier === 2 ? 1.1 : af.newTier === 1 ? 1.05 : 1.0;
      this.drawAnimatedNaiwa(af.heroId, cx, cy + 6, 2.15 / newTierSc, 0, 0, 0, 0, flipPct, af.newTier);
      this.flushPropGlows();

      // Stat & Bespoke Visual Reveal Card
      const slideIn = Math.min(1, postT / 0.35);
      const cardY = Math.round(cy + 100 + (1 - slideIn) * 60);
      const lookName = af.newTier === 1 ? look.t1Name : af.newTier === 2 ? look.t2Name : look.t3Name;
      b.drawNineSlice('ui_panel_dark', 22, cardY, 406, 220, 6, 2, 1, 1, 1, slideIn);
      b.drawNineSlice('ui_btn_purple', 54, cardY - 16, 342, 34, 6, 1.5, 1, 1, 1, slideIn);
      b.drawLabel(`解锁专属外观：${lookName}`, 225, cardY + 1, 14, '#FDE047', 'center', slideIn, 3, 326);

      b.drawLabel(`Lv.${af.prevLevel} → Lv.${af.newLevel}  [${tierDef.title}]`, 225, cardY + 42, 19, tierDef.colorHex, 'center', slideIn, 3, 384);
      b.drawLabel(`伤害倍率暴涨：x${prevMult.toFixed(2)} → x${newMult.toFixed(2)}`, 225, cardY + 76, 16, '#4ADE80', 'center', slideIn, 3, 384);
      b.drawLabel(`阶位常驻：${tierDef.passiveDesc}`, 225, cardY + 108, 13, '#E2E8F0', 'center', slideIn, 3, 384);

      const pOk = this.registerButton('btn_asc_confirm', 54, cardY + 142, 342, 58, () => {
        this.ascensionFx.active = false;
      });
      b.drawNineSlice('ui_btn_green', 54, cardY + 142 + (pOk ? 2 : 0), 342, 58, 6, 2, 1, 1, 1, slideIn);
      this.drawIconLabel('ui_spark', '太帅了！收下新形态 ›', 225, cardY + 171 + (pOk ? 2 : 0), 19, '#FFFFFF', 'center', 20, slideIn);
    }
  }

  private renderPurificationCutscene(): void {
    const b = this.batcher;
    const ps = this.purifyScene;
    const t = ps.timer;
    const cx = 225;
    const cy = Math.round(this.viewH * 0.39);
    const heroCfg = ConfigRegistry.bundle.heroes[ps.heroId];
    const bossCfg = ConfigRegistry.bundle.bosses[ps.bossId];
    const showcase = BOSS_INTRO_SHOWCASE[ps.bossId];

    b.drawRect(0, 0, this.viewW, this.viewH, 0.03, 0.02, 0.08, 0.92);

    // Top Ceremony Title Banner (>=15px) across 4 Distinct Cinematic Acts!
    const bannerHeadline =
      t < 1.35
        ? `第一幕 · 封印【${bossCfg.name}】嘴硬抗拒中!`
        : t < 2.65
          ? `第二幕 · 圣光天柱灌顶 · 剥离黑化魔壳!`
          : ps.wasNewUnlock
            ? `啊啊啊！【${heroCfg.name}】当场入籍！`
            : `捧腹共鸣！【${heroCfg.name}】原地顿悟升至 ★Lv.${ps.newLevel}`;
    b.drawNineSlice('ui_btn_gold', 18, this.topHudY + 24, 414, 42, 6, 2);
    this.drawIconLabel(t < 2.65 || ps.wasNewUnlock ? 'ui_spark' : 'ui_star', bannerHeadline, 225, this.topHudY + 45, 14, '#181425', 'center', 16, 1, 392);

    // ==================== ACT 1 (0.00s..1.35s) & ACT 2 (1.35s..2.65s): Struggle -> Sky Pillar -> 12-Shard Shell Shatter! ====================
    if (t < 2.65) {
      const isAct2 = t >= 1.35;
      const pAct1 = Math.min(1, t / 1.35);
      const pAct2 = isAct2 ? Math.min(1, (t - 1.35) / 1.3) : 0;
      const trembleAmp = isAct2 ? 6 + pAct2 * 10 : 3 + pAct1 * 5;
      const trembleX = Math.sin(t * (isAct2 ? 72 : 48)) * trembleAmp;
      const trembleY = Math.cos(t * (isAct2 ? 61 : 40)) * (trembleAmp * 0.7);
      const shrinkScale = isAct2 ? 1.16 - pAct2 * 0.14 : 1.06 + pAct1 * 0.1;

      // Act 2: Descending Golden Pillar of Holy Light from the Heavens!
      if (isAct2) {
        const beamW = 36 + pAct2 * 138;
        b.setAdditive(true);
        b.drawRect(cx - beamW * 0.5, 0, beamW, cy + 120, 1.0, 0.9, 0.35, 0.28 + pAct2 * 0.35);
        b.drawRect(cx - beamW * 0.22, 0, beamW * 0.44, cy + 120, 1.0, 0.98, 0.85, 0.45 + pAct2 * 0.45);
        b.setAdditive(false);
      }

      const ringSize = isAct2 ? 240 - pAct2 * 110 : 270 - pAct1 * 40;
      b.drawSprite('vfx_shield_ring', cx, cy, ringSize, ringSize, 0.5, 0.5, t * (isAct2 ? 6.2 : 3.2), 1.0, 0.9, 0.35, 0.95);
      b.drawSprite('vfx_fire_ring', cx, cy, 145 + pAct1 * 45, 145 + pAct1 * 45, 0.5, 0.5, -t * 3.4, 0.72, 0.16, 0.96, isAct2 ? 1 - pAct2 : 0.9);

      // Draw Corrupted Boss BEFORE 2.50s shatter climax (zero whitewash until final 0.25s crack climax)
      if (!ps.shatterTriggered) {
        const frameIdx = Math.floor(t * (isAct2 ? 10 : 7)) % 2;
        const bossSp = this.resolveBossSprite(ps.bossId, frameIdx);
        const fr = b.getFrame(bossSp);
        if (fr) {
          const targetPurifySpan = Math.max(138, Math.round(bossCfg.radius * 2.25));
          const pScale = (targetPurifySpan / Math.max(1, fr.w, fr.h)) * shrinkScale;
          b.drawSprite('shadow_oval', cx, cy + 58, 138 * shrinkScale, 28);
          const crackFlash = pAct2 > 0.7 ? (pAct2 - 0.7) / 0.3 : 0;
          b.drawSprite(bossSp, cx + trembleX, cy + trembleY, fr.w * pScale, fr.h * pScale, 0.5, 0.55, Math.sin(t * 24) * (isAct2 ? 0.12 : 0.05), 1, 1, 1, 1, crackFlash * 0.65);
        }
      }

      // 4 Golden Seal Chains locking in during Act 1 & tightening in Act 2
      for (let k = 0; k < 4; k++) {
        const ang = k * (Math.PI * 0.5) + t * (isAct2 ? 3.8 : 1.6);
        const dist = isAct2 ? 140 * (1 - pAct2 * 0.75) : 200 - pAct1 * 60;
        const sx = cx + Math.cos(ang) * dist;
        const sy = cy + Math.sin(ang) * dist;
        this.pushPropLaser(sx, sy, cx, cy, isAct2 ? 6.5 : 4.5, 1.0, 0.92, 0.42, 0.85);
        this.pushPropGlow('vfx_sparkle_4pt', sx, sy, 22, 22, t * 6, 1.0, 0.96, 0.65, 0.95);
      }

      // Act 2: 12 Spiral Purification Orbs converging inward!
      if (isAct2) {
        for (let m = 0; m < 12; m++) {
          const ma = (m / 12) * Math.PI * 2 + t * 4.2;
          const mr = 175 * (1 - pAct2 * 0.85);
          this.pushPropGlow('vfx_sparkle_4pt', cx + Math.cos(ma) * mr, cy + Math.sin(ma) * mr, 16, 16, -t * 8, 1.0, 0.94, 0.52, 0.92);
        }
      }
      this.pushPropGlow('vfx_glow_orb', cx, cy, 85 + (isAct2 ? 80 + pAct2 * 140 : pAct1 * 60), 85 + (isAct2 ? 80 + pAct2 * 140 : pAct1 * 60), 0, 1.0, 0.92, 0.45, isAct2 ? 0.55 + pAct2 * 0.42 : 0.3 + pAct1 * 0.25);
      this.flushPropGlows();

      // Act 1 Stubborn Refusal Speech Bubble!
      if (!isAct2) {
        const refusal = showcase?.refusalQuote ?? '放开我！我才不加入土拨鼠军团！';
        b.drawNineSlice('ui_panel_dark', 45, cy + 92, 360, 44, 6, 1.5, 1, 1, 1, 0.92);
        b.drawLabel(`「${refusal}」`, 225, cy + 114, 15, '#FDA4AF');
      } else {
        b.drawNineSlice('ui_panel_dark', 65, cy + 92, 320, 40, 6, 1.5, 1, 1, 1, 0.92);
        b.drawLabel('圣光感化进度 99% · 魔壳即将炸裂!', 225, cy + 112, 14, '#FDE047');
      }
    } else {
      // ==================== ACT 3 (2.65s..3.65s) & ACT 4 (3.65s+): Reborn Backflip + Entry Declaration + Archive Card! ====================
      const postT = t - 2.65;

      // Radial golden burst & confetti stars
      if (postT < 1.35) {
        const p2 = postT / 1.35;
        b.setAdditive(true);
        b.drawSprite('vfx_shield_ring', cx, cy, 80 + p2 * 290, 80 + p2 * 290, 0.5, 0.5, postT * 2.4, 1, 0.95, 0.5, 1 - p2);
        for (let s = 0; s < 16; s++) {
          const sa = (s / 16) * Math.PI * 2 + postT * 0.9;
          const sr = 28 + p2 * 175;
          b.drawSprite('vfx_sparkle_4pt', cx + Math.cos(sa) * sr, cy + Math.sin(sa) * sr, 24 * (1 - p2 * 0.45), 24 * (1 - p2 * 0.45), 0.5, 0.5, postT * 7, 1, 0.95, 0.55, 1 - p2);
        }
        b.setAdditive(false);
      }

      this.pushPropGlow('vfx_glow_orb', cx, cy - 6, 200, 200, 0, 1.0, 0.88, 0.35, 0.56);
      this.flushPropGlows();

      // Double-bounce celebratory 360° backflip!
      const cycle = postT % 1.9;
      const flipPct = cycle < 0.72 ? 1 - cycle / 0.72 : 0;
      this.drawAnimatedNaiwa(ps.heroId, cx, cy + 16, 1.72, 0, 0, 0, 0, flipPct);
      this.flushPropGlows();

      if (postT < 0.42) {
        b.drawRect(0, 0, this.viewW, this.viewH, 1.0, 0.98, 0.85, (1 - postT / 0.42) * 0.76);
      }

      // Act 3 Hero Entry Speech Banner right beneath Hero (fades cleanly BEFORE Act 4 slides in at 0.95s -> zero overlap!)
      const joinQuote = showcase?.joinQuote ?? `山头齐吼！${heroCfg.name}正式入籍！`;
      if (postT < 0.95) {
        const qa = postT < 0.72 ? Math.min(1, postT / 0.22) : Math.max(0, (0.95 - postT) / 0.23);
        b.drawNineSlice('ui_btn_gold', 42, cy + 90, 366, 44, 6, 2, 1, 1, 1, qa);
        b.drawLabel(`「${joinQuote}」`, 225, cy + 112, 14, '#181425', 'center', qa, 3, 344);
      }

      // Act 4 (t >= 3.65s / postT >= 0.95s): Smoothly sliding Hero Archive Card + Claim CTA!
      if (postT >= 0.95) {
        const cardT = Math.min(1, (postT - 0.95) / 0.38);
        const easeC = 1 - Math.pow(1 - cardT, 3);
        const cardY = Math.round(cy + 88 + (1 - easeC) * 140);
        b.drawNineSlice('ui_panel_dark', 22, cardY, 406, 224, 6, 2, 1, 1, 1, cardT);
        b.drawNineSlice('ui_btn_purple', 50, cardY - 16, 350, 34, 6, 1.5, 1, 1, 1, cardT);
        this.drawIconLabel(
          ps.wasNewUnlock ? 'ui_spark' : 'ui_star',
          ps.wasNewUnlock
            ? `「${joinQuote}」`
            : ps.allHeroesStarUp
              ? '百关终焉圣光 · 全军已解锁英雄 ★+1！'
              : `圣光共鸣 · 原地顿悟升至 ★Lv.${ps.newLevel}！`,
          225,
          cardY + 1,
          14,
          '#FDE047',
          'center',
          15,
          cardT,
          334
        );

        const cMeta = HERO_CLASS_META[heroCfg.heroClass ?? 'striker'];
        b.drawLabel(`[${cMeta.label}] ${heroCfg.name} · ${heroCfg.roleTag}`, 225, cardY + 42, 19, '#FDE047', 'center', cardT, 3, 384);
        b.drawLabel(heroCfg.desc, 225, cardY + 76, 13, '#E2E8F0', 'center', cardT, 3, 384);
        b.drawLabel(
          ps.wasNewUnlock
            ? '已永久入籍【旱獭全谱】并加入局内召唤门！'
            : ps.allHeroesStarUp
              ? '所有已解锁土拨鼠英雄星级与秒伤永久暴涨！'
              : '英雄星级与全局伤害倍率已永久提升！',
          225,
          cardY + 108,
          14,
          '#4ADE80',
          'center',
          cardT,
          3,
          384
        );

        const pClaim = this.registerButton('btn_claim_purified', 46, cardY + 140, 358, 64, () => {
          this.platform.playSfx('upgrade');
          this.screenMode = 'result';
        });
        b.drawNineSlice('ui_btn_green', 46, cardY + 140 + (pClaim ? 2 : 0), 358, 64, 6, 2, 1, 1, 1, cardT);
        this.drawIconLabel('ui_spark', '收编入队 · 领取战利品 ›', 225, cardY + 172, 21, '#FFFFFF', 'center', 20, cardT);
      }
    }

    // Always render 12 flying dark-shell shards & puffs across Act 2 -> Act 3 seam!
    const shardSp = this.resolveBossSprite(ps.bossId, 0);
    for (const sh of this.purifyShards) {
      if (!sh.active) continue;
      const a = Math.min(1, (sh.life / sh.maxLife) * 1.4);
      b.drawSpriteSubRect(shardSp, sh.subX0, sh.subY0, sh.subX1, sh.subY1, sh.x, sh.y, sh.w, sh.h, sh.rot, 0.72, 0.45, 0.95, a, 0);
    }
    for (const p of this.puffPool) {
      if (p.active) {
        const st = Math.min(2, Math.floor((1 - p.life / p.maxLife) * 3));
        b.drawSprite(`vfx_puff_${st}`, p.x, p.y, 20 * p.scale, 20 * p.scale);
      }
    }

    // Fast-forward button available after 1.60s so repeat clears stay snappy!
    if (t >= 1.6 && t < 3.65) {
      const skipY = this.viewH - this.bottomPad - 54;
      this.registerButton('btn_ff_purify', 316, skipY, 118, 44, () => {
        this.purifyScene.timer = 3.7;
        this.purifyScene.flashTriggered = true;
        this.purifyScene.shatterTriggered = true;
      });
      b.drawNineSlice('ui_panel_card', 316, skipY, 118, 44, 6, 1.5);
      b.drawLabel('快进 ››', 375, skipY + 22, 15, '#E2E8F0');
    }
  }

  private renderResultModal(): void {
    const b = this.batcher;
    const w = this.world;
    const win = w.isVictory;
    const isBounty = this.isBountyRun || isBountyStageId(w.stage.id);
    const isGoldRush = !isBounty && (this.isGoldRushRun || w.stage.id >= 9000);
    b.drawRect(0, 0, this.viewW, this.viewH, 0.04, 0.06, 0.1, 0.84);

    if (isBounty) {
      const panelH = 408;
      const cy = Math.round((this.viewH - panelH) * 0.5);
      b.drawNineSlice('ui_panel_dark', 22, cy, 406, panelH, 6, 2);

      b.drawNineSlice('ui_btn_purple', 85, cy - 18, 280, 38, 6, 2);
      this.drawIconLabel('ui_trophy', '静音魔神试炼结算！', 225, cy + 1, 21, '#FDE047');

      const summary = this.lastBountySummary;
      const dmgLabel = `${formatCompactNum(this.lastBountyDamage)}${summary?.isNewRecord ? '  新纪录!' : ''}`;
      this.drawIconLabel('ui_bolt', dmgLabel, 225, cy + 44, 22, '#FDE047');

      const rankName = summary?.rankName ?? '青铜见习';
      const rankColor = summary?.rankColor ?? '#CBD5E1';
      const newlyCount = summary?.newlyUnlockedTiers.length ?? 0;
      b.drawNineSlice('ui_panel_cyan', 58, cy + 68, 334, 32, 6, 1.5);
      this.drawIconLabel(
        'ui_crown',
        newlyCount > 0 ? `段位【${rankName}】· 新解锁 ${newlyCount} 档首通奖!` : `达成试炼段位【${rankName}】`,
        225,
        cy + 84,
        14,
        rankColor
      );

      // Stats Box
      const shownCoins = this.tripleClaimed ? this.lastSettleCoins * 3 : this.lastSettleCoins;
      b.drawNineSlice('ui_panel_card', 38, cy + 110, 374, 84, 6, 2);
      b.drawLabel('试炼金币', 100, cy + 132, 14, '#FDE047');
      b.drawLabel(`+${formatCompactNum(shownCoins)}`, 100, cy + 166, 20, '#FDE047');

      b.drawLabel('神秘地洞盲盒', 225, cy + 132, 14, '#67E8F9');
      b.drawLabel(`+${this.lastDroppedCrates}`, 225, cy + 166, 20, '#67E8F9');

      b.drawLabel('草原声望', 350, cy + 132, 14, '#A7F3D0');
      b.drawLabel(`LV.${w.runLevel}`, 350, cy + 166, 20, '#A7F3D0');

      // Highlight newly unlocked milestone rewards OR distance to next rank
      if (summary && summary.newlyUnlockedTiers.length > 0) {
        this.drawIconLabel(
          'ui_spark',
          `段位首达额外奖 +${formatCompactNum(summary.milestoneCoins)}币 · 共获 +${summary.totalCrates}盲盒!`,
          225,
          cy + 210,
          14,
          '#4ADE80'
        );
      } else if (summary && summary.nextTierIdx >= 0 && summary.nextTargetDamage > this.lastBountyDamage) {
        const nextTierName = BOUNTY_RANK_TIERS[summary.nextTierIdx]?.name ?? '下阶';
        this.drawIconLabel(
          'ui_bolt',
          `距【${nextTierName}】段位还差 ${formatCompactNum(summary.nextTargetDamage - this.lastBountyDamage)} 伤害！`,
          225,
          cy + 210,
          14,
          '#A5F3FC'
        );
      } else {
        this.drawIconLabel('ui_star', '已制霸全试炼段位！去旱獭全谱调羁绊继续冲榜！', 225, cy + 210, 14, '#FDE047');
      }

      // 3x Ad Multiplier CTA (re-entrancy protected!)
      if (!this.tripleClaimed && this.lastSettleCoins > 0) {
        this.registerButton('btn_triple', 38, cy + 230, 374, 60, () => {
          if (this.isRequestingAd || this.tripleClaimed) return;
          this.isRequestingAd = true;
          void this.platform
            .requestRewardedAd('triple_settle_coins')
            .then((ok) => {
              if (ok && !this.tripleClaimed && this.screenMode === 'result') {
                this.tripleClaimed = true;
                this.save.coins += this.lastSettleCoins * 2;
                this.save.armory.pendingCrates += 1;
                recordGlobalFlyerWatch(this.save);
                this.persistSave();
                this.platform.playSfx('upgrade');
                this.showToast(`三倍试炼金币 (+${formatCompactNum(this.lastSettleCoins * 3)}) +1盲盒到账！`);
              }
            })
            .finally(() => {
              this.isRequestingAd = false;
            });
        });
      }
      b.drawNineSlice(this.tripleClaimed ? 'ui_btn_gray' : 'ui_btn_gold', 38, cy + 230, 374, 60, 6, 2);
      if (this.tripleClaimed) {
        b.drawLabel('✓ 已领三倍试炼金币 + 额外盲盒', 225, cy + 260, 18, '#FFFFFF');
      } else {
        this.drawIconLabel(
          'ui_play',
          `三倍领取 (+${formatCompactNum(this.lastSettleCoins * 3)}币 + 1盲盒)`,
          225,
          cy + 260,
          18,
          '#181425'
        );
      }

      // Bottom Row: 返回主城 & 换阵再战
      const pHome = this.registerButton('btn_res_lobby', 38, cy + 306, 180, 62, () => {
        this.isBountyRun = false;
        this.lobbyTab = 'battle';
        this.screenMode = 'lobby';
      });
      b.drawNineSlice('ui_btn_purple', 38, cy + 306 + (pHome ? 2 : 0), 180, 62, 6, 2);
      this.drawIconLabel('ui_shield', '返回主城', 128, cy + 337, 19, '#FFF9DB');
      this.drawKeyCapBadge('Q', 214, cy + 310 + (pHome ? 2 : 0), 'tr', false);

      const pRetryBounty = this.registerButton('btn_res_next', 232, cy + 306, 180, 62, () => {
        this.startBountyBattle();
      });
      b.drawNineSlice('ui_btn_green', 232, cy + 306 + (pRetryBounty ? 2 : 0), 180, 62, 6, 2);
      this.drawIconLabel('ui_recycle', '换阵再战', 322, cy + 337, 20, '#FFFFFF');
      this.drawKeyCapBadge('空格', 408, cy + 310 + (pRetryBounty ? 2 : 0), 'tr', true);
      return;
    }

    const panelH = 368;
    const cy = Math.round((this.viewH - panelH) * 0.5);
    b.drawNineSlice('ui_panel_dark', 22, cy, 406, panelH, 6, 2);

    if (isGoldRush) {
      b.drawNineSlice('ui_btn_gold', 95, cy - 18, 260, 38, 6, 2);
      this.drawIconLabel('ui_coin', '矿洞采金大丰收！', 225, cy + 1, 21, '#181425');
      b.drawLabel(
        win ? '击破终极金库魔王！满载金币与双倍盲盒归来！' : '矿洞采金满载而归！海量金币与保底盲盒已入库！',
        225,
        cy + 42,
        14,
        '#FFF9DB'
      );
      this.drawIconLabel('ui_chest', `保底收获神秘地洞盲盒 +${this.lastDroppedCrates}（已存入兵工厂）`, 225, cy + 70, 14, '#4ADE80');
    } else {
      b.drawNineSlice(win ? 'ui_btn_green' : 'ui_btn_red', 105, cy - 18, 240, 38, 6, 2);
      this.drawIconLabel(win ? 'ui_trophy' : 'ui_wule_frog', win ? '大笑通关！' : '无了！当场躺平', 225, cy + 1, 22, '#FFFFFF');

      const bareName = w.stage.name.replace(/^第\d+关[·\s-]*/, '');
      b.drawLabel(
        win ? `第${w.stage.id}关·${bareName} 已笑穿！静音物业怀疑鼠生！` : '无了！被打成表情包了，回兵工厂开盲盒复仇！',
        225,
        cy + 42,
        14,
        '#FFF9DB'
      );
      if (this.lastDroppedCrates > 0) {
        this.drawIconLabel('ui_chest', `掉落神秘地洞盲盒 +${this.lastDroppedCrates}（已存入兵工厂）`, 225, cy + 70, 14, '#4ADE80');
      } else if (w.trialHeroUsed && !this.save.heroes[w.trialHeroUsed].unlocked) {
        const th = ConfigRegistry.bundle.heroes[w.trialHeroUsed].name;
        const pStg = HERO_PURIFY_STAGE[w.trialHeroUsed] ?? 2;
        b.drawLabel(`试用【${th}】通第${pStg}关感化即可永久入籍！`, 225, cy + 70, 13, '#FDE047', 'center', 1, 3, 384);
      }
    }

    // Stats Box (14px headers + big crisp numbers with formatCompactNum)
    b.drawNineSlice('ui_panel_card', 38, cy + 92, 374, 84, 6, 2);
    b.drawLabel('消灭怪物', 100, cy + 114, 14, '#C0CBDC');
    b.drawLabel(`${w.runKills}`, 100, cy + 148, 20, '#FFFFFF');

    b.drawLabel('草原声望', 225, cy + 114, 14, '#67E8F9');
    b.drawLabel(`LV.${w.runLevel}`, 225, cy + 148, 20, '#67E8F9');

    b.drawLabel('本局金币', 350, cy + 114, 14, '#FDE047');
    const shownCoins = this.tripleClaimed ? this.lastSettleCoins * 3 : this.lastSettleCoins;
    b.drawLabel(`+${formatCompactNum(shownCoins)}`, 350, cy + 148, 20, '#FDE047');

    // 3x Ad Multiplier CTA (h = 60px, 18px font, re-entrancy protected!)
    if (!this.tripleClaimed && this.lastSettleCoins > 0) {
      this.registerButton('btn_triple', 38, cy + 192, 374, 60, () => {
        if (this.isRequestingAd || this.tripleClaimed) return;
        this.isRequestingAd = true;
        void this.platform
          .requestRewardedAd('triple_settle_coins')
          .then((ok) => {
            if (ok && !this.tripleClaimed && this.screenMode === 'result') {
              this.tripleClaimed = true;
              this.save.coins += this.lastSettleCoins * 2;
              this.save.armory.pendingCrates += 1;
              recordGlobalFlyerWatch(this.save);
              this.persistSave();
              this.platform.playSfx('upgrade');
              this.showToast(`三倍金币 (+${formatCompactNum(this.lastSettleCoins * 3)}) +1盲盒到账！`);
            }
          })
          .finally(() => {
            this.isRequestingAd = false;
          });
      });
    }
    b.drawNineSlice(this.tripleClaimed ? 'ui_btn_gray' : 'ui_btn_gold', 38, cy + 192, 374, 60, 6, 2);
    if (this.tripleClaimed) {
      b.drawLabel('✓ 已领三倍金币 + 额外盲盒', 225, cy + 222, 18, '#FFFFFF');
    } else {
      const tripleLabel = isGoldRush
        ? `三倍金币收割 (+${formatCompactNum(this.lastSettleCoins * 3)}币 + 1盲盒)`
        : `三倍领取 (+${formatCompactNum(this.lastSettleCoins * 3)}币 + 1盲盒)`;
      this.drawIconLabel('ui_play', tripleLabel, 225, cy + 222, isGoldRush ? 16 : 17, '#181425', 'center', 18, 1, 354);
    }

    // Bottom Navigation Row (h = 62px, 18..20px font)
    if (isGoldRush) {
      const pHome = this.registerButton('btn_res_lobby', 38, cy + 268, 180, 62, () => {
        this.isGoldRushRun = false;
        this.lobbyTab = 'battle';
        this.screenMode = 'lobby';
      });
      b.drawNineSlice('ui_btn_purple', 38, cy + 268 + (pHome ? 2 : 0), 180, 62, 6, 2);
      this.drawIconLabel('ui_shield', '返回主城', 128, cy + 299, 19, '#FFF9DB');
      this.drawKeyCapBadge('Q', 214, cy + 272 + (pHome ? 2 : 0), 'tr', false);

      const pFarmAgain = this.registerButton('btn_res_next', 232, cy + 268, 180, 62, () => {
        this.startGoldRushBattle();
      });
      b.drawNineSlice('ui_btn_green', 232, cy + 268 + (pFarmAgain ? 2 : 0), 180, 62, 6, 2);
      this.drawIconLabel('ui_recycle', '再刷一局', 322, cy + 299, 20, '#FFFFFF');
      this.drawKeyCapBadge('空格', 408, cy + 272 + (pFarmAgain ? 2 : 0), 'tr', true);
    } else {
      const pArmory = this.registerButton('btn_res_lobby', 38, cy + 268, 180, 62, () => {
        if (win && this.save.selectedStage < this.save.unlockedStage) {
          this.save.selectedStage = w.stage.id + 1;
          this.persistSave();
        }
        this.lobbyTab = this.save.armory.pendingCrates > 0 ? 'armory' : 'battle';
        this.screenMode = 'lobby';
      });
      b.drawNineSlice('ui_btn_purple', 38, cy + 268 + (pArmory ? 2 : 0), 180, 62, 6, 2);
      this.drawIconLabel('ui_anvil', '回兵工厂', 128, cy + 299, 18, '#FFF9DB');
      this.drawKeyCapBadge('Q', 214, cy + 272 + (pArmory ? 2 : 0), 'tr', false);

      const pNext = this.registerButton('btn_res_next', 232, cy + 268, 180, 62, () => {
        if (win && w.stage.id < MAX_CAMPAIGN_STAGE) {
          this.save.selectedStage = Math.min(MAX_CAMPAIGN_STAGE, w.stage.id + 1);
          this.persistSave();
        }
        this.startBattle();
      });
      b.drawNineSlice('ui_btn_green', 232, cy + 268 + (pNext ? 2 : 0), 180, 62, 6, 2);
      const nextLabel = win && w.stage.id < MAX_CAMPAIGN_STAGE ? '下一关 ›' : '再次挑战';
      this.drawIconLabel(win && w.stage.id < MAX_CAMPAIGN_STAGE ? 'ui_play' : 'ui_recycle', nextLabel, 322, cy + 299, 20, '#FFFFFF');
      this.drawKeyCapBadge('空格', 408, cy + 272 + (pNext ? 2 : 0), 'tr', true);
    }
  }

  /**
   * 30 张独立主题像素地图精致边框与动态场景氛围（精绘场景自动关闭丑路牙与积木路灯，仅留动态天气微粒与柔和暗角！）
   */
  private renderMapFrameAndBossAura(
    themeId: string,
    shakeX: number,
    shakeY: number,
    hasPaintedScene = false
  ): void {
    const b = this.batcher;
    const inCombat = this.screenMode !== 'lobby';
    const bossOnField = inCombat && this.world.boss.active;
    const bossCfg = bossOnField ? ConfigRegistry.bundle.bosses[this.world.boss.bossId] : null;
    const isDarkBoss = bossCfg?.bossTier === 'dark_hero';
    const bossEnraged = bossOnField && this.world.boss.enraged;

    type FramePropKind =
      | 'lantern'
      | 'brazier'
      | 'crystal'
      | 'neon_post'
      | 'obelisk'
      | 'cog_pillar'
      | 'bamboo_lamp'
      | 'star_beacon';
    type AmbientWeather = 'petals' | 'embers' | 'rain' | 'snow' | 'spores' | 'stars' | 'gold_dust' | 'sea_spray';

    const styleTable: Record<
      string,
      {
        curb: [number, number, number];
        trim: [number, number, number];
        lamp: [number, number, number];
        prop: FramePropKind;
        weather: AmbientWeather;
      }
    > = {
      // Volume 1 (Ch.1–10)
      lilypad: { curb: [0.15, 0.29, 0.21], trim: [0.46, 0.84, 0.52], lamp: [1.0, 0.86, 0.36], prop: 'bamboo_lamp', weather: 'petals' },
      night_market: { curb: [0.22, 0.11, 0.18], trim: [0.96, 0.36, 0.42], lamp: [1.0, 0.78, 0.22], prop: 'lantern', weather: 'gold_dust' },
      volcano: { curb: [0.24, 0.1, 0.08], trim: [0.98, 0.42, 0.14], lamp: [1.0, 0.62, 0.16], prop: 'brazier', weather: 'embers' },
      pirate_deck: { curb: [0.27, 0.17, 0.1], trim: [0.88, 0.68, 0.3], lamp: [0.42, 0.88, 1.0], prop: 'lantern', weather: 'sea_spray' },
      cyber: { curb: [0.08, 0.12, 0.24], trim: [0.18, 0.92, 0.98], lamp: [0.92, 0.28, 0.96], prop: 'neon_post', weather: 'rain' },
      temple: { curb: [0.3, 0.22, 0.11], trim: [0.98, 0.82, 0.32], lamp: [0.24, 0.94, 0.92], prop: 'obelisk', weather: 'gold_dust' },
      cloud_bamboo: { curb: [0.12, 0.27, 0.23], trim: [0.56, 0.94, 0.74], lamp: [0.98, 0.95, 0.64], prop: 'bamboo_lamp', weather: 'petals' },
      mushroom: { curb: [0.18, 0.11, 0.28], trim: [0.74, 0.44, 0.98], lamp: [0.36, 0.98, 0.72], prop: 'crystal', weather: 'spores' },
      lunar_base: { curb: [0.16, 0.2, 0.28], trim: [0.56, 0.84, 1.0], lamp: [0.42, 0.94, 1.0], prop: 'star_beacon', weather: 'stars' },
      mecha_citadel: { curb: [0.16, 0.11, 0.18], trim: [0.96, 0.24, 0.38], lamp: [0.22, 0.94, 1.0], prop: 'neon_post', weather: 'embers' },
      // Volume 2 (Ch.11–20)
      frost_port: { curb: [0.13, 0.24, 0.38], trim: [0.68, 0.92, 1.0], lamp: [0.82, 0.97, 1.0], prop: 'crystal', weather: 'snow' },
      thunder_plant: { curb: [0.16, 0.17, 0.26], trim: [0.98, 0.84, 0.2], lamp: [0.38, 0.88, 1.0], prop: 'cog_pillar', weather: 'rain' },
      clocktower: { curb: [0.26, 0.18, 0.12], trim: [0.96, 0.68, 0.2], lamp: [1.0, 0.88, 0.46], prop: 'cog_pillar', weather: 'gold_dust' },
      shadow_village: { curb: [0.17, 0.11, 0.24], trim: [0.92, 0.24, 0.42], lamp: [0.98, 0.66, 0.84], prop: 'lantern', weather: 'petals' },
      peach_vault: { curb: [0.36, 0.2, 0.08], trim: [1.0, 0.84, 0.26], lamp: [1.0, 0.92, 0.48], prop: 'obelisk', weather: 'gold_dust' },
      blood_castle: { curb: [0.22, 0.08, 0.14], trim: [0.94, 0.22, 0.36], lamp: [1.0, 0.68, 0.26], prop: 'brazier', weather: 'embers' },
      hive_fortress: { curb: [0.28, 0.18, 0.07], trim: [0.98, 0.72, 0.16], lamp: [1.0, 0.88, 0.36], prop: 'lantern', weather: 'gold_dust' },
      disco_floor: { curb: [0.14, 0.09, 0.28], trim: [0.96, 0.32, 0.74], lamp: [0.2, 0.94, 0.98], prop: 'neon_post', weather: 'rain' },
      void_rift: { curb: [0.14, 0.07, 0.26], trim: [0.78, 0.46, 1.0], lamp: [0.32, 0.88, 1.0], prop: 'crystal', weather: 'spores' },
      dragon_lair: { curb: [0.22, 0.09, 0.09], trim: [0.98, 0.64, 0.18], lamp: [1.0, 0.86, 0.28], prop: 'brazier', weather: 'embers' },
      // Volume 3 (Ch.21–30)
      star_ring: { curb: [0.1, 0.16, 0.3], trim: [0.54, 0.78, 1.0], lamp: [0.88, 0.94, 1.0], prop: 'star_beacon', weather: 'stars' },
      fourier_sea: { curb: [0.06, 0.22, 0.28], trim: [0.22, 0.92, 0.82], lamp: [0.6, 0.98, 0.92], prop: 'neon_post', weather: 'sea_spray' },
      fossil_pit: { curb: [0.3, 0.18, 0.1], trim: [0.98, 0.72, 0.42], lamp: [1.0, 0.84, 0.48], prop: 'obelisk', weather: 'gold_dust' },
      chaos_forge: { curb: [0.18, 0.12, 0.22], trim: [0.98, 0.48, 0.16], lamp: [0.82, 0.46, 1.0], prop: 'cog_pillar', weather: 'embers' },
      dark_matter: { curb: [0.12, 0.07, 0.2], trim: [0.9, 0.46, 0.98], lamp: [0.56, 0.62, 1.0], prop: 'crystal', weather: 'spores' },
      time_corridor: { curb: [0.14, 0.2, 0.2], trim: [0.28, 0.9, 0.68], lamp: [0.98, 0.82, 0.26], prop: 'cog_pillar', weather: 'gold_dust' },
      galactic_hall: { curb: [0.2, 0.24, 0.34], trim: [0.98, 0.88, 0.36], lamp: [1.0, 0.96, 0.72], prop: 'obelisk', weather: 'stars' },
      naitopia_edge: { curb: [0.24, 0.2, 0.36], trim: [1.0, 0.88, 0.38], lamp: [0.98, 0.64, 0.84], prop: 'bamboo_lamp', weather: 'petals' },
      tide_dome: { curb: [0.1, 0.18, 0.34], trim: [0.32, 0.82, 1.0], lamp: [0.74, 0.64, 1.0], prop: 'star_beacon', weather: 'snow' },
      cosmos_temple: { curb: [0.16, 0.11, 0.3], trim: [1.0, 0.88, 0.36], lamp: [0.82, 0.56, 1.0], prop: 'star_beacon', weather: 'stars' }
    };

    const st = styleTable[themeId] ?? styleTable.lilypad;
    const [curbR, curbG, curbB] = st.curb;
    const [trimR, trimG, trimB] = st.trim;
    let [lampR, lampG, lampB] = st.lamp;

    // Override side beacons into pulsing Boss Alert Strobe when Boss enters the battlefield!
    const alertPulse = 0.5 + 0.5 * Math.sin(this.animTime * (bossEnraged ? 13.0 : 7.0));
    if (bossOnField) {
      lampR = isDarkBoss ? 0.88 : 1.0;
      lampG = isDarkBoss ? 0.24 : 0.26;
      lampB = isDarkBoss ? 0.98 : 0.3;
    }

    const frameW = 20;
    const leftX = shakeX;
    const rightX = this.viewW - frameW + shakeX;

    // 2 & 3. Side Curb Rails & Architectural Props: ONLY draw on procedural fallback (NEVER cover AI-painted scenes!)
    const spacing = 128;
    const stepOff = Math.floor(this.roadScroll) % spacing;
    if (!hasPaintedScene) {
      b.drawRect(leftX, 0, frameW, this.viewH, curbR * 0.45, curbG * 0.45, curbB * 0.45, 0.92);
      b.drawRect(leftX + 3, 0, frameW - 6, this.viewH, curbR, curbG, curbB, 0.94);
      b.drawRect(leftX + 4, 0, 2, this.viewH, curbR * 1.45, curbG * 1.45, curbB * 1.45, 0.65);
      b.drawRect(leftX + frameW - 3, 0, 3, this.viewH, trimR, trimG, trimB, bossOnField ? 0.55 + 0.4 * alertPulse : 0.78);

      b.drawRect(rightX, 0, frameW, this.viewH, curbR * 0.45, curbG * 0.45, curbB * 0.45, 0.92);
      b.drawRect(rightX + 3, 0, frameW - 6, this.viewH, curbR, curbG, curbB, 0.94);
      b.drawRect(rightX + frameW - 6, 0, 2, this.viewH, curbR * 1.45, curbG * 1.45, curbB * 1.45, 0.65);
      b.drawRect(rightX, 0, 3, this.viewH, trimR, trimG, trimB, bossOnField ? 0.55 + 0.4 * alertPulse : 0.78);

      const drawSideProp = (cx: number, y: number, isRight: boolean) => {
        const lampA = bossOnField ? 0.68 + 0.32 * alertPulse : 0.92;
        if (st.prop === 'lantern') {
          b.drawRect(cx - 5, y - 14, 10, 3, 0.98, 0.84, 0.26, 0.96);
          b.drawRect(cx - 7, y - 11, 14, 18, 0.12, 0.06, 0.08, 0.95);
          b.drawRect(cx - 6, y - 10, 12, 16, lampR, lampG * 0.62, lampB * 0.55, lampA);
          b.drawRect(cx - 3, y - 8, 6, 12, 1.0, 0.94, 0.62, lampA * 0.88);
          b.drawRect(cx - 5, y + 7, 10, 3, 0.98, 0.84, 0.26, 0.96);
          b.drawRect(cx - 1, y + 10, 2, 5, trimR, trimG, trimB, 0.9);
        } else if (st.prop === 'brazier') {
          const fl = Math.sin(this.animTime * 16 + y * 0.05) * 2.5;
          b.drawRect(cx - 8, y + 1, 16, 9, 0.12, 0.08, 0.1, 0.96);
          b.drawRect(cx - 6, y + 2, 12, 5, trimR * 0.6, trimG * 0.5, trimB * 0.5, 0.96);
          b.drawRect(cx - 6, y - 8 - fl * 0.4, 12, 10 + fl * 0.4, lampR, lampG * 0.68, 0.12, lampA);
          b.drawRect(cx - 3, y - 11 - fl * 0.7, 6, 9 + fl * 0.5, 1.0, 0.95, 0.55, lampA);
        } else if (st.prop === 'crystal') {
          b.drawRect(cx - 7, y - 4, 14, 14, 0.08, 0.08, 0.16, 0.95);
          b.drawRect(cx - 5, y - 10, 10, 18, trimR, trimG, trimB, 0.92);
          b.drawRect(cx - 3, y - 15, 6, 16, lampR, lampG, lampB, lampA);
          b.drawRect(cx - 1, y - 12, 2, 10, 1, 1, 1, 0.78);
        } else if (st.prop === 'neon_post') {
          b.drawRect(cx - 8, y - 16, 16, 32, 0.06, 0.07, 0.13, 0.96);
          b.drawRect(cx - 5, y - 13, 3, 26, trimR, trimG, trimB, 0.94);
          b.drawRect(cx + 2, y - 13, 3, 26, lampR, lampG, lampB, lampA);
          b.drawRect(cx - 6, y - 2, 12, 4, 1, 1, 1, 0.48);
        } else if (st.prop === 'obelisk') {
          b.drawRect(cx - 9, y + 4, 18, 9, curbR * 1.45, curbG * 1.45, curbB * 1.45, 0.96);
          b.drawRect(cx - 7, y - 6, 14, 12, trimR * 0.85, trimG * 0.85, trimB * 0.85, 0.96);
          b.drawRect(cx - 4, y - 14, 8, 9, trimR, trimG, trimB, 0.98);
          b.drawRect(cx - 2, y - 5, 4, 6, lampR, lampG, lampB, lampA);
        } else if (st.prop === 'cog_pillar') {
          b.drawRect(cx - 8, y - 8, 16, 16, 0.1, 0.08, 0.08, 0.95);
          b.drawRect(cx - 9, y - 3, 18, 6, trimR, trimG, trimB, 0.95);
          b.drawRect(cx - 3, y - 9, 6, 18, trimR, trimG, trimB, 0.95);
          b.drawRect(cx - 5, y - 5, 10, 10, curbR * 1.5, curbG * 1.5, curbB * 1.5, 0.96);
          b.drawRect(cx - 2, y - 2, 4, 4, lampR, lampG, lampB, lampA);
        } else if (st.prop === 'bamboo_lamp') {
          b.drawRect(cx - 4, y - 14, 8, 28, trimR * 0.62, trimG * 0.78, trimB * 0.62, 0.95);
          b.drawRect(cx - 6, y - 6, 12, 3, trimR, trimG, trimB, 0.96);
          b.drawRect(cx - 6, y + 5, 12, 3, trimR, trimG, trimB, 0.96);
          b.drawRect(isRight ? cx - 9 : cx + 3, y - 11, 6, 8, lampR, lampG, lampB, lampA);
        } else {
          b.drawRect(cx - 7, y - 7, 14, 14, 0.08, 0.09, 0.18, 0.94);
          b.drawRect(cx - 5, y - 12, 10, 24, trimR * 0.7, trimG * 0.7, trimB * 0.7, 0.88);
          b.drawRect(cx - 4, y - 4, 8, 8, lampR, lampG, lampB, lampA);
          b.drawRect(cx - 1, y - 10, 2, 20, 1, 1, 1, 0.68);
        }
      };

      for (let py = -spacing + stepOff; py < this.viewH + spacing; py += spacing) {
        const y = py + shakeY;
        drawSideProp(leftX + 10, y, false);
        drawSideProp(rightX + 10, y, true);
        const haloA = bossOnField ? 0.38 + 0.32 * alertPulse : 0.28;
        this.pushPropGlow('vfx_glow_orb', leftX + 10, y, 32, 32, 0, lampR, lampG, lampB, haloA);
        this.pushPropGlow('vfx_glow_orb', rightX + 10, y, 32, 32, 0, lampR, lampG, lampB, haloA);
      }
    }

    // Subtle center-lane tactical chevrons (kept light on painted scenes!)
    for (let py = -spacing + stepOff; py < this.viewH + spacing; py += spacing) {
      const y = py + shakeY;
      b.drawRect(ROAD_CENTER - 2 + shakeX, y - 10, 4, 20, trimR, trimG, trimB, hasPaintedScene ? 0.12 : bossOnField ? 0.32 : 0.22);
      b.drawRect(ROAD_CENTER - 7 + shakeX, y - 4, 14, 3, trimR, trimG, trimB, hasPaintedScene ? 0.09 : 0.16);
    }

    // 3b. Delicate Living-World Ambient Environmental Particles (12 low-alpha pixel motes, ZERO bullet clutter!)
    const t = this.animTime;
    const count = 12;
    for (let i = 0; i < count; i++) {
      const seed = i * 73.13 + 11.7;
      if (st.weather === 'rain') {
        const rx = ((seed * 19 + t * 55) % (this.viewW - 44)) + 22 + shakeX;
        const ry = ((seed * 41 + t * 340) % (this.viewH + 40)) - 20;
        b.drawRect(rx, ry, 2, 13, trimR, trimG, trimB, 0.22);
      } else if (st.weather === 'snow') {
        const sx = ((seed * 29 + Math.sin(t * 1.8 + i) * 28) % (this.viewW - 36)) + 18 + shakeX;
        const sy = ((seed * 37 + t * 62) % (this.viewH + 20)) - 10;
        b.drawRect(sx, sy, i % 2 === 0 ? 4 : 3, i % 2 === 0 ? 4 : 3, 0.9, 0.97, 1.0, 0.38);
      } else if (st.weather === 'embers') {
        const ex = ((seed * 23 + Math.sin(t * 2.6 + i) * 24) % (this.viewW - 36)) + 18 + shakeX;
        const ey = this.viewH - (((seed * 31 + t * 78) % (this.viewH + 20)) - 10);
        b.drawRect(ex, ey, 3, 3, 1.0, 0.56 + (i % 3) * 0.14, 0.16, 0.42);
      } else if (st.weather === 'petals') {
        const px = ((seed * 31 + t * 26 + Math.sin(t * 2.2 + i) * 22) % (this.viewW - 36)) + 18 + shakeX;
        const py = ((seed * 43 + t * 48) % (this.viewH + 20)) - 10;
        b.drawRect(px, py, 5, 3, lampR, lampG, lampB, 0.36);
      } else if (st.weather === 'spores' || st.weather === 'gold_dust' || st.weather === 'sea_spray') {
        const mx = ((seed * 27 + Math.sin(t * 1.5 + i * 1.3) * 32) % (this.viewW - 36)) + 18 + shakeX;
        const my = ((seed * 53 + t * 34) % (this.viewH + 20)) - 10;
        const tw = 0.2 + 0.2 * Math.sin(t * 4.2 + i);
        b.drawRect(mx, my, 3, 3, lampR, lampG, lampB, tw);
      } else {
        // stars: twinkling distant starlight along margins & sky!
        const sx = i % 2 === 0 ? 28 + ((seed * 13) % 74) : this.viewW - 102 + ((seed * 17) % 74);
        const sy = ((seed * 61 + t * 24) % this.viewH);
        const tw = 0.22 + 0.28 * Math.abs(Math.sin(t * 3.4 + i * 1.7));
        b.drawRect(sx + shakeX, sy, 3, 3, lampR, lampG, lampB, tw);
      }
    }

    // 4. Boss Battlefield Environmental Map Effects (Domain Vignette + Ground Magic Circle + Hazard Border!)
    if (bossOnField) {
      const auraR = isDarkBoss ? 0.56 : 0.92;
      const auraG = isDarkBoss ? 0.12 : 0.18;
      const auraB = isDarkBoss ? 0.84 : 0.22;
      const edgeA = (bossEnraged ? 0.24 : 0.16) + 0.1 * alertPulse;

      // Soft-feathered Boss Domain edge vignette (replaces hard 52px solid rectangles!)
      const vigSp = this.resolveSprite('vfx_edge_vignette', 'solid_white');
      b.drawSprite(vigSp, 28, this.viewH * 0.5, 56, this.viewH, 0.5, 0.5, 0, auraR, auraG, auraB, edgeA * 1.15);
      b.drawSprite(vigSp, this.viewW - 28, this.viewH * 0.5, -56, this.viewH, 0.5, 0.5, 0, auraR, auraG, auraB, edgeA * 1.15);
      b.drawSprite(vigSp, this.viewW * 0.5, 54, 108, this.viewW, 0.5, 0.5, Math.PI * 0.5, auraR, auraG, auraB, edgeA * 0.9);

      // Giant rotating Boss Summoning Magic Circle projected onto the upper arena floor
      const bsX = this.world.boss.x + shakeX;
      const bsY = this.world.boss.y + this.playOffsetY + shakeY;
      const circleSpan = isDarkBoss ? 250 : 210;
      b.drawSprite(
        isDarkBoss ? 'vfx_fire_ring' : 'vfx_shield_ring',
        bsX,
        bsY + 26,
        circleSpan,
        circleSpan * 0.48,
        0.5,
        0.5,
        this.animTime * (bossEnraged ? 2.4 : 1.1),
        auraR,
        auraG + 0.12,
        auraB + 0.12,
        0.34 + 0.16 * alertPulse
      );
      this.pushPropGlow('vfx_glow_orb', bsX, bsY + 22, circleSpan * 1.15, circleSpan * 0.58, 0, auraR, auraG + 0.1, auraB + 0.1, 0.26 + 0.12 * alertPulse);

      // Enraged phase: rising kinetic warning sparks along both road curbs!
      if (bossEnraged) {
        for (let k = 0; k < 4; k++) {
          const spT = (this.animTime * 1.6 + k * 0.25) % 1;
          const spY = this.viewH - spT * this.viewH;
          this.pushPropGlow('vfx_sparkle_4pt', 24 + (k % 2) * 402, spY, 16, 16, this.animTime * 8 + k, 1.0, 0.42, 0.24, Math.sin(spT * Math.PI) * 0.85);
        }
      }
    }

    this.flushPropGlows();
  }

  /**
   * Boss 登场专属街机演出（警戒红紫条 + 滑入式像素立绘名片 + 净化目标预告）
   * 位于中上部警戒带，完全不遮挡底部玩家小队走位！
   */
  private renderBossIntroOverlay(): void {
    const b = this.batcher;
    const bi = this.bossIntro;
    const elapsed = bi.duration - bi.timer;
    const rem = bi.timer;

    // Smooth slide-in (0..0.24s), hold, slide-out (last 0.28s)
    const enterT = Math.min(1, elapsed / 0.24);
    const exitT = Math.min(1, rem / 0.28);
    const alpha = Math.min(enterT, exitT);
    const easeOut = 1 - Math.pow(1 - enterT, 3);
    const slideOffset = elapsed < 0.24 ? (1 - easeOut) * 180 : rem < 0.28 ? -(1 - exitT) * 180 : 0;

    const isDark = bi.isDarkHero;
    const bandY = Math.round(this.viewH * 0.34);
    const bandH = 118;
    const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 18);

    // Subtle full-screen crimson/purple danger flash during initial drop
    if (elapsed < 0.55) {
      const fA = (1 - elapsed / 0.55) * 0.24;
      b.drawRect(0, 0, this.viewW, this.viewH, isDark ? 0.55 : 0.95, 0.08, isDark ? 0.88 : 0.16, fA);
    }

    // Dark dramatic cinema ribbon spanning screen width
    b.drawRect(0, bandY - 14, this.viewW, bandH + 28, 0.04, 0.03, 0.08, 0.82 * alpha);

    // Top & bottom scrolling arcade hazard caution stripes
    const stripeShift = Math.floor(this.animTime * 120) % 32;
    for (let sx = -32 + stripeShift; sx < this.viewW + 32; sx += 32) {
      const sr = isDark ? 0.88 : 1.0;
      const sg = isDark ? 0.28 : 0.72;
      const sb = isDark ? 0.96 : 0.16;
      b.drawRect(sx, bandY - 12, 16, 7, sr, sg, sb, (0.72 + 0.28 * pulse) * alpha);
      b.drawRect(sx + 16, bandY + bandH + 5, 16, 7, sr, sg, sb, (0.72 + 0.28 * pulse) * alpha);
    }

    // Sliding Boss Spotlight Card
    const cardX = 18 + Math.round(slideOffset);
    const cardW = this.viewW - 36;
    b.drawNineSlice(isDark ? 'ui_btn_purple' : 'ui_panel_dark', cardX, bandY, cardW, bandH, 6, 2, 1, 1, 1, 0.96 * alpha);

    // Left: Large Animated Boss Pixel Portrait inside glowing emblem
    const portX = cardX + 56;
    const portY = bandY + bandH * 0.5;
    b.drawSprite(
      isDark ? 'vfx_fire_ring' : 'vfx_shield_ring',
      portX,
      portY,
      86,
      86,
      0.5,
      0.5,
      this.animTime * 3.2,
      isDark ? 0.95 : 1.0,
      isDark ? 0.35 : 0.75,
      isDark ? 0.95 : 0.25,
      0.78 * alpha
    );
    const bossFrame = Math.floor(this.animTime * 6) % 2;
    const bossSp = this.resolveBossSprite(bi.bossId, bossFrame);
    const bossFr = b.getFrame(bossSp);
    if (bossFr) {
      const pMax = Math.max(1, bossFr.w, bossFr.h);
      const span = 76;
      b.drawSprite(bossSp, portX, portY, (bossFr.w / pMax) * span, (bossFr.h / pMax) * span, 0.5, 0.5, 0, 1, 1, 1, alpha);
    }

    // Right: WARNING badge + Boss Name + Abstract 草原土拨鼠 Entrance Trash-Talk + Purification Callout!
    const tx = cardX + 110;
    const maxIntroW = cardW - 122;
    const bCfg = ConfigRegistry.bundle.bosses[bi.bossId];
    const pCount = bCfg?.maxPhases ?? 2;
    const phaseTag = pCount >= 4 ? '四阶段·静音魔神' : pCount === 3 ? '三阶段·终焉魔王' : isDark ? '黑化真假土拨鼠' : '抽象变异首领';
    const tagText = `草原紧急警报 · ${phaseTag}`;
    this.drawIconLabel(isDark ? 'ui_skull' : 'ui_bolt', tagText, tx, bandY + 19, 13, isDark ? '#FDE047' : '#FDA4AF', 'left', 15, alpha, maxIntroW);
    b.drawLabel(bi.bossName, tx, bandY + 45, 19, '#FFFFFF', 'left', alpha, 3, maxIntroW);
    const showcase = BOSS_INTRO_SHOWCASE[bi.bossId];
    const quoteLine =
      showcase?.introQuote ??
      (isDark && bi.purifyHeroName ? `打服当场感化入籍【${bi.purifyHeroName}】！` : '全军集火 · 把它笑到原地散架！');
    b.drawLabel(quoteLine, tx, bandY + 73, 13, '#FDE047', 'left', alpha, 3, maxIntroW);
    if (isDark && bi.purifyHeroName) {
      b.drawLabel(`感化目标：击败收编【${bi.purifyHeroName}】`, tx, bandY + 97, 13, '#67E8F9', 'left', alpha, 3, maxIntroW);
    }

    // Subtle tap-to-skip pill after 1.0s so repeat players never feel stuck!
    if (elapsed >= 1.0 && rem > 0.35) {
      const skY = bandY + bandH + 18;
      this.registerButton('btn_skip_boss_intro', 318, skY, 114, 34, () => {
        this.bossIntro.timer = 0.22;
        this.world.bossIntroFreezeTimer = 0;
      });
      b.drawNineSlice('ui_panel_dark', 318, skY, 114, 34, 6, 1.5, 1, 1, 1, 0.82 * alpha);
      b.drawLabel('轻点跳过 ››', 375, skY + 17, 13, '#CBD5E1', 'center', alpha);
    }
  }

  private renderAdOverlay(): void {
    const b = this.batcher;
    b.drawRect(0, 0, this.viewW, this.viewH, 0.02, 0.03, 0.06, 0.9);
    const cy = Math.round(this.viewH * 0.5) - 96;
    b.drawNineSlice('ui_panel_dark', 35, cy, 380, 192, 6, 2);
    this.drawAnimatedNaiwa('angel', 139, cy + 72, 0.85, 0, 0, 0, 0, 0, 0);
    this.drawAnimatedNaiwa('basic', 225, cy + 72, 0.85, 1.2, 0, 0, 0, 0, 0);
    this.drawAnimatedNaiwa('devil', 311, cy + 72, 0.85, 2.4, 0, 0, 0, 0, 0);
    this.flushPropGlows();
    this.drawIconLabel('ui_play', '山头大喇叭广播·草原喊麦招兵买马中...', 225, cy + 132, 14, '#FDE047', 'center', 16, 1, 356);
    b.drawLabel(`${this.adOverlay.remainSec.toFixed(1)} 秒后自动发放奖励`, 225, cy + 162, 15, '#8FD18E');
  }
}
