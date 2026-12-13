import { HeroConfig, HeroId } from '../types';

/**
 * 策划配表 1：百变奶蛙职业表（DPS 职能三角模型）
 *
 * 数值锚点（设当前局外基础单发伤害为 B）：
 * - 呆萌奶蛙 (basic) : 1.00B / 0.32s = 3.12 B/s（数量底座，吃散射加成最高）
 * - 天使奶蛙 (angel) : 3羽 × 0.62B / 0.48s = 贴脸满中 3.87 B/s，远距单目标 1.29~2.58 B/s + 7s 周期圣盾（容错副C）
 * - 恶魔奶蛙 (devil) : 1.48B / 0.50s = 单体 2.96 B/s + 0.55 B/s 灼烧 = 3.51 B/s；3穿透+爆燃对群 11.2+ B/s（清群怪T0）
 * - 西装特工 (agent) : 2.35B × (1 + 0.48×1.1) / 0.54s = 单体期望 6.65 B/s（破高血木桶 & 斩杀Boss核心主C）
 * - 大法师蛙 (wizard): 1.38B / 0.48s = 主目标 2.87 B/s + 3次跨道闪电链(×0.68) = 跨道清场 8.73 B/s（双线控场王）
 */
export const HERO_ORDER: HeroId[] = ['basic', 'angel', 'devil', 'agent', 'wizard'];

export const HERO_CONFIGS: Record<HeroId, HeroConfig> = {
  basic: {
    id: 'basic',
    name: '呆萌奶蛙',
    roleTag: '均衡底座',
    badge: '🌱 军团主力',
    emoji: '🐸',
    color: '#74c63b',
    accent: '#d8f5a2',
    unlockedByDefault: true,
    unlockCost: 0,
    baseUpgradeCost: 70,
    upgradeCostGrowth: 1.38,
    levelDmgGrowth: 0.18,
    fireInterval: 0.32,
    dmgMult: 1.0,
    pierce: 1,
    skillDesc: '高速连射翠绿豌豆弹，完美继承散射与暴击增益，人多力量大！'
  },
  angel: {
    id: 'angel',
    name: '天使奶蛙',
    roleTag: '护盾辅助',
    badge: '✨ 散射+圣盾',
    emoji: '✨',
    color: '#ffd43b',
    accent: '#fff9db',
    unlockedByDefault: true,
    unlockCost: 0,
    baseUpgradeCost: 120,
    upgradeCostGrowth: 1.42,
    levelDmgGrowth: 0.18,
    fireInterval: 0.48,
    dmgMult: 0.62,
    pierce: 1,
    shieldCooldown: 7.0,
    skillDesc: '3向黄金圣羽扇形覆盖，每7秒生成【圣光护盾】免除碰撞减员！'
  },
  devil: {
    id: 'devil',
    name: '恶魔奶蛙',
    roleTag: '群伤清场',
    badge: '😈 穿透+爆燃',
    emoji: '😈',
    color: '#ff4d4f',
    accent: '#ffc9c9',
    unlockedByDefault: false,
    unlockCost: 240,
    baseUpgradeCost: 160,
    upgradeCostGrowth: 1.44,
    levelDmgGrowth: 0.20,
    fireInterval: 0.50,
    dmgMult: 1.48,
    pierce: 3,
    aoeRadius: 58,
    aoeMult: 0.45,
    burnDpsMult: 0.55,
    skillDesc: '解锁后加入召唤池！烈焰三叉戟穿透3敌，每次命中炸开火环并持续灼烧！'
  },
  agent: {
    id: 'agent',
    name: '西装特工蛙',
    roleTag: '单体狙神',
    badge: '🕶️ 破桶杀王',
    emoji: '🕶️',
    color: '#22b8cf',
    accent: '#99e9f2',
    unlockedByDefault: false,
    unlockCost: 420,
    baseUpgradeCost: 210,
    upgradeCostGrowth: 1.45,
    levelDmgGrowth: 0.22,
    fireInterval: 0.54,
    dmgMult: 2.35,
    pierce: 3,
    critChance: 0.48,
    critMult: 2.1,
    skillDesc: '解锁后加入召唤池！高能青色狙击激光，自带48%暴击率，专克厚血木桶与大魔王！'
  },
  wizard: {
    id: 'wizard',
    name: '奇葩大法师蛙',
    roleTag: '跨道雷链',
    badge: '🔮 全屏弹射',
    emoji: '🔮',
    color: '#ae3ec9',
    accent: '#eebefa',
    unlockedByDefault: false,
    unlockCost: 660,
    baseUpgradeCost: 250,
    upgradeCostGrowth: 1.46,
    levelDmgGrowth: 0.22,
    fireInterval: 0.48,
    dmgMult: 1.38,
    pierce: 1,
    chainTargets: 3,
    chainMult: 0.68,
    skillDesc: '解锁后加入召唤池！奥术法球命中触发3连跳紫电链，隔着车道也能电翻全场！'
  }
};
