export type RogueSkillId =
  | 'multishot_fan'
  | 'ricochet_plus'
  | 'frost_nova'
  | 'hyper_gatling'
  | 'giant_pierce'
  | 'chain_thunder'
  | 'emergency_squad'
  | 'ult_overcharge'
  | 'laugh_virus'
  | 'tape_seal'
  | 'orbit_blades'
  | 'vamp_shield';

export type RogueSkillBucket = 'offense' | 'control' | 'tactical';

export interface RogueSkillDef {
  id: RogueSkillId;
  title: string;
  tag: string;
  bucket: RogueSkillBucket;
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
  'ult_overcharge',
  'laugh_virus',
  'tape_seal',
  'orbit_blades',
  'vamp_shield'
];

export const ROGUE_SKILL_DEFS: Record<RogueSkillId, RogueSkillDef> = {
  multishot_fan: {
    id: 'multishot_fan',
    title: '全军齐射·改',
    tag: '弹幕流',
    bucket: 'offense',
    desc: '基础鼠鼠散射+2道，土拨鼠全军齐射伤害 +22%',
    spriteKey: 'rogue_fan',
    accentHex: '#FACC15'
  },
  ricochet_plus: {
    id: 'ricochet_plus',
    title: '折跃弹射·改',
    tag: '弹射流',
    bucket: 'offense',
    desc: '子弹折跃弹射 +2 次，全军基础火力 +20%',
    spriteKey: 'rogue_bounce',
    accentHex: '#38BDF8'
  },
  frost_nova: {
    id: 'frost_nova',
    title: '极寒冰霜·改',
    tag: '冰控流',
    bucket: 'control',
    desc: '全军附带 42% 强力减速，对冻伤目标增伤 +30%',
    spriteKey: 'rogue_frost',
    accentHex: '#67E8F9'
  },
  hyper_gatling: {
    id: 'hyper_gatling',
    title: '狂暴机枪·改',
    tag: '攻速流',
    bucket: 'offense',
    desc: '全军射击攻速 +42%，冲红门与压制 Boss 效率暴涨',
    spriteKey: 'rogue_gatling',
    accentHex: '#4ADE80'
  },
  giant_pierce: {
    id: 'giant_pierce',
    title: '贯通重弹·改',
    tag: '穿透流',
    bucket: 'offense',
    desc: '全军子弹穿透 +2，全军基础伤害 +35%',
    spriteKey: 'rogue_pierce',
    accentHex: '#FB7185'
  },
  chain_thunder: {
    id: 'chain_thunder',
    title: '雷霆感电·改',
    tag: '闪电链',
    bucket: 'control',
    desc: '命中 60% 概率劈出高压连锁闪电清扫周围敌人',
    spriteKey: 'rogue_thunder',
    accentHex: '#C084FC'
  },
  emergency_squad: {
    id: 'emergency_squad',
    title: '草原地洞摇人',
    tag: '摇人流',
    bucket: 'tactical',
    desc: '地洞空降 +4 鼠(满编直接晋升/升星) + 立即补 +2 圣盾',
    spriteKey: 'rogue_squad',
    accentHex: '#FDE047'
  },
  ult_overcharge: {
    id: 'ult_overcharge',
    title: '尖叫超频核',
    tag: '超频流',
    bucket: 'tactical',
    desc: '立即充能 +85% 大招能量，且主动大招威力 +55%',
    spriteKey: 'rogue_ult',
    accentHex: '#FB923C'
  },
  laugh_virus: {
    id: 'laugh_virus',
    title: '尖叫传染源',
    tag: '尖叫流',
    bucket: 'control',
    desc: '普攻 22% 概率让怪原地尖叫破防 2.2s 并传染周边',
    spriteKey: 'ult_laugh_0',
    accentHex: '#FDE047'
  },
  tape_seal: {
    id: 'tape_seal',
    title: '物理银胶带',
    tag: '闭嘴流',
    bucket: 'control',
    desc: '每 9 秒自动给 Boss 贴银胶带沉默 2.4s 打断弹幕',
    spriteKey: 'vfx_duct_tape',
    accentHex: '#CBD5E1'
  },
  orbit_blades: {
    id: 'orbit_blades',
    title: '护体金萝卜阵',
    tag: '萝卜流',
    bucket: 'tactical',
    desc: '召唤 3 根发光金萝卜环绕小队高速旋转绞杀贴脸怪',
    spriteKey: 'ult_rare_beam_0',
    accentHex: '#F472B6'
  },
  vamp_shield: {
    id: 'vamp_shield',
    title: '脆萝卜回血盾',
    tag: '罐头流',
    bucket: 'tactical',
    desc: '每杀 16 怪自动回 +1 圣盾，持盾时全军伤害 +22%',
    spriteKey: 'ui_shield',
    accentHex: '#34D399'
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
    ult_overcharge: 0,
    laugh_virus: 0,
    tape_seal: 0,
    orbit_blades: 0,
    vamp_shield: 0
  };
}

export function resetPickedSkills(target: Record<RogueSkillId, number>): void {
  for (let i = 0; i < ROGUE_SKILL_ORDER.length; i++) {
    target[ROGUE_SKILL_ORDER[i]] = 0;
  }
}

export type ComboEvoId =
  | 'blizzard'
  | 'thunder_lance'
  | 'bullet_storm'
  | 'egg_cyclone'
  | 'tape_silence'
  | 'immortal_legion'
  | 'balloon_chariot'
  | 'lunar_tide';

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
    desc: '冻伤目标额外 +25% 易伤，齐射附带暴雪穿透 +2',
    accentHex: '#67E8F9'
  },
  {
    id: 'thunder_lance',
    name: '天雷贯通枪',
    pair: ['chain_thunder', 'giant_pierce'],
    desc: '穿透重弹每次贯穿必劈高压连锁天雷',
    accentHex: '#C084FC'
  },
  {
    id: 'bullet_storm',
    name: '无限弹雨风暴',
    pair: ['hyper_gatling', 'ricochet_plus'],
    desc: '全军攻速再 +20%，弹射伤害不再衰减',
    accentHex: '#4ADE80'
  },
  {
    id: 'egg_cyclone',
    name: '五萝卜魔性旋风',
    pair: ['laugh_virus', 'orbit_blades'],
    desc: '护体金萝卜扩至 5 根且撞击必触发尖叫破防传染',
    accentHex: '#F472B6'
  },
  {
    id: 'tape_silence',
    name: '全屏物理禁言',
    pair: ['tape_seal', 'ult_overcharge'],
    desc: '魔王闭嘴延至 3.4s，大招充能速度大幅超频',
    accentHex: '#CBD5E1'
  },
  {
    id: 'immortal_legion',
    name: '脆萝卜不死军团',
    pair: ['vamp_shield', 'emergency_squad'],
    desc: '每杀 10 怪自动续盾，持盾全军增伤升至 +35%',
    accentHex: '#FDE047'
  },
  {
    id: 'balloon_chariot',
    name: '气球车冲锋阵',
    pair: ['hyper_gatling', 'emergency_squad'],
    desc: '召唤流动气球车纵列冲锋，碾飞怪群并清空沿途敌弹',
    accentHex: '#FB923C'
  },
  {
    id: 'lunar_tide',
    name: '地洞星环引力井',
    pair: ['frost_nova', 'ult_overcharge'],
    desc: '展开草原引力黑洞吸拢全屏怪，塌缩爆破一炮全清',
    accentHex: '#A78BFA'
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
  let fallback: ComboEvoDef | null = null;
  for (const c of COMBO_EVO_DEFS) {
    const matches =
      (c.pair[0] === skillId && (picked[c.pair[1]] ?? 0) > 0) ||
      (c.pair[1] === skillId && (picked[c.pair[0]] ?? 0) > 0);
    if (!matches) continue;
    if (!hasComboEvo(picked, c.id)) return c;
    if (!fallback) fallback = c;
  }
  return fallback;
}

export function getComboPartnerSkillId(skillId: RogueSkillId): RogueSkillId | null {
  for (const c of COMBO_EVO_DEFS) {
    if (c.pair[0] === skillId) return c.pair[1];
    if (c.pair[1] === skillId) return c.pair[0];
  }
  return null;
}

export function getAllComboPartnerSkillIds(skillId: RogueSkillId): RogueSkillId[] {
  const out: RogueSkillId[] = [];
  for (const c of COMBO_EVO_DEFS) {
    if (c.pair[0] === skillId && !out.includes(c.pair[1])) out.push(c.pair[1]);
    else if (c.pair[1] === skillId && !out.includes(c.pair[0])) out.push(c.pair[0]);
  }
  return out;
}
