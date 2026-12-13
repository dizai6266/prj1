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
    title: '扇形齐射',
    tag: '弹幕流',
    desc: '主武器散射弹道 +1，满屏弹雨压制怪潮',
    spriteKey: 'rogue_fan',
    accentHex: '#FACC15'
  },
  ricochet_plus: {
    id: 'ricochet_plus',
    title: '折跃弹射',
    tag: '弹射流',
    desc: '子弹命中后自动向附近怪物折跃弹射 +1 次',
    spriteKey: 'rogue_bounce',
    accentHex: '#38BDF8'
  },
  frost_nova: {
    id: 'frost_nova',
    title: '极寒冰霜弹',
    tag: '控制流',
    desc: '子弹附带 38% 冰缓减速，对冰冻敌人伤害 +25%',
    spriteKey: 'rogue_frost',
    accentHex: '#67E8F9'
  },
  hyper_gatling: {
    id: 'hyper_gatling',
    title: '狂暴机枪',
    tag: '攻速流',
    desc: '全军射击攻速 +28%，充能红门效率暴涨',
    spriteKey: 'rogue_gatling',
    accentHex: '#4ADE80'
  },
  giant_pierce: {
    id: 'giant_pierce',
    title: '贯通重弹',
    tag: '穿透流',
    desc: '全军子弹穿透 +1，且基础伤害 +22%',
    spriteKey: 'rogue_pierce',
    accentHex: '#FB7185'
  },
  chain_thunder: {
    id: 'chain_thunder',
    title: '雷霆感电',
    tag: '闪电链',
    desc: '命中 32% 概率劈出连锁闪电电击周围 2 名敌人',
    spriteKey: 'rogue_thunder',
    accentHex: '#C084FC'
  },
  emergency_squad: {
    id: 'emergency_squad',
    title: '百变蛙空降',
    tag: '召唤流',
    desc: '立即空降 +3 只奶蛙助战，并额外补充 +1 层圣盾',
    spriteKey: 'rogue_squad',
    accentHex: '#FDE047'
  },
  ult_overcharge: {
    id: 'ult_overcharge',
    title: '榴莲超武核心',
    tag: '大招流',
    desc: '立即恢复 65% 大招能量，且主动大招威力 +40%',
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
