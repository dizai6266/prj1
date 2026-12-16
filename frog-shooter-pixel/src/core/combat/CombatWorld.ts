import { ConfigRegistry, isBountyStageId } from '../../config/ConfigRegistry';
import {
  BarrelReward,
  BossId,
  GateKind,
  GateSpec,
  HazardKind,
  HeroId,
  MonsterId,
  MonsterTrait,
  StageConfig
} from '../../config/schema';
import {
  ArmoryCombatBonuses,
  computeArmoryBonuses
} from '../armory/ArmorySystem';
import {
  buildStartingSquad,
  calcOverloadDamageMult,
  computeLineupSynergies,
  getBaseDamage,
  getEliteSquadAtkBonus,
  getEliteSquadStartShields,
  getHeroDamageMult,
  getHeroTierDef,
  getMetaFireRateMult,
  getUltimateBossHpCapPct,
  getUltimateLevelDmgMult,
  getUltimateOverdriveBonusSec,
  HeroAscensionTier,
  LineupSynergyBonuses,
  resolveSummonGateHero,
  sanitizeLineup,
  SaveSnapshot,
  ULTIMATE_MEME_DEFS,
  ULTIMATE_MEME_ORDER,
  UltimateMemeId
} from '../economy/MetaProgression';
import { CombatEventBuffer } from '../events/CombatEvents';
import {
  formatStageMutatorsLabel,
  getBossSpeciesQuip,
  getCampaignChapterZone,
  getStageMutators,
  getStageRuleMeta,
  getStageRuleMode,
  StageMutatorId,
  StageRuleMode
} from '../lore/NaiwaChronicles';
import { Mulberry32 } from '../math/Mulberry32';
import { DualLaneBuckets } from '../spatial/DualLaneBuckets';
import {
  COMBO_EVO_DEFS,
  ComboEvoId,
  createEmptyPickedSkills,
  getAllComboPartnerSkillIds,
  hasComboEvo,
  resetPickedSkills,
  ROGUE_SKILL_DEFS,
  ROGUE_SKILL_ORDER,
  RogueSkillId
} from './RogueSkills';

/**
 * 标准核心战斗逻辑坐标系（跨 16:9 / 20:9 所有机型 100% 锁死，彻底杜绝跨屏幕长宽比难度漂移）
 * 已彻底解除左右马路牙子空气墙与纵向轨道锁死，开放全屏 2D 自由走位！
 */
export const PLAYFIELD_W = 450;
export const PLAYFIELD_H = 800;
export const ROAD_LEFT = 50;
export const ROAD_RIGHT = 400;
export const ROAD_WIDTH = 350;
export const ROAD_CENTER = 225;
export const GATE_EDGE_LEFT = 20;
export const GATE_EDGE_RIGHT = PLAYFIELD_W - 20;
export const SQUAD_Y = 668;
export const MIN_SQUAD_X = 28;
export const MAX_SQUAD_X = PLAYFIELD_W - 28;
export const MIN_SQUAD_Y = 195;
export const MAX_SQUAD_Y = 748;
export const FIXED_DT = 1 / 60;

export const MAX_SQUAD_FROGS = 10;

// ============================================================================
// 10-Stage Chapter Cycle & Fun Obstacle / Gimmick Stage Metadata (Single Source)
// ============================================================================

export type FunStageMode =
  | 'none'
  | 'obstacle_slalom'
  | 'gold_vault_rush'
  | 'laser_gauntlet'
  | 'meteor_dodge_frenzy';

export type CycleRole =
  | 'opener'
  | 'mid_check'
  | 'fun_obstacle'
  | 'fun_gimmick'
  | 'escalate'
  | 'chapter_wall';

export interface StageCycleMeta {
  chapter: number;
  pos: number;
  role: CycleRole;
  badge: string;
  badgeColorHex: string;
  funMode: FunStageMode;
  isVaultFinale: boolean;
  mobMult: number;
  bossMult: number;
  rewardMult: number;
  introBanner: string;
}

export interface RoadObstacleSlot {
  active: boolean;
  id: number;
  kind: 'barricade' | 'saw_blade' | 'coin_orb' | 'boost_pad' | 'explosive_barrel' | 'turret_pad' | 'enemy_tower';
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
  vx: number;
  vy: number;
  rot: number;
  passed: boolean;
  value: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  /** 0 = left corridor safe, 1 = right corridor safe, 2 = both wings safe */
  safeLane: 0 | 1 | 2;
  /** Siege Tower fields (used only when kind === 'enemy_tower') */
  fireTimer: number;
  towerKind: 'mg' | 'flame' | 'laser';
  anchorY: number;
}

export interface FunVaultChestState {
  active: boolean;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  timer: number;
  maxTimer: number;
  bonusCoins: number;
  hitFlash: number;
  cracked: boolean;
}

export function getStageCycleMeta(stageId: number): StageCycleMeta {
  if (stageId >= 9000 || stageId < 1) {
    return {
      chapter: 1,
      pos: 1,
      role: 'opener',
      badge: '试炼',
      badgeColorHex: '#67E8F9',
      funMode: 'none',
      isVaultFinale: false,
      mobMult: 1.0,
      bossMult: 1.0,
      rewardMult: 1.0,
      introBanner: ''
    };
  }
  const chapter = Math.floor((stageId - 1) / 10) + 1;
  const pos = ((stageId - 1) % 10) + 1;
  const oddCh = chapter % 2 === 1;

  if (pos <= 3) {
    return {
      chapter,
      pos,
      role: 'opener',
      badge: stageId === 1 ? '新手首战' : '开章爽推',
      badgeColorHex: '#4ADE80',
      funMode: 'none',
      isVaultFinale: false,
      mobMult: stageId === 1 ? 1.0 : pos === 1 ? 0.80 : pos === 2 ? 0.84 : 0.88,
      bossMult: stageId === 1 ? 1.0 : pos === 1 ? 0.80 : pos === 2 ? 0.85 : 0.90,
      rewardMult: 1.0,
      introBanner: ''
    };
  }
  if (pos <= 5) {
    return {
      chapter,
      pos,
      role: 'mid_check',
      badge: pos === 5 ? '半章小考' : '战术推进',
      badgeColorHex: '#FACC15',
      funMode: 'none',
      isVaultFinale: false,
      mobMult: pos === 4 ? 0.94 : 1.02,
      bossMult: pos === 4 ? 0.95 : 1.04,
      rewardMult: pos === 5 ? 1.1 : 1.0,
      introBanner: ''
    };
  }
  const mutLabel = formatStageMutatorsLabel(stageId);
  const zoneName = getCampaignChapterZone(chapter);

  if (pos === 6) {
    return {
      chapter,
      pos,
      role: 'fun_obstacle',
      badge: oddCh ? '趣味过障' : '障碍淘金',
      badgeColorHex: '#38BDF8',
      funMode: oddCh ? 'obstacle_slalom' : 'gold_vault_rush',
      isVaultFinale: true,
      mobMult: 0.76,
      bossMult: 0.78,
      rewardMult: oddCh ? 1.25 : 1.45,
      introBanner: mutLabel ? `${oddCh ? '趣味过障' : '障碍淘金'} · ${mutLabel}` : '绕路障炸爆桶，轰开终点黄金大宝箱!'
    };
  }
  if (pos === 7) {
    return {
      chapter,
      pos,
      role: 'fun_gimmick',
      badge: oddCh ? '激光机关' : '流星疾跑',
      badgeColorHex: '#67E8F9',
      funMode: oddCh ? 'laser_gauntlet' : 'meteor_dodge_frenzy',
      isVaultFinale: false,
      mobMult: 0.82,
      bossMult: 0.84,
      rewardMult: 1.2,
      introBanner: mutLabel ? `${oddCh ? '激光机关' : '流星疾跑'} · ${mutLabel}` : '躲预警踩立牌机关炮，极限走位破阵!'
    };
  }
  if (pos <= 9) {
    return {
      chapter,
      pos,
      role: 'escalate',
      badge: pos === 9 ? '战前蓄力' : '高压爬坡',
      badgeColorHex: '#FB923C',
      funMode: 'none',
      isVaultFinale: false,
      mobMult: pos === 8 ? 1.05 : 1.10,
      bossMult: pos === 8 ? 1.06 : 1.10,
      rewardMult: 1.1,
      introBanner: mutLabel ? `战场词条 · ${mutLabel}` : ''
    };
  }
  return {
    chapter,
    pos: 10,
    role: 'chapter_wall',
    badge: '第十关大坎',
    badgeColorHex: '#FB7185',
    funMode: 'none',
    isVaultFinale: false,
    mobMult: 1.04,
    bossMult: 1.30,
    rewardMult: 1.35,
    introBanner: mutLabel ? `第${chapter}章·${zoneName}大坎 · ${mutLabel}` : `第${chapter}章·${zoneName} · 十关终考!`
  };
}

// Clean, Zero-Overlap 10-Frog Tactical Formation (46-48px horizontal, 36px vertical spacing!)
const SQUAD_SLOTS: readonly { x: number; y: number }[] = [
  { x: 0, y: -40 },
  { x: -46, y: -6 },
  { x: 0, y: -6 },
  { x: 46, y: -6 },
  { x: -48, y: 30 },
  { x: 0, y: 30 },
  { x: 48, y: 30 },
  { x: -48, y: 66 },
  { x: 0, y: 66 },
  { x: 48, y: 66 }
];

const HERO_FORMATION_PRIORITY: Record<HeroId, number> = {
  cosmos_god: 10,
  abyss_dragon: 9,
  mecha: 8,
  thor: 8,
  reaper: 8,
  astro: 7,
  pharaoh: 7,
  dj: 7,
  neko_astro: 7,
  pirate: 6,
  agent: 6,
  wizard: 6,
  caishen: 6,
  kungfu: 6,
  dino: 6,
  chef: 5,
  wukong: 5,
  devil: 4,
  angel: 3,
  basic: 1
};

export interface FrogActor {
  type: HeroId;
  /** 局内三阶品质星级：1=普通 / 2=黄金精锐(+28%) / 3=炫彩传说(+55%) */
  tier: 1 | 2 | 3;
  offsetX: number;
  offsetY: number;
  fireTimer: number;
  recoil: number;
  skillTimer: number;
}

export function getFrogTierDmgMult(tier: 1 | 2 | 3): number {
  return tier === 3 ? 1.55 : tier === 2 ? 1.28 : 1.0;
}

/**
 * 成熟商业竞品（Last War / Arrow a Row）编队亚线性火力折算公式：
 * 总火力 = N^0.72（1人=1.00x, 2人=1.65x, 4人=2.71x, 8人=4.47x, 10人=5.25x），
 * 既让每次加人都实打实提升火力与弹幕覆盖，又彻底杜绝「叠满10人伤害暴走10倍秒杀后期Boss」的曲线崩坏！
 */
export function getSquadFormationDpsFactor(squadCount: number): number {
  const n = Math.max(1, squadCount);
  return Math.pow(n, 0.72) / n;
}

export type CombatFactionKey = 'kungfu' | 'arcane' | 'cyber';

export interface BossFactionAffinity {
  weak: CombatFactionKey;
  resist: CombatFactionKey;
  weakLabel: string;
  resistLabel: string;
}

const FACTION_SHORT_CN: Record<CombatFactionKey, string> = {
  kungfu: '功夫',
  arcane: '奥术',
  cyber: '赛博'
};

/**
 * 对标《向僵尸开炮》轻度系别弱点/抗性策略层（S21+ 渐进启用，绝不强行 90% 免疫锁死）：
 * 弱点系伤害 +30%、抗性系 -20%，鼓励玩家按 Boss 切换 4 人阵容与羁绊；
 * 原皮土拨鼠永不被克制，S300 星海创世鼠（全能）恒吃 +30% 弱点增伤。
 */
export function getBossFactionAffinity(bossId: BossId, stageId: number): BossFactionAffinity | null {
  if (stageId < 21 || stageId >= 9000 || bossId === 'dark_cosmos_god') return null;
  let weak: CombatFactionKey;
  let resist: CombatFactionKey;
  if (
    bossId === 'dark_mecha' ||
    bossId === 'dark_agent' ||
    bossId === 'dark_astro' ||
    bossId === 'mutant_armor' ||
    bossId === 'mutant_starship' ||
    bossId === 'mutant_golem' ||
    bossId === 'mutant_ice_titan' ||
    bossId === 'mutant_iron_dreadnought'
  ) {
    weak = 'kungfu';
    resist = 'cyber';
  } else if (
    bossId === 'dark_wizard' ||
    bossId === 'dark_pharaoh' ||
    bossId === 'dark_angel' ||
    bossId === 'dark_devil' ||
    bossId === 'mutant_mummy' ||
    bossId === 'mutant_shroom' ||
    bossId === 'mutant_jester_king' ||
    bossId === 'mutant_phantom_ninja' ||
    bossId === 'mutant_clockwork_owl'
  ) {
    weak = 'cyber';
    resist = 'arcane';
  } else {
    weak = 'arcane';
    resist = 'kungfu';
  }
  return {
    weak,
    resist,
    weakLabel: FACTION_SHORT_CN[weak],
    resistLabel: FACTION_SHORT_CN[resist]
  };
}

export function getHeroBossAffinityMult(
  heroId: HeroId | undefined,
  bossId: BossId,
  stageId: number
): number {
  if (!heroId) return 1.0;
  const aff = getBossFactionAffinity(bossId, stageId);
  if (!aff) return 1.0;
  const hCfg = ConfigRegistry.bundle.heroes[heroId];
  if (!hCfg) return 1.0;
  if (hCfg.faction === 'omni') return 1.3;
  if (hCfg.faction === aff.weak) return 1.3;
  if (hCfg.faction === aff.resist) return 0.8;
  return 1.0;
}

export interface BulletSlot {
  active: boolean;
  kind: HeroId;
  ascTier: HeroAscensionTier;
  isSpread: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  gateEnergy: number;
  pierce: number;
  bouncesLeft: number;
  isCrit: boolean;
  radius: number;
  hitCount: number;
  readonly hitIds: Int32Array;
  returning: boolean;
  homing: boolean;
  vortexPull: boolean;
}

export interface MonsterSlot {
  active: boolean;
  id: number;
  type: MonsterId;
  trait: MonsterTrait;
  isSplitChild: boolean;
  lateralVx: number;
  warped: boolean;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  radius: number;
  coins: number;
  hitFlash: number;
  burnTimer: number;
  chillTimer: number;
  laughTimer: number;
  kbCooldown: number;
  // v4.7 Villain Attack Variety: ranged casters, homing orbs, lock-on dash chargers!
  attackTimer: number;
  dashState: 0 | 1 | 2;
  dashTimer: number;
  dashVx: number;
  dashVy: number;
  aimX: number;
  aimY: number;
}

export interface GateInstance {
  lane: 0 | 1;
  x: number;
  baseX: number;
  w: number;
  oscillateAmp: number;
  isMystery: boolean;
  mysteryStepsLeft: number;
  lockHp: number;
  maxLockHp: number;
  kind: GateKind;
  value: number;
  shootable: boolean;
  isMaxed: boolean;
  energyProgress: number;
  energyPerStep: number;
  stepValue: number;
  maxValue: number;
  heroType: HeroId;
  collected: boolean;
  hitFlash: number;
}

export interface GatePairSlot {
  active: boolean;
  y: number;
  gates: [GateInstance, GateInstance];
}

export interface BarrelSlot {
  active: boolean;
  lane: 0 | 1;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  isTrial: boolean;
  reward: BarrelReward;
  hitFlash: number;
}

export interface ChiliZoneSlot {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  timer: number;
  maxTimer: number;
  dps: number;
  tickAcc: number;
}

export interface HazardSlot {
  active: boolean;
  kind: HazardKind;
  lane: 0 | 1;
  x: number;
  y: number;
  radius: number;
  timer: number;
  maxTimer: number;
  triggered: boolean;
}

export type EnemyProjKind = 'orb' | 'homing' | 'laser_bolt' | 'spore' | 'spiral' | 'heavy';

export interface BossState {
  active: boolean;
  id: number;
  bossId: BossId;
  name: string;
  x: number;
  y: number;
  targetY: number;
  vx: number;
  hp: number;
  maxHp: number;
  speed: number;
  radius: number;
  enraged: boolean;
  hitFlash: number;
  burnTimer: number;
  chillTimer: number;
  summonTimer: number;
  attackTimer: number;
  telegraphTimer: number;
  aimX: number;
  aimY: number;
  attackCycle: number;
  bountyPhase: 1 | 2 | 3 | 4;
  demonTier: number;
  phaseArmorTimer: number;
  phaseLocksTriggered: number;
  /** v5.1 Flexible 1/2/3/4-phase Boss state machine & Phase-3 Weakness Break Shield */
  maxPhases: 1 | 2 | 3 | 4;
  weakShieldHp: number;
  weakShieldMaxHp: number;
  weakShieldTimer: number;
  stunVulnerabilityTimer: number;
}

export interface BossProjSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  bouncesLeft: number;
  kind: EnemyProjKind;
  damage: number;
  homingTimer: number;
  turnRate: number;
  fromMonster: boolean;
}

export type EnemyHazardKind = 'laser_col' | 'laser_row' | 'meteor_ring';

export type UltFieldEntityKind =
  | 'sonic_wave'
  | 'reflected_orb'
  | 'giant_fist'
  | 'sniper_lock'
  | 'icicle_drop'
  | 'egg_meteor'
  | 'taunt_totem'
  | 'milk_rat'
  | 'balloon_chariot'
  | 'lunar_tide';

export interface UltFieldEntity {
  active: boolean;
  kind: UltFieldEntityKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  targetMonsterId: number;
  targetBoss: boolean;
  radius: number;
  maxRadius: number;
  delay: number;
  timer: number;
  maxTimer: number;
  tickCooldown: number;
  dmg: number;
  bossDmg: number;
  hitBoss: boolean;
  hitCount: number;
  hitIds: Int32Array;
  phase: number; // 0=telegraph/wait, 1=active/falling, 2=impact-flash
}

export interface EnemyHazardSlot {
  active: boolean;
  kind: EnemyHazardKind;
  x: number;
  y: number;
  width: number;
  radius: number;
  damage: number;
  telegraphTimer: number;
  maxTelegraph: number;
  activeTimer: number;
  maxActive: number;
  hitCooldown: number;
}

export interface WorldTuners {
  monsterHpMult: number;
  bossHpMult: number;
  playerDmgMult: number;
}

export class CombatWorld {
  public readonly rng = new Mulberry32(1);
  public readonly events = new CombatEventBuffer(384);
  private readonly buckets = new DualLaneBuckets();

  public stage!: StageConfig;
  public save!: SaveSnapshot;
  public tuners: WorldTuners = { monsterHpMult: 1, bossHpMult: 1, playerDmgMult: 1 };

  public time = 0;
  public isFinished = false;
  public isVictory = false;
  public bossSpawnTime = 0;
  public bossKillTime = 0;
  public bossEntryDps = 0;
  public startingGateEnergyDps = 45;

  public squadX = ROAD_CENTER;
  public squadY = SQUAD_Y;
  public targetX = ROAD_CENTER;
  public targetY = SQUAD_Y;
  public readonly frogs: FrogActor[] = [];
  public totalFrogCount = 0;
  public peakSquadCount = 0;
  public shieldCharges = 0;
  public invulnTimer = 0;

  public gearBonuses: ArmoryCombatBonuses = computeArmoryBonuses();
  public lineupSynergy: LineupSynergyBonuses = {
    atkMult: 1.0,
    rateMult: 1.0,
    critBonus: 0,
    bossDmgMult: 1.0,
    gateEnergyMult: 1.0,
    ultChargeMult: 1.0,
    coinMult: 1.0,
    bonusShields: 0,
    captainId: 'basic',
    captainDmgMult: 1.2,
    activeBonds: []
  };
  public isBountyMode = false;
  public bountyTotalDamage = 0;
  public bountyTimeLimit = 45;
  public runAtkMult = 1.0;
  public runRateMult = 1.0;
  public runBossSlayerMult = 1.0;
  public runHeroAuraMult = 1.0;
  public runFinalDmgMult = 1.0;
  public spreadLevel = 0;
  public bonusPierce = 0;
  public bonusBounces = 0;
  public rogueFrostStacks = 0;
  public rogueThunderStacks = 0;
  public critBonus = 0;
  public runCoins = 0;
  public runKills = 0;
  public trialHeroUsed: HeroId | null = null;

  // In-Battle Milestone Supply Draft (18% early build pick -> 52% guaranteed 2-in-1 Super-Weapon Evo right at midpoint!)
  public runXp = 0;
  public runLevel = 1;
  public nextLevelXp = 100;
  public readonly supplyMilestonePcts: readonly number[] = [0.18, 0.52];
  public supplyMilestonesClaimed = 0;
  public pendingDraftChoices: RogueSkillId[] = [];
  public pickedSkillCount = 0;
  public readonly pickedSkills: Record<RogueSkillId, number> = createEmptyPickedSkills();
  public liveDps = 0;
  public activeSuperEvos: ComboEvoId[] = [];
  public activeMutators: StageMutatorId[] = [];
  // v6.0.0 8-Mode Main Campaign Stage Rules (narrow_bridge / open_plaza / siege_towers / timed_survival / boss_rush!)
  public stageRuleMode: StageRuleMode = 'standard_push';
  public corridorMinX = MIN_SQUAD_X;
  public corridorMaxX = MAX_SQUAD_X;
  public survivalDuration = 26;
  public survivalTimeLeft = 0;
  public bossRushQueue: BossId[] = [];
  public bossRushTotal = 0;
  public bossRushIndex = 0;
  public bossRushIntermissionTimer = 0;
  public towersTotal = 0;
  public towersDestroyed = 0;
  private towersSpawned = 0;
  private ruleModeDirectorTimer = 2.0;
  private affixPulseTimer = 4.6;
  private readonly thunderHitIds = new Int32Array(8);
  public superEvoBannerTimer = 0;
  public superEvoBannerText = '';
  public boostPadTimer = 0;
  public standeeTurretTimer = 0;
  private standeeTurretFireAcc = 0;
  private mutatorSpawnTimer = 3.2;
  public perfectDodges = 0;
  public bossSpeechText = '';
  public bossSpeechTimer = 0;
  private obstacleDirectorTimer = 0;
  private obstacleWaveIdx = 0;
  private funIntroShown = false;
  private readonly superEvoTimers: Record<ComboEvoId, number> = {
    blizzard: 0.4,
    thunder_lance: 0.4,
    bullet_storm: 0.4,
    egg_cyclone: 0.4,
    tape_silence: 0.5,
    immortal_legion: 0.5,
    balloon_chariot: 0.45,
    lunar_tide: 0.55
  };

  // In-Battle Active Ultimate Skill State (0..100)
  public ultCharge = 15;
  public ultPowerMult = 1.0;
  public overdriveTimer = 0;
  public ultCastCount = 0;
  public activeUltimateId: UltimateMemeId = 'laugh';
  public memeUltCutinTimer = 0;
  public memeUltMaxTimer = 1.95;
  public memeUltWaveTimer = 0;
  public memeUltFreezeTimer = 0;
  public memeUltPendingImpactTimer = 0;
  public memeUltAftershockWaves = 0;
  public memeUltAftershockTimer = 0;
  public memeUltBossDmgBudget = 0;
  public bossIntroFreezeTimer = 0;
  public bossVictoryDelayTimer = 0;
  // v4.9 草原土拨鼠Core Mechanics: Chromatic 4-Mode Stance, Boss Duct-Tape Silence, Peach Can Drops!
  public activeMode: 'none' | 'calm' | 'rage' | 'angel' | 'devil' = 'none';
  public activeModeTimer = 0;
  public bossSilenceTimer = 0;
  public tapeSilenceCooldown = 0;
  public peachCanCount = 0;
  // v5.1 Flexible 1/2/3/4-Phase Boss Ecology, Dynamic Mid-Stage Random Encounters, Orbiting Milk-Eggs & Vamp Shield!
  public bossPhase: 1 | 2 | 3 | 4 = 1;
  public bossPhaseBannerTimer = 0;
  public bossPhaseBannerText = '';
  public laneMirror = false;
  public midEventTriggered = false;
  public midEventBannerTimer = 0;
  public midEventBannerText = '';
  public orbitBladeCount = 0;
  public orbitAngle = 0;
  private orbitTickTimer = 0;
  private vampKillCounter = 0;

  public readonly bullets: BulletSlot[] = [];
  public activeBulletCount = 0;
  public readonly monsters: MonsterSlot[] = [];
  public readonly gatePairs: GatePairSlot[] = [];
  public readonly barrels: BarrelSlot[] = [];
  public readonly chiliZones: ChiliZoneSlot[] = [];
  public readonly hazards: HazardSlot[] = [];
  public readonly bossProjectiles: BossProjSlot[] = [];
  public readonly enemyHazards: EnemyHazardSlot[] = [];
  public readonly ultEntities: UltFieldEntity[] = [];
  public readonly obstacles: RoadObstacleSlot[] = [];
  public readonly chainScratch: { x: number; y: number }[] = [];

  public readonly funVaultChest: FunVaultChestState = {
    active: false,
    x: ROAD_CENTER,
    y: -60,
    hp: 1000,
    maxHp: 1000,
    timer: 0,
    maxTimer: 8.5,
    bonusCoins: 0,
    hitFlash: 0,
    cracked: false
  };

  public readonly boss: BossState = {
    active: false,
    id: 0,
    bossId: 'mutant_slime',
    name: '',
    x: ROAD_CENTER,
    y: -85,
    targetY: 155,
    vx: 82,
    hp: 1000,
    maxHp: 1000,
    speed: 20,
    radius: 54,
    enraged: false,
    hitFlash: 0,
    burnTimer: 0,
    chillTimer: 0,
    summonTimer: 4,
    attackTimer: 2.5,
    telegraphTimer: 0,
    aimX: ROAD_CENTER,
    aimY: SQUAD_Y,
    attackCycle: 0,
    bountyPhase: 1,
    demonTier: 1,
    phaseArmorTimer: 0,
    phaseLocksTriggered: 0,
    maxPhases: 2,
    weakShieldHp: 0,
    weakShieldMaxHp: 0,
    weakShieldTimer: 0,
    stunVulnerabilityTimer: 0
  };

  private nextEventIdx = 0;
  private nextEntityId = 1;
  private chefKillCounter = 0;
  private pirateBossHitCounter = 0;
  private bossEntered = false;
  private bossMarchY = 155;
  private currentFireAscTier: HeroAscensionTier = 0;
  private emptyRoadTimer = 0;
  private antiBlankWaveCount = 0;

  // Zero-GC 1.5s rolling DPS meter (15 x 0.1s buckets)
  private readonly dpsBuckets = new Float32Array(15);
  private dpsBucketIdx = 0;
  private dpsBucketTimer = 0;

  constructor() {
    const maxBullets = ConfigRegistry.bundle.economy.maxActiveBullets;
    for (let i = 0; i < maxBullets; i++) {
      this.bullets.push({
        active: false,
        kind: 'basic',
        ascTier: 0,
        isSpread: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        dmg: 0,
        gateEnergy: 0,
        pierce: 1,
        bouncesLeft: 0,
        isCrit: false,
        radius: 5,
        hitCount: 0,
        hitIds: new Int32Array(24),
        returning: false,
        homing: false,
        vortexPull: false
      });
    }
    for (let i = 0; i < 128; i++) {
      this.monsters.push({
        active: false,
        id: 0,
        type: 'slime',
        trait: 'none',
        isSplitChild: false,
        lateralVx: 0,
        warped: false,
        x: 0,
        y: 0,
        hp: 1,
        maxHp: 1,
        speed: 80,
        radius: 15,
        coins: 2,
        hitFlash: 0,
        burnTimer: 0,
        chillTimer: 0,
        laughTimer: 0,
        kbCooldown: 0,
        attackTimer: 2.2,
        dashState: 0,
        dashTimer: 0,
        dashVx: 0,
        dashVy: 0,
        aimX: ROAD_CENTER,
        aimY: SQUAD_Y
      });
    }
    for (let i = 0; i < 10; i++) {
      const makeGate = (lane: 0 | 1): GateInstance => {
        const bx = lane === 0 ? GATE_EDGE_LEFT : ROAD_CENTER;
        const bw = lane === 0 ? ROAD_CENTER - GATE_EDGE_LEFT : GATE_EDGE_RIGHT - ROAD_CENTER;
        return {
          lane,
          x: bx,
          baseX: bx,
          w: bw,
          oscillateAmp: 0,
          isMystery: false,
          mysteryStepsLeft: 0,
          lockHp: 0,
          maxLockHp: 0,
          kind: 'add_frog',
          value: 1,
          shootable: false,
          isMaxed: false,
          energyProgress: 0,
          energyPerStep: 30,
          stepValue: 1,
          maxValue: 3,
          heroType: 'angel',
          collected: false,
          hitFlash: 0
        };
      };
      this.gatePairs.push({ active: false, y: 0, gates: [makeGate(0), makeGate(1)] });
    }
    for (let i = 0; i < 10; i++) {
      this.barrels.push({
        active: false,
        lane: 0,
        x: 0,
        y: 0,
        radius: 25,
        hp: 100,
        maxHp: 100,
        isTrial: false,
        reward: { type: 'spread', value: 1, label: '' },
        hitFlash: 0
      });
    }
    for (let i = 0; i < 12; i++) {
      this.chiliZones.push({
        active: false,
        x: 0,
        y: 0,
        radius: 48,
        timer: 0,
        maxTimer: 2.5,
        dps: 0,
        tickAcc: 0
      });
    }
    for (let i = 0; i < 12; i++) {
      this.hazards.push({
        active: false,
        kind: 'lava_geyser',
        lane: 0,
        x: ROAD_CENTER,
        y: 0,
        radius: 44,
        timer: 0,
        maxTimer: 1.1,
        triggered: false
      });
    }
    for (let i = 0; i < 32; i++) {
      this.obstacles.push({
        active: false,
        id: 0,
        kind: 'barricade',
        x: ROAD_CENTER,
        y: -40,
        w: 136,
        h: 28,
        radius: 22,
        vx: 0,
        vy: 112,
        rot: 0,
        passed: false,
        value: 0,
        hp: 0,
        maxHp: 0,
        hitFlash: 0,
        safeLane: 1,
        fireTimer: 0,
        towerKind: 'mg',
        anchorY: 220
      });
    }
    for (let i = 0; i < 180; i++) {
      this.bossProjectiles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 8,
        bouncesLeft: 0,
        kind: 'orb',
        damage: 1,
        homingTimer: 0,
        turnRate: 0,
        fromMonster: false
      });
    }
    for (let i = 0; i < 24; i++) {
      this.enemyHazards.push({
        active: false,
        kind: 'laser_col',
        x: ROAD_CENTER,
        y: 380,
        width: 44,
        radius: 54,
        damage: 2,
        telegraphTimer: 0,
        maxTelegraph: 0.85,
        activeTimer: 0,
        maxActive: 0.42,
        hitCooldown: 0
      });
    }
    for (let i = 0; i < 32; i++) {
      this.ultEntities.push({
        active: false,
        kind: 'sonic_wave',
        x: ROAD_CENTER,
        y: 400,
        vx: 0,
        vy: 0,
        targetX: ROAD_CENTER,
        targetY: 300,
        targetMonsterId: 0,
        targetBoss: false,
        radius: 28,
        maxRadius: 260,
        delay: 0,
        timer: 0,
        maxTimer: 1,
        tickCooldown: 0,
        dmg: 0,
        bossDmg: 0,
        hitBoss: false,
        hitCount: 0,
        hitIds: new Int32Array(32),
        phase: 0
      });
    }
  }

  public initStage(
    stageNum: number,
    save: SaveSnapshot,
    seed: number,
    hasAdAirdrop = false,
    tuners?: Partial<WorldTuners>
  ): void {
    this.resetRun(stageNum, save, seed, hasAdAirdrop, tuners);
  }

  public resetRun(
    stageNum: number,
    save: SaveSnapshot,
    seed: number,
    hasAdAirdrop = false,
    tuners?: Partial<WorldTuners>
  ): void {
    this.rng.setSeed(seed);
    this.events.clear();
    this.stage = ConfigRegistry.getStage(stageNum);
    this.save = save;
    this.tuners.monsterHpMult = tuners?.monsterHpMult ?? 1;
    this.tuners.bossHpMult = tuners?.bossHpMult ?? 1;
    this.tuners.playerDmgMult = tuners?.playerDmgMult ?? 1;

    this.time = 0;
    this.isFinished = false;
    this.isVictory = false;
    this.isBountyMode = isBountyStageId(stageNum);
    this.bountyTotalDamage = 0;
    this.bountyTimeLimit = this.isBountyMode ? this.stage.duration : 0;
    this.bossSpawnTime = 0;
    this.bossKillTime = 0;
    this.bossEntryDps = 0;
    this.nextEventIdx = 0;
    this.nextEntityId = 1;
    this.chefKillCounter = 0;
    this.pirateBossHitCounter = 0;
    this.bossEntered = false;
    this.bossMarchY = this.isBountyMode ? 148 : 155;
    this.emptyRoadTimer = 0;
    this.antiBlankWaveCount = 0;

    this.squadX = ROAD_CENTER;
    this.squadY = SQUAD_Y;
    this.targetX = ROAD_CENTER;
    this.targetY = SQUAD_Y;
    this.frogs.length = 0;
    this.totalFrogCount = 0;
    this.peakSquadCount = 0;
    this.gearBonuses = computeArmoryBonuses(save.armory);
    this.lineupSynergy = computeLineupSynergies(save);
    this.activeMutators = this.isBountyMode || this.stage.id >= 9000 ? [] : getStageMutators(this.stage.id);
    this.stageRuleMode = this.isBountyMode || this.stage.id >= 9000 ? 'standard_push' : getStageRuleMode(this.stage.id);
    this.corridorMinX = this.stageRuleMode === 'narrow_bridge' ? ROAD_LEFT + 56 : MIN_SQUAD_X;
    this.corridorMaxX = this.stageRuleMode === 'narrow_bridge' ? ROAD_RIGHT - 56 : MAX_SQUAD_X;
    this.survivalDuration = 26;
    this.survivalTimeLeft = this.stageRuleMode === 'timed_survival' ? this.survivalDuration : 0;
    this.towersDestroyed = 0;
    this.towersSpawned = 0;
    this.towersTotal = this.stageRuleMode === 'siege_towers' ? (this.stage.id >= 60 ? 3 : 2) : 0;
    this.ruleModeDirectorTimer =
      this.stageRuleMode === 'siege_towers'
        ? 2.2
        : this.stageRuleMode === 'timed_survival'
          ? 1.2
          : this.stageRuleMode === 'narrow_bridge'
            ? 4.4
            : 3.0;
    this.bossRushQueue = [];
    this.bossRushTotal = 0;
    this.bossRushIndex = 0;
    this.bossRushIntermissionTimer = 0;
    this.affixPulseTimer = 4.6;
    if (this.stageRuleMode === 'boss_rush') {
      // Strictly pool from Bosses already encountered up to current stage (zero late-game spoilers like S300 dark_cosmos_god on S54!)
      const seenPool: BossId[] = [];
      const maxLookup = Math.min(300, Math.max(10, this.stage.id));
      for (let s = 1; s <= maxLookup; s++) {
        const bid = ConfigRegistry.getStage(s).bossId;
        if (bid !== this.stage.bossId && !seenPool.includes(bid)) {
          seenPool.push(bid);
        }
      }
      if (seenPool.length === 0) seenPool.push('mutant_slime', 'mutant_shroom');
      const count = this.stage.id >= 101 ? 3 : 2;
      const picks: BossId[] = [];
      let probe = 0;
      while (picks.length < count - 1 && probe < seenPool.length * 3) {
        const idx = (this.stage.id * 7 + probe * 5 + 3) % seenPool.length;
        const cand = seenPool[idx];
        if (!picks.includes(cand)) picks.push(cand);
        probe++;
      }
      picks.push(this.stage.bossId);
      this.bossRushQueue = picks;
      this.bossRushTotal = picks.length;
    }
    const hasMut = (m: StageMutatorId) => this.activeMutators.includes(m);
    this.shieldCharges = Math.min(
      3,
      this.gearBonuses.startingShields +
        this.lineupSynergy.bonusShields +
        getEliteSquadStartShields(save) +
        (hasMut('shield_blessing') ? 1 : 0)
    );
    this.invulnTimer = 0;

    this.runAtkMult = 1.0;
    this.runRateMult = hasAdAirdrop ? 1.25 : 1.0;
    this.runBossSlayerMult = 1.0;
    this.runHeroAuraMult = 1.0;
    this.runFinalDmgMult = 1.0;
    this.spreadLevel = this.gearBonuses.bonusPellets;
    this.bonusPierce = (hasMut('pierce_breeze') ? 1 : 0) + (this.stageRuleMode === 'narrow_bridge' ? 1 : 0);
    this.bonusBounces = this.gearBonuses.bounceCount + (hasMut('ricochet_field') ? 1 : 0);
    this.rogueFrostStacks = 0;
    this.rogueThunderStacks = 0;
    this.critBonus = this.gearBonuses.critChanceBonus + this.lineupSynergy.critBonus + (hasMut('crit_prism') ? 0.15 : 0);
    this.runCoins = 0;
    this.runKills = 0;
    this.trialHeroUsed = null;

    this.runXp = 0;
    this.runLevel = 1;
    this.nextLevelXp = 100;
    this.supplyMilestonesClaimed = 0;
    this.pendingDraftChoices.length = 0;
    this.pickedSkillCount = 0;
    resetPickedSkills(this.pickedSkills);

    this.dpsBuckets.fill(0);
    this.dpsBucketIdx = 0;
    this.dpsBucketTimer = 0;
    this.liveDps = 0;

    this.ultCharge = hasAdAirdrop ? 50 : 15;
    this.ultPowerMult = 1.0;
    this.overdriveTimer = 0;
    this.ultCastCount = 0;
    this.activeUltimateId =
      save.selectedUltimate && ULTIMATE_MEME_ORDER.includes(save.selectedUltimate)
        ? save.selectedUltimate
        : 'laugh';
    this.memeUltCutinTimer = 0;
    this.memeUltMaxTimer = 1.95;
    this.memeUltWaveTimer = 0;
    this.memeUltFreezeTimer = 0;
    this.memeUltPendingImpactTimer = 0;
    this.memeUltAftershockWaves = 0;
    this.memeUltAftershockTimer = 0;
    this.memeUltBossDmgBudget = 0;
    this.bossIntroFreezeTimer = 0;
    this.bossVictoryDelayTimer = 0;
    this.activeMode = 'none';
    this.activeModeTimer = 0;
    this.bossSilenceTimer = 0;
    this.tapeSilenceCooldown = 0;
    this.peachCanCount = 0;
    this.bossPhase = 1;
    this.bossPhaseBannerTimer = 0;
    this.bossPhaseBannerText = '';
    this.laneMirror = !this.isBountyMode && this.stage.id >= 2 && this.rng.nextFloat() < 0.5;
    this.midEventTriggered = false;
    this.midEventBannerTimer = 0;
    this.midEventBannerText = '';
    this.orbitBladeCount = 0;
    this.orbitAngle = 0;
    this.orbitTickTimer = 0;
    this.vampKillCounter = 0;
    this.activeSuperEvos = [];
    this.superEvoBannerTimer = 0;
    this.superEvoBannerText = '';
    this.boostPadTimer = 0;
    this.standeeTurretTimer = 0;
    this.standeeTurretFireAcc = 0;
    this.mutatorSpawnTimer = 3.2;
    this.perfectDodges = 0;
    this.bossSpeechText = '';
    this.bossSpeechTimer = 0;
    this.obstacleDirectorTimer = 1.25;
    this.obstacleWaveIdx = 0;
    this.funIntroShown = false;
    this.superEvoTimers.blizzard = 0.4;
    this.superEvoTimers.thunder_lance = 0.4;
    this.superEvoTimers.bullet_storm = 0.4;
    this.superEvoTimers.egg_cyclone = 0.4;
    this.superEvoTimers.tape_silence = 0.5;
    this.superEvoTimers.immortal_legion = 0.5;
    this.superEvoTimers.balloon_chariot = 0.45;
    this.superEvoTimers.lunar_tide = 0.55;

    for (const b of this.bullets) b.active = false;
    this.activeBulletCount = 0;
    for (const m of this.monsters) m.active = false;
    for (const gp of this.gatePairs) gp.active = false;
    for (const br of this.barrels) br.active = false;
    for (const cz of this.chiliZones) cz.active = false;
    for (const hz of this.hazards) hz.active = false;
    for (const bp of this.bossProjectiles) bp.active = false;
    for (const eh of this.enemyHazards) eh.active = false;
    for (const ue of this.ultEntities) ue.active = false;
    for (const ob of this.obstacles) {
      if (ob.kind === 'barricade' || ob.kind === 'saw_blade') ob.active = false;
      else if (ob.kind === 'enemy_tower') ob.fireTimer = Math.max(ob.fireTimer, 2.6);
    }
    for (const ob of this.obstacles) ob.active = false;
    this.funVaultChest.active = false;
    this.funVaultChest.cracked = false;
    this.funVaultChest.timer = 0;
    this.funVaultChest.bonusCoins = 0;
    this.funVaultChest.hitFlash = 0;
    this.boss.active = false;
    this.boss.hp = this.isBountyMode
      ? 999_999_999
      : Math.max(100, Math.round(this.stage.bossHp * this.tuners.bossHpMult));
    this.boss.maxHp = this.boss.hp;
    this.boss.attackCycle = 0;
    this.boss.bountyPhase = 1;
    this.boss.phaseArmorTimer = 0;
    this.boss.phaseLocksTriggered = 0;
    this.boss.maxPhases = 2;
    this.boss.weakShieldHp = 0;
    this.boss.weakShieldMaxHp = 0;
    this.boss.weakShieldTimer = 0;
    this.boss.stunVulnerabilityTimer = 0;
    this.boss.demonTier = this.isBountyMode
      ? Math.max(1, Math.min(30, this.stage.id - 9100))
      : Math.max(1, Math.min(30, Math.ceil(Math.max(1, save.unlockedStage) / 10)));

    const starters = buildStartingSquad(save, hasAdAirdrop);
    for (const hid of starters) {
      this.addFrogs(hid, 1, true);
    }
    this.startingGateEnergyDps = this.estimateStartingGateEnergyPerSec();
  }

  public reviveRun(): void {
    if (!this.isFinished || this.isVictory) return;
    this.isFinished = false;
    this.invulnTimer = 2.6;
    for (const m of this.monsters) m.active = false;
    for (const bp of this.bossProjectiles) bp.active = false;
    for (const eh of this.enemyHazards) eh.active = false;
    for (const ue of this.ultEntities) ue.active = false;
    for (const ob of this.obstacles) {
      if (ob.kind === 'barricade' || ob.kind === 'saw_blade') ob.active = false;
      else if (ob.kind === 'enemy_tower') ob.fireTimer = Math.max(ob.fireTimer, 2.6);
    }
    for (const hz of this.hazards) {
      if (hz.kind === 'lava_geyser') hz.active = false;
    }
    if (this.boss.active && this.boss.y > 195) {
      this.boss.y = 155;
      this.bossMarchY = 155;
      this.boss.targetY = 155;
      this.boss.telegraphTimer = 0;
    }
    if (this.totalFrogCount < 4) {
      this.addFrogs('basic', 4 - this.totalFrogCount, true);
    }
    this.addFrogs('angel', 1, true);
    this.addFrogs('devil', 1, false);
    this.shieldCharges = 2;
  }

  public getMaxShields(): number {
    return (this.pickedSkills.vamp_shield || 0) > 0 ? 6 : 3;
  }

  public getPlayableMinX(pad = 0): number {
    const base = this.stageRuleMode === 'narrow_bridge' ? this.corridorMinX : ROAD_LEFT + 18;
    return Math.min(ROAD_CENTER - 20, base + pad);
  }

  public getPlayableMaxX(pad = 0): number {
    const base = this.stageRuleMode === 'narrow_bridge' ? this.corridorMaxX : ROAD_RIGHT - 18;
    return Math.max(ROAD_CENTER + 20, base - pad);
  }

  public setTargetX(x: number): void {
    this.targetX = x < this.corridorMinX ? this.corridorMinX : x > this.corridorMaxX ? this.corridorMaxX : x;
  }

  public setTargetY(y: number): void {
    this.targetY = y < MIN_SQUAD_Y ? MIN_SQUAD_Y : y > MAX_SQUAD_Y ? MAX_SQUAD_Y : y;
  }

  public setTargetPos(x: number, y: number): void {
    this.setTargetX(x);
    this.setTargetY(y);
  }

  public hasHeroInSquad(heroId: HeroId): boolean {
    for (let i = 0; i < this.frogs.length; i++) {
      if (this.frogs[i].type === heroId) return true;
    }
    return false;
  }

  public getStageCoinUnit(): number {
    return Math.max(1, this.stage.clearBonus / 85);
  }

  public hasMutator(id: StageMutatorId): boolean {
    return this.activeMutators.includes(id);
  }

  private addUltCharge(baseAmount: number, applyGearMult = true): void {
    if (this.ultCharge >= 100) return;
    const mechaMult = this.hasHeroInSquad('mecha') ? 1.25 : 1.0;
    const gearMult = applyGearMult ? this.gearBonuses.ultChargeMult : 1.0;
    const synergyMult = applyGearMult ? this.lineupSynergy.ultChargeMult : 1.0;
    const mutMult =
      (this.hasMutator('overcharge_air') ? 1.35 : 1.0) *
      (this.hasMutator('swarm_tide') ? 1.2 : 1.0) *
      (this.stage.affix === 'frenzy_tide' ? 1.25 : 1.0) *
      (hasComboEvo(this.pickedSkills, 'tape_silence') ? 1.45 : 1.0);
    this.ultCharge = Math.min(100, this.ultCharge + baseAmount * gearMult * synergyMult * mechaMult * mutMult);
  }

  private recordLiveDamage(amount: number): void {
    if (amount > 0) {
      this.dpsBuckets[this.dpsBucketIdx] += amount;
    }
  }

  private triggerBossPhaseMechanic(
    mechanic: 'none' | 'escort_phalanx' | 'cross_laser' | 'meteor_rain' | 'homing_swarm' | 'gravity_vortex' | 'weakness_shield',
    phaseNum: 2 | 3 | 4
  ): string {
    const bCfg = ConfigRegistry.bundle.bosses[this.boss.bossId];
    const heavyDmg = phaseNum >= 3 ? 3 : 2;
    const spd = Math.min(395, bCfg.projSpeed * (phaseNum === 4 ? 1.2 : phaseNum === 3 ? 1.12 : 1.0));
    switch (mechanic) {
      case 'escort_phalanx':
        this.spawnMonster('crab', 0, this.stage.summonHp * 1.35, -36, this.boss.y + 44);
        this.spawnMonster('crab', 1, this.stage.summonHp * 1.35, 36, this.boss.y + 44);
        return phaseNum === 4
          ? '四阶段破防 · 我才是真土拨鼠! 铁壁保镖贴脸!'
          : phaseNum === 3
            ? '三阶段摇人 · 双盾保镖封路收过路费!'
            : '二阶段急眼 · 摇俩铁壁保镖来撑腰!';
      case 'cross_laser':
        this.spawnEnemyHazard('laser_col', this.squadX, 400, 44, 0, heavyDmg, 0.85, 0.36);
        this.spawnEnemyHazard('laser_row', ROAD_CENTER, Math.max(360, Math.min(PLAYFIELD_H - 120, this.squadY)), 38, 0, heavyDmg, 0.92, 0.34);
        return phaseNum === 4
          ? '四阶段超频 · 五重战神红温激光十字糊脸!'
          : phaseNum === 3
            ? '三阶段红温 · 十字激光扫射不讲武德!'
            : '二阶段开大 · 激光井字格画地为牢!';
      case 'meteor_rain':
        this.spawnEnemyHazard('meteor_ring', this.squadX, this.squadY, 0, 54, heavyDmg, 0.92, 0.28);
        this.spawnEnemyHazard('meteor_ring', ROAD_LEFT + 72, 460, 0, 50, heavyDmg, 1.05, 0.28);
        this.spawnEnemyHazard('meteor_ring', ROAD_RIGHT - 72, 540, 0, 50, heavyDmg, 1.15, 0.28);
        if (phaseNum === 4) {
          this.spawnEnemyHazard('meteor_ring', ROAD_CENTER, 390, 0, 58, heavyDmg, 1.22, 0.28);
        }
        return phaseNum === 4
          ? '四阶段终焉 · 今夜星光闪闪 · 陨石天降糊脸!'
          : phaseNum === 3
            ? '三阶段掀桌 · 满屏陨石雨快找缝钻!'
            : '二阶段破防 · 暴躁老哥天降陨石!';
      case 'homing_swarm':
        this.fireBossHomingSalvo(this.boss, phaseNum === 4 ? 5 : phaseNum === 3 ? 4 : 3, spd * 0.72, 1);
        this.spawnMonster(bCfg.summonType, 0, this.stage.summonHp * 1.1, -24, this.boss.y + 42);
        this.spawnMonster(bCfg.summonType, 1, this.stage.summonHp * 1.1, 24, this.boss.y + 42);
        return phaseNum === 4
          ? '四阶段锁头 · 魔神追魂传单导弹全屏追着塞!'
          : phaseNum === 3
            ? '三阶段粘人 · 追踪蜂群死缠烂打!'
            : '二阶段急眼 · 追踪导弹追着屁股咬!';
      case 'gravity_vortex':
        this.fireBossSpiralCurtain(this.boss, phaseNum === 4 ? 16 : phaseNum === 3 ? 14 : 10, spd * 0.78, 1);
        this.spawnEnemyHazard('meteor_ring', ROAD_CENTER, 520, 0, 62, heavyDmg, 0.96, 0.3);
        if (phaseNum === 4) {
          this.spawnEnemyHazard('laser_col', this.squadX, 400, 44, 0, heavyDmg, 0.88, 0.36);
        }
        return phaseNum === 4
          ? '四阶段终焉 · 别笑了再笑黑洞要把屏幕吸干了!'
          : phaseNum === 3
            ? '三阶段坍缩 · 奇点大笑黑洞吸魂!'
            : '二阶段整活 · 抽象引力螺旋洗脑!';
      case 'weakness_shield':
        this.boss.weakShieldMaxHp = Math.max(200, Math.round(this.boss.maxHp * 0.12));
        this.boss.weakShieldHp = this.boss.weakShieldMaxHp;
        this.boss.weakShieldTimer = 6.5;
        this.spawnMonster(bCfg.summonType, 0, this.stage.summonHp * 1.1, -28, this.boss.y + 42);
        this.spawnMonster(bCfg.summonType, 1, this.stage.summonHp * 1.1, 28, this.boss.y + 42);
        return phaseNum === 4
          ? '四阶段嘴硬护盾 · 6秒内撕烂它的倔强防线!'
          : '三阶段嘴硬护盾 · 6秒击碎让它笑岔气!';
      default:
        this.spawnMonster(bCfg.summonType, 0, this.stage.summonHp * 1.15, -24, this.boss.y + 42);
        this.spawnMonster(bCfg.summonType, 1, this.stage.summonHp * 1.15, 24, this.boss.y + 42);
        return phaseNum === 4
          ? '四阶段终焉 · 五重战神·大笑魔神撕破剧本!'
          : phaseNum === 3
            ? '三阶段彻底红温 · 全屏弹幕不讲道理!'
            : '二阶段急眼了 · 狂暴形态直接开演!';
    }
  }

  private applyBossDamage(rawAmount: number, sourceHero?: HeroId): number {
    if (!this.boss.active || this.boss.hp <= 0 || rawAmount <= 0) return 0;
    // Vulnerable Stun Bonus (+50% dmg right after breaking Phase-3 Weakness Shield!)
    const stunMult = this.boss.stunVulnerabilityTimer > 0 ? 1.5 : 1.0;
    // Reaper Execute Bonus (+25% dmg when Boss HP < 35%) + Tier-3 Ascension Boss-Slayer (+12%) + S21+ Light Faction Affinity (+30%/-20%)!
    const execMult = sourceHero === 'reaper' && this.boss.hp < this.boss.maxHp * 0.35 ? 1.25 : 1.0;
    const ascBossMult = sourceHero ? getHeroTierDef(this.save.heroes[sourceHero]?.level || 1).bossDmgMult : 1.0;
    const affinityMult = getHeroBossAffinityMult(sourceHero, this.boss.bossId, this.stage.id);
    // Commercial Boss Phase-Lock Super-Armor: takes 10% chip damage during enrage roar, and NEVER bypasses phase locks!
    let effRaw = (this.boss.phaseArmorTimer > 0 ? rawAmount * 0.1 : rawAmount) * stunMult * execMult * ascBossMult * affinityMult;

    // v5.0 Phase-3 Weakness Shield Absorption: breaking the shield triggers 3.2s Stun Vulnerability (+50% dmg)!
    if (!this.isBountyMode && this.boss.weakShieldHp > 0 && this.boss.phaseArmorTimer <= 0) {
      const shieldBreakMult = sourceHero === 'abyss_dragon' ? 1.6 : 1.0;
      const shHit = Math.min(this.boss.weakShieldHp, effRaw * shieldBreakMult);
      this.boss.weakShieldHp = Math.max(0, this.boss.weakShieldHp - shHit);
      if (this.boss.weakShieldHp <= 0) {
        this.boss.weakShieldTimer = 0;
        this.boss.stunVulnerabilityTimer = 3.2;
        this.boss.telegraphTimer = 0;
        for (const bp of this.bossProjectiles) bp.active = false;
        this.bossPhaseBannerTimer = 2.0;
        this.bossPhaseBannerText = '银胶带破防! 魔王笑岔气3.2秒 · 全队伤害+50%!';
        this.events.push('EXPLOSION', this.boss.x, this.boss.y, 165, true, 'abyss_dragon');
        this.events.push('GATE_UPGRADED', this.boss.x, this.boss.y - 24, 50, true, 'abyss_dragon', '笑岔气破防 +50%!');
      } else {
        // While shield holds, 35% damage still chips Boss HP cleanly
        effRaw *= 0.35;
      }
    }

    let dealt = Math.max(0, Math.min(this.boss.hp, effRaw));

    // Mandatory Data-Driven 1/2/3/4-Phase Lock Gate (prevents over-geared squads from skipping Phase 2, 3, or 4!)
    if (!this.isBountyMode) {
      const bCfg = ConfigRegistry.bundle.bosses[this.boss.bossId];
      const maxPhases = this.boss.maxPhases;
      const hasFirstLock = maxPhases >= 2;
      const hasSecondLock = maxPhases >= 3;
      const hasThirdLock = maxPhases >= 4;
      const p2Pct = bCfg.phase2HpPct || 0.58;
      const p3Pct = bCfg.phase3HpPct || 0.28;
      const p4Pct = bCfg.phase4HpPct || 0.22;
      if (this.boss.phaseArmorTimer > 0) {
        const floorPct =
          this.boss.phaseLocksTriggered === 1
            ? Math.max(p3Pct + 0.05, 0.36)
            : this.boss.phaseLocksTriggered === 2 && hasThirdLock
              ? Math.max(p4Pct + 0.04, 0.24)
              : 0.1;
        const floorHp = Math.max(1, Math.round(this.boss.maxHp * floorPct));
        if (this.boss.hp - dealt < floorHp) {
          dealt = Math.max(0, this.boss.hp - floorHp);
        }
      } else if (hasFirstLock && this.boss.phaseLocksTriggered === 0) {
        const lockHp = Math.max(1, Math.round(this.boss.maxHp * p2Pct));
        if (this.boss.hp - dealt <= lockHp) {
          dealt = Math.max(0, this.boss.hp - lockHp);
          this.boss.phaseLocksTriggered = 1;
          this.boss.phaseArmorTimer = 1.15;
          this.boss.enraged = true;
          this.bossPhase = 2;
          this.boss.attackTimer = 0.22;
          for (const bp of this.bossProjectiles) bp.active = false;
          this.bossPhaseBannerTimer = 2.4;
          this.bossPhaseBannerText = this.triggerBossPhaseMechanic(bCfg.phase2Mechanic, 2);
          if (!this.isBountyMode) {
            this.bossSpeechText = getBossSpeciesQuip(this.boss.bossId, 'phase');
            this.bossSpeechTimer = 2.4;
          }
          this.events.push('BOSS_ENRAGED', this.boss.x, this.boss.y, lockHp);
          this.events.push('AOE_RING', this.boss.x, this.boss.y, 155, true, 'devil');
        }
      } else if (hasSecondLock && this.boss.phaseLocksTriggered === 1) {
        const lockHp2 = Math.max(1, Math.round(this.boss.maxHp * p3Pct));
        if (this.boss.hp - dealt <= lockHp2) {
          dealt = Math.max(0, this.boss.hp - lockHp2);
          this.boss.phaseLocksTriggered = 2;
          this.boss.phaseArmorTimer = 0.95;
          this.bossPhase = 3;
          this.boss.attackTimer = 0.18;
          for (const bp of this.bossProjectiles) bp.active = false;
          this.bossPhaseBannerTimer = 2.6;
          this.bossPhaseBannerText = this.triggerBossPhaseMechanic(bCfg.phase3Mechanic, 3);
          if (!this.isBountyMode) {
            this.bossSpeechText = getBossSpeciesQuip(this.boss.bossId, 'phase');
            this.bossSpeechTimer = 2.5;
          }
          this.events.push('BOSS_ENRAGED', this.boss.x, this.boss.y, lockHp2);
          this.events.push('AOE_RING', this.boss.x, this.boss.y, 180, true, 'mecha');
        }
      } else if (hasThirdLock && this.boss.phaseLocksTriggered === 2) {
        const lockHp3 = Math.max(1, Math.round(this.boss.maxHp * p4Pct));
        if (this.boss.hp - dealt <= lockHp3) {
          dealt = Math.max(0, this.boss.hp - lockHp3);
          this.boss.phaseLocksTriggered = 3;
          this.boss.phaseArmorTimer = 0.9;
          this.bossPhase = 4;
          this.boss.attackTimer = 0.16;
          for (const bp of this.bossProjectiles) bp.active = false;
          this.bossPhaseBannerTimer = 2.8;
          this.bossPhaseBannerText = this.triggerBossPhaseMechanic(bCfg.phase4Mechanic, 4);
          if (!this.isBountyMode) {
            this.bossSpeechText = getBossSpeciesQuip(this.boss.bossId, 'phase');
            this.bossSpeechTimer = 2.6;
          }
          this.events.push('BOSS_ENRAGED', this.boss.x, this.boss.y, lockHp3);
          this.events.push('AOE_RING', this.boss.x, this.boss.y, 205, true, 'cosmos_god');
        }
      }
    }

    this.recordLiveDamage(dealt);
    this.boss.hp -= dealt;
    if (this.isBountyMode) {
      this.bountyTotalDamage += dealt;
      this.boss.hp = Math.max(100_000_000, this.boss.hp);
    }
    return dealt;
  }

  public rollRogueDraftChoices(): void {
    if (this.pendingDraftChoices.length > 0) return;
    const shuffle = <T>(arr: T[]): T[] => {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng.nextFloat() * (i + 1));
        const tmp = a[i];
        a[i] = a[j];
        a[j] = tmp;
      }
      return a;
    };

    const chosen: RogueSkillId[] = [];
    // Draft #2+: Guarantee Slot 1 is a Super-Weapon Combo Partner across ALL 8 Evos (fixes balloon_chariot & lunar_tide lockout!)
    if (this.pickedSkillCount >= 1) {
      const owned = ROGUE_SKILL_ORDER.filter((id) => (this.pickedSkills[id] || 0) > 0);
      const partnerCandidates: RogueSkillId[] = [];
      for (const oid of shuffle(owned)) {
        const partners = getAllComboPartnerSkillIds(oid);
        for (const partner of partners) {
          if ((this.pickedSkills[partner] || 0) === 0 && !partnerCandidates.includes(partner)) {
            partnerCandidates.push(partner);
          }
        }
      }
      if (partnerCandidates.length > 0) {
        chosen.push(shuffle(partnerCandidates)[0]);
      }
    }

    // Fill remaining slots from DISTINCT buckets (offense / control / tactical) so options are never monotonous!
    const buckets: readonly ('offense' | 'control' | 'tactical')[] = shuffle(['offense', 'control', 'tactical']);
    for (const bk of buckets) {
      if (chosen.length >= 3) break;
      const inBucket = shuffle(
        ROGUE_SKILL_ORDER.filter((id) => ROGUE_SKILL_DEFS[id].bucket === bk && !chosen.includes(id))
      );
      if (inBucket.length > 0) chosen.push(inBucket[0]);
    }
    for (const id of shuffle(ROGUE_SKILL_ORDER.slice())) {
      if (chosen.length >= 3) break;
      if (!chosen.includes(id)) chosen.push(id);
    }

    this.pendingDraftChoices = [chosen[0], chosen[1], chosen[2]];
    this.events.push('LEVEL_UP_READY', this.squadX, this.squadY, this.runLevel);
  }

  public triggerBonusRogueDraft(): void {
    if (this.pendingDraftChoices.length === 0) {
      this.rollRogueDraftChoices();
    } else {
      this.runAtkMult += 0.25;
      this.addFrogs('basic', 2, false);
    }
  }

  public pickRogueSkill(skillId: RogueSkillId): void {
    this.pendingDraftChoices.length = 0;
    this.pickedSkillCount++;
    this.pickedSkills[skillId] = (this.pickedSkills[skillId] || 0) + 1;

    switch (skillId) {
      case 'multishot_fan':
        this.spreadLevel = Math.min(6, this.spreadLevel + 2);
        // Also empowers ALL special heroes (+22% volley dmg) so it's NEVER wasted on special-hero lineups!
        this.runHeroAuraMult = Number((this.runHeroAuraMult + 0.22).toFixed(3));
        break;
      case 'ricochet_plus':
        this.bonusBounces = Math.min(5, this.bonusBounces + 2);
        this.runAtkMult += 0.2;
        break;
      case 'frost_nova':
        this.rogueFrostStacks += 2;
        break;
      case 'hyper_gatling':
        this.runRateMult += 0.42;
        break;
      case 'giant_pierce':
        this.bonusPierce = Math.min(6, this.bonusPierce + 2);
        this.runAtkMult += 0.35;
        break;
      case 'chain_thunder':
        this.rogueThunderStacks += 2;
        break;
      case 'emergency_squad':
        this.addFrogs('basic', 3, false);
        this.addFrogs('angel', 1, false);
        this.shieldCharges = Math.min(this.getMaxShields(), this.shieldCharges + 2);
        break;
      case 'ult_overcharge':
        this.addUltCharge(85, false);
        this.ultPowerMult += 0.55;
        break;
      case 'laugh_virus':
        // Direct 草原土拨鼠 Laugh Contagion skill!
        this.runAtkMult += 0.14;
        break;
      case 'tape_seal':
        this.tapeSilenceCooldown = Math.min(this.tapeSilenceCooldown, 0.5);
        this.runBossSlayerMult = Number((this.runBossSlayerMult + 0.18).toFixed(3));
        break;
      case 'orbit_blades':
        this.orbitBladeCount = Math.min(5, Math.max(3, this.orbitBladeCount + 2));
        break;
      case 'vamp_shield':
        this.shieldCharges = Math.min(this.getMaxShields(), this.shieldCharges + 1);
        this.events.push('SHIELD_GAINED', this.squadX, this.squadY, this.shieldCharges, true, 'angel');
        break;
    }
    // Check 2-in-1 Super-Weapon Combo Evolution unlocks & trigger dramatic Awakening spectacle!
    for (const cDef of COMBO_EVO_DEFS) {
      if (hasComboEvo(this.pickedSkills, cDef.id) && !this.activeSuperEvos.includes(cDef.id)) {
        this.activeSuperEvos.push(cDef.id);
        this.superEvoBannerText = `超武觉醒！【${cDef.name}】形态质变！`;
        this.superEvoBannerTimer = 2.6;
        this.superEvoTimers[cDef.id] = 0.25; // fire its first spectacular attack almost immediately!
        if (cDef.id === 'egg_cyclone') {
          this.orbitBladeCount = 5;
        }
        if (cDef.id === 'bullet_storm') {
          this.runRateMult += 0.2;
        }
        this.events.push('ULT_IMPACT', this.squadX, this.squadY - 40, 2, true, 'wukong', cDef.name);
        this.events.push('GATE_UPGRADED', this.squadX, this.squadY - 52, 0, true, 'wukong', `超武觉醒:${cDef.name}`);
      }
    }
    this.events.push('ROGUE_SKILL_PICKED', this.squadX, this.squadY, this.runLevel, true, 'basic', skillId);
  }

  private softCapMult(raw: number): number {
    if (raw <= 1.45) return raw;
    return 1.45 + Math.pow(raw - 1.45, 0.52) * 0.45;
  }

  /**
   * Commercial Additive Meta Damage Pool:
   * Gear ATK + Faction Bond ATK + Captain Aura add cleanly instead of compounding exponentially!
   */
  private getMetaBaseDamage(): number {
    const additiveMetaBonus =
      (this.gearBonuses.atkMult - 1) +
      (this.lineupSynergy.atkMult - 1) +
      (this.lineupSynergy.captainDmgMult - 1) +
      getEliteSquadAtkBonus(this.save);
    return getBaseDamage(this.save) * Math.max(1, 1 + additiveMetaBonus);
  }

  /**
   * Commercial Additive In-Run Damage Pool:
   * In-run ATK gates + Frenzy gates + Hero Promote auras combine additively (zero 9-layer runaway!).
   */
  private getInRunDmgMult(isSpecialHero: boolean): number {
    const atkBonus = this.softCapMult(this.runAtkMult) - 1;
    const frenzyBonus = this.runFinalDmgMult - 1;
    const auraBonus = isSpecialHero ? this.runHeroAuraMult - 1 : 0;
    const shieldBonus =
      this.shieldCharges > 0 && (this.pickedSkills.vamp_shield || 0) > 0
        ? hasComboEvo(this.pickedSkills, 'immortal_legion')
          ? 0.35
          : 0.22
        : 0;
    const modeBonus = this.activeMode === 'rage' ? 0.25 : this.activeMode === 'angel' ? 0.14 : 0;
    return Math.max(0.55, 1 + atkBonus + frenzyBonus + auraBonus + shieldBonus + modeBonus);
  }

  public canTriggerUltimate(): boolean {
    return !this.isFinished && this.bossVictoryDelayTimer <= 0 && this.ultCharge >= 100;
  }

  private allocUltEntity(): UltFieldEntity | null {
    for (let i = 0; i < this.ultEntities.length; i++) {
      if (!this.ultEntities[i].active) {
        const ue = this.ultEntities[i];
        ue.active = true;
        ue.vx = 0;
        ue.vy = 0;
        ue.targetMonsterId = 0;
        ue.targetBoss = false;
        ue.hitBoss = false;
        ue.hitCount = 0;
        ue.tickCooldown = 0;
        ue.phase = 0;
        return ue;
      }
    }
    return null;
  }

  private dealUltBossDamage(raw: number, shieldMult = 1.8, heroHint?: HeroId): number {
    if (!this.boss.active || this.boss.hp <= 0 || raw <= 0) return 0;
    let allowed = raw;
    if (!this.isBountyMode) {
      allowed = Math.max(0, Math.min(raw, this.memeUltBossDmgBudget));
      this.memeUltBossDmgBudget = Math.max(0, this.memeUltBossDmgBudget - allowed);
    }
    if (allowed <= 0) return 0;
    // Extra Weakness Shield shredding so Ultimates feel awesome against Phase-3 shields!
    if (!this.isBountyMode && this.boss.weakShieldHp > 0 && this.boss.phaseArmorTimer <= 0 && shieldMult > 1) {
      const bonusSh = Math.min(this.boss.weakShieldHp, allowed * (shieldMult - 1));
      this.boss.weakShieldHp = Math.max(0, this.boss.weakShieldHp - bonusSh);
    }
    const dealt = this.applyBossDamage(allowed, heroHint);
    this.boss.hitFlash = 0.2;
    if (dealt > 0.5) {
      this.events.push('ENTITY_DAMAGED', this.boss.x, this.boss.y, Math.round(dealt), true, heroHint ?? 'mecha');
    }
    return dealt;
  }

  private dealUltMonsterDamage(m: MonsterSlot, dmg: number, heroHint: HeroId): void {
    if (!m.active || m.hp <= 0 || dmg <= 0) return;
    const finalDmg = dmg * (m.trait !== 'none' ? this.getEffectiveBossDmgMult() : 1.0);
    this.recordLiveDamage(Math.min(m.hp, finalDmg));
    m.hp -= finalDmg;
    m.hitFlash = 0.18;
    this.events.push('ENTITY_DAMAGED', m.x, m.y, Math.round(finalDmg), true, heroHint);
  }

  public triggerUltimate(): boolean {
    if (!this.canTriggerUltimate()) return false;
    const ultId = this.activeUltimateId;
    this.ultCharge = 0;
    this.ultCastCount++;
    // Dramatic 1.35s Non-Blocking Meme Close-Up Cut-In + 4.2s REAL physical battlefield entities!
    this.memeUltCutinTimer = 1.35;
    this.memeUltMaxTimer = 1.35;
    this.memeUltWaveTimer = 4.2;
    this.memeUltPendingImpactTimer = 0.16;
    this.memeUltAftershockWaves = 0;
    this.memeUltAftershockTimer = 0;

    const ultLvMult = getUltimateLevelDmgMult(this.save, ultId);
    const ultLvOverdriveBonus = getUltimateOverdriveBonusSec(this.save, ultId);
    const bossCapPct = getUltimateBossHpCapPct(this.save, ultId);
    const gearOverdriveBonus = Math.max(0, this.gearBonuses.ultOverdriveSec - 4.0) + ultLvOverdriveBonus;
    const dps = this.estimateSingleTargetDps();

    this.memeUltBossDmgBudget = this.isBountyMode
      ? Number.MAX_SAFE_INTEGER
      : Math.max(220, Math.round(this.boss.maxHp * bossCapPct));

    // Strong wave-clearing & Boss-chunking baseline power!
    const totalMobPower = Math.max(180, dps * 3.1 * ultLvMult * this.gearBonuses.ultDamageMult * this.ultPowerMult);
    const totalBossPower = Math.max(
      160,
      dps * 2.2 * ultLvMult * this.gearBonuses.ultDamageMult * this.ultPowerMult * this.getEffectiveBossDmgMult()
    );

    // Clear active enemy ground hazards immediately so Ult always rescues player cleanly!
    for (const eh of this.enemyHazards) eh.active = false;

    if (ultId === 'laugh') {
      // 1. 捧腹大笑: Reflect EVERY Boss projectile into golden homing counter-missiles + 3 expanding physical sonic rings!
      this.overdriveTimer = Math.max(this.overdriveTimer, 5.2 + gearOverdriveBonus);
      if (this.shieldCharges < this.getMaxShields()) {
        this.shieldCharges = Math.min(this.getMaxShields(), this.shieldCharges + 1);
        this.events.push('SHIELD_GAINED', this.squadX, this.squadY, this.shieldCharges, true, 'angel');
      }
      let reflected = 0;
      for (const bp of this.bossProjectiles) {
        if (!bp.active) continue;
        bp.active = false;
        if (reflected < 10) {
          const orb = this.allocUltEntity();
          if (orb) {
            orb.kind = 'reflected_orb';
            orb.x = bp.x;
            orb.y = bp.y;
            orb.vx = (this.rng.nextFloat() - 0.5) * 140;
            orb.vy = -340;
            orb.radius = 13;
            orb.maxRadius = 13;
            orb.delay = reflected * 0.03;
            orb.timer = 2.2;
            orb.maxTimer = 2.2;
            orb.dmg = totalMobPower * 0.24;
            orb.bossDmg = totalBossPower * 0.16;
            orb.targetBoss = this.boss.active;
            reflected++;
          }
        }
      }
      for (let w = 0; w < 3; w++) {
        const ring = this.allocUltEntity();
        if (!ring) break;
        ring.kind = 'sonic_wave';
        ring.x = this.squadX;
        ring.y = this.squadY - 24;
        ring.radius = 32;
        ring.maxRadius = 580 + w * 24;
        ring.delay = 0.06 + w * 0.42;
        ring.timer = 0.68;
        ring.maxTimer = 0.68;
        ring.dmg = totalMobPower * 0.44;
        ring.bossDmg = totalBossPower * 0.38;
      }
      const bonusCoins = Math.max(3, Math.round(this.getStageCoinUnit() * 14));
      this.runCoins += bonusCoins;
      this.events.push('COIN_PICKUP', this.squadX, this.squadY - 40, bonusCoins, true);
    } else if (ultId === 'boxing') {
      // 2. 地洞猛冲·土拨拳: 4 giant physical golden fists rocketing up alternating lanes, shattering locks (3x) & shields (2.4x)!
      for (const bp of this.bossProjectiles) bp.active = false;
      this.overdriveTimer = Math.max(this.overdriveTimer, 5.6 + gearOverdriveBonus);
      const fistLanes: readonly number[] = [152, 298, 192, 258];
      for (let k = 0; k < 4; k++) {
        const fist = this.allocUltEntity();
        if (!fist) break;
        fist.kind = 'giant_fist';
        fist.x = fistLanes[k];
        fist.y = SQUAD_Y + 12;
        fist.vx = 0;
        fist.vy = -680;
        fist.radius = 84;
        fist.maxRadius = 84;
        fist.delay = 0.06 + k * 0.24;
        fist.timer = 1.05;
        fist.maxTimer = 1.05;
        fist.dmg = totalMobPower * 0.52;
        fist.bossDmg = totalBossPower * 0.34;
      }
    } else if (ultId === 'glance') {
      // 3. 惊鸿一瞥: Time-freeze enemies 3.2s + attach 5 real sniper lock-on bolts onto Boss & top-HP elites!
      for (const bp of this.bossProjectiles) bp.active = false;
      const freezeDur = 3.2 + ultLvOverdriveBonus * 0.45;
      this.memeUltFreezeTimer = Math.max(this.memeUltFreezeTimer, freezeDur);
      this.overdriveTimer = Math.max(this.overdriveTimer, 4.4 + gearOverdriveBonus);
      for (const m of this.monsters) {
        if (m.active && m.hp > 0) m.chillTimer = Math.max(m.chillTimer, freezeDur);
      }
      if (this.boss.active && this.boss.hp > 0) {
        this.boss.chillTimer = Math.max(this.boss.chillTimer, freezeDur);
      }
      // Pick up to 5 highest-value targets (prioritizing Boss + elites!)
      const activeMobs = this.monsters
        .filter((m) => m.active && m.hp > 0)
        .sort((a, b) => b.hp - a.hp);
      for (let k = 0; k < 5; k++) {
        const lk = this.allocUltEntity();
        if (!lk) break;
        lk.kind = 'sniper_lock';
        const hitBossSlot = this.boss.active && (k === 0 || k === 2 || k === 4 || activeMobs.length === 0);
        if (hitBossSlot) {
          lk.targetBoss = true;
          lk.x = this.boss.x + (k - 2) * 14;
          lk.y = this.boss.y;
        } else {
          const mob = activeMobs[k % Math.max(1, activeMobs.length)];
          lk.targetMonsterId = mob ? mob.id : 0;
          lk.x = mob ? mob.x : ROAD_CENTER + (k - 2) * 58;
          lk.y = mob ? mob.y : 260 + (k % 2) * 90;
        }
        lk.radius = 66;
        lk.maxRadius = 66;
        lk.delay = 0.22 + k * 0.24;
        lk.timer = 0.24;
        lk.maxTimer = 0.24;
        lk.dmg = totalMobPower * 0.62;
        lk.bossDmg = totalBossPower * 0.42;
      }
    } else if (ultId === 'stare') {
      // 4. 抱胸审视: 5.0s 65% arctic slow + 8 real crystal icicles spiking down onto monsters & Boss!
      for (const bp of this.bossProjectiles) bp.active = false;
      const slowDur = 5.0 + ultLvOverdriveBonus * 0.5;
      this.memeUltFreezeTimer = Math.max(this.memeUltFreezeTimer, slowDur);
      this.overdriveTimer = Math.max(this.overdriveTimer, 4.8 + gearOverdriveBonus);
      for (const m of this.monsters) {
        if (m.active && m.hp > 0) {
          m.chillTimer = Math.max(m.chillTimer, slowDur);
          m.burnTimer = Math.max(m.burnTimer, 4.2);
        }
      }
      if (this.boss.active && this.boss.hp > 0) {
        this.boss.chillTimer = Math.max(this.boss.chillTimer, slowDur);
        this.boss.burnTimer = Math.max(this.boss.burnTimer, 4.2);
      }
      const mobs = this.monsters.filter((m) => m.active && m.hp > 0);
      for (let k = 0; k < 8; k++) {
        const ic = this.allocUltEntity();
        if (!ic) break;
        ic.kind = 'icicle_drop';
        if (this.boss.active && k % 2 === 0) {
          ic.targetBoss = true;
          ic.targetX = this.boss.x + ((k % 4) - 1.5) * 26;
          ic.targetY = this.boss.y + 8;
        } else if (mobs.length > 0) {
          const mob = mobs[k % mobs.length];
          ic.targetMonsterId = mob.id;
          ic.targetX = mob.x;
          ic.targetY = mob.y;
        } else {
          ic.targetX = ROAD_LEFT + 55 + ((k * 73) % (ROAD_WIDTH - 110));
          ic.targetY = 210 + (k % 3) * 110;
        }
        ic.x = ic.targetX;
        ic.y = ic.targetY - 260;
        ic.radius = 68;
        ic.maxRadius = 68;
        ic.delay = 0.1 + k * 0.22;
        ic.timer = 0.24;
        ic.maxTimer = 0.24;
        ic.dmg = totalMobPower * 0.32;
        ic.bossDmg = totalBossPower * 0.19;
      }
    } else if (ultId === 'naishi') {
      // 5. 黄金土堆·地洞炸弹: Physically drop 3 Golden Taunt Totems onto the road (3.0s real taunt pull + 3-2-1 fuse blasts + shield)!
      for (const bp of this.bossProjectiles) bp.active = false;
      this.overdriveTimer = Math.max(this.overdriveTimer, 5.0 + gearOverdriveBonus);
      if (this.shieldCharges < this.getMaxShields()) {
        this.shieldCharges = Math.min(this.getMaxShields(), this.shieldCharges + 1);
        this.events.push('SHIELD_GAINED', this.squadX, this.squadY, this.shieldCharges, true, 'chef');
      }
      const spots: readonly [number, number][] = [
        [128, 355],
        [225, 290],
        [322, 355]
      ];
      for (let k = 0; k < spots.length; k++) {
        const tm = this.allocUltEntity();
        if (!tm) break;
        tm.kind = 'taunt_totem';
        tm.x = spots[k][0];
        tm.y = spots[k][1];
        tm.targetX = spots[k][0];
        tm.targetY = spots[k][1];
        tm.radius = 128;
        tm.maxRadius = 155;
        tm.delay = k * 0.08;
        tm.timer = 1.45 + k * 0.35; // Snappy 1.45s taunt pull -> rapid 3-beat countdown explosions!
        tm.maxTimer = tm.timer;
        tm.dmg = totalMobPower * 0.56;
        tm.bossDmg = totalBossPower * 0.42;
      }
    } else if (ultId === 'naishu') {
      // 6. 土拨鼠旋风·聚怪: Summon 6 real AI-steered Milk Rats chasing, biting & pulling monsters toward center for 3.8s!
      for (const bp of this.bossProjectiles) bp.active = false;
      this.overdriveTimer = Math.max(this.overdriveTimer, 5.2 + gearOverdriveBonus);
      for (let k = 0; k < 6; k++) {
        const rat = this.allocUltEntity();
        if (!rat) break;
        const ang = (k / 6) * Math.PI * 2;
        rat.kind = 'milk_rat';
        rat.x = this.squadX + Math.cos(ang) * 34;
        rat.y = this.squadY - 24 + Math.sin(ang) * 18;
        rat.vx = Math.cos(ang) * 280;
        rat.vy = -260;
        rat.radius = 40;
        rat.maxRadius = 140;
        rat.delay = k * 0.05;
        rat.timer = 3.6;
        rat.maxTimer = 3.6;
        rat.tickCooldown = 0.08 + k * 0.04;
        rat.dmg = totalMobPower * 0.14;
        rat.bossDmg = totalBossPower * 0.09;
      }
    } else {
      // 7. 彩虹金萝卜陨石 (rare_beam): 5 giant orbital rainbow Milk-Egg Meteors dropping from sky onto Boss & clusters!
      for (const bp of this.bossProjectiles) bp.active = false;
      this.overdriveTimer = Math.max(this.overdriveTimer, 6.2 + gearOverdriveBonus);
      const mobs = this.monsters.filter((m) => m.active && m.hp > 0).sort((a, b) => b.hp - a.hp);
      for (let k = 0; k < 5; k++) {
        const met = this.allocUltEntity();
        if (!met) break;
        met.kind = 'egg_meteor';
        if (this.boss.active && (k === 0 || k === 2 || k === 4 || mobs.length === 0)) {
          met.targetBoss = true;
          met.targetX = this.boss.x + (k - 2) * 18;
          met.targetY = this.boss.y;
        } else if (mobs.length > 0) {
          const mob = mobs[k % mobs.length];
          met.targetMonsterId = mob.id;
          met.targetX = mob.x;
          met.targetY = mob.y;
        } else {
          met.targetX = ROAD_LEFT + 68 + ((k * 89) % (ROAD_WIDTH - 136));
          met.targetY = 230 + (k % 3) * 95;
        }
        met.x = met.targetX + 120;
        met.y = met.targetY - 340;
        met.radius = 112;
        met.maxRadius = 148;
        met.delay = 0.08 + k * 0.34;
        met.timer = 0.42; // 0.42s crisp lock-on + sky fall -> heavy impact!
        met.maxTimer = 0.42;
        met.dmg = totalMobPower * 0.55;
        met.bossDmg = totalBossPower * 0.34;
      }
    }

    if (this.boss.active && this.boss.hp > 0) {
      this.bossSpeechText = getBossSpeciesQuip(this.boss.bossId, 'ult');
      this.bossSpeechTimer = 2.3;
    }

    this.events.push(
      'ULTIMATE_CAST',
      this.squadX,
      this.squadY - 30,
      Math.round(totalMobPower),
      true,
      'basic',
      ULTIMATE_MEME_DEFS[ultId].shout
    );
    return true;
  }

  private updateUltFieldEntities(dt: number): void {
    for (let i = 0; i < this.ultEntities.length; i++) {
      const ue = this.ultEntities[i];
      if (!ue.active) continue;
      if (ue.delay > 0) {
        ue.delay -= dt;
        continue;
      }

      if (ue.kind === 'sonic_wave') {
        if (ue.phase === 0) {
          ue.phase = 1;
          this.events.push('ULT_IMPACT', ue.x, ue.y, 2, false, 'angel');
        }
        ue.timer -= dt;
        const p = 1 - Math.max(0, ue.timer) / Math.max(0.01, ue.maxTimer);
        ue.radius = 32 + (ue.maxRadius - 32) * p;
        // Physical ring-edge collision sweep!
        for (const m of this.monsters) {
          if (!m.active || m.hp <= 0) continue;
          const dist = Math.hypot(m.x - ue.x, m.y - ue.y);
          if (dist <= ue.radius + m.radius) {
            let seen = false;
            for (let h = 0; h < ue.hitCount; h++) {
              if (ue.hitIds[h] === m.id) {
                seen = true;
                break;
              }
            }
            if (!seen) {
              if (ue.hitCount < ue.hitIds.length) ue.hitIds[ue.hitCount++] = m.id;
              this.dealUltMonsterDamage(m, ue.dmg, 'angel');
              m.y = Math.max(88, m.y - 18);
            }
          }
        }
        if (!ue.hitBoss && this.boss.active && this.boss.hp > 0) {
          const bDist = Math.hypot(this.boss.x - ue.x, this.boss.y - ue.y);
          if (bDist <= ue.radius + this.boss.radius) {
            ue.hitBoss = true;
            this.dealUltBossDamage(ue.bossDmg, 1.6, 'angel');
            this.events.push('ULT_IMPACT', this.boss.x, this.boss.y, 2, true, 'angel');
          }
        }
        if (ue.timer <= 0) ue.active = false;
      } else if (ue.kind === 'reflected_orb') {
        ue.timer -= dt;
        let tx = this.boss.active && this.boss.hp > 0 ? this.boss.x : ROAD_CENTER;
        let ty = this.boss.active && this.boss.hp > 0 ? this.boss.y : 160;
        let targetMob: MonsterSlot | null = null;
        if (!this.boss.active || this.boss.hp <= 0) {
          let bestD2 = Infinity;
          for (const m of this.monsters) {
            if (!m.active || m.hp <= 0) continue;
            const d2 = (m.x - ue.x) * (m.x - ue.x) + (m.y - ue.y) * (m.y - ue.y);
            if (d2 < bestD2) {
              bestD2 = d2;
              targetMob = m;
            }
          }
          if (targetMob) {
            tx = targetMob.x;
            ty = targetMob.y;
          }
        }
        const dx = tx - ue.x;
        const dy = ty - ue.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const spd = 560;
        ue.vx += ((dx / dist) * spd - ue.vx) * Math.min(1, dt * 11);
        ue.vy += ((dy / dist) * spd - ue.vy) * Math.min(1, dt * 11);
        ue.x += ue.vx * dt;
        ue.y += ue.vy * dt;
        if (this.boss.active && this.boss.hp > 0 && Math.hypot(this.boss.x - ue.x, this.boss.y - ue.y) <= this.boss.radius + 18) {
          this.dealUltBossDamage(ue.bossDmg, 1.8, 'angel');
          this.events.push('ULT_IMPACT', ue.x, ue.y, 2, false, 'angel');
          ue.active = false;
        } else if (targetMob && targetMob.active && Math.hypot(targetMob.x - ue.x, targetMob.y - ue.y) <= targetMob.radius + 18) {
          this.dealUltMonsterDamage(targetMob, ue.dmg, 'angel');
          this.events.push('ULT_IMPACT', ue.x, ue.y, 1, false, 'angel');
          ue.active = false;
        } else if (ue.timer <= 0 || ue.y < -40) {
          ue.active = false;
        }
      } else if (ue.kind === 'giant_fist') {
        ue.timer -= dt;
        ue.y += ue.vy * dt;
        // Smash locked gates along the lane (3.0x lock shred!)
        for (const gp of this.gatePairs) {
          if (!gp.active || Math.abs(gp.y - ue.y) > 42) continue;
          for (const g of gp.gates) {
            if (!g.collected && g.lockHp > 0 && ue.x >= g.x - 16 && ue.x <= g.x + g.w + 16) {
              const lockDmg = ue.dmg * 3.0;
              this.recordLiveDamage(Math.min(g.lockHp, lockDmg));
              g.lockHp -= lockDmg;
              g.hitFlash = 1;
              if (g.lockHp <= 0) {
                g.lockHp = 0;
                this.events.push('GATE_UPGRADED', g.x + g.w * 0.5, gp.y, g.value, true, g.heroType, '重拳破锁!');
                this.events.push('ULT_IMPACT', g.x + g.w * 0.5, gp.y, 3, true, 'wukong');
              }
            }
          }
        }
        // Smash monsters physically in fist path!
        for (const m of this.monsters) {
          if (!m.active || m.hp <= 0) continue;
          if (Math.hypot(m.x - ue.x, m.y - ue.y) <= ue.radius + m.radius) {
            let seen = false;
            for (let h = 0; h < ue.hitCount; h++) {
              if (ue.hitIds[h] === m.id) {
                seen = true;
                break;
              }
            }
            if (!seen) {
              if (ue.hitCount < ue.hitIds.length) ue.hitIds[ue.hitCount++] = m.id;
              const shieldBonus = m.trait === 'front_shield' ? 2.4 : 1.15;
              this.dealUltMonsterDamage(m, ue.dmg * shieldBonus, 'wukong');
              m.y = Math.max(92, m.y - 88);
              this.events.push('ULT_IMPACT', m.x, m.y, 2, false, 'wukong');
            }
          }
        }
        if (!ue.hitBoss && this.boss.active && this.boss.hp > 0 && Math.hypot(this.boss.x - ue.x, this.boss.y - ue.y) <= ue.radius + this.boss.radius + 14) {
          ue.hitBoss = true;
          this.dealUltBossDamage(ue.bossDmg, 2.2, 'wukong');
          this.events.push('ULT_IMPACT', this.boss.x, this.boss.y, 3, true, 'wukong');
        }
        if (ue.timer <= 0 || ue.y < 30) ue.active = false;
      } else if (ue.kind === 'sniper_lock') {
        // Track live target while locking on, then snap-strike on timer <= 0!
        if (ue.phase === 0) {
          if (ue.targetBoss && this.boss.active && this.boss.hp > 0) {
            ue.x = this.boss.x;
            ue.y = this.boss.y;
          } else if (ue.targetMonsterId > 0) {
            const mob = this.monsters.find((m) => m.active && m.id === ue.targetMonsterId);
            if (mob) {
              ue.x = mob.x;
              ue.y = mob.y;
            }
          }
          ue.timer -= dt;
          if (ue.timer <= 0) {
            ue.phase = 2; // Brief 0.16s laser flash after impact
            ue.timer = 0.16;
            if (ue.targetBoss && this.boss.active && this.boss.hp > 0) {
              this.dealUltBossDamage(ue.bossDmg, 1.9, 'wizard');
              this.events.push('ULT_IMPACT', this.boss.x, this.boss.y, 3, true, 'wizard');
            } else {
              let hitAny = false;
              for (const m of this.monsters) {
                if (!m.active || m.hp <= 0) continue;
                if (Math.hypot(m.x - ue.x, m.y - ue.y) <= ue.radius + m.radius) {
                  const execBonus = m.trait === 'none' ? 2.6 : 1.45;
                  this.dealUltMonsterDamage(m, ue.dmg * execBonus, 'wizard');
                  hitAny = true;
                }
              }
              if (!hitAny && this.boss.active && this.boss.hp > 0) {
                this.dealUltBossDamage(ue.bossDmg * 0.75, 1.6, 'wizard');
              }
              this.events.push('ULT_IMPACT', ue.x, ue.y, 2, false, 'wizard');
            }
          }
        } else {
          ue.timer -= dt;
          if (ue.timer <= 0) ue.active = false;
        }
      } else if (ue.kind === 'icicle_drop') {
        if (ue.phase === 0) {
          if (ue.targetBoss && this.boss.active && this.boss.hp > 0) {
            ue.targetX = this.boss.x;
            ue.targetY = this.boss.y;
          } else if (ue.targetMonsterId > 0) {
            const mob = this.monsters.find((m) => m.active && m.id === ue.targetMonsterId);
            if (mob) {
              ue.targetX = mob.x;
              ue.targetY = mob.y;
            }
          }
          ue.timer -= dt;
          const p = 1 - Math.max(0, ue.timer) / Math.max(0.01, ue.maxTimer);
          ue.x = ue.targetX;
          ue.y = ue.targetY - (1 - p) * 240;
          if (ue.timer <= 0) {
            ue.phase = 2;
            ue.timer = 0.14;
            for (const m of this.monsters) {
              if (!m.active || m.hp <= 0) continue;
              if (Math.hypot(m.x - ue.targetX, m.y - ue.targetY) <= ue.radius + m.radius) {
                this.dealUltMonsterDamage(m, ue.dmg, 'astro');
                m.chillTimer = Math.max(m.chillTimer, 5.0);
              }
            }
            if (this.boss.active && this.boss.hp > 0 && Math.hypot(this.boss.x - ue.targetX, this.boss.y - ue.targetY) <= ue.radius + this.boss.radius + 10) {
              this.dealUltBossDamage(ue.bossDmg, 1.5, 'astro');
              this.boss.chillTimer = Math.max(this.boss.chillTimer, 5.0);
            }
            this.events.push('ULT_IMPACT', ue.targetX, ue.targetY, 1, false, 'astro');
          }
        } else {
          ue.timer -= dt;
          if (ue.timer <= 0) ue.active = false;
        }
      } else if (ue.kind === 'egg_meteor') {
        if (ue.phase === 0) {
          if (ue.targetBoss && this.boss.active && this.boss.hp > 0) {
            ue.targetX = this.boss.x;
            ue.targetY = this.boss.y;
          } else if (ue.targetMonsterId > 0) {
            const mob = this.monsters.find((m) => m.active && m.id === ue.targetMonsterId);
            if (mob) {
              ue.targetX = mob.x;
              ue.targetY = mob.y;
            }
          }
          ue.timer -= dt;
          const p = 1 - Math.max(0, ue.timer) / Math.max(0.01, ue.maxTimer);
          const fallP = Math.max(0, (p - 0.25) / 0.75);
          ue.x = ue.targetX + (1 - fallP) * 115;
          ue.y = ue.targetY - (1 - fallP) * 340;
          if (ue.timer <= 0) {
            ue.phase = 2;
            ue.timer = 0.22;
            for (const m of this.monsters) {
              if (!m.active || m.hp <= 0) continue;
              if (Math.hypot(m.x - ue.targetX, m.y - ue.targetY) <= ue.radius + m.radius) {
                this.dealUltMonsterDamage(m, ue.dmg * (m.trait !== 'none' ? 1.5 : 1.0), 'mecha');
              }
            }
            if (this.boss.active && this.boss.hp > 0 && Math.hypot(this.boss.x - ue.targetX, this.boss.y - ue.targetY) <= ue.radius + this.boss.radius + 18) {
              this.dealUltBossDamage(ue.bossDmg, 2.1, 'mecha');
            }
            this.events.push('ULT_IMPACT', ue.targetX, ue.targetY, 3, true, 'mecha');
          }
        } else {
          ue.timer -= dt;
          if (ue.timer <= 0) ue.active = false;
        }
      } else if (ue.kind === 'taunt_totem') {
        if (ue.phase === 0) {
          ue.phase = 1;
          this.events.push('ULT_IMPACT', ue.x, ue.y, 1, false, 'chef');
        }
        ue.timer -= dt;
        // Real physical taunt pull every frame toward the Golden Totem!
        for (const m of this.monsters) {
          if (!m.active || m.hp <= 0) continue;
          const dx = ue.x - m.x;
          const dy = ue.y - m.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 14 && dist < 210) {
            const pull = 125 * dt;
            m.x += (dx / dist) * pull;
            m.y = Math.max(90, m.y + (dy / dist) * pull * 0.72);
          }
        }
        if (ue.timer <= 0) {
          // Staggered heavy detonation!
          for (const m of this.monsters) {
            if (!m.active || m.hp <= 0) continue;
            if (Math.hypot(m.x - ue.x, m.y - ue.y) <= ue.maxRadius + m.radius) {
              this.dealUltMonsterDamage(m, ue.dmg, 'chef');
            }
          }
          if (this.boss.active && this.boss.hp > 0) {
            this.dealUltBossDamage(ue.bossDmg, 1.8, 'chef');
          }
          this.events.push('ULT_IMPACT', ue.x, ue.y, 3, true, 'chef');
          ue.active = false;
        }
      } else if (ue.kind === 'milk_rat') {
        ue.timer -= dt;
        ue.tickCooldown -= dt;
        // Actively steer toward nearest active monster (or Boss)!
        let tx = ROAD_CENTER;
        let ty = 300;
        let targetMob: MonsterSlot | null = null;
        let bestD2 = Infinity;
        for (const m of this.monsters) {
          if (!m.active || m.hp <= 0) continue;
          const d2 = (m.x - ue.x) * (m.x - ue.x) + (m.y - ue.y) * (m.y - ue.y);
          if (d2 < bestD2) {
            bestD2 = d2;
            targetMob = m;
          }
        }
        if (targetMob) {
          tx = targetMob.x;
          ty = targetMob.y;
        } else if (this.boss.active && this.boss.hp > 0) {
          tx = this.boss.x;
          ty = this.boss.y;
        }
        const dx = tx - ue.x;
        const dy = ty - ue.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const spd = 340;
        ue.vx += ((dx / dist) * spd - ue.vx) * Math.min(1, dt * 8);
        ue.vy += ((dy / dist) * spd - ue.vy) * Math.min(1, dt * 8);
        ue.x = Math.max(ROAD_LEFT + 18, Math.min(ROAD_RIGHT - 18, ue.x + ue.vx * dt));
        ue.y = Math.max(92, Math.min(SQUAD_Y - 12, ue.y + ue.vy * dt));

        if (ue.tickCooldown <= 0) {
          ue.tickCooldown = 0.28;
          let bit = false;
          for (const m of this.monsters) {
            if (!m.active || m.hp <= 0) continue;
            if (Math.hypot(m.x - ue.x, m.y - ue.y) <= ue.radius + m.radius) {
              this.dealUltMonsterDamage(m, ue.dmg, 'astro');
              // Pull bitten monster gently toward road center!
              m.x += (ROAD_CENTER - m.x) * 0.24;
              m.y += (310 - m.y) * 0.16;
              m.laughTimer = Math.max(m.laughTimer, 1.2);
              bit = true;
            }
          }
          if (this.boss.active && this.boss.hp > 0 && Math.hypot(this.boss.x - ue.x, this.boss.y - ue.y) <= ue.radius + this.boss.radius) {
            this.dealUltBossDamage(ue.bossDmg, 1.6, 'astro');
            bit = true;
          }
          if (bit) {
            this.events.push('ULT_IMPACT', ue.x, ue.y, 1, false, 'astro');
          }
        }
        if (ue.timer <= 0) {
          // Final converge pop!
          for (const m of this.monsters) {
            if (!m.active || m.hp <= 0) continue;
            if (Math.hypot(m.x - ue.x, m.y - ue.y) <= 115 + m.radius) {
              this.dealUltMonsterDamage(m, ue.dmg * 1.4, 'astro');
            }
          }
          this.events.push('ULT_IMPACT', ue.x, ue.y, 2, false, 'astro');
          ue.active = false;
        }
      } else if (ue.kind === 'balloon_chariot') {
        // Super-Weapon Evo ⑦: Textbook P30/P37「流动气球车冲锋阵」— bulldozes an entire lane & clears enemy bullets!
        ue.y += ue.vy * dt;
        ue.tickCooldown -= dt;
        // Clear any enemy bullets along the chariot's charging corridor
        for (let bi = 0; bi < this.bossProjectiles.length; bi++) {
          const bp = this.bossProjectiles[bi];
          if (!bp.active) continue;
          const dx = bp.x - ue.x;
          const dy = bp.y - ue.y;
          if (dx * dx + dy * dy <= (ue.radius + 14) * (ue.radius + 14)) {
            bp.active = false;
          }
        }
        if (ue.tickCooldown <= 0) {
          ue.tickCooldown = 0.08;
          let crushed = false;
          for (const m of this.monsters) {
            if (!m.active || m.hp <= 0) continue;
            if (Math.abs(m.x - ue.x) <= ue.radius + m.radius && Math.abs(m.y - ue.y) <= ue.radius + m.radius + 8) {
              this.applyBulletHitEffects(m, ue.dmg, true, 'caishen', true);
              m.y -= 26;
              crushed = true;
            }
          }
          if (!ue.hitBoss && this.boss.active && this.boss.hp > 0 && Math.hypot(this.boss.x - ue.x, this.boss.y - ue.y) <= ue.radius + this.boss.radius) {
            ue.hitBoss = true;
            this.applyBossDamage(ue.bossDmg);
            this.events.push('ENTITY_DAMAGED', this.boss.x, this.boss.y, Math.round(ue.bossDmg), true, 'caishen');
            crushed = true;
          }
          if (this.funVaultChest.active && this.funVaultChest.hp > 0 && Math.hypot(this.funVaultChest.x - ue.x, this.funVaultChest.y - ue.y) <= ue.radius + 54) {
            this.funVaultChest.hp = Math.max(0, this.funVaultChest.hp - ue.bossDmg * 0.6);
            this.funVaultChest.hitFlash = 0.1;
            crushed = true;
          }
          if (crushed) {
            this.events.push('EXPLOSION', ue.x, ue.y - 16, 46, true, 'caishen');
          }
        }
        if (ue.y < -64) {
          ue.active = false;
        }
      } else if (ue.kind === 'lunar_tide') {
        // Super-Weapon Evo ⑧: Textbook P55「地洞星环引力井」— pulls entire screen into gravity well, then tidal-bursts!
        ue.timer -= dt;
        ue.tickCooldown -= dt;
        const pullR = ue.maxRadius + 55;
        for (const m of this.monsters) {
          if (!m.active || m.hp <= 0) continue;
          const dx = ue.x - m.x;
          const dy = ue.y - m.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 6 && dist <= pullR) {
            const pullSpd = 210 * (1 - dist / (pullR + 40));
            m.x = Math.max(ROAD_LEFT + 14, Math.min(ROAD_RIGHT - 14, m.x + (dx / dist) * pullSpd * dt));
            m.y = Math.max(70, Math.min(SQUAD_Y - 24, m.y + (dy / dist) * pullSpd * dt));
            m.chillTimer = Math.max(m.chillTimer, 1.2);
          }
        }
        if (ue.tickCooldown <= 0) {
          ue.tickCooldown = 0.24;
          for (const m of this.monsters) {
            if (!m.active || m.hp <= 0) continue;
            if (Math.hypot(m.x - ue.x, m.y - ue.y) <= ue.maxRadius * 0.72 + m.radius) {
              this.applyBulletHitEffects(m, ue.dmg * 0.22, false, 'astro', true);
            }
          }
        }
        if (ue.timer <= 0) {
          // Tidal collapse detonation!
          this.events.push('FROST_RING', ue.x, ue.y, ue.maxRadius, true, 'astro');
          this.events.push('EXPLOSION', ue.x, ue.y, ue.maxRadius * 0.78, true, 'astro');
          for (const m of this.monsters) {
            if (!m.active || m.hp <= 0) continue;
            if (Math.hypot(m.x - ue.x, m.y - ue.y) <= ue.maxRadius + m.radius) {
              this.applyBulletHitEffects(m, ue.dmg, true, 'astro', true);
            }
          }
          if (this.boss.active && this.boss.hp > 0 && Math.hypot(this.boss.x - ue.x, this.boss.y - ue.y) <= ue.maxRadius + this.boss.radius) {
            this.applyBossDamage(ue.bossDmg);
            this.events.push('ENTITY_DAMAGED', this.boss.x, this.boss.y, Math.round(ue.bossDmg), true, 'astro');
          }
          ue.active = false;
        }
      }
    }
  }

  public laneCenterX(lane: 0 | 1): number {
    if (this.stageRuleMode === 'narrow_bridge') {
      const span = this.corridorMaxX - this.corridorMinX;
      return lane === 0 ? this.corridorMinX + span * 0.28 : this.corridorMaxX - span * 0.28;
    }
    return lane === 0 ? ROAD_LEFT + ROAD_WIDTH * 0.25 : ROAD_LEFT + ROAD_WIDTH * 0.75;
  }

  public estimateStartingGateEnergyPerSec(): number {
    const b = ConfigRegistry.bundle;
    const baseDmg = getBaseDamage(this.save) * this.gearBonuses.atkMult * this.lineupSynergy.atkMult;
    const overloadMult = calcOverloadDamageMult(this.totalFrogCount, this.frogs.length);
    const effAtk = this.softCapMult(this.runAtkMult);
    const effRate = this.softCapMult(this.runRateMult);
    const shotGateEnergy = baseDmg * effAtk * overloadMult;
    const globalRate = getMetaFireRateMult(this.save) * this.lineupSynergy.rateMult * effRate;

    let total = 0;
    for (const frog of this.frogs) {
      const cfg = b.heroes[frog.type];
      let volleyEnergy = shotGateEnergy;
      switch (frog.type) {
        case 'angel':
          volleyEnergy = shotGateEnergy * 0.42 * 3;
          break;
        case 'devil':
        case 'wukong':
          volleyEnergy = shotGateEnergy * 1.45;
          break;
        case 'chef':
          volleyEnergy = shotGateEnergy * 1.55;
          break;
        case 'agent':
        case 'pirate':
          volleyEnergy = shotGateEnergy * 1.75;
          break;
        case 'wizard':
          volleyEnergy = shotGateEnergy * 1.4;
          break;
        case 'pharaoh':
          volleyEnergy = shotGateEnergy * 1.35;
          break;
        case 'astro':
          volleyEnergy = shotGateEnergy * 1.65;
          break;
        case 'mecha':
          volleyEnergy = shotGateEnergy * 1.36;
          break;
        case 'caishen':
        case 'kungfu':
        case 'dj':
        case 'thor':
        case 'dino':
        case 'neko_astro':
        case 'reaper':
        case 'abyss_dragon':
        case 'cosmos_god':
          volleyEnergy = shotGateEnergy * 1.42;
          break;
        default: {
          const count = 1 + this.spreadLevel;
          volleyEnergy = shotGateEnergy * Math.pow(count, 0.28);
          break;
        }
      }
      total += (volleyEnergy / cfg.fireInterval) * globalRate;
    }
    return Math.max(45, total);
  }

  public estimateSingleTargetDps(): number {
    const b = ConfigRegistry.bundle;
    const base = this.getMetaBaseDamage();
    const effRate = this.softCapMult(this.runRateMult);
    const rate =
      getMetaFireRateMult(this.save) *
      this.lineupSynergy.rateMult *
      effRate *
      (this.overdriveTimer > 0 ? 1.45 : 1.0);
    const overload = calcOverloadDamageMult(this.totalFrogCount, this.frogs.length);
    const squadFormFactor = getSquadFormationDpsFactor(this.frogs.length);
    const rogueBonusMult = 1 + Math.min(0.45, this.rogueFrostStacks * 0.14) + Math.min(0.35, this.rogueThunderStacks * 0.12);

    let dps = 0;
    for (let i = 0; i < this.frogs.length; i++) {
      const f = this.frogs[i];
      const cfg = b.heroes[f.type];
      const inRun = this.getInRunDmgMult(f.type !== 'basic');
      const dmgScale = inRun * overload * squadFormFactor * this.tuners.playerDmgMult;
      const hDmg = base * getHeroDamageMult(this.save, f.type) * getFrogTierDmgMult(f.tier) * dmgScale;
      const cc = Math.min(0.95, cfg.critChance + this.critBonus);
      const critFactor = cc > 0 ? 1 + cc * (Math.max(1.8, cfg.critMult) - 1) : 1;

      switch (f.type) {
        case 'angel':
          dps += ((hDmg * 2.2 * critFactor) / cfg.fireInterval) * rate;
          break;
        case 'devil':
          dps += (((hDmg + base * cfg.burnDpsMult * dmgScale) * critFactor) / cfg.fireInterval) * rate;
          break;
        case 'wukong':
        case 'agent':
        case 'pirate':
        case 'astro':
          dps += ((hDmg * 1.15 * critFactor) / cfg.fireInterval) * rate;
          break;
        case 'chef':
          dps += ((hDmg * 1.45 * critFactor) / cfg.fireInterval) * rate;
          break;
        case 'wizard':
          dps += ((hDmg * (1 + cfg.chainMult * 0.4) * critFactor) / cfg.fireInterval) * rate;
          break;
        case 'pharaoh':
          dps += ((hDmg * 1.85 * critFactor) / cfg.fireInterval) * rate;
          break;
        case 'mecha':
        case 'caishen':
        case 'kungfu':
        case 'dj':
        case 'thor':
        case 'dino':
        case 'neko_astro':
        case 'reaper':
        case 'abyss_dragon':
        case 'cosmos_god':
          dps += ((hDmg * Math.max(1, cfg.pellets) * critFactor) / cfg.fireInterval) * rate;
          break;
        default: {
          const spreadMult = 1 + this.spreadLevel * 0.45;
          dps += ((hDmg * spreadMult * critFactor) / cfg.fireInterval) * rate;
          break;
        }
      }
    }
    return Math.max(1, Math.round(dps * rogueBonusMult));
  }

  public estimateCurrentDps(): number {
    return this.estimateSingleTargetDps();
  }

  private rebuildOffsets(): void {
    const captainId = this.lineupSynergy.captainId;
    let capIdx = -1;
    for (let i = 0; i < this.frogs.length; i++) {
      if (this.frogs[i].type === captainId) {
        capIdx = i;
        break;
      }
    }
    if (capIdx >= 0) {
      const cap = this.frogs.splice(capIdx, 1)[0];
      this.frogs.sort((a, b) => HERO_FORMATION_PRIORITY[b.type] - HERO_FORMATION_PRIORITY[a.type]);
      this.frogs.unshift(cap);
    } else {
      this.frogs.sort((a, b) => HERO_FORMATION_PRIORITY[b.type] - HERO_FORMATION_PRIORITY[a.type]);
    }
    const xScale = this.stageRuleMode === 'narrow_bridge' ? 0.76 : 1.0;
    for (let i = 0; i < this.frogs.length; i++) {
      const sl = SQUAD_SLOTS[i % SQUAD_SLOTS.length];
      this.frogs[i].offsetX = Math.round(sl.x * xScale);
      this.frogs[i].offsetY = sl.y;
    }
  }

  public addFrogs(
    heroType: HeroId,
    count: number,
    silent = false
  ): { added: number; promoted: number; starredUp: number; overflowShield: number } {
    const squadCap = Math.min(MAX_SQUAD_FROGS, ConfigRegistry.bundle.economy.visibleFrogCap);
    const lineupSpecials = sanitizeLineup(this.save).filter((id) => id !== 'basic');
    let added = 0;
    let promoted = 0;
    let starredUp = 0;
    let overflowShield = 0;

    for (let i = 0; i < count; i++) {
      if (this.frogs.length < squadCap) {
        this.totalFrogCount++;
        added++;
        this.frogs.push({
          type: heroType,
          tier: 1,
          offsetX: 0,
          offsetY: 0,
          fireTimer: this.rng.range(0, 0.24),
          recoil: 0,
          skillTimer: heroType === 'angel' ? 2.5 : 0
        });
      } else {
        // 10/10 满编转化阶梯：
        // ① 优先把队伍里的原皮基础鼠就地晋升为你的上阵百变王牌英雄
        let didPromote = false;
        const promoTarget: HeroId =
          heroType !== 'basic'
            ? heroType
            : lineupSpecials.length > 0
              ? lineupSpecials[(promoted + i) % lineupSpecials.length]
              : 'basic';

        if (promoTarget !== 'basic') {
          for (let j = this.frogs.length - 1; j >= 0; j--) {
            if (this.frogs[j].type === 'basic') {
              this.frogs[j].type = promoTarget;
              this.frogs[j].skillTimer = promoTarget === 'angel' ? 1.8 : 0;
              didPromote = true;
              promoted++;
              break;
            }
          }
        }

        // ② 全员已无白板鼠可晋升时 -> 触发「自走棋式局内升星进化」(★1 -> ★2 黄金精锐 -> ★3 炫彩传说，零重叠零膨胀！)
        if (!didPromote) {
          let bestIdx = -1;
          let minTier: 1 | 2 | 3 = 3;
          for (let j = 0; j < this.frogs.length; j++) {
            if (this.frogs[j].tier < minTier) {
              minTier = this.frogs[j].tier;
              bestIdx = j;
              if (minTier === 1) break;
            }
          }
          if (bestIdx >= 0 && this.frogs[bestIdx].tier < 3) {
            this.frogs[bestIdx].tier = (this.frogs[bestIdx].tier + 1) as 2 | 3;
            starredUp++;
          } else {
            // ③ 全队 10 只均已 ★★★ 满星传说：转为补圣盾 + 充大招 + 赏金金币！
            if (this.shieldCharges < this.getMaxShields()) {
              this.shieldCharges++;
              overflowShield++;
            }
            this.addUltCharge(6, false);
            this.runCoins += Math.max(2, Math.round(this.getStageCoinUnit() * 1.2));
          }
        }
      }
    }

    this.totalFrogCount = Math.min(squadCap, this.frogs.length);
    if (heroType === 'angel' || overflowShield > 0) {
      if (heroType === 'angel') this.shieldCharges = Math.min(this.getMaxShields(), this.shieldCharges + 1);
      if (!silent) this.events.push('SHIELD_GAINED', this.squadX, SQUAD_Y, this.shieldCharges);
    }
    if ((promoted > 0 || starredUp > 0) && !silent) {
      this.events.push('AOE_RING', this.squadX, this.squadY, 96, true, 'angel');
    }
    if (this.totalFrogCount > this.peakSquadCount) {
      this.peakSquadCount = this.totalFrogCount;
    }
    this.rebuildOffsets();
    return { added, promoted, starredUp, overflowShield };
  }

  /**
   * 后期百变军团觉醒门：按比例将队伍中大批原皮土拨鼠直接晋升为王牌土拨鼠英雄，
   * 并激活全队百变英雄伤害光环（队伍越庞大，转化爆发越壮观，彻底解决后期召唤单只鸡肋）。
   */
  public promoteFrogsToHero(heroType: HeroId, pct: number): { promoted: number; spawned: number } {
    const basicIndices: number[] = [];
    for (let i = 0; i < this.frogs.length; i++) {
      if (this.frogs[i].type === 'basic') {
        basicIndices.push(i);
      }
    }
    const targetCount = Math.max(2, Math.min(6, Math.round(basicIndices.length * (Math.max(20, pct) / 100))));
    let promoted = 0;
    let spawned = 0;
    if (basicIndices.length >= 2) {
      const toPromote = Math.min(basicIndices.length, targetCount);
      for (let k = 0; k < toPromote; k++) {
        const idx = basicIndices[basicIndices.length - 1 - k];
        this.frogs[idx].type = heroType;
        this.frogs[idx].skillTimer = heroType === 'angel' ? 1.5 : 0;
        promoted++;
      }
      if (heroType === 'angel' && this.shieldCharges < this.getMaxShields()) {
        this.shieldCharges = Math.min(this.getMaxShields(), this.shieldCharges + 1);
        this.events.push('SHIELD_GAINED', this.squadX, this.squadY, this.shieldCharges, true, 'angel');
      }
    } else {
      // Pure special squad already! Add 2 elite heroes (addFrogs already grants 1 angel shield if angel)
      this.addFrogs(heroType, 2, true);
      spawned = 2;
      if (heroType !== 'angel' && this.shieldCharges < this.getMaxShields()) {
        this.shieldCharges = Math.min(this.getMaxShields(), this.shieldCharges + 1);
        this.events.push('SHIELD_GAINED', this.squadX, this.squadY, this.shieldCharges, true, heroType);
      }
    }
    this.runHeroAuraMult = Number((this.runHeroAuraMult + (spawned > 0 ? 0.25 : 0.2)).toFixed(3));
    this.rebuildOffsets();
    return { promoted, spawned };
  }

  private getEffectiveBossDmgMult(): number {
    const devilBonus = this.activeMode === 'devil' ? 0.2 : 0;
    const additive = 1 + (this.lineupSynergy.bossDmgMult - 1) + (this.runBossSlayerMult - 1) + devilBonus;
    return Math.min(2.25, Math.max(1, additive));
  }

  private removeFrogs(count: number): void {
    for (let i = 0; i < count; i++) {
      if (this.totalFrogCount <= 0) break;
      this.totalFrogCount--;
      if (this.totalFrogCount < this.frogs.length) {
        let idx = this.frogs.length - 1;
        for (let j = this.frogs.length - 1; j >= 0; j--) {
          if (this.frogs[j].type === 'basic') {
            idx = j;
            break;
          }
        }
        this.frogs.splice(idx, 1);
      }
    }
    this.rebuildOffsets();
    if (this.totalFrogCount <= 0) {
      this.finishRun(false);
    }
  }

  private finishRun(victory: boolean): void {
    if (this.isFinished) return;
    this.isFinished = true;
    this.isVictory = victory;
    this.events.push('RUN_ENDED', this.squadX, SQUAD_Y, this.runCoins, victory);
  }

  private spawnMonster(
    type: MonsterId,
    lane: 0 | 1,
    exactHp: number,
    xOffset: number,
    y: number,
    coinScale = 1
  ): void {
    const spec = ConfigRegistry.bundle.monsters[type];
    const stageCoinUnit = this.getStageCoinUnit();
    const trait: MonsterTrait = spec.trait ?? 'none';

    for (const slot of this.monsters) {
      if (!slot.active) {
        const cx = this.laneCenterX(lane);
        const minSpawnX = this.stageRuleMode === 'narrow_bridge' ? this.corridorMinX + 6 : ROAD_LEFT + 22;
        const maxSpawnX = this.stageRuleMode === 'narrow_bridge' ? this.corridorMaxX - 6 : ROAD_RIGHT - 22;
        const x = Math.max(minSpawnX, Math.min(maxSpawnX, cx + xOffset));
        const effStg = this.stage.id >= 9000 ? this.save.unlockedStage : this.stage.id;
        const ch = Math.max(1, Math.min(10, Math.ceil(effStg / 10)));
        const cycleMobMult = this.stage.id < 9000 ? getStageCycleMeta(this.stage.id).mobMult : 1.0;
        // v5.7 Reinforced Minion Curve modulated by 10-stage chapter cycle (easier Pos 1-3, lighter fun Pos 6-7, tough Pos 10 Wall!)
        const mobTankBoost =
          (this.stage.id >= 9000
            ? 1.2 + (ch - 1) * 0.07
            : effStg === 1
              ? 0.72
              : effStg === 2
                ? 0.98
                : effStg === 3
                  ? 1.18
                  : effStg <= 10
                    ? 1.32 + (effStg - 3) * 0.095
                    : effStg <= 50
                      ? 1.98 + (effStg - 10) * 0.021
                      : effStg <= 120
                        ? 2.82 + (effStg - 50) * 0.006
                        : effStg <= 200
                          ? 3.24 - (effStg - 120) * 0.006
                          : 2.76 - (effStg - 200) * 0.0055) * cycleMobMult;
        const mutHpMult = this.hasMutator('armor_wall') ? 1.1 : 1.0;
        const mutCoinMult =
          (this.hasMutator('gold_fever') ? 1.3 : 1.0) *
          (this.hasMutator('armor_wall') ? 1.2 : 1.0) *
          (this.stageRuleMode === 'timed_survival'
            ? 1.35
            : this.stageRuleMode === 'narrow_bridge'
              ? 1.2
              : this.stageRuleMode === 'open_plaza'
                ? 1.18
                : 1.0);
        const mutSpdMult = this.hasMutator('turbo_rush') ? 1.1 : 1.0;
        const hp = Math.max(1, Math.round(exactHp * this.tuners.monsterHpMult * mobTankBoost * mutHpMult));
        const baseDrop = Math.max(1, Math.round(spec.coins * 0.45 * stageCoinUnit * coinScale));
        const rawCoinDrop =
          trait === 'treasure'
            ? Math.max(Math.round(10 * stageCoinUnit), Math.round(spec.coins * 0.65 * stageCoinUnit * coinScale))
            : baseDrop;
        const coinDrop = Math.max(1, Math.round(rawCoinDrop * this.lineupSynergy.coinMult * mutCoinMult));

        slot.active = true;
        slot.id = this.nextEntityId++;
        slot.type = type;
        slot.trait = trait;
        slot.isSplitChild = false;
        slot.lateralVx = trait === 'treasure' ? (this.rng.nextFloat() < 0.5 ? -112 : 112) : 0;
        slot.warped = false;
        slot.x = x;
        slot.y = y;
        slot.hp = hp;
        slot.maxHp = hp;
        slot.speed = spec.speed * (effStg >= 6 ? 1.11 : effStg >= 2 ? 1.05 : 1.0) * mutSpdMult;
        slot.radius = spec.radius;
        slot.coins = coinDrop;
        slot.hitFlash = 0;
        slot.burnTimer = 0;
        slot.chillTimer = 0;
        slot.laughTimer = 0;
        slot.kbCooldown = 0;
        slot.attackTimer = 0.95 + this.rng.nextFloat() * 0.95;
        slot.dashState = 0;
        slot.dashTimer = 0;
        slot.dashVx = 0;
        slot.dashVy = 0;
        slot.aimX = ROAD_CENTER;
        slot.aimY = SQUAD_Y;
        return;
      }
    }
  }

  private spawnSplitChild(parent: MonsterSlot, childX: number): void {
    const childHp = Math.max(1, Math.round(parent.maxHp * 0.36));
    const childSpeed = parent.speed * 1.32;
    const childRadius = Math.max(9, Math.round(parent.radius * 0.72));
    const childCoins = Math.max(1, Math.round(parent.coins * 0.35));
    const clampedX = Math.max(this.getPlayableMinX(10), Math.min(this.getPlayableMaxX(10), childX));

    for (const slot of this.monsters) {
      if (!slot.active) {
        slot.active = true;
        slot.id = this.nextEntityId++;
        slot.type = parent.type;
        slot.trait = parent.trait;
        slot.isSplitChild = true;
        slot.lateralVx = 0;
        slot.warped = parent.warped;
        slot.x = clampedX;
        slot.y = parent.y;
        slot.hp = childHp;
        slot.maxHp = childHp;
        slot.attackTimer = 99;
        slot.dashState = 0;
        slot.dashTimer = 0;
        slot.dashVx = 0;
        slot.dashVy = 0;
        slot.speed = childSpeed;
        slot.radius = childRadius;
        slot.coins = childCoins;
        slot.hitFlash = 0.06;
        slot.burnTimer = 0;
        slot.chillTimer = 0;
        slot.laughTimer = 0;
        slot.kbCooldown = 0;
        return;
      }
    }
  }

  private spawnOrRefreshChiliZone(x: number, y: number, dps: number): void {
    const mergeR2 = 28 * 28;
    for (const cz of this.chiliZones) {
      if (!cz.active) continue;
      const dx = cz.x - x;
      const dy = cz.y - y;
      if (dx * dx + dy * dy <= mergeR2) {
        cz.x = (cz.x + x) * 0.5;
        cz.y = (cz.y + y) * 0.5;
        cz.radius = 48;
        cz.timer = 2.5;
        cz.maxTimer = 2.5;
        cz.dps = Math.max(cz.dps, dps);
        this.events.push('AOE_RING', cz.x, cz.y, 48, false, 'chef');
        return;
      }
    }

    let chosen: ChiliZoneSlot | null = null;
    for (const cz of this.chiliZones) {
      if (!cz.active) {
        chosen = cz;
        break;
      }
    }
    if (!chosen) {
      let minTimer = Infinity;
      for (const cz of this.chiliZones) {
        if (cz.timer < minTimer) {
          minTimer = cz.timer;
          chosen = cz;
        }
      }
    }
    if (chosen) {
      chosen.active = true;
      chosen.x = x;
      chosen.y = y;
      chosen.radius = 48;
      chosen.timer = 2.5;
      chosen.maxTimer = 2.5;
      chosen.dps = dps;
      chosen.tickAcc = 0;
      this.events.push('AOE_RING', x, y, 48, false, 'chef');
    }
  }

  private allocHazard(): HazardSlot {
    for (const hz of this.hazards) {
      if (!hz.active) return hz;
    }
    let oldest = this.hazards[0];
    for (let i = 1; i < this.hazards.length; i++) {
      if (this.hazards[i].timer < oldest.timer) {
        oldest = this.hazards[i];
      }
    }
    return oldest;
  }

  private configureGate(inst: GateInstance, lane: 0 | 1, spec: GateSpec): void {
    const baseX = lane === 0 ? GATE_EDGE_LEFT : ROAD_CENTER;
    const baseW = lane === 0 ? ROAD_CENTER - GATE_EDGE_LEFT : GATE_EDGE_RIGHT - ROAD_CENTER;
    const isMystery = Boolean(spec.isMystery);
    const rawLockHp = spec.lockHp ?? 0;
    const lockHp = rawLockHp > 0 ? Math.max(1, Math.round(rawLockHp * this.tuners.monsterHpMult)) : 0;

    inst.lane = lane;
    inst.baseX = baseX;
    inst.x = baseX;
    inst.w = baseW;
    inst.oscillateAmp = spec.oscillateAmp ?? 0;
    inst.isMystery = isMystery;
    inst.mysteryStepsLeft = isMystery ? 3 : 0;
    inst.lockHp = lockHp;
    inst.maxLockHp = lockHp;
    inst.kind = spec.kind;
    inst.value = spec.initValue;
    inst.shootable = isMystery ? true : spec.shootable;
    inst.isMaxed = false;
    inst.energyProgress = 0;
    inst.energyPerStep = Math.max(14, this.startingGateEnergyDps * 0.42 * spec.stepEnergyMult);
    inst.stepValue = spec.stepValue;
    inst.maxValue = spec.maxValue;
    if (spec.shootable && !isMystery && inst.value >= inst.maxValue) {
      inst.value = inst.maxValue;
      inst.isMaxed = true;
      inst.shootable = false;
      inst.energyProgress = inst.energyPerStep;
    }
    inst.heroType =
      spec.kind === 'hero_unlocked' || spec.kind === 'hero_promote' || isMystery
        ? resolveSummonGateHero(this.save, spec.preferredHero)
        : 'angel';
    inst.collected = false;
    inst.hitFlash = 0;
  }

  /**
   * Keeps both gates spanning the entire playable width [GATE_EDGE_LEFT, GATE_EDGE_RIGHT] (zero side bypass!)
   * and drives oscillating moving gates via a synchronized sliding center seam `splitX` (zero gate overlap!).
   */
  private updateGatePairLayout(gp: GatePairSlot, pairIdx: number): void {
    const g0 = gp.gates[0];
    const g1 = gp.gates[1];
    const isNarrow = this.stageRuleMode === 'narrow_bridge';
    const edgeL = isNarrow ? this.corridorMinX - 18 : GATE_EDGE_LEFT;
    const edgeR = isNarrow ? this.corridorMaxX + 18 : GATE_EDGE_RIGHT;
    const minW = isNarrow ? 76 : 105;
    const pairAmp = Math.min(isNarrow ? 26 : 54, Math.max(g0.oscillateAmp, g1.oscillateAmp));
    const splitX =
      pairAmp > 0
        ? Math.round(ROAD_CENTER + Math.sin(this.time * 2.5 + pairIdx * 1.7) * pairAmp)
        : ROAD_CENTER;
    g0.x = edgeL;
    g0.w = Math.max(minW, Math.min(edgeR - edgeL - minW, splitX - edgeL));
    g1.x = g0.x + g0.w;
    g1.w = Math.max(minW, edgeR - g1.x);
  }

  /**
   * v5.6.0 Anti-Dead-Air Skirmish Director:
   * Guarantees the road never stays empty for more than 0.85s during road waves (even for strong/over-leveled squads!),
   * dispatching chapter-appropriate reinforcement skirmishes with 0.45x coins so combat stays dense without inflating economy.
   */
  private updateAntiDeadAirDirector(dt: number): void {
    const cycleMeta = getStageCycleMeta(this.stage.id);
    if (
      this.isBountyMode ||
      this.stage.id >= 9000 ||
      cycleMeta.funMode !== 'none' ||
      this.boss.active ||
      this.funVaultChest.active ||
      this.bossSpawnTime > 0 ||
      this.time < 1.2 ||
      this.time > this.stage.duration - 2.0
    ) {
      this.emptyRoadTimer = 0;
      return;
    }

    let hasThreat = false;
    for (let i = 0; i < this.monsters.length; i++) {
      if (this.monsters[i].active) {
        hasThreat = true;
        break;
      }
    }
    if (!hasThreat) {
      for (let i = 0; i < this.barrels.length; i++) {
        if (this.barrels[i].active) {
          hasThreat = true;
          break;
        }
      }
    }

    if (hasThreat) {
      this.emptyRoadTimer = 0;
      return;
    }

    this.emptyRoadTimer += dt;
    const blankThresh = this.hasMutator('swarm_tide') ? 0.52 : 0.85;
    if (this.emptyRoadTimer < blankThresh) return;
    this.emptyRoadTimer = 0;
    this.antiBlankWaveCount++;

    const sId = this.stage.id;
    const pool: readonly MonsterId[] =
      sId <= 3
        ? ['slime', 'shroom', 'beetle']
        : sId <= 10
          ? ['beetle', 'monkey_imp', 'shroom', 'chili_puffer', 'crab']
          : sId <= 25
            ? ['vamp_frog', 'jester_frog', 'mosquito_frog', 'bomb_chili_frog', 'pirate_bandit', 'chili_puffer']
            : [
                'vamp_frog',
                'jester_frog',
                'healer_frog',
                'mosquito_frog',
                'bomb_chili_frog',
                'ice_thrower',
                'twin_shield_cart',
                'stealth_frog',
                'void_cultist',
                'cyber_drone'
              ];

    const pickA = pool[Math.floor(this.rng.nextFloat() * pool.length)];
    const pickB = pool[Math.floor(this.rng.nextFloat() * pool.length)];
    const baseHpA = Math.max(24, Math.round(ConfigRegistry.bundle.monsters[pickA].baseHp * this.stage.hpScale));
    const baseHpB = Math.max(24, Math.round(ConfigRegistry.bundle.monsters[pickB].baseHp * this.stage.hpScale));
    const countPerLane = sId <= 2 ? 2 : 3;
    const laneA = (this.antiBlankWaveCount % 2) as 0 | 1;
    const laneB = (1 - laneA) as 0 | 1;

    for (let i = 0; i < countPerLane; i++) {
      const spreadA = ((i % 3) - 1) * 26;
      this.spawnMonster(pickA, laneA, baseHpA, spreadA, -24 - i * 24, 0.45);
    }
    for (let i = 0; i < Math.max(2, countPerLane - 1); i++) {
      const spreadB = ((i % 3) - 1) * 26;
      this.spawnMonster(pickB, laneB, baseHpB, spreadB, -38 - i * 26, 0.45);
    }
  }

  private allocObstacle(): RoadObstacleSlot | null {
    for (let i = 0; i < this.obstacles.length; i++) {
      if (!this.obstacles[i].active) return this.obstacles[i];
    }
    return null;
  }

  private spawnRoadObstacle(
    kind: RoadObstacleSlot['kind'],
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
    vx: number,
    vy: number,
    value: number,
    safeLane: 0 | 1 | 2,
    hp = 0,
    towerKind: 'mg' | 'flame' | 'laser' = 'mg',
    anchorY = 220
  ): void {
    const ob = this.allocObstacle();
    if (!ob) return;
    ob.active = true;
    ob.id = this.nextEntityId++;
    ob.kind = kind;
    ob.x = x;
    ob.y = y;
    ob.w = w;
    ob.h = h;
    ob.radius = radius;
    ob.vx = vx;
    ob.vy = vy;
    ob.rot = 0;
    ob.passed = false;
    ob.value = value;
    ob.hp = hp;
    ob.maxHp = hp;
    ob.hitFlash = 0;
    ob.safeLane = safeLane;
    ob.fireTimer = 1.65;
    ob.towerKind = towerKind;
    ob.anchorY = anchorY;
  }

  private destroyEnemyTower(ob: RoadObstacleSlot): void {
    if (!ob.active) return;
    ob.active = false;
    this.towersDestroyed++;
    const payout = Math.max(12, Math.round(this.getStageCoinUnit() * 14 * this.lineupSynergy.coinMult));
    this.runCoins += payout;
    this.addUltCharge(18, true);
    if (this.shieldCharges < this.getMaxShields()) {
      this.shieldCharges = Math.min(this.getMaxShields(), this.shieldCharges + 1);
      this.events.push('SHIELD_GAINED', ob.x, ob.y, this.shieldCharges, true, 'angel');
    }
    this.events.push('EXPLOSION', ob.x, ob.y, 118, true, 'mecha');
    this.events.push('COIN_PICKUP', ob.x, ob.y, payout, true, 'caishen');
    this.events.push('GATE_UPGRADED', ob.x, ob.y - 22, payout, true, 'caishen', `碉堡摧毁! 护盾+1 怒气+18%`);
    // Blast nearby monsters around destroyed bunker!
    const baseAtk = this.getMetaBaseDamage() * this.getInRunDmgMult(true) * this.tuners.playerDmgMult;
    const blastDmg = Math.max(40, baseAtk * 3.8);
    for (const m of this.monsters) {
      if (!m.active || m.hp <= 0) continue;
      const dx = m.x - ob.x;
      const dy = m.y - ob.y;
      if (dx * dx + dy * dy <= 125 * 125) {
        this.applyBulletHitEffects(m, blastDmg, true, 'mecha', true);
      }
    }
  }

  private detonateExplosiveBarrel(ob: RoadObstacleSlot, depth = 0): void {
    if (!ob.active) return;
    ob.active = false;
    const baseAtk = this.getMetaBaseDamage() * this.getInRunDmgMult(true) * this.tuners.playerDmgMult;
    const narrowMult = this.stageRuleMode === 'narrow_bridge' ? 2.0 : 1.0;
    const blastDmg = Math.max(45, baseAtk * 4.8 * narrowMult);
    const blastR = this.stageRuleMode === 'narrow_bridge' ? 148 : 128;

    this.events.push('EXPLOSION', ob.x, ob.y, blastR, true, 'devil');
    this.events.push('AOE_RING', ob.x, ob.y, blastR, true, 'caishen');
    if (depth === 0) {
      this.events.push('GATE_UPGRADED', ob.x, ob.y - 18, 0, true, 'devil', '沼气连环爆!');
    }

    // 1. Blast entire row of nearby monsters!
    for (let i = 0; i < this.monsters.length; i++) {
      const m = this.monsters[i];
      if (!m.active || m.hp <= 0) continue;
      const dx = m.x - ob.x;
      const dy = m.y - ob.y;
      if (dx * dx + dy * dy <= (blastR + m.radius) * (blastR + m.radius)) {
        this.applyBulletHitEffects(m, blastDmg, true, 'devil', true);
      }
    }

    // 2. Blast Boss or Golden Vault Chest if in range
    if (this.boss.active && this.boss.hp > 0) {
      const dx = this.boss.x - ob.x;
      const dy = this.boss.y - ob.y;
      if (dx * dx + dy * dy <= (blastR + this.boss.radius) * (blastR + this.boss.radius)) {
        const bDmg = blastDmg * 0.72;
        this.applyBossDamage(bDmg);
        this.events.push('ENTITY_DAMAGED', this.boss.x, this.boss.y, Math.round(bDmg), true, 'devil');
      }
    }
    if (this.funVaultChest.active && this.funVaultChest.hp > 0) {
      const dx = this.funVaultChest.x - ob.x;
      const dy = this.funVaultChest.y - ob.y;
      if (dx * dx + dy * dy <= (blastR + 54) * (blastR + 54)) {
        this.funVaultChest.hp = Math.max(0, this.funVaultChest.hp - blastDmg * 0.7);
        this.funVaultChest.hitFlash = 0.12;
      }
    }

    // 3. Clear enemy bullets & shatter nearby barricades + chain-detonate adjacent explosive barrels!
    for (let bi = 0; bi < this.bossProjectiles.length; bi++) {
      const bp = this.bossProjectiles[bi];
      if (!bp.active) continue;
      const dx = bp.x - ob.x;
      const dy = bp.y - ob.y;
      if (dx * dx + dy * dy <= 118 * 118) bp.active = false;
    }

    if (depth < 4) {
      for (let oi = 0; oi < this.obstacles.length; oi++) {
        const other = this.obstacles[oi];
        if (!other.active) continue;
        const dx = other.x - ob.x;
        const dy = other.y - ob.y;
        const d2 = dx * dx + dy * dy;
        if (other.kind === 'barricade' && d2 <= 116 * 116) {
          other.active = false;
          this.events.push('EXPLOSION', other.x, other.y, 44, false, 'basic');
        } else if (other.kind === 'explosive_barrel' && d2 <= 152 * 152) {
          this.detonateExplosiveBarrel(other, depth + 1);
        }
      }
    }
  }

  /**
   * 教材 P30/P33/P34「流动土拨鼠立牌机关炮」：踩踏立牌踏板后在左右路肩部署双侧自动发射台！
   */
  private updateStandeeTurrets(dt: number): void {
    if (this.standeeTurretTimer <= 0) return;
    this.standeeTurretTimer = Math.max(0, this.standeeTurretTimer - dt);
    this.standeeTurretFireAcc -= dt;
    if (this.standeeTurretFireAcc > 0) return;
    this.standeeTurretFireAcc = 0.22;

    const baseAtk = this.getMetaBaseDamage() * this.getInRunDmgMult(true) * this.tuners.playerDmgMult;
    const shotDmg = Math.max(12, baseAtk * 1.18);
    const turretY = Math.max(430, Math.min(640, this.squadY - 12));
    const mounts = [ROAD_LEFT + 22, ROAD_RIGHT - 22];

    for (let mi = 0; mi < mounts.length; mi++) {
      const mx = mounts[mi];
      // Aim toward nearest active mob, else Boss/Vault, else straight ahead!
      let tx = mx;
      let ty = 120;
      let bestD2 = Infinity;
      for (let i = 0; i < this.monsters.length; i++) {
        const m = this.monsters[i];
        if (!m.active || m.hp <= 0 || m.y < 16) continue;
        const d2 = (m.x - mx) * (m.x - mx) + (m.y - turretY) * (m.y - turretY);
        if (d2 < bestD2) {
          bestD2 = d2;
          tx = m.x;
          ty = m.y;
        }
      }
      if (bestD2 === Infinity) {
        if (this.boss.active && this.boss.hp > 0) {
          tx = this.boss.x;
          ty = this.boss.y;
        } else if (this.funVaultChest.active && this.funVaultChest.hp > 0) {
          tx = this.funVaultChest.x;
          ty = this.funVaultChest.y;
        }
      }
      const dx = tx - mx;
      const dy = ty - turretY;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const b = this.allocBullet();
      if (!b) continue;
      b.kind = 'dj';
      b.isSpread = false;
      b.x = mx;
      b.y = turretY - 14;
      b.vx = (dx / dist) * 680;
      b.vy = (dy / dist) * 680;
      b.dmg = shotDmg;
      b.gateEnergy = shotDmg * 0.45;
      b.pierce = 1;
      b.bouncesLeft = 0;
      b.isCrit = false;
      b.radius = 7;
    }
  }

  /**
   * Pos 6 & Pos 7 Fun Obstacle / Trap Gimmick Stage Director!
   * Dispatches curated slalom barricades, sweeping saw blades, coin ribbons, boost pads,
   * and rhythmic laser/meteor corridors so every 10-stage chapter has 2 genuinely distinct arcade stages!
   */
  private updateFunStageDirector(dt: number): void {
    const meta = getStageCycleMeta(this.stage.id);
    if (this.isBountyMode || this.stage.id >= 9000) return;

    // One-time tactical banner on Pos 6/7/10, special StageRuleMode, OR any stage with Battlefield Mutators at t >= 0.35s!
    if (!this.funIntroShown && this.time >= 0.35) {
      const ruleMeta = getStageRuleMeta(this.stage.id);
      const rulePrefix =
        this.stageRuleMode !== 'standard_push' && meta.funMode === 'none'
          ? `[${ruleMeta.badge}] ${ruleMeta.desc}`
          : '';
      const bannerTxt =
        rulePrefix ||
        meta.introBanner ||
        (this.activeMutators.length > 0 ? `战场词条 · ${formatStageMutatorsLabel(this.stage.id)}` : '');
      if (bannerTxt) {
        this.funIntroShown = true;
        this.midEventBannerText = bannerTxt;
        this.midEventBannerTimer = 2.8;
      } else {
        this.funIntroShown = true;
      }
    }

    // Active Stage Battlefield Mutator Spawners (爆桶工坊 / 立牌演习) — works cleanly on BOTH regular AND Pos 6/7 Fun Stages!
    if (
      !this.boss.active &&
      !this.funVaultChest.active &&
      this.bossSpawnTime === 0 &&
      this.time >= 2.2 &&
      this.time <= this.stage.duration - 2.4 &&
      (this.hasMutator('barrel_workshop') || this.hasMutator('standee_drill'))
    ) {
      this.mutatorSpawnTimer -= dt;
      if (this.mutatorSpawnTimer <= 0) {
        const coinUnit = Math.max(3, Math.round(this.getStageCoinUnit() * 1.35));
        const barrelHp = Math.max(18, Math.round(this.getMetaBaseDamage() * 2.1));
        if (this.hasMutator('barrel_workshop') && (!this.hasMutator('standee_drill') || this.obstacleWaveIdx % 2 === 0)) {
          this.mutatorSpawnTimer = 6.8;
          this.obstacleWaveIdx++;
          const baseLaneX = this.obstacleWaveIdx % 2 === 0 ? ROAD_LEFT + 72 : ROAD_RIGHT - 72;
          this.spawnRoadObstacle('explosive_barrel', baseLaneX, -48, 36, 40, 22, 0, 108, coinUnit * 2, 2, barrelHp);
          this.spawnRoadObstacle('explosive_barrel', ROAD_CENTER, -48, 36, 40, 22, 0, 108, coinUnit * 2, 2, barrelHp);
        } else if (this.hasMutator('standee_drill')) {
          this.mutatorSpawnTimer = 8.4;
          this.obstacleWaveIdx++;
          const padX = this.obstacleWaveIdx % 2 === 0 ? ROAD_LEFT + 74 : ROAD_RIGHT - 74;
          this.spawnRoadObstacle('turret_pad', padX, -44, 60, 44, 28, 0, 114, coinUnit * 2, 2);
        }
      }
    }

    if (meta.funMode === 'none' || this.boss.active || this.funVaultChest.active || this.bossSpawnTime > 0) {
      return;
    }
    if (this.time < 1.1 || this.time > this.stage.duration - 2.3) return;

    this.obstacleDirectorTimer -= dt;
    if (this.obstacleDirectorTimer > 0) return;
    this.obstacleWaveIdx++;

    const coinUnit = Math.max(3, Math.round(this.getStageCoinUnit() * 1.45));
    const idx = this.obstacleWaveIdx;
    const mode = meta.funMode;
    const barrelHp = Math.max(18, Math.round(this.getMetaBaseDamage() * 2.2));

    if (mode === 'obstacle_slalom' || mode === 'gold_vault_rush') {
      this.obstacleDirectorTimer = mode === 'gold_vault_rush' ? 2.15 : 2.3;
      const pattern = idx % 3;
      // Alternating Left-Block / Right-Block / Center-Block steel barricades with juicy safe-lane coin ribbons,
      // explosive biogas barrel rows, and deployable standee turret pads!
      if (pattern === 0) {
        this.spawnRoadObstacle('barricade', ROAD_LEFT + 78, -42, 138, 28, 22, 0, 118, coinUnit * 2, 1);
        for (let c = 0; c < 4; c++) {
          this.spawnRoadObstacle('coin_orb', ROAD_RIGHT - 74, -20 - c * 34, 24, 24, 15, 0, 118, coinUnit, 1);
        }
        // Pair of linked pressurized biogas barrels behind the wave -> shoot one to chain-clear the row!
        if (idx % 2 === 1) {
          this.spawnRoadObstacle('explosive_barrel', ROAD_LEFT + 70, -108, 36, 40, 22, 0, 108, coinUnit * 2, 1, barrelHp);
          this.spawnRoadObstacle('explosive_barrel', ROAD_CENTER + 16, -108, 36, 40, 22, 0, 108, coinUnit * 2, 1, barrelHp);
        }
      } else if (pattern === 1) {
        this.spawnRoadObstacle('barricade', ROAD_RIGHT - 78, -42, 138, 28, 22, 0, 118, coinUnit * 2, 0);
        for (let c = 0; c < 4; c++) {
          this.spawnRoadObstacle('coin_orb', ROAD_LEFT + 74, -20 - c * 34, 24, 24, 15, 0, 118, coinUnit, 0);
        }
        if (idx % 2 === 0) {
          this.spawnRoadObstacle('turret_pad', ROAD_LEFT + 74, -158, 60, 44, 28, 0, 118, coinUnit * 2, 0);
        }
      } else {
        this.spawnRoadObstacle('barricade', ROAD_CENTER, -42, 136, 28, 22, 0, 118, coinUnit * 2, 2);
        const sideX = idx % 2 === 0 ? ROAD_LEFT + 54 : ROAD_RIGHT - 54;
        this.spawnRoadObstacle(idx % 4 === 2 ? 'turret_pad' : 'boost_pad', sideX, -42, 58, 44, 26, 0, 118, coinUnit * 2, 2);
        // Row of 3 chain-explosive barrels across the lane!
        this.spawnRoadObstacle('explosive_barrel', ROAD_LEFT + 64, -112, 36, 40, 22, 0, 104, coinUnit * 2, 2, barrelHp);
        this.spawnRoadObstacle('explosive_barrel', ROAD_CENTER, -112, 36, 40, 22, 0, 104, coinUnit * 2, 2, barrelHp);
        this.spawnRoadObstacle('explosive_barrel', ROAD_RIGHT - 64, -112, 36, 40, 22, 0, 104, coinUnit * 2, 2, barrelHp);
      }

      if (mode === 'obstacle_slalom' && idx % 2 === 0) {
        // Sweeping horizontal crimson saw blade!
        const startLeft = idx % 4 === 0;
        this.spawnRoadObstacle(
          'saw_blade',
          startLeft ? ROAD_LEFT + 44 : ROAD_RIGHT - 44,
          -112,
          44,
          44,
          21,
          startLeft ? 128 : -128,
          104,
          coinUnit * 2,
          2
        );
      } else if (mode === 'gold_vault_rush' && idx % 2 === 1) {
        // Golden thief caravan darting down the safe lane!
        const baseHp = Math.max(24, Math.round(ConfigRegistry.bundle.monsters.golden_thief.baseHp * this.stage.hpScale * 0.72));
        const ln = (pattern === 0 ? 1 : 0) as 0 | 1;
        this.spawnMonster('golden_thief', ln, baseHp, 0, -56, 1.35);
      }
    } else if (mode === 'laser_gauntlet') {
      this.obstacleDirectorTimer = 2.55;
      const laneIdx = idx % 2;
      const dangerX = this.laneCenterX(laneIdx as 0 | 1);
      const safeX = this.laneCenterX((1 - laneIdx) as 0 | 1);
      // Telegraphed vertical laser corridor on one lane + safe-lane standee turret pad / boost pad & coins on the other!
      this.spawnEnemyHazard('laser_col', dangerX, 0, 72, 0, 1, 1.2, 0.45);
      if (idx % 3 === 1) {
        this.spawnRoadObstacle('turret_pad', safeX, -42, 60, 44, 28, 0, 116, coinUnit * 2, (1 - laneIdx) as 0 | 1);
      } else if (idx % 2 === 0) {
        this.spawnRoadObstacle('boost_pad', safeX, -42, 56, 44, 26, 0, 116, coinUnit * 2, (1 - laneIdx) as 0 | 1);
      } else {
        for (let c = 0; c < 3; c++) {
          this.spawnRoadObstacle('coin_orb', safeX, -24 - c * 36, 24, 24, 15, 0, 116, coinUnit, (1 - laneIdx) as 0 | 1);
        }
      }
      if (idx % 2 === 0) {
        this.spawnRoadObstacle('explosive_barrel', dangerX, -76, 36, 40, 22, 0, 108, coinUnit * 2, (1 - laneIdx) as 0 | 1, barrelHp);
      }
    } else if (mode === 'meteor_dodge_frenzy') {
      this.obstacleDirectorTimer = 2.35;
      // Dual telegraphed meteor warning zones leaving crisp dodge lanes + sweeping saw, explosive barrels & standee turret pads!
      const offset = ((idx % 3) - 1) * 76;
      const mx1 = Math.max(ROAD_LEFT + 54, Math.min(ROAD_RIGHT - 54, ROAD_CENTER + offset));
      const mx2 = mx1 > ROAD_CENTER ? ROAD_LEFT + 68 : ROAD_RIGHT - 68;
      this.spawnEnemyHazard('meteor_ring', mx1, Math.max(460, Math.min(700, this.squadY - 30)), 0, 52, 1, 1.05, 0.3);
      if (idx % 3 === 1) {
        this.spawnRoadObstacle('turret_pad', mx2, -48, 60, 44, 28, 0, 116, coinUnit * 2, 2);
        this.spawnRoadObstacle('explosive_barrel', ROAD_CENTER, -110, 36, 40, 22, 0, 106, coinUnit * 2, 2, barrelHp);
      } else if (idx % 2 === 0) {
        this.spawnRoadObstacle('saw_blade', mx2, -48, 44, 44, 21, mx2 < ROAD_CENTER ? 124 : -124, 108, coinUnit * 2, 2);
      } else {
        const safeOrbX = Math.abs(mx1 - ROAD_CENTER) < 40 ? ROAD_LEFT + 64 : ROAD_CENTER;
        this.spawnRoadObstacle('boost_pad', safeOrbX, -44, 56, 44, 26, 0, 118, coinUnit * 2, 2);
        for (let c = 0; c < 3; c++) {
          this.spawnRoadObstacle('coin_orb', safeOrbX, -92 - c * 32, 24, 24, 15, 0, 118, coinUnit, 2);
        }
      }
    }
  }

  /**
   * v6.0.0 8-Mode Main-Campaign Rule Director:
   * - narrow_bridge: periodic center-bridge biogas barrels for thrilling pierce chain blasts!
   * - open_plaza: left & right wing flank skirmisher waves (+18% coins)!
   * - siege_towers: deploys 2-3 armored enemy bunkers (mg/flame/laser) onto the road with big shield/ult drops!
   * - timed_survival: 26s dense elite & treasure survival blitz (+35% coins, instant clear on timer 0)!
   */
  private updateStageRuleDirector(dt: number): void {
    if (this.isBountyMode || this.stage.id >= 9000 || this.bossVictoryDelayTimer > 0) return;

    if (this.stageRuleMode === 'timed_survival') {
      this.survivalTimeLeft = Math.max(0, this.survivalTimeLeft - dt);
      if (this.survivalTimeLeft <= 0) {
        for (const bp of this.bossProjectiles) bp.active = false;
        for (const eh of this.enemyHazards) eh.active = false;
        for (const m of this.monsters) {
          if (m.active && m.hp > 0) {
            m.active = false;
            this.events.push('MONSTER_KILLED', m.x, m.y, 0, false);
          }
        }
        const bonus = Math.max(24, Math.round(this.stage.clearBonus * 0.35 * this.lineupSynergy.coinMult));
        this.runCoins += bonus;
        this.events.push('EXPLOSION', ROAD_CENTER, 340, 180, true, 'caishen');
        this.events.push('COIN_PICKUP', ROAD_CENTER, 340, bonus, true, 'caishen');
        this.events.push('GATE_UPGRADED', ROAD_CENTER, 280, bonus, true, 'caishen', `坚守成功! 生存赏金 +${bonus}`);
        this.bossVictoryDelayTimer = 0.9;
        return;
      }
      this.ruleModeDirectorTimer -= dt;
      if (this.ruleModeDirectorTimer <= 0 && this.survivalTimeLeft > 1.8) {
        this.ruleModeDirectorTimer = 2.05;
        const baseHp = Math.max(22, this.stage.summonHp * 0.95);
        const waveIdx = Math.floor((this.survivalDuration - this.survivalTimeLeft) / 2);
        const pool: readonly MonsterId[] = ['slime', 'beetle', 'shroom', 'crab', 'void_cultist', 'golden_thief'];
        const mType = pool[(this.stage.id + waveIdx) % pool.length];
        for (let k = 0; k < 4; k++) {
          const lane = (k % 2) as 0 | 1;
          this.spawnMonster(mType, lane, baseHp, (k - 1.5) * 32, -26 - k * 22);
        }
        if (waveIdx % 3 === 1) {
          const barrelHp = Math.max(18, Math.round(this.getMetaBaseDamage() * 2.0));
          const coinUnit = Math.max(3, Math.round(this.getStageCoinUnit() * 1.4));
          this.spawnRoadObstacle('explosive_barrel', ROAD_CENTER, -44, 36, 40, 22, 0, 108, coinUnit * 2, 2, barrelHp);
        } else if (waveIdx % 4 === 2) {
          const coinUnit = Math.max(3, Math.round(this.getStageCoinUnit() * 1.4));
          this.spawnRoadObstacle('turret_pad', waveIdx % 8 === 2 ? ROAD_LEFT + 76 : ROAD_RIGHT - 76, -44, 60, 44, 28, 0, 114, coinUnit * 2, 2);
        }
      }
      return;
    }

    if (this.boss.active || this.funVaultChest.active || this.bossSpawnTime > 0) return;

    if (this.stageRuleMode === 'siege_towers') {
      this.ruleModeDirectorTimer -= dt;
      if (this.ruleModeDirectorTimer <= 0 && this.towersSpawned < this.towersTotal && this.time < this.stage.duration - 4.0) {
        this.ruleModeDirectorTimer = 7.6;
        const idx = this.towersSpawned++;
        const xs = this.towersTotal === 3 ? [ROAD_LEFT + 78, ROAD_RIGHT - 78, ROAD_CENTER] : [ROAD_LEFT + 82, ROAD_RIGHT - 82];
        const ys = [235, 270, 215];
        const kinds: readonly ('mg' | 'flame' | 'laser')[] = ['mg', 'flame', 'laser'];
        const tx = xs[idx % xs.length];
        const anchorY = ys[idx % ys.length];
        const tKind = kinds[(this.stage.id + idx) % kinds.length];
        const towerHp = Math.max(85, Math.round(this.stage.summonHp * 2.2 * this.tuners.monsterHpMult));
        this.spawnRoadObstacle('enemy_tower', tx, -52, 58, 58, 34, 0, 165, 0, 2, towerHp, tKind, anchorY);
        this.events.push('GATE_UPGRADED', tx, 130, 0, true, 'mecha', tKind === 'laser' ? '敌方激光碉堡部署!' : tKind === 'flame' ? '敌方喷火碉堡部署!' : '敌方机枪碉堡部署!');
      }
    } else if (this.stageRuleMode === 'narrow_bridge') {
      this.ruleModeDirectorTimer -= dt;
      if (this.ruleModeDirectorTimer <= 0 && this.time < this.stage.duration - 2.6) {
        this.ruleModeDirectorTimer = 5.4;
        const barrelHp = Math.max(18, Math.round(this.getMetaBaseDamage() * 2.0));
        const coinUnit = Math.max(3, Math.round(this.getStageCoinUnit() * 1.4));
        const bx = ROAD_CENTER + (this.rng.nextFloat() < 0.5 ? -36 : 36);
        this.spawnRoadObstacle('explosive_barrel', bx, -42, 36, 40, 22, 0, 112, coinUnit * 2, 2, barrelHp);
      }
    } else if (this.stageRuleMode === 'open_plaza') {
      this.ruleModeDirectorTimer -= dt;
      if (this.ruleModeDirectorTimer <= 0 && this.time < this.stage.duration - 2.6) {
        this.ruleModeDirectorTimer = 3.8;
        const baseHp = Math.max(20, this.stage.summonHp * 0.85);
        const flankType: MonsterId = this.stage.id >= 25 ? 'monkey_imp' : 'beetle';
        this.spawnMonster(flankType, 0, baseHp, -72, -18);
        this.spawnMonster(flankType, 1, baseHp, 72, -18);
      }
    }
  }

  private updateRoadObstacles(dt: number): void {
    for (let i = 0; i < this.obstacles.length; i++) {
      const ob = this.obstacles[i];
      if (!ob.active) continue;
      if (ob.kind === 'enemy_tower') {
        if (ob.hitFlash > 0) ob.hitFlash = Math.max(0, ob.hitFlash - dt);
        if (ob.y < ob.anchorY) {
          ob.y = Math.min(ob.anchorY, ob.y + ob.vy * dt);
        } else {
          ob.rot = Math.atan2(this.squadY - ob.y, this.squadX - ob.x);
          ob.fireTimer -= dt;
          if (ob.fireTimer <= 0) {
            ob.fireTimer = ob.towerKind === 'laser' ? 3.2 : 2.55;
            if (ob.towerKind === 'laser') {
              this.spawnEnemyHazard('laser_col', ob.x, 420, 38, 0, 1, 0.95, 0.34);
            } else if (ob.towerKind === 'flame') {
              for (let k = -1; k <= 1; k++) {
                const ang = Math.atan2(this.squadY - ob.y, this.squadX - ob.x) + k * 0.24;
                this.fireBossProjectile(ob.x, ob.y + 18, ob.x + Math.cos(ang) * 200, ob.y + 18 + Math.sin(ang) * 200, 210, 8, 0, 'heavy', 1, 0, 0, true);
              }
            } else {
              for (let k = -1; k <= 1; k++) {
                const ang = Math.atan2(this.squadY - ob.y, this.squadX - ob.x) + k * 0.16;
                this.fireBossProjectile(ob.x, ob.y + 18, ob.x + Math.cos(ang) * 200, ob.y + 18 + Math.sin(ang) * 200, 235, 7, 0, 'orb', 1, 0, 0, true);
              }
            }
          }
        }
        continue;
      }

      ob.y += ob.vy * dt;
      ob.x += ob.vx * dt;
      if (ob.kind === 'saw_blade') {
        ob.rot += dt * 11.5;
        if (ob.x < ROAD_LEFT + ob.radius + 6) {
          ob.x = ROAD_LEFT + ob.radius + 6;
          ob.vx = Math.abs(ob.vx);
        } else if (ob.x > ROAD_RIGHT - ob.radius - 6) {
          ob.x = ROAD_RIGHT - ob.radius - 6;
          ob.vx = -Math.abs(ob.vx);
        }
      }

      if (ob.y > PLAYFIELD_H + 64) {
        ob.active = false;
        continue;
      }

      // Check squad pickups / collisions
      if (ob.kind === 'coin_orb') {
        const dx = this.squadX - ob.x;
        const dy = this.squadY - ob.y;
        const hitR = ob.radius + 36;
        if (dx * dx + dy * dy <= hitR * hitR) {
          ob.active = false;
          const gain = Math.max(2, Math.round(ob.value * this.lineupSynergy.coinMult));
          this.runCoins += gain;
          this.addUltCharge(3.0, true);
          this.events.push('COIN_PICKUP', ob.x, ob.y, gain, false, 'caishen');
        }
        continue;
      }

      if (ob.hitFlash > 0) ob.hitFlash = Math.max(0, ob.hitFlash - dt);
      if (ob.kind === 'boost_pad') {
        if (Math.abs(this.squadX - ob.x) <= ob.w * 0.5 + 28 && Math.abs(this.squadY - ob.y) <= ob.h * 0.5 + 26) {
          ob.active = false;
          this.boostPadTimer = Math.max(this.boostPadTimer, 2.8);
          this.runCoins += Math.max(3, ob.value);
          this.addUltCharge(8, true);
          this.events.push('GATE_UPGRADED', ob.x, ob.y, 0, true, 'dj', '过障加速 · 射速+35%!');
        }
        continue;
      }

      if (ob.kind === 'turret_pad') {
        if (Math.abs(this.squadX - ob.x) <= ob.w * 0.5 + 28 && Math.abs(this.squadY - ob.y) <= ob.h * 0.5 + 26) {
          ob.active = false;
          this.standeeTurretTimer = Math.max(this.standeeTurretTimer, 4.4);
          this.standeeTurretFireAcc = 0;
          this.runCoins += Math.max(3, ob.value);
          this.addUltCharge(9, true);
          this.events.push('GATE_UPGRADED', ob.x, ob.y, 0, true, 'dj', '流动立牌部署 · 双侧机关炮 4.4s!');
        }
        continue;
      }

      if (ob.kind === 'explosive_barrel') {
        // Players can either shoot to detonate OR bump-kick it to detonate safely into the wave!
        const dx = this.squadX - ob.x;
        const dy = this.squadY - ob.y;
        const hitR = ob.radius + 26;
        if (dx * dx + dy * dy <= hitR * hitR) {
          this.detonateExplosiveBarrel(ob, 0);
        }
        continue;
      }

      // Lethal obstacle hit check (barricade / saw_blade) -> Option A: shield first, else -1 frog + shatter + 0.9s invuln!
      const hitObstacle =
        ob.kind === 'barricade'
          ? Math.abs(this.squadX - ob.x) <= ob.w * 0.5 + 16 && Math.abs(this.squadY - ob.y) <= ob.h * 0.5 + 18
          : (this.squadX - ob.x) * (this.squadX - ob.x) + (this.squadY - ob.y) * (this.squadY - ob.y) <=
            (ob.radius + 18) * (ob.radius + 18);

      if (hitObstacle) {
        ob.active = false;
        this.events.push('EXPLOSION', ob.x, ob.y, 44, false, 'basic');
        this.damageSquad(ob.x, ob.y, 1);
        this.invulnTimer = Math.max(this.invulnTimer, 0.9);
        continue;
      }

      // Clean Perfect Dodge reward when barricade scrolls cleanly past squad!
      if (!ob.passed && ob.kind === 'barricade' && ob.y > this.squadY + 34) {
        ob.passed = true;
        this.perfectDodges++;
        const bonus = Math.max(4, Math.round(ob.value * this.lineupSynergy.coinMult));
        this.runCoins += bonus;
        this.addUltCharge(4.5, true);
        this.events.push('COIN_PICKUP', this.squadX, this.squadY - 26, bonus, true, 'angel', '完美过障!');
      }
    }
  }

  /**
   * Pos 6 Finale: Giant Golden Vault Chest Smash (Option A)!
   * Zero lethal attacks — 8.5s pure jackpot pinata where smashing HP showers massive coin bursts and finishes with Victory!
   */
  private updateFunVaultChest(dt: number): void {
    const vc = this.funVaultChest;
    if (!vc.active) return;
    if (vc.hitFlash > 0) vc.hitFlash = Math.max(0, vc.hitFlash - dt);
    if (vc.y < 185) {
      vc.y = Math.min(185, vc.y + 190 * dt);
    }
    vc.timer = Math.max(0, vc.timer - dt);
    if (vc.hp <= 0 || vc.timer <= 0) {
      const dmgRatio = Math.max(0.25, Math.min(1, 1 - vc.hp / Math.max(1, vc.maxHp)));
      const payout = Math.max(25, Math.round(this.stage.clearBonus * (0.45 + 0.75 * dmgRatio)));
      vc.bonusCoins += payout;
      this.runCoins += payout;
      vc.active = false;
      vc.cracked = true;
      this.events.push('ULT_IMPACT', vc.x, vc.y, 3, true, 'caishen', '黄金大宝箱爆裂!');
      this.events.push('COIN_PICKUP', vc.x, vc.y, payout, true, 'caishen');
      this.events.push('GATE_UPGRADED', vc.x, vc.y - 24, payout, true, 'caishen', `宝箱大爆金 +${payout}币!`);
      this.bossVictoryDelayTimer = 0.75;
    }
  }

  /**
   * 6 Spectacular Physical Super-Weapon Evolutions (benchmark: 向僵尸开炮 / 弹壳特攻队)!
   * Every synthesized 2-in-1 Combo Evo actively transforms battlefield visuals & output!
   */
  private updateSuperWeaponEvos(dt: number): void {
    if (this.activeSuperEvos.length === 0) return;
    const baseAtk = this.getMetaBaseDamage() * this.getInRunDmgMult(true) * this.tuners.playerDmgMult;
    const hasTargets = this.boss.active || this.funVaultChest.active || this.monsters.some((m) => m.active && m.hp > 0);
    if (!hasTargets) return;

    for (let i = 0; i < this.activeSuperEvos.length; i++) {
      const evoId = this.activeSuperEvos[i];
      this.superEvoTimers[evoId] -= dt;
      if (this.superEvoTimers[evoId] > 0) continue;

      if (evoId === 'blizzard') {
        this.superEvoTimers.blizzard = 3.0;
        const burstDmg = baseAtk * 2.1;
        this.events.push('FROST_RING', ROAD_CENTER, 320, 140, true, 'astro');
        const mobs = this.monsters.filter((m) => m.active && m.hp > 0 && m.y > 20).sort((a, b) => b.y - a.y);
        for (let k = 0; k < 3; k++) {
          const ic = this.allocUltEntity();
          if (!ic) break;
          ic.kind = 'icicle_drop';
          if (this.boss.active && k === 0) {
            ic.targetBoss = true;
            ic.targetX = this.boss.x;
            ic.targetY = this.boss.y;
          } else if (mobs.length > 0) {
            const tm = mobs[k % mobs.length];
            ic.targetBoss = false;
            ic.targetX = tm.x;
            ic.targetY = tm.y;
          } else {
            ic.targetBoss = false;
            ic.targetX = ROAD_LEFT + 70 + k * 105;
            ic.targetY = 260;
          }
          ic.x = ic.targetX;
          ic.y = ic.targetY - 220;
          ic.vy = 620;
          ic.radius = 64;
          ic.maxRadius = 64;
          ic.timer = 0.24;
          ic.maxTimer = 0.24;
          ic.delay = k * 0.1;
          ic.dmg = burstDmg;
          ic.bossDmg = burstDmg * 0.85;
        }
      } else if (evoId === 'thunder_lance') {
        this.superEvoTimers.thunder_lance = 2.4;
        const boltDmg = baseAtk * 2.45;
        const targets = this.monsters.filter((m) => m.active && m.hp > 0 && m.y > 10).sort((a, b) => b.hp - a.hp);
        let prevX = this.squadX;
        let prevY = this.squadY - 28;
        if (this.boss.active && this.boss.hp > 0) {
          this.events.push('CHAIN_ARC', prevX, prevY, 0, true, 'wizard', '', this.boss.x, this.boss.y);
          this.applyBossDamage(boltDmg * 1.15);
          this.events.push('ENTITY_DAMAGED', this.boss.x, this.boss.y, Math.round(boltDmg * 1.15), true, 'wizard');
          prevX = this.boss.x;
          prevY = this.boss.y;
        }
        const maxChain = Math.min(5, targets.length);
        for (let k = 0; k < maxChain; k++) {
          const tm = targets[k];
          this.events.push('CHAIN_ARC', prevX, prevY, 0, true, 'wizard', '', tm.x, tm.y);
          this.applyBulletHitEffects(tm, boltDmg, true, 'wizard', true);
          prevX = tm.x;
          prevY = tm.y;
        }
      } else if (evoId === 'bullet_storm') {
        this.superEvoTimers.bullet_storm = 2.6;
        const orbDmg = baseAtk * 1.25;
        for (let k = 0; k < 6; k++) {
          const b = this.allocBullet();
          if (!b) break;
          const ang = -0.58 + (k / 5) * 1.16;
          b.kind = 'neko_astro';
          b.isSpread = false;
          b.x = this.squadX + (k - 2.5) * 12;
          b.y = this.squadY - 22;
          b.vx = Math.sin(ang) * 620;
          b.vy = -Math.cos(ang) * 620;
          b.dmg = orbDmg;
          b.gateEnergy = orbDmg * 0.4;
          b.pierce = 1;
          b.bouncesLeft = 4;
          b.isCrit = true;
          b.radius = 8;
        }
      } else if (evoId === 'egg_cyclone') {
        this.superEvoTimers.egg_cyclone = 2.8;
        const ringDmg = baseAtk * 1.85;
        this.events.push('AOE_RING', this.squadX, this.squadY, 138, true, 'basic');
        for (const m of this.monsters) {
          if (!m.active || m.hp <= 0) continue;
          const dx = m.x - this.squadX;
          const dy = m.y - this.squadY;
          if (dx * dx + dy * dy <= 165 * 165) {
            m.laughTimer = Math.max(m.laughTimer, 2.2);
            this.applyBulletHitEffects(m, ringDmg, false, 'basic', true);
          }
        }
      } else if (evoId === 'tape_silence') {
        this.superEvoTimers.tape_silence = 4.8;
        const slamDmg = baseAtk * 2.6;
        let tx = ROAD_CENTER;
        let ty = 260;
        if (this.boss.active && this.boss.hp > 0) {
          tx = this.boss.x;
          ty = this.boss.y;
          this.bossSilenceTimer = Math.max(this.bossSilenceTimer, 1.8);
          this.applyBossDamage(slamDmg);
          this.events.push('ENTITY_DAMAGED', tx, ty, Math.round(slamDmg), true, 'agent');
        } else {
          const front = this.monsters.filter((m) => m.active && m.hp > 0).sort((a, b) => b.y - a.y)[0];
          if (front) {
            tx = front.x;
            ty = front.y;
          }
        }
        this.events.push('AOE_RING', tx, ty, 110, true, 'agent');
        for (const m of this.monsters) {
          if (!m.active || m.hp <= 0) continue;
          const dx = m.x - tx;
          const dy = m.y - ty;
          if (dx * dx + dy * dy <= 110 * 110) {
            this.applyBulletHitEffects(m, slamDmg * 0.9, true, 'agent', true);
          }
        }
      } else if (evoId === 'immortal_legion') {
        this.superEvoTimers.immortal_legion = 3.4;
        const burnDps = baseAtk * 1.45;
        const target = this.boss.active && this.boss.hp > 0
          ? { x: this.boss.x, y: this.boss.y }
          : this.monsters.filter((m) => m.active && m.hp > 0 && m.y > 40).sort((a, b) => b.y - a.y)[0] ?? {
              x: ROAD_CENTER,
              y: 280
            };
        for (const cz of this.chiliZones) {
          if (!cz.active) {
            cz.active = true;
            cz.x = target.x;
            cz.y = target.y;
            cz.radius = 66;
            cz.timer = 2.6;
            cz.maxTimer = 2.6;
            cz.dps = burnDps;
            cz.tickAcc = 0;
            break;
          }
        }
        this.events.push('EXPLOSION', target.x, target.y, 68, true, 'chef');
      } else if (evoId === 'balloon_chariot') {
        this.superEvoTimers.balloon_chariot = 5.0;
        const ch = this.allocUltEntity();
        if (ch) {
          // Pick densest monster column (or Boss X) to bulldoze straight up the road!
          let laneX = ROAD_CENTER;
          if (this.boss.active && this.boss.hp > 0) {
            laneX = this.boss.x;
          } else {
            let bestCount = -1;
            const cols = [ROAD_LEFT + 70, ROAD_CENTER, ROAD_RIGHT - 70];
            for (const cx of cols) {
              let cnt = 0;
              for (const m of this.monsters) {
                if (m.active && m.hp > 0 && Math.abs(m.x - cx) <= 64) cnt++;
              }
              if (cnt > bestCount) {
                bestCount = cnt;
                laneX = cx;
              }
            }
          }
          ch.kind = 'balloon_chariot';
          ch.x = laneX;
          ch.y = PLAYFIELD_H + 34;
          ch.vx = 0;
          ch.vy = -560;
          ch.radius = 46;
          ch.maxRadius = 46;
          ch.timer = 2.0;
          ch.maxTimer = 2.0;
          ch.tickCooldown = 0;
          ch.dmg = baseAtk * 3.6;
          ch.bossDmg = baseAtk * 3.1;
          ch.hitBoss = false;
          this.events.push('GATE_UPGRADED', laneX, SQUAD_Y - 10, 0, true, 'caishen', '流动气球车冲锋!');
        }
      } else if (evoId === 'lunar_tide') {
        this.superEvoTimers.lunar_tide = 6.0;
        const moon = this.allocUltEntity();
        if (moon) {
          const leadMob = this.monsters.filter((m) => m.active && m.hp > 0 && m.y > 50).sort((a, b) => b.y - a.y)[0];
          const mx = leadMob ? leadMob.x : this.boss.active ? this.boss.x : ROAD_CENTER;
          const my = leadMob ? Math.max(180, Math.min(460, leadMob.y)) : this.boss.active ? this.boss.y : 280;
          moon.kind = 'lunar_tide';
          moon.x = mx;
          moon.y = my;
          moon.vx = 0;
          moon.vy = 0;
          moon.radius = 160;
          moon.maxRadius = 160;
          moon.timer = 2.0;
          moon.maxTimer = 2.0;
          moon.tickCooldown = 0.1;
          moon.dmg = baseAtk * 4.2;
          moon.bossDmg = baseAtk * 3.0;
          this.events.push('FROST_RING', mx, my, 120, true, 'astro');
        }
      }
    }
  }

  private spawnTimelineEvents(): void {
    const evs = this.stage.events;
    if (this.stageRuleMode === 'boss_rush') {
      // Zero trash waves on Boss Rush — launch Boss #1 immediately after opening beat!
      this.nextEventIdx = evs.length;
      if (!this.boss.active && this.bossSpawnTime === 0 && this.time >= 0.65 && this.bossRushQueue.length > 0) {
        // Opening Boss-Rush Tactical Supply (compensates for zero pre-Boss gates!)
        if (this.totalFrogCount < 8) {
          this.addFrogs('basic', Math.min(4, 8 - this.totalFrogCount), true);
        }
        this.shieldCharges = Math.min(this.getMaxShields(), this.shieldCharges + 1);
        this.ultCharge = Math.max(this.ultCharge, 75);
        this.runAtkMult += 0.25;
        this.rollRogueDraftChoices();
        const hpScale = this.bossRushTotal >= 3 ? 0.26 : 0.34;
        this.spawnBossById(this.bossRushQueue[0], hpScale, 2);
      }
      return;
    }
    const mapLane = (ln: 0 | 1): 0 | 1 => (this.laneMirror ? (ln === 0 ? 1 : 0) : ln);
    while ((!this.boss.active || this.isBountyMode) && this.nextEventIdx < evs.length && this.time >= evs[this.nextEventIdx].timeSec) {
      const ev = evs[this.nextEventIdx++];
      if (ev.type === 'monsters') {
        const effLane = mapLane(ev.lane);
        for (let i = 0; i < ev.count; i++) {
          const spread = ev.count > 1 ? ((i % 3) - 1) * 28 : 0;
          this.spawnMonster(ev.monsterId, effLane, ev.exactHp, spread, -32 - i * ev.spacingY);
        }
      } else if (ev.type === 'gate_pair') {
        for (let pi = 0; pi < this.gatePairs.length; pi++) {
          const gp = this.gatePairs[pi];
          if (!gp.active) {
            gp.active = true;
            gp.y = -52;
            const leftSpec = this.laneMirror ? ev.right : ev.left;
            const rightSpec = this.laneMirror ? ev.left : ev.right;
            this.configureGate(gp.gates[0], 0, leftSpec);
            this.configureGate(gp.gates[1], 1, rightSpec);
            this.updateGatePairLayout(gp, pi);
            break;
          }
        }
      } else if (ev.type === 'barrel') {
        const effLane = mapLane(ev.lane);
        for (const br of this.barrels) {
          if (!br.active) {
            const hp = Math.max(10, Math.round(ev.hp * this.tuners.monsterHpMult));
            br.active = true;
            br.lane = effLane;
            br.x = this.laneCenterX(effLane);
            br.y = -55;
            br.radius = 25;
            br.hp = hp;
            br.maxHp = hp;
            br.isTrial =
              ev.reward.type === 'trial_hero' && !this.save.heroes[ev.reward.heroId]?.unlocked;
            br.reward = ev.reward;
            br.hitFlash = 0;
            break;
          }
        }
        if (ev.guard) {
          for (let i = 0; i < ev.guard.count; i++) {
            const spread = ev.guard.count > 1 ? (i - 0.5) * 34 : 0;
            this.spawnMonster(ev.guard.monsterId, effLane, ev.guard.exactHp, spread, -4 - i * 26);
          }
        }
      } else if (ev.type === 'hazard') {
        const effLane = mapLane(ev.lane);
        const hz = this.allocHazard();
        hz.active = true;
        hz.kind = ev.kind;
        hz.lane = effLane;
        hz.x = this.laneCenterX(effLane);
        hz.triggered = false;
        if (ev.kind === 'lava_geyser') {
          hz.y = Math.max(230, Math.min(680, this.squadY - 85));
          hz.radius = 44;
          hz.timer = 1.1;
          hz.maxTimer = 1.1;
        } else {
          hz.y = -24;
          hz.radius = 36;
          hz.timer = 8.0;
          hz.maxTimer = 8.0;
        }
      }
    }

    // Dynamic Mid-Stage Random Encounter Director (44% stage progress): 5 exciting per-run twists!
    if (
      !this.isBountyMode &&
      this.stage.id < 9000 &&
      !this.boss.active &&
      !this.midEventTriggered &&
      this.time >= this.stage.duration * 0.44
    ) {
      this.midEventTriggered = true;
      const roll = Math.floor(this.rng.nextFloat() * 5);
      const baseHp = Math.max(25, this.stage.summonHp);
      if (roll === 0) {
        this.midEventBannerText = '突发事件 · 财迷仓鼠集体翘班狂奔!';
        for (let i = 0; i < 6; i++) {
          this.spawnMonster('golden_thief', (i % 2) as 0 | 1, baseHp * 0.95, (i - 2.5) * 24, -22 - i * 22);
        }
      } else if (roll === 1) {
        this.midEventBannerText = '突发事件 · 狂暴野狗红线碰瓷冲锋!';
        for (let i = 0; i < 6; i++) {
          this.spawnMonster(i % 2 === 0 ? 'beetle' : 'monkey_imp', (i % 2) as 0 | 1, baseHp * 1.15, (i - 2.5) * 26, -24 - i * 22);
        }
      } else if (roll === 2) {
        this.midEventBannerText = '突发事件 · 铁钳盾兵路边拦车!';
        this.spawnMonster('crab', 0, baseHp * 2.15, -20, -30);
        this.spawnMonster('crab', 1, baseHp * 2.15, 20, -30);
        this.spawnMonster(this.stage.id >= 12 ? 'twin_shield_cart' : 'crab', 0, baseHp * 2.0, 26, -64);
      } else if (roll === 3) {
        this.midEventBannerText = '突发事件 · 静音弹幕大联欢!';
        for (let i = 0; i < 6; i++) {
          this.spawnMonster(i % 2 === 0 ? 'void_cultist' : 'shroom', (i % 2) as 0 | 1, baseHp * 1.1, (i - 2.5) * 28, -26 - i * 22);
        }
      } else {
        this.midEventBannerText = '突发事件 · 物业巡逻手滑掉了脆萝卜罐头!';
        for (const br of this.barrels) {
          if (!br.active) {
            br.active = true;
            br.lane = this.rng.nextFloat() < 0.5 ? 0 : 1;
            br.x = this.laneCenterX(br.lane);
            br.y = -48;
            br.radius = 25;
            br.hp = Math.max(20, Math.round(baseHp * 2.2));
            br.maxHp = br.hp;
            br.isTrial = false;
            br.reward = { type: 'atk', value: 25, label: '空投攻击+25%' };
            br.hitFlash = 0;
            break;
          }
        }
      }
      this.midEventBannerTimer = 2.6;
      this.events.push('GATE_UPGRADED', ROAD_CENTER, 160, 0, true, 'angel', this.midEventBannerText);
    }

    const cycleMeta = getStageCycleMeta(this.stage.id);
    const shouldSpawnBoss =
      this.stageRuleMode === 'timed_survival'
        ? false
        : this.isBountyMode
          ? !this.boss.active && this.bossSpawnTime === 0 && this.time >= 0.8
          : !this.boss.active && !this.funVaultChest.active && this.bossSpawnTime === 0 && this.time >= this.stage.duration;

    if (shouldSpawnBoss && cycleMeta.isVaultFinale && !this.isBountyMode) {
      // Pos 6 Fun Obstacle Finale (Option A): Giant Golden Vault Chest Pinata instead of regular Boss!
      this.bossSpawnTime = this.time;
      const vc = this.funVaultChest;
      const chestHp = Math.max(550, Math.round(this.stage.bossHp * 0.72 * this.tuners.bossHpMult));
      vc.active = true;
      vc.x = ROAD_CENTER;
      vc.y = -60;
      vc.hp = chestHp;
      vc.maxHp = chestHp;
      vc.timer = 8.5;
      vc.maxTimer = 8.5;
      vc.bonusCoins = 0;
      vc.hitFlash = 0;
      vc.cracked = false;
      for (const ob of this.obstacles) {
        if (ob.kind === 'barricade' || ob.kind === 'saw_blade' || ob.kind === 'enemy_tower') ob.active = false;
      }
      this.midEventBannerText = '终点黄金大宝箱降临！8.5秒全火力狂轰爆金！';
      this.midEventBannerTimer = 2.6;
      this.events.push('GATE_UPGRADED', ROAD_CENTER, 175, 0, true, 'caishen', '终点黄金大宝箱！狂轰爆金！');
    } else if (shouldSpawnBoss) {
      this.spawnBossById(this.stage.bossId, 1.0);
    }
  }

  private spawnBossById(bossId: BossId, rushHpMult = 1.0, maxPhasesCap?: 1 | 2 | 3 | 4): void {
    const cycleMeta = getStageCycleMeta(this.stage.id);
    if (this.bossSpawnTime === 0) {
      this.bossSpawnTime = this.time;
      this.bossEntryDps = this.estimateSingleTargetDps();
    }
    const bCfg = ConfigRegistry.bundle.bosses[bossId] ?? ConfigRegistry.bundle.bosses[this.stage.bossId];
    const chapter = this.isBountyMode
      ? Math.max(1, Math.min(30, this.stage.id - 9100))
      : Math.max(
          1,
          Math.min(30, Math.ceil((this.stage.id >= 9000 ? this.save.unlockedStage : this.stage.id) / 10))
        );
    const isDark = bCfg.bossTier === 'dark_hero';
    const sId = this.stage.id;
    const baseBossBoost =
      sId === 1
        ? 0.80
        : sId === 2
          ? 1.15
          : sId === 3
            ? 1.38
            : sId <= 10
              ? 1.55 + (sId - 3) * 0.16
              : sId <= 50
                ? 2.67 + (sId - 10) * 0.026
                : sId <= 100
                  ? 3.85 + (sId - 50) * 0.008
                  : sId <= 200
                    ? 4.25 - (sId - 100) * 0.010
                    : 3.25 - (sId - 200) * 0.010;
    const cycleBossMult = this.isBountyMode || sId >= 9000 ? 1.0 : cycleMeta.bossMult;
    const bossTankBoost = this.isBountyMode ? 1.0 : baseBossBoost * cycleBossMult * (isDark && sId >= 5 ? 1.14 : 1.0) * rushHpMult;
    const hp = this.isBountyMode
      ? 999_999_999
      : Math.max(100, Math.round(this.stage.bossHp * this.tuners.bossHpMult * bossTankBoost));
    if (!this.isBountyMode) {
      this.bossSpeechText = getBossSpeciesQuip(bCfg.id, 'intro');
      this.bossSpeechTimer = 2.7;
    }
    const baseWeave = bCfg.bossTier === 'dark_hero' ? 96 : 82;
    const stageBoost = Math.min(26, Math.floor((this.isBountyMode ? this.save.unlockedStage : this.stage.id) * 0.22));
    const weaveSpd = Math.min(126, baseWeave + stageBoost);
    const targetY = this.isBountyMode ? 148 : 155;
    let computedMaxPhases: 1 | 2 | 3 | 4 = this.isBountyMode
      ? 4
      : this.stage.id === 1
        ? 1
        : bCfg.maxPhases === 4
          ? 4
          : bCfg.maxPhases === 1
            ? 1
            : chapter >= 11 && isDark
              ? (Math.max(3, bCfg.maxPhases) as 1 | 2 | 3 | 4)
              : bCfg.maxPhases;
    if (maxPhasesCap !== undefined && computedMaxPhases > maxPhasesCap) {
      computedMaxPhases = maxPhasesCap;
    }
    for (const ob of this.obstacles) {
      if (ob.kind === 'barricade' || ob.kind === 'saw_blade' || ob.kind === 'enemy_tower') ob.active = false;
    }
    for (const eh of this.enemyHazards) eh.active = false;
    this.bossEntered = false;
    this.bossMarchY = targetY;
    this.bossPhase = 1;
    this.boss.active = true;
    this.boss.id = this.nextEntityId++;
    this.boss.bossId = bCfg.id;
    this.boss.name =
      this.stageRuleMode === 'boss_rush'
        ? `[${this.bossRushIndex + 1}/${this.bossRushTotal}] ${bCfg.name}`
        : this.isBountyMode
          ? `LV.${chapter} ${bCfg.name}`
          : bCfg.name;
    this.boss.x = ROAD_CENTER;
    this.boss.y = -85;
    this.boss.targetY = targetY;
    this.boss.vx = (this.rng.nextFloat() < 0.5 ? -1 : 1) * weaveSpd;
    this.boss.hp = hp;
    this.boss.maxHp = hp;
    this.boss.speed = this.isBountyMode ? 0 : bCfg.speed;
    this.boss.radius = bCfg.radius;
    this.boss.enraged = false;
    this.boss.hitFlash = 0;
    this.boss.burnTimer = 0;
    this.boss.chillTimer = 0;
    this.boss.summonTimer = bCfg.summonInterval;
    this.boss.attackTimer = this.isBountyMode ? 1.15 : Math.min(1.25, bCfg.attackInterval);
    this.boss.telegraphTimer = 0;
    this.boss.aimX = this.squadX;
    this.boss.aimY = this.squadY;
    this.boss.attackCycle = 0;
    this.boss.bountyPhase = 1;
    this.boss.phaseArmorTimer = 0;
    this.boss.phaseLocksTriggered = 0;
    this.boss.maxPhases = computedMaxPhases;
    this.boss.weakShieldHp = 0;
    this.boss.weakShieldMaxHp = 0;
    this.boss.weakShieldTimer = 0;
    this.boss.stunVulnerabilityTimer = 0;
    this.boss.demonTier = chapter;
    this.events.push('BOSS_WARNING', ROAD_CENTER, targetY, hp);
  }

  private allocBullet(): BulletSlot | null {
    for (const b of this.bullets) {
      if (!b.active) {
        b.active = true;
        b.ascTier = this.currentFireAscTier;
        b.hitCount = 0;
        b.returning = false;
        b.homing = false;
        b.vortexPull = false;
        this.activeBulletCount++;
        return b;
      }
    }
    return null;
  }

  private freeBullet(b: BulletSlot): void {
    if (b.active) {
      b.active = false;
      this.activeBulletCount--;
    }
  }

  private bulletAlreadyHit(b: BulletSlot, entityId: number): boolean {
    for (let i = 0; i < b.hitCount; i++) {
      if (b.hitIds[i] === entityId) return true;
    }
    return false;
  }

  private recordBulletHit(b: BulletSlot, entityId: number): void {
    if (b.hitCount < b.hitIds.length) {
      b.hitIds[b.hitCount++] = entityId;
    }
  }

  private fireFrog(frog: FrogActor, baseDmg: number, overloadMult: number): void {
    const cfg = ConfigRegistry.bundle.heroes[frog.type];
    const heroLv = this.save.heroes[frog.type]?.level || 1;
    const ascDef = getHeroTierDef(heroLv);
    this.currentFireAscTier = ascDef.tier;
    const fx = this.squadX + frog.offsetX;
    const fy = this.squadY + frog.offsetY - 14;
    const inRunDmg = this.getInRunDmgMult(frog.type !== 'basic');
    const dmgScale = inRunDmg * overloadMult * getSquadFormationDpsFactor(this.frogs.length) * this.tuners.playerDmgMult;
    const rawDmg = baseDmg * getHeroDamageMult(this.save, frog.type) * getFrogTierDmgMult(frog.tier) * dmgScale;
    frog.recoil = 1.0;
    this.events.push('HERO_FIRED', fx, fy, 0, false, frog.type);

    // Equivalent gate energy per shot is normalized across single-shot sniper vs multi-pellet heroes!
    const effAtk = this.softCapMult(this.runAtkMult);
    const shotGateEnergy = baseDmg * effAtk * overloadMult * this.lineupSynergy.gateEnergyMult;
    const extraPierce = this.bonusPierce + (hasComboEvo(this.pickedSkills, 'blizzard') ? 2 : 0);
    const bounces = this.bonusBounces;
    const cc = Math.min(0.95, cfg.critChance + this.critBonus + ascDef.critBonus);

    if (frog.type === 'angel') {
      const step = cfg.spreadAngle;
      for (let i = -1; i <= 1; i++) {
        const b = this.allocBullet();
        if (!b) break;
        const ang = i * step;
        const isCrit = cc > 0 && this.rng.nextFloat() < cc;
        b.kind = 'angel';
        b.isSpread = false;
        b.x = fx;
        b.y = fy;
        b.vx = Math.sin(ang) * 560;
        b.vy = -Math.cos(ang) * 560;
        b.dmg = isCrit ? rawDmg * cfg.critMult : rawDmg;
        b.gateEnergy = shotGateEnergy * 0.42;
        b.pierce = Math.min(12, 1 + extraPierce);
        b.bouncesLeft = bounces;
        b.isCrit = isCrit;
        b.radius = 6;
      }
    } else if (frog.type === 'devil') {
      const b = this.allocBullet();
      if (!b) return;
      const isCrit = cc > 0 && this.rng.nextFloat() < cc;
      b.kind = 'devil';
      b.isSpread = false;
      b.x = fx;
      b.y = fy;
      b.vx = 0;
      b.vy = -540;
      b.dmg = isCrit ? rawDmg * cfg.critMult : rawDmg;
      b.gateEnergy = shotGateEnergy * 1.45;
      b.pierce = Math.min(12, cfg.pierce + extraPierce);
      b.bouncesLeft = bounces;
      b.isCrit = isCrit;
      b.radius = 9;
    } else if (frog.type === 'wukong') {
      const b = this.allocBullet();
      if (!b) return;
      const isCrit = cc > 0 && this.rng.nextFloat() < cc;
      b.kind = 'wukong';
      b.isSpread = false;
      b.x = fx;
      b.y = fy;
      b.vx = 0;
      b.vy = -575;
      b.dmg = isCrit ? rawDmg * cfg.critMult : rawDmg;
      b.gateEnergy = shotGateEnergy * 1.45;
      b.pierce = Math.min(12, cfg.pierce + extraPierce);
      b.bouncesLeft = bounces;
      b.isCrit = isCrit;
      b.radius = 13;
    } else if (frog.type === 'chef') {
      const b = this.allocBullet();
      if (!b) return;
      const isCrit = cc > 0 && this.rng.nextFloat() < cc;
      b.kind = 'chef';
      b.isSpread = false;
      b.x = fx;
      b.y = fy;
      b.vx = 0;
      b.vy = -510;
      b.dmg = isCrit ? rawDmg * cfg.critMult : rawDmg;
      b.gateEnergy = shotGateEnergy * 1.55;
      b.pierce = Math.min(12, cfg.pierce + extraPierce);
      b.bouncesLeft = bounces;
      b.isCrit = isCrit;
      b.radius = 9;
    } else if (frog.type === 'agent') {
      const b = this.allocBullet();
      if (!b) return;
      const isCrit = this.rng.nextFloat() < cc;
      b.kind = 'agent';
      b.isSpread = false;
      b.x = fx;
      b.y = fy;
      b.vx = 0;
      b.vy = -880;
      b.dmg = isCrit ? rawDmg * cfg.critMult : rawDmg;
      b.gateEnergy = shotGateEnergy * 1.75;
      b.pierce = Math.min(12, cfg.pierce + extraPierce);
      b.bouncesLeft = bounces;
      b.isCrit = isCrit;
      b.radius = 6;
    } else if (frog.type === 'pirate') {
      const b = this.allocBullet();
      if (!b) return;
      const isCrit = cc > 0 && this.rng.nextFloat() < cc;
      b.kind = 'pirate';
      b.isSpread = false;
      b.x = fx;
      b.y = fy;
      b.vx = 0;
      b.vy = -550;
      b.dmg = isCrit ? rawDmg * cfg.critMult : rawDmg;
      b.gateEnergy = shotGateEnergy * 1.75;
      b.pierce = Math.min(12, 1 + extraPierce);
      b.bouncesLeft = bounces;
      b.isCrit = isCrit;
      b.radius = 9;
    } else if (frog.type === 'wizard') {
      const b = this.allocBullet();
      if (!b) return;
      const isCrit = cc > 0 && this.rng.nextFloat() < cc;
      b.kind = 'wizard';
      b.isSpread = false;
      b.x = fx;
      b.y = fy;
      b.vx = 0;
      b.vy = -520;
      b.dmg = isCrit ? rawDmg * cfg.critMult : rawDmg;
      b.gateEnergy = shotGateEnergy * 1.4;
      b.pierce = Math.min(12, 1 + extraPierce);
      b.bouncesLeft = bounces;
      b.isCrit = isCrit;
      b.radius = 7;
    } else if (frog.type === 'pharaoh') {
      const b = this.allocBullet();
      if (!b) return;
      const isCrit = cc > 0 && this.rng.nextFloat() < cc;
      b.kind = 'pharaoh';
      b.isSpread = false;
      b.x = fx;
      b.y = fy;
      b.vx = 0;
      b.vy = -515;
      b.dmg = isCrit ? rawDmg * cfg.critMult : rawDmg;
      b.gateEnergy = shotGateEnergy * 1.35;
      b.pierce = Math.min(12, 6 + extraPierce);
      b.bouncesLeft = 0;
      b.isCrit = isCrit;
      b.radius = 9;
      b.returning = false;
    } else if (frog.type === 'astro') {
      const b = this.allocBullet();
      if (!b) return;
      const isCrit = cc > 0 && this.rng.nextFloat() < cc;
      b.kind = 'astro';
      b.isSpread = false;
      b.x = fx;
      b.y = fy;
      b.vx = 0;
      b.vy = -285;
      b.dmg = isCrit ? rawDmg * cfg.critMult : rawDmg;
      b.gateEnergy = shotGateEnergy * 1.65;
      b.pierce = Math.min(12, 5 + extraPierce);
      b.bouncesLeft = 0;
      b.isCrit = isCrit;
      b.radius = 10;
      b.vortexPull = true;
    } else if (frog.type === 'mecha') {
      const count = Math.max(1, cfg.pellets);
      const step = cfg.spreadAngle > 0 ? cfg.spreadAngle : 0.16;
      const start = -((count - 1) * step) / 2;
      const perPelletGate = (shotGateEnergy * 1.36) / count;
      for (let i = 0; i < count; i++) {
        const b = this.allocBullet();
        if (!b) break;
        const ang = start + i * step;
        const offsetX = count > 1 ? (i - (count - 1) * 0.5) * 10 : 0;
        const isCrit = cc > 0 && this.rng.nextFloat() < cc;
        b.kind = 'mecha';
        b.isSpread = false;
        b.x = fx + offsetX;
        b.y = fy;
        b.vx = Math.sin(ang) * 540;
        b.vy = -Math.cos(ang) * 540;
        b.dmg = isCrit ? rawDmg * cfg.critMult : rawDmg;
        b.gateEnergy = perPelletGate;
        b.pierce = Math.min(12, cfg.pierce + extraPierce);
        b.bouncesLeft = bounces;
        b.isCrit = isCrit;
        b.radius = 6;
        b.homing = true;
      }
    } else if (
      frog.type === 'caishen' ||
      frog.type === 'kungfu' ||
      frog.type === 'dj' ||
      frog.type === 'thor' ||
      frog.type === 'dino' ||
      frog.type === 'neko_astro' ||
      frog.type === 'reaper' ||
      frog.type === 'abyss_dragon' ||
      frog.type === 'cosmos_god'
    ) {
      // v5.0 9 Brand-New Heroes: bespoke multi-pellet / boomerang / homing / thunder / execute weapons!
      const count = Math.max(1, cfg.pellets);
      const step = cfg.spreadAngle > 0 ? cfg.spreadAngle : 0.16;
      const start = -((count - 1) * step) / 2;
      const perPelletGate = (shotGateEnergy * 1.42) / count;
      const spd = frog.type === 'kungfu' ? 670 : frog.type === 'thor' ? 620 : frog.type === 'reaper' ? 520 : 565;
      for (let i = 0; i < count; i++) {
        const b = this.allocBullet();
        if (!b) break;
        const ang = start + i * step;
        const offsetX = count > 1 ? (i - (count - 1) * 0.5) * 9 : 0;
        const isCrit = cc > 0 && this.rng.nextFloat() < cc;
        b.kind = frog.type;
        b.isSpread = false;
        b.x = fx + offsetX;
        b.y = fy;
        b.vx = Math.sin(ang) * spd;
        b.vy = -Math.cos(ang) * spd;
        b.dmg = isCrit ? rawDmg * cfg.critMult : rawDmg;
        b.gateEnergy = perPelletGate;
        b.pierce = Math.min(12, cfg.pierce + extraPierce);
        b.bouncesLeft = frog.type === 'neko_astro' ? bounces + 2 : frog.type === 'reaper' ? 0 : bounces;
        b.isCrit = isCrit;
        b.radius = frog.type === 'reaper' || frog.type === 'thor' || frog.type === 'abyss_dragon' || frog.type === 'cosmos_god' ? 10 : 7;
        b.homing = frog.type === 'cosmos_god';
        b.returning = false;
      }
    } else {
      const count = 1 + this.spreadLevel;
      const step = 0.14;
      const start = -((count - 1) * step) / 2;
      const mainIdx = Math.floor(count * 0.5);
      const perGateFactor = 1 / Math.pow(count, 0.72);
      for (let i = 0; i < count; i++) {
        const b = this.allocBullet();
        if (!b) break;
        const ang = start + i * step;
        const isSideSpread = i !== mainIdx;
        const isCrit = cc > 0 && this.rng.nextFloat() < cc;
        const pelletDmg = isCrit ? rawDmg * cfg.critMult : rawDmg;
        b.kind = 'basic';
        b.isSpread = isSideSpread;
        b.x = fx;
        b.y = fy;
        b.vx = Math.sin(ang) * 610;
        b.vy = -Math.cos(ang) * 610;
        b.dmg = isSideSpread ? pelletDmg * 0.5 : pelletDmg;
        b.gateEnergy = shotGateEnergy * perGateFactor;
        b.pierce = Math.min(12, cfg.pierce + extraPierce);
        b.bouncesLeft = bounces;
        b.isCrit = isCrit;
        b.radius = 5;
      }
    }
  }

  private spawnPirateShrapnel(parentBullet: BulletSlot, originX: number, originY: number, hitEntityId: number): void {
    const spokeStep = (Math.PI * 2) / 5;
    for (let k = 0; k < 5; k++) {
      const shrap = this.allocBullet();
      if (!shrap) break;
      const ang = -Math.PI * 0.5 + k * spokeStep;
      shrap.kind = 'pirate';
      shrap.isSpread = true;
      shrap.x = originX;
      shrap.y = originY;
      shrap.vx = Math.cos(ang) * 440;
      shrap.vy = Math.sin(ang) * 440;
      shrap.dmg = parentBullet.dmg * 0.38;
      shrap.gateEnergy = parentBullet.gateEnergy * 0.15;
      shrap.pierce = 1;
      shrap.bouncesLeft = 0;
      shrap.isCrit = parentBullet.isCrit;
      shrap.radius = 5;
      this.recordBulletHit(shrap, hitEntityId);
    }
    this.events.push('AOE_RING', originX, originY, 36, false, 'pirate');
  }

  private tryRedirectRicochet(b: BulletSlot, fromX: number, fromY: number): boolean {
    if (b.bouncesLeft <= 0 || b.kind === 'pharaoh' || b.vortexPull) return false;
    let bestX = 0;
    let bestY = 0;
    let found = false;
    let bestD2 = 165 * 165;

    for (const m of this.monsters) {
      if (!m.active || m.hp <= 0 || this.bulletAlreadyHit(b, m.id)) continue;
      const d2 = (m.x - fromX) ** 2 + (m.y - fromY) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestX = m.x;
        bestY = m.y;
        found = true;
      }
    }
    if (this.boss.active && this.boss.hp > 0 && !this.bulletAlreadyHit(b, this.boss.id)) {
      const d2 = (this.boss.x - fromX) ** 2 + (this.boss.y - fromY) ** 2;
      if (d2 < bestD2) {
        bestX = this.boss.x;
        bestY = this.boss.y;
        found = true;
      }
    }
    if (!found) return false;

    const dx = bestX - fromX;
    const dy = bestY - fromY;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const speed = b.homing ? 540 : 580;
    b.bouncesLeft--;
    b.pierce = 1;
    // 超武「绝对零度弹幕风」弹射零衰减，普通弹射保留 55% 伤害
    if (!hasComboEvo(this.pickedSkills, 'bullet_storm')) {
      b.dmg *= 0.55;
    }
    b.x = fromX;
    b.y = fromY;
    b.vx = (dx / len) * speed;
    b.vy = (dy / len) * speed;
    return true;
  }

  private applyBulletHitEffects(
    target: { id: number; x: number; y: number; hp: number; hitFlash: number; burnTimer: number; chillTimer: number },
    dmg: number,
    isCrit: boolean,
    kind: HeroId,
    isMonster: boolean
  ): void {
    let finalDmg = dmg;
    if (target.chillTimer > 0 && this.rogueFrostStacks > 0) {
      const blizBonus = hasComboEvo(this.pickedSkills, 'blizzard') ? 0.25 : 0;
      finalDmg *= 1 + Math.min(0.85, 0.15 * this.rogueFrostStacks + blizBonus);
    }
    if (this.gearBonuses.frostDuration > 0 || this.rogueFrostStacks > 0 || kind === 'astro' || kind === 'dj') {
      target.chillTimer = Math.max(target.chillTimer, Math.max(kind === 'astro' || kind === 'dj' ? 2.1 : 1.8, this.gearBonuses.frostDuration));
    }
    // Reaper Execute Bonus (+45% damage vs low-HP monsters < 35% HP!) with purple crescent flash
    if (isMonster && kind === 'reaper') {
      const mSlot = target as MonsterSlot;
      if (mSlot.hp < mSlot.maxHp * 0.35) {
        finalDmg *= 1.45;
        this.events.push('AOE_RING', target.x, target.y, 34, false, 'reaper');
      }
    }
    // Caishen Ingot Coin Drop Bonus on hit with visible gold coin burst!
    if (kind === 'caishen' && this.rng.nextFloat() < 0.24) {
      const cBonus = Math.max(1, Math.round(this.getStageCoinUnit() * 0.55));
      this.runCoins += cBonus;
      this.events.push('COIN_PICKUP', target.x, target.y - 8, cBonus, false, 'caishen');
    }
    // 草原尖叫大笑传染弹 (direct card OR egg_cyclone combo): 22% chance to trigger contagious belly-laugh stun!
    if (
      isMonster &&
      ((this.pickedSkills.laugh_virus || 0) > 0 || hasComboEvo(this.pickedSkills, 'egg_cyclone')) &&
      this.rng.nextFloat() < 0.22
    ) {
      const mSlot = target as MonsterSlot;
      mSlot.laughTimer = Math.max(mSlot.laughTimer || 0, 2.2);
    }

    if (isMonster) {
      this.recordLiveDamage(Math.max(0, Math.min(target.hp, finalDmg)));
      target.hp -= finalDmg;
    } else {
      this.applyBossDamage(finalDmg, kind);
    }
    target.hitFlash = 0.085;

    // v4.9.3 Fixed Overpowered Knockback: regular bullets deal ZERO backward push so monsters march into screen properly!
    // Only Wukong's heavy staff deals a subtle cooldown-gated 3.5px micro-stagger well inside the visible arena (y > 130).
    if (isMonster && kind === 'wukong') {
      const mSlot = target as MonsterSlot;
      if (mSlot.trait === 'none' && mSlot.y > 130 && mSlot.kbCooldown <= 0) {
        mSlot.y = Math.max(130, mSlot.y - 3.5);
        mSlot.kbCooldown = 0.45;
      }
    }
    this.events.push('ENTITY_DAMAGED', target.x, target.y, Math.max(1, Math.round(finalDmg)), isCrit, kind);

    const aCfg = ConfigRegistry.bundle.heroes[kind];
    const isIceHero = aCfg.aoeRadius > 0 && aCfg.burnDpsMult <= 0 && (kind === 'astro' || kind === 'thor' || kind === 'dj' || kind === 'cosmos_god');
    const frostWindMult = this.stage.affix === 'frost_wind' && isIceHero ? 1.2 : 1.0;
    const effFinalDmg = finalDmg * frostWindMult;

    if (kind === 'chef') {
      this.spawnOrRefreshChiliZone(target.x, target.y, effFinalDmg * 0.55);
    }

    const triggerThunder =
      aCfg.chainTargets > 0 ||
      hasComboEvo(this.pickedSkills, 'thunder_lance') ||
      (this.rogueThunderStacks > 0 && this.rng.nextFloat() < Math.min(0.78, 0.3 * this.rogueThunderStacks));

    if (aCfg.aoeRadius > 0 && aCfg.aoeMult > 0 && kind !== 'chef' && kind !== 'pirate') {
      const isBurnAoe = aCfg.burnDpsMult > 0;
      if (isBurnAoe) {
        target.burnTimer = Math.max(target.burnTimer, 2.4);
        this.events.push('AOE_RING', target.x, target.y, aCfg.aoeRadius, false, kind);
      } else {
        target.chillTimer = Math.max(target.chillTimer, this.hasMutator('frost_front') ? 3.0 : 2.0);
        this.events.push('FROST_RING', target.x, target.y, aCfg.aoeRadius, false, kind);
      }
      const aoeDmg = effFinalDmg * aCfg.aoeMult;
      const r2 = aCfg.aoeRadius * aCfg.aoeRadius;
      const effBossMult = this.getEffectiveBossDmgMult();
      for (const m of this.monsters) {
        if (m.active && m.id !== target.id && m.hp > 0) {
          const dx = m.x - target.x;
          const dy = m.y - target.y;
          if (dx * dx + dy * dy <= r2) {
            const mAoe = m.trait !== 'none' ? aoeDmg * effBossMult : aoeDmg;
            this.recordLiveDamage(Math.max(0, Math.min(m.hp, mAoe)));
            m.hp -= mAoe;
            m.hitFlash = 0.08;
            if (isBurnAoe) m.burnTimer = Math.max(m.burnTimer, 2.2);
            else m.chillTimer = Math.max(m.chillTimer, this.hasMutator('frost_front') ? 3.0 : 2.0);
          }
        }
      }
      if (isMonster && this.boss.active && this.boss.hp > 0 && this.boss.id !== target.id) {
        const dx = this.boss.x - target.x;
        const dy = this.boss.y - target.y;
        const br = aCfg.aoeRadius + this.boss.radius;
        if (dx * dx + dy * dy <= br * br) {
          this.applyBossDamage(aoeDmg * effBossMult);
          this.boss.hitFlash = 0.08;
          if (isBurnAoe) this.boss.burnTimer = Math.max(this.boss.burnTimer, 2.2);
          else this.boss.chillTimer = Math.max(this.boss.chillTimer, 1.8);
        }
      }
    }

    if (triggerThunder) {
      const chainCfg = aCfg.chainTargets > 0 ? aCfg : ConfigRegistry.bundle.heroes.wizard;
      const chainJumps = Math.min(7, Math.max(1, chainCfg.chainTargets));
      const arcDmg = effFinalDmg * (chainCfg.chainMult > 0 ? chainCfg.chainMult : ConfigRegistry.bundle.heroes.wizard.chainMult);
      let currX = target.x;
      let currY = target.y;
      let hitCount = 1;
      this.thunderHitIds[0] = target.id;
      const hasHitId = (id: number): boolean => {
        for (let hi = 0; hi < hitCount; hi++) {
          if (this.thunderHitIds[hi] === id) return true;
        }
        return false;
      };

      for (let jump = 0; jump < chainJumps; jump++) {
        let bestMon: MonsterSlot | null = null;
        let bestBoss = false;
        let bestD2 = 158 * 158;

        for (const m of this.monsters) {
          if (!m.active || m.hp <= 0 || hasHitId(m.id)) continue;
          const d2 = (m.x - currX) ** 2 + (m.y - currY) ** 2;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestMon = m;
          }
        }
        if (this.boss.active && this.boss.hp > 0 && !hasHitId(this.boss.id)) {
          const d2 = (this.boss.x - currX) ** 2 + (this.boss.y - currY) ** 2;
          if (d2 < bestD2) {
            bestMon = null;
            bestBoss = true;
          }
        }

        if (bestMon) {
          const monArc = bestMon.trait !== 'none' ? arcDmg * this.getEffectiveBossDmgMult() : arcDmg;
          this.recordLiveDamage(Math.max(0, Math.min(bestMon.hp, monArc)));
          bestMon.hp -= monArc;
          bestMon.hitFlash = 0.085;
          this.events.push('CHAIN_ARC', currX, currY, Math.round(monArc), false, chainCfg.id, '', bestMon.x, bestMon.y);
          currX = bestMon.x;
          currY = bestMon.y;
          if (hitCount < this.thunderHitIds.length) this.thunderHitIds[hitCount++] = bestMon.id;
        } else if (bestBoss) {
          const bossArc = isMonster ? arcDmg * this.getEffectiveBossDmgMult() : arcDmg;
          this.applyBossDamage(bossArc);
          this.boss.hitFlash = 0.085;
          this.events.push(
            'CHAIN_ARC',
            currX,
            currY,
            Math.round(bossArc),
            false,
            chainCfg.id,
            '',
            this.boss.x,
            this.boss.y
          );
          currX = this.boss.x;
          currY = this.boss.y;
          if (hitCount < this.thunderHitIds.length) this.thunderHitIds[hitCount++] = this.boss.id;
        } else {
          break;
        }
      }
    }
  }

  private chargeShootableGate(g: GateInstance, gateY: number, gateEnergy: number): void {
    g.hitFlash = 1;
    g.energyProgress += gateEnergy;
    while (g.energyProgress >= g.energyPerStep) {
      g.energyProgress -= g.energyPerStep;
      if (g.isMystery) {
        g.mysteryStepsLeft--;
        if (g.mysteryStepsLeft <= 0) {
          g.mysteryStepsLeft = 0;
          g.isMystery = false;
          g.isMaxed = true;
          g.shootable = false;
          g.energyProgress = 0;
          const roll = this.rng.nextFloat();
          if (roll < 0.28) {
            g.kind = 'mult_frog';
            g.value = this.rng.nextFloat() < 0.35 ? 3 : 2;
            g.maxValue = g.value;
          } else if (roll < 0.54) {
            g.kind = 'hero_promote';
            g.value = 40;
            g.maxValue = 40;
            g.heroType = resolveSummonGateHero(this.save, g.heroType);
          } else if (roll < 0.78) {
            g.kind = 'boss_slayer';
            g.value = 45;
            g.maxValue = 45;
          } else {
            g.kind = 'ricochet';
            g.value = 1;
            g.maxValue = 1;
          }
          this.events.push('GATE_UPGRADED', g.x + g.w * 0.5, gateY, g.value, true, g.heroType, '★满级破译·穿透!');
          break;
        } else {
          this.events.push('GATE_STEP_UP', g.x + g.w * 0.5, gateY, g.mysteryStepsLeft, true);
        }
      } else if (g.value < g.maxValue) {
        g.value = Math.min(g.maxValue, g.value + g.stepValue);
        if (g.kind === 'add_frog' && g.value === 0) g.value = Math.min(g.maxValue, 1);
        if (g.value >= g.maxValue) {
          g.value = g.maxValue;
          g.isMaxed = true;
          g.shootable = false;
          g.energyProgress = g.energyPerStep;
          this.events.push('GATE_UPGRADED', g.x + g.w * 0.5, gateY, g.value, true, g.heroType, '★MAX 满级穿透!');
          break;
        } else {
          this.events.push('GATE_STEP_UP', g.x + g.w * 0.5, gateY, g.value, g.value >= 0);
        }
      } else {
        g.value = g.maxValue;
        g.isMaxed = true;
        g.shootable = false;
        g.energyProgress = g.energyPerStep;
        break;
      }
    }
  }

  private damageSquad(hitX: number, hitY: number, dmgUnits = 1): void {
    if (this.invulnTimer > 0) return;
    // Never kill the player on the exact frame the Boss already hit 0 HP!
    if (this.boss.active && !this.isBountyMode && this.boss.hp <= 0) return;
    let remaining = Math.max(1, Math.min(this.isBountyMode ? 3 : 2, Math.round(dmgUnits)));
    if (this.shieldCharges > 0) {
      const blocked = Math.min(this.shieldCharges, remaining);
      this.shieldCharges -= blocked;
      remaining -= blocked;
      this.events.push('SHIELD_BLOCKED', this.squadX, this.squadY, this.shieldCharges);
      if (remaining <= 0) {
        this.invulnTimer = 0.42;
        return;
      }
    }
    this.invulnTimer = remaining >= 2 ? 0.52 : 0.42;
    this.events.push('SQUAD_HURT', hitX, hitY, remaining);
    this.removeFrogs(remaining);
  }

  public step(dt = FIXED_DT): void {
    if (this.isFinished) return;
    if (this.memeUltCutinTimer > 0) this.memeUltCutinTimer = Math.max(0, this.memeUltCutinTimer - dt);
    if (this.memeUltWaveTimer > 0) this.memeUltWaveTimer = Math.max(0, this.memeUltWaveTimer - dt);
    if (this.memeUltFreezeTimer > 0) this.memeUltFreezeTimer = Math.max(0, this.memeUltFreezeTimer - dt);
    if (this.activeModeTimer > 0) {
      this.activeModeTimer = Math.max(0, this.activeModeTimer - dt);
      if (this.activeModeTimer <= 0) this.activeMode = 'none';
    }
    if (this.bossSilenceTimer > 0) {
      this.bossSilenceTimer = Math.max(0, this.bossSilenceTimer - dt);
    }
    if (this.bossPhaseBannerTimer > 0) {
      this.bossPhaseBannerTimer = Math.max(0, this.bossPhaseBannerTimer - dt);
    }
    if (this.midEventBannerTimer > 0) {
      this.midEventBannerTimer = Math.max(0, this.midEventBannerTimer - dt);
    }
    if (this.superEvoBannerTimer > 0) {
      this.superEvoBannerTimer = Math.max(0, this.superEvoBannerTimer - dt);
    }
    if (this.boostPadTimer > 0) {
      this.boostPadTimer = Math.max(0, this.boostPadTimer - dt);
    }
    if (this.bossSpeechTimer > 0) {
      this.bossSpeechTimer = Math.max(0, this.bossSpeechTimer - dt);
    }
    const hasTapeSeal = (this.pickedSkills.tape_seal || 0) > 0 || hasComboEvo(this.pickedSkills, 'tape_silence');
    if (this.tapeSilenceCooldown > 0) {
      this.tapeSilenceCooldown = Math.max(0, this.tapeSilenceCooldown - dt);
    } else if (this.boss.active && this.boss.hp > 0 && hasTapeSeal) {
      const silSec = hasComboEvo(this.pickedSkills, 'tape_silence') ? 3.4 : 2.4;
      this.bossSilenceTimer = silSec;
      this.tapeSilenceCooldown = 9.0;
      this.boss.telegraphTimer = 0;
      this.events.push('GATE_UPGRADED', this.boss.x, this.boss.y - 36, 0, true, 'agent', `银胶带沉默 ${silSec.toFixed(1)}s!`);
    }
    // Orbiting Milk-Eggs 2D Combat Loop (orbit_blades / egg_cyclone combo!)
    if (this.orbitBladeCount > 0) {
      this.orbitAngle += dt * 4.4;
      this.orbitTickTimer -= dt;
      if (this.orbitTickTimer <= 0) {
        this.orbitTickTimer = 0.22;
        const isCyclone = hasComboEvo(this.pickedSkills, 'egg_cyclone');
        const orbRad = isCyclone ? 96 : 78;
        const orbDmg = this.getMetaBaseDamage() * this.getInRunDmgMult(true) * (isCyclone ? 1.75 : 1.45) * this.tuners.playerDmgMult;
        for (let k = 0; k < this.orbitBladeCount; k++) {
          const ang = this.orbitAngle + (k / this.orbitBladeCount) * Math.PI * 2;
          const ox = this.squadX + Math.cos(ang) * orbRad;
          const oy = this.squadY + Math.sin(ang) * orbRad * 0.82;
          for (const m of this.monsters) {
            if (!m.active || m.hp <= 0) continue;
            const d2 = (m.x - ox) * (m.x - ox) + (m.y - oy) * (m.y - oy);
            const hr = m.radius + 22;
            if (d2 <= hr * hr) {
              this.recordLiveDamage(Math.min(m.hp, orbDmg));
              m.hp -= orbDmg;
              m.hitFlash = 0.08;
              if (isCyclone) m.laughTimer = Math.max(m.laughTimer, 2.0);
              this.events.push('ENTITY_DAMAGED', m.x, m.y, Math.max(1, Math.round(orbDmg)), false, 'angel');
            }
          }
          if (this.boss.active && this.boss.hp > 0) {
            const d2 = (this.boss.x - ox) * (this.boss.x - ox) + (this.boss.y - oy) * (this.boss.y - oy);
            const hr = this.boss.radius + 22;
            if (d2 <= hr * hr) {
              const dealt = this.applyBossDamage(orbDmg * this.getEffectiveBossDmgMult());
              if (dealt > 0.5) {
                this.boss.hitFlash = 0.08;
                this.events.push('ENTITY_DAMAGED', this.boss.x, this.boss.y, Math.max(1, Math.round(dealt)), false, 'angel');
              }
            }
          }
        }
      }
    }

    // Hold victory screen briefly so Boss shatter explosion & Ultimate climax finish cleanly!
    if (this.bossVictoryDelayTimer > 0) {
      this.bossVictoryDelayTimer = Math.max(0, this.bossVictoryDelayTimer - dt);
      if (this.bossVictoryDelayTimer <= 0) {
        this.finishRun(true);
      }
      return;
    }

    // v6.0.0 Wave A: Boss Rush 0.85s shatter intermission before Draft + next Boss spawn!
    if (this.bossRushIntermissionTimer > 0) {
      this.bossRushIntermissionTimer = Math.max(0, this.bossRushIntermissionTimer - dt);
      const followWait = Math.min(1, dt * 24);
      this.squadX += (this.targetX - this.squadX) * followWait;
      this.squadY += (this.targetY - this.squadY) * followWait;
      if (this.bossRushIntermissionTimer <= 0) {
        this.bossRushIndex++;
        if (this.shieldCharges < this.getMaxShields()) {
          this.shieldCharges = Math.min(this.getMaxShields(), this.shieldCharges + 1);
          this.events.push('SHIELD_GAINED', this.squadX, this.squadY, this.shieldCharges, true, 'angel');
        }
        this.addUltCharge(45, false);
        this.rollRogueDraftChoices();
        const hpScale = this.bossRushTotal >= 3 ? 0.28 : 0.36;
        const nextBossId = this.bossRushQueue[Math.min(this.bossRushIndex, this.bossRushQueue.length - 1)];
        this.midEventBannerText = `车轮战进度 ${this.bossRushIndex + 1}/${this.bossRushTotal} · 下一位魔王登场!`;
        this.midEventBannerTimer = 2.4;
        this.spawnBossById(nextBossId, hpScale, 2);
      }
      return;
    }

    // v5.4.0 Non-Blocking Ultimate Windup & Real Physical Battlefield Entities (ZERO 1.35s frozen PPT screen!)
    if (this.memeUltPendingImpactTimer > 0) {
      this.memeUltPendingImpactTimer = Math.max(0, this.memeUltPendingImpactTimer - dt);
    }

    // Hold Boss & enemy combat cleanly during Boss Entrance Showcase (allows smooth squad positioning, zero cheap hits!)
    if (this.bossIntroFreezeTimer > 0) {
      this.bossIntroFreezeTimer = Math.max(0, this.bossIntroFreezeTimer - dt);
      for (const bp of this.bossProjectiles) bp.active = false;
      for (const eh of this.enemyHazards) eh.active = false;
      if (this.boss.active) {
        this.boss.y = this.boss.targetY;
        this.bossEntered = true;
        this.bossMarchY = this.boss.targetY;
      }
      const followFreeze = Math.min(1, dt * 16);
      this.squadX += (this.targetX - this.squadX) * followFreeze;
      this.squadY += (this.targetY - this.squadY) * followFreeze;
      return;
    }

    this.time += dt;
    if (this.isBountyMode && this.time >= this.bountyTimeLimit) {
      this.finishRun(true);
      return;
    }
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.overdriveTimer > 0) this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);

    // Passive Ultimate skill charge (+27% faster so players fire 2-3 punchy Ultimates per run!)
    this.addUltCharge(3.3 * dt, true);

    // Step active physical Ultimate battlefield entities (fists, meteors, taunt totems, milk rats, sniper locks, sonic waves!)
    this.updateUltFieldEntities(dt);

    // Smooth 2D Air-Wall-Free Squad Movement (Wave A: crisp dt*32 responsiveness!)
    const follow = Math.min(1, dt * 32);
    this.squadX += (this.targetX - this.squadX) * follow;
    this.squadY += (this.targetY - this.squadY) * follow;

    this.spawnTimelineEvents();
    this.updateFunStageDirector(dt);
    this.updateStageRuleDirector(dt);
    this.updateStageAffixDirector(dt);
    if (this.stageRuleMode !== 'boss_rush') {
      this.updateAntiDeadAirDirector(dt);
    }
    this.updateRoadObstacles(dt);
    this.updateStandeeTurrets(dt);
    this.updateFunVaultChest(dt);
    this.updateSuperWeaponEvos(dt);

    // Fixed 2-Milestone Supply Draft (35% & 75% stage progress; 14s & 28s in Bounty):
    // Zero early-game spam, zero back-to-back popups, and never interrupts an active Boss fight!
    if (this.pendingDraftChoices.length === 0) {
      const dur = Math.max(1, this.isBountyMode ? this.bountyTimeLimit : this.stage.duration);
      const progress = Math.min(1, this.time / dur);
      this.runXp = Math.round(progress * 100);
      this.nextLevelXp = 100;
      const milestones = this.isBountyMode ? [0.31, 0.62] : this.supplyMilestonePcts;
      const allowDuringBoss = this.isBountyMode;
      if (
        this.supplyMilestonesClaimed < milestones.length &&
        progress >= milestones[this.supplyMilestonesClaimed] &&
        (allowDuringBoss || !this.boss.active)
      ) {
        this.supplyMilestonesClaimed++;
        this.runLevel = 1 + this.supplyMilestonesClaimed;
        this.rollRogueDraftChoices();
      }
    }

    // 1. Frogs fire (Fix 1: frame-remainder-preserving timer!) & shield pulse
    const baseDmg = this.getMetaBaseDamage();
    const overloadMult = calcOverloadDamageMult(this.totalFrogCount, this.frogs.length);
    const overdriveRate = this.overdriveTimer > 0 ? 1.45 : 1.0;
    const boostPadRate = this.boostPadTimer > 0 ? 1.35 : 1.0;
    const djAuraRate = this.hasHeroInSquad('dj') ? 1.08 : 1.0;
    const mutRate = this.hasMutator('turbo_rush') ? 1.18 : 1.0;
    const effRateMult = this.softCapMult(this.runRateMult);
    const globalRate = Math.max(
      0.1,
      getMetaFireRateMult(this.save) *
        this.lineupSynergy.rateMult *
        effRateMult *
        overdriveRate *
        boostPadRate *
        djAuraRate *
        mutRate
    );

    for (const frog of this.frogs) {
      if (frog.recoil > 0) frog.recoil = Math.max(0, frog.recoil - dt * 6.8);
      const cfg = ConfigRegistry.bundle.heroes[frog.type];
      const tierRateMult = getHeroTierDef(this.save.heroes[frog.type]?.level || 1).rateMult;
      const actualInterval = cfg.fireInterval / (globalRate * tierRateMult);
      frog.fireTimer -= dt;
      if (frog.fireTimer <= 0) {
        this.fireFrog(frog, baseDmg, overloadMult);
        if (frog.fireTimer < -actualInterval) {
          frog.fireTimer = 0;
        } else {
          frog.fireTimer += actualInterval;
        }
      }

      if (cfg.shieldCooldown > 0) {
        frog.skillTimer -= dt;
        if (frog.skillTimer <= 0) {
          frog.skillTimer = cfg.shieldCooldown;
          if (this.shieldCharges < this.getMaxShields()) {
            this.shieldCharges++;
            this.events.push('SHIELD_GAINED', this.squadX, this.squadY, this.shieldCharges, true, frog.type);
          }
        }
      }
    }

    // 2a. Advance special bullet kinematics (mecha homing, pharaoh boomerang, astro zero-G vortex pull)
    for (let bi = 0; bi < this.bullets.length; bi++) {
      const b = this.bullets[bi];
      if (!b.active) continue;

      if (b.homing) {
        let targetX = 0;
        let targetY = 0;
        let bestD2 = Infinity;
        for (const m of this.monsters) {
          if (!m.active || m.hp <= 0 || this.bulletAlreadyHit(b, m.id)) continue;
          const dx = m.x - b.x;
          const dy = m.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD2) {
            bestD2 = d2;
            targetX = m.x;
            targetY = m.y;
          }
        }
        if (this.boss.active && this.boss.hp > 0 && !this.bulletAlreadyHit(b, this.boss.id)) {
          const dx = this.boss.x - b.x;
          const dy = this.boss.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD2) {
            bestD2 = d2;
            targetX = this.boss.x;
            targetY = this.boss.y;
          }
        }
        if (bestD2 < Infinity) {
          const dx = targetX - b.x;
          const dy = targetY - b.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const desVx = (dx / dist) * 540;
          const desVy = (dy / dist) * 540;
          const blend = Math.min(1, 8 * dt);
          const nx = b.vx + (desVx - b.vx) * blend;
          const ny = b.vy + (desVy - b.vy) * blend;
          const nLen = Math.sqrt(nx * nx + ny * ny) || 1;
          b.vx = (nx / nLen) * 540;
          b.vy = (ny / nLen) * 540;
        }
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (b.kind === 'pharaoh' || b.kind === 'reaper') {
        if (!b.returning && b.y <= 78) {
          b.returning = true;
          b.y = 78;
          b.vy = Math.abs(b.vy) * 0.92;
          b.vx = Math.max(-220, Math.min(220, (this.squadX - b.x) * 1.65));
          b.hitCount = 0;
          b.pierce = Math.min(12, 6 + this.bonusPierce);
        } else if (b.returning) {
          const desiredVx = Math.max(-240, Math.min(240, (this.squadX - b.x) * 2.2));
          b.vx += (desiredVx - b.vx) * Math.min(1, 4.5 * dt);
          if (b.y >= this.squadY + 18) {
            this.freeBullet(b);
            continue;
          }
        }
      }

      if (b.y < -36 || b.y > PLAYFIELD_H + 36 || b.x < -36 || b.x > PLAYFIELD_W + 36) {
        this.freeBullet(b);
        continue;
      }

      if (b.vortexPull) {
        const pullR2 = 76 * 76;
        const pullStep = 95 * dt;
        for (const m of this.monsters) {
          if (!m.active || m.hp <= 0) continue;
          const dx = b.x - m.x;
          const dy = b.y - m.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > 4 && d2 <= pullR2) {
            const dist = Math.sqrt(d2);
            const stepDist = Math.min(dist - 2, pullStep);
            m.x = Math.max(ROAD_LEFT + 16, Math.min(ROAD_RIGHT - 16, m.x + (dx / dist) * stepDist));
            m.y = Math.max(24, m.y + (dy / dist) * stepDist);
          }
        }
      }
    }

    // 2b. Populate Dual-Lane Spatial Buckets with active monsters (post-vortex pull)
    this.buckets.clear();
    for (let mi = 0; mi < this.monsters.length; mi++) {
      const m = this.monsters[mi];
      if (m.active && m.hp > 0) {
        const lane: 0 | 1 = m.x < ROAD_CENTER ? 0 : 1;
        this.buckets.insert(lane, m.y, m.radius + 15, mi);
      }
    }

    // 3. Bullet O(N) bucket collision (+ front_shield, pirate shrapnel, armored lock-gates, mystery gates, ricochet)
    const initialBulletEnd = this.bullets.length;
    for (let bi = 0; bi < initialBulletEnd; bi++) {
      const b = this.bullets[bi];
      if (!b.active) continue;

      let consumed = false;
      const bLane: 0 | 1 = b.x < ROAD_CENTER ? 0 : 1;
      const bSlice = this.buckets.yToSlice(b.y);
      const checkBothLanes = Math.abs(b.x - ROAD_CENTER) < 34 + b.radius;

      for (let pass = 0; pass < (checkBothLanes ? 2 : 1) && !consumed; pass++) {
        const laneToCheck: 0 | 1 = pass === 0 ? bLane : ((1 - bLane) as 0 | 1);
        const cellCount = this.buckets.getCellCount(laneToCheck, bSlice);
        for (let ci = 0; ci < cellCount; ci++) {
          const mi = this.buckets.getCellEntry(laneToCheck, bSlice, ci);
          const m = this.monsters[mi];
          if (!m.active || m.hp <= 0 || this.bulletAlreadyHit(b, m.id)) continue;
          const rad = m.radius + b.radius;
          const dx = b.x - m.x;
          const dy = b.y - m.y;
          if (dx * dx + dy * dy <= rad * rad) {
            this.recordBulletHit(b, m.id);

            let hitDmg = b.dmg;
            if (m.trait !== 'none') {
              hitDmg *= this.getEffectiveBossDmgMult();
            }
            if (m.trait === 'front_shield' || m.trait === 'heavy_shield') {
              const bFaction = ConfigRegistry.bundle.heroes[b.kind]?.faction;
              if (b.kind === 'wukong' || (m.trait === 'heavy_shield' && bFaction === 'kungfu')) {
                hitDmg *= m.trait === 'heavy_shield' ? 1.85 : 1.6;
              } else if ((b.kind === 'pharaoh' || b.kind === 'reaper') && b.returning) {
                hitDmg *= 1.25;
              } else if (b.kind === 'devil' || b.kind === 'chef' || b.kind === 'wizard' || b.pierce >= 3) {
                hitDmg *= 1.0;
              } else if (b.vy < 0 && !b.returning) {
                hitDmg *= m.trait === 'heavy_shield' ? 0.45 : 0.55;
              }
            }
            // v5.5.0 aura_shield (草药牧师獾): nearby monsters within 125px gain 30% damage reduction until preacher is sniped!
            if (m.trait !== 'aura_shield') {
              for (let hi = 0; hi < this.monsters.length; hi++) {
                const h = this.monsters[hi];
                if (h.active && h.hp > 0 && h.trait === 'aura_shield') {
                  const hdx = h.x - m.x;
                  const hdy = h.y - m.y;
                  if (hdx * hdx + hdy * hdy <= 125 * 125) {
                    hitDmg *= 0.7;
                    break;
                  }
                }
              }
            }

            this.applyBulletHitEffects(m, hitDmg, b.isCrit, b.kind, true);
            if (b.kind === 'pirate' && !b.isSpread && b.hitCount === 1) {
              this.spawnPirateShrapnel(b, m.x, m.y, m.id);
            }

            b.pierce--;
            if (b.pierce <= 0) {
              if (!this.tryRedirectRicochet(b, m.x, m.y)) {
                consumed = true;
              }
              break;
            }
          }
        }
      }
      if (consumed) {
        this.freeBullet(b);
        continue;
      }

      // Solid steel barricades on Pos 6/7 Fun Stages block bullets with metallic sparks (forcing real 2D dodging!)
      for (let oi = 0; oi < this.obstacles.length; oi++) {
        const ob = this.obstacles[oi];
        if (!ob.active || ob.kind !== 'barricade') continue;
        if (Math.abs(b.x - ob.x) <= ob.w * 0.5 + b.radius && Math.abs(b.y - ob.y) <= ob.h * 0.5 + b.radius) {
          consumed = true;
          break;
        }
      }
      if (consumed) {
        this.freeBullet(b);
        continue;
      }

      // Pos 6/7 Pressurized Biogas Explosive Barrels & Siege Enemy Towers!
      let hitExpBarrel = false;
      for (let oi = 0; oi < this.obstacles.length; oi++) {
        const ob = this.obstacles[oi];
        if (!ob.active || (ob.kind !== 'explosive_barrel' && ob.kind !== 'enemy_tower')) continue;
        const rad = ob.radius + b.radius;
        const dx = b.x - ob.x;
        const dy = b.y - ob.y;
        if (dx * dx + dy * dy <= rad * rad) {
          const dealt = ob.kind === 'enemy_tower' ? Math.max(1, b.dmg * 1.35 * this.getEffectiveBossDmgMult()) : b.dmg;
          this.recordLiveDamage(Math.min(ob.hp, dealt));
          ob.hp -= dealt;
          ob.hitFlash = 0.08;
          if (ob.kind === 'enemy_tower') {
            this.events.push('ENTITY_DAMAGED', ob.x, ob.y - 6, Math.round(dealt), b.isCrit, b.kind);
          }
          if (ob.hp <= 0) {
            if (ob.kind === 'enemy_tower') {
              this.destroyEnemyTower(ob);
            } else {
              this.detonateExplosiveBarrel(ob, 0);
            }
          }
          hitExpBarrel = true;
          break;
        }
      }
      if (hitExpBarrel) {
        this.freeBullet(b);
        continue;
      }

      // Pos 6 Finale: Giant Golden Vault Chest Smash target!
      if (this.funVaultChest.active && this.funVaultChest.hp > 0) {
        const vc = this.funVaultChest;
        const vRad = 52 + b.radius;
        const dx = b.x - vc.x;
        const dy = b.y - vc.y;
        if (dx * dx + dy * dy <= vRad * vRad) {
          const prevPct = Math.floor((vc.hp / Math.max(1, vc.maxHp)) * 10);
          const dealt = Math.max(1, b.dmg * this.getEffectiveBossDmgMult());
          this.recordLiveDamage(Math.min(vc.hp, dealt));
          vc.hp = Math.max(0, vc.hp - dealt);
          vc.hitFlash = 0.08;
          this.events.push('ENTITY_DAMAGED', vc.x + (this.rng.nextFloat() - 0.5) * 40, vc.y, Math.round(dealt), b.isCrit, b.kind);
          const nextPct = Math.floor((vc.hp / Math.max(1, vc.maxHp)) * 10);
          if (nextPct < prevPct) {
            const coinPop = Math.max(5, Math.round(this.getStageCoinUnit() * 1.8));
            vc.bonusCoins += coinPop;
            this.runCoins += coinPop;
            this.events.push('COIN_PICKUP', vc.x + (this.rng.nextFloat() - 0.5) * 36, vc.y + 12, coinPop, false, 'caishen');
          }
          this.freeBullet(b);
          continue;
        }
      }

      // Barrels (with per-bullet hit de-duplication so piercing shots never multi-hit one barrel!)
      for (let bi = 0; bi < this.barrels.length; bi++) {
        const br = this.barrels[bi];
        if (!br.active) continue;
        const barrelHitId = -(bi + 2000);
        if (this.bulletAlreadyHit(b, barrelHitId)) continue;
        const rad = br.radius + b.radius;
        const dx = b.x - br.x;
        const dy = b.y - br.y;
        if (dx * dx + dy * dy <= rad * rad) {
          this.recordBulletHit(b, barrelHitId);
          this.recordLiveDamage(Math.max(0, Math.min(br.hp, b.dmg)));
          br.hp -= b.dmg;
          br.hitFlash = 0.08;
          if (br.hp <= 0) {
            br.active = false;
            this.grantBarrelReward(br);
          }
          b.pierce--;
          if (b.pierce <= 0) {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) {
        this.freeBullet(b);
        continue;
      }

      // Armored Lock-Gates, Cyber ??? Mystery Gates & Shootable Gates
      for (let pi = 0; pi < this.gatePairs.length; pi++) {
        const gp = this.gatePairs[pi];
        if (!gp.active || Math.abs(b.y - gp.y) >= 30) continue;
        for (let gi = 0; gi < 2; gi++) {
          const g = gp.gates[gi];
          if (g.collected || (!g.shootable && g.lockHp <= 0)) continue;
          if (b.x < g.x || b.x > g.x + g.w) continue;

          const gateHitId = -(pi * 2 + gi + 1000);
          if (this.bulletAlreadyHit(b, gateHitId)) continue;

          if (g.lockHp > 0) {
            this.recordBulletHit(b, gateHitId);
            const lockDmg = (b.kind === 'wukong' ? b.dmg * 1.6 : b.dmg) * this.getEffectiveBossDmgMult();
            this.recordLiveDamage(Math.min(g.lockHp, lockDmg));
            g.lockHp -= lockDmg;
            g.hitFlash = 1;
            if (g.lockHp <= 0) {
              g.lockHp = 0;
              this.events.push('GATE_UPGRADED', g.x + g.w * 0.5, gp.y, g.value, true, g.heroType, '破锁开启');
            }
            if (b.kind !== 'pharaoh') {
              b.pierce--;
              if (b.pierce <= 0) {
                consumed = true;
              }
            }
            break;
          } else if (g.shootable) {
            this.recordBulletHit(b, gateHitId);
            this.chargeShootableGate(g, gp.y, b.gateEnergy);
            if (b.kind !== 'pharaoh') {
              consumed = true;
            }
            break;
          }
        }
        if (consumed) break;
      }
      if (consumed) {
        this.freeBullet(b);
        continue;
      }

      // Boss
      if (this.boss.active && this.boss.hp > 0 && !this.bulletAlreadyHit(b, this.boss.id)) {
        const rad = this.boss.radius + b.radius;
        const dx = b.x - this.boss.x;
        const dy = b.y - this.boss.y;
        if (dx * dx + dy * dy <= rad * rad) {
          this.recordBulletHit(b, this.boss.id);
          this.applyBulletHitEffects(this.boss, b.dmg * this.getEffectiveBossDmgMult(), b.isCrit, b.kind, false);

          if (b.kind === 'pirate') {
            if (!b.isSpread && b.hitCount === 1) {
              this.spawnPirateShrapnel(b, this.boss.x, this.boss.y, this.boss.id);
            }
            this.pirateBossHitCounter++;
            if (this.pirateBossHitCounter >= 6) {
              this.pirateBossHitCounter = 0;
              const plunder = Math.max(1, Math.round(0.35 * this.getStageCoinUnit() * this.lineupSynergy.coinMult));
              this.runCoins += plunder;
              this.events.push('COIN_PICKUP', this.boss.x, this.boss.y, plunder, false, 'pirate');
            }
          }

          b.pierce--;
          if (b.pierce <= 0) {
            if (!this.tryRedirectRicochet(b, this.boss.x, this.boss.y)) {
              this.freeBullet(b);
            }
          }
        }
      }
    }

    // 4. Advance Chef Chili Burn Zones (2.5s linger, 35% slow, 0.25s tick burn)
    for (const cz of this.chiliZones) {
      if (!cz.active) continue;
      cz.timer -= dt;
      if (cz.timer <= 0) {
        cz.active = false;
        continue;
      }
      cz.tickAcc += dt;
      while (cz.tickAcc >= 0.25) {
        cz.tickAcc -= 0.25;
        const tickDmg = cz.dps * 0.25;
        for (const m of this.monsters) {
          if (!m.active || m.hp <= 0) continue;
          const r = cz.radius + m.radius;
          const dx = m.x - cz.x;
          const dy = m.y - cz.y;
          if (dx * dx + dy * dy <= r * r) {
            const mTick = m.trait !== 'none' ? tickDmg * this.getEffectiveBossDmgMult() : tickDmg;
            this.recordLiveDamage(Math.min(m.hp, mTick));
            m.hp -= mTick;
            m.burnTimer = Math.max(m.burnTimer, 0.3);
            this.events.push('ENTITY_DAMAGED', m.x, m.y, Math.max(1, Math.round(mTick)), false, 'chef');
          }
        }
        if (this.boss.active && this.boss.hp > 0) {
          const r = cz.radius + this.boss.radius;
          const dx = this.boss.x - cz.x;
          const dy = this.boss.y - cz.y;
          if (dx * dx + dy * dy <= r * r) {
            const bossTick = tickDmg * this.getEffectiveBossDmgMult();
            this.applyBossDamage(bossTick);
            this.boss.burnTimer = Math.max(this.boss.burnTimer, 0.3);
            this.events.push(
              'ENTITY_DAMAGED',
              this.boss.x,
              this.boss.y,
              Math.max(1, Math.round(bossTick)),
              false,
              'chef'
            );
          }
        }
      }
    }

    // 5. Advance Hazards (lava_geyser & lane_portal)
    for (const hz of this.hazards) {
      if (!hz.active) continue;
      if (hz.kind === 'lava_geyser') {
        hz.timer -= dt;
        if (hz.timer <= 0) {
          if (!hz.triggered) {
            hz.triggered = true;
            hz.timer = 0.32;
            this.events.push('EXPLOSION', hz.x, hz.y, hz.radius, true);
            if (Math.hypot(this.squadX - hz.x, this.squadY - hz.y) <= hz.radius + 16) {
              this.damageSquad(hz.x, hz.y);
              if (this.isFinished) return;
            }
          } else {
            hz.active = false;
          }
        }
      } else {
        hz.timer -= dt;
        hz.y += 122 * dt;
        if (hz.timer <= 0 || hz.y > PLAYFIELD_H + 48) {
          hz.active = false;
          continue;
        }
        const warpR2 = 26 * 26;
        for (const m of this.monsters) {
          if (!m.active || m.hp <= 0 || m.warped) continue;
          const dx = m.x - hz.x;
          const dy = m.y - hz.y;
          if (dx * dx + dy * dy <= warpR2) {
            m.x = Math.max(this.getPlayableMinX(10), Math.min(this.getPlayableMaxX(10), PLAYFIELD_W - m.x));
            m.warped = true;
            hz.triggered = true;
            this.events.push('FROST_RING', m.x, m.y, 28);
          }
        }
      }
    }

    // 6. Advance Gates (Full-Width Zero-Bypass + Synchronized Sliding-Divider Anti-Overlap!)
    for (let pi = 0; pi < this.gatePairs.length; pi++) {
      const gp = this.gatePairs[pi];
      if (!gp.active) continue;
      gp.y += 114 * dt;
      this.updateGatePairLayout(gp, pi);
      for (const g of gp.gates) {
        if (g.hitFlash > 0) g.hitFlash = Math.max(0, g.hitFlash - dt * 11);
      }
      if (Math.abs(gp.y - this.squadY) <= 22) {
        const splitX = gp.gates[1].x;
        const chosenIdx = this.squadX < splitX ? 0 : 1;
        const g = gp.gates[chosenIdx];
        const other = gp.gates[1 - chosenIdx];
        if (!g.collected && !other.collected && g.lockHp <= 0) {
          g.collected = true;
          other.collected = true;
          this.applyGate(g, gp.y);
        }
      }
      if (gp.y > PLAYFIELD_H + 55) gp.active = false;
    }

    // 7. Advance Barrels
    for (const br of this.barrels) {
      if (!br.active) continue;
      br.y += 108 * dt;
      if (br.hitFlash > 0) br.hitFlash -= dt;
      if (br.y > PLAYFIELD_H + 55) br.active = false;
    }

    // 8. Advance Monsters (v4.7: 4 Attack Archetypes — Homing Orbs, Spread Shooters, Lock-On Chargers, Death Blast Rings!)
    const effBossMult = this.getEffectiveBossDmgMult();
    let maxBurnMult = ConfigRegistry.bundle.heroes.devil.burnDpsMult;
    for (let fi = 0; fi < this.frogs.length; fi++) {
      const bm = ConfigRegistry.bundle.heroes[this.frogs[fi].type].burnDpsMult;
      if (bm > maxBurnMult) maxBurnMult = bm;
    }
    const burnDps =
      baseDmg *
      maxBurnMult *
      this.getInRunDmgMult(true) *
      this.tuners.playerDmgMult;
    const affixSpeedMult = this.stage.affix === 'frenzy_tide' ? 1.12 : 1.0;
    const monMinX = this.getPlayableMinX(8);
    const monMaxX = this.getPlayableMaxX(8);
    const chillSlowPct = Math.max(this.gearBonuses.frostSlowPct, this.rogueFrostStacks > 0 ? 0.42 : 0);
    const hasChef = this.hasHeroInSquad('chef');
    const effStage = this.isBountyMode || this.stage.id >= 9000 ? this.save.unlockedStage : this.stage.id;

    for (let mi = 0; mi < this.monsters.length; mi++) {
      const m = this.monsters[mi];
      if (!m.active) continue;
      let moveMult = affixSpeedMult;
      if (m.kbCooldown > 0) m.kbCooldown = Math.max(0, m.kbCooldown - dt);
      if (m.chillTimer > 0) {
        m.chillTimer -= dt;
        moveMult = 1 - chillSlowPct;
      }
      for (let ci = 0; ci < this.chiliZones.length; ci++) {
        const cz = this.chiliZones[ci];
        if (!cz.active) continue;
        const r = cz.radius + m.radius;
        const dx = m.x - cz.x;
        const dy = m.y - cz.y;
        if (dx * dx + dy * dy <= r * r) {
          moveMult = Math.max(0.28, moveMult * 0.65);
          break;
        }
      }
      if (this.memeUltFreezeTimer > 0) {
        moveMult *= this.activeUltimateId === 'glance' ? 0.12 : 0.35;
      }
      if (m.laughTimer > 0) {
        m.laughTimer = Math.max(0, m.laughTimer - dt);
        moveMult *= 0.08;
        // Spread laugh contagion to nearby uninfected monsters within 72px!
        if (m.laughTimer > 0.6) {
          for (let oi = 0; oi < this.monsters.length; oi++) {
            const other = this.monsters[oi];
            if (!other.active || other.id === m.id || other.laughTimer > 0.4) continue;
            const dx = other.x - m.x;
            const dy = other.y - m.y;
            if (dx * dx + dy * dy <= 72 * 72) {
              other.laughTimer = 1.6;
            }
          }
        }
      }

      // Archetype C: Lock-on Dash Chargers (beetle / monkey_imp, active from Stage 2+)
      const isDasher = (m.type === 'beetle' || m.type === 'monkey_imp') && !m.isSplitChild && effStage >= 2;
      if (isDasher && m.dashState === 0 && m.y >= 135 && m.y <= 320 && this.memeUltFreezeTimer <= 0) {
        m.attackTimer -= dt;
        if (m.attackTimer <= 0) {
          m.dashState = 1;
          m.dashTimer = 0.56;
          m.aimX = this.squadX;
          m.aimY = this.squadY;
        }
      }

      if (m.dashState === 1) {
        // Telegraphing lock-on red line before high-speed lunge!
        m.dashTimer -= dt;
        m.y += m.speed * 0.18 * moveMult * dt;
        if (m.dashTimer <= 0) {
          m.dashState = 2;
          const dx = m.aimX - m.x;
          const dy = Math.max(60, m.aimY - m.y);
          const len = Math.sqrt(dx * dx + dy * dy) || 1;
          const dashSpd = Math.min(370, m.speed * 2.45);
          m.dashVx = (dx / len) * dashSpd;
          m.dashVy = (dy / len) * dashSpd;
        }
      } else if (m.dashState === 2) {
        m.x += m.dashVx * moveMult * dt;
        m.y += m.dashVy * moveMult * dt;
        if (m.x < monMinX) m.x = monMinX;
        else if (m.x > monMaxX) m.x = monMaxX;
      } else {
        const stealthBoost = m.trait === 'stealth' && m.y >= 265 ? 1.28 : 1.0;
        m.y += m.speed * stealthBoost * moveMult * dt;
        // v5.5.0 jester_frog: snappy periodic lateral sidestep every ~1.9s to dodge linear shots!
        if (m.trait === 'jester' && this.memeUltFreezeTimer <= 0 && m.y > 70 && m.y < 520) {
          m.attackTimer -= dt * moveMult;
          if (m.attackTimer <= 0) {
            m.attackTimer = 1.85;
            const shift = m.x > ROAD_CENTER ? -72 : 72;
            m.x = Math.max(monMinX + 4, Math.min(monMaxX - 4, m.x + shift));
          }
        }
        // v5.5.0 mosquito_frog: agile sinusoidal weaving past front tanks!
        if (m.trait === 'flyer' && this.memeUltFreezeTimer <= 0) {
          const weave = Math.cos(this.time * 8.5 + m.id) * 95 * dt;
          m.x = Math.max(monMinX, Math.min(monMaxX, m.x + weave));
        }
        if (m.trait === 'treasure' || m.lateralVx !== 0) {
          const latMult = this.memeUltFreezeTimer > 0 ? (this.activeUltimateId === 'glance' ? 0.12 : 0.35) : 1.0;
          m.x += m.lateralVx * latMult * dt;
          if (m.x <= monMinX + 4) {
            m.x = monMinX + 4;
            m.lateralVx = Math.abs(m.lateralVx || 112);
          } else if (m.x >= monMaxX - 4) {
            m.x = monMaxX - 4;
            m.lateralVx = -Math.abs(m.lateralVx || 112);
          }
        }
      }

      // Archetype A & B: Ranged Homing Casters & Spread Shooters (Stage 2+ so Stage 1 stays clean onboarding!)
      if (!m.isSplitChild && effStage >= 2 && m.y >= 72 && m.y <= 430 && this.memeUltFreezeTimer <= 0) {
        const isHomingCaster = m.type === 'void_cultist' || m.type === 'frost_crystal';
        const isSpreadShooter =
          m.type === 'shroom' || m.type === 'pirate_bandit' || m.type === 'cyber_drone' || m.trait === 'frost_ranged';
        if (isHomingCaster || isSpreadShooter) {
          m.attackTimer -= dt * moveMult;
          if (m.attackTimer <= 0) {
            const cdScale = Math.max(0.72, 1.0 - effStage * 0.003);
            if (isHomingCaster) {
              m.attackTimer = (2.8 + this.rng.nextFloat() * 0.8) * cdScale;
              const spd = Math.min(240, 172 + effStage * 0.7);
              this.fireBossProjectile(
                m.x,
                m.y + m.radius,
                this.squadX,
                this.squadY,
                spd,
                7,
                0,
                'homing',
                1,
                1.65,
                2.55,
                true
              );
            } else {
              m.attackTimer = (2.6 + this.rng.nextFloat() * 0.9) * cdScale;
              const spd = Math.min(285, 200 + effStage * 0.85);
              if (effStage >= 8 || m.type === 'cyber_drone') {
                this.fireBossProjectile(m.x, m.y + m.radius, this.squadX - 54, this.squadY, spd * 0.95, 6, 0, 'spore', 1, 0, 0, true);
                this.fireBossProjectile(m.x, m.y + m.radius, this.squadX, this.squadY, spd, 6, 0, 'spore', 1, 0, 0, true);
                this.fireBossProjectile(m.x, m.y + m.radius, this.squadX + 54, this.squadY, spd * 0.95, 6, 0, 'spore', 1, 0, 0, true);
              } else {
                this.fireBossProjectile(m.x, m.y + m.radius, this.squadX - 36, this.squadY, spd, 6, 0, 'spore', 1, 0, 0, true);
                this.fireBossProjectile(m.x, m.y + m.radius, this.squadX + 36, this.squadY, spd, 6, 0, 'spore', 1, 0, 0, true);
              }
            }
          }
        }
      }

      if (m.hitFlash > 0) m.hitFlash -= dt;
      if (m.burnTimer > 0) {
        m.burnTimer -= dt;
        const dot = burnDps * dt * (m.trait !== 'none' ? effBossMult : 1.0);
        this.recordLiveDamage(Math.max(0, Math.min(m.hp, dot)));
        m.hp -= dot;
      }
      if (this.memeUltFreezeTimer > 0 && this.activeUltimateId === 'stare') {
        const stareDot = burnDps * 0.35 * dt * (m.trait !== 'none' ? effBossMult : 1.0);
        this.recordLiveDamage(Math.max(0, Math.min(m.hp, stareDot)));
        m.hp -= stareDot;
      }

      if (m.hp <= 0) {
        m.active = false;
        this.runKills++;
        this.runCoins += m.coins;
        this.addUltCharge(6.5, true);

        // v4.9.3 嗜血护盾 / 超武·不灭军团：累计击杀回充护盾
        if ((this.pickedSkills.vamp_shield || 0) > 0) {
          this.vampKillCounter++;
          const reqKills = hasComboEvo(this.pickedSkills, 'immortal_legion') ? 10 : 16;
          if (this.vampKillCounter >= reqKills) {
            this.vampKillCounter = 0;
            if (this.shieldCharges < 6) {
              this.shieldCharges++;
              this.events.push('GATE_UPGRADED', this.squadX, this.squadY - 20, 1, true, 'angel', '嗜血护盾回充+1');
            }
          }
        }

        if (m.trait === 'treasure') {
          this.addUltCharge(28, true);
          this.events.push('COIN_PICKUP', m.x, m.y, m.coins, true);
        }

        if (hasChef) {
          this.chefKillCounter++;
          if (this.chefKillCounter >= 12) {
            this.chefKillCounter = 0;
            const snackCoins = Math.max(1, Math.round(4 * this.getStageCoinUnit() * this.lineupSynergy.coinMult));
            this.runCoins += snackCoins;
            this.events.push('COIN_PICKUP', m.x, m.y, snackCoins, true, 'chef');
          }
        }

        if (m.trait === 'splitter' && !m.isSplitChild) {
          this.spawnSplitChild(m, m.x - 16);
          this.spawnSplitChild(m, m.x + 16);
          // Archetype D: Suicide fiery warning blast ring on death (Stage 4+)
          if (effStage >= 4 && m.y > 120 && m.y < PLAYFIELD_H - 90) {
            this.spawnEnemyHazard('meteor_ring', m.x, m.y, 0, 56, 1, 0.52, 0.22);
          }
        }

        // Shroom death 4-way diagonal toxic spores (Stage 5+)
        if (m.type === 'shroom' && !m.isSplitChild && effStage >= 5 && m.y > 90 && m.y < PLAYFIELD_H - 120) {
          const sp = 185;
          this.fireBossProjectile(m.x, m.y, m.x - 70, m.y + 70, sp, 6, 0, 'spore', 1, 0, 0, true);
          this.fireBossProjectile(m.x, m.y, m.x + 70, m.y + 70, sp, 6, 0, 'spore', 1, 0, 0, true);
          this.fireBossProjectile(m.x, m.y, m.x - 90, m.y + 30, sp, 6, 0, 'spore', 1, 0, 0, true);
          this.fireBossProjectile(m.x, m.y, m.x + 90, m.y + 30, sp, 6, 0, 'spore', 1, 0, 0, true);
        }

        // v5.5.0 bomb_chili_frog: erupts into a telegraphed fiery warning blast ring on death!
        if (m.trait === 'bomber' && m.y > 100 && m.y < PLAYFIELD_H - 80) {
          this.spawnEnemyHazard('meteor_ring', m.x, m.y, 0, 56, 1, 0.48, 0.22);
        }

        // v5.5.0 vamp_frog: nearby living vampire frogs siphon +12% maxHp when an ally monster dies within 155px!
        for (let vi = 0; vi < this.monsters.length; vi++) {
          const v = this.monsters[vi];
          if (v.active && v.hp > 0 && v.trait === 'vampire' && v.id !== m.id) {
            const vdx = v.x - m.x;
            const vdy = v.y - m.y;
            if (vdx * vdx + vdy * vdy <= 155 * 155) {
              v.hp = Math.min(v.maxHp, v.hp + v.maxHp * 0.12);
              v.hitFlash = 0.12;
            }
          }
        }

        this.events.push('MONSTER_KILLED', m.x, m.y, m.coins, false, 'basic', m.type);
        continue;
      }
      if (Math.abs(m.y - this.squadY) < m.radius + 20 && Math.abs(m.x - this.squadX) < m.radius + 38) {
        m.active = false;
        const contactDmg = m.dashState === 2 ? 2 : 1;
        this.damageSquad(m.x, m.y, contactDmg);
        if (this.isFinished) return;
        continue;
      }
      if (m.y > PLAYFIELD_H + 45) m.active = false;
    }

    // 9. Advance Boss (v4.7 Bullet-Hell Multi-Pattern AI + Escalating 4-Phase Bounty Demon King!)
    if (this.boss.active) {
      const bs = this.boss;
      const bCfg = ConfigRegistry.bundle.bosses[bs.bossId];
      if (bs.hitFlash > 0) bs.hitFlash -= dt;
      if (bs.phaseArmorTimer > 0) bs.phaseArmorTimer = Math.max(0, bs.phaseArmorTimer - dt);
      if (bs.weakShieldTimer > 0) {
        bs.weakShieldTimer = Math.max(0, bs.weakShieldTimer - dt);
        if (bs.weakShieldTimer <= 0 && bs.weakShieldHp > 0) {
          bs.weakShieldHp = 0;
          this.bossPhaseBannerTimer = 1.4;
          this.bossPhaseBannerText = '破防盾超时消散 · 继续迎战!';
        }
      }
      if (bs.stunVulnerabilityTimer > 0) {
        bs.stunVulnerabilityTimer = Math.max(0, bs.stunVulnerabilityTimer - dt);
      }
      if (bs.burnTimer > 0) {
        bs.burnTimer -= dt;
        const dot = burnDps * dt * effBossMult;
        this.applyBossDamage(dot);
      }
      let bossChillMult = 1.0;
      if (bs.chillTimer > 0) {
        bs.chillTimer -= dt;
        bossChillMult = 1 - chillSlowPct * 0.6;
      }
      if (this.memeUltFreezeTimer > 0) {
        bossChillMult *= this.activeUltimateId === 'glance' ? 0.35 : 0.55;
        if (this.activeUltimateId === 'stare') {
          const stareBossDot = burnDps * 0.35 * dt * effBossMult;
          this.applyBossDamage(stareBossDot);
        }
      }

      if (!this.isBountyMode && bs.hp <= 0) {
        bs.hp = 0;
        bs.active = false;
        this.bossKillTime = this.time;
        // Clear all remaining hazards/projectiles/minions so player is 100% safe during the Boss shatter buffer!
        for (const bp of this.bossProjectiles) bp.active = false;
        for (const eh of this.enemyHazards) eh.active = false;
    for (const ue of this.ultEntities) ue.active = false;
    for (const ob of this.obstacles) {
      if (ob.kind === 'barricade' || ob.kind === 'saw_blade') ob.active = false;
      else if (ob.kind === 'enemy_tower') ob.fireTimer = Math.max(ob.fireTimer, 2.6);
    }
        for (const m of this.monsters) {
          if (m.active) {
            m.active = false;
            this.events.push('MONSTER_KILLED', m.x, m.y, 0, false);
          }
        }
        const bossCoinDrop = Math.max(28, Math.round(26 * this.getStageCoinUnit() * this.lineupSynergy.coinMult));
        this.runCoins += bossCoinDrop;
        const isDark = bCfg.bossTier === 'dark_hero';
        this.events.push('EXPLOSION', bs.x, bs.y, 140, true, 'mecha');
        this.events.push('BOSS_DEFEATED', bs.x, bs.y, bossCoinDrop, isDark, 'basic', bs.bossId);

        // v6.0.0 Wave A Boss Rush Gauntlet: let shatter explode cleanly for 0.85s before Draft + next Boss!
        if (this.stageRuleMode === 'boss_rush' && this.bossRushIndex + 1 < this.bossRushTotal) {
          this.bossRushIntermissionTimer = 0.85;
          this.midEventBannerText = `第 ${this.bossRushIndex + 1} 位魔王击败 · 准备迎接下一位!`;
          this.midEventBannerTimer = 1.2;
          return;
        }

        // Tightly sync 1.85s buffer with bossDeathFx.duration = 1.85s (zero awkward empty tail!)
        this.bossVictoryDelayTimer = 1.85;
        return;
      }

      // Escalating 4-Phase Demon King in Bounty Mode (scales with time AND demonTier Lv.1..10!)
      if (this.isBountyMode) {
        const nextPhase: 1 | 2 | 3 | 4 =
          this.time >= 35 ? 4 : this.time >= 23 ? 3 : this.time >= 11 ? 2 : 1;
        if (nextPhase > bs.bountyPhase) {
          bs.bountyPhase = nextPhase;
          if (nextPhase >= 2) bs.enraged = true;
          this.events.push('BOSS_ENRAGED', bs.x, bs.y, nextPhase);
          // Immediately unleash the Demon King's next bespoke attack on phase escalation!
          bs.attackTimer = 0.25;
        }
      } else {
        const shouldEnrage = !bs.enraged && bs.hp <= bs.maxHp * bCfg.enrageHpPct;
        if (shouldEnrage) {
          bs.enraged = true;
          this.events.push('BOSS_ENRAGED', bs.x, bs.y, bs.hp);
          bs.attackTimer = Math.min(bs.attackTimer, 0.35);
        }
      }

      const demonTierBoost = this.isBountyMode
        ? 1.22 + (bs.demonTier - 1) * 0.055 + (bs.bountyPhase - 1) * 0.14
        : 1.26;
      const spdMult = (bs.enraged ? bCfg.enrageSpeedMult : 1.0) * bossChillMult * (this.isBountyMode ? 1 + (bs.bountyPhase - 1) * 0.08 : 1);
      const atkMult = (bs.enraged ? Math.min(1.65, bCfg.enrageAttackMult * 1.08) : 1.0) * demonTierBoost;
      const baseAnchorY = this.isBountyMode ? 148 : 155;

      if (!this.bossEntered) {
        bs.targetY = baseAnchorY;
        bs.y += 165 * dt;
        if (bs.y >= baseAnchorY) {
          bs.y = baseAnchorY;
          this.bossEntered = true;
          this.bossMarchY = baseAnchorY;
        }
      } else {
        // Epic 20-36s Bullet-Hell Arena Boss Pressure: slower downward march (9-15 px/s) so 3x tankier Bosses
        // deliver relentless full-screen attack waves without cheaply breaching the bottom wall!
        const marchBase = this.isBountyMode ? 0 : Math.min(14.5, Math.max(9.0, bs.speed * 0.24));
        const marchSpd = bs.phaseArmorTimer > 0 || bs.stunVulnerabilityTimer > 0 ? 0 : marchBase * (bs.enraged ? 1.18 : 1.0) * bossChillMult;
        this.bossMarchY += marchSpd * dt;
        if (bs.enraged) {
          bs.targetY = baseAnchorY + Math.sin(this.time * 1.9) * (this.isBountyMode ? 28 : 42);
          const desiredY = Math.max(
            108,
            Math.min(PLAYFIELD_H - 36, this.bossMarchY + (bs.targetY - baseAnchorY))
          );
          bs.y += (desiredY - bs.y) * Math.min(1, 9.5 * dt);
        } else {
          bs.targetY = baseAnchorY;
          bs.y = this.bossMarchY;
        }

        const weavePulse = 0.9 + 0.18 * Math.sin(this.time * 2.7);
        const bossMinX = this.getPlayableMinX(34);
        const bossMaxX = this.getPlayableMaxX(34);
        bs.x += bs.vx * spdMult * weavePulse * dt;
        if (bs.x < bossMinX) {
          bs.x = bossMinX;
          bs.vx = Math.abs(bs.vx);
        } else if (bs.x > bossMaxX) {
          bs.x = bossMaxX;
          bs.vx = -Math.abs(bs.vx);
        }

        if (this.bossSilenceTimer <= 0) {
          bs.summonTimer -= dt * atkMult;
          if (bs.summonTimer <= 0) {
            bs.summonTimer = bCfg.summonInterval;
            const lane: 0 | 1 = this.rng.nextFloat() < 0.5 ? 0 : 1;
            const sumCnt = bCfg.summonCount + (bs.enraged ? 1 : 0);
            for (let s = 0; s < sumCnt; s++) {
              this.spawnMonster(
                bCfg.summonType,
                lane,
                this.stage.summonHp,
                (s - (sumCnt - 1) * 0.5) * 30,
                bs.y + 34
              );
            }
          }

          if (bs.stunVulnerabilityTimer <= 0) {
            if (bs.telegraphTimer > 0) {
              bs.telegraphTimer -= dt;
              if (bs.telegraphTimer <= 0) {
                this.executeBossAttack(bs, bCfg.projSpeed * 1.15);
              }
            } else {
              bs.attackTimer -= dt * atkMult;
              if (bs.attackTimer <= 0) {
                bs.attackTimer = bCfg.attackInterval;
                bs.telegraphTimer = bCfg.telegraphSec;
                bs.aimX = this.squadX;
                bs.aimY = this.squadY;
              }
            }
          }
        }
      }

      // 2D Boss Body Contact Damage (Heavy Boss Body Slam = 2 frogs!) + Bottom Defense Breach Check
      const bDx = bs.x - this.squadX;
      const bDy = bs.y - this.squadY;
      if (bDx * bDx + bDy * bDy <= (bs.radius + 26) * (bs.radius + 26)) {
        this.damageSquad(bs.x, bs.y, bs.enraged ? 3 : 2);
        if (this.isFinished) return;
      }
      if (bs.y + bs.radius >= PLAYFIELD_H - 34) {
        this.finishRun(false);
        return;
      }
    }

    // 10. Enemy & Boss Projectiles (Homing Missiles + Bouncing Orbs + Full-Screen Curtains + Tiered Damage!)
    const calmSlow = this.activeMode === 'calm' ? 0.68 : 1.0;
    const bounceMinX = this.getPlayableMinX(6);
    const bounceMaxX = this.getPlayableMaxX(6);
    for (const bp of this.bossProjectiles) {
      if (!bp.active) continue;

      // Smooth Homing Missile guidance toward squad!
      if (bp.homingTimer > 0) {
        bp.homingTimer -= dt;
        const speed = Math.sqrt(bp.vx * bp.vx + bp.vy * bp.vy) || 200;
        const curAng = Math.atan2(bp.vy, bp.vx);
        const desAng = Math.atan2(this.squadY - bp.y, this.squadX - bp.x);
        let diff = desAng - curAng;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const maxTurn = bp.turnRate * dt;
        const newAng = curAng + Math.max(-maxTurn, Math.min(maxTurn, diff));
        bp.vx = Math.cos(newAng) * speed;
        bp.vy = Math.sin(newAng) * speed;
      }

      bp.x += bp.vx * calmSlow * dt;
      bp.y += bp.vy * calmSlow * dt;

      if (bp.bouncesLeft > 0) {
        if (bp.x <= bounceMinX && bp.vx < 0) {
          bp.x = bounceMinX;
          bp.vx = Math.abs(bp.vx);
          bp.bouncesLeft--;
        } else if (bp.x >= bounceMaxX && bp.vx > 0) {
          bp.x = bounceMaxX;
          bp.vx = -Math.abs(bp.vx);
          bp.bouncesLeft--;
        }
      }

      if (Math.abs(bp.x - this.squadX) < 24 + bp.radius && Math.abs(bp.y - this.squadY) < 16 + bp.radius) {
        bp.active = false;
        if (
          !bp.fromMonster &&
          bp.kind === 'homing' &&
          this.boss.active &&
          this.boss.bossId === 'mutant_vamp_lord' &&
          !this.isBountyMode
        ) {
          this.boss.hp = Math.min(this.boss.maxHp, this.boss.hp + this.boss.maxHp * 0.03);
          this.events.push('AOE_RING', this.boss.x, this.boss.y, 56, false, 'devil');
        }
        this.damageSquad(bp.x, bp.y, bp.damage);
        if (this.isFinished) return;
        continue;
      }
      if (bp.y > PLAYFIELD_H + 40 || bp.y < -40 || bp.x < -22 || bp.x > PLAYFIELD_W + 22) {
        bp.active = false;
      }
    }

    // 10B. Full-Screen Telegraphed Enemy Arena Hazards (Crimson Laser Columns / Cross Beams / Meteor Blast Rings!)
    for (const eh of this.enemyHazards) {
      if (!eh.active) continue;
      if (eh.telegraphTimer > 0) {
        eh.telegraphTimer -= dt;
        if (eh.telegraphTimer <= 0) {
          eh.activeTimer = eh.maxActive;
          eh.hitCooldown = 0;
          if (eh.kind === 'meteor_ring') {
            this.events.push('EXPLOSION', eh.x, eh.y, eh.radius, true);
          } else {
            this.events.push('AOE_RING', eh.x, eh.y, 90, true, 'devil');
          }
        }
        continue;
      }
      eh.activeTimer -= dt;
      if (eh.hitCooldown > 0) eh.hitCooldown -= dt;
      if (eh.hitCooldown <= 0) {
        let hit = false;
        if (eh.kind === 'laser_col') {
          hit = Math.abs(this.squadX - eh.x) <= eh.width * 0.5 + 16;
        } else if (eh.kind === 'laser_row') {
          hit = Math.abs(this.squadY - eh.y) <= eh.width * 0.5 + 14;
        } else {
          const dx = this.squadX - eh.x;
          const dy = this.squadY - eh.y;
          const rr = eh.radius + 16;
          hit = dx * dx + dy * dy <= rr * rr;
        }
        if (hit) {
          eh.hitCooldown = 0.45;
          this.damageSquad(this.squadX, this.squadY, eh.damage);
          if (this.isFinished) return;
        }
      }
      if (eh.activeTimer <= 0) {
        eh.active = false;
      }
    }

    // 11. Rolling 1.5s Live DPS Telemetry Update
    this.dpsBucketTimer += dt;
    while (this.dpsBucketTimer >= 0.1) {
      this.dpsBucketTimer -= 0.1;
      this.dpsBucketIdx = (this.dpsBucketIdx + 1) % this.dpsBuckets.length;
      this.dpsBuckets[this.dpsBucketIdx] = 0;
    }
    let rollingDamage = 0;
    for (let i = 0; i < this.dpsBuckets.length; i++) {
      rollingDamage += this.dpsBuckets[i];
    }
    const windowSec = Math.min(1.5, Math.max(0.2, this.time));
    this.liveDps = Math.round(rollingDamage / windowSec);
  }

  /**
   * 20 款 Boss 专属差异化技能体系（由浅入深、绝不千篇一律）：
   * - 前期（Ch.1-2）：清晰易读的单机制特色（毒沼/弹墙孢子/羽刃扇/熔岩砸圈）
   * - 中期（Ch.3-5）：鲜明流派分化（追踪炎牙/夹击钳激光/加特林扫射/金箍纵劈光柱/弹珠毒锅/狙击激光列/双排舰炮墙）
   * - 后期（Ch.6-10）：复合全屏弹幕地狱（瞬移螺旋星阵/冰霜十字激光/金字塔聚能/横扫歼星激光/奇点黑洞星旋/高达终焉全弹发射）
   * - 魔王悬赏：各章魔王沿用自身标志招式，并随 demonTier (LV.1..10) 与 4 阶段层层强化！
   */
  private executeBossAttack(bs: BossState, projSpeed: number): void {
    const stepIdx = bs.attackCycle;
    bs.attackCycle++;

    const chapter = this.isBountyMode
      ? Math.max(1, Math.min(30, this.stage.id - 9100))
      : Math.max(
          1,
          Math.min(30, Math.ceil((this.stage.id >= 9000 ? this.save.unlockedStage : this.stage.id) / 10))
        );
    const bountyScale = this.isBountyMode ? 1 + (bs.demonTier - 1) * 0.045 + (bs.bountyPhase - 1) * 0.085 : 1.0;
    const spd = projSpeed * Math.min(1.42, bountyScale);
    const phase = this.isBountyMode ? bs.bountyPhase : bs.enraged ? 2 : 1;
    const isHighTier = this.isBountyMode ? bs.bountyPhase >= 3 || bs.demonTier >= 5 : bs.enraged || chapter >= 5;
    const heavyDmg = this.isBountyMode
      ? bs.demonTier >= 8
        ? 4
        : bs.demonTier >= 4 || (bs.demonTier >= 2 && bs.bountyPhase >= 4)
          ? 3
          : 2
      : bs.enraged && chapter >= 5
        ? 3
        : chapter >= 2 || bs.enraged
          ? 2
          : 1;
    const normalDmg = this.isBountyMode && (bs.demonTier >= 5 || bs.bountyPhase >= 3) ? 2 : 1;

    // v5.1 TRUE BOSS PHASE 2 / 3 / 4 SIGNATURE OVERDRIVE PATTERNS!
    // Every 2nd cycle in Phase 2 (or every cycle in Phase 3/4!) unleashes an unmistakable arena overdrive combo!
    if (!this.isBountyMode && (this.bossPhase >= 2 && (this.bossPhase >= 3 || stepIdx % 2 === 1))) {
      const arms = this.bossPhase === 4 ? 16 : this.bossPhase === 3 ? 12 : 8;
      const spinOffset = stepIdx * 0.48;
      for (let i = 0; i < arms; i++) {
        const ang = spinOffset + (i / arms) * Math.PI * 2;
        this.fireBossProjectile(
          bs.x,
          bs.y + 16,
          bs.x + Math.cos(ang) * 180,
          bs.y + 16 + Math.sin(ang) * 180,
          spd * (this.bossPhase === 4 ? 0.92 : 0.86),
          8,
          0,
          'spiral',
          normalDmg
        );
      }
      if (this.bossPhase === 4) {
        // Phase 4 Apex Laughing Demon King: Cross Lasers + Homing Finisher + Targeted Meteor!
        this.spawnEnemyHazard('laser_col', this.squadX, 400, 44, 0, heavyDmg, 0.86, 0.36);
        this.spawnEnemyHazard('laser_row', ROAD_CENTER, Math.max(360, Math.min(PLAYFIELD_H - 120, this.squadY)), 38, 0, heavyDmg, 0.96, 0.34);
        this.fireBossProjectile(bs.x - 24, bs.y + 24, this.squadX, this.squadY, spd * 0.84, 8, 0, 'homing', normalDmg, 2.1, 2.0);
        this.fireBossProjectile(bs.x + 24, bs.y + 24, this.squadX, this.squadY, spd * 0.84, 8, 0, 'homing', normalDmg, 2.1, 2.0);
      } else if (this.bossPhase === 3) {
        // Phase 3 Final Desperation: Cross Crimson Laser + Targeted Meteor Strike!
        this.spawnEnemyHazard('laser_col', this.squadX, 400, 44, 0, heavyDmg, 0.88, 0.36);
        this.spawnEnemyHazard('meteor_ring', ROAD_CENTER + (stepIdx % 2 === 0 ? -90 : 90), this.squadY - 40, 0, 56, heavyDmg, 0.92, 0.28);
      } else {
        // Phase 2 Awakening Combo: Targeted Crimson Meteor Ring + Homing Finisher!
        this.spawnEnemyHazard('meteor_ring', this.squadX, this.squadY, 0, 52, heavyDmg, 0.95, 0.26);
        this.fireBossProjectile(bs.x, bs.y + 26, this.squadX, this.squadY, spd * 0.82, 8, 0, 'homing', normalDmg, 2.0, 2.0);
      }
    }

    switch (bs.bossId) {
      // ==================== TIER 1: 入门特色机制（简洁、易读、各具辨识度） ====================
      case 'mutant_slime': {
        // 草原暴躁灰熊：毒液宽扇 ↔ 狂暴落地小毒沼圈（绝不给它违和的激光/大螺旋）
        if (bs.enraged && stepIdx % 2 === 1) {
          this.events.push('AOE_RING', bs.x, bs.y + 24, 56);
          const count = chapter >= 3 ? 3 : 2;
          this.spawnEnemyHazard('meteor_ring', this.squadX, this.squadY, 0, 50, heavyDmg, 0.98, 0.25);
          for (let k = 1; k < count; k++) {
            const rx = ROAD_LEFT + 55 + this.rng.nextFloat() * (ROAD_WIDTH - 110);
            const ry = 420 + this.rng.nextFloat() * 240;
            this.spawnEnemyHazard('meteor_ring', rx, ry, 0, 46, heavyDmg, 1.02 + k * 0.08, 0.25);
          }
          this.fireBossProjectile(bs.x, bs.y + 34, bs.aimX, bs.aimY, spd * 0.94, 10, 0, 'spore', normalDmg);
        } else {
          const offsets = bs.enraged ? [-108, -54, 0, 54, 108] : [-66, 0, 66];
          for (const ox of offsets) {
            this.fireBossProjectile(bs.x + ox * 0.14, bs.y + 34, bs.aimX + ox, bs.aimY, spd * (ox === 0 ? 1.02 : 0.92), 9, 0, 'spore', normalDmg);
          }
        }
        break;
      }

      case 'mutant_shroom': {
        // 双头毒菌奇美拉：专精「弹墙折射毒孢」+ 双排交替毒雾扇
        if (stepIdx % 2 === 1) {
          const bounces = bs.enraged ? 3 : 2;
          const cnt = bs.enraged ? 6 : 4;
          for (let i = 0; i < cnt; i++) {
            const side = i % 2 === 0 ? ROAD_LEFT + 12 : ROAD_RIGHT - 12;
            const ty = bs.y + 165 + Math.floor(i / 2) * 85;
            this.fireBossProjectile(bs.x + (i % 2 === 0 ? -18 : 18), bs.y + 30, side, ty, spd * 0.92, 8, bounces, 'spore', normalDmg);
          }
        } else {
          const fan = bs.enraged ? [-115, -58, 0, 58, 115] : [-78, -26, 26, 78];
          for (const ox of fan) {
            this.fireBossProjectile(bs.x, bs.y + 34, bs.aimX + ox, bs.aimY, spd * 0.96, 8, 1, 'spore', normalDmg);
          }
        }
        break;
      }

      case 'dark_angel': {
        // 堕落血翼天使：双翼交叉血羽齐射 ↔ 圣罚双层斜羽大扇幕（华丽高频羽刃流）
        if (stepIdx % 2 === 1 && (bs.enraged || this.isBountyMode)) {
          // Twin opposing wing cross-sweeps filling the road!
          const count = phase >= 3 ? 7 : 5;
          for (let i = 0; i < count; i++) {
            const frac = i / (count - 1);
            const targetX = ROAD_LEFT + 28 + frac * (ROAD_WIDTH - 56);
            this.fireBossProjectile(bs.x - 36, bs.y + 26, targetX, PLAYFIELD_H, spd * 0.92, 8, 0, 'spiral', normalDmg);
            this.fireBossProjectile(bs.x + 36, bs.y + 26, ROAD_RIGHT - 28 - frac * (ROAD_WIDTH - 56), PLAYFIELD_H, spd * 0.84, 8, 0, 'spiral', normalDmg);
          }
          if (phase >= 3) {
            this.fireBossHomingSalvo(bs, 2, spd * 0.72, heavyDmg);
          }
        } else {
          const offsets = bs.enraged ? [-132, -88, -44, 0, 44, 88, 132] : [-92, -46, 0, 46, 92];
          for (const ox of offsets) {
            this.fireBossProjectile(bs.x + ox * 0.16, bs.y + 32, bs.aimX + ox, bs.aimY, spd * (0.98 - Math.abs(ox) * 0.0008), 8, 0, 'heavy', ox === 0 ? heavyDmg : normalDmg);
          }
        }
        break;
      }

      case 'dark_devil': {
        // 熔岩炼狱恶魔：专精「熔岩前扑 + 全场天降陨石红圈轰炸」
        if (stepIdx % 2 === 1) {
          this.events.push('AOE_RING', bs.x, bs.y + 18, 72, true, 'devil');
          const rings = this.isBountyMode ? Math.min(6, 2 + bs.bountyPhase) : bs.enraged ? 5 : 3;
          this.spawnEnemyHazard('meteor_ring', this.squadX, this.squadY, 0, 56, heavyDmg, 0.92, 0.28);
          for (let k = 1; k < rings; k++) {
            const rx = ROAD_LEFT + 44 + this.rng.nextFloat() * (ROAD_WIDTH - 88);
            const ry = 340 + this.rng.nextFloat() * 340;
            this.spawnEnemyHazard('meteor_ring', rx, ry, 0, 52, heavyDmg, 0.92 + k * 0.08, 0.28);
          }
          // Flanking magma boulders
          this.fireBossProjectile(bs.x - 22, bs.y + 34, bs.aimX - 74, bs.aimY, spd * 0.9, 10, 0, 'heavy', heavyDmg);
          this.fireBossProjectile(bs.x + 22, bs.y + 34, bs.aimX + 74, bs.aimY, spd * 0.9, 10, 0, 'heavy', heavyDmg);
        } else {
          if (!this.isBountyMode) {
            this.bossMarchY = Math.min(PLAYFIELD_H - 180, this.bossMarchY + 18);
            bs.y = Math.min(PLAYFIELD_H - 180, bs.y + 18);
          }
          this.events.push('AOE_RING', bs.x, bs.y + 18, 60);
          const fan = bs.enraged ? [-102, -51, 0, 51, 102] : [-60, 0, 60];
          for (const ox of fan) {
            this.fireBossProjectile(bs.x + ox * 0.15, bs.y + 36, bs.aimX + ox, bs.aimY, spd * (ox === 0 ? 1.08 : 0.95), 10, 0, 'heavy', heavyDmg);
          }
        }
        break;
      }

      // ==================== TIER 2: 进阶鲜明机制分化（Ch.2-5 招牌绝活） ====================
      case 'mutant_glutton': {
        // 双头荒漠巨蜥王：专精「满屏弹珠台辣油乱弹」+ 双头异向连喷
        const bounces = bs.enraged ? 3 : 2;
        if (stepIdx % 2 === 1) {
          const pinballs = bs.enraged ? 6 : 4;
          for (let i = 0; i < pinballs; i++) {
            const side = i % 2 === 0 ? ROAD_LEFT + 12 : ROAD_RIGHT - 12;
            const dropY = bs.y + 140 + i * 52;
            this.fireBossProjectile(bs.x + (i % 2 === 0 ? -24 : 24), bs.y + 32, side, dropY, spd * 0.96, 10, bounces, 'heavy', normalDmg);
          }
        } else {
          this.fireBossProjectile(bs.x - 24, bs.y + 34, bs.aimX - 85, bs.aimY, spd, 10, 1, 'heavy', heavyDmg);
          this.fireBossProjectile(bs.x - 16, bs.y + 36, bs.aimX - 24, bs.aimY, spd * 1.04, 10, 1, 'heavy', heavyDmg);
          this.fireBossProjectile(bs.x + 16, bs.y + 36, bs.aimX + 24, bs.aimY, spd * 1.04, 10, 1, 'heavy', heavyDmg);
          this.fireBossProjectile(bs.x + 24, bs.y + 34, bs.aimX + 85, bs.aimY, spd, 10, 1, 'heavy', heavyDmg);
        }
        break;
      }

      case 'mutant_lava': {
        // 狂暴恶犬猎手：早期「追踪炎牙导弹」专精 + 恶犬横扑火球
        if (stepIdx % 2 === 1) {
          this.fireBossHomingSalvo(bs, bs.enraged ? 3 : 2, spd * 0.72, heavyDmg);
          this.fireBossProjectile(bs.x - 22, bs.y + 34, bs.aimX - 82, bs.aimY, spd * 0.94, 9, 0, 'heavy', normalDmg);
          this.fireBossProjectile(bs.x + 22, bs.y + 34, bs.aimX + 82, bs.aimY, spd * 0.94, 9, 0, 'heavy', normalDmg);
        } else {
          const lungeDir = bs.aimX >= bs.x ? 1 : -1;
          bs.x = Math.max(ROAD_LEFT + 54, Math.min(ROAD_RIGHT - 54, bs.x + lungeDir * 36));
          this.events.push('AOE_RING', bs.x, bs.y + 20, 52);
          const boulders = bs.enraged ? [-110, -55, 0, 55, 110] : [-72, 0, 72];
          for (const ox of boulders) {
            this.fireBossProjectile(bs.x + ox * 0.16, bs.y + 34, bs.aimX + ox, bs.aimY, spd * 0.96, 10, 0, 'heavy', heavyDmg);
          }
        }
        break;
      }

      case 'mutant_anchor': {
        // 重甲铁钳巨蟹：左右两侧「双钳封边激光列」逼你走中路 ↔ 宽幅钩索弧网
        if (stepIdx % 2 === 1) {
          // Twin outer pincer laser columns compressing the player inward!
          const inset = bs.enraged ? 82 : 58;
          this.spawnEnemyHazard('laser_col', ROAD_LEFT + inset, PLAYFIELD_H * 0.5, 44, 0, heavyDmg, 0.9, 0.42);
          this.spawnEnemyHazard('laser_col', ROAD_RIGHT - inset, PLAYFIELD_H * 0.5, 44, 0, heavyDmg, 0.9, 0.42);
          this.fireBossProjectile(bs.x, bs.y + 36, bs.aimX, bs.aimY, spd * 0.96, 10, 0, 'heavy', heavyDmg);
        } else {
          const arc = bs.enraged ? [-135, -90, -45, 0, 45, 90, 135] : [-112, -56, 0, 56, 112];
          for (const ox of arc) {
            const bounce = bs.enraged && Math.abs(ox) >= 112 ? 1 : 0;
            this.fireBossProjectile(bs.x + ox * 0.18, bs.y + 34, bs.aimX + ox, bs.aimY, spd * (1.04 - Math.abs(ox) * 0.001), 9, bounce, 'orb', normalDmg);
          }
        }
        break;
      }

      case 'mutant_armor': {
        // 重装加特林机兵：专精「双层错速加特林高频扫射弹幕」+ 穿甲重炮
        const cols = bs.enraged ? 7 : 5;
        const spread = 136;
        for (let i = 0; i < cols; i++) {
          const ox = -spread + (2 * spread * i) / (cols - 1);
          // Fast outer burst + slightly slower second staggered layer = iconic Gatling stream!
          this.fireBossProjectile(bs.x + ox * 0.16, bs.y + 34, bs.aimX + ox, bs.aimY, spd * 1.12, 7, 0, 'orb', normalDmg);
          if (stepIdx % 2 === 1 || bs.enraged) {
            this.fireBossProjectile(bs.x + ox * 0.16, bs.y + 20, bs.aimX + ox * 0.72, bs.aimY, spd * 0.84, 8, 0, 'heavy', heavyDmg);
          }
        }
        break;
      }

      case 'dark_wukong': {
        // 六耳魔猿黑化大圣：残影瞬步月牙弧斩 ↔ 「金箍棒从天纵劈超粗激光柱」+ 狂暴分身追踪
        if (stepIdx % 2 === 1) {
          // Staff Slam Vertical Beam locking directly onto player's current X (readable 0.94s telegraph!)
          const slamX = Math.max(ROAD_LEFT + 34, Math.min(ROAD_RIGHT - 34, this.squadX));
          this.spawnEnemyHazard('laser_col', slamX, PLAYFIELD_H * 0.5, bs.enraged ? 52 : 44, 0, heavyDmg, 0.94, 0.38);
          if (phase >= 3) {
            const altX = slamX > ROAD_CENTER ? ROAD_LEFT + 78 : ROAD_RIGHT - 78;
            this.spawnEnemyHazard('laser_col', altX, PLAYFIELD_H * 0.5, 42, 0, heavyDmg, 1.12, 0.36);
          }
          const sideArc = [-102, -52, 52, 102];
          for (const ox of sideArc) {
            this.fireBossProjectile(bs.x, bs.y + 32, bs.aimX + ox, bs.aimY, spd * 0.88, 9, 0, 'spiral', normalDmg);
          }
        } else {
          const dashDir = bs.aimX >= bs.x ? 1 : -1;
          bs.x = Math.max(ROAD_LEFT + 52, Math.min(ROAD_RIGHT - 52, bs.x + dashDir * 56));
          bs.vx = dashDir * Math.abs(bs.vx);
          this.events.push('AOE_RING', bs.x, bs.y + 16, 54);
          const arcOffsets = bs.enraged ? [-124, -62, 0, 62, 124] : [-96, -32, 32, 96];
          for (const ox of arcOffsets) {
            this.fireBossProjectile(bs.x + ox * 0.18, bs.y + 32, bs.aimX + ox, bs.aimY, spd * (1.02 - Math.abs(ox) * 0.0011), 9, 0, 'heavy', ox === 0 ? heavyDmg : normalDmg);
          }
          if (phase >= 4) {
            this.fireBossHomingSalvo(bs, 2, spd * 0.7, heavyDmg);
          }
        }
        break;
      }

      case 'dark_chef': {
        // 饕餮毒汤暗黑厨神：连环弹墙毒锅弹球 ↔ 「沸油爆裂圈 + 追踪辣油肉丸」
        if (stepIdx % 2 === 1) {
          this.fireBossHomingSalvo(bs, phase >= 3 ? 3 : 2, spd * 0.72, heavyDmg);
          const oilRings = phase >= 3 ? 4 : 2;
          this.spawnEnemyHazard('meteor_ring', this.squadX, this.squadY, 0, 52, heavyDmg, 0.94, 0.26);
          for (let k = 1; k < oilRings; k++) {
            this.spawnEnemyHazard('meteor_ring', ROAD_LEFT + 52 + this.rng.nextFloat() * (ROAD_WIDTH - 104), 380 + this.rng.nextFloat() * 280, 0, 48, heavyDmg, 0.98 + k * 0.08, 0.26);
          }
        } else {
          const bounces = bs.enraged ? 3 : 2;
          const cnt = bs.enraged ? 5 : 3;
          for (let i = 0; i < cnt; i++) {
            const tx = i === 0 ? bs.aimX : i % 2 === 1 ? ROAD_LEFT + 10 : ROAD_RIGHT - 10;
            const ty = i === 0 ? bs.aimY : bs.y + 170 + i * 48;
            this.fireBossProjectile(bs.x + (i - Math.floor(cnt / 2)) * 14, bs.y + 34, tx, ty, spd * 0.96, 10, bounces, 'heavy', heavyDmg);
          }
        }
        break;
      }

      case 'dark_agent': {
        // 终结者半机械特工：专精「全屏多道红线狙击锁定激光列」↔ 超高速五连轨炮连射
        if (stepIdx % 2 === 1) {
          this.fireBossFullScreenHazard(bs, 'laser_col', heavyDmg);
          // High-velocity center sniper bolt down the safe lane!
          this.fireBossProjectile(bs.x, bs.y + 32, bs.aimX, bs.aimY, spd * 1.24, 8, 0, 'heavy', heavyDmg);
        } else {
          const offsets = bs.enraged ? [-96, -48, 0, 48, 96] : [-64, 0, 64];
          for (const ox of offsets) {
            this.fireBossProjectile(bs.x + ox * 0.2, bs.y + 28, bs.aimX + ox, bs.aimY, spd * 1.18, 7, 0, 'heavy', heavyDmg);
          }
          if (phase >= 3) {
            this.fireBossHomingSalvo(bs, 2, spd * 0.78, heavyDmg);
          }
        }
        break;
      }

      case 'dark_pirate': {
        // 深海幽灵黑胡子：专精「双排错位缺口舰炮弹幕墙」↔ 追踪幽灵锚弹
        const cols = 6;
        const span = ROAD_WIDTH - 52;
        const gap1 = Math.floor(this.rng.nextFloat() * cols);
        const wallSpeed = spd * (bs.enraged ? 1.02 : 0.92);
        for (let k = 0; k < cols; k++) {
          if (k === gap1) continue;
          const colX = ROAD_LEFT + 26 + (span * k) / (cols - 1);
          this.fireBossProjectile(colX, bs.y + 36, colX, PLAYFIELD_H + 40, wallSpeed, 9, 0, 'heavy', heavyDmg);
        }
        if (bs.enraged || stepIdx % 2 === 1) {
          // Second staggered wall with a DIFFERENT gap further back!
          const gap2 = (gap1 + 2 + Math.floor(this.rng.nextFloat() * 2)) % cols;
          for (let k = 0; k < cols; k++) {
            if (k === gap2) continue;
            const colX = ROAD_LEFT + 26 + (span * k) / (cols - 1);
            this.fireBossProjectile(colX, bs.y - 18, colX, PLAYFIELD_H + 40, wallSpeed * 0.8, 9, 0, 'orb', normalDmg);
          }
        }
        if (stepIdx % 2 === 1) {
          this.fireBossHomingSalvo(bs, phase >= 3 ? 3 : 2, spd * 0.7, heavyDmg);
        }
        break;
      }

      // ==================== TIER 3: 高阶复合全屏弹幕地狱（Ch.6-10 终盘压轴） ====================
      case 'mutant_mummy': {
        // 沙漠赤尾毒蝎：双侧 X 型交叉诅咒刃阵 ↔ 追踪金甲虫 + 诅咒红圈
        if (stepIdx % 2 === 1) {
          this.fireBossHomingSalvo(bs, bs.enraged ? 3 : 2, spd * 0.72, heavyDmg);
          this.spawnEnemyHazard('meteor_ring', this.squadX, this.squadY, 0, 54, heavyDmg, 0.92, 0.26);
          if (bs.enraged) {
            this.spawnEnemyHazard('meteor_ring', ROAD_CENTER + (this.squadX > ROAD_CENTER ? -95 : 95), this.squadY - 40, 0, 52, heavyDmg, 0.98, 0.26);
          }
        } else {
          const leftSx = Math.max(ROAD_LEFT + 20, bs.x - 42);
          const rightSx = Math.min(ROAD_RIGHT - 20, bs.x + 42);
          const spreads = bs.enraged ? [34, 82, 130] : [44, 96];
          for (const sx of spreads) {
            this.fireBossProjectile(leftSx, bs.y + 30, bs.aimX + sx, bs.aimY, spd * 0.96, 9, 1, 'spiral', normalDmg);
            this.fireBossProjectile(rightSx, bs.y + 30, bs.aimX - sx, bs.aimY, spd * 0.96, 9, 1, 'spiral', normalDmg);
          }
          this.fireBossProjectile(bs.x, bs.y + 36, bs.aimX, bs.aimY, spd * 1.08, 9, 0, 'heavy', heavyDmg);
        }
        break;
      }

      case 'mutant_ape': {
        // 獠牙狂犬巨猿：猛踏横跳 + 扇形飞石雨 ↔ 「横向震地激光波」（逼玩家上下 2D 躲避！）
        const stompDir = bs.aimX >= bs.x ? 1 : -1;
        bs.x = Math.max(ROAD_LEFT + 52, Math.min(ROAD_RIGHT - 52, bs.x + stompDir * 44));
        this.events.push('AOE_RING', bs.x, bs.y + 20, 62);
        if (stepIdx % 2 === 1) {
          const rowY = Math.max(360, Math.min(PLAYFIELD_H - 95, this.squadY));
          this.spawnEnemyHazard('laser_row', ROAD_CENTER, rowY, 42, 0, heavyDmg, 0.92, 0.36);
          const rocks = [-120, -60, 0, 60, 120];
          for (const ox of rocks) {
            this.fireBossProjectile(bs.x, bs.y + 36, bs.aimX + ox, bs.aimY, spd * 0.94, 10, 0, 'heavy', heavyDmg);
          }
        } else {
          const rocks = bs.enraged ? [-132, -88, -44, 0, 44, 88, 132] : [-90, -45, 0, 45, 90];
          for (const ox of rocks) {
            this.fireBossProjectile(bs.x + ox * 0.14, bs.y + 34, bs.aimX + ox, bs.aimY, spd * 1.02, 10, 0, 'heavy', heavyDmg);
          }
        }
        break;
      }

      case 'dark_wizard': {
        // 幽冥死灵大法师：专精「闪现瞬移 + 全屏 360° 符文螺旋星阵 + 追踪幽魂弹」
        this.events.push('FROST_RING', bs.x, bs.y, 56);
        const nextX = ROAD_LEFT + 70 + this.rng.nextFloat() * (ROAD_WIDTH - 140);
        bs.x = nextX;
        this.events.push('FROST_RING', bs.x, bs.y, 56);
        if (stepIdx % 2 === 1) {
          const spiralN = this.isBountyMode ? Math.min(18, 10 + bs.bountyPhase * 2) : bs.enraged ? 16 : 12;
          this.fireBossSpiralCurtain(bs, spiralN, spd * 0.78, normalDmg);
          this.fireBossHomingSalvo(bs, phase >= 3 ? 3 : 2, spd * 0.72, heavyDmg);
        } else {
          const spiralN = bs.enraged ? 12 : 8;
          this.fireBossSpiralCurtain(bs, spiralN, spd * 0.84, heavyDmg);
        }
        break;
      }

      case 'mutant_golem': {
        // 远古符文晶石巨像：专精「冰霜十字（一纵一横）棱镜激光」+ 折射冰枪阵
        this.events.push('FROST_RING', bs.x, bs.y + 20, 56);
        if (stepIdx % 2 === 1) {
          // Cross-hair crystal laser centered on player!
          const cx = Math.max(ROAD_LEFT + 36, Math.min(ROAD_RIGHT - 36, this.squadX));
          const cy = Math.max(360, Math.min(PLAYFIELD_H - 95, this.squadY));
          this.spawnEnemyHazard('laser_col', cx, PLAYFIELD_H * 0.5, 42, 0, heavyDmg, 0.92, 0.38);
          this.spawnEnemyHazard('laser_row', ROAD_CENTER, cy, 38, 0, heavyDmg, 1.06, 0.34);
          this.fireBossProjectile(bs.x - 28, bs.y + 32, bs.aimX - 84, bs.aimY, spd * 1.05, 8, 1, 'spiral', normalDmg);
          this.fireBossProjectile(bs.x + 28, bs.y + 32, bs.aimX + 84, bs.aimY, spd * 1.05, 8, 1, 'spiral', normalDmg);
        } else {
          const lances = bs.enraged ? [-118, -59, 0, 59, 118] : [-78, 0, 78];
          for (const ox of lances) {
            this.fireBossProjectile(bs.x + ox * 0.2, bs.y + 32, bs.aimX + ox, bs.aimY, spd * (ox === 0 ? 0.82 : 1.12), ox === 0 ? 12 : 8, 1, 'heavy', heavyDmg);
          }
        }
        break;
      }

      case 'dark_pharaoh': {
        // 冥界阿努比斯法老：双层 X 交叉圣甲虫刃 ↔ 「金字塔 3 柱聚能激光 + 流沙诅咒圈」
        if (stepIdx % 2 === 1) {
          this.fireBossFullScreenHazard(bs, 'laser_col', heavyDmg);
          this.spawnEnemyHazard('meteor_ring', this.squadX, this.squadY, 0, 54, heavyDmg, 1.18, 0.26);
        } else {
          const leftSx = Math.max(ROAD_LEFT + 20, bs.x - 48);
          const rightSx = Math.min(ROAD_RIGHT - 20, bs.x + 48);
          const angles = bs.enraged ? [28, 76, 126] : [36, 88];
          for (const ox of angles) {
            this.fireBossProjectile(leftSx, bs.y + 30, bs.aimX + ox, bs.aimY, spd * 0.98, 9, 0, 'spiral', normalDmg);
            this.fireBossProjectile(rightSx, bs.y + 30, bs.aimX - ox, bs.aimY, spd * 0.98, 9, 0, 'spiral', normalDmg);
          }
          this.fireBossHomingSalvo(bs, phase >= 3 ? 2 : 1, spd * 0.72, heavyDmg);
        }
        break;
      }

      case 'mutant_starship': {
        // 母舰歼星机械巨兽：双翼 8 弹轨道齐射 ↔ 「双道横扫歼星激光 + 追踪无人机导弹」
        if (stepIdx % 2 === 1) {
          const y1 = Math.max(350, Math.min(PLAYFIELD_H - 150, this.squadY - 45));
          const y2 = Math.min(PLAYFIELD_H - 72, y1 + 115);
          this.spawnEnemyHazard('laser_row', ROAD_CENTER, y1, 36, 0, heavyDmg, 0.9, 0.34);
          if (bs.enraged) {
            this.spawnEnemyHazard('laser_row', ROAD_CENTER, y2, 36, 0, heavyDmg, 1.24, 0.34);
          }
          this.fireBossHomingSalvo(bs, 2, spd * 0.76, heavyDmg);
        } else {
          const leftWingX = Math.max(ROAD_LEFT + 22, bs.x - 32);
          const rightWingX = Math.min(ROAD_RIGHT - 22, bs.x + 32);
          const fan = bs.enraged ? [16, 62, 108, 148] : [20, 68, 112];
          for (const ox of fan) {
            this.fireBossProjectile(leftWingX, bs.y + 30, bs.aimX - ox, bs.aimY, spd * 1.04, 7, 0, 'orb', normalDmg);
            this.fireBossProjectile(rightWingX, bs.y + 30, bs.aimX + ox, bs.aimY, spd * 1.04, 7, 0, 'orb', normalDmg);
          }
        }
        break;
      }

      case 'dark_astro': {
        // 深空奇点黑洞宇航鼠：中心巨型慢速奇点核 + 14 弹星旋弹幕 ↔ 「全屏星陨红圈阵 + 追踪脉冲」
        this.events.push('FROST_RING', bs.x, bs.y + 28, 54);
        if (stepIdx % 2 === 1) {
          this.fireBossFullScreenHazard(bs, 'meteor_ring', heavyDmg);
          this.fireBossHomingSalvo(bs, phase >= 3 ? 3 : 2, spd * 0.74, heavyDmg);
        } else {
          this.fireBossProjectile(bs.x, bs.y + 36, bs.aimX, bs.aimY, spd * 0.56, 14, 0, 'heavy', heavyDmg);
          this.fireBossSpiralCurtain(bs, bs.enraged ? 16 : 12, spd * 0.8, normalDmg);
        }
        break;
      }

      case 'dark_mecha': {
        // 终焉暴走赤红高达鼠（最终大魔王！）：三段全武器终焉弹幕地狱压轴演出
        const mechaCycle = stepIdx % 3;
        if (mechaCycle === 0) {
          // Salvo 1: Twin shoulder 8-missile fan + 2 Homing Missiles
          const leftPodX = Math.max(ROAD_LEFT + 22, bs.x - 30);
          const rightPodX = Math.min(ROAD_RIGHT - 22, bs.x + 30);
          const fan = [14, 56, 102, 146];
          for (const ox of fan) {
            this.fireBossProjectile(leftPodX, bs.y + 30, bs.aimX - ox, bs.aimY, spd * 1.04, 8, 0, 'heavy', heavyDmg);
            this.fireBossProjectile(rightPodX, bs.y + 30, bs.aimX + ox, bs.aimY, spd * 1.04, 8, 0, 'heavy', heavyDmg);
          }
          this.fireBossHomingSalvo(bs, isHighTier ? 3 : 2, spd * 0.76, heavyDmg);
        } else if (mechaCycle === 1) {
          // Salvo 2: 18-orb Crimson Nova Full-Screen Spiral + Homing Missiles
          this.fireBossSpiralCurtain(bs, isHighTier ? 18 : 14, spd * 0.82, normalDmg);
          this.fireBossHomingSalvo(bs, 2, spd * 0.74, heavyDmg);
        } else {
          // Salvo 3: Full-Screen Laser Columns + Staggered Meteor Rings (true Final Boss spectacle!)
          this.fireBossFullScreenHazard(bs, 'laser_col', heavyDmg);
          if (isHighTier) {
            this.fireBossFullScreenHazard(bs, 'meteor_ring', heavyDmg, 0.55);
          }
        }
        break;
      }

      case 'dark_abyss_dragon': {
        // v5.0 第二卷200关大结局魔王·深渊灭世黑龙皇：双龙吐息扇幕 ↔ 熔岩陨星阵 ↔ 龙炎螺旋
        const dCycle = stepIdx % 3;
        if (dCycle === 0) {
          const offsets = [-136, -92, -46, 0, 46, 92, 136];
          for (const ox of offsets) {
            this.fireBossProjectile(bs.x - 24, bs.y + 34, bs.aimX + ox, bs.aimY, spd * 1.02, 10, 0, 'heavy', heavyDmg);
          }
          this.fireBossHomingSalvo(bs, 3, spd * 0.78, heavyDmg);
        } else if (dCycle === 1) {
          this.fireBossFullScreenHazard(bs, 'meteor_ring', heavyDmg);
          this.fireBossSpiralCurtain(bs, 14, spd * 0.84, normalDmg);
        } else {
          this.fireBossFullScreenHazard(bs, 'laser_col', heavyDmg);
          this.fireBossHomingSalvo(bs, 2, spd * 0.76, heavyDmg);
        }
        break;
      }

      case 'dark_cosmos_god': {
        // v5.0 第三卷300关终极神魔·终焉暗星创世神：星河20臂螺旋 ↔ 十字创世光柱 ↔ 全屏星辰坠落
        const cCycle = stepIdx % 3;
        if (cCycle === 0) {
          this.fireBossSpiralCurtain(bs, 20, spd * 0.86, normalDmg);
          this.fireBossHomingSalvo(bs, 3, spd * 0.8, heavyDmg);
        } else if (cCycle === 1) {
          this.fireBossFullScreenHazard(bs, 'laser_col', heavyDmg);
          this.spawnEnemyHazard('laser_row', ROAD_CENTER, Math.max(360, Math.min(PLAYFIELD_H - 120, this.squadY)), 38, 0, heavyDmg, 0.92, 0.36);
        } else {
          this.fireBossFullScreenHazard(bs, 'meteor_ring', heavyDmg);
          this.fireBossSpiralCurtain(bs, 16, spd * 0.82, normalDmg);
        }
        break;
      }

      case 'mutant_vamp_lord': {
        // 夜行吸血蝙蝠领主：3连扇形暗红血弹 + 召唤夜行吸血蝙蝠 + 2发追踪吸血球（命中回3%血量）
        const fan = bs.enraged ? [-92, -46, 0, 46, 92] : [-56, 0, 56];
        for (const ox of fan) {
          this.fireBossProjectile(bs.x, bs.y + 34, bs.aimX + ox, bs.aimY, spd * 0.98, 8, 0, 'heavy', normalDmg);
        }
        this.fireBossHomingSalvo(bs, bs.enraged ? 3 : 2, spd * 0.74, normalDmg);
        if (stepIdx % 2 === 0) {
          this.spawnMonster('vamp_frog', this.rng.nextFloat() < 0.5 ? 0 : 1, this.stage.summonHp * 0.9, 0, bs.y + 36);
        }
        break;
      }

      case 'mutant_jester_king': {
        // 马戏团大魔术狐：跨道瞬移对侧 + 7弹交错戏法弹幕 + 召唤马戏杂耍狐
        const minBx = this.getPlayableMinX(38);
        const maxBx = this.getPlayableMaxX(38);
        bs.x = bs.x > ROAD_CENTER ? minBx + 18 : maxBx - 18;
        this.events.push('AOE_RING', bs.x, bs.y, 68, false, 'devil');
        const trickOffsets = [-126, -84, -42, 0, 42, 84, 126];
        for (let ti = 0; ti < trickOffsets.length; ti++) {
          const speedJitter = ti % 2 === 0 ? 1.06 : 0.78;
          this.fireBossProjectile(bs.x, bs.y + 32, bs.aimX + trickOffsets[ti], bs.aimY, spd * speedJitter, 7, 0, 'spiral', normalDmg);
        }
        if (stepIdx % 2 === 1) {
          this.spawnMonster('jester_frog', bs.x < ROAD_CENTER ? 1 : 0, this.stage.summonHp * 0.85, 0, bs.y + 32);
        }
        break;
      }

      case 'mutant_ice_titan': {
        // 极寒冰霜巨像：双侧竖向冰霜激光列封路 + 中央冰晶扇弹
        this.events.push('FROST_RING', bs.x, bs.y + 24, 72);
        const pMin = this.getPlayableMinX(24);
        const pMax = this.getPlayableMaxX(24);
        const span = pMax - pMin;
        this.spawnEnemyHazard('laser_col', pMin + span * 0.2, PLAYFIELD_H * 0.5, 40, 0, heavyDmg, 0.94, 0.38);
        this.spawnEnemyHazard('laser_col', pMax - span * 0.2, PLAYFIELD_H * 0.5, 40, 0, heavyDmg, 0.94, 0.38);
        const iceFan = bs.enraged ? [-72, -36, 0, 36, 72] : [-44, 0, 44];
        for (const ox of iceFan) {
          this.fireBossProjectile(bs.x, bs.y + 36, bs.aimX + ox, bs.aimY, spd * 0.9, 8, 0, 'spore', normalDmg);
        }
        break;
      }

      case 'mutant_hive_queen': {
        // 千翼蜂后：高频10臂蜂刺螺旋 + 召唤3只高速越盾蚊子蜂群
        this.fireBossSpiralCurtain(bs, bs.enraged ? 12 : 10, spd * 0.84, normalDmg);
        const baseLane: 0 | 1 = bs.x < ROAD_CENTER ? 0 : 1;
        for (let s = 0; s < 3; s++) {
          this.spawnMonster('mosquito_frog', baseLane, this.stage.summonHp * 0.62, (s - 1) * 32, bs.y + 30);
        }
        break;
      }

      case 'mutant_phantom_ninja': {
        // 幽影忍鼬：影袭切位 + 3路穿透反弹手里剑 (bouncesLeft = 1)
        const minNx = this.getPlayableMinX(36);
        const maxNx = this.getPlayableMaxX(36);
        bs.x = Math.max(minNx, Math.min(maxNx, PLAYFIELD_W - this.squadX));
        this.events.push('FROST_RING', bs.x, bs.y, 58);
        const shurikens = bs.enraged ? [-118, -58, 0, 58, 118] : [-82, 0, 82];
        for (const ox of shurikens) {
          this.fireBossProjectile(bs.x, bs.y + 30, bs.aimX + ox, bs.aimY, spd * 1.12, 7, 1, 'spiral', normalDmg);
        }
        break;
      }

      case 'mutant_iron_dreadnought': {
        // 重装双盾铁甲战舰：双翼重炮齐射 (heavy) + 地面双陨石轰炸圈
        const minDx = this.getPlayableMinX(26);
        const maxDx = this.getPlayableMaxX(26);
        const leftCanon = Math.max(minDx, bs.x - 32);
        const rightCanon = Math.min(maxDx, bs.x + 32);
        for (const ox of [-52, 0, 52]) {
          this.fireBossProjectile(leftCanon, bs.y + 32, bs.aimX + ox - 24, bs.aimY, spd * 0.94, 10, 0, 'heavy', heavyDmg);
          this.fireBossProjectile(rightCanon, bs.y + 32, bs.aimX + ox + 24, bs.aimY, spd * 0.94, 10, 0, 'heavy', heavyDmg);
        }
        this.spawnEnemyHazard('meteor_ring', Math.max(minDx + 20, Math.min(maxDx - 20, this.squadX - 42)), this.squadY, 0, 50, heavyDmg, 0.96, 0.26);
        this.spawnEnemyHazard('meteor_ring', Math.max(minDx + 20, Math.min(maxDx - 20, this.squadX + 42)), this.squadY - 36, 0, 50, heavyDmg, 1.06, 0.26);
        break;
      }

      case 'mutant_chili_emperor': {
        // 爆辣火锅暴君：全屏3枚红油陨石预警圈 + 12臂爆辣火环螺旋
        this.fireBossFullScreenHazard(bs, 'meteor_ring', heavyDmg);
        this.fireBossSpiralCurtain(bs, bs.enraged ? 14 : 12, spd * 0.82, normalDmg);
        break;
      }

      case 'mutant_clockwork_owl': {
        // 齿轮时间枭王：双层反向齿轮错速螺旋弹 + 横向扫屏激光
        this.fireBossSpiralCurtain(bs, 8, spd * 0.68, normalDmg);
        this.fireBossSpiralCurtain(bs, 8, spd * 1.02, normalDmg);
        const sweepY = Math.max(380, Math.min(PLAYFIELD_H - 110, this.squadY));
        this.spawnEnemyHazard('laser_row', ROAD_CENTER, sweepY, 34, 0, heavyDmg, 0.95, 0.34);
        break;
      }

      default: {
        const fan = bs.enraged ? [-96, -48, 0, 48, 96] : [-58, 0, 58];
        for (const ox of fan) {
          this.fireBossProjectile(bs.x, bs.y + 36, bs.aimX + ox, bs.aimY, spd * 0.96, 8, 0, 'orb', normalDmg);
        }
        break;
      }
    }
  }

  private fireBossSpiralCurtain(
    bs: BossState,
    count: number,
    speed: number,
    damage = 1
  ): void {
    const n = Math.max(6, Math.min(22, count));
    const phaseOff = (bs.attackCycle * 0.41 + this.time * 0.7) % (Math.PI * 2);
    this.events.push('AOE_RING', bs.x, bs.y + 12, 82, true, 'devil');
    for (let i = 0; i < n; i++) {
      const ang = phaseOff + (i / n) * Math.PI * 2;
      const tx = bs.x + Math.cos(ang) * 180;
      const ty = bs.y + 16 + Math.sin(ang) * 180;
      this.fireBossProjectile(bs.x, bs.y + 16, tx, ty, speed, 8, 0, 'spiral', damage);
    }
  }

  private fireBossHomingSalvo(
    bs: BossState,
    count: number,
    speed: number,
    damage = 2
  ): void {
    const n = Math.max(1, Math.min(5, count));
    for (let i = 0; i < n; i++) {
      const spread = (i - (n - 1) * 0.5) * 34;
      const sx = Math.max(ROAD_LEFT + 18, Math.min(ROAD_RIGHT - 18, bs.x + spread));
      this.fireBossProjectile(
        sx,
        bs.y + 28,
        this.squadX + spread * 2.2,
        this.squadY,
        speed,
        9,
        0,
        'homing',
        damage,
        2.15,
        2.85,
        false
      );
    }
  }

  private updateStageAffixDirector(dt: number): void {
    const affix = this.stage.affix;
    if (!affix || affix === 'none' || this.isBountyMode || this.stage.id >= 9000) return;
    this.affixPulseTimer -= dt;
    if (this.affixPulseTimer > 0) return;

    if (affix === 'frost_wind') {
      this.affixPulseTimer = 6.0;
      const chip = Math.max(12, this.getMetaBaseDamage() * 0.85);
      for (const m of this.monsters) {
        if (!m.active || m.hp <= 0) continue;
        m.chillTimer = Math.max(m.chillTimer, 2.2);
        const dmg = Math.min(m.hp, chip);
        m.hp -= dmg;
        this.recordLiveDamage(dmg);
      }
      this.events.push('FROST_RING', ROAD_CENTER, 320, 120, false, 'astro');
    } else if (affix === 'shadow_rift') {
      this.affixPulseTimer = 7.2;
      const lane: 0 | 1 = this.rng.nextFloat() < 0.5 ? 0 : 1;
      const hz = this.allocHazard();
      hz.active = true;
      hz.kind = 'lane_portal';
      hz.lane = lane;
      hz.x = this.laneCenterX(lane);
      hz.y = -20;
      hz.radius = 34;
      hz.timer = 7.5;
      hz.maxTimer = 7.5;
      hz.triggered = false;
    } else if (affix === 'grav_pulse') {
      this.affixPulseTimer = 5.5;
      for (const m of this.monsters) {
        if (!m.active || m.hp <= 0) continue;
        m.x += (ROAD_CENTER - m.x) * 0.36;
      }
      this.events.push('FROST_RING', ROAD_CENTER, 340, 110, false, 'cosmos_god');
    } else {
      // frenzy_tide passive speed (+12%) & ult charge (+25%) already active continuously
      this.affixPulseTimer = 99;
    }
  }

  private fireBossFullScreenHazard(
    bs: BossState,
    mode: 'laser_col' | 'meteor_ring',
    damage = 2,
    extraTelegraphDelay = 0
  ): void {
    const pMin = this.getPlayableMinX(8);
    const pMax = this.getPlayableMaxX(8);
    const pSpan = Math.max(120, pMax - pMin);
    if (mode === 'laser_col') {
      // Spawn 2..3 full-height crimson warning laser columns across the playable corridor (always leaving >= 2 readable safe lanes!)
      const lanes = this.stageRuleMode === 'narrow_bridge' ? 4 : 5;
      const laneW = pSpan / lanes;
      const safeLaneA = Math.floor(this.rng.nextFloat() * lanes);
      const colCount = this.isBountyMode
        ? Math.min(3, 2 + Math.floor(bs.bountyPhase * 0.4))
        : this.stageRuleMode === 'narrow_bridge'
          ? 2
          : bs.enraged
            ? 3
            : 2;
      const telegraph =
        (this.isBountyMode ? Math.max(0.76, 0.98 - bs.bountyPhase * 0.05) : 0.92) + extraTelegraphDelay;
      let spawned = 0;
      for (let i = 0; i < lanes && spawned < colCount; i++) {
        const idx = (safeLaneA + 1 + i) % lanes;
        if (idx === safeLaneA) continue;
        if (idx === (safeLaneA + 2) % lanes && spawned >= 1) continue;
        const cx = pMin + (idx + 0.5) * laneW;
        this.spawnEnemyHazard('laser_col', cx, PLAYFIELD_H * 0.5, this.stageRuleMode === 'narrow_bridge' ? 34 : 42, 0, damage, telegraph, 0.4);
        spawned++;
      }
      // On Enraged / Bounty Phase 3+, also sweep 1 staggered horizontal cross laser!
      if ((this.isBountyMode && bs.bountyPhase >= 3) || (bs.enraged && this.rng.nextFloat() < 0.45)) {
        const rowY = Math.max(340, Math.min(PLAYFIELD_H - 95, this.squadY + (this.rng.nextFloat() - 0.5) * 80));
        this.spawnEnemyHazard('laser_row', ROAD_CENTER, rowY, 36, 0, damage, telegraph + 0.28, 0.34);
      }
    } else {
      // Targeted Meteor Blast Rings: 1 locked directly onto squad + 2..5 spread across the playable combat zone!
      const ringCount = this.isBountyMode
        ? Math.min(5, 2 + bs.bountyPhase)
        : bs.enraged
          ? 4
          : 3;
      const telegraph =
        (this.isBountyMode ? Math.max(0.78, 0.98 - bs.bountyPhase * 0.04) : 0.94) + extraTelegraphDelay;
      this.spawnEnemyHazard('meteor_ring', this.squadX, this.squadY, 0, 54, damage, telegraph, 0.26);
      for (let k = 1; k < ringCount; k++) {
        const rx = pMin + 24 + this.rng.nextFloat() * Math.max(40, pSpan - 48);
        const ry = 320 + this.rng.nextFloat() * (PLAYFIELD_H - 420);
        this.spawnEnemyHazard('meteor_ring', rx, ry, 0, 52, damage, telegraph + k * 0.07, 0.26);
      }
    }
  }

  private spawnEnemyHazard(
    kind: EnemyHazardKind,
    x: number,
    y: number,
    width: number,
    radius: number,
    damage: number,
    telegraphSec: number,
    activeSec: number
  ): void {
    for (const eh of this.enemyHazards) {
      if (!eh.active) {
        eh.active = true;
        eh.kind = kind;
        eh.x = x;
        eh.y = y;
        eh.width = width;
        eh.radius = radius;
        eh.damage = Math.max(1, Math.round(damage));
        eh.telegraphTimer = telegraphSec;
        eh.maxTelegraph = telegraphSec;
        eh.activeTimer = 0;
        eh.maxActive = activeSec;
        eh.hitCooldown = 0;
        return;
      }
    }
  }

  private fireBossProjectile(
    sx: number,
    sy: number,
    tx: number,
    ty: number,
    speed: number,
    radius = 8,
    bouncesLeft = 0,
    kind: EnemyProjKind = 'orb',
    damage?: number,
    homingTimer = 0,
    turnRate = 2.6,
    fromMonster = false
  ): void {
    const effDmg =
      damage !== undefined
        ? Math.max(1, Math.round(damage))
        : fromMonster
          ? 1
          : this.isBountyMode
            ? this.boss.bountyPhase >= 4 || this.boss.demonTier >= 7
              ? 3
              : 2
            : this.boss.enraged || this.stage.id >= 11
              ? 2
              : 1;
    for (const bp of this.bossProjectiles) {
      if (!bp.active) {
        const dx = tx - sx;
        const dy = ty - sy;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        bp.active = true;
        bp.x = sx;
        bp.y = sy;
        bp.vx = (dx / len) * speed;
        bp.vy = (dy / len) * speed;
        bp.radius = radius;
        bp.bouncesLeft = bouncesLeft;
        bp.kind = kind;
        bp.damage = effDmg;
        bp.homingTimer = homingTimer;
        bp.turnRate = turnRate;
        bp.fromMonster = fromMonster;
        return;
      }
    }
  }

  private applyGate(g: GateInstance, gateY: number): void {
    const cx = g.x + g.w * 0.5;
    if (g.isMystery) {
      this.addFrogs('basic', 2, false);
      this.events.push('GATE_COLLECTED', cx, gateY, 2, true, 'basic', '盲盒保底 鼠鼠 +2');
      return;
    }

    const isGood = g.kind === 'hero_unlocked' || g.kind === 'hero_promote' || g.value >= 0;
    let label = '';

    if (g.kind === 'hero_unlocked') {
      this.addFrogs(g.heroType, 1, false);
      label = `召唤 ${ConfigRegistry.bundle.heroes[g.heroType].name}`;
    } else if (g.kind === 'hero_promote') {
      const pct = Math.max(25, Math.min(70, Math.round(g.value || 40)));
      const res = this.promoteFrogsToHero(g.heroType, pct);
      const hName = ConfigRegistry.bundle.heroes[g.heroType].name;
      label =
        res.promoted > 0
          ? `军团觉醒：${res.promoted}只晋升${hName} · 百变伤+20%`
          : `王牌全员强化：${hName}+2 · 百变伤+25%`;
      this.activeMode = 'angel';
      this.activeModeTimer = 8.0;
      this.events.push('AOE_RING', this.squadX, this.squadY, 120, true, g.heroType);
    } else if (g.kind === 'add_frog') {
      if (g.value > 0) {
        const res = this.addFrogs('basic', g.value, false);
        if (res.added > 0 && res.promoted === 0 && res.starredUp === 0) {
          label = `土拨鼠 +${res.added}`;
        } else if (res.promoted > 0 && res.starredUp > 0) {
          label = `满编晋升${res.promoted}英雄 · ${res.starredUp}鼠升星!`;
        } else if (res.promoted > 0) {
          label = `满编晋升：${res.promoted}只变王牌英雄!`;
        } else if (res.starredUp > 0) {
          label = `满编进化：${res.starredUp}只原地升星★!`;
        } else {
          label = `全员★★★满星！补盾+充能+爆币!`;
        }
      } else if (g.value < 0) {
        const loss = Math.min(this.totalFrogCount - 1, Math.abs(g.value));
        if (loss > 0) this.removeFrogs(loss);
        label = loss > 0 ? `鼠鼠 -${loss}` : '险些减员';
      }
    } else if (g.kind === 'mult_frog') {
      const addN = Math.max(2, Math.min(MAX_SQUAD_FROGS, this.totalFrogCount * (g.value - 1)));
      const res = this.addFrogs('basic', addN, false);
      if (res.added > 0 && res.promoted === 0 && res.starredUp === 0) {
        label = `军团 ×${g.value} (+${res.added})`;
      } else if (res.promoted > 0 || res.starredUp > 0) {
        label = `满编质变：晋升${res.promoted} + 升星${res.starredUp}★!`;
      } else {
        label = `全员★★★满星！满盾+大招充能!`;
      }
    } else if (g.kind === 'rate') {
      this.runRateMult = Math.max(0.55, this.runRateMult + g.value / 100);
      label = `攻速 ${g.value >= 0 ? '+' : ''}${g.value}%`;
    } else if (g.kind === 'atk') {
      this.runAtkMult = Math.max(0.6, this.runAtkMult + g.value / 100);
      label = `火力 ${g.value >= 0 ? '+' : ''}${g.value}%`;
    } else if (g.kind === 'spread') {
      this.spreadLevel = Math.min(6, this.spreadLevel + 1);
      label = '散射 +1道';
    } else if (g.kind === 'crit') {
      this.critBonus += g.value / 100;
      label = `暴击 +${g.value}%`;
    } else if (g.kind === 'pierce') {
      const addP = Math.max(1, Math.round(g.value));
      this.bonusPierce = Math.min(6, this.bonusPierce + addP);
      label = `贯通穿透 +${addP}`;
    } else if (g.kind === 'ricochet') {
      const addB = Math.max(1, Math.round(g.value));
      this.bonusBounces = Math.min(5, this.bonusBounces + addB);
      label = `折跃弹射 +${addB}次`;
    } else if (g.kind === 'shield') {
      const addS = Math.max(1, Math.round(g.value));
      this.shieldCharges = Math.min(this.getMaxShields(), this.shieldCharges + addS);
      this.runAtkMult += 0.12;
      this.activeMode = 'calm';
      this.activeModeTimer = 8.0;
      this.events.push('SHIELD_GAINED', this.squadX, this.squadY, this.shieldCharges, true, 'angel');
      label = `平静模式 · 圣盾+${addS} 弹幕减速`;
    } else if (g.kind === 'ult_charge') {
      const pct = Math.max(25, Math.round(g.value));
      this.ultCharge = Math.min(100, this.ultCharge + pct);
      this.ultPowerMult = Number((this.ultPowerMult + 0.25).toFixed(2));
      label = `大招充能 +${pct}% · 威力+25%`;
    } else if (g.kind === 'boss_slayer') {
      const pct = Math.max(15, Math.round(g.value));
      this.runBossSlayerMult = Number((this.runBossSlayerMult + pct / 100).toFixed(3));
      this.activeMode = 'devil';
      this.activeModeTimer = 8.0;
      label = `恶魔模式 · 魔王破甲 +${pct}%`;
    } else if (g.kind === 'frenzy') {
      const pct = Math.max(15, Math.round(g.value));
      this.runFinalDmgMult = Number((this.runFinalDmgMult * (1 + pct / 100)).toFixed(3));
      this.activeMode = 'rage';
      this.activeModeTimer = 8.0;
      if (!g.isMaxed && this.totalFrogCount >= 2) {
        const sac = Math.max(1, Math.min(this.totalFrogCount - 1, Math.floor(this.totalFrogCount * 0.2)));
        this.removeFrogs(sac);
        label = `愤怒模式 · 火力+${pct}% (-${sac}鼠)`;
      } else {
        label = `无损愤怒模式 · 火力+${pct}%`;
      }
    }

    this.events.push('GATE_COLLECTED', cx, gateY, g.value, isGood, g.heroType, label);
  }

  private grantBarrelReward(br: BarrelSlot): void {
    const coinBonus = Math.max(3, Math.round(3.5 * this.getStageCoinUnit() * this.lineupSynergy.coinMult));
    this.runCoins += coinBonus;
    // 82年特级脆萝卜罐头惊喜彩蛋掉落（38% 概率：+1 护盾 + 额外金币喷泉！）
    if (this.rng.nextFloat() < 0.38) {
      this.peachCanCount++;
      this.shieldCharges = Math.min(this.getMaxShields(), this.shieldCharges + 1);
      const peachCoins = Math.max(8, Math.round(8 * this.getStageCoinUnit()));
      this.runCoins += peachCoins;
      this.events.push('GATE_UPGRADED', br.x, br.y, peachCoins, true, 'angel', '脆萝卜罐头! 护盾+1 暴富!');
    }

    const rw = br.reward;
    let heroId: HeroId = 'basic';
    if (rw.type === 'trial_hero') {
      heroId = rw.heroId;
      if (!this.save.heroes[heroId]?.unlocked) {
        this.trialHeroUsed = heroId;
      }
      this.addFrogs(heroId, 1, false);
    } else if (rw.type === 'unlocked_hero') {
      heroId = resolveSummonGateHero(this.save, rw.preferredHero);
      this.addFrogs(heroId, 1, false);
    } else if (rw.type === 'spread') {
      this.spreadLevel = Math.min(6, this.spreadLevel + rw.value);
    } else if (rw.type === 'atk') {
      this.runAtkMult += rw.value / 100;
    } else if (rw.type === 'rate') {
      this.runRateMult += rw.value / 100;
    } else if (rw.type === 'rogue_draft') {
      this.triggerBonusRogueDraft();
    }

    this.events.push('BARREL_BROKEN', br.x, br.y, coinBonus, br.isTrial, heroId, rw.label);
  }

  /**
   * 计算当前世界状态 32-bit FNV-1a 指纹，用于自动化单测证明 100% 比特级确定性回放
   */
  public computeStateHash(): number {
    let h = 2166136261 >>> 0;
    const mix = (n: number) => {
      h ^= Math.round(n * 100) | 0;
      h = Math.imul(h, 16777619) >>> 0;
    };
    mix(this.rng.getState());
    mix(this.time);
    mix(this.squadX);
    mix(this.squadY);
    mix(this.totalFrogCount);
    mix(this.runCoins);
    mix(this.runKills);
    mix(this.runLevel);
    mix(this.ultCastCount);
    mix(this.runAtkMult);
    mix(this.runRateMult);
    mix(this.runBossSlayerMult);
    mix(this.runHeroAuraMult);
    mix(this.runFinalDmgMult);
    mix(this.bonusPierce);
    mix(this.bonusBounces);
    mix(this.pickedSkillCount);
    mix(this.liveDps);
    mix(this.bountyTotalDamage);
    for (const m of this.monsters) {
      if (m.active) {
        mix(m.id);
        mix(m.x);
        mix(m.y);
        mix(m.hp);
        mix(m.warped ? 1 : 0);
        mix(m.isSplitChild ? 1 : 0);
      }
    }
    for (const gp of this.gatePairs) {
      if (gp.active) {
        mix(gp.y);
        for (const g of gp.gates) {
          mix(g.x);
          mix(g.value);
          mix(g.lockHp);
          mix(g.isMystery ? 1 : 0);
          mix(g.isMaxed ? 1 : 0);
          mix(g.mysteryStepsLeft);
          mix(g.collected ? 1 : 0);
        }
      }
    }
    for (const cz of this.chiliZones) {
      if (cz.active) {
        mix(cz.x);
        mix(cz.y);
        mix(cz.timer);
        mix(cz.dps);
      }
    }
    for (const hz of this.hazards) {
      if (hz.active) {
        mix(hz.x);
        mix(hz.y);
        mix(hz.timer);
        mix(hz.triggered ? 1 : 0);
      }
    }
    if (this.boss.active) {
      mix(this.boss.x);
      mix(this.boss.y);
      mix(this.boss.targetY);
      mix(this.bossMarchY);
      mix(this.bossEntered ? 1 : 0);
      mix(this.boss.hp);
    }
    return h >>> 0;
  }
}
