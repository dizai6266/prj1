import { ConfigRegistry } from '../config/ConfigRegistry';
import { HeroId, UpgradeId } from '../config/schema';
import {
  getChapterMinDropLevel,
  getCraftCoinCost,
  quickMergeAndEquipAll,
  spawnArmoryItem
} from '../core/armory/ArmorySystem';
import { CombatWorld, FIXED_DT } from '../core/combat/CombatWorld';
import {
  ALL_HERO_IDS,
  autoSelectStrongestLineup,
  buyGoldHero,
  calcCombatPower,
  calcDynamicAdBoxCoins,
  canBuyGoldHero,
  canUpgradeHero,
  createInitialSave,
  getHeroAscensionTier,
  getUpgradeCost,
  MAX_HERO_LEVEL,
  SaveSnapshot,
  SPECIAL_HERO_IDS,
  upgradeHeroLevel
} from '../core/economy/MetaProgression';
import { formatCompactNum } from '../core/math/FormatCompact';
import { BotProfile, stepBotDecision } from './BotPolicies';

function runSingleSim(
  world: CombatWorld,
  stageNum: number,
  save: SaveSnapshot,
  profile: BotProfile,
  seed: number,
  adAirdrop = false
) {
  world.resetRun(stageNum, save, seed, adAirdrop);
  const maxTime = world.stage.duration + 52;
  while (!world.isFinished && world.time < maxTime) {
    stepBotDecision(world, profile);
    world.step(FIXED_DT);
    world.events.clear();
  }
  const bossTtk = world.bossSpawnTime > 0 ? Number((world.time - world.bossSpawnTime).toFixed(1)) : 0;
  const bossLeftPct = world.boss.active
    ? Math.round((Math.max(0, world.boss.hp) / world.boss.maxHp) * 100)
    : world.isVictory
      ? 0
      : 100;
  const earnedCoins = world.runCoins + (world.isVictory ? world.stage.clearBonus : 0);
  return {
    victory: world.isVictory,
    bossTtk,
    bossLeftPct,
    bossEntryDps: world.bossEntryDps,
    earnedCoins
  };
}

const t0 = performance.now();
const world = new CombatWorld();
let totalSimRuns = 0;

function printBatch(
  label: string,
  stageNum: number,
  save: SaveSnapshot,
  profile: BotProfile,
  adAirdrop = false,
  runs = 40
) {
  let wins = 0;
  let sumTtk = 0;
  let sumDps = 0;
  let sumLeft = 0;
  let sumCoins = 0;

  for (let i = 0; i < runs; i++) {
    totalSimRuns++;
    const r = runSingleSim(world, stageNum, save, profile, stageNum * 10000 + i * 37 + 7, adAirdrop);
    if (r.victory) {
      wins++;
      sumTtk += r.bossTtk;
    } else {
      sumLeft += r.bossLeftPct;
    }
    sumDps += r.bossEntryDps;
    sumCoins += r.earnedCoins;
  }

  const wr = Math.round((wins / runs) * 100);
  const ttk = wins > 0 ? `${(sumTtk / wins).toFixed(1)}s` : '-';
  const left = wins < runs ? `${Math.round(sumLeft / (runs - wins))}%` : '0%';
  const pwr = calcCombatPower(save);
  console.log(
    `${label.padEnd(36)} | Pwr:${formatCompactNum(pwr).padStart(6)} | Win:${String(wr + '%').padStart(4)} | DPS:${formatCompactNum(
      Math.round(sumDps / runs)
    ).padStart(6)} | BossTTK:${ttk.padStart(6)} | FailBoss:${left.padStart(4)} | Coins:${Math.round(sumCoins / runs)}`
  );
}

console.log('=== [Part 1] v4.0 去膨胀高挑战单关对比验算 (Naive 乱走 vs Smart 战术走位) ===');
const freshSave = createInitialSave();
printBatch('S1 新手零养成 (随缘乱走 Naive)', 1, freshSave, 'naive');
printBatch('S1 新手零养成 (普通走位 Average)', 1, freshSave, 'average');
printBatch('S1 新手零养成 (战术满级穿门 Smart)', 1, freshSave, 'smart');

console.log('\n=== [Part 2] v5.0 S1 → S300 三百关三卷全周期 60Hz 蒙特卡洛养成与 22-Boss 净化闭环仿真 ===');
const careerSave = createInitialSave();
let totalAttempts = 0;
let adWatches = 0;
let crateRollSeed = 1001;

function autoInvestProgression(save: SaveSnapshot, currentStage: number): void {
  const b = ConfigRegistry.bundle;
  const minLv = getChapterMinDropLevel(currentStage);

  // 1. Open all pending Armory crates & merge
  while (save.armory.pendingCrates > 0) {
    save.armory.pendingCrates--;
    spawnArmoryItem(save.armory, crateRollSeed++ * 7919, minLv);
  }
  quickMergeAndEquipAll(save.armory);
  autoSelectStrongestLineup(save);

  // 2. Spend coins across Upgrades, Hero stars, and occasional Armory crafts
  let bought = true;
  let guard = 0;
  while (bought && guard++ < 120) {
    bought = false;

    let bestKind: 'upg' | 'hero' | 'craft' | null = null;
    let bestId = '';
    let minEffCost = Infinity;
    let actualCost = 0;

    for (const uid of b.upgradeOrder) {
      if (save.upgrades[uid] >= b.upgrades[uid].maxLv) continue;
      const c = getUpgradeCost(save, uid);
      const weight = uid === 'squad' ? 0.68 : uid === 'atk' ? 0.92 : 1.0;
      if (c <= save.coins && c * weight < minEffCost) {
        minEffCost = c * weight;
        actualCost = c;
        bestKind = 'upg';
        bestId = uid;
      }
    }

    for (const hid of ALL_HERO_IDS) {
      if (!save.heroes[hid].unlocked) {
        if (canBuyGoldHero(save, hid).ok) {
          buyGoldHero(save, hid);
          autoSelectStrongestLineup(save);
          bought = true;
          continue;
        }
        continue;
      }
      const uChk = canUpgradeHero(save, hid);
      if (!uChk.ok) continue;
      const weight = uChk.isBreakthrough ? 0.72 : 1.05;
      if (uChk.cost > 0 && uChk.cost <= save.coins && uChk.cost * weight < minEffCost) {
        minEffCost = uChk.cost * weight;
        actualCost = uChk.cost;
        bestKind = 'hero';
        bestId = hid;
      }
    }

    const craftCost = getCraftCoinCost(save.armory, currentStage);
    if (craftCost <= save.coins && save.armory.craftCount < currentStage * 2 + 4 && craftCost * 1.25 < minEffCost) {
      minEffCost = craftCost * 1.25;
      actualCost = craftCost;
      bestKind = 'craft';
    }

    if (bestKind === 'upg') {
      save.coins -= actualCost;
      save.upgrades[bestId as UpgradeId]++;
      bought = true;
    } else if (bestKind === 'hero') {
      upgradeHeroLevel(save, bestId as HeroId);
      bought = true;
    } else if (bestKind === 'craft') {
      save.coins -= actualCost;
      save.armory.craftCount++;
      spawnArmoryItem(save.armory, crateRollSeed++ * 6151, minLv);
      quickMergeAndEquipAll(save.armory);
  autoSelectStrongestLineup(save);
      bought = true;
    }
  }
}

let clearedCount = 0;
let maxTriesOnAnyStage = 0;

for (let stg = 1; stg <= 300; stg++) {
  careerSave.unlockedStage = Math.max(careerSave.unlockedStage, stg);
  let cleared = false;
  let triesOnStage = 0;

  while (!cleared && triesOnStage < 14) {
    triesOnStage++;
    totalAttempts++;
    totalSimRuns++;
    const useAd = triesOnStage >= 3;
    if (useAd) adWatches++;

    const res = runSingleSim(world, stg, careerSave, 'smart', stg * 1313 + triesOnStage * 29, useAd);
    let payout = res.earnedCoins;

    if (res.victory) {
      const stgCfg = ConfigRegistry.getStage(stg);
      const isFirst = !careerSave.clearedStages[stg];
      careerSave.armory.pendingCrates += isFirst && (stg % 10 === 0 || stg % 5 === 0) ? 3 : isFirst ? 2 : 1;

      if (isFirst) {
        payout += stgCfg.firstBonus;
        careerSave.clearedStages[stg] = true;
        const bCfg = ConfigRegistry.bundle.bosses[stgCfg.bossId];
        if (bCfg.bossTier === 'dark_hero' && bCfg.purifyHeroId) {
          if (!careerSave.heroes[bCfg.purifyHeroId].unlocked) {
            careerSave.heroes[bCfg.purifyHeroId].unlocked = true;
            careerSave.heroes[bCfg.purifyHeroId].level = 1;
          } else if (stg === 100 || stg === 200 || stg === 300) {
            for (const hid of ALL_HERO_IDS) {
              if (careerSave.heroes[hid].unlocked) {
                careerSave.heroes[hid].level = Math.min(MAX_HERO_LEVEL, careerSave.heroes[hid].level + 1);
              }
            }
          } else {
            careerSave.heroes[bCfg.purifyHeroId].level = Math.min(
              MAX_HERO_LEVEL,
              careerSave.heroes[bCfg.purifyHeroId].level + 1
            );
          }
        }
      }
      if (triesOnStage >= 2) {
        payout *= 3;
        adWatches++;
      }
    } else if (triesOnStage >= 2) {
      // Player enters dedicated 30-tier Gold Rush (9001..9030) to farm coins & guaranteed Armory crates!
      const ch = Math.max(1, Math.min(30, Math.ceil(stg / 10)));
      const grId = 9000 + ch;
      totalSimRuns++;
      const grRes = runSingleSim(world, grId, careerSave, 'smart', grId * 77 + triesOnStage * 19, false);
      const grStage = ConfigRegistry.getStage(grId);
      payout += grRes.victory ? grRes.earnedCoins : world.runCoins + Math.round(grStage.clearBonus * 0.5);
      careerSave.armory.pendingCrates += grRes.victory ? 2 : 1;
      payout += calcDynamicAdBoxCoins(careerSave);
      adWatches++;
    }

    careerSave.coins += payout;
    autoInvestProgression(careerSave, stg);

    if (res.victory) {
      cleared = true;
      clearedCount++;
      if (triesOnStage > maxTriesOnAnyStage) maxTriesOnAnyStage = triesOnStage;
      const stgCfg = ConfigRegistry.getStage(stg);
      if (stg <= 10 || stg % 20 === 0 || stg === 100 || stg === 200 || stg === 300 || triesOnStage >= 4) {
        const gearLvs = [
          careerSave.armory.equipped.blaster?.level ?? 0,
          careerSave.armory.equipped.ammo?.level ?? 0,
          careerSave.armory.equipped.charm?.level ?? 0,
          careerSave.armory.equipped.ult?.level ?? 0
        ].join('/');
        console.log(
          `S${String(stg).padStart(3)} [${stgCfg.tierTag.padEnd(10)}] ${stgCfg.bossId.padEnd(17)} | ${String(
            triesOnStage
          ).padStart(2)}局过 | BossTTK:${String(res.bossTtk + 's').padStart(6)} | 战力:${formatCompactNum(
            calcCombatPower(careerSave)
          ).padStart(6)}/${formatCompactNum(stgCfg.recPower).padStart(6)} | 装备:${gearLvs}`
        );
      }
    }
  }

  if (!cleared) {
    console.log(
      `⚠️ Stage ${stg} (${ConfigRegistry.getStage(stg).bossId}) 卡关超过14局! 当前战力:${calcCombatPower(
        careerSave
      )} / 推荐:${ConfigRegistry.getStage(stg).recPower}`
    );
    break;
  }
}

const unlockedSpecialCount = SPECIAL_HERO_IDS.filter((h) => careerSave.heroes[h].unlocked).length;
const peakHeroLv = Math.max(...ALL_HERO_IDS.map((h) => (careerSave.heroes[h].unlocked ? careerSave.heroes[h].level : 1)));
const peakAscTier = getHeroAscensionTier(peakHeroLv);
const elapsedMs = Math.round(performance.now() - t0);
console.log(
  `\n✅ 三百关生涯总结: 通关 ${clearedCount}/300 关 | 单关最高尝试 ${maxTriesOnAnyStage} 局 | 已解锁特化土拨鼠 ${unlockedSpecialCount}/${SPECIAL_HERO_IDS.length} 款 | 最高英雄 Lv.${peakHeroLv} (${peakAscTier}阶) | 毕业战力 ${formatCompactNum(
    calcCombatPower(careerSave)
  )} (Atk:${careerSave.upgrades.atk} Sq:${careerSave.upgrades.squad} Rate:${careerSave.upgrades.rate})`
);
console.log(
  `⚡ 总计完成 ${totalSimRuns} 局真实 60Hz 物理帧仿真，耗时 ${elapsedMs} ms (累计推图 ${totalAttempts} 局 / 激励补给 ${adWatches} 次)`
);
