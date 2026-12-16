import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConfigRegistry } from '../src/config/ConfigRegistry';
import {
  disassembleArmoryGridItem,
  EQUIP_SLOT_ORDER,
  getArmoryItemSpriteKey,
  getChapterMinDropLevel,
  getCraftCoinCost,
  getDisassembleCoinValue,
  MAX_EQUIP_LEVEL,
  quickMergeAndEquipAll,
  recycleRedundantGridItems,
  SLOT_META,
  spawnArmoryItem
} from '../src/core/armory/ArmorySystem';
import { CombatWorld, FIXED_DT, getStageCycleMeta, MAX_SQUAD_X, MIN_SQUAD_X } from '../src/core/combat/CombatWorld';
import { COMBO_EVO_DEFS, getComboPartnerHint, ROGUE_SKILL_DEFS, ROGUE_SKILL_ORDER } from '../src/core/combat/RogueSkills';
import {
  BOSS_SPECIES_QUIPS,
  CAMPAIGN_CHAPTER_ZONES,
  getBossSpeciesQuip,
  getPaintedSceneForTheme,
  getStageMutators,
  getStageRuleMode,
  PAINTED_SCENE_KEYS,
  STAGE_MUTATOR_ORDER,
  STAGE_RULE_DEFS
} from '../src/core/lore/NaiwaChronicles';
import {
  autoSelectStrongestLineup,
  buildStartingSquad,
  buyGoldHero,
  calcCombatPower,
  calcDynamicAdBoxCoins,
  canBuyGoldHero,
  canClaimChapterChest,
  canUpgradeHero,
  CHAPTER_CHEST_TIERS,
  claimAllVillainCodexEntries,
  claimChapterChest,
  claimFlyer100GrandReward,
  claimFreeSupply,
  claimNaiwaMilestone,
  claimPatrolRewards,
  claimVillainCodexEntry,
  computeLineupSynergies,
  computePatrolRewards,
  createInitialSave,
  evalBountyResult,
  FREE_SUPPLY_FULL_CHARGES,
  getAdHeroProgress,
  getBaseDamage,
  getBountyChapterTierKey,
  getBountyTierThreshold,
  getChapterClearedCount,
  getClaimableChapterChestCount,
  getClaimableMilestoneCount,
  getClaimableVillainCodexCount,
  getFreeSupplyPreview,
  getGlobalFlyersSent,
  getHeroAscensionTier,
  getHeroCost,
  getHeroDamageMultAtLevel,
  getNextHookBanner,
  getUpgradeCost,
  getVillainCodexAtkMult,
  getVillainKillCount,
  isChapterChestClaimed,
  isVillainCodexClaimed,
  recordAdHeroWatch,
  recordGlobalFlyerWatch,
  recordVillainKill,
  syncCumulativeAdHeroUnlocks,
  getTechSpriteKey,
  getUltimateBossHpCapPct,
  getUltimateLevel,
  getUltimateLevelDmgMult,
  getUltimateUpgradeCost,
  getUnlockedArmorySlots,
  isArmorySlotUnlocked,
  isTechUpgradeUnlocked,
  isUltimateMemeUnlocked,
  MAX_HERO_LEVEL,
  MAX_LINEUP_SLOTS,
  MAX_ULTIMATE_LEVEL,
  migrateSaveWithReport,
  NAIWA_MILESTONES,
  normalizeSaveSnapshot,
  PATROL_MAX_SECONDS,
  selectUltimateMeme,
  setLineupCaptain,
  SPECIAL_HERO_IDS,
  toggleHeroInLineup,
  ULTIMATE_MEME_DEFS,
  ULTIMATE_MEME_ORDER,
  upgradeHeroLevel,
  upgradeUltimateMeme
} from '../src/core/economy/MetaProgression';
import { stepBotDecision } from '../src/sim/BotPolicies';

describe('v4.0 100-Stage Campaign, Anti-Inflation Math, 20-Boss Variety & Max-Gate Pierce Guards', () => {
  it('validates all 100 stages, de-bloated numbers, enlarged regular bosses, and zero consecutive boss repeats', () => {
    const b = ConfigRegistry.bundle;
    expect(b.stages.length).toBe(300);
    expect(Object.keys(b.heroes).length).toBe(20);
    expect(Object.keys(b.monsters).length).toBe(20);
    expect(Object.keys(b.bosses).length).toBe(30);

    // Every regular Chieftain Boss must have enlarged collision/visual presence (radius >= 50)
    for (const boss of Object.values(b.bosses)) {
      if (boss.bossTier === 'regular') {
        expect(boss.radius, `Regular boss ${boss.id} too small`).toBeGreaterThanOrEqual(50);
      } else {
        expect(boss.radius, `Dark hero boss ${boss.id} too small`).toBeGreaterThanOrEqual(58);
      }
    }

    // De-bloated Stage 100 bounds (no 500K power or 2.5M Boss HP inflation!)
    const s1 = ConfigRegistry.getStage(1);
    const s100 = ConfigRegistry.getStage(100);
    expect(s1.recPower).toBe(100);
    expect(s100.recPower).toBeLessThanOrEqual(35000);
    expect(s100.recPower).toBeGreaterThanOrEqual(15000);
    expect(s100.bossHp).toBeLessThanOrEqual(500000);
    expect(s100.bossHp).toBeGreaterThanOrEqual(220000);

    // Zero consecutive boss repetition & valid event timestamps across all 100 stages
    for (let i = 0; i < b.stages.length; i++) {
      const stg = b.stages[i];
      expect(stg.id).toBe(i + 1);
      for (const ev of stg.events) {
        expect(ev.timeSec, `Stage ${stg.id} event exceeds duration`).toBeLessThan(stg.duration - 1.0);
      }
      if (i >= 1) {
        expect(stg.bossId, `Consecutive duplicate boss at Stage ${stg.id}`).not.toBe(b.stages[i - 1].bossId);
      }
      if (i >= 2) {
        expect(stg.bossId, `2-step duplicate boss at Stage ${stg.id}`).not.toBe(b.stages[i - 2].bossId);
      }
    }
  });

  it('transforms shootable & mystery gates into isMaxed state at cap and lets bullets pierce 100% through', () => {
    const world = new CombatWorld();
    const save = createInitialSave();
    world.resetRun(1, save, 4242, false);

    // Place an active shootable gate pair at y = 420 and a monster directly behind it at y = 320!
    const gp = world.gatePairs[0];
    gp.active = true;
    gp.y = 420;
    const g = gp.gates[0];
    g.collected = false;
    g.x = 50;
    g.w = 175;
    g.kind = 'add_frog';
    g.value = 1;
    g.maxValue = 2;
    g.stepValue = 1;
    g.shootable = true;
    g.isMaxed = false;
    g.isMystery = false;
    g.lockHp = 0;
    g.maxLockHp = 0;
    g.energyProgress = 0;
    g.energyPerStep = 10;

    const mon = world.monsters[0];
    mon.active = true;
    mon.id = 9001;
    mon.type = 'slime';
    mon.trait = 'none';
    mon.x = 135;
    mon.y = 320;
    mon.hp = 500;
    mon.maxHp = 500;
    mon.speed = 0;
    mon.radius = 24;

    // Position squad in front of left gate (x = 135, y = 520) and step until gate maxes out & bullets pierce into monster!
    world.squadX = 135;
    world.squadY = 520;
    world.setTargetPos(135, 520);

    for (let f = 0; f < 90; f++) {
      gp.y = 420; // Hold gate stationary between squad (520) and monster (320)
      mon.y = 320;
      world.step(FIXED_DT);
    }

    expect(g.value).toBe(2);
    expect(g.isMaxed).toBe(true);
    expect(g.shootable).toBe(false);
    // Bullets MUST have pierced right through the maxed gate and damaged the monster behind it!
    expect(mon.hp).toBeLessThan(500);
  });

  it('prevents 3x4 Armory workbench deadlock across 350 crate drops from Chapter 1 to Chapter 10', () => {
    const save = createInitialSave();
    expect(MAX_EQUIP_LEVEL).toBe(18);

    for (let i = 0; i < 350; i++) {
      const simulatedStage = Math.min(100, 1 + Math.floor((i / 350) * 100));
      const minLv = getChapterMinDropLevel(simulatedStage);
      const res = spawnArmoryItem(save.armory, i * 7919 + 17, minLv);
      expect(res, `Armory deadlocked at crate #${i} (stage ${simulatedStage})`).not.toBeNull();
      if (i % 4 === 3) {
        quickMergeAndEquipAll(save.armory);
      }
    }
    quickMergeAndEquipAll(save.armory);
    const maxEquipped = Math.max(
      save.armory.equipped.blaster?.level ?? 0,
      save.armory.equipped.ammo?.level ?? 0,
      save.armory.equipped.charm?.level ?? 0,
      save.armory.equipped.ult?.level ?? 0
    );
    expect(maxEquipped).toBeGreaterThanOrEqual(10);
  });

  it('enforces >= 13px ergonomic font floor in GameApp.ts and packs all 20 bosses + 12 minions + gate_max in atlas', () => {
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/GameApp.ts'), 'utf-8');
    const fontMatches = [...appSrc.matchAll(/drawLabel\s*\([^,]+,[^,]+,[^,]+,\s*(\d+)\s*,/g)];
    expect(fontMatches.length).toBeGreaterThan(40);
    for (const m of fontMatches) {
      const px = Number(m[1]);
      expect(px, `Found sub-13px font size (${px}px) in GameApp.ts`).toBeGreaterThanOrEqual(13);
    }

    const atlasJsonPath = path.resolve(process.cwd(), 'public/assets/combat_atlas.json');
    const atlasPngPath = path.resolve(process.cwd(), 'public/assets/combat_atlas.png');
    const manifest = JSON.parse(fs.readFileSync(atlasJsonPath, 'utf-8')) as {
      frames: Record<string, { w: number; h: number }>;
    };
    const pngBytes = fs.statSync(atlasPngPath).size;
    expect(pngBytes).toBeLessThan(400 * 1024);

    expect(manifest.frames['gate_max']).toBeDefined();
    for (const hid of Object.keys(ConfigRegistry.bundle.heroes)) {
      expect(manifest.frames[`hero_${hid}_0`], `Missing hero_${hid}_0`).toBeDefined();
      expect(manifest.frames[`hero_${hid}_3`], `Missing hero_${hid}_3`).toBeDefined();
    }
    for (const mid of Object.keys(ConfigRegistry.bundle.monsters)) {
      expect(manifest.frames[`mob_${mid}_0`], `Missing mob_${mid}_0`).toBeDefined();
    }
    for (const bid of Object.keys(ConfigRegistry.bundle.bosses)) {
      const frame = manifest.frames[`boss_${bid}_0`];
      expect(frame, `Missing boss_${bid}_0`).toBeDefined();
      expect(Math.max(frame.w, frame.h), `Boss sprite boss_${bid}_0 too small in atlas`).toBeGreaterThanOrEqual(92);
    }
  });

  it('requires genuine tactical skill (Smart bot outperforms Naive bot markedly on early & mid stages)', () => {
    const world = new CombatWorld();
    const save = createInitialSave();
    let naiveWins = 0;
    let smartWins = 0;
    const trials = 16;

    for (let i = 0; i < trials; i++) {
      const seed = 8800 + i * 53;
      world.resetRun(1, save, seed, false);
      while (!world.isFinished && world.time < world.stage.duration + 45) {
        stepBotDecision(world, 'naive');
        world.step(FIXED_DT);
        world.events.clear();
      }
      if (world.isVictory) naiveWins++;

      world.resetRun(1, save, seed, false);
      while (!world.isFinished && world.time < world.stage.duration + 45) {
        stepBotDecision(world, 'smart');
        world.step(FIXED_DT);
        world.events.clear();
      }
      if (world.isVictory) smartWins++;
    }

    expect(smartWins).toBeGreaterThan(naiveWins);
    expect(smartWins).toBeGreaterThanOrEqual(Math.floor(trials * 0.65));
  });

  it('enforces strict Wardrobe lock on unobtained Naiwas, zero duplicate icons, 12x Lv.12 anti-deadlock, and Gold Rush farming', () => {
    const save = createInitialSave();
    expect(MAX_HERO_LEVEL).toBe(40);

    // 1. Unobtained special Naiwas must return 0 coin-buy cost (strictly locked until Boss Purification!)
    for (const hid of SPECIAL_HERO_IDS) {
      expect(save.heroes[hid].unlocked).toBe(false);
      expect(getHeroCost(save, hid)).toBe(0);
    }
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/GameApp.ts'), 'utf-8');
    expect(appSrc).not.toContain('提前解锁');
    expect(appSrc).toContain('未获取');
    expect(appSrc).toContain('历练副本');
    expect(appSrc).toContain('黄金萝卜矿洞');
    expect(appSrc).toContain('静音魔神试炼');

    // 2. Zero duplicate icons between Armory Gear, Tech Lab, and Roguelike Draft Skills
    const atlasJsonPath = path.resolve(process.cwd(), 'public/assets/combat_atlas.json');
    const manifest = JSON.parse(fs.readFileSync(atlasJsonPath, 'utf-8')) as {
      frames: Record<string, { w: number; h: number }>;
    };
    const armoryIcons = Object.values(SLOT_META).map((m) => m.spriteKey);
    const techIcons = ['tech_atk', 'tech_squad', 'tech_rate'];
    const rogueIcons = Object.values(ROGUE_SKILL_DEFS).map((d) => d.spriteKey);
    const allIconSet = new Set([...armoryIcons, ...techIcons, ...rogueIcons]);
    expect(allIconSet.size).toBe(armoryIcons.length + techIcons.length + rogueIcons.length);
    for (const ic of allIconSet) {
      expect(manifest.frames[ic], `Missing bespoke icon ${ic} in combat_atlas.json`).toBeDefined();
    }

    // 3b. Armory "一键整理" (recycleRedundantGridItems) MUST protect high-tier merge chains (eqLv - 1) and NEVER wipe all 12 items!
    const safeArmorySave = createInitialSave();
    safeArmorySave.armory.equipped = {
      blaster: { uid: 1, slot: 'blaster', level: 7 },
      ammo: { uid: 2, slot: 'ammo', level: 7 },
      charm: { uid: 3, slot: 'charm', level: 7 },
      ult: { uid: 4, slot: 'ult', level: 7 }
    };
    const slots4: readonly ('blaster' | 'ammo' | 'charm' | 'ult')[] = ['blaster', 'ammo', 'charm', 'ult'];
    let uidSeq = 100;
    for (let s = 0; s < 4; s++) {
      safeArmorySave.armory.grid[s * 3 + 0] = { uid: uidSeq++, slot: slots4[s], level: 6 };
      safeArmorySave.armory.grid[s * 3 + 1] = { uid: uidSeq++, slot: slots4[s], level: 5 };
      safeArmorySave.armory.grid[s * 3 + 2] = { uid: uidSeq++, slot: slots4[s], level: 4 };
    }
    const safeRes = recycleRedundantGridItems(safeArmorySave.armory, 30);
    expect(safeRes.count).toBe(3); // ONLY clears 3 lowest-tier Lv.4 items to open 3 empty cells!
    const remaining = safeArmorySave.armory.grid.filter((x) => x !== null);
    expect(remaining.length).toBe(9);
    // All four Lv.6 (eqLv - 1) and all four Lv.5 merge-chain materials MUST survive intact!
    expect(remaining.filter((x) => x!.level === 6).length).toBe(4);
    expect(remaining.filter((x) => x!.level === 5).length).toBe(4);

    // 3. Even 12 cells stuffed with MAX_EQUIP_LEVEL items never deadlock spawnArmoryItem!
    for (let i = 0; i < 12; i++) {
      save.armory.grid[i] = { uid: 500 + i, slot: 'blaster', level: MAX_EQUIP_LEVEL };
    }
    save.armory.equipped.blaster = { uid: 499, slot: 'blaster', level: MAX_EQUIP_LEVEL };
    const recycled = recycleRedundantGridItems(save.armory);
    expect(recycled.count).toBeGreaterThan(0);
    expect(recycled.count).toBeLessThanOrEqual(3);
    expect(spawnArmoryItem(save.armory, 12345, 10)).not.toBeNull();

    // 4. Gold Rush Farming Stage (9001) runs cleanly at 60Hz and yields >= 5x S1 normal coins + multi-level XP drafts
    const world = new CombatWorld();
    const s1Stage = ConfigRegistry.getStage(1);
    const goldStage = ConfigRegistry.getStage(9001);
    expect(goldStage.clearBonus).toBeGreaterThan(s1Stage.clearBonus * 4);
    world.resetRun(9001, createInitialSave(), 777, false);
    while (!world.isFinished && world.time < goldStage.duration + 35) {
      stepBotDecision(world, 'smart');
      world.step(FIXED_DT);
      world.events.clear();
    }
    expect(world.runCoins + goldStage.clearBonus).toBeGreaterThan(400);
    expect(world.runLevel).toBeGreaterThanOrEqual(3);
  });

  it('supports v4.2 4-slot lineup + faction synergies, Pond Patrol idle rewards, and 45s Immortal Echo Boss Bounty', () => {
    const startMs = 1_700_000_000_000;
    const save = normalizeSaveSnapshot(createInitialSave(), startMs);
    save.unlockedStage = 35;
    save.upgrades.squad = 4;

    // 1. Lineup & 3-Faction Synergies
    expect(toggleHeroInLineup(save, 'angel')).toBe('locked');
    save.heroes.angel = { unlocked: true, level: 8 };
    save.heroes.devil = { unlocked: true, level: 7 };
    save.heroes.wizard = { unlocked: true, level: 6 };
    save.heroes.mecha = { unlocked: true, level: 1 };

    expect(toggleHeroInLineup(save, 'angel')).toBe('added');
    expect(toggleHeroInLineup(save, 'devil')).toBe('added');
    expect(toggleHeroInLineup(save, 'wizard')).toBe('added');
    expect(toggleHeroInLineup(save, 'mecha')).toBe('full'); // 4 slots max (basic + 3 arcane)
    expect(setLineupCaptain(save, 'angel')).toBe(true);
    expect(save.deployedLineup[0]).toBe('angel');
    expect(save.deployedLineup.length).toBe(MAX_LINEUP_SLOTS);

    const syn = computeLineupSynergies(save);
    expect(syn.captainId).toBe('angel');
    expect(syn.bonusShields).toBeGreaterThanOrEqual(1);
    expect(syn.atkMult).toBeGreaterThanOrEqual(1.18);
    expect(syn.activeBonds.some((b) => b.faction === 'arcane' && b.tier === 3)).toBe(true);

    // Chosen deployedLineup deploys strictly (benched Lv.1 mecha does NOT override angel ★8!)
    const squad = buildStartingSquad(save, false);
    expect(squad[0]).toBe('angel');
    expect(squad).toContain('devil');
    expect(squad).toContain('wizard');
    expect(squad).not.toContain('mecha');

    const pwrWithBond = calcCombatPower(save);
    expect(pwrWithBond).toBeGreaterThan(200);
    expect(autoSelectStrongestLineup(save).length).toBe(4);

    // 2. Pond Patrol Idle Chest (2 hours elapsed -> 4 crates & coins, 8h cap enforced)
    const twoHrsMs = startMs + 2 * 3600 * 1000;
    const preview2h = computePatrolRewards(save, twoHrsMs);
    expect(preview2h.elapsedSec).toBe(7200);
    expect(preview2h.coins).toBeGreaterThan(100);
    expect(preview2h.crates).toBe(4);
    expect(preview2h.ready).toBe(true);

    const preview20h = computePatrolRewards(save, startMs + 20 * 3600 * 1000);
    expect(preview20h.elapsedSec).toBe(PATROL_MAX_SECONDS);
    expect(preview20h.crates).toBe(6);

    const coinsBefore = save.coins;
    const cratesBefore = save.armory.pendingCrates;
    const claimed = claimPatrolRewards(save, twoHrsMs, 2);
    expect(claimed.coins).toBe(preview2h.coins * 2);
    expect(claimed.crates).toBe(4);
    expect(save.coins).toBe(coinsBefore + claimed.coins);
    expect(save.armory.pendingCrates).toBe(cratesBefore + 4);
    expect(computePatrolRewards(save, twoHrsMs).elapsedSec).toBe(0);

    // 3. 45s Immortal Echo Boss Bounty Mode (9101)
    const world = new CombatWorld();
    const bountyStage = ConfigRegistry.getStage(9101);
    expect(bountyStage.duration).toBe(45);
    world.resetRun(9101, save, 20260402, false);
    expect(world.isBountyMode).toBe(true);

    for (let f = 0; f < 60 * 75 && !world.isFinished; f++) {
      stepBotDecision(world, 'smart');
      world.step(FIXED_DT);
      world.events.clear();
    }
    expect(world.bossSpawnTime).toBeGreaterThan(0);
    expect(world.bossSpawnTime).toBeLessThan(1.5);
    expect(world.boss.hp).toBeGreaterThanOrEqual(100_000_000);
    expect(world.bountyTotalDamage).toBeGreaterThan(5000);
    expect(world.isFinished).toBe(true);
    expect(world.time).toBeGreaterThan(15);

    const bRes = evalBountyResult(save, Math.round(world.bountyTotalDamage));
    expect(bRes.isNewRecord).toBe(true);
    expect(bRes.baseCoins + bRes.milestoneCoins).toBeGreaterThan(0);
    expect(bRes.totalCrates).toBeGreaterThanOrEqual(1);
  });

  it('supports v4.3 5 swappable Naiwa meme ultimates, legacy over-cap save coin refund, and Armory tap-to-disassemble', () => {
    // 1. All 5 meme portrait sprites exist in combat_atlas.json and zero legacy Durian copy remains
    const atlasJsonPath = path.resolve(process.cwd(), 'public/assets/combat_atlas.json');
    const manifest = JSON.parse(fs.readFileSync(atlasJsonPath, 'utf-8')) as {
      frames: Record<string, { w: number; h: number }>;
    };
    expect(ULTIMATE_MEME_ORDER.length).toBe(7);
    for (const id of ULTIMATE_MEME_ORDER) {
      const def = ULTIMATE_MEME_DEFS[id];
      expect(manifest.frames[def.spriteKey], `Missing meme sprite ${def.spriteKey}`).toBeDefined();
      for (let f = 0; f < 4; f++) {
        expect(
          manifest.frames[`${def.spriteKey}_${f}`],
          `Missing animated meme GIF frame ${def.spriteKey}_${f}`
        ).toBeDefined();
      }
    }
    const armorySrc = fs.readFileSync(path.resolve(process.cwd(), 'src/core/armory/ArmorySystem.ts'), 'utf-8');
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/GameApp.ts'), 'utf-8');
    expect(armorySrc).not.toContain('榴莲');
    expect(appSrc).not.toContain('榴莲');

    // 2. Legacy v3.x over-cap save migration (e.g. hero Lv.19, upgrades over cap) clamps cleanly & refunds exact coins
    const legacyRaw = {
      ...createInitialSave(),
      coins: 500,
      upgrades: { atk: 140, squad: 14, rate: 80 },
      heroes: {
        ...createInitialSave().heroes,
        basic: { unlocked: true, level: 48 },
        angel: { unlocked: true, level: 48 }
      }
    };
    const report = migrateSaveWithReport(legacyRaw, 1_700_000_000_000);
    expect(report.refundedCoins).toBeGreaterThan(0);
    expect(report.save.coins).toBe(500 + report.refundedCoins);
    expect(report.save.heroes.basic.level).toBe(MAX_HERO_LEVEL);
    expect(report.save.heroes.angel.level).toBe(MAX_HERO_LEVEL);
    expect(report.save.upgrades.atk).toBe(120);
    expect(report.save.upgrades.squad).toBe(10);
    expect(report.save.upgrades.rate).toBe(65);
    expect(report.clampedItems.length).toBeGreaterThanOrEqual(5);

    // 3. Armory tap-to-select & disassemble refunds exact coin value and frees the exact grid slot
    const save = createInitialSave();
    save.armory.grid[3] = { uid: 901, slot: 'ult', level: 4 };
    const expectedRefund = getDisassembleCoinValue(save.armory.grid[3]!);
    expect(expectedRefund).toBeGreaterThan(50);
    const dis = disassembleArmoryGridItem(save.armory, 3);
    expect(dis).not.toBeNull();
    expect(dis!.coins).toBe(expectedRefund);
    expect(save.armory.grid[3]).toBeNull();
    expect(disassembleArmoryGridItem(save.armory, 3)).toBeNull();

    // 4. Progressive stage unlocks for Meme Ultimates, Tech Upgrades & Armory Slots + 5 viral MP3 audio clips
    const freshSave = createInitialSave();
    expect(isUltimateMemeUnlocked(freshSave, 'laugh')).toBe(true);
    expect(isUltimateMemeUnlocked(freshSave, 'boxing')).toBe(false);
    expect(selectUltimateMeme(freshSave, 'boxing')).toBe(false);
    expect(isTechUpgradeUnlocked(freshSave, 'atk')).toBe(false);
    expect(isTechUpgradeUnlocked(freshSave, 'rate')).toBe(false);
    expect(isTechUpgradeUnlocked(freshSave, 'squad')).toBe(false);
    expect(isArmorySlotUnlocked(freshSave, 'blaster')).toBe(true);
    expect(isArmorySlotUnlocked(freshSave, 'ammo')).toBe(false);
    expect(getUnlockedArmorySlots(freshSave)).toEqual(['blaster']);

    save.unlockedStage = 21;
    expect(isTechUpgradeUnlocked(save, 'atk')).toBe(true);
    expect(isTechUpgradeUnlocked(save, 'rate')).toBe(true);
    expect(isTechUpgradeUnlocked(save, 'squad')).toBe(true);
    expect(getUnlockedArmorySlots(save).length).toBe(4);
    const synthSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/platform/AudioSynth.ts'), 'utf-8');
    for (const id of ULTIMATE_MEME_ORDER) {
      expect(isUltimateMemeUnlocked(save, id)).toBe(true);
      expect(synthSrc).toContain(`'${id}'`);
    }

    // 5. All 5 swappable meme ultimates play cut-in FIRST (0.72s freeze), THEN detonate distinct effects!
    const world = new CombatWorld();
    for (const memeId of ULTIMATE_MEME_ORDER) {
      expect(selectUltimateMeme(save, memeId)).toBe(true);
      expect(save.selectedUltimate).toBe(memeId);
      world.resetRun(1, save, 4343, false);
      world.ultCharge = 100;
      const shieldsBefore = world.shieldCharges;
      const coinsBefore = world.runCoins;
      const slot = world.monsters[0];
      slot.active = true;
      slot.id = 99;
      slot.type = 'crab';
      slot.trait = 'front_shield';
      slot.x = 200;
      slot.y = 350;
      slot.hp = 5000;
      slot.maxHp = 5000;
      slot.speed = 80;
      slot.radius = 22;
      const yBefore = slot.y;
      const fired = world.triggerUltimate();
      expect(fired).toBe(true);
      expect(world.activeUltimateId).toBe(memeId);
      // Non-blocking dramatic 1.35s meme close-up cut-in + REAL physical battlefield entities!
      expect(world.memeUltCutinTimer).toBeGreaterThanOrEqual(1.1);
      expect(world.memeUltCutinTimer).toBeLessThanOrEqual(1.6);
      expect(world.ultEntities.filter((ue) => ue.active).length).toBeGreaterThanOrEqual(3);
      // Step physical battlefield entities through impacts & verify ULT_IMPACT feedback!
      let ultImpactCount = 0;
      for (let f = 0; f < 95; f++) {
        world.step(FIXED_DT);
        for (let ei = 0; ei < world.events.length; ei++) {
          if (world.events.at(ei).kind === 'ULT_IMPACT') ultImpactCount++;
        }
        world.events.clear();
      }
      expect(ultImpactCount).toBeGreaterThan(0);
      if (memeId === 'laugh') {
        expect(world.shieldCharges).toBe(shieldsBefore + 1);
        expect(world.runCoins).toBeGreaterThan(coinsBefore);
      } else if (memeId === 'boxing') {
        if (slot.active) expect(slot.y).toBeLessThan(yBefore - 30);
      } else if (memeId === 'glance') {
        expect(world.memeUltFreezeTimer).toBeGreaterThanOrEqual(1.2);
      } else if (memeId === 'stare') {
        expect(world.memeUltFreezeTimer).toBeGreaterThanOrEqual(3.0);
      } else if (memeId === 'rare_beam') {
        expect(world.overdriveTimer).toBeGreaterThanOrEqual(4.0);
      }
    }
  });

  it('enforces v4.4 zero-bypass non-overlapping gates, 4-tier evolving gear/tech icons, 24 pixel UI icons, and zero emojis', () => {
    const atlasJsonPath = path.resolve(process.cwd(), 'public/assets/combat_atlas.json');
    const manifest = JSON.parse(fs.readFileSync(atlasJsonPath, 'utf-8')) as {
      frames: Record<string, { w: number; h: number }>;
    };

    // 1. All 4 evolving tiers for Armory slots & Tech Lab exist in atlas
    for (const slot of EQUIP_SLOT_ORDER) {
      for (const lv of [1, 4, 7, 10]) {
        const key = getArmoryItemSpriteKey(slot, lv);
        expect(manifest.frames[key], `Missing evolving armory sprite ${key}`).toBeDefined();
      }
    }
    for (const [k, maxLv] of [
      ['atk', 60],
      ['squad', 10],
      ['rate', 40]
    ] as const) {
      for (const lv of [0, Math.ceil(maxLv * 0.3), Math.ceil(maxLv * 0.55), maxLv]) {
        const key = getTechSpriteKey(k, lv, maxLv);
        expect(manifest.frames[key], `Missing evolving tech sprite ${key}`).toBeDefined();
      }
    }

    // 2. All 24 custom pixel UI icons exist in atlas
    const uiIcons = [
      'ui_sword', 'ui_book', 'ui_anvil', 'ui_flask', 'ui_trophy', 'ui_coin',
      'ui_crate', 'ui_lock', 'ui_crown', 'ui_star', 'ui_trash', 'ui_recycle',
      'ui_pause', 'ui_sound_on', 'ui_sound_off', 'ui_skull', 'ui_shield', 'ui_bolt',
      'ui_map', 'ui_chest', 'ui_up', 'ui_spark', 'ui_heart', 'ui_play'
    ];
    for (const icon of uiIcons) {
      expect(manifest.frames[icon], `Missing pixel UI icon ${icon}`).toBeDefined();
    }

    // 3. Zero Unicode emojis in GameApp.ts & MetaProgression.ts, and 衣橱 renamed to 奶蛙图鉴
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/GameApp.ts'), 'utf-8');
    const metaSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/core/economy/MetaProgression.ts'), 'utf-8');
    const appNoComments = appSrc.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    const metaNoComments = metaSrc.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    expect([...appNoComments.matchAll(/\p{Extended_Pictographic}/gu)]).toEqual([]);
    expect([...metaNoComments.matchAll(/\p{Extended_Pictographic}/gu)]).toEqual([]);
    expect(appSrc).toContain('旱獭全谱');
    expect(appSrc).not.toContain('衣橱');

    // 4. Full-width zero-bypass gates & synchronized sliding divider (zero overlap even when oscillating!)
    const world = new CombatWorld();
    const save = createInitialSave();
    save.unlockedStage = 15;
    save.upgrades = { atk: 18, squad: 5, rate: 12 };
    // Stage 15+ has oscillating gates; also directly verify extreme left/right squadX cannot bypass a gate
    world.resetRun(15, save, 4444, false);
    world.setTargetPos(MIN_SQUAD_X, world.squadY);
    let checkedPairs = 0;
    let gateCollectedAtEdge = false;
    for (let f = 0; f < 60 * 18 && !world.isFinished; f++) {
      world.step(FIXED_DT);
      for (const gp of world.gatePairs) {
        if (!gp.active) continue;
        checkedPairs++;
        const [g0, g1] = gp.gates;
        expect(g0.x).toBeLessThanOrEqual(MIN_SQUAD_X);
        expect(g1.x + g1.w).toBeGreaterThanOrEqual(MAX_SQUAD_X);
        expect(g0.x + g0.w).toBe(g1.x); // Zero overlap & zero center gap!
      }
      for (let i = 0; i < world.events.length; i++) {
        if (world.events.at(i).kind === 'GATE_COLLECTED') gateCollectedAtEdge = true;
      }
      world.events.clear();
    }
    expect(checkedPairs).toBeGreaterThan(20);
    expect(gateCollectedAtEdge).toBe(true);
  });

  it('enforces v4.6 anti-inflation free supply, chapter-scaled armory pricing, 7 new gate kinds, pixel font, and double-back APK guard', () => {
    // 1. Free Supply must stay anchored to unlockedStage clearBonus (NEVER 85M when maxed!)
    const maxedSave = createInitialSave();
    maxedSave.unlockedStage = 10;
    maxedSave.upgrades = { atk: 60, squad: 10, rate: 40 };
    for (const hid of Object.keys(maxedSave.heroes) as Array<keyof typeof maxedSave.heroes>) {
      maxedSave.heroes[hid] = { unlocked: true, level: MAX_HERO_LEVEL };
    }
    const s10Supply = calcDynamicAdBoxCoins(maxedSave);
    expect(s10Supply).toBeGreaterThanOrEqual(200);
    expect(s10Supply).toBeLessThan(400);

    // Same-stage diminishing after FREE_SUPPLY_FULL_CHARGES claims, auto-reset on stage advance
    const t0 = 1_700_000_000_000;
    for (let i = 0; i < FREE_SUPPLY_FULL_CHARGES; i++) {
      const c = claimFreeSupply(maxedSave, t0 + i * 1000);
      expect(c.coins).toBe(s10Supply);
    }
    const dim4 = getFreeSupplyPreview(maxedSave, t0 + 5000);
    expect(dim4.diminished).toBe(true);
    expect(dim4.coins).toBeLessThan(s10Supply);
    maxedSave.unlockedStage = 11;
    expect(getFreeSupplyPreview(maxedSave, t0 + 6000).diminished).toBe(false);

    // 2. Armory chapter craft pricing scales & disassemble never exceeds craft cost (zero gold arbitrage!)
    for (const stg of [1, 15, 35, 65, 95]) {
      const probe = createInitialSave();
      probe.armory.craftCount = 10;
      const craftCost = getCraftCoinCost(probe.armory, stg);
      const floorLv = getChapterMinDropLevel(stg);
      const disVal = getDisassembleCoinValue({ uid: 1, slot: 'blaster', level: floorLv }, stg);
      expect(disVal, `Arbitrage exploit at stage ${stg}: dis=${disVal} >= craft=${craftCost}`).toBeLessThan(craftCost * 0.6);
    }

    // 3. New late-game scaling gates (hero_promote, pierce, ricochet, shield, ult_charge, boss_slayer, frenzy)
    const world = new CombatWorld();
    const save = createInitialSave();
    save.heroes.angel = { unlocked: true, level: 3 };
    save.deployedLineup = ['angel', 'basic'];
    world.resetRun(5, save, 4646, false);
    world.addFrogs('basic', 10, true);
    const basicsBefore = world.frogs.filter((f) => f.type === 'basic').length;
    const prom = world.promoteFrogsToHero('angel', 45);
    expect(prom.promoted).toBeGreaterThanOrEqual(2);
    expect(world.frogs.filter((f) => f.type === 'basic').length).toBeLessThan(basicsBefore);
    expect(world.runHeroAuraMult).toBeGreaterThan(1.15);

    // 4. Bundled Fusion Pixel font + MainActivity double-back & native haptics guard
    const fontPath = path.resolve(process.cwd(), 'public/assets/fonts/naiwa-pixel.woff2');
    expect(fs.existsSync(fontPath)).toBe(true);
    expect(fs.statSync(fontPath).size).toBeGreaterThan(100_000);
    const labelSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/view/webgl/LabelAtlasCache.ts'), 'utf-8');
    expect(labelSrc).toContain('NaiwaPixel');
    const javaSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'platforms/android-apk/android/app/src/main/java/com/naiwa/pixelassault/MainActivity.java'),
      'utf-8'
    );
    expect(javaSrc).toContain('OnBackPressedCallback');
    expect(javaSrc).toContain('NaiwaNative');

    // 5. v4.6.1 Ultimate cultivation (single-coin upgrade) & Boss anti-one-shot damage cap!
    const ultSave = createInitialSave();
    ultSave.coins = 5000;
    ultSave.unlockedStage = 10;
    expect(getUltimateLevel(ultSave, 'laugh')).toBe(1);
    const lv1Mult = getUltimateLevelDmgMult(ultSave, 'laugh');
    const lv1Cap = getUltimateBossHpCapPct(ultSave, 'laugh');
    const cost1 = getUltimateUpgradeCost(ultSave, 'laugh');
    expect(cost1).toBeGreaterThan(0);
    expect(upgradeUltimateMeme(ultSave, 'laugh')).toBe('ok');
    expect(getUltimateLevel(ultSave, 'laugh')).toBe(2);
    expect(ultSave.coins).toBe(5000 - cost1);
    expect(getUltimateLevelDmgMult(ultSave, 'laugh')).toBeGreaterThan(lv1Mult);
    expect(getUltimateBossHpCapPct(ultSave, 'laugh')).toBeGreaterThan(lv1Cap);
    expect(upgradeUltimateMeme(ultSave, 'rare_beam')).toBe('locked'); // unlocks at S20

    // Even with maxed power, a single Lv.1 Ultimate MUST NEVER one-shot a full-HP Boss!
    const bossTestSave = createInitialSave();
    bossTestSave.upgrades = { atk: 60, squad: 10, rate: 40 };
    bossTestSave.selectedUltimate = 'laugh';
    const bWorld = new CombatWorld();
    bWorld.resetRun(1, bossTestSave, 5151, false);
    bWorld.boss.active = true;
    bWorld.boss.id = 9999;
    bWorld.boss.bossId = 'mutant_slime';
    bWorld.boss.name = '测试头目';
    bWorld.boss.maxHp = 10000;
    bWorld.boss.hp = 10000;
    bWorld.boss.x = 225;
    bWorld.boss.y = 180;
    bWorld.ultCharge = 100;
    bWorld.triggerUltimate();
    // Step through physical sonic rings (squad firing paused) to verify Boss HP cap is strictly honored!
    for (let f = 0; f < 100; f++) {
      for (const fr of bWorld.frogs) fr.fireTimer = 99;
      bWorld.step(FIXED_DT);
      bWorld.events.clear();
    }
    expect(bWorld.boss.hp).toBeGreaterThanOrEqual(7700); // Lv.1 laugh cap = 21% -> >= 7900 HP remaining!
    expect(bWorld.boss.hp).toBeLessThan(10000); // Must genuinely chunk Boss HP!
    expect(MAX_ULTIMATE_LEVEL).toBe(10);

    // 6. v4.6.2 ALL bosses (both regular Chieftain & Dark Hero) trigger BOSS_DEFEATED + 1.85s shatter explosion buffer!
    bWorld.boss.hp = 1;
    bWorld.memeUltAftershockWaves = 0;
    bWorld.boss.hp = 0;
    bWorld.events.clear();
    bWorld.step(FIXED_DT);
    let sawBossDefeated = false;
    for (let i = 0; i < bWorld.events.length; i++) {
      if (bWorld.events.at(i).kind === 'BOSS_DEFEATED') sawBossDefeated = true;
    }
    expect(sawBossDefeated).toBe(true);
    expect(bWorld.isFinished).toBe(false); // MUST buffer for explosion & shatter animation!
    expect(bWorld.bossVictoryDelayTimer).toBeGreaterThanOrEqual(1.8);
    for (let f = 0; f < 130 && !bWorld.isFinished; f++) {
      bWorld.step(FIXED_DT);
      bWorld.events.clear();
    }
    expect(bWorld.isFinished).toBe(true);
    expect(bWorld.isVictory).toBe(true);
  });

  it('enforces v4.7 red-team P0/P1 fixes, progressive 20-Boss bespoke variety + monster homing/dash, and 2-milestone anti-spam supply', () => {
    // 1. Verify fixed 2-milestone Supply Draft (zero early 16-XP spam, max 2 clean drafts on normal stage!)
    const save = createInitialSave();
    save.unlockedStage = 80;
    save.upgrades = { atk: 55, squad: 10, rate: 38 };
    save.heroes.angel = { unlocked: true, level: 9 };
    save.heroes.devil = { unlocked: true, level: 9 };
    save.heroes.wizard = { unlocked: true, level: 9 };
    save.armory.equipped.blaster = { uid: 1, slot: 'blaster', level: 11 };
    save.armory.equipped.ammo = { uid: 2, slot: 'ammo', level: 11 };
    save.armory.equipped.charm = { uid: 3, slot: 'charm', level: 11 };
    save.armory.equipped.ult = { uid: 4, slot: 'ult', level: 11 };
    autoSelectStrongestLineup(save);

    // Stage 80 (dark_mecha final-tier boss) exercises spiral + homing + full-screen laser columns + meteor rings!
    const world = new CombatWorld();
    world.resetRun(80, save, 2026470, false);
    let draftTriggers = 0;
    let sawHomingProj = false;
    let sawEnemyHazard = false;
    for (let f = 0; f < 60 * 80 && !world.isFinished; f++) {
      if (world.pendingDraftChoices.length > 0) {
        draftTriggers++;
      }
      stepBotDecision(world, 'smart');
      world.step(FIXED_DT);
      for (const bp of world.bossProjectiles) {
        if (bp.active && bp.kind === 'homing') sawHomingProj = true;
      }
      for (const eh of world.enemyHazards) {
        if (eh.active) sawEnemyHazard = true;
      }
      world.events.clear();
    }
    expect(draftTriggers).toBeGreaterThanOrEqual(2);
    expect(draftTriggers).toBeLessThanOrEqual(4); // 2 stage milestones (+ optional bonus barrel), never 6+ micro-popups!
    expect(sawHomingProj).toBe(true);
    expect(sawEnemyHazard).toBe(true);

    // Progressive Boss Differentiation: Stage 1 mutant_slime MUST NOT fire sniper laser columns!
    const s1World = new CombatWorld();
    s1World.resetRun(1, createInitialSave(), 101, false);
    let s1SawLaserCol = false;
    for (let f = 0; f < 60 * 55 && !s1World.isFinished; f++) {
      stepBotDecision(s1World, 'smart');
      s1World.step(FIXED_DT);
      for (const eh of s1World.enemyHazards) {
        if (eh.active && eh.kind === 'laser_col') s1SawLaserCol = true;
      }
      s1World.events.clear();
    }
    expect(s1SawLaserCol).toBe(false);

    // 2. Anti-suicide Bounty settlement: 0-damage 2s death gets minimal coins and 0 crates!
    const suicideBounty = evalBountyResult(createInitialSave(), 0, 2);
    expect(suicideBounty.totalCrates).toBe(0);
    expect(suicideBounty.baseCoins).toBeLessThan(60);

    // 3. Stage 1 Armory slot lock cannot be bypassed by quickMergeAndEquipAll when allowedSlots is enforced!
    const s1Save = createInitialSave();
    s1Save.armory.grid[0] = { uid: 901, slot: 'ult', level: 3 };
    quickMergeAndEquipAll(s1Save.armory, ['blaster']);
    expect(s1Save.armory.equipped.ult).toBeNull();

    // 4. Verify Stage Progress top bar, Android __naiwaHandleBack bridge, and zero broken 10-arg drawSprite glow calls!
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/GameApp.ts'), 'utf-8');
    expect(appSrc).toContain('handleBackAction');
    expect(appSrc).toContain('关卡进度');
    expect(appSrc).not.toContain("b.drawSprite('vfx_glow_orb', cx, cy, 240 * scPop, 240 * scPop, 0, ar");
    const javaSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'platforms/android-apk/android/app/src/main/java/com/naiwa/pixelassault/MainActivity.java'),
      'utf-8'
    );
    expect(javaSrc).toContain('__naiwaHandleBack');
  });

  it('enforces v4.8 commercial anti-inflation math, mandatory Boss phase-lock super-armor, per-chapter Bounty keys & armory full-grid coin refund', () => {
    // 1. Mandatory Boss Phase-Lock Super-Armor: a massive 1-shot burst CANNOT skip the 55% Phase 2 enrage transition!
    const save = createInitialSave();
    save.unlockedStage = 10;
    save.upgrades = { atk: 16, squad: 5, rate: 12 };
    save.heroes.basic.level = 6;
    save.armory.equipped.blaster = { uid: 1, slot: 'blaster', level: 4 };
    save.armory.equipped.ammo = { uid: 2, slot: 'ammo', level: 4 };
    save.armory.equipped.ult = { uid: 3, slot: 'ult', level: 4 };
    save.armory.equipped.charm = { uid: 4, slot: 'charm', level: 4 };
    const world = new CombatWorld();
    world.resetRun(10, save, 2026480, false);
    // Advance until Boss spawns
    for (let f = 0; f < 60 * 65 && !world.boss.active && !world.isFinished; f++) {
      stepBotDecision(world, 'smart');
      world.step(FIXED_DT);
      world.events.clear();
    }
    expect(world.boss.active).toBe(true);
    const maxHp = world.boss.maxHp;
    // Simulate overwhelming single-frame damage (10x Boss maxHp) via internal applyBossDamage path via Ult + burst:
    world.boss.hp = maxHp;
    world.boss.phaseLocksTriggered = 0;
    world.boss.phaseArmorTimer = 0;
    (world as unknown as { applyBossDamage: (d: number) => void }).applyBossDamage(maxHp * 10);
    expect(world.boss.hp).toBeGreaterThanOrEqual(maxHp * 0.54);
    expect(world.boss.phaseArmorTimer).toBeGreaterThan(0.5);
    expect(world.boss.enraged).toBe(true);
    expect(world.boss.phaseLocksTriggered).toBeGreaterThanOrEqual(1);

    // 2. Per-chapter Bounty Rank milestone keys unlock fresh crate rewards on Chapter 2+ without duplicating Ch.1
    const bSave = createInitialSave();
    bSave.unlockedStage = 1;
    const ch1Thr = getBountyTierThreshold(1, 0);
    const ch1Res = evalBountyResult(bSave, ch1Thr + 50, 45);
    expect(ch1Res.newlyUnlockedTiers).toContain(getBountyChapterTierKey(1, 0));
    bSave.bountyClaimedTiers.push(...ch1Res.newlyUnlockedTiers);

    // Advance to Chapter 2: tier 0 key (20) is unclaimed and awards new milestone crates!
    bSave.unlockedStage = 15;
    const ch2Thr = getBountyTierThreshold(15, 0);
    expect(bSave.bountyClaimedTiers).not.toContain(getBountyChapterTierKey(2, 0));
    const ch2Res = evalBountyResult(bSave, ch2Thr + 50, 45);
    expect(ch2Res.newlyUnlockedTiers).toContain(getBountyChapterTierKey(2, 0));

    // 3. Full 12-item unmergeable Armory grid (12 distinct levels 1..12 with Lv.12 equipped) safely refunds exact coin value on fallback eviction
    const aSave = createInitialSave();
    aSave.unlockedStage = 30;
    const slots = ['blaster', 'ammo', 'charm', 'ult'] as const;
    for (let s = 0; s < slots.length; s++) {
      aSave.armory.equipped[slots[s]] = { uid: 400 + s, slot: slots[s], level: MAX_EQUIP_LEVEL };
    }
    for (let i = 0; i < 12; i++) {
      aSave.armory.grid[i] = { uid: 500 + i, slot: slots[i % 4], level: 1 + i };
    }
    const spawnRes = spawnArmoryItem(aSave.armory, 123, 1, ['blaster', 'ammo', 'charm', 'ult'], 30);
    expect(spawnRes).not.toBeNull();
    expect(spawnRes!.recycledCoins).toBeGreaterThan(0);

    // 4. Zero whitewash on Barrels & Gates in GameApp.ts + webglcontextlost handler in PixelBatcher.ts
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/GameApp.ts'), 'utf-8');
    expect(appSrc).not.toContain('br.hitFlash > 0 ? Math.min(0.65');
    expect(appSrc).not.toContain('g.hitFlash > 0 ? Math.min(0.55');
    const batcherSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/view/webgl/PixelBatcher.ts'), 'utf-8');
    expect(batcherSrc).toContain('webglcontextlost');
    expect(batcherSrc).toContain('webglcontextrestored');

    // 5. v4.9: Verify 奶屎/奶鼠 4-frame sprites + MP3s, 5th hero attack frame (_4), mini-game subset TTF font, and single top progress bar
    const atlas = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'public/assets/combat_atlas.json'), 'utf-8')) as {
      frames: Record<string, unknown>;
    };
    expect(atlas.frames['ult_naishi_0']).toBeDefined();
    expect(atlas.frames['ult_naishu_0']).toBeDefined();
    expect(atlas.frames['hero_basic_4']).toBeDefined();
    expect(atlas.frames['vfx_peach_can']).toBeDefined();
    expect(atlas.frames['vfx_duct_tape']).toBeDefined();
    expect(atlas.frames['ui_wule_frog']).toBeDefined();
    expect(fs.existsSync(path.resolve(process.cwd(), 'public/assets/fonts/naiwa-pixel-mini.ttf'))).toBe(true);
    // 《鼠鼠开炮》 v1.0.0: 100% procedural WebAudio SFX — zero legacy third-party ult_*.mp3!
    expect(fs.existsSync(path.resolve(process.cwd(), 'public/assets/audio/ult_naishi.mp3'))).toBe(false);
    expect(fs.existsSync(path.resolve(process.cwd(), 'public/assets/audio/ult_naishu.mp3'))).toBe(false);

    // 6. v4.9.2: Starting squad caps at 4 core heroes (leaving 4->10 growth room!) & 10/10 overflow promotes basic->hero then stars up ★1->★2->★3!
    const lateSave = createInitialSave();
    lateSave.upgrades.squad = 10;
    lateSave.heroes.angel = { unlocked: true, level: 5 };
    lateSave.heroes.devil = { unlocked: true, level: 5 };
    lateSave.heroes.wukong = { unlocked: true, level: 5 };
    lateSave.deployedLineup = ['angel', 'devil', 'wukong', 'basic'];
    const startSq = buildStartingSquad(lateSave, false);
    expect(startSq.length).toBe(4);

    const w2 = new CombatWorld();
    w2.resetRun(10, lateSave, 2026492, false);
    expect(w2.frogs.length).toBe(4);
    expect(w2.shieldCharges).toBeGreaterThanOrEqual(1); // Lv.8+ starting shield!
    // Grow 4 -> 10
    const rFill = w2.addFrogs('basic', 6, true);
    expect(rFill.added).toBe(6);
    expect(w2.frogs.length).toBe(10);
    // Overflow at 10/10: first promotes basic frogs -> deployed special heroes, then stars up ★1 -> ★2 -> ★3!
    const rPromo = w2.addFrogs('basic', 10, true);
    expect(w2.frogs.length).toBe(10);
    expect(rPromo.promoted).toBeGreaterThan(0);
    expect(rPromo.starredUp).toBeGreaterThan(0);
    expect(w2.frogs.some((f) => f.tier >= 2)).toBe(true);
  });

  it('enforces v4.9.3 zero-bullet-knockback, true Boss Phase-2 transform, dynamic mid-stage events, and 12-card guaranteed combo draft', () => {
    // 1. 12 distinct supply cards + Draft #2 guarantees Slot 1 is a Combo Partner!
    expect(ROGUE_SKILL_ORDER.length).toBe(12);
    const save = createInitialSave();
    save.unlockedStage = 10;
    save.upgrades = { atk: 16, squad: 5, rate: 12 };
    save.armory.equipped.blaster = { uid: 1, slot: 'blaster', level: 4 };
    save.armory.equipped.ammo = { uid: 2, slot: 'ammo', level: 4 };
    save.armory.equipped.ult = { uid: 3, slot: 'ult', level: 4 };
    save.armory.equipped.charm = { uid: 4, slot: 'charm', level: 4 };

    const world = new CombatWorld();
    world.resetRun(10, save, 2026493, false);

    // 1a. Verify regular bullet hit deals ZERO backward knockback (monsters always march into screen!)
    const mob = world.monsters[0];
    mob.active = true;
    mob.id = 9991;
    mob.type = 'slime';
    mob.trait = 'none';
    mob.x = 225;
    mob.y = 85;
    mob.hp = 5000;
    mob.maxHp = 5000;
    mob.kbCooldown = 0;
    (world as unknown as {
      applyBulletHitEffects: (t: typeof mob, d: number, c: boolean, k: string, isM: boolean) => void;
    }).applyBulletHitEffects(mob, 25, false, 'basic', true);
    expect(mob.y).toBe(85); // zero backward push on regular bullets!

    // 1b. Wukong staff deals ZERO knockback above y=130 (never pushes off-screen) and cooldown-gated 3.5px micro-stagger when y > 130
    (world as unknown as {
      applyBulletHitEffects: (t: typeof mob, d: number, c: boolean, k: string, isM: boolean) => void;
    }).applyBulletHitEffects(mob, 25, false, 'wukong', true);
    expect(mob.y).toBe(85);
    mob.y = 200;
    (world as unknown as {
      applyBulletHitEffects: (t: typeof mob, d: number, c: boolean, k: string, isM: boolean) => void;
    }).applyBulletHitEffects(mob, 25, false, 'wukong', true);
    expect(mob.y).toBe(196.5);
    expect(mob.kbCooldown).toBeGreaterThan(0.3);
    // Second instant hit is blocked by cooldown!
    (world as unknown as {
      applyBulletHitEffects: (t: typeof mob, d: number, c: boolean, k: string, isM: boolean) => void;
    }).applyBulletHitEffects(mob, 25, false, 'wukong', true);
    expect(mob.y).toBe(196.5);
    mob.active = false;

    // 2. Smart Draft #2 guarantees Slot 1 forms a 2-in-1 Super-Weapon Combo with Draft #1!
    world.pickRogueSkill('orbit_blades');
    expect(world.orbitBladeCount).toBe(3);
    (world as unknown as { rollRogueDraftChoices: () => void }).rollRogueDraftChoices();
    const draft2 = [...world.pendingDraftChoices];
    expect(draft2.length).toBe(3);
    expect(getComboPartnerHint(draft2[0], world.pickedSkills)).not.toBeNull();
    world.pendingDraftChoices = [];

    // 3. Dynamic Mid-Stage Random Event fires before Boss + Boss Phase 2 visibly transforms & summons escorts!
    for (let f = 0; f < 60 * 65 && !world.boss.active && !world.isFinished; f++) {
      stepBotDecision(world, 'smart');
      world.step(FIXED_DT);
      world.events.clear();
    }
    expect(world.midEventTriggered).toBe(true);
    expect(world.midEventBannerText.length).toBeGreaterThan(0);
    expect(world.boss.active).toBe(true);
    expect(world.bossPhase).toBe(1);

    const activeMobsBefore = world.monsters.filter((m) => m.active).length;
    (world as unknown as { applyBossDamage: (d: number) => void }).applyBossDamage(world.boss.maxHp * 2);
    expect(world.bossPhase).toBe(2);
    expect(world.bossPhaseBannerTimer).toBeGreaterThan(1.5);
    expect(world.bossPhaseBannerText.length).toBeGreaterThan(0);
    expect(world.monsters.filter((m) => m.active).length).toBeGreaterThan(activeMobsBefore);
  });

  it('enforces v5.0 300-stage 3-volume campaign, 20 heroes (gold/ad/milestone unlocks), omni synergy, and 3-phase Boss Weakness Shield Break', () => {
    const b = ConfigRegistry.bundle;
    // 1. 300 stages across 3 Volumes, 20 heroes, 30 bosses, strict anti-repeat across all 300 stages
    expect(b.stages.length).toBe(300);
    expect(b.heroOrder.length).toBe(20);
    expect(Object.keys(b.bosses).length).toBe(30);
    expect(b.stages[0].volumeId).toBe(1);
    expect(b.stages[149].volumeId).toBe(2);
    expect(b.stages[299].volumeId).toBe(3);
    expect(b.stages[199].bossId).toBe('dark_abyss_dragon');
    expect(b.stages[299].bossId).toBe('dark_cosmos_god');
    for (let i = 2; i < b.stages.length; i++) {
      expect(b.stages[i].bossId).not.toBe(b.stages[i - 1].bossId);
      expect(b.stages[i].bossId).not.toBe(b.stages[i - 2].bossId);
    }

    // 2. Multi-channel hero unlocks: Gold direct-buy (stage gate + coin deduction) & Cumulative Rewarded-Ad unlock
    const save = createInitialSave();
    expect(canBuyGoldHero(save, 'caishen').reason).toBe('stage_locked');
    save.unlockedStage = 5;
    expect(canBuyGoldHero(save, 'caishen').reason).toBe('insufficient_coins');
    save.coins = 5000;
    expect(canBuyGoldHero(save, 'caishen').ok).toBe(true);
    expect(buyGoldHero(save, 'caishen')).toBe(true);
    expect(save.heroes.caishen.unlocked).toBe(true);
    expect(save.coins).toBe(5000 - b.heroes.caishen.unlockCost);

    // Stage-gated Global Cumulative Ad-Leaflet unlock (10 / 30 / 60 / 100 cumulative tiers, persists across reload without ever resetting to 0!)
    expect(getAdHeroProgress(save, 'dino').stageLocked).toBe(true);
    expect(recordAdHeroWatch(save, 'dino').stageLocked).toBe(true);
    save.unlockedStage = 13;
    expect(getAdHeroProgress(save, 'dino')).toEqual({
      watched: 0,
      required: 10,
      unlocked: false,
      reqStage: 12,
      stageLocked: false,
      globalTotal: 0,
      readyToClaim: false
    });
    for (let k = 0; k < 9; k++) {
      expect(recordAdHeroWatch(save, 'dino').unlockedNow).toBe(false);
    }
    const finAd = recordAdHeroWatch(save, 'dino');
    expect(finAd.unlockedNow).toBe(true);
    expect(save.heroes.dino.unlocked).toBe(true);
    expect(getGlobalFlyersSent(save)).toBe(10);
    // Downstream ad heroes share the exact monotonic cumulative total (10/30, 10/60) AND survive save/reload with ZERO reset!
    expect(getAdHeroProgress(save, 'neko_astro').watched).toBe(10);
    expect(getAdHeroProgress(save, 'neko_astro').required).toBe(30);
    expect(getAdHeroProgress(save, 'reaper').watched).toBe(10);
    expect(getAdHeroProgress(save, 'reaper').required).toBe(60);
    const reloaded = migrateSaveWithReport(JSON.parse(JSON.stringify(save)), Date.now()).save;
    expect(getGlobalFlyersSent(reloaded)).toBe(10);
    expect(getAdHeroProgress(reloaded, 'neko_astro').watched).toBe(10);
    expect(getAdHeroProgress(reloaded, 'reaper').watched).toBe(10);

    // Reaching 30 / 60 / 100 cumulative flyers unlocks Neko (S35), Reaper (S75), and 100-flyer grand prize!
    reloaded.unlockedStage = 76;
    for (let k = 0; k < 20; k++) recordGlobalFlyerWatch(reloaded);
    expect(getGlobalFlyersSent(reloaded)).toBe(30);
    expect(reloaded.heroes.neko_astro.unlocked).toBe(true);
    expect(reloaded.heroes.reaper.unlocked).toBe(false);
    for (let k = 0; k < 30; k++) recordGlobalFlyerWatch(reloaded);
    expect(getGlobalFlyersSent(reloaded)).toBe(60);
    expect(reloaded.heroes.reaper.unlocked).toBe(true);
    expect(claimFlyer100GrandReward(reloaded).ok).toBe(false);
    for (let k = 0; k < 40; k++) recordGlobalFlyerWatch(reloaded);
    expect(getGlobalFlyersSent(reloaded)).toBe(100);
    const grand100 = claimFlyer100GrandReward(reloaded);
    expect(grand100.ok).toBe(true);
    expect(grand100.coins).toBe(25000);
    expect(grand100.crates).toBe(5);
    expect(syncCumulativeAdHeroUnlocks(reloaded).length).toBe(0);
    expect(claimFlyer100GrandReward(reloaded).ok).toBe(false); // one-time only!

    // Ad-unlock utility heroes must stay deliberately weaker in raw DPS than same-tier Purify Boss carries (e.g. Dino < Wukong, Neko < Agent, Reaper < Mecha)
    const rawDps = (hid: keyof typeof b.heroes) => (b.heroes[hid].dmgMult * Math.max(1, b.heroes[hid].pellets)) / b.heroes[hid].fireInterval;
    expect(rawDps('dino')).toBeLessThan(rawDps('wukong'));
    expect(rawDps('neko_astro')).toBeLessThan(rawDps('agent'));
    expect(rawDps('reaper')).toBeLessThan(rawDps('mecha'));

    // 3. Cosmos God Omni Wildcard Synergy adds +1 to arcane, martial, AND cyber simultaneously!
    save.heroes.cosmos_god.unlocked = true;
    save.heroes.angel.unlocked = true; // arcane
    save.heroes.wukong.unlocked = true; // martial
    save.heroes.mecha.unlocked = true; // cyber
    save.deployedLineup = ['cosmos_god', 'angel', 'wukong', 'mecha'];
    const syn = computeLineupSynergies(save);
    expect(syn.activeBonds.filter((bd) => bd.tier >= 2).length).toBe(3);

    // 4. Data-driven 4-Phase Boss State Machine & Phase-3 Weakness Shield Break -> 3.2s Stun Vulnerability -> Phase 4!
    save.unlockedStage = 200;
    save.upgrades = { atk: 90, squad: 10, rate: 55 };
    save.armory.equipped.blaster = { uid: 1, slot: 'blaster', level: 16 };
    save.armory.equipped.ammo = { uid: 2, slot: 'ammo', level: 16 };
    save.armory.equipped.charm = { uid: 3, slot: 'charm', level: 16 };
    save.armory.equipped.ult = { uid: 4, slot: 'ult', level: 16 };
    const w3 = new CombatWorld();
    w3.resetRun(200, save, 2026500, false);
    // Force spawn Stage 200 Grand Boss (dark_abyss_dragon, 4 phases, weakness_shield on Phase 3)
    w3.time = w3.stage.duration;
    w3.step(FIXED_DT);
    expect(w3.boss.active).toBe(true);
    expect(w3.boss.maxPhases).toBe(4);
    // Trigger Phase 2
    (w3 as unknown as { applyBossDamage: (d: number) => void }).applyBossDamage(w3.boss.maxHp * 2);
    expect(w3.bossPhase).toBe(2);
    w3.boss.phaseArmorTimer = 0;
    // Trigger Phase 3 -> activates Weakness Break Shield!
    (w3 as unknown as { applyBossDamage: (d: number) => void }).applyBossDamage(w3.boss.maxHp * 2);
    expect(w3.bossPhase).toBe(3);
    expect(w3.boss.weakShieldHp).toBeGreaterThan(0);
    w3.boss.phaseArmorTimer = 0;
    // Shatter the Weakness Break Shield -> triggers 3.2s stun vulnerability (+50% damage)!
    (w3 as unknown as { applyBossDamage: (d: number, h?: string) => void }).applyBossDamage(
      w3.boss.weakShieldMaxHp * 2,
      'abyss_dragon'
    );
    expect(w3.boss.weakShieldHp).toBe(0);
    expect(w3.boss.stunVulnerabilityTimer).toBeGreaterThan(2.5);
    // Trigger Phase 4 Apex Laughing Demon King!
    (w3 as unknown as { applyBossDamage: (d: number) => void }).applyBossDamage(w3.boss.maxHp * 2);
    expect(w3.bossPhase).toBe(4);
  });

  it('enforces v5.1 flexible 1/2/3/4-phase Boss ecology, 4 hero classes, 10-tier Naiwa Milestones, balanced economy & 《奶蛙学》 terminology purity', () => {
    const b = ConfigRegistry.bundle;

    // 1. Flexible Boss Phase Ecology: ALL FOUR phase counts (1, 2, 3, 4) coexist naturally across 22 bosses!
    const phaseSet = new Set(Object.values(b.bosses).map((bs) => bs.maxPhases));
    expect(phaseSet.has(1)).toBe(true);
    expect(phaseSet.has(2)).toBe(true);
    expect(phaseSet.has(3)).toBe(true);
    expect(phaseSet.has(4)).toBe(true);
    expect(b.bosses.mutant_slime.maxPhases).toBe(1);
    expect(b.bosses.dark_angel.maxPhases).toBe(2);
    expect(b.bosses.dark_astro.maxPhases).toBe(3);
    expect(b.bosses.dark_cosmos_god.maxPhases).toBe(4);

    // 2. All 20 heroes tagged with valid 4-class taxonomy (striker / aoe / control / support)
    const classSet = new Set(b.heroOrder.map((hid) => b.heroes[hid].heroClass));
    expect(classSet).toEqual(new Set(['striker', 'aoe', 'control', 'support']));

    // 3. Golden Middle-Ground Economy Calibration (not trivially free, not unbuyably expensive!)
    expect(b.heroes.caishen.unlockCost).toBeGreaterThanOrEqual(800);
    expect(b.heroes.caishen.unlockCost).toBeLessThanOrEqual(1500);
    expect(b.heroes.thor.unlockCost).toBeGreaterThanOrEqual(20000);
    expect(b.heroes.thor.unlockCost).toBeLessThanOrEqual(45000);
    for (const adHero of ['dino', 'neko_astro', 'reaper'] as const) {
      expect(b.heroes[adHero].unlockStageReq).toBeGreaterThanOrEqual(8);
      expect(b.heroes[adHero].unlockAdCount).toBeGreaterThanOrEqual(6);
    }
    const maxAtkSave = createInitialSave();
    maxAtkSave.upgrades.atk = 119;
    const atk119Cost = getUpgradeCost(maxAtkSave, 'atk');
    expect(atk119Cost).toBeLessThan(150_000);
    expect(atk119Cost).toBeGreaterThan(40_000);

    // 4. 10-Tier 「奶学功勋」 Milestones (S10..S300): claimable once, awards coins + crates + S100/200/300 all-star-up!
    expect(NAIWA_MILESTONES.length).toBe(10);
    const msSave = createInitialSave();
    expect(getClaimableMilestoneCount(msSave)).toBe(0);
    msSave.unlockedStage = 101;
    expect(getClaimableMilestoneCount(msSave)).toBe(4); // S10, S30, S60, S100!
    const beforeBasicLv = msSave.heroes.basic.level;
    const beforeCrates = msSave.armory.pendingCrates;
    const claim100 = claimNaiwaMilestone(msSave, 'ms_s100');
    expect(claim100.ok).toBe(true);
    expect(msSave.heroes.basic.level).toBe(beforeBasicLv + 1);
    expect(msSave.armory.pendingCrates).toBe(beforeCrates + 5);
    // Cannot claim twice!
    expect(claimNaiwaMilestone(msSave, 'ms_s100').ok).toBe(false);
    expect(getClaimableMilestoneCount(msSave)).toBe(3);

    // 5. Strict 《奶蛙学》 Terminology Purity Guard on GameApp.ts (zero blunt dev jargon, zero trademark strings!)
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/GameApp.ts'), 'utf-8');
    const forbiddenJargon = /广告白嫖|金币直购|看广告|肉鸽技能|肉鸽等级|肉鸽强化|零氪|激励视频|免费补给|装备盲盒|暴富淘金|魔王悬赏|挂机巡逻|奶龙/;
    expect(forbiddenJargon.test(appSrc)).toBe(false);
  });

  it('enforces v5.2 10-level hero ascension (Lv.1-40), 20 unique bespoke pixel back-pieces, anti-inflation curve, and extended Ult/Boss/Purify cinematics', () => {
    const b = ConfigRegistry.bundle;

    // 1. 4-Tier Hero Ascension Math & Stage Gates (S20 / S100 / S200) — zero inflation!
    expect(MAX_HERO_LEVEL).toBe(40);
    expect(getHeroAscensionTier(1)).toBe(0);
    expect(getHeroAscensionTier(10)).toBe(0);
    expect(getHeroAscensionTier(11)).toBe(1);
    expect(getHeroAscensionTier(20)).toBe(1);
    expect(getHeroAscensionTier(21)).toBe(2);
    expect(getHeroAscensionTier(31)).toBe(3);

    const m1 = getHeroDamageMultAtLevel('basic', 1);
    const m10 = getHeroDamageMultAtLevel('basic', 10);
    const m11 = getHeroDamageMultAtLevel('basic', 11);
    const m20 = getHeroDamageMultAtLevel('basic', 20);
    const m40 = getHeroDamageMultAtLevel('basic', 40);
    expect(m1).toBeCloseTo(1.0, 2);
    expect(m10).toBeGreaterThanOrEqual(1.55);
    expect(m10).toBeLessThanOrEqual(1.8);
    expect(m11 - m10).toBeGreaterThanOrEqual(0.14); // tangible breakthrough surge!
    expect(m20).toBeGreaterThanOrEqual(2.0);
    expect(m20).toBeLessThanOrEqual(2.4); // aligns with old Lv.15 — zero Vol.1/2 inflation!
    expect(m40).toBeGreaterThanOrEqual(3.0);
    expect(m40).toBeLessThanOrEqual(3.65); // smooth Vol.3 graduation ceiling!

    // Stage-gated breakthroughs
    const aSave = createInitialSave();
    aSave.coins = 10_000_000;
    aSave.heroes.basic.level = 10;
    expect(canUpgradeHero(aSave, 'basic').reason).toBe('stage_locked');
    expect(canUpgradeHero(aSave, 'basic').reqStage).toBe(20);
    aSave.unlockedStage = 21;
    expect(canUpgradeHero(aSave, 'basic').ok).toBe(true);
    const bt1 = upgradeHeroLevel(aSave, 'basic');
    expect(bt1.ok).toBe(true);
    expect(bt1.didBreakthrough).toBe(true);
    expect(bt1.newTier).toBe(1);
    aSave.heroes.basic.level = 20;
    expect(canUpgradeHero(aSave, 'basic').reason).toBe('stage_locked');
    expect(canUpgradeHero(aSave, 'basic').reqStage).toBe(100);
    aSave.unlockedStage = 101;
    expect(upgradeHeroLevel(aSave, 'basic').newTier).toBe(2);
    aSave.heroes.basic.level = 30;
    expect(canUpgradeHero(aSave, 'basic').reason).toBe('stage_locked');
    expect(canUpgradeHero(aSave, 'basic').reqStage).toBe(200);
    aSave.unlockedStage = 201;
    expect(upgradeHeroLevel(aSave, 'basic').newTier).toBe(3);

    // 2. All 20 unique bespoke hero back-pieces (asc_back_<id>) + 4 accent sprites packed in combat_atlas.json!
    const atlas = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'public/assets/combat_atlas.json'), 'utf-8')) as {
      frames: Record<string, unknown>;
    };
    for (const hid of b.heroOrder) {
      expect(atlas.frames[`asc_back_${hid}`], `Missing unique back-piece asc_back_${hid}`).toBeDefined();
    }
    expect(atlas.frames['asc_head_bandana']).toBeDefined();
    expect(atlas.frames['asc_head_pheasant']).toBeDefined();
    expect(atlas.frames['asc_aura_sigil']).toBeDefined();
    expect(atlas.frames['asc_god_wheel']).toBeDefined();

    // 3. Dramatic 1.35s Meme Close-Up Cut-In + 3.6-4.2s real physical battlefield entities
    const uWorld = new CombatWorld();
    uWorld.resetRun(10, aSave, 2026520, false);
    uWorld.ultCharge = 100;
    expect(uWorld.triggerUltimate()).toBe(true);
    expect(uWorld.memeUltCutinTimer).toBeGreaterThanOrEqual(1.1);
    expect(uWorld.memeUltCutinTimer).toBeLessThanOrEqual(1.6);
    expect(uWorld.memeUltWaveTimer).toBeGreaterThanOrEqual(3.5);
    expect(uWorld.ultEntities.filter((ue) => ue.active).length).toBeGreaterThanOrEqual(3);

    // 4. Verify 12 Bespoke Boss Intro Choreographies, 4-Act Purification Ceremony & Ascension Ceremony in GameApp.ts
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/GameApp.ts'), 'utf-8');
    expect(appSrc).toContain('HERO_ASCENSION_LOOK');
    expect(appSrc).toContain('BOSS_INTRO_SHOWCASE');
    expect(appSrc).toContain('renderAscensionCeremonyModal');
    expect(appSrc).toContain('purifyShards');
    for (const keyBoss of ['dark_wukong', 'dark_mecha', 'dark_abyss_dragon', 'dark_cosmos_god']) {
      expect(appSrc).toContain(`${keyBoss}:`);
    }
  });

  it('enforces v5.5.0 20 monsters + 30 bosses expansion, crisp 16-bit atlas coverage, Villain Codex (+0.5% ATK per entry), and 8 new mob mechanics', () => {
    const b = ConfigRegistry.bundle;
    const newMobs = [
      'vamp_frog',
      'jester_frog',
      'healer_frog',
      'mosquito_frog',
      'bomb_chili_frog',
      'ice_thrower',
      'twin_shield_cart',
      'stealth_frog'
    ] as const;
    const newBosses = [
      'mutant_vamp_lord',
      'mutant_jester_king',
      'mutant_ice_titan',
      'mutant_hive_queen',
      'mutant_phantom_ninja',
      'mutant_iron_dreadnought',
      'mutant_chili_emperor',
      'mutant_clockwork_owl'
    ] as const;

    // 1. Content Roster: 20 Monsters + 30 Bosses = 50 Villain Codex entries
    expect(Object.keys(b.monsters).length).toBe(20);
    expect(Object.keys(b.bosses).length).toBe(30);
    for (const mid of newMobs) expect(b.monsters[mid]).toBeDefined();
    for (const bid of newBosses) expect(b.bosses[bid]).toBeDefined();

    // 2. All 16 new sprites packed into combat_atlas.json with crisp Boss dimensions (>= 92px)
    const atlas = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'public/assets/combat_atlas.json'), 'utf-8')) as {
      frames: Record<string, { w: number; h: number }>;
    };
    for (const mid of newMobs) {
      expect(atlas.frames[`mob_${mid}_0`], `Missing mob_${mid}_0`).toBeDefined();
      expect(atlas.frames[`mob_${mid}_1`], `Missing mob_${mid}_1`).toBeDefined();
    }
    for (const bid of newBosses) {
      const fr = atlas.frames[`boss_${bid}_0`];
      expect(fr, `Missing boss_${bid}_0`).toBeDefined();
      expect(Math.max(fr.w, fr.h)).toBeGreaterThanOrEqual(92);
    }

    // 3. Villain Codex Persistence, Claim Rewards, Permanent +0.5% ATK Mult (max +25%), and Retroactive Migration
    const save = createInitialSave();
    expect(getVillainCodexAtkMult(save)).toBeCloseTo(1.0, 4);
    expect(getClaimableVillainCodexCount(save)).toBe(0);
    const baseDmgBefore = getBaseDamage(save);

    expect(recordVillainKill(save, 'mob', 'vamp_frog')).toBe(true);
    expect(recordVillainKill(save, 'mob', 'vamp_frog')).toBe(false);
    expect(getVillainKillCount(save, 'mob', 'vamp_frog')).toBe(2);
    expect(recordVillainKill(save, 'boss', 'mutant_clockwork_owl')).toBe(true);
    expect(getClaimableVillainCodexCount(save)).toBe(2);

    const coinsBefore = save.coins;
    const c1 = claimVillainCodexEntry(save, 'mob', 'vamp_frog');
    expect(c1.ok).toBe(true);
    expect(c1.coins).toBe(120);
    expect(isVillainCodexClaimed(save, 'mob', 'vamp_frog')).toBe(true);
    expect(getVillainCodexAtkMult(save)).toBeCloseTo(1.005, 4);
    expect(getBaseDamage(save)).toBeGreaterThan(baseDmgBefore);

    const bulk = claimAllVillainCodexEntries(save);
    expect(bulk.count).toBe(1);
    expect(bulk.coins).toBe(350);
    expect(save.coins).toBe(coinsBefore + 120 + 350);
    expect(getClaimableVillainCodexCount(save)).toBe(0);
    expect(getVillainCodexAtkMult(save)).toBeCloseTo(1.01, 4);

    // Cap check at 50 entries = +25% permanent global ATK!
    for (const mid of Object.keys(b.monsters)) recordVillainKill(save, 'mob', mid);
    for (const bid of Object.keys(b.bosses)) recordVillainKill(save, 'boss', bid);
    claimAllVillainCodexEntries(save);
    expect(save.claimedCodexEntries.length).toBe(50);
    expect(getVillainCodexAtkMult(save)).toBeCloseTo(1.25, 4);

    // Retroactive seeding when migrating legacy save with cleared stages
    const legacyRaw = { ...createInitialSave(), clearedStages: { 1: true, 2: true, 14: true }, codexKills: {}, claimedCodexEntries: [] };
    const { save: migrated } = migrateSaveWithReport(legacyRaw);
    expect(getVillainKillCount(migrated, 'boss', b.stages[0].bossId)).toBeGreaterThanOrEqual(1);
    expect(getVillainKillCount(migrated, 'boss', b.stages[13].bossId)).toBeGreaterThanOrEqual(1);
    expect(getClaimableVillainCodexCount(migrated)).toBeGreaterThanOrEqual(3);

    // 4. New Monster Mechanics in 60Hz CombatWorld: heavy_shield armor + kungfu shred, bomber death hazard, MONSTER_KILLED id emission
    const w = new CombatWorld();
    w.resetRun(20, save, 2026550, false);

    // 4a. heavy_shield reduces normal frontal bullet damage (55% DR) while martial (kungfu) shreds it at 1.85x!
    const shieldMob = w.monsters[0];
    shieldMob.active = true;
    shieldMob.id = 7701;
    shieldMob.type = 'twin_shield_cart';
    shieldMob.trait = 'heavy_shield';
    shieldMob.x = 225;
    shieldMob.y = 220;
    shieldMob.hp = 10000;
    shieldMob.maxHp = 10000;
    shieldMob.radius = 24;
    const spawnAndHit = (heroKind: 'basic' | 'kungfu'): number => {
      shieldMob.hp = 10000;
      const b0 = w.bullets[0];
      b0.active = true;
      b0.kind = heroKind;
      b0.x = 225;
      b0.y = 226;
      b0.vx = 0;
      b0.vy = -500;
      b0.dmg = 100;
      b0.radius = 8;
      b0.pierce = 1;
      b0.hitCount = 0;
      b0.returning = false;
      b0.isCrit = false;
      // Mute squad fire during isolated bullet test
      for (const f of w.frogs) f.fireTimer = 99;
      w.step(FIXED_DT);
      b0.active = false;
      return 10000 - shieldMob.hp;
    };
    const dmgBasic = spawnAndHit('basic');
    const dmgKungfu = spawnAndHit('kungfu');
    expect(dmgBasic).toBeGreaterThan(0);
    expect(dmgBasic).toBeLessThan(65);
    expect(dmgKungfu).toBeGreaterThan(dmgBasic * 2.5);
    shieldMob.active = false;

    // 4b. bomber death emits MONSTER_KILLED with monsterId in ev.text & spawns fiery death hazard!
    const bombMob = w.monsters[1];
    bombMob.active = true;
    bombMob.id = 7702;
    bombMob.type = 'bomb_chili_frog';
    bombMob.trait = 'bomber';
    bombMob.x = 225;
    bombMob.y = 280;
    bombMob.hp = 10;
    bombMob.maxHp = 200;
    bombMob.radius = 20;
    bombMob.coins = 10;
    w.events.clear();
    const hazardsBefore = w.enemyHazards.filter((hz) => hz.active).length;
    const kb = w.bullets[1];
    kb.active = true;
    kb.kind = 'basic';
    kb.x = 225;
    kb.y = 286;
    kb.vx = 0;
    kb.vy = -500;
    kb.dmg = 500;
    kb.radius = 8;
    kb.pierce = 1;
    kb.hitCount = 0;
    kb.returning = false;
    kb.isCrit = false;
    for (const f of w.frogs) f.fireTimer = 99;
    w.step(FIXED_DT);
    let killEvText = '';
    for (let ei = 0; ei < w.events.length; ei++) {
      const ev = w.events.at(ei);
      if (ev.kind === 'MONSTER_KILLED') {
        killEvText = ev.text;
        break;
      }
    }
    expect(killEvText).toBe('bomb_chili_frog');
    expect(w.enemyHazards.filter((hz) => hz.active).length).toBeGreaterThan(hazardsBefore);

    // 5. UI Purity & Villain Codex wiring guard in GameApp.ts
    const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/app/GameApp.ts'), 'utf-8');
    expect(appSrc).toContain('renderVillainCodexSection');
    expect(appSrc).toContain('renderVillainDetailModal');
    expect(appSrc).toContain('btn_codex_mode_villains');
  });

  it('enforces v5.6.0 dense zero-blank stage pacing (Anti-Dead-Air Director) and reinforced minion toughness', () => {
    const b = ConfigRegistry.bundle;

    // 1. Tightened stage durations eliminate 8-13s dead-air gaps before Boss spawns
    for (const stg of b.stages) {
      const lastEvTime = stg.events.reduce((m, e) => Math.max(m, e.timeSec), 0);
      expect(stg.duration - lastEvTime, `Stage ${stg.id} tail dead-air too long`).toBeLessThanOrEqual(4.5);
    }

    // 2. Real 60Hz run with a strong over-leveled squad: Anti-Dead-Air Director keeps screen packed (>= 85% active, max blank <= 1.2s)!
    const strongSave = createInitialSave();
    strongSave.unlockedStage = 30;
    strongSave.upgrades = { atk: 45, squad: 8, rate: 30 };
    strongSave.heroes.wukong = { unlocked: true, level: 15 };
    strongSave.heroes.chef = { unlocked: true, level: 15 };
    strongSave.armory.equipped.blaster = { uid: 1, slot: 'blaster', level: 8 };
    strongSave.armory.equipped.ammo = { uid: 2, slot: 'ammo', level: 8 };
    strongSave.armory.equipped.ult = { uid: 3, slot: 'ult', level: 8 };
    strongSave.armory.equipped.charm = { uid: 4, slot: 'charm', level: 8 };

    const world = new CombatWorld();
    world.resetRun(10, strongSave, 2026560, false);
    let roadFrames = 0;
    let activeFrames = 0;
    let emptyStreak = 0;
    let maxEmptyStreak = 0;
    for (let f = 0; f < 60 * 50 && !world.boss.active && !world.isFinished; f++) {
      stepBotDecision(world, 'smart');
      world.step(FIXED_DT);
      if (world.time >= 1.5 && world.time <= world.stage.duration - 2.2) {
        roadFrames++;
        const hasThreat = world.monsters.some((m) => m.active) || world.barrels.some((br) => br.active);
        if (hasThreat) {
          activeFrames++;
          emptyStreak = 0;
        } else {
          emptyStreak++;
          maxEmptyStreak = Math.max(maxEmptyStreak, emptyStreak);
        }
      }
      world.events.clear();
    }
    expect(roadFrames).toBeGreaterThan(600);
    expect(activeFrames / roadFrames).toBeGreaterThanOrEqual(0.85);
    expect(maxEmptyStreak / 60).toBeLessThanOrEqual(1.2);
  });

  it('enforces 10-stage chapter cycle (Pos 6/7 fun obstacle stages + Pos 10 Wall), 6 physical Super-Weapon Evos, and per-chapter 3-tier chests', () => {
    // 1. 10-Stage Chapter Cycle Metadata across all 300 stages
    for (let ch = 1; ch <= 30; ch++) {
      const sBase = (ch - 1) * 10;
      const m1 = getStageCycleMeta(sBase + 1);
      const m6 = getStageCycleMeta(sBase + 6);
      const m7 = getStageCycleMeta(sBase + 7);
      const m10 = getStageCycleMeta(sBase + 10);
      expect(m1.role).toBe('opener');
      expect(m6.role).toBe('fun_obstacle');
      expect(m6.isVaultFinale).toBe(true);
      expect(m6.funMode).toBe(ch % 2 === 1 ? 'obstacle_slalom' : 'gold_vault_rush');
      expect(m7.role).toBe('fun_gimmick');
      expect(m7.funMode).toBe(ch % 2 === 1 ? 'laser_gauntlet' : 'meteor_dodge_frenzy');
      expect(m10.role).toBe('chapter_wall');
      expect(m10.bossMult).toBeGreaterThanOrEqual(1.25);
      expect(m10.rewardMult).toBeGreaterThanOrEqual(1.3);
    }

    // 2. Real 60Hz Pos 6 Fun Obstacle Stage (Stage 6): spawns obstacles, Smart bot dodges & smashes Giant Golden Vault Chest to Victory!
    const save = createInitialSave();
    save.unlockedStage = 10;
    save.upgrades = { atk: 14, squad: 5, rate: 10 };
    save.armory.equipped.blaster = { uid: 1, slot: 'blaster', level: 4 };
    save.armory.equipped.ammo = { uid: 2, slot: 'ammo', level: 4 };
    const w6 = new CombatWorld();
    w6.resetRun(6, save, 2026570, false);
    let sawBarricade = false;
    let sawVaultChest = false;
    for (let f = 0; f < 60 * 55 && !w6.isFinished; f++) {
      stepBotDecision(w6, 'smart');
      w6.step(FIXED_DT);
      if (w6.obstacles.some((o) => o.active && o.kind === 'barricade')) sawBarricade = true;
      if (w6.funVaultChest.active) sawVaultChest = true;
      w6.events.clear();
    }
    expect(sawBarricade).toBe(true);
    expect(sawVaultChest).toBe(true);
    expect(w6.isVictory).toBe(true);

    // 3. Super-Weapon Visual Evolution Spectacle (blizzard / thunder_lance / bullet_storm)
    const wEvo = new CombatWorld();
    wEvo.resetRun(10, save, 2026571, false);
    wEvo.pickRogueSkill('frost_nova');
    wEvo.pickRogueSkill('multishot_fan');
    expect(wEvo.activeSuperEvos).toContain('blizzard');
    expect(wEvo.superEvoBannerText).toContain('极寒暴风雪');
    // Spawn a monster so blizzard periodic icicles fire within 0.5s!
    const tm = wEvo.monsters[0];
    tm.active = true;
    tm.id = 9101;
    tm.type = 'slime';
    tm.trait = 'none';
    tm.x = 225;
    tm.y = 260;
    tm.hp = 50000;
    tm.maxHp = 50000;
    tm.radius = 18;
    let sawEvoIcicle = false;
    for (let f = 0; f < 40; f++) {
      wEvo.step(FIXED_DT);
      if (wEvo.ultEntities.some((u) => u.active && u.kind === 'icicle_drop')) sawEvoIcicle = true;
      wEvo.events.clear();
    }
    expect(sawEvoIcicle).toBe(true);

    // 4. Per-Chapter 3-Tier Progress Chests (3 / 7 / 10) & Next-Hook Carrot Engine
    const cSave = createInitialSave();
    expect(CHAPTER_CHEST_TIERS).toEqual([3, 7, 10]);
    expect(getChapterClearedCount(cSave, 1)).toBe(0);
    expect(canClaimChapterChest(cSave, 1, 3)).toBe(false);
    cSave.clearedStages = { 1: true, 2: true, 3: true };
    cSave.unlockedStage = 4;
    expect(getChapterClearedCount(cSave, 1)).toBe(3);
    expect(canClaimChapterChest(cSave, 1, 3)).toBe(true);
    expect(getClaimableChapterChestCount(cSave)).toBe(1);
    const hookBefore = getNextHookBanner(cSave);
    expect(hookBefore.claimableChest).toEqual({ chapter: 1, tier: 3 });

    const coinsBefore = cSave.coins;
    const cratesBefore = cSave.armory.pendingCrates;
    const res3 = claimChapterChest(cSave, 1, 3);
    expect(res3.ok).toBe(true);
    expect(res3.crates).toBe(1);
    expect(cSave.coins).toBe(coinsBefore + res3.coins);
    expect(cSave.armory.pendingCrates).toBe(cratesBefore + 1);
    expect(isChapterChestClaimed(cSave, 1, 3)).toBe(true);
    expect(claimChapterChest(cSave, 1, 3).ok).toBe(false); // anti-double-claim!
    expect(getClaimableChapterChestCount(cSave)).toBe(0);
  });

  it('verifies 30 unique zones, 12 《向僵尸开炮》-style Stage Mutators, 30 Boss species quips, chain barrels, turrets & Super-Evos', () => {
    // 1. 30 completely unique non-repeating Chapter Zones + 30 handcrafted unique road maps in atlas + 30 Boss species quips!
    expect(CAMPAIGN_CHAPTER_ZONES.length).toBe(30);
    expect(new Set(CAMPAIGN_CHAPTER_ZONES).size).toBe(30);
    const atlas = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'public/assets/combat_atlas.json'), 'utf-8')
    ) as { frames: Record<string, unknown> };
    const stageThemes = new Set<string>();
    for (let ch = 1; ch <= 30; ch++) {
      const stg = ConfigRegistry.getStage((ch - 1) * 10 + 1);
      stageThemes.add(stg.themeId);
      expect(atlas.frames[`road_${stg.themeId}`], `Missing road_${stg.themeId} in combat_atlas.json`).toBeDefined();
    }
    expect(stageThemes.size).toBe(30);
    const forbidden = /广告白嫖|金币直购|看广告|肉鸽技能|肉鸽等级|肉鸽强化|零氪|激励视频|免费补给|装备盲盒|暴富淘金|魔王悬赏|挂机巡逻|奶龙/;
    for (const bid of Object.keys(BOSS_SPECIES_QUIPS) as Array<keyof typeof BOSS_SPECIES_QUIPS>) {
      const q = BOSS_SPECIES_QUIPS[bid];
      expect(forbidden.test(`${q.intro}${q.phase}${q.ult}`), `Forbidden word in ${bid} quip`).toBe(false);
      expect(getBossSpeciesQuip(bid, 'intro')).toBe(q.intro);
    }

    // 1b. 12 Stage Mutators: S1-5 clean, S6-100 single non-repeating mutator, S101-300 dual-mutator combos!
    expect(STAGE_MUTATOR_ORDER.length).toBe(12);
    expect(getStageMutators(1)).toEqual([]);
    expect(getStageMutators(5)).toEqual([]);
    for (let s = 6; s <= 100; s++) {
      const m = getStageMutators(s);
      expect(m.length).toBe(1);
    }
    for (let s = 101; s <= 300; s++) {
      const m = getStageMutators(s);
      expect(m.length).toBe(2);
      expect(m[0]).not.toBe(m[1]);
    }

    // 2. 8 Super-Weapon Evos including textbook P30/P37 balloon_chariot & P55 lunar_tide!
    expect(COMBO_EVO_DEFS.length).toBe(8);
    const evoSave = createInitialSave();
    const ew = new CombatWorld();
    ew.resetRun(2, evoSave, 20261215, false);
    ew.pickRogueSkill('hyper_gatling');
    ew.pickRogueSkill('emergency_squad');
    ew.pickRogueSkill('frost_nova');
    ew.pickRogueSkill('ult_overcharge');
    expect(ew.activeSuperEvos).toContain('balloon_chariot');
    expect(ew.activeSuperEvos).toContain('lunar_tide');

    let sawChariot = false;
    let sawLunar = false;
    for (let f = 0; f < 60 * 10 && !ew.isFinished; f++) {
      ew.step(FIXED_DT);
      if (ew.ultEntities.some((ue) => ue.active && ue.kind === 'balloon_chariot')) sawChariot = true;
      if (ew.ultEntities.some((ue) => ue.active && ue.kind === 'lunar_tide')) sawLunar = true;
      ew.events.clear();
    }
    expect(sawChariot).toBe(true);
    expect(sawLunar).toBe(true);

    // 3. Pos 6 spawns chain-explosive biogas barrels & standee turret pads; stepping on turret_pad deploys dual shoulder turrets!
    const fw = new CombatWorld();
    fw.resetRun(6, evoSave, 20261215, false);
    fw.shieldCharges = 5;
    let sawExpBarrel = false;
    let sawTurretPad = false;
    let activatedTurrets = false;
    for (let f = 0; f < 60 * 24 && !fw.isFinished; f++) {
      if (fw.pendingDraftChoices.length > 0) {
        fw.pickRogueSkill(fw.pendingDraftChoices[0]);
      }
      // Steer onto turret_pad when one appears!
      const pad = fw.obstacles.find((o) => o.active && o.kind === 'turret_pad');
      if (pad) {
        sawTurretPad = true;
        fw.setTargetPos(pad.x, Math.max(460, Math.min(680, pad.y)));
      }
      if (fw.obstacles.some((o) => o.active && o.kind === 'explosive_barrel')) {
        sawExpBarrel = true;
      }
      fw.step(FIXED_DT);
      if (fw.standeeTurretTimer > 0) activatedTurrets = true;
      fw.events.clear();
    }
    expect(sawExpBarrel).toBe(true);
    expect(sawTurretPad).toBe(true);
    expect(activatedTurrets).toBe(true);
  });

  it('v6.0.0 Stage 1: ships 10 seamless painted scenes for all 30 chapters, 11 BGM tracks, and 8 playable StageRuleModes', () => {
    // 1. All 10 AI-painted seamless JPEG scenes exist on disk & map cleanly across all 30 chapters!
    expect(PAINTED_SCENE_KEYS.length).toBe(10);
    for (const key of PAINTED_SCENE_KEYS) {
      const p = path.resolve(process.cwd(), `public/assets/scenes/${key}.jpg`);
      expect(fs.existsSync(p), `Missing painted scene ${p}`).toBe(true);
      expect(fs.statSync(p).size).toBeGreaterThan(25 * 1024);
    }
    const seenScenes = new Set<string>();
    for (let ch = 1; ch <= 30; ch++) {
      const stg = ConfigRegistry.getStage((ch - 1) * 10 + 1);
      const mapped = getPaintedSceneForTheme(stg.themeId);
      expect(PAINTED_SCENE_KEYS).toContain(mapped.sceneKey);
      seenScenes.add(mapped.sceneKey);
    }
    expect(seenScenes.size).toBe(10);

    // 2. All 8 StageRuleModes appear across S1–S30, and S1–S5 stay crisp standard_push!
    expect(Object.keys(STAGE_RULE_DEFS).length).toBe(8);
    for (let s = 1; s <= 5; s++) {
      expect(getStageRuleMode(s)).toBe('standard_push');
    }
    const seenModes = new Set<string>();
    for (let s = 1; s <= 30; s++) {
      seenModes.add(getStageRuleMode(s));
    }
    expect(seenModes.size).toBe(8);

    // 3. Narrow Bridge (S12) clamps squad movement corridor cleanly!
    const save = createInitialSave();
    save.upgrades.atk = 18;
    save.upgrades.squad = 6;
    save.upgrades.rate = 10;
    const w = new CombatWorld();
    w.resetRun(12, save, 6001, false);
    expect(w.stageRuleMode).toBe('narrow_bridge');
    w.setTargetX(10);
    expect(w.targetX).toBe(w.corridorMinX);
    expect(w.corridorMinX).toBeGreaterThan(MIN_SQUAD_X + 50);
    w.setTargetX(440);
    expect(w.targetX).toBe(w.corridorMaxX);
    expect(w.corridorMaxX).toBeLessThan(MAX_SQUAD_X - 50);

    // 4. Siege Towers (S8) deploys destructible armored enemy_tower bunkers!
    const siegeSave = createInitialSave();
    siegeSave.upgrades = { atk: 24, squad: 8, rate: 16 };
    w.resetRun(8, siegeSave, 6002, false);
    w.shieldCharges = 5;
    expect(w.stageRuleMode).toBe('siege_towers');
    let sawTower = false;
    for (let f = 0; f < 60 * 18 && !w.isFinished; f++) {
      if (w.pendingDraftChoices.length > 0) w.pickRogueSkill(w.pendingDraftChoices[0]);
      const tw = w.obstacles.find((o) => o.active && o.kind === 'enemy_tower');
      if (tw) {
        sawTower = true;
        w.setTargetX(tw.x);
      } else {
        stepBotDecision(w, 'smart');
      }
      w.step(FIXED_DT);
      w.events.clear();
    }
    expect(sawTower).toBe(true);
    expect(w.towersDestroyed).toBeGreaterThanOrEqual(1);

    // 5. Timed Survival (S9) clears cleanly via 26s survival countdown with zero mandatory Boss wall!
    w.resetRun(9, save, 6003, false);
    expect(w.stageRuleMode).toBe('timed_survival');
    w.shieldCharges = 5;
    for (let f = 0; f < 60 * 30 && !w.isFinished; f++) {
      if (w.pendingDraftChoices.length > 0) w.pickRogueSkill(w.pendingDraftChoices[0]);
      stepBotDecision(w, 'smart');
      w.step(FIXED_DT);
      w.events.clear();
    }
    expect(w.isFinished).toBe(true);
    expect(w.isVictory).toBe(true);
    expect(w.boss.active).toBe(false);

    // 6. Boss Rush (S14) skips trash waves & runs a 2-Boss gauntlet with instant mid-gauntlet draft!
    const rushSave = createInitialSave();
    rushSave.upgrades = { atk: 36, squad: 8, rate: 22 };
    rushSave.heroes.angel.unlocked = true;
    rushSave.heroes.angel.level = 5;
    rushSave.heroes.devil.unlocked = true;
    rushSave.heroes.devil.level = 5;
    rushSave.armory.equipped = {
      blaster: { uid: 1, slot: 'blaster', level: 4 },
      ammo: { uid: 2, slot: 'ammo', level: 4 },
      charm: { uid: 3, slot: 'charm', level: 4 },
      ult: { uid: 4, slot: 'ult', level: 4 }
    };
    autoSelectStrongestLineup(rushSave);
    w.resetRun(14, rushSave, 6004, false);
    expect(w.stageRuleMode).toBe('boss_rush');
    expect(w.bossRushTotal).toBe(2);
    let sawFirstBoss = false;
    let sawSecondBoss = false;
    for (let f = 0; f < 60 * 60 && !w.isFinished; f++) {
      if (w.pendingDraftChoices.length > 0) w.pickRogueSkill(w.pendingDraftChoices[0]);
      if (w.boss.active && w.bossRushIndex === 0) sawFirstBoss = true;
      if (w.boss.active && w.bossRushIndex === 1) sawSecondBoss = true;
      stepBotDecision(w, 'smart');
      w.step(FIXED_DT);
      w.events.clear();
    }
    expect(sawFirstBoss).toBe(true);
    expect(sawSecondBoss).toBe(true);
    expect(w.isVictory).toBe(true);

    // 7. Cohesive 16-bit pixel props & AAA plasma laser assets exist in combat_atlas.json!
    const atlasManifest = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'public/assets/combat_atlas.json'), 'utf-8')
    ) as { frames: Record<string, { w: number; h: number }> };
    for (const k of [
      'vfx_coin',
      'prop_coin_flip',
      'prop_barricade',
      'prop_saw_blade',
      'prop_exp_barrel',
      'prop_boost_pad',
      'prop_turret_pad',
      'prop_standee_turret',
      'prop_tower_mg',
      'prop_tower_flame',
      'prop_tower_laser',
      'vfx_laser_emitter',
      'vfx_laser_beam'
    ]) {
      expect(atlasManifest.frames[k], `Missing 16-bit prop/laser sprite ${k}`).toBeDefined();
    }
  });
});
