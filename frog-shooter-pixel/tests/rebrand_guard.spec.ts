import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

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

describe('《鼠鼠开炮 v1.0.0》 Original IP & Copyright Compliance Guard', () => {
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

  it('uses 《鼠鼠开炮》 v1.0.0 branding on Web, Single-HTML, Mini-Game, and Android APK metadata', () => {
    expect(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf-8')).toContain('<title>鼠鼠开炮</title>');
    expect(fs.readFileSync(path.join(ROOT, 'tools/pack-html.ts'), 'utf-8')).toContain('鼠鼠开炮-v1.0.0.html');
    expect(fs.readFileSync(path.join(ROOT, 'tools/pack-minigame.ts'), 'utf-8')).toContain('鼠鼠开炮 - 微信小游戏包');
    const stringsXml = fs.readFileSync(
      path.join(ROOT, 'platforms/android-apk/android/app/src/main/res/values/strings.xml'),
      'utf-8'
    );
    expect(stringsXml).toContain('<string name="app_name">鼠鼠开炮</string>');
    const gradle = fs.readFileSync(path.join(ROOT, 'platforms/android-apk/android/app/build.gradle'), 'utf-8');
    expect(gradle).toContain('applicationId "com.marmot.pixelassault"');
    expect(gradle).toContain('versionName "1.0.0"');
  });
});
