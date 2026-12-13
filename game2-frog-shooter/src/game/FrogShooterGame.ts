import { SoundFX } from '../audio/SoundFX';
import { HERO_CONFIGS, HERO_ORDER } from '../config/heroes.config';
import { MONSTER_SPECS } from '../config/monsters.config';
import { getStageConfig } from '../config/stages.config';
import { UPGRADE_CONFIGS } from '../config/upgrades.config';
import {
  FrogRenderer,
  RenderBarrel,
  RenderBoss,
  RenderBullet,
  RenderGate,
  RenderMonster
} from '../render/FrogRenderer';
import { Viewport } from '../render/Viewport';
import { estimateSquadSingleDps } from '../sim/balanceSimulator';
import { GameStore } from '../store/GameStore';
import {
  BalanceTuners,
  BarrelRewardSpec,
  GateSpec,
  HeroId,
  MonsterGroupItem,
  TimelineEvent,
  UpgradeId
} from '../types';

interface FrogUnit {
  type: HeroId;
  offsetX: number;
  offsetY: number;
  fireTimer: number;
  recoil: number;
  skillTimer: number;
}

interface ActiveGate extends RenderGate {
  lane: 0 | 1;
  maxValue: number;
  stepValue: number;
}

interface ActiveBarrel extends RenderBarrel {
  reward: BarrelRewardSpec;
}

interface ActiveMonster extends RenderMonster {
  speed: number;
  coins: number;
}

interface ActiveBoss extends RenderBoss {
  targetY: number;
  speed: number;
  vx: number;
  summonTimer: number;
  attackTimer: number;
}

interface ActiveBullet extends RenderBullet {
  dmg: number;
  pierce: number;
  isCrit: boolean;
  hitIds: Record<number, boolean>;
  radius: number;
}

const MAX_VISIBLE_FROGS = 18;
const SQUAD_SLOTS = [
  { x: 0, y: 0 },
  { x: -24, y: 8 },
  { x: 24, y: 8 },
  { x: -14, y: -22 },
  { x: 14, y: -22 },
  { x: -44, y: 16 },
  { x: 44, y: 16 },
  { x: 0, y: 24 },
  { x: -34, y: -14 },
  { x: 34, y: -14 },
  { x: -22, y: 32 },
  { x: 22, y: 32 },
  { x: 0, y: -38 },
  { x: -46, y: -4 },
  { x: 46, y: -4 },
  { x: -42, y: 38 },
  { x: 42, y: 38 },
  { x: 0, y: 44 }
];

export class FrogShooterGame {
  private readonly viewport = new Viewport();
  private canvas!: HTMLCanvasElement;
  private ctx!: CanvasRenderingContext2D;

  private mode: 'lobby' | 'playing' | 'paused_ad' | 'result' = 'lobby';
  private time = 0;
  private scrollY = 0;
  private readonly roadSpeed = 136;

  private stageIdx = 1;
  private stageTimer = 0;
  private stageDuration = 36;
  private timelineEvents: TimelineEvent[] = [];
  private nextEventIdx = 0;

  private bossSpawned = false;
  private hasAdAirdrop = false;
  private revivedThisRun = false;
  private lastEarnedCoins = 0;
  private trialHeroUsed: HeroId | null = null;

  private runCoins = 0;
  private runKills = 0;
  private maxSquadCount = 1;

  private squadX = FrogRenderer.ROAD_CENTER;
  private targetX = FrogRenderer.ROAD_CENTER;
  private frogs: FrogUnit[] = [];
  private totalFrogCount = 1;
  private shieldCharges = 0;
  private shieldPulseAnim = 0;
  private invulnTimer = 0;

  private runAtkMult = 1.0;
  private runRateMult = 1.0;
  private spreadLevel = 0;
  private critBonus = 0;

  private bullets: ActiveBullet[] = [];
  private laserBeams: { x1: number; y1: number; x2: number; y2: number; life: number; color: string }[] = [];
  private lightningArcs: { points: { x: number; y: number }[]; life: number }[] = [];
  private aoeRings: { x: number; y: number; r: number; maxR: number; life: number; maxLife: number; color: string }[] = [];
  private gatePairs: { y: number; gates: [ActiveGate, ActiveGate] }[] = [];
  private barrels: ActiveBarrel[] = [];
  private monsters: ActiveMonster[] = [];
  private boss: ActiveBoss | null = null;
  private bossProjectiles: { x: number; y: number; vx: number; vy: number; r: number }[] = [];
  private coinDrops: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
  private particles: { x: number; y: number; vx: number; vy: number; r: number; color: string; life: number; maxLife: number }[] = [];
  private floatTexts: { x: number; y: number; text: string; color: string; size: number; life: number; maxLife: number }[] = [];

  private nextEntityId = 1;
  private screenShake = 0;
  private lastRafTs = 0;
  private toastTimer: number | null = null;

  private input = { left: false, right: false, dragging: false, lastClientX: 0 };
  private previewCanvases: { ctx: CanvasRenderingContext2D; heroId: HeroId }[] = [];

  public tuners: BalanceTuners = {
    monsterHpMult: 1.0,
    bossHpMult: 1.0,
    playerDmgMult: 1.0,
    gateStepMult: 1.0,
    gameSpeed: 1.0
  };

  private el<T extends HTMLElement>(id: string): T {
    return document.getElementById(id) as T;
  }

  public init(): void {
    this.canvas = this.el<HTMLCanvasElement>('game-canvas');
    const context = this.canvas.getContext('2d');
    if (!context) return;
    this.ctx = context;

    GameStore.load();
    SoundFX.setMuted(GameStore.state.muted);
    this.el('btn-mute').textContent = GameStore.state.muted ? '🔇' : '🔊';

    this.viewport.resize(this.canvas, this.ctx);
    window.addEventListener('resize', () => this.viewport.resize(this.canvas, this.ctx));
    if (typeof ResizeObserver !== 'undefined' && this.canvas.parentElement) {
      new ResizeObserver(() => this.viewport.resize(this.canvas, this.ctx)).observe(this.canvas.parentElement);
    }

    this.bindEvents();
    this.refreshLobbyUI();
    requestAnimationFrame((ts) => this.frame(ts));
  }

  private showToast(msg: string): void {
    const toast = this.el('toast-msg');
    toast.textContent = msg;
    toast.classList.remove('hidden');
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => toast.classList.add('hidden'), 1900);
  }

  private laneCenterX(lane: 0 | 1): number {
    return lane === 0
      ? FrogRenderer.ROAD_LEFT + FrogRenderer.ROAD_WIDTH * 0.25
      : FrogRenderer.ROAD_LEFT + FrogRenderer.ROAD_WIDTH * 0.75;
  }

  private getCurrentLiveDps(): number {
    const simFrogs = this.frogs.map((f) => ({
      type: f.type,
      offsetX: f.offsetX,
      fireTimer: f.fireTimer,
      skillTimer: f.skillTimer
    }));
    const raw = estimateSquadSingleDps(
      simFrogs,
      this.totalFrogCount,
      GameStore.state,
      this.runAtkMult * this.tuners.playerDmgMult,
      this.runRateMult,
      this.spreadLevel,
      this.critBonus
    );
    return Math.max(1, raw);
  }

  private rebuildSquadOffsets(): void {
    const prio: Record<HeroId, number> = { agent: 5, wizard: 5, devil: 4, angel: 3, basic: 1 };
    this.frogs.sort((a, b) => prio[b.type] - prio[a.type]);
    for (let i = 0; i < this.frogs.length; i++) {
      const sl = SQUAD_SLOTS[i % SQUAD_SLOTS.length];
      this.frogs[i].offsetX = sl.x;
      this.frogs[i].offsetY = sl.y;
    }
  }

  private addFrogToSquad(heroType: HeroId, count = 1, silent = false): void {
    for (let i = 0; i < count; i++) {
      this.totalFrogCount++;
      if (this.frogs.length < MAX_VISIBLE_FROGS) {
        this.frogs.push({
          type: heroType,
          offsetX: 0,
          offsetY: 0,
          fireTimer: Math.random() * 0.24,
          recoil: 0,
          skillTimer: heroType === 'angel' ? 2.5 : 0
        });
      } else if (heroType !== 'basic') {
        for (let j = this.frogs.length - 1; j >= 0; j--) {
          if (this.frogs[j].type === 'basic') {
            this.frogs[j].type = heroType;
            this.frogs[j].skillTimer = heroType === 'angel' ? 1.8 : 0;
            break;
          }
        }
      }
    }

    if (heroType === 'angel') {
      this.shieldCharges = Math.min(2, this.shieldCharges + 1);
      this.shieldPulseAnim = 1.0;
    }
    if (this.totalFrogCount > this.maxSquadCount) {
      this.maxSquadCount = this.totalFrogCount;
    }
    this.rebuildSquadOffsets();
    if (!silent) {
      this.spawnBurstParticles(this.squadX, this.viewport.squadY, HERO_CONFIGS[heroType].color, 14);
    }
    this.updateHud();
  }

  private removeFrogsFromSquad(count = 1): void {
    for (let i = 0; i < count; i++) {
      if (this.totalFrogCount <= 0) break;
      this.totalFrogCount--;
      if (this.totalFrogCount < this.frogs.length) {
        let removedIdx = this.frogs.length - 1;
        for (let j = this.frogs.length - 1; j >= 0; j--) {
          if (this.frogs[j].type === 'basic') {
            removedIdx = j;
            break;
          }
        }
        const lost = this.frogs.splice(removedIdx, 1)[0];
        this.spawnBurstParticles(
          this.squadX + lost.offsetX,
          this.viewport.squadY + lost.offsetY,
          '#94d82d',
          10
        );
      }
    }
    this.rebuildSquadOffsets();
    this.updateHud();

    if (this.totalFrogCount <= 0) {
      this.triggerRunEnd(false, '蛙群被冲散啦！');
    }
  }

  private damageSquadOneHit(hitX?: number, hitY?: number): void {
    if (this.invulnTimer > 0) return;
    const sqY = this.viewport.squadY;
    if (this.shieldCharges > 0) {
      this.shieldCharges--;
      this.invulnTimer = 0.45;
      this.shieldPulseAnim = 1.0;
      SoundFX.playShieldPulse();
      this.addFloatText(this.squadX, sqY - 38, '✨圣盾抵挡!', '#ffe066', 16);
      this.aoeRings.push({
        x: this.squadX,
        y: sqY,
        r: 20,
        maxR: 102,
        life: 0.32,
        maxLife: 0.32,
        color: '#ffd43b'
      });
      this.renderBuffChips();
      return;
    }
    this.invulnTimer = 0.38;
    this.screenShake = 7;
    SoundFX.playFrogLost();
    this.addFloatText(hitX ?? this.squadX, (hitY ?? sqY) - 24, '蛙蛙 -1', '#ff6b6b', 15);
    this.removeFrogsFromSquad(1);
  }

  public startRun(): void {
    SoundFX.init();
    SoundFX.playClick();
    this.viewport.resize(this.canvas, this.ctx);

    const stgNum = GameStore.state.selectedStage || 1;
    const cfg = getStageConfig(stgNum);

    this.mode = 'playing';
    this.stageIdx = stgNum;
    this.stageTimer = 0;
    this.stageDuration = cfg.duration;
    this.timelineEvents = cfg.timeline.slice().sort((a, b) => a.time - b.time);
    this.nextEventIdx = 0;

    this.bossSpawned = false;
    this.revivedThisRun = false;
    this.trialHeroUsed = null;

    this.runCoins = 0;
    this.runKills = 0;
    this.maxSquadCount = 0;
    this.squadX = FrogRenderer.ROAD_CENTER;
    this.targetX = FrogRenderer.ROAD_CENTER;

    this.frogs = [];
    this.totalFrogCount = 0;
    this.shieldCharges = 0;
    this.shieldPulseAnim = 0;
    this.invulnTimer = 0;

    this.runAtkMult = 1.0;
    this.runRateMult = this.hasAdAirdrop ? 1.25 : 1.0;
    this.spreadLevel = 0;
    this.critBonus = 0;

    this.bullets = [];
    this.laserBeams = [];
    this.lightningArcs = [];
    this.aoeRings = [];
    this.gatePairs = [];
    this.barrels = [];
    this.monsters = [];
    this.boss = null;
    this.bossProjectiles = [];
    this.coinDrops = [];
    this.particles = [];
    this.floatTexts = [];

    const startingHeroes = GameStore.getStartingSquad(this.hasAdAirdrop);
    this.hasAdAirdrop = false;
    this.refreshAirdropButton();
    for (const hid of startingHeroes) {
      this.addFrogToSquad(hid, 1, true);
    }

    this.el('lobby-screen').classList.add('hidden');
    this.el('result-modal').classList.add('hidden');
    this.el('boss-hud').classList.add('hidden');
    this.el('boss-warning').classList.add('hidden');
    this.el('hud-overlay').classList.remove('hidden');
    this.el('btn-home').classList.remove('hidden');

    this.el('hud-stage-name').textContent = `第 ${stgNum} 关`;
    this.renderBuffChips();
    this.updateHud();
  }

  private createActiveGate(lane: 0 | 1, spec: GateSpec): ActiveGate {
    const x = lane === 0 ? FrogRenderer.ROAD_LEFT : FrogRenderer.ROAD_CENTER;
    const w = FrogRenderer.ROAD_WIDTH / 2;
    let resolvedHero: HeroId | undefined;
    let label = '';

    if (spec.kind === 'hero_unlocked') {
      resolvedHero = GameStore.resolveSummonGateHero(spec.preferredHero);
      label = HERO_CONFIGS[resolvedHero].name;
    }

    const steps = Math.max(1, Math.round((spec.shotsPerStep ?? 4) * this.tuners.gateStepMult));

    const gate: ActiveGate = {
      lane,
      x,
      w,
      kind: spec.kind,
      value: spec.value,
      shootable: Boolean(spec.shootable),
      shotProgress: 0,
      shotsPerStep: steps,
      stepValue: spec.stepValue ?? 1,
      maxValue: spec.maxValue ?? 99,
      heroType: resolvedHero,
      label,
      collected: false,
      hitFlash: 0,
      getDisplayText: () => {
        const sign = gate.value > 0 ? '+' : '';
        if (gate.kind === 'add_frog') return `🐸蛙蛙 ${sign}${gate.value}`;
        if (gate.kind === 'mult_frog') return `🐸人数 ×${gate.value}`;
        if (gate.kind === 'rate') return `⚡攻速 ${sign}${gate.value}%`;
        if (gate.kind === 'atk') return `💥火力 ${sign}${gate.value}%`;
        if (gate.kind === 'spread') return '🔥散射 +1道';
        if (gate.kind === 'crit') return `🎯暴击 +${gate.value}%`;
        return gate.label;
      }
    };
    return gate;
  }

  private spawnMonsterGroup(group: MonsterGroupItem, startYOffset = 0): void {
    const stg = getStageConfig(this.stageIdx);
    const spec = MONSTER_SPECS[group.type];
    const rawHp = group.exactHpEach ?? Math.round(spec.baseHp * stg.hpScale);
    const finalHp = Math.max(1, Math.round(rawHp * this.tuners.monsterHpMult));
    const cx = this.laneCenterX(group.lane);

    for (let i = 0; i < group.count; i++) {
      const spread = group.count > 1 ? ((i % 3) - 1) * (group.spreadX ?? 28) : 0;
      const x = Math.max(
        FrogRenderer.ROAD_LEFT + 22,
        Math.min(FrogRenderer.ROAD_RIGHT - 22, cx + spread)
      );
      this.monsters.push({
        id: this.nextEntityId++,
        type: group.type,
        x,
        y: -32 - startYOffset - i * (group.spacingY ?? 28),
        hp: finalHp,
        maxHp: finalHp,
        speed: spec.speed,
        radius: spec.radius,
        coins: spec.coins,
        hitFlash: 0,
        burnTimer: 0
      });
    }
  }

  private executeTimelineEvent(ev: TimelineEvent): void {
    if (ev.type === 'monsters') {
      for (const g of ev.groups) {
        this.spawnMonsterGroup(g);
      }
    } else if (ev.type === 'gate_pair') {
      this.gatePairs.push({
        y: -52,
        gates: [this.createActiveGate(0, ev.left), this.createActiveGate(1, ev.right)]
      });
    } else if (ev.type === 'barrel') {
      const hp = Math.max(10, Math.round(ev.barrel.hp * this.tuners.monsterHpMult));
      let isTrial = Boolean(ev.barrel.isTrial);
      let rewardLabel = ev.barrel.reward.label || '🎁神秘补给';

      if (ev.barrel.reward.type === 'trial_hero') {
        const hid = ev.barrel.reward.heroId;
        if (GameStore.state.heroes[hid]?.unlocked) {
          isTrial = false;
          rewardLabel = `🎭召唤:${HERO_CONFIGS[hid].name}`;
        }
      } else if (ev.barrel.reward.type === 'unlocked_hero') {
        const hid = GameStore.resolveSummonGateHero(ev.barrel.reward.preferredHero);
        rewardLabel = `🎭召唤:${HERO_CONFIGS[hid].name}`;
      }

      this.barrels.push({
        x: this.laneCenterX(ev.barrel.lane),
        y: -55,
        radius: 25,
        hp,
        maxHp: hp,
        isTrial,
        reward: ev.barrel.reward,
        rewardLabel,
        hitFlash: 0
      });

      if (ev.guards) {
        for (const g of ev.guards) {
          this.spawnMonsterGroup(g, -28);
        }
      }
    }
  }

  private spawnStageBoss(): void {
    const stg = getStageConfig(this.stageIdx);
    this.bossSpawned = true;
    SoundFX.playBossWarning();

    const warn = this.el('boss-warning');
    warn.classList.remove('hidden');
    window.setTimeout(() => warn.classList.add('hidden'), 1850);

    const bossHp = Math.max(100, Math.round(stg.boss.hp * this.tuners.bossHpMult));
    this.boss = {
      id: this.nextEntityId++,
      name: stg.boss.name,
      type: stg.boss.type,
      color: stg.boss.color,
      x: FrogRenderer.ROAD_CENTER,
      y: -85,
      targetY: 155,
      hp: bossHp,
      maxHp: bossHp,
      speed: stg.boss.speed,
      radius: 56,
      vx: 62,
      hitFlash: 0,
      burnTimer: 0,
      summonTimer: stg.boss.summonInterval,
      attackTimer: stg.boss.attackInterval
    };

    this.el('boss-name').textContent = stg.boss.name;
    this.el('boss-hud').classList.remove('hidden');
    this.updateHud();
  }

  private getFrogDamage(heroType: HeroId): number {
    const base = GameStore.getBaseDamage();
    const hMult = GameStore.getHeroDamageMult(heroType);
    const overloadMult =
      this.totalFrogCount > MAX_VISIBLE_FROGS ? 1 + (this.totalFrogCount - MAX_VISIBLE_FROGS) * 0.07 : 1.0;
    return base * hMult * this.runAtkMult * overloadMult * this.tuners.playerDmgMult;
  }

  private fireFrogWeapon(frog: FrogUnit): void {
    const fx = this.squadX + frog.offsetX;
    const fy = this.viewport.squadY + frog.offsetY - 14;
    const dmg = this.getFrogDamage(frog.type);
    const cfg = HERO_CONFIGS[frog.type];
    frog.recoil = 1.0;
    SoundFX.playShoot(frog.type);

    if (frog.type === 'angel') {
      for (const ang of [-0.21, 0, 0.21]) {
        const spd = 560;
        this.bullets.push({
          kind: 'angel',
          x: fx,
          y: fy,
          vx: Math.sin(ang) * spd,
          vy: -Math.cos(ang) * spd,
          dmg,
          pierce: 1,
          isCrit: false,
          hitIds: {},
          radius: 6
        });
      }
    } else if (frog.type === 'devil') {
      this.bullets.push({
        kind: 'devil',
        x: fx,
        y: fy,
        vx: 0,
        vy: -540,
        dmg,
        pierce: cfg.pierce,
        isCrit: false,
        hitIds: {},
        radius: 9
      });
    } else if (frog.type === 'agent') {
      const cc = Math.min(0.95, (cfg.critChance ?? 0.48) + this.critBonus);
      const isCrit = Math.random() < cc;
      this.bullets.push({
        kind: 'agent',
        x: fx,
        y: fy,
        vx: 0,
        vy: -880,
        dmg: isCrit ? dmg * (cfg.critMult ?? 2.1) : dmg,
        pierce: cfg.pierce,
        isCrit,
        hitIds: {},
        radius: 6
      });
      this.laserBeams.push({
        x1: fx,
        y1: fy,
        x2: fx,
        y2: Math.max(30, fy - 430),
        life: 0.085,
        color: isCrit ? '#66d9e8' : 'rgba(34, 184, 207, 0.55)'
      });
    } else if (frog.type === 'wizard') {
      this.bullets.push({
        kind: 'wizard',
        x: fx,
        y: fy,
        vx: 0,
        vy: -520,
        dmg,
        pierce: 1,
        isCrit: false,
        hitIds: {},
        radius: 7
      });
    } else {
      const count = 1 + this.spreadLevel;
      const step = 0.14;
      const start = -((count - 1) * step) / 2;
      for (let i = 0; i < count; i++) {
        const ang = start + i * step;
        const spd = 610;
        const isCrit = this.critBonus > 0 && Math.random() < this.critBonus;
        this.bullets.push({
          kind: 'basic',
          isSpread: count > 1,
          x: fx,
          y: fy,
          vx: Math.sin(ang) * spd,
          vy: -Math.cos(ang) * spd,
          dmg: dmg * (count > 1 ? 0.76 : 1) * (isCrit ? 2.0 : 1),
          pierce: 1,
          isCrit,
          hitIds: {},
          radius: 5
        });
      }
    }
  }

  private damageTarget(
    target: ActiveMonster | ActiveBoss,
    dmg: number,
    isCrit: boolean,
    bulletKind: HeroId
  ): void {
    target.hp -= dmg;
    target.hitFlash = 0.085;
    if (!('targetY' in target) && target.y > 10) {
      target.y -= 3.2;
    }
    SoundFX.playHit();

    if (isCrit) {
      this.addFloatText(
        target.x + (Math.random() - 0.5) * 16,
        target.y - 18,
        `暴击 ${Math.round(dmg)}!`,
        '#66d9e8',
        15
      );
    } else if (Math.random() < 0.45 || dmg > 32) {
      const col = bulletKind === 'devil' ? '#ff8787' : bulletKind === 'wizard' ? '#e599f7' : '#ffffff';
      this.addFloatText(
        target.x + (Math.random() - 0.5) * 14,
        target.y - 14,
        String(Math.round(dmg)),
        col,
        12
      );
    }

    if (bulletKind === 'devil') {
      const rad = HERO_CONFIGS.devil.aoeRadius ?? 58;
      const aoeDmg = dmg * (HERO_CONFIGS.devil.aoeMult ?? 0.45);
      target.burnTimer = 2.2;
      this.aoeRings.push({
        x: target.x,
        y: target.y,
        r: 10,
        maxR: rad,
        life: 0.22,
        maxLife: 0.22,
        color: '#ff6b6b'
      });
      for (const m of this.monsters) {
        if (m.id !== target.id && m.hp > 0) {
          if ((m.x - target.x) ** 2 + (m.y - target.y) ** 2 <= rad * rad) {
            m.hp -= aoeDmg;
            m.hitFlash = 0.08;
            m.burnTimer = 2.0;
          }
        }
      }
    } else if (bulletKind === 'wizard') {
      this.triggerChainLightning(target, dmg * (HERO_CONFIGS.wizard.chainMult ?? 0.68));
    }
  }

  private triggerChainLightning(origin: ActiveMonster | ActiveBoss, arcDmg: number): void {
    const candidates: (ActiveMonster | ActiveBoss)[] = [];
    for (const m of this.monsters) {
      if (m.hp > 0 && m.id !== origin.id) candidates.push(m);
    }
    if (this.boss && this.boss.hp > 0 && this.boss.id !== origin.id) {
      candidates.push(this.boss);
    }

    let curr: ActiveMonster | ActiveBoss = origin;
    const visited: Record<number, boolean> = { [curr.id]: true };
    const points = [{ x: curr.x, y: curr.y }];
    const maxJumps = HERO_CONFIGS.wizard.chainTargets ?? 3;

    for (let j = 0; j < maxJumps; j++) {
      let best: ActiveMonster | ActiveBoss | null = null;
      let bestDist = 145 * 145;
      for (const cand of candidates) {
        if (visited[cand.id] || cand.hp <= 0) continue;
        const d2 = (cand.x - curr.x) ** 2 + (cand.y - curr.y) ** 2;
        if (d2 < bestDist) {
          bestDist = d2;
          best = cand;
        }
      }
      if (!best) break;
      visited[best.id] = true;
      best.hp -= arcDmg;
      best.hitFlash = 0.09;
      points.push({ x: best.x, y: best.y });
      curr = best;
    }

    if (points.length > 1) {
      SoundFX.playLightning();
      this.lightningArcs.push({ points, life: 0.14 });
    }
  }

  private applyGateReward(g: ActiveGate): void {
    g.collected = true;
    const isGood = g.kind === 'hero_unlocked' || g.value >= 0;
    SoundFX.playGateCollect(isGood);

    const cx = g.x + g.w / 2;
    const sqY = this.viewport.squadY;
    if (g.kind === 'hero_unlocked' && g.heroType) {
      this.addFrogToSquad(g.heroType, 1, false);
      this.addFloatText(cx, sqY - 45, `🎉 召唤 ${HERO_CONFIGS[g.heroType].name}!`, '#ffe066', 17);
    } else if (g.kind === 'add_frog') {
      if (g.value > 0) {
        this.addFrogToSquad('basic', g.value, false);
        this.addFloatText(cx, sqY - 42, `蛙蛙 +${g.value}!`, '#69db7c', 17);
      } else if (g.value < 0) {
        const loss = Math.min(this.totalFrogCount - 1, Math.abs(g.value));
        if (loss > 0) {
          this.removeFrogsFromSquad(loss);
          this.addFloatText(cx, sqY - 42, `蛙蛙 -${loss}`, '#ff6b6b', 17);
        } else {
          this.addFloatText(cx, sqY - 42, '险些减员!', '#ffa8a8', 15);
        }
      }
    } else if (g.kind === 'mult_frog') {
      const addN = Math.min(8, this.totalFrogCount * (g.value - 1));
      this.addFrogToSquad('basic', addN, false);
      this.addFloatText(cx, sqY - 45, `军团翻倍 +${addN}!`, '#69db7c', 18);
    } else if (g.kind === 'rate') {
      this.runRateMult = Math.max(0.55, this.runRateMult + g.value / 100);
      this.addFloatText(cx, sqY - 42, `攻速 ${g.value >= 0 ? '+' : ''}${g.value}%!`, '#ffd43b', 16);
    } else if (g.kind === 'atk') {
      this.runAtkMult = Math.max(0.6, this.runAtkMult + g.value / 100);
      this.addFloatText(cx, sqY - 42, `火力 ${g.value >= 0 ? '+' : ''}${g.value}%!`, '#ffa94d', 16);
    } else if (g.kind === 'spread') {
      this.spreadLevel = Math.min(3, this.spreadLevel + 1);
      this.addFloatText(cx, sqY - 45, '🔥 散射火力+1道!', '#ffe066', 17);
    } else if (g.kind === 'crit') {
      this.critBonus += g.value / 100;
      this.addFloatText(cx, sqY - 45, `🎯 暴击率 +${g.value}%!`, '#66d9e8', 17);
    }
    this.renderBuffChips();
    this.updateHud();
  }

  private grantBarrelReward(b: ActiveBarrel): void {
    SoundFX.playBarrelBreak();
    this.spawnBurstParticles(b.x, b.y, '#ffd43b', 18);
    this.spawnCoins(b.x, b.y, 6);

    const rw = b.reward;
    if (rw.type === 'trial_hero') {
      const hid = rw.heroId;
      if (!GameStore.state.heroes[hid]?.unlocked) {
        this.trialHeroUsed = hid;
        this.addFloatText(b.x, b.y - 16, `🎁 本局试用 ${HERO_CONFIGS[hid].name}!`, '#ffe066', 16);
      } else {
        this.addFloatText(b.x, b.y - 16, `🎭 召唤 ${HERO_CONFIGS[hid].name}!`, '#ffe066', 16);
      }
      this.addFrogToSquad(hid, 1, false);
    } else if (rw.type === 'unlocked_hero') {
      const hid = GameStore.resolveSummonGateHero(rw.preferredHero);
      this.addFrogToSquad(hid, 1, false);
      this.addFloatText(b.x, b.y - 16, `🎭 爆出 ${HERO_CONFIGS[hid].name}!`, '#ffe066', 16);
    } else if (rw.type === 'spread') {
      this.spreadLevel = Math.min(3, this.spreadLevel + 1);
      this.addFloatText(b.x, b.y - 16, '🔥 获得散射火力!', '#ffa94d', 16);
    } else if (rw.type === 'rate') {
      this.runRateMult += rw.value / 100;
      this.addFloatText(b.x, b.y - 16, `⚡ 攻速 +${rw.value}%!`, '#63e6be', 16);
    } else if (rw.type === 'atk') {
      this.runAtkMult += rw.value / 100;
      this.addFloatText(b.x, b.y - 16, `💥 火力 +${rw.value}%!`, '#ffa94d', 16);
    }
    this.renderBuffChips();
    this.updateHud();
  }

  private spawnCoins(x: number, y: number, amount: number): void {
    this.runCoins += amount;
    const drops = Math.min(4, Math.max(1, Math.round(amount / 2)));
    for (let i = 0; i < drops; i++) {
      this.coinDrops.push({
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 12,
        vx: (Math.random() - 0.5) * 70,
        vy: -50 - Math.random() * 45,
        life: 0.72
      });
    }
    SoundFX.playCoin();
    this.updateHud();
  }

  private spawnBurstParticles(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 140;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r: 2.5 + Math.random() * 3.5,
        color,
        life: 0.28 + Math.random() * 0.22,
        maxLife: 0.5
      });
    }
  }

  private addFloatText(x: number, y: number, text: string, color = '#fff', size = 13): void {
    if (this.floatTexts.length > 38) this.floatTexts.shift();
    this.floatTexts.push({ x, y, text, color, size, life: 0.68, maxLife: 0.68 });
  }

  private triggerRunEnd(isVictory: boolean, defeatReason?: string): void {
    if (this.mode !== 'playing') return;
    this.mode = 'result';

    const stg = getStageConfig(this.stageIdx);
    let bonus = 0;
    let isFirstClear = false;
    if (isVictory) {
      SoundFX.playVictory();
      bonus += stg.clearBonus;
      if (!GameStore.state.clearedStages[this.stageIdx]) {
        bonus += stg.firstBonus;
        isFirstClear = true;
        GameStore.state.clearedStages[this.stageIdx] = true;
      }
      if (GameStore.state.unlockedStage <= this.stageIdx) {
        GameStore.state.unlockedStage = this.stageIdx + 1;
      }
    } else {
      SoundFX.playDefeat();
    }

    const totalEarned = this.runCoins + bonus;
    this.lastEarnedCoins = totalEarned;
    GameStore.state.coins += totalEarned;
    GameStore.save();

    this.el('result-modal').classList.remove('hidden');
    const badge = this.el('result-badge');
    const title = this.el('result-title');
    const sub = this.el('result-subtitle');
    const btnRevive = this.el('btn-revive-ad');
    const btnNext = this.el<HTMLButtonElement>('btn-result-next');

    if (isVictory) {
      badge.className = 'result-badge victory';
      badge.textContent = '🎉 突击大捷！';
      title.textContent = `成功击败 ${stg.boss.name}`;
      if (this.trialHeroUsed && !GameStore.state.heroes[this.trialHeroUsed].unlocked) {
        const thName = HERO_CONFIGS[this.trialHeroUsed].name;
        sub.textContent = `试用的【${thName}】超猛！快去百变衣橱永久解锁它！`;
      } else {
        sub.textContent = isFirstClear ? `首通悬赏 + 通关奖励共 +${bonus} 金币！` : `含通关奖金 +${bonus} 金币！`;
      }
      btnRevive.classList.add('hidden');
      btnNext.textContent = '下一关 ▶';
      btnNext.onclick = () => {
        GameStore.state.selectedStage = this.stageIdx + 1;
        GameStore.save();
        this.startRun();
      };
    } else {
      badge.className = 'result-badge defeat';
      badge.textContent = '💔 差一点就赢了';
      const bossPct = this.boss ? Math.max(1, Math.round((this.boss.hp / this.boss.maxHp) * 100)) : 100;
      title.textContent = this.boss ? `大魔王仅剩 ${bossPct}% 血量！` : defeatReason || '防线被突破！';
      sub.textContent = '回【军团养成 / 百变衣橱】升1~2级，或看广告复活立刻反杀！';
      if (!this.revivedThisRun) {
        btnRevive.classList.remove('hidden');
      } else {
        btnRevive.classList.add('hidden');
      }
      btnNext.textContent = '🔄 再次挑战';
      btnNext.onclick = () => this.startRun();
    }

    this.el('res-kills').textContent = String(this.runKills);
    this.el('res-max-squad').textContent = `${this.maxSquadCount} 只`;
    this.el('res-coins').textContent = `🪙 ${totalEarned}`;
    this.el('res-triple-coins').textContent = `🪙 ${totalEarned * 3}`;
    this.el<HTMLButtonElement>('btn-ad-triple').disabled = false;
  }

  private returnToLobby(): void {
    SoundFX.playClick();
    this.mode = 'lobby';
    this.el('hud-overlay').classList.add('hidden');
    this.el('result-modal').classList.add('hidden');
    this.el('boss-hud').classList.add('hidden');
    this.el('boss-warning').classList.add('hidden');
    this.el('btn-home').classList.add('hidden');
    this.el('lobby-screen').classList.remove('hidden');
    this.refreshLobbyUI();
  }

  private updatePlaying(dt: number): void {
    const sqY = this.viewport.squadY;
    const logicH = this.viewport.logicH;

    this.scrollY += this.roadSpeed * dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.shieldPulseAnim > 0) this.shieldPulseAnim = Math.max(0, this.shieldPulseAnim - dt * 2.2);
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 28);

    const keySpeed = 330;
    if (this.input.left) this.targetX -= keySpeed * dt;
    if (this.input.right) this.targetX += keySpeed * dt;

    const minX = FrogRenderer.ROAD_LEFT + 44;
    const maxX = FrogRenderer.ROAD_RIGHT - 44;
    this.targetX = Math.max(minX, Math.min(maxX, this.targetX));
    this.squadX += (this.targetX - this.squadX) * Math.min(1, dt * 18);

    // Timeline Wave Spawning
    const stg = getStageConfig(this.stageIdx);
    if (!this.bossSpawned) {
      this.stageTimer += dt;
      while (
        this.nextEventIdx < this.timelineEvents.length &&
        this.stageTimer >= this.timelineEvents[this.nextEventIdx].time
      ) {
        this.executeTimelineEvent(this.timelineEvents[this.nextEventIdx++]);
      }
      if (this.stageTimer >= this.stageDuration) {
        this.stageTimer = this.stageDuration;
        this.spawnStageBoss();
      }
    }

    // Frogs auto-fire & Angel Shield
    const globalRate = GameStore.getFireRateMult() * this.runRateMult;
    for (const frog of this.frogs) {
      if (frog.recoil > 0) frog.recoil = Math.max(0, frog.recoil - dt * 6.5);
      frog.fireTimer -= dt * globalRate;
      const baseInt = HERO_CONFIGS[frog.type].fireInterval;
      if (frog.fireTimer <= 0) {
        this.fireFrogWeapon(frog);
        frog.fireTimer = baseInt;
      }

      if (frog.type === 'angel') {
        frog.skillTimer -= dt;
        if (frog.skillTimer <= 0) {
          frog.skillTimer = HERO_CONFIGS.angel.shieldCooldown ?? 7.0;
          if (this.shieldCharges < 2) {
            this.shieldCharges++;
            this.shieldPulseAnim = 1.0;
            SoundFX.playShieldPulse();
            this.addFloatText(this.squadX, sqY - 40, '✨天使圣光护盾!', '#ffe066', 14);
            this.aoeRings.push({
              x: this.squadX,
              y: sqY,
              r: 15,
              maxR: 88,
              life: 0.35,
              maxLife: 0.35,
              color: '#ffd43b'
            });
            this.renderBuffChips();
          }
        }
      }
    }

    // Bullet collisions: 1) Guard/Front Monsters -> 2) Barrels -> 3) Shootable Gates -> 4) Boss
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const bul = this.bullets[i];
      bul.x += bul.vx * dt;
      bul.y += bul.vy * dt;

      if (bul.y < -35 || bul.x < 10 || bul.x > this.viewport.logicW - 10) {
        this.bullets.splice(i, 1);
        continue;
      }

      let consumed = false;

      // 1) Monsters
      for (const mon of this.monsters) {
        if (mon.hp <= 0 || bul.hitIds[mon.id]) continue;
        const radSum = mon.radius + bul.radius;
        if ((bul.x - mon.x) ** 2 + (bul.y - mon.y) ** 2 <= radSum * radSum) {
          bul.hitIds[mon.id] = true;
          this.damageTarget(mon, bul.dmg, bul.isCrit, bul.kind);
          bul.pierce--;
          if (bul.pierce <= 0) {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) {
        this.bullets.splice(i, 1);
        continue;
      }

      // 2) Barrels
      for (let bi = this.barrels.length - 1; bi >= 0 && !consumed; bi--) {
        const bar = this.barrels[bi];
        const radSum = bar.radius + bul.radius;
        if ((bul.x - bar.x) ** 2 + (bul.y - bar.y) ** 2 <= radSum * radSum) {
          bar.hp -= bul.dmg;
          bar.hitFlash = 0.08;
          SoundFX.playHit();
          if (bar.hp <= 0) {
            this.grantBarrelReward(bar);
            this.barrels.splice(bi, 1);
          }
          bul.pierce--;
          if (bul.pierce <= 0) consumed = true;
        }
      }
      if (consumed) {
        this.bullets.splice(i, 1);
        continue;
      }

      // 3) Shootable Gates
      for (let gp = 0; gp < this.gatePairs.length && !consumed; gp++) {
        const pair = this.gatePairs[gp];
        if (Math.abs(bul.y - pair.y) < 32) {
          for (const gate of pair.gates) {
            if (!gate.collected && gate.shootable && bul.x >= gate.x && bul.x <= gate.x + gate.w) {
              gate.hitFlash = 0.08;
              gate.shotProgress++;
              if (gate.shotProgress >= gate.shotsPerStep) {
                gate.shotProgress = 0;
                if (gate.value < gate.maxValue) {
                  gate.value = Math.min(gate.maxValue, gate.value + gate.stepValue);
                  if (gate.kind === 'add_frog' && gate.value === 0) gate.value = 1;
                  SoundFX.playGateTick(gate.value);
                }
              }
              consumed = true;
              break;
            }
          }
        }
      }
      if (consumed) {
        this.bullets.splice(i, 1);
        continue;
      }

      // 4) Boss
      if (this.boss && this.boss.hp > 0 && !bul.hitIds[this.boss.id]) {
        const kRad = this.boss.radius + bul.radius;
        if ((bul.x - this.boss.x) ** 2 + (bul.y - this.boss.y) ** 2 <= kRad * kRad) {
          bul.hitIds[this.boss.id] = true;
          this.damageTarget(this.boss, bul.dmg, bul.isCrit, bul.kind);
          bul.pierce--;
          if (bul.pierce <= 0) {
            this.bullets.splice(i, 1);
          }
        }
      }
    }

    // Update Gates
    for (let gi = this.gatePairs.length - 1; gi >= 0; gi--) {
      const pair = this.gatePairs[gi];
      pair.y += 114 * dt;
      for (const g of pair.gates) {
        if (g.hitFlash > 0) g.hitFlash -= dt;
      }
      if (pair.y >= sqY - 18 && pair.y <= sqY + 24) {
        const chosenLane: 0 | 1 = this.squadX < FrogRenderer.ROAD_CENTER ? 0 : 1;
        const chosen = pair.gates[chosenLane];
        const other = pair.gates[1 - chosenLane];
        if (!chosen.collected && !other.collected) {
          other.collected = true;
          this.applyGateReward(chosen);
        }
      }
      if (pair.y > logicH + 60) this.gatePairs.splice(gi, 1);
    }

    // Update Barrels
    for (let bi = this.barrels.length - 1; bi >= 0; bi--) {
      const bar = this.barrels[bi];
      bar.y += 108 * dt;
      if (bar.hitFlash > 0) bar.hitFlash -= dt;
      if (bar.y > logicH + 60) this.barrels.splice(bi, 1);
    }

    // Update Monsters & Burn DOT
    const burnDps =
      GameStore.getBaseDamage() *
      (HERO_CONFIGS.devil.burnDpsMult ?? 0.55) *
      this.runAtkMult *
      this.tuners.playerDmgMult;

    for (let mi = this.monsters.length - 1; mi >= 0; mi--) {
      const m = this.monsters[mi];
      m.y += m.speed * dt;
      if (m.hitFlash > 0) m.hitFlash -= dt;
      if (m.burnTimer > 0) {
        m.burnTimer -= dt;
        m.hp -= burnDps * dt;
      }
      if (m.hp <= 0) {
        this.runKills++;
        this.spawnBurstParticles(m.x, m.y, '#ff8787', 9);
        this.spawnCoins(m.x, m.y, m.coins);
        this.monsters.splice(mi, 1);
        continue;
      }
      if (Math.abs(m.y - sqY) < m.radius + 20 && Math.abs(m.x - this.squadX) < m.radius + 42) {
        this.damageSquadOneHit(m.x, m.y);
        this.monsters.splice(mi, 1);
        continue;
      }
      if (m.y > logicH + 50) this.monsters.splice(mi, 1);
    }

    // Update Boss (Advancing DPS Race!)
    if (this.boss) {
      const b = this.boss;
      if (b.hitFlash > 0) b.hitFlash -= dt;
      if (b.burnTimer > 0) {
        b.burnTimer -= dt;
        b.hp -= burnDps * dt;
      }

      if (b.hp <= 0) {
        b.hp = 0;
        this.updateHud();
        this.spawnBurstParticles(b.x, b.y, '#ffd43b', 40);
        this.spawnCoins(b.x, b.y, 25 + this.stageIdx * 12);
        this.boss = null;
        this.triggerRunEnd(true);
        return;
      }

      if (b.y < b.targetY) {
        b.y += 95 * dt;
      } else {
        b.y += b.speed * dt;
        b.x += b.vx * dt;
        if (b.x < FrogRenderer.ROAD_LEFT + 68) {
          b.x = FrogRenderer.ROAD_LEFT + 68;
          b.vx = Math.abs(b.vx);
        } else if (b.x > FrogRenderer.ROAD_RIGHT - 68) {
          b.x = FrogRenderer.ROAD_RIGHT - 68;
          b.vx = -Math.abs(b.vx);
        }

        b.summonTimer -= dt;
        if (b.summonTimer <= 0) {
          b.summonTimer = stg.boss.summonInterval;
          const lane: 0 | 1 = Math.random() < 0.5 ? 0 : 1;
          this.spawnMonsterGroup({
            lane,
            type: stg.boss.summonType,
            count: 2,
            exactHpEach: stg.boss.summonHp
          });
          const n = this.monsters.length;
          if (n >= 2) {
            this.monsters[n - 1].y = b.y + 34;
            this.monsters[n - 2].y = b.y + 34;
          }
        }

        b.attackTimer -= dt;
        if (b.attackTimer <= 0) {
          b.attackTimer = stg.boss.attackInterval;
          const dx = this.squadX - b.x;
          const dy = sqY - b.y;
          const len = Math.hypot(dx, dy) || 1;
          this.bossProjectiles.push({
            x: b.x,
            y: b.y + 36,
            vx: (dx / len) * 235,
            vy: (dy / len) * 235,
            r: 8
          });
        }
      }

      if (b.y + b.radius >= sqY - 16) {
        this.screenShake = 12;
        this.triggerRunEnd(false, '大魔王碾碎了防线！');
        return;
      }
    }

    // Boss Projectiles
    for (let pi = this.bossProjectiles.length - 1; pi >= 0; pi--) {
      const bp = this.bossProjectiles[pi];
      bp.x += bp.vx * dt;
      bp.y += bp.vy * dt;
      if (Math.abs(bp.x - this.squadX) < 38 && Math.abs(bp.y - sqY) < 26) {
        this.damageSquadOneHit(bp.x, bp.y);
        this.bossProjectiles.splice(pi, 1);
        continue;
      }
      if (bp.y > logicH + 40 || bp.x < 0 || bp.x > 450) {
        this.bossProjectiles.splice(pi, 1);
      }
    }

    // FX cleanup
    for (let ci = this.coinDrops.length - 1; ci >= 0; ci--) {
      const c = this.coinDrops[ci];
      c.life -= dt;
      c.x += (this.squadX - c.x) * Math.min(1, dt * 8) + c.vx * dt * 0.3;
      c.y += (sqY - c.y) * Math.min(1, dt * 8) + c.vy * dt * 0.3;
      if (c.life <= 0) this.coinDrops.splice(ci, 1);
    }
    for (let li = this.laserBeams.length - 1; li >= 0; li--) {
      this.laserBeams[li].life -= dt;
      if (this.laserBeams[li].life <= 0) this.laserBeams.splice(li, 1);
    }
    for (let ai = this.lightningArcs.length - 1; ai >= 0; ai--) {
      this.lightningArcs[ai].life -= dt;
      if (this.lightningArcs[ai].life <= 0) this.lightningArcs.splice(ai, 1);
    }
    for (let ri = this.aoeRings.length - 1; ri >= 0; ri--) {
      const rg = this.aoeRings[ri];
      rg.life -= dt;
      rg.r = rg.maxR * (1 - rg.life / rg.maxLife);
      if (rg.life <= 0) this.aoeRings.splice(ri, 1);
    }
    for (let pi = this.particles.length - 1; pi >= 0; pi--) {
      const pt = this.particles[pi];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(pi, 1);
    }
    for (let fi = this.floatTexts.length - 1; fi >= 0; fi--) {
      const ft = this.floatTexts[fi];
      ft.y -= 36 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatTexts.splice(fi, 1);
    }

    this.updateHud();
  }

  private renderScene(): void {
    const ctx = this.ctx;
    const w = this.viewport.logicW;
    const h = this.viewport.logicH;
    const sqY = this.viewport.squadY;
    const stg = getStageConfig(this.stageIdx || GameStore.state.selectedStage || 1);

    ctx.save();
    if (this.screenShake > 0.2) {
      ctx.translate(
        (Math.random() - 0.5) * this.screenShake,
        (Math.random() - 0.5) * this.screenShake
      );
    }

    FrogRenderer.drawBackground(ctx, w, h, this.scrollY, stg.roadTheme, Boolean(this.boss), sqY);

    if (this.mode === 'lobby') {
      const previewSquad = GameStore.getStartingSquad(this.hasAdAirdrop);
      for (let i = 0; i < previewSquad.length; i++) {
        const sl = SQUAD_SLOTS[i % SQUAD_SLOTS.length];
        FrogRenderer.drawNaiwaFrog(
          ctx,
          FrogRenderer.ROAD_CENTER + sl.x,
          sqY - 40 + sl.y,
          previewSquad[i],
          this.time,
          1.05,
          0
        );
      }
      ctx.restore();
      return;
    }

    for (const gp of this.gatePairs) FrogRenderer.drawGatePair(ctx, gp, this.time);
    for (const bar of this.barrels) FrogRenderer.drawBarrel(ctx, bar, this.time);
    for (const mon of this.monsters) FrogRenderer.drawMonster(ctx, mon, this.time);
    if (this.boss) FrogRenderer.drawBoss(ctx, this.boss, this.time);

    // Boss fireballs
    for (const bp of this.bossProjectiles) {
      ctx.fillStyle = '#ff4d4f';
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, bp.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Laser rails
    for (const lb of this.laserBeams) {
      ctx.save();
      ctx.strokeStyle = lb.color;
      ctx.lineWidth = 3.5;
      ctx.globalAlpha = Math.max(0, lb.life / 0.085);
      ctx.beginPath();
      ctx.moveTo(lb.x1, lb.y1);
      ctx.lineTo(lb.x2, lb.y2);
      ctx.stroke();
      ctx.restore();
    }

    // Bullets
    for (const bul of this.bullets) FrogRenderer.drawProjectile(ctx, bul);

    // Chain lightning
    for (const arc of this.lightningArcs) {
      ctx.save();
      ctx.strokeStyle = '#e599f7';
      ctx.shadowColor = '#be4bdb';
      ctx.shadowBlur = 8;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      for (let k = 0; k < arc.points.length; k++) {
        const p = arc.points[k];
        if (k === 0) ctx.moveTo(p.x, p.y);
        else {
          const midX = (arc.points[k - 1].x + p.x) / 2 + (Math.random() - 0.5) * 14;
          const midY = (arc.points[k - 1].y + p.y) / 2 + (Math.random() - 0.5) * 14;
          ctx.lineTo(midX, midY);
          ctx.lineTo(p.x, p.y);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // AoE rings
    for (const rg of this.aoeRings) {
      ctx.save();
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = 3;
      ctx.globalAlpha = Math.max(0, rg.life / rg.maxLife);
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Coins
    for (const c of this.coinDrops) {
      ctx.fillStyle = '#ffd43b';
      ctx.strokeStyle = '#e67700';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Holy Shield Dome around squad
    if (this.shieldCharges > 0) {
      ctx.save();
      const pulse = 1 + Math.sin(this.time * 6) * 0.04 + this.shieldPulseAnim * 0.12;
      ctx.strokeStyle = 'rgba(255, 212, 59, 0.85)';
      ctx.fillStyle = 'rgba(255, 236, 153, 0.14)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(this.squadX, sqY + 4, 54 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Draw Naiwa Squad (back-to-front by offsetY)
    const drawOrder = this.frogs.slice().sort((a, b) => a.offsetY - b.offsetY);
    for (const f of drawOrder) {
      FrogRenderer.drawNaiwaFrog(
        ctx,
        this.squadX + f.offsetX,
        sqY + f.offsetY,
        f.type,
        this.time,
        0.92,
        f.recoil
      );
    }

    // Particles
    for (const pt of this.particles) {
      ctx.save();
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Crisp Floating Damage & Buff Texts
    for (const ft of this.floatTexts) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.font = `900 ${ft.size}px "PingFang SC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    ctx.restore();
  }

  private updateHud(): void {
    this.el('hud-coins').textContent = String(GameStore.state.coins + this.runCoins);
    this.el('hud-squad-count').textContent = String(this.totalFrogCount);
    const pct = Math.min(100, (this.stageTimer / Math.max(1, this.stageDuration)) * 100);
    this.el('hud-progress-fill').style.width = `${pct}%`;

    const liveDps = this.getCurrentLiveDps();
    this.el('hud-wave-text').textContent = this.boss ? `🔥秒伤 ${liveDps}` : `秒伤 ${liveDps}/s`;

    if (this.boss) {
      this.el('boss-hp-text').textContent = `${Math.max(0, Math.ceil(this.boss.hp))} / ${this.boss.maxHp}`;
      this.el('boss-hp-fill').style.width = `${Math.max(0, (this.boss.hp / this.boss.maxHp) * 100)}%`;
    }

    this.updateDesignerTelemetry();
  }

  private renderBuffChips(): void {
    const chips: string[] = [];
    if (this.shieldCharges > 0) chips.push(`✨圣盾×${this.shieldCharges}`);
    if (this.spreadLevel > 0) chips.push(`🔥散射+${this.spreadLevel}`);
    if (this.runAtkMult > 1.01) chips.push(`💥火力${Math.round(this.runAtkMult * 100)}%`);
    if (this.runRateMult > 1.01) chips.push(`⚡攻速${Math.round(this.runRateMult * 100)}%`);
    if (this.critBonus > 0) chips.push(`🎯暴击+${Math.round(this.critBonus * 100)}%`);
    if (this.totalFrogCount > MAX_VISIBLE_FROGS) {
      chips.push(`🚀超载+${(this.totalFrogCount - MAX_VISIBLE_FROGS) * 7}%`);
    }
    this.el('hud-buffs').innerHTML = chips.map((c) => `<span class="buff-chip">${c}</span>`).join('');
  }

  private refreshAirdropButton(): void {
    const btn = this.el('btn-ad-airdrop');
    const lbl = this.el('airdrop-btn-label');
    if (this.hasAdAirdrop) {
      btn.classList.add('active-boost');
      lbl.textContent = '✅ 空投已就绪：恶魔蛙+天使蛙+25%攻速';
    } else {
      btn.classList.remove('active-boost');
      lbl.textContent = '开局直送：恶魔蛙 + 天使蛙 + 25%攻速';
    }
  }

  private refreshLobbyUI(): void {
    const st = GameStore.state;
    this.el('lobby-coins').textContent = String(st.coins);

    const cfg = getStageConfig(st.selectedStage);
    const curPower = GameStore.getCombatPowerScore();
    const powerClass = curPower >= cfg.recPower ? 'power-ok' : 'power-warn';
    const bonusText = st.clearedStages[cfg.id]
      ? `通关奖 🪙${cfg.clearBonus}`
      : `首通奖 🪙${cfg.firstBonus + cfg.clearBonus}`;

    this.el('lobby-stage-title').textContent = cfg.name;
    this.el('lobby-stage-goal').textContent = cfg.designGoal;
    this.el('lobby-stage-desc').innerHTML = `当前战力 <span class="${powerClass}">${curPower}</span> / 推荐 ${cfg.recPower} · ${bonusText}`;

    this.el<HTMLButtonElement>('btn-prev-stage').disabled = st.selectedStage <= 1;
    this.el<HTMLButtonElement>('btn-next-stage').disabled = st.selectedStage >= st.unlockedStage;

    this.refreshAirdropButton();
    this.renderUpgradeCards();
    this.renderWardrobeCards();
    this.updateDesignerTelemetry();
  }

  private renderUpgradeCards(): void {
    const wrap = this.el('upgrade-list');
    wrap.innerHTML = '';
    for (const cfg of UPGRADE_CONFIGS) {
      const lv = GameStore.state.upgrades[cfg.id] || 1;
      const isMax = lv >= cfg.maxLv;
      const cost = GameStore.getUpgradeCost(cfg.id);
      const canAfford = !isMax && GameStore.state.coins >= cost;

      const card = document.createElement('div');
      card.className = 'upgrade-card';
      card.innerHTML = `
        <div class="upg-icon">${cfg.icon}</div>
        <div class="upg-title">${cfg.name} <span class="upg-lv">Lv.${lv}</span></div>
        <div class="upg-val">${cfg.formatValue(lv)}</div>
        <button class="upg-buy-btn" ${!canAfford ? 'disabled' : ''}>
          ${isMax ? '已满级' : `🪙 ${cost} 升级`}
        </button>
      `;
      const btn = card.querySelector('button') as HTMLButtonElement;
      btn.addEventListener('click', () => this.buyStatUpgrade(cfg.id));
      wrap.appendChild(card);
    }
  }

  private buyStatUpgrade(id: UpgradeId): void {
    const cost = GameStore.getUpgradeCost(id);
    if (GameStore.state.coins < cost) return;
    GameStore.state.coins -= cost;
    GameStore.state.upgrades[id] = (GameStore.state.upgrades[id] || 1) + 1;
    GameStore.save();
    SoundFX.playUpgrade();
    this.refreshLobbyUI();
  }

  private renderWardrobeCards(): void {
    const wrap = this.el('wardrobe-list');
    wrap.innerHTML = '';
    this.previewCanvases = [];
    const dpr = Math.min(window.devicePixelRatio || 1, 3);

    for (const hid of HERO_ORDER) {
      const cfg = HERO_CONFIGS[hid];
      const hSave = GameStore.state.heroes[hid];
      const cost = GameStore.getHeroCost(hid);
      const canAfford = GameStore.state.coins >= cost;
      const singleDpsMult = ((GameStore.getHeroDamageMult(hid) / cfg.fireInterval)).toFixed(1);

      const card = document.createElement('div');
      card.className = `wardrobe-card ${hSave.unlocked ? 'unlocked' : 'locked'}`;
      card.innerHTML = `
        <div class="wardrobe-preview-box">
          <canvas class="hero-mini-canvas" style="width:62px;height:62px"></canvas>
          <span class="hero-badge">${cfg.roleTag}</span>
        </div>
        <div class="wardrobe-info">
          <div class="wardrobe-title-row">
            <span class="hero-name">${cfg.name}</span>
            <span class="hero-lv">${hSave.unlocked ? `Lv.${hSave.level} (${singleDpsMult}xB/s)` : '🔒 未入召唤池'}</span>
          </div>
          <p class="hero-desc">${cfg.skillDesc}</p>
        </div>
        <button class="hero-action-btn ${hSave.unlocked ? 'upgrade' : 'unlock'}" ${!canAfford ? 'disabled' : ''}>
          ${hSave.unlocked ? `强化<br>🪙${cost}` : `解锁<br>🪙${cost}`}
        </button>
      `;

      const cvs = card.querySelector('canvas') as HTMLCanvasElement;
      cvs.width = Math.round(62 * dpr);
      cvs.height = Math.round(62 * dpr);
      const pCtx = cvs.getContext('2d');
      if (pCtx) {
        pCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        this.previewCanvases.push({ ctx: pCtx, heroId: hid });
      }

      const btn = card.querySelector('button') as HTMLButtonElement;
      btn.addEventListener('click', () => {
        if (GameStore.state.coins < cost) return;
        GameStore.state.coins -= cost;
        if (!hSave.unlocked) {
          hSave.unlocked = true;
          this.showToast(`🎉 成功解锁【${cfg.name}】！已加入召唤门与出战队列！`);
        } else {
          hSave.level++;
          this.showToast(`⚔️ 【${cfg.name}】升至 Lv.${hSave.level}！`);
        }
        GameStore.save();
        SoundFX.playUpgrade();
        this.refreshLobbyUI();
      });

      wrap.appendChild(card);
    }
  }

  private renderWardrobePreviews(): void {
    for (const item of this.previewCanvases) {
      item.ctx.clearRect(0, 0, 62, 62);
      FrogRenderer.drawNaiwaFrog(item.ctx, 31, 37, item.heroId, this.time, 1.12, 0);
    }
  }

  private updateDesignerTelemetry(): void {
    const elTel = document.getElementById('designer-telemetry');
    if (!elTel || this.el('designer-modal').classList.contains('hidden')) return;

    const stg = getStageConfig(this.mode === 'playing' ? this.stageIdx : GameStore.state.selectedStage);
    const bossHp = Math.round(stg.boss.hp * this.tuners.bossHpMult);
    const dps =
      this.mode === 'playing'
        ? this.getCurrentLiveDps()
        : Math.max(
            1,
            estimateSquadSingleDps(
              GameStore.getStartingSquad(this.hasAdAirdrop).map((t) => ({
                type: t,
                offsetX: 0,
                fireTimer: 0,
                skillTimer: 0
              })),
              GameStore.getStartingSquad(this.hasAdAirdrop).length,
              GameStore.state,
              this.tuners.playerDmgMult,
              1,
              0,
              0
            )
          );
    const estTtk = (bossHp / dps).toFixed(1);
    elTel.innerHTML =
      `高清物理像素: <b>${this.viewport.physicalW}×${this.viewport.physicalH} (${this.viewport.dpr.toFixed(2)}x DPR)</b> | 逻辑视口: ${this.viewport.logicW}×${this.viewport.logicH}<br>` +
      `实时单目标秒伤: <b>${dps}/s</b> | 当前关 Boss (${bossHp} HP) 预计纯击杀耗时: <b>${estTtk}s</b>`;
  }

  private playSimulatedAd(titleText: string, onReward: () => void): void {
    const prevMode = this.mode;
    if (this.mode === 'playing') this.mode = 'paused_ad';

    const overlay = this.el('ad-overlay');
    const countdown = this.el('ad-countdown');
    const bar = this.el('ad-progress-bar');
    const btnClaim = this.el<HTMLButtonElement>('btn-ad-claim');

    this.el('ad-reward-title').textContent = titleText;
    overlay.classList.remove('hidden');
    btnClaim.disabled = true;
    btnClaim.textContent = '广告播放中...';
    bar.style.width = '0%';

    let remain = 2.2;
    const total = 2.2;
    const timer = window.setInterval(() => {
      remain -= 0.1;
      const pct = Math.min(100, ((total - remain) / total) * 100);
      bar.style.width = `${pct}%`;
      countdown.textContent = remain > 0 ? `${Math.ceil(remain)} 秒后发奖` : '奖励已就绪';
      if (remain <= 0) {
        window.clearInterval(timer);
        btnClaim.disabled = false;
        btnClaim.textContent = '🎁 立即领取奖励';
        btnClaim.onclick = () => {
          overlay.classList.add('hidden');
          if (prevMode === 'playing' && this.mode === 'paused_ad') {
            this.mode = 'playing';
          }
          SoundFX.playUpgrade();
          onReward();
        };
      }
    }, 100);
  }

  private bindEvents(): void {
    // Pointer steering in logical coordinate space
    this.canvas.addEventListener('pointerdown', (e) => {
      SoundFX.init();
      this.input.dragging = true;
      this.input.lastClientX = e.clientX;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width > 0 && this.mode === 'playing') {
        const tapLogicX = ((e.clientX - rect.left) / rect.width) * this.viewport.logicW;
        this.targetX += (tapLogicX - this.targetX) * 0.35;
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.input.dragging || this.mode !== 'playing') return;
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0) return;
      const dx = ((e.clientX - this.input.lastClientX) / rect.width) * this.viewport.logicW * 1.18;
      this.input.lastClientX = e.clientX;
      this.targetX += dx;
    });

    const endDrag = () => {
      this.input.dragging = false;
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    window.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') this.input.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') this.input.right = true;
    });
    window.addEventListener('keyup', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') this.input.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') this.input.right = false;
    });

    this.el('btn-mute').addEventListener('click', () => {
      GameStore.state.muted = !GameStore.state.muted;
      SoundFX.setMuted(GameStore.state.muted);
      this.el('btn-mute').textContent = GameStore.state.muted ? '🔇' : '🔊';
      GameStore.save();
    });

    this.el('btn-home').addEventListener('click', () => this.returnToLobby());

    // Tabs
    const tabBtns = document.querySelectorAll<HTMLButtonElement>('.tab-btn');
    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.playClick();
        const targetId = btn.getAttribute('data-tab');
        tabBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.el('tab-upgrades').classList.remove('active');
        this.el('tab-wardrobe').classList.remove('active');
        if (targetId) this.el(targetId).classList.add('active');
      });
    });

    this.el('btn-prev-stage').addEventListener('click', () => {
      if (GameStore.state.selectedStage > 1) {
        SoundFX.playClick();
        GameStore.state.selectedStage--;
        GameStore.save();
        this.refreshLobbyUI();
      }
    });
    this.el('btn-next-stage').addEventListener('click', () => {
      if (GameStore.state.selectedStage < GameStore.state.unlockedStage) {
        SoundFX.playClick();
        GameStore.state.selectedStage++;
        GameStore.save();
        this.refreshLobbyUI();
      }
    });

    this.el('btn-start-game').addEventListener('click', () => this.startRun());

    // IAA Buttons
    this.el('btn-free-coins-ad').addEventListener('click', () => {
      this.playSimulatedAd('正在空投军团金币补给箱 (🪙 +200)...', () => {
        GameStore.state.coins += 200;
        GameStore.save();
        this.showToast('🎉 获得补给 🪙 +200 金币！');
        this.refreshLobbyUI();
      });
    });

    this.el('btn-ad-airdrop').addEventListener('click', () => {
      if (this.hasAdAirdrop) {
        this.showToast('✅ 开局破局空投已就绪，点击出击即可！');
        return;
      }
      this.playSimulatedAd('正在装载破局空投：恶魔蛙 + 天使蛙 + 25%攻速...', () => {
        this.hasAdAirdrop = true;
        this.refreshLobbyUI();
        this.showToast('😈 破局空投已激活！');
      });
    });

    this.el('btn-ad-triple').addEventListener('click', () => {
      const extra = this.lastEarnedCoins * 2;
      this.playSimulatedAd(`正在结算三倍战利品 (+${extra} 金币)...`, () => {
        GameStore.state.coins += extra;
        GameStore.save();
        this.el<HTMLButtonElement>('btn-ad-triple').disabled = true;
        this.el('res-coins').textContent = `🪙 ${this.lastEarnedCoins * 3}`;
        this.showToast('🪙 三倍金币已到账！');
      });
    });

    this.el('btn-revive-ad').addEventListener('click', () => {
      this.playSimulatedAd('正在紧急空投满编百变奶蛙增援...', () => {
        this.revivedThisRun = true;
        this.el('result-modal').classList.add('hidden');
        this.mode = 'playing';
        this.invulnTimer = 2.5;
        this.monsters = [];
        this.bossProjectiles = [];
        if (this.boss && this.boss.y > 210) {
          this.boss.y = 155;
        }
        if (this.totalFrogCount < 4) {
          this.addFrogToSquad('basic', 4 - this.totalFrogCount, true);
        }
        this.addFrogToSquad('angel', 1, true);
        this.addFrogToSquad('devil', 1, false);
        this.shieldCharges = 2;
        this.renderBuffChips();
        this.addFloatText(this.squadX, this.viewport.squadY - 45, '🔥 满血复活！恶魔&天使降临！', '#ffe066', 17);
      });
    });

    this.el('btn-result-lobby').addEventListener('click', () => this.returnToLobby());

    // Live Designer Balance Panel bindings
    this.el('btn-designer').addEventListener('click', () => {
      SoundFX.playClick();
      this.el('designer-modal').classList.remove('hidden');
      this.updateDesignerTelemetry();
    });
    this.el('btn-close-designer').addEventListener('click', () => {
      this.el('designer-modal').classList.add('hidden');
    });

    const bindSlider = (id: string, lblId: string, key: keyof BalanceTuners, suffix = 'x') => {
      const rng = this.el<HTMLInputElement>(id);
      const lbl = this.el(lblId);
      rng.addEventListener('input', () => {
        const v = Number(rng.value);
        this.tuners[key] = v;
        lbl.textContent = `${v.toFixed(key === 'gameSpeed' ? 2 : 2)}${suffix}`;
        this.updateDesignerTelemetry();
      });
    };
    bindSlider('rng-mon-hp', 'lbl-mon-hp', 'monsterHpMult');
    bindSlider('rng-boss-hp', 'lbl-boss-hp', 'bossHpMult');
    bindSlider('rng-plr-dmg', 'lbl-plr-dmg', 'playerDmgMult');
    bindSlider('rng-game-spd', 'lbl-game-spd', 'gameSpeed');

    this.el('btn-gm-coins').addEventListener('click', () => {
      GameStore.state.coins += 500;
      GameStore.save();
      this.showToast('📊 策划测试：已发放 +500 金币');
      if (this.mode === 'lobby') this.refreshLobbyUI();
      else this.updateHud();
    });

    this.el('btn-gm-stages').addEventListener('click', () => {
      GameStore.state.unlockedStage = Math.max(GameStore.state.unlockedStage, 6);
      GameStore.save();
      this.showToast('📊 策划测试：已解锁第 1~6 关');
      if (this.mode === 'lobby') this.refreshLobbyUI();
    });

    this.el('btn-gm-reset-tuners').addEventListener('click', () => {
      this.tuners = { monsterHpMult: 1, bossHpMult: 1, playerDmgMult: 1, gateStepMult: 1, gameSpeed: 1 };
      (this.el('rng-mon-hp') as HTMLInputElement).value = '1';
      (this.el('rng-boss-hp') as HTMLInputElement).value = '1';
      (this.el('rng-plr-dmg') as HTMLInputElement).value = '1';
      (this.el('rng-game-spd') as HTMLInputElement).value = '1';
      this.el('lbl-mon-hp').textContent = '1.00x';
      this.el('lbl-boss-hp').textContent = '1.00x';
      this.el('lbl-plr-dmg').textContent = '1.00x';
      this.el('lbl-game-spd').textContent = '1.00x';
      this.updateDesignerTelemetry();
      this.showToast('⚖️ 已恢复标准策划倍率');
    });

    this.el('btn-gm-reset-save').addEventListener('click', () => {
      GameStore.resetSave();
      this.hasAdAirdrop = false;
      this.returnToLobby();
      this.showToast('♻️ 已重置为新手零养成初始存档');
    });
  }

  private frame(ts: number): void {
    if (!this.lastRafTs) this.lastRafTs = ts;
    const rawDt = Math.min(0.05, (ts - this.lastRafTs) / 1000);
    this.lastRafTs = ts;
    const dt = rawDt * this.tuners.gameSpeed;

    this.time += dt;

    if (this.mode === 'lobby') {
      this.scrollY += 55 * rawDt;
      this.renderScene();
      this.renderWardrobePreviews();
    } else if (this.mode === 'playing') {
      this.updatePlaying(dt);
      this.renderScene();
    } else {
      this.renderScene();
    }

    requestAnimationFrame((nextTs) => this.frame(nextTs));
  }
}
