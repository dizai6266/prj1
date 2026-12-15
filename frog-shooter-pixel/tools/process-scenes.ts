import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { PNG } from 'pngjs';

const ARTIFACT_DIR = '/Users/dizai/.gemini/antigravity/brain/35af07c9-f29a-48ec-a295-9cf65dc4539c';
const OUT_DIR = path.resolve('public/assets/scenes');

const SCENE_SOURCES: Record<string, string> = {
  scene_lilypad: 'scene_lilypad_1797311575187.jpg',
  scene_night_market: 'scene_night_market_v2_1797311732492.jpg',
  scene_volcano: 'scene_volcano_1797311688918.jpg',
  scene_pirate_deck: 'scene_pirate_deck_1797311594976.jpg',
  scene_cyber: 'scene_cyber_v2_1797311688928.jpg',
  scene_temple: 'scene_temple_v2_1797311708369.jpg',
  scene_frost_port: 'scene_frost_port_v2_1797311735387.jpg',
  scene_blood_castle: 'scene_blood_castle_1797311575193.jpg',
  scene_mushroom: 'scene_mushroom_1797311588816.jpg',
  scene_cosmos_temple: 'scene_cosmos_temple_1797311609043.jpg'
};

const OUT_W = 360;
const OUT_H = 480;
const BLEND_BAND = 64;
const SRC_H = OUT_H + BLEND_BAND; // 544

fs.mkdirSync(OUT_DIR, { recursive: true });
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'naiwa-scenes-'));

let totalBytes = 0;

for (const [sceneKey, srcName] of Object.entries(SCENE_SOURCES)) {
  const srcPath = path.join(ARTIFACT_DIR, srcName);
  if (!fs.existsSync(srcPath)) {
    throw new Error(`Missing source scene image: ${srcPath}`);
  }

  const tmpSrcPng = path.join(tmpDir, `${sceneKey}_src.png`);
  const tmpOutPng = path.join(tmpDir, `${sceneKey}_seamless.png`);
  const outJpg = path.join(OUT_DIR, `${sceneKey}.jpg`);

  // Step 1: Resize source to 360x544 PNG using macOS sips
  execFileSync('sips', ['-z', String(SRC_H), String(OUT_W), '-s', 'format', 'png', srcPath, '--out', tmpSrcPng], {
    stdio: 'ignore'
  });

  // Step 2: C1-continuous vertical seamless wrap (blend rows [0..63] with [480..543])
  const srcPng = PNG.sync.read(fs.readFileSync(tmpSrcPng));
  const outPng = new PNG({ width: OUT_W, height: OUT_H });

  for (let y = 0; y < OUT_H; y++) {
    const isBlend = y < BLEND_BAND;
    const t = isBlend ? y / BLEND_BAND : 1;
    const s = t * t * (3 - 2 * t); // smoothstep

    for (let x = 0; x < OUT_W; x++) {
      const dstIdx = (y * OUT_W + x) * 4;
      const idxTop = (y * OUT_W + x) * 4;
      if (isBlend) {
        const idxBot = ((y + OUT_H) * OUT_W + x) * 4;
        for (let c = 0; c < 3; c++) {
          const vTop = srcPng.data[idxTop + c];
          const vBot = srcPng.data[idxBot + c];
          outPng.data[dstIdx + c] = Math.round(vBot * (1 - s) + vTop * s);
        }
        outPng.data[dstIdx + 3] = 255;
      } else {
        outPng.data[dstIdx] = srcPng.data[idxTop];
        outPng.data[dstIdx + 1] = srcPng.data[idxTop + 1];
        outPng.data[dstIdx + 2] = srcPng.data[idxTop + 2];
        outPng.data[dstIdx + 3] = 255;
      }
    }
  }

  fs.writeFileSync(tmpOutPng, PNG.sync.write(outPng));

  // Step 3: Encode crisp compact JPEG (quality 80)
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', tmpOutPng, '--out', outJpg], {
    stdio: 'ignore'
  });

  const stat = fs.statSync(outJpg);
  totalBytes += stat.size;
  console.log(`Processed ${sceneKey}.jpg -> ${OUT_W}x${OUT_H}, ${(stat.size / 1024).toFixed(1)} KB`);
}

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(`All ${Object.keys(SCENE_SOURCES).length} seamless scenes written to ${OUT_DIR} (${(totalBytes / 1024).toFixed(1)} KB total)`);
