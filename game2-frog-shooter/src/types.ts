export type HeroId = 'basic' | 'angel' | 'devil' | 'agent' | 'wizard';

export type MonsterId = 'slime' | 'shroom' | 'crab' | 'beetle';

export type BossArchetype = 'croc' | 'shroom' | 'bull' | 'mech' | 'darkfrog';

export type UpgradeId = 'atk' | 'squad' | 'rate';

export type GateKind =
  | 'add_frog'
  | 'mult_frog'
  | 'rate'
  | 'atk'
  | 'spread'
  | 'crit'
  | 'hero_unlocked';

export interface HeroConfig {
  id: HeroId;
  name: string;
  roleTag: string;
  badge: string;
  emoji: string;
  color: string;
  accent: string;
  unlockedByDefault: boolean;
  unlockCost: number;
  baseUpgradeCost: number;
  upgradeCostGrowth: number;
  levelDmgGrowth: number;
  fireInterval: number;
  dmgMult: number;
  pierce: number;
  critChance?: number;
  critMult?: number;
  aoeRadius?: number;
  aoeMult?: number;
  burnDpsMult?: number;
  chainTargets?: number;
  chainMult?: number;
  shieldCooldown?: number;
  skillDesc: string;
}

export interface UpgradeConfig {
  id: UpgradeId;
  name: string;
  icon: string;
  baseCost: number;
  costGrowth: number;
  maxLv: number;
  calcValue: (lv: number) => number;
  formatValue: (lv: number) => string;
}

export interface MonsterSpec {
  id: MonsterId;
  name: string;
  baseHp: number;
  speed: number;
  radius: number;
  coins: number;
}

export interface RoadTheme {
  grass: string;
  water: string;
  road: string;
  laneAlt: string;
}

export interface GateSpec {
  kind: GateKind;
  value: number;
  shootable?: boolean;
  shotsPerStep?: number;
  stepValue?: number;
  maxValue?: number;
  /** Optional preferred hero when unlocked; falls back to player's unlocked special pool, or atk+25% if none */
  preferredHero?: HeroId;
}

export type BarrelRewardSpec =
  | { type: 'spread'; label: string }
  | { type: 'rate'; value: number; label: string }
  | { type: 'atk'; value: number; label: string }
  | { type: 'unlocked_hero'; preferredHero?: HeroId; label?: string }
  | { type: 'trial_hero'; heroId: HeroId; label: string };

export interface BarrelSpawnSpec {
  lane: 0 | 1;
  hp: number;
  isTrial?: boolean;
  reward: BarrelRewardSpec;
}

export interface MonsterGroupItem {
  lane: 0 | 1;
  type: MonsterId;
  count: number;
  /** overrides default monster baseHp * stage.hpScale if exact arithmetic check is desired */
  exactHpEach?: number;
  spreadX?: number;
  spacingY?: number;
}

export type TimelineEvent =
  | {
      time: number;
      type: 'gate_pair';
      left: GateSpec;
      right: GateSpec;
      note?: string;
    }
  | {
      time: number;
      type: 'monsters';
      groups: MonsterGroupItem[];
      note?: string;
    }
  | {
      time: number;
      type: 'barrel';
      barrel: BarrelSpawnSpec;
      guards?: MonsterGroupItem[];
      note?: string;
    };

export interface BossSpec {
  name: string;
  type: BossArchetype;
  hp: number;
  speed: number;
  color: string;
  summonInterval: number;
  summonType: MonsterId;
  summonHp: number;
  attackInterval: number;
}

export interface StageConfig {
  id: number;
  name: string;
  designGoal: string;
  recPower: number;
  clearBonus: number;
  firstBonus: number;
  duration: number;
  hpScale: number;
  roadTheme: RoadTheme;
  timeline: TimelineEvent[];
  boss: BossSpec;
}

export interface HeroSaveState {
  unlocked: boolean;
  level: number;
}

export interface SaveState {
  coins: number;
  unlockedStage: number;
  selectedStage: number;
  clearedStages: Record<number, boolean>;
  muted: boolean;
  upgrades: Record<UpgradeId, number>;
  heroes: Record<HeroId, HeroSaveState>;
}

export interface BalanceTuners {
  monsterHpMult: number;
  bossHpMult: number;
  playerDmgMult: number;
  gateStepMult: number;
  gameSpeed: number;
}
