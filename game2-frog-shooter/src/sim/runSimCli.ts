import { simulateStageRun, SimPolicy } from './balanceSimulator';
import { createDefaultSave, GameStore } from '../store/GameStore';
import { SaveState } from '../types';

function makeSave(overrides: {
  atk?: number;
  squad?: number;
  rate?: number;
  devil?: number;
  agent?: number;
  wizard?: number;
  angelLv?: number;
  basicLv?: number;
}): SaveState {
  const s = createDefaultSave();
  s.upgrades.atk = overrides.atk ?? 1;
  s.upgrades.squad = overrides.squad ?? 1;
  s.upgrades.rate = overrides.rate ?? 1;
  s.heroes.basic.level = overrides.basicLv ?? 1;
  s.heroes.angel.level = overrides.angelLv ?? 1;
  if (overrides.devil) s.heroes.devil = { unlocked: true, level: overrides.devil };
  if (overrides.agent) s.heroes.agent = { unlocked: true, level: overrides.agent };
  if (overrides.wizard) s.heroes.wizard = { unlocked: true, level: overrides.wizard };
  return s;
}

function runBatch(label: string, stage: number, save: SaveState, policy: SimPolicy, adAirdrop = false, N = 40) {
  let wins = 0;
  let sumTtk = 0;
  let sumDps = 0;
  let sumBossLeft = 0;
  let sumCoins = 0;
  for (let i = 0; i < N; i++) {
    const r = simulateStageRun(stage, save, policy, adAirdrop);
    if (r.victory) {
      wins++;
      sumTtk += r.bossTtk;
    } else {
      sumBossLeft += r.bossRemainingHpPct;
    }
    sumDps += r.bossEntryDps;
    sumCoins += r.earnedCoins;
  }
  const winRate = Math.round((wins / N) * 100);
  const avgTtk = wins > 0 ? (sumTtk / wins).toFixed(1) + 's' : '-';
  const avgLeft = wins < N ? Math.round(sumBossLeft / (N - wins)) + '%' : '0%';
  const pwr = GameStore.getCombatPowerScore(save);
  console.log(
    `${label.padEnd(36)} | Pwr:${String(pwr).padStart(4)} | Win:${String(winRate + '%').padStart(4)} | DPS:${String(
      Math.round(sumDps / N)
    ).padStart(5)} | BossTTK:${avgTtk.padStart(6)} | FailBossHP:${avgLeft.padStart(4)} | Coins:${Math.round(sumCoins / N)}`
  );
}

console.log('=== 《百变蛙蛙突击》策划数值蒙特卡洛仿真报告 (N=40 runs/case) ===');
runBatch('S1 新手零养成 (最优路线 Smart)', 1, makeSave({}), 'smart');
runBatch('S1 新手零养成 (随缘乱走 Naive)', 1, makeSave({}), 'naive');
console.log('----------------------------------------------------------------------------------------------------------');
runBatch('S2 零养成硬闯 (随缘乱走 Naive)', 2, makeSave({}), 'naive');
runBatch('S2 零养成不升级 (算术最优 Smart)', 2, makeSave({}), 'smart');
runBatch('S2 轻养成 Atk2+Rate2 (随缘 Naive)', 2, makeSave({ atk: 2, rate: 2 }), 'naive');
runBatch('S2 轻养成 Atk2+Rate2 (算术 Smart)', 2, makeSave({ atk: 2, rate: 2 }), 'smart');
console.log('----------------------------------------------------------------------------------------------------------');
runBatch('S3 零养成裸装卡点检定 (Smart)', 3, makeSave({}), 'smart');
runBatch('S3 仅轻养成 Atk2+Rate2 (Smart)', 3, makeSave({ atk: 2, rate: 2 }), 'smart');
runBatch('S3 轻养成 + 📺广告空投破局 (Smart)', 3, makeSave({ atk: 2, rate: 2 }), 'smart', true);
runBatch('S3 达标养成 Atk4+Sq2+恶魔蛙 (Smart)', 3, makeSave({ atk: 4, squad: 2, rate: 3, devil: 1 }), 'smart');
console.log('----------------------------------------------------------------------------------------------------------');
runBatch('S4 未成型 Atk4+恶魔蛙卡点 (Smart)', 4, makeSave({ atk: 4, squad: 2, rate: 3, devil: 1 }), 'smart');
runBatch('S4 成型 Atk7+Sq3+特工蛙 (Smart)', 4, makeSave({ atk: 7, squad: 3, rate: 5, devil: 2, agent: 2 }), 'smart');
console.log('----------------------------------------------------------------------------------------------------------');
runBatch('S5 毕业阵容 Atk10+Sq4+法师蛙(Smart)', 5, makeSave({ atk: 10, squad: 4, rate: 7, devil: 2, agent: 3, wizard: 2 }), 'smart');
