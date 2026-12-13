import { UpgradeConfig, UpgradeId } from '../types';

/**
 * 策划配表 2：局外三条养成线（边际性价比 ROI 对齐模型）
 *
 * 修正原版痛点：
 * 1. 基础攻击力改用「复利 1.13^n + 线性保底」混合曲线，保证后期花几百金币依然有显著体感提升；
 * 2. 开局编队（初始蛙蛙数）首级定价调至 150 金币、成长率 1.85，与「开局多带1只已解锁百变英雄」的高收益匹配；
 * 3. 射击攻速稳定每级 +9%，与攻击力乘算放大总秒伤（DPS = 单发伤害 × 攻速倍率 × 队伍规模）。
 */
export const UPGRADE_CONFIGS: UpgradeConfig[] = [
  {
    id: 'atk',
    name: '基础火力',
    icon: '💥',
    baseCost: 55,
    costGrowth: 1.32,
    maxLv: 30,
    calcValue: (lv: number) => Math.round(10 * Math.pow(1.13, lv - 1) + (lv - 1) * 1.6),
    formatValue: (lv: number) => `单发 ${Math.round(10 * Math.pow(1.13, lv - 1) + (lv - 1) * 1.6)}`
  },
  {
    id: 'squad',
    name: '开局编队',
    icon: '🐸',
    baseCost: 150,
    costGrowth: 1.85,
    maxLv: 8,
    calcValue: (lv: number) => lv,
    formatValue: (lv: number) => `开局 ${lv} 只`
  },
  {
    id: 'rate',
    name: '射击攻速',
    icon: '⚡',
    baseCost: 70,
    costGrowth: 1.35,
    maxLv: 25,
    calcValue: (lv: number) => Number((1 + (lv - 1) * 0.09).toFixed(2)),
    formatValue: (lv: number) => `攻速 +${(lv - 1) * 9}%`
  }
];

export const UPGRADE_MAP: Record<UpgradeId, UpgradeConfig> = {
  atk: UPGRADE_CONFIGS[0],
  squad: UPGRADE_CONFIGS[1],
  rate: UPGRADE_CONFIGS[2]
};
