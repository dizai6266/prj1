import { StageConfig, TimelineEvent } from '../types';

/**
 * 策划配表 4：剧本式算术抉择关卡表（Stages 1~5 手工编排 + Stage 6+ 公式扩展）
 *
 * 关卡难度曲线设计目标：
 * - 第 1 关（爽局必过）  ：Lv1 零养成玩家只要正常移动即可轻松滚起雪球，Boss 战持续约 6~8 秒爽快斩杀；首通后攒够 ~320 金币可解锁【恶魔奶蛙】或连升基础属性。
 * - 第 2 关（路线博弈）  ：加入负门逆转、护卫怪堵门与【试用特工蛙木桶】；懂算术选对路线可险胜，瞎撞红门/漏桶则会因 DPS 不足被 Boss 压死。
 * - 第 3 关（战力卡点墙）：Lv1 裸装硬闯会因前期破不开重甲护卫和负门门槛导致滚不起雪球，必须回【军团养成/百变衣橱】升级或使用【📺开局广告空投】破局。
 * - 第 4~5 关（中后期深度）：检验西装特工蛙单体破桶杀王与大法师蛙跨道雷链的职业搭配。
 */
export const STAGE_CONFIGS: StageConfig[] = [
  {
    id: 1,
    name: '第 1 关 · 翡翠荷叶道',
    designGoal: '新手爽局 · 负门打正与护卫夺宝教学',
    recPower: 100,
    clearBonus: 80,
    firstBonus: 160,
    duration: 36,
    hpScale: 1.0,
    roadTheme: { grass: '#2b8a3e', water: '#1c7ed6', road: '#495057', laneAlt: '#535b63' },
    timeline: [
      {
        time: 1.0,
        type: 'gate_pair',
        note: '第一题：对着左门开枪可把 -1 一路打成 +3，比右门固定 +1 多赚2只蛙',
        left: { kind: 'add_frog', value: -1, shootable: true, shotsPerStep: 3, stepValue: 1, maxValue: 3 },
        right: { kind: 'add_frog', value: 1 }
      },
      {
        time: 5.4,
        type: 'monsters',
        groups: [
          { lane: 0, type: 'slime', count: 3, exactHpEach: 22, spacingY: 28 },
          { lane: 1, type: 'slime', count: 2, exactHpEach: 26, spacingY: 32 }
        ]
      },
      {
        time: 9.6,
        type: 'barrel',
        note: '第二题：左道铁钳蟹护卫【试用恶魔蛙木桶】，集火约1.8秒可破桶尝鲜恶魔三叉戟',
        barrel: {
          lane: 0,
          hp: 120,
          isTrial: true,
          reward: { type: 'trial_hero', heroId: 'devil', label: '🎁试用:恶魔蛙' }
        },
        guards: [{ lane: 0, type: 'crab', count: 1, exactHpEach: 68 }]
      },
      {
        time: 14.5,
        type: 'gate_pair',
        left: { kind: 'hero_unlocked', value: 1, preferredHero: 'angel' },
        right: { kind: 'atk', value: 5, shootable: true, shotsPerStep: 4, stepValue: 10, maxValue: 45 }
      },
      {
        time: 18.8,
        type: 'monsters',
        note: '密集小怪潮：检验恶魔蛙穿透爆燃与天使蛙扇形圣羽的割草爽感',
        groups: [
          { lane: 0, type: 'slime', count: 4, exactHpEach: 26, spacingY: 24 },
          { lane: 1, type: 'shroom', count: 3, exactHpEach: 38, spacingY: 28 }
        ]
      },
      {
        time: 22.8,
        type: 'monsters',
        note: '左道冲锋虫提前拦截倍增门',
        groups: [{ lane: 0, type: 'beetle', count: 2, exactHpEach: 28, spacingY: 24 }]
      },
      {
        time: 24.2,
        type: 'gate_pair',
        left: { kind: 'mult_frog', value: 2 },
        right: { kind: 'rate', value: 15, shootable: true, shotsPerStep: 5, stepValue: 10, maxValue: 45 }
      },
      {
        time: 29.0,
        type: 'barrel',
        barrel: {
          lane: 1,
          hp: 220,
          reward: { type: 'spread', label: '🔥散射火力+1' }
        },
        guards: [{ lane: 0, type: 'slime', count: 3, exactHpEach: 30, spacingY: 26 }]
      },
      {
        time: 32.8,
        type: 'monsters',
        groups: [
          { lane: 0, type: 'shroom', count: 2, exactHpEach: 42 },
          { lane: 1, type: 'slime', count: 3, exactHpEach: 28 }
        ]
      }
    ],
    boss: {
      name: '👑 沼泽巨鳄大魔王',
      type: 'croc',
      hp: 2550,
      speed: 21,
      color: '#2f9e44',
      summonInterval: 4.5,
      summonType: 'slime',
      summonHp: 35,
      attackInterval: 2.8
    }
  },
  {
    id: 2,
    name: '第 2 关 · 奇幻蘑菇林',
    designGoal: '路线算术博弈 · 选对险胜、乱撞惜败',
    recPower: 140,
    clearBonus: 110,
    firstBonus: 220,
    duration: 40,
    hpScale: 1.45,
    roadTheme: { grass: '#5c940d', water: '#1098ad', road: '#4a4556', laneAlt: '#554f63' },
    timeline: [
      {
        time: 1.0,
        type: 'gate_pair',
        note: '左门初始 -1，集中射击打成 +3；若分心乱走吃不到高人数，后面破桶就会差一口气',
        left: { kind: 'add_frog', value: -1, shootable: true, shotsPerStep: 3, stepValue: 1, maxValue: 3 },
        right: { kind: 'add_frog', value: 1 }
      },
      {
        time: 5.5,
        type: 'monsters',
        groups: [
          { lane: 0, type: 'shroom', count: 2, exactHpEach: 44, spacingY: 30 },
          { lane: 1, type: 'slime', count: 3, exactHpEach: 30, spacingY: 26 }
        ]
      },
      {
        time: 10.2,
        type: 'barrel',
        note: '右道重甲蟹护卫【试用西装特工蛙】，拿下特工蛙可大幅降低关底Boss压力',
        barrel: {
          lane: 1,
          hp: 175,
          isTrial: true,
          reward: { type: 'trial_hero', heroId: 'agent', label: '🎁试用:特工蛙' }
        },
        guards: [
          { lane: 1, type: 'crab', count: 1, exactHpEach: 85 },
          { lane: 0, type: 'slime', count: 3, exactHpEach: 32, spacingY: 26 }
        ]
      },
      {
        time: 15.4,
        type: 'gate_pair',
        left: { kind: 'hero_unlocked', value: 1, preferredHero: 'devil' },
        right: { kind: 'rate', value: -5, shootable: true, shotsPerStep: 4, stepValue: 12, maxValue: 48 }
      },
      {
        time: 20.0,
        type: 'monsters',
        groups: [
          { lane: 0, type: 'beetle', count: 2, exactHpEach: 42, spacingY: 26 },
          { lane: 1, type: 'crab', count: 2, exactHpEach: 96, spacingY: 34 }
        ]
      },
      {
        time: 23.8,
        type: 'monsters',
        note: '两只厚血毒菇堵在左道 ×2 倍增门前，火力不足硬闯会先撞怪掉人数',
        groups: [{ lane: 0, type: 'shroom', count: 2, exactHpEach: 82, spacingY: 26 }]
      },
      {
        time: 25.4,
        type: 'gate_pair',
        left: { kind: 'mult_frog', value: 2 },
        right: { kind: 'add_frog', value: 1, shootable: true, shotsPerStep: 5, stepValue: 1, maxValue: 4 }
      },
      {
        time: 30.6,
        type: 'barrel',
        barrel: {
          lane: 0,
          hp: 340,
          reward: { type: 'spread', label: '🔥散射火力+1' }
        },
        guards: [{ lane: 1, type: 'shroom', count: 3, exactHpEach: 60, spacingY: 28 }]
      },
      {
        time: 35.5,
        type: 'gate_pair',
        left: { kind: 'atk', value: 10, shootable: true, shotsPerStep: 6, stepValue: 10, maxValue: 50 },
        right: { kind: 'crit', value: 25 }
      }
    ],
    boss: {
      name: '👑 剧毒紫菇大统领',
      type: 'shroom',
      hp: 6200,
      speed: 24,
      color: '#9c36b5',
      summonInterval: 4.0,
      summonType: 'shroom',
      summonHp: 62,
      attackInterval: 2.5
    }
  },
  {
    id: 3,
    name: '第 3 关 · 熔岩火山桥',
    designGoal: '首个战力卡点墙 · 检验局外养成/恶魔蛙解锁/广告空投',
    recPower: 550,
    clearBonus: 160,
    firstBonus: 320,
    duration: 43,
    hpScale: 2.35,
    roadTheme: { grass: '#493829', water: '#e8590c', road: '#3b3336', laneAlt: '#473d41' },
    timeline: [
      {
        time: 1.0,
        type: 'gate_pair',
        note: '战力检定1：高步长负门 vs 保底+1蛙，未养成玩家只能退而求其次拿右门+1，养成达标玩家可打满左门+4！',
        left: { kind: 'add_frog', value: -2, shootable: true, shotsPerStep: 6, stepValue: 1, maxValue: 4 },
        right: { kind: 'add_frog', value: 1 }
      },
      {
        time: 5.5,
        type: 'monsters',
        groups: [
          { lane: 0, type: 'shroom', count: 3, exactHpEach: 78, spacingY: 30 },
          { lane: 1, type: 'slime', count: 4, exactHpEach: 52, spacingY: 24 }
        ]
      },
      {
        time: 10.6,
        type: 'barrel',
        note: '战力检定2：双铁钳蟹护卫【试用大法师蛙木桶】，高战力可强拆拿法师蛙，低战力只能走右道打杂兵攒钱',
        barrel: {
          lane: 0,
          hp: 520,
          isTrial: true,
          reward: { type: 'trial_hero', heroId: 'wizard', label: '🎁试用:法师蛙' }
        },
        guards: [
          { lane: 0, type: 'crab', count: 2, exactHpEach: 210, spacingY: 28 },
          { lane: 1, type: 'slime', count: 4, exactHpEach: 58, spacingY: 24 }
        ]
      },
      {
        time: 16.0,
        type: 'gate_pair',
        left: { kind: 'hero_unlocked', value: 1, preferredHero: 'devil' },
        right: { kind: 'rate', value: 15, shootable: true, shotsPerStep: 6, stepValue: 10, maxValue: 45 }
      },
      {
        time: 20.8,
        type: 'monsters',
        groups: [
          { lane: 0, type: 'slime', count: 5, exactHpEach: 68, spacingY: 22 },
          { lane: 1, type: 'beetle', count: 3, exactHpEach: 74, spacingY: 24 }
        ]
      },
      {
        time: 25.0,
        type: 'monsters',
        groups: [{ lane: 1, type: 'crab', count: 2, exactHpEach: 260, spacingY: 28 }]
      },
      {
        time: 26.6,
        type: 'gate_pair',
        left: { kind: 'add_frog', value: 1, shootable: true, shotsPerStep: 7, stepValue: 1, maxValue: 4 },
        right: { kind: 'mult_frog', value: 2 }
      },
      {
        time: 32.0,
        type: 'barrel',
        barrel: {
          lane: 1,
          hp: 820,
          reward: { type: 'spread', label: '🔥散射火力+1' }
        },
        guards: [{ lane: 0, type: 'shroom', count: 3, exactHpEach: 110, spacingY: 28 }]
      },
      {
        time: 37.5,
        type: 'gate_pair',
        left: { kind: 'atk', value: 10, shootable: true, shotsPerStep: 7, stepValue: 12, maxValue: 60 },
        right: { kind: 'crit', value: 25 }
      }
    ],
    boss: {
      name: '👑 熔岩赤角牛魔王',
      type: 'bull',
      hp: 15500,
      speed: 26,
      color: '#e03131',
      summonInterval: 3.8,
      summonType: 'beetle',
      summonHp: 90,
      attackInterval: 2.3
    }
  },
  {
    id: 4,
    name: '第 4 关 · 霓虹赛博街',
    designGoal: '中期成型检定 · 狙击特工破甲与高速虫潮防御',
    recPower: 2100,
    clearBonus: 240,
    firstBonus: 480,
    duration: 45,
    hpScale: 3.8,
    roadTheme: { grass: '#1b2838', water: '#0ca678', road: '#2c3347', laneAlt: '#353d54' },
    timeline: [
      {
        time: 1.0,
        type: 'gate_pair',
        left: { kind: 'add_frog', value: -3, shootable: true, shotsPerStep: 6, stepValue: 1, maxValue: 4 },
        right: { kind: 'hero_unlocked', value: 1, preferredHero: 'agent' }
      },
      {
        time: 5.6,
        type: 'monsters',
        groups: [
          { lane: 0, type: 'beetle', count: 4, exactHpEach: 130, spacingY: 22 },
          { lane: 1, type: 'shroom', count: 4, exactHpEach: 185, spacingY: 26 }
        ]
      },
      {
        time: 10.8,
        type: 'barrel',
        barrel: {
          lane: 1,
          hp: 950,
          reward: { type: 'unlocked_hero', preferredHero: 'agent', label: '🎭精英百变桶' }
        },
        guards: [
          { lane: 1, type: 'crab', count: 2, exactHpEach: 340, spacingY: 28 },
          { lane: 0, type: 'beetle', count: 3, exactHpEach: 135, spacingY: 24 }
        ]
      },
      {
        time: 16.5,
        type: 'gate_pair',
        left: { kind: 'rate', value: -15, shootable: true, shotsPerStep: 7, stepValue: 15, maxValue: 60 },
        right: { kind: 'hero_unlocked', value: 1, preferredHero: 'wizard' }
      },
      {
        time: 21.8,
        type: 'monsters',
        groups: [
          { lane: 0, type: 'crab', count: 3, exactHpEach: 360, spacingY: 30 },
          { lane: 1, type: 'slime', count: 6, exactHpEach: 120, spacingY: 20 }
        ]
      },
      {
        time: 27.2,
        type: 'gate_pair',
        left: { kind: 'mult_frog', value: 2 },
        right: { kind: 'spread', value: 1 }
      },
      {
        time: 33.0,
        type: 'barrel',
        barrel: {
          lane: 0,
          hp: 1450,
          reward: { type: 'atk', value: 45, label: '💥超载火力+45%' }
        },
        guards: [
          { lane: 0, type: 'crab', count: 2, exactHpEach: 390, spacingY: 28 },
          { lane: 1, type: 'beetle', count: 4, exactHpEach: 150, spacingY: 22 }
        ]
      },
      {
        time: 39.2,
        type: 'gate_pair',
        left: { kind: 'crit', value: 30 },
        right: { kind: 'add_frog', value: 0, shootable: true, shotsPerStep: 8, stepValue: 1, maxValue: 5 }
      }
    ],
    boss: {
      name: '👑 深海机械章鱼帝',
      type: 'mech',
      hp: 28500,
      speed: 26,
      color: '#1098ad',
      summonInterval: 3.5,
      summonType: 'crab',
      summonHp: 260,
      attackInterval: 2.1
    }
  },
  {
    id: 5,
    name: '第 5 关 · 黄金神殿巅',
    designGoal: '毕业终章 · 百变蛙全明星阵容极限火力输出',
    recPower: 5200,
    clearBonus: 360,
    firstBonus: 800,
    duration: 48,
    hpScale: 5.6,
    roadTheme: { grass: '#2b580c', water: '#f08c00', road: '#463f3a', laneAlt: '#524a44' },
    timeline: [
      {
        time: 1.0,
        type: 'gate_pair',
        left: { kind: 'add_frog', value: -4, shootable: true, shotsPerStep: 7, stepValue: 1, maxValue: 5 },
        right: { kind: 'hero_unlocked', value: 1, preferredHero: 'wizard' }
      },
      {
        time: 5.8,
        type: 'monsters',
        groups: [
          { lane: 0, type: 'crab', count: 3, exactHpEach: 520, spacingY: 28 },
          { lane: 1, type: 'beetle', count: 5, exactHpEach: 210, spacingY: 20 }
        ]
      },
      {
        time: 11.4,
        type: 'barrel',
        barrel: {
          lane: 0,
          hp: 1850,
          reward: { type: 'unlocked_hero', preferredHero: 'agent', label: '👑王牌特工桶' }
        },
        guards: [
          { lane: 0, type: 'crab', count: 2, exactHpEach: 580, spacingY: 28 },
          { lane: 1, type: 'shroom', count: 4, exactHpEach: 320, spacingY: 24 }
        ]
      },
      {
        time: 17.2,
        type: 'gate_pair',
        left: { kind: 'hero_unlocked', value: 1, preferredHero: 'devil' },
        right: { kind: 'atk', value: -15, shootable: true, shotsPerStep: 8, stepValue: 18, maxValue: 75 }
      },
      {
        time: 23.0,
        type: 'monsters',
        groups: [
          { lane: 0, type: 'beetle', count: 5, exactHpEach: 240, spacingY: 20 },
          { lane: 1, type: 'crab', count: 3, exactHpEach: 610, spacingY: 30 }
        ]
      },
      {
        time: 28.6,
        type: 'gate_pair',
        left: { kind: 'mult_frog', value: 2 },
        right: { kind: 'rate', value: 10, shootable: true, shotsPerStep: 8, stepValue: 15, maxValue: 70 }
      },
      {
        time: 34.5,
        type: 'barrel',
        barrel: {
          lane: 1,
          hp: 2600,
          reward: { type: 'spread', label: '🔥终极散射+1' }
        },
        guards: [
          { lane: 1, type: 'crab', count: 2, exactHpEach: 640, spacingY: 28 },
          { lane: 0, type: 'slime', count: 6, exactHpEach: 195, spacingY: 20 }
        ]
      },
      {
        time: 41.0,
        type: 'gate_pair',
        left: { kind: 'hero_unlocked', value: 1, preferredHero: 'agent' },
        right: { kind: 'crit', value: 35 }
      }
    ],
    boss: {
      name: '👑 混沌暗黑巨蛙皇',
      type: 'darkfrog',
      hp: 56000,
      speed: 27,
      color: '#f59f00',
      summonInterval: 3.4,
      summonType: 'crab',
      summonHp: 420,
      attackInterval: 1.9
    }
  }
];

/**
 * 第 6 关及以后的无尽巅峰剧本生成器（按指数倍率缩放手工剧本模板）
 */
export function getStageConfig(stageNum: number): StageConfig {
  if (stageNum <= STAGE_CONFIGS.length) {
    return STAGE_CONFIGS[stageNum - 1];
  }
  const template = STAGE_CONFIGS[(stageNum - 2) % (STAGE_CONFIGS.length - 1) + 1];
  const extra = stageNum - STAGE_CONFIGS.length;
  const mult = Math.pow(1.36, extra);

  const scaledTimeline: TimelineEvent[] = template.timeline.map((ev) => {
    if (ev.type === 'monsters') {
      return {
        ...ev,
        groups: ev.groups.map((g) => ({
          ...g,
          exactHpEach: g.exactHpEach ? Math.round(g.exactHpEach * mult) : undefined
        }))
      };
    }
    if (ev.type === 'barrel') {
      return {
        ...ev,
        barrel: {
          ...ev.barrel,
          hp: Math.round(ev.barrel.hp * mult)
        },
        guards: ev.guards?.map((g) => ({
          ...g,
          exactHpEach: g.exactHpEach ? Math.round(g.exactHpEach * mult) : undefined
        }))
      };
    }
    return ev;
  });

  return {
    id: stageNum,
    name: `第 ${stageNum} 关 · 巅峰无尽道`,
    designGoal: `无尽挑战 · 怪物强度 ×${mult.toFixed(1)}`,
    recPower: Math.round(1250 * mult),
    clearBonus: Math.round(360 + extra * 90),
    firstBonus: Math.round(800 + extra * 220),
    duration: template.duration,
    hpScale: Number((template.hpScale * mult).toFixed(2)),
    roadTheme: template.roadTheme,
    timeline: scaledTimeline,
    boss: {
      ...template.boss,
      name: `${template.boss.name} EX+${extra}`,
      hp: Math.round(56000 * mult),
      summonHp: Math.round(template.boss.summonHp * mult)
    }
  };
}
