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
  getHeroDamageMult,
  getMetaFireRateMult,
  getUltimateBossHpCapPct,
  getUltimateLevelDmgMult,
  getUltimateOverdriveBonusSec,
  LineupSynergyBonuses,
  resolveSummonGateHero,
  SaveSnapshot,
  ULTIMATE_MEME_DEFS,
  ULTIMATE_MEME_ORDER,
  UltimateMemeId
} from '../economy/MetaProgression';
import { CombatEventBuffer } from '../events/CombatEvents';
import { Mulberry32 } from '../math/Mulberry32';
import { DualLaneBuckets } from '../spatial/DualLaneBuckets';
import {
  createEmptyPickedSkills,
  resetPickedSkills,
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

const SQUAD_SLOTS: readonly { x: number; y: number }[] = [
  { x: 0, y: 0 },
  { x: -24, y: 8 },
  { x: 24, y: 8 },
  { x: -14, y: -22 },
  { x: 14, y: -22 },
  { x: -44, y: 16 },
  { x: 44, y: 16 },
  { x: 0, y: 24 },
  { x: -34, y: -14 },
  { x: 34, y: -14 },
  { x: -22, y: 32 },
  { x: 22, y: 32 },
  { x: 0, y: -38 },
  { x: -46, y: -4 },
  { x: 46, y: -4 },
  { x: -42, y: 38 },
  { x: 42, y: 38 },
  { x: 0, y: 44 }
];

const HERO_FORMATION_PRIORITY: Record<HeroId, number> = {
  mecha: 8,
  astro: 7,
  pharaoh: 7,
  pirate: 6,
  agent: 6,
  wizard: 6,
  chef: 5,
  wukong: 5,
  devil: 4,
  angel: 3,
  basic: 1
};

export interface FrogActor {
  type: HeroId;
  offsetX: number;
  offsetY: number;
  fireTimer: number;
  recoil: number;
  skillTimer: number;
}

export interface BulletSlot {
  active: boolean;
  kind: HeroId;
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
}

export interface BossProjSlot {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  bouncesLeft: number;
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

  // In-Battle XP, Roguelike 3-Card Draft & Tactical Pause Telemetry State
  public runXp = 0;
  public runLevel = 1;
  public nextLevelXp = 16;
  public pendingDraftChoices: RogueSkillId[] = [];
  public pickedSkillCount = 0;
  public readonly pickedSkills: Record<RogueSkillId, number> = createEmptyPickedSkills();
  public liveDps = 0;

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
  public bossVictoryDelayTimer = 0;

  public readonly bullets: BulletSlot[] = [];
  public activeBulletCount = 0;
  public readonly monsters: MonsterSlot[] = [];
  public readonly gatePairs: GatePairSlot[] = [];
  public readonly barrels: BarrelSlot[] = [];
  public readonly chiliZones: ChiliZoneSlot[] = [];
  public readonly hazards: HazardSlot[] = [];
  public readonly bossProjectiles: BossProjSlot[] = [];
  public readonly chainScratch: { x: number; y: number }[] = [];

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
    aimY: SQUAD_Y
  };

  private nextEventIdx = 0;
  private nextEntityId = 1;
  private chefKillCounter = 0;
  private pirateBossHitCounter = 0;
  private bossEntered = false;
  private bossMarchY = 155;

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
        hitIds: new Int32Array(12),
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
        chillTimer: 0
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
    for (let i = 0; i < 64; i++) {
      this.bossProjectiles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: 8,
        bouncesLeft: 0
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
    this.bossEntryDps = 0;
    this.nextEventIdx = 0;
    this.nextEntityId = 1;
    this.chefKillCounter = 0;
    this.pirateBossHitCounter = 0;
    this.bossEntered = false;
    this.bossMarchY = this.isBountyMode ? 148 : 155;

    this.squadX = ROAD_CENTER;
    this.squadY = SQUAD_Y;
    this.targetX = ROAD_CENTER;
    this.targetY = SQUAD_Y;
    this.frogs.length = 0;
    this.totalFrogCount = 0;
    this.peakSquadCount = 0;
    this.gearBonuses = computeArmoryBonuses(save.armory);
    this.lineupSynergy = computeLineupSynergies(save);
    this.shieldCharges = Math.min(3, this.gearBonuses.startingShields + this.lineupSynergy.bonusShields);
    this.invulnTimer = 0;

    this.runAtkMult = 1.0;
    this.runRateMult = hasAdAirdrop ? 1.25 : 1.0;
    this.runBossSlayerMult = 1.0;
    this.runHeroAuraMult = 1.0;
    this.runFinalDmgMult = 1.0;
    this.spreadLevel = this.gearBonuses.bonusPellets;
    this.bonusPierce = 0;
    this.bonusBounces = this.gearBonuses.bounceCount;
    this.rogueFrostStacks = 0;
    this.rogueThunderStacks = 0;
    this.critBonus = this.gearBonuses.critChanceBonus + this.lineupSynergy.critBonus;
    this.runCoins = 0;
    this.runKills = 0;
    this.trialHeroUsed = null;

    this.runXp = 0;
    this.runLevel = 1;
    this.nextLevelXp = 16;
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
    this.bossVictoryDelayTimer = 0;

    for (const b of this.bullets) b.active = false;
    this.activeBulletCount = 0;
    for (const m of this.monsters) m.active = false;
    for (const gp of this.gatePairs) gp.active = false;
    for (const br of this.barrels) br.active = false;
    for (const cz of this.chiliZones) cz.active = false;
    for (const hz of this.hazards) hz.active = false;
    for (const bp of this.bossProjectiles) bp.active = false;
    this.boss.active = false;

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

  public setTargetX(x: number): void {
    this.targetX = x < MIN_SQUAD_X ? MIN_SQUAD_X : x > MAX_SQUAD_X ? MAX_SQUAD_X : x;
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

  private addUltCharge(baseAmount: number, applyGearMult = true): void {
    if (this.ultCharge >= 100) return;
    const mechaMult = this.hasHeroInSquad('mecha') ? 1.25 : 1.0;
    const gearMult = applyGearMult ? this.gearBonuses.ultChargeMult : 1.0;
    const synergyMult = applyGearMult ? this.lineupSynergy.ultChargeMult : 1.0;
    this.ultCharge = Math.min(100, this.ultCharge + baseAmount * gearMult * synergyMult * mechaMult);
  }

  private recordLiveDamage(amount: number): void {
    if (amount > 0) {
      this.dpsBuckets[this.dpsBucketIdx] += amount;
    }
  }

  private applyBossDamage(rawAmount: number): number {
    if (!this.boss.active || this.boss.hp <= 0 || rawAmount <= 0) return 0;
    const dealt = Math.max(0, Math.min(this.boss.hp, rawAmount));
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
    const pool = ROGUE_SKILL_ORDER.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng.nextFloat() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    this.pendingDraftChoices = [pool[0], pool[1], pool[2]];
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
        this.spreadLevel = Math.min(6, this.spreadLevel + 1);
        break;
      case 'ricochet_plus':
        this.bonusBounces = Math.min(4, this.bonusBounces + 1);
        break;
      case 'frost_nova':
        this.rogueFrostStacks++;
        break;
      case 'hyper_gatling':
        this.runRateMult += 0.28;
        break;
      case 'giant_pierce':
        this.bonusPierce = Math.min(5, this.bonusPierce + 1);
        this.runAtkMult += 0.22;
        break;
      case 'chain_thunder':
        this.rogueThunderStacks++;
        break;
      case 'emergency_squad':
        this.addFrogs('basic', 2, false);
        this.addFrogs('angel', 1, false);
        this.shieldCharges = Math.min(3, this.shieldCharges + 1);
        break;
      case 'ult_overcharge':
        this.addUltCharge(65, false);
        this.ultPowerMult += 0.4;
        break;
    }
    this.events.push('ROGUE_SKILL_PICKED', this.squadX, this.squadY, this.runLevel, true, 'basic', skillId);

    // Check if excess XP already qualifies for another level
    if (this.runXp >= this.nextLevelXp && this.runLevel < 7) {
      this.runXp -= this.nextLevelXp;
      this.runLevel++;
      this.nextLevelXp = Math.round(this.nextLevelXp * 1.45 + 10);
      this.rollRogueDraftChoices();
    }
  }

  private softCapMult(raw: number): number {
    if (raw <= 1.55) return raw;
    return 1.55 + Math.pow(raw - 1.55, 0.58) * 0.52;
  }

  public canTriggerUltimate(): boolean {
    return !this.isFinished && this.ultCharge >= 100;
  }

  public triggerUltimate(): boolean {
    if (!this.canTriggerUltimate()) return false;
    const ultId = this.activeUltimateId;
    this.ultCharge = 0;
    this.ultCastCount++;
    // Act 1 (0.00s..0.68s): Snappy Pixel Meme Cut-In popup;
    // Act 2 (0.68s..1.95s): Popup clears & Full-Map Unique Battlefield Bombardment (3 staggered damage waves)!
    this.memeUltCutinTimer = 1.95;
    this.memeUltMaxTimer = 1.95;
    this.memeUltWaveTimer = 1.95;
    this.memeUltPendingImpactTimer = 0.68;
    this.memeUltAftershockWaves = 0;
    this.memeUltAftershockTimer = 0;
    this.memeUltBossDmgBudget = 0;

    // Immediately clear incoming Boss projectiles so player is 100% safe during cut-in!
    for (const bp of this.bossProjectiles) bp.active = false;

    const previewDmg = Math.max(
      90,
      this.estimateSingleTargetDps() * 1.65 * this.gearBonuses.ultDamageMult * this.ultPowerMult
    );
    this.events.push(
      'ULTIMATE_CAST',
      ROAD_CENTER,
      340,
      Math.round(previewDmg),
      true,
      'basic',
      ULTIMATE_MEME_DEFS[ultId].shout
    );
    return true;
  }

  private executePendingUltimateImpact(waveIdx = 0): void {
    const ultId = this.activeUltimateId;
    for (const bp of this.bossProjectiles) bp.active = false;

    const ultLvMult = getUltimateLevelDmgMult(this.save, ultId);
    const ultLvOverdriveBonus = getUltimateOverdriveBonusSec(this.save, ultId);
    const bossCapPct = getUltimateBossHpCapPct(this.save, ultId);
    const dps = this.estimateSingleTargetDps();

    // Split total Ultimate burst cleanly across 3 synced on-map bombardment waves (40% + 32% + 28%)!
    const waveFrac = waveIdx === 0 ? 0.4 : waveIdx === 1 ? 0.32 : 0.28;
    if (waveIdx === 0) {
      this.memeUltAftershockWaves = 2;
      this.memeUltAftershockTimer = 0.36;
      this.memeUltBossDmgBudget = this.isBountyMode
        ? Number.MAX_SAFE_INTEGER
        : Math.max(120, Math.round(this.boss.maxHp * bossCapPct));
    }

    const baseUltDmg =
      Math.max(85, dps * 1.65 * ultLvMult * this.gearBonuses.ultDamageMult * this.ultPowerMult) * waveFrac;
    const bossBaseUltDmg =
      Math.max(70, dps * 1.1 * ultLvMult * this.gearBonuses.ultDamageMult * this.ultPowerMult) * waveFrac;
    const capBossBurst = (raw: number): number => {
      if (this.isBountyMode) return raw;
      const allowed = Math.max(0, Math.min(raw, this.memeUltBossDmgBudget));
      this.memeUltBossDmgBudget = Math.max(0, this.memeUltBossDmgBudget - allowed);
      return allowed;
    };
    const gearOverdriveBonus = Math.max(0, this.gearBonuses.ultOverdriveSec - 4.0) + ultLvOverdriveBonus;

    if (ultId === 'laugh') {
      if (waveIdx === 0) {
        this.overdriveTimer = Math.max(this.overdriveTimer, 4.2 + gearOverdriveBonus);
        if (this.shieldCharges < 3) {
          this.shieldCharges = Math.min(3, this.shieldCharges + 1);
          this.events.push('SHIELD_GAINED', this.squadX, this.squadY, this.shieldCharges, true, 'angel');
        }
      }
      const bonusCoins = Math.max(1, Math.round(this.getStageCoinUnit() * 5));
      this.runCoins += bonusCoins;
      this.events.push('COIN_PICKUP', ROAD_CENTER + (waveIdx - 1) * 55, 320 - waveIdx * 40, bonusCoins, true);
      this.events.push('AOE_RING', this.squadX, this.squadY - 30, 210 + waveIdx * 35, true, 'angel');

      for (const m of this.monsters) {
        if (m.active && m.hp > 0) {
          const mDmg = baseUltDmg * 1.0 * (m.trait !== 'none' ? this.getEffectiveBossDmgMult() : 1.0);
          this.recordLiveDamage(Math.min(m.hp, mDmg));
          m.hp -= mDmg;
          m.hitFlash = 0.16;
          this.events.push('ENTITY_DAMAGED', m.x, m.y, Math.round(mDmg), true, 'angel');
        }
      }
      if (this.boss.active && this.boss.hp > 0) {
        const bDmg = capBossBurst(bossBaseUltDmg * 1.0 * this.getEffectiveBossDmgMult());
        if (bDmg > 0) {
          this.applyBossDamage(bDmg);
          this.boss.hitFlash = 0.16;
          this.events.push('ENTITY_DAMAGED', this.boss.x, this.boss.y, Math.round(bDmg), true, 'angel');
        }
      }
    } else if (ultId === 'boxing') {
      if (waveIdx === 0) {
        this.overdriveTimer = Math.max(this.overdriveTimer, 5.2 + gearOverdriveBonus);
      }
      const punchX = waveIdx % 2 === 0 ? ROAD_CENTER - 76 : ROAD_CENTER + 76;
      const punchY = 440 - waveIdx * 105;
      this.events.push('EXPLOSION', punchX, punchY, 130, true, 'wukong');

      const lockDmg = baseUltDmg * 2.1 * this.getEffectiveBossDmgMult();
      for (const gp of this.gatePairs) {
        if (!gp.active) continue;
        for (const g of gp.gates) {
          if (!g.collected && g.lockHp > 0) {
            this.recordLiveDamage(Math.min(g.lockHp, lockDmg));
            g.lockHp -= lockDmg;
            g.hitFlash = 1;
            if (g.lockHp <= 0) {
              g.lockHp = 0;
              this.events.push('GATE_UPGRADED', g.x + g.w * 0.5, gp.y, g.value, true, g.heroType, '重拳破锁!');
            }
          }
        }
      }

      for (const m of this.monsters) {
        if (m.active && m.hp > 0) {
          const mult = m.trait === 'front_shield' ? 2.0 : 1.15;
          const mDmg = baseUltDmg * mult * (m.trait !== 'none' ? this.getEffectiveBossDmgMult() : 1.0);
          this.recordLiveDamage(Math.min(m.hp, mDmg));
          m.hp -= mDmg;
          m.hitFlash = 0.18;
          // Wave 1 punches hard (-60px), follow-up waves keep juggling mobs back!
          m.y = Math.max(36, m.y - (waveIdx === 0 ? 64 : 28));
          this.events.push('ENTITY_DAMAGED', m.x, m.y, Math.round(mDmg), true, 'wukong');
        }
      }
      if (this.boss.active && this.boss.hp > 0) {
        const bDmg = capBossBurst(bossBaseUltDmg * 1.15 * this.getEffectiveBossDmgMult());
        if (bDmg > 0) {
          this.applyBossDamage(bDmg);
          this.boss.hitFlash = 0.18;
          this.events.push('ENTITY_DAMAGED', this.boss.x, this.boss.y, Math.round(bDmg), true, 'wukong');
        }
      }
    } else if (ultId === 'glance') {
      if (waveIdx === 0) {
        this.memeUltFreezeTimer = 3.0 + ultLvOverdriveBonus * 0.45;
        this.overdriveTimer = Math.max(this.overdriveTimer, 3.8 + gearOverdriveBonus);
      }
      this.events.push('FROST_RING', ROAD_CENTER + (waveIdx - 1) * 70, 310 - waveIdx * 55, 165, true, 'wizard');

      for (const m of this.monsters) {
        if (m.active && m.hp > 0) {
          const mult = m.trait === 'none' ? 2.2 : 1.25;
          const mDmg = baseUltDmg * mult * (m.trait !== 'none' ? this.getEffectiveBossDmgMult() : 1.0);
          this.recordLiveDamage(Math.min(m.hp, mDmg));
          m.hp -= mDmg;
          m.hitFlash = 0.18;
          m.chillTimer = Math.max(m.chillTimer, 3.0 + ultLvOverdriveBonus * 0.45);
          this.events.push('ENTITY_DAMAGED', m.x, m.y, Math.round(mDmg), true, 'wizard');
        }
      }
      if (this.boss.active && this.boss.hp > 0) {
        const bDmg = capBossBurst(bossBaseUltDmg * 1.2 * this.getEffectiveBossDmgMult());
        if (bDmg > 0) {
          this.applyBossDamage(bDmg);
          this.boss.hitFlash = 0.18;
          this.boss.chillTimer = Math.max(this.boss.chillTimer, 3.0 + ultLvOverdriveBonus * 0.45);
          this.events.push('ENTITY_DAMAGED', this.boss.x, this.boss.y, Math.round(bDmg), true, 'wizard');
        }
      }
    } else if (ultId === 'stare') {
      if (waveIdx === 0) {
        this.memeUltFreezeTimer = 5.0 + ultLvOverdriveBonus * 0.5;
        this.overdriveTimer = Math.max(this.overdriveTimer, 4.5 + gearOverdriveBonus);
      }
      this.events.push('FROST_RING', ROAD_CENTER, 460 - waveIdx * 130, 210, true, 'astro');

      for (const m of this.monsters) {
        if (m.active && m.hp > 0) {
          const mDmg = baseUltDmg * 0.95 * (m.trait !== 'none' ? this.getEffectiveBossDmgMult() : 1.0);
          this.recordLiveDamage(Math.min(m.hp, mDmg));
          m.hp -= mDmg;
          m.hitFlash = 0.16;
          m.chillTimer = Math.max(m.chillTimer, 5.0 + ultLvOverdriveBonus * 0.5);
          m.burnTimer = Math.max(m.burnTimer, 4.5 + ultLvOverdriveBonus * 0.5);
          this.events.push('ENTITY_DAMAGED', m.x, m.y, Math.round(mDmg), true, 'astro');
        }
      }
      if (this.boss.active && this.boss.hp > 0) {
        const bDmg = capBossBurst(bossBaseUltDmg * 0.95 * this.getEffectiveBossDmgMult());
        if (bDmg > 0) {
          this.applyBossDamage(bDmg);
          this.boss.hitFlash = 0.16;
          this.boss.chillTimer = Math.max(this.boss.chillTimer, 5.0 + ultLvOverdriveBonus * 0.5);
          this.boss.burnTimer = Math.max(this.boss.burnTimer, 4.5 + ultLvOverdriveBonus * 0.5);
          this.events.push('ENTITY_DAMAGED', this.boss.x, this.boss.y, Math.round(bDmg), true, 'astro');
        }
      }
    } else {
      if (waveIdx === 0) {
        this.overdriveTimer = Math.max(this.overdriveTimer, 6.0 + gearOverdriveBonus);
      }
      const impactX = this.boss.active ? this.boss.x + (waveIdx - 1) * 32 : ROAD_CENTER + (waveIdx - 1) * 75;
      const impactY = this.boss.active ? this.boss.y : 340 - waveIdx * 60;
      this.events.push('EXPLOSION', impactX, impactY, 175, true, 'mecha');

      for (const m of this.monsters) {
        if (m.active && m.hp > 0) {
          const mult = m.trait !== 'none' ? 1.85 : 1.0;
          const mDmg = baseUltDmg * mult * (m.trait !== 'none' ? this.getEffectiveBossDmgMult() : 1.0);
          this.recordLiveDamage(Math.min(m.hp, mDmg));
          m.hp -= mDmg;
          m.hitFlash = 0.2;
          this.events.push('ENTITY_DAMAGED', m.x, m.y, Math.round(mDmg), true, 'mecha');
        }
      }
      if (this.boss.active && this.boss.hp > 0) {
        const bDmg = capBossBurst(bossBaseUltDmg * 1.45 * this.getEffectiveBossDmgMult());
        if (bDmg > 0) {
          this.applyBossDamage(bDmg);
          this.boss.hitFlash = 0.22;
          this.events.push('ENTITY_DAMAGED', this.boss.x, this.boss.y, Math.round(bDmg), true, 'mecha');
        }
      }
    }
  }

  public laneCenterX(lane: 0 | 1): number {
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
    const base = getBaseDamage(this.save) * this.gearBonuses.atkMult * this.lineupSynergy.atkMult;
    const effAtk = this.softCapMult(this.runAtkMult);
    const effRate = this.softCapMult(this.runRateMult);
    const rate =
      getMetaFireRateMult(this.save) *
      this.lineupSynergy.rateMult *
      effRate *
      (this.overdriveTimer > 0 ? 1.55 : 1.0);
    const overload = calcOverloadDamageMult(this.totalFrogCount, this.frogs.length);
    const dmgScale = effAtk * overload * this.tuners.playerDmgMult * this.runFinalDmgMult;
    const rogueBonusMult = 1 + this.rogueFrostStacks * 0.12 + this.rogueThunderStacks * 0.14;

    let dps = 0;
    for (let i = 0; i < this.frogs.length; i++) {
      const f = this.frogs[i];
      const cfg = b.heroes[f.type];
      const captainMult = i === 0 ? this.lineupSynergy.captainDmgMult : 1.0;
      const heroAura = f.type !== 'basic' ? this.runHeroAuraMult : 1.0;
      const hDmg = base * getHeroDamageMult(this.save, f.type) * dmgScale * captainMult * heroAura;
      const cc = Math.min(0.95, cfg.critChance + this.critBonus);
      const critFactor = cc > 0 ? 1 + cc * (Math.max(1.8, cfg.critMult) - 1) : 1;

      switch (f.type) {
        case 'angel':
          dps += ((hDmg * 2.4 * critFactor) / cfg.fireInterval) * rate;
          break;
        case 'devil':
          dps += (((hDmg + base * cfg.burnDpsMult * dmgScale) * critFactor) / cfg.fireInterval) * rate;
          break;
        case 'wukong':
          dps += ((hDmg * 1.85 * critFactor) / cfg.fireInterval) * rate;
          break;
        case 'chef':
          dps += ((hDmg * 1.9 * critFactor) / cfg.fireInterval) * rate;
          break;
        case 'agent':
          dps += ((hDmg * critFactor) / cfg.fireInterval) * rate;
          break;
        case 'pirate':
          dps += ((hDmg * 1.95 * critFactor) / cfg.fireInterval) * rate;
          break;
        case 'wizard':
          dps += ((hDmg * (1 + cfg.chainMult * 0.5) * critFactor) / cfg.fireInterval) * rate;
          break;
        case 'pharaoh':
          dps += ((hDmg * 2.0 * critFactor) / cfg.fireInterval) * rate;
          break;
        case 'astro':
          dps += ((hDmg * 1.85 * critFactor) / cfg.fireInterval) * rate;
          break;
        case 'mecha':
          dps += ((hDmg * Math.max(1, cfg.pellets) * critFactor) / cfg.fireInterval) * rate;
          break;
        default: {
          const spreadMult = 1 + this.spreadLevel * 0.5;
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
    for (let i = 0; i < this.frogs.length; i++) {
      const sl = SQUAD_SLOTS[i % SQUAD_SLOTS.length];
      this.frogs[i].offsetX = sl.x;
      this.frogs[i].offsetY = sl.y;
    }
  }

  public addFrogs(heroType: HeroId, count: number, silent = false): void {
    const visCap = ConfigRegistry.bundle.economy.visibleFrogCap;
    for (let i = 0; i < count; i++) {
      this.totalFrogCount++;
      if (this.frogs.length < visCap) {
        this.frogs.push({
          type: heroType,
          offsetX: 0,
          offsetY: 0,
          fireTimer: this.rng.range(0, 0.24),
          recoil: 0,
          skillTimer: heroType === 'angel' ? 2.5 : 0
        });
      } else if (heroType !== 'basic') {
        for (let j = this.frogs.length - 1; j >= 0; j--) {
          if (this.frogs[j].type === 'basic') {
            this.frogs[j].type = heroType;
            this.frogs[j].skillTimer = heroType === 'angel' ? 1.8 : 0;
            break;
          }
        }
      }
    }
    if (heroType === 'angel') {
      this.shieldCharges = Math.min(3, this.shieldCharges + 1);
      if (!silent) this.events.push('SHIELD_GAINED', this.squadX, SQUAD_Y, this.shieldCharges);
    }
    if (this.totalFrogCount > this.peakSquadCount) {
      this.peakSquadCount = this.totalFrogCount;
    }
    this.rebuildOffsets();
  }

  /**
   * 后期百变军团觉醒门：按比例将队伍中大批原皮奶蛙直接晋升为王牌百变奶蛙，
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
    } else {
      // Pure special squad already! Add 2 elite heroes and grant a bonus shield
      this.addFrogs(heroType, 2, true);
      spawned = 2;
      if (this.shieldCharges < 3) {
        this.shieldCharges = Math.min(3, this.shieldCharges + 1);
        this.events.push('SHIELD_GAINED', this.squadX, this.squadY, this.shieldCharges, true, heroType);
      }
    }
    this.runHeroAuraMult = Number((this.runHeroAuraMult + (spawned > 0 ? 0.25 : 0.2)).toFixed(3));
    if (heroType === 'angel' && this.shieldCharges < 3) {
      this.shieldCharges = Math.min(3, this.shieldCharges + 1);
      this.events.push('SHIELD_GAINED', this.squadX, this.squadY, this.shieldCharges, true, 'angel');
    }
    return { promoted, spawned };
  }

  private getEffectiveBossDmgMult(): number {
    return this.lineupSynergy.bossDmgMult * this.runBossSlayerMult;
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
    y: number
  ): void {
    const spec = ConfigRegistry.bundle.monsters[type];
    const stageCoinUnit = this.getStageCoinUnit();
    const trait: MonsterTrait = spec.trait ?? 'none';

    for (const slot of this.monsters) {
      if (!slot.active) {
        const cx = this.laneCenterX(lane);
        const x = Math.max(ROAD_LEFT + 22, Math.min(ROAD_RIGHT - 22, cx + xOffset));
        const hp = Math.max(1, Math.round(exactHp * this.tuners.monsterHpMult));
        const baseDrop = Math.max(1, Math.round(spec.coins * 0.45 * stageCoinUnit));
        const rawCoinDrop =
          trait === 'treasure'
            ? Math.max(Math.round(10 * stageCoinUnit), Math.round(spec.coins * 0.65 * stageCoinUnit))
            : baseDrop;
        const coinDrop = Math.max(1, Math.round(rawCoinDrop * this.lineupSynergy.coinMult));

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
        slot.speed = spec.speed;
        slot.radius = spec.radius;
        slot.coins = coinDrop;
        slot.hitFlash = 0;
        slot.burnTimer = 0;
        slot.chillTimer = 0;
        return;
      }
    }
  }

  private spawnSplitChild(parent: MonsterSlot, childX: number): void {
    const childHp = Math.max(1, Math.round(parent.maxHp * 0.28));
    const childSpeed = parent.speed * 1.32;
    const childRadius = Math.max(9, Math.round(parent.radius * 0.72));
    const childCoins = Math.max(1, Math.round(parent.coins * 0.35));
    const clampedX = Math.max(ROAD_LEFT + 18, Math.min(ROAD_RIGHT - 18, childX));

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
        slot.speed = childSpeed;
        slot.radius = childRadius;
        slot.coins = childCoins;
        slot.hitFlash = 0.06;
        slot.burnTimer = 0;
        slot.chillTimer = 0;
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
    const pairAmp = Math.min(54, Math.max(g0.oscillateAmp, g1.oscillateAmp));
    const splitX =
      pairAmp > 0
        ? Math.round(ROAD_CENTER + Math.sin(this.time * 2.5 + pairIdx * 1.7) * pairAmp)
        : ROAD_CENTER;
    g0.x = GATE_EDGE_LEFT;
    g0.w = Math.max(105, splitX - GATE_EDGE_LEFT);
    g1.x = g0.x + g0.w;
    g1.w = Math.max(105, GATE_EDGE_RIGHT - g1.x);
  }

  private spawnTimelineEvents(): void {
    const evs = this.stage.events;
    while ((!this.boss.active || this.isBountyMode) && this.nextEventIdx < evs.length && this.time >= evs[this.nextEventIdx].timeSec) {
      const ev = evs[this.nextEventIdx++];
      if (ev.type === 'monsters') {
        for (let i = 0; i < ev.count; i++) {
          const spread = ev.count > 1 ? ((i % 3) - 1) * 28 : 0;
          this.spawnMonster(ev.monsterId, ev.lane, ev.exactHp, spread, -32 - i * ev.spacingY);
        }
      } else if (ev.type === 'gate_pair') {
        for (let pi = 0; pi < this.gatePairs.length; pi++) {
          const gp = this.gatePairs[pi];
          if (!gp.active) {
            gp.active = true;
            gp.y = -52;
            this.configureGate(gp.gates[0], 0, ev.left);
            this.configureGate(gp.gates[1], 1, ev.right);
            this.updateGatePairLayout(gp, pi);
            break;
          }
        }
      } else if (ev.type === 'barrel') {
        for (const br of this.barrels) {
          if (!br.active) {
            const hp = Math.max(10, Math.round(ev.hp * this.tuners.monsterHpMult));
            br.active = true;
            br.lane = ev.lane;
            br.x = this.laneCenterX(ev.lane);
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
            this.spawnMonster(ev.guard.monsterId, ev.lane, ev.guard.exactHp, spread, -4 - i * 26);
          }
        }
      } else if (ev.type === 'hazard') {
        const hz = this.allocHazard();
        hz.active = true;
        hz.kind = ev.kind;
        hz.lane = ev.lane;
        hz.x = this.laneCenterX(ev.lane);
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

    const shouldSpawnBoss = this.isBountyMode
      ? !this.boss.active && this.bossSpawnTime === 0 && this.time >= 0.8
      : !this.boss.active && this.bossSpawnTime === 0 && this.time >= this.stage.duration;

    if (shouldSpawnBoss) {
      this.bossSpawnTime = this.time;
      this.bossEntryDps = this.estimateSingleTargetDps();
      const bCfg = ConfigRegistry.bundle.bosses[this.stage.bossId];
      const hp = this.isBountyMode
        ? 999_999_999
        : Math.max(100, Math.round(this.stage.bossHp * this.tuners.bossHpMult));
      const baseWeave = bCfg.bossTier === 'dark_hero' ? 90 : 76;
      const stageBoost = Math.min(14, Math.floor((this.isBountyMode ? 20 : this.stage.id) * 0.16));
      const weaveSpd = Math.min(104, baseWeave + stageBoost);
      const targetY = this.isBountyMode ? 148 : 155;
      this.bossEntered = false;
      this.bossMarchY = targetY;
      this.boss.active = true;
      this.boss.id = this.nextEntityId++;
      this.boss.bossId = bCfg.id;
      this.boss.name = bCfg.name;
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
      this.boss.attackTimer = bCfg.attackInterval;
      this.boss.telegraphTimer = 0;
      this.boss.aimX = this.squadX;
      this.boss.aimY = this.squadY;
      this.events.push('BOSS_WARNING', ROAD_CENTER, targetY, hp);
    }
  }

  private allocBullet(): BulletSlot | null {
    for (const b of this.bullets) {
      if (!b.active) {
        b.active = true;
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
    const fx = this.squadX + frog.offsetX;
    const fy = this.squadY + frog.offsetY - 14;
    const effAtk = this.softCapMult(this.runAtkMult);
    const dmgScale = effAtk * overloadMult * this.tuners.playerDmgMult * this.runFinalDmgMult;
    const captainMult = frog === this.frogs[0] ? this.lineupSynergy.captainDmgMult : 1.0;
    const heroAura = frog.type !== 'basic' ? this.runHeroAuraMult : 1.0;
    const rawDmg = baseDmg * getHeroDamageMult(this.save, frog.type) * dmgScale * captainMult * heroAura;
    frog.recoil = 1.0;
    this.events.push('HERO_FIRED', fx, fy, 0, false, frog.type);

    // Equivalent gate energy per shot is normalized across single-shot sniper vs multi-pellet heroes!
    const shotGateEnergy = baseDmg * effAtk * overloadMult * this.lineupSynergy.gateEnergyMult;
    const extraPierce = this.bonusPierce;
    const bounces = this.bonusBounces;
    const cc = Math.min(0.95, cfg.critChance + this.critBonus);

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
    b.dmg *= 0.55;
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
      finalDmg *= 1 + 0.25 * this.rogueFrostStacks;
    }
    if (this.gearBonuses.frostDuration > 0 || this.rogueFrostStacks > 0) {
      target.chillTimer = Math.max(target.chillTimer, Math.max(1.8, this.gearBonuses.frostDuration));
    }

    if (isMonster) {
      this.recordLiveDamage(Math.max(0, Math.min(target.hp, finalDmg)));
      target.hp -= finalDmg;
    } else {
      this.applyBossDamage(finalDmg);
    }
    target.hitFlash = 0.085;

    if (isMonster) {
      if (kind === 'wukong') {
        if (target.y > 45) {
          target.y = Math.max(45, target.y - 11);
        }
      } else if (target.y > 10) {
        target.y -= 3.0;
      }
    }
    this.events.push('ENTITY_DAMAGED', target.x, target.y, Math.max(1, Math.round(finalDmg)), isCrit, kind);

    if (kind === 'chef') {
      this.spawnOrRefreshChiliZone(target.x, target.y, finalDmg * 0.55);
    }

    const triggerThunder =
      kind === 'wizard' ||
      (this.rogueThunderStacks > 0 && this.rng.nextFloat() < Math.min(0.75, 0.32 * this.rogueThunderStacks));

    if (kind === 'devil') {
      const dCfg = ConfigRegistry.bundle.heroes.devil;
      target.burnTimer = 2.2;
      this.events.push('AOE_RING', target.x, target.y, dCfg.aoeRadius, false, 'devil');
      const aoeDmg = finalDmg * dCfg.aoeMult;
      const r2 = dCfg.aoeRadius * dCfg.aoeRadius;
      for (const m of this.monsters) {
        if (m.active && m.id !== target.id && m.hp > 0) {
          const dx = m.x - target.x;
          const dy = m.y - target.y;
          if (dx * dx + dy * dy <= r2) {
            const mAoe = m.trait !== 'none' ? aoeDmg * this.lineupSynergy.bossDmgMult : aoeDmg;
            this.recordLiveDamage(Math.max(0, Math.min(m.hp, mAoe)));
            m.hp -= mAoe;
            m.hitFlash = 0.08;
            m.burnTimer = 2.0;
          }
        }
      }
      if (isMonster && this.boss.active && this.boss.hp > 0 && this.boss.id !== target.id) {
        const dx = this.boss.x - target.x;
        const dy = this.boss.y - target.y;
        const br = dCfg.aoeRadius + this.boss.radius;
        if (dx * dx + dy * dy <= br * br) {
          this.applyBossDamage(aoeDmg * this.lineupSynergy.bossDmgMult);
          this.boss.hitFlash = 0.08;
          this.boss.burnTimer = 2.0;
        }
      }
    }

    if (triggerThunder) {
      const wCfg = ConfigRegistry.bundle.heroes.wizard;
      const arcDmg = finalDmg * wCfg.chainMult;
      let currX = target.x;
      let currY = target.y;
      const h0 = target.id;
      let h1 = -1;
      let h2 = -1;

      for (let jump = 0; jump < wCfg.chainTargets; jump++) {
        let bestMon: MonsterSlot | null = null;
        let bestBoss = false;
        let bestD2 = 148 * 148;

        for (const m of this.monsters) {
          if (!m.active || m.hp <= 0 || m.id === h0 || m.id === h1 || m.id === h2) continue;
          const d2 = (m.x - currX) ** 2 + (m.y - currY) ** 2;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestMon = m;
          }
        }
        if (
          this.boss.active &&
          this.boss.hp > 0 &&
          this.boss.id !== h0 &&
          this.boss.id !== h1 &&
          this.boss.id !== h2
        ) {
          const d2 = (this.boss.x - currX) ** 2 + (this.boss.y - currY) ** 2;
          if (d2 < bestD2) {
            bestMon = null;
            bestBoss = true;
          }
        }

        if (bestMon) {
          const monArc = bestMon.trait !== 'none' ? arcDmg * this.lineupSynergy.bossDmgMult : arcDmg;
          this.recordLiveDamage(Math.max(0, Math.min(bestMon.hp, monArc)));
          bestMon.hp -= monArc;
          bestMon.hitFlash = 0.085;
          this.events.push('CHAIN_ARC', currX, currY, Math.round(monArc), false, 'wizard', '', bestMon.x, bestMon.y);
          currX = bestMon.x;
          currY = bestMon.y;
          if (jump === 0) h1 = bestMon.id;
          else if (jump === 1) h2 = bestMon.id;
        } else if (bestBoss) {
          const bossArc = isMonster ? arcDmg * this.lineupSynergy.bossDmgMult : arcDmg;
          this.applyBossDamage(bossArc);
          this.boss.hitFlash = 0.085;
          this.events.push(
            'CHAIN_ARC',
            currX,
            currY,
            Math.round(bossArc),
            false,
            'wizard',
            '',
            this.boss.x,
            this.boss.y
          );
          currX = this.boss.x;
          currY = this.boss.y;
          if (jump === 0) h1 = this.boss.id;
          else if (jump === 1) h2 = this.boss.id;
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

  private damageSquad(hitX: number, hitY: number): void {
    if (this.invulnTimer > 0) return;
    if (this.shieldCharges > 0) {
      this.shieldCharges--;
      this.invulnTimer = 0.45;
      this.events.push('SHIELD_BLOCKED', this.squadX, this.squadY, this.shieldCharges);
      return;
    }
    this.invulnTimer = 0.38;
    this.events.push('SQUAD_HURT', hitX, hitY, 1);
    this.removeFrogs(1);
  }

  public step(dt = FIXED_DT): void {
    if (this.isFinished) return;
    this.time += dt;
    if (this.isBountyMode && this.time >= this.bountyTimeLimit) {
      this.finishRun(true);
      return;
    }
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.overdriveTimer > 0) this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
    if (this.memeUltCutinTimer > 0) this.memeUltCutinTimer = Math.max(0, this.memeUltCutinTimer - dt);
    if (this.memeUltWaveTimer > 0) this.memeUltWaveTimer = Math.max(0, this.memeUltWaveTimer - dt);
    if (this.memeUltFreezeTimer > 0) this.memeUltFreezeTimer = Math.max(0, this.memeUltFreezeTimer - dt);

    // Hold victory screen briefly so Ultimate cut-in climax finishes cleanly after one-shotting Boss!
    if (this.bossVictoryDelayTimer > 0) {
      this.bossVictoryDelayTimer = Math.max(0, this.bossVictoryDelayTimer - dt);
      if (this.bossVictoryDelayTimer <= 0) {
        this.finishRun(true);
      }
      return;
    }

    // Play Ultimate Cut-In Animation FIRST (0.68s dramatic freeze), THEN launch 3 staggered on-map bombardment waves!
    if (this.memeUltPendingImpactTimer > 0) {
      this.memeUltPendingImpactTimer = Math.max(0, this.memeUltPendingImpactTimer - dt);
      if (this.memeUltPendingImpactTimer <= 0) {
        this.executePendingUltimateImpact(0);
      } else {
        return;
      }
    } else if (this.memeUltAftershockWaves > 0) {
      this.memeUltAftershockTimer -= dt;
      if (this.memeUltAftershockTimer <= 0) {
        const waveIdx = 3 - this.memeUltAftershockWaves;
        this.memeUltAftershockWaves--;
        this.memeUltAftershockTimer = 0.36;
        this.executePendingUltimateImpact(waveIdx);
      }
    }

    // Passive Ultimate skill charge (boosted 1.25x if squad has at least one mecha Naiwa!)
    this.addUltCharge(2.6 * dt, true);

    // Smooth 2D Air-Wall-Free Squad Movement!
    const follow = Math.min(1, dt * 18);
    this.squadX += (this.targetX - this.squadX) * follow;
    this.squadY += (this.targetY - this.squadY) * follow;

    this.spawnTimelineEvents();

    // 1. Frogs fire (Fix 1: frame-remainder-preserving timer!) & shield pulse
    const baseDmg = getBaseDamage(this.save) * this.gearBonuses.atkMult * this.lineupSynergy.atkMult;
    const overloadMult = calcOverloadDamageMult(this.totalFrogCount, this.frogs.length);
    const overdriveRate = this.overdriveTimer > 0 ? 1.55 : 1.0;
    const effRateMult = this.softCapMult(this.runRateMult);
    const globalRate = Math.max(
      0.1,
      getMetaFireRateMult(this.save) * this.lineupSynergy.rateMult * effRateMult * overdriveRate
    );

    for (const frog of this.frogs) {
      if (frog.recoil > 0) frog.recoil = Math.max(0, frog.recoil - dt * 6.8);
      const cfg = ConfigRegistry.bundle.heroes[frog.type];
      const actualInterval = cfg.fireInterval / globalRate;
      frog.fireTimer -= dt;
      if (frog.fireTimer <= 0) {
        this.fireFrog(frog, baseDmg, overloadMult);
        if (frog.fireTimer < -actualInterval) {
          frog.fireTimer = 0;
        } else {
          frog.fireTimer += actualInterval;
        }
      }

      if (frog.type === 'angel' && cfg.shieldCooldown > 0) {
        frog.skillTimer -= dt;
        if (frog.skillTimer <= 0) {
          frog.skillTimer = cfg.shieldCooldown;
          if (this.shieldCharges < 3) {
            this.shieldCharges++;
            this.events.push('SHIELD_GAINED', this.squadX, this.squadY, this.shieldCharges, true, 'angel');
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

      if (b.kind === 'pharaoh') {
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
            if (m.trait === 'front_shield') {
              if (b.kind === 'wukong') {
                hitDmg *= 1.6;
              } else if (b.kind === 'pharaoh' && b.returning) {
                hitDmg *= 1.25;
              } else if (b.kind === 'devil' || b.kind === 'chef' || b.kind === 'wizard') {
                hitDmg *= 1.0;
              } else if (b.vy < 0 && !b.returning) {
                hitDmg *= 0.55;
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

      // Barrels
      for (const br of this.barrels) {
        if (!br.active) continue;
        const rad = br.radius + b.radius;
        const dx = b.x - br.x;
        const dy = b.y - br.y;
        if (dx * dx + dy * dy <= rad * rad) {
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
            const mTick = m.trait !== 'none' ? tickDmg * this.lineupSynergy.bossDmgMult : tickDmg;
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
            const bossTick = tickDmg * this.lineupSynergy.bossDmgMult;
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
            m.x = Math.max(ROAD_LEFT + 18, Math.min(ROAD_RIGHT - 18, PLAYFIELD_W - m.x));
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

    // 8. Advance Monsters (Traits: splitter, treasure lateral weave, chili 35% slow, frost slow & burn DOT)
    const burnDps =
      baseDmg *
      ConfigRegistry.bundle.heroes.devil.burnDpsMult *
      this.softCapMult(this.runAtkMult) *
      overloadMult *
      this.tuners.playerDmgMult;
    const chillSlowPct = Math.max(this.gearBonuses.frostSlowPct, this.rogueFrostStacks > 0 ? 0.38 : 0);
    const hasChef = this.hasHeroInSquad('chef');

    for (let mi = 0; mi < this.monsters.length; mi++) {
      const m = this.monsters[mi];
      if (!m.active) continue;
      let moveMult = 1.0;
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

      m.y += m.speed * moveMult * dt;
      if (m.trait === 'treasure' || m.lateralVx !== 0) {
        const latMult = this.memeUltFreezeTimer > 0 ? (this.activeUltimateId === 'glance' ? 0.12 : 0.35) : 1.0;
        m.x += m.lateralVx * latMult * dt;
        if (m.x <= ROAD_LEFT + 22) {
          m.x = ROAD_LEFT + 22;
          m.lateralVx = Math.abs(m.lateralVx || 112);
        } else if (m.x >= ROAD_RIGHT - 22) {
          m.x = ROAD_RIGHT - 22;
          m.lateralVx = -Math.abs(m.lateralVx || 112);
        }
      }

      if (m.hitFlash > 0) m.hitFlash -= dt;
      if (m.burnTimer > 0) {
        m.burnTimer -= dt;
        const dot = burnDps * dt * (m.trait !== 'none' ? this.lineupSynergy.bossDmgMult : 1.0);
        this.recordLiveDamage(Math.max(0, Math.min(m.hp, dot)));
        m.hp -= dot;
      }
      if (this.memeUltFreezeTimer > 0 && this.activeUltimateId === 'stare') {
        const stareDot = burnDps * 0.35 * dt * (m.trait !== 'none' ? this.lineupSynergy.bossDmgMult : 1.0);
        this.recordLiveDamage(Math.max(0, Math.min(m.hp, stareDot)));
        m.hp -= stareDot;
      }

      if (m.hp <= 0) {
        m.active = false;
        this.runKills++;
        this.runCoins += m.coins;
        this.addUltCharge(5.2, true);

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
        }

        const xpGain = Math.max(2, Math.round(4 * this.gearBonuses.xpGainMult));
        this.runXp += xpGain;
        this.events.push('MONSTER_KILLED', m.x, m.y, m.coins);
        this.events.push('XP_GAINED', m.x, m.y, xpGain);

        if (this.pendingDraftChoices.length === 0 && this.runXp >= this.nextLevelXp && this.runLevel < 7) {
          this.runXp -= this.nextLevelXp;
          this.runLevel++;
          this.nextLevelXp = Math.round(this.nextLevelXp * 1.45 + 10);
          this.rollRogueDraftChoices();
        }
        continue;
      }
      if (Math.abs(m.y - this.squadY) < m.radius + 20 && Math.abs(m.x - this.squadX) < m.radius + 38) {
        m.active = false;
        this.damageSquad(m.x, m.y);
        if (this.isFinished) return;
        continue;
      }
      if (m.y > PLAYFIELD_H + 45) m.active = false;
    }

    // 9. Advance Boss (with <45% HP Enrage Micro-Phase, Frost Slow & All 10 Dark Corrupted Hero Boss Patterns!)
    if (this.boss.active) {
      const bs = this.boss;
      const bCfg = ConfigRegistry.bundle.bosses[bs.bossId];
      if (bs.hitFlash > 0) bs.hitFlash -= dt;
      if (bs.burnTimer > 0) {
        bs.burnTimer -= dt;
        const dot = burnDps * dt * this.lineupSynergy.bossDmgMult;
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
          const stareBossDot = burnDps * 0.35 * dt * this.lineupSynergy.bossDmgMult;
          this.applyBossDamage(stareBossDot);
        }
      }

      if (!this.isBountyMode && bs.hp <= 0) {
        bs.hp = 0;
        bs.active = false;
        // Clear all remaining hazards/projectiles/minions so player is 100% safe during the Boss shatter buffer!
        for (const bp of this.bossProjectiles) bp.active = false;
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
        // Always hold 1.85s for ALL bosses (regular Chieftains & Dark Heroes) for full shatter explosion + breathing buffer!
        this.bossVictoryDelayTimer = Math.max(1.85, this.memeUltCutinTimer + 0.35);
        return;
      }

      const shouldEnrage = this.isBountyMode
        ? !bs.enraged && this.time >= 24.0
        : !bs.enraged && bs.hp <= bs.maxHp * bCfg.enrageHpPct;
      if (shouldEnrage) {
        bs.enraged = true;
        this.events.push('BOSS_ENRAGED', bs.x, bs.y, bs.hp);
      }

      const spdMult = (bs.enraged ? bCfg.enrageSpeedMult : 1.0) * bossChillMult;
      const atkMult = bs.enraged ? bCfg.enrageAttackMult : 1.0;
      const baseAnchorY = this.isBountyMode ? 148 : 155;

      if (!this.bossEntered) {
        bs.targetY = baseAnchorY;
        bs.y += 104 * dt;
        if (bs.y >= baseAnchorY) {
          bs.y = baseAnchorY;
          this.bossEntered = true;
          this.bossMarchY = baseAnchorY;
        }
      } else {
        this.bossMarchY += bs.speed * spdMult * dt;
        if (bs.enraged) {
          bs.targetY = baseAnchorY + Math.sin(this.time * 1.9) * (this.isBountyMode ? 24 : 52);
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
        bs.x += bs.vx * spdMult * weavePulse * dt;
        if (bs.x < ROAD_LEFT + 52) {
          bs.x = ROAD_LEFT + 52;
          bs.vx = Math.abs(bs.vx);
        } else if (bs.x > ROAD_RIGHT - 52) {
          bs.x = ROAD_RIGHT - 52;
          bs.vx = -Math.abs(bs.vx);
        }

        bs.summonTimer -= dt * atkMult;
        if (bs.summonTimer <= 0) {
          bs.summonTimer = bCfg.summonInterval;
          const lane: 0 | 1 = this.rng.nextFloat() < 0.5 ? 0 : 1;
          for (let s = 0; s < bCfg.summonCount; s++) {
            this.spawnMonster(
              bCfg.summonType,
              lane,
              this.stage.summonHp,
              (s - 0.5) * 32,
              bs.y + 34
            );
          }
        }

        if (bs.telegraphTimer > 0) {
          bs.telegraphTimer -= dt;
          if (bs.telegraphTimer <= 0) {
            this.executeBossAttack(bs, bCfg.projSpeed);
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

      // 2D Boss Body Contact Damage (allows kiting & flanking!) + Bottom Defense Breach Check
      const bDx = bs.x - this.squadX;
      const bDy = bs.y - this.squadY;
      if (bDx * bDx + bDy * bDy <= (bs.radius + 26) * (bs.radius + 26)) {
        this.damageSquad(bs.x, bs.y);
        if (this.isFinished) return;
      }
      if (bs.y + bs.radius >= PLAYFIELD_H - 34) {
        this.finishRun(false);
        return;
      }
    }

    // 10. Boss Projectiles (Bouncing cauldron orbs + True 2D Squad Position Collision!)
    for (const bp of this.bossProjectiles) {
      if (!bp.active) continue;
      bp.x += bp.vx * dt;
      bp.y += bp.vy * dt;

      if (bp.bouncesLeft > 0) {
        if (bp.x <= ROAD_LEFT + 14 && bp.vx < 0) {
          bp.x = ROAD_LEFT + 14;
          bp.vx = Math.abs(bp.vx);
          bp.bouncesLeft--;
        } else if (bp.x >= ROAD_RIGHT - 14 && bp.vx > 0) {
          bp.x = ROAD_RIGHT - 14;
          bp.vx = -Math.abs(bp.vx);
          bp.bouncesLeft--;
        }
      }

      if (Math.abs(bp.x - this.squadX) < 26 + bp.radius && Math.abs(bp.y - this.squadY) < 16 + bp.radius) {
        bp.active = false;
        this.damageSquad(bp.x, bp.y);
        if (this.isFinished) return;
        continue;
      }
      if (bp.y > PLAYFIELD_H + 35 || bp.y < -35 || bp.x < -16 || bp.x > PLAYFIELD_W + 16) {
        bp.active = false;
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

  private executeBossAttack(bs: BossState, projSpeed: number): void {
    switch (bs.bossId) {
      case 'dark_angel': {
        // Fallen Blood-Moon Angel: Wide Feather Fan Barrage (4-way / 5-way enraged)
        const offsets = bs.enraged ? [-110, -55, 0, 55, 110] : [-84, -28, 28, 84];
        for (const ox of offsets) {
          this.fireBossProjectile(bs.x, bs.y + 34, bs.aimX + ox, bs.aimY, projSpeed * 0.94);
        }
        break;
      }
      case 'dark_devil': {
        // Magma Inferno Devil: Molten Forward Lunge + Heavy Magma Meteor Cluster
        if (!this.isBountyMode) {
          this.bossMarchY = Math.min(PLAYFIELD_H - 180, this.bossMarchY + 14);
          bs.y = Math.min(PLAYFIELD_H - 180, bs.y + 14);
        }
        this.events.push('AOE_RING', bs.x, bs.y + 18, 56);
        this.fireBossProjectile(bs.x - 16, bs.y + 36, bs.aimX - 36, bs.aimY, projSpeed);
        this.fireBossProjectile(bs.x, bs.y + 40, bs.aimX, bs.aimY, projSpeed * 1.06);
        this.fireBossProjectile(bs.x + 16, bs.y + 36, bs.aimX + 36, bs.aimY, projSpeed);
        if (bs.enraged) {
          this.fireBossProjectile(bs.x - 24, bs.y + 34, bs.aimX - 88, bs.aimY, projSpeed * 0.95);
          this.fireBossProjectile(bs.x + 24, bs.y + 34, bs.aimX + 88, bs.aimY, projSpeed * 0.95);
        }
        break;
      }
      case 'dark_wukong': {
        // Sweeping 4-orb golden-violet crescent arc + brief lateral dash!
        const dashDir = bs.aimX >= bs.x ? 1 : -1;
        bs.x = Math.max(ROAD_LEFT + 52, Math.min(ROAD_RIGHT - 52, bs.x + dashDir * 46));
        bs.vx = dashDir * Math.abs(bs.vx);
        this.events.push('AOE_RING', bs.x, bs.y + 16, 48);
        const arcOffsets = bs.enraged ? [-108, -54, 0, 54, 108] : [-90, -30, 30, 90];
        for (const ox of arcOffsets) {
          const arcSpd = projSpeed * (1.05 - Math.abs(ox) * 0.0012);
          this.fireBossProjectile(bs.x + ox * 0.18, bs.y + 32, bs.aimX + ox, bs.aimY, arcSpd, 9);
        }
        break;
      }
      case 'dark_chef': {
        // Tosses 3 wide-angle bouncing cauldron poison orbs!
        const bounces = bs.enraged ? 3 : 2;
        this.fireBossProjectile(bs.x - 18, bs.y + 34, ROAD_LEFT + 10, bs.y + 230, projSpeed * 0.96, 10, bounces);
        this.fireBossProjectile(bs.x, bs.y + 36, bs.aimX, bs.aimY, projSpeed, 10, bounces);
        this.fireBossProjectile(bs.x + 18, bs.y + 34, ROAD_RIGHT - 10, bs.y + 230, projSpeed * 0.96, 10, bounces);
        break;
      }
      case 'dark_agent': {
        // Rogue Half-Cyborg Agent: High-Velocity Triple/Quad Precision Railgun Lock
        this.fireBossProjectile(bs.x - 22, bs.y + 28, bs.aimX - 38, bs.aimY, projSpeed * 0.96);
        this.fireBossProjectile(bs.x, bs.y + 32, bs.aimX, bs.aimY, projSpeed * 1.08);
        this.fireBossProjectile(bs.x + 22, bs.y + 28, bs.aimX + 38, bs.aimY, projSpeed * 0.96);
        if (bs.enraged) {
          this.fireBossProjectile(bs.x - 28, bs.y + 26, bs.aimX - 86, bs.aimY, projSpeed);
          this.fireBossProjectile(bs.x + 28, bs.y + 26, bs.aimX + 86, bs.aimY, projSpeed);
        }
        break;
      }
      case 'dark_pirate': {
        // Broadside horizontal cannonball wall (5 spaced shots across road with a dodgeable gap)!
        const cols = 6;
        const span = ROAD_WIDTH - 56;
        const gapIdx = Math.floor(this.rng.nextFloat() * cols);
        const wallSpeed = projSpeed * (bs.enraged ? 1.05 : 0.95);
        for (let k = 0; k < cols; k++) {
          if (k === gapIdx) continue;
          const colX = ROAD_LEFT + 28 + (span * k) / (cols - 1);
          this.fireBossProjectile(colX, bs.y + 36, colX, PLAYFIELD_H + 40, wallSpeed, 9);
        }
        break;
      }
      case 'dark_wizard': {
        // Abyssal Necro-Lich Wizard: Arcane Blink Teleport + Eldritch Cross-Nova!
        this.events.push('FROST_RING', bs.x, bs.y, 52);
        const nextX = ROAD_LEFT + 70 + this.rng.nextFloat() * (ROAD_WIDTH - 140);
        bs.x = nextX;
        this.events.push('FROST_RING', bs.x, bs.y, 52);
        const fan = bs.enraged ? [-105, -35, 35, 105] : [-72, 0, 72];
        for (const ox of fan) {
          this.fireBossProjectile(bs.x, bs.y + 34, bs.aimX + ox, bs.aimY, projSpeed);
        }
        break;
      }
      case 'dark_pharaoh': {
        // Twin crossing X-pattern ankh energy blades aimed around squadX!
        const leftSx = Math.max(ROAD_LEFT + 20, bs.x - 46);
        const rightSx = Math.min(ROAD_RIGHT - 20, bs.x + 46);
        this.fireBossProjectile(leftSx, bs.y + 30, bs.aimX + 66, bs.aimY, projSpeed, 9);
        this.fireBossProjectile(rightSx, bs.y + 30, bs.aimX - 66, bs.aimY, projSpeed, 9);
        this.fireBossProjectile(bs.x - 22, bs.y + 34, bs.aimX + 24, bs.aimY, projSpeed * 0.86, 8);
        this.fireBossProjectile(bs.x + 22, bs.y + 34, bs.aimX - 24, bs.aimY, projSpeed * 0.86, 8);
        if (bs.enraged) {
          this.fireBossProjectile(bs.x, bs.y + 36, bs.aimX, bs.aimY, projSpeed * 1.04, 9);
        }
        break;
      }
      case 'dark_astro': {
        // Central slow singularity orb flanked by 2 fast side bolts!
        this.events.push('FROST_RING', bs.x, bs.y + 28, 46);
        this.fireBossProjectile(bs.x, bs.y + 36, bs.aimX, bs.aimY, projSpeed * 0.62, 13);
        this.fireBossProjectile(bs.x - 26, bs.y + 30, bs.aimX - 58, bs.aimY, projSpeed * 1.18, 7);
        this.fireBossProjectile(bs.x + 26, bs.y + 30, bs.aimX + 58, bs.aimY, projSpeed * 1.18, 7);
        if (bs.enraged) {
          this.fireBossProjectile(bs.x - 34, bs.y + 28, bs.aimX - 112, bs.aimY, projSpeed * 1.12, 7);
          this.fireBossProjectile(bs.x + 34, bs.y + 28, bs.aimX + 112, bs.aimY, projSpeed * 1.12, 7);
        }
        break;
      }
      case 'dark_mecha': {
        // Rapid twin-pod 6-missile salvo fanning across lanes!
        const leftPodX = Math.max(ROAD_LEFT + 22, bs.x - 28);
        const rightPodX = Math.min(ROAD_RIGHT - 22, bs.x + 28);
        this.fireBossProjectile(leftPodX, bs.y + 30, bs.aimX - 114, bs.aimY, projSpeed * 0.92, 7);
        this.fireBossProjectile(leftPodX, bs.y + 30, bs.aimX - 54, bs.aimY, projSpeed * 1.0, 7);
        this.fireBossProjectile(leftPodX, bs.y + 30, bs.aimX - 12, bs.aimY, projSpeed * 1.08, 7);
        this.fireBossProjectile(rightPodX, bs.y + 30, bs.aimX + 12, bs.aimY, projSpeed * 1.08, 7);
        this.fireBossProjectile(rightPodX, bs.y + 30, bs.aimX + 54, bs.aimY, projSpeed * 1.0, 7);
        this.fireBossProjectile(rightPodX, bs.y + 30, bs.aimX + 114, bs.aimY, projSpeed * 0.92, 7);
        break;
      }
      case 'mutant_slime': {
        // Toxic Slime King: 3-way toxic glob fan (5-way with bouncing outer globs when enraged)
        const offsets = bs.enraged ? [-104, -52, 0, 52, 104] : [-62, 0, 62];
        for (let i = 0; i < offsets.length; i++) {
          const ox = offsets[i];
          const bounce = bs.enraged && Math.abs(ox) > 80 ? 1 : 0;
          this.fireBossProjectile(bs.x + ox * 0.15, bs.y + 34, bs.aimX + ox, bs.aimY, projSpeed * (ox === 0 ? 1.03 : 0.94), 9, bounce);
        }
        break;
      }
      case 'mutant_shroom': {
        // Venom Mushroom Emperor: Center aimed spore + 2 bouncing poison spores (5-spore cloud enraged)
        this.fireBossProjectile(bs.x, bs.y + 36, bs.aimX, bs.aimY, projSpeed * 1.02, 9, 0);
        this.fireBossProjectile(bs.x - 20, bs.y + 32, bs.aimX - 74, bs.aimY, projSpeed * 0.94, 8, 1);
        this.fireBossProjectile(bs.x + 20, bs.y + 32, bs.aimX + 74, bs.aimY, projSpeed * 0.94, 8, 1);
        if (bs.enraged) {
          this.fireBossProjectile(bs.x - 30, bs.y + 30, ROAD_LEFT + 12, bs.y + 220, projSpeed * 0.96, 8, 2);
          this.fireBossProjectile(bs.x + 30, bs.y + 30, ROAD_RIGHT - 12, bs.y + 220, projSpeed * 0.96, 8, 2);
        }
        break;
      }
      case 'mutant_armor': {
        // Iron-Bucket Warlord: Twin-turret 3-shell suppressive volley (5-shell broadside enraged)
        const shells = bs.enraged ? [-98, -49, 0, 49, 98] : [-50, 0, 50];
        for (const ox of shells) {
          const spd = ox === 0 ? projSpeed * 1.08 : projSpeed * 0.96;
          this.fireBossProjectile(bs.x + ox * 0.22, bs.y + 34, bs.aimX + ox, bs.aimY, spd, 9);
        }
        break;
      }
      case 'mutant_glutton': {
        // Glutton Iron-Wok Warlord: Heavy center meatball + 2 wide bouncing chili oil orbs (5 enraged)
        const bounces = bs.enraged ? 2 : 1;
        this.fireBossProjectile(bs.x, bs.y + 36, bs.aimX, bs.aimY, projSpeed * 1.04, 10, 0);
        this.fireBossProjectile(bs.x - 20, bs.y + 34, ROAD_LEFT + 14, bs.y + 235, projSpeed * 0.95, 9, bounces);
        this.fireBossProjectile(bs.x + 20, bs.y + 34, ROAD_RIGHT - 14, bs.y + 235, projSpeed * 0.95, 9, bounces);
        if (bs.enraged) {
          this.fireBossProjectile(bs.x - 14, bs.y + 34, bs.aimX - 58, bs.aimY, projSpeed * 0.98, 9, 1);
          this.fireBossProjectile(bs.x + 14, bs.y + 34, bs.aimX + 58, bs.aimY, projSpeed * 0.98, 9, 1);
        }
        break;
      }
      case 'mutant_golem': {
        // Crystal Colossus: Frost pulse + giant center crystal meteor flanked by 2 fast crystal lances
        this.events.push('FROST_RING', bs.x, bs.y + 20, 48);
        this.fireBossProjectile(bs.x, bs.y + 36, bs.aimX, bs.aimY, projSpeed * 0.84, 11);
        this.fireBossProjectile(bs.x - 24, bs.y + 32, bs.aimX - 58, bs.aimY, projSpeed * 1.1, 8);
        this.fireBossProjectile(bs.x + 24, bs.y + 32, bs.aimX + 58, bs.aimY, projSpeed * 1.1, 8);
        if (bs.enraged) {
          this.fireBossProjectile(bs.x - 32, bs.y + 30, bs.aimX - 106, bs.aimY, projSpeed * 1.04, 8);
          this.fireBossProjectile(bs.x + 32, bs.y + 30, bs.aimX + 106, bs.aimY, projSpeed * 1.04, 8);
        }
        break;
      }
      case 'mutant_lava': {
        // Chapter 3 Lava Chieftain: 3-way molten boulder fan + 1 aimed fast magma core shot!
        this.events.push('AOE_RING', bs.x, bs.y + 20, 50);
        const boulders = bs.enraged ? [-106, -53, 0, 53, 106] : [-74, 0, 74];
        for (const ox of boulders) {
          this.fireBossProjectile(bs.x + ox * 0.16, bs.y + 34, bs.aimX + ox, bs.aimY, projSpeed * 0.86, 10);
        }
        this.fireBossProjectile(bs.x, bs.y + 38, bs.aimX, bs.aimY, projSpeed * 1.16, 7);
        break;
      }
      case 'mutant_anchor': {
        // Chapter 4 Dread-Anchor Chieftain: Wide 5-shot sweeping hook arc!
        const arc = [-112, -56, 0, 56, 112];
        for (const ox of arc) {
          const spd = projSpeed * (1.04 - Math.abs(ox) * 0.0011);
          const bounce = bs.enraged && Math.abs(ox) === 112 ? 1 : 0;
          this.fireBossProjectile(bs.x + ox * 0.18, bs.y + 34, bs.aimX + ox, bs.aimY, spd, 9, bounce);
        }
        break;
      }
      case 'mutant_mummy': {
        // Chapter 6 Cursed Mummy Chieftain: X-cross cursed sand bolts + aimed center bolt!
        const leftSx = Math.max(ROAD_LEFT + 20, bs.x - 32);
        const rightSx = Math.min(ROAD_RIGHT - 20, bs.x + 32);
        this.fireBossProjectile(leftSx, bs.y + 32, bs.aimX + 64, bs.aimY, projSpeed * 0.98, 9);
        this.fireBossProjectile(rightSx, bs.y + 32, bs.aimX - 64, bs.aimY, projSpeed * 0.98, 9);
        this.fireBossProjectile(bs.x, bs.y + 36, bs.aimX, bs.aimY, projSpeed * 1.06, 8);
        if (bs.enraged) {
          this.fireBossProjectile(leftSx, bs.y + 30, bs.aimX + 108, bs.aimY, projSpeed * 0.92, 8, 1);
          this.fireBossProjectile(rightSx, bs.y + 30, bs.aimX - 108, bs.aimY, projSpeed * 0.92, 8, 1);
        }
        break;
      }
      case 'mutant_ape': {
        // Chapter 7 Bamboo Silverback Chieftain: Triple heavy shockwave line (+ lateral stomp when enraged)!
        if (bs.enraged) {
          const stompDir = bs.aimX >= bs.x ? 1 : -1;
          bs.x = Math.max(ROAD_LEFT + 52, Math.min(ROAD_RIGHT - 52, bs.x + stompDir * 30));
        }
        this.events.push('AOE_RING', bs.x, bs.y + 20, 52);
        this.fireBossProjectile(bs.x, bs.y + 38, bs.aimX, bs.aimY, projSpeed * 1.08, 10);
        this.fireBossProjectile(bs.x - 22, bs.y + 32, bs.aimX - 42, bs.aimY, projSpeed * 0.95, 10);
        this.fireBossProjectile(bs.x + 22, bs.y + 32, bs.aimX + 42, bs.aimY, projSpeed * 0.95, 10);
        if (bs.enraged) {
          this.fireBossProjectile(bs.x - 34, bs.y + 28, bs.aimX - 86, bs.aimY, projSpeed * 0.88, 9);
          this.fireBossProjectile(bs.x + 34, bs.y + 28, bs.aimX + 86, bs.aimY, projSpeed * 0.88, 9);
        }
        break;
      }
      case 'mutant_starship': {
        // Chapter 9 Lunar Dreadnought Chieftain: Rapid 4-bolt dual-cannon salvo (6-bolt enraged)!
        const leftWingX = Math.max(ROAD_LEFT + 22, bs.x - 28);
        const rightWingX = Math.min(ROAD_RIGHT - 22, bs.x + 28);
        this.fireBossProjectile(leftWingX, bs.y + 32, bs.aimX - 18, bs.aimY, projSpeed * 1.08, 7);
        this.fireBossProjectile(leftWingX, bs.y + 30, bs.aimX - 66, bs.aimY, projSpeed * 0.95, 7);
        this.fireBossProjectile(rightWingX, bs.y + 32, bs.aimX + 18, bs.aimY, projSpeed * 1.08, 7);
        this.fireBossProjectile(rightWingX, bs.y + 30, bs.aimX + 66, bs.aimY, projSpeed * 0.95, 7);
        if (bs.enraged) {
          this.fireBossProjectile(leftWingX, bs.y + 28, bs.aimX - 110, bs.aimY, projSpeed * 0.9, 7);
          this.fireBossProjectile(rightWingX, bs.y + 28, bs.aimX + 110, bs.aimY, projSpeed * 0.9, 7);
        }
        break;
      }
      default: {
        // Fallback multi-shot fan
        const fan = bs.enraged ? [-88, -30, 30, 88] : [-52, 0, 52];
        for (const ox of fan) {
          this.fireBossProjectile(bs.x, bs.y + 36, bs.aimX + ox, bs.aimY, projSpeed * 0.96);
        }
        break;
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
    bouncesLeft = 0
  ): void {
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
        return;
      }
    }
  }

  private applyGate(g: GateInstance, gateY: number): void {
    const cx = g.x + g.w * 0.5;
    if (g.isMystery) {
      this.addFrogs('basic', 2, false);
      this.events.push('GATE_COLLECTED', cx, gateY, 2, true, 'basic', '盲盒保底 蛙蛙 +2');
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
      this.events.push('AOE_RING', this.squadX, this.squadY, 120, true, g.heroType);
    } else if (g.kind === 'add_frog') {
      if (g.value > 0) {
        this.addFrogs('basic', g.value, false);
        label = `蛙蛙 +${g.value}`;
      } else if (g.value < 0) {
        const loss = Math.min(this.totalFrogCount - 1, Math.abs(g.value));
        if (loss > 0) this.removeFrogs(loss);
        label = loss > 0 ? `蛙蛙 -${loss}` : '险些减员';
      }
    } else if (g.kind === 'mult_frog') {
      // TRUE multiplier without hidden +8 truncation! Diminishing overload formula safely bounds DPS!
      const addN = Math.max(1, this.totalFrogCount * (g.value - 1));
      this.addFrogs('basic', addN, false);
      label = `军团 ×${g.value} (+${addN})`;
    } else if (g.kind === 'rate') {
      this.runRateMult = Math.max(0.55, this.runRateMult + g.value / 100);
      label = `攻速 ${g.value >= 0 ? '+' : ''}${g.value}%`;
    } else if (g.kind === 'atk') {
      this.runAtkMult = Math.max(0.6, this.runAtkMult + g.value / 100);
      label = `火力 ${g.value >= 0 ? '+' : ''}${g.value}%`;
    } else if (g.kind === 'spread') {
      this.spreadLevel = Math.min(5, this.spreadLevel + 1);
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
      this.shieldCharges = Math.min(3, this.shieldCharges + addS);
      this.runAtkMult += 0.12;
      this.events.push('SHIELD_GAINED', this.squadX, this.squadY, this.shieldCharges, true, 'angel');
      label = `圣盾 +${addS}层 · 火力+12%`;
    } else if (g.kind === 'ult_charge') {
      const pct = Math.max(25, Math.round(g.value));
      this.ultCharge = Math.min(100, this.ultCharge + pct);
      this.ultPowerMult = Number((this.ultPowerMult + 0.25).toFixed(2));
      label = `大招充能 +${pct}% · 威力+25%`;
    } else if (g.kind === 'boss_slayer') {
      const pct = Math.max(15, Math.round(g.value));
      this.runBossSlayerMult = Number((this.runBossSlayerMult + pct / 100).toFixed(3));
      label = `魔王破甲 +${pct}%`;
    } else if (g.kind === 'frenzy') {
      const pct = Math.max(15, Math.round(g.value));
      this.runFinalDmgMult = Number((this.runFinalDmgMult * (1 + pct / 100)).toFixed(3));
      if (!g.isMaxed && this.totalFrogCount > 3) {
        const sac = Math.max(1, Math.min(this.totalFrogCount - 2, Math.floor(this.totalFrogCount * 0.2)));
        this.removeFrogs(sac);
        label = `狂暴终伤 +${pct}% (献祭-${sac}蛙)`;
      } else {
        label = `无损狂暴！终伤独立 ×${(1 + pct / 100).toFixed(2)}`;
      }
    }

    this.events.push('GATE_COLLECTED', cx, gateY, g.value, isGood, g.heroType, label);
  }

  private grantBarrelReward(br: BarrelSlot): void {
    const coinBonus = Math.max(3, Math.round(3.5 * this.getStageCoinUnit() * this.lineupSynergy.coinMult));
    this.runCoins += coinBonus;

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
      this.spreadLevel = Math.min(5, this.spreadLevel + rw.value);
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
