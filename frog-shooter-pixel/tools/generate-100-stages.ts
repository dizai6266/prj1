import fs from 'node:fs';
import path from 'node:path';
import { BossId, BossIdSchema, StageAffix, StageTier, ThemeId } from '../src/config/schema';

interface RawEventRow {
  ownerType: 'stage' | 'chunk';
  ownerId: string;
  timeSec: number;
  eventType: 'monsters' | 'gate_pair' | 'barrel' | 'hazard';
  lane: 0 | 1;
  arg1: string;
  arg2: string;
  arg3: string;
  arg4: string;
  note: string;
}

interface StageRow {
  id: number;
  name: string;
  designGoal: string;
  tierTag: StageTier;
  recPower: number;
  clearBonus: number;
  firstBonus: number;
  duration: number;
  hpScale: number;
  bossId: BossId;
  bossHp: number;
  summonHp: number;
  themeId: ThemeId;
  volumeId?: 1 | 2 | 3;
  affix?: StageAffix;
  chunkSequence: string;
}

const CHUNK_DURATIONS: Record<string, number> = {
  chk_open_red: 5.5,
  chk_open_rate: 5.5,
  chk_swarm_dual: 5.2,
  chk_guard_barrel_spread: 6.0,
  chk_guard_barrel_hero: 6.0,
  chk_dilemma_hero_vs_atk: 5.5,
  chk_dilemma_mult: 6.2,
  chk_rush_beetles: 5.0,
  chk_finisher_crit: 5.5,
  chk_bonus_gold: 5.5,
  chk_trial_wukong: 5.8,
  chk_open_osc_red: 5.5,
  chk_dilemma_osc_mult: 5.8,
  chk_splitter_puffer: 5.4,
  chk_splitter_frost: 5.5,
  chk_splitter_void: 5.6,
  chk_hazard_lava: 5.6,
  chk_hazard_portal: 5.6,
  chk_shield_pirate: 5.6,
  chk_shield_mummy: 5.8,
  chk_cyber_mystery: 5.6,
  chk_treasure_rush: 5.6,
  chk_barrel_rogue_guard: 6.0,
  chk_barrel_rogue_heavy: 6.2,
  chk_lock_mult2: 6.0,
  chk_lock_mult3: 6.2,
  chk_open_beetle_blitz: 5.5,
  chk_open_drone_salvo: 5.5,
  chk_open_pirate_raid: 5.6,
  chk_open_temple_curse: 5.6,
  chk_bamboo_monkeys: 5.4,
  chk_volcano_eruption: 5.6,
  chk_lunar_starship: 5.7,
  chk_finisher_overdrive: 5.5,
  chk_finisher_legion: 5.5,
  chk_finisher_spread: 5.5,
  chk_mid_mech_pierce: 5.5,
  chk_mid_tactical_ult: 5.5,
  chk_finisher_slayer: 5.5,
  chk_finisher_awaken: 5.5
};

// Handcrafted Direct Events for Stages 1-5 (v4.0 De-Bloated Tactical Onboarding Arc)
const DIRECT_STAGE_EVENTS: RawEventRow[] = [
  // Stage 1: 荷塘初遇 (recPower=100, hpScale=1.25, boss=mutant_slime 3600 HP: idle/naive fails, active gate clears Boss in ~14s!)
  { ownerType: 'stage', ownerId: '1', timeSec: 0.2, eventType: 'monsters', lane: 0, arg1: 'slime', arg2: '2', arg3: '24', arg4: '26', note: '开局0.2s即时可见毒液蛙压迫唤醒注意力' },
  { ownerType: 'stage', ownerId: '1', timeSec: 1.3, eventType: 'gate_pair', lane: 0, arg1: 'add_frog:-1:0.85:1:2', arg2: 'atk:-25', arg3: '-', arg4: '-', note: '前6秒无字教学:左路射击红门-1逆转成+2并避开右路减攻陷阱' },
  { ownerType: 'stage', ownerId: '1', timeSec: 5.6, eventType: 'monsters', lane: 0, arg1: 'slime', arg2: '3', arg3: '30', arg4: '25', note: '左道毒液蛙推进潮' },
  { ownerType: 'stage', ownerId: '1', timeSec: 5.8, eventType: 'monsters', lane: 1, arg1: 'shroom', arg2: '2', arg3: '50', arg4: '28', note: '右道毒菇蛙压制波' },
  { ownerType: 'stage', ownerId: '1', timeSec: 9.6, eventType: 'barrel', lane: 0, arg1: 'trial_hero:angel', arg2: '115', arg3: 'crab:1:82', arg4: '试用:天使蛙', note: 'S1金色试用桶:抢先体验天使蛙三向圣羽与护盾' },
  { ownerType: 'stage', ownerId: '1', timeSec: 14.6, eventType: 'gate_pair', lane: 0, arg1: 'rate:-25', arg2: 'add_frog:-1:0.95:1:2', arg3: '-', arg4: '-', note: '主动变道右路射击逆转+2蛙避开左路减速陷阱' },
  { ownerType: 'stage', ownerId: '1', timeSec: 18.6, eventType: 'monsters', lane: 0, arg1: 'slime', arg2: '4', arg3: '32', arg4: '24', note: '检验天使蛙三向圣羽扇形清场' },
  { ownerType: 'stage', ownerId: '1', timeSec: 18.8, eventType: 'monsters', lane: 1, arg1: 'shroom', arg2: '3', arg3: '48', arg4: '28', note: '右道毒菇蛙阵地压进' },
  { ownerType: 'stage', ownerId: '1', timeSec: 22.8, eventType: 'monsters', lane: 0, arg1: 'beetle', arg2: '3', arg3: '38', arg4: '24', note: '高速狂暴赤红蛙突袭拦截左路扩编门' },
  { ownerType: 'stage', ownerId: '1', timeSec: 24.2, eventType: 'gate_pair', lane: 0, arg1: 'add_frog:1', arg2: 'add_frog:-2', arg3: '-', arg4: '-', note: '清掉赤红拦截怪吃+1扩编避开右路减员红门' },
  { ownerType: 'stage', ownerId: '1', timeSec: 29.0, eventType: 'barrel', lane: 0, arg1: 'atk:8', arg2: '195', arg3: 'slime:3:32', arg4: '火力强化+8%', note: '决战前火力强化木桶' },
  { ownerType: 'stage', ownerId: '1', timeSec: 32.8, eventType: 'monsters', lane: 0, arg1: 'shroom', arg2: '2', arg3: '52', arg4: '28', note: 'Boss前左道精英怪' },
  { ownerType: 'stage', ownerId: '1', timeSec: 33.0, eventType: 'monsters', lane: 1, arg1: 'beetle', arg2: '2', arg3: '42', arg4: '24', note: 'Boss前右道高速突袭怪' },

  // Stage 2: 堕羽圣莲台 (recPower=155, hpScale=1.62, boss=dark_angel 6400 HP -> 净化解锁天使蛙!)
  { ownerType: 'stage', ownerId: '2', timeSec: 0.3, eventType: 'monsters', lane: 1, arg1: 'slime', arg2: '3', arg3: '38', arg4: '25', note: '第2关开局提速毒液蛙' },
  { ownerType: 'stage', ownerId: '2', timeSec: 1.2, eventType: 'gate_pair', lane: 0, arg1: 'add_frog:-1:0.95:1:3', arg2: 'add_frog:1', arg3: '-', arg4: '-', note: '专注射击左门打成+3建立前期优势' },
  { ownerType: 'stage', ownerId: '2', timeSec: 5.5, eventType: 'monsters', lane: 0, arg1: 'shroom', arg2: '2', arg3: '66', arg4: '28', note: '左道毒菇蛙步兵' },
  { ownerType: 'stage', ownerId: '2', timeSec: 5.6, eventType: 'monsters', lane: 1, arg1: 'slime', arg2: '4', arg3: '40', arg4: '24', note: '右道毒液蛙群' },
  { ownerType: 'stage', ownerId: '2', timeSec: 10.0, eventType: 'barrel', lane: 1, arg1: 'rogue_draft:1', arg2: '175', arg3: 'crab:1:128', arg4: '战术三选一', note: '首体验局内肉鸽技能三选一木桶' },
  { ownerType: 'stage', ownerId: '2', timeSec: 10.4, eventType: 'monsters', lane: 0, arg1: 'slime', arg2: '3', arg3: '42', arg4: '26', note: '左道分流金币怪' },
  { ownerType: 'stage', ownerId: '2', timeSec: 15.2, eventType: 'gate_pair', lane: 0, arg1: 'add_frog:2', arg2: 'rate:-5:1.0:12:48', arg3: '-', arg4: '-', note: '稳健扩编vs攻速逆转门' },
  { ownerType: 'stage', ownerId: '2', timeSec: 19.8, eventType: 'monsters', lane: 0, arg1: 'beetle', arg2: '3', arg3: '52', arg4: '24', note: '左道赤红蛙高速冲锋' },
  { ownerType: 'stage', ownerId: '2', timeSec: 20.0, eventType: 'monsters', lane: 1, arg1: 'crab', arg2: '2', arg3: '148', arg4: '32', note: '右道双铁桶重甲蛙正面盾压迫' },
  { ownerType: 'stage', ownerId: '2', timeSec: 23.6, eventType: 'monsters', lane: 0, arg1: 'shroom', arg2: '2', arg3: '86', arg4: '26', note: '两只厚血毒菇堵在×2门前' },
  { ownerType: 'stage', ownerId: '2', timeSec: 25.2, eventType: 'gate_pair', lane: 0, arg1: 'mult_frog:2', arg2: 'add_frog:1:1.1:1:4', arg3: '-', arg4: '-', note: '破开堵门怪吃×2倍增迎战黑化天使蛙' },
  { ownerType: 'stage', ownerId: '2', timeSec: 30.4, eventType: 'barrel', lane: 0, arg1: 'spread:1', arg2: '275', arg3: '-', arg4: '散射火力+1', note: '破甲检定散射木桶' },
  { ownerType: 'stage', ownerId: '2', timeSec: 30.8, eventType: 'monsters', lane: 1, arg1: 'shroom', arg2: '3', arg3: '70', arg4: '28', note: '右道护航怪群' },
  { ownerType: 'stage', ownerId: '2', timeSec: 35.4, eventType: 'gate_pair', lane: 0, arg1: 'boss_slayer:35', arg2: 'crit:25', arg3: '-', arg4: '-', note: '净化天使蛙前魔王破甲与暴击二选一' },

  // Stage 3: 迷雾紫菇洲 (recPower=215, hpScale=2.00, boss=mutant_shroom 8800 HP, trial barrel for devil)
  { ownerType: 'stage', ownerId: '3', timeSec: 0.3, eventType: 'monsters', lane: 0, arg1: 'slime', arg2: '3', arg3: '48', arg4: '24', note: '第3关开局验证新解锁天使蛙战力' },
  { ownerType: 'stage', ownerId: '3', timeSec: 1.2, eventType: 'gate_pair', lane: 0, arg1: 'add_frog:-2:1.15:1:4', arg2: 'add_frog:1', arg3: '-', arg4: '-', note: '战力检定:射击红门-2逆转成+4' },
  { ownerType: 'stage', ownerId: '3', timeSec: 5.5, eventType: 'monsters', lane: 0, arg1: 'shroom', arg2: '3', arg3: '84', arg4: '28', note: '左道毒菇蛙群' },
  { ownerType: 'stage', ownerId: '3', timeSec: 5.7, eventType: 'monsters', lane: 1, arg1: 'slime', arg2: '4', arg3: '52', arg4: '24', note: '右道毒液蛙保底金币线' },
  { ownerType: 'stage', ownerId: '3', timeSec: 10.4, eventType: 'barrel', lane: 0, arg1: 'trial_hero:devil', arg2: '275', arg3: 'crab:1:190', arg4: '试用:恶魔蛙', note: 'S3金色试用桶:提前体验恶魔蛙三叉戟穿透爆燃' },
  { ownerType: 'stage', ownerId: '3', timeSec: 10.8, eventType: 'monsters', lane: 1, arg1: 'slime', arg2: '4', arg3: '54', arg4: '24', note: '右道安全绕行打钱线' },
  { ownerType: 'stage', ownerId: '3', timeSec: 16.0, eventType: 'gate_pair', lane: 0, arg1: 'hero_unlocked:1:angel', arg2: 'rate:15:1.15:10:45', arg3: '-', arg4: '-', note: '召唤已解锁天使蛙vs射击攻速门' },
  { ownerType: 'stage', ownerId: '3', timeSec: 20.8, eventType: 'monsters', lane: 0, arg1: 'slime', arg2: '5', arg3: '56', arg4: '22', note: '密集毒液蛙群检验恶魔爆燃爽感' },
  { ownerType: 'stage', ownerId: '3', timeSec: 21.0, eventType: 'monsters', lane: 1, arg1: 'beetle', arg2: '3', arg3: '68', arg4: '24', note: '右道赤红蛙高速突袭' },
  { ownerType: 'stage', ownerId: '3', timeSec: 25.0, eventType: 'monsters', lane: 1, arg1: 'crab', arg2: '2', arg3: '195', arg4: '28', note: '右道铁桶重甲蛙堵住×2门' },
  { ownerType: 'stage', ownerId: '3', timeSec: 26.6, eventType: 'gate_pair', lane: 0, arg1: 'add_frog:1:1.15:1:4', arg2: 'mult_frog:2', arg3: '-', arg4: '-', note: '高战力破重甲吃×2倍增' },
  { ownerType: 'stage', ownerId: '3', timeSec: 32.0, eventType: 'barrel', lane: 1, arg1: 'spread:1', arg2: '360', arg3: '-', arg4: '散射火力+1', note: '决战散射强化桶' },
  { ownerType: 'stage', ownerId: '3', timeSec: 32.3, eventType: 'monsters', lane: 0, arg1: 'shroom', arg2: '3', arg3: '92', arg4: '28', note: '左道毒菇护卫群' },
  { ownerType: 'stage', ownerId: '3', timeSec: 37.2, eventType: 'gate_pair', lane: 0, arg1: 'pierce:1', arg2: 'boss_slayer:35', arg3: '-', arg4: '-', note: '讨伐幽晶剧毒菌皇蛙前穿透vs魔王破甲终局抉择' },

  // Stage 4: 铁桶拦江坝 (recPower=285, hpScale=2.40, boss=mutant_armor 11500 HP)
  { ownerType: 'stage', ownerId: '4', timeSec: 0.3, eventType: 'monsters', lane: 1, arg1: 'monkey_imp', arg2: '3', arg3: '92', arg4: '24', note: '第4关机动小妖蛙初登场' },
  { ownerType: 'stage', ownerId: '4', timeSec: 1.3, eventType: 'gate_pair', lane: 0, arg1: 'add_frog:-2:1.15:1:4@osc=28', arg2: 'add_frog:1', arg3: '-', arg4: '-', note: '初见横移摆动红门追瞄教学' },
  { ownerType: 'stage', ownerId: '4', timeSec: 5.8, eventType: 'monsters', lane: 0, arg1: 'crab', arg2: '2', arg3: '235', arg4: '32', note: '左道铁桶重甲蛙正面盾墙检定' },
  { ownerType: 'stage', ownerId: '4', timeSec: 6.0, eventType: 'monsters', lane: 1, arg1: 'slime', arg2: '5', arg3: '62', arg4: '22', note: '右道毒液蛙群补给线' },
  { ownerType: 'stage', ownerId: '4', timeSec: 11.0, eventType: 'barrel', lane: 0, arg1: 'rogue_draft:1', arg2: '350', arg3: 'crab:1:230', arg4: '战术三选一', note: '重甲护卫肉鸽三选一精英桶' },
  { ownerType: 'stage', ownerId: '4', timeSec: 11.4, eventType: 'monsters', lane: 1, arg1: 'monkey_imp', arg2: '3', arg3: '96', arg4: '24', note: '右道小妖蛙游走骚扰' },
  { ownerType: 'stage', ownerId: '4', timeSec: 16.6, eventType: 'gate_pair', lane: 0, arg1: 'pierce:1', arg2: 'atk:10:1.2:12:55', arg3: '-', arg4: '-', note: '中期流派抉择:全军贯通穿透破盾vs火力强化门' },
  { ownerType: 'stage', ownerId: '4', timeSec: 21.4, eventType: 'monsters', lane: 0, arg1: 'beetle', arg2: '4', arg3: '78', arg4: '22', note: '左道赤红蛙闪电冲锋' },
  { ownerType: 'stage', ownerId: '4', timeSec: 21.8, eventType: 'monsters', lane: 1, arg1: 'shroom', arg2: '3', arg3: '106', arg4: '28', note: '右道毒菇蛙厚血阻截' },
  { ownerType: 'stage', ownerId: '4', timeSec: 26.8, eventType: 'gate_pair', lane: 0, arg1: 'mult_frog:2@lock=2.4', arg2: 'add_frog:2', arg3: '-', arg4: '-', note: '初见装甲锁链×2倍增门破锁教学' },
  { ownerType: 'stage', ownerId: '4', timeSec: 32.4, eventType: 'barrel', lane: 1, arg1: 'unlocked_hero:angel', arg2: '440', arg3: 'crab:1:240', arg4: '精英百变桶', note: '破桶再添一名百变奶蛙主力' },
  { ownerType: 'stage', ownerId: '4', timeSec: 32.8, eventType: 'monsters', lane: 0, arg1: 'shroom', arg2: '3', arg3: '110', arg4: '26', note: '左道护航毒菇群' },
  { ownerType: 'stage', ownerId: '4', timeSec: 38.0, eventType: 'gate_pair', lane: 0, arg1: 'ricochet:1', arg2: 'boss_slayer:40', arg3: '-', arg4: '-', note: '迎战重装防暴机兵蛙统领前折跃弹射vs魔王破甲' },

  // Stage 5: 赤焰恶魔滩 (recPower=360, hpScale=2.85, boss=dark_devil 14500 HP -> 净化解锁恶魔蛙!)
  { ownerType: 'stage', ownerId: '5', timeSec: 0.3, eventType: 'monsters', lane: 0, arg1: 'beetle', arg2: '3', arg3: '94', arg4: '22', note: '第5关半章魔王大考高速开场' },
  { ownerType: 'stage', ownerId: '5', timeSec: 1.2, eventType: 'gate_pair', lane: 0, arg1: 'add_frog:-3:1.25:1:4', arg2: 'hero_unlocked:1:angel', arg3: '-', arg4: '-', note: '开局逆转+4蛙vs即时召唤天使圣盾' },
  { ownerType: 'stage', ownerId: '5', timeSec: 5.6, eventType: 'monsters', lane: 0, arg1: 'beetle', arg2: '4', arg3: '98', arg4: '22', note: '左道赤红蛙闪电潮' },
  { ownerType: 'stage', ownerId: '5', timeSec: 5.8, eventType: 'monsters', lane: 1, arg1: 'shroom', arg2: '4', arg3: '126', arg4: '26', note: '右道厚甲毒菇阵' },
  { ownerType: 'stage', ownerId: '5', timeSec: 10.8, eventType: 'barrel', lane: 1, arg1: 'rogue_draft:1', arg2: '450', arg3: 'crab:2:265', arg4: '觉醒三选一', note: '双铁桶重甲蛙护卫肉鸽觉醒木桶' },
  { ownerType: 'stage', ownerId: '5', timeSec: 11.2, eventType: 'monsters', lane: 0, arg1: 'monkey_imp', arg2: '3', arg3: '115', arg4: '24', note: '左道小妖蛙干扰线' },
  { ownerType: 'stage', ownerId: '5', timeSec: 16.5, eventType: 'gate_pair', lane: 0, arg1: 'rate:-15:1.25:15:60', arg2: 'shield:2', arg3: '-', arg4: '-', note: '中期战术抉择:狂暴攻速逆转门vs全队圣盾护体' },
  { ownerType: 'stage', ownerId: '5', timeSec: 21.6, eventType: 'monsters', lane: 0, arg1: 'crab', arg2: '3', arg3: '285', arg4: '30', note: '三铁桶重甲蛙装甲墙' },
  { ownerType: 'stage', ownerId: '5', timeSec: 22.0, eventType: 'monsters', lane: 1, arg1: 'slime', arg2: '6', arg3: '74', arg4: '20', note: '右道六毒液蛙爆币补给群' },
  { ownerType: 'stage', ownerId: '5', timeSec: 27.2, eventType: 'gate_pair', lane: 0, arg1: 'mult_frog:2@osc=30', arg2: 'spread:1', arg3: '-', arg4: '-', note: '横移人数翻倍vs全军散射升级' },
  { ownerType: 'stage', ownerId: '5', timeSec: 33.0, eventType: 'barrel', lane: 0, arg1: 'atk:45', arg2: '590', arg3: 'crab:2:280', arg4: '超载火力+45%', note: '决战黑化恶魔蛙前高血超载火力桶' },
  { ownerType: 'stage', ownerId: '5', timeSec: 33.4, eventType: 'monsters', lane: 1, arg1: 'beetle', arg2: '4', arg3: '104', arg4: '22', note: '右道赤红冲锋蛙' },
  { ownerType: 'stage', ownerId: '5', timeSec: 39.2, eventType: 'gate_pair', lane: 0, arg1: 'hero_promote:40:angel', arg2: 'frenzy:30:1.25:10:50', arg3: '-', arg4: '-', note: '净化恶魔蛙前百变军团觉醒vs无损狂暴博弈' }
];

// All 36 Modular Tactical Chunk Event Definitions (rich chapter variety & zero-repeat combinations)
const CHUNK_EVENTS: RawEventRow[] = [
  // 1. chk_open_red (5.5s)
  { ownerType: 'chunk', ownerId: 'chk_open_red', timeSec: 0.3, eventType: 'monsters', lane: 1, arg1: 'slime', arg2: '3', arg3: '1.0', arg4: '25', note: '模块:开局即时小怪' },
  { ownerType: 'chunk', ownerId: 'chk_open_red', timeSec: 1.2, eventType: 'gate_pair', lane: 0, arg1: 'add_frog:-3:1.05:1:4', arg2: 'rate:-15:1.1:12:24', arg3: '-', arg4: '-', note: '模块:双红门专注逆转+4' },

  // 2. chk_open_rate (5.5s)
  { ownerType: 'chunk', ownerId: 'chk_open_rate', timeSec: 0.3, eventType: 'monsters', lane: 0, arg1: 'slime', arg2: '3', arg3: '0.95', arg4: '24', note: '模块:开局史莱姆' },
  { ownerType: 'chunk', ownerId: 'chk_open_rate', timeSec: 1.2, eventType: 'gate_pair', lane: 0, arg1: 'add_frog:2', arg2: 'rate:25', arg3: '-', arg4: '-', note: '模块:稳健+2蛙vs攻速+25%' },

  // 3. chk_swarm_dual (5.2s)
  { ownerType: 'chunk', ownerId: 'chk_swarm_dual', timeSec: 0.4, eventType: 'monsters', lane: 0, arg1: 'slime', arg2: '5', arg3: '1.0', arg4: '22', note: '模块:左道史莱姆爽割波' },
  { ownerType: 'chunk', ownerId: 'chk_swarm_dual', timeSec: 0.6, eventType: 'monsters', lane: 1, arg1: 'shroom', arg2: '3', arg3: '1.08', arg4: '26', note: '模块:右道蘑菇怪波' },

  // 4. chk_guard_barrel_spread (6.0s)
  { ownerType: 'chunk', ownerId: 'chk_guard_barrel_spread', timeSec: 0.5, eventType: 'barrel', lane: 0, arg1: 'spread:1', arg2: '130', arg3: 'crab:1:1.15', arg4: '散射火力+1', note: '模块:重甲蛙护卫散射桶' },
  { ownerType: 'chunk', ownerId: 'chk_guard_barrel_spread', timeSec: 0.8, eventType: 'monsters', lane: 1, arg1: 'slime', arg2: '4', arg3: '1.0', arg4: '24', note: '模块:右道安全打钱线' },

  // 5. chk_guard_barrel_hero (6.0s)
  { ownerType: 'chunk', ownerId: 'chk_guard_barrel_hero', timeSec: 0.5, eventType: 'barrel', lane: 1, arg1: 'unlocked_hero:devil', arg2: '148', arg3: 'crab:2:1.12', arg4: '精英百变桶', note: '模块:双护卫百变英雄桶' },
  { ownerType: 'chunk', ownerId: 'chk_guard_barrel_hero', timeSec: 0.8, eventType: 'monsters', lane: 0, arg1: 'shroom', arg2: '3', arg3: '1.05', arg4: '26', note: '模块:左道阵地怪' },

  // 6. chk_dilemma_hero_vs_atk (5.5s - mid-run army promotion vs shootable firepower!)
  { ownerType: 'chunk', ownerId: 'chk_dilemma_hero_vs_atk', timeSec: 0.6, eventType: 'gate_pair', lane: 0, arg1: 'hero_promote:35', arg2: 'atk:-5:1.15:15:55', arg3: '-', arg4: '-', note: '模块:中期百变军团觉醒门vs射击火力门' },

  // 7. chk_dilemma_mult (6.2s)
  { ownerType: 'chunk', ownerId: 'chk_dilemma_mult', timeSec: 0.2, eventType: 'monsters', lane: 0, arg1: 'beetle', arg2: '3', arg3: '1.08', arg4: '22', note: '模块:冲锋赤红蛙拦截倍增门' },
  { ownerType: 'chunk', ownerId: 'chk_dilemma_mult', timeSec: 1.8, eventType: 'gate_pair', lane: 0, arg1: 'mult_frog:2', arg2: 'add_frog:1:1.15:1:4', arg3: '-', arg4: '-', note: '模块:×2倍增门vs射击补员门' },

  // 8. chk_rush_beetles (5.0s)
  { ownerType: 'chunk', ownerId: 'chk_rush_beetles', timeSec: 0.3, eventType: 'monsters', lane: 0, arg1: 'beetle', arg2: '4', arg3: '1.05', arg4: '22', note: '模块:左道闪电赤红蛙突袭' },
  { ownerType: 'chunk', ownerId: 'chk_rush_beetles', timeSec: 0.6, eventType: 'monsters', lane: 1, arg1: 'crab', arg2: '2', arg3: '1.15', arg4: '30', note: '模块:右道重甲蛙压进' },

  // 9. chk_finisher_crit (5.5s - late-run boss slayer vs crit burst)
  { ownerType: 'chunk', ownerId: 'chk_finisher_crit', timeSec: 0.6, eventType: 'gate_pair', lane: 0, arg1: 'crit:30', arg2: 'boss_slayer:40', arg3: '-', arg4: '-', note: '模块:决战前高暴击vs魔王破甲门' },

  // 10. chk_bonus_gold (5.5s)
  { ownerType: 'chunk', ownerId: 'chk_bonus_gold', timeSec: 0.3, eventType: 'monsters', lane: 0, arg1: 'slime', arg2: '6', arg3: '0.8', arg4: '20', note: '模块:释放关脆皮爆金币左波' },
  { ownerType: 'chunk', ownerId: 'chk_bonus_gold', timeSec: 0.5, eventType: 'monsters', lane: 1, arg1: 'slime', arg2: '6', arg3: '0.8', arg4: '20', note: '模块:释放关脆皮爆金币右波' },

  // 11. chk_trial_wukong (5.8s)
  { ownerType: 'chunk', ownerId: 'chk_trial_wukong', timeSec: 0.4, eventType: 'barrel', lane: 0, arg1: 'trial_hero:wukong', arg2: '120', arg3: 'monkey_imp:2:1.0', arg4: '试用:大圣蛙', note: '模块:小妖护卫齐天大圣金色试用桶' },
  { ownerType: 'chunk', ownerId: 'chk_trial_wukong', timeSec: 0.8, eventType: 'monsters', lane: 1, arg1: 'monkey_imp', arg2: '3', arg3: '0.95', arg4: '24', note: '模块:右道金箍小妖伴飞波' },

  // 12. chk_open_osc_red (5.5s)
  { ownerType: 'chunk', ownerId: 'chk_open_osc_red', timeSec: 0.3, eventType: 'monsters', lane: 1, arg1: 'monkey_imp', arg2: '3', arg3: '1.0', arg4: '24', note: '模块:开局金箍小妖热身' },
  { ownerType: 'chunk', ownerId: 'chk_open_osc_red', timeSec: 1.3, eventType: 'gate_pair', lane: 0, arg1: 'add_frog:-3:0.95:1:4@osc=32', arg2: 'atk:-15:1.1:12:24', arg3: '-', arg4: '-', note: '模块:横移摆动红门追瞄逆转+4' },

  // 13. chk_dilemma_osc_mult (5.8s)
  { ownerType: 'chunk', ownerId: 'chk_dilemma_osc_mult', timeSec: 0.3, eventType: 'monsters', lane: 0, arg1: 'monkey_imp', arg2: '3', arg3: '1.05', arg4: '22', note: '模块:小妖蛙机动骚扰' },
  { ownerType: 'chunk', ownerId: 'chk_dilemma_osc_mult', timeSec: 1.6, eventType: 'gate_pair', lane: 0, arg1: 'mult_frog:2@osc=34', arg2: 'atk:-15:1.1:12:45', arg3: '-', arg4: '-', note: '模块:横移×2倍增门vs逆转火力门' },

  // 14. chk_splitter_puffer (5.4s)
  { ownerType: 'chunk', ownerId: 'chk_splitter_puffer', timeSec: 0.3, eventType: 'monsters', lane: 0, arg1: 'chili_puffer', arg2: '3', arg3: '1.05', arg4: '28', note: '模块:左道爆辣河豚分裂波' },
  { ownerType: 'chunk', ownerId: 'chk_splitter_puffer', timeSec: 0.7, eventType: 'monsters', lane: 1, arg1: 'monkey_imp', arg2: '4', arg3: '1.0', arg4: '22', note: '模块:右道小妖蛙快攻波' },

  // 15. chk_splitter_frost (5.5s)
  { ownerType: 'chunk', ownerId: 'chk_splitter_frost', timeSec: 0.3, eventType: 'monsters', lane: 1, arg1: 'frost_crystal', arg2: '3', arg3: '1.08', arg4: '28', note: '模块:右道寒冰晶刺分裂波' },
  { ownerType: 'chunk', ownerId: 'chk_splitter_frost', timeSec: 0.7, eventType: 'monsters', lane: 0, arg1: 'cyber_drone', arg2: '4', arg3: '1.0', arg4: '24', note: '模块:左道天线机械蛙齐射' },

  // 16. chk_splitter_void (5.6s)
  { ownerType: 'chunk', ownerId: 'chk_splitter_void', timeSec: 0.3, eventType: 'monsters', lane: 0, arg1: 'void_cultist', arg2: '4', arg3: '1.08', arg4: '26', note: '模块:左道虚空邪徒分裂潮' },
  { ownerType: 'chunk', ownerId: 'chk_splitter_void', timeSec: 0.7, eventType: 'monsters', lane: 1, arg1: 'frost_crystal', arg2: '3', arg3: '1.08', arg4: '28', note: '模块:右道寒冰晶刺夹击' },

  // 17. chk_hazard_lava (5.6s)
  { ownerType: 'chunk', ownerId: 'chk_hazard_lava', timeSec: 0.3, eventType: 'hazard', lane: 0, arg1: 'lava_geyser', arg2: '-', arg3: '-', arg4: '-', note: '模块:左道熔岩间歇泉预警喷发' },
  { ownerType: 'chunk', ownerId: 'chk_hazard_lava', timeSec: 0.6, eventType: 'monsters', lane: 1, arg1: 'beetle', arg2: '4', arg3: '1.05', arg4: '22', note: '模块:右道狂暴赤红蛙逼位' },
  { ownerType: 'chunk', ownerId: 'chk_hazard_lava', timeSec: 1.8, eventType: 'hazard', lane: 1, arg1: 'lava_geyser', arg2: '-', arg3: '-', arg4: '-', note: '模块:右道熔岩间歇泉接力喷发' },
  { ownerType: 'chunk', ownerId: 'chk_hazard_lava', timeSec: 2.1, eventType: 'monsters', lane: 0, arg1: 'chili_puffer', arg2: '2', arg3: '1.05', arg4: '28', note: '模块:左道爆辣河豚补刀' },

  // 18. chk_hazard_portal (5.6s)
  { ownerType: 'chunk', ownerId: 'chk_hazard_portal', timeSec: 0.3, eventType: 'hazard', lane: 0, arg1: 'lane_portal', arg2: '-', arg3: '-', arg4: '-', note: '模块:左道虚空换道传送门' },
  { ownerType: 'chunk', ownerId: 'chk_hazard_portal', timeSec: 0.5, eventType: 'monsters', lane: 0, arg1: 'void_cultist', arg2: '3', arg3: '1.08', arg4: '26', note: '模块:左道邪徒跃迁突袭' },
  { ownerType: 'chunk', ownerId: 'chk_hazard_portal', timeSec: 1.6, eventType: 'hazard', lane: 1, arg1: 'lane_portal', arg2: '-', arg3: '-', arg4: '-', note: '模块:右道镜像换道传送门' },
  { ownerType: 'chunk', ownerId: 'chk_hazard_portal', timeSec: 1.9, eventType: 'monsters', lane: 1, arg1: 'cyber_drone', arg2: '4', arg3: '1.05', arg4: '24', note: '模块:右道机械蛙交叉压制' },

  // 19. chk_shield_pirate (5.6s)
  { ownerType: 'chunk', ownerId: 'chk_shield_pirate', timeSec: 0.3, eventType: 'monsters', lane: 0, arg1: 'pirate_bandit', arg2: '3', arg3: '1.12', arg4: '30', note: '模块:左道独眼海盗正面盾墙' },
  { ownerType: 'chunk', ownerId: 'chk_shield_pirate', timeSec: 0.7, eventType: 'monsters', lane: 1, arg1: 'chili_puffer', arg2: '3', arg3: '1.05', arg4: '26', note: '模块:右道河豚分裂掩护' },

  // 20. chk_shield_mummy (5.8s)
  { ownerType: 'chunk', ownerId: 'chk_shield_mummy', timeSec: 0.3, eventType: 'monsters', lane: 1, arg1: 'sand_mummy', arg2: '3', arg3: '1.15', arg4: '30', note: '模块:右道木乃伊重盾方阵' },
  { ownerType: 'chunk', ownerId: 'chk_shield_mummy', timeSec: 0.7, eventType: 'monsters', lane: 0, arg1: 'crab', arg2: '2', arg3: '1.15', arg4: '32', note: '模块:左道铁桶重甲蛙协防' },

  // 21. chk_cyber_mystery (5.6s)
  { ownerType: 'chunk', ownerId: 'chk_cyber_mystery', timeSec: 0.3, eventType: 'monsters', lane: 0, arg1: 'cyber_drone', arg2: '3', arg3: '1.12', arg4: '24', note: '模块:赛博机械巨臂盾蛙前哨' },
  { ownerType: 'chunk', ownerId: 'chk_cyber_mystery', timeSec: 1.5, eventType: 'gate_pair', lane: 0, arg1: 'add_frog:2@mystery', arg2: 'atk:12:1.15:12:48', arg3: '-', arg4: '-', note: '模块:赛博???盲盒强化门vs稳定火力门' },

  // 22. chk_treasure_rush (5.6s)
  { ownerType: 'chunk', ownerId: 'chk_treasure_rush', timeSec: 0.3, eventType: 'monsters', lane: 0, arg1: 'golden_thief', arg2: '4', arg3: '0.85', arg4: '24', note: '模块:左道偷金财迷蛙狂欢潮' },
  { ownerType: 'chunk', ownerId: 'chk_treasure_rush', timeSec: 0.6, eventType: 'monsters', lane: 1, arg1: 'golden_thief', arg2: '4', arg3: '0.85', arg4: '24', note: '模块:右道偷金财迷蛙爆币潮' },
  { ownerType: 'chunk', ownerId: 'chk_treasure_rush', timeSec: 1.9, eventType: 'monsters', lane: 0, arg1: 'slime', arg2: '5', arg3: '0.8', arg4: '20', note: '模块:左道脆皮史莱姆连击添头' },

  // 23. chk_barrel_rogue_guard (6.0s)
  { ownerType: 'chunk', ownerId: 'chk_barrel_rogue_guard', timeSec: 0.4, eventType: 'barrel', lane: 0, arg1: 'rogue_draft:1', arg2: '142', arg3: 'pirate_bandit:2:1.08', arg4: '战术三选一', note: '模块:海盗护卫肉鸽技能三选一桶' },
  { ownerType: 'chunk', ownerId: 'chk_barrel_rogue_guard', timeSec: 0.8, eventType: 'monsters', lane: 1, arg1: 'cyber_drone', arg2: '3', arg3: '1.0', arg4: '24', note: '模块:右道机械蛙分流线' },

  // 24. chk_barrel_rogue_heavy (6.2s)
  { ownerType: 'chunk', ownerId: 'chk_barrel_rogue_heavy', timeSec: 0.4, eventType: 'barrel', lane: 1, arg1: 'rogue_draft:1', arg2: '165', arg3: 'sand_mummy:2:1.12', arg4: '觉醒三选一', note: '模块:木乃伊双盾护卫肉鸽觉醒桶' },
  { ownerType: 'chunk', ownerId: 'chk_barrel_rogue_heavy', timeSec: 0.8, eventType: 'monsters', lane: 0, arg1: 'void_cultist', arg2: '3', arg3: '1.05', arg4: '26', note: '模块:左道虚空邪徒牵制' },

  // 25. chk_lock_mult2 (6.0s)
  { ownerType: 'chunk', ownerId: 'chk_lock_mult2', timeSec: 0.2, eventType: 'monsters', lane: 0, arg1: 'crab', arg2: '2', arg3: '1.28', arg4: '26', note: '模块:左道巨螯铁盾蛙正面封堵锁链门' },
  { ownerType: 'chunk', ownerId: 'chk_lock_mult2', timeSec: 0.4, eventType: 'monsters', lane: 1, arg1: 'cyber_drone', arg2: '2', arg3: '1.15', arg4: '24', note: '模块:右道机械盾蛙侧翼施压' },
  { ownerType: 'chunk', ownerId: 'chk_lock_mult2', timeSec: 1.7, eventType: 'gate_pair', lane: 0, arg1: 'mult_frog:2@lock=11.5', arg2: 'add_frog:2', arg3: '-', arg4: '-', note: '模块:破盾碎锁吃×2倍增vs保底+2' },

  // 26. chk_lock_mult3 (6.2s)
  { ownerType: 'chunk', ownerId: 'chk_lock_mult3', timeSec: 0.2, eventType: 'monsters', lane: 0, arg1: 'sand_mummy', arg2: '3', arg3: '1.35', arg4: '25', note: '模块:左道绷带骨盾畸蛙三重盾墙封锁倍增门' },
  { ownerType: 'chunk', ownerId: 'chk_lock_mult3', timeSec: 0.5, eventType: 'monsters', lane: 1, arg1: 'pirate_bandit', arg2: '2', arg3: '1.22', arg4: '26', note: '模块:右道海盗巨螯盾卫协防' },
  { ownerType: 'chunk', ownerId: 'chk_lock_mult3', timeSec: 1.8, eventType: 'gate_pair', lane: 0, arg1: 'mult_frog:2@lock=23.5', arg2: 'add_frog:2', arg3: '-', arg4: '-', note: '模块:终极重盾重锁×2战力大考vs保底+2' },

  // 27. chk_open_beetle_blitz (5.5s - early-run hero summon vs red-to-green squad build!)
  { ownerType: 'chunk', ownerId: 'chk_open_beetle_blitz', timeSec: 0.2, eventType: 'monsters', lane: 0, arg1: 'beetle', arg2: '3', arg3: '1.0', arg4: '22', note: '模块:赤红蛙开场急袭' },
  { ownerType: 'chunk', ownerId: 'chk_open_beetle_blitz', timeSec: 1.3, eventType: 'gate_pair', lane: 0, arg1: 'add_frog:-2:1.05:1:4', arg2: 'hero_unlocked:1', arg3: '-', arg4: '-', note: '模块:开局红门逆转扩编vs早招王牌百变蛙' },

  // 28. chk_open_drone_salvo (5.5s)
  { ownerType: 'chunk', ownerId: 'chk_open_drone_salvo', timeSec: 0.3, eventType: 'monsters', lane: 1, arg1: 'cyber_drone', arg2: '3', arg3: '1.0', arg4: '24', note: '模块:机械无人机编队开场' },
  { ownerType: 'chunk', ownerId: 'chk_open_drone_salvo', timeSec: 1.3, eventType: 'gate_pair', lane: 0, arg1: 'add_frog:-2:1.1:1:4@osc=28', arg2: 'atk:18', arg3: '-', arg4: '-', note: '模块:摆动红门追瞄vs固定火力+18%' },

  // 29. chk_open_pirate_raid (5.6s)
  { ownerType: 'chunk', ownerId: 'chk_open_pirate_raid', timeSec: 0.3, eventType: 'monsters', lane: 0, arg1: 'pirate_bandit', arg2: '2', arg3: '1.05', arg4: '28', note: '模块:海盗重盾前锋压境' },
  { ownerType: 'chunk', ownerId: 'chk_open_pirate_raid', timeSec: 1.4, eventType: 'gate_pair', lane: 0, arg1: 'add_frog:-2:1.1:1:4', arg2: 'spread:1', arg3: '-', arg4: '-', note: '模块:红门扩编vs开局散射+1' },

  // 30. chk_open_temple_curse (5.6s)
  { ownerType: 'chunk', ownerId: 'chk_open_temple_curse', timeSec: 0.3, eventType: 'monsters', lane: 1, arg1: 'sand_mummy', arg2: '2', arg3: '1.08', arg4: '28', note: '模块:神殿木乃伊重盾开场' },
  { ownerType: 'chunk', ownerId: 'chk_open_temple_curse', timeSec: 1.4, eventType: 'gate_pair', lane: 0, arg1: 'rate:-12:1.1:15:52@osc=30', arg2: 'add_frog:2', arg3: '-', arg4: '-', note: '模块:摆动攻速逆转门vs稳健+2蛙' },

  // 31. chk_bamboo_monkeys (5.4s)
  { ownerType: 'chunk', ownerId: 'chk_bamboo_monkeys', timeSec: 0.3, eventType: 'monsters', lane: 0, arg1: 'monkey_imp', arg2: '4', arg3: '1.05', arg4: '22', note: '模块:左道金箍小妖穿插阵' },
  { ownerType: 'chunk', ownerId: 'chk_bamboo_monkeys', timeSec: 0.6, eventType: 'monsters', lane: 1, arg1: 'shroom', arg2: '3', arg3: '1.1', arg4: '26', note: '模块:右道幽晶毒菇协同推进' },

  // 32. chk_volcano_eruption (5.6s)
  { ownerType: 'chunk', ownerId: 'chk_volcano_eruption', timeSec: 0.3, eventType: 'hazard', lane: 1, arg1: 'lava_geyser', arg2: '-', arg3: '-', arg4: '-', note: '模块:右道火山熔岩突喷' },
  { ownerType: 'chunk', ownerId: 'chk_volcano_eruption', timeSec: 0.5, eventType: 'monsters', lane: 0, arg1: 'crab', arg2: '2', arg3: '1.15', arg4: '30', note: '模块:左道重甲蛙封路' },
  { ownerType: 'chunk', ownerId: 'chk_volcano_eruption', timeSec: 1.9, eventType: 'monsters', lane: 1, arg1: 'beetle', arg2: '4', arg3: '1.05', arg4: '22', note: '模块:右道赤红蛙高速追击' },

  // 33. chk_lunar_starship (5.7s)
  { ownerType: 'chunk', ownerId: 'chk_lunar_starship', timeSec: 0.3, eventType: 'monsters', lane: 0, arg1: 'cyber_drone', arg2: '4', arg3: '1.08', arg4: '23', note: '模块:左道母舰机械蛙齐射' },
  { ownerType: 'chunk', ownerId: 'chk_lunar_starship', timeSec: 0.6, eventType: 'monsters', lane: 1, arg1: 'void_cultist', arg2: '3', arg3: '1.08', arg4: '26', note: '模块:右道虚空邪徒分裂压制' },

  // 34. chk_finisher_overdrive (5.5s - late-run high-risk frenzy vs boss slayer)
  { ownerType: 'chunk', ownerId: 'chk_finisher_overdrive', timeSec: 0.6, eventType: 'gate_pair', lane: 0, arg1: 'frenzy:30:1.15:10:55', arg2: 'boss_slayer:45', arg3: '-', arg4: '-', note: '模块:决战前无损狂暴博弈vs魔王破甲' },

  // 35. chk_finisher_legion (5.5s - late-run army-wide hero promotion vs ricochet)
  { ownerType: 'chunk', ownerId: 'chk_finisher_legion', timeSec: 0.6, eventType: 'gate_pair', lane: 0, arg1: 'hero_promote:45', arg2: 'ricochet:1', arg3: '-', arg4: '-', note: '模块:决战前百变军团觉醒vs折跃弹射' },

  // 36. chk_finisher_spread (5.5s - late-run spread barrage vs double pierce)
  { ownerType: 'chunk', ownerId: 'chk_finisher_spread', timeSec: 0.6, eventType: 'gate_pair', lane: 0, arg1: 'spread:1', arg2: 'pierce:2', arg3: '-', arg4: '-', note: '模块:决战前散射弹幕vs双倍贯通穿透' },

  // 37. chk_mid_mech_pierce (5.5s - mid-run bullet mechanic evolution)
  { ownerType: 'chunk', ownerId: 'chk_mid_mech_pierce', timeSec: 0.3, eventType: 'monsters', lane: 0, arg1: 'crab', arg2: '2', arg3: '1.1', arg4: '28', note: '模块:重盾护卫机制分化前哨' },
  { ownerType: 'chunk', ownerId: 'chk_mid_mech_pierce', timeSec: 1.4, eventType: 'gate_pair', lane: 0, arg1: 'pierce:1', arg2: 'ricochet:1', arg3: '-', arg4: '-', note: '模块:中期流派质变贯通穿透vs折跃弹射' },

  // 38. chk_mid_tactical_ult (5.5s - mid-run ultimate charge vs holy shield)
  { ownerType: 'chunk', ownerId: 'chk_mid_tactical_ult', timeSec: 0.3, eventType: 'monsters', lane: 1, arg1: 'beetle', arg2: '4', arg3: '1.05', arg4: '22', note: '模块:高速突袭逼出战术抉择' },
  { ownerType: 'chunk', ownerId: 'chk_mid_tactical_ult', timeSec: 1.4, eventType: 'gate_pair', lane: 0, arg1: 'ult_charge:65', arg2: 'shield:2', arg3: '-', arg4: '-', note: '模块:中期绝技满能充能vs全军圣盾护体' },

  // 39. chk_finisher_slayer (5.5s - late-run shootable boss slayer vs instant meme ult)
  { ownerType: 'chunk', ownerId: 'chk_finisher_slayer', timeSec: 0.6, eventType: 'gate_pair', lane: 0, arg1: 'boss_slayer:25:1.15:10:60', arg2: 'ult_charge:75', arg3: '-', arg4: '-', note: '模块:决战前射击魔王破甲vs绝技瞬间满能' },

  // 40. chk_finisher_awaken (5.5s - late-run ultimate army awakening vs frenzy gamble)
  { ownerType: 'chunk', ownerId: 'chk_finisher_awaken', timeSec: 0.6, eventType: 'gate_pair', lane: 0, arg1: 'hero_promote:50', arg2: 'frenzy:35:1.15:10:60', arg3: '-', arg4: '-', note: '模块:决战前全军百变觉醒vs狂暴终伤博弈' }
];

// All 10 Giant Chapter Chieftain Bosses ordered by signature chapter 1..10
const CHIEFTAIN_RING: readonly BossId[] = [
  'mutant_slime',
  'mutant_glutton',
  'mutant_lava',
  'mutant_anchor',
  'mutant_armor',
  'mutant_mummy',
  'mutant_ape',
  'mutant_shroom',
  'mutant_golem',
  'mutant_starship'
];

const FINISHER_RING: readonly string[] = [
  'chk_finisher_crit',
  'chk_finisher_overdrive',
  'chk_finisher_legion',
  'chk_finisher_spread',
  'chk_finisher_slayer',
  'chk_finisher_awaken'
];

interface ChapterMeta {
  themeId: ThemeId;
  chapterTitle: string;
  midBoss: BossId;
  midGoal: string;
  finaleBoss: BossId;
  finaleGoal: string;
  stageNames: readonly [string, string, string, string, string, string, string, string, string, string];
  openers: readonly [string, string];
  waveChunks: readonly [string, string, string];
  eliteChunk: string;
  lockChunk: string;
  dilemmaChunk: string;
}

const CHAPTERS_2_TO_10: Record<number, ChapterMeta> = {
  2: {
    themeId: 'night_market',
    chapterTitle: '霓虹夜市',
    midBoss: 'dark_angel',
    midGoal: '夜市半章魔王战·再次净化免费升星【天使奶蛙】',
    finaleBoss: 'dark_chef',
    finaleGoal: '二章终极大魔王·净化收编【小当家厨神蛙】',
    stageNames: [
      '夜市灯笼街',
      '爆辣红油巷',
      '铁锅叮当铺',
      '霓虹烧烤摊',
      '血羽夜宴台',
      '财迷淘金市',
      '河豚沸腾锅',
      '重甲食神楼',
      '糖霜桂花坊',
      '暗黑魔厨决战'
    ],
    openers: ['chk_open_red', 'chk_open_osc_red'],
    waveChunks: ['chk_splitter_puffer', 'chk_bamboo_monkeys', 'chk_rush_beetles'],
    eliteChunk: 'chk_barrel_rogue_guard',
    lockChunk: 'chk_lock_mult2',
    dilemmaChunk: 'chk_dilemma_osc_mult'
  },
  3: {
    themeId: 'volcano',
    chapterTitle: '赤焰火山',
    midBoss: 'dark_devil',
    midGoal: '火山半章魔王战·再次净化免费升星【恶魔奶蛙】',
    finaleBoss: 'dark_agent',
    finaleGoal: '三章终极大魔王·净化收编【西装特工蛙】',
    stageNames: [
      '赤焰火山径',
      '熔岩喷泉桥',
      '焦土铁索关',
      '炎流裂谷道',
      '炼狱魔焰坛',
      '流金火晶矿',
      '爆燃硫磺坡',
      '黑曜巨像门',
      '余烬微风坪',
      '半机械特工战'
    ],
    openers: ['chk_open_beetle_blitz', 'chk_open_osc_red'],
    waveChunks: ['chk_hazard_lava', 'chk_volcano_eruption', 'chk_rush_beetles'],
    eliteChunk: 'chk_barrel_rogue_guard',
    lockChunk: 'chk_lock_mult2',
    dilemmaChunk: 'chk_dilemma_osc_mult'
  },
  4: {
    themeId: 'pirate_deck',
    chapterTitle: '怒涛海盗船',
    midBoss: 'dark_wukong',
    midGoal: '怒海半章魔王战·再次净化免费升星【齐天大圣蛙】',
    finaleBoss: 'dark_pirate',
    finaleGoal: '四章终极大魔王·净化收编【海盗船长蛙】',
    stageNames: [
      '怒涛甲板道',
      '独眼接舷战',
      '铁锚重盾舱',
      '狂风桅杆桥',
      '魔猿破浪台',
      '黄金藏宝舱',
      '火炮齐射廊',
      '深海铁桶阵',
      '鸥鸣顺风湾',
      '幽灵黑胡子战'
    ],
    openers: ['chk_open_pirate_raid', 'chk_open_osc_red'],
    waveChunks: ['chk_shield_pirate', 'chk_splitter_puffer', 'chk_bamboo_monkeys'],
    eliteChunk: 'chk_barrel_rogue_guard',
    lockChunk: 'chk_lock_mult2',
    dilemmaChunk: 'chk_dilemma_mult'
  },
  5: {
    themeId: 'cyber',
    chapterTitle: '赛博霓虹城',
    midBoss: 'dark_chef',
    midGoal: '赛博半章魔王战·再次净化免费升星【小当家厨神蛙】',
    finaleBoss: 'dark_wizard',
    finaleGoal: '五章终极大魔王·净化收编【奇葩大法师蛙】',
    stageNames: [
      '霓虹数据街',
      '盲盒全息廊',
      '高压防火墙',
      '量子立交桥',
      '毒汤赛博宴',
      '比特淘金巷',
      '寒晶服务器',
      '重装机械门',
      '霓虹静谧港',
      '死灵大法师战'
    ],
    openers: ['chk_open_drone_salvo', 'chk_open_osc_red'],
    waveChunks: ['chk_splitter_frost', 'chk_lunar_starship', 'chk_shield_pirate'],
    eliteChunk: 'chk_barrel_rogue_guard',
    lockChunk: 'chk_lock_mult2',
    dilemmaChunk: 'chk_cyber_mystery'
  },
  6: {
    themeId: 'temple',
    chapterTitle: '黄金古神殿',
    midBoss: 'dark_agent',
    midGoal: '神殿半章魔王战·再次净化免费升星【西装特工蛙】',
    finaleBoss: 'dark_pharaoh',
    finaleGoal: '六章终极大魔王·净化收编【黄金法老蛙】',
    stageNames: [
      '黄金方尖碑',
      '绷带重盾廊',
      '圣甲虫密道',
      '炽沙祭祀庭',
      '机械狙神殿',
      '法老藏金库',
      '狮身烈焰门',
      '双盾石像阵',
      '绿洲星辉泉',
      '冥界法老决战'
    ],
    openers: ['chk_open_temple_curse', 'chk_open_beetle_blitz'],
    waveChunks: ['chk_shield_mummy', 'chk_volcano_eruption', 'chk_splitter_frost'],
    eliteChunk: 'chk_barrel_rogue_heavy',
    lockChunk: 'chk_lock_mult3',
    dilemmaChunk: 'chk_cyber_mystery'
  },
  7: {
    themeId: 'cloud_bamboo',
    chapterTitle: '云海仙竹林',
    midBoss: 'dark_pirate',
    midGoal: '云海半章魔王战·再次净化免费升星【海盗船长蛙】',
    finaleBoss: 'dark_astro',
    finaleGoal: '七章终极大魔王·净化收编【月球宇航员蛙】',
    stageNames: [
      '云海翠竹栈',
      '换道迷踪林',
      '寒霜剑竹涧',
      '浮空八卦台',
      '幽灵云帆战',
      '仙露金蛙谷',
      '虚空折跃桥',
      '晶甲镇山门',
      '清风听竹轩',
      '奇点宇航决战'
    ],
    openers: ['chk_open_pirate_raid', 'chk_open_drone_salvo'],
    waveChunks: ['chk_bamboo_monkeys', 'chk_hazard_portal', 'chk_splitter_frost'],
    eliteChunk: 'chk_barrel_rogue_guard',
    lockChunk: 'chk_lock_mult3',
    dilemmaChunk: 'chk_dilemma_osc_mult'
  },
  8: {
    themeId: 'mushroom',
    chapterTitle: '幽冥毒菇窟',
    midBoss: 'dark_wizard',
    midGoal: '幽窟半章魔王战·再次净化免费升星【奇葩大法师蛙】',
    finaleBoss: 'dark_mecha',
    finaleGoal: '八章终极大魔王·净化收编【赛博高达蛙】',
    stageNames: [
      '荧光孢子林',
      '虚空分裂窟',
      '紫雾重盾涧',
      '幻影盲盒洞',
      '死灵雷链坛',
      '秘窟淘金泉',
      '冰晶菌丝桥',
      '巨像镇魂殿',
      '微光苔藓洲',
      '暴走高达决战'
    ],
    openers: ['chk_open_temple_curse', 'chk_open_osc_red'],
    waveChunks: ['chk_splitter_void', 'chk_shield_mummy', 'chk_bamboo_monkeys'],
    eliteChunk: 'chk_barrel_rogue_heavy',
    lockChunk: 'chk_lock_mult3',
    dilemmaChunk: 'chk_cyber_mystery'
  },
  9: {
    themeId: 'lunar_base',
    chapterTitle: '月背奇点站',
    midBoss: 'dark_pharaoh',
    midGoal: '月背半章魔王战·再次净化免费升星【黄金法老蛙】',
    finaleBoss: 'dark_astro',
    finaleGoal: '九章终焉魔王战·再次净化荣耀升星【月球宇航员蛙】',
    stageNames: [
      '月背环形山',
      '零重跃迁港',
      '星骸晶甲阵',
      '奇点盲盒舱',
      '金轮星墓战',
      '陨金丰收带',
      '极寒太阳能',
      '重锁电磁门',
      '静海观星台',
      '深空黑洞重临'
    ],
    openers: ['chk_open_drone_salvo', 'chk_open_temple_curse'],
    waveChunks: ['chk_lunar_starship', 'chk_hazard_portal', 'chk_splitter_void'],
    eliteChunk: 'chk_barrel_rogue_heavy',
    lockChunk: 'chk_lock_mult3',
    dilemmaChunk: 'chk_cyber_mystery'
  },
  10: {
    themeId: 'mecha_citadel',
    chapterTitle: '终焉机甲城',
    midBoss: 'dark_wukong',
    midGoal: '终章半程魔王战·再次净化荣耀升星【齐天大圣蛙】',
    finaleBoss: 'dark_mecha',
    finaleGoal: '百关终焉大魔王·讨伐暴走赤红高达蛙全军荣耀加冕',
    stageNames: [
      '终焉钢铁门',
      '熔核折跃廊',
      '重盾泰坦道',
      '超载量子桥',
      '魔猿前哨战',
      '皇家金库劫',
      '虚空裂变炉',
      '三重铁锁关',
      '黎明整备港',
      '百变终焉母舰'
    ],
    openers: ['chk_open_beetle_blitz', 'chk_open_drone_salvo'],
    waveChunks: ['chk_lunar_starship', 'chk_volcano_eruption', 'chk_hazard_portal'],
    eliteChunk: 'chk_barrel_rogue_heavy',
    lockChunk: 'chk_lock_mult3',
    dilemmaChunk: 'chk_cyber_mystery'
  }
};

function buildChunkSequenceForChapterStage(ch: number, k: number): { chunks: string[]; goal: string } {
  const meta = CHAPTERS_2_TO_10[ch];
  const [openA, openB] = meta.openers;
  const [w0, w1, w2] = meta.waveChunks;
  const finisher = FINISHER_RING[(ch * 3 + k) % FINISHER_RING.length];
  const altBarrel = (ch + k) % 2 === 0 ? 'chk_guard_barrel_spread' : 'chk_guard_barrel_hero';
  const midMech = (ch + k) % 2 === 0 ? 'chk_mid_mech_pierce' : 'chk_mid_tactical_ult';

  switch (k) {
    case 1:
      return {
        chunks: [openA, w0, altBarrel, 'chk_dilemma_hero_vs_atk', 'chk_dilemma_mult', finisher],
        goal: `${meta.chapterTitle}开篇首领战·迎击章节巨型头目与特色敌群`
      };
    case 2:
      return {
        chunks: [openB, w0, meta.eliteChunk, midMech, w1, 'chk_guard_barrel_hero', finisher],
        goal: `${meta.chapterTitle}战术推进·流派机制门与肉鸽三选一博弈`
      };
    case 3:
      return {
        chunks: [openB, w1, meta.eliteChunk, meta.lockChunk, w0, 'chk_guard_barrel_spread', finisher],
        goal: `${meta.chapterTitle}高压战力检定·破开装甲锁链倍增门`
      };
    case 4:
      return {
        chunks: [openA, w2, 'chk_guard_barrel_hero', midMech, w0, 'chk_dilemma_osc_mult', finisher],
        goal: `${meta.chapterTitle}双线机动检定·流派质变与灵活走位`
      };
    case 5:
      return {
        chunks: [openB, w0, meta.eliteChunk, 'chk_dilemma_hero_vs_atk', w1, meta.lockChunk, 'chk_guard_barrel_hero', finisher],
        goal: meta.midGoal
      };
    case 6:
      return {
        chunks: [
          ch % 2 === 0 ? 'chk_open_rate' : openA,
          'chk_treasure_rush',
          meta.waveChunks[ch % 3],
          'chk_bonus_gold',
          altBarrel,
          ch % 3 === 0 ? 'chk_dilemma_osc_mult' : 'chk_dilemma_mult',
          finisher
        ],
        goal: `${meta.chapterTitle}狂欢淘金爽关·偷金财迷蛙喷泉爆币1.35倍赏金`
      };
    case 7:
      return {
        chunks: [openB, w1, meta.dilemmaChunk, meta.eliteChunk, w2, midMech, finisher],
        goal: `${meta.chapterTitle}进阶战术博弈·盲盒门与机制流派拉扯`
      };
    case 8:
      return {
        chunks: [openA, w0, 'chk_shield_mummy', midMech, meta.lockChunk, w1, altBarrel, finisher],
        goal: `${meta.chapterTitle}决战前重装防线·穿透破盾与锁链门大考`
      };
    case 9:
      return {
        chunks: [
          ch % 2 === 1 ? 'chk_open_rate' : openB,
          'chk_bonus_gold',
          meta.waveChunks[(ch + 1) % 3],
          ch % 2 === 0 ? 'chk_swarm_dual' : 'chk_bamboo_monkeys',
          altBarrel,
          meta.dilemmaChunk,
          finisher
        ],
        goal: `${meta.chapterTitle}终战前解压爽关·高密割草蓄力冲刺关底魔王`
      };
    case 10:
    default:
      return {
        chunks: [openB, w0, meta.eliteChunk, midMech, w2, meta.lockChunk, 'chk_guard_barrel_hero', finisher],
        goal: meta.finaleGoal
      };
  }
}

function generateAll100Stages(): { stages: StageRow[]; events: RawEventRow[] } {
  // Chapter 1: 10 distinct bosses across S1..S10, calibrated tightly to 100 -> 1,050 power & genuine tactical challenge!
  const stages: StageRow[] = [
    {
      id: 1,
      name: '第1关·荷塘初遇',
      designGoal: '新手首战·红门逆转教学与金色天使蛙试用桶',
      tierTag: 'normal',
      recPower: 100,
      clearBonus: 38,
      firstBonus: 65,
      duration: 38,
      hpScale: 1.25,
      bossId: 'mutant_slime',
      bossHp: 3600,
      summonHp: 52,
      themeId: 'lilypad',
      chunkSequence: ''
    },
    {
      id: 2,
      name: '第2关·堕羽圣莲台',
      designGoal: '首战黑化大魔王·净化解锁【天使奶蛙】',
      tierTag: 'tactical',
      recPower: 165,
      clearBonus: 48,
      firstBonus: 95,
      duration: 40,
      hpScale: 1.65,
      bossId: 'dark_angel',
      bossHp: 6600,
      summonHp: 69,
      themeId: 'lilypad',
      chunkSequence: ''
    },
    {
      id: 3,
      name: '第3关·迷雾紫菇洲',
      designGoal: '验证天使圣羽战力·抢夺金色恶魔蛙试用木桶',
      tierTag: 'normal',
      recPower: 235,
      clearBonus: 58,
      firstBonus: 88,
      duration: 42,
      hpScale: 2.1,
      bossId: 'mutant_shroom',
      bossHp: 9400,
      summonHp: 88,
      themeId: 'lilypad',
      chunkSequence: ''
    },
    {
      id: 4,
      name: '第4关·铁桶拦江坝',
      designGoal: '初见巨螯铁盾蛙正面盾与横移摆动红门破锁教学',
      tierTag: 'tactical',
      recPower: 315,
      clearBonus: 72,
      firstBonus: 108,
      duration: 43,
      hpScale: 2.55,
      bossId: 'mutant_armor',
      bossHp: 12400,
      summonHp: 107,
      themeId: 'lilypad',
      chunkSequence: ''
    },
    {
      id: 5,
      name: '第5关·赤焰恶魔滩',
      designGoal: '半章黑化魔王大考·净化解锁【恶魔奶蛙】',
      tierTag: 'hard',
      recPower: 410,
      clearBonus: 95,
      firstBonus: 165,
      duration: 45,
      hpScale: 3.1,
      bossId: 'dark_devil',
      bossHp: 16000,
      summonHp: 130,
      themeId: 'lilypad',
      chunkSequence: ''
    },
    {
      id: 6,
      name: '第6关·花果微风溪',
      designGoal: '解压爆币爽关·体验金色齐天大圣蛙试用木桶',
      tierTag: 'relief',
      recPower: 450,
      clearBonus: 120,
      firstBonus: 165,
      duration: 42,
      hpScale: 3.25,
      bossId: 'mutant_ape',
      bossHp: 15800,
      summonHp: 136,
      themeId: 'lilypad',
      chunkSequence: 'chk_open_rate;chk_bonus_gold;chk_trial_wukong;chk_swarm_dual;chk_dilemma_mult;chk_finisher_crit'
    },
    {
      id: 7,
      name: '第7关·暴食荷叶锅',
      designGoal: '双头连体火蛙分裂初见·讨伐双头饕餮连体蛙王',
      tierTag: 'tactical',
      recPower: 560,
      clearBonus: 115,
      firstBonus: 160,
      duration: 45,
      hpScale: 3.95,
      bossId: 'mutant_glutton',
      bossHp: 19600,
      summonHp: 166,
      themeId: 'lilypad',
      chunkSequence:
        'chk_open_red;chk_splitter_puffer;chk_guard_barrel_spread;chk_mid_mech_pierce;chk_dilemma_osc_mult;chk_guard_barrel_hero;chk_finisher_slayer'
    },
    {
      id: 8,
      name: '第8关·狂犬芦苇荡',
      designGoal: '狂暴恶犬猎手奶蛙突袭·重盾防线与装甲锁链×2倍增门检定',
      tierTag: 'hard',
      recPower: 690,
      clearBonus: 132,
      firstBonus: 185,
      duration: 46,
      hpScale: 4.75,
      bossId: 'mutant_lava',
      bossHp: 24200,
      summonHp: 200,
      themeId: 'lilypad',
      chunkSequence:
        'chk_open_osc_red;chk_rush_beetles;chk_barrel_rogue_guard;chk_mid_tactical_ult;chk_lock_mult2;chk_guard_barrel_spread;chk_finisher_legion'
    },
    {
      id: 9,
      name: '第9关·铁锚淘金湾',
      designGoal: '一章决战前淘金爽关·四足背金财迷蛙狂欢蓄力',
      tierTag: 'relief',
      recPower: 660,
      clearBonus: 148,
      firstBonus: 205,
      duration: 44,
      hpScale: 4.55,
      bossId: 'mutant_anchor',
      bossHp: 22200,
      summonHp: 191,
      themeId: 'lilypad',
      chunkSequence: 'chk_open_rate;chk_treasure_rush;chk_guard_barrel_spread;chk_swarm_dual;chk_dilemma_mult;chk_finisher_spread'
    },
    {
      id: 10,
      name: '第10关·魔猿大圣崖',
      designGoal: '一章终极大魔王·净化收编【齐天大圣蛙】',
      tierTag: 'super_hard',
      recPower: 1050,
      clearBonus: 170,
      firstBonus: 290,
      duration: 48,
      hpScale: 6.8,
      bossId: 'dark_wukong',
      bossHp: 44000,
      summonHp: 286,
      themeId: 'lilypad',
      chunkSequence:
        'chk_open_osc_red;chk_rush_beetles;chk_guard_barrel_hero;chk_splitter_puffer;chk_mid_mech_pierce;chk_lock_mult2;chk_guard_barrel_spread;chk_finisher_awaken'
    }
  ];

  // v4.1 De-Bloated High-Challenge Chapter Finale Anchors (Ch.1 S10 .. Ch.10 S100):
  // Aligned with permanent upgrade & ★10 hero mastery curves (S100 recPower=31,500 <= 35,000, bossHp=495,000 <= 500,000)
  const FINALE_REC = [1050, 2150, 3700, 5800, 8600, 11900, 15600, 19800, 25200, 31500];
  const FINALE_HP = [6.8, 12.6, 20.2, 30.0, 42.5, 58.0, 76.5, 98.0, 122.0, 148.0];
  const FINALE_BOSS = [44000, 76000, 118000, 165000, 218000, 272000, 324000, 375000, 435000, 495000];

  const sawtooth: readonly { k: number; tier: StageTier; tau: number; beta: number; regIdx?: number }[] = [
    { k: 1, tier: 'normal', tau: 0.92, beta: 0.94, regIdx: 0 },
    { k: 2, tier: 'tactical', tau: 0.98, beta: 1.0, regIdx: 1 },
    { k: 3, tier: 'hard', tau: 1.1, beta: 1.1, regIdx: 2 },
    { k: 4, tier: 'tactical', tau: 1.0, beta: 1.02, regIdx: 3 },
    { k: 5, tier: 'hard', tau: 1.14, beta: 1.2 },
    { k: 6, tier: 'relief', tau: 0.85, beta: 0.88, regIdx: 4 },
    { k: 7, tier: 'tactical', tau: 1.03, beta: 1.05, regIdx: 5 },
    { k: 8, tier: 'hard', tau: 1.15, beta: 1.15, regIdx: 6 },
    { k: 9, tier: 'relief', tau: 0.87, beta: 0.9, regIdx: 7 },
    { k: 10, tier: 'super_hard', tau: 1.2, beta: 1.28 }
  ];

  const peakTau = 1.2;
  const peakBeta = 1.28;

  for (let ch = 2; ch <= 10; ch++) {
    const meta = CHAPTERS_2_TO_10[ch];
    const prevBaseRec = FINALE_REC[ch - 2] / peakTau;
    const nextBaseRec = FINALE_REC[ch - 1] / peakTau;
    const prevBaseHp = FINALE_HP[ch - 2] / peakTau;
    const nextBaseHp = FINALE_HP[ch - 1] / peakTau;
    const prevBaseBoss = FINALE_BOSS[ch - 2] / peakBeta;
    const nextBaseBoss = FINALE_BOSS[ch - 1] / peakBeta;

    // 8 distinct Chieftain Bosses rotated starting at this chapter's signature Chieftain (index ch - 1)
    const chapterChieftains: BossId[] = [];
    for (let j = 0; j < 8; j++) {
      chapterChieftains.push(CHIEFTAIN_RING[(ch - 1 + j) % CHIEFTAIN_RING.length]);
    }

    for (let k = 1; k <= 10; k++) {
      const stageId = (ch - 1) * 10 + k;
      const frac = k / 10;
      const curRec = prevBaseRec * Math.pow(nextBaseRec / prevBaseRec, frac);
      const curHp = prevBaseHp * Math.pow(nextBaseHp / prevBaseHp, frac);
      const curBoss = prevBaseBoss * Math.pow(nextBaseBoss / prevBaseBoss, frac);

      const sw = sawtooth[k - 1];
      const recPower = k === 10 ? FINALE_REC[ch - 1] : Math.round((curRec * sw.tau) / 10) * 10;
      const hpScale = k === 10 ? FINALE_HP[ch - 1] : Number((curHp * sw.tau).toFixed(2));
      const bossHp = k === 10 ? FINALE_BOSS[ch - 1] : Math.round((curBoss * sw.beta) / 100) * 100;
      const summonHp = Math.round(42 * hpScale);

      const bossId: BossId =
        k === 5 ? meta.midBoss : k === 10 ? meta.finaleBoss : chapterChieftains[sw.regIdx ?? 0];

      // Tightly calibrated economy curve: straight S1->S100 rushing leaves ~25%-35% coin shortfall at chapter walls,
      // making repeatable Gold Rush (stageId 9001..9010, 2.8x mid-stage clearBonus) genuinely purposeful & rewarding!
      const t = (stageId - 10) / 90;
      let clearBonus = Math.round((170 * Math.pow(2350 / 170, Math.pow(t, 0.98))) / 10) * 10;
      if (k === 6) {
        clearBonus = Math.round((clearBonus * 1.3) / 10) * 10;
      }
      const firstBonus = Math.round((clearBonus * (k === 5 || k === 10 ? 1.65 : 1.18)) / 10) * 10;

      const { chunks, goal } = buildChunkSequenceForChapterStage(ch, k);
      const totalChunkSec = chunks.reduce((acc, cid) => {
        const dur = CHUNK_DURATIONS[cid];
        if (!dur) throw new Error(`Unknown chunkId '${cid}' in stage ${stageId}`);
        return acc + dur;
      }, 0.2);

      const duration = Math.max(41, Math.ceil(totalChunkSec + 5.0));

      stages.push({
        id: stageId,
        name: `第${stageId}关·${meta.stageNames[k - 1]}`,
        designGoal: goal,
        tierTag: sw.tier,
        recPower,
        clearBonus,
        firstBonus,
        duration,
        hpScale,
        bossId,
        bossHp,
        summonHp,
        themeId: meta.themeId,
        volumeId: 1,
        affix: 'none',
        chunkSequence: chunks.join(';')
      });
    }
  }

  // ============================================================================
  // v5.0 Volume 2 (Ch.11..20, S101..S200 · 深渊异界) & Volume 3 (Ch.21..30, S201..S300 · 星海终焉)
  // ============================================================================
  const VOL2_3_CHAPTERS: readonly {
    ch: number;
    vol: 2 | 3;
    title: string;
    themeId: ThemeId;
    affix: StageAffix;
    midBoss: BossId;
    finaleBoss: BossId;
    finaleGoal: string;
  }[] = [
    // Volume 2: 深渊异界 (Ch.11..20, S101..S200)
    { ch: 11, vol: 2, title: '深渊冻土', themeId: 'lilypad', affix: 'frost_wind', midBoss: 'dark_angel', finaleBoss: 'dark_devil', finaleGoal: '二卷开篇异界三阶段魔王·寒霜破防试炼' },
    { ch: 12, vol: 2, title: '血月夜市', themeId: 'night_market', affix: 'frenzy_tide', midBoss: 'dark_chef', finaleBoss: 'dark_wukong', finaleGoal: '血月魔猿三阶段狂潮·破盾斩杀检定' },
    { ch: 13, vol: 2, title: '灭世熔炉', themeId: 'volcano', affix: 'shadow_rift', midBoss: 'dark_agent', finaleBoss: 'dark_pirate', finaleGoal: '熔炉深海幽灵船长·三阶段铁壁护卫战' },
    { ch: 14, vol: 2, title: '幽灵船墓', themeId: 'pirate_deck', affix: 'grav_pulse', midBoss: 'dark_devil', finaleBoss: 'dark_wizard', finaleGoal: '幽灵船墓死灵法师·三阶段追踪蜂群阵' },
    { ch: 15, vol: 2, title: '霓虹废都', themeId: 'cyber', affix: 'shadow_rift', midBoss: 'dark_wukong', finaleBoss: 'dark_agent', finaleGoal: '二卷半程大考·半机械特工三阶段死光阵' },
    { ch: 16, vol: 2, title: '黑沙神殿', themeId: 'temple', affix: 'frost_wind', midBoss: 'dark_pirate', finaleBoss: 'dark_pharaoh', finaleGoal: '黑沙冥界法老·三阶段奇点重力破防' },
    { ch: 17, vol: 2, title: '修罗竹海', themeId: 'cloud_bamboo', affix: 'frenzy_tide', midBoss: 'dark_wizard', finaleBoss: 'dark_astro', finaleGoal: '修罗深空宇航蛙·三阶段引力黑洞决战' },
    { ch: 18, vol: 2, title: '紫毒渊薮', themeId: 'mushroom', affix: 'shadow_rift', midBoss: 'dark_pharaoh', finaleBoss: 'dark_mecha', finaleGoal: '紫毒赤红高达·三阶段旋转十字激光大考' },
    { ch: 19, vol: 2, title: '暗月穹顶', themeId: 'lunar_base', affix: 'grav_pulse', midBoss: 'dark_astro', finaleBoss: 'mutant_starship', finaleGoal: '暗月歼星母舰·三阶段全弹幕破盾前哨战' },
    { ch: 20, vol: 2, title: '黑龙圣殿', themeId: 'mecha_citadel', affix: 'shadow_rift', midBoss: 'dark_mecha', finaleBoss: 'dark_abyss_dragon', finaleGoal: '第二卷大结局·击败深渊灭世黑龙皇净化【深渊龙皇奶蛙】' },
    // Volume 3: 星海终焉 (Ch.21..30, S201..S300)
    { ch: 21, vol: 3, title: '星海前哨', themeId: 'lunar_base', affix: 'grav_pulse', midBoss: 'dark_wukong', finaleBoss: 'dark_chef', finaleGoal: '三卷星海开篇·全员三阶段魔王高阶博弈' },
    { ch: 22, vol: 3, title: '量子霓虹带', themeId: 'cyber', affix: 'frenzy_tide', midBoss: 'dark_agent', finaleBoss: 'dark_pirate', finaleGoal: '量子霓虹带·极限走位与超武爆发大考' },
    { ch: 23, vol: 3, title: '红巨星熔核', themeId: 'volcano', affix: 'shadow_rift', midBoss: 'dark_devil', finaleBoss: 'dark_wizard', finaleGoal: '红巨星死灵魔潮·三阶段破防护盾速攻' },
    { ch: 24, vol: 3, title: '虚空舰队', themeId: 'pirate_deck', affix: 'frost_wind', midBoss: 'dark_pirate', finaleBoss: 'dark_pharaoh', finaleGoal: '虚空冥界神舰·三阶段奇点重力突围' },
    { ch: 25, vol: 3, title: '超频矩阵', themeId: 'mecha_citadel', affix: 'frenzy_tide', midBoss: 'dark_pharaoh', finaleBoss: 'dark_mecha', finaleGoal: '三卷半程大考·终焉赤红高达极限三阶段' },
    { ch: 26, vol: 3, title: '星尘金字塔', themeId: 'temple', affix: 'grav_pulse', midBoss: 'dark_wizard', finaleBoss: 'dark_astro', finaleGoal: '星尘黑洞圣殿·三阶段引力奇点破防战' },
    { ch: 27, vol: 3, title: '天宫仙境', themeId: 'cloud_bamboo', affix: 'frost_wind', midBoss: 'dark_astro', finaleBoss: 'dark_wukong', finaleGoal: '天宫六耳魔猿·三阶段神通铁壁对决' },
    { ch: 28, vol: 3, title: '星云菌域', themeId: 'mushroom', affix: 'shadow_rift', midBoss: 'dark_mecha', finaleBoss: 'dark_abyss_dragon', finaleGoal: '星云黑龙复燃·三阶段灭世龙息终极试炼' },
    { ch: 29, vol: 3, title: '奇点视界', themeId: 'lunar_base', affix: 'grav_pulse', midBoss: 'dark_abyss_dragon', finaleBoss: 'mutant_starship', finaleGoal: '终战前夕·突破歼星母舰直抵创世神殿' },
    { ch: 30, vol: 3, title: '创世神殿', themeId: 'mecha_citadel', affix: 'shadow_rift', midBoss: 'dark_abyss_dragon', finaleBoss: 'dark_cosmos_god', finaleGoal: '300关星海终焉大结局·净化暗星神解锁全能【星海创世奶蛙】' }
  ];

  // Smooth, readable Volume 2 (Ch.11-20) & Volume 3 (Ch.21-30) anchors (kept within K/M readable bounds!)
  const VOL23_FINALE_REC = [
    // Ch.11..20 -> 36K .. 128K
    37500, 44500, 52500, 61500, 71500, 82000, 93000, 104500, 116000, 128000,
    // Ch.21..30 -> 145K .. 380K
    146000, 166000, 188000, 212000, 238000, 265000, 293000, 322000, 351000, 380000
  ];
  const VOL23_FINALE_HP = [
    // Ch.11..20 -> 165 .. 415
    168, 190, 214, 240, 268, 296, 325, 355, 385, 415,
    // Ch.21..30 -> 455 .. 960
    458, 505, 555, 608, 664, 722, 780, 840, 900, 960
  ];
  const VOL23_FINALE_BOSS = [
    // Ch.11..20 -> 560K .. 1.95M
    575000, 675000, 790000, 920000, 1065000, 1220000, 1390000, 1570000, 1755000, 1950000,
    // Ch.21..30 -> 2.2M .. 5.8M
    2220000, 2520000, 2850000, 3200000, 3580000, 3980000, 4410000, 4860000, 5320000, 5800000
  ];

  const EXTRA_OPENERS = ['chk_open_osc_red', 'chk_open_beetle_blitz', 'chk_open_drone_salvo', 'chk_open_pirate_raid', 'chk_open_temple_curse'];
  const EXTRA_WAVES = ['chk_lunar_starship', 'chk_volcano_eruption', 'chk_hazard_portal', 'chk_splitter_void', 'chk_shield_mummy', 'chk_bamboo_monkeys', 'chk_hazard_lava', 'chk_splitter_frost'];
  const EXTRA_FINISHERS = ['chk_finisher_awaken', 'chk_finisher_slayer', 'chk_finisher_overdrive', 'chk_finisher_legion', 'chk_finisher_spread', 'chk_finisher_crit'];

  for (let idx = 0; idx < VOL2_3_CHAPTERS.length; idx++) {
    const cm = VOL2_3_CHAPTERS[idx];
    const ch = cm.ch;
    const prevRec = idx === 0 ? FINALE_REC[9] : VOL23_FINALE_REC[idx - 1];
    const nextRec = VOL23_FINALE_REC[idx];
    const prevHp = idx === 0 ? FINALE_HP[9] : VOL23_FINALE_HP[idx - 1];
    const nextHp = VOL23_FINALE_HP[idx];
    const prevBoss = idx === 0 ? FINALE_BOSS[9] : VOL23_FINALE_BOSS[idx - 1];
    const nextBoss = VOL23_FINALE_BOSS[idx];

    const prevBaseRec = prevRec / peakTau;
    const nextBaseRec = nextRec / peakTau;
    const prevBaseHp = prevHp / peakTau;
    const nextBaseHp = nextHp / peakTau;
    const prevBaseBoss = prevBoss / peakBeta;
    const nextBaseBoss = nextBoss / peakBeta;

    const chapterChieftains: BossId[] = [];
    for (let j = 0; j < 8; j++) {
      chapterChieftains.push(CHIEFTAIN_RING[(ch * 3 + j) % CHIEFTAIN_RING.length]);
    }

    for (let k = 1; k <= 10; k++) {
      const stageId = (ch - 1) * 10 + k;
      const frac = k / 10;
      const curRec = prevBaseRec * Math.pow(nextBaseRec / prevBaseRec, frac);
      const curHp = prevBaseHp * Math.pow(nextBaseHp / prevBaseHp, frac);
      const curBoss = prevBaseBoss * Math.pow(nextBaseBoss / prevBaseBoss, frac);

      const sw = sawtooth[k - 1];
      const recPower = k === 10 ? nextRec : Math.round((curRec * sw.tau) / 100) * 100;
      const hpScale = k === 10 ? nextHp : Number((curHp * sw.tau).toFixed(2));
      const bossHp = k === 10 ? nextBoss : Math.round((curBoss * sw.beta) / 1000) * 1000;
      const summonHp = Math.round(42 * hpScale);

      let bossId: BossId =
        k === 5 ? cm.midBoss : k === 10 ? cm.finaleBoss : chapterChieftains[sw.regIdx ?? 0];
      // Strict anti-repeat guard against previous 2 stages across chapter boundaries!
      const prev1 = stages[stages.length - 1]?.bossId;
      const prev2 = stages[stages.length - 2]?.bossId;
      if (bossId === prev1 || bossId === prev2) {
        for (const cand of CHIEFTAIN_RING) {
          if (cand !== prev1 && cand !== prev2 && cand !== cm.midBoss && cand !== cm.finaleBoss) {
            bossId = cand;
            break;
          }
        }
      }

      const t = (stageId - 100) / 200; // 0..1 across S101..S300
      let clearBonus = Math.round((2350 * Math.pow(26000 / 2350, Math.pow(t, 0.96))) / 10) * 10;
      if (k === 6) clearBonus = Math.round((clearBonus * 1.3) / 10) * 10;
      const firstBonus = Math.round((clearBonus * (k === 5 || k === 10 ? 1.65 : 1.18)) / 10) * 10;

      // Distinct deterministic 7-8 chunk mix per stage (guaranteed unique against prev stage!)
      const op = EXTRA_OPENERS[(ch * 2 + k) % EXTRA_OPENERS.length];
      const wA = EXTRA_WAVES[(ch * 3 + k) % EXTRA_WAVES.length];
      const wB = EXTRA_WAVES[(ch * 5 + k + 2) % EXTRA_WAVES.length];
      const wC = EXTRA_WAVES[(ch * 7 + k + 4) % EXTRA_WAVES.length];
      const midMech = (ch + k) % 2 === 0 ? 'chk_mid_mech_pierce' : 'chk_mid_tactical_ult';
      const lockCk = k === 3 || k === 5 || k === 8 || k === 10 ? 'chk_lock_mult3' : 'chk_dilemma_osc_mult';
      const barCk = k === 6 || k === 9 ? 'chk_treasure_rush' : k % 2 === 0 ? 'chk_barrel_rogue_heavy' : 'chk_guard_barrel_hero';
      const fin = EXTRA_FINISHERS[(ch * 4 + k) % EXTRA_FINISHERS.length];
      const chunks =
        k === 5 || k === 10
          ? [op, wA, 'chk_barrel_rogue_heavy', midMech, wB, lockCk, 'chk_guard_barrel_spread', fin]
          : [op, wA, barCk, midMech, wB, lockCk, wC, fin];

      const totalChunkSec = chunks.reduce((acc, cid) => acc + (CHUNK_DURATIONS[cid] || 5.6), 0.2);
      const duration = Math.max(44, Math.ceil(totalChunkSec + 5.0));

      const stageSuffix =
        k === 5 ? '半章魔窟' : k === 6 ? '星金秘库' : k === 9 ? '决战前哨' : k === 10 ? '终焉王座' : `第${k}阵地`;
      const goal =
        k === 10
          ? cm.finaleGoal
          : k === 5
            ? `${cm.title}半章三阶段魔王大考`
            : `${cm.title}异界推进·高能波次与流派词缀博弈`;

      stages.push({
        id: stageId,
        name: `第${stageId}关·${cm.title}${stageSuffix}`,
        designGoal: goal,
        tierTag: sw.tier,
        recPower,
        clearBonus,
        firstBonus,
        duration,
        hpScale,
        bossId,
        bossHp,
        summonHp,
        themeId: cm.themeId,
        volumeId: cm.vol,
        affix: k === 6 || k === 9 ? 'none' : cm.affix,
        chunkSequence: chunks.join(';')
      });
    }
  }

  const events: RawEventRow[] = [...DIRECT_STAGE_EVENTS, ...CHUNK_EVENTS];

  // Built-in deterministic invariant verification:
  // 1. Every stage 1..100 must have all event timeSec < stage.duration - 2.0
  // 2. Zero stray commas in any string cell
  // 3. STRICT ANTI-REPETITION INVARIANT: stage[s].bossId !== stage[s-1].bossId && stage[s].bossId !== stage[s-2].bossId
  // 4. All 20 Bosses appear in the 100-stage campaign
  // 5. Consecutive & global chunkSequence uniqueness across all modular stages (S6..S100)
  const chunkEventMap: Record<string, RawEventRow[]> = {};
  for (const ev of CHUNK_EVENTS) {
    if (!chunkEventMap[ev.ownerId]) chunkEventMap[ev.ownerId] = [];
    chunkEventMap[ev.ownerId].push(ev);
  }
  const directEventMap: Record<string, RawEventRow[]> = {};
  for (const ev of DIRECT_STAGE_EVENTS) {
    if (!directEventMap[ev.ownerId]) directEventMap[ev.ownerId] = [];
    directEventMap[ev.ownerId].push(ev);
  }

  const seenBosses = new Set<BossId>();
  const seenChunkSeqs = new Map<string, number>();

  for (let i = 0; i < stages.length; i++) {
    const stg = stages[i];
    seenBosses.add(stg.bossId);

    if (i >= 1 && stg.bossId === stages[i - 1].bossId) {
      throw new Error(`Boss anti-repeat violation at Stage ${stg.id}: matches Stage ${stages[i - 1].id} (${stg.bossId})`);
    }
    if (i >= 2 && stg.bossId === stages[i - 2].bossId) {
      throw new Error(`Boss anti-repeat violation at Stage ${stg.id}: matches Stage ${stages[i - 2].id} (${stg.bossId})`);
    }

    if (stg.chunkSequence) {
      if (i >= 1 && stg.chunkSequence === stages[i - 1].chunkSequence) {
        throw new Error(`Consecutive chunkSequence repeat at Stage ${stg.id}`);
      }
      if (stg.id <= 100) {
        const prevStageWithSeq = seenChunkSeqs.get(stg.chunkSequence);
        if (prevStageWithSeq !== undefined) {
          throw new Error(`Duplicate chunkSequence between Stage ${prevStageWithSeq} and Stage ${stg.id}`);
        }
        seenChunkSeqs.set(stg.chunkSequence, stg.id);
      }
    }

    if (stg.name.includes(',') || stg.designGoal.includes(',')) {
      throw new Error(`Stage ${stg.id} contains forbidden comma in name/designGoal`);
    }
    let maxEvTime = 0;
    if (stg.chunkSequence) {
      let cursor = 0.2;
      for (const cid of stg.chunkSequence.split(';')) {
        const cEvs = chunkEventMap[cid];
        if (!cEvs || cEvs.length === 0) {
          throw new Error(`Stage ${stg.id} references chunk '${cid}' with no events`);
        }
        for (const ce of cEvs) {
          maxEvTime = Math.max(maxEvTime, cursor + ce.timeSec);
        }
        cursor += CHUNK_DURATIONS[cid];
      }
    } else {
      const dEvs = directEventMap[String(stg.id)] || [];
      if (dEvs.length === 0) throw new Error(`Stage ${stg.id} has no direct events`);
      for (const de of dEvs) {
        maxEvTime = Math.max(maxEvTime, de.timeSec);
      }
    }
    if (!(maxEvTime < stg.duration - 2.0)) {
      throw new Error(
        `Stage ${stg.id} event timeSec (${maxEvTime.toFixed(2)}s) violates < duration - 2.0 (${(stg.duration - 2.0).toFixed(2)}s)`
      );
    }
  }

  for (const bid of BossIdSchema.options) {
    if (!seenBosses.has(bid)) {
      throw new Error(`Boss '${bid}' never appears in the 100-stage campaign!`);
    }
  }

  for (const ev of events) {
    if (ev.note.includes(',') || ev.arg4.includes(',')) {
      throw new Error(`Event ${ev.ownerType}:${ev.ownerId} contains forbidden comma in arg4/note`);
    }
  }

  return { stages, events };
}

function main(): void {
  const root = process.cwd();
  const cfgDir = path.join(root, 'configs');
  const { stages, events } = generateAll100Stages();

  const stageHeader =
    'id,name,designGoal,tierTag,recPower,clearBonus,firstBonus,duration,hpScale,bossId,bossHp,summonHp,themeId,volumeId,affix,chunkSequence';
  const stageLines = [
    stageHeader,
    ...stages.map((s) =>
      [
        s.id,
        s.name,
        s.designGoal,
        s.tierTag,
        s.recPower,
        s.clearBonus,
        s.firstBonus,
        s.duration,
        s.hpScale.toFixed(2),
        s.bossId,
        s.bossHp,
        s.summonHp,
        s.themeId,
        s.volumeId ?? 1,
        s.affix ?? 'none',
        s.chunkSequence
      ].join(',')
    )
  ];

  const eventHeader = 'ownerType,ownerId,timeSec,eventType,lane,arg1,arg2,arg3,arg4,note';
  const eventLines = [
    eventHeader,
    ...events.map((e) =>
      [
        e.ownerType,
        e.ownerId,
        e.timeSec.toFixed(1),
        e.eventType,
        e.lane,
        e.arg1,
        e.arg2,
        e.arg3,
        e.arg4,
        e.note
      ].join(',')
    )
  ];

  const stagesOut = path.join(cfgDir, 'stages.csv');
  const eventsOut = path.join(cfgDir, 'stage_events.csv');
  fs.writeFileSync(stagesOut, stageLines.join('\n') + '\n', 'utf-8');
  fs.writeFileSync(eventsOut, eventLines.join('\n') + '\n', 'utf-8');

  // Compute minimum repeat gap across all 100 stages for telemetry proof
  let minBossGap = Infinity;
  const lastSeenBoss = new Map<BossId, number>();
  for (const s of stages) {
    const prev = lastSeenBoss.get(s.bossId);
    if (prev !== undefined) {
      minBossGap = Math.min(minBossGap, s.id - prev);
    }
    lastSeenBoss.set(s.bossId, s.id);
  }

  const milestones = [1, 2, 5, 10, 50, 100, 150, 200, 250, 300];
  console.log(`✅ [Generate300Stages] Wrote ${stages.length} stages (3 Volumes x 30 Chapters) -> ${stagesOut}`);
  console.log(`✅ [Generate300Stages] Wrote ${events.length} raw events -> ${eventsOut}`);
  console.log(
    `✅ [AntiRepeatGuard] All ${lastSeenBoss.size}/${BossIdSchema.options.length} Bosses active | Min Boss repeat gap = ${minBossGap} stages (>= 3 required)`
  );
  for (const m of milestones) {
    const s = stages[m - 1];
    console.log(
      `   S${String(s.id).padEnd(3)} | ${s.name.padEnd(14)} | tier=${s.tierTag.padEnd(10)} | recPower=${String(s.recPower).padStart(6)} | hpScale=${s.hpScale.toFixed(2).padStart(6)} | boss=${s.bossId.padEnd(15)} | bossHp=${String(s.bossHp).padStart(7)} | bonus=${s.clearBonus}/${s.firstBonus}`
    );
  }
}

main();
