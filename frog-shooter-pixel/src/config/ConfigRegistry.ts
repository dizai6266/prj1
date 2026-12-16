import rawBundle from './generated/bundle.json';
import {
  BarrelReward,
  BossId,
  ConfigBundle,
  GateKindSchema,
  GateSpec,
  HazardKind,
  HazardKindSchema,
  HeroId,
  MonsterId,
  StageConfig,
  StageTier,
  ThemeId,
  TimelineEvent
} from './schema';

const FROZEN_BUNDLE: Readonly<ConfigBundle> = Object.freeze(rawBundle as unknown as ConfigBundle);

const SAWTOOTH_CYCLE: {
  tier: StageTier;
  hpFactor: number;
  chunks: string[];
  bossId: BossId;
}[] = [
  {
    tier: 'relief',
    hpFactor: 0.88,
    chunks: [
      'chk_open_rate',
      'chk_treasure_rush',
      'chk_guard_barrel_spread',
      'chk_swarm_dual',
      'chk_dilemma_osc_mult',
      'chk_finisher_crit'
    ],
    bossId: 'mutant_slime'
  },
  {
    tier: 'normal',
    hpFactor: 0.96,
    chunks: [
      'chk_open_osc_red',
      'chk_splitter_puffer',
      'chk_barrel_rogue_guard',
      'chk_dilemma_hero_vs_atk',
      'chk_lock_mult2',
      'chk_finisher_crit'
    ],
    bossId: 'mutant_glutton'
  },
  {
    tier: 'tactical',
    hpFactor: 1.03,
    chunks: [
      'chk_open_red',
      'chk_hazard_lava',
      'chk_shield_pirate',
      'chk_cyber_mystery',
      'chk_dilemma_osc_mult',
      'chk_guard_barrel_hero',
      'chk_finisher_crit'
    ],
    bossId: 'mutant_armor'
  },
  {
    tier: 'hard',
    hpFactor: 1.12,
    chunks: [
      'chk_open_osc_red',
      'chk_barrel_rogue_heavy',
      'chk_splitter_frost',
      'chk_shield_mummy',
      'chk_lock_mult3',
      'chk_hazard_portal',
      'chk_finisher_crit'
    ],
    bossId: 'mutant_golem'
  },
  {
    tier: 'super_hard',
    hpFactor: 1.22,
    chunks: [
      'chk_open_osc_red',
      'chk_hazard_portal',
      'chk_barrel_rogue_heavy',
      'chk_cyber_mystery',
      'chk_splitter_void',
      'chk_lock_mult3',
      'chk_shield_mummy',
      'chk_finisher_crit'
    ],
    bossId: 'dark_mecha'
  }
];

const ENDLESS_THEMES: readonly ThemeId[] = [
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
];

function parseRuntimeGateToken(tok: string, hpScale: number): GateSpec {
  const [coreToken, ...modTokens] = tok.split('@');
  const p = coreToken.split(':');
  const kind = GateKindSchema.parse(p[0]);
  const initValue = Number(p[1] ?? 1);
  let spec: GateSpec;

  if (kind === 'hero_unlocked' || kind === 'hero_promote') {
    spec = {
      kind,
      initValue,
      shootable: false,
      stepEnergyMult: 1,
      stepValue: 0,
      maxValue: initValue,
      preferredHero: p[2] as HeroId | undefined
    };
  } else if (p.length >= 5) {
    spec = {
      kind,
      initValue,
      shootable: true,
      stepEnergyMult: Number(p[2]),
      stepValue: Number(p[3]),
      maxValue: Number(p[4])
    };
  } else {
    spec = { kind, initValue, shootable: false, stepEnergyMult: 1, stepValue: 0, maxValue: initValue };
  }

  for (const mod of modTokens) {
    if (!mod) continue;
    if (mod.startsWith('osc=')) {
      spec.oscillateAmp = Math.max(0, Math.min(100, Number(mod.slice(4))));
    } else if (mod === 'mystery') {
      spec.isMystery = true;
      spec.shootable = true;
      spec.stepEnergyMult = 1.0;
    } else if (mod.startsWith('lock=')) {
      const mult = Math.max(0, Number(mod.slice(5)));
      spec.lockHp = mult === 0 ? 0 : Math.max(1, Math.round(mult * hpScale * 32));
    }
  }

  return spec;
}

function buildProceduralChunkStage(stageNum: number): StageConfig {
  const anchor = FROZEN_BUNDLE.stages[FROZEN_BUNDLE.stages.length - 1]; // Stage 100 anchor
  const extra = stageNum - anchor.id;
  const saw = SAWTOOTH_CYCLE[(extra - 1) % SAWTOOTH_CYCLE.length];
  const baseGrowth = Math.pow(1.022, extra);
  const growth = baseGrowth * saw.hpFactor;

  const hpScale = Number((anchor.hpScale * growth).toFixed(2));
  const events: TimelineEvent[] = [];
  let cursor = 0.2;

  for (const cid of saw.chunks) {
    const chk = FROZEN_BUNDLE.chunkTemplates[cid] ?? FROZEN_BUNDLE.chunkTemplates.chk_swarm_dual;
    if (!chk) continue;
    for (const ce of chk.rawEvents) {
      const timeSec = Number((cursor + ce.offsetSec).toFixed(2));
      if (ce.eventType === 'monsters') {
        const mId = ce.arg1 as MonsterId;
        const mCfg = FROZEN_BUNDLE.monsters[mId];
        events.push({
          timeSec,
          type: 'monsters',
          lane: ce.lane,
          monsterId: mId,
          count: Number(ce.arg2),
          exactHp: Math.max(1, Math.round(mCfg.baseHp * hpScale * Number(ce.arg3))),
          spacingY: ce.arg4 && ce.arg4 !== '-' ? Number(ce.arg4) : 26
        });
      } else if (ce.eventType === 'gate_pair') {
        events.push({
          timeSec,
          type: 'gate_pair',
          left: parseRuntimeGateToken(ce.arg1, hpScale),
          right: parseRuntimeGateToken(ce.arg2, hpScale)
        });
      } else if (ce.eventType === 'barrel') {
        const rwP = ce.arg1.split(':');
        let reward: BarrelReward;
        let isTrial = false;
        const label = ce.arg4 !== '-' ? ce.arg4 : '精英补给';
        if (rwP[0] === 'trial_hero') {
          isTrial = true;
          reward = { type: 'trial_hero', heroId: rwP[1] as HeroId, label };
        } else if (rwP[0] === 'unlocked_hero') {
          reward = { type: 'unlocked_hero', preferredHero: rwP[1] as HeroId, label };
        } else if (rwP[0] === 'spread') {
          reward = { type: 'spread', value: Number(rwP[1] ?? 1), label };
        } else if (rwP[0] === 'atk') {
          reward = { type: 'atk', value: Number(rwP[1] ?? 35), label };
        } else if (rwP[0] === 'rogue_draft') {
          reward = { type: 'rogue_draft', label };
        } else {
          reward = { type: 'rate', value: Number(rwP[1] ?? 30), label };
        }
        let guard: { monsterId: MonsterId; count: number; exactHp: number } | undefined;
        if (ce.arg3 && ce.arg3 !== '-') {
          const gp = ce.arg3.split(':');
          const gm = gp[0] as MonsterId;
          guard = {
            monsterId: gm,
            count: Number(gp[1] ?? 1),
            exactHp: Math.max(1, Math.round(FROZEN_BUNDLE.monsters[gm].baseHp * hpScale * Number(gp[2] ?? 1)))
          };
        }
        events.push({
          timeSec,
          type: 'barrel',
          lane: ce.lane,
          hp: Math.max(10, Math.round(Number(ce.arg2) * hpScale)),
          isTrial,
          reward,
          guard
        });
      } else if (ce.eventType === 'hazard') {
        const parsedKind = HazardKindSchema.safeParse(ce.arg1);
        const kind: HazardKind = parsedKind.success ? parsedKind.data : 'lava_geyser';
        events.push({
          timeSec,
          type: 'hazard',
          kind,
          lane: ce.lane
        });
      }
    }
    cursor += chk.duration;
  }

  events.sort((a, b) => a.timeSec - b.timeSec);
  const coinBoost = saw.tier === 'relief' ? 1.35 : 1.0;

  return {
    id: stageNum,
    name: `第${stageNum}关·巅峰无尽道`,
    designGoal: `百关后无尽锯齿挑战 (${saw.tier.toUpperCase()})`,
    tierTag: saw.tier,
    recPower: Math.round(anchor.recPower * growth),
    clearBonus: Math.round(anchor.clearBonus * baseGrowth * coinBoost),
    firstBonus: Math.round(anchor.firstBonus * baseGrowth),
    duration: Math.round(cursor + 4),
    hpScale,
    bossId: saw.bossId,
    bossHp: Math.round(anchor.bossHp * growth),
    summonHp: Math.round(62 * hpScale),
    themeId: ENDLESS_THEMES[(stageNum - 1) % ENDLESS_THEMES.length],
    volumeId: 3,
    affix: 'none',
    events
  };
}

export function getGoldRushStageId(unlockedStage: number): number {
  const ch = Math.max(1, Math.min(30, Math.ceil(Math.max(1, unlockedStage) / 10)));
  return 9000 + ch;
}

export function isGoldRushStageId(stageId: number): boolean {
  return stageId >= 9001 && stageId <= 9050;
}

export function buildGoldRushStage(chapter: number): StageConfig {
  const ch = Math.max(1, Math.min(30, Math.floor(chapter || 1)));
  const stageId = 9000 + ch;
  const baseIdx = Math.min(FROZEN_BUNDLE.stages.length - 1, Math.max(0, (ch - 1) * 10 + 4));
  const baseStage = FROZEN_BUNDLE.stages[baseIdx];
  // Gentle 0.45x..0.62x HP scaling so even early-chapter squads mow down huge waves with coin-fountain dopamine!
  const scaleMult = ch === 1 ? 0.45 : ch === 2 ? 0.54 : 0.62;
  const hpScale = Number((baseStage.hpScale * scaleMult).toFixed(2));
  const mobHp = (mId: MonsterId, factor = 0.72) =>
    Math.max(1, Math.round(FROZEN_BUNDLE.monsters[mId].baseHp * hpScale * factor));
  const swarmCnt = Math.min(12, 7 + Math.floor(ch / 2));
  const thiefCnt = ch <= 2 ? 3 : 4;

  const events: TimelineEvent[] = [
    // t=0.2s: Instant juicy squad-expansion gate so even 1-frog Ch.1 players expand into a firing squad immediately!
    {
      timeSec: 0.2,
      type: 'gate_pair',
      left: parseRuntimeGateToken('add_frog:2:0.65:2:6', hpScale),
      right: parseRuntimeGateToken('spread:1', hpScale)
    },
    // Opening weak crawling/shrunken fodder swarms
    { timeSec: 2.2, type: 'monsters', lane: 0, monsterId: 'slime', count: swarmCnt, exactHp: mobHp('slime', 0.68), spacingY: 19 },
    { timeSec: 2.6, type: 'monsters', lane: 1, monsterId: 'shroom', count: swarmCnt - 1, exactHp: mobHp('shroom', 0.68), spacingY: 20 },
    // Golden Thief Wave #1 (Four-legged coin-hoarding frogs!)
    { timeSec: 5.4, type: 'monsters', lane: 0, monsterId: 'golden_thief', count: thiefCnt, exactHp: mobHp('golden_thief', 0.52), spacingY: 24 },
    { timeSec: 5.8, type: 'monsters', lane: 1, monsterId: 'slime', count: swarmCnt, exactHp: mobHp('slime', 0.65), spacingY: 18 },
    // Roguelike 3-Card Draft Barrel at t=9.0s
    {
      timeSec: 9.0,
      type: 'barrel',
      lane: 0,
      hp: Math.max(14, Math.round(62 * hpScale)),
      isTrial: false,
      reward: { type: 'rogue_draft', label: '暴富三选一' },
      guard: { monsterId: 'golden_thief', count: 2, exactHp: mobHp('golden_thief', 0.52) }
    },
    // Multiplier x2 & Rapid Rate Gate at t=11.8s
    {
      timeSec: 11.8,
      type: 'gate_pair',
      left: parseRuntimeGateToken('mult_frog:2', hpScale),
      right: parseRuntimeGateToken('rate:25:0.7:15:70', hpScale)
    },
    // Golden Thief Wave #2 + Twin-Head Fire Splitters
    { timeSec: 14.5, type: 'monsters', lane: 1, monsterId: 'golden_thief', count: thiefCnt, exactHp: mobHp('golden_thief', 0.55), spacingY: 23 },
    { timeSec: 15.0, type: 'monsters', lane: 0, monsterId: 'chili_puffer', count: 4, exactHp: mobHp('chili_puffer', 0.62), spacingY: 25 },
    // Huge XP Mower Fodder Rush (count 8..12)
    { timeSec: 18.0, type: 'monsters', lane: 0, monsterId: 'beetle', count: swarmCnt, exactHp: mobHp('beetle', 0.62), spacingY: 19 },
    { timeSec: 18.4, type: 'monsters', lane: 1, monsterId: 'monkey_imp', count: Math.min(12, swarmCnt + 1), exactHp: mobHp('monkey_imp', 0.62), spacingY: 18 },
    // Golden Thief Wave #3
    { timeSec: 21.4, type: 'monsters', lane: 0, monsterId: 'golden_thief', count: thiefCnt, exactHp: mobHp('golden_thief', 0.56), spacingY: 22 },
    { timeSec: 21.8, type: 'monsters', lane: 1, monsterId: 'golden_thief', count: thiefCnt, exactHp: mobHp('golden_thief', 0.56), spacingY: 22 },
    // Spread + Overdrive Firepower Gate Pair
    {
      timeSec: 24.4,
      type: 'gate_pair',
      left: parseRuntimeGateToken('spread:1', hpScale),
      right: parseRuntimeGateToken('atk:25:0.7:15:70', hpScale)
    },
    { timeSec: 26.8, type: 'monsters', lane: 1, monsterId: 'chili_puffer', count: 4, exactHp: mobHp('chili_puffer', 0.64), spacingY: 24 },
    { timeSec: 27.2, type: 'monsters', lane: 0, monsterId: 'frost_crystal', count: swarmCnt, exactHp: mobHp('frost_crystal', 0.62), spacingY: 19 },
    // Golden Thief Wave #4 (Grand Finale Coin Fountain!)
    { timeSec: 29.6, type: 'monsters', lane: 0, monsterId: 'golden_thief', count: thiefCnt, exactHp: mobHp('golden_thief', 0.58), spacingY: 22 },
    { timeSec: 30.0, type: 'monsters', lane: 1, monsterId: 'golden_thief', count: thiefCnt, exactHp: mobHp('golden_thief', 0.58), spacingY: 22 }
  ];

  const bossMult = ch === 1 ? 0.42 : ch === 2 ? 0.52 : 0.65;
  return {
    id: stageId,
    name: `黄金萝卜矿洞·第${ch}阶`,
    designGoal: '限时狂挖脆萝卜金币与神秘地洞盲盒',
    tierTag: 'relief',
    recPower: Math.max(100, Math.round((baseStage.recPower * scaleMult) / 10) * 10),
    clearBonus: Math.round(baseStage.clearBonus * 2.8),
    firstBonus: 0,
    duration: 34,
    hpScale,
    bossId: 'mutant_glutton',
    bossHp: Math.max(1200, Math.round((baseStage.bossHp * bossMult) / 100) * 100),
    summonHp: Math.max(18, Math.round(baseStage.summonHp * scaleMult)),
    themeId: 'temple',
    volumeId: (ch <= 10 ? 1 : ch <= 20 ? 2 : 3) as 1 | 2 | 3,
    affix: 'none',
    events
  };
}

export function getBountyStageId(unlockedStage: number): number {
  const ch = Math.max(1, Math.min(30, Math.ceil(Math.max(1, unlockedStage) / 10)));
  return 9100 + ch;
}

export function isBountyStageId(stageId: number): boolean {
  return stageId >= 9101 && stageId <= 9150;
}

const BOUNTY_DARK_BOSSES: readonly BossId[] = [
  'dark_wukong',
  'dark_chef',
  'dark_devil',
  'dark_pirate',
  'dark_agent',
  'dark_pharaoh',
  'dark_angel',
  'dark_wizard',
  'dark_astro',
  'dark_mecha',
  'dark_abyss_dragon',
  'dark_cosmos_god'
];

export function buildBountyStage(chapter: number): StageConfig {
  const ch = Math.max(1, Math.min(30, Math.floor(chapter || 1)));
  const stageId = 9100 + ch;
  const baseIdx = Math.min(FROZEN_BUNDLE.stages.length - 1, Math.max(0, (ch - 1) * 10 + 4));
  const baseStage = FROZEN_BUNDLE.stages[baseIdx];
  const hpScale = Number((baseStage.hpScale * 0.72).toFixed(2));
  const mobHp = (mId: MonsterId, factor = 0.65) =>
    Math.max(1, Math.round(FROZEN_BUNDLE.monsters[mId].baseHp * hpScale * factor));
  const bossId = BOUNTY_DARK_BOSSES[(ch - 1) % BOUNTY_DARK_BOSSES.length];
  const themeId = ENDLESS_THEMES[ch - 1] ?? baseStage.themeId;

  const events: TimelineEvent[] = [
    // Opening rapid squad-expansion & spread booster gates
    {
      timeSec: 1.5,
      type: 'gate_pair',
      left: parseRuntimeGateToken('add_frog:2:0.75:1:5', hpScale),
      right: parseRuntimeGateToken('spread:1', hpScale)
    },
    // Light XP fodder wave #1
    { timeSec: 4.2, type: 'monsters', lane: 0, monsterId: 'slime', count: 5, exactHp: mobHp('slime', 0.62), spacingY: 22 },
    { timeSec: 4.6, type: 'monsters', lane: 1, monsterId: 'shroom', count: 5, exactHp: mobHp('shroom', 0.62), spacingY: 22 },
    // Roguelike Draft Barrel #1 at t=7.0s
    {
      timeSec: 7.0,
      type: 'barrel',
      lane: 0,
      hp: Math.max(16, Math.round(58 * hpScale)),
      isTrial: false,
      reward: { type: 'rogue_draft', label: '悬赏三选一' }
    },
    // Firepower & Rate Gate Pair
    {
      timeSec: 10.5,
      type: 'gate_pair',
      left: parseRuntimeGateToken('atk:15:0.8:10:45', hpScale),
      right: parseRuntimeGateToken('rate:15:0.8:10:45', hpScale)
    },
    // Light XP fodder wave #2 + Golden Thieves
    { timeSec: 13.5, type: 'monsters', lane: 1, monsterId: 'beetle', count: 5, exactHp: mobHp('beetle', 0.62), spacingY: 22 },
    { timeSec: 14.0, type: 'monsters', lane: 0, monsterId: 'golden_thief', count: 2, exactHp: mobHp('golden_thief', 0.55), spacingY: 24 },
    // Hero Summon vs x2 Squad Multiplier
    {
      timeSec: 15.8,
      type: 'gate_pair',
      left: parseRuntimeGateToken('hero_unlocked:1', hpScale),
      right: parseRuntimeGateToken('mult_frog:2', hpScale)
    },
    // Roguelike Draft Barrel #2 at t=18.0s
    {
      timeSec: 18.0,
      type: 'barrel',
      lane: 1,
      hp: Math.max(20, Math.round(78 * hpScale)),
      isTrial: false,
      reward: { type: 'rogue_draft', label: '悬赏三选一' }
    },
    // Pierce vs Ricochet Mechanic Gate Pair
    {
      timeSec: 21.6,
      type: 'gate_pair',
      left: parseRuntimeGateToken('pierce:1', hpScale),
      right: parseRuntimeGateToken('ricochet:1', hpScale)
    },
    // Second-half Enrage XP & Coin Wave
    { timeSec: 24.6, type: 'monsters', lane: 0, monsterId: 'monkey_imp', count: 6, exactHp: mobHp('monkey_imp', 0.62), spacingY: 20 },
    { timeSec: 25.0, type: 'monsters', lane: 1, monsterId: 'frost_crystal', count: 5, exactHp: mobHp('frost_crystal', 0.62), spacingY: 22 },
    // Ultimate Charge vs Frenzy High-Risk Gate Pair
    {
      timeSec: 27.4,
      type: 'gate_pair',
      left: parseRuntimeGateToken('ult_charge:65', hpScale),
      right: parseRuntimeGateToken('frenzy:30:0.9:10:50', hpScale)
    },
    // Roguelike Draft Barrel #3 at t=30.0s
    {
      timeSec: 30.0,
      type: 'barrel',
      lane: 0,
      hp: Math.max(24, Math.round(98 * hpScale)),
      isTrial: false,
      reward: { type: 'rogue_draft', label: '终局三选一' }
    },
    // Late DPS Frenzy Multiplier + Spread Gate Pair
    {
      timeSec: 33.8,
      type: 'gate_pair',
      left: parseRuntimeGateToken('mult_frog:2', hpScale),
      right: parseRuntimeGateToken('spread:1', hpScale)
    },
    // Final XP & Thief Wave
    { timeSec: 36.8, type: 'monsters', lane: 1, monsterId: 'golden_thief', count: 3, exactHp: mobHp('golden_thief', 0.56), spacingY: 24 },
    { timeSec: 37.2, type: 'monsters', lane: 0, monsterId: 'slime', count: 6, exactHp: mobHp('slime', 0.6), spacingY: 20 },
    // Final Sprint Boss Slayer + Army-Wide Hero Promotion Gate Pair
    {
      timeSec: 40.5,
      type: 'gate_pair',
      left: parseRuntimeGateToken('boss_slayer:45', hpScale),
      right: parseRuntimeGateToken('hero_promote:40', hpScale)
    }
  ];

  events.sort((a, b) => a.timeSec - b.timeSec);

  return {
    id: stageId,
    name: `大笑魔神试炼·第${ch}阶`,
    designGoal: '45秒限时迎战静音魔神·拼总伤害冲草原段位',
    tierTag: 'super_hard',
    recPower: baseStage.recPower,
    clearBonus: Math.round(baseStage.clearBonus * 1.6),
    firstBonus: 0,
    duration: 45,
    hpScale,
    bossId,
    bossHp: 999_999_999,
    summonHp: Math.max(16, Math.round(baseStage.summonHp * 0.65)),
    themeId,
    volumeId: (ch <= 10 ? 1 : ch <= 20 ? 2 : 3) as 1 | 2 | 3,
    affix: 'none',
    events
  };
}

export const ConfigRegistry = {
  get bundle(): Readonly<ConfigBundle> {
    return FROZEN_BUNDLE;
  },
  getGoldRushStageId,
  isGoldRushStageId,
  getGoldRushStage(chapterOrUnlockedStage: number): StageConfig {
    if (isGoldRushStageId(chapterOrUnlockedStage)) {
      return buildGoldRushStage(Math.min(30, Math.floor(chapterOrUnlockedStage) - 9000));
    }
    const grId = getGoldRushStageId(chapterOrUnlockedStage);
    return buildGoldRushStage(grId - 9000);
  },
  getBountyStageId,
  isBountyStageId,
  getBountyStage(unlockedStage: number): StageConfig {
    if (isBountyStageId(unlockedStage)) {
      return buildBountyStage(Math.min(30, Math.floor(unlockedStage) - 9100));
    }
    const bId = getBountyStageId(unlockedStage);
    return buildBountyStage(bId - 9100);
  },
  getStage(stageNum: number): StageConfig {
    const idx = Math.max(1, Math.floor(stageNum));
    if (idx >= 9001 && idx <= 9050) {
      return buildGoldRushStage(Math.min(30, idx - 9000));
    }
    if (idx >= 9101 && idx <= 9150) {
      return buildBountyStage(Math.min(30, idx - 9100));
    }
    if (idx <= FROZEN_BUNDLE.stages.length) {
      return FROZEN_BUNDLE.stages[idx - 1];
    }
    return buildProceduralChunkStage(idx);
  }
};
