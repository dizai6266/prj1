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

    const scenesSrc = path.join(srcAssets, 'scenes');
    fs.cpSync(srcAssets, path.join(t.outDir, 'assets'), {
      recursive: true,
      filter: (src) => !src.endsWith('.woff2') && !src.startsWith(scenesSrc)
    });

    const subpkgDir = path.join(t.outDir, 'subpkg_scenes');
    let subpkgKb = '0.0';
    if (fs.existsSync(scenesSrc)) {
      fs.mkdirSync(path.join(subpkgDir, 'scenes'), { recursive: true });
      fs.cpSync(scenesSrc, path.join(subpkgDir, 'scenes'), { recursive: true });
      fs.writeFileSync(path.join(subpkgDir, 'game.js'), '// v6.0.0 Painted scene textures subpackage\n');
      subpkgKb = (dirTotalBytes(subpkgDir) / 1024).toFixed(1);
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
          },
          subpackages: fs.existsSync(subpkgDir)
            ? [{ name: 'subpkg_scenes', root: 'subpkg_scenes/' }]
            : []
        },
        null,
        2
      )
    );

    fs.writeFileSync(path.join(t.outDir, t.projectFile), JSON.stringify(t.projectJson, null, 2));

    const totalBytes = dirTotalBytes(t.outDir);
    const subpkgBytes = fs.existsSync(subpkgDir) ? dirTotalBytes(subpkgDir) : 0;
    const mainKb = ((totalBytes - subpkgBytes) / 1024).toFixed(1);
    const jsKb = (fs.statSync(path.join(t.outDir, 'game.js')).size / 1024).toFixed(1);
    console.log(
      `[pack-minigame] ${t.id.padEnd(6)} -> ${t.outDir} | game.js=${jsKb} KB | mainPkg=${mainKb} KB (< 4096 KB) | subpkg_scenes=${subpkgKb} KB`
    );
  }
}

packAll().catch((err) => {
  console.error(err);
  process.exit(1);
});
