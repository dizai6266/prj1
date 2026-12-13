import { z } from 'zod';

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
  'mecha'
]);
export type HeroId = z.infer<typeof HeroIdSchema>;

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
  'void_cultist'
]);
export type MonsterId = z.infer<typeof MonsterIdSchema>;

export const MonsterTraitSchema = z.enum(['none', 'splitter', 'front_shield', 'treasure']);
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
  'dark_mecha'
]);
export type BossId = z.infer<typeof BossIdSchema>;

export const BossTierSchema = z.enum(['regular', 'dark_hero']);
export type BossTier = z.infer<typeof BossTierSchema>;

export const UpgradeIdSchema = z.enum(['atk', 'squad', 'rate']);
export type UpgradeId = z.infer<typeof UpgradeIdSchema>;

export const UpgradeFormulaSchema = z.enum(['exp_linear', 'linear']);
export type UpgradeFormula = z.infer<typeof UpgradeFormulaSchema>;

export const StageTierSchema = z.enum(['normal', 'tactical', 'hard', 'super_hard', 'relief']);
export type StageTier = z.infer<typeof StageTierSchema>;

export const ThemeIdSchema = z.enum([
  'lilypad',
  'night_market',
  'volcano',
  'pirate_deck',
  'cyber',
  'temple',
  'cloud_bamboo',
  'mushroom',
  'lunar_base',
  'mecha_citadel'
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
  projSpeed: z.number().min(100).max(600)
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
  events: z.array(TimelineEventSchema).min(1)
});
export type StageConfig = z.infer<typeof StageConfigSchema>;

export const ConfigBundleSchema = z.object({
  version: z.string(),
  economy: EconomyConfigSchema,
  heroes: z.object({
    basic: HeroConfigSchema,
    angel: HeroConfigSchema,
    devil: HeroConfigSchema,
    wukong: HeroConfigSchema,
    chef: HeroConfigSchema,
    agent: HeroConfigSchema,
    pirate: HeroConfigSchema,
    wizard: HeroConfigSchema,
    pharaoh: HeroConfigSchema,
    astro: HeroConfigSchema,
    mecha: HeroConfigSchema
  }),
  heroOrder: z.array(HeroIdSchema).min(1),
  monsters: z.object({
    slime: MonsterConfigSchema,
    shroom: MonsterConfigSchema,
    crab: MonsterConfigSchema,
    beetle: MonsterConfigSchema,
    monkey_imp: MonsterConfigSchema,
    chili_puffer: MonsterConfigSchema,
    cyber_drone: MonsterConfigSchema,
    pirate_bandit: MonsterConfigSchema,
    frost_crystal: MonsterConfigSchema,
    sand_mummy: MonsterConfigSchema,
    golden_thief: MonsterConfigSchema,
    void_cultist: MonsterConfigSchema
  }),
  bosses: z.object({
    mutant_slime: BossConfigSchema,
    mutant_shroom: BossConfigSchema,
    mutant_armor: BossConfigSchema,
    mutant_glutton: BossConfigSchema,
    mutant_golem: BossConfigSchema,
    mutant_lava: BossConfigSchema,
    mutant_anchor: BossConfigSchema,
    mutant_mummy: BossConfigSchema,
    mutant_ape: BossConfigSchema,
    mutant_starship: BossConfigSchema,
    dark_angel: BossConfigSchema,
    dark_devil: BossConfigSchema,
    dark_wukong: BossConfigSchema,
    dark_chef: BossConfigSchema,
    dark_agent: BossConfigSchema,
    dark_pirate: BossConfigSchema,
    dark_wizard: BossConfigSchema,
    dark_pharaoh: BossConfigSchema,
    dark_astro: BossConfigSchema,
    dark_mecha: BossConfigSchema
  }),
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
export type ConfigBundle = z.infer<typeof ConfigBundleSchema>;
