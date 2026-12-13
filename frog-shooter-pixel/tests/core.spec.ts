import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileConfigsFromDir } from '../tools/build-configs';
import { ConfigRegistry } from '../src/config/ConfigRegistry';
import {
  dragGridToEquipSlot,
  dragGridToGrid,
  spawnArmoryItem
} from '../src/core/armory/ArmorySystem';
import { CombatWorld, FIXED_DT } from '../src/core/combat/CombatWorld';
import { calcCombatPower, calcOverloadDamageMult, createInitialSave } from '../src/core/economy/MetaProgression';
import { chooseBotTargetX } from '../src/sim/BotPolicies';

function listTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listTsFiles(full));
    else if (entry.name.endsWith('.ts')) out.push(full);
  }
  return out;
}

describe('M0 & M1 Architecture, Config Schema & Deterministic Core Guards', () => {
  it('enforces strict headless isolation in src/core/** (zero DOM, WebGL, wx/tt, or Math.random)', () => {
    const coreDir = path.resolve(process.cwd(), 'src/core');
    const files = listTsFiles(coreDir);
    expect(files.length).toBeGreaterThanOrEqual(4);

    const forbidden = [
      /\bwindow\b/,
      /\bdocument\b/,
      /\blocalStorage\b/,
      /\bWebGLRenderingContext\b/,
      /\bHTMLCanvasElement\b/,
      /\bwx\./,
      /\btt\./,
      /Math\.random\s*\(/,
      /from\s+['"][^'"]*view\//,
      /from\s+['"][^'"]*platform\//
    ];

    for (const file of files) {
      // Strip comments before scanning
      const src = fs
        .readFileSync(file, 'utf-8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      for (const rule of forbidden) {
        expect(src, `Forbidden token ${rule} found in ${file}`).not.toMatch(rule);
      }
    }
  });

  it('guarantees 100% bit-exact deterministic state hash across 100 identical replays', () => {
    const world = new CombatWorld();
    const save = createInitialSave();
    let baselineHash = 0;

    for (let run = 0; run < 100; run++) {
      world.resetRun(1, save, 20261213, false);
      for (let frame = 0; frame < 60 * 38 && !world.isFinished; frame++) {
        world.setTargetX(chooseBotTargetX(world, 'smart'));
        world.step(FIXED_DT);
        world.events.clear();
      }
      const hash = world.computeStateHash();
      if (run === 0) baselineHash = hash;
      else expect(hash).toBe(baselineHash);
    }
  });

  it('enforces strictly diminishing marginal returns on overload frogs (>18 cap)', () => {
    const m18 = calcOverloadDamageMult(18, 18);
    const m19 = calcOverloadDamageMult(19, 18);
    const m25 = calcOverloadDamageMult(25, 18);
    const m26 = calcOverloadDamageMult(26, 18);

    expect(m18).toBe(1.0);
    // Frog #19 marginal multiplier increase must be strictly <= 1/18 (~0.0556), NOT +0.07!
    expect(m19 - m18).toBeLessThanOrEqual(1 / 18 + 1e-6);
    // Diminishing returns: frog #26 adds strictly less than frog #19
    expect(m26 - m25).toBeLessThan(m19 - m18);
  });

  it('rejects broken foreign keys in CSV tables with exact file and line number', () => {
    const tmpDir = path.resolve(process.cwd(), 'node_modules/.tmp-bad-cfg');
    fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.mkdirSync(tmpDir, { recursive: true });
    const realDir = path.resolve(process.cwd(), 'configs');
    for (const f of fs.readdirSync(realDir)) {
      fs.copyFileSync(path.join(realDir, f), path.join(tmpDir, f));
    }
    // Inject non-existent monsterId 'dragon_999' into stage_events.csv
    const evPath = path.join(tmpDir, 'stage_events.csv');
    fs.appendFileSync(evPath, '\nstage,1,3.0,monsters,0,dragon_999,2,20,24,非法怪物ID测试\n');

    expect(() => compileConfigsFromDir(tmpDir)).toThrow(/stage_events\.csv:\d+.*dragon_999/);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('enforces 100% WebGL Zero-DOM UI rule across index.html, src/app/**, and src/view/**', () => {
    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
    expect(html).toContain('<canvas id="game-canvas"></canvas>');
    expect(html).not.toMatch(/<button\b/i);
    expect(html).not.toMatch(/<div\b/i);

    const uiFiles = [
      ...listTsFiles(path.resolve(process.cwd(), 'src/app')),
      ...listTsFiles(path.resolve(process.cwd(), 'src/view'))
    ];
    for (const file of uiFiles) {
      const src = fs
        .readFileSync(file, 'utf-8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      expect(src, `DOM manipulation forbidden in ${file}`).not.toMatch(/\bdocument\./);
      expect(src, `Direct wx.* call forbidden in ${file}`).not.toMatch(/\bwx\./);
      expect(src, `Direct tt.* call forbidden in ${file}`).not.toMatch(/\btt\./);
    }
  });

  it('supports full-screen 2D air-wall-free movement, 3x4 armory merge, roguelike draft, and active ultimate', () => {
    const save = createInitialSave();
    const basePower = calcCombatPower(save);

    // 1. Armory 3x4 Merge Workbench: first 2 spawns match & merge Lv.1 -> Lv.2 -> equip boosts power!
    const r0 = spawnArmoryItem(save.armory, 101, 1);
    const r1 = spawnArmoryItem(save.armory, 202, 1);
    expect(r0).not.toBeNull();
    expect(r1).not.toBeNull();
    expect(dragGridToGrid(save.armory, r0!.gridIndex, r1!.gridIndex)).toBe('merged');
    expect(save.armory.grid[r1!.gridIndex]?.level).toBe(2);
    expect(dragGridToEquipSlot(save.armory, r1!.gridIndex, 'blaster')).toBe('equipped');
    expect(calcCombatPower(save)).toBeGreaterThan(basePower);

    // 2. Full 2D air-wall-free movement (can step onto X=30 meadow shoulder & rush forward to Y=210)
    const world = new CombatWorld();
    world.resetRun(1, save, 999, false);
    world.setTargetPos(30, 210);
    for (let i = 0; i < 60; i++) world.step(FIXED_DT);
    expect(world.squadX).toBeLessThan(35);
    expect(world.squadY).toBeLessThan(220);

    // 3. Roguelike 3-card draft & Active Ultimate blast
    world.rollRogueDraftChoices();
    expect(world.pendingDraftChoices.length).toBe(3);
    world.pickRogueSkill(world.pendingDraftChoices[0]);
    expect(world.pendingDraftChoices.length).toBe(0);

    world.ultCharge = 100;
    expect(world.triggerUltimate()).toBe(true);
    expect(world.ultCastCount).toBe(1);
    expect(world.memeUltPendingImpactTimer).toBeGreaterThan(0.6);
    for (let i = 0; i < 46; i++) world.step(FIXED_DT);
    expect(world.overdriveTimer).toBeGreaterThan(3.5);
  });

  it('distinguishes regular mutant Naiwa bosses vs 10 bespoke corrupted Dark Hero bosses with purification unlocks', () => {
    const b = ConfigRegistry.bundle;
    // Stage 1 & 4 are Regular Mutant Mini-Bosses (no purification)
    expect(b.bosses[ConfigRegistry.getStage(1).bossId].bossTier).toBe('regular');
    expect(b.bosses[ConfigRegistry.getStage(1).bossId].purifyHeroId).toBeUndefined();
    expect(b.bosses[ConfigRegistry.getStage(4).bossId].bossTier).toBe('regular');

    // v4.0 100-Stage Purification Milestones -> All 10 Authentic Naiwa Costumes!
    const milestones: [number, string][] = [
      [2, 'angel'],
      [5, 'devil'],
      [10, 'wukong'],
      [20, 'chef'],
      [30, 'agent'],
      [40, 'pirate'],
      [50, 'wizard'],
      [60, 'pharaoh'],
      [70, 'astro'],
      [80, 'mecha']
    ];
    for (const [stg, heroId] of milestones) {
      expect(b.bosses[ConfigRegistry.getStage(stg).bossId]).toMatchObject({
        bossTier: 'dark_hero',
        purifyHeroId: heroId
      });
    }
    expect(b.bosses.dark_angel.radius).toBeGreaterThan(b.bosses.mutant_slime.radius + 8);
  });
});
