import { MonsterId, MonsterSpec } from '../types';

/**
 * 策划配表 3：标准怪物兵种原型表
 *
 * 屏幕纵向通行时间计算（设逻辑高 ~800，出生 y=-35，蛙阵 y=670，通行距离 ≈ 705px）：
 * - slime  (84 px/s) : 约 8.4s 到底，低血量送钱杂兵
 * - shroom (76 px/s) : 约 9.2s 到底，中血量阵地步兵
 * - crab   (66 px/s) : 约 10.6s 到底，高血量护卫重甲（常用来挡在奖励木桶或高倍门前做DPS检定！）
 * - beetle (122 px/s): 约 5.7s 到底，高速突袭虫（考验玩家走位或范围清场能力）
 */
export const MONSTER_SPECS: Record<MonsterId, MonsterSpec> = {
  slime: {
    id: 'slime',
    name: '果冻史莱姆',
    baseHp: 26,
    speed: 84,
    radius: 15,
    coins: 2
  },
  shroom: {
    id: 'shroom',
    name: '毒伞蘑菇怪',
    baseHp: 46,
    speed: 76,
    radius: 16,
    coins: 3
  },
  crab: {
    id: 'crab',
    name: '重甲铁钳蟹',
    baseHp: 88,
    speed: 66,
    radius: 19,
    coins: 5
  },
  beetle: {
    id: 'beetle',
    name: '闪电冲锋虫',
    baseHp: 32,
    speed: 122,
    radius: 14,
    coins: 3
  }
};
