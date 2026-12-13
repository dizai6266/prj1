export type RogueSkillId =
  | 'multishot_fan'
  | 'ricochet_plus'
  | 'frost_nova'
  | 'hyper_gatling'
  | 'giant_pierce'
  | 'chain_thunder'
  | 'emergency_squad'
  | 'ult_overcharge';

export interface RogueSkillDef {
  id: RogueSkillId;
  title: string;
  tag: string;
  desc: string;
  spriteKey: string;
  accentHex: string;
}

export const ROGUE_SKILL_ORDER: readonly RogueSkillId[] = [
  'multishot_fan',
  'ricochet_plus',
  'frost_nova',
  'hyper_gatling',
  'giant_pierce',
  'chain_thunder',
  'emergency_squad',
  'ult_overcharge'
];

export const ROGUE_SKILL_DEFS: Record<RogueSkillId, RogueSkillDef> = {
  multishot_fan: {
    id: 'multishot_fan',
    title: '扇形齐射·改',
    tag: '弹幕流',
    desc: '主武器散射弹道 +2，全屏弹雨暴力清场',
    spriteKey: 'rogue_fan',
    accentHex: '#FACC15'
  },
  ricochet_plus: {
    id: 'ricochet_plus',
    title: '折跃弹射·改',
    tag: '弹射流',
    desc: '子弹折跃弹射 +2 次，且全军火力 +18%',
    spriteKey: 'rogue_bounce',
    accentHex: '#38BDF8'
  },
  frost_nova: {
    id: 'frost_nova',
    title: '极寒冰霜·改',
    tag: '控制流',
    desc: '全军附带强力冰缓减速，对冰冻敌人增伤 +42%',
    spriteKey: 'rogue_frost',
    accentHex: '#67E8F9'
  },
  hyper_gatling: {
    id: 'hyper_gatling',
    title: '狂暴机枪·改',
    tag: '攻速流',
    desc: '全军射击攻速 +42%，冲红门与打 Boss 效率翻倍',
    spriteKey: 'rogue_gatling',
    accentHex: '#4ADE80'
  },
  giant_pierce: {
    id: 'giant_pierce',
    title: '贯通重弹·改',
    tag: '穿透流',
    desc: '全军子弹穿透 +2，且全军基础伤害 +35%',
    spriteKey: 'rogue_pierce',
    accentHex: '#FB7185'
  },
  chain_thunder: {
    id: 'chain_thunder',
    title: '雷霆感电·改',
    tag: '闪电链',
    desc: '命中 60% 概率劈出高压连锁闪电清扫周围敌人',
    spriteKey: 'rogue_thunder',
    accentHex: '#C084FC'
  },
  emergency_squad: {
    id: 'emergency_squad',
    title: '王牌蛙空降',
    tag: '召唤流',
    desc: '空降 +3 奶蛙 + 1 天使蛙，立即补满 +2 层圣盾',
    spriteKey: 'rogue_squad',
    accentHex: '#FDE047'
  },
  ult_overcharge: {
    id: 'ult_overcharge',
    title: '超能大招核心',
    tag: '大招流',
    desc: '立即充能 +85% 大招能量，且主动大招威力 +55%',
    spriteKey: 'rogue_ult',
    accentHex: '#FB923C'
  }
};

export function createEmptyPickedSkills(): Record<RogueSkillId, number> {
  return {
    multishot_fan: 0,
    ricochet_plus: 0,
    frost_nova: 0,
    hyper_gatling: 0,
    giant_pierce: 0,
    chain_thunder: 0,
    emergency_squad: 0,
    ult_overcharge: 0
  };
}

export function resetPickedSkills(target: Record<RogueSkillId, number>): void {
  for (let i = 0; i < ROGUE_SKILL_ORDER.length; i++) {
    target[ROGUE_SKILL_ORDER[i]] = 0;
  }
}

export type ComboEvoId = 'blizzard' | 'thunder_lance' | 'laugh_plague' | 'tape_silence';

export interface ComboEvoDef {
  id: ComboEvoId;
  name: string;
  pair: readonly [RogueSkillId, RogueSkillId];
  desc: string;
  accentHex: string;
}

export const COMBO_EVO_DEFS: readonly ComboEvoDef[] = [
  {
    id: 'blizzard',
    name: '极寒暴风雪',
    pair: ['frost_nova', 'multishot_fan'],
    desc: '冰霜扇形弹幕翻倍 + 冻伤增伤额外 +25%',
    accentHex: '#67E8F9'
  },
  {
    id: 'thunder_lance',
    name: '天雷贯通枪',
    pair: ['chain_thunder', 'giant_pierce'],
    desc: '穿透弹每次贯穿必劈连锁天雷',
    accentHex: '#C084FC'
  },
  {
    id: 'laugh_plague',
    name: '大笑传染源',
    pair: ['hyper_gatling', 'ricochet_plus'],
    desc: '命中感染怪物原地捧腹狂笑2.2秒并连锁传染',
    accentHex: '#FACC15'
  },
  {
    id: 'tape_silence',
    name: '银胶带沉默',
    pair: ['emergency_squad', 'ult_overcharge'],
    desc: '每8.5秒给Boss嘴贴银胶带沉默2.6秒打断弹幕',
    accentHex: '#CBD5E1'
  }
];

export function hasComboEvo(picked: Readonly<Record<RogueSkillId, number>>, id: ComboEvoId): boolean {
  const def = COMBO_EVO_DEFS.find((c) => c.id === id);
  if (!def) return false;
  return (picked[def.pair[0]] ?? 0) > 0 && (picked[def.pair[1]] ?? 0) > 0;
}

export function getComboPartnerHint(
  skillId: RogueSkillId,
  picked: Readonly<Record<RogueSkillId, number>>
): ComboEvoDef | null {
  for (const c of COMBO_EVO_DEFS) {
    if (c.pair[0] === skillId && (picked[c.pair[1]] ?? 0) > 0) return c;
    if (c.pair[1] === skillId && (picked[c.pair[0]] ?? 0) > 0) return c;
  }
  return null;
}
