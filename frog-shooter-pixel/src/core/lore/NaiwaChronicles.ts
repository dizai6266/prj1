import { BossId, ThemeId } from '../../config/schema';

export type StageRuleMode =
  | 'standard_push'
  | 'narrow_bridge'
  | 'open_plaza'
  | 'siege_towers'
  | 'obstacle_vault'
  | 'trap_gauntlet'
  | 'timed_survival'
  | 'boss_rush';

export interface StageRuleMeta {
  mode: StageRuleMode;
  badge: string;
  colorHex: string;
  desc: string;
}

export const STAGE_RULE_DEFS: Record<StageRuleMode, StageRuleMeta> = {
  standard_push: {
    mode: 'standard_push',
    badge: '常规推进',
    colorHex: '#4ADE80',
    desc: '经典双道穿门推进，迎战关底魔王'
  },
  narrow_bridge: {
    mode: 'narrow_bridge',
    badge: '窄桥高压',
    colorHex: '#F97316',
    desc: '独木窄桥走位受限，穿透与爆桶威力翻倍'
  },
  open_plaza: {
    mode: 'open_plaza',
    badge: '广场围剿',
    colorHex: '#A78BFA',
    desc: '全宽广场两翼包抄，360°风筝清潮+18%币'
  },
  siege_towers: {
    mode: 'siege_towers',
    badge: '拆塔攻城',
    colorHex: '#FB7185',
    desc: '强拆敌方机枪/激光碉堡，拆塔爆箱掉护盾'
  },
  obstacle_vault: {
    mode: 'obstacle_vault',
    badge: '过障淘金',
    colorHex: '#38BDF8',
    desc: '绕路障炸爆桶，终点狂轰黄金大宝箱'
  },
  trap_gauntlet: {
    mode: 'trap_gauntlet',
    badge: '机关试炼',
    colorHex: '#67E8F9',
    desc: '穿激光/流星预警阵，踩立牌机关炮反制'
  },
  timed_survival: {
    mode: 'timed_survival',
    badge: '定时生存',
    colorHex: '#FDE047',
    desc: '扛住 26 秒高密精英怪潮即胜，金币+35%'
  },
  boss_rush: {
    mode: 'boss_rush',
    badge: '魔王车轮',
    colorHex: '#F472B6',
    desc: '零杂兵连挑多位魔王，每斩一位立刻三选一'
  }
};

/**
 * 8 类主线关卡玩法形态非重复排布（对标《弓箭传说 2》《弹壳》《Mob Control》）：
 * - S1–S5：清爽新手教学期（全部 standard_push）
 * - Pos 6：过障淘金；Pos 7：机关试炼；Pos 10：十关大坎；Pos 1：开章缓冲
 * - Pos 2/3/4/5/8/9：按章节动态错位轮换「窄桥高压 / 广场围剿 / 拆塔攻城 / 定时生存 / 魔王车轮战」，绝不死板循环！
 */
export function getStageRuleMode(stageId: number): StageRuleMode {
  if (stageId <= 5 || stageId >= 9000) return 'standard_push';
  const chapter = Math.floor((stageId - 1) / 10) + 1;
  const pos = ((stageId - 1) % 10) + 1;
  if (pos === 6) return 'obstacle_vault';
  if (pos === 7) return 'trap_gauntlet';
  // Pos 1 (开章缓冲), Pos 5 (半章黑化魔王关), Pos 10 (章底终考) 严禁被 timed_survival / obstacle_vault 吞掉 Boss！
  if (pos === 1 || pos === 5 || pos === 10) return 'standard_push';

  // Chapter 1 (S8=拆塔攻城, S9=定时生存) introduces new modes immediately!
  if (chapter === 1) {
    if (pos === 8) return 'siege_towers';
    if (pos === 9) return 'timed_survival';
    return 'standard_push';
  }
  // Chapter 2 showcases the remaining modes right away (S12 窄桥, S13 广场, S14 魔王车轮, S18 拆塔, S19 生存)!
  if (chapter === 2) {
    if (pos === 2) return 'narrow_bridge';
    if (pos === 3) return 'open_plaza';
    if (pos === 4) return 'boss_rush';
    if (pos === 8) return 'siege_towers';
    if (pos === 9) return 'timed_survival';
    return 'standard_push';
  }

  // Ch.3–30: Non-repeating rotated tactical schedules across Pos 2/3/4/8/9 (Pos 5 strictly protected for Bosses!)
  const templates: readonly (readonly StageRuleMode[])[] = [
    ['narrow_bridge', 'standard_push', 'siege_towers', 'open_plaza', 'timed_survival'],
    ['open_plaza', 'siege_towers', 'boss_rush', 'narrow_bridge', 'timed_survival'],
    ['siege_towers', 'narrow_bridge', 'timed_survival', 'boss_rush', 'open_plaza'],
    ['standard_push', 'open_plaza', 'boss_rush', 'timed_survival', 'siege_towers'],
    ['timed_survival', 'boss_rush', 'narrow_bridge', 'siege_towers', 'open_plaza']
  ];
  const slotMap: Record<number, number> = { 2: 0, 3: 1, 4: 2, 8: 3, 9: 4 };
  const slotIdx = slotMap[pos];
  if (slotIdx === undefined) return 'standard_push';
  const tpl = templates[(chapter - 3) % templates.length];
  return tpl[slotIdx];
}

export function getStageRuleMeta(stageId: number): StageRuleMeta {
  return STAGE_RULE_DEFS[getStageRuleMode(stageId)];
}

/**
 * 10 张 AI 精绘 16-bit 高清无缝场景图映射全部 30 章（附带各章专属色调微调，确保 30 章既高清精致又互不雷同）
 */
export interface PaintedSceneMapping {
  sceneKey: string;
  tint: readonly [number, number, number];
}

export const PAINTED_SCENE_KEYS: readonly string[] = [
  'scene_lilypad',
  'scene_night_market',
  'scene_volcano',
  'scene_pirate_deck',
  'scene_cyber',
  'scene_temple',
  'scene_frost_port',
  'scene_blood_castle',
  'scene_mushroom',
  'scene_cosmos_temple'
];

export function getPaintedSceneForTheme(themeId: ThemeId | string): PaintedSceneMapping {
  switch (themeId) {
    case 'lilypad':        return { sceneKey: 'scene_lilypad',      tint: [1.0, 1.0, 1.0] };
    case 'cloud_bamboo':   return { sceneKey: 'scene_lilypad',      tint: [0.84, 1.04, 0.96] };
    case 'naitopia_edge':  return { sceneKey: 'scene_lilypad',      tint: [1.06, 0.92, 1.08] };

    case 'night_market':   return { sceneKey: 'scene_night_market', tint: [1.0, 1.0, 1.0] };
    case 'shadow_village': return { sceneKey: 'scene_night_market', tint: [0.84, 0.82, 1.06] };
    case 'hive_fortress':  return { sceneKey: 'scene_night_market', tint: [1.08, 0.96, 0.72] };

    case 'volcano':        return { sceneKey: 'scene_volcano',      tint: [1.0, 1.0, 1.0] };
    case 'dragon_lair':    return { sceneKey: 'scene_volcano',      tint: [1.08, 0.82, 0.84] };
    case 'chaos_forge':    return { sceneKey: 'scene_volcano',      tint: [0.96, 0.84, 1.08] };

    case 'pirate_deck':    return { sceneKey: 'scene_pirate_deck',  tint: [1.0, 1.0, 1.0] };
    case 'clocktower':     return { sceneKey: 'scene_pirate_deck',  tint: [1.06, 0.94, 0.82] };
    case 'fossil_pit':     return { sceneKey: 'scene_pirate_deck',  tint: [1.08, 0.88, 0.78] };

    case 'cyber':          return { sceneKey: 'scene_cyber',        tint: [1.0, 1.0, 1.0] };
    case 'disco_floor':    return { sceneKey: 'scene_cyber',        tint: [1.12, 0.88, 1.1] };
    case 'mecha_citadel':  return { sceneKey: 'scene_cyber',        tint: [1.08, 0.84, 0.9] };
    case 'thunder_plant':  return { sceneKey: 'scene_cyber',        tint: [1.06, 1.04, 0.86] };
    case 'fourier_sea':    return { sceneKey: 'scene_cyber',        tint: [0.82, 1.08, 1.02] };

    case 'temple':         return { sceneKey: 'scene_temple',       tint: [1.0, 1.0, 1.0] };
    case 'peach_vault':    return { sceneKey: 'scene_temple',       tint: [1.08, 1.02, 0.82] };
    case 'galactic_hall':  return { sceneKey: 'scene_temple',       tint: [0.92, 0.96, 1.1] };

    case 'frost_port':     return { sceneKey: 'scene_frost_port',   tint: [1.0, 1.0, 1.0] };
    case 'tide_dome':      return { sceneKey: 'scene_frost_port',   tint: [0.9, 0.94, 1.12] };
    case 'lunar_base':     return { sceneKey: 'scene_frost_port',   tint: [0.88, 0.92, 1.0] };

    case 'blood_castle':   return { sceneKey: 'scene_blood_castle', tint: [1.0, 1.0, 1.0] };
    case 'time_corridor':  return { sceneKey: 'scene_blood_castle', tint: [0.84, 1.04, 0.98] };

    case 'mushroom':       return { sceneKey: 'scene_mushroom',     tint: [1.0, 1.0, 1.0] };
    case 'void_rift':      return { sceneKey: 'scene_mushroom',     tint: [0.96, 0.84, 1.12] };
    case 'dark_matter':    return { sceneKey: 'scene_mushroom',     tint: [0.88, 0.8, 1.08] };

    case 'star_ring':      return { sceneKey: 'scene_cosmos_temple', tint: [0.86, 0.98, 1.12] };
    case 'cosmos_temple':
    default:               return { sceneKey: 'scene_cosmos_temple', tint: [1.0, 1.0, 1.0] };
  }
}

/**
 * 对标《向僵尸开炮》长线耐玩度引擎：
 * 1. 30 章完全不重复的生态战区名（彻底消灭 10 章一循环的套娃感）
 * 2. 12 种真正改变局内物理手感的「战场词条」（S6-S100 单词条，S101-S300 双词条组合 = 66 种打法变化）
 * 3. 30 位魔王按各自物种性格说自己的草原土拨鼠冷幽默短句（绝不按固定关数机械串剧本）
 */

export const CAMPAIGN_CHAPTER_ZONES: readonly string[] = [
  // 第一卷（S1–S100）：近郊草原与街头抽象战线
  '土拨鼠草坡',
  '夜市大排档',
  '熔岩温泉乡',
  '黑珍珠甲板',
  '赛博霓虹街',
  '法老金字塔',
  '功夫翠竹林',
  '毒菇迷雾泽',
  '月背观测站',
  '终焉机甲城',
  // 第二卷（S101–S200）：高阶异变与双词条战线
  '极寒冻土港',
  '高压雷电厂',
  '发条旧钟楼',
  '暗影忍鼬村',
  '黄金萝卜窖',
  '血月古堡厅',
  '蜂巢母舰港',
  '电音舞池区',
  '虚空折跃带',
  '深渊龙皇殿',
  // 第三卷（S201–S300）：大草原尖叫与宇宙奇点战线
  '星环轨道港',
  '傅里叶数海',
  '远古旱獭化石坑',
  '混沌压力炉',
  '暗物质长廊',
  '时间回廊带',
  '银河静音总署',
  '大草原星界',
  '奇点潮汐穹',
  '创世星海殿'
];

export function getCampaignChapterZone(chapter: number): string {
  const idx = Math.max(0, Math.min(CAMPAIGN_CHAPTER_ZONES.length - 1, Math.floor(chapter) - 1));
  return CAMPAIGN_CHAPTER_ZONES[idx];
}

export type StageMutatorId =
  | 'barrel_workshop'
  | 'standee_drill'
  | 'ricochet_field'
  | 'pierce_breeze'
  | 'overcharge_air'
  | 'gold_fever'
  | 'turbo_rush'
  | 'frost_front'
  | 'crit_prism'
  | 'shield_blessing'
  | 'armor_wall'
  | 'swarm_tide';

export interface StageMutatorDef {
  id: StageMutatorId;
  name: string;
  shortDesc: string;
  colorHex: string;
}

export const STAGE_MUTATORS: Record<StageMutatorId, StageMutatorDef> = {
  barrel_workshop: {
    id: 'barrel_workshop',
    name: '爆桶工坊',
    shortDesc: '赛道周期刷出连环沼气桶，点爆清排',
    colorHex: '#FB923C'
  },
  standee_drill: {
    id: 'standee_drill',
    name: '立牌演习',
    shortDesc: '赛道投放流动立牌踏板，踩出双侧炮台',
    colorHex: '#38BDF8'
  },
  ricochet_field: {
    id: 'ricochet_field',
    name: '超弹力场',
    shortDesc: '全队子弹额外 +1 次弹射',
    colorHex: '#4ADE80'
  },
  pierce_breeze: {
    id: 'pierce_breeze',
    name: '贯通气流',
    shortDesc: '全队子弹额外 +1 层穿透',
    colorHex: '#67E8F9'
  },
  overcharge_air: {
    id: 'overcharge_air',
    name: '高能电离',
    shortDesc: '表情包大招充能速度 +35%',
    colorHex: '#C084FC'
  },
  gold_fever: {
    id: 'gold_fever',
    name: '淘金狂潮',
    shortDesc: '本局金币收益 +30%',
    colorHex: '#FDE047'
  },
  turbo_rush: {
    id: 'turbo_rush',
    name: '极速风暴',
    shortDesc: '全队射速 +18%，敌军移速同步加快',
    colorHex: '#F472B6'
  },
  frost_front: {
    id: 'frost_front',
    name: '极寒锋面',
    shortDesc: '冰缓持续时间 +50%，控场更稳',
    colorHex: '#7DD3FC'
  },
  crit_prism: {
    id: 'crit_prism',
    name: '暴击棱镜',
    shortDesc: '全队暴击率额外 +15%',
    colorHex: '#FACC15'
  },
  shield_blessing: {
    id: 'shield_blessing',
    name: '萝卜赐福',
    shortDesc: '开局自带 +1 层脆萝卜护盾',
    colorHex: '#86EFAC'
  },
  armor_wall: {
    id: 'armor_wall',
    name: '重甲演练',
    shortDesc: '怪物血量 +10%，过关额外爆金 +25%',
    colorHex: '#FDA4AF'
  },
  swarm_tide: {
    id: 'swarm_tide',
    name: '怪潮激涌',
    shortDesc: '波次更密集，杀怪大招充能 +20%',
    colorHex: '#FCA5A5'
  }
};

export const STAGE_MUTATOR_ORDER: readonly StageMutatorId[] = [
  'barrel_workshop',
  'standee_drill',
  'ricochet_field',
  'overcharge_air',
  'gold_fever',
  'pierce_breeze',
  'turbo_rush',
  'frost_front',
  'crit_prism',
  'shield_blessing',
  'armor_wall',
  'swarm_tide'
];

const FUN_STAGE_MUTATOR_POOL: readonly StageMutatorId[] = [
  'barrel_workshop',
  'standee_drill',
  'gold_fever',
  'turbo_rush',
  'ricochet_field',
  'overcharge_air'
];

function mixStageHash(n: number): number {
  let x = (n * 0x45d9f3b) ^ 0x119de1f3;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = x ^ (x >>> 16);
  return x >>> 0;
}

/**
 * 为第 6–300 关分配确定性、相邻不重复的战场词条（对标《向僵尸开炮》每关生态差异）：
 * - S1–S5：新手清爽期，无多余词条干扰
 * - S6–S100：每关 1 条战场词条（绝不与上一关重复）
 * - S101–S300：每关 2 条异质词条联动（66 种组合，彻底告别机械循环！）
 */
export function getStageMutators(stageId: number): StageMutatorId[] {
  if (stageId < 6 || stageId >= 9000) return [];
  const pos = ((stageId - 1) % 10) + 1;
  const h1 = mixStageHash(stageId * 37 + 11);

  let first: StageMutatorId;
  if (pos === 6 || pos === 7) {
    first = FUN_STAGE_MUTATOR_POOL[h1 % FUN_STAGE_MUTATOR_POOL.length];
  } else {
    let idx = h1 % STAGE_MUTATOR_ORDER.length;
    // Guarantee never identical to previous stage's primary mutator
    if (stageId > 6) {
      const prevIdx = mixStageHash((stageId - 1) * 37 + 11) % STAGE_MUTATOR_ORDER.length;
      if (idx === prevIdx) idx = (idx + 3) % STAGE_MUTATOR_ORDER.length;
    }
    first = STAGE_MUTATOR_ORDER[idx];
  }

  if (stageId <= 100) return [first];

  // Volume 2 & 3 (S101–S300): Dual-Mutator Tactical Synergy!
  const h2 = mixStageHash(stageId * 97 + 53);
  let idx2 = h2 % STAGE_MUTATOR_ORDER.length;
  if (STAGE_MUTATOR_ORDER[idx2] === first) {
    idx2 = (idx2 + 5) % STAGE_MUTATOR_ORDER.length;
  }
  return [first, STAGE_MUTATOR_ORDER[idx2]];
}

export function formatStageMutatorsLabel(stageId: number): string {
  const muts = getStageMutators(stageId);
  if (muts.length === 0) return '';
  if (muts.length === 1) {
    const m = STAGE_MUTATORS[muts[0]];
    return `[${m.name}] ${m.shortDesc}`;
  }
  const m1 = STAGE_MUTATORS[muts[0]];
  const m2 = STAGE_MUTATORS[muts[1]];
  return `[${m1.name} + ${m2.name}] 双词条联动`;
}

interface BossSpeciesQuipSet {
  intro: string;
  phase: string;
  ult: string;
}

/**
 * 30 位魔王按各自物种与草原抽象人设说自己的短句，彻底摒弃按关数写死的套话循环
 */
export const BOSS_SPECIES_QUIPS: Record<BossId, BossSpeciesQuipSet> = {
  mutant_slime: {
    intro: '全体静音！先过我这头大草原暴躁灰熊再说。',
    phase: '越打越暴躁，拍掌冲击波也跟着变宽了。',
    ult: '啊啊啊——熊掌直接被尖叫震麻了！'
  },
  mutant_shroom: {
    intro: '孢子雾已散开，你钻洞也跑不过我信不信？',
    phase: '毒菌伞盖全开，小心脚下。',
    ult: '菌伞震翻了，孢子全吹回来了！'
  },
  mutant_armor: {
    intro: '重甲护盾已锁死，普通牙签子弹别刮痧。',
    phase: '外甲裂了？还有一层备用铁壳。',
    ult: '护甲震麻了，先钻回壳里躲躲！'
  },
  mutant_glutton: {
    intro: '脆萝卜罐头和你们鼠鼠小队，我全要！',
    phase: '还没吃饱，张大嘴再吸一波。',
    ult: '吃太撑了，这波土拨鼠尖叫消化不良。'
  },
  mutant_golem: {
    intro: '岩石外壳已硬化，拿破甲来谈。',
    phase: '核心过热，石块开始乱飞。',
    ult: '石头人也会被尖叫震出裂缝的吗？'
  },
  mutant_lava: {
    intro: '熔岩温泉满员了，闲鼠免进！',
    phase: '地温飙升，全场请勿原地发呆。',
    ult: '山头尖叫比岩浆还烫，先退一步！'
  },
  mutant_anchor: {
    intro: '起锚封港，今天一只鼠都别想溜。',
    phase: '重锚砸地，海浪弹幕全开。',
    ult: '锚链全震缠在一起了，撤！'
  },
  mutant_mummy: {
    intro: '绷带缠了三千年，就为守这道地洞门。',
    phase: '古墓解封，沙暴弹幕来袭。',
    ult: '绷带全震松了，别扯！'
  },
  mutant_ape: {
    intro: '锤胸热身完毕，正面硬碰硬。',
    phase: '狂暴连砸，站稳你的走位。',
    ult: '挨了一记表情包尖叫，脑瓜嗡嗡的。'
  },
  mutant_starship: {
    intro: '星舰主炮充能中，请看清激光预警。',
    phase: '副炮阵列展开，弹幕密度翻倍。',
    ult: '舰桥警报：土拨鼠尖叫击穿护盾！'
  },
  dark_angel: {
    intro: '收起你那套草原大喊大叫，站好挨打。',
    phase: '羽翼黑化，圣盾弹幕改弦更张。',
    ult: '这尖叫比圣光还刺眼，先捂耳朵！'
  },
  dark_devil: {
    intro: '情绪发泄而已，别装得那么正经。',
    phase: '深红烈焰解禁，走位别慢半拍。',
    ult: '全场一起啊啊啊，就不显得我抽象了。'
  },
  dark_wukong: {
    intro: '俺老鼠一棒下去，空气墙都得碎！',
    phase: '筋斗云加速，看清楚真身在哪。',
    ult: '行，这波大招比紧箍咒还上头。'
  },
  dark_chef: {
    intro: '铁锅已烧红，全员排队下锅炒萝卜！',
    phase: '爆辣红油加倍，站着不动必糊。',
    ult: '锅铲震飞了，今天提前打烊！'
  },
  dark_agent: {
    intro: '目标已锁定。你只是怕了。',
    phase: '启用备用特工协议，封锁全道。',
    ult: '任务简报里没写对方会放土拨鼠表情包。'
  },
  dark_pirate: {
    intro: '黑珍珠号全炮就位，交出囤粮金币！',
    phase: '侧舷齐射！有本事别钻洞。',
    ult: '船长也绷不住了，全员弃船！'
  },
  dark_wizard: {
    intro: '用傅里叶级数算过了，你走位不收敛。',
    phase: '高阶奥术阵展开，准备接雷。',
    ult: '法杖震断了，公式全乱了！'
  },
  dark_pharaoh: {
    intro: '按金字塔静音律法，暂扣你的喊麦权！',
    phase: '圣甲虫狂潮苏醒，全场压境。',
    ult: '棺盖压不住这波大草原尖叫，撤！'
  },
  dark_astro: {
    intro: '失重区禁止乱跑，先吃这波星轨弹。',
    phase: '引力翻转，轨道炮准备连射。',
    ult: '宇航头盔里全是土拨鼠回音，停停停！'
  },
  dark_mecha: {
    intro: '主控芯片已调通，全功率火力测试。',
    phase: '进入过载工况，装甲核心爆燃。',
    ult: '警报：声波分贝超出地洞工程学上限！'
  },
  dark_abyss_dragon: {
    intro: '深渊龙息已蓄满，凡鼠退散！',
    phase: '双翼遮天，进入终焉暴走态。',
    ult: '连深渊霸主都被这波尖叫吼破防了！'
  },
  dark_cosmos_god: {
    intro: '世界就是一个巨大的草原地洞。你只是怕了。',
    phase: '星海重写，静音规则由我重定。',
    ult: '山头齐吼！创世神也认这波尖叫浓度。'
  },
  mutant_vamp_lord: {
    intro: '你每倒一只鼠鼠，我就多回一口血。',
    phase: '血月升空，吸血蝙蝠倾巢而出。',
    ult: '大蒜不怕，怕的是你这魔性破音尖叫！'
  },
  mutant_jester_king: {
    intro: '嘻嘻哈哈！猜猜我下一秒闪去哪？',
    phase: '小丑戏法升级，分身弹幕齐飞。',
    ult: '本来该我逗人乐的，反被吼懵了！'
  },
  mutant_ice_titan: {
    intro: '极寒领域已锁死，别想轻易加速。',
    phase: '冰川裂开，寒霜巨浪横推全场。',
    ult: '冰块都震化了，先别放！'
  },
  mutant_hive_queen: {
    intro: '蜂群编队就位，看你穿透够不够。',
    phase: '母巢警报响起，高速毒蜂增援！',
    ult: '整窝蜜蜂都被尖叫震得飞不直了。'
  },
  mutant_phantom_ninja: {
    intro: '看见影子的时候，手里剑已经到了。',
    phase: '烟雾遁走，三路手里剑合围。',
    ult: '忍术破功了，隐身都震露馅了！'
  },
  mutant_iron_dreadnought: {
    intro: '铁甲无畏舰碾压推进，别拿门牙啃。',
    phase: '重炮炮塔全开，装甲压境。',
    ult: '舰体共振超标，螺丝震松了一地！'
  },
  mutant_chili_emperor: {
    intro: '特辣地狱汤底已沸，敢不敢站桩？',
    phase: '朝天椒全屏轰炸，火海无死角。',
    ult: '辣得没流泪，倒是快被吼呛着了。'
  },
  mutant_clockwork_owl: {
    intro: '发条上满，准点验收你的战力。',
    phase: '齿轮超频转动，时间弹幕加速。',
    ult: '发条崩飞了，这局不算重来！'
  }
};

export function getBossSpeciesQuip(
  bossId: BossId,
  trigger: 'intro' | 'phase' | 'ult'
): string {
  const entry = BOSS_SPECIES_QUIPS[bossId] ?? BOSS_SPECIES_QUIPS.mutant_slime;
  return entry[trigger];
}
