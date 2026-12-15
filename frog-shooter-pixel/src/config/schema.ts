import { z } from 'zod';

export const MAX_CAMPAIGN_STAGE = 300;
export const MAX_CAMPAIGN_CHAPTER = 30;
export const STAGES_PER_CHAPTER = 10;
export const CAMPAIGN_VOLUMES = 3;

export const HeroIdSchema = z.enum([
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
  // v5.0 Gold-Buy Heroes (4)
  'caishen',
  'kungfu',
  'dj',
  'thor',
  // v5.0 Rewarded-Ad Cumulative Unlock Heroes (3)
  'dino',
  'neko_astro',
  'reaper',
  // v5.0 Volume 2 (S200) & Volume 3 (S300) Milestone Purify Heroes (2)
  'abyss_dragon',
  'cosmos_god'
]);
export type HeroId = z.infer<typeof HeroIdSchema>;

export const HeroUnlockModeSchema = z.enum(['default', 'purify', 'gold', 'ad', 'milestone']);
export type HeroUnlockMode = z.infer<typeof HeroUnlockModeSchema>;

export const HeroFactionSchema = z.enum(['basic', 'arcane', 'kungfu', 'cyber', 'omni']);
export type HeroFaction = z.infer<typeof HeroFactionSchema>;

export const HeroClassSchema = z.enum(['striker', 'aoe', 'control', 'support']);
export type HeroClass = z.infer<typeof HeroClassSchema>;

export const MonsterIdSchema = z.enum([
  'slime',
  'shroom',
  'crab',
  'beetle',
  'monkey_imp',
  'chili_puffer',
  'cyber_drone',
  'pirate_bandit',
  'frost_crystal',
  'sand_mummy',
  'golden_thief',
  'void_cultist',
  // v5.5.0 8 Brand-New High-Mechanics Monsters (12 -> 20)
  'vamp_frog',
  'jester_frog',
  'healer_frog',
  'mosquito_frog',
  'bomb_chili_frog',
  'ice_thrower',
  'twin_shield_cart',
  'stealth_frog'
]);
export type MonsterId = z.infer<typeof MonsterIdSchema>;

export const MonsterTraitSchema = z.enum([
  'none',
  'splitter',
  'front_shield',
  'treasure',
  'vampire',
  'jester',
  'aura_shield',
  'flyer',
  'bomber',
  'frost_ranged',
  'heavy_shield',
  'stealth'
]);
export type MonsterTrait = z.infer<typeof MonsterTraitSchema>;

export const BossIdSchema = z.enum([
  'mutant_slime',
  'mutant_shroom',
  'mutant_armor',
  'mutant_glutton',
  'mutant_golem',
  'mutant_lava',
  'mutant_anchor',
  'mutant_mummy',
  'mutant_ape',
  'mutant_starship',
  'dark_angel',
  'dark_devil',
  'dark_wukong',
  'dark_chef',
  'dark_agent',
  'dark_pirate',
  'dark_wizard',
  'dark_pharaoh',
  'dark_astro',
  'dark_mecha',
  // v5.0 Volume 2 (S200) & Volume 3 (S300) Apex Overlord Bosses
  'dark_abyss_dragon',
  'dark_cosmos_god',
  // v5.5.0 8 Brand-New Regular Overlord Bosses (22 -> 30)
  'mutant_vamp_lord',
  'mutant_jester_king',
  'mutant_ice_titan',
  'mutant_hive_queen',
  'mutant_phantom_ninja',
  'mutant_iron_dreadnought',
  'mutant_chili_emperor',
  'mutant_clockwork_owl'
]);
export type BossId = z.infer<typeof BossIdSchema>;

export const BossPhaseMechanicSchema = z.enum([
  'none',
  'escort_phalanx',
  'cross_laser',
  'meteor_rain',
  'homing_swarm',
  'gravity_vortex',
  'weakness_shield'
]);
export type BossPhaseMechanic = z.infer<typeof BossPhaseMechanicSchema>;

export const StageAffixSchema = z.enum(['none', 'frost_wind', 'grav_pulse', 'shadow_rift', 'frenzy_tide']);
export type StageAffix = z.infer<typeof StageAffixSchema>;

export const BossTierSchema = z.enum(['regular', 'dark_hero']);
export type BossTier = z.infer<typeof BossTierSchema>;

export const UpgradeIdSchema = z.enum(['atk', 'squad', 'rate']);
export type UpgradeId = z.infer<typeof UpgradeIdSchema>;

export const UpgradeFormulaSchema = z.enum(['exp_linear', 'linear']);
export type UpgradeFormula = z.infer<typeof UpgradeFormulaSchema>;

export const StageTierSchema = z.enum(['normal', 'tactical', 'hard', 'super_hard', 'relief']);
export type StageTier = z.infer<typeof StageTierSchema>;

export const ThemeIdSchema = z.enum([
  // Volume 1 (Ch.1–10)
  'lilypad',
  'night_market',
  'volcano',
  'pirate_deck',
  'cyber',
  'temple',
  'cloud_bamboo',
  'mushroom',
  'lunar_base',
  'mecha_citadel',
  // Volume 2 (Ch.11–20)
  'frost_port',
  'thunder_plant',
  'clocktower',
  'shadow_village',
  'peach_vault',
  'blood_castle',
  'hive_fortress',
  'disco_floor',
  'void_rift',
  'dragon_lair',
  // Volume 3 (Ch.21–30)
  'star_ring',
  'fourier_sea',
  'fossil_pit',
  'chaos_forge',
  'dark_matter',
  'time_corridor',
  'galactic_hall',
  'naitopia_edge',
  'tide_dome',
  'cosmos_temple'
]);
export type ThemeId = z.infer<typeof ThemeIdSchema>;

export const GateKindSchema = z.enum([
  'add_frog',
  'mult_frog',
  'rate',
  'atk',
  'spread',
  'crit',
  'hero_unlocked',
  'hero_promote',
  'pierce',
  'ricochet',
  'shield',
  'ult_charge',
  'boss_slayer',
  'frenzy'
]);
export type GateKind = z.infer<typeof GateKindSchema>;

export const HazardKindSchema = z.enum(['lava_geyser', 'lane_portal']);
export type HazardKind = z.infer<typeof HazardKindSchema>;

export const HeroConfigSchema = z.object({
  id: HeroIdSchema,
  name: z.string().min(1),
  roleTag: z.string().min(1),
  colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  unlockedByDefault: z.boolean(),
  unlockMode: HeroUnlockModeSchema.default('purify'),
  unlockStageReq: z.number().int().min(0).default(0),
  unlockAdCount: z.number().int().min(0).default(0),
  faction: HeroFactionSchema.default('basic'),
  heroClass: HeroClassSchema.default('striker'),
  unlockCost: z.number().int().min(0),
  baseUpgradeCost: z.number().int().positive(),
  upgradeCostGrowth: z.number().min(1.05).max(3.0),
  levelDmgGrowth: z.number().min(0.01).max(1.0),
  fireInterval: z.number().min(0.08).max(2.5),
  dmgMult: z.number().positive(),
  pellets: z.number().int().min(1).max(12),
  spreadAngle: z.number().min(0).max(1.0),
  pierce: z.number().int().min(1).max(12),
  critChance: z.number().min(0).max(1),
  critMult: z.number().min(1).max(5),
  aoeRadius: z.number().min(0).max(200),
  aoeMult: z.number().min(0).max(3),
  burnDpsMult: z.number().min(0).max(3),
  chainTargets: z.number().int().min(0).max(8),
  chainMult: z.number().min(0).max(2),
  shieldCooldown: z.number().min(0).max(30),
  desc: z.string().min(1)
});
export type HeroConfig = z.infer<typeof HeroConfigSchema>;

export const MonsterConfigSchema = z.object({
  id: MonsterIdSchema,
  name: z.string().min(1),
  baseHp: z.number().positive(),
  speed: z.number().min(10).max(360),
  radius: z.number().min(6).max(55),
  coins: z.number().int().min(1),
  trait: MonsterTraitSchema.default('none')
});
export type MonsterConfig = z.infer<typeof MonsterConfigSchema>;

export const BossConfigSchema = z.object({
  id: BossIdSchema,
  name: z.string().min(1),
  bossTier: BossTierSchema,
  purifyHeroId: HeroIdSchema.optional(),
  colorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  radius: z.number().min(30).max(100),
  speed: z.number().min(8).max(120),
  enrageHpPct: z.number().min(0.1).max(0.8),
  enrageSpeedMult: z.number().min(1.0).max(2.5),
  enrageAttackMult: z.number().min(1.0).max(2.5),
  telegraphSec: z.number().min(0.2).max(1.5),
  summonType: MonsterIdSchema,
  summonCount: z.number().int().min(1).max(8),
  summonInterval: z.number().min(1.5).max(15),
  attackInterval: z.number().min(0.6).max(10),
  projSpeed: z.number().min(100).max(600),
  maxPhases: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).default(2),
  phase2HpPct: z.number().min(0.3).max(0.85).default(0.58),
  phase3HpPct: z.number().min(0.12).max(0.6).default(0.32),
  phase4HpPct: z.number().min(0.08).max(0.35).default(0.22),
  phase2Mechanic: BossPhaseMechanicSchema.default('escort_phalanx'),
  phase3Mechanic: BossPhaseMechanicSchema.default('weakness_shield'),
  phase4Mechanic: BossPhaseMechanicSchema.default('cross_laser'),
  phase3ColorHex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#F59E0B')
});
export type BossConfig = z.infer<typeof BossConfigSchema>;

export const UpgradeConfigSchema = z.object({
  id: UpgradeIdSchema,
  name: z.string().min(1),
  baseCost: z.number().int().positive(),
  costGrowth: z.number().min(1.05).max(3.0),
  maxLv: z.number().int().min(2).max(200),
  formula: UpgradeFormulaSchema,
  baseVal: z.number().positive(),
  expFactor: z.number().min(1.0).max(2.0),
  linearStep: z.number().min(0)
});
export type UpgradeConfig = z.infer<typeof UpgradeConfigSchema>;

export const EconomyConfigSchema = z.object({
  startingCoins: z.number().int().min(0),
  visibleFrogCap: z.number().int().min(6).max(30),
  overloadExponent: z.number().min(0.4).max(0.95),
  gateBaseEnergyPerStep: z.number().positive(),
  adBoxMinUpgradeRatio: z.number().min(0.3).max(2.0),
  stageCoinScalePerStage: z.number().min(0).max(1.0),
  nearMissBossHpPct: z.number().min(0.1).max(0.6),
  maxActiveBullets: z.number().int().min(60).max(1024)
});
export type EconomyConfig = z.infer<typeof EconomyConfigSchema>;

export const GateSpecSchema = z.object({
  kind: GateKindSchema,
  initValue: z.number(),
  shootable: z.boolean(),
  stepEnergyMult: z.number().positive(),
  stepValue: z.number(),
  maxValue: z.number(),
  preferredHero: HeroIdSchema.optional(),
  oscillateAmp: z.number().min(0).max(100).optional(),
  isMystery: z.boolean().optional(),
  lockHp: z.number().nonnegative().optional()
});
export type GateSpec = z.infer<typeof GateSpecSchema>;

export const BarrelRewardSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('trial_hero'), heroId: HeroIdSchema, label: z.string() }),
  z.object({ type: z.literal('unlocked_hero'), preferredHero: HeroIdSchema, label: z.string() }),
  z.object({ type: z.literal('spread'), value: z.number().int().positive(), label: z.string() }),
  z.object({ type: z.literal('atk'), value: z.number().positive(), label: z.string() }),
  z.object({ type: z.literal('rate'), value: z.number().positive(), label: z.string() }),
  z.object({ type: z.literal('rogue_draft'), label: z.string() })
]);
export type BarrelReward = z.infer<typeof BarrelRewardSchema>;

export const TimelineEventSchema = z.discriminatedUnion('type', [
  z.object({
    timeSec: z.number().min(0),
    type: z.literal('monsters'),
    lane: z.union([z.literal(0), z.literal(1)]),
    monsterId: MonsterIdSchema,
    count: z.number().int().min(1).max(24),
    exactHp: z.number().positive(),
    spacingY: z.number().min(10).max(90)
  }),
  z.object({
    timeSec: z.number().min(0),
    type: z.literal('gate_pair'),
    left: GateSpecSchema,
    right: GateSpecSchema
  }),
  z.object({
    timeSec: z.number().min(0),
    type: z.literal('barrel'),
    lane: z.union([z.literal(0), z.literal(1)]),
    hp: z.number().positive(),
    isTrial: z.boolean(),
    reward: BarrelRewardSchema,
    guard: z
      .object({
        monsterId: MonsterIdSchema,
        count: z.number().int().min(1).max(8),
        exactHp: z.number().positive()
      })
      .optional()
  }),
  z.object({
    timeSec: z.number().min(0),
    type: z.literal('hazard'),
    kind: HazardKindSchema,
    lane: z.union([z.literal(0), z.literal(1)])
  })
]);
export type TimelineEvent = z.infer<typeof TimelineEventSchema>;

export const StageConfigSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1),
  designGoal: z.string().min(1),
  tierTag: StageTierSchema,
  recPower: z.number().int().positive(),
  clearBonus: z.number().int().nonnegative(),
  firstBonus: z.number().int().nonnegative(),
  duration: z.number().min(15).max(180),
  hpScale: z.number().positive(),
  bossId: BossIdSchema,
  bossHp: z.number().positive(),
  summonHp: z.number().positive(),
  themeId: ThemeIdSchema,
  volumeId: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(1),
  affix: StageAffixSchema.default('none'),
  events: z.array(TimelineEventSchema).min(1)
});
export type StageConfig = z.infer<typeof StageConfigSchema>;

export const ConfigBundleSchema = z.object({
  version: z.string(),
  economy: EconomyConfigSchema,
  heroes: z.record(HeroIdSchema, HeroConfigSchema),
  heroOrder: z.array(HeroIdSchema).min(1),
  monsters: z.record(MonsterIdSchema, MonsterConfigSchema),
  bosses: z.record(BossIdSchema, BossConfigSchema),
  upgrades: z.object({
    atk: UpgradeConfigSchema,
    squad: UpgradeConfigSchema,
    rate: UpgradeConfigSchema
  }),
  upgradeOrder: z.array(UpgradeIdSchema).min(1),
  stages: z.array(StageConfigSchema).min(1),
  chunkTemplates: z.record(
    z.string(),
    z.object({
      chunkId: z.string(),
      role: z.string(),
      duration: z.number().positive(),
      rawEvents: z.array(
        z.object({
          offsetSec: z.number().min(0),
          eventType: z.enum(['monsters', 'gate_pair', 'barrel', 'hazard']),
          lane: z.union([z.literal(0), z.literal(1)]),
          arg1: z.string(),
          arg2: z.string(),
          arg3: z.string(),
          arg4: z.string()
        })
      )
    })
  )
});
export type ConfigBundle = Omit<z.infer<typeof ConfigBundleSchema>, 'heroes' | 'monsters' | 'bosses'> & {
  heroes: Record<HeroId, HeroConfig>;
  monsters: Record<MonsterId, MonsterConfig>;
  bosses: Record<BossId, BossConfig>;
};
