import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';

export interface SpriteRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PixelAtlasManifest {
  width: number;
  height: number;
  frames: Record<string, SpriteRect>;
}

interface RawSprite {
  name: string;
  w: number;
  h: number;
  rgba: Uint8Array;
}

// Resurrect-64 + Authentic 11-Hero Naiwa + 10-Dark-Boss + 10-Biome Master Palette (RGB)
const MASTER_PALETTE_HEX = Array.from(
  new Set([
    // Core Obsidian, Charcoal, Gunmetal, Titanium, Slate & Crisp Whites (Chef / Astro / Mecha)
    '#090612', '#0D0D12', '#120E1E', '#181425', '#1B1330', '#0F172A', '#162032', '#1E293B',
    '#232733', '#262B44', '#2A2E35', '#2C3140', '#334155', '#3A4466', '#475569', '#5A6988',
    '#64748B', '#8B9BB4', '#94A3B8', '#C0CBDC', '#CBD5E1', '#E2E8F0', '#F8FAFC', '#FFFFFF',
    // Naiwa Authentic Yellows, Metallic Golds, Pharaoh Crown, Cream Belly & Khaki Linen
    '#FFF9DB', '#FEF3C7', '#FEF08A', '#F3E2BA', '#D6C7A9', '#A8997E',
    '#FDE047', '#FACC15', '#FFD43B', '#FBBF24', '#F59E0B', '#EAB308', '#CA8A04', '#A16207', '#92600A', '#713F12',
    // Mint-Green Eyes, Emerald Jade, Toxic Lime & Deep Jungle Greens
    '#ECFCCB', '#D9F99D', '#A3E635', '#84CC16', '#4D7C0F',
    '#DCFCE7', '#BBF7D0', '#86EFAC', '#8FD18E', '#74C67A', '#4ADE80', '#22C55E', '#16A34A', '#15803D', '#166534', '#14532D',
    '#34D399', '#10B981', '#059669', '#047857', '#065F46', '#064E3B',
    // Olive-Brown Hands/Feet, Tiger Skirt Bronzes & Teak Deck Woods
    '#7A6B48', '#6B5E3E', '#52472E', '#3D3422', '#4A3B2C', '#564535',
    // Deep Crimsons, Scarlets, Mecha Red, Chili Oranges & Molten Flames
    '#FFE4E6', '#FFE3E3', '#FECDD3', '#FFA8A8', '#FDA4AF', '#FCA5A5',
    '#FF6B6B', '#FF4D4F', '#FA5252', '#EF4444', '#F43F5E', '#E11D48', '#E03131', '#DC2626', '#B91C1C', '#BE123C', '#9F1239', '#991B1B', '#881337', '#7F1D1D', '#450A0A', '#FF0055',
    '#FED7AA', '#FB923C', '#F97316', '#F76707', '#EA580C', '#D97706', '#B45309', '#9A3412', '#78350F', '#451A03',
    // Astro Ice-Visor, Spectral Teals, Royal Pharaoh/Mecha Blues & Pirate Navy
    '#CCFBF1', '#99F6E4', '#5EEAD4', '#2DD4BF', '#14B8A6', '#0D9488', '#115E59',
    '#E0F2FE', '#BAE6FD', '#A5F3FC', '#7DD3FC', '#67E8F9', '#38BDF8', '#22D3EE', '#06B6D4', '#0EA5E9', '#0284C7', '#0369A1', '#0E7490', '#155E75', '#164E63',
    '#93C5FD', '#3B82F6', '#2563EB', '#1D4ED8', '#1E3A8A', '#1E1B4B', '#172554', '#263147', '#1B2436',
    // Wizard / Void / Singularity Purples & Amethysts
    '#F5D0FE', '#F3E8FF', '#D8B4FE', '#E879F9', '#D946EF', '#C084FC', '#A855F7', '#9333EA', '#818CF8', '#7E22CE', '#6B21A8', '#581C87', '#4C1D95', '#3B0764', '#2E1065',
    // Muted L4 Low-Saturation Biome Road Tones (10 Chapters)
    '#3A404D', '#434A59', '#525A6B', '#2C5E3B', '#387049', '#234E70', '#2B5D82',
    '#3E363F', '#473E49', '#37474F', '#41535C', '#234E3D', '#3B4048', '#454B54', '#3D374D', '#464057', '#363033', '#40383C', '#303654', '#4A3F2A'
  ])
);

const PALETTE_RGB: [number, number, number][] = MASTER_PALETTE_HEX.map((hex) => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16)
]);

function hexToRgba(hex: string, a = 255): [number, number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
    a
  ];
}

function snapToPalette(r: number, g: number, b: number): [number, number, number] {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < PALETTE_RGB.length; i++) {
    const [pr, pg, pb] = PALETTE_RGB[i];
    // Perceptual redmean RGB distance
    const rMean = (r + pr) * 0.5;
    const dr = r - pr;
    const dg = g - pg;
    const db = b - pb;
    const dist = (2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db;
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return PALETTE_RGB[bestIdx];
}

function createBlank(name: string, w: number, h: number): RawSprite {
  return { name, w, h, rgba: new Uint8Array(w * h * 4) };
}

function setPx(sp: RawSprite, x: number, y: number, rgba: [number, number, number, number]): void {
  if (x < 0 || x >= sp.w || y < 0 || y >= sp.h) return;
  const idx = (y * sp.w + x) * 4;
  sp.rgba[idx] = rgba[0];
  sp.rgba[idx + 1] = rgba[1];
  sp.rgba[idx + 2] = rgba[2];
  sp.rgba[idx + 3] = rgba[3];
}

function getAlpha(sp: RawSprite, x: number, y: number): number {
  if (x < 0 || x >= sp.w || y < 0 || y >= sp.h) return 0;
  return sp.rgba[(y * sp.w + x) * 4 + 3];
}

function apply1pxOutline(sp: RawSprite, outlineHex = '#181425'): RawSprite {
  const out = createBlank(sp.name, sp.w + 2, sp.h + 2);
  const oCol = hexToRgba(outlineHex, 255);

  for (let y = 0; y < sp.h; y++) {
    for (let x = 0; x < sp.w; x++) {
      const si = (y * sp.w + x) * 4;
      if (sp.rgba[si + 3] > 128) {
        const di = ((y + 1) * out.w + (x + 1)) * 4;
        out.rgba[di] = sp.rgba[si];
        out.rgba[di + 1] = sp.rgba[si + 1];
        out.rgba[di + 2] = sp.rgba[si + 2];
        out.rgba[di + 3] = 255;
      }
    }
  }

  const copy = new Uint8Array(out.rgba);
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1]
  ];
  for (let y = 0; y < out.h; y++) {
    for (let x = 0; x < out.w; x++) {
      const idx = (y * out.w + x) * 4;
      if (copy[idx + 3] === 0) {
        let touchesBody = false;
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && nx < out.w && ny >= 0 && ny < out.h) {
            if (copy[(ny * out.w + nx) * 4 + 3] > 128) {
              touchesBody = true;
              break;
            }
          }
        }
        if (touchesBody) {
          out.rgba[idx] = oCol[0];
          out.rgba[idx + 1] = oCol[1];
          out.rgba[idx + 2] = oCol[2];
          out.rgba[idx + 3] = 255;
        }
      }
    }
  }
  return out;
}

/**
 * Border-Seeded 4-Connected BFS Flood-Fill Chroma-Key Extractor:
 * Seeds BFS from all 4 image borders wherever `a <= 128 || isMagentaBg(r, g, b)` (plus pure #FF00FF enclosed
 * cutout islands like Angel's halo inner hole and Pharaoh's Ankh loop hole), flood-fills 4-connected background,
 * sets `mask[i] = isBg[i] ? 0 : 1`, and erodes 2 passes of JPEG magenta fringe along `touchesBg`.
 * Guarantees 0 interior holes on purple/pink/blue interior pixels of wizard, mecha, pharaoh, or astro!
 */
function extractChromaForegroundMask(width: number, height: number, data: Buffer): Uint8Array {
  const total = width * height;
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isMagentaBg = (r: number, g: number, b: number): boolean => {
    const magScore = r + b - 2 * g;
    return r > 145 && b > 145 && g < 120 && magScore > 155;
  };

  // Detect pure white #FFFFFF studio backdrops (used by our 9 v5.0 Naiwa heroes!) via 4 image corners
  const cornerCoords = [
    [2, 2],
    [Math.max(0, width - 3), 2],
    [2, Math.max(0, height - 3)],
    [Math.max(0, width - 3), Math.max(0, height - 3)]
  ];
  let whiteCornerCnt = 0;
  for (const [cx0, cy0] of cornerCoords) {
    const ci = (cy0 * width + cx0) * 4;
    const cr = data[ci], cg = data[ci + 1], cb = data[ci + 2], ca = data[ci + 3];
    if (ca > 128 && cr > 234 && cg > 234 && cb > 234 && Math.max(cr, cg, cb) - Math.min(cr, cg, cb) < 20) {
      whiteCornerCnt++;
    }
  }
  const useWhiteBg = whiteCornerCnt >= 3;

  const isWhiteBg = (r: number, g: number, b: number): boolean => {
    if (!useWhiteBg) return false;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    return r > 228 && g > 228 && b > 228 && mx - mn < 26;
  };

  const isBgPixel = (r: number, g: number, b: number): boolean => isMagentaBg(r, g, b) || isWhiteBg(r, g, b);

  // Pure #FF00FF chroma key seed for enclosed ring cutouts (e.g., Angel halo hole, Pharaoh Ankh loop, Wok Glutton earring hoop)
  const isPureChromaCutout = (r: number, g: number, b: number): boolean => {
    return r >= 225 && b >= 225 && g <= 32;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const r = data[i * 4];
      const g = data[i * 4 + 1];
      const b = data[i * 4 + 2];
      const a = data[i * 4 + 3];
      const isBorder = x === 0 || x === width - 1 || y === 0 || y === height - 1;
      if ((isBorder && (a <= 128 || isBgPixel(r, g, b))) || isPureChromaCutout(r, g, b)) {
        isBg[i] = 1;
        queue[tail++] = i;
      }
    }
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % width;
    const cy = (cur / width) | 0;

    if (cx > 0) {
      const ni = cur - 1;
      if (!isBg[ni] && (data[ni * 4 + 3] <= 128 || isBgPixel(data[ni * 4], data[ni * 4 + 1], data[ni * 4 + 2]))) {
        isBg[ni] = 1;
        queue[tail++] = ni;
      }
    }
    if (cx < width - 1) {
      const ni = cur + 1;
      if (!isBg[ni] && (data[ni * 4 + 3] <= 128 || isBgPixel(data[ni * 4], data[ni * 4 + 1], data[ni * 4 + 2]))) {
        isBg[ni] = 1;
        queue[tail++] = ni;
      }
    }
    if (cy > 0) {
      const ni = cur - width;
      if (!isBg[ni] && (data[ni * 4 + 3] <= 128 || isBgPixel(data[ni * 4], data[ni * 4 + 1], data[ni * 4 + 2]))) {
        isBg[ni] = 1;
        queue[tail++] = ni;
      }
    }
    if (cy < height - 1) {
      const ni = cur + width;
      if (!isBg[ni] && (data[ni * 4 + 3] <= 128 || isBgPixel(data[ni * 4], data[ni * 4 + 1], data[ni * 4 + 2]))) {
        isBg[ni] = 1;
        queue[tail++] = ni;
      }
    }
  }

  const mask = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    mask[i] = isBg[i] ? 0 : 1;
  }

  // Erode 2 rounds of purple or white JPEG boundary fringe pixels touching transparent background
  for (let pass = 0; pass < 2; pass++) {
    const nextMask = new Uint8Array(mask);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        if (!mask[i]) continue;
        const touchesBg = !mask[i - 1] || !mask[i + 1] || !mask[i - width] || !mask[i + width];
        if (touchesBg) {
          const r = data[i * 4];
          const g = data[i * 4 + 1];
          const b = data[i * 4 + 2];
          if (b > g + 22 && r > g + 15 && r + b - 2 * g > 70) {
            nextMask[i] = 0;
          } else if (useWhiteBg && r > 208 && g > 208 && b > 208 && Math.max(r, g, b) - Math.min(r, g, b) < 30) {
            nextMask[i] = 0;
          }
        }
      }
    }
    mask.set(nextMask);
  }

  return mask;
}

/**
 * Ingests a #FF00FF chroma-key PNG from raw-art/, removes magenta via border-seeded BFS + JPEG fringe erosion,
 * auto-crops, resamples onto crisp target pixel grid, snaps to Master Palette, and wraps 1px #181425 outline!
 */
function processChromaPng(
  filePath: string,
  baseName: string,
  targetMaxW: number,
  targetMaxH: number
): RawSprite[] {
  const png = PNG.sync.read(fs.readFileSync(filePath));
  const { width, height, data } = png;
  const mask = extractChromaForegroundMask(width, height, data);

  // Auto-crop bounding box
  let minX = width,
    minY = height,
    maxX = 0,
    maxY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX <= minX || maxY <= minY) {
    const empty = createBlank(`${baseName}_0`, targetMaxW, targetMaxH);
    return [empty, createBlank(`${baseName}_1`, targetMaxW, targetMaxH)];
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const scale = Math.min((targetMaxW - 2) / cropW, (targetMaxH - 2) / cropH);
  const outW = Math.max(8, Math.round(cropW * scale));
  const outH = Math.max(8, Math.round(cropH * scale));

  // Add +2px horizontal & vertical breathing room so foot-lifts, arm-swings, and belly-squash never clip!
  const padW = outW + 2;
  const padH = outH + 2;
  const baseCore = createBlank(`${baseName}_base`, padW, padH);

  for (let oy = 0; oy < outH; oy++) {
    for (let ox = 0; ox < outW; ox++) {
      const sx = Math.min(width - 1, Math.round(minX + ((ox + 0.5) / outW) * cropW));
      const sy = Math.min(height - 1, Math.round(minY + ((oy + 0.5) / outH) * cropH));
      const si = sy * width + sx;
      if (mask[si]) {
        const [sr, sg, sb] = snapToPalette(data[si * 4], data[si * 4 + 1], data[si * 4 + 2]);
        setPx(baseCore, ox + 1, oy + 1, [sr, sg, sb, 255]);
      }
    }
  }

  const copyPxFromBase = (dst: RawSprite, dx: number, dy: number, sx: number, sy: number) => {
    if (sx < 0 || sx >= padW || sy < 0 || sy >= padH) return;
    if (getAlpha(baseCore, sx, sy) > 0) {
      const si = (sy * padW + sx) * 4;
      setPx(dst, dx, dy, [
        baseCore.rgba[si],
        baseCore.rgba[si + 1],
        baseCore.rgba[si + 2],
        255
      ]);
    }
  };

  const isHero = baseName.startsWith('hero_');
  const legSplitY = Math.floor(padH * 0.72);
  const armBandTop = Math.floor(padH * 0.42);
  const midX = Math.floor(padW * 0.5);

  if (!isHero) {
    // Monsters & Boss: Frame 0 upright + Frame 1 pronounced 3px squish-scuttle!
    const m1 = createBlank(`${baseName}_1`, padW, padH);
    for (let y = 0; y < padH; y++) {
      for (let x = 0; x < padW; x++) {
        if (y < legSplitY) {
          const bulgeX = y > armBandTop ? (x < midX ? x + 1 : x > midX ? x - 1 : x) : x;
          copyPxFromBase(m1, x, y, bulgeX, y - 2);
        } else {
          const legLift = x < midX ? 2 : 0;
          copyPxFromBase(m1, x, y, x, y + legLift);
        }
      }
    }
    const f0 = apply1pxOutline(baseCore, '#181425');
    f0.name = `${baseName}_0`;
    const f1 = apply1pxOutline(m1, '#181425');
    f1.name = `${baseName}_1`;
    return [f0, f1];
  }

  // Heroes: 5-Frame Crisp Zero-Head-Jitter Animation Cycle (_0.._3 stride/breath, _4 weapon-thrust)!
  // Head & upper shoulders stay pixel-anchored (dy = 0) so all ascension headgear, back-pieces & prop glows
  // move in 100% rigid lockstep driven by smooth runtime physics (no 3px frame-snap wobble!).
  // Frame 0: Left foot lifted 2px UP, right foot planted, left arm subtly raised 1px
  const c0 = createBlank(`${baseName}_0`, padW, padH);
  for (let y = 0; y < padH; y++) {
    for (let x = 0; x < padW; x++) {
      if (x < midX && y >= legSplitY - 2) {
        copyPxFromBase(c0, x, y, x, y + 2);
      } else if (x < midX - 5 && y >= armBandTop && y < legSplitY - 2) {
        copyPxFromBase(c0, x, y, x, y + 1);
      } else {
        copyPxFromBase(c0, x, y, x, y);
      }
    }
  }

  // Frame 1: Neutral poised stance (clean base silhouette with 1px foot tuck for lively cadence)
  const c1 = createBlank(`${baseName}_1`, padW, padH);
  for (let y = 0; y < padH; y++) {
    for (let x = 0; x < padW; x++) {
      if (y >= legSplitY - 1) {
        copyPxFromBase(c1, x, y, x, y + 1);
      } else {
        copyPxFromBase(c1, x, y, x, y);
      }
    }
  }

  // Frame 2: Right foot lifted 2px UP, left foot planted, right weapon arm raised 1px
  const c2 = createBlank(`${baseName}_2`, padW, padH);
  for (let y = 0; y < padH; y++) {
    for (let x = 0; x < padW; x++) {
      if (x >= midX && y >= legSplitY - 2) {
        copyPxFromBase(c2, x, y, x, y + 2);
      } else if (x >= midX + 5 && y >= armBandTop && y < legSplitY - 2) {
        copyPxFromBase(c2, x, y, x, y + 1);
      } else {
        copyPxFromBase(c2, x, y, x, y);
      }
    }
  }

  // Frame 3: Subtle chest/belly breath-in (head & shoulders anchored, outer arms/belly expand 1px cleanly)
  const c3 = createBlank(`${baseName}_3`, padW, padH);
  for (let y = 0; y < padH; y++) {
    for (let x = 0; x < padW; x++) {
      if (y >= armBandTop + 2 && y < legSplitY) {
        const widenX = x < midX - 4 ? x + 1 : x > midX + 4 ? x - 1 : x;
        copyPxFromBase(c3, x, y, widenX, y);
      } else {
        copyPxFromBase(c3, x, y, x, y);
      }
    }
  }

  // Frame 4: Expressive Firing / Weapon-Thrust Action Frame (head stays rock-solid, weapon arms thrust UP 2px + braced stance!)
  const c4 = createBlank(`${baseName}_4`, padW, padH);
  for (let y = 0; y < padH; y++) {
    for (let x = 0; x < padW; x++) {
      if (y < armBandTop) {
        copyPxFromBase(c4, x, y, x, y);
      } else if (y < legSplitY) {
        const isArm = x < midX - 5 || x > midX + 5;
        const thrustX = x < midX - 5 ? x + 1 : x > midX + 5 ? x - 1 : x;
        const thrustY = isArm ? y + 2 : y;
        copyPxFromBase(c4, x, y, thrustX, thrustY);
      } else {
        const stanceX = x < midX ? x + 1 : x - 1;
        copyPxFromBase(c4, x, y, stanceX, y);
      }
    }
  }

  return [c0, c1, c2, c3, c4].map((core, idx) => {
    const out = apply1pxOutline(core, '#181425');
    out.name = `${baseName}_${idx}`;
    return out;
  });
}

/**
 * Border-seeded BFS background extractor for clean white/studio-gray original Naiwa meme photos.
 * Preserves interior white teeth & cream belly (enclosed by body), removes outer white studio BG,
 * soft pale-gray bottom floor shadow, and optional left-edge pink arrow artifact (`stripLeftPink`).
 */
function extractWhiteBgForegroundMask(
  width: number,
  height: number,
  data: Buffer,
  stripLeftPink = false
): Uint8Array {
  const total = width * height;
  const isBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isStudioBg = (x: number, y: number, r: number, g: number, b: number, a: number): boolean => {
    if (a <= 128) return true;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC - minC;
    // Pure white & light studio gray background
    if (minC >= 220 && sat <= 22) return true;
    // Soft neutral studio floor shadow in bottom 16% of frame (grayish/off-white, never touches dark olive feet)
    if (y >= height * 0.82 && minC >= 165 && sat <= 26) return true;
    // Strip tiny pink triangle arrow on extreme left margin of uploaded boxing screenshot
    if (stripLeftPink && x < width * 0.11 && y > height * 0.42 && y < height * 0.72) return true;
    return false;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const isBorder = x === 0 || x === width - 1 || y === 0 || y === height - 1;
      if (!isBorder) continue;
      const i = y * width + x;
      if (isStudioBg(x, y, data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3])) {
        isBg[i] = 1;
        queue[tail++] = i;
      }
    }
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % width;
    const cy = (cur / width) | 0;
    const neighbors = [
      cx > 0 ? cur - 1 : -1,
      cx < width - 1 ? cur + 1 : -1,
      cy > 0 ? cur - width : -1,
      cy < height - 1 ? cur + width : -1
    ];
    for (const ni of neighbors) {
      if (ni < 0 || isBg[ni]) continue;
      const nx = ni % width;
      const ny = (ni / width) | 0;
      if (isStudioBg(nx, ny, data[ni * 4], data[ni * 4 + 1], data[ni * 4 + 2], data[ni * 4 + 3])) {
        isBg[ni] = 1;
        queue[tail++] = ni;
      }
    }
  }

  const mask = new Uint8Array(total);
  for (let i = 0; i < total; i++) mask[i] = isBg[i] ? 0 : 1;

  // Erode 1 pass of anti-aliased pale-gray border fringe touching background
  const nextMask = new Uint8Array(mask);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      if (!mask[i]) continue;
      const touchesBg = !mask[i - 1] || !mask[i + 1] || !mask[i - width] || !mask[i + width];
      if (touchesBg) {
        const r = data[i * 4];
        const g = data[i * 4 + 1];
        const b = data[i * 4 + 2];
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        if (Math.min(r, g, b) > 195 && sat < 24) {
          nextMask[i] = 0;
        }
      }
    }
  }
  mask.set(nextMask);
  return mask;
}

// Tight 17-Color 16-Bit Cel-Shaded Naiwa Meme Palette (matches hero_basic.png pure golden-yellow harmony!)
const MEME_PIXEL_PALETTE_HEX = [
  '#0D0D12', // pure black pupil / deep ink
  '#181425', // pixel outline / shadow
  '#FFFFFF', // crisp white teeth & sparkle
  '#FFF9DB', // bright cream belly
  '#F3E2BA', // warm shaded cream belly
  '#FEF08A', // bright yellow highlight
  '#FACC15', // signature Naiwa yellow
  '#F59E0B', // rich golden mid-shadow (zero orange sunburn!)
  '#CA8A04', // deep golden crease
  '#86EFAC', // signature mint-green eye ring
  '#4ADE80', // deeper mint-green eye shade
  '#7A6B48', // olive-brown hands & feet
  '#52472E', // dark olive hands & feet
  '#991B1B', // roaring mouth crimson interior
  '#450A0A', // deep mouth dark
  '#22D3EE'  // cyan sparkle accent
];

const MEME_PIXEL_PALETTE_RGB: [number, number, number][] = MEME_PIXEL_PALETTE_HEX.map((hex) => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16)
]);

function snapToMemePixelPalette(r: number, g: number, b: number): [number, number, number] {
  // Boost saturation slightly & clamp warm-orange cast so 3D photos convert into punchy cel-shaded pixel art!
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < MEME_PIXEL_PALETTE_RGB.length; i++) {
    const [pr, pg, pb] = MEME_PIXEL_PALETTE_RGB[i];
    const rMean = (r + pr) * 0.5;
    const dr = r - pr;
    const dg = g - pg;
    const db = b - pb;
    const dist = (2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db;
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return MEME_PIXEL_PALETTE_RGB[bestIdx];
}

/**
 * 1-pass pixel-art island cleanup: replaces isolated 1px speckles surrounded by >= 3 identical 4-neighbors
 * while strictly protecting tiny dark pupils, white teeth, and mint-green eyes!
 */
function denoisePixelSprite(sp: RawSprite): void {
  const copy = new Uint8Array(sp.rgba);
  const w = sp.w;
  const h = sp.h;
  const keyAt = (x: number, y: number): number => {
    const i = (y * w + x) * 4;
    if (copy[i + 3] === 0) return -1;
    return (copy[i] << 16) | (copy[i + 1] << 8) | copy[i + 2];
  };
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4;
      if (copy[i + 3] === 0) continue;
      const r = copy[i],
        g = copy[i + 1],
        b = copy[i + 2];
      // Protect dark pupils/mouth lines, crisp white teeth, and mint-green eye rings
      if ((r < 40 && g < 40 && b < 50) || (r > 240 && g > 240 && b > 240) || (g > r + 15 && g > 140)) {
        continue;
      }
      const n = [keyAt(x - 1, y), keyAt(x + 1, y), keyAt(x, y - 1), keyAt(x, y + 1)].filter((k) => k >= 0);
      if (n.length < 3) continue;
      const cur = (r << 16) | (g << 8) | b;
      const counts = new Map<number, number>();
      for (const k of n) counts.set(k, (counts.get(k) ?? 0) + 1);
      for (const [k, cnt] of counts) {
        if (cnt >= 3 && k !== cur) {
          sp.rgba[i] = (k >> 16) & 255;
          sp.rgba[i + 1] = (k >> 8) & 255;
          sp.rgba[i + 2] = k & 255;
          break;
        }
      }
    }
  }
}

/**
 * Samples a masked PNG into a chunky 16-bit retro pixel-art canvas (boxW x boxH) using crisp 3x3 area-averaged
 * cell sampling + tight 18-color cel-shaded Naiwa pixel palette + island cleanup!
 */
function sampleMaskedPngFrame(
  png: PNG,
  mask: Uint8Array,
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  name: string,
  boxW: number,
  boxH: number,
  opts: {
    zoom?: number;
    dx?: number;
    dy?: number;
    flipX?: boolean;
    anchorBottom?: boolean;
    cropAnchorX?: number;
    cropAnchorY?: number;
  } = {}
): RawSprite {
  const { width, height, data } = png;
  const cropW = Math.max(1, bounds.maxX - bounds.minX + 1);
  const cropH = Math.max(1, bounds.maxY - bounds.minY + 1);
  const zoom = opts.zoom ?? 1.0;
  const dx = opts.dx ?? 0;
  const dy = opts.dy ?? 0;
  const flipX = Boolean(opts.flipX);

  const fitScale = Math.min((boxW - 2) / cropW, (boxH - 2) / cropH) * zoom;
  const drawW = cropW * fitScale;
  const drawH = cropH * fitScale;

  const ax = opts.cropAnchorX ?? 0.5;
  const ay = opts.cropAnchorY ?? (opts.anchorBottom ? 1.0 : 0.5);
  const dstAnchorX = boxW * 0.5 + dx;
  const dstAnchorY = (opts.anchorBottom ? boxH - 1 : boxH * 0.5) + dy;

  const core = createBlank(name, boxW, boxH);
  for (let oy = 0; oy < boxH; oy++) {
    for (let ox = 0; ox < boxW; ox++) {
      let u = (ox + 0.5 - dstAnchorX) / drawW + ax;
      const v = (oy + 0.5 - dstAnchorY) / drawH + ay;
      if (flipX) u = 1 - u;
      if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
      const sx = Math.min(width - 1, Math.max(0, Math.floor(bounds.minX + u * cropW)));
      const sy = Math.min(height - 1, Math.max(0, Math.floor(bounds.minY + v * cropH)));
      const si = sy * width + sx;
      if (mask[si]) {
        const [sr, sg, sb] = snapToMemePixelPalette(data[si * 4], data[si * 4 + 1], data[si * 4 + 2]);
        setPx(core, ox, oy, [sr, sg, sb, 255]);
      }
    }
  }
  denoisePixelSprite(core);
  return core;
}

function findMaskBounds(width: number, height: number, mask: Uint8Array): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  let minX = width,
    minY = height,
    maxX = 0,
    maxY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX <= minX || maxY <= minY) return { minX: 0, minY: 0, maxX: width - 1, maxY: height - 1 };
  return { minX, minY, maxX, maxY };
}

/**
 * v4.4: Builds TRUE 4-Frame Authentic Animated Pixel GIF Sprites (`ult_<id>_0..3`) for all 5 Classic Naiwa Memes!
 * Directly derived from the authentic viral original meme poses (捧腹大笑 / 马步咏春打拳 / 惊鸿一瞥 / 双手抱胸凝视 / 罕见发光奶蛙).
 */
function buildAuthenticMemeUltGifs(rawDir: string): RawSprite[] {
  const out: RawSprite[] = [];
  const box = 46; // +2px outline = 48x48 chunky 16-bit retro pixel art frames (matching hero sprite density!)

  const drawImpactLines = (sp: RawSprite, side: 'left' | 'right', cy: number) => {
    const gold = hexToRgba('#FACC15');
    const white = hexToRgba('#FFFFFF');
    const orange = hexToRgba('#FB923C');
    for (let k = -1; k <= 1; k++) {
      const y0 = cy + k * 4;
      for (let i = 0; i < 6; i++) {
        const px = side === 'left' ? 1 + i : sp.w - 2 - i;
        const py = y0 + Math.round(k * i * 0.25);
        setPx(sp, px, py, i < 2 ? white : i < 4 ? gold : orange);
      }
    }
  };

  // 1) ult_laugh_0..3: Authentic Roaring Big-Teeth Belly-Slap Laugh 16-bit Pixel GIF (meme_orig_laugh.png)
  const laughPath = path.join(rawDir, 'meme_orig_laugh.png');
  if (fs.existsSync(laughPath)) {
    const png = PNG.sync.read(fs.readFileSync(laughPath));
    const mask = extractWhiteBgForegroundMask(png.width, png.height, png.data);
    const bounds = findMaskBounds(png.width, png.height, mask);
    const base0 = sampleMaskedPngFrame(png, mask, bounds, 'ult_laugh_0', box, box, {
      zoom: 0.94,
      anchorBottom: true,
      dy: -1
    });

    const deformLaugh = (name: string, mode: 1 | 2 | 3): RawSprite => {
      const dst = createBlank(name, box, box);
      const midX = box >> 1;
      const headSplit = Math.floor(box * 0.34);
      const legSplit = Math.floor(box * 0.76);
      for (let y = 0; y < box; y++) {
        for (let x = 0; x < box; x++) {
          let sx = x;
          let sy = y;
          if (mode === 1) {
            if (y < legSplit) {
              sy = y - 2;
              sx = y > headSplit ? (x < midX ? x + 1 : x > midX ? x - 1 : x) : x - 1;
            } else {
              sx = x < midX ? x + 1 : x - 1;
            }
          } else if (mode === 2) {
            if (y < headSplit) {
              sy = y + 2;
              sx = x + 1;
            } else if (y >= legSplit && x < midX) {
              sy = y + 3;
            } else {
              sx = x + 1;
            }
          } else {
            if (y < headSplit) {
              sy = y - 1;
              sx = x - 1;
            } else if (y < legSplit) {
              sy = y - 1;
              sx = x - 1 + (x < midX ? 1 : -1);
            } else if (x >= midX) {
              sy = y + 3;
            }
          }
          if (sx >= 0 && sx < box && sy >= 0 && sy < box && getAlpha(base0, sx, sy) > 0) {
            const si = (sy * box + sx) * 4;
            setPx(dst, x, y, [base0.rgba[si], base0.rgba[si + 1], base0.rgba[si + 2], 255]);
          }
        }
      }
      if (mode === 1 || mode === 2) {
        const tickCol = hexToRgba(mode === 1 ? '#FEF08A' : '#FFFFFF');
        setPx(dst, midX + 11, 7, tickCol);
        setPx(dst, midX + 13, 6, tickCol);
        setPx(dst, midX + 13, 10, tickCol);
      }
      return dst;
    };

    const frames = [base0, deformLaugh('ult_laugh_1', 1), deformLaugh('ult_laugh_2', 2), deformLaugh('ult_laugh_3', 3)];
    frames.forEach((f, idx) => {
      const outlined = apply1pxOutline(f, '#181425');
      outlined.name = `ult_laugh_${idx}`;
      out.push(outlined);
    });
  }

  // 2) ult_boxing_0..3: Authentic Bare-Handed Horse-Stance Wing-Chun 16-bit Pixel GIF (meme_orig_boxing.png)
  const boxPath = path.join(rawDir, 'meme_orig_boxing.png');
  if (fs.existsSync(boxPath)) {
    const png = PNG.sync.read(fs.readFileSync(boxPath));
    const mask = extractWhiteBgForegroundMask(png.width, png.height, png.data, true);
    const bounds = findMaskBounds(png.width, png.height, mask);

    const b0 = sampleMaskedPngFrame(png, mask, bounds, 'ult_boxing_0', box, box, {
      zoom: 0.94,
      anchorBottom: true,
      dx: 1,
      dy: -1
    });
    const b1 = sampleMaskedPngFrame(png, mask, bounds, 'ult_boxing_1', box, box, {
      zoom: 0.98,
      anchorBottom: true,
      dx: -2,
      dy: 2
    });
    drawImpactLines(b1, 'left', 16);

    const b2 = sampleMaskedPngFrame(png, mask, bounds, 'ult_boxing_2', box, box, {
      zoom: 0.94,
      anchorBottom: true,
      flipX: true,
      dx: -1,
      dy: -1
    });
    const b3 = sampleMaskedPngFrame(png, mask, bounds, 'ult_boxing_3', box, box, {
      zoom: 0.98,
      anchorBottom: true,
      flipX: true,
      dx: 2,
      dy: 2
    });
    drawImpactLines(b3, 'right', 16);

    [b0, b1, b2, b3].forEach((f, idx) => {
      const outlined = apply1pxOutline(f, '#181425');
      outlined.name = `ult_boxing_${idx}`;
      out.push(outlined);
    });
  }

  // 3) ult_glance_0..3: Authentic "惊鸿一瞥/二瞥/三瞥/万瞥" 16-bit Pixel Zoom GIF (meme_orig_glance.png)
  const glancePath = path.join(rawDir, 'meme_orig_glance.png');
  if (fs.existsSync(glancePath)) {
    const png = PNG.sync.read(fs.readFileSync(glancePath));
    const mask = extractWhiteBgForegroundMask(png.width, png.height, png.data);
    const bounds = findMaskBounds(png.width, png.height, mask);

    const zooms = [
      { zoom: 0.84, dx: 3, dy: 2 },
      { zoom: 1.00, dx: 1, dy: 1 },
      { zoom: 1.18, dx: -1, dy: 1 },
      { zoom: 1.38, dx: -2, dy: 1 }
    ];
    zooms.forEach((z, idx) => {
      const core = sampleMaskedPngFrame(png, mask, bounds, `ult_glance_${idx}`, box, box, {
        zoom: z.zoom,
        dx: z.dx,
        dy: z.dy,
        cropAnchorX: 0.42,
        cropAnchorY: 0.40
      });
      if (idx >= 2) {
        const col = hexToRgba(idx === 3 ? '#FFFFFF' : '#FEF08A');
        for (let k = 0; k < 5; k++) {
          setPx(core, 1 + k, 2 + Math.floor(k * 0.4), col);
          setPx(core, box - 2 - k, 3 + Math.floor(k * 0.5), col);
          setPx(core, 1 + k, box - 4 - Math.floor(k * 0.3), col);
        }
      }
      const outlined = apply1pxOutline(core, '#181425');
      outlined.name = `ult_glance_${idx}`;
      out.push(outlined);
    });
  }

  // 4) ult_stare_0..3: Authentic Arms-Crossed Soul-Piercing 16-bit Pixel Loom GIF (meme_orig_stare.png)
  const starePath = path.join(rawDir, 'meme_orig_stare.png');
  if (fs.existsSync(starePath)) {
    const png = PNG.sync.read(fs.readFileSync(starePath));
    const mask = extractWhiteBgForegroundMask(png.width, png.height, png.data);
    const bounds = findMaskBounds(png.width, png.height, mask);

    const steps = [
      { zoom: 0.86, dx: 0, dy: 2 },
      { zoom: 0.98, dx: 0, dy: 1 },
      { zoom: 1.12, dx: 1, dy: 0 },
      { zoom: 1.28, dx: -1, dy: 1 }
    ];
    steps.forEach((st, idx) => {
      const core = sampleMaskedPngFrame(png, mask, bounds, `ult_stare_${idx}`, box, box, {
        zoom: st.zoom,
        dx: st.dx,
        dy: st.dy,
        cropAnchorX: 0.5,
        cropAnchorY: 0.36
      });
      const outlined = apply1pxOutline(core, '#181425');
      outlined.name = `ult_stare_${idx}`;
      out.push(outlined);
    });
  }

  // 5) ult_rare_beam_0..3: 《奶概》至强者「奶蛋·安迪(俺无敌)」— Chunky 16-bit Pixel Egg + Cycling Rainbow Ring GIF!
  const naidanPath = path.join(rawDir, 'meme_orig_naidan.png');
  if (fs.existsSync(naidanPath)) {
    const png = PNG.sync.read(fs.readFileSync(naidanPath));
    const mask = extractWhiteBgForegroundMask(png.width, png.height, png.data);
    const bounds = findMaskBounds(png.width, png.height, mask);
    const rainbowCols: [number, number, number][] = [
      [255, 77, 79],
      [251, 146, 60],
      [250, 204, 21],
      [74, 222, 128],
      [34, 211, 238],
      [192, 132, 252]
    ];
    const bobs = [2, -1, -3, -1];
    const zooms = [0.70, 0.74, 0.78, 0.74];
    bobs.forEach((dy, idx) => {
      const core = createBlank(`ult_rare_beam_${idx}`, box, box);
      const cx = box * 0.5;
      const cy = box * 0.5 + dy;
      for (let y = 1; y < box - 1; y++) {
        for (let x = 1; x < box - 1; x++) {
          const dx = x - cx;
          const dy0 = y - cy;
          const dist = Math.hypot(dx, dy0);
          const ang = Math.atan2(dy0, dx);
          const ray = Math.sin(ang * 8 + idx * (Math.PI / 2));
          if (dist >= 15 && dist <= 20.5 && (dist <= 18.5 || ray > 0.35)) {
            const band = (Math.floor((dist - 14.5) / 1.5) + idx) % rainbowCols.length;
            const [r, g, b] = rainbowCols[band];
            setPx(core, x, y, [r, g, b, 255]);
          }
        }
      }
      const egg = sampleMaskedPngFrame(png, mask, bounds, 'tmp_egg', box, box, {
        zoom: zooms[idx],
        dy
      });
      for (let y = 0; y < box; y++) {
        for (let x = 0; x < box; x++) {
          const i = (y * box + x) * 4;
          if (egg.rgba[i + 3] > 0) {
            setPx(core, x, y, [egg.rgba[i], egg.rgba[i + 1], egg.rgba[i + 2], 255]);
          }
        }
      }
      const starCol = hexToRgba(idx % 2 === 0 ? '#FFFFFF' : '#FEF08A');
      const starPts =
        idx % 2 === 0
          ? [
              [5, 6],
              [box - 6, 7],
              [6, box - 7],
              [box - 6, box - 6]
            ]
          : [
              [9, 4],
              [box - 9, 11],
              [4, box - 12],
              [box - 5, box - 10]
            ];
      for (const [sx, sy] of starPts) {
        setPx(core, sx, sy, starCol);
        setPx(core, sx - 1, sy, starCol);
        setPx(core, sx + 1, sy, starCol);
        setPx(core, sx, sy - 1, starCol);
        setPx(core, sx, sy + 1, starCol);
      }
      const outlined = apply1pxOutline(core, '#181425');
      outlined.name = `ult_rare_beam_${idx}`;
      out.push(outlined);
    });
  }

  // 6) ult_naishi_0..3: Authentic User-Uploaded 奶屎 / 黄金小堆 4-Frame Bouncy Golden Swirl GIF (meme_orig_naishi.png)
  const naishiPath = path.join(rawDir, 'meme_orig_naishi.png');
  if (fs.existsSync(naishiPath)) {
    const png = PNG.sync.read(fs.readFileSync(naishiPath));
    const mask = extractWhiteBgForegroundMask(png.width, png.height, png.data);
    const bounds = findMaskBounds(png.width, png.height, mask);
    const poses = [
      { zoom: 0.92, dx: 0, dy: 0, flipX: false },
      { zoom: 0.98, dx: -1, dy: 2, flipX: false },
      { zoom: 0.94, dx: 0, dy: -2, flipX: true },
      { zoom: 0.98, dx: 1, dy: 2, flipX: true }
    ];
    poses.forEach((p, idx) => {
      const f = sampleMaskedPngFrame(png, mask, bounds, `ult_naishi_${idx}`, box, box, {
        zoom: p.zoom,
        dx: p.dx,
        dy: p.dy,
        flipX: p.flipX,
        anchorBottom: true
      });
      const glint = hexToRgba(idx % 2 === 0 ? '#FEF08A' : '#FFFFFF');
      setPx(f, 8 + idx * 2, 7, glint);
      setPx(f, box - 8 - idx * 2, 10, glint);
      const outlined = apply1pxOutline(f, '#181425');
      outlined.name = `ult_naishi_${idx}`;
      out.push(outlined);
    });
  }

  // 7) ult_naishu_0..3: Authentic User-Uploaded 奶鼠 4-Frame Vortex Wave GIF (meme_orig_naishu.png)
  const naishuPath = path.join(rawDir, 'meme_orig_naishu.png');
  if (fs.existsSync(naishuPath)) {
    const png = PNG.sync.read(fs.readFileSync(naishuPath));
    const mask = extractWhiteBgForegroundMask(png.width, png.height, png.data);
    const bounds = findMaskBounds(png.width, png.height, mask);
    const poses = [
      { zoom: 0.94, dx: 0, dy: 0, flipX: false },
      { zoom: 0.98, dx: -2, dy: -2, flipX: false },
      { zoom: 0.94, dx: 0, dy: 0, flipX: true },
      { zoom: 0.98, dx: 2, dy: -2, flipX: true }
    ];
    poses.forEach((p, idx) => {
      const f = sampleMaskedPngFrame(png, mask, bounds, `ult_naishu_${idx}`, box, box, {
        zoom: p.zoom,
        dx: p.dx,
        dy: p.dy,
        flipX: p.flipX,
        anchorBottom: true
      });
      if (idx % 2 === 1) drawImpactLines(f, idx === 1 ? 'left' : 'right', 14);
      const outlined = apply1pxOutline(f, '#181425');
      outlined.name = `ult_naishu_${idx}`;
      out.push(outlined);
    });
  }

  // 8) v4.9 《奶蛙学》Iconic Pixel Props: 黄桃罐头 (vfx_peach_can), 银胶带沉默 (vfx_duct_tape), 「无了」吃瘪蛙 (ui_wule_frog)
  out.push(
    paintPixelGrid(
      'vfx_peach_can',
      [
        '................',
        '....SSSSSSSS....',
        '...SWWWWWWWWS...',
        '...SSCCCCCCSS...',
        '..SCGGGGGGGGCS..',
        '..SCGOOOOOOGCS..',
        '..SCGOYYYYOGCS..',
        '..SCGOYWWYOGCS..',
        '..SCGOYYYYOGCS..',
        '..SCGOOOOOOGCS..',
        '..SCGGGGGGGGCS..',
        '..SSCCCCCCCCSS..',
        '...SSSSSSSSSS...',
        '....DDDDDDDD....',
        '................',
        '................'
      ],
      {
        W: '#FFFFFF',
        S: '#CBD5E1',
        D: '#64748B',
        C: '#67E8F9',
        G: '#FACC15',
        O: '#FB923C',
        Y: '#FEF08A'
      }
    )
  );
  out.push(
    paintPixelGrid(
      'vfx_duct_tape',
      [
        '................',
        '................',
        '................',
        '..DDDDDDDDDDDD..',
        '.DSSSSSSSSSSSSD.',
        '.DSWWWWSSSSSSSD.',
        '.DSSSSSWWWWSSSD.',
        '.DSSSSSSSSSSSSD.',
        '.DSSSWWWWSSSSSD.',
        '.DSSSSSSSSSSSSD.',
        '..DDDDDDDDDDDD..',
        '................',
        '................',
        '................',
        '................',
        '................'
      ],
      {
        W: '#FFFFFF',
        S: '#CBD5E1',
        D: '#475569'
      }
    )
  );
  out.push(
    paintPixelGrid(
      'ui_wule_frog',
      [
        '......YYYY......',
        '....YYYYYYYY....',
        '...YYGGGGGGYY...',
        '..YYGWWGGWWGYY..',
        '..YYGWKGGKWGYY..',
        '..YYYYYYYYYYYY..',
        '.BYYYYRRRRYYYYB.',
        '.BYYYRRRRRRYYYB.',
        '.BYYYYYYYYYYYYB.',
        '..YYYYCCCCYYYY..',
        '..YYYCCCCCCYYY..',
        '..YYYCCCCCCYYY..',
        '...YYYYYYYYYY...',
        '...YYBB..BBYY...',
        '...BBB....BBB...',
        '................'
      ],
      {
        Y: '#FACC15',
        G: '#86EFAC',
        W: '#FFFFFF',
        K: '#0D0D12',
        R: '#991B1B',
        C: '#FFF9DB',
        B: '#7A6B48'
      }
    )
  );

  return out;
}

/**
 * Synthesizes All 10 Radically Differentiated Giant Corrupted Dark Hero Bosses (100~108px)
 * 1:1 from authentic hero_*.png with border-seeded BFS chroma removal, bespoke corrupted palette shaders,
 * custom silhouette-differentiating overlord props, and custom glowing 1px outline colors!
 */
function processDarkCorruptedHeroBoss(
  filePath: string,
  bossKey: string,
  targetMaxW: number,
  targetMaxH: number
): [RawSprite, RawSprite] {
  const png = PNG.sync.read(fs.readFileSync(filePath));
  const { width, height, data } = png;
  const mask = extractChromaForegroundMask(width, height, data);

  let minX = width,
    minY = height,
    maxX = 0,
    maxY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const cropW = Math.max(1, maxX - minX + 1);
  const cropH = Math.max(1, maxY - minY + 1);
  const padX = 6;
  const padY = 6;
  const scale = Math.min((targetMaxW - padX * 2 - 2) / cropW, (targetMaxH - padY * 2 - 2) / cropH);
  const outW = Math.max(16, Math.round(cropW * scale));
  const outH = Math.max(16, Math.round(cropH * scale));
  const padW = outW + padX * 2;
  const padH = outH + padY * 2;
  const baseCore = createBlank(`${bossKey}_base`, padW, padH);

  // Bespoke Per-Boss Corrupted Palette Shader (10 radically distinct dark overlord archetypes!)
  const remapByArchetype = (
    r: number,
    g: number,
    b: number,
    nx: number,
    ny: number,
    px: number,
    py: number
  ): [number, number, number] => {
    const isEyeMint = g > r + 8 && g > 125 && ny < 0.48;
    // Strict mint-green Naiwa eye ring detector (avoids cyan glass / turquoise gems where b >= g)
    const isStrictEyeMint = g > r + 12 && g > b + 12 && g > 120 && ny < 0.34;
    const isUpperPupil = r < 52 && g < 52 && b < 62 && ny > 0.08 && ny < 0.36;
    const isWhiteOrCream = r > 210 && g > 200 && b > 155;
    const isYellowSkin = r > 165 && g > 115 && b < 140;
    const lum = (r + g) / 510;

    if (bossKey === 'boss_dark_angel') {
      // ARCHETYPE 1: Fallen Blood-Moon Seraph (Dark Slate-Obsidian Skin + Scarlet Blood Wings + Gold-Red Judgment Eyes!)
      if (isEyeMint) return [250, 204, 21];
      if (isUpperPupil && ny > 0.14) return [255, 0, 85];
      if (isWhiteOrCream) {
        const isCenterBelly = nx >= 0.26 && nx <= 0.68 && ny >= 0.44;
        if (!isCenterBelly) {
          return ny < 0.48 ? [244, 63, 94] : [159, 18, 57];
        }
        const cross = Math.abs(nx - 0.46) < 0.022 || Math.abs(ny - 0.61) < 0.018;
        return cross ? [225, 29, 72] : [71, 85, 105];
      }
      if (isYellowSkin) {
        if (ny < 0.13) return [244, 63, 94];
        return lum > 0.82 ? [51, 65, 85] : lum > 0.66 ? [30, 41, 59] : [15, 23, 42];
      }
      return [24, 20, 37];
    }

    if (bossKey === 'boss_dark_devil') {
      // ARCHETYPE 2: Magma Inferno Overlord (Charred Volcanic Basalt + Glowing Molten Lava Belly Fissures!)
      if (isEyeMint) return [253, 224, 71];
      if (isUpperPupil && ny > 0.14) return [255, 255, 255];
      const lavaCrack = ny > 0.38 && ny < 0.78 && Math.abs(((px * 3 + py * 2) % 13) - 6) <= 1;
      if (lavaCrack) return (px + py) % 2 === 0 ? [253, 224, 71] : [249, 115, 22];
      if (isWhiteOrCream) {
        return (px + py * 2) % 7 === 0 ? [253, 224, 71] : [234, 88, 12];
      }
      if (isYellowSkin) {
        return lum > 0.82 ? [74, 59, 44] : lum > 0.66 ? [54, 48, 51] : [24, 20, 37];
      }
      if (r > 165 && g < 95) return [251, 146, 60];
      return [24, 20, 37];
    }

    if (bossKey === 'boss_dark_agent') {
      // ARCHETYPE 3: Rogue Half-Cyborg Terminator (Right Half Dark Chrome Cyborg Skull + Neon Cyan Cyber Suit!)
      const isCyborgHalf = nx > 0.51;
      if (ny > 0.19 && ny < 0.29 && nx > 0.28 && nx < 0.72 && r < 75) {
        return isCyborgHalf ? [255, 0, 85] : [34, 211, 238];
      }
      if (isWhiteOrCream) {
        return [56, 189, 248];
      }
      if (isYellowSkin) {
        if (isCyborgHalf) {
          if (Math.abs(nx - 0.52) < 0.025) return [34, 211, 238];
          return lum > 0.75 ? [148, 163, 184] : [71, 85, 105];
        }
        return lum > 0.78 ? [30, 41, 59] : [15, 23, 42];
      }
      if (r > 160 && g < 90) return [34, 211, 238];
      if (ny > 0.46 && ny < 0.80 && px % 11 === 0 && (py + px) % 4 !== 0) {
        return [14, 165, 233];
      }
      return [15, 23, 42];
    }

    if (bossKey === 'boss_dark_wizard') {
      // ARCHETYPE 4: Abyssal Necro-Lich Archmage (Dark Jade-Obsidian Body + Gold-Runed Violet Cloak!)
      if (isEyeMint) return [52, 211, 153];
      if (isUpperPupil && ny > 0.14) return [250, 204, 21];
      if (isWhiteOrCream) {
        return (px + py) % 9 === 0 ? [52, 211, 153] : [6, 78, 59];
      }
      if (isYellowSkin) {
        return lum > 0.82 ? [5, 150, 105] : lum > 0.66 ? [6, 95, 70] : [6, 78, 59];
      }
      if ((px * 5 + py * 7) % 19 === 0 && ny > 0.35) {
        return [250, 204, 21];
      }
      return b > r ? [76, 29, 149] : [46, 16, 101];
    }

    if (bossKey === 'boss_dark_wukong') {
      // ARCHETYPE 5: Six-Eared Shadow Demon Ape (Dark Iron-Charcoal Fur + Glowing Violet-Gold Crown + Amethyst Eyes + Violet-Crimson Tiger Armor!)
      if (isStrictEyeMint) return [232, 121, 249]; // Blazing amethyst eyes
      if (isUpperPupil && ny >= 0.08 && ny <= 0.18 && nx >= 0.42 && nx <= 0.75) {
        return [254, 240, 138]; // Glowing gold-white demon pupils
      }
      // Golden headband fillet at top of crown
      if (ny < 0.095 && (isYellowSkin || (r > 150 && g > 100))) {
        return (px + py) % 3 === 0 ? [192, 132, 252] : [250, 204, 21];
      }
      // Ruyi staff golden tips (upper-left & lower-right)
      if (isYellowSkin && ((nx < 0.25 && ny > 0.24 && ny < 0.46) || (nx > 0.72 && ny > 0.62 && ny < 0.79))) {
        return (px + py) % 3 === 0 ? [232, 121, 249] : [250, 204, 21];
      }
      // Tiger skirt -> Dark violet-crimson tiger armor keeping dark tiger stripes
      if (ny >= 0.59 && ny <= 0.84 && r > 155 && g > 75 && b < 115) {
        return g > 135 ? [168, 85, 247] : [126, 34, 206];
      }
      // Red shoulder pauldrons, staff shaft & waist sash -> Blood-crimson & dark amethyst
      if (r > 145 && g < 85) {
        return lum > 0.42 ? [225, 29, 72] : [136, 19, 55];
      }
      if (isWhiteOrCream) {
        // Dark slate-obsidian chest with glowing violet demon scar!
        const scar = ny > 0.36 && ny < 0.58 && Math.abs((nx - 0.54) + (ny - 0.47) * 0.65) < 0.02;
        return scar ? [232, 121, 249] : [58, 68, 102];
      }
      if (isYellowSkin) {
        return lum > 0.80 ? [51, 65, 85] : lum > 0.66 ? [38, 43, 68] : [24, 20, 37];
      }
      return [24, 20, 37];
    }

    if (bossKey === 'boss_dark_chef') {
      // ARCHETYPE 6: Gluttonous Poison-Cauldron Demon Chef (Bruised Dark-Plum Skin + Soot Toque w/ Toxic-Lime Splatter + Venomous Green Eyes + Toxic Wok!)
      if (isStrictEyeMint) return [163, 230, 53]; // Glowing venomous lime-green eyes
      if (isUpperPupil && ny >= 0.17 && ny <= 0.26 && nx >= 0.49 && nx <= 0.77) {
        return [236, 252, 203]; // Bright acid core
      }
      // Roaring fire inside wok -> Bubbling toxic neon-green & acid-yellow cauldron brew!
      if (nx < 0.39 && ny > 0.40 && ny < 0.66 && r > 165 && b < 115) {
        if (g > 185) return [217, 249, 157];
        if (g > 100) return [132, 204, 22];
        return (px + py) % 3 === 0 ? [168, 85, 247] : [34, 197, 94];
      }
      // Chef toque -> Blackened soot toque stained with neon toxic-lime splatter!
      if (ny < 0.16 && r > 160 && g > 160 && b > 165) {
        if ((px * 3 + py * 5) % 13 <= 1 && ny < 0.12) return [163, 230, 53];
        return lum > 0.88 ? [51, 65, 85] : [30, 41, 59];
      }
      // White butcher apron -> Soot-charcoal stained with toxic green drops
      if (ny >= 0.58 && nx >= 0.36 && r > 165 && g > 165 && b > 165) {
        return (px * 5 + py * 7) % 17 === 0 ? [132, 204, 22] : [42, 46, 53];
      }
      // Steel spatula blade -> Poison-coated dark steel
      if (nx >= 0.36 && nx <= 0.62 && ny >= 0.40 && ny < 0.58 && Math.abs(r - b) < 25 && r > 110) {
        return lum > 0.65 ? [132, 204, 22] : [71, 85, 105];
      }
      // Red neckerchief -> Dark toxic purple scarf
      if (r > 145 && g < 85 && ny >= 0.26 && ny <= 0.46) {
        return [126, 34, 206];
      }
      if (isWhiteOrCream) {
        return (px + py) % 11 === 0 ? [132, 204, 22] : [76, 29, 149];
      }
      if (isYellowSkin) {
        // Bruised dark-plum skin
        return lum > 0.80 ? [88, 28, 135] : lum > 0.66 ? [59, 7, 100] : [27, 19, 48];
      }
      return [24, 20, 37];
    }

    if (bossKey === 'boss_dark_pirate') {
      // ARCHETYPE 7: Abyssal Ghost-Ship Blackbeard (Spectral Deep-Sea Teal-Slate Skin + Ghostly Cyan Eye & Cursed Crimson Rune Eyepatch + Barnacle Navy Coat!)
      if (isStrictEyeMint) return [45, 212, 191]; // Ghostly cyan-emerald single eye
      if (isUpperPupil && ny >= 0.16 && ny <= 0.24 && nx >= 0.58 && nx <= 0.72) {
        return [204, 251, 241]; // Spectral seafoam eye core
      }
      // Right-eye black eyepatch -> Cursed crimson X-rune eyepatch!
      if (r < 60 && g < 60 && b < 70 && ny >= 0.16 && ny <= 0.25 && nx >= 0.40 && nx <= 0.54) {
        const rune =
          Math.abs((nx - 0.47) - (ny - 0.205)) < 0.016 ||
          Math.abs((nx - 0.47) + (ny - 0.205)) < 0.016;
        return rune ? [255, 0, 85] : [18, 14, 30];
      }
      // Tricorn white skull emblem -> Spectral glowing seafoam skull
      if (ny < 0.14 && r > 175 && g > 180 && b > 180) {
        return [94, 234, 212];
      }
      // Gold tricorn outer rim & blunderbuss brass muzzle ring (exclude forehead skin!)
      if (
        isYellowSkin &&
        (ny < 0.125 || (ny < 0.165 && (nx < 0.40 || nx > 0.80)) || (nx < 0.16 && ny > 0.42 && ny < 0.56))
      ) {
        return [234, 179, 8];
      }
      if (isWhiteOrCream) {
        // Spectral phantom rib-stripes across sea-mist belly
        return py % 5 === 0 && Math.abs(nx - 0.54) < 0.11 ? [94, 234, 212] : [21, 94, 117];
      }
      if (isYellowSkin) {
        // Spectral deep-sea teal-slate phantom skin
        return lum > 0.80 ? [17, 94, 89] : lum > 0.66 ? [22, 78, 99] : [15, 23, 42];
      }
      if (r > 145 && g < 85) {
        return [159, 18, 57]; // Cursed crimson coat lapels
      }
      // Barnacle-encrusted dark navy coat & tricorn
      if (b >= r && r < 95) {
        if ((px * 5 + py * 7) % 17 === 0 && ny > 0.27) return [94, 234, 212];
        return lum > 0.22 ? [27, 36, 54] : [15, 23, 42];
      }
      return [30, 41, 59];
    }

    if (bossKey === 'boss_dark_pharaoh') {
      // ARCHETYPE 8: Underworld Anubis Death-Pharaoh (Obsidian-Jackal Black Skin + Royal Gold & Blood-Crimson Nemes Stripes + Blazing Ruby-Gold Eyes!)
      if (isStrictEyeMint) return [255, 0, 85]; // Blazing ruby eyes
      if (isUpperPupil && ny >= 0.15 && ny <= 0.25 && nx >= 0.42 && nx <= 0.72) {
        return [250, 204, 21]; // Solar gold Anubis pupil
      }
      // Royal-blue Nemes stripes -> Blood-crimson Nemes crown bands!
      if (b > r + 25 && b > 95) {
        return lum > 0.42 ? [220, 38, 38] : [153, 27, 27];
      }
      // Turquoise collar gems -> Blood-ruby & gold jewels
      if (g > 145 && b > 135 && ny >= 0.32 && ny <= 0.44) {
        return [255, 0, 85];
      }
      if (isYellowSkin) {
        // Preserve gleaming royal gold on Nemes headdress stripes, Uraeus cobra, headband rim, collar & Ankh staff (exclude forehead skin!)
        const isForeheadOrFace = ny >= 0.135 && ny < 0.33 && nx >= 0.44 && nx <= 0.70 && !(ny < 0.16 && nx >= 0.48 && nx <= 0.56);
        const isGoldCrownOrAnkh =
          !isForeheadOrFace &&
          (ny < 0.135 ||
            (ny < 0.16 && nx >= 0.48 && nx <= 0.56) ||
            (ny < 0.44 && (nx < 0.44 || nx > 0.70)) ||
            (ny >= 0.33 && ny <= 0.43 && nx >= 0.43 && nx <= 0.67) ||
            (nx >= 0.24 && nx <= 0.68 && ny >= 0.41 && ny <= 0.70 && Math.abs((ny - 0.43) - (nx - 0.28) * 0.68) < 0.034));
        if (isGoldCrownOrAnkh) {
          return lum > 0.74 ? [250, 204, 21] : [202, 138, 4];
        }
        // Obsidian-jackal black skin!
        return lum > 0.80 ? [35, 39, 51] : lum > 0.66 ? [24, 20, 37] : [13, 13, 18];
      }
      // Belly & mummy linen wraps
      if (r > 180 && g > 165 && b > 125) {
        const isCenterBelly = nx >= 0.38 && nx <= 0.68 && ny >= 0.43 && ny <= 0.71 && r > 215;
        if (isCenterBelly) {
          return py % 6 === 0 && Math.abs(nx - 0.53) < 0.08 ? [250, 204, 21] : [35, 39, 51];
        }
        return lum > 0.80 ? [122, 107, 72] : [82, 71, 46];
      }
      return [18, 14, 30];
    }

    if (bossKey === 'boss_dark_astro') {
      // ARCHETYPE 9: Void-Singularity Alien Astronaut (Dark Obsidian-Titanium Spacesuit + Magenta-Violet Visor Cracks + Twin Star-Core Cyan Eyes!)
      if (isStrictEyeMint) return [34, 211, 238]; // Twin star-core cyan eyes
      if (isUpperPupil && ny >= 0.15 && ny <= 0.25 && nx >= 0.43 && nx <= 0.73) {
        return [255, 255, 255]; // Blazing white star-core
      }
      // Face inside visor -> Pitch-dark cosmic void with glowing magenta-violet singularity cracks!
      if (ny < 0.33 && isYellowSkin) {
        const visorCrack =
          ny > 0.08 &&
          ny < 0.29 &&
          (Math.abs((px - py) % 14) === 0 || Math.abs((px + py * 2) % 19) === 0);
        return visorCrack ? [232, 121, 249] : [13, 13, 18];
      }
      // Helmet glass dome -> Smoked dark-amethyst visor shell with glowing fracture seam
      if (ny < 0.33 && r > 155 && g > 185 && b > 195) {
        const domeCrack = Math.abs((nx - 0.62) + (ny - 0.12) * 0.85) < 0.02;
        if (domeCrack) return [255, 0, 85];
        return lum > 0.93 ? [168, 85, 247] : [46, 16, 101];
      }
      // White & shaded-gray spacesuit -> Dark obsidian-titanium plating!
      if (ny >= 0.32 && r > 130 && g > 150 && b > 160 && b - r < 44) {
        return lum > 0.91 ? [51, 65, 85] : lum > 0.76 ? [30, 41, 59] : [15, 23, 42];
      }
      // Raygun energy cells
      if (ny >= 0.38 && isYellowSkin) {
        return [34, 211, 238];
      }
      // Teal collar ring, chest module & raygun body -> Void-purple & magenta plasma hardware
      if (b >= r + 18 && ny >= 0.29) {
        return lum > 0.55 ? [192, 132, 252] : [107, 33, 168];
      }
      return [15, 23, 42];
    }

    // ARCHETYPE 10: boss_dark_mecha -> Nemesis Crimson-Obsidian Gundam Overlord (Gunmetal Black & Blood-Crimson Heavy Armor + Neon-Magenta V-Fin & Reactor!)
    if (isStrictEyeMint) return [255, 0, 85]; // Blazing neon-magenta Gundam eyes
    if (isUpperPupil && ny >= 0.15 && ny <= 0.25 && nx >= 0.36 && nx <= 0.65) {
      return [255, 255, 255]; // White-hot laser eye core
    }
    // Golden V-fin crest -> Blazing neon-magenta V-fin!
    if (ny < 0.165 && isYellowSkin) {
      return lum > 0.78 ? [255, 0, 85] : [232, 121, 249];
    }
    // Cyan chest reactor core, head sensor & twin beam-rifle energy slits -> Blazing neon-magenta reactor!
    if (g > 175 && b > 175 && r < 135) {
      return g > 230 && b > 230 ? [255, 228, 230] : [255, 0, 85];
    }
    // Royal-blue chest/shoulder/boot armor -> Blood-crimson heavy armor plating!
    if (b > r + 25 && b > 95) {
      return lum > 0.42 ? [220, 38, 38] : [153, 27, 27];
    }
    // Red waist skirt trim & forehead gem -> Glowing neon-crimson
    if (r > 150 && g < 85) {
      return [255, 0, 85];
    }
    // White mecha armor -> Dark gunmetal black & obsidian plating!
    if (r > 165 && g > 170 && b > 180) {
      return lum > 0.90 ? [71, 85, 105] : lum > 0.76 ? [35, 39, 51] : [24, 20, 37];
    }
    if (isYellowSkin) {
      // Chest vents & boot rings keep burnished amber-gold; face & inner frame become dark gunmetal
      if ((ny >= 0.38 && ny <= 0.46) || ny >= 0.81) return [245, 158, 11];
      return lum > 0.78 ? [51, 65, 85] : [24, 20, 37];
    }
    return [24, 20, 37];
  };

  let headSumX = 0;
  let headCount = 0;

  for (let oy = 0; oy < outH; oy++) {
    const ny = oy / outH;
    for (let ox = 0; ox < outW; ox++) {
      const nx = ox / outW;
      const sx = Math.min(width - 1, Math.round(minX + ((ox + 0.5) / outW) * cropW));
      const sy = Math.min(height - 1, Math.round(minY + ((oy + 0.5) / outH) * cropH));
      const si = sy * width + sx;
      if (mask[si]) {
        const [rawR, rawG, rawB] = remapByArchetype(
          data[si * 4],
          data[si * 4 + 1],
          data[si * 4 + 2],
          nx,
          ny,
          ox,
          oy
        );
        const [dr, dg, db] = snapToPalette(rawR, rawG, rawB);
        setPx(baseCore, ox + padX, oy + padY, [dr, dg, db, 255]);
        if (ny <= 0.14) {
          headSumX += ox + padX;
          headCount++;
        }
      }
    }
  }

  // Paint Custom Silhouette-Differentiating Boss Props onto each of the 10 Dark Overlords!
  const cx = Math.round(padW * 0.5);
  const headCx = headCount > 0 ? Math.round(headSumX / headCount) : cx;

  if (bossKey === 'boss_dark_angel') {
    const cBlood = hexToRgba('#F43F5E');
    const cGold = hexToRgba('#FACC15');
    for (let dx = -13; dx <= 11; dx++) {
      if (Math.abs(dx + 1) >= 2) {
        const hy = padY + 3 + Math.round((dx + 1) * (dx + 1) * 0.025);
        setPx(baseCore, cx + dx, hy, Math.abs(dx) % 4 === 0 ? cGold : cBlood);
        if (Math.abs(dx) % 4 === 0) setPx(baseCore, cx + dx, hy - 2, cBlood);
      }
    }
  } else if (bossKey === 'boss_dark_devil') {
    const cLava = hexToRgba('#F97316');
    const cSolar = hexToRgba('#FDE047');
    for (let h = 0; h < 11; h++) {
      const curve = Math.round(h * 0.7);
      const col = h > 6 ? cSolar : cLava;
      setPx(baseCore, cx - 12 - curve, padY + 10 - h, col);
      setPx(baseCore, cx - 11 - curve, padY + 10 - h, col);
      setPx(baseCore, cx + 11 + curve, padY + 10 - h, col);
      setPx(baseCore, cx + 10 + curve, padY + 10 - h, col);
    }
  } else if (bossKey === 'boss_dark_agent') {
    const cChrome = hexToRgba('#94A3B8');
    const cPodDark = hexToRgba('#1E293B');
    const cNeon = hexToRgba('#22D3EE');
    const podY = Math.round(padH * 0.34);
    const px0 = cx + 17;
    for (let py = podY; py <= podY + 10; py++) {
      for (let px = px0 - 4; px <= px0 + 4; px++) {
        if (px >= 1 && px < padW - 1) {
          setPx(
            baseCore,
            px,
            py,
            py === podY + 2 && Math.abs(px - px0) <= 1 ? cNeon : py < podY + 5 ? cChrome : cPodDark
          );
        }
      }
    }
    for (let ay = 0; ay <= 7; ay++) {
      setPx(baseCore, cx + 8, padY + 8 - ay, ay >= 6 ? hexToRgba('#FF0055') : cChrome);
    }
  } else if (bossKey === 'boss_dark_wizard') {
    const orbX = Math.round(padW * 0.16);
    const orbY = Math.round(padH * 0.28);
    for (let y = orbY - 8; y <= orbY + 8; y++) {
      for (let x = orbX - 8; x <= orbX + 8; x++) {
        if (x < 1 || x >= padW - 1 || y < 1 || y >= padH - 1) continue;
        const d = Math.hypot(x - orbX, y - orbY);
        if (d <= 3.2) setPx(baseCore, x, y, hexToRgba('#090612'));
        else if (d <= 5.5) setPx(baseCore, x, y, hexToRgba('#34D399'));
        else if (d <= 7.6 && (x + y) % 2 === 0) setPx(baseCore, x, y, hexToRgba('#E879F9'));
      }
    }
  } else if (bossKey === 'boss_dark_wukong') {
    // 1) Demonic Violet-Gold Headband Crown Spikes + Six-Eared Demon Ape tufts
    const cGold = hexToRgba('#FACC15');
    const cViol = hexToRgba('#E879F9');
    const cAmeth = hexToRgba('#A855F7');
    for (let h = 0; h < 7; h++) {
      setPx(baseCore, headCx - 2 - Math.floor(h * 0.5), Math.max(1, padY + 6 - h), h >= 5 ? cViol : cGold);
      setPx(baseCore, headCx + 2 + Math.floor(h * 0.5), Math.max(1, padY + 6 - h), h >= 5 ? cViol : cGold);
    }
    setPx(baseCore, headCx, Math.max(1, padY - 1), cViol);
    setPx(baseCore, headCx, padY, cViol);
    setPx(baseCore, headCx, padY + 1, cGold);
    // Six-ear glowing double tufts flanking head
    const earY = padY + Math.round(outH * 0.13);
    for (const dir of [-1, 1]) {
      for (let e = 0; e < 3; e++) {
        setPx(baseCore, headCx + dir * (13 + e), earY - 2 + e, cAmeth);
        setPx(baseCore, headCx + dir * (13 + e), earY + 1 + e, cViol);
      }
    }
    // 2) Purple-Lightning Aura Sparks crackling around Ruyi Staff upper tip!
    const stX = padX + Math.round(outW * 0.09);
    const stY = padY + Math.round(outH * 0.34);
    const sparks = [
      [-3, -5], [-2, -4], [-1, -3], [0, -5], [1, -6], [2, -4],
      [-4, 2], [-3, 3], [-2, 4], [3, -2], [4, -3], [5, -1]
    ];
    for (const [dx, dy] of sparks) {
      setPx(baseCore, stX + dx, stY + dy, (dx + dy) % 2 === 0 ? hexToRgba('#FFFFFF') : cViol);
    }
  } else if (bossKey === 'boss_dark_chef') {
    // Bubbling Toxic Green Cauldron Orbs & Poison Vapor rising above Wok!
    const wokX = padX + Math.round(outW * 0.17);
    const wokY = padY + Math.round(outH * 0.43);
    const cLime = hexToRgba('#84CC16');
    const cAcid = hexToRgba('#A3E635');
    const cHi = hexToRgba('#ECFCCB');
    const bubbles: [number, number, number][] = [
      [wokX - 6, wokY - 4, 2.4],
      [wokX + 1, wokY - 8, 3.1],
      [wokX + 7, wokY - 3, 2.2],
      [wokX - 2, wokY - 14, 1.8]
    ];
    for (const [bx, by, br] of bubbles) {
      for (let y = Math.floor(by - br); y <= Math.ceil(by + br); y++) {
        for (let x = Math.floor(bx - br); x <= Math.ceil(bx + br); x++) {
          const d = Math.hypot(x - bx, y - by);
          if (d <= br) {
            setPx(baseCore, x, y, x < bx && y < by ? cHi : d > br - 0.9 ? cLime : cAcid);
          }
        }
      }
    }
  } else if (bossKey === 'boss_dark_pirate') {
    // Spectral Green-Teal Phantom Flames flickering above Tricorn Hat + Ghostly Muzzle Wisp!
    const cTeal = hexToRgba('#2DD4BF');
    const cFoam = hexToRgba('#5EEAD4');
    const cCore = hexToRgba('#CCFBF1');
    const flameOffsets = [-10, -5, 0, 5, 10];
    for (const dx of flameOffsets) {
      const fh = dx === 0 ? 6 : Math.abs(dx) === 5 ? 5 : 4;
      const baseY = padY + (Math.abs(dx) === 10 ? 7 : 3);
      for (let fy = 0; fy < fh; fy++) {
        const col = fy === 0 ? cCore : fy < fh - 1 ? cFoam : cTeal;
        setPx(baseCore, headCx + dx + (fy % 2), Math.max(1, baseY - fy), col);
      }
    }
    // Ghostly soul-flame at blunderbuss muzzle
    const muzX = padX + 2;
    const muzY = padY + Math.round(outH * 0.46);
    for (let fy = 0; fy < 5; fy++) {
      setPx(baseCore, muzX + (fy % 2), muzY - 2 - fy, fy < 2 ? cCore : cTeal);
    }
  } else if (bossKey === 'boss_dark_pharaoh') {
    // Cursed Blood-Ankh Solar Disk floating above Uraeus Cobra + Twin Anubis Jackal Horns!
    const diskX = headCx - 2;
    const diskY = padY + 2;
    const cGold = hexToRgba('#FACC15');
    const cBlood = hexToRgba('#FF0055');
    const cObs = hexToRgba('#181425');
    for (let y = diskY - 3; y <= diskY + 3; y++) {
      for (let x = diskX - 3; x <= diskX + 3; x++) {
        if (y < 1) continue;
        const d = Math.hypot(x - diskX, y - diskY);
        if (d <= 2.0) setPx(baseCore, x, y, cBlood);
        else if (d <= 3.3) setPx(baseCore, x, y, cGold);
      }
    }
    // Twin Anubis jackal ear-spires flanking the solar disk
    for (let h = 0; h < 7; h++) {
      setPx(baseCore, headCx - 11, Math.max(1, padY + 7 - h), h >= 5 ? cGold : cObs);
      setPx(baseCore, headCx - 10, Math.max(1, padY + 7 - h), cGold);
      setPx(baseCore, headCx + 8, Math.max(1, padY + 7 - h), h >= 5 ? cGold : cObs);
      setPx(baseCore, headCx + 7, Math.max(1, padY + 7 - h), cGold);
    }
  } else if (bossKey === 'boss_dark_astro') {
    // Orbiting Void-Purple & Star-Cyan Gravity Ring Dots around Helmet!
    const ringCy = padY + Math.round(outH * 0.20);
    const cMag = hexToRgba('#E879F9');
    const cPurp = hexToRgba('#A855F7');
    const cCyan = hexToRgba('#22D3EE');
    const cWhite = hexToRgba('#FFFFFF');
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      // Draw front arc and wide outer orbit nodes
      if (Math.sin(ang) > -0.35 || Math.abs(Math.cos(ang)) > 0.78) {
        const ox = Math.round(headCx + Math.cos(ang) * 21);
        const oy = Math.round(ringCy + Math.sin(ang) * 7 - Math.cos(ang) * 3);
        if (ox >= 2 && ox < padW - 2 && oy >= 2 && oy < padH - 2) {
          const col = i % 3 === 0 ? cCyan : i % 2 === 0 ? cMag : cPurp;
          setPx(baseCore, ox, oy, col);
          setPx(baseCore, ox + 1, oy, i % 4 === 0 ? cWhite : col);
        }
      }
    }
  } else if (bossKey === 'boss_dark_mecha') {
    // Twin Back-Mounted Red/Magenta Plasma Thruster Wings!
    const wingBaseY = padY + Math.round(outH * 0.30);
    const cArmor = hexToRgba('#1E293B');
    const cPlasma = hexToRgba('#FF0055');
    const cCore = hexToRgba('#FFE4E6');
    for (const dir of [-1, 1]) {
      for (let s = 0; s < 13; s++) {
        const wx = headCx + dir * (16 + s);
        const wy = wingBaseY - Math.round(s * 0.85);
        if (wx < 2 || wx >= padW - 2 || wy < 2) continue;
        setPx(baseCore, wx, wy, cArmor);
        setPx(baseCore, wx, wy + 1, cPlasma);
        setPx(baseCore, wx, wy + 2, s % 3 === 0 ? cCore : cPlasma);
        if (s % 4 === 2 && wy + 4 < padH - 2) {
          setPx(baseCore, wx, wy + 3, cPlasma);
          setPx(baseCore, wx, wy + 4, cCore);
        }
      }
    }
  }

  // Frame 1: Menacing 3px stomp-squat!
  const m1 = createBlank(`${bossKey}_1`, padW, padH);
  const legSplitY = Math.floor(padH * 0.72);
  const midX = Math.floor(padW * 0.5);
  for (let y = 0; y < padH; y++) {
    for (let x = 0; x < padW; x++) {
      const sy = y < legSplitY ? y - 2 : x < midX ? y + 2 : y;
      if (sy >= 0 && sy < padH && getAlpha(baseCore, x, sy) > 0) {
        const si = (sy * padW + x) * 4;
        setPx(m1, x, y, [baseCore.rgba[si], baseCore.rgba[si + 1], baseCore.rgba[si + 2], 255]);
      }
    }
  }

  // Distinct Per-Archetype Glowing 1px Pixel Outline!
  const outlineByBoss: Record<string, string> = {
    boss_dark_angel: '#F43F5E',
    boss_dark_devil: '#F97316',
    boss_dark_wukong: '#A855F7',
    boss_dark_chef: '#84CC16',
    boss_dark_agent: '#22D3EE',
    boss_dark_pirate: '#2DD4BF',
    boss_dark_wizard: '#10B981',
    boss_dark_pharaoh: '#FACC15',
    boss_dark_astro: '#C084FC',
    boss_dark_mecha: '#FF0055'
  };
  const outHex = outlineByBoss[bossKey] ?? '#7E22CE';
  const f0 = apply1pxOutline(baseCore, outHex);
  f0.name = `${bossKey}_0`;
  const f1 = apply1pxOutline(m1, outHex);
  f1.name = `${bossKey}_1`;
  return [f0, f1];
}

type RgbTuple = [number, number, number];
type VillainHueMapper = (r: number, g: number, b: number, nx: number, ny: number) => RgbTuple;

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function rgbLum(r: number, g: number, b: number): number {
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function ramp3(t: number, lo: RgbTuple, mid: RgbTuple, hi: RgbTuple): RgbTuple {
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  if (c <= 0.5) {
    const k = c * 2;
    return [
      clampByte(lo[0] + (mid[0] - lo[0]) * k),
      clampByte(lo[1] + (mid[1] - lo[1]) * k),
      clampByte(lo[2] + (mid[2] - lo[2]) * k)
    ];
  }
  const k = (c - 0.5) * 2;
  return [
    clampByte(mid[0] + (hi[0] - mid[0]) * k),
    clampByte(mid[1] + (hi[1] - mid[1]) * k),
    clampByte(mid[2] + (hi[2] - mid[2]) * k)
  ];
}

/**
 * High-Detail Chroma-Sheet Villain & Giant Chapter Chieftain Processor:
 * Uses border-seeded BFS `extractChromaForegroundMask` + smooth luminance-preserving `hueMapper`
 * + `snapToPalette` + 2-frame expressive stride/squat (`_0`, `_1`) + 1px pixel outline!
 */
function processVillainVariantPng(
  filePath: string,
  outKey: string,
  targetMaxW: number,
  targetMaxH: number,
  hueMapper?: VillainHueMapper,
  outlineHex = '#181425',
  postPaint?: (core: RawSprite, outW: number, outH: number) => void
): [RawSprite, RawSprite] {
  const png = PNG.sync.read(fs.readFileSync(filePath));
  const { width, height, data } = png;
  const mask = extractChromaForegroundMask(width, height, data);

  let minX = width,
    minY = height,
    maxX = 0,
    maxY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX <= minX || maxY <= minY) {
    return [
      createBlank(`${outKey}_0`, targetMaxW, targetMaxH),
      createBlank(`${outKey}_1`, targetMaxW, targetMaxH)
    ];
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const scale = Math.min((targetMaxW - 4) / cropW, (targetMaxH - 4) / cropH);
  const outW = Math.max(8, Math.round(cropW * scale));
  const outH = Math.max(8, Math.round(cropH * scale));

  // +2px breathing pad so expressive stride/squat never clips before 1px outline (+2px)
  const padW = outW + 2;
  const padH = outH + 2;
  const baseCore = createBlank(`${outKey}_base`, padW, padH);

  for (let oy = 0; oy < outH; oy++) {
    const ny = oy / outH;
    for (let ox = 0; ox < outW; ox++) {
      const nx = ox / outW;
      const sx = Math.min(width - 1, Math.round(minX + ((ox + 0.5) / outW) * cropW));
      const sy = Math.min(height - 1, Math.round(minY + ((oy + 0.5) / outH) * cropH));
      const si = sy * width + sx;
      if (mask[si]) {
        let r = data[si * 4];
        let g = data[si * 4 + 1];
        let b = data[si * 4 + 2];
        if (hueMapper) {
          [r, g, b] = hueMapper(r, g, b, nx, ny);
        }
        const [sr, sg, sb] = snapToPalette(r, g, b);
        setPx(baseCore, ox + 1, oy + 1, [sr, sg, sb, 255]);
      }
    }
  }

  if (postPaint) {
    postPaint(baseCore, outW, outH);
  }

  const copyPxFromBase = (dst: RawSprite, dx: number, dy: number, sx: number, sy: number) => {
    if (sx < 0 || sx >= padW || sy < 0 || sy >= padH) return;
    if (getAlpha(baseCore, sx, sy) > 0) {
      const si = (sy * padW + sx) * 4;
      setPx(dst, dx, dy, [
        baseCore.rgba[si],
        baseCore.rgba[si + 1],
        baseCore.rgba[si + 2],
        255
      ]);
    }
  };

  // Frame 1: Expressive 2px torso squat + 1px belly/arm flare + 2px left-foot stride!
  const legSplitY = Math.floor(padH * 0.72);
  const armBandTop = Math.floor(padH * 0.42);
  const midX = Math.floor(padW * 0.5);
  const m1 = createBlank(`${outKey}_1`, padW, padH);
  for (let y = 0; y < padH; y++) {
    for (let x = 0; x < padW; x++) {
      if (y < legSplitY) {
        const bulgeX = y > armBandTop ? (x < midX ? x + 1 : x > midX ? x - 1 : x) : x;
        copyPxFromBase(m1, x, y, bulgeX, y - 2);
      } else {
        const legLift = x < midX ? 2 : 0;
        copyPxFromBase(m1, x, y, x, y + legLift);
      }
    }
  }

  const f0 = apply1pxOutline(baseCore, outlineHex);
  f0.name = `${outKey}_0`;
  const f1 = apply1pxOutline(m1, outlineHex);
  f1.name = `${outKey}_1`;
  return [f0, f1];
}

function buildAllNaiwaVillains(rawDir: string): RawSprite[] {
  const list: RawSprite[] = [];

  // =========================================================================
  // TIER 1: 6 WEAK MINOR-MUTATED FODDER (32–38px compact weak fodder, _0 & _1)
  // =========================================================================
  const pPygmyRunt = path.join(rawDir, 'mob_pygmy_runt.png');
  const pCrawlerFlop = path.join(rawDir, 'mob_crawler_flop.png');
  const pDerpyShroom = path.join(rawDir, 'mob_derpy_shroom.png');

  // (1) mob_slime <- mob_pygmy_runt.png (32x34, original shrunken pale-lime lopsided dwarf Naiwa)
  list.push(...processVillainVariantPng(pPygmyRunt, 'mob_slime', 32, 34));

  // (2) mob_monkey_imp <- mob_pygmy_runt.png (32x34, warm golden-tan monkey runt + 2px gold headband)
  list.push(
    ...processVillainVariantPng(
      pPygmyRunt,
      'mob_monkey_imp',
      32,
      34,
      (r, g, b, _nx, ny) => {
        const lum = rgbLum(r, g, b);
        if (lum < 0.17) return [24, 20, 37];
        // Drool drip at crooked mouth -> crisp glistening pale-cyan drool
        if (ny >= 0.30 && ny <= 0.44 && b > r + 10 && g > r + 8) {
          return [224, 242, 254];
        }
        // Lopsided big-small mint eyes -> mischievous fiery amber-gold monkey eyes
        if (ny < 0.33 && g > r + 12 && b > 115) {
          return ramp3((lum - 0.42) / 0.48, [234, 88, 12], [250, 204, 21], [254, 249, 195]);
        }
        // Round pale cream belly -> warm peach-cream monkey belly
        if (ny >= 0.44 && ny <= 0.78 && r > 224 && g > 208 && b > 152) {
          return ramp3((lum - 0.72) / 0.22, [214, 199, 169], [243, 226, 186], [254, 243, 199]);
        }
        // Darker olive paws, feet & mouth -> deep chestnut-brown monkey paws
        if (r < 165 && g < 148 && b < 96) {
          return ramp3((lum - 0.18) / 0.36, [69, 26, 3], [120, 53, 15], [180, 83, 9]);
        }
        // Pale-lime dwarf skin -> warm golden-tan / cinnamon-amber monkey runt fur
        return ramp3((lum - 0.44) / 0.42, [146, 64, 14], [217, 119, 6], [245, 158, 11]);
      },
      '#181425',
      (core) => {
        // Paint crisp 2px #FACC15 golden fillet headband across forehead right above the big lopsided eye!
        let yTop = -1;
        for (let y = 0; y < core.h && yTop < 0; y++) {
          for (let x = 0; x < core.w; x++) {
            if (getAlpha(core, x, y) > 0) {
              yTop = y;
              break;
            }
          }
        }
        if (yTop < 0) return;
        const cGold = hexToRgba('#FACC15');
        const cGoldHi = hexToRgba('#FEF08A');
        const cRim = hexToRgba('#78350F');
        const bandY0 = yTop + 2;
        const bandY1 = yTop + 3;
        let xMin = core.w,
          xMax = 0;
        for (const by of [bandY0, bandY1]) {
          if (by >= core.h) continue;
          let rowMin = core.w,
            rowMax = 0;
          for (let x = 0; x < core.w; x++) {
            if (getAlpha(core, x, by) > 0) {
              if (x < rowMin) rowMin = x;
              if (x > rowMax) rowMax = x;
            }
          }
          for (let x = rowMin; x <= rowMax; x++) {
            if (getAlpha(core, x, by) > 0) {
              setPx(core, x, by, by === bandY0 && x > rowMin && x < rowMax ? cGoldHi : cGold);
            }
          }
          if (rowMin < xMin) xMin = rowMin;
          if (rowMax > xMax) xMax = rowMax;
        }
        if (bandY1 + 1 < core.h) {
          for (let x = 0; x < core.w; x++) {
            if (getAlpha(core, x, bandY1 + 1) > 0) {
              const si = ((bandY1 + 1) * core.w + x) * 4;
              // Keep mint/amber eye border untouched if it touches bandY1 + 1
              if (core.rgba[si] > 90 && core.rgba[si + 1] < 185) {
                setPx(core, x, bandY1 + 1, cRim);
              }
            }
          }
        }
        if (xMax >= xMin && bandY0 - 1 >= 0) {
          const mid = Math.round((xMin + xMax) * 0.5);
          setPx(core, mid - 1, bandY0 - 1, cGoldHi);
          setPx(core, mid + 1, bandY0 - 1, cGoldHi);
        }
      }
    )
  );

  // (3) mob_beetle <- mob_crawler_flop.png (38x28, original reddish-amber quadruped belly-crawling Naiwa!)
  list.push(...processVillainVariantPng(pCrawlerFlop, 'mob_beetle', 38, 28));

  // (4) mob_frost_crystal <- mob_crawler_flop.png (38x28, glacial ice-cyan & sapphire crystal-backed belly-crawler!)
  list.push(
    ...processVillainVariantPng(
      pCrawlerFlop,
      'mob_frost_crystal',
      38,
      28,
      (r, g, b, nx, ny) => {
        const lum = rgbLum(r, g, b);
        if (lum < 0.17) return [15, 23, 42];
        // Tiny white snaggletooth
        if (r > 220 && g > 220 && b > 210) return [255, 255, 255];
        // Yellow eye rings -> glowing glacial cyan-white eyes
        if (ny >= 0.14 && ny <= 0.34 && nx <= 0.38 && r > 185 && g > 150 && b < 105) {
          return ramp3((lum - 0.42) / 0.48, [34, 211, 238], [165, 243, 252], [255, 255, 255]);
        }
        // Dorsal back ridge humps -> gleaming sapphire & white-cyan frost crystals!
        if (nx >= 0.42 && ny <= 0.36) {
          return ramp3((lum - 0.24) / 0.48, [29, 78, 216], [56, 189, 248], [255, 255, 255]);
        }
        // Cream underbelly -> frosty pale sky-ice belly
        if (ny >= 0.54 && r > 210 && g > 145 && b > 100) {
          return ramp3((lum - 0.52) / 0.36, [125, 211, 252], [186, 230, 253], [240, 249, 255]);
        }
        // Olive crawling paws -> deep sapphire-slate frost claws
        if (ny >= 0.68 && g >= r * 0.66 && b < 90) {
          return ramp3((lum - 0.18) / 0.38, [23, 37, 84], [30, 58, 138], [2, 132, 199]);
        }
        // Reddish-amber body -> glacial ice-cyan & arctic sapphire skin
        return ramp3((lum - 0.24) / 0.48, [3, 105, 161], [6, 182, 212], [103, 232, 249]);
      },
      '#181425',
      (core) => {
        // Accentuate 3 crisp sapphire-white crystal facets along the crawler's dorsal spine!
        const cIce = hexToRgba('#A5F3FC');
        const cWhite = hexToRgba('#FFFFFF');
        const cSapph = hexToRgba('#2563EB');
        for (const rx of [Math.round(core.w * 0.54), Math.round(core.w * 0.64), Math.round(core.w * 0.74)]) {
          for (let y = 1; y < Math.round(core.h * 0.45); y++) {
            if (getAlpha(core, rx, y) > 0) {
              const tipY = Math.max(1, y - 1);
              setPx(core, rx, tipY, cWhite);
              setPx(core, rx, y, cIce);
              if (rx + 1 < core.w - 1) setPx(core, rx + 1, y, cSapph);
              break;
            }
          }
        }
      }
    )
  );

  // (5) mob_shroom <- mob_derpy_shroom.png (32x38, original crooked-head lavender derpy shroom Naiwa)
  list.push(...processVillainVariantPng(pDerpyShroom, 'mob_shroom', 32, 38));

  // (6) mob_void_cultist <- mob_derpy_shroom.png (32x38, deep void-indigo & neon-magenta glowing spore derpy Naiwa)
  list.push(
    ...processVillainVariantPng(pDerpyShroom, 'mob_void_cultist', 32, 38, (r, g, b, nx, ny) => {
      const lum = rgbLum(r, g, b);
      if (lum < 0.16) return [9, 6, 18];
      // Sprouting head mushrooms (top-right) -> blazing neon-magenta spore caps with glowing cyan-mint dots!
      if (ny < 0.25 && nx >= 0.24) {
        if (r > 225 && g > 205 && b > 185) return [94, 234, 212];
        if (r > g + 22) {
          return ramp3((r - 110) / 125, [112, 26, 117], [217, 70, 239], [245, 208, 254]);
        }
        if (r > 170 && g > 155 && b > 105) {
          return ramp3((lum - 0.45) / 0.42, [107, 33, 168], [192, 132, 252], [243, 232, 255]);
        }
      }
      // Derpy amber eyes -> blazing neon-magenta & white void eyes
      if (ny >= 0.16 && ny <= 0.34 && nx <= 0.46 && r > 165 && g > 95 && b < 105) {
        return ramp3((lum - 0.38) / 0.48, [217, 70, 239], [245, 208, 254], [255, 255, 255]);
      }
      // Pale belly -> glowing mystic violet-orchid belly for crisp 1x contrast
      if (ny >= 0.40 && ny <= 0.77 && r > 188 && g > 165 && b > 180) {
        return ramp3((lum - 0.62) / 0.30, [88, 28, 135], [147, 51, 234], [233, 213, 255]);
      }
      // Olive hands & feet -> dark obsidian-violet claws
      if (ny >= 0.58 && r > b + 15) {
        return ramp3((lum - 0.18) / 0.38, [18, 14, 30], [46, 16, 101], [88, 28, 135]);
      }
      // Lavender skin -> deep abyssal void-indigo skin
      return ramp3((lum - 0.26) / 0.48, [18, 14, 30], [30, 27, 75], [76, 29, 149]);
    })
  );

  // =========================================================================
  // TIER 2: 6 DISTINCT MUTATED ELITES (44–50px chunky mutated elites, _0 & _1)
  // =========================================================================
  const pTwinHeads = path.join(rawDir, 'mob_twin_heads.png');
  const pCrabClawShield = path.join(rawDir, 'mob_crab_claw_shield.png');
  const pQuadTreasure = path.join(rawDir, 'mob_quad_treasure.png');

  // Exact pixel-organic detector for mob_crab_claw_shield's Giant Pincer & Left Shoulder Armor
  // (excludes rounded upper/lower cream belly and excludes small hanging right arm at nx < 0.20, ny > 0.49!)
  const classifyCrabClawPixel = (r: number, g: number, b: number, nx: number, ny: number) => {
    const isSmoothExposedBelly =
      r > 192 &&
      g > 180 &&
      b > 140 &&
      ((ny >= 0.32 && ny <= 0.43 && nx >= 0.24 && nx <= 0.60) ||
        (ny >= 0.60 && ny <= 0.74 && nx >= 0.14 && nx <= 0.64));
    if (isSmoothExposedBelly) return 'belly' as const;
    const isSmallRightArm = nx < 0.20 && ny > 0.49;
    const inPauldronOrForearm = nx >= 0.56 && ny >= 0.26 && ny <= 0.63;
    const inGiantPincer = !isSmallRightArm && ny >= 0.36 && ny <= 0.63 && nx <= 0.66;
    if (inPauldronOrForearm || inGiantPincer) {
      if (r > 145 && g > 130 && b > 95) return 'pincer_bone' as const;
      return 'pincer_shell' as const;
    }
    if (r > 165 && g > 155 && b > 120) return 'belly' as const;
    return 'body' as const;
  };

  // (7) mob_chili_puffer <- mob_twin_heads.png (44x48, original fiery orange-red Two-Headed Conjoined Splitter Naiwa!)
  list.push(...processVillainVariantPng(pTwinHeads, 'mob_chili_puffer', 44, 48));

  // (8) mob_crab <- mob_crab_claw_shield.png (46x48, original slate-olive Asymmetric Giant Crab-Claw Shield Naiwa!)
  list.push(...processVillainVariantPng(pCrabClawShield, 'mob_crab', 46, 48));

  // (9) mob_pirate_bandit <- mob_crab_claw_shield.png (46x48, sea-navy & coral-red Giant Barnacle-Pincer Corsair Naiwa!)
  list.push(
    ...processVillainVariantPng(pCrabClawShield, 'mob_pirate_bandit', 46, 48, (r, g, b, nx, ny) => {
      const lum = rgbLum(r, g, b);
      if (lum < 0.16) return [15, 23, 42];
      // Crisp white fangs & eye highlights
      if (ny < 0.25 && r > 195 && g > 190 && b > 160) return [255, 255, 255];
      // Bony head crest -> crimson & gold corsair bandana crest
      if (ny < 0.11 && r >= g - 10) {
        return ramp3((lum - 0.18) / 0.36, [159, 18, 57], [225, 29, 72], [250, 204, 21]);
      }
      // Eye rims -> blazing corsair gold eyes
      if (ny >= 0.10 && ny <= 0.20 && r > 145 && g < 100) {
        return ramp3((r - 140) / 110, [217, 119, 6], [250, 204, 21], [254, 240, 138]);
      }
      const part = classifyCrabClawPixel(r, g, b, nx, ny);
      if (part === 'pincer_bone') {
        return ramp3((lum - 0.45) / 0.42, [202, 138, 4], [250, 204, 21], [255, 249, 219]);
      }
      if (part === 'pincer_shell') {
        return ramp3((lum - 0.20) / 0.42, [153, 27, 27], [225, 29, 72], [255, 107, 107]);
      }
      if (part === 'belly') {
        return ramp3((lum - 0.55) / 0.35, [186, 230, 253], [226, 232, 240], [255, 255, 255]);
      }
      // Boots/feet -> weathered teak-brown corsair feet
      if (ny > 0.86) {
        return ramp3((lum - 0.16) / 0.32, [61, 52, 34], [82, 71, 46], [122, 107, 72]);
      }
      // Slate-olive body -> deep sea-navy & abyssal corsair blue
      return ramp3((lum - 0.18) / 0.42, [23, 37, 84], [30, 58, 138], [37, 99, 235]);
    })
  );

  // (10) mob_sand_mummy <- mob_crab_claw_shield.png (46x48, golden sandstone & lapis Pharaoh Bone-Claw Naiwa!)
  list.push(
    ...processVillainVariantPng(pCrabClawShield, 'mob_sand_mummy', 46, 48, (r, g, b, nx, ny) => {
      const lum = rgbLum(r, g, b);
      if (lum < 0.16) return [24, 20, 37];
      if (ny < 0.25 && r > 195 && g > 190 && b > 160) return [255, 255, 255];
      // Head crest -> royal lapis-blue & gold Pharaoh Nemes crown ridge
      if (ny < 0.11 && r >= g - 10) {
        return ramp3((lum - 0.18) / 0.36, [30, 58, 138], [2, 132, 199], [250, 204, 21]);
      }
      // Eye rims -> glowing turquoise-cyan Pharaoh eyes
      if (ny >= 0.10 && ny <= 0.20 && r > 145 && g < 100) {
        return ramp3((r - 140) / 110, [6, 182, 212], [34, 211, 238], [165, 243, 252]);
      }
      const part = classifyCrabClawPixel(r, g, b, nx, ny);
      if (part === 'pincer_bone') {
        return ramp3((lum - 0.45) / 0.42, [214, 199, 169], [243, 226, 186], [255, 255, 255]);
      }
      if (part === 'pincer_shell') {
        return ramp3((lum - 0.20) / 0.42, [23, 37, 84], [29, 78, 216], [56, 189, 248]);
      }
      if (part === 'belly') {
        const wrapBand = Math.floor(ny * 26) % 3 === 0 ? -0.09 : 0;
        return ramp3((lum - 0.55) / 0.35 + wrapBand, [168, 153, 126], [243, 226, 186], [255, 249, 219]);
      }
      // Body -> gleaming golden sandstone & burnished Pharaoh gold
      return ramp3((lum - 0.18) / 0.44, [146, 96, 10], [202, 138, 4], [250, 204, 21]);
    })
  );

  // (11) mob_cyber_drone <- mob_crab_claw_shield.png (46x48, dark titanium & glowing neon-cyan Cyber-Pincer Shield Naiwa!)
  list.push(
    ...processVillainVariantPng(pCrabClawShield, 'mob_cyber_drone', 46, 48, (r, g, b, nx, ny) => {
      const lum = rgbLum(r, g, b);
      if (lum < 0.16) return [9, 6, 18];
      if (ny < 0.25 && r > 195 && g > 190 && b > 160) return [165, 243, 252];
      // Head crest -> brushed chrome & neon-magenta cyber crest
      if (ny < 0.11 && r >= g - 10) {
        return ramp3((lum - 0.18) / 0.36, [71, 85, 105], [148, 163, 184], [255, 0, 85]);
      }
      // Eye rims -> blazing neon-magenta laser optics
      if (ny >= 0.10 && ny <= 0.20 && r > 145 && g < 100) {
        return ramp3((r - 140) / 110, [190, 18, 60], [255, 0, 85], [255, 228, 230]);
      }
      const part = classifyCrabClawPixel(r, g, b, nx, ny);
      if (part === 'pincer_bone') {
        return ramp3((lum - 0.45) / 0.42, [56, 189, 248], [165, 243, 252], [255, 255, 255]);
      }
      if (part === 'pincer_shell') {
        return ramp3((lum - 0.20) / 0.42, [14, 116, 144], [34, 211, 238], [103, 232, 249]);
      }
      if (part === 'belly') {
        return ramp3((lum - 0.55) / 0.35, [100, 116, 139], [148, 163, 184], [226, 232, 240]);
      }
      // Body -> dark titanium & gunmetal slate cyber chassis
      return ramp3((lum - 0.18) / 0.44, [15, 23, 42], [44, 49, 64], [100, 116, 139]);
    })
  );

  // (12) mob_golden_thief <- mob_quad_treasure.png (48x40, original 4-legged scurrying golden bandit-mask Treasure-Pouch Naiwa!)
  list.push(...processVillainVariantPng(pQuadTreasure, 'mob_golden_thief', 48, 40));

  // =========================================================================
  // TIER 3: 10 RADICALLY DIVERSE BEAST-MUTATED CHAPTER BOSSES (86–106px, _0 & _1)
  // =========================================================================
  const pBloatedToad = path.join(rawDir, 'boss_bloated_toad.png');
  const pFeralHound = path.join(rawDir, 'boss_feral_hound.png');
  const pTwinHydra = path.join(rawDir, 'boss_twin_hydra.png');
  const pSpiderCrab = path.join(rawDir, 'boss_spider_crab.png');
  const pMechaEnforcer = path.join(rawDir, 'boss_mecha_enforcer.png');
  const pAncientColossus = path.join(rawDir, 'boss_ancient_colossus.png');

  // (1) boss_mutant_slime <- boss_bloated_toad.png (104x92, outline #22C55E, Gaping-Maw Swamp Toad-Naiwa Behemoth!)
  list.push(...processVillainVariantPng(pBloatedToad, 'boss_mutant_slime', 104, 92, undefined, '#22C55E'));

  // (2) boss_mutant_lava <- boss_feral_hound.png (100x94, outline #EF4444, Feral Bulldog Hound-Mutated Naiwa Boss!)
  list.push(...processVillainVariantPng(pFeralHound, 'boss_mutant_lava', 100, 94, undefined, '#EF4444'));

  // (3) boss_mutant_ape <- boss_feral_hound.png (100x94, outline #FACC15, dark crimson-bronze Hellhound War-Beast Naiwa with glowing molten gold collar & blazing ruby eyes!)
  list.push(
    ...processVillainVariantPng(
      pFeralHound,
      'boss_mutant_ape',
      100,
      94,
      (r, g, b, nx, ny) => {
        const lum = rgbLum(r, g, b);
        if (lum < 0.15) return [18, 14, 30];
        // Fierce bulldog underbite fangs -> crisp ivory-white fangs
        if (ny >= 0.21 && ny <= 0.35 && nx >= 0.15 && nx <= 0.49 && r > 185 && g > 175 && b > 145) {
          return ramp3((lum - 0.65) / 0.30, [243, 226, 186], [254, 249, 195], [255, 255, 255]);
        }
        // Mint-green hound eyes -> blazing ruby-crimson & white-hot eyes!
        if (ny >= 0.10 && ny <= 0.24 && nx <= 0.50 && (g >= r - 12 || (b > 92 && r < 195))) {
          return ramp3((lum - 0.35) / 0.50, [190, 18, 60], [255, 0, 85], [255, 228, 230]);
        }
        // Neutral steel-grey spiked iron collar & dangling chain -> glowing molten gold collar & chain!
        if (
          ny >= 0.14 &&
          ny <= 0.70 &&
          r < 180 &&
          b >= 36 &&
          Math.abs(r - g) < 28 &&
          r - b < 38
        ) {
          return ramp3((lum - 0.16) / 0.50, [161, 98, 7], [250, 204, 21], [255, 255, 255]);
        }
        // Cream chest/underbelly -> glowing molten amber-gold chest
        if (ny >= 0.50 && ny <= 0.83 && nx >= 0.18 && nx <= 0.64 && r > 205 && g > 180 && b > 115) {
          return ramp3((lum - 0.60) / 0.32, [180, 83, 9], [245, 158, 11], [254, 240, 138]);
        }
        // Olive paws -> charred obsidian-crimson war-claws
        if (ny >= 0.70 && r < 175 && b < 95) {
          return ramp3((lum - 0.18) / 0.36, [24, 20, 37], [69, 10, 10], [127, 29, 29]);
        }
        // Yellow hound hide -> dark crimson-bronze Hellhound War-Beast hide
        return ramp3((lum - 0.34) / 0.52, [88, 19, 55], [153, 27, 27], [217, 119, 6]);
      },
      '#FACC15'
    )
  );

  // (4) boss_mutant_glutton <- boss_twin_hydra.png (98x100, outline #F97316, Giant Two-Headed Red+Purple Hydra-Ogre Naiwa Boss!)
  list.push(...processVillainVariantPng(pTwinHydra, 'boss_mutant_glutton', 98, 100, undefined, '#F97316'));

  // (5) boss_mutant_shroom <- boss_twin_hydra.png (98x100, outline #D946EF, bioluminescent Emerald+Magenta Twin-Headed Spore Chimera Boss!)
  list.push(
    ...processVillainVariantPng(
      pTwinHydra,
      'boss_mutant_shroom',
      98,
      100,
      (r, g, b, nx, ny) => {
        const lum = rgbLum(r, g, b);
        if (lum < 0.15) return [18, 14, 30];
        // Left-head horn & both heads' fangs -> gleaming cyan-white crystal horn & fangs
        if (ny < 0.31 && r > 185 && g > 165 && b > 120) {
          return ramp3((lum - 0.55) / 0.38, [165, 243, 252], [224, 242, 254], [255, 255, 255]);
        }
        // Left Head glowing yellow eyes -> blazing solar-magenta eyes
        if (ny >= 0.09 && ny <= 0.18 && nx >= 0.22 && nx <= 0.46 && r > 195 && g > 170 && b < 105) {
          return ramp3((lum - 0.45) / 0.45, [217, 70, 239], [253, 224, 71], [255, 255, 255]);
        }
        // Right Head glowing green eyes -> blazing cyan-white bioluminescent eyes
        if (ny >= 0.10 && ny <= 0.18 && nx >= 0.50 && nx <= 0.72 && g > 180 && g > r + 25) {
          return ramp3((lum - 0.45) / 0.45, [6, 182, 212], [103, 232, 249], [255, 255, 255]);
        }
        // Left Head (originally orange-red) -> Bioluminescent Emerald-Jade Spore Head!
        if (ny < 0.36 && nx < 0.51 && r > g + 32 && r > b + 38) {
          if (ny >= 0.17 && ny <= 0.26 && nx >= 0.27 && nx <= 0.40 && r < 155 && g < 75) {
            return [136, 19, 55];
          }
          return ramp3((lum - 0.22) / 0.48, [6, 95, 70], [16, 185, 129], [74, 222, 128]);
        }
        // Right Head (originally purple) -> Blazing Neon-Magenta Spore Head!
        if (ny < 0.36 && nx >= 0.48 && b > g + 16) {
          return ramp3((lum - 0.20) / 0.48, [112, 26, 117], [217, 70, 239], [245, 208, 254]);
        }
        // Spiked club bone handle & crystal spikes
        if (nx < 0.29 && ny >= 0.52) {
          if (Math.abs(r - b) < 24 && r > 90) {
            return ramp3((lum - 0.30) / 0.50, [6, 182, 212], [52, 211, 153], [220, 252, 231]);
          }
          if (r > 175 && g > 155 && b > 110) {
            return ramp3((lum - 0.55) / 0.35, [192, 132, 252], [233, 213, 255], [255, 255, 255]);
          }
        }
        // Scarred belly -> luminous orchid-lavender belly with glowing neon-magenta spore scars
        if (ny >= 0.35 && ny <= 0.76 && nx >= 0.24 && nx <= 0.72 && r > 155 && g > 120 && b > 88) {
          if (r - g > 36 && lum < 0.68) return [232, 121, 249];
          return ramp3((lum - 0.52) / 0.34, [192, 132, 252], [216, 180, 254], [245, 208, 254]);
        }
        // Hulking chimera torso, arms & legs -> deep abyssal void-indigo fungal hide
        return ramp3((lum - 0.18) / 0.40, [30, 27, 75], [76, 29, 149], [126, 34, 206]);
      },
      '#D946EF'
    )
  );

  // (6) boss_mutant_anchor <- boss_spider_crab.png (106x94, outline #06B6D4, Six-Legged Deep-Sea Spider-Crab Naiwa Boss!)
  list.push(...processVillainVariantPng(pSpiderCrab, 'boss_mutant_anchor', 106, 94, undefined, '#06B6D4'));

  // (7) boss_mutant_mummy <- boss_spider_crab.png (106x94, outline #EAB308, Golden-Obsidian Six-Legged Pharaoh Scorpion-Crab Naiwa Boss!)
  list.push(
    ...processVillainVariantPng(
      pSpiderCrab,
      'boss_mutant_mummy',
      106,
      94,
      (r, g, b, nx, ny) => {
        const lum = rgbLum(r, g, b);
        if (lum < 0.13) return [13, 13, 18];
        // Sharp teeth
        if (ny >= 0.18 && ny <= 0.26 && r > 200 && g > 190 && b > 150) return [255, 255, 255];
        // Golden eyes -> blazing ruby-crimson Pharaoh eyes!
        if (ny < 0.24 && r > 175 && g > 110 && b < 90) {
          return ramp3((lum - 0.38) / 0.50, [190, 18, 60], [255, 0, 85], [255, 228, 230]);
        }
        // Coral-red spiked shoulder shells, upper pincers, waist carapace & 6 segmented legs -> Gleaming Imperial Pharaoh Gold!
        if (r > g + 32 && r > b + 32) {
          return ramp3((lum - 0.22) / 0.52, [146, 96, 10], [234, 179, 8], [254, 240, 138]);
        }
        // Round cream belly & lower segmented abdomen
        if (ny >= 0.38 && nx >= 0.26 && nx <= 0.66) {
          if (r > 190 && g > 175 && b > 130) {
            const band = Math.floor(ny * 28) % 4 === 0 ? -0.10 : 0;
            return ramp3((lum - 0.58) / 0.34 + band, [180, 130, 40], [243, 226, 186], [255, 249, 219]);
          }
          if (ny >= 0.68 && r > 90 && g >= r - 18) {
            // Royal lapis-turquoise scarab abdomen plates
            return ramp3((lum - 0.26) / 0.40, [30, 58, 138], [2, 132, 199], [34, 211, 238]);
          }
        }
        // Deep-teal head, torso, lower pincer blades & leg undersides -> Polished Obsidian-Onyx & Lapis-Blue sheen!
        return ramp3((lum - 0.14) / 0.36, [18, 14, 30], [35, 39, 51], [37, 99, 235]);
      },
      '#EAB308'
    )
  );

  // (8) boss_mutant_armor <- boss_mecha_enforcer.png (96x98, outline #F43F5E, Rotary-Gatling Dreadnought Mecha Naiwa)
  list.push(...processVillainVariantPng(pMechaEnforcer, 'boss_mutant_armor', 96, 98, undefined, '#F43F5E'));

  // (9) boss_mutant_starship <- boss_mecha_enforcer.png (98x100, outline #38BDF8, White-Cobalt Mothership Assault Mecha Naiwa)
  list.push(
    ...processVillainVariantPng(
      pMechaEnforcer,
      'boss_mutant_starship',
      98,
      100,
      (r, g, b, nx, ny) => {
        const lum = rgbLum(r, g, b);
        if (lum < 0.14) return [15, 23, 42];
        // Neon-cyan visor & missile pod plasma warheads
        if (
          (ny >= 0.07 && ny <= 0.17 && nx >= 0.34 && nx <= 0.59 && r > 150) ||
          (nx >= 0.64 && ny <= 0.23 && r > 185 && g < 110)
        ) {
          return ramp3((lum - 0.30) / 0.50, [6, 182, 212], [103, 232, 249], [255, 255, 255]);
        }
        // Blue plasma chest reactor core
        if (ny >= 0.48 && ny <= 0.64 && nx >= 0.33 && nx <= 0.51 && r > 175 && b < 90) {
          return ramp3((g - 70) / 160, [37, 99, 235], [56, 189, 248], [255, 255, 255]);
        }
        // Crimson armor plates -> Royal-cobalt Mothership Commander armor
        if (r > b + 32 && r > g + 28) {
          return ramp3((r - 80) / 140, [29, 78, 216], [37, 99, 235], [147, 197, 253]);
        }
        // Golden power conduits
        if (ny >= 0.52 && ny <= 0.65 && r > b + 20 && r < 180) {
          return ramp3((lum - 0.20) / 0.45, [161, 98, 7], [234, 179, 8], [254, 240, 138]);
        }
        // Rotary gatling barrel keeps high-contrast chrome-gunmetal
        if (nx < 0.28 && ny >= 0.44) {
          return ramp3((lum - 0.16) / 0.52, [30, 41, 59], [100, 116, 139], [226, 232, 240]);
        }
        // Blue-slate under-armor -> cobalt-silver chassis
        if (b > r + 10) {
          return ramp3((lum - 0.18) / 0.42, [30, 58, 138], [100, 116, 139], [226, 232, 240]);
        }
        // Gunmetal armor plates -> gleaming astral white-titanium plating
        return ramp3((lum - 0.18) / 0.50, [100, 116, 139], [203, 213, 225], [248, 250, 252]);
      },
      '#38BDF8'
    )
  );

  // (10) boss_mutant_golem <- boss_ancient_colossus.png (86x98, outline #22D3EE, Cyan-Runed Crystal Stone Colossus Naiwa)
  list.push(...processVillainVariantPng(pAncientColossus, 'boss_mutant_golem', 86, 98, undefined, '#22D3EE'));

  // 2b. v5.5.0 8 Brand-New High-Mechanics Monsters (12 -> 20) & 8 Brand-New Regular Bosses (22 -> 30)!
  const v55MobSpecs: { file: string; key: string; w: number; h: number }[] = [
    { file: 'mob_vamp_frog.png', key: 'mob_vamp_frog', w: 40, h: 42 },
    { file: 'mob_jester_frog.png', key: 'mob_jester_frog', w: 40, h: 42 },
    { file: 'mob_healer_frog.png', key: 'mob_healer_frog', w: 40, h: 42 },
    { file: 'mob_mosquito_frog.png', key: 'mob_mosquito_frog', w: 38, h: 38 },
    { file: 'mob_bomb_chili_frog.png', key: 'mob_bomb_chili_frog', w: 40, h: 42 },
    { file: 'mob_ice_thrower.png', key: 'mob_ice_thrower', w: 40, h: 42 },
    { file: 'mob_twin_shield_cart.png', key: 'mob_twin_shield_cart', w: 46, h: 44 },
    { file: 'mob_stealth_frog.png', key: 'mob_stealth_frog', w: 38, h: 40 }
  ];
  for (const ms of v55MobSpecs) {
    const p = path.join(rawDir, ms.file);
    if (fs.existsSync(p)) {
      list.push(...processVillainVariantPng(p, ms.key, ms.w, ms.h));
    }
  }
  const v55BossSpecs: { file: string; key: string; w: number; h: number; rim: string }[] = [
    { file: 'boss_mutant_vamp_lord.png', key: 'boss_mutant_vamp_lord', w: 104, h: 102, rim: '#BE123C' },
    { file: 'boss_mutant_jester_king.png', key: 'boss_mutant_jester_king', w: 102, h: 104, rim: '#C026D3' },
    { file: 'boss_mutant_ice_titan.png', key: 'boss_mutant_ice_titan', w: 104, h: 104, rim: '#0EA5E9' },
    { file: 'boss_mutant_hive_queen.png', key: 'boss_mutant_hive_queen', w: 104, h: 102, rim: '#EAB308' },
    { file: 'boss_mutant_phantom_ninja.png', key: 'boss_mutant_phantom_ninja', w: 102, h: 104, rim: '#7C3AED' },
    { file: 'boss_mutant_iron_dreadnought.png', key: 'boss_mutant_iron_dreadnought', w: 106, h: 102, rim: '#64748B' },
    { file: 'boss_mutant_chili_emperor.png', key: 'boss_mutant_chili_emperor', w: 104, h: 104, rim: '#EA580C' },
    { file: 'boss_mutant_clockwork_owl.png', key: 'boss_mutant_clockwork_owl', w: 106, h: 104, rim: '#14B8A6' }
  ];
  for (const bs of v55BossSpecs) {
    const p = path.join(rawDir, bs.file);
    if (fs.existsSync(p)) {
      list.push(...processVillainVariantPng(p, bs.key, bs.w, bs.h, undefined, bs.rim));
    }
  }

  // 3. All 10 Radically Differentiated Dark Corrupted Hero Bosses (100~108px, 1:1 silhouette with hero_*.png!)
  const darkHeroSpecs: { file: string; key: string; w: number; h: number }[] = [
    { file: 'hero_angel.png', key: 'boss_dark_angel', w: 100, h: 104 },
    { file: 'hero_devil.png', key: 'boss_dark_devil', w: 102, h: 104 },
    { file: 'hero_wukong.png', key: 'boss_dark_wukong', w: 104, h: 106 },
    { file: 'hero_chef.png', key: 'boss_dark_chef', w: 102, h: 106 },
    { file: 'hero_agent.png', key: 'boss_dark_agent', w: 100, h: 102 },
    { file: 'hero_pirate.png', key: 'boss_dark_pirate', w: 104, h: 104 },
    { file: 'hero_wizard.png', key: 'boss_dark_wizard', w: 100, h: 106 },
    { file: 'hero_pharaoh.png', key: 'boss_dark_pharaoh', w: 104, h: 106 },
    { file: 'hero_astro.png', key: 'boss_dark_astro', w: 102, h: 104 },
    { file: 'hero_mecha.png', key: 'boss_dark_mecha', w: 108, h: 108 },
    { file: 'hero_abyss_dragon.png', key: 'boss_dark_abyss_dragon', w: 112, h: 112 },
    { file: 'hero_cosmos_god.png', key: 'boss_dark_cosmos_god', w: 114, h: 114 }
  ];
  for (const ds of darkHeroSpecs) {
    let p = path.join(rawDir, ds.file);
    if (!fs.existsSync(p) && ds.key === 'boss_dark_cosmos_god') {
      p = path.join(rawDir, 'hero_wizard.png');
    }
    if (fs.existsSync(p)) {
      list.push(...processDarkCorruptedHeroBoss(p, ds.key, ds.w, ds.h));
    }
  }

  return list;
}

// Handcrafted crisp pixel bullets (L1 White-Core Rule for all 11 Heroes!)
function buildPixelProjectiles(): RawSprite[] {
  const list: RawSprite[] = [];

  const makeOrb = (name: string, size: number, ringHex: string) => {
    const s = createBlank(name, size, size);
    const c = (size - 1) / 2;
    const ring = hexToRgba(ringHex);
    const white = hexToRgba('#FFFFFF');
    const rim = hexToRgba('#181425');
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x - c, y - c);
        if (d <= c * 0.44) setPx(s, x, y, white);
        else if (d <= c * 0.78) setPx(s, x, y, ring);
        else if (d <= c * 0.98) setPx(s, x, y, rim);
      }
    }
    list.push(s);
  };

  makeOrb('proj_basic', 10, '#FACC15');
  makeOrb('proj_wizard', 12, '#C084FC');
  makeOrb('proj_boss', 14, '#FF0055');

  // v6.0.1 Unmistakable 16-bit Embossed Gold Coin (replaces bullet-like orb vfx_coin!)
  const makePixelCoin = (name: string, rx: number): RawSprite => {
    const c = createBlank(name, 14, 14);
    const cx = 6.5;
    const cy = 6.5;
    const ry = 6.1;
    for (let y = 0; y < 14; y++) {
      for (let x = 0; x < 14; x++) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        const d2 = dx * dx + dy * dy;
        if (d2 > 1.0) continue;
        // 3D beveled gold rim + dark inner groove + crisp ancient-coin raised slot (never looks like a glowing bullet!)
        if (d2 > 0.72) {
          const rimCol = y < 6 ? '#FEF08A' : x > 7 ? '#B45309' : '#D97706';
          setPx(c, x, y, hexToRgba(rimCol));
        } else if (d2 > 0.54) {
          setPx(c, x, y, hexToRgba(y < 7 ? '#F59E0B' : '#92400E'));
        } else {
          // Center coin face with crisp vertical relief bar & inner shadow
          const isBar = Math.abs(x - cx) <= (rx > 4.5 ? 1.15 : 0.65) && Math.abs(y - cy) <= 2.9;
          const isBarShadow = Math.abs(x - (cx + 1)) <= 0.6 && Math.abs(y - (cy + 0.5)) <= 2.9;
          if (isBar) {
            setPx(c, x, y, hexToRgba(y <= 5 ? '#FFFBEB' : '#FEF08A'));
          } else if (isBarShadow && rx > 4.5) {
            setPx(c, x, y, hexToRgba('#B45309'));
          } else if (x <= 5 && y <= 5) {
            setPx(c, x, y, hexToRgba('#FDE047'));
          } else {
            setPx(c, x, y, hexToRgba('#FACC15'));
          }
        }
      }
    }
    // Crisp top-left specular sparkle
    if (rx > 4.5) {
      setPx(c, 4, 3, hexToRgba('#FFFFFF'));
      setPx(c, 5, 2, hexToRgba('#FFFBEB'));
    } else {
      setPx(c, 6, 3, hexToRgba('#FFFFFF'));
    }
    const out = apply1pxOutline(c, '#181425');
    out.name = name;
    return out;
  };
  list.push(makePixelCoin('vfx_coin', 6.1));
  list.push(makePixelCoin('prop_coin_flip', 3.4));

  // v5.1 9 Bespoke Handcrafted Shaped Pixel Projectiles (zero generic orb clones!)
  const pushOutlined = (spr: RawSprite, name: string, outlineHex = '#181425') => {
    const out = apply1pxOutline(spr, outlineHex);
    out.name = name;
    list.push(out);
  };

  // (1) proj_caishen: Golden Ingot (金元宝 16x12)
  const ingot = createBlank('proj_caishen', 14, 10);
  for (let y = 2; y <= 8; y++) {
    for (let x = 1; x <= 12; x++) {
      const boat = y >= 5 || x <= 3 || x >= 10 || (y >= 2 && x >= 4 && x <= 9 && (x - 6.5) ** 2 / 7 + (y - 5) ** 2 / 9 <= 1);
      if (!boat) continue;
      if (y === 8 && (x === 1 || x === 12)) continue;
      const col = y <= 3 && x >= 5 && x <= 8 ? '#FFFFFF' : y <= 5 ? '#FDE047' : '#F59E0B';
      setPx(ingot, x, y, hexToRgba(col));
    }
  }
  pushOutlined(ingot, 'proj_caishen');

  // (2) proj_kungfu: Spinning Wooden-Gold Nunchuck (双截棍 16x14)
  const nun = createBlank('proj_kungfu', 14, 12);
  for (let i = 1; i <= 5; i++) {
    setPx(nun, i, 2 + i, hexToRgba(i === 1 ? '#FDE047' : '#EA580C'));
    setPx(nun, i + 1, 2 + i, hexToRgba('#FFFFFF'));
    setPx(nun, 13 - i, 2 + i, hexToRgba(i === 1 ? '#FDE047' : '#EA580C'));
    setPx(nun, 12 - i, 2 + i, hexToRgba('#FDE047'));
  }
  for (let x = 5; x <= 8; x++) setPx(nun, x, 2, hexToRgba('#E2E8F0'));
  pushOutlined(nun, 'proj_kungfu');

  // (3) proj_dj: Cyan-Magenta Neon Soundwave Arc (霓虹音浪 22x12)
  const djWave = createBlank('proj_dj', 20, 10);
  for (let x = 1; x < 19; x++) {
    const nx = (x - 9.5) / 9.0;
    const y0 = Math.round(1 + nx * nx * 4.5);
    setPx(djWave, x, y0, hexToRgba('#FFFFFF'));
    setPx(djWave, x, Math.min(9, y0 + 1), hexToRgba('#22D3EE'));
    setPx(djWave, x, Math.min(9, y0 + 2), hexToRgba('#E879F9'));
  }
  pushOutlined(djWave, 'proj_dj');

  // (4) proj_thor: Electric Mjolnir Thunder Hammer (雷神之锤 14x20)
  const hammer = createBlank('proj_thor', 12, 18);
  for (let y = 1; y <= 7; y++) {
    for (let x = 1; x <= 10; x++) {
      const col = y <= 2 || x === 5 || x === 6 ? '#FFFFFF' : y <= 5 ? '#38BDF8' : '#94A3B8';
      setPx(hammer, x, y, hexToRgba(col));
    }
  }
  for (let y = 8; y <= 16; y++) {
    setPx(hammer, 5, y, hexToRgba(y > 14 ? '#FDE047' : '#78350F'));
    setPx(hammer, 6, y, hexToRgba(y > 14 ? '#FDE047' : '#B45309'));
  }
  pushOutlined(hammer, 'proj_thor');

  // (5) proj_dino: Blazing Dragon Flame Tongue (烈焰龙息 16x18)
  const flame = createBlank('proj_dino', 14, 16);
  for (let y = 1; y <= 14; y++) {
    const hw = y < 5 ? y : Math.max(1, Math.round((15 - y) * 0.55));
    for (let x = Math.max(1, 7 - hw); x <= Math.min(12, 7 + hw); x++) {
      const d = Math.abs(x - 7);
      const col = d <= 1 && y >= 4 && y <= 10 ? '#FFFFFF' : d <= 2 ? '#FDE047' : y < 8 ? '#FB923C' : '#EF4444';
      setPx(flame, x, y, hexToRgba(col));
    }
  }
  pushOutlined(flame, 'proj_dino');

  // (6) proj_neko_astro: Glowing Star Cat Paw (星光猫爪 14x14)
  const paw = createBlank('proj_neko_astro', 12, 12);
  for (let y = 5; y <= 10; y++) {
    for (let x = 3; x <= 8; x++) {
      setPx(paw, x, y, hexToRgba(y >= 6 && y <= 8 && x >= 5 && x <= 6 ? '#FFFFFF' : '#F472B6'));
    }
  }
  for (const [tx, ty] of [[2, 3], [5, 2], [7, 2], [9, 3]]) {
    setPx(paw, tx, ty, hexToRgba('#FDE047'));
    setPx(paw, tx, ty + 1, hexToRgba('#F472B6'));
  }
  pushOutlined(paw, 'proj_neko_astro');

  // (7) proj_reaper: Giant Violet-Cyan Crescent Scythe (死神镰刀 20x20)
  const scythe = createBlank('proj_reaper', 18, 18);
  for (let y = 1; y < 17; y++) {
    for (let x = 1; x < 17; x++) {
      const d1 = Math.hypot(x - 9, y - 9);
      const d2 = Math.hypot(x - 12, y - 10.5);
      if (d1 <= 7.8 && d1 >= 4.2 && d2 >= 5.5) {
        const col = d1 >= 6.8 ? '#FFFFFF' : d1 >= 5.6 ? '#67E8F9' : '#A855F7';
        setPx(scythe, x, y, hexToRgba(col));
      }
    }
  }
  for (let i = 5; i <= 15; i++) setPx(scythe, i, i, hexToRgba('#4C1D95'));
  pushOutlined(scythe, 'proj_reaper');

  // (8) proj_abyss_dragon: Twin Crimson-Gold Dragon Fang Bolt (双龙炎弹 18x20)
  const dragonBolt = createBlank('proj_abyss_dragon', 16, 18);
  for (let y = 1; y <= 16; y++) {
    const spread = Math.round(Math.sin((y / 16) * Math.PI) * 3.5);
    for (const side of [-1, 1]) {
      const cx = Math.round(7.5 + side * (1.8 + spread * 0.45));
      setPx(dragonBolt, cx, y, hexToRgba(y <= 5 ? '#FFFFFF' : '#FDE047'));
      if (cx - side >= 1 && cx - side <= 14) setPx(dragonBolt, cx - side, y, hexToRgba('#EF4444'));
    }
  }
  pushOutlined(dragonBolt, 'proj_abyss_dragon');

  // (9) proj_cosmos_god: Celestial Starry Comet Spear (星辰神矛 16x22)
  const spear = createBlank('proj_cosmos_god', 14, 20);
  for (let y = 1; y <= 18; y++) {
    setPx(spear, 6, y, hexToRgba('#FFFFFF'));
    setPx(spear, 7, y, hexToRgba('#FEF08A'));
    if (y >= 3 && y <= 9) {
      const hw = Math.min(4, y - 2);
      setPx(spear, 6 - hw, y, hexToRgba('#38BDF8'));
      setPx(spear, 7 + hw, y, hexToRgba('#38BDF8'));
    }
  }
  for (let x = 2; x <= 11; x++) setPx(spear, x, 6, hexToRgba(x >= 5 && x <= 8 ? '#FFFFFF' : '#FDE047'));
  pushOutlined(spear, 'proj_cosmos_god');

  // Angel golden feather dart (12x18)
  const feather = createBlank('proj_angel', 10, 16);
  for (let y = 1; y < 15; y++) {
    const hw = y < 5 ? y : Math.max(1, Math.round((15 - y) * 0.35));
    for (let x = 5 - hw; x <= 5 + hw; x++) {
      const isCore = x === 5 && y >= 3 && y <= 12;
      setPx(feather, x, y, hexToRgba(isCore ? '#FFFFFF' : '#FFD43B'));
    }
  }
  const fOut = apply1pxOutline(feather);
  fOut.name = 'proj_angel';
  list.push(fOut);

  // Devil flaming pitchfork projectile (14x24)
  const tri = createBlank('proj_devil', 12, 22);
  const red = hexToRgba('#FF4D4F');
  const gold = hexToRgba('#FDE047');
  const white = hexToRgba('#FFFFFF');
  for (let y = 2; y < 21; y++) {
    setPx(tri, 6, y, y < 7 ? white : red);
  }
  for (let x = 2; x <= 10; x++) setPx(tri, x, 8, red);
  for (let y = 2; y <= 8; y++) {
    setPx(tri, 2, y, y < 4 ? gold : red);
    setPx(tri, 10, y, y < 4 ? gold : red);
  }
  const tOut = apply1pxOutline(tri);
  tOut.name = 'proj_devil';
  list.push(tOut);

  // Agent cyan sniper laser bolt (8x24)
  const laser = createBlank('proj_agent', 8, 24);
  for (let y = 1; y < 23; y++) {
    for (let x = 2; x <= 5; x++) {
      setPx(laser, x, y, hexToRgba(x === 3 || x === 4 ? '#FFFFFF' : '#22D3EE'));
    }
  }
  list.push(laser);

  // 1) proj_wukong: 28x14 sleek luminous golden-white crescent energy wave blade with razor tips
  const wukongCore = createBlank('proj_wukong', 26, 12);
  for (let x = 1; x < 25; x++) {
    const nx = (x - 12.5) / 12.0;
    const topArc = Math.round(1 + nx * nx * 6.2);
    const botArc = Math.round(5.4 + nx * nx * 4.4);
    for (let y = topArc; y <= Math.min(11, botArc); y++) {
      const isWhiteCore = y <= topArc + 1 && Math.abs(nx) < 0.78;
      const isTrailingEdge = y >= botArc;
      setPx(wukongCore, x, y, hexToRgba(isWhiteCore ? '#FFFFFF' : isTrailingEdge ? '#F59E0B' : '#FDE047'));
    }
  }
  const wukongOut = apply1pxOutline(wukongCore, '#181425');
  wukongOut.name = 'proj_wukong';
  list.push(wukongOut);

  // 2) proj_chef: 14x14 flaming red-gold chili wok bomb with white-hot center (12x12 core + 2px outline = 14x14)
  const chefCore = createBlank('proj_chef', 12, 12);
  for (let y = 1; y < 11; y++) {
    for (let x = 1; x < 11; x++) {
      const d = Math.hypot(x - 5.5, y - 6.0);
      if (d <= 2.0) setPx(chefCore, x, y, white);
      else if (d <= 3.4) setPx(chefCore, x, y, hexToRgba('#FDE047'));
      else if (d <= 4.7) setPx(chefCore, x, y, hexToRgba('#FF4D4F'));
    }
  }
  setPx(chefCore, 6, 1, hexToRgba('#4ADE80'));
  setPx(chefCore, 7, 0, hexToRgba('#FDE047'));
  const chefOut = apply1pxOutline(chefCore, '#181425');
  chefOut.name = 'proj_chef';
  list.push(chefOut);

  // 3) proj_pirate: 14x14 dark iron-brass cannonball with bright specular spark (12x12 core + 2px outline = 14x14)
  const pirateCore = createBlank('proj_pirate', 12, 12);
  for (let y = 1; y < 11; y++) {
    for (let x = 1; x < 11; x++) {
      const d = Math.hypot(x - 5.5, y - 5.5);
      if (d <= 4.7) {
        const specDist = Math.hypot(x - 4.0, y - 3.8);
        if (specDist <= 1.6) setPx(pirateCore, x, y, white);
        else if (specDist <= 2.7) setPx(pirateCore, x, y, hexToRgba('#FACC15'));
        else if (x + y < 12) setPx(pirateCore, x, y, hexToRgba('#475569'));
        else setPx(pirateCore, x, y, hexToRgba('#1E293B'));
      }
    }
  }
  const pirateOut = apply1pxOutline(pirateCore, '#181425');
  pirateOut.name = 'proj_pirate';
  list.push(pirateOut);

  // 4) proj_pharaoh: 16x16 golden-cyan 4-wing scarab ankh boomerang disc (14x14 core + 2px outline = 16x16)
  const pharaohCore = createBlank('proj_pharaoh', 14, 14);
  for (let y = 0; y < 14; y++) {
    for (let x = 0; x < 14; x++) {
      const dx = x - 6.5;
      const dy = y - 6.5;
      const d = Math.hypot(dx, dy);
      const onBlade =
        (Math.abs(dx) <= 1.8 && Math.abs(dy) <= 6.2) ||
        (Math.abs(dy) <= 1.8 && Math.abs(dx) <= 6.2);
      if (d <= 2.1) setPx(pharaohCore, x, y, white);
      else if (d <= 3.6) setPx(pharaohCore, x, y, hexToRgba('#22D3EE'));
      else if (onBlade || d <= 4.8) setPx(pharaohCore, x, y, hexToRgba(d > 5.0 ? '#FDE047' : '#FACC15'));
    }
  }
  const pharaohOut = apply1pxOutline(pharaohCore, '#181425');
  pharaohOut.name = 'proj_pharaoh';
  list.push(pharaohOut);

  // 5) proj_astro: 16x16 swirling violet-cyan singularity orb with white event-horizon rim
  const astroProj = createBlank('proj_astro', 16, 16);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const dx = x - 7.5;
      const dy = y - 7.5;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      if (d <= 2.1) setPx(astroProj, x, y, hexToRgba('#090612'));
      else if (d <= 3.6) setPx(astroProj, x, y, white);
      else if (d <= 6.4) {
        const swirl = Math.sin(ang * 2 + d * 0.9) > 0;
        setPx(astroProj, x, y, hexToRgba(swirl ? '#22D3EE' : '#C084FC'));
      } else if (d <= 7.6) {
        setPx(astroProj, x, y, hexToRgba('#181425'));
      }
    }
  }
  list.push(astroProj);

  // 6) proj_mecha: 10x20 sleek red-white homing micro-missile with cyan exhaust tip (8x18 core + 2px outline = 10x20)
  const mechaCore = createBlank('proj_mecha', 8, 18);
  for (let y = 1; y <= 16; y++) {
    const half = y <= 4 ? Math.max(1, y - 1) : y >= 15 ? 1 : 2;
    for (let x = 4 - half; x <= 3 + half; x++) {
      if (y <= 4) setPx(mechaCore, x, y, hexToRgba('#FF0055'));
      else if (y >= 14) setPx(mechaCore, x, y, hexToRgba(y === 16 ? '#22D3EE' : '#67E8F9'));
      else setPx(mechaCore, x, y, x === 3 || x === 4 ? white : hexToRgba('#CBD5E1'));
    }
  }
  // Sleek crimson stabilizer fins
  setPx(mechaCore, 1, 12, hexToRgba('#FF0055'));
  setPx(mechaCore, 1, 13, hexToRgba('#FF0055'));
  setPx(mechaCore, 6, 12, hexToRgba('#FF0055'));
  setPx(mechaCore, 6, 13, hexToRgba('#FF0055'));
  const mechaOut = apply1pxOutline(mechaCore, '#181425');
  mechaOut.name = 'proj_mecha';
  list.push(mechaOut);

  return list;
}

// Handcrafted crisp pixel Gates, Barrels, Chapter Mechanic Props, UI 9-Slices, Shadows & VFX
function buildPropsAndUi(): RawSprite[] {
  const list: RawSprite[] = [];

  // Solid 4x4 white pixel block for lines, screen flash, progress fills
  const solid = createBlank('solid_white', 4, 4);
  solid.rgba.fill(255);
  list.push(solid);

  // Ground shadow oval (28x10)
  const sh = createBlank('shadow_oval', 28, 10);
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 28; x++) {
      const nx = (x - 13.5) / 13.5;
      const ny = (y - 4.5) / 4.5;
      if (nx * nx + ny * ny <= 1) setPx(sh, x, y, [16, 18, 36, 95]);
    }
  }
  list.push(sh);

  // 9-Slice UI & Gate Panels (24x24 with 6px corners)
  const make9SlicePanel = (
    name: string,
    fillHex: string,
    fillAlpha: number,
    borderHex: string,
    bevelHex: string,
    glitchAccentHex?: string
  ) => {
    const p = createBlank(name, 24, 24);
    const outCol = hexToRgba('#181425', 255);
    const brdCol = hexToRgba(borderHex, 255);
    const bevCol = hexToRgba(bevelHex, 255);
    const filCol = hexToRgba(fillHex, fillAlpha);
    const accCol = glitchAccentHex ? hexToRgba(glitchAccentHex, 255) : null;

    for (let y = 0; y < 24; y++) {
      for (let x = 0; x < 24; x++) {
        const cx = x < 2 ? 2 - x : x > 21 ? x - 21 : 0;
        const cy = y < 2 ? 2 - y : y > 21 ? y - 21 : 0;
        if (cx + cy >= 3) continue;

        const isOuter = x === 0 || x === 23 || y === 0 || y === 23 || cx + cy === 2;
        const isInnerBorder = x === 1 || x === 22 || y === 1 || y === 22;
        const isBottomBevel = y === 20 || y === 21;

        if (isOuter) setPx(p, x, y, outCol);
        else if (isInnerBorder) {
          const isGlitchTick = accCol !== null && (x + y) % 5 === 0;
          setPx(p, x, y, isGlitchTick && accCol ? accCol : brdCol);
        } else if (isBottomBevel) setPx(p, x, y, bevCol);
        else setPx(p, x, y, filCol);
      }
    }
    list.push(p);
  };

  make9SlicePanel('ui_panel_dark', '#162032', 242, '#3A4466', '#0D0D12');
  make9SlicePanel('ui_panel_card', '#23304A', 248, '#5A6988', '#162032');
  make9SlicePanel('ui_panel_cyan', '#0E7490', 250, '#67E8F9', '#164E63');
  make9SlicePanel('ui_btn_green', '#22C55E', 255, '#8FD18E', '#15803D');
  make9SlicePanel('ui_btn_gold', '#FACC15', 255, '#FFF9DB', '#CA8A04');
  make9SlicePanel('ui_btn_purple', '#A855F7', 255, '#F3E8FF', '#7E22CE');
  make9SlicePanel('ui_btn_red', '#FF4D4F', 255, '#FFA8A8', '#991B1B');
  make9SlicePanel('ui_btn_gray', '#525A6B', 255, '#8B9BB4', '#3A404D');

  make9SlicePanel('gate_pos', '#15803D', 120, '#4ADE80', '#166534');
  make9SlicePanel('gate_neg', '#991B1B', 128, '#FF6B6B', '#78350F');
  make9SlicePanel('gate_hero', '#7E22CE', 135, '#FDE047', '#4C1D95');
  make9SlicePanel('gate_mystery', '#1E1B4B', 148, '#22D3EE', '#A855F7', '#FACC15');
  make9SlicePanel('gate_max', '#0E7490', 76, '#FDE047', '#67E8F9');

  // Pixel Barrels: Wood & Golden Trial Barrel (30x32)
  const makeBarrel = (name: string, plank1: string, plank2: string, hoopHex: string) => {
    const b = createBlank(name, 28, 30);
    const c1 = hexToRgba(plank1);
    const c2 = hexToRgba(plank2);
    const hp = hexToRgba(hoopHex);
    for (let y = 2; y < 28; y++) {
      const bulge = Math.round(Math.sin(((y - 2) / 26) * Math.PI) * 2.2);
      for (let x = 4 - bulge; x <= 23 + bulge; x++) {
        if (y === 7 || y === 8 || y === 21 || y === 22) setPx(b, x, y, hp);
        else setPx(b, x, y, x % 5 === 0 ? c2 : c1);
      }
    }
    const out = apply1pxOutline(b);
    out.name = name;
    list.push(out);
  };
  makeBarrel('barrel_wood', '#D97706', '#92600A', '#5A6988');
  makeBarrel('barrel_gold', '#FACC15', '#EAB308', '#FFF9DB');

  // Pixel VFX Rings & Puffs
  const makeRing = (name: string, size: number, hex: string) => {
    const r = createBlank(name, size, size);
    const c = (size - 1) / 2;
    const col = hexToRgba(hex, 230);
    const hi = hexToRgba('#FFFFFF', 240);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const d = Math.hypot(x - c, y - c);
        if (Math.abs(d - (c - 2)) <= 1.2) setPx(r, x, y, col);
        if (Math.abs(d - (c - 2)) <= 0.45) setPx(r, x, y, hi);
      }
    }
    list.push(r);
  };
  makeRing('vfx_shield_ring', 56, '#FFD43B');
  makeRing('vfx_fire_ring', 56, '#FF4D4F');
  makeRing('vfx_ice_ring', 56, '#38BDF8');

  // vfx_chili_pool (40x24 translucent bubbling red-orange chili oil zone)
  const chiliPool = createBlank('vfx_chili_pool', 40, 24);
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 40; x++) {
      const nx = (x - 19.5) / 18.5;
      const ny = (y - 11.5) / 10.5;
      const ell = Math.hypot(nx, ny);
      if (ell <= 1.0) {
        const bubble =
          Math.hypot(x - 12, y - 9) <= 2.3 ||
          Math.hypot(x - 26, y - 13) <= 2.6 ||
          Math.hypot(x - 19, y - 15) <= 1.9;
        if (bubble) setPx(chiliPool, x, y, hexToRgba('#FDE047', 230));
        else if (ell > 0.84) setPx(chiliPool, x, y, hexToRgba('#991B1B', 180));
        else if (ell > 0.55) setPx(chiliPool, x, y, hexToRgba('#E03131', 185));
        else setPx(chiliPool, x, y, hexToRgba('#F97316', 195));
      }
    }
  }
  list.push(chiliPool);

  // vfx_hazard_warn (52x52 crimson-yellow target warning ring for lava geysers)
  const hazardWarn = createBlank('vfx_hazard_warn', 52, 52);
  for (let y = 0; y < 52; y++) {
    for (let x = 0; x < 52; x++) {
      const dx = x - 25.5;
      const dy = y - 25.5;
      const d = Math.hypot(dx, dy);
      const angSector = Math.floor(((Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2)) * 16);
      if (Math.abs(d - 23.0) <= 1.4) {
        setPx(hazardWarn, x, y, hexToRgba(angSector % 2 === 0 ? '#FF4D4F' : '#FACC15', 240));
      } else if (Math.abs(d - 13.5) <= 1.0) {
        setPx(hazardWarn, x, y, hexToRgba('#FF4D4F', 210));
      } else if ((Math.abs(dx) <= 0.8 || Math.abs(dy) <= 0.8) && d >= 5 && d <= 20) {
        setPx(hazardWarn, x, y, hexToRgba('#FDE047', 210));
      } else if (d < 22.0) {
        setPx(hazardWarn, x, y, hexToRgba('#E03131', 55));
      }
    }
  }
  list.push(hazardWarn);

  // vfx_portal_ring (46x46 swirling purple-cyan void portal ring for lane-swap portals)
  const portalRing = createBlank('vfx_portal_ring', 46, 46);
  for (let y = 0; y < 46; y++) {
    for (let x = 0; x < 46; x++) {
      const dx = x - 22.5;
      const dy = y - 22.5;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      if (d >= 13.5 && d <= 21.5) {
        const spiral = Math.sin(ang * 3 + d * 0.65);
        if (Math.abs(d - 17.5) <= 0.9 && spiral > 0.35) {
          setPx(portalRing, x, y, hexToRgba('#FFFFFF', 245));
        } else {
          setPx(portalRing, x, y, hexToRgba(spiral > 0 ? '#22D3EE' : '#A855F7', 225));
        }
      } else if (d < 13.5) {
        setPx(portalRing, x, y, hexToRgba(d < 6 ? '#1E1B4B' : '#4C1D95', 115));
      }
    }
  }
  list.push(portalRing);

  // ui_lock_chain (20x22 crisp silver-gold padlock with 1px #181425 outline: 18x20 core + 2px outline = 20x22)
  const lockCore = createBlank('ui_lock_chain', 18, 20);
  // Steel shackle arch (y = 1..8)
  for (let y = 1; y <= 8; y++) {
    for (let x = 4; x <= 13; x++) {
      const d = Math.hypot(x - 8.5, y - 5.5);
      const inArch = y <= 5 ? d >= 2.6 && d <= 4.7 : (x >= 4 && x <= 5) || (x >= 12 && x <= 13);
      if (inArch) setPx(lockCore, x, y, hexToRgba(x <= 8 ? '#E2E8F0' : '#94A3B8'));
    }
  }
  // Golden padlock body (y = 8..18)
  for (let y = 8; y <= 18; y++) {
    for (let x = 2; x <= 15; x++) {
      const isKeyhole = (x === 8 || x === 9) && y >= 11 && y <= 15;
      if (isKeyhole) setPx(lockCore, x, y, hexToRgba('#181425'));
      else if (y === 8 || x <= 3) setPx(lockCore, x, y, hexToRgba('#FEF08A'));
      else if (y >= 17 || x >= 14) setPx(lockCore, x, y, hexToRgba('#CA8A04'));
      else setPx(lockCore, x, y, hexToRgba('#FACC15'));
    }
  }
  const lockOut = apply1pxOutline(lockCore, '#181425');
  lockOut.name = 'ui_lock_chain';
  list.push(lockOut);

  // ui_front_shield (28x14 curved cyan-steel riot shield bar with 1px outline: 26x12 core + 2px outline = 28x14)
  const shieldCore = createBlank('ui_front_shield', 26, 12);
  for (let x = 1; x < 25; x++) {
    const nx = (x - 12.5) / 12.0;
    const curve = Math.round((1 - nx * nx) * 2.4);
    const yTop = 4 - curve;
    const yBot = 9 - Math.floor(curve * 0.5);
    for (let y = yTop; y <= yBot; y++) {
      const isSteelRim = y === yTop || y === yBot || x <= 3 || x >= 22;
      const isWhiteCore = y === yTop + 1 && Math.abs(nx) < 0.65;
      setPx(
        shieldCore,
        x,
        y,
        hexToRgba(isSteelRim ? '#94A3B8' : isWhiteCore ? '#E0F2FE' : '#22D3EE')
      );
    }
  }
  const shieldOut = apply1pxOutline(shieldCore, '#181425');
  shieldOut.name = 'ui_front_shield';
  list.push(shieldOut);

  // 1) vfx_glow_orb (28x28 stepped HD-2D pixel radial bloom for additive tinting!)
  const glowOrb = createBlank('vfx_glow_orb', 28, 28);
  for (let y = 0; y < 28; y++) {
    for (let x = 0; x < 28; x++) {
      const d = Math.hypot(x - 13.5, y - 13.5) / 13.5;
      if (d <= 0.22) setPx(glowOrb, x, y, [255, 255, 255, 255]);
      else if (d <= 0.42) setPx(glowOrb, x, y, [255, 255, 255, 185]);
      else if (d <= 0.64) setPx(glowOrb, x, y, [255, 255, 255, 115]);
      else if (d <= 0.84) setPx(glowOrb, x, y, [255, 255, 255, 58]);
      else if (d <= 1.0) setPx(glowOrb, x, y, [255, 255, 255, 22]);
    }
  }
  list.push(glowOrb);

  // 2) vfx_halo_glow (26x12 luminous elliptical golden halo ring for Angel Naiwa!)
  const haloGlow = createBlank('vfx_halo_glow', 26, 12);
  for (let y = 0; y < 12; y++) {
    for (let x = 0; x < 26; x++) {
      const nx = (x - 12.5) / 10.5;
      const ny = (y - 5.5) / 3.8;
      const ell = Math.hypot(nx, ny);
      const distRing = Math.abs(ell - 0.82);
      if (distRing <= 0.16) setPx(haloGlow, x, y, [255, 252, 220, 255]);
      else if (distRing <= 0.36) setPx(haloGlow, x, y, [253, 224, 71, 165]);
      else if (distRing <= 0.56) setPx(haloGlow, x, y, [250, 204, 21, 70]);
    }
  }
  list.push(haloGlow);

  // 3) vfx_sparkle_4pt (15x15 crisp 4-point diamond star twinkle!)
  const sparkle = createBlank('vfx_sparkle_4pt', 15, 15);
  for (let y = 0; y < 15; y++) {
    for (let x = 0; x < 15; x++) {
      const dx = Math.abs(x - 7);
      const dy = Math.abs(y - 7);
      if (dx + dy <= 1) setPx(sparkle, x, y, [255, 255, 255, 255]);
      else if ((dx === 0 && dy <= 6) || (dy === 0 && dx <= 6)) {
        setPx(sparkle, x, y, [255, 255, 255, Math.round(240 - Math.max(dx, dy) * 28)]);
      } else if (dx <= 1 && dy <= 3) {
        setPx(sparkle, x, y, [255, 255, 255, 120]);
      } else if (dy <= 1 && dx <= 3) {
        setPx(sparkle, x, y, [255, 255, 255, 120]);
      }
    }
  }
  list.push(sparkle);

  // 4) vfx_flame_wisp (14x18 pixel hellfire tongue for Devil Naiwa's pitchfork!)
  const flame = createBlank('vfx_flame_wisp', 14, 18);
  for (let y = 1; y < 17; y++) {
    const t = (y - 1) / 15;
    const hw = Math.round(Math.sin(t * Math.PI * 0.88) * 5.2);
    const wave = y < 8 ? (y % 3 === 0 ? 1 : 0) : 0;
    for (let x = 7 - hw + wave; x <= 7 + hw + wave; x++) {
      const dc = Math.abs(x - (7 + wave));
      if (t > 0.45 && dc <= 1) setPx(flame, x, y, [255, 255, 240, 255]);
      else if (dc <= hw * 0.55) setPx(flame, x, y, [253, 224, 71, 235]);
      else setPx(flame, x, y, [255, 77, 79, 195]);
    }
  }
  list.push(flame);

  // 5) vfx_lightning_mini (16x16 crackling pixel electric bolt for Wizard Naiwa's staff!)
  const miniBolt = createBlank('vfx_lightning_mini', 16, 16);
  const boltPts = [
    [11, 1], [10, 2], [9, 3], [8, 4], [7, 5], [6, 6],
    [7, 6], [8, 6], [9, 6], [10, 6],
    [9, 7], [8, 8], [7, 9], [6, 10], [5, 11], [4, 12], [4, 13]
  ];
  for (const [bx, by] of boltPts) {
    setPx(miniBolt, bx, by, [255, 255, 255, 255]);
    setPx(miniBolt, bx + 1, by, [165, 243, 252, 190]);
    setPx(miniBolt, bx - 1, by, [192, 132, 252, 160]);
  }
  list.push(miniBolt);

  // XP Diamond Crystal (12x14)
  const xpGem = createBlank('vfx_xp_gem', 12, 14);
  for (let y = 1; y < 13; y++) {
    const hw = y <= 6 ? y - 1 : 12 - y;
    for (let x = 6 - hw; x <= 5 + hw; x++) {
      const hi = x <= 5 && y <= 6;
      setPx(xpGem, x, y, hexToRgba(hi ? '#A5F3FC' : '#22D3EE'));
    }
  }
  const xpOut = apply1pxOutline(xpGem);
  xpOut.name = 'vfx_xp_gem';
  list.push(xpOut);

  // Merge Armory Pixel Equipment Icons (22x22 + 1px dark outline)
  const blaster = createBlank('eq_blaster', 22, 22);
  for (let y = 6; y <= 12; y++) {
    for (let x = 4; x <= 18; x++) {
      setPx(blaster, x, y, hexToRgba(y <= 8 ? '#E2E8F0' : '#64748B'));
    }
  }
  for (let y = 7; y <= 11; y++) {
    setPx(blaster, 18, y, hexToRgba('#FACC15'));
    setPx(blaster, 19, y, hexToRgba('#FF4D4F'));
  }
  for (let y = 12; y <= 18; y++) {
    for (let x = 6; x <= 10; x++) setPx(blaster, x, y, hexToRgba('#D97706'));
  }
  setPx(blaster, 11, 13, hexToRgba('#FDE047'));
  const blasterOut = apply1pxOutline(blaster);
  blasterOut.name = 'eq_blaster';
  list.push(blasterOut);

  const ammo = createBlank('eq_ammo', 22, 22);
  for (let y = 3; y <= 18; y++) {
    for (let x = 6; x <= 15; x++) {
      const isCap = y <= 5 || y >= 16;
      setPx(ammo, x, y, hexToRgba(isCap ? '#FACC15' : '#0EA5E9'));
    }
  }
  for (let y = 7; y <= 14; y++) {
    setPx(ammo, 10 + (y % 2), y, hexToRgba('#FFFFFF'));
    setPx(ammo, 11 - (y % 2), y, hexToRgba('#A5F3FC'));
  }
  const ammoOut = apply1pxOutline(ammo);
  ammoOut.name = 'eq_ammo';
  list.push(ammoOut);

  const charm = createBlank('eq_charm', 22, 22);
  const leafCenters = [
    [8, 8],
    [13, 8],
    [8, 13],
    [13, 13]
  ];
  for (const [lx, ly] of leafCenters) {
    for (let y = ly - 3; y <= ly + 3; y++) {
      for (let x = lx - 3; x <= lx + 3; x++) {
        if (Math.hypot(x - lx, y - ly) <= 3.1) {
          setPx(charm, x, y, hexToRgba('#4ADE80'));
        }
      }
    }
  }
  for (let y = 9; y <= 12; y++) {
    for (let x = 9; x <= 12; x++) setPx(charm, x, y, hexToRgba('#FACC15'));
  }
  const charmOut = apply1pxOutline(charm);
  charmOut.name = 'eq_charm';
  list.push(charmOut);

  // v4.3: Radiant Golden-Violet Meme Ultimate Core Emblem (replaces legacy spiky durian!)
  const ult = createBlank('eq_ult', 22, 22);
  for (let y = 2; y <= 19; y++) {
    for (let x = 2; x <= 19; x++) {
      const dx = x - 10.5;
      const dy = y - 10.5;
      const d = Math.hypot(dx, dy);
      const starScore = Math.abs(dx) + Math.abs(dy);
      const axisGlow = (Math.abs(dx) <= 1.6 && Math.abs(dy) <= 8.5) || (Math.abs(dy) <= 1.6 && Math.abs(dx) <= 8.5);
      if (starScore <= 3.6 || (d <= 4.2 && (Math.abs(dx) <= 2.2 || Math.abs(dy) <= 2.2))) {
        setPx(ult, x, y, hexToRgba('#FFFFFF'));
      } else if (axisGlow || starScore <= 6.2) {
        setPx(ult, x, y, hexToRgba(d <= 5.5 ? '#FDE047' : '#F59E0B'));
      } else if (d >= 6.4 && d <= 8.2) {
        setPx(ult, x, y, hexToRgba((x + y) % 2 === 0 ? '#C084FC' : '#38BDF8'));
      } else if (d < 6.4) {
        setPx(ult, x, y, hexToRgba('#7E22CE'));
      }
    }
  }
  const ultOut = apply1pxOutline(ult);
  ultOut.name = 'eq_ult';
  list.push(ultOut);

  const crate = createBlank('eq_crate', 24, 24);
  for (let y = 4; y <= 19; y++) {
    for (let x = 4; x <= 19; x++) {
      const isRibbon = x === 11 || x === 12 || y === 11 || y === 12;
      const isTrim = x === 4 || x === 19 || y === 4 || y === 19;
      setPx(crate, x, y, hexToRgba(isRibbon ? '#FACC15' : isTrim ? '#7E22CE' : '#A855F7'));
    }
  }
  setPx(crate, 10, 3, hexToRgba('#FDE047'));
  setPx(crate, 13, 3, hexToRgba('#FDE047'));
  const crateOut = apply1pxOutline(crate);
  crateOut.name = 'eq_crate';
  list.push(crateOut);

  // =========================================================================
  // v6.0.1 COHESIVE 16-BIT PIXEL BATTLEFIELD PROPS & AAA PLASMA LASER ASSETS
  // Replaces raw flat drawRect obstacles, UI-button road pads & crude beams!
  // =========================================================================
  const pushProp = (core: RawSprite, outlineHex = '#181425') => {
    const out = apply1pxOutline(core, outlineHex);
    out.name = core.name;
    list.push(out);
  };

  // 1) prop_barricade (62x20 core -> 64x22): 16-bit reinforced concrete/iron spiked roadblock with diagonal hazard paint
  const bar = createBlank('prop_barricade', 62, 20);
  for (let y = 3; y <= 17; y++) {
    for (let x = 2; x <= 59; x++) {
      // Heavy concrete Jersey end-caps on left (2..9) and right (52..59)
      if (x <= 9 || x >= 52) {
        const isTop = y <= 5;
        const isBot = y >= 15;
        const isEdge = x === 2 || x === 9 || x === 52 || x === 59;
        const col = isTop ? '#94A3B8' : isBot ? '#334155' : isEdge ? '#475569' : '#64748B';
        setPx(bar, x, y, hexToRgba(col));
      } else if (y >= 4 && y <= 15) {
        // Bolted iron girder beam with weathered diagonal amber/charcoal chevrons
        if (y === 4 || y === 5) {
          setPx(bar, x, y, hexToRgba(y === 4 ? '#CBD5E1' : '#64748B'));
        } else if (y === 14 || y === 15) {
          setPx(bar, x, y, hexToRgba(y === 14 ? '#334155' : '#1E293B'));
        } else {
          const diag = Math.floor((x + y) / 6) % 2 === 0;
          const highlight = y === 6 || y === 7;
          const col = diag
            ? highlight
              ? '#FEF08A'
              : y >= 12
                ? '#D97706'
                : '#FACC15'
            : highlight
              ? '#334155'
              : '#1E293B';
          setPx(bar, x, y, hexToRgba(col));
        }
      }
    }
  }
  // Front-facing steel triangular bumper spikes along bottom edge + metallic rivets + end-cap hazard lamps
  for (const sx of [16, 30, 44]) {
    for (let dy = 0; dy <= 3; dy++) {
      for (let dx = -(3 - dy); dx <= 3 - dy; dx++) {
        setPx(bar, sx + dx, 16 + dy, hexToRgba(dx < 0 ? '#E2E8F0' : '#64748B'));
      }
    }
  }
  for (const rx of [12, 24, 37, 49]) {
    setPx(bar, rx, 5, hexToRgba('#F8FAFC'));
    setPx(bar, rx, 14, hexToRgba('#94A3B8'));
  }
  for (const lx of [5, 55]) {
    for (let dy = 0; dy <= 2; dy++) {
      for (let dx = 0; dx <= 2; dx++) {
        setPx(bar, lx + dx, 1 + dy, hexToRgba(dy === 0 ? '#FCA5A5' : '#EF4444'));
      }
    }
  }
  pushProp(bar);

  // 2) prop_saw_blade (30x30 core -> 32x32): 16-bit 8-tooth razor steel circular buzzsaw
  const saw = createBlank('prop_saw_blade', 30, 30);
  const scx = 14.5;
  const scy = 14.5;
  for (let y = 0; y < 30; y++) {
    for (let x = 0; x < 30; x++) {
      const dx = x - scx;
      const dy = y - scy;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      // 8 asymmetric hooked buzzsaw teeth
      const toothPhase = (((ang / (Math.PI * 2)) * 8) % 1 + 1) % 1;
      const outerR = 10.6 + (toothPhase < 0.72 ? toothPhase * 5.2 : (1 - toothPhase) * 3.0);
      if (d > outerR) continue;
      if (d <= 3.1) {
        setPx(saw, x, y, hexToRgba(d <= 1.6 ? '#FCA5A5' : '#DC2626'));
      } else if (d <= 5.4) {
        setPx(saw, x, y, hexToRgba(y < 14 ? '#64748B' : '#334155'));
      } else if (d <= 9.8) {
        const ringGroove = Math.abs(d - 7.6) < 0.7;
        const shade = ringGroove ? '#475569' : dx + dy < 0 ? '#E2E8F0' : '#94A3B8';
        setPx(saw, x, y, hexToRgba(shade));
      } else {
        setPx(saw, x, y, hexToRgba(toothPhase > 0.52 ? '#FFFFFF' : '#CBD5E1'));
      }
    }
  }
  pushProp(saw);

  // 3) prop_exp_barrel (26x30 core -> 28x32): 16-bit top-down 3/4 rounded cylindrical pressurized hazard drum
  const expB = createBlank('prop_exp_barrel', 26, 30);
  for (let y = 2; y <= 27; y++) {
    for (let x = 3; x <= 22; x++) {
      // Elliptical top lid (y=2..9) + cylindrical body (y=8..26) + curved bottom (y=24..27)
      const inTop = ((x - 12.5) / 9.5) ** 2 + ((y - 6.2) / 4.2) ** 2 <= 1;
      const inBot = ((x - 12.5) / 9.5) ** 2 + ((y - 23.8) / 3.8) ** 2 <= 1;
      const inMid = y >= 6 && y <= 24 && x >= 3 && x <= 22;
      if (!inTop && !inBot && !inMid) continue;

      if (inTop && y <= 9) {
        const rim = ((x - 12.5) / 9.5) ** 2 + ((y - 6.2) / 4.2) ** 2 > 0.68;
        if (rim) {
          setPx(expB, x, y, hexToRgba(y < 6 ? '#E2E8F0' : '#64748B'));
        } else {
          // Top recessed lid with pressure cap
          const isCap = Math.hypot(x - 15.5, y - 5.5) <= 2.0;
          setPx(expB, x, y, hexToRgba(isCap ? '#FACC15' : '#991B1B'));
        }
      } else {
        // Cylindrical body shading across X (bright crimson left, dark maroon right)
        const isHoop = y === 12 || y === 13 || y === 21 || y === 22;
        if (isHoop) {
          const hoopCol = x <= 9 ? '#E2E8F0' : x <= 16 ? '#94A3B8' : '#475569';
          setPx(expB, x, y, hexToRgba(hoopCol));
        } else {
          const bodyCol = x <= 6 ? '#F87171' : x <= 11 ? '#EF4444' : x <= 17 ? '#DC2626' : '#991B1B';
          setPx(expB, x, y, hexToRgba(bodyCol));
        }
      }
    }
  }
  // Crisp yellow-gold flame/hazard diamond decal on belly (y=14..20, x=9..16)
  for (let y = 14; y <= 20; y++) {
    for (let x = 9; x <= 16; x++) {
      const dist = Math.abs(x - 12.5) + Math.abs(y - 17);
      if (dist <= 3.6) {
        setPx(expB, x, y, hexToRgba(dist <= 1.6 ? '#FFFBEB' : '#FACC15'));
      }
    }
  }
  pushProp(expB);

  // 4) prop_boost_pad (36x24 core -> 38x26): 16-bit road-recessed steel floor boost grate with glowing cyan chevrons
  const bPad = createBlank('prop_boost_pad', 36, 24);
  for (let y = 1; y <= 22; y++) {
    for (let x = 1; x <= 34; x++) {
      // Chamfered corners so it blends into road stone!
      if ((x <= 2 || x >= 33) && (y <= 2 || y >= 21)) continue;
      const isFrame = x <= 3 || x >= 32 || y <= 3 || y >= 20;
      if (isFrame) {
        const col = y <= 3 ? '#94A3B8' : y >= 20 ? '#334155' : '#475569';
        setPx(bPad, x, y, hexToRgba(col));
      } else {
        // Dark recessed steel grate with subtle side rails & 2 bright upward chevrons
        const isRail = x === 4 || x === 31;
        if (isRail) {
          setPx(bPad, x, y, hexToRgba('#22D3EE'));
        } else {
          const cx = Math.abs(x - 17.5);
          const chev1 = Math.abs(y - (6 + cx * 0.65)) <= 1.5 && cx <= 9;
          const chev2 = Math.abs(y - (13 + cx * 0.65)) <= 1.5 && cx <= 9;
          if (chev1 || chev2) {
            const inner = Math.abs(y - (chev1 ? 6 : 13) - cx * 0.65) <= 0.65;
            setPx(bPad, x, y, hexToRgba(inner ? '#ECFEFF' : '#06B6D4'));
          } else {
            setPx(bPad, x, y, hexToRgba(y % 3 === 0 ? '#0F172A' : '#1E293B'));
          }
        }
      }
    }
  }
  // Corner rivets
  for (const [rx, ry] of [[3, 3], [32, 3], [3, 20], [32, 20]]) {
    setPx(bPad, rx, ry, hexToRgba('#E2E8F0'));
  }
  pushProp(bPad);

  // 5) prop_turret_pad (34x30 core -> 36x32): 16-bit octagonal mechanical turret deployment dock plate
  const tPad = createBlank('prop_turret_pad', 34, 30);
  for (let y = 1; y <= 28; y++) {
    for (let x = 1; x <= 32; x++) {
      const corner = Math.abs(x - 16.5) + Math.abs(y - 14.5);
      if (corner > 24.5) continue;
      const isOuter = corner > 21.0 || x <= 2 || x >= 31 || y <= 2 || y >= 27;
      if (isOuter) {
        const isBrass = (x + y) % 5 < 2;
        setPx(tPad, x, y, hexToRgba(isBrass ? '#F59E0B' : '#475569'));
      } else {
        const d = Math.hypot(x - 16.5, y - 14.5);
        if (d <= 8.5 && d >= 6.8) {
          setPx(tPad, x, y, hexToRgba('#38BDF8'));
        } else if (d < 6.8) {
          // Twin mini-gun turret silhouette icon recessed in dock center
          const isBarrel = (Math.abs(x - 14) <= 1 || Math.abs(x - 19) <= 1) && y >= 8 && y <= 14;
          const isBase = d <= 4.2 && y >= 13;
          setPx(tPad, x, y, hexToRgba(isBarrel ? '#FDE047' : isBase ? '#F59E0B' : '#0F172A'));
        } else {
          setPx(tPad, x, y, hexToRgba((x + y) % 2 === 0 ? '#1E293B' : '#334155'));
        }
      }
    }
  }
  pushProp(tPad);

  // 6) prop_standee_turret (30x34 core -> 32x36): 16-bit automated twin-barrel tripod mini-turret
  const stTur = createBlank('prop_standee_turret', 30, 34);
  // Tripod legs
  for (let i = 0; i <= 7; i++) {
    setPx(stTur, 8 - Math.floor(i * 0.6), 24 + i, hexToRgba('#475569'));
    setPx(stTur, 9 - Math.floor(i * 0.6), 24 + i, hexToRgba('#94A3B8'));
    setPx(stTur, 21 + Math.floor(i * 0.6), 24 + i, hexToRgba('#475569'));
    setPx(stTur, 20 + Math.floor(i * 0.6), 24 + i, hexToRgba('#94A3B8'));
  }
  // Twin vertical gun barrels (top)
  for (let y = 2; y <= 14; y++) {
    for (const bx of [10, 17]) {
      setPx(stTur, bx, y, hexToRgba(y <= 4 ? '#38BDF8' : '#E2E8F0'));
      setPx(stTur, bx + 1, y, hexToRgba(y <= 4 ? '#E0F2FE' : '#94A3B8'));
      setPx(stTur, bx + 2, y, hexToRgba('#475569'));
    }
  }
  // Armored octagonal turret body with golden frog-crest shield plate
  for (let y = 12; y <= 26; y++) {
    for (let x = 6; x <= 23; x++) {
      if ((x <= 7 || x >= 22) && (y <= 13 || y >= 25)) continue;
      const isTrim = x === 6 || x === 23 || y === 12 || y === 26;
      const isCore = x >= 11 && x <= 18 && y >= 15 && y <= 22;
      if (isTrim) {
        setPx(stTur, x, y, hexToRgba('#334155'));
      } else if (isCore) {
        const isEye = (x === 13 || x === 16) && y === 18;
        setPx(stTur, x, y, hexToRgba(isEye ? '#181425' : y <= 17 ? '#FEF08A' : '#FACC15'));
      } else {
        setPx(stTur, x, y, hexToRgba(x < 14 ? '#64748B' : '#475569'));
      }
    }
  }
  // Glowing cyan side capacitor coils
  for (let y = 15; y <= 23; y += 2) {
    setPx(stTur, 7, y, hexToRgba('#22D3EE'));
    setPx(stTur, 22, y, hexToRgba('#22D3EE'));
  }
  pushProp(stTur);

  // 7-9) Enemy Siege Bunkers (42x42 core -> 44x44): prop_tower_mg, prop_tower_flame, prop_tower_laser
  const makeSiegeTower = (name: string, kind: 'mg' | 'flame' | 'laser') => {
    const sp = createBlank(name, 42, 42);
    const cx = 20.5;
    const cy = 19.5;
    const accentHi = kind === 'laser' ? '#67E8F9' : kind === 'flame' ? '#FDBA74' : '#FCA5A5';
    const accentMid = kind === 'laser' ? '#06B6D4' : kind === 'flame' ? '#F97316' : '#EF4444';
    const accentDk = kind === 'laser' ? '#155E75' : kind === 'flame' ? '#9A3412' : '#991B1B';

    // Octagonal reinforced bunker base with sloped riveted steel armor
    for (let y = 3; y <= 35; y++) {
      for (let x = 4; x <= 37; x++) {
        const manh = Math.abs(x - cx) + Math.abs(y - cy);
        if (manh > 25.5) continue;
        const isOuterLip = manh > 22.0 || x <= 5 || x >= 36 || y <= 4 || y >= 34;
        const isInnerDeck = manh <= 16.5 && x >= 9 && x <= 32 && y >= 8 && y <= 30;
        if (isOuterLip) {
          setPx(sp, x, y, hexToRgba(y < 14 ? '#64748B' : '#334155'));
        } else if (isInnerDeck) {
          const plate = (x === 9 || x === 32 || y === 8 || y === 30) ? '#1E293B' : y < 18 ? '#475569' : '#334155';
          setPx(sp, x, y, hexToRgba(plate));
        } else {
          // Sloped armor bevel
          const bevel = y < 13 ? '#94A3B8' : x < 14 ? '#64748B' : '#475569';
          setPx(sp, x, y, hexToRgba(bevel));
        }
      }
    }
    // Corner rivets & hazard stripes on bunker shoulders
    for (const [rx, ry] of [[8, 9], [33, 9], [8, 29], [33, 29]]) {
      setPx(sp, rx, ry, hexToRgba('#E2E8F0'));
    }
    for (let x = 11; x <= 30; x++) {
      setPx(sp, x, 9, hexToRgba((x >> 1) % 2 === 0 ? accentMid : '#1E293B'));
    }

    // Side modules for Flame (pressurized orange tanks) & Laser (cyan energy pylons)
    if (kind === 'flame') {
      for (const tx of [6, 32]) {
        for (let y = 13; y <= 26; y++) {
          for (let dx = 0; dx <= 3; dx++) {
            setPx(sp, tx + dx, y, hexToRgba(dx === 0 ? '#FED7AA' : dx <= 2 ? '#EA580C' : '#9A3412'));
          }
        }
      }
    } else if (kind === 'laser') {
      for (const [px, py] of [[7, 13], [32, 13], [7, 24], [32, 24]]) {
        for (let dy = 0; dy <= 3; dy++) {
          for (let dx = 0; dx <= 2; dx++) {
            setPx(sp, px + dx, py + dy, hexToRgba(dy <= 1 ? '#ECFEFF' : '#06B6D4'));
          }
        }
      }
    }

    // Central armored turret dome
    for (let y = 11; y <= 27; y++) {
      for (let x = 12; x <= 29; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > 8.6) continue;
        if (d > 6.4) {
          setPx(sp, x, y, hexToRgba(y < cy ? '#CBD5E1' : '#334155'));
        } else if (d > 3.6) {
          setPx(sp, x, y, hexToRgba(y < cy ? accentMid : accentDk));
        } else {
          setPx(sp, x, y, hexToRgba(d <= 1.8 ? '#FFFFFF' : accentHi));
        }
      }
    }

    // Forward-facing weapon barrels pointing down toward player squad!
    if (kind === 'mg') {
      for (let y = 25; y <= 40; y++) {
        for (const bx of [15, 24]) {
          setPx(sp, bx, y, hexToRgba(y >= 38 ? '#FCA5A5' : '#CBD5E1'));
          setPx(sp, bx + 1, y, hexToRgba('#64748B'));
          setPx(sp, bx + 2, y, hexToRgba('#1E293B'));
        }
      }
    } else if (kind === 'flame') {
      for (let y = 25; y <= 39; y++) {
        for (let x = 17; x <= 24; x++) {
          const isNozzle = y >= 36;
          setPx(sp, x, y, hexToRgba(isNozzle ? (x >= 19 && x <= 22 ? '#FEF08A' : '#F97316') : x <= 19 ? '#FBBF24' : '#B45309'));
        }
      }
    } else {
      // Twin focusing prism prongs with glowing cyan laser core between them
      for (let y = 25; y <= 40; y++) {
        setPx(sp, 16, y, hexToRgba('#CBD5E1'));
        setPx(sp, 17, y, hexToRgba('#475569'));
        setPx(sp, 24, y, hexToRgba('#CBD5E1'));
        setPx(sp, 25, y, hexToRgba('#475569'));
        if (y <= 37) {
          for (let x = 18; x <= 23; x++) {
            setPx(sp, x, y, hexToRgba(x >= 20 && x <= 21 ? '#FFFFFF' : '#22D3EE'));
          }
        }
      }
    }
    pushProp(sp);
  };
  makeSiegeTower('prop_tower_mg', 'mg');
  makeSiegeTower('prop_tower_flame', 'flame');
  makeSiegeTower('prop_tower_laser', 'laser');

  // 10) vfx_laser_emitter (34x22 core -> 36x24): 16-bit orbital plasma cannon nozzle mounted at screen edge!
  const lEmit = createBlank('vfx_laser_emitter', 34, 22);
  for (let y = 1; y <= 20; y++) {
    for (let x = 2; x <= 31; x++) {
      // Tapered armored emitter housing pointing downward
      const halfW = y <= 10 ? 15 : Math.max(7, 15 - (y - 10) * 0.75);
      if (Math.abs(x - 16.5) > halfW) continue;
      if (y >= 17 && Math.abs(x - 16.5) <= 6.5) {
        // Glowing plasma firing aperture
        setPx(lEmit, x, y, hexToRgba(Math.abs(x - 16.5) <= 3.0 ? '#FFFFFF' : '#FB7185'));
      } else if (y <= 3 || Math.abs(x - 16.5) >= halfW - 2) {
        setPx(lEmit, x, y, hexToRgba(x < 16 ? '#94A3B8' : '#334155'));
      } else if (Math.abs(x - 16.5) <= 2.5 && y >= 5 && y <= 16) {
        // Glowing central energy conduit
        setPx(lEmit, x, y, hexToRgba(y % 3 === 0 ? '#FEF08A' : '#F43F5E'));
      } else {
        setPx(lEmit, x, y, hexToRgba(y % 4 === 0 ? '#1E293B' : '#475569'));
      }
    }
  }
  pushProp(lEmit);

  // 11) vfx_laser_beam (32x64 additive seamless plasma beam texture with wavy energy sheath & hot core!)
  const lBeam = createBlank('vfx_laser_beam', 32, 64);
  for (let y = 0; y < 64; y++) {
    const wave = Math.sin((y / 64) * Math.PI * 4) * 1.4;
    const ripple = Math.sin((y / 64) * Math.PI * 8 + 1.2) * 0.9;
    for (let x = 0; x < 32; x++) {
      const dist = Math.abs(x - 15.5 + wave * 0.35);
      const coreDist = Math.abs(x - 15.5 + ripple * 0.45);
      if (coreDist <= 3.2) {
        setPx(lBeam, x, y, [255, 255, 245, 255]);
      } else if (coreDist <= 5.4) {
        setPx(lBeam, x, y, [255, 210, 140, 242]);
      } else if (dist <= 9.2 + ripple * 0.7) {
        const edgeFade = Math.max(0, 1 - (dist - 5.0) / 5.2);
        const knot = Math.abs(Math.sin((y / 64) * Math.PI * 6 + x * 0.5)) > 0.72 ? 35 : 0;
        setPx(lBeam, x, y, [255, Math.min(255, 72 + knot), Math.min(255, 118 + knot), Math.round(215 * edgeFade)]);
      } else if (dist <= 14.5) {
        const outerFade = Math.max(0, 1 - (dist - 9.0) / 6.0);
        setPx(lBeam, x, y, [240, 32, 96, Math.round(110 * outerFade * outerFade)]);
      }
    }
  }
  list.push(lBeam);

  // =========================================================================
  // v6.0.0 Wave A: 9 High-Readability 16-Bit Enemy Projectiles, Props & Vignette
  // =========================================================================
  // 1) proj_enemy_homing (18x18: winged high-danger crimson-magenta dart with dark border & white core)
  const peHoming = createBlank('proj_enemy_homing', 16, 16);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const dx = Math.abs(x - 7.5);
      // Pointed nose at bottom (y=14), swept danger fins at top (y=2..6)
      const isNose = y >= 4 && y <= 14 && dx <= Math.max(0.8, (14 - y) * 0.48);
      const isFin = y >= 1 && y <= 7 && dx >= 1.5 && dx <= 7.2 && y <= 7 - (dx - 1.5) * 0.65;
      if (!isNose && !isFin) continue;
      if (dx <= 1.8 && y >= 6 && y <= 11) setPx(peHoming, x, y, hexToRgba('#FFFFFF'));
      else if (dx <= 3.2 && y >= 5 && y <= 12) setPx(peHoming, x, y, hexToRgba('#FDA4AF'));
      else if (isFin) setPx(peHoming, x, y, hexToRgba(y <= 3 ? '#F43F5E' : '#BE123C'));
      else setPx(peHoming, x, y, hexToRgba('#FF0055'));
    }
  }
  pushProp(peHoming);

  // 2) proj_enemy_spiral (16x16: 4-point rotating crimson-magenta shuriken star, zero gold!)
  const peSpiral = createBlank('proj_enemy_spiral', 14, 14);
  for (let y = 0; y < 14; y++) {
    for (let x = 0; x < 14; x++) {
      const dx = x - 6.5;
      const dy = y - 6.5;
      const adx = Math.abs(dx);
      const ady = Math.abs(dy);
      const star = (adx <= 1.9 && ady <= 6.2) || (ady <= 1.9 && adx <= 6.2) || adx + ady <= 4.6;
      if (!star) continue;
      const d = Math.hypot(dx, dy);
      if (d <= 2.2) setPx(peSpiral, x, y, hexToRgba('#FFFFFF'));
      else if (d <= 3.8) setPx(peSpiral, x, y, hexToRgba('#F9A8D4'));
      else if (d <= 5.2) setPx(peSpiral, x, y, hexToRgba('#FF0066'));
      else setPx(peSpiral, x, y, hexToRgba('#9D174D'));
    }
  }
  pushProp(peSpiral);

  // 3) proj_enemy_spore (16x16: spiky violet-magenta toxic bio-spore, zero ally green!)
  const peSpore = createBlank('proj_enemy_spore', 14, 14);
  for (let y = 0; y < 14; y++) {
    for (let x = 0; x < 14; x++) {
      const dx = x - 6.5;
      const dy = y - 6.5;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const spikeR = 4.4 + Math.max(0, Math.cos(ang * 6)) * 2.1;
      if (d > spikeR) continue;
      if (d <= 2.0) setPx(peSpore, x, y, hexToRgba('#FFFFFF'));
      else if (d <= 3.4) setPx(peSpore, x, y, hexToRgba('#F0ABFC'));
      else if (d <= 4.7) setPx(peSpore, x, y, hexToRgba('#C026D3'));
      else setPx(peSpore, x, y, hexToRgba('#FF1E6E'));
    }
  }
  pushProp(peSpore);

  // 4) proj_enemy_heavy (22x22: heavy pulsing crimson-magma dreadnought cannonball)
  const peHeavy = createBlank('proj_enemy_heavy', 20, 20);
  for (let y = 0; y < 20; y++) {
    for (let x = 0; x < 20; x++) {
      const dx = x - 9.5;
      const dy = y - 9.5;
      const d = Math.hypot(dx, dy);
      if (d > 9.3) continue;
      if (d <= 3.3) setPx(peHeavy, x, y, hexToRgba('#FFFFFF'));
      else if (d <= 5.2) setPx(peHeavy, x, y, hexToRgba('#FDA4AF'));
      else if (d <= 7.4) setPx(peHeavy, x, y, hexToRgba(dx + dy < 0 ? '#FF1E56' : '#E11D48'));
      else setPx(peHeavy, x, y, hexToRgba('#881337'));
    }
  }
  pushProp(peHeavy);

  // 5 & 6) prop_vault_chest_0 & prop_vault_chest_1 (64x56: 16-bit gilded ruby-clasp Giant Vault Chest!)
  const makeVaultChest = (name: string, cracked: boolean): RawSprite => {
    const ch = createBlank(name, 62, 54);
    for (let y = 4; y <= 51; y++) {
      for (let x = 3; x <= 58; x++) {
        // Curved dome lid top (y=4..22), heavy riveted gold-strapped chest body (y=23..51)
        const lidCut = y < 12 ? Math.max(0, 12 - y) * 1.15 : 0;
        if (x < 3 + lidCut || x > 58 - lidCut) continue;
        const isLid = y <= (cracked ? 20 : 22);
        const isGap = cracked && y >= 21 && y <= 25 && x >= 7 && x <= 54;
        if (isGap) {
          // Blazing golden treasure light spilling out from ajar lid!
          const glowCol = y === 23 ? '#FFFFFF' : x % 4 === 0 ? '#FEF08A' : '#FACC15';
          setPx(ch, x, y, hexToRgba(glowCol));
          continue;
        }
        const isGoldBand =
          x <= 8 ||
          x >= 53 ||
          (x >= 18 && x <= 22) ||
          (x >= 39 && x <= 43) ||
          y <= 7 ||
          y >= 47 ||
          (y >= 20 && y <= 24 && !cracked);
        if (isGoldBand) {
          const isRivet = (x === 6 || x === 55 || x === 20 || x === 41) && (y === 12 || y === 30 || y === 42);
          const col = isRivet
            ? '#FFFBEB'
            : y <= 14 || x <= 10
              ? '#FDE047'
              : y >= 44
                ? '#B45309'
                : '#F59E0B';
          setPx(ch, x, y, hexToRgba(col));
        } else {
          // Rich mahogany wood planks with horizontal plank seams & subtle specular
          const seam = y % 6 === 0;
          const baseWood = isLid
            ? seam ? '#5C2208' : y < 14 ? '#B45309' : '#92400E'
            : seam ? '#451A03' : '#78350F';
          setPx(ch, x, y, hexToRgba(baseWood));
        }
      }
    }
    // Ornate golden lock plate + glowing crimson ruby gem in center!
    for (let y = 18; y <= 35; y++) {
      for (let x = 25; x <= 36; x++) {
        const isEdge = x === 25 || x === 36 || y === 18 || y === 35;
        setPx(ch, x, y, hexToRgba(isEdge ? '#B45309' : y < 25 ? '#FEF08A' : '#F59E0B'));
      }
    }
    for (let y = 22; y <= 31; y++) {
      for (let x = 28; x <= 33; x++) {
        const d = Math.abs(x - 30.5) + Math.abs(y - 26.5);
        if (d <= 4.2) {
          setPx(ch, x, y, hexToRgba(d <= 1.6 ? '#FFF1F2' : d <= 2.8 ? '#FB7185' : '#BE123C'));
        }
      }
    }
    if (cracked) {
      // Diagonal glowing fracture lines & golden sparks on damaged chest
      for (let i = 0; i < 14; i++) {
        setPx(ch, 12 + i, 29 + Math.floor(i * 0.7), hexToRgba('#FEF08A'));
        setPx(ch, 48 - i, 10 + Math.floor(i * 0.6), hexToRgba('#FFFFFF'));
      }
      // Crown sparkle rays above open lid
      for (let sx = 16; sx <= 46; sx += 10) {
        setPx(ch, sx, 2, hexToRgba('#FFFBEB'));
        setPx(ch, sx, 3, hexToRgba('#FDE047'));
      }
    }
    return ch;
  };
  pushProp(makeVaultChest('prop_vault_chest_0', false));
  pushProp(makeVaultChest('prop_vault_chest_1', true));

  // 7) prop_balloon_chariot (56x48: 16-bit armored street Balloon Chariot with bumper, wheels & 3 bright balloons!)
  const chariot = createBlank('prop_balloon_chariot', 54, 46);
  // 3 bright floating balloons on back/sides (top-to-mid rear)
  const balloons: Array<[number, number, string, string]> = [
    [13, 12, '#F43F5E', '#FDA4AF'],
    [27, 9, '#FACC15', '#FEF9C3'],
    [41, 12, '#38BDF8', '#BAE6FD']
  ];
  for (const [bx, by, mainHex, hiHex] of balloons) {
    for (let y = by - 7; y <= by + 7; y++) {
      for (let x = bx - 6; x <= bx + 6; x++) {
        const d = ((x - bx) / 6.1) ** 2 + ((y - by) / 7.2) ** 2;
        if (d <= 1.0) {
          const isHi = x < bx - 1 && y < by - 1;
          setPx(chariot, x, y, hexToRgba(isHi ? hiHex : mainHex));
        }
      }
    }
    // Tethering string down to carriage
    for (let sy = by + 7; sy <= 23; sy++) {
      setPx(chariot, bx, sy, hexToRgba('#E2E8F0'));
    }
  }
  // Armored brass-wood chariot hull (y=21..39)
  for (let y = 21; y <= 39; y++) {
    for (let x = 10; x <= 43; x++) {
      const isTrim = x <= 12 || x >= 41 || y <= 23 || y >= 37;
      const col = isTrim ? (y <= 24 ? '#FDE047' : '#D97706') : y < 30 ? '#FB923C' : '#C2410C';
      setPx(chariot, x, y, hexToRgba(col));
    }
  }
  // Spiked ramming bumper at top-front (facing upward toward monsters!)
  for (let x = 12; x <= 41; x++) {
    const spike = x % 6 === 0 || x % 6 === 1 ? 3 : 0;
    for (let y = 18 - spike; y <= 21; y++) {
      if (y >= 0) setPx(chariot, x, y, hexToRgba(y < 18 ? '#FFFFFF' : '#CBD5E1'));
    }
  }
  // 4 chunky spoked wheels on left & right flanks
  for (const wy of [26, 35]) {
    for (const wx of [6, 46]) {
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const isHub = Math.abs(dx) <= 1 && Math.abs(dy) <= 1;
          setPx(chariot, wx + dx, wy + dy, hexToRgba(isHub ? '#FDE047' : '#334155'));
        }
      }
    }
  }
  pushProp(chariot);

  // 8) prop_bridge_rail (24x64: seamless vertical riveted stone-and-iron bridge parapet + abyss fade)
  const bRail = createBlank('prop_bridge_rail', 24, 64);
  for (let y = 0; y < 64; y++) {
    const isPillar = y % 16 < 5;
    const isSeam = y % 16 === 0 || y % 16 === 5;
    for (let x = 0; x < 24; x++) {
      if (x < 6) {
        // Outer abyss drop-off gradient
        const fade = Math.round((x / 6) * 215);
        setPx(bRail, x, y, [10, 12, 22, fade]);
      } else if (x < 9) {
        setPx(bRail, x, y, hexToRgba('#1E293B'));
      } else if (x < 19) {
        if (isSeam) setPx(bRail, x, y, hexToRgba('#334155'));
        else if (isPillar) setPx(bRail, x, y, hexToRgba(x < 13 ? '#94A3B8' : '#CBD5E1'));
        else setPx(bRail, x, y, hexToRgba(x === 14 ? '#F59E0B' : x < 14 ? '#475569' : '#64748B'));
      } else if (x < 22) {
        // Inner golden-hazard road curb trim
        const hazard = Math.floor(y / 8) % 2 === 0;
        setPx(bRail, x, y, hexToRgba(hazard ? '#FACC15' : '#334155'));
      } else {
        setPx(bRail, x, y, hexToRgba('#181425'));
      }
    }
  }
  list.push(bRail);

  // 9) vfx_edge_vignette (16x64: smooth alpha gradient strip for Boss edge aura, zero hard rectangles!)
  const edgeVig = createBlank('vfx_edge_vignette', 16, 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 16; x++) {
      const t = 1 - x / 15;
      const a = Math.round(255 * t * t);
      setPx(edgeVig, x, y, [255, 255, 255, a]);
    }
  }
  list.push(edgeVig);

  // =========================================================================
  // 11 BESPOKE 26x26 PIXEL ICONS (24x24 core + 1px #181425 outline)
  // Eliminating ALL duplicate icons across Armory, Legion Tech Lab & Roguelike!
  // =========================================================================
  const pushIcon26 = (core: RawSprite) => {
    const out = apply1pxOutline(core, '#181425');
    out.name = core.name;
    list.push(out);
  };

  const drawThickSeg = (
    sp: RawSprite,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    rOuter: number,
    outerHex: string,
    rInner: number,
    innerHex: string
  ) => {
    const cOut = hexToRgba(outerHex);
    const cIn = hexToRgba(innerHex);
    const vx = x1 - x0;
    const vy = y1 - y0;
    const lenSq = Math.max(0.001, vx * vx + vy * vy);
    const minX = Math.max(0, Math.floor(Math.min(x0, x1) - rOuter - 1));
    const maxX = Math.min(sp.w - 1, Math.ceil(Math.max(x0, x1) + rOuter + 1));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1) - rOuter - 1));
    const maxY = Math.min(sp.h - 1, Math.ceil(Math.max(y0, y1) + rOuter + 1));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const t = Math.max(0, Math.min(1, ((x - x0) * vx + (y - y0) * vy) / lenSq));
        const d = Math.hypot(x - (x0 + vx * t), y - (y0 + vy * t));
        if (d <= rInner) setPx(sp, x, y, cIn);
        else if (d <= rOuter) {
          if (getAlpha(sp, x, y) === 0) setPx(sp, x, y, cOut);
        }
      }
    }
  };

  // 1) tech_atk: Crimson-gold tactical power microchip with glowing white-yellow core & red circuit pins
  const techAtk = createBlank('tech_atk', 24, 24);
  for (const lane of [7, 11, 15]) {
    for (let d = 0; d <= 1; d++) {
      const p = lane + d;
      // Top, Bottom, Left, Right 3-pin bus leads (gold tips + crimson bases)
      for (let k = 1; k <= 4; k++) {
        const col = hexToRgba(k <= 2 ? '#FACC15' : '#FF4D4F');
        const colBot = hexToRgba(k >= 3 ? '#FACC15' : '#FF4D4F');
        setPx(techAtk, p, k, col);
        setPx(techAtk, p, 19 + (k - 1), colBot);
        setPx(techAtk, k, p, col);
        setPx(techAtk, 19 + (k - 1), p, colBot);
      }
    }
  }
  for (let y = 5; y <= 18; y++) {
    for (let x = 5; x <= 18; x++) {
      const isCornerCut = (x === 5 || x === 18) && (y === 5 || y === 18);
      if (isCornerCut) continue;
      const isBezel = x === 5 || x === 18 || y === 5 || y === 18;
      const isRivet = (x === 6 || x === 17) && (y === 6 || y === 17);
      const isCenterWhite = x >= 11 && x <= 12 && y >= 11 && y <= 12;
      const isCoreGold = x >= 10 && x <= 13 && y >= 10 && y <= 13;
      const isCoreRing = x >= 9 && x <= 14 && y >= 9 && y <= 14 && !( (x === 9 || x === 14) && (y === 9 || y === 14) );
      const isTrace = x === 11 || x === 12 || y === 11 || y === 12 || Math.abs(x - y) <= 0 || Math.abs(x + y - 23) <= 0;
      if (isBezel) setPx(techAtk, x, y, hexToRgba(x + y <= 23 ? '#EF4444' : '#991B1B'));
      else if (isRivet) setPx(techAtk, x, y, hexToRgba('#FACC15'));
      else if (isCenterWhite) setPx(techAtk, x, y, hexToRgba('#FFFFFF'));
      else if (isCoreGold) setPx(techAtk, x, y, hexToRgba('#FDE047'));
      else if (isCoreRing) setPx(techAtk, x, y, hexToRgba('#F97316'));
      else if (isTrace) setPx(techAtk, x, y, hexToRgba('#E11D48'));
      else setPx(techAtk, x, y, hexToRgba('#450A0A'));
    }
  }
  pushIcon26(techAtk);

  // 2) tech_squad: Royal emerald-gold rally war-banner shield emblazoned with 3 mini golden crown pips
  const techSquad = createBlank('tech_squad', 24, 24);
  // Golden banner crossbar & finials
  for (let x = 1; x <= 22; x++) {
    setPx(techSquad, x, 2, hexToRgba('#FEF08A'));
    setPx(techSquad, x, 3, hexToRgba('#CA8A04'));
  }
  for (const fx of [1, 2, 21, 22]) {
    setPx(techSquad, fx, 1, hexToRgba('#FACC15'));
    setPx(techSquad, fx, 4, hexToRgba('#FACC15'));
  }
  // Heraldic emerald shield-banner body
  for (let y = 4; y <= 22; y++) {
    const inset = y <= 14 ? 0 : Math.floor((y - 14) * 0.95);
    const xL = 4 + inset;
    const xR = 19 - inset;
    for (let x = xL; x <= xR; x++) {
      const isGoldBorder = x === xL || x === xR || y === 4 || y >= 21 || (y >= 15 && (x === xL + 1 || x === xR - 1) && y >= 19);
      if (isGoldBorder) {
        setPx(techSquad, x, y, hexToRgba(x + y < 22 ? '#FEF08A' : x < 12 ? '#FACC15' : '#CA8A04'));
      } else {
        setPx(techSquad, x, y, hexToRgba(x + y < 18 ? '#34D399' : x + y > 28 ? '#047857' : '#10B981'));
      }
    }
  }
  // Paint 3 crisp mini golden crown pips (1 top leader crown + 2 lower wing crowns)
  const paintMiniCrown = (cx0: number, cy0: number) => {
    setPx(techSquad, cx0, cy0, hexToRgba('#FFFFFF'));
    setPx(techSquad, cx0 + 2, cy0, hexToRgba('#FEF08A'));
    setPx(techSquad, cx0 + 3, cy0, hexToRgba('#FFFFFF'));
    setPx(techSquad, cx0 + 5, cy0, hexToRgba('#FEF08A'));
    for (let dx = 0; dx <= 5; dx++) {
      setPx(techSquad, cx0 + dx, cy0 + 1, hexToRgba('#FDE047'));
      setPx(techSquad, cx0 + dx, cy0 + 2, hexToRgba(dx === 2 || dx === 3 ? '#FF4D4F' : '#FACC15'));
    }
  };
  paintMiniCrown(9, 6);
  // 2 compact 4x3 squadmate crown pips below
  for (const sx of [6, 14]) {
    setPx(techSquad, sx, 12, hexToRgba('#FEF08A'));
    setPx(techSquad, sx + 1, 13, hexToRgba('#FDE047'));
    setPx(techSquad, sx + 2, 12, hexToRgba('#FFFFFF'));
    setPx(techSquad, sx + 3, 12, hexToRgba('#FEF08A'));
    for (let dx = 0; dx <= 3; dx++) {
      setPx(techSquad, sx + dx, 13, hexToRgba('#FDE047'));
      setPx(techSquad, sx + dx, 14, hexToRgba('#FACC15'));
    }
  }
  pushIcon26(techSquad);

  // 3) tech_rate: Twin interlocking neon-cyan & golden overdrive cog-lightning emblem
  const techRate = createBlank('tech_rate', 24, 24);
  const paintCog = (
    cx: number,
    cy: number,
    phase: number,
    hiHex: string,
    midHex: string,
    loHex: string
  ) => {
    for (let y = 0; y < 24; y++) {
      for (let x = 0; x < 24; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const d = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx) + phase;
        const tooth = Math.cos(ang * 6) > 0.15;
        const maxR = tooth ? 6.2 : 4.6;
        if (d >= 2.0 && d <= maxR) {
          const col = dx + dy < -1.5 ? hiHex : dx + dy > 2.0 ? loHex : midHex;
          setPx(techRate, x, y, hexToRgba(col));
        } else if (d < 2.0) {
          setPx(techRate, x, y, hexToRgba('#0F172A'));
        }
      }
    }
  };
  paintCog(8.0, 9.0, 0, '#A5F3FC', '#22D3EE', '#0284C7');
  paintCog(15.5, 15.0, 0.52, '#FEF08A', '#FACC15', '#D97706');
  // Blazing white-yellow overdrive lightning slash across the interlocking gears
  drawThickSeg(techRate, 16, 2, 10, 11, 1.5, '#FDE047', 0.75, '#FFFFFF');
  drawThickSeg(techRate, 10, 11, 14, 11, 1.4, '#FDE047', 0.75, '#FFFFFF');
  drawThickSeg(techRate, 14, 11, 8, 21, 1.5, '#FACC15', 0.75, '#FFFFFF');
  pushIcon26(techRate);

  // 4) rogue_fan: 3 diverging golden-white arrow-bolts fanning upward (\ | /)
  const rogueFan = createBlank('rogue_fan', 24, 24);
  // Left angled bolt (\)
  drawThickSeg(rogueFan, 8, 21, 2.5, 6.5, 1.35, '#F59E0B', 0.72, '#FFFFFF');
  drawThickSeg(rogueFan, 2, 5, 6.5, 6, 1.15, '#FACC15', 0.6, '#FEF08A');
  drawThickSeg(rogueFan, 2, 5, 1.5, 10, 1.15, '#FACC15', 0.6, '#FEF08A');
  // Right angled bolt (/)
  drawThickSeg(rogueFan, 15, 21, 20.5, 6.5, 1.35, '#F59E0B', 0.72, '#FFFFFF');
  drawThickSeg(rogueFan, 21, 5, 16.5, 6, 1.15, '#FACC15', 0.6, '#FEF08A');
  drawThickSeg(rogueFan, 21, 5, 21.5, 10, 1.15, '#FACC15', 0.6, '#FEF08A');
  // Center vertical lead bolt (|) with clean separated spearhead
  for (let y = 5; y <= 21; y++) {
    setPx(rogueFan, 10, y, hexToRgba('#F59E0B'));
    setPx(rogueFan, 11, y, hexToRgba('#FFFFFF'));
    setPx(rogueFan, 12, y, hexToRgba('#FFFFFF'));
    setPx(rogueFan, 13, y, hexToRgba('#FACC15'));
  }
  for (let y = 1; y <= 5; y++) {
    const hw = Math.min(3, y - 1);
    for (let x = 11 - hw; x <= 12 + hw; x++) {
      const isCore = x >= 11 && x <= 12;
      setPx(rogueFan, x, y, hexToRgba(isCore ? '#FFFFFF' : y <= 3 ? '#FEF08A' : '#FACC15'));
    }
  }
  pushIcon26(rogueFan);

  // 5) rogue_bounce: Bright cyan zig-zag ricochet laser bouncing off 2 diamond nodes
  const rogueBounce = createBlank('rogue_bounce', 24, 24);
  drawThickSeg(rogueBounce, 3, 21, 19, 15, 1.55, '#06B6D4', 0.75, '#FFFFFF');
  drawThickSeg(rogueBounce, 19, 15, 5, 9, 1.55, '#22D3EE', 0.75, '#FFFFFF');
  drawThickSeg(rogueBounce, 5, 9, 19, 3, 1.55, '#38BDF8', 0.75, '#FFFFFF');
  // Top-right laser arrowhead
  drawThickSeg(rogueBounce, 20, 2, 15, 2, 1.2, '#22D3EE', 0.65, '#FFFFFF');
  drawThickSeg(rogueBounce, 20, 2, 19, 7, 1.2, '#22D3EE', 0.65, '#FFFFFF');
  // 2 golden-white diamond ricochet nodes
  for (const [nx, ny] of [
    [19, 15],
    [5, 9]
  ]) {
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const md = Math.abs(dx) + Math.abs(dy);
        if (md <= 1) setPx(rogueBounce, nx + dx, ny + dy, hexToRgba('#FFFFFF'));
        else if (md === 2) setPx(rogueBounce, nx + dx, ny + dy, hexToRgba('#FEF08A'));
        else if (md === 3) setPx(rogueBounce, nx + dx, ny + dy, hexToRgba('#FACC15'));
      }
    }
  }
  pushIcon26(rogueBounce);

  // 6) rogue_frost: Crisp 6-spoke ice-blue & white crystalline snowflake
  const rogueFrost = createBlank('rogue_frost', 24, 24);
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI) / 3 - Math.PI / 2;
    const ux = Math.cos(ang);
    const uy = Math.sin(ang);
    const px = -uy;
    const py = ux;
    drawThickSeg(
      rogueFrost,
      11.5 - ux * 9.5,
      11.5 - uy * 9.5,
      11.5 + ux * 9.5,
      11.5 + uy * 9.5,
      1.35,
      '#38BDF8',
      0.68,
      '#FFFFFF'
    );
    // Symmetric crystal V-branches near both ends of each spoke
    for (const sgn of [-1, 1]) {
      const bx = 11.5 + ux * 5.6 * sgn;
      const by = 11.5 + uy * 5.6 * sgn;
      for (const side of [-1, 1]) {
        drawThickSeg(
          rogueFrost,
          bx,
          by,
          bx + (ux * 2.4 + px * 2.8 * side) * sgn,
          by + (uy * 2.4 + py * 2.8 * side) * sgn,
          1.05,
          '#0EA5E9',
          0.55,
          '#A5F3FC'
        );
      }
    }
  }
  for (let y = 8; y <= 15; y++) {
    for (let x = 8; x <= 15; x++) {
      const d = Math.hypot(x - 11.5, y - 11.5);
      if (d <= 1.9) setPx(rogueFrost, x, y, hexToRgba('#FFFFFF'));
      else if (d <= 3.3) setPx(rogueFrost, x, y, hexToRgba('#A5F3FC'));
    }
  }
  pushIcon26(rogueFrost);

  // 7) rogue_gatling: Golden 6-chamber rotary revolver cylinder barrel end-view
  const rogueGatling = createBlank('rogue_gatling', 24, 24);
  const chambers: [number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    chambers.push([11.5 + Math.cos(a) * 5.6, 11.5 + Math.sin(a) * 5.6]);
  }
  for (let y = 1; y < 23; y++) {
    for (let x = 1; x < 23; x++) {
      const dx = x - 11.5;
      const dy = y - 11.5;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      // 6 external revolver flute scallops between chambers
      const flute = Math.cos((ang + Math.PI / 2) * 6) * 0.45;
      if (d <= 9.6 + flute) {
        let inChamberIdx = -1;
        let chamberDist = 99;
        for (let i = 0; i < 6; i++) {
          const cd = Math.hypot(x - chambers[i][0], y - chambers[i][1]);
          if (cd <= 2.35) {
            inChamberIdx = i;
            chamberDist = cd;
            break;
          }
        }
        if (inChamberIdx >= 0) {
          if (inChamberIdx === 0 && chamberDist <= 1.2) {
            // Top firing chamber primed with hot crimson-gold round!
            setPx(rogueGatling, x, y, hexToRgba('#FF4D4F'));
          } else if (chamberDist > 1.85) {
            setPx(rogueGatling, x, y, hexToRgba('#92600A'));
          } else {
            setPx(rogueGatling, x, y, hexToRgba('#090612'));
          }
        } else if (d <= 1.7) {
          setPx(rogueGatling, x, y, hexToRgba('#FFFFFF'));
        } else if (d <= 2.7) {
          setPx(rogueGatling, x, y, hexToRgba('#64748B'));
        } else if (d >= 8.7 + flute) {
          setPx(rogueGatling, x, y, hexToRgba(dx + dy < 0 ? '#FEF08A' : '#A16207'));
        } else {
          setPx(rogueGatling, x, y, hexToRgba(dx + dy < -3 ? '#FEF08A' : dx + dy > 4 ? '#CA8A04' : '#FACC15'));
        }
      }
    }
  }
  pushIcon26(rogueGatling);

  // 8) rogue_pierce: Blazing scarlet-white spiral drill spearhead piercing an armor bar
  const roguePierce = createBlank('rogue_pierce', 24, 24);
  // Shattered horizontal steel armor bar (split left & right by the drill spear!)
  for (let y = 13; y <= 16; y++) {
    for (let x = 1; x <= 7; x++) {
      if (x === 7 && (y === 13 || y === 16)) continue;
      setPx(roguePierce, x, y, hexToRgba(y === 13 ? '#CBD5E1' : y === 16 ? '#334155' : '#64748B'));
    }
    for (let x = 16; x <= 22; x++) {
      if (x === 16 && (y === 13 || y === 16)) continue;
      setPx(roguePierce, x, y, hexToRgba(y === 13 ? '#CBD5E1' : y === 16 ? '#334155' : '#64748B'));
    }
  }
  // Conical spiral drill spearhead thrusting upward
  for (let y = 1; y <= 14; y++) {
    const hw = Math.min(5.5, 0.45 + (y - 1) * 0.42);
    for (let x = Math.ceil(11.5 - hw); x <= Math.floor(11.5 + hw); x++) {
      const band = (x + y) % 5;
      const isCenterTip = y <= 4 && x >= 11 && x <= 12;
      const col =
        isCenterTip || band === 0
          ? '#FFFFFF'
          : band === 1
            ? '#FDE047'
            : band <= 3
              ? '#FF4D4F'
              : '#BE123C';
      setPx(roguePierce, x, y, hexToRgba(col));
    }
  }
  // Blazing thrust shaft below pierced bar + flying armor breach sparks
  for (let y = 15; y <= 22; y++) {
    for (let x = 9; x <= 14; x++) {
      const col = x >= 11 && x <= 12 ? '#FFFFFF' : x === 10 || x === 13 ? '#FDE047' : '#FF4D4F';
      setPx(roguePierce, x, y, hexToRgba(col));
    }
  }
  for (const [sx, sy] of [
    [5, 10],
    [4, 11],
    [18, 10],
    [19, 11]
  ]) {
    setPx(roguePierce, sx, sy, hexToRgba('#FDE047'));
  }
  pushIcon26(roguePierce);

  // 9) rogue_thunder: Twin jagged purple-gold lightning bolts crossing
  const rogueThunder = createBlank('rogue_thunder', 24, 24);
  // Bolt 2: Top-Right to Bottom-Left (Electric Violet-Purple)
  drawThickSeg(rogueThunder, 21, 2, 12, 10, 1.65, '#9333EA', 0.85, '#F5D0FE');
  drawThickSeg(rogueThunder, 12, 10, 16, 11, 1.55, '#A855F7', 0.8, '#F5D0FE');
  drawThickSeg(rogueThunder, 16, 11, 7, 17, 1.65, '#D946EF', 0.85, '#FFFFFF');
  drawThickSeg(rogueThunder, 7, 17, 10, 18, 1.45, '#A855F7', 0.75, '#F5D0FE');
  drawThickSeg(rogueThunder, 10, 18, 3, 22, 1.45, '#9333EA', 0.75, '#E879F9');
  // Bolt 1: Top-Left to Bottom-Right (Blazing Solar Gold)
  drawThickSeg(rogueThunder, 3, 2, 12, 10, 1.65, '#F59E0B', 0.85, '#FFFFFF');
  drawThickSeg(rogueThunder, 12, 10, 8, 11, 1.55, '#FACC15', 0.8, '#FEF08A');
  drawThickSeg(rogueThunder, 8, 11, 17, 17, 1.65, '#FACC15', 0.85, '#FFFFFF');
  drawThickSeg(rogueThunder, 17, 17, 14, 18, 1.45, '#EAB308', 0.75, '#FEF08A');
  drawThickSeg(rogueThunder, 14, 18, 21, 22, 1.45, '#F59E0B', 0.75, '#FDE047');
  // White-hot crossover clash spark
  for (let y = 9; y <= 12; y++) {
    for (let x = 11; x <= 12; x++) setPx(rogueThunder, x, y, hexToRgba('#FFFFFF'));
  }
  pushIcon26(rogueThunder);

  // 10) rogue_squad: Glowing emerald cross-heart crest with golden wings
  const rogueSquad = createBlank('rogue_squad', 24, 24);
  // Twin sweeping golden wings (left x=1..6, right x=17..22)
  const wingRows: [number, number, number][] = [
    [5, 1, 4],
    [6, 1, 5],
    [7, 2, 6],
    [8, 2, 6],
    [9, 1, 6],
    [10, 2, 6],
    [11, 3, 6],
    [12, 2, 6],
    [13, 3, 6],
    [14, 4, 6],
    [15, 5, 6]
  ];
  for (const [wy, wx0, wx1] of wingRows) {
    for (let x = wx0; x <= wx1; x++) {
      const col = wy <= 7 || x === wx0 ? '#FEF08A' : wy >= 13 ? '#CA8A04' : '#FACC15';
      setPx(rogueSquad, x, wy, hexToRgba(col));
      setPx(rogueSquad, 23 - x, wy, hexToRgba(col));
    }
  }
  // Glowing emerald heart crest in center (x=6..17, y=6..19)
  for (let y = 6; y <= 19; y++) {
    for (let x = 6; x <= 17; x++) {
      const inLobeL = Math.hypot(x - 9.0, y - 9.2) <= 3.3;
      const inLobeR = Math.hypot(x - 14.0, y - 9.2) <= 3.3;
      const inCone = y >= 10 && Math.abs(x - 11.5) <= (19.6 - y) * 0.62;
      if (inLobeL || inLobeR || inCone) {
        const isWhiteCross =
          ((x === 11 || x === 12) && y >= 9 && y <= 14) ||
          ((y === 11 || y === 12) && x >= 9 && x <= 14);
        if (isWhiteCross) setPx(rogueSquad, x, y, hexToRgba('#FFFFFF'));
        else if (x + y <= 18) setPx(rogueSquad, x, y, hexToRgba('#4ADE80'));
        else if (x + y >= 27) setPx(rogueSquad, x, y, hexToRgba('#047857'));
        else setPx(rogueSquad, x, y, hexToRgba('#10B981'));
      }
    }
  }
  pushIcon26(rogueSquad);

  // 11) rogue_ult: Radiant magenta-gold supernova star core
  const rogueUlt = createBlank('rogue_ult', 24, 24);
  // 4 diagonal neon-magenta star rays
  drawThickSeg(rogueUlt, 3, 3, 20, 20, 1.5, '#FF0055', 0.75, '#F5D0FE');
  drawThickSeg(rogueUlt, 20, 3, 3, 20, 1.5, '#D946EF', 0.75, '#F5D0FE');
  // 4 cardinal blazing golden supernova spikes
  drawThickSeg(rogueUlt, 11.5, 1, 11.5, 22, 1.6, '#FACC15', 0.8, '#FFFFFF');
  drawThickSeg(rogueUlt, 1, 11.5, 22, 11.5, 1.6, '#FACC15', 0.8, '#FFFFFF');
  // Concentric magenta-gold supernova corona & white-hot core
  for (let y = 4; y <= 19; y++) {
    for (let x = 4; x <= 19; x++) {
      const d = Math.hypot(x - 11.5, y - 11.5);
      if (d <= 2.4) setPx(rogueUlt, x, y, hexToRgba('#FFFFFF'));
      else if (d <= 4.1) setPx(rogueUlt, x, y, hexToRgba((x + y) % 2 === 0 ? '#FEF08A' : '#FACC15'));
      else if (d <= 5.9) setPx(rogueUlt, x, y, hexToRgba((x + y) % 2 === 0 ? '#D946EF' : '#FF0055'));
    }
  }
  for (const [sx, sy] of [
    [5, 2],
    [18, 2],
    [2, 18],
    [21, 18]
  ]) {
    setPx(rogueUlt, sx, sy, hexToRgba('#FDE047'));
  }
  pushIcon26(rogueUlt);

  const hand = createBlank('ui_hand', 20, 22);
  for (let y = 2; y <= 11; y++) {
    setPx(hand, 8, y, hexToRgba('#FFFFFF'));
    setPx(hand, 9, y, hexToRgba('#FFFFFF'));
  }
  for (let y = 9; y <= 17; y++) {
    for (let x = 6; x <= 14; x++) {
      setPx(hand, x, y, hexToRgba(y >= 16 ? '#FACC15' : '#FFF9DB'));
    }
  }
  setPx(hand, 5, 11, hexToRgba('#FFFFFF'));
  setPx(hand, 5, 12, hexToRgba('#FFFFFF'));
  const handOut = apply1pxOutline(hand);
  handOut.name = 'ui_hand';
  list.push(handOut);

  // Muzzle flash star (16x16)
  const muz = createBlank('vfx_muzzle', 16, 16);
  for (let i = 2; i < 14; i++) {
    setPx(muz, 8, i, hexToRgba('#FFFFFF'));
    setPx(muz, i, 8, hexToRgba('#FFFFFF'));
    if (i >= 4 && i <= 11) {
      setPx(muz, i, i, hexToRgba('#FDE047'));
      setPx(muz, i, 15 - i, hexToRgba('#FDE047'));
    }
  }
  list.push(muz);

  // 3-frame pixel smoke puff (20x20)
  for (let f = 0; f < 3; f++) {
    const pf = createBlank(`vfx_puff_${f}`, 20, 20);
    const rad = 5 + f * 2.2;
    for (let y = 0; y < 20; y++) {
      for (let x = 0; x < 20; x++) {
        const d = Math.hypot(x - 9.5, y - 9.5);
        if (f < 2 && d <= rad) setPx(pf, x, y, [255, 249, 219, 230 - f * 60]);
        else if (f === 2 && Math.abs(d - rad) <= 2.2) setPx(pf, x, y, [255, 255, 255, 140]);
      }
    }
    list.push(pf);
  }

  return list;
}

function paintPixelGrid(
  name: string,
  rows: string[],
  palette: Record<string, string>,
  outlineHex = '#181425'
): RawSprite {
  const h = rows.length;
  const w = rows[0].length;
  const core = createBlank(name, w, h);
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    if (row.length !== w) {
      throw new Error(`Pixel grid "${name}" row ${y} length ${row.length} !== expected ${w}`);
    }
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const hex = palette[ch];
      if (!hex) {
        throw new Error(`Pixel grid "${name}" unknown color char "${ch}" at (${x},${y})`);
      }
      setPx(core, x, y, hexToRgba(hex));
    }
  }
  const out = apply1pxOutline(core, outlineHex);
  out.name = name;
  return out;
}

// =========================================================================
// v4.4 PART 1: 21 EVOLVING 4-TIER ARMORY & TECH LAB SILHOUETTES
// (24x24 core + 1px #181425 outline = 26x26 each, distinct silhouettes!)
// =========================================================================
function buildEvolvingTierIcons(): RawSprite[] {
  const list: RawSprite[] = [];
  const push26 = (core: RawSprite) => {
    const out = apply1pxOutline(core, '#181425');
    out.name = core.name;
    list.push(out);
  };

  const drawSeg = (
    sp: RawSprite,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    rOut: number,
    outHex: string,
    rIn: number,
    inHex: string
  ) => {
    const cOut = hexToRgba(outHex);
    const cIn = hexToRgba(inHex);
    const vx = x1 - x0;
    const vy = y1 - y0;
    const lenSq = Math.max(0.001, vx * vx + vy * vy);
    const minX = Math.max(0, Math.floor(Math.min(x0, x1) - rOut - 1));
    const maxX = Math.min(sp.w - 1, Math.ceil(Math.max(x0, x1) + rOut + 1));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1) - rOut - 1));
    const maxY = Math.min(sp.h - 1, Math.ceil(Math.max(y0, y1) + rOut + 1));
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const t = Math.max(0, Math.min(1, ((x - x0) * vx + (y - y0) * vy) / lenSq));
        const d = Math.hypot(x - (x0 + vx * t), y - (y0 + vy * t));
        if (d <= rIn) setPx(sp, x, y, cIn);
        else if (d <= rOut && getAlpha(sp, x, y) === 0) setPx(sp, x, y, cOut);
      }
    }
  };

  // 1) eq_blaster_t2 (突击蛙步枪): Long sleek green-slate tactical assault rifle w/ scope, mag & bright muzzle
  list.push(
    paintPixelGrid(
      'eq_blaster_t2',
      [
        '........................',
        '........................',
        '........................',
        '.......sSSSSSSs.........',
        '......CSWWWWWWSC........',
        '......CSggggggSC........',
        '........SS..SS..........',
        '....GGGGGGGGGGGGSSSS....',
        '.ssGLLLLLLLLLLLLSSSSSYYW',
        '.SSGggggggggggggSSSSSYWW',
        '.SSGggggGGGGggggDDDDSYYW',
        '.SSDDDDDGGGGDDDDDDDD....',
        '.SS...DDGGGGD.ssSS......',
        '.ss...DDG..DD..sSS......',
        '......DD...DD..sSSs.....',
        '.....DD....DD...SSs.....',
        '.....DD..........SS.....',
        '....DDD..........sS.....',
        '....DD..................',
        '........................',
        '........................',
        '........................',
        '........................',
        '........................'
      ],
      {
        W: '#FFFFFF',
        C: '#22D3EE',
        S: '#94A3B8',
        s: '#475569',
        D: '#334155',
        L: '#86EFAC',
        G: '#4ADE80',
        g: '#15803D',
        Y: '#FACC15'
      }
    )
  );

  // 2) eq_blaster_t3 (双管加特林): Heavy wide twin-barrel rotary gatling cannon w/ brass ammo belt & molten muzzle
  list.push(
    paintPixelGrid(
      'eq_blaster_t3',
      [
        '........................',
        '........................',
        '........................',
        '...sSSSSSSs.............',
        '..sS......Ss............',
        '..sSDDDDDDSs..S...S.....',
        '.sSSLLLLLLSSsSSSWWSSWWO.',
        '.sSSRRRRRRSSsDDDYYDDYOO.',
        '.sSSDDDDDDSSsSSSWWSSWWO.',
        '.sSSLLLLLLSSsDDDGGDDYOO.',
        '.sSSRRRRRRSSsSSSWWSSWWO.',
        '.sSSDDDDDDSSsDDDYYDDYOO.',
        '.sSSLLLLLLSSsSSSWWSSWWO.',
        '..sSDDDDDDSs..S...S.....',
        '...sSSDDSSs.............',
        '...sDDYGDDs.............',
        '....DYYGYD..............',
        '.....DYYGYD.............',
        '......DYYGYD............',
        '.......DYYGYG...........',
        '........DYYGY...........',
        '.........DDD............',
        '........................',
        '........................'
      ],
      {
        W: '#FFFFFF',
        L: '#E2E8F0',
        S: '#94A3B8',
        s: '#475569',
        D: '#1E293B',
        R: '#EF4444',
        Y: '#FEF08A',
        G: '#FACC15',
        O: '#F97316'
      }
    )
  );

  // 3) eq_blaster_t4 (星际离子巨炮): Massive white-cyan-gold plasma railcannon w/ forked prongs, plasma core & crimson fins
  list.push(
    paintPixelGrid(
      'eq_blaster_t4',
      [
        '........................',
        '....RRR.................',
        '...RRRRR................',
        '..RRrrrRR..GGGGGG.......',
        '..RRrrrRWWWWWWGGGGWWWWW.',
        '.ssWWWWWWWWWWWWWWWGWWCC.',
        '.ssWLLLLLLLLLLWWWWWWWW..',
        '.SSWLGGCCCCCGGLWWW......',
        '.SSWLCWWWWWWCCLCWWCC....',
        '.SSWLCWWWWWCCCLCWCCCWC..',
        '.SSWLCWWWWWWCCLCWCCCWWC.',
        '.SSWLCWWWWWCCCLCWCCCWC..',
        '.SSWLGGCCCCCGGLCWWCC....',
        '.ssWLLLLLLLLLLWWWW......',
        '.ssWWWWWWWWWWWWWWGWWWW..',
        '..RRrrrRWWWWWWGGGGWWCC..',
        '..RRrrrRR..GGGGGGWWWWW..',
        '...RRRRR................',
        '....RRR.................',
        '.....DDGG...............',
        '.....DDGG...............',
        '......DD................',
        '........................',
        '........................'
      ],
      {
        W: '#FFFFFF',
        L: '#E2E8F0',
        S: '#94A3B8',
        s: '#475569',
        D: '#334155',
        G: '#FACC15',
        C: '#22D3EE',
        R: '#FF4D4F',
        r: '#991B1B'
      }
    )
  );

  // 4) eq_ammo_t2 (双联极寒弹): Twin side-by-side ice-cyan AP shells strapped w/ silver clip
  list.push(
    paintPixelGrid(
      'eq_ammo_t2',
      [
        '........................',
        '......WW........WW......',
        '.....WWCC......WWCC.....',
        '.....WWCC......WWCC.....',
        '....WWCCCC....WWCCCC....',
        '....WWCCBB....WWCCBB....',
        '....WWCCBB....WWCCBB....',
        '....WWCCBB....WWCCBB....',
        '....WWCCBB....WWCCBB....',
        '....WWCCBB....WWCCBB....',
        '..SSLLLLLLLLLLLLLLLLSS..',
        '..SGSSSSSSSSSSSSSSSSGS..',
        '..SDDDDDDDDDDDDDDDDDDS..',
        '....WWCCBB....WWCCBB....',
        '....WWCCBB....WWCCBB....',
        '....WWCCBB....WWCCBB....',
        '....WWCCBB....WWCCBB....',
        '....BBCCBB....BBCCBB....',
        '...GGGGGGGG..GGGGGGGG...',
        '...GYYYYYYG..GYYYYYYG...',
        '...GGGGGGGG..GGGGGGGG...',
        '....DDDDDD....DDDDDD....',
        '........................',
        '........................'
      ],
      {
        W: '#FFFFFF',
        C: '#22D3EE',
        B: '#0284C7',
        L: '#E2E8F0',
        S: '#94A3B8',
        D: '#334155',
        Y: '#FEF08A',
        G: '#FACC15'
      }
    )
  );

  // 5) eq_ammo_t3 (霜火榴弹匣): Heavy circular drum magazine bursting w/ alternating ice-cyan & molten-orange warheads
  const ammoT3 = createBlank('eq_ammo_t3', 24, 24);
  const drumChambers: [number, number, boolean][] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 2;
    drumChambers.push([11.5 + Math.cos(a) * 5.8, 11.5 + Math.sin(a) * 5.8, i % 2 === 0]);
  }
  for (let y = 1; y <= 22; y++) {
    for (let x = 1; x <= 22; x++) {
      const dx = x - 11.5;
      const dy = y - 11.5;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const notch = Math.cos((ang + Math.PI / 2) * 6) * 0.55;
      if (d <= 10.2 + notch) {
        let hitIdx = -1;
        let hitDist = 99;
        let isFrost = false;
        for (let i = 0; i < 6; i++) {
          const cd = Math.hypot(x - drumChambers[i][0], y - drumChambers[i][1]);
          if (cd <= 2.65) {
            hitIdx = i;
            hitDist = cd;
            isFrost = drumChambers[i][2];
            break;
          }
        }
        if (hitIdx >= 0) {
          if (hitDist <= 0.95) {
            setPx(ammoT3, x, y, hexToRgba('#FFFFFF'));
          } else if (hitDist <= 1.85) {
            setPx(ammoT3, x, y, hexToRgba(isFrost ? '#67E8F9' : '#FDE047'));
          } else {
            setPx(ammoT3, x, y, hexToRgba(isFrost ? '#0284C7' : '#EF4444'));
          }
        } else if (d <= 2.1) {
          setPx(ammoT3, x, y, hexToRgba(dx + dy < 0 ? '#FEF08A' : '#FACC15'));
        } else if (d <= 3.1) {
          setPx(ammoT3, x, y, hexToRgba('#CA8A04'));
        } else if (d >= 9.0 + notch) {
          setPx(ammoT3, x, y, hexToRgba(dx + dy < -2 ? '#CBD5E1' : '#334155'));
        } else {
          setPx(ammoT3, x, y, hexToRgba(dx + dy < -3 ? '#64748B' : dx + dy > 4 ? '#1E293B' : '#475569'));
        }
      }
    }
  }
  push26(ammoT3);

  // 6) eq_ammo_t4 (量子聚变弹仓): Hexagonal cryo-plasma canister w/ white-cyan lightning arcs & gold caps
  list.push(
    paintPixelGrid(
      'eq_ammo_t4',
      [
        '........................',
        '.......YYYYYYYYYY.......',
        '......YGGGGGGGGGGY......',
        '.....GDDDDDDDDDDDDG.....',
        '....GSCBBBBBBBBBBCSG....',
        '...GSCBBCCCCCCCCBBCSG...',
        '..GSCBCWWCCCCCCWWCBCSG..',
        '.WCBCBCWWCWWWWCWCCBCBCW.',
        'WWCBCBCCWCWCCWCWWCCBCBCW',
        '.WCBCBCCWWCCCCWWCCBCBCW.',
        '..GSBCBCWWCCCCWWCBCBSG..',
        '..GSBCBCCWWCCWWCCBCBSG..',
        '..GSBCBCCWWWWWWCCBCBSG..',
        '..GSBCBCCWWCCWWCCBCBSG..',
        '.WCBCBCWWCCWWCCWWCBCBCW.',
        'WWCBCBCWCCWWWWCCWCCBCBCW',
        '.WCBCBCWWCCCCCCWWCBCBCW.',
        '..GSCBCBBBBBBBBBBCBCSG..',
        '...GSCBBBBBBBBBBBBCSG...',
        '....GDDDDDDDDDDDDDDG....',
        '.....YGGGGGGGGGGGGY.....',
        '......GGGGGGGGGGGG......',
        '.......YYYYYYYYYY.......',
        '........................'
      ],
      {
        W: '#FFFFFF',
        C: '#22D3EE',
        B: '#0284C7',
        Y: '#FEF08A',
        G: '#FACC15',
        S: '#94A3B8',
        D: '#334155'
      }
    )
  );

  // 7) eq_charm_t2 (翡翠圣蛙符): Carved jade-emerald octagonal pendant on a golden loop w/ bright mint gem center
  list.push(
    paintPixelGrid(
      'eq_charm_t2',
      [
        '........................',
        '.........YYYYYY.........',
        '........YGG..GGY........',
        '........YG....GY........',
        '........YGG..GGY........',
        '.........YYYYYY.........',
        '.......GYYYYYYYYG.......',
        '......GLLLLLLLLLLG......',
        '.....GLGGGGGGGGGGdG.....',
        '....GLGggEEEEEggGddG....',
        '....GLggEEMWMMEggddG....',
        '....GLggEMWWWMEggddG....',
        '....GLggEMWWWMEggddG....',
        '....GLggEEMWMMEggddG....',
        '....GLGggEEEEEggGddG....',
        '....GLGgggggggggGddG....',
        '.....GLGgggggggGddG.....',
        '......GGddddddddGG......',
        '.......GYYYYYYYYG.......',
        '........GGGGGGGG........',
        '..........YYYY..........',
        '...........GG...........',
        '........................',
        '........................'
      ],
      {
        W: '#FFFFFF',
        M: '#DCFCE7',
        L: '#86EFAC',
        E: '#34D399',
        g: '#10B981',
        d: '#047857',
        Y: '#FEF08A',
        G: '#FACC15'
      }
    )
  );

  // 8) eq_charm_t3 (黄金星月徽): Ornate golden crescent moon cradling a blazing 4-point cyan star emblem
  const charmT3 = createBlank('eq_charm_t3', 24, 24);
  for (let y = 1; y <= 22; y++) {
    for (let x = 1; x <= 22; x++) {
      const dOuter = Math.hypot(x - 10.6, y - 12.0);
      const dInner = Math.hypot(x - 14.5, y - 9.4);
      if (dOuter <= 9.6 && dInner >= 6.8) {
        const isEdge = dOuter >= 8.4 || dInner <= 7.6;
        const isHi = x + y < 18;
        const isLo = x + y > 28;
        let col = '#FACC15';
        if (isEdge) col = isHi ? '#FFF9DB' : '#CA8A04';
        else if (isHi) col = '#FEF08A';
        else if (isLo) col = '#D97706';
        setPx(charmT3, x, y, hexToRgba(col));
      }
    }
  }
  // Blazing 4-point cyan-white star nestled in upper-right hollow at (15, 8)
  const scx = 15;
  const scy = 8;
  for (let dy = -6; dy <= 6; dy++) {
    for (let dx = -6; dx <= 6; dx++) {
      const ax = Math.abs(dx);
      const ay = Math.abs(dy);
      const man = ax + ay;
      if (man <= 1) {
        setPx(charmT3, scx + dx, scy + dy, hexToRgba('#FFFFFF'));
      } else if ((ax === 0 && ay <= 6) || (ay === 0 && ax <= 6)) {
        setPx(charmT3, scx + dx, scy + dy, hexToRgba(Math.max(ax, ay) <= 3 ? '#FFFFFF' : '#67E8F9'));
      } else if ((ax <= 1 && ay <= 3) || (ay <= 1 && ax <= 3)) {
        setPx(charmT3, scx + dx, scy + dy, hexToRgba('#22D3EE'));
      } else if (ax === 2 && ay === 2) {
        setPx(charmT3, scx + dx, scy + dy, hexToRgba('#0EA5E9'));
      }
    }
  }
  // Tiny companion gold sparkles
  setPx(charmT3, 20, 4, hexToRgba('#FEF08A'));
  setPx(charmT3, 19, 14, hexToRgba('#A5F3FC'));
  push26(charmT3);

  // 9) eq_charm_t4 (宇宙王冠圣符): Radiant winged golden crown talisman studded w/ ruby, sapphire & cyan cosmic jewels
  list.push(
    paintPixelGrid(
      'eq_charm_t4',
      [
        '........................',
        '...........WW...........',
        '..........WCCW..........',
        '...........WW...........',
        '...........YY...........',
        'WW......Y..YY..Y......WW',
        'WWL....YY.YYYY.YY....LWW',
        'WWLL...YG.YGGY.GY...LLWW',
        '.WWLL..YGGYGGYGGY..LLWW.',
        '.WWYLL.YGGYRRGGGY.LLYWW.',
        '..WWYLLGGGGGGGGGGLLYWW..',
        '..WWYYLGGGRRRRGGGLYYWW..',
        '...WWYYGGGRWRRGGGYYWW...',
        '....WYYGGGRRRRGGGYYW....',
        '.....YYGGGGGGGGGGYY.....',
        '......GGBBGYGGBBGG......',
        '......GGGGCCCCGGGG......',
        '......GGGGCCCCGGGG......',
        '.......GGYYYYYYGG.......',
        '........GGAAAAAGG.......',
        '.........GGGGGG.........',
        '...........YY...........',
        '........................',
        '........................'
      ],
      {
        W: '#FFFFFF',
        L: '#E2E8F0',
        Y: '#FEF08A',
        G: '#FACC15',
        A: '#CA8A04',
        R: '#FF0055',
        B: '#3B82F6',
        C: '#22D3EE'
      }
    )
  );

  // 10) eq_ult_t2 (棱镜大招核): Sharp diamond-faceted violet-cyan prism crystal floating inside gold corner brackets
  list.push(
    paintPixelGrid(
      'eq_ult_t2',
      [
        '........................',
        '.YYYYY............YYYYY.',
        '.YGGGG.....WW.....GGGGY.',
        '.YG.......WCCW.......GY.',
        '.YG......WWCCPP......GY.',
        '.YG.....WWCCPPPP.....GY.',
        '.......WWCCCPPPPP.......',
        '......WWCCCPPPPPVV......',
        '.....WWCCCPPPPPVVVV.....',
        '....WWCCWWPPPPVVVVVV....',
        '....WCCWWWPPPVVVVVVV....',
        '...WCCCWWWWPPVVVVVVVV...',
        '...WCCCWWWWPPVVVVVVVV...',
        '....WCCWWWPPPVVVVVVV....',
        '....WWCCWWPPPPVVVVVV....',
        '.....WWCCCPPPPPVVVV.....',
        '......WWCCCPPPPPVV......',
        '.......WWCCCPPPPP.......',
        '.YG.....WWCCPPPP.....GY.',
        '.YG......WWCCPP......GY.',
        '.YG.......WCCW.......GY.',
        '.YGGGG.....PP.....GGGGY.',
        '.YYYYY............YYYYY.',
        '........................'
      ],
      {
        W: '#FFFFFF',
        C: '#22D3EE',
        P: '#C084FC',
        V: '#7E22CE',
        Y: '#FEF08A',
        G: '#FACC15'
      }
    )
  );

  // 11) eq_ult_t3 (烈焰星轮核): 8-spiked blazing gold-and-crimson sun-wheel reactor w/ white-hot core
  const ultT3 = createBlank('eq_ult_t3', 24, 24);
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 24; x++) {
      const dx = x - 11.5;
      const dy = y - 11.5;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      // 8 dramatic spikes (cardinal spikes longer & golden, diagonal spikes crimson-orange)
      const spike8 = Math.pow(Math.abs(Math.cos(ang * 4)), 2.2);
      const isCardinal = Math.abs(Math.cos(ang * 2)) > 0.72;
      const maxR = 6.2 + spike8 * (isCardinal ? 5.4 : 4.6);
      if (d <= maxR) {
        if (d <= 2.4) {
          setPx(ultT3, x, y, hexToRgba('#FFFFFF'));
        } else if (d <= 4.1) {
          setPx(ultT3, x, y, hexToRgba('#FEF08A'));
        } else if (d <= 5.6) {
          setPx(ultT3, x, y, hexToRgba((x + y) % 2 === 0 ? '#FACC15' : '#F97316'));
        } else if (d <= 6.8) {
          setPx(ultT3, x, y, hexToRgba('#991B1B'));
        } else {
          const tipCol = isCardinal
            ? d > 9.6
              ? '#FFFFFF'
              : '#FACC15'
            : d > 9.0
              ? '#F97316'
              : '#E11D48';
          setPx(ultT3, x, y, hexToRgba(tipCol));
        }
      }
    }
  }
  push26(ultT3);

  // 12) eq_ult_t4 (虹光超新星核): Radiant cosmic rainbow-ringed supernova star core
  const ultT4 = createBlank('eq_ult_t4', 24, 24);
  const rainbowCols = ['#FF0055', '#FACC15', '#4ADE80', '#22D3EE', '#C084FC'];
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 24; x++) {
      const dx = x - 11.5;
      const dy = y - 11.5;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      // Tilted rainbow orbital halo rings
      const rx1 = dx * 0.85 - dy * 0.52;
      const ry1 = dx * 0.52 + dy * 0.85;
      const ell1 = Math.hypot(rx1 / 10.6, ry1 / 4.2);
      const rx2 = dx * 0.85 + dy * 0.52;
      const ry2 = -dx * 0.52 + dy * 0.85;
      const ell2 = Math.hypot(rx2 / 10.6, ry2 / 4.2);
      const onOrbit1 = Math.abs(ell1 - 0.92) <= 0.19;
      const onOrbit2 = Math.abs(ell2 - 0.92) <= 0.19;
      const onOuterRing = d >= 8.3 && d <= 10.3;

      // 8-point supernova star burst
      const ax = Math.abs(dx);
      const ay = Math.abs(dy);
      const cardinalRay = (ax <= 1.2 && ay <= 11.2) || (ay <= 1.2 && ax <= 11.2);
      const diagRay = Math.abs(ax - ay) <= 1.2 && d <= 8.6;

      if (d <= 2.7) {
        setPx(ultT4, x, y, hexToRgba('#FFFFFF'));
      } else if (d <= 4.3) {
        setPx(ultT4, x, y, hexToRgba('#FEF08A'));
      } else if (cardinalRay) {
        setPx(ultT4, x, y, hexToRgba(d <= 7.2 ? '#FFFFFF' : '#FACC15'));
      } else if (diagRay) {
        setPx(ultT4, x, y, hexToRgba(d <= 5.8 ? '#A5F3FC' : '#22D3EE'));
      } else if (onOrbit1 || onOrbit2 || onOuterRing) {
        const seg = Math.floor((((ang + Math.PI) / (Math.PI * 2)) * 5 + (onOrbit2 ? 2 : 0)) % 5);
        setPx(ultT4, x, y, hexToRgba(rainbowCols[seg]));
      } else if (d <= 6.2) {
        setPx(ultT4, x, y, hexToRgba((x + y) % 2 === 0 ? '#C084FC' : '#22D3EE'));
      }
    }
  }
  push26(ultT4);

  // 13) tech_atk_t2 (穿甲双联弹): Twin sleek crimson-gold piercing rockets aimed diagonally up-right
  list.push(
    paintPixelGrid(
      'tech_atk_t2',
      [
        '........................',
        '.............WW.........',
        '............WYY.........',
        '...........WWYR.........',
        '..........WYYRR.........',
        '.........SYRRRd.........',
        '........SSRRRdd....WW...',
        '.......SSRRRdd....WYY...',
        '....SS.SSRRdd....WWYR...',
        '....SSSSRRdd....WYYRR...',
        '.....SSDRdd....SYRRRd...',
        '....YYSDdd....SSRRRdd...',
        '...OYY.DSSS..SSRRRdd....',
        '..OOY...SS.SSSSRRdd.....',
        '..OY........SSDRdd......',
        '...........YYSDdd.......',
        '..........OYY.DSSS......',
        '.........OOY...SS.......',
        '........OOY.............',
        '........OY..............',
        '........................',
        '........................',
        '........................',
        '........................'
      ],
      {
        W: '#FFFFFF',
        Y: '#FACC15',
        O: '#F97316',
        R: '#FF4D4F',
        d: '#991B1B',
        S: '#CBD5E1',
        D: '#475569'
      }
    )
  );

  // 14) tech_atk_t3 (重型烈焰导弹): Thick fat heavy warhead missile w/ sweeping red tail fins & roaring thruster plume
  list.push(
    paintPixelGrid(
      'tech_atk_t3',
      [
        '........................',
        '...................WWW..',
        '..................WWYYW.',
        '.................WWYYYY.',
        '................WWYYYYR.',
        '...............SSYYRRRR.',
        '..............SSLLRRRRd.',
        '.............SSLLRRRRdd.',
        '.....RRRR...SSLLRRRRdd..',
        '....RRRRRR.SSLLRRRRdd...',
        '.....RRRRRSSLLRRRRdd....',
        '......RRRRRLLRRRRdd.....',
        '......DDDDRRRRRRdd......',
        '.....DDDDRRRRRRdd.......',
        '....YWWDDDRRRRddRRR.....',
        '...YYWWDDDRRRddRRRRR....',
        '..OYYWWDDDRRddRRRRRR....',
        '.OOYYWWD..ddd.RRRRR.....',
        '.OOYYW.........RRR......',
        '.OOYY................... ',
        '..OO....................',
        '........................',
        '........................',
        '........................'
      ].map((r) => r.slice(0, 24)),
      {
        W: '#FFFFFF',
        L: '#E2E8F0',
        S: '#94A3B8',
        D: '#334155',
        Y: '#FDE047',
        O: '#F97316',
        R: '#EF4444',
        d: '#991B1B'
      }
    )
  );

  // 15) tech_atk_t4 (轨道离子炮): Futuristic orbital laser cannon dish/emitter blasting bright cyan-white energy beam
  list.push(
    paintPixelGrid(
      'tech_atk_t4',
      [
        '...................CCCCC',
        '..................CWWWWW',
        '.................CWWWWWC',
        '................CWWWWWCC',
        '...............CWWWWWCC.',
        '..............CWWWWWCC..',
        '.............CWWWWWCC...',
        '....GG......CWWWWWCC....',
        '...GLLG....CWWWWWCC.....',
        '...GLBBG..CWWWWWCC......',
        '...GLBBBBGWWWWWCC.......',
        '....GLBBBGWWWWCC........',
        '....GLBBBBWWWWC.........',
        '.....GLBBBGWWCC.........',
        '....DDLBBBBCCCBBG.......',
        '...DDDLBBBBBBBBBGG......',
        '..DDDDLBBBBBBBBLLG......',
        '..DDDD.GLBBBBBBGLG......',
        '.......GGLBBBBGGLG......',
        '........GGDDDDGGG.......',
        '.........GGGGGGG........',
        '..........SSSS..........',
        '.........SSSSSS.........',
        '........................'
      ],
      {
        W: '#FFFFFF',
        C: '#22D3EE',
        G: '#FACC15',
        L: '#E2E8F0',
        B: '#2563EB',
        S: '#64748B',
        D: '#1E293B'
      }
    )
  );

  // 16) tech_squad_t2 (先锋战旗): Dual crossed crimson battle pennants w/ silver spearheads
  list.push(
    paintPixelGrid(
      'tech_squad_t2',
      [
        '........................',
        '..WW................WW..',
        '.WLLW..............WLLW.',
        '..LSG..............GSL..',
        '...GGRRRRRRR.RRRRRRGG...',
        '...GGRRRYYR..RYYRRRGG...',
        '....GGRRRRR..RRRRRGG....',
        '....GGGRRR....RRRGGG....',
        '.....GGGRR....RRGGG.....',
        '......GGdR....RdGG......',
        '.......GGd....dGG.......',
        '........GG....GG........',
        '.........GG..GG.........',
        '..........GYYG..........',
        '.........GG..GG.........',
        '........GG....GG........',
        '.......GG......GG.......',
        '......GG........GG......',
        '.....GG..........GG.....',
        '....GG............GG....',
        '...YY..............YY...',
        '........................',
        '........................',
        '........................'
      ],
      {
        W: '#FFFFFF',
        L: '#E2E8F0',
        S: '#94A3B8',
        Y: '#FEF08A',
        G: '#CA8A04',
        R: '#EF4444',
        d: '#991B1B'
      }
    )
  );

  // 17) tech_squad_t3 (金狮骑盾): Ornate kite heraldic shield in royal blue & gold w/ bright golden star crest
  list.push(
    paintPixelGrid(
      'tech_squad_t3',
      [
        '........................',
        '.........YYYYYY.........',
        '.....YYYYGGGGGGYYYY.....',
        '...YYGGGGGGGGGGGGGGYY...',
        '...YGBBBBBBBBBBBBBBGY...',
        '...YGBLLBBBBBBBBBBBGY...',
        '...YGBLBBBBYYBBBBBBGY...',
        '...YGBLBBBBYYBBBBBBGY...',
        '...YGBBBYBBWWBBYBBBGY...',
        '...YGBBBYYYYYYYYBBBGY...',
        '....YGBBBYYWWYYBBBGY....',
        '....YGBBYYYYYYYYBBGY....',
        '.....YGBYBBWWBBYBGY.....',
        '.....YGBBBBYYBBBBGY.....',
        '......YGBBBYYBBBGY......',
        '.......YGBBBBBBGd.......',
        '........YGBBBBGd........',
        '.........YGBBGd.........',
        '..........YGGd..........',
        '...........GG...........',
        '...........AA...........',
        '........................',
        '........................',
        '........................'
      ],
      {
        W: '#FFFFFF',
        Y: '#FEF08A',
        G: '#FACC15',
        A: '#CA8A04',
        d: '#A16207',
        L: '#93C5FD',
        B: '#2563EB'
      }
    )
  );

  // 18) tech_squad_t4 (王者奶蛙大纛): Grand golden royal banner topped w/ glowing 3-point crown & twin flowing purple-gold ribbons
  list.push(
    paintPixelGrid(
      'tech_squad_t4',
      [
        '...........WW...........',
        '.......Y...YY...Y.......',
        '.......YY.YYYY.YY.......',
        '.......YGGYRRGGGY.......',
        '.......GGGGGGGGGG.......',
        '..YYYYYGGGGGGGGGGYYYYY..',
        '.YGGGGGGGGGGGGGGGGGGGGY.',
        '..PPGGPPPPPPPPPPPPGGPP..',
        '.PPVGGPYPPPPPPPPYPGGVPP.',
        '.PP.GGPPPYWWWWYPPPGG.PP.',
        'PP..GGPPPYWCCWYPPPGG..PP',
        'PV..GGPPPYWWWWYPPPGG..VP',
        'PG..GGPPPPYYYYPPPPGG..GP',
        '.G..GGPPPPPPPPPPPPGG..G.',
        '....GGPPVVPPPPVVPPGG....',
        '....GGPPVVPPPPVVPPGG....',
        '.....GGPPVVPPVVPPGG.....',
        '......GGPPVVVVPPGG......',
        '.......GGPPVVPPGG.......',
        '........GGPPPPGG........',
        '.........GGPPGG.........',
        '..........GGGG..........',
        '...........YY...........',
        '........................'
      ],
      {
        W: '#FFFFFF',
        C: '#22D3EE',
        R: '#FF0055',
        Y: '#FEF08A',
        G: '#FACC15',
        P: '#A855F7',
        V: '#6B21A8'
      }
    )
  );

  // 19) tech_rate_t2 (双涡轮发条): Interlocking twin gold & cyan precision turbine gears
  const rateT2 = createBlank('tech_rate_t2', 24, 24);
  const paintTurbineGear = (
    cx: number,
    cy: number,
    rOuter: number,
    rInner: number,
    teeth: number,
    phase: number,
    hiHex: string,
    midHex: string,
    loHex: string,
    bladeHex: string
  ) => {
    for (let y = 0; y < 24; y++) {
      for (let x = 0; x < 24; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const d = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx) + phase;
        const tooth = Math.cos(ang * teeth) > 0.1;
        const maxR = tooth ? rOuter : rInner;
        if (d <= maxR) {
          if (d <= 1.7) {
            setPx(rateT2, x, y, hexToRgba('#FFFFFF'));
          } else if (d <= 2.7) {
            setPx(rateT2, x, y, hexToRgba('#1E293B'));
          } else if (d <= rInner - 1.3) {
            // Curved turbine impeller vanes inside gear cavity
            const vane = Math.cos(ang * 4 + d * 0.55) > 0.25;
            setPx(rateT2, x, y, hexToRgba(vane ? bladeHex : '#0F172A'));
          } else {
            const col = dx + dy < -2 ? hiHex : dx + dy > 2.5 ? loHex : midHex;
            setPx(rateT2, x, y, hexToRgba(col));
          }
        }
      }
    }
  };
  paintTurbineGear(8.0, 14.5, 7.6, 5.8, 8, 0.2, '#FEF08A', '#FACC15', '#CA8A04', '#FDE047');
  paintTurbineGear(16.2, 8.2, 6.8, 5.1, 8, 0.55, '#A5F3FC', '#22D3EE', '#0284C7', '#67E8F9');
  push26(rateT2);

  // 20) tech_rate_t3 (蓝焰喷射机): Sleek metallic jet turbine thruster shooting bright cyan-blue afterburner flames
  list.push(
    paintPixelGrid(
      'tech_rate_t3',
      [
        '........................',
        '........................',
        '........................',
        '..............SSSS......',
        '............SSLLLLSS....',
        '...........SLLWWWWLLS...',
        '.........SSLLWWWWWWLLG..',
        '.......BSSLSSRRRRRRSSGG.',
        '.....BBCCSSSDDDDDDDSSGG.',
        '...BBCCWWSSSDGGGGGGSSGG.',
        '..BCCWWWWSSSDWWWWWWSSGG.',
        '.CCWWWWWWSSSDGGGGGGSSGG.',
        '..BCCWWWWSSSDDDDDDDSSGG.',
        '...BBCCWWSSSRRRRRRRSSGG.',
        '.....BBCCSSLLLLLLLLSSG..',
        '.......BSSLSSSSSSSSSS...',
        '.........SSDDDDDDDDSS...',
        '...........SDDDDDDDS....',
        '............SSDDDDSS....',
        '..............SSSS......',
        '........................',
        '........................',
        '........................',
        '........................'
      ],
      {
        W: '#FFFFFF',
        C: '#22D3EE',
        B: '#2563EB',
        L: '#E2E8F0',
        S: '#94A3B8',
        D: '#334155',
        R: '#EF4444',
        G: '#FACC15'
      }
    )
  );

  // 21) tech_rate_t4 (量子超频核): Spinning cyan-violet cyclotron ring accelerator w/ blazing white lightning core
  const rateT4 = createBlank('tech_rate_t4', 24, 24);
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 24; x++) {
      const dx = x - 11.5;
      const dy = y - 11.5;
      const d = Math.hypot(dx, dy);
      // Outer circular cyclotron track + 2 tilted energetic ellipses
      const rx1 = dx * 0.86 - dy * 0.5;
      const ry1 = dx * 0.5 + dy * 0.86;
      const e1 = Math.hypot(rx1 / 10.4, ry1 / 5.0);
      const rx2 = dx * 0.86 + dy * 0.5;
      const ry2 = -dx * 0.5 + dy * 0.86;
      const e2 = Math.hypot(rx2 / 10.4, ry2 / 5.0);

      if (Math.abs(e1 - 0.94) <= 0.17) {
        setPx(rateT4, x, y, hexToRgba(dx + dy < 0 ? '#A5F3FC' : '#22D3EE'));
      } else if (Math.abs(e2 - 0.94) <= 0.17) {
        setPx(rateT4, x, y, hexToRgba(dx - dy < 0 ? '#E879F9' : '#9333EA'));
      } else if (d >= 8.2 && d <= 10.0) {
        const ang = Math.atan2(dy, dx);
        const coil = Math.abs(Math.cos(ang * 2)) > 0.88;
        setPx(rateT4, x, y, hexToRgba(coil ? '#FACC15' : '#4C1D95'));
      } else if (d <= 5.2) {
        setPx(rateT4, x, y, hexToRgba(d <= 3.0 ? '#22D3EE' : '#1E1B4B'));
      }
    }
  }
  // 4 golden cardinal cyclotron magnet clamps
  for (const [mx, my] of [
    [11, 1],
    [11, 21],
    [1, 11],
    [21, 11]
  ]) {
    setPx(rateT4, mx, my, hexToRgba('#FEF08A'));
    setPx(rateT4, mx + 1, my, hexToRgba('#FACC15'));
    setPx(rateT4, mx, my + 1, hexToRgba('#FACC15'));
    setPx(rateT4, mx + 1, my + 1, hexToRgba('#CA8A04'));
  }
  // Blazing white-hot jagged lightning bolt core crackling vertically across the cyclotron
  drawSeg(rateT4, 14, 5, 9, 11, 1.45, '#67E8F9', 0.85, '#FFFFFF');
  drawSeg(rateT4, 9, 11, 14, 12, 1.35, '#67E8F9', 0.85, '#FFFFFF');
  drawSeg(rateT4, 14, 12, 9, 18, 1.45, '#E879F9', 0.85, '#FFFFFF');
  push26(rateT4);

  return list;
}

// =========================================================================
// v4.4 PART 2: 24 CRISP 16x16 (+1px #181425 outline = 18x18) PIXEL UI ICONS
// Replaces ALL System Emojis across Lobby, Armory, Tech, Shop & Battle HUD!
// =========================================================================
function buildPixelUiIcons(): RawSprite[] {
  const list: RawSprite[] = [];

  // 1) ui_sword: Diagonal gleaming silver-cyan pixel sword w/ gold crossguard
  list.push(
    paintPixelGrid(
      'ui_sword',
      [
        '.............WW.',
        '............WWC.',
        '...........WWCS.',
        '..........WWCSS.',
        '.........WWCSS..',
        '........WWCSS...',
        '.......WWCSS....',
        '..GG..WWCSS.....',
        '...GGWWCSS......',
        '....GGWCS.......',
        '...BGGGY........',
        '..BB.GGY........',
        '.RB...GGY.......',
        '.RRB...Y........',
        '..R.............',
        '................'
      ],
      {
        W: '#FFFFFF',
        C: '#67E8F9',
        S: '#94A3B8',
        G: '#FACC15',
        Y: '#CA8A04',
        B: '#78350F',
        R: '#FF4D4F'
      }
    )
  );

  // 2) ui_book: Thick leather-blue & gold encyclopedia/codex book w/ bookmark
  list.push(
    paintPixelGrid(
      'ui_book',
      [
        '................',
        '...GGGGGGGGGG...',
        '..GBLBBBBBBBG...',
        '..GBLBBBBBBBG...',
        '..GBLBGGGGGBG...',
        '..GBLBGYBYGBG...',
        '..GBLBGGGGGBG...',
        '..GBLBBBBBBBG...',
        '..GBLBBGGGBBG...',
        '..GBLBBBBBBBG...',
        '..GGGGGGGGGGG...',
        '..DDWWWWWWWWG...',
        '..DDPPWWWWPWG...',
        '..DDWWWRRWWWG...',
        '...DDDDWRRDDD...',
        '.......RR.......'
      ],
      {
        G: '#FACC15',
        Y: '#FEF08A',
        L: '#93C5FD',
        B: '#2563EB',
        D: '#1E3A8A',
        W: '#FFFFFF',
        P: '#F3E2BA',
        R: '#EF4444'
      }
    )
  );

  // 3) ui_anvil: Dark steel blacksmith anvil + tiny golden hammer sparkle
  list.push(
    paintPixelGrid(
      'ui_anvil',
      [
        '..........Y.....',
        '.........YGY....',
        '..........Y.....',
        '.....Y..........',
        '....YGY.........',
        '...LLLLLLLLLLL..',
        '.LLLLSSSSSSSSSD.',
        '..LLSSSSSSSSSDD.',
        '....SSSSSSSSDD..',
        '......SSSSSDD...',
        '......SSSSDD....',
        '.....SSSSSSDD...',
        '...LLSSSSSSSDD..',
        '..LSSSSSSSSSSDD.',
        '..DDDDDDDDDDDDD.',
        '................'
      ],
      {
        Y: '#FEF08A',
        G: '#FACC15',
        L: '#CBD5E1',
        S: '#64748B',
        D: '#334155'
      }
    )
  );

  // 4) ui_flask: Glowing cyan-green bubbling science Erlenmeyer flask
  list.push(
    paintPixelGrid(
      'ui_flask',
      [
        '.......E..C.....',
        '.....GGGGGG.....',
        '......WCCW......',
        '......WCCW......',
        '......WCCW......',
        '.....WWCCWW.....',
        '....WWCCCCWW....',
        '...WWCCWWCCWW...',
        '..WWCEEEEEECWW..',
        '..WCEEMWMEEECW..',
        '.WCEEMMMMMEEECW.',
        '.WCEMMMEEEMMECW.',
        '.WCEEEEMMEEEECW.',
        '..WCEEEEEEEEECW.',
        '...WWWWWWWWWWW..',
        '................'
      ],
      {
        W: '#FFFFFF',
        C: '#67E8F9',
        E: '#10B981',
        M: '#4ADE80',
        G: '#CBD5E1'
      }
    )
  );

  // 5) ui_trophy: Shining golden two-handled championship cup
  list.push(
    paintPixelGrid(
      'ui_trophy',
      [
        '................',
        '...YYYYYYYYYY...',
        '.GGYWGGGGGGGGGG.',
        'GG.YWGGGGGGGG.GG',
        'GG.YWGGWWGGGG.GG',
        'GG.YGGGGGGGGG.GG',
        '.GGYGGGGGGGGGAG.',
        '..GGYGGGGGGAGG..',
        '....YGGGGGGAG...',
        '.....GGGGGG.....',
        '.......GG.......',
        '......YGG.......',
        '.....YGGGG......',
        '....YYGGGGAA....',
        '...GGGGGGGGGG...',
        '................'
      ],
      {
        W: '#FFFFFF',
        Y: '#FEF08A',
        G: '#FACC15',
        A: '#CA8A04'
      }
    )
  );

  // 6) ui_coin: Bright golden round pixel coin w/ shine highlight
  list.push(
    paintPixelGrid(
      'ui_coin',
      [
        '................',
        '.....YYYYYY.....',
        '...YYGGGGGGYY...',
        '..YGGYYYYYYGGA..',
        '..YGYWGGGGGGGA..',
        '.YGYWGGWWGGGGAA.',
        '.YGYGGGWYGGGGAA.',
        '.YGYGGGWYGGGGAA.',
        '.YGYGGGWYGGGGAA.',
        '.YGGGGGWYGGGGAA.',
        '.YGGGGGGYGGGGAA.',
        '..GGGGGGGGGGAA..',
        '..AGGGGGGGGGAA..',
        '...AAGGGGGAAA...',
        '.....AAAAAA.....',
        '................'
      ],
      {
        W: '#FFFFFF',
        Y: '#FEF08A',
        G: '#FACC15',
        A: '#CA8A04'
      }
    )
  );

  // 7) ui_crate: Purple & gold ribbon mystery gift crate
  list.push(
    paintPixelGrid(
      'ui_crate',
      [
        '................',
        '....YY....YY....',
        '...YGGY..YGGY...',
        '....YYGGGGYY....',
        '..LLLLGGGGPPPD..',
        '..LPPPGGGGPPPD..',
        '..DDDDGGGGDDDD..',
        '...LPPGGGGPPD...',
        '...LPPGGGGPPD...',
        '...GGGGGGGGGG...',
        '...GGGGGGGGGG...',
        '...LPPGGGGPPD...',
        '...LPPGGGGPPD...',
        '...LPPGGGGPPD...',
        '...DDDGGGGDDD...',
        '................'
      ],
      {
        Y: '#FEF08A',
        G: '#FACC15',
        L: '#D8B4FE',
        P: '#A855F7',
        D: '#6B21A8'
      }
    )
  );

  // 8) ui_lock: Heavy iron & gold padlock
  list.push(
    paintPixelGrid(
      'ui_lock',
      [
        '................',
        '.....LLLLLL.....',
        '....LLSSSSLL....',
        '...LL......SS...',
        '...LL......SS...',
        '...LL......SS...',
        '..YYYYYYYYYYYY..',
        '..YGGGGGGGGGGY..',
        '..YGGGGDDGGGGA..',
        '..YGGGDDDDGGGA..',
        '..YGGGDDDDGGGA..',
        '..YGGGGDDGGGGA..',
        '..YGGGGDDGGGGA..',
        '..YGGGGGGGGGGY..',
        '..AAAAAAAAAAAA..',
        '................'
      ],
      {
        L: '#E2E8F0',
        S: '#94A3B8',
        Y: '#FEF08A',
        G: '#FACC15',
        A: '#CA8A04',
        D: '#1E293B'
      }
    )
  );

  // 9) ui_crown: Bright 3-peak golden royal crown w/ red jewel
  list.push(
    paintPixelGrid(
      'ui_crown',
      [
        '................',
        '................',
        '.......WW.......',
        '.W.....YY.....W.',
        '.YY...YGGY...YY.',
        '.YGY..YGGY..YGY.',
        '.YGGY.YGGY.YGGY.',
        '.YGGGYGGGGYGGGY.',
        '.YGGGGGGRGGGGGA.',
        '.YGGGGGRRRGGGGA.',
        '.YGGGGGGRGGGGGA.',
        '.YGCGGGGGGGGCGA.',
        '.YGGGGGGGGGGGGA.',
        '..YYYYYYYYYYYY..',
        '..AAAAAAAAAAAA..',
        '................'
      ],
      {
        W: '#FFFFFF',
        Y: '#FEF08A',
        G: '#FACC15',
        A: '#CA8A04',
        R: '#FF0055',
        C: '#22D3EE'
      }
    )
  );

  // 10) ui_star: Crisp 5-point golden star
  list.push(
    paintPixelGrid(
      'ui_star',
      [
        '................',
        '.......YY.......',
        '......YWWY......',
        '......YGGY......',
        '.....YYGGGY.....',
        '.YYYYYGGGGYYYYY.',
        '.YWWGGGGGGGGGGY.',
        '..YYGGGGGGGGAA..',
        '...YGGGGGGGAA...',
        '....YGGGGGAA....',
        '...YYGGGGGGAA...',
        '...YGGGAAGGGAA..',
        '..YGGGAA.AAGGGA.',
        '..YGGAA...AAGGA.',
        '..YYA.......AA..',
        '................'
      ],
      {
        W: '#FFFFFF',
        Y: '#FEF08A',
        G: '#FACC15',
        A: '#D97706'
      }
    )
  );

  // 11) ui_trash: Steel trash bin w/ lid & vertical ribs
  list.push(
    paintPixelGrid(
      'ui_trash',
      [
        '................',
        '.....LLLLLL.....',
        '.....L....S.....',
        '..LLLLLLLLLLLL..',
        '..SSSSSSSSSSSS..',
        '...LSSSSSSSSDD..',
        '...LSDSSDSDSDD..',
        '...LSDSSDSDSDD..',
        '...LSDSSDSDSDD..',
        '...LSDSSDSDSDD..',
        '...LSDSSDSDSDD..',
        '...LSDSSDSDSDD..',
        '...LSDSSDSDSDD..',
        '...LSSSSSSSSDD..',
        '....DDDDDDDDD...',
        '................'
      ],
      {
        L: '#E2E8F0',
        S: '#94A3B8',
        D: '#475569'
      }
    )
  );

  // 12) ui_recycle: Clean emerald-green circular refresh/merge arrows
  list.push(
    paintPixelGrid(
      'ui_recycle',
      [
        '................',
        '.....MMMMMM.....',
        '...MMGGGGGGM..M.',
        '..MMGG....GGMMM.',
        '..MGG......GGMM.',
        '.MG.......GGGGG.',
        '.........GGGGGG.',
        '................',
        '................',
        '.GGGGGG.........',
        '.GGGGG.......EE.',
        '.MMGG......GGE..',
        '.MMMGG....GGEE..',
        '.M..GEEEEEEGE...',
        '.....EEEEEE.....',
        '................'
      ],
      {
        M: '#BBF7D0',
        G: '#4ADE80',
        E: '#16A34A'
      }
    )
  );

  // 13) ui_pause: Two crisp bold white/gold vertical pause bars
  list.push(
    paintPixelGrid(
      'ui_pause',
      [
        '................',
        '................',
        '..WWYG....WWYG..',
        '..WWYG....WWYG..',
        '..WWYG....WWYG..',
        '..WWYG....WWYG..',
        '..WWYG....WWYG..',
        '..WWYG....WWYG..',
        '..WWYG....WWYG..',
        '..WWYG....WWYG..',
        '..WWYG....WWYG..',
        '..WWYG....WWYG..',
        '..WWYG....WWYG..',
        '..YYGG....YYGG..',
        '................',
        '................'
      ],
      {
        W: '#FFFFFF',
        Y: '#FEF08A',
        G: '#FACC15'
      }
    )
  );

  // 14) ui_sound_on: Speaker cone w/ 2 cyan sound waves
  list.push(
    paintPixelGrid(
      'ui_sound_on',
      [
        '................',
        '................',
        '......LL........',
        '.....LLL....CC..',
        '....LLSS.....CC.',
        '.LLLLSSS..CC..CC',
        '.LLSSSSS...CC.CC',
        '.LLSSSSS...CC.CC',
        '.LLSSSSS...CC.CC',
        '.LLSSSSS..CC..CC',
        '.DDDDDDD.....CC.',
        '....DDDD....CC..',
        '.....DDD........',
        '......DD........',
        '................',
        '................'
      ],
      {
        L: '#E2E8F0',
        S: '#94A3B8',
        D: '#475569',
        C: '#22D3EE'
      }
    )
  );

  // 15) ui_sound_off: Speaker cone w/ bold red X
  list.push(
    paintPixelGrid(
      'ui_sound_off',
      [
        '................',
        '................',
        '......LL........',
        '.....LLL........',
        '....LLSS........',
        '.LLLLSSS.RR..RR.',
        '.LLSSSSS..RRRR..',
        '.LLSSSSS...RR...',
        '.LLSSSSS..RRRR..',
        '.LLSSSSS.RR..RR.',
        '.DDDDDDD........',
        '....DDDD........',
        '.....DDD........',
        '......DD........',
        '................',
        '................'
      ],
      {
        L: '#E2E8F0',
        S: '#94A3B8',
        D: '#475569',
        R: '#FF4D4F'
      }
    )
  );

  // 16) ui_skull: Crisp white-slate cartoon boss skull w/ glowing red eyes
  list.push(
    paintPixelGrid(
      'ui_skull',
      [
        '................',
        '....WWWWWWWW....',
        '...WWWWWWWWLL...',
        '..WWWWWWWWWWLL..',
        '..WWWWWWWWWWLL..',
        '..WWDDWWWDDWLL..',
        '..WDRRWWDRRWLL..',
        '..WWDDWWWDDWLL..',
        '..WWWWWWWWWWLL..',
        '...WWWWDDWWLL...',
        '....WWWWWWLL....',
        '....LLWWWWLL....',
        '....LWLWLWLL....',
        '....LWLWLWLL....',
        '.....SSSSSS.....',
        '................'
      ],
      {
        W: '#FFFFFF',
        L: '#CBD5E1',
        S: '#94A3B8',
        D: '#1E293B',
        R: '#FF0055'
      }
    )
  );

  // 17) ui_shield: Gleaming sky-blue & gold heater shield
  list.push(
    paintPixelGrid(
      'ui_shield',
      [
        '................',
        '..YYYYYYYYYYYY..',
        '..YGGCCCCCCGGY..',
        '..YGCWWCCCCBGY..',
        '..YGCWCCCCBBGY..',
        '..YGCCCCCBBBGY..',
        '..YGCCCCBBBBGY..',
        '..YGCCCBBBBBGY..',
        '...YGCBBBBBGA...',
        '...YGBBBBBBGA...',
        '....YGBBBBGA....',
        '.....YGBBGA.....',
        '......YGGA......',
        '.......GA.......',
        '................',
        '................'
      ],
      {
        W: '#FFFFFF',
        Y: '#FEF08A',
        G: '#FACC15',
        A: '#CA8A04',
        C: '#38BDF8',
        B: '#0284C7'
      }
    )
  );

  // 18) ui_bolt: Bright golden-yellow jagged lightning bolt
  list.push(
    paintPixelGrid(
      'ui_bolt',
      [
        '................',
        '........YYY.....',
        '.......YWWY.....',
        '......YWWGY.....',
        '.....YWWGG......',
        '....YWWGG.......',
        '...YWWGGGGGGG...',
        '...YYWWGGGGGO...',
        '.......YWWGO....',
        '......YWWGO.....',
        '.....YWWGO......',
        '....YWWGO.......',
        '....YWGO........',
        '...YGO..........',
        '...GO...........',
        '................'
      ],
      {
        W: '#FFFFFF',
        Y: '#FEF08A',
        G: '#FACC15',
        O: '#F59E0B'
      }
    )
  );

  // 19) ui_map: Folded parchment treasure map w/ red X marker
  list.push(
    paintPixelGrid(
      'ui_map',
      [
        '................',
        '................',
        '..PPPP....PPPP..',
        '.PPPPPDD.PPPPPP.',
        '.PPPPPDDPPPPPDP.',
        '.PPWPPDDPPPRPR..',
        '.PPPPPDDPPPPRPP.',
        '.PPPDPDDPPPRPR..',
        '.PPPPPDDPPPPPDP.',
        '.PPPPPDDPPPPPDP.',
        '.PPPPPDDPPPPPDP.',
        '.PPPPPDDPPPPPDP.',
        '.PPPPP.DDPPPPP..',
        '..PPPP..DDPPP...',
        '................',
        '................'
      ].map((r) => (r.length === 16 ? r : r.padEnd(16, '.'))),
      {
        W: '#FFFFFF',
        P: '#FEF3C7',
        D: '#D6C7A9',
        R: '#EF4444'
      }
    )
  );

  // 20) ui_chest: Wooden & gold-banded treasure chest overflowing w/ gold shine
  list.push(
    paintPixelGrid(
      'ui_chest',
      [
        '................',
        '................',
        '...GGGGGGGGGG...',
        '..GGBBBGGBBBGG..',
        '.GGBBBBGGBBBBGG.',
        '.GGGGGGGGGGGGGG.',
        '.GYYWWYYYYWWYYG.',
        '.GGYYYYYYYYYYGG.',
        '.GGBBBGGGGGBBGG.',
        '.GGBBBGWWGGBBGG.',
        '.GGBBBGGGGGBBGG.',
        '.GGbbBGGBBGbbGG.',
        '.GGbbBGGBBGbbGG.',
        '..GGGGGGGGGGGG..',
        '................',
        '................'
      ],
      {
        W: '#FFFFFF',
        Y: '#FEF08A',
        G: '#FACC15',
        B: '#B45309',
        b: '#78350F'
      }
    )
  );

  // 21) ui_up: Bold bright emerald-green upward double chevron arrow
  list.push(
    paintPixelGrid(
      'ui_up',
      [
        '................',
        '.......MM.......',
        '......MGGM......',
        '.....MGGGGM.....',
        '....MGGEEGGM....',
        '...MGGE..EGGM...',
        '...GGE....EGG...',
        '.......MM.......',
        '......MGGM......',
        '.....MGGGGM.....',
        '....MGGEEGGM....',
        '...MGGE..EGGM...',
        '...GGE....EGG...',
        '...EE......EE...',
        '................',
        '................'
      ],
      {
        M: '#DCFCE7',
        G: '#4ADE80',
        E: '#15803D'
      }
    )
  );

  // 22) ui_spark: Radiant 4-point cyan-gold magic sparkle cluster
  list.push(
    paintPixelGrid(
      'ui_spark',
      [
        '................',
        '............Y...',
        '.....C.....YWY..',
        '.....C....YWWWY.',
        '.....W.....YWY..',
        '....CWC.....Y...',
        '...CWWWC........',
        '.CCWWWWWC.......',
        '...CWWWC........',
        '....CWC.........',
        '.....W.....Y....',
        '.....C....YGY...',
        '.....C.....Y....',
        '................',
        '................',
        '................'
      ],
      {
        W: '#FFFFFF',
        C: '#22D3EE',
        Y: '#FEF08A',
        G: '#FACC15'
      }
    )
  );

  // 23) ui_heart: Crisp bright red pixel heart w/ white shine pixel
  list.push(
    paintPixelGrid(
      'ui_heart',
      [
        '................',
        '................',
        '..RRRR....RRRR..',
        '.RRHHRR..RRRRRR.',
        '.RHWWRRRRRRRRRD.',
        '.RHWRRRRRRRRRRD.',
        '.RRRRRRRRRRRRRD.',
        '..RRRRRRRRRRRD..',
        '...RRRRRRRRRD...',
        '....RRRRRRRD....',
        '.....RRRRRD.....',
        '......RRRD......',
        '.......RD.......',
        '................',
        '................',
        '................'
      ],
      {
        W: '#FFFFFF',
        H: '#FF6B6B',
        R: '#EF4444',
        D: '#B91C1C'
      }
    )
  );

  // 24) ui_play: Bold crisp emerald/gold right-pointing play triangle
  list.push(
    paintPixelGrid(
      'ui_play',
      [
        '................',
        '................',
        '...YY...........',
        '...YGGY.........',
        '...YGMMGY.......',
        '...YGMLLMGY.....',
        '...YGMLLLLGY....',
        '...YGMLLLLLGY...',
        '...YGMLLLLLGY...',
        '...YGMLLLEEGY...',
        '...YGMEEEGY.....',
        '...YGEEGY.......',
        '...YGGY.........',
        '...AA...........',
        '................',
        '................'
      ],
      {
        Y: '#FEF08A',
        G: '#FACC15',
        A: '#CA8A04',
        M: '#86EFAC',
        L: '#4ADE80',
        E: '#16A34A'
      }
    )
  );

  return list;
}

// Crisp 5x7 Pixel Bitmap Font with 1px #181425 Dark Outline (0 fillText in battle!)
const PIXEL_FONT_5X7: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  'x': ['00000', '10001', '01010', '00100', '01010', '10001', '00000'],
  '%': ['11001', '11010', '00100', '01000', '10110', '00110', '00000'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  '/': ['00001', '00010', '00100', '00100', '01000', '10000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  '?': ['01110', '10001', '00001', '00110', '00100', '00000', '00100'],
  'C': ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  'R': ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  'I': ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  'T': ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  'D': ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  'P': ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  'S': ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  'L': ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  'V': ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  'K': ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  'M': ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  'B': ['11110', '10001', '10001', '11110', '10001', '10001', '11110']
};

function buildPixelBitmapFont(): RawSprite[] {
  const glyphs: RawSprite[] = [];
  for (const [ch, rows] of Object.entries(PIXEL_FONT_5X7)) {
    const core = createBlank(`font_${ch}`, 5, 7);
    const white = hexToRgba('#FFFFFF');
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 5; x++) {
        if (rows[y][x] === '1') setPx(core, x, y, white);
      }
    }
    const outlined = apply1pxOutline(core, '#181425');
    outlined.name = `font_${ch}`;
    glyphs.push(outlined);
  }
  return glyphs;
}

// All 30 Handcrafted 16-Bit Seamless Chapter Road Maps (225 x 128, 1-to-1 across all 30 Chapters, ZERO recycling!)
function buildRoadTiles(): RawSprite[] {
  type RoadSurfaceStyle =
    | 'cobble'
    | 'planks'
    | 'lava_cracks'
    | 'circuit'
    | 'sandstone'
    | 'hex_hive'
    | 'frost_crystal'
    | 'checker_marble'
    | 'disco_grid'
    | 'metal_deck';

  type BankPropStyle =
    | 'lily_lotus'
    | 'lantern'
    | 'magma_vent'
    | 'bollard'
    | 'neon_node'
    | 'obelisk'
    | 'bamboo'
    | 'shroom'
    | 'crater'
    | 'ice_spike'
    | 'cog'
    | 'sakura'
    | 'star_orb';

  interface RoadThemeSpec {
    id: string;
    water: string;
    waterHi: string;
    pad: string;
    bank: string;
    bankHi: string;
    lane0: string;
    lane1: string;
    grout: string;
    laneHi: string;
    curbA: string;
    curbB: string;
    accent: string;
    surface: RoadSurfaceStyle;
    bankProp: BankPropStyle;
    warningChevrons?: boolean;
    runnerHex?: string;
  }

  const themes: RoadThemeSpec[] = [
    // ===== Volume 1 (Ch.1–10) =====
    {
      id: 'road_lilypad',
      water: '#1B4965', waterHi: '#3B82A6', pad: '#3E8E5A', bank: '#265336', bankHi: '#3B7A4E',
      lane0: '#3B424F', lane1: '#444C5C', grout: '#282E38', laneHi: '#566073',
      curbA: '#94A3B8', curbB: '#EAB308', accent: '#F472B6',
      surface: 'cobble', bankProp: 'lily_lotus'
    },
    {
      id: 'road_night_market',
      water: '#151B2E', waterHi: '#334155', pad: '#DC2626', bank: '#352620', bankHi: '#523B31',
      lane0: '#38303B', lane1: '#423845', grout: '#241E26', laneHi: '#584B5C',
      curbA: '#DC2626', curbB: '#FACC15', accent: '#FDE047',
      surface: 'cobble', bankProp: 'lantern', runnerHex: '#59232A'
    },
    {
      id: 'road_volcano',
      water: '#7F1D1D', waterHi: '#F97316', pad: '#EA580C', bank: '#3A180D', bankHi: '#5C2612',
      lane0: '#2E282B', lane1: '#383034', grout: '#9A3412', laneHi: '#4D4247',
      curbA: '#78350F', curbB: '#FB923C', accent: '#FDBA74',
      surface: 'lava_cracks', bankProp: 'magma_vent'
    },
    {
      id: 'road_pirate_deck',
      water: '#0F4C5C', waterHi: '#38BDF8', pad: '#0E7490', bank: '#3B281B', bankHi: '#5C3D28',
      lane0: '#4F3C2B', lane1: '#594431', grout: '#2E2016', laneHi: '#70563E',
      curbA: '#CA8A04', curbB: '#F3E2BA', accent: '#FACC15',
      surface: 'planks', bankProp: 'bollard'
    },
    {
      id: 'road_cyber',
      water: '#0B132B', waterHi: '#22D3EE', pad: '#06B6D4', bank: '#121D36', bankHi: '#1E3156',
      lane0: '#1E243D', lane1: '#262E4D', grout: '#131729', laneHi: '#34416B',
      curbA: '#22D3EE', curbB: '#C026D3', accent: '#67E8F9',
      surface: 'circuit', bankProp: 'neon_node'
    },
    {
      id: 'road_temple',
      water: '#784E0A', waterHi: '#FACC15', pad: '#D97706', bank: '#4A381D', bankHi: '#6E542B',
      lane0: '#473B26', lane1: '#52442C', grout: '#2E2516', laneHi: '#6B593A',
      curbA: '#F3E2BA', curbB: '#CA8A04', accent: '#22D3EE',
      surface: 'sandstone', bankProp: 'obelisk', runnerHex: '#5C4621'
    },
    {
      id: 'road_cloud_bamboo',
      water: '#475569', waterHi: '#E2E8F0', pad: '#4ADE80', bank: '#1E4A39', bankHi: '#2E6B53',
      lane0: '#35464D', lane1: '#3E525A', grout: '#233036', laneHi: '#526B75',
      curbA: '#86EFAC', curbB: '#FDE047', accent: '#DCFCE7',
      surface: 'cobble', bankProp: 'bamboo'
    },
    {
      id: 'road_mushroom',
      water: '#172554', waterHi: '#38BDF8', pad: '#7C3AED', bank: '#1F3A32', bankHi: '#2E574B',
      lane0: '#342D47', lane1: '#3E3654', grout: '#221C30', laneHi: '#52476E',
      curbA: '#A855F7', curbB: '#34D399', accent: '#6EE7B7',
      surface: 'cobble', bankProp: 'shroom'
    },
    {
      id: 'road_lunar_base',
      water: '#090E1A', waterHi: '#64748B', pad: '#475569', bank: '#262C38', bankHi: '#3A4354',
      lane0: '#373D4A', lane1: '#414857', grout: '#232830', laneHi: '#576073',
      curbA: '#38BDF8', curbB: '#94A3B8', accent: '#7DD3FC',
      surface: 'metal_deck', bankProp: 'crater'
    },
    {
      id: 'road_mecha_citadel',
      water: '#3B0A16', waterHi: '#F43F5E', pad: '#9F1239', bank: '#182030', bankHi: '#28354D',
      lane0: '#212633', lane1: '#2A3040', grout: '#141720', laneHi: '#3B445C',
      curbA: '#E11D48', curbB: '#F59E0B', accent: '#22D3EE',
      surface: 'metal_deck', bankProp: 'neon_node', warningChevrons: true
    },

    // ===== Volume 2 (Ch.11–20 — 10 Brand-New Handcrafted Maps!) =====
    {
      id: 'road_frost_port',
      water: '#0C4A6E', waterHi: '#7DD3FC', pad: '#BAE6FD', bank: '#1E3A5F', bankHi: '#3B6A9C',
      lane0: '#2C4257', lane1: '#365069', grout: '#1B2B3B', laneHi: '#5B86AD',
      curbA: '#7DD3FC', curbB: '#E0F2FE', accent: '#38BDF8',
      surface: 'frost_crystal', bankProp: 'ice_spike'
    },
    {
      id: 'road_thunder_plant',
      water: '#1E1B4B', waterHi: '#A78BFA', pad: '#FACC15', bank: '#252638', bankHi: '#393B54',
      lane0: '#282C3D', lane1: '#31364A', grout: '#181B26', laneHi: '#464E6B',
      curbA: '#FACC15', curbB: '#38BDF8', accent: '#FEF08A',
      surface: 'circuit', bankProp: 'cog', warningChevrons: true
    },
    {
      id: 'road_clocktower',
      water: '#291D14', waterHi: '#D97706', pad: '#B45309', bank: '#3D2B1F', bankHi: '#5E4330',
      lane0: '#3D352E', lane1: '#4A4037', grout: '#26201C', laneHi: '#695B4E',
      curbA: '#F59E0B', curbB: '#FDE68A', accent: '#FBBF24',
      surface: 'checker_marble', bankProp: 'cog'
    },
    {
      id: 'road_shadow_village',
      water: '#17153B', waterHi: '#818CF8', pad: '#F472B6', bank: '#261C33', bankHi: '#3E2D52',
      lane0: '#2A2538', lane1: '#342E45', grout: '#1B1726', laneHi: '#494161',
      curbA: '#E11D48', curbB: '#F9A8D4', accent: '#FBCFE8',
      surface: 'planks', bankProp: 'sakura'
    },
    {
      id: 'road_peach_vault',
      water: '#92400E', waterHi: '#FDE047', pad: '#FBBF24', bank: '#6B3410', bankHi: '#9A4D16',
      lane0: '#4F3A22', lane1: '#5E4528', grout: '#332413', laneHi: '#7D5E36',
      curbA: '#FDE047', curbB: '#FB923C', accent: '#FEF08A',
      surface: 'sandstone', bankProp: 'lily_lotus', runnerHex: '#7A541C'
    },
    {
      id: 'road_blood_castle',
      water: '#3B0814', waterHi: '#FB7185', pad: '#BE123C', bank: '#24141D', bankHi: '#3D2030',
      lane0: '#2E232B', lane1: '#382B34', grout: '#1C141A', laneHi: '#4F3D49',
      curbA: '#E11D48', curbB: '#F59E0B', accent: '#FDA4AF',
      surface: 'checker_marble', bankProp: 'magma_vent', runnerHex: '#631424'
    },
    {
      id: 'road_hive_fortress',
      water: '#451A03', waterHi: '#F59E0B', pad: '#D97706', bank: '#3D260A', bankHi: '#613E10',
      lane0: '#3D311E', lane1: '#4A3B24', grout: '#261D10', laneHi: '#6E5835',
      curbA: '#F59E0B', curbB: '#FEF08A', accent: '#FBBF24',
      surface: 'hex_hive', bankProp: 'lantern'
    },
    {
      id: 'road_disco_floor',
      water: '#1E1038', waterHi: '#EC4899', pad: '#22D3EE', bank: '#1A1333', bankHi: '#2F225C',
      lane0: '#241B42', lane1: '#2E2254', grout: '#150F29', laneHi: '#4B368A',
      curbA: '#EC4899', curbB: '#22D3EE', accent: '#FDE047',
      surface: 'disco_grid', bankProp: 'neon_node'
    },
    {
      id: 'road_void_rift',
      water: '#0F0721', waterHi: '#A855F7', pad: '#9333EA', bank: '#1E1136', bankHi: '#351F5E',
      lane0: '#241938', lane1: '#2D2047', grout: '#4C1D95', laneHi: '#433069',
      curbA: '#C084FC', curbB: '#38BDF8', accent: '#E879F9',
      surface: 'lava_cracks', bankProp: 'star_orb'
    },
    {
      id: 'road_dragon_lair',
      water: '#450A0A', waterHi: '#FBBF24', pad: '#DC2626', bank: '#26100F', bankHi: '#451A17',
      lane0: '#291E20', lane1: '#332528', grout: '#B45309', laneHi: '#4D383C',
      curbA: '#F59E0B', curbB: '#EF4444', accent: '#FDE047',
      surface: 'lava_cracks', bankProp: 'magma_vent', runnerHex: '#4A1916'
    },

    // ===== Volume 3 (Ch.21–30 — 10 Brand-New Cosmic & 《奶蛙学》 Finale Maps!) =====
    {
      id: 'road_star_ring',
      water: '#060B1E', waterHi: '#60A5FA', pad: '#38BDF8', bank: '#141E38', bankHi: '#243563',
      lane0: '#1D2842', lane1: '#253354', grout: '#111829', laneHi: '#394E7D',
      curbA: '#60A5FA', curbB: '#E2E8F0', accent: '#93C5FD',
      surface: 'metal_deck', bankProp: 'star_orb'
    },
    {
      id: 'road_fourier_sea',
      water: '#06202B', waterHi: '#2DD4BF', pad: '#14B8A6', bank: '#0F2E3D', bankHi: '#1B4F66',
      lane0: '#162C38', lane1: '#1D3947', grout: '#0D1D26', laneHi: '#2A556B',
      curbA: '#2DD4BF', curbB: '#38BDF8', accent: '#99F6E4',
      surface: 'circuit', bankProp: 'neon_node'
    },
    {
      id: 'road_fossil_pit',
      water: '#431407', waterHi: '#FB923C', pad: '#EA580C', bank: '#4A2C1A', bankHi: '#6E4227',
      lane0: '#453326', lane1: '#523D2E', grout: '#2B1F17', laneHi: '#6E523E',
      curbA: '#FDBA74', curbB: '#B45309', accent: '#FED7AA',
      surface: 'sandstone', bankProp: 'crater'
    },
    {
      id: 'road_chaos_forge',
      water: '#3B0764', waterHi: '#FB923C', pad: '#F97316', bank: '#21192B', bankHi: '#382B4A',
      lane0: '#292233', lane1: '#332A40', grout: '#EA580C', laneHi: '#4B3E5E',
      curbA: '#F97316', curbB: '#C084FC', accent: '#FDBA74',
      surface: 'lava_cracks', bankProp: 'cog', warningChevrons: true
    },
    {
      id: 'road_dark_matter',
      water: '#080514', waterHi: '#E879F9', pad: '#A21CAF', bank: '#170E29', bankHi: '#2A1A4A',
      lane0: '#1E1530', lane1: '#261B3D', grout: '#120C1F', laneHi: '#3D2C61',
      curbA: '#E879F9', curbB: '#6366F1', accent: '#F5D0FE',
      surface: 'frost_crystal', bankProp: 'star_orb'
    },
    {
      id: 'road_time_corridor',
      water: '#0F2929', waterHi: '#34D399', pad: '#10B981', bank: '#26231B', bankHi: '#423D2E',
      lane0: '#2E2E36', lane1: '#3B3B45', grout: '#1C1C21', laneHi: '#575766',
      curbA: '#34D399', curbB: '#FBBF24', accent: '#A7F3D0',
      surface: 'checker_marble', bankProp: 'cog'
    },
    {
      id: 'road_galactic_hall',
      water: '#0F172A', waterHi: '#FDE047', pad: '#FACC15', bank: '#2B3245', bankHi: '#424D69',
      lane0: '#394052', lane1: '#434C61', grout: '#242936', laneHi: '#5E6A87',
      curbA: '#FDE047', curbB: '#E2E8F0', accent: '#FEF08A',
      surface: 'checker_marble', bankProp: 'obelisk', runnerHex: '#4E4427'
    },
    {
      id: 'road_naitopia_edge',
      water: '#1E3A5F', waterHi: '#FDE68A', pad: '#F472B6', bank: '#3A3252', bankHi: '#574C7A',
      lane0: '#423D54', lane1: '#4D4761', grout: '#2C2838', laneHi: '#696185',
      curbA: '#FDE047', curbB: '#67E8F9', accent: '#F9A8D4',
      surface: 'hex_hive', bankProp: 'sakura'
    },
    {
      id: 'road_tide_dome',
      water: '#082F49', waterHi: '#38BDF8', pad: '#0284C7', bank: '#172542', bankHi: '#253C6B',
      lane0: '#20304D', lane1: '#283C61', grout: '#131D30', laneHi: '#3E5B91',
      curbA: '#38BDF8', curbB: '#A78BFA', accent: '#BAE6FD',
      surface: 'frost_crystal', bankProp: 'star_orb'
    },
    {
      id: 'road_cosmos_temple',
      water: '#09061C', waterHi: '#FDE047', pad: '#A855F7', bank: '#1F1638', bankHi: '#362661',
      lane0: '#281F42', lane1: '#322754', grout: '#171129', laneHi: '#4D3D7D',
      curbA: '#FDE047', curbB: '#C084FC', accent: '#FEF08A',
      surface: 'sandstone', bankProp: 'star_orb', runnerHex: '#473366'
    }
  ];

  return themes.map((th) => {
    const t = createBlank(th.id, 225, 128);
    const cWater = hexToRgba(th.water);
    const cWaterHi = hexToRgba(th.waterHi);
    const cPad = hexToRgba(th.pad);
    const cBank = hexToRgba(th.bank);
    const cBankHi = hexToRgba(th.bankHi);
    const cL0 = hexToRgba(th.lane0);
    const cL1 = hexToRgba(th.lane1);
    const cGrout = hexToRgba(th.grout);
    const cLaneHi = hexToRgba(th.laneHi);
    const cCurbA = hexToRgba(th.curbA);
    const cCurbB = hexToRgba(th.curbB);
    const cAccent = hexToRgba(th.accent);
    const cShadow = hexToRgba('#0B0D14', 175);
    const cDash = hexToRgba(th.curbA, 155);
    const cRunner = th.runnerHex ? hexToRgba(th.runnerHex) : null;

    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 225; x++) {
        // 1. Outer Water / Magma / Void Stream (x < 9 or x >= 216) with seamless pixel wave ripples
        if (x < 9 || x >= 216) {
          const wave = ((x * 5 + Math.floor(y / 4) * 3) % 19 === 0) || ((x + y) % 32 === 0 && (x % 3 === 1));
          setPx(t, x, y, wave ? cWaterHi : cWater);
          continue;
        }

        // 2. Detailed Multi-Tone Roadside Bank & Beveled Curb (9..24 and 200..215)
        if (x < 25 || x >= 200) {
          // Outer edge lip bordering water/void
          if (x === 9 || x === 215) {
            setPx(t, x, y, y % 8 < 5 ? cBankHi : cShadow);
            continue;
          }
          // Warning Chevrons on heavy industrial / mecha decks
          if (th.warningChevrons && ((x >= 20 && x <= 24) || (x >= 200 && x <= 204))) {
            const stripe = ((x + y) >> 2) % 2 === 0;
            setPx(t, x, y, stripe ? cCurbA : cCurbB);
            continue;
          }
          // Inner 3D beveled stone/metal curb stone (x = 22..24 and x = 200..202)
          if (x === 24 || x === 200) {
            const seg = Math.floor(y / 16);
            setPx(t, x, y, y % 16 === 0 ? cShadow : seg % 2 === 0 ? cCurbA : cCurbB);
            continue;
          }
          if (x === 23 || x === 201) {
            setPx(t, x, y, y % 16 === 0 ? cShadow : cLaneHi);
            continue;
          }
          if (x === 22 || x === 202) {
            setPx(t, x, y, cShadow);
            continue;
          }
          // Textured roadside meadow/stone/deck margin
          const turf = (x * 13 + y * 17) % 11 === 0;
          const glint = (x * 29 + y * 37) % 83 === 0;
          setPx(t, x, y, glint ? cAccent : turf ? cBankHi : cBank);
          continue;
        }

        // 3. Main Playable Combat Road (x = 25..199) with 2px inner curb drop-shadow for bridge depth!
        if (x === 25 || x === 199) {
          setPx(t, x, y, cShadow);
          continue;
        }

        const isLeft = x < 112;
        const baseRoad = isLeft ? cL0 : cL1;
        let pxCol = baseRoad;

        // Optional ornate center palace/carpet runner strip (x = 96..128)
        if (cRunner && x >= 96 && x <= 128) {
          if (x === 96 || x === 128) pxCol = cCurbB;
          else if (x === 98 || x === 126) pxCol = cCurbA;
          else pxCol = cRunner;
        }

        // 10 Bespoke 16-Bit Surface Paving Algorithms (all 100% seamless mod 128!)
        if (th.surface === 'cobble') {
          const row = Math.floor(y / 16);
          const ox = (row % 2) * 14;
          const bx = (x + ox) % 28;
          const by = y % 16;
          if (by === 0 || bx === 0) pxCol = cGrout;
          else if (by === 1 && bx > 1 && bx < 26) pxCol = cLaneHi;
          else if ((x * 19 + y * 23) % 89 === 0) pxCol = cLaneHi;
        } else if (th.surface === 'planks') {
          const by = y % 16;
          const row = Math.floor(y / 16);
          const seamX = (x + row * 23) % 44;
          if (by === 0) pxCol = cGrout;
          else if (by === 1) pxCol = cLaneHi;
          else if (seamX === 0) pxCol = cGrout;
          else if ((seamX === 2 || seamX === 42) && (by === 4 || by === 12)) pxCol = cShadow; // bronze plank nails!
          else if (by % 5 === 0 && (x + row * 7) % 9 < 5) pxCol = cLaneHi;
        } else if (th.surface === 'lava_cracks') {
          const row = Math.floor(y / 16);
          const bx = (x + (row % 2) * 16) % 32;
          const by = y % 16;
          const diagCrack = Math.abs(((x * 3 + y * 5) % 64) - 32) <= 1 && (y % 32 < 18);
          if (diagCrack) pxCol = cCurbB;
          else if (by === 0 || bx === 0) pxCol = cGrout;
          else if (by === 1 && bx > 2 && bx < 29) pxCol = cLaneHi;
        } else if (th.surface === 'circuit') {
          const by = y % 32;
          const bx = x % 32;
          const traceH = by === 16 && (bx < 10 || bx > 22);
          const traceV = (bx === 10 || bx === 22) && by >= 8 && by <= 24;
          const viaNode = (bx === 10 || bx === 22) && (by === 8 || by === 24);
          if (viaNode) pxCol = cAccent;
          else if (traceH || traceV) pxCol = cLaneHi;
          else if (y % 16 === 0 && (x % 8 < 4)) pxCol = cGrout;
        } else if (th.surface === 'sandstone') {
          const by = y % 16;
          const row = Math.floor(y / 16);
          const bx = (x + (row % 2) * 16) % 32;
          // Geometric temple frieze border inside x = 29..36 and 188..195
          if ((x >= 29 && x <= 35) || (x >= 189 && x <= 195)) {
            const keyPat = by % 8 === 0 || x === 29 || x === 35 || x === 189 || x === 195;
            pxCol = keyPat ? cCurbB : cGrout;
          } else if (by === 0 || bx === 0) {
            pxCol = cGrout;
          } else if (by === 1 && bx > 1) {
            pxCol = cLaneHi;
          }
        } else if (th.surface === 'hex_hive') {
          const hy = y % 16;
          const hRow = Math.floor(y / 16);
          const hx = (x + (hRow % 2) * 12) % 24;
          const edgeTop = hy === 0 && hx >= 5 && hx <= 18;
          const edgeSlantL = hy < 8 ? hx === 5 - Math.floor(hy * 0.6) : hx === Math.floor((hy - 8) * 0.6);
          const edgeSlantR = hy < 8 ? hx === 18 + Math.floor(hy * 0.6) : hx === 23 - Math.floor((hy - 8) * 0.6);
          if (edgeTop || edgeSlantL || edgeSlantR) pxCol = cGrout;
          else if (hy === 1 && hx >= 6 && hx <= 17) pxCol = cLaneHi;
        } else if (th.surface === 'frost_crystal') {
          const diagA = (x + y * 2) % 32 === 0;
          const diagB = (x - y + 256) % 48 === 0;
          const glint = (x + y * 2) % 32 === 1 && y % 8 < 4;
          if (glint) pxCol = cCurbA;
          else if (diagA || diagB) pxCol = cLaneHi;
          else if (y % 32 === 0 && x % 16 < 12) pxCol = cGrout;
        } else if (th.surface === 'checker_marble') {
          const cx = Math.floor((x - 25) / 16);
          const cy = Math.floor(y / 16);
          const bx = (x - 25) % 16;
          const by = y % 16;
          if (!(cRunner && x >= 96 && x <= 128)) {
            pxCol = (cx + cy) % 2 === 0 ? cL0 : cL1;
            if (bx === 0 || by === 0) pxCol = cGrout;
            else if (bx === 1 && by === 1) pxCol = cLaneHi;
          }
        } else if (th.surface === 'disco_grid') {
          const bx = (x - 25) % 22;
          const by = y % 16;
          const cell = Math.floor((x - 25) / 22) + Math.floor(y / 16);
          if (bx === 0 || by === 0) pxCol = cGrout;
          else if (bx === 2 || bx === 19 || by === 2 || by === 13) {
            pxCol = cell % 3 === 0 ? cCurbA : cell % 3 === 1 ? cCurbB : cLaneHi;
          }
        } else if (th.surface === 'metal_deck') {
          const bx = (x - 25) % 32;
          const by = y % 32;
          if (bx === 0 || by === 0) pxCol = cGrout;
          else if (bx === 1 || by === 1) pxCol = cLaneHi;
          else if ((bx === 4 || bx === 28) && (by === 4 || by === 28)) pxCol = cCurbB; // deck corner rivets!
          else if ((bx + by) % 8 === 0 && (bx % 4 === 2)) pxCol = cLaneHi; // anti-slip diamond tread
        }

        // Crisp center-lane tactical divider (x = 111..113, seamless mod 16)
        if ((x === 112 || x === 113) && y % 16 < 9) {
          pxCol = cDash;
        }
        setPx(t, x, y, pxCol);
      }
    }

    // 4. Handcrafted Roadside Biome Micro-Props (2 left + 2 right, seamlessly wrapped mod 128!)
    const putWrap = (px: number, py: number, col: [number, number, number, number]) => {
      if (px >= 0 && px < 225) setPx(t, px, ((py % 128) + 128) % 128, col);
    };
    const drawBiomeProp = (cx: number, cy: number) => {
      if (th.bankProp === 'lily_lotus') {
        for (let dy = -6; dy <= 6; dy++) {
          for (let dx = -6; dx <= 6; dx++) {
            const d = Math.hypot(dx, dy);
            if (d <= 6 && !(dx > 1 && Math.abs(dy) <= 1)) {
              putWrap(cx + dx, cy + dy, d > 4.8 ? cBankHi : cPad);
            }
          }
        }
        // Tiny pixel pink lotus blossom in center!
        putWrap(cx, cy, cCurbB);
        putWrap(cx - 1, cy, cAccent);
        putWrap(cx + 1, cy, cAccent);
        putWrap(cx, cy - 1, cAccent);
        putWrap(cx, cy + 1, cAccent);
      } else if (th.bankProp === 'lantern') {
        for (let dy = -5; dy <= 5; dy++) {
          for (let dx = -4; dx <= 4; dx++) {
            if (Math.abs(dx) + Math.abs(dy) <= 7) {
              putWrap(cx + dx, cy + dy, Math.abs(dy) >= 4 ? cCurbB : dx === 0 ? cAccent : cPad);
            }
          }
        }
      } else if (th.bankProp === 'ice_spike' || th.bankProp === 'obelisk') {
        for (let dy = -7; dy <= 5; dy++) {
          const half = Math.max(0, Math.floor((dy + 7) * 0.38));
          for (let dx = -half; dx <= half; dx++) {
            putWrap(cx + dx, cy + dy, dx < 0 ? cCurbB : cCurbA);
          }
        }
      } else if (th.bankProp === 'cog') {
        for (let dy = -5; dy <= 5; dy++) {
          for (let dx = -5; dx <= 5; dx++) {
            const d = Math.hypot(dx, dy);
            if ((d >= 2.2 && d <= 4.6) || (d <= 5.8 && (dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy)))) {
              putWrap(cx + dx, cy + dy, d > 4.2 ? cCurbB : cCurbA);
            }
          }
        }
      } else if (th.bankProp === 'bamboo') {
        for (let dy = -7; dy <= 7; dy++) {
          putWrap(cx - 1, cy + dy, dy % 5 === 0 ? cCurbB : cPad);
          putWrap(cx, cy + dy, dy % 5 === 0 ? cCurbB : cBankHi);
          putWrap(cx + 1, cy + dy, cPad);
        }
        putWrap(cx + 2, cy - 3, cCurbA);
        putWrap(cx + 3, cy - 4, cCurbA);
        putWrap(cx - 2, cy + 2, cCurbA);
        putWrap(cx - 3, cy + 1, cCurbA);
      } else if (th.bankProp === 'shroom') {
        for (let dy = -5; dy <= 0; dy++) {
          for (let dx = -5; dx <= 5; dx++) {
            if (dx * dx + dy * dy * 1.4 <= 26) {
              putWrap(cx + dx, cy + dy, (dx + dy) % 4 === 0 ? cAccent : cPad);
            }
          }
        }
        for (let dy = 1; dy <= 4; dy++) {
          putWrap(cx - 1, cy + dy, cCurbB);
          putWrap(cx, cy + dy, cCurbB);
          putWrap(cx + 1, cy + dy, cLaneHi);
        }
      } else if (th.bankProp === 'star_orb' || th.bankProp === 'neon_node') {
        for (let d = -5; d <= 5; d++) {
          putWrap(cx + d, cy, Math.abs(d) <= 1 ? cAccent : cCurbA);
          putWrap(cx, cy + d, Math.abs(d) <= 1 ? cAccent : cCurbA);
        }
        putWrap(cx - 2, cy - 2, cCurbB);
        putWrap(cx + 2, cy - 2, cCurbB);
        putWrap(cx - 2, cy + 2, cCurbB);
        putWrap(cx + 2, cy + 2, cCurbB);
      } else if (th.bankProp === 'sakura') {
        const pts = [[-3, -2], [2, -4], [0, 1], [-2, 4], [3, 3]];
        for (const [ox, oy] of pts) {
          putWrap(cx + ox, cy + oy, cPad);
          putWrap(cx + ox + 1, cy + oy, cAccent);
        }
      } else {
        // magma_vent / crater / bollard: recessed rim + glowing/metallic center
        for (let dy = -5; dy <= 5; dy++) {
          for (let dx = -5; dx <= 5; dx++) {
            const d = Math.hypot(dx, dy);
            if (d <= 5.2) {
              putWrap(cx + dx, cy + dy, d <= 2.3 ? cCurbB : d <= 3.8 ? cPad : cShadow);
            }
          }
        }
      }
    };

    drawBiomeProp(14, 28);
    drawBiomeProp(210, 62);
    drawBiomeProp(14, 94);
    drawBiomeProp(210, 120);
    return t;
  });
}

// Shelf Packer (2048x2048) with 2px Extrude Padding (prevents any WebGL UV edge bleeding!)
function packAtlas(sprites: RawSprite[]): { png: PNG; manifest: PixelAtlasManifest } {
  const sorted = sprites.slice().sort((a, b) => b.h - a.h);
  const atlasW = 2048;
  const atlasH = 2048;
  const extrude = 2;
  const gap = 2;

  const png = new PNG({ width: atlasW, height: atlasH });
  png.data.fill(0);
  const frames: Record<string, SpriteRect> = {};

  let curX = extrude;
  let curY = extrude;
  let shelfH = 0;

  for (const sp of sorted) {
    const slotW = sp.w + extrude * 2 + gap;
    const slotH = sp.h + extrude * 2 + gap;
    if (curX + slotW > atlasW) {
      curX = extrude;
      curY += shelfH;
      shelfH = 0;
    }
    if (curY + slotH > atlasH) {
      throw new Error(`Atlas 2048x2048 overflow while packing ${sp.name}`);
    }

    const dstX = curX + extrude;
    const dstY = curY + extrude;
    frames[sp.name] = { x: dstX, y: dstY, w: sp.w, h: sp.h };

    // Copy sprite + 2px edge extrusion
    for (let ey = -extrude; ey < sp.h + extrude; ey++) {
      const sy = ey < 0 ? 0 : ey >= sp.h ? sp.h - 1 : ey;
      for (let ex = -extrude; ex < sp.w + extrude; ex++) {
        const sx = ex < 0 ? 0 : ex >= sp.w ? sp.w - 1 : ex;
        const si = (sy * sp.w + sx) * 4;
        const di = ((dstY + ey) * atlasW + (dstX + ex)) * 4;
        png.data[di] = sp.rgba[si];
        png.data[di + 1] = sp.rgba[si + 1];
        png.data[di + 2] = sp.rgba[si + 2];
        png.data[di + 3] = sp.rgba[si + 3];
      }
    }

    curX += slotW;
    if (slotH > shelfH) shelfH = slotH;
  }

  return {
    png,
    manifest: { width: atlasW, height: atlasH, frames }
  };
}

/**
 * v5.2 20 款奶蛙「一蛙一策」专属像素进阶外显精灵（20 枚独有背饰 asc_back_<id> + 4 枚标志性头饰/阵纹/神格光轮）
 * 全部采用 1px #181425 像素描边 + 主调色板配色，打包进现有 2048x2048 单张图集（零额外 DrawCall！）
 */
function buildHeroAscensionVisuals(): RawSprite[] {
  const out: RawSprite[] = [];
  const hex = (h: string): [number, number, number, number] => hexToRgba(h);

  const makeBack = (
    id: string,
    drawFn: (
      sp: RawSprite,
      setSym: (x: number, y: number, col: string) => void,
      fillRectSym: (x0: number, y0: number, x1: number, y1: number, col: string) => void,
      fillEllSym: (cx: number, cy: number, rx: number, ry: number, col: string) => void,
      lineSym: (x0: number, y0: number, x1: number, y1: number, thick: number, col: string) => void
    ) => void,
    w = 60,
    h = 46
  ) => {
    const core = createBlank(`asc_back_${id}`, w, h);
    const setSym = (x: number, y: number, col: string) => {
      const ix = Math.round(x);
      const iy = Math.round(y);
      const rgba = hex(col);
      setPx(core, ix, iy, rgba);
      setPx(core, w - 1 - ix, iy, rgba);
    };
    const fillRectSym = (x0: number, y0: number, x1: number, y1: number, col: string) => {
      for (let y = Math.round(y0); y <= Math.round(y1); y++) {
        for (let x = Math.round(x0); x <= Math.round(x1); x++) {
          setSym(x, y, col);
        }
      }
    };
    const fillEllSym = (cx: number, cy: number, rx: number, ry: number, col: string) => {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const dx = (x - cx) / Math.max(0.5, rx);
          const dy = (y - cy) / Math.max(0.5, ry);
          if (dx * dx + dy * dy <= 1) setSym(x, y, col);
        }
      }
    };
    const lineSym = (x0: number, y0: number, x1: number, y1: number, thick: number, col: string) => {
      const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = x0 + (x1 - x0) * t;
        const py = y0 + (y1 - y0) * t;
        fillEllSym(px, py, thick * 0.5, thick * 0.5, col);
      }
    };
    drawFn(core, setSym, fillRectSym, fillEllSym, lineSym);
    const wrapped = apply1pxOutline(core, '#181425');
    wrapped.name = `asc_back_${id}`;
    out.push(wrapped);
  };

  // 1. basic: 双联装战术火箭推进背包
  makeBack('basic', (_sp, _s, rect, ell, line) => {
    line(18, 18, 28, 22, 4, '#64748B');
    rect(11, 10, 19, 27, '#94A3B8');
    rect(12, 11, 17, 25, '#E2E8F0');
    rect(11, 15, 19, 18, '#F97316');
    rect(13, 12, 16, 14, '#38BDF8');
    rect(12, 26, 18, 30, '#475569');
    ell(15, 34, 4, 5, '#F97316');
    ell(15, 33, 2.2, 3.2, '#FEF08A');
  });

  // 2. angel: 六翼炽天使光羽大背饰
  makeBack('angel', (_sp, _s, _r, ell, line) => {
    // Upper grand wing
    line(24, 24, 5, 6, 7, '#FDE047');
    line(24, 24, 7, 8, 5, '#FFFBEB');
    // Mid wing
    line(25, 26, 3, 18, 6, '#FACC15');
    line(25, 26, 6, 19, 4, '#FFFFFF');
    // Lower wing
    line(26, 28, 8, 31, 5, '#FDE047');
    line(26, 28, 11, 30, 3, '#FEF9C3');
    ell(12, 10, 4, 2.5, '#FFFFFF');
    ell(9, 20, 4, 2, '#FFFBEB');
  });

  // 3. devil: 巨型蝠翼烈焰魔翼
  makeBack('devil', (_sp, _s, _r, ell, line) => {
    line(26, 25, 4, 7, 4, '#7F1D1D');
    line(4, 7, 3, 24, 3, '#991B1B');
    line(26, 26, 6, 22, 5, '#DC2626');
    line(26, 28, 11, 32, 4, '#B91C1C');
    // Webbing fill
    for (let x = 6; x <= 25; x++) {
      const topY = Math.round(9 + ((x - 6) / 19) * 14);
      const botY = Math.round(23 + ((x - 6) / 19) * 7);
      for (let y = topY; y <= botY; y++) {
        ell(x, y, 0.8, 0.8, y > botY - 4 ? '#FF4D4F' : '#991B1B');
      }
    }
    line(25, 24, 5, 8, 2.2, '#F97316');
    line(25, 25, 8, 19, 1.8, '#FACC15');
  });

  // 4. wukong: 背后齐天大圣双战旗 + 脚下七彩筋斗云
  makeBack('wukong', (_sp, _s, rect, ell, line) => {
    // Diagonal golden flagpoles
    line(26, 30, 7, 4, 2.4, '#F59E0B');
    // Fluttering scarlet-gold war pennants
    rect(4, 5, 16, 15, '#DC2626');
    rect(6, 7, 14, 13, '#EF4444');
    rect(5, 6, 15, 7, '#FDE047');
    rect(5, 13, 15, 14, '#FDE047');
    rect(9, 8, 11, 12, '#FEF08A');
    // Second lower smaller pennant
    line(25, 31, 4, 17, 2, '#D97706');
    rect(3, 16, 13, 23, '#B91C1C');
    rect(5, 18, 11, 21, '#FACC15');
    // Fluffy golden Nimbus clouds at bottom
    ell(14, 37, 8, 5, '#FEF08A');
    ell(22, 39, 9, 5, '#FFFBEB');
    ell(8, 38, 6, 4, '#FDE047');
  });

  // 5. chef: 背后发光双金勺 + 烈焰中华龙环
  makeBack('chef', (_sp, _s, _r, ell, line) => {
    // Fiery culinary ring
    for (let a = 0; a < 36; a++) {
      const rad = (a / 36) * Math.PI * 2;
      ell(30 + Math.cos(rad) * 20, 22 + Math.sin(rad) * 16, 2.2, 2.2, a % 2 === 0 ? '#FB923C' : '#FDE047');
    }
    // Giant crossed golden ladles
    line(26, 34, 8, 9, 3.2, '#D97706');
    line(26, 34, 9, 10, 1.8, '#FDE047');
    ell(7, 8, 5.5, 4.5, '#F59E0B');
    ell(7, 7, 3.2, 2.5, '#FEF08A');
  });

  // 6. agent: 双联黑科技全息无人机光翼
  makeBack('agent', (_sp, _s, rect, ell, line) => {
    line(26, 22, 10, 14, 3, '#334155');
    rect(4, 10, 14, 18, '#1E293B');
    rect(6, 12, 12, 16, '#475569');
    // Cyan holo blades
    line(10, 10, 2, 4, 3.5, '#22D3EE');
    line(10, 18, 2, 26, 3.5, '#06B6D4');
    line(10, 14, 1, 14, 2.5, '#A5F3FC');
    // Red target laser lens
    ell(8, 14, 2.2, 2.2, '#FF4D4F');
  });

  // 7. pirate: 船长红披风 + 双门黑珍珠舰炮
  makeBack('pirate', (_sp, _s, rect, ell, line) => {
    // Royal crimson cape behind shoulders
    for (let y = 14; y <= 40; y++) {
      const spread = Math.round(8 + ((y - 14) / 26) * 11);
      rect(29 - spread, y, 29, y, y >= 37 ? '#FACC15' : y % 4 === 0 ? '#991B1B' : '#DC2626');
    }
    // Twin brass-rimmed broadside cannons
    rect(4, 18, 18, 26, '#334155');
    rect(5, 19, 17, 23, '#64748B');
    rect(4, 17, 7, 27, '#F59E0B');
    rect(12, 18, 14, 26, '#FACC15');
    ell(4, 22, 2.2, 3, '#F97316');
    line(18, 22, 24, 22, 2.5, '#475569');
  });

  // 8. wizard: 三本悬浮旋转奥术魔导书 + 紫电法环
  makeBack('wizard', (sp, _s, rect, ell) => {
    for (let a = 0; a < 32; a++) {
      const rad = (a / 32) * Math.PI * 2;
      ell(30 + Math.cos(rad) * 21, 22 + Math.sin(rad) * 16, 1.8, 1.8, a % 2 === 0 ? '#C084FC' : '#38BDF8');
    }
    // Flanking floating open spellbooks (symmetrical left/right)
    rect(4, 15, 15, 26, '#7E22CE');
    rect(5, 16, 9, 25, '#FEF9C3');
    rect(10, 16, 14, 25, '#E9D5FF');
    rect(4, 15, 15, 16, '#FACC15');
    // Top central grand spellbook
    for (let y = 3; y <= 13; y++) {
      for (let x = 23; x <= 36; x++) {
        setPx(sp, x, y, hex(y === 3 || y === 13 ? '#FACC15' : x === 29 || x === 30 ? '#7E22CE' : '#FEF9C3'));
      }
    }
  });

  // 9. pharaoh: 黄金圣甲虫巨翼 + 太阳神辉
  makeBack('pharaoh', (_sp, _s, _r, ell, line) => {
    // 3 tiered Egyptian gold-turquoise feather rows
    line(25, 22, 3, 10, 5.5, '#D97706');
    line(25, 22, 4, 11, 3.2, '#FDE047');
    line(25, 25, 4, 20, 5, '#06B6D4');
    line(25, 25, 6, 20, 2.8, '#67E8F9');
    line(25, 28, 8, 29, 4.5, '#EAB308');
    line(25, 28, 10, 29, 2.4, '#FEF08A');
    // Top solar scarab gem
    ell(14, 14, 3, 2, '#22D3EE');
  });

  // 10. astro: 双喷口星际喷射翼 + 土星光环
  makeBack('astro', (_sp, _s, rect, ell, line) => {
    // Tilted Saturn orbital ring sweeping across back
    for (let i = 0; i < 40; i++) {
      const ang = (i / 40) * Math.PI * 2;
      const rx = 30 + Math.cos(ang) * 26;
      const ry = 24 + Math.sin(ang) * 8 + Math.cos(ang) * 6;
      if (rx <= 30) ell(rx, ry, 1.8, 1.8, i % 3 === 0 ? '#A5F3FC' : '#C084FC');
    }
    // White-cobalt twin space wing boosters
    line(25, 24, 6, 13, 6, '#E2E8F0');
    line(25, 24, 8, 14, 3.5, '#38BDF8');
    rect(8, 18, 14, 28, '#94A3B8');
    ell(11, 32, 3.5, 4.5, '#22D3EE');
    ell(11, 31, 2, 2.5, '#FFFFFF');
  });

  // 11. mecha: 自由高达型六片蓝红光束浮游翼
  makeBack('mecha', (_sp, _s, _r, _e, line) => {
    // 3 sharp angled Gundam Hi-MAT funnel blades per side
    line(26, 23, 2, 4, 4.8, '#1D4ED8');
    line(26, 23, 3, 5, 2.4, '#38BDF8');
    line(26, 25, 2, 16, 4.5, '#0F172A');
    line(26, 25, 3, 16, 2.5, '#F43F5E');
    line(26, 27, 5, 29, 4.2, '#1E3A8A');
    line(26, 27, 6, 29, 2.2, '#22D3EE');
    // Glowing beam tips
    line(6, 7, 2, 4, 2.2, '#FFFFFF');
    line(6, 16, 2, 16, 2.2, '#FDA4AF');
  });

  // 12. caishen: 背后巨型「日进斗金」聚宝盆 + 飞舞金元宝环
  makeBack('caishen', (_sp, _s, rect, ell) => {
    // Giant ancient golden coin wheel rim
    for (let a = 0; a < 36; a++) {
      const rad = (a / 36) * Math.PI * 2;
      ell(30 + Math.cos(rad) * 21, 22 + Math.sin(rad) * 17, 2.8, 2.8, '#EAB308');
      ell(30 + Math.cos(rad) * 21, 22 + Math.sin(rad) * 17, 1.5, 1.5, '#FEF08A');
    }
    // Flanking floating golden ingots
    rect(4, 14, 15, 21, '#F59E0B');
    rect(6, 15, 13, 19, '#FDE047');
    ell(9.5, 14, 3.5, 2.5, '#FFFBEB');
    // Flanking red-gold lucky coins
    ell(9, 31, 5, 5, '#DC2626');
    ell(9, 31, 3.2, 3.2, '#FDE047');
    rect(8, 30, 10, 32, '#991B1B');
  });

  // 13. kungfu: 金红太极八卦阵 + 双截棍气浪龙影
  makeBack('kungfu', (sp, _s, _r, ell, line) => {
    // Bold crimson-gold Bagua martial wheel
    for (let a = 0; a < 40; a++) {
      const rad = (a / 40) * Math.PI * 2;
      const x = Math.round(30 + Math.cos(rad) * 20);
      const y = Math.round(22 + Math.sin(rad) * 18);
      setPx(sp, x, y, hex('#F59E0B'));
      setPx(sp, x, y + 1, hex('#EF4444'));
    }
    // Swirling golden chi-dragon arcs flanking shoulders
    line(24, 32, 6, 18, 5, '#F97316');
    line(6, 18, 10, 6, 4.5, '#FACC15');
    line(24, 32, 8, 18, 2.5, '#FEF08A');
    ell(10, 6, 4, 3, '#FFFBEB');
  });

  // 14. dj: 悬浮赛博音响墙 + 霓虹均衡器光翼
  makeBack('dj', (_sp, _s, rect, ell) => {
    // Twin floating speaker towers
    rect(4, 12, 16, 33, '#1E1B4B');
    rect(5, 13, 15, 32, '#312E81');
    // Subwoofer cones
    ell(10, 19, 4.5, 4.5, '#0F172A');
    ell(10, 19, 2.4, 2.4, '#22D3EE');
    ell(10, 28, 4, 4, '#0F172A');
    ell(10, 28, 2.2, 2.2, '#F472B6');
    // Neon equalizer bars shooting up above speaker
    rect(5, 5, 7, 11, '#22D3EE');
    rect(9, 2, 11, 11, '#F472B6');
    rect(13, 7, 15, 11, '#A855F7');
  });

  // 15. thor: 阿斯加德绯红战袍 + 双雷电光翼
  makeBack('thor', (_sp, _s, rect, _e, line) => {
    // Crimson Asgardian cape
    for (let y = 14; y <= 40; y++) {
      const spread = Math.round(9 + ((y - 14) / 26) * 10);
      rect(29 - spread, y, 29, y, y % 5 === 0 ? '#991B1B' : '#DC2626');
    }
    // Twin crackling lightning wings shooting upward
    line(24, 20, 12, 12, 4.2, '#38BDF8');
    line(12, 12, 16, 8, 3.8, '#E0F2FE');
    line(16, 8, 3, 3, 4.2, '#67E8F9');
    line(24, 25, 7, 23, 3.8, '#38BDF8');
    line(7, 23, 2, 17, 3.2, '#FFFFFF');
  });

  // 16. dino: 燃火霸王龙骨刺背鳍 + 巨型烈焰龙尾
  makeBack('dino', (sp, _s, _r, ell, line) => {
    // Twin flaming dorsal spines rising from shoulders
    line(22, 24, 7, 7, 5.5, '#F97316');
    line(22, 24, 8, 9, 3.0, '#FEF08A');
    line(23, 28, 4, 18, 5, '#EF4444');
    line(23, 28, 6, 19, 2.8, '#FDE047');
    // Big fiery sweeping dragon tail to the right side (asymmetric flair!)
    for (let i = 0; i <= 22; i++) {
      const t = i / 22;
      const tx = Math.round(32 + t * 24);
      const ty = Math.round(35 - Math.sin(t * Math.PI * 0.85) * 10);
      const r = Math.max(2, Math.round(5.5 * (1 - t * 0.6)));
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy <= r * r) {
            setPx(sp, tx + dx, ty + dy, hex(t > 0.72 ? '#FEF08A' : dy < 0 ? '#FB923C' : '#DC2626'));
          }
        }
      }
    }
    ell(10, 34, 4, 3, '#EF4444');
  });

  // 17. neko_astro: 粉蓝星云猫耳光环 + 双星尾
  makeBack('neko_astro', (_sp, _s, _r, ell, line) => {
    // Giant pastel pink-cyan circular nebula halo
    for (let a = 0; a < 40; a++) {
      const rad = (a / 40) * Math.PI * 2;
      ell(30 + Math.cos(rad) * 20, 23 + Math.sin(rad) * 16, 2.3, 2.3, a % 2 === 0 ? '#F472B6' : '#67E8F9');
    }
    // Giant glowing cat ears atop the halo!
    line(18, 12, 10, 3, 4.5, '#F472B6');
    line(10, 3, 12, 16, 4.0, '#F472B6');
    line(16, 12, 11, 6, 2.5, '#FBCFE8');
    // Twin starry cat tails curling at bottom
    line(24, 34, 6, 36, 4, '#F472B6');
    line(6, 36, 3, 28, 3.5, '#A5F3FC');
    ell(3, 27, 3, 3, '#FEF08A');
  });

  // 18. reaper: 撕裂幽冥黑紫骨翼 + 悬浮魂火
  makeBack('reaper', (_sp, _s, _r, ell, line) => {
    // Skeletal bone frame wings
    line(25, 22, 4, 6, 3.5, '#CBD5E1');
    line(4, 6, 2, 18, 2.8, '#94A3B8');
    // Tattered dark-violet spectral plumes hanging down
    line(24, 24, 6, 15, 5, '#581C87');
    line(22, 26, 4, 25, 4.5, '#7E22CE');
    line(20, 29, 9, 35, 4, '#6B21A8');
    line(16, 22, 6, 14, 2.2, '#C084FC');
    // Floating cyan soul lantern wisp near wingtip
    ell(7, 34, 3.5, 4.5, '#22D3EE');
    ell(7, 33, 2, 2.5, '#ECFEFF');
  });

  // 19. abyss_dragon: 巨型黑金翠玉真龙双翼 + 盘龙尾
  makeBack('abyss_dragon', (_sp, _s, _r, ell, line) => {
    // Armored obsidian-gold dragon wing bones
    line(26, 25, 3, 4, 4.5, '#1E293B');
    line(26, 25, 4, 5, 2.2, '#FACC15');
    // Emerald jade glowing wing membrane
    for (let x = 5; x <= 25; x++) {
      const topY = Math.round(7 + ((x - 5) / 20) * 16);
      const botY = Math.round(25 + ((x - 5) / 20) * 8);
      for (let y = topY; y <= botY; y++) {
        ell(x, y, 0.9, 0.9, y > botY - 4 ? '#34D399' : '#065F46');
      }
    }
    line(25, 26, 4, 18, 2.5, '#F59E0B');
    line(25, 28, 9, 32, 2.5, '#10B981');
    ell(12, 19, 3, 2, '#A7F3D0');
  });

  // 20. cosmos_god: 神圣星云银河大光翼 + 星宿环
  makeBack('cosmos_god', (_sp, _s, _r, ell, line) => {
    // Divine outer galaxy ring
    for (let a = 0; a < 44; a++) {
      const rad = (a / 44) * Math.PI * 2;
      ell(30 + Math.cos(rad) * 24, 22 + Math.sin(rad) * 18, 2.2, 2.2, a % 3 === 0 ? '#FEF08A' : a % 3 === 1 ? '#38BDF8' : '#E879F9');
    }
    // 4 luminous cosmic-nebula wings
    line(25, 22, 2, 5, 6, '#818CF8');
    line(25, 22, 4, 7, 3.5, '#FEF08A');
    line(25, 26, 2, 22, 5.5, '#C084FC');
    line(25, 26, 5, 22, 3.0, '#FFFFFF');
    line(25, 30, 8, 36, 4.5, '#38BDF8');
    // Constellation star nodes
    ell(8, 10, 2.2, 2.2, '#FFFFFF');
    ell(7, 23, 2.2, 2.2, '#FEF08A');
  });

  // ==================== 4 Bespoke Tier-1 / Tier-3 Accent Sprites ====================

  // A) asc_head_bandana (28x12): 热血红头带 + 飘带（原皮 / 功夫蛙 一阶！）
  const bandCore = createBlank('asc_head_bandana', 28, 12);
  for (let x = 5; x <= 22; x++) {
    for (let y = 3; y <= 6; y++) {
      setPx(bandCore, x, y, hex(y === 4 ? '#FF4D4F' : '#DC2626'));
    }
  }
  // Golden center emblem + fluttering right ribbon tails
  for (let x = 12; x <= 15; x++) setPx(bandCore, x, 4, hex('#FDE047'));
  for (let i = 0; i < 6; i++) {
    setPx(bandCore, 22 + i, 4 + Math.floor(i * 0.5), hex('#EF4444'));
    setPx(bandCore, 22 + i, 5 + Math.floor(i * 0.5), hex('#DC2626'));
    setPx(bandCore, 21 + i, 7 + Math.floor(i * 0.6), hex('#B91C1C'));
  }
  const bandOut = apply1pxOutline(bandCore, '#181425');
  bandOut.name = 'asc_head_bandana';
  out.push(bandOut);

  // B) asc_head_pheasant (46x24): 齐天大圣紫金冠双雉鸡尾长翎（悟空 一阶！）
  const pheasCore = createBlank('asc_head_pheasant', 46, 24);
  for (let side of [-1, 1]) {
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const px = Math.round(23 + side * (3 + t * 18));
      const py = Math.round(18 - Math.sin(t * Math.PI * 0.85) * 14 - t * 2);
      const col = i % 3 === 0 ? '#FDE047' : i % 3 === 1 ? '#F97316' : '#DC2626';
      setPx(pheasCore, px, py, hex(col));
      setPx(pheasCore, px, py + 1, hex(col));
      if (t > 0.75) setPx(pheasCore, px, py - 1, hex('#FFFBEB'));
    }
  }
  // Golden headband crown gem
  for (let x = 19; x <= 26; x++) {
    setPx(pheasCore, x, 18, hex('#FDE047'));
    setPx(pheasCore, x, 19, hex('#D97706'));
  }
  setPx(pheasCore, 22, 17, hex('#FF4D4F'));
  setPx(pheasCore, 23, 17, hex('#FF4D4F'));
  const pheasOut = apply1pxOutline(pheasCore, '#181425');
  pheasOut.name = 'asc_head_pheasant';
  out.push(pheasOut);

  // C) asc_aura_sigil (48x20): 1/2/3阶足底发光神纹法阵（白色高光，运行时按英雄主题色着色）
  const sigil = createBlank('asc_aura_sigil', 48, 20);
  for (let y = 0; y < 20; y++) {
    for (let x = 0; x < 48; x++) {
      const nx = (x - 23.5) / 21.5;
      const ny = (y - 9.5) / 7.8;
      const r = Math.hypot(nx, ny);
      const ang = Math.atan2(ny, nx);
      const isOuter = Math.abs(r - 0.92) < 0.09;
      const isInner = Math.abs(r - 0.6) < 0.08;
      const isRune = r > 0.62 && r < 0.88 && Math.abs(Math.sin(ang * 6)) > 0.86;
      if (isOuter || isInner) setPx(sigil, x, y, [255, 255, 255, 235]);
      else if (isRune) setPx(sigil, x, y, [255, 255, 255, 190]);
      else if (r < 0.52) setPx(sigil, x, y, [255, 255, 255, 42]);
    }
  }
  out.push(sigil);

  // D) asc_god_wheel (54x54): 三阶「五重战神」背后悬浮六芒神格光轮（白色高光，运行时按主题色着色）
  const wheel = createBlank('asc_god_wheel', 54, 54);
  for (let y = 0; y < 54; y++) {
    for (let x = 0; x < 54; x++) {
      const dx = x - 26.5;
      const dy = y - 26.5;
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      if (Math.abs(r - 22.5) < 1.8) {
        setPx(wheel, x, y, [255, 255, 255, 240]);
      } else if (Math.abs(r - 16.5) < 1.2) {
        setPx(wheel, x, y, [255, 255, 255, 165]);
      } else if (r >= 16 && r <= 24 && Math.abs(Math.cos(ang * 3)) > 0.94) {
        setPx(wheel, x, y, [255, 255, 255, 250]);
      } else if (r >= 22 && r <= 26.2 && Math.abs(Math.cos(ang * 6)) > 0.93) {
        setPx(wheel, x, y, [255, 255, 255, 230]);
      }
    }
  }
  out.push(wheel);

  return out;
}

function main() {
  const root = process.cwd();
  const rawDir = path.join(root, 'raw-art');
  const outDir = path.join(root, 'public', 'assets');
  fs.mkdirSync(outDir, { recursive: true });

  const allSprites: RawSprite[] = [];

  // All 11 Authentic Naiwa Heroes (4 Expressive Frames _0.._3 Each = 44 Hero Frames!)
  const chromaSpecs: { file: string; key: string; w: number; h: number; fallbackFrom?: string }[] = [
    { file: 'hero_basic.png', key: 'hero_basic', w: 48, h: 52 },
    { file: 'hero_angel.png', key: 'hero_angel', w: 54, h: 56, fallbackFrom: 'hero_basic.png' },
    { file: 'hero_devil.png', key: 'hero_devil', w: 56, h: 56, fallbackFrom: 'hero_basic.png' },
    { file: 'hero_wukong.png', key: 'hero_wukong', w: 56, h: 58, fallbackFrom: 'hero_basic.png' },
    { file: 'hero_chef.png', key: 'hero_chef', w: 54, h: 58, fallbackFrom: 'hero_basic.png' },
    { file: 'hero_agent.png', key: 'hero_agent', w: 50, h: 54, fallbackFrom: 'hero_basic.png' },
    { file: 'hero_pirate.png', key: 'hero_pirate', w: 54, h: 56, fallbackFrom: 'hero_basic.png' },
    { file: 'hero_wizard.png', key: 'hero_wizard', w: 54, h: 58, fallbackFrom: 'hero_basic.png' },
    { file: 'hero_pharaoh.png', key: 'hero_pharaoh', w: 54, h: 58, fallbackFrom: 'hero_basic.png' },
    { file: 'hero_astro.png', key: 'hero_astro', w: 54, h: 56, fallbackFrom: 'hero_basic.png' },
    { file: 'hero_mecha.png', key: 'hero_mecha', w: 58, h: 58, fallbackFrom: 'hero_basic.png' },
    // v5.0 9 Brand-New Authentic 16-bit Pixel Naiwa Heroes (Unified height & framing with original 11!)
    { file: 'hero_caishen.png', key: 'hero_caishen', w: 54, h: 56, fallbackFrom: 'hero_basic.png' },
    { file: 'hero_kungfu.png', key: 'hero_kungfu', w: 52, h: 54, fallbackFrom: 'hero_basic.png' },
    { file: 'hero_dj.png', key: 'hero_dj', w: 54, h: 56, fallbackFrom: 'hero_basic.png' },
    { file: 'hero_thor.png', key: 'hero_thor', w: 56, h: 56, fallbackFrom: 'hero_mecha.png' },
    { file: 'hero_dino.png', key: 'hero_dino', w: 54, h: 56, fallbackFrom: 'hero_devil.png' },
    { file: 'hero_neko_astro.png', key: 'hero_neko_astro', w: 54, h: 56, fallbackFrom: 'hero_astro.png' },
    { file: 'hero_reaper.png', key: 'hero_reaper', w: 56, h: 56, fallbackFrom: 'hero_wizard.png' },
    { file: 'hero_abyss_dragon.png', key: 'hero_abyss_dragon', w: 56, h: 58, fallbackFrom: 'hero_devil.png' },
    { file: 'hero_cosmos_god.png', key: 'hero_cosmos_god', w: 56, h: 58, fallbackFrom: 'hero_angel.png' }
  ];

  for (const spec of chromaSpecs) {
    let p = path.join(rawDir, spec.file);
    if (!fs.existsSync(p) && spec.fallbackFrom) {
      p = path.join(rawDir, spec.fallbackFrom);
    }
    if (fs.existsSync(p)) {
      const frames = processChromaPng(p, spec.key, spec.w, spec.h);
      allSprites.push(...frames);
    }
  }

  allSprites.push(...buildAllNaiwaVillains(rawDir));
  allSprites.push(...buildPixelProjectiles());
  allSprites.push(...buildPropsAndUi());
  allSprites.push(...buildEvolvingTierIcons());
  allSprites.push(...buildPixelUiIcons());
  allSprites.push(...buildHeroAscensionVisuals());
  allSprites.push(...buildPixelBitmapFont());
  allSprites.push(...buildRoadTiles());

  // v4.4: 5 Swappable Classic Naiwa Meme Ultimates — TRUE 4-Frame Animated Pixel GIFs (ult_<id>_0..3 + ult_<id> alias)!
  allSprites.push(...buildAuthenticMemeUltGifs(rawDir));

  const { png, manifest } = packAtlas(allSprites);
  // Alias `ult_<id>` -> `ult_<id>_0` with 0 extra texture pixels so static buttons & animated GIFs share one manifest!
  for (const memeKey of ['ult_laugh', 'ult_boxing', 'ult_glance', 'ult_stare', 'ult_rare_beam', 'ult_naishi', 'ult_naishu']) {
    if (manifest.frames[`${memeKey}_0`]) {
      manifest.frames[memeKey] = manifest.frames[`${memeKey}_0`];
    }
  }
  const pngPath = path.join(outDir, 'combat_atlas.png');
  const jsonPath = path.join(outDir, 'combat_atlas.json');
  const buf = PNG.sync.write(png, { deflateLevel: 9, deflateStrategy: 0, filterType: 0 });
  fs.writeFileSync(pngPath, buf);
  fs.writeFileSync(jsonPath, JSON.stringify(manifest, null, 2), 'utf-8');

  console.log(
    `✅ [PixelAtlasBuilder] Packed ${allSprites.length} crisp pixel sprites into ${pngPath} (${(
      buf.length / 1024
    ).toFixed(1)} KB, ${buf.length} bytes, 2048x2048, 2px extruded, ${MASTER_PALETTE_HEX.length}-color Master Palette)`
  );
}

main();
