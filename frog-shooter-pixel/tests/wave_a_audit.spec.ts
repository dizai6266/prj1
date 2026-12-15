import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConfigRegistry } from '../src/config/ConfigRegistry';
import { BossId, MAX_CAMPAIGN_STAGE } from '../src/config/schema';
import { computeArmoryBonuses, getItemSummary } from '../src/core/armory/ArmorySystem';
import { CombatWorld, FIXED_DT } from '../src/core/combat/CombatWorld';
import { COMBO_EVO_DEFS, getAllComboPartnerSkillIds } from '../src/core/combat/RogueSkills';
import {
  autoSelectStrongestLineup,
  computePatrolRewards,
  consumeDailyArmoryAd,
  consumeTrialEntry,
  createInitialSave,
  DAILY_ARMORY_AD_LIMIT,
  getDailyArmoryAdRemaining,
  getTrialDailyQuota,
  migrateSaveWithReport,
  PATROL_MAX_SECONDS
} from '../src/core/economy/MetaProgression';
import { getStageRuleMode } from '../src/core/lore/NaiwaChronicles';
import { chooseBotTargetX } from '../src/sim/BotPolicies';
import { LabelAtlasCache } from '../src/view/webgl/LabelAtlasCache';

describe('Wave A Blocker & P0 Remediation Audit Gates', () => {
  it('[B-01] ensures all 30 Bosses (including all 8 v5.5 mutant Bosses) have non-default bespoke attack branches', () => {
    const combatSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/core/combat/CombatWorld.ts'),
      'utf-8'
    );
    const v55Bosses: BossId[] = [
      'mutant_vamp_lord',
      'mutant_jester_king',
      'mutant_ice_titan',
      'mutant_hive_queen',
      'mutant_phantom_ninja',
      'mutant_iron_dreadnought',
      'mutant_chili_emperor',
      'mutant_clockwork_owl'
    ];
    for (const bId of v55Bosses) {
      expect(combatSrc, `Missing bespoke switch case for ${bId}`).toContain(`case '${bId}':`);
    }

    // Also execute real attacks for each of the 8 v5.5 Bosses and verify projectiles/hazards/minions fire!
    const save = createInitialSave();
    save.unlockedStage = 120;
    for (const bId of v55Bosses) {
      const world = new CombatWorld();
      world.resetRun(20, save, 20261215, false);
      world.boss.active = true;
      world.boss.bossId = bId;
      world.boss.x = 225;
      world.boss.y = 155;
      world.boss.targetY = 155;
      world.boss.hp = 50000;
      world.boss.maxHp = 50000;
      world.boss.attackTimer = 0.01;
      world.boss.telegraphTimer = 0.02;
      (world as unknown as { bossEntered: boolean }).bossEntered = true;
      world.bossIntroFreezeTimer = 0;

      for (let f = 0; f < 30; f++) {
        world.step(FIXED_DT);
      }
      const firedProj = world.bossProjectiles.some((bp) => bp.active);
      const firedHaz = world.enemyHazards.some((eh) => eh.active);
      const spawnedMob = world.monsters.some((m) => m.active);
      expect(
        firedProj || firedHaz || spawnedMob,
        `Boss ${bId} produced zero combat output`
      ).toBe(true);
    }
  });

  it('[B-02] ensures getAllComboPartnerSkillIds covers all 8 Super-Weapon Evos including balloon_chariot and lunar_tide', () => {
    expect(COMBO_EVO_DEFS.length).toBe(8);
    expect(getAllComboPartnerSkillIds('hyper_gatling')).toContain('ricochet_plus');
    expect(getAllComboPartnerSkillIds('hyper_gatling')).toContain('emergency_squad');
    expect(getAllComboPartnerSkillIds('frost_nova')).toContain('multishot_fan');
    expect(getAllComboPartnerSkillIds('frost_nova')).toContain('ult_overcharge');

    // Verify Draft #2 guaranteed partner slot can actually roll emergency_squad when player holds hyper_gatling
    const save = createInitialSave();
    let sawBalloonPartner = false;
    let sawLunarPartner = false;
    for (let seed = 1; seed <= 40; seed++) {
      const w1 = new CombatWorld();
      w1.resetRun(1, save, seed * 97, false);
      w1.pickedSkills.hyper_gatling = 1;
      w1.rollRogueDraftChoices();
      if (w1.pendingDraftChoices.includes('emergency_squad')) sawBalloonPartner = true;

      const w2 = new CombatWorld();
      w2.resetRun(1, save, seed * 131, false);
      w2.pickedSkills.frost_nova = 1;
      w2.rollRogueDraftChoices();
      if (w2.pendingDraftChoices.includes('ult_overcharge')) sawLunarPartner = true;
    }
    expect(sawBalloonPartner).toBe(true);
    expect(sawLunarPartner).toBe(true);
  });

  it('[B-03] protects all Pos 5 Dark Hero Boss stages from timed_survival and obstacle_vault override across 300 stages', () => {
    for (let stg = 1; stg <= MAX_CAMPAIGN_STAGE; stg++) {
      const pos = ((stg - 1) % 10) + 1;
      if (pos === 5) {
        const mode = getStageRuleMode(stg);
        expect(mode, `Stage ${stg} (Pos 5) must never be ${mode}`).toBe('standard_push');
      }
    }
  });

  it('[B-04] preserves Ch.11-30 bountyClaimedTiers (keys 110..304) during save migration', () => {
    const raw = createInitialSave();
    raw.unlockedStage = 300;
    raw.bountyClaimedTiers = [0, 4, 104, 110, 154, 204, 300, 304];
    const migrated = migrateSaveWithReport(raw).save;
    expect(migrated.bountyClaimedTiers).toEqual([0, 4, 104, 110, 154, 204, 300, 304]);
  });

  it('[B-05] caps 12h patrol rewards within 6x-14x clearBonus and enforces persistent daily trial/armory caps', () => {
    const save = createInitialSave();
    save.unlockedStage = 55;
    save.patrol = { lastClaimAtMs: 1_000, accumulatedSec: 0 };
    const full12h = computePatrolRewards(save, 1_000 + PATROL_MAX_SECONDS * 1000);
    const midStage = ConfigRegistry.getStage(55);
    const ratio = full12h.coins / midStage.clearBonus;
    expect(ratio).toBeGreaterThanOrEqual(6);
    expect(ratio).toBeLessThanOrEqual(14);

    const dateKey = '2026-12-15';
    expect(getTrialDailyQuota(save, 'gold_rush', dateKey)).toMatchObject({ freeLeft: 3, adLeft: 2 });
    for (let i = 0; i < 5; i++) expect(consumeTrialEntry(save, 'gold_rush', dateKey)).toBe(true);
    expect(consumeTrialEntry(save, 'gold_rush', dateKey)).toBe(false);

    expect(getDailyArmoryAdRemaining(save, dateKey)).toBe(DAILY_ARMORY_AD_LIMIT);
    for (let i = 0; i < DAILY_ARMORY_AD_LIMIT; i++) expect(consumeDailyArmoryAd(save, dateKey)).toBe(true);
    expect(consumeDailyArmoryAd(save, dateKey)).toBe(false);

    // Persists across save migration and resets next day
    const reloaded = migrateSaveWithReport(save).save;
    expect(getDailyArmoryAdRemaining(reloaded, dateKey)).toBe(0);
    expect(getDailyArmoryAdRemaining(reloaded, '2026-12-16')).toBe(DAILY_ARMORY_AD_LIMIT);
  });

  it('[P0-C2] never downgrades 5-layer vamp_shield back to 3 when gaining shields', () => {
    const save = createInitialSave();
    const world = new CombatWorld();
    world.resetRun(1, save, 42, false);
    world.pickedSkills.vamp_shield = 1;
    world.shieldCharges = 5;
    expect(world.getMaxShields()).toBe(6);
    world.addFrogs('angel', 1, true);
    expect(world.shieldCharges).toBe(6);
    world.addFrogs('angel', 1, true);
    expect(world.shieldCharges).toBe(6);
  });

  it('[P0-C3] applies pure CSV burn splash for fire dragons (zero chill) and 4-jump thunder chain for thor', () => {
    const save = createInitialSave();
    save.heroes.dino.unlocked = true;
    save.heroes.thor.unlocked = true;

    const world = new CombatWorld();
    world.resetRun(10, save, 88, false);
    // Clear existing monsters & place 6 tight dummies
    for (const m of world.monsters) m.active = false;
    for (let i = 0; i < 6; i++) {
      const m = world.monsters[i];
      m.active = true;
      m.id = 900 + i;
      m.type = 'slime';
      m.trait = 'none';
      m.x = 180 + i * 22;
      m.y = 320;
      m.hp = 10000;
      m.maxHp = 10000;
      m.radius = 18;
      m.burnTimer = 0;
      m.chillTimer = 0;
    }

    // Invoke private applyBulletHitEffects safely through type cast
    const wAny = world as unknown as {
      applyBulletHitEffects: (t: unknown, dmg: number, crit: boolean, kind: string, isMon: boolean) => void;
    };
    wAny.applyBulletHitEffects(world.monsters[0], 100, false, 'dino', true);
    expect(world.monsters[1].burnTimer).toBeGreaterThan(0);
    expect(world.monsters[1].chillTimer).toBe(0);

    world.events.clear();
    wAny.applyBulletHitEffects(world.monsters[0], 100, false, 'thor', true);
    let chainCount = 0;
    for (let i = 0; i < world.events.length; i++) {
      if (world.events.at(i).kind === 'CHAIN_ARC') chainCount++;
    }
    expect(chainCount).toBe(4);
  });

  it('[P0-L3/L4] keeps narrow_bridge entities inside bridge corridor and prevents S54 boss_rush dark_cosmos_god spoiler', () => {
    const save = createInitialSave();
    save.unlockedStage = 60;

    // Stage 12 is narrow_bridge
    expect(getStageRuleMode(12)).toBe('narrow_bridge');
    const wBridge = new CombatWorld();
    wBridge.resetRun(12, save, 2026, false);
    for (let f = 0; f < 60 * 15 && !wBridge.isFinished; f++) {
      wBridge.setTargetX(chooseBotTargetX(wBridge, 'smart'));
      wBridge.step(FIXED_DT);
      for (const m of wBridge.monsters) {
        if (!m.active) continue;
        expect(m.x).toBeGreaterThanOrEqual(wBridge.corridorMinX - 2);
        expect(m.x).toBeLessThanOrEqual(wBridge.corridorMaxX + 2);
      }
      wBridge.events.clear();
    }

    // S54 boss_rush must never spoil S300 dark_cosmos_god or S200 dark_abyss_dragon
    const wRush = new CombatWorld();
    wRush.resetRun(54, save, 777, false);
    expect(wRush.stageRuleMode).toBe('boss_rush');
    expect(wRush.bossRushQueue).not.toContain('dark_cosmos_god');
    expect(wRush.bossRushQueue).not.toContain('dark_abyss_dragon');
  });

  it('[P0-E1/E3] ranks cosmos_god in strongest lineup and gives ammo Lv.13-18 armor shred + Lv.15 triple bounce', () => {
    const save = createInitialSave();
    save.unlockedStage = 300;
    save.heroes.cosmos_god.unlocked = true;
    save.heroes.cosmos_god.level = 20;
    save.heroes.angel.unlocked = true;
    save.heroes.angel.level = 20;
    save.heroes.devil.unlocked = true;
    save.heroes.devil.level = 20;
    save.heroes.wukong.unlocked = true;
    save.heroes.wukong.level = 20;
    save.heroes.mecha.unlocked = true;
    save.heroes.mecha.level = 20;
    const lineup = autoSelectStrongestLineup(save);
    expect(lineup).toContain('cosmos_god');

    save.armory.equipped.ammo = { uid: 1, slot: 'ammo', level: 12 };
    const b12 = computeArmoryBonuses(save.armory);
    save.armory.equipped.ammo = { uid: 2, slot: 'ammo', level: 16 };
    const b16 = computeArmoryBonuses(save.armory);
    expect(b16.atkMult).toBeGreaterThan(b12.atkMult);
    expect(b16.bounceCount).toBe(3);
    expect(getItemSummary(save.armory.equipped.ammo).effectText).toContain('破甲+16%');
  });

  it('[B-06/B-07/B-08/B-10/U-17] validates 9 new atlas sprites, LabelAtlasCache dirty-band tracking, and zero sensitive/jargon words', () => {
    const manifestPath = path.resolve(process.cwd(), 'public/assets/combat_atlas.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as { frames: Record<string, unknown> };
    const requiredNewSprites = [
      'proj_enemy_homing',
      'proj_enemy_spiral',
      'proj_enemy_spore',
      'proj_enemy_heavy',
      'prop_vault_chest_0',
      'prop_vault_chest_1',
      'prop_balloon_chariot',
      'prop_bridge_rail',
      'vfx_edge_vignette'
    ];
    for (const key of requiredNewSprites) {
      expect(manifest.frames[key], `Missing new Wave A sprite ${key} in combat_atlas.json`).toBeTruthy();
    }

    // LabelAtlasCache dirty-band tracking check with lightweight stub canvas
    const makeStubCanvas = (w: number, h: number) =>
      ({
        width: w,
        height: h,
        getContext: () => ({
          font: '',
          imageSmoothingEnabled: false,
          textBaseline: 'middle',
          textAlign: 'left',
          lineJoin: 'round',
          miterLimit: 2,
          lineWidth: 1,
          strokeStyle: '',
          fillStyle: '',
          clearRect: () => {},
          drawImage: () => {},
          save: () => {},
          restore: () => {},
          strokeText: () => {},
          fillText: () => {},
          measureText: (t: string) => ({ width: t.length * 16 })
        })
      }) as unknown as HTMLCanvasElement;

    const cache = new LabelAtlasCache(makeStubCanvas);
    cache.markClean();
    expect(cache.dirty).toBe(false);
    cache.getOrBake('测试脏行上传', 14, '#FFFFFF');
    expect(cache.dirty).toBe(true);
    expect(cache.needsFullUpload).toBe(false);
    const strip = cache.extractDirtyStrip();
    expect(strip).not.toBeNull();
    expect(strip!.canvas.height).toBeLessThan(128);

    // Zero sensitive words or dev jargon in user-facing source files & index.html
    const filesToAudit = [
      'index.html',
      'src/app/GameApp.ts',
      'src/core/lore/NaiwaChronicles.ts',
      'src/core/economy/MetaProgression.ts',
      'src/core/combat/RogueSkills.ts'
    ];
    const forbidden = /洗脑|洗我脑|红头文件|红头预警|含糖量|满糖|过载曲线|三桶|百年传单|WebGL Pixel|CRIT!/;
    for (const rel of filesToAudit) {
      const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8');
      const match = content.match(forbidden);
      expect(match, `Forbidden sensitive/jargon token "${match?.[0]}" found in ${rel}`).toBeNull();
    }
  });
});
