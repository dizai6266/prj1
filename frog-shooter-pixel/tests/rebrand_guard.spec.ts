import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  claimFlyer100GrandReward,
  createInitialSave,
  decodeSaveTransferCode,
  encodeSaveTransferCode,
  getUnlockedHeroLevelCap,
  grantBoundedHeroStarUp
} from '../src/core/economy/MetaProgression';

const ROOT = process.cwd();
const FORBIDDEN_LEGACY_IP = /奶蛙|世蛙会|奶学|奶国|奶托邦|奶屎|奶蛋|潘多拉奶盒|青蛙|蛤蟆|黄桃罐头|百变奶蛙/;

function collectFiles(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      out.push(...collectFiles(full, exts));
    } else if (exts.some((ext) => ent.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

describe('《鼠鼠开炮》 Original IP & Copyright Compliance Guard', () => {
  it('contains zero legacy frog/naiwa IP strings across configs, core, app, index.html, pack tools, and Android strings.xml', () => {
    const targets: string[] = [
      path.join(ROOT, 'index.html'),
      path.join(ROOT, 'tools/pack-html.ts'),
      path.join(ROOT, 'tools/pack-minigame.ts'),
      path.join(ROOT, 'platforms/android-apk/android/app/src/main/res/values/strings.xml'),
      ...collectFiles(path.join(ROOT, 'configs'), ['.csv']),
      ...collectFiles(path.join(ROOT, 'src/core'), ['.ts']),
      ...collectFiles(path.join(ROOT, 'src/app'), ['.ts']),
      ...collectFiles(path.join(ROOT, 'src/config'), ['.ts', '.json'])
    ];

    const violations: string[] = [];
    for (const file of targets) {
      if (!fs.existsSync(file)) continue;
      const content = fs.readFileSync(file, 'utf-8');
      const m = content.match(FORBIDDEN_LEGACY_IP);
      if (m) {
        violations.push(`${path.relative(ROOT, file)} matched "${m[0]}"`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('contains zero legacy third-party ult_*.mp3 audio files', () => {
    const audioDir = path.join(ROOT, 'public/assets/audio');
    if (!fs.existsSync(audioDir)) return;
    const mp3s = fs.readdirSync(audioDir).filter((f) => f.endsWith('.mp3'));
    expect(mp3s).toEqual([]);
  });

  it('uses 《鼠鼠开炮》 branding & synced package.json version on Web, Single-HTML, Mini-Game, and Android APK metadata', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8')) as { version: string };
    expect(pkg.version).toMatch(/^0\.0\.\d+$/);
    expect(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf-8')).toContain('<title>鼠鼠开炮</title>');
    expect(fs.readFileSync(path.join(ROOT, 'tools/pack-html.ts'), 'utf-8')).toContain('鼠鼠开炮-v${pkgVersion}.html');
    expect(fs.readFileSync(path.join(ROOT, 'tools/pack-minigame.ts'), 'utf-8')).toContain('鼠鼠开炮 - 微信小游戏包');
    const stringsXml = fs.readFileSync(
      path.join(ROOT, 'platforms/android-apk/android/app/src/main/res/values/strings.xml'),
      'utf-8'
    );
    expect(stringsXml).toContain('<string name="app_name">鼠鼠开炮</string>');
    const gradle = fs.readFileSync(path.join(ROOT, 'platforms/android-apk/android/app/build.gradle'), 'utf-8');
    // Keep legacy applicationId & monotonic versionCode (>= 100) for seamless in-place APK upgrade & save inheritance
    expect(gradle).toContain('applicationId "com.naiwa.pixelassault"');
    expect(gradle).toContain(`versionName "${pkg.version}"`);
  });

  it('strictly enforces Ascension Stage Level Caps on stage/flyer/milestone free star-ups and compensates capped levels in coins', () => {
    const save = createInitialSave();
    // Before Stage 20 cleared -> Lv.10 cap
    save.unlockedStage = 15;
    expect(getUnlockedHeroLevelCap(save)).toBe(10);
    save.heroes.basic.level = 10;
    const coinsBefore10 = save.coins;
    const res10 = grantBoundedHeroStarUp(save, 'basic', 1);
    expect(res10.newLevel).toBe(10);
    expect(res10.appliedLevels).toBe(0);
    expect(res10.cappedLevels).toBe(1);
    expect(res10.compensatedCoins).toBeGreaterThanOrEqual(800);
    expect(save.coins).toBe(coinsBefore10 + res10.compensatedCoins);

    // Stage 60 (past S20, BEFORE S100!) -> Lv.20 cap strictly enforced (never jumps to Lv.21/22!)
    save.unlockedStage = 60;
    save.clearedStages[20] = true;
    expect(getUnlockedHeroLevelCap(save)).toBe(20);
    save.heroes.angel = { unlocked: true, level: 20 };
    const coinsBefore20 = save.coins;
    const res20 = grantBoundedHeroStarUp(save, 'angel', 1);
    expect(res20.newLevel).toBe(20);
    expect(save.heroes.angel.level).toBe(20);
    expect(res20.cappedLevels).toBe(1);
    expect(save.coins).toBeGreaterThan(coinsBefore20);

    // 100-flyer reward before S100 also respects Lv.20 cap!
    save.totalFlyersSent = 100;
    save.heroes.dino = { unlocked: true, level: 19 };
    const flyRes = claimFlyer100GrandReward(save);
    expect(flyRes.ok).toBe(true);
    expect(save.heroes.dino.level).toBe(20);

    // After S100 cleared -> Lv.30 cap opens cleanly!
    save.unlockedStage = 101;
    save.clearedStages[100] = true;
    expect(getUnlockedHeroLevelCap(save)).toBe(30);
    const res30 = grantBoundedHeroStarUp(save, 'angel', 1);
    expect(res30.newLevel).toBe(21);
    expect(res30.appliedLevels).toBe(1);
  });

  it('round-trips offline save transfer codes with whitespace tolerance and checksum tamper detection', () => {
    const save = createInitialSave();
    save.coins = 88888;
    save.unlockedStage = 57;
    save.selectedStage = 56;
    save.heroes.wukong = { unlocked: true, level: 15 };
    save.clearedStages[56] = true;

    const code = encodeSaveTransferCode(save);
    expect(code.startsWith('SHUSHU1:')).toBe(true);

    // Simulate WeChat wrapping lines & spaces around the code
    const wrapped = `  ${code.slice(0, 24)}\n${code.slice(24, 90)}   \r\n${code.slice(90)}  `;
    const decoded = decodeSaveTransferCode(wrapped);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.report.save.coins).toBe(88888);
      expect(decoded.report.save.unlockedStage).toBe(57);
      expect(decoded.report.save.heroes.wukong?.level).toBe(15);
      expect(decoded.report.save.clearedStages[56]).toBe(true);
    }

    // Tampered code must fail checksum cleanly
    const tampered = `${code.slice(0, -4)}AAAA`;
    const bad = decodeSaveTransferCode(tampered);
    expect(bad.ok).toBe(false);
  });
});
