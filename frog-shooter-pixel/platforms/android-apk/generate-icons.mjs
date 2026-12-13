import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire('/Users/dizai/Documents/prj1/frog-shooter-pixel/package.json');
const { PNG } = require('pngjs');

const RAW_LOGO_PATH = '/Users/dizai/Documents/prj1/frog-shooter-pixel/raw-art/app_logo_agent.png';
const RES_DIR = '/Users/dizai/Documents/prj1/frog-shooter-pixel/platforms/android-apk/android/app/src/main/res';
const PUBLIC_DIR = '/Users/dizai/Documents/prj1/frog-shooter-pixel/public';

const srcPng = PNG.sync.read(fs.readFileSync(RAW_LOGO_PATH));
const { width: srcW, height: srcH, data: srcData } = srcPng;

// Sample bilinearly for crisp high-res icon downsampling without pixel shimmer
function sampleLogo(u, v) {
  const fx = Math.max(0, Math.min(srcW - 1, u * (srcW - 1)));
  const fy = Math.max(0, Math.min(srcH - 1, v * (srcH - 1)));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(srcW - 1, x0 + 1);
  const y1 = Math.min(srcH - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;

  const i00 = (y0 * srcW + x0) * 4;
  const i10 = (y0 * srcW + x1) * 4;
  const i01 = (y1 * srcW + x0) * 4;
  const i11 = (y1 * srcW + x1) * 4;

  const r =
    (srcData[i00] * (1 - tx) + srcData[i10] * tx) * (1 - ty) +
    (srcData[i01] * (1 - tx) + srcData[i11] * tx) * ty;
  const g =
    (srcData[i00 + 1] * (1 - tx) + srcData[i10 + 1] * tx) * (1 - ty) +
    (srcData[i01 + 1] * (1 - tx) + srcData[i11 + 1] * tx) * ty;
  const b =
    (srcData[i00 + 2] * (1 - tx) + srcData[i10 + 2] * tx) * (1 - ty) +
    (srcData[i01 + 2] * (1 - tx) + srcData[i11 + 2] * tx) * ty;
  return [Math.round(r), Math.round(g), Math.round(b)];
}

function insideRoundedRect(x, y, w, h, r) {
  if (x < 0 || x >= w || y < 0 || y >= h) return false;
  const cx = x < r ? r : x > w - r ? w - r : x;
  const cy = y < r ? r : y > h - r ? h - r : y;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function renderIcon(size, mode) {
  const png = new PNG({ width: size, height: size });
  const cx = size / 2;
  const cy = size / 2;
  const cornerR = size * 0.22;
  const edgeBg = [18, 27, 58]; // #121B3A matching ic_launcher_background.xml

  if (mode === 'foreground') {
    // Android Adaptive Icon foreground (108dp canvas; center 72dp = 66.7% is visible circle/squircle safe zone).
    // Frame Big-Head Agent Naiwa cleanly at 68% inset so full head + sunglasses + white collar + red tie
    // sit inside EVERY launcher mask (circle, squircle, rounded-square) with zero clipping!
    const innerSpan = size * 0.68;
    const offX = (size - innerSpan) * 0.5;
    const offY = (size - innerSpan) * 0.49;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const di = (y * size + x) * 4;
        const u = (x + 0.5 - offX) / innerSpan;
        const v = (y + 0.5 - offY) / innerSpan;
        if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
          const [r, g, b] = sampleLogo(u, v);
          png.data[di] = r;
          png.data[di + 1] = g;
          png.data[di + 2] = b;
          png.data[di + 3] = 255;
        } else {
          // Smooth radial edge bleed out to 108dp edges (zero dark box seam on any launcher shape!)
          const cu = Math.max(0, Math.min(1, u));
          const cv = Math.max(0, Math.min(1, v));
          const distOut = Math.min(1, Math.hypot(u - cu, v - cv) * 3.5);
          const [r, g, b] = sampleLogo(cu, cv);
          png.data[di] = Math.round(r * (1 - distOut) + edgeBg[0] * distOut);
          png.data[di + 1] = Math.round(g * (1 - distOut) + edgeBg[1] * distOut);
          png.data[di + 2] = Math.round(b * (1 - distOut) + edgeBg[2] * distOut);
          png.data[di + 3] = 255;
        }
      }
    }
    return PNG.sync.write(png);
  }

  const circleR = size * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let inside = false;
      if (mode === 'full') {
        inside = true;
      } else if (mode === 'rounded') {
        inside = insideRoundedRect(px, py, size, size, cornerR);
      } else if (mode === 'round') {
        inside = Math.hypot(px - cx, py - cy) <= circleR;
      }
      if (!inside) continue;
      const di = (y * size + x) * 4;
      const [r, g, b] = sampleLogo(px / size, py / size);
      png.data[di] = r;
      png.data[di + 1] = g;
      png.data[di + 2] = b;
      png.data[di + 3] = 255;
    }
  }
  return PNG.sync.write(png);
}

const MIPMAPS = [
  { dir: 'mipmap-mdpi', icon: 48, fg: 108 },
  { dir: 'mipmap-hdpi', icon: 72, fg: 162 },
  { dir: 'mipmap-xhdpi', icon: 96, fg: 216 },
  { dir: 'mipmap-xxhdpi', icon: 144, fg: 324 },
  { dir: 'mipmap-xxxhdpi', icon: 192, fg: 432 }
];

for (const m of MIPMAPS) {
  const dirPath = path.join(RES_DIR, m.dir);
  fs.mkdirSync(dirPath, { recursive: true });
  // Full-bleed edge-to-edge legacy icon (zero double-border / zero black-corner artifacts in OEM masks & APK installers!)
  fs.writeFileSync(path.join(dirPath, 'ic_launcher.png'), renderIcon(m.icon, 'full'));
  fs.writeFileSync(path.join(dirPath, 'ic_launcher_round.png'), renderIcon(m.icon, 'round'));
  fs.writeFileSync(path.join(dirPath, 'ic_launcher_foreground.png'), renderIcon(m.fg, 'foreground'));
}

// Export crisp Web favicon (128x128 rounded) & 512x512 Store/Mini-Game Icon (in releases/ to keep web/minigame slim)
fs.mkdirSync(PUBLIC_DIR, { recursive: true });
fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon.png'), renderIcon(128, 'rounded'));
const RELEASES_DIR = '/Users/dizai/Documents/prj1/frog-shooter-pixel/releases';
fs.mkdirSync(RELEASES_DIR, { recursive: true });
fs.writeFileSync(path.join(RELEASES_DIR, 'app_icon_512.png'), renderIcon(512, 'full'));

// Update all Android splash.png drawables with clean borderless Big-Head Agent Naiwa emblem on #0E0C16
for (const entry of fs.readdirSync(RES_DIR)) {
  if (!entry.startsWith('drawable')) continue;
  const splashPath = path.join(RES_DIR, entry, 'splash.png');
  if (!fs.existsSync(splashPath)) continue;
  const oldSplash = PNG.sync.read(fs.readFileSync(splashPath));
  const sw = oldSplash.width;
  const sh = oldSplash.height;
  const splash = new PNG({ width: sw, height: sh });
  for (let i = 0; i < sw * sh; i++) {
    splash.data[i * 4] = 14;
    splash.data[i * 4 + 1] = 12;
    splash.data[i * 4 + 2] = 22;
    splash.data[i * 4 + 3] = 255;
  }
  const badgeSize = Math.round(Math.min(sw, sh) * 0.42);
  const badgePng = PNG.sync.read(renderIcon(badgeSize, 'rounded'));
  const bx0 = Math.round((sw - badgeSize) * 0.5);
  const by0 = Math.round((sh - badgeSize) * 0.5);
  for (let y = 0; y < badgeSize; y++) {
    for (let x = 0; x < badgeSize; x++) {
      const si = (y * badgeSize + x) * 4;
      if (badgePng.data[si + 3] > 128) {
        const di = ((by0 + y) * sw + (bx0 + x)) * 4;
        splash.data[di] = badgePng.data[si];
        splash.data[di + 1] = badgePng.data[si + 1];
        splash.data[di + 2] = badgePng.data[si + 2];
        splash.data[di + 3] = 255;
      }
    }
  }
  fs.writeFileSync(splashPath, PNG.sync.write(splash));
}

console.log('✅ Regenerated clean full-bleed & 68% safe-zone adaptive Big-Head Agent Naiwa app icons & Android 12+ splashes!');
