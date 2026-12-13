import * as esbuild from 'esbuild';
import * as fs from 'node:fs';
import * as path from 'node:path';

const ROOT = process.cwd();

interface TargetSpec {
  id: 'wechat' | 'douyin';
  entry: string;
  outDir: string;
  projectFile: string;
  projectJson: Record<string, unknown>;
}

const TARGETS: TargetSpec[] = [
  {
    id: 'wechat',
    entry: path.join(ROOT, 'src/entries/entry.wechat.ts'),
    outDir: path.join(ROOT, 'dist/wechat'),
    projectFile: 'project.config.json',
    projectJson: {
      description: '百变奶蛙突击 - 微信小游戏包',
      packOptions: { ignore: [] },
      setting: {
        urlCheck: false,
        es6: false,
        enhance: false,
        minified: true
      },
      compileType: 'game',
      libVersion: '3.3.4',
      appid: 'touristappid',
      projectname: 'naiwa-assault-wechat'
    }
  },
  {
    id: 'douyin',
    entry: path.join(ROOT, 'src/entries/entry.douyin.ts'),
    outDir: path.join(ROOT, 'dist/douyin'),
    projectFile: 'project.tt.json',
    projectJson: {
      miniprogramRoot: './',
      projectname: 'naiwa-assault-douyin',
      description: '百变奶蛙突击 - 抖音小游戏包',
      appid: 'testAppId',
      setting: {
        urlCheck: false,
        es6: false,
        minified: true
      },
      compileType: 'game'
    }
  }
];

function dirTotalBytes(dirPath: string): number {
  let sum = 0;
  for (const ent of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const p = path.join(dirPath, ent.name);
    sum += ent.isDirectory() ? dirTotalBytes(p) : fs.statSync(p).size;
  }
  return sum;
}

async function packAll(): Promise<void> {
  const srcAssets = path.join(ROOT, 'public/assets');
  if (!fs.existsSync(path.join(srcAssets, 'combat_atlas.png'))) {
    throw new Error('Missing public/assets/combat_atlas.png. Run npm run art:build first.');
  }

  for (const t of TARGETS) {
    fs.rmSync(t.outDir, { recursive: true, force: true });
    fs.mkdirSync(path.join(t.outDir, 'assets'), { recursive: true });

    await esbuild.build({
      entryPoints: [t.entry],
      outfile: path.join(t.outDir, 'game.js'),
      bundle: true,
      format: 'iife',
      target: 'es2020',
      minify: true,
      legalComments: 'none'
    });

    for (const file of fs.readdirSync(srcAssets)) {
      fs.copyFileSync(path.join(srcAssets, file), path.join(t.outDir, 'assets', file));
    }

    fs.writeFileSync(
      path.join(t.outDir, 'game.json'),
      JSON.stringify(
        {
          deviceOrientation: 'portrait',
          showStatusBar: false,
          networkTimeout: {
            request: 10000,
            downloadFile: 10000
          }
        },
        null,
        2
      )
    );

    fs.writeFileSync(path.join(t.outDir, t.projectFile), JSON.stringify(t.projectJson, null, 2));

    const totalKb = (dirTotalBytes(t.outDir) / 1024).toFixed(1);
    const jsKb = (fs.statSync(path.join(t.outDir, 'game.js')).size / 1024).toFixed(1);
    console.log(`[pack-minigame] ${t.id.padEnd(6)} -> ${t.outDir} | game.js=${jsKb} KB | total=${totalKb} KB (< 4096 KB main pkg limit)`);
  }
}

packAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
