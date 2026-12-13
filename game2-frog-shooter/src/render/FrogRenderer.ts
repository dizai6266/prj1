import { BossArchetype, GateKind, HeroId, MonsterId, RoadTheme } from '../types';

export interface RenderGate {
  x: number;
  w: number;
  kind: GateKind;
  value: number;
  shootable: boolean;
  shotProgress: number;
  shotsPerStep: number;
  heroType?: HeroId;
  label: string;
  collected: boolean;
  hitFlash: number;
  getDisplayText: () => string;
}

export interface RenderGatePair {
  y: number;
  gates: [RenderGate, RenderGate];
}

export interface RenderBarrel {
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  isTrial: boolean;
  rewardLabel: string;
  hitFlash: number;
}

export interface RenderMonster {
  id: number;
  type: MonsterId;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  radius: number;
  hitFlash: number;
  burnTimer: number;
}

export interface RenderBoss {
  id: number;
  name: string;
  type: BossArchetype;
  color: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  radius: number;
  hitFlash: number;
  burnTimer: number;
}

export interface RenderBullet {
  kind: HeroId;
  isSpread?: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export class FrogRendererClass {
  public readonly ROAD_LEFT = 50;
  public readonly ROAD_RIGHT = 400;
  public readonly ROAD_WIDTH = 350;
  public readonly ROAD_CENTER = 225;

  public drawBackground(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    scrollY: number,
    theme: RoadTheme,
    bossActive = false,
    squadY = 670
  ): void {
    // Outer water / lava / river strips
    ctx.fillStyle = theme.water;
    ctx.fillRect(0, 0, w, h);

    const tileH = 130;
    const offset = scrollY % tileH;
    for (let y = -tileH + offset; y < h + tileH; y += tileH) {
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.ellipse(22, y + 35, 13, 20, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#51cf66';
      ctx.beginPath();
      ctx.arc(20, y + 85, 13, 0.25, Math.PI * 1.9);
      ctx.lineTo(20, y + 85);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.ellipse(w - 22, y + 95, 12, 18, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#69db7c';
      ctx.beginPath();
      ctx.arc(w - 20, y + 40, 12, 1.2, Math.PI * 2.85);
      ctx.lineTo(w - 20, y + 40);
      ctx.fill();
    }

    // Riverbanks
    ctx.fillStyle = theme.grass;
    ctx.fillRect(this.ROAD_LEFT - 14, 0, 14, h);
    ctx.fillRect(this.ROAD_RIGHT, 0, 14, h);

    // Left & Right dual choice road lanes
    ctx.fillStyle = theme.road;
    ctx.fillRect(this.ROAD_LEFT, 0, this.ROAD_WIDTH / 2, h);
    ctx.fillStyle = theme.laneAlt;
    ctx.fillRect(this.ROAD_CENTER, 0, this.ROAD_WIDTH / 2, h);

    // Road shoulder curbs
    const curbH = 44;
    const curbOff = scrollY % (curbH * 2);
    for (let cy = -curbH * 2 + curbOff; cy < h + curbH; cy += curbH) {
      const isAlt = Math.floor((cy - curbOff) / curbH) % 2 === 0;
      ctx.fillStyle = isAlt ? '#f8f9fa' : '#fcc419';
      ctx.fillRect(this.ROAD_LEFT - 5, cy, 5, curbH);
      ctx.fillRect(this.ROAD_RIGHT, cy, 5, curbH);
    }

    // Lane chevrons
    const chevStep = 140;
    const chevOff = scrollY % chevStep;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (let gy = -chevStep + chevOff; gy < h + chevStep; gy += chevStep) {
      const lx = this.ROAD_LEFT + this.ROAD_WIDTH * 0.25;
      const rx = this.ROAD_LEFT + this.ROAD_WIDTH * 0.75;
      ctx.beginPath();
      ctx.moveTo(lx - 22, gy + 14);
      ctx.lineTo(lx, gy);
      ctx.lineTo(lx + 22, gy + 14);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(rx - 22, gy + 14);
      ctx.lineTo(rx, gy);
      ctx.lineTo(rx + 22, gy + 14);
      ctx.stroke();
    }

    // Center lane divider
    ctx.strokeStyle = 'rgba(255, 243, 191, 0.45)';
    ctx.lineWidth = 3;
    ctx.setLineDash([18, 16]);
    ctx.lineDashOffset = -scrollY;
    ctx.beginPath();
    ctx.moveTo(this.ROAD_CENTER, 0);
    ctx.lineTo(this.ROAD_CENTER, h);
    ctx.stroke();
    ctx.setLineDash([]);

    // Boss defense warning line near squadY so player clearly feels the TTK race!
    if (bossActive) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 77, 79, 0.6)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(this.ROAD_LEFT + 6, squadY - 22);
      ctx.lineTo(this.ROAD_RIGHT - 6, squadY - 22);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255, 107, 107, 0.78)';
      ctx.font = 'bold 10px "PingFang SC", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('⚠️ 防线临界区', this.ROAD_RIGHT - 10, squadY - 27);
      ctx.restore();
    }
  }

  public drawNaiwaFrog(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    heroType: HeroId,
    time: number,
    scale = 1,
    recoil = 0
  ): void {
    const hop = Math.sin(time * 9 + x * 0.1) * 2.2;

    ctx.save();
    ctx.translate(x, y + hop + recoil * 4);
    const squashX = 1 + recoil * 0.12;
    const squashY = 1 - recoil * 0.12;
    ctx.scale(scale * squashX, scale * squashY);

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 15, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Back costume layer
    if (heroType === 'angel') {
      const flap = Math.sin(time * 14) * 0.22;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 1.2;
      ctx.save();
      ctx.translate(-13, -1);
      ctx.rotate(-0.25 + flap);
      ctx.beginPath();
      ctx.ellipse(-7, 0, 10, 5.5, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-5, 5, 7, 4, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(13, -1);
      ctx.rotate(0.25 - flap);
      ctx.beginPath();
      ctx.ellipse(7, 0, 10, 5.5, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(5, 5, 7, 4, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (heroType === 'devil') {
      const bFlap = Math.sin(time * 15) * 0.25;
      ctx.fillStyle = '#4c1d4b';
      ctx.save();
      ctx.translate(-12, -2);
      ctx.rotate(-0.2 + bFlap);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-12, -9, -18, -1);
      ctx.quadraticCurveTo(-12, 2, -13, 7);
      ctx.quadraticCurveTo(-6, 4, 0, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(12, -2);
      ctx.rotate(0.2 - bFlap);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(12, -9, 18, -1);
      ctx.quadraticCurveTo(12, 2, 13, 7);
      ctx.quadraticCurveTo(6, 4, 0, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (heroType === 'wizard') {
      ctx.fillStyle = '#70249e';
      ctx.beginPath();
      ctx.moveTo(-12, -3);
      ctx.lineTo(-18, 14);
      ctx.quadraticCurveTo(0, 18, 18, 14);
      ctx.lineTo(12, -3);
      ctx.closePath();
      ctx.fill();
    }

    // Feet
    ctx.fillStyle = '#5eb329';
    ctx.beginPath();
    ctx.ellipse(-10, 13, 6, 3.5, -0.2, 0, Math.PI * 2);
    ctx.ellipse(10, 13, 6, 3.5, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Chubby body
    const bodyColor = heroType === 'devil' ? '#7bc93e' : '#82db46';
    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = '#2b580c';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.ellipse(0, 2, 15.5, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Creamy belly
    ctx.fillStyle = '#fff9db';
    ctx.beginPath();
    ctx.ellipse(0, 5, 11, 8.8, 0, 0, Math.PI * 2);
    ctx.fill();

    if (heroType === 'agent') {
      ctx.fillStyle = '#1a1d24';
      ctx.beginPath();
      ctx.ellipse(0, 4, 15.2, 11.8, 0, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-6, -2);
      ctx.lineTo(6, -2);
      ctx.lineTo(0, 11);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fa5252';
      ctx.beginPath();
      ctx.moveTo(-2, -1);
      ctx.lineTo(2, -1);
      ctx.lineTo(2.6, 8);
      ctx.lineTo(0, 11.5);
      ctx.lineTo(-2.6, 8);
      ctx.closePath();
      ctx.fill();
    }

    // Cheeks
    ctx.fillStyle = 'rgba(255, 107, 107, 0.65)';
    ctx.beginPath();
    ctx.ellipse(-10.5, -1, 3.3, 2.1, 0, 0, Math.PI * 2);
    ctx.ellipse(10.5, -1, 3.3, 2.1, 0, 0, Math.PI * 2);
    ctx.fill();

    // Mouth
    ctx.strokeStyle = '#2b580c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    if (heroType === 'devil') {
      ctx.arc(0, -1.5, 5.5, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(-2.5, 3);
      ctx.lineTo(-1, 0.5);
      ctx.moveTo(4, 0);
      ctx.lineTo(2.5, 3);
      ctx.lineTo(1, 0.5);
      ctx.fill();
    } else if (heroType === 'agent') {
      ctx.moveTo(-3.5, 0.5);
      ctx.quadraticCurveTo(1, 2, 4.5, -0.8);
      ctx.stroke();
    } else {
      ctx.arc(0, -2, 4.8, 0.2, Math.PI - 0.2);
      ctx.stroke();
      if (heroType === 'basic' || heroType === 'wizard') {
        ctx.fillStyle = '#ff8787';
        ctx.beginPath();
        ctx.arc(1.5, 2.5, 2.2, 0, Math.PI);
        ctx.fill();
      }
    }

    // Bulging frog eyes
    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = '#2b580c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(-7, -10.5, 6.2, 0, Math.PI * 2);
    ctx.arc(7, -10.5, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-7, -10.5, 4.8, 0, Math.PI * 2);
    ctx.arc(7, -10.5, 4.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = heroType === 'devil' ? '#c92a2a' : '#1a1d20';
    ctx.beginPath();
    ctx.arc(-6, -10.8, 2.3, 0, Math.PI * 2);
    ctx.arc(6.2, -10.2, 2.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-6.8, -11.8, 0.9, 0, Math.PI * 2);
    ctx.arc(5.4, -11.2, 0.9, 0, Math.PI * 2);
    ctx.fill();

    // Headgear & props
    if (heroType === 'basic') {
      ctx.strokeStyle = '#2f9e44';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.quadraticCurveTo(1, -17, 0, -19);
      ctx.stroke();
      ctx.fillStyle = '#69db7c';
      ctx.beginPath();
      ctx.ellipse(-3.5, -19, 3.8, 2, -0.4, 0, Math.PI * 2);
      ctx.ellipse(3.5, -19, 3.8, 2, 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (heroType === 'angel') {
      const haloY = -20 + Math.sin(time * 6) * 1.5;
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 2.6;
      ctx.shadowColor = '#ffd43b';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.ellipse(0, haloY, 9.5, 3.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
    } else if (heroType === 'devil') {
      ctx.fillStyle = '#e03131';
      ctx.strokeStyle = '#7a0812';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-10, -14);
      ctx.quadraticCurveTo(-16, -22, -9, -24);
      ctx.quadraticCurveTo(-11, -18, -6, -15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(10, -14);
      ctx.quadraticCurveTo(16, -22, 9, -24);
      ctx.quadraticCurveTo(11, -18, 6, -15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#ff4d4f';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(15, 10);
      ctx.lineTo(15, -12);
      ctx.moveTo(11, -8);
      ctx.lineTo(11, -14);
      ctx.moveTo(19, -8);
      ctx.lineTo(19, -14);
      ctx.moveTo(11, -8);
      ctx.lineTo(19, -8);
      ctx.stroke();
    } else if (heroType === 'agent') {
      ctx.fillStyle = '#111317';
      ctx.strokeStyle = '#495057';
      ctx.lineWidth = 1.2;
      roundRectPath(ctx, -14, -14.5, 12.5, 7.5, 2);
      ctx.fill();
      ctx.stroke();
      roundRectPath(ctx, 1.5, -14.5, 12.5, 7.5, 2);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-1.5, -11.5);
      ctx.lineTo(1.5, -11.5);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-11, -8.5);
      ctx.lineTo(-7, -13);
      ctx.moveTo(4.5, -8.5);
      ctx.lineTo(8.5, -13);
      ctx.stroke();
    } else if (heroType === 'wizard') {
      ctx.save();
      ctx.translate(0, -14);
      ctx.rotate(0.14);
      ctx.fillStyle = '#5f3dc4';
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7048e8';
      ctx.beginPath();
      ctx.moveTo(-9.5, -0.5);
      ctx.quadraticCurveTo(-2, -14, 7, -19);
      ctx.quadraticCurveTo(5, -10, 9.5, -0.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd43b';
      ctx.fillRect(-8.5, -3, 17, 2.5);
      ctx.restore();

      ctx.strokeStyle = '#9c6644';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(15, 11);
      ctx.lineTo(16, -9);
      ctx.stroke();
      ctx.fillStyle = '#da77f2';
      ctx.shadowColor = '#da77f2';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(16, -11, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    ctx.restore();
  }

  public drawGatePair(ctx: CanvasRenderingContext2D, gatePair: RenderGatePair, time: number): void {
    for (const g of gatePair.gates) {
      if (!g.collected) {
        this.drawSingleGate(ctx, g, gatePair.y, time);
      }
    }
  }

  private drawSingleGate(ctx: CanvasRenderingContext2D, g: RenderGate, y: number, time: number): void {
    const x = g.x;
    const w = g.w;
    const h = 72;
    const top = y - h / 2;

    const isHero = g.kind === 'hero_unlocked';
    const isPositive = isHero || g.value >= 0;

    const mainColor = isHero ? '#be4bdb' : isPositive ? '#12b886' : '#fa5252';
    const borderColor = isHero ? '#ffe066' : isPositive ? '#63e6be' : '#ffa8a8';
    const bgAlpha = isHero
      ? 'rgba(156, 54, 181, 0.50)'
      : isPositive
        ? 'rgba(18, 184, 134, 0.44)'
        : 'rgba(240, 62, 62, 0.48)';

    ctx.save();
    if (g.hitFlash > 0) {
      ctx.translate(0, -2);
    }

    roundRectPath(ctx, x + 5, top, w - 10, h, 10);
    ctx.fillStyle = g.hitFlash > 0 ? 'rgba(255, 255, 255, 0.65)' : bgAlpha;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = borderColor;
    ctx.stroke();

    const scanY = top + ((time * 45) % (h - 14)) + 7;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(x + 8, scanY, w - 16, 4);

    ctx.fillStyle = mainColor;
    roundRectPath(ctx, x + 1, top - 4, 8, h + 8, 4);
    ctx.fill();
    roundRectPath(ctx, x + w - 9, top - 4, 8, h + 8, 4);
    ctx.fill();

    const headerText = g.shootable
      ? `🎯 射击升值 (${g.shotProgress}/${g.shotsPerStep})`
      : isHero
        ? '✨ 已解锁百变池'
        : '⚡ 战术抉择';
    ctx.fillStyle = 'rgba(10, 18, 28, 0.84)';
    roundRectPath(ctx, x + 14, top - 9, w - 28, 17, 8);
    ctx.fill();
    ctx.fillStyle = isHero ? '#ffe066' : '#e6fcf5';
    ctx.font = 'bold 10px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(headerText, x + w / 2, top - 0.5);

    if (isHero && g.heroType) {
      this.drawNaiwaFrog(ctx, x + 34, y + 4, g.heroType, time, 0.72, 0);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 12px "PingFang SC", sans-serif';
      ctx.textAlign = 'left';
      ctx.shadowColor = 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = 4;
      ctx.fillText('召唤助战!', x + 56, y - 6);
      ctx.fillStyle = '#ffe066';
      ctx.font = '900 14px "PingFang SC", sans-serif';
      ctx.fillText(g.label, x + 56, y + 12);
      ctx.shadowBlur = 0;
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 19px "PingFang SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = 4;
      ctx.fillText(g.getDisplayText(), x + w / 2, y + 1);
      ctx.shadowBlur = 0;
    }

    if (g.shootable) {
      const barW = w - 34;
      const barX = x + 17;
      const barY = top + h - 11;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      roundRectPath(ctx, barX, barY, barW, 6, 3);
      ctx.fill();
      const pct = Math.min(1, g.shotProgress / Math.max(1, g.shotsPerStep));
      ctx.fillStyle = '#ffd43b';
      roundRectPath(ctx, barX, barY, Math.max(4, barW * pct), 6, 3);
      ctx.fill();
    }

    ctx.restore();
  }

  public drawBarrel(ctx: CanvasRenderingContext2D, b: RenderBarrel, time: number): void {
    ctx.save();
    const shakeX = b.hitFlash > 0 ? (Math.random() - 0.5) * 4 : 0;
    ctx.translate(b.x + shakeX, b.y);

    // Shadow
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 24, 24, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trial barrels glow gold like rare treasure barrels!
    if (b.isTrial) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 7);
      ctx.strokeStyle = `rgba(255, 212, 59, ${0.4 + pulse * 0.45})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 30 + pulse * 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    const bw = 46;
    const bh = 48;
    roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, 11);
    ctx.fillStyle = b.hitFlash > 0 ? '#fff9db' : b.isTrial ? '#d97706' : '#b06d27';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = b.isTrial ? '#fde047' : '#5c3409';
    ctx.stroke();

    const roll = (time * 36) % 12;
    ctx.strokeStyle = 'rgba(65, 35, 5, 0.32)';
    ctx.lineWidth = 1.5;
    for (let ly = -16 + roll; ly < 20; ly += 12) {
      ctx.beginPath();
      ctx.moveTo(-bw / 2 + 4, ly);
      ctx.lineTo(bw / 2 - 4, ly);
      ctx.stroke();
    }

    ctx.fillStyle = b.isTrial ? '#fef08a' : '#495057';
    ctx.fillRect(-bw / 2, -15, bw, 5);
    ctx.fillRect(-bw / 2, 10, bw, 5);

    // Reward label pill
    const pillW = Math.max(72, b.rewardLabel.length * 11 + 14);
    ctx.fillStyle = b.isTrial ? 'rgba(88, 28, 135, 0.94)' : 'rgba(18, 28, 42, 0.92)';
    ctx.strokeStyle = b.isTrial ? '#fde047' : '#ffd43b';
    ctx.lineWidth = 1.8;
    roundRectPath(ctx, -pillW / 2, -47, pillW, 22, 11);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffe066';
    ctx.font = '900 11px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.rewardLabel, 0, -36);

    // Barrel HP number
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 17px "PingFang SC", sans-serif';
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 4;
    ctx.fillText(String(Math.ceil(b.hp)), 0, 0);
    ctx.shadowBlur = 0;

    ctx.restore();
  }

  public drawMonster(ctx: CanvasRenderingContext2D, m: RenderMonster, time: number): void {
    ctx.save();
    const wob = Math.sin(time * 10 + m.id) * 2;
    ctx.translate(m.x, m.y + wob);

    const r = m.radius;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.85, r * 0.9, r * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    const flash = m.hitFlash > 0;
    if (m.type === 'slime') {
      ctx.fillStyle = flash ? '#ffffff' : '#ff6b6b';
      ctx.strokeStyle = '#961e1e';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, r, Math.PI, 0);
      ctx.quadraticCurveTo(r + 2, r * 0.8, 0, r * 0.8);
      ctx.quadraticCurveTo(-r - 2, r * 0.8, -r, 0);
      ctx.fill();
      ctx.stroke();
    } else if (m.type === 'crab') {
      ctx.fillStyle = flash ? '#ffffff' : '#f76707';
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-r - 3, 3, 6, 0, Math.PI * 2);
      ctx.arc(r + 3, 3, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.1, r * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (m.type === 'shroom') {
      ctx.fillStyle = '#f8f0fc';
      roundRectPath(ctx, -r * 0.55, 0, r * 1.1, r * 0.85, 5);
      ctx.fill();
      ctx.fillStyle = flash ? '#ffffff' : '#9c36b5';
      ctx.beginPath();
      ctx.arc(0, 1, r * 1.08, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      if (!flash) {
        ctx.fillStyle = '#eebefa';
        ctx.beginPath();
        ctx.arc(-5, -6, 3, 0, Math.PI * 2);
        ctx.arc(6, -5, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = flash ? '#ffffff' : '#fab005';
      ctx.strokeStyle = '#5c3c00';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.95, r * 1.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#212529';
      ctx.beginPath();
      ctx.moveTo(-4, r * 0.6);
      ctx.lineTo(0, r + 6);
      ctx.lineTo(4, r * 0.6);
      ctx.fill();
    }

    // Angry eyes
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-5, -1, 3.6, 0, Math.PI * 2);
    ctx.arc(5, -1, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(-4.5, -0.5, 1.8, 0, Math.PI * 2);
    ctx.arc(4.5, -0.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#212529';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-8, -5);
    ctx.lineTo(-2, -3);
    ctx.moveTo(8, -5);
    ctx.lineTo(2, -3);
    ctx.stroke();

    if (m.burnTimer > 0) {
      ctx.fillStyle = '#ff922b';
      ctx.beginPath();
      ctx.arc(r * 0.7, -r * 0.7, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Always show crisp HP number & mini bar on armored guards or damaged monsters!
    if (m.hp < m.maxHp || m.type === 'crab') {
      const bw = 30;
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(-bw / 2, -r - 11, bw, 5);
      ctx.fillStyle = m.type === 'crab' ? '#ffa94d' : '#ff6b6b';
      ctx.fillRect(-bw / 2, -r - 11, bw * Math.max(0, m.hp / m.maxHp), 5);
    }

    ctx.restore();
  }

  public drawBoss(ctx: CanvasRenderingContext2D, boss: RenderBoss, time: number): void {
    ctx.save();
    const stomp = Math.abs(Math.sin(time * 5)) * 4;
    const shake = boss.hitFlash > 0 ? (Math.random() - 0.5) * 6 : 0;
    ctx.translate(boss.x + shake, boss.y - stomp);

    const r = boss.radius;

    ctx.strokeStyle = 'rgba(255, 77, 79, 0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.7, r * 1.15, r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.75, r * 1.05, r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();

    const flash = boss.hitFlash > 0;
    ctx.fillStyle = flash ? '#ffffff' : boss.color;
    ctx.strokeStyle = '#1a1d20';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffe066';
    ctx.beginPath();
    ctx.moveTo(-r * 0.75, -r * 0.4);
    ctx.quadraticCurveTo(-r * 1.25, -r * 0.95, -r * 0.85, -r * 1.05);
    ctx.lineTo(-r * 0.45, -r * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(r * 0.75, -r * 0.4);
    ctx.quadraticCurveTo(r * 1.25, -r * 0.95, r * 0.85, -r * 1.05);
    ctx.lineTo(r * 0.45, -r * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fcc419';
    ctx.strokeStyle = '#b86b00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-22, -r * 0.72);
    ctx.lineTo(-25, -r * 1.12);
    ctx.lineTo(-11, -r * 0.92);
    ctx.lineTo(0, -r * 1.2);
    ctx.lineTo(11, -r * 0.92);
    ctx.lineTo(25, -r * 1.12);
    ctx.lineTo(22, -r * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff3bf';
    ctx.beginPath();
    ctx.ellipse(-18, -8, 11, 8, 0.2, 0, Math.PI * 2);
    ctx.ellipse(18, -8, 11, 8, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e03131';
    ctx.beginPath();
    ctx.arc(-16, -7, 5, 0, Math.PI * 2);
    ctx.arc(16, -7, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2b090e';
    ctx.beginPath();
    ctx.ellipse(0, 18, 26, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (let fx = -18; fx <= 18; fx += 12) {
      ctx.beginPath();
      ctx.moveTo(fx - 4, 9);
      ctx.lineTo(fx, 18);
      ctx.lineTo(fx + 4, 9);
      ctx.fill();
    }

    ctx.restore();
  }

  public drawProjectile(ctx: CanvasRenderingContext2D, p: RenderBullet): void {
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.vx) {
      ctx.rotate(Math.atan2(p.vx, -p.vy));
    }

    if (p.kind === 'angel') {
      ctx.fillStyle = '#ffd43b';
      ctx.shadowColor = '#fcc419';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.quadraticCurveTo(5, -2, 0, 9);
      ctx.quadraticCurveTo(-5, -2, 0, -10);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-1, -7, 2, 11);
    } else if (p.kind === 'devil') {
      ctx.strokeStyle = '#ff4d4f';
      ctx.shadowColor = '#ff4d4f';
      ctx.shadowBlur = 8;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.lineTo(0, -12);
      ctx.moveTo(-6, -5);
      ctx.lineTo(-6, -12);
      ctx.moveTo(6, -5);
      ctx.lineTo(6, -12);
      ctx.moveTo(-6, -5);
      ctx.lineTo(6, -5);
      ctx.stroke();
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(-3.5, -10);
      ctx.lineTo(3.5, -10);
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'agent') {
      ctx.fillStyle = '#22b8cf';
      ctx.shadowColor = '#66d9e8';
      ctx.shadowBlur = 10;
      roundRectPath(ctx, -2.5, -18, 5, 34, 2.5);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-1, -15, 2, 28);
    } else if (p.kind === 'wizard') {
      ctx.fillStyle = '#be4bdb';
      ctx.shadowColor = '#e599f7';
      ctx.shadowBlur = 9;
      ctx.beginPath();
      ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8f0fc';
      ctx.beginPath();
      ctx.arc(-1.5, -1.5, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#94d82d';
      ctx.strokeStyle = '#2b580c';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, p.isSpread ? 5 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f4fce3';
      ctx.beginPath();
      ctx.arc(-1.3, -1.3, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.shadowBlur = 0;
    ctx.restore();
  }
}

export const FrogRenderer = new FrogRendererClass();
