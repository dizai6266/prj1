import { HERO_CONFIGS } from '../config/heroes.config';
import { MONSTER_SPECS } from '../config/monsters.config';
import { getStageConfig } from '../config/stages.config';
import { GameStore } from '../store/GameStore';
import { GateSpec, HeroId, MonsterGroupItem, SaveState } from '../types';

export type SimPolicy = 'smart' | 'naive';

export interface SimResult {
  victory: boolean;
  bossTtk: number;
  bossRemainingHpPct: number;
  peakSquad: number;
  finalSquad: number;
  bossEntryDps: number;
  earnedCoins: number;
}

interface SimFrog {
  type: HeroId;
  offsetX: number;
  fireTimer: number;
  skillTimer: number;
}

interface SimGate {
  lane: 0 | 1;
  x: number;
  w: number;
  spec: GateSpec;
  value: number;
  shotProgress: number;
  collected: boolean;
}

const ROAD_LEFT = 50;
const ROAD_RIGHT = 400;
const ROAD_WIDTH = 350;
const ROAD_CENTER = 225;
const SQUAD_Y = 670;
const MAX_VISIBLE_FROGS = 18;

const SQUAD_OFFSETS_X = [0, -24, 24, -14, 14, -44, 44, 0, -34, 34, -22, 22, 0, -46, 46, -42, 42, 0];

function laneCenterX(lane: 0 | 1): number {
  return lane === 0 ? ROAD_LEFT + ROAD_WIDTH * 0.25 : ROAD_LEFT + ROAD_WIDTH * 0.75;
}

export function estimateSquadSingleDps(
  frogs: SimFrog[],
  totalFrogCount: number,
  save: SaveState,
  runAtkMult: number,
  runRateMult: number,
  spreadLevel: number,
  critBonus: number
): number {
  const base = GameStore.getBaseDamage(save);
  const rate = GameStore.getFireRateMult(save) * runRateMult;
  const overloadMult = totalFrogCount > MAX_VISIBLE_FROGS ? 1 + (totalFrogCount - MAX_VISIBLE_FROGS) * 0.07 : 1;

  let dps = 0;
  for (const f of frogs) {
    const cfg = HERO_CONFIGS[f.type];
    const hDmg = base * GameStore.getHeroDamageMult(f.type, save) * runAtkMult * overloadMult;
    if (f.type === 'angel') {
      // Wide boss takes ~2.5 feathers, single barrel ~1.6
      dps += ((hDmg * 2.4) / cfg.fireInterval) * rate;
    } else if (f.type === 'devil') {
      dps += ((hDmg + base * (cfg.burnDpsMult || 0.5)) / cfg.fireInterval) * rate;
    } else if (f.type === 'agent') {
      const cc = Math.min(0.95, (cfg.critChance || 0.48) + critBonus);
      const cm = cfg.critMult || 2.1;
      dps += ((hDmg * (1 + cc * (cm - 1))) / cfg.fireInterval) * rate;
    } else if (f.type === 'wizard') {
      dps += (hDmg / cfg.fireInterval) * rate;
    } else {
      const bullets = 1 + spreadLevel;
      const spreadMult = bullets > 1 ? bullets * 0.72 : 1;
      const cc = Math.min(0.85, critBonus);
      dps += ((hDmg * spreadMult * (1 + cc)) / cfg.fireInterval) * rate;
    }
  }
  return Math.round(dps);
}

export function simulateStageRun(
  stageNum: number,
  save: SaveState,
  policy: SimPolicy,
  hasAdAirdrop = false
): SimResult {
  const stg = getStageConfig(stageNum);
  const dt = 0.025; // 40Hz deterministic-friendly step

  const frogs: SimFrog[] = [];
  let totalFrogCount = 0;
  let peakSquad = 0;
  let shieldCharges = 0;
  let invulnTimer = 0;
  let squadX = ROAD_CENTER;
  let runAtkMult = 1.0;
  let runRateMult = hasAdAirdrop ? 1.25 : 1.0;
  let spreadLevel = 0;
  let critBonus = 0;
  let runCoins = 0;

  const rebuildOffsets = () => {
    const prio: Record<HeroId, number> = { agent: 5, wizard: 5, devil: 4, angel: 3, basic: 1 };
    frogs.sort((a, b) => prio[b.type] - prio[a.type]);
    for (let i = 0; i < frogs.length; i++) {
      frogs[i].offsetX = SQUAD_OFFSETS_X[i % SQUAD_OFFSETS_X.length];
    }
  };

  const addFrog = (type: HeroId, count: number) => {
    for (let i = 0; i < count; i++) {
      totalFrogCount++;
      if (frogs.length < MAX_VISIBLE_FROGS) {
        frogs.push({
          type,
          offsetX: 0,
          fireTimer: (i * 0.07) % 0.3,
          skillTimer: type === 'angel' ? 2.5 : 0
        });
      } else if (type !== 'basic') {
        for (let j = frogs.length - 1; j >= 0; j--) {
          if (frogs[j].type === 'basic') {
            frogs[j].type = type;
            break;
          }
        }
      }
    }
    if (type === 'angel') shieldCharges = Math.min(2, shieldCharges + 1);
    if (totalFrogCount > peakSquad) peakSquad = totalFrogCount;
    rebuildOffsets();
  };

  const removeFrog = (count: number) => {
    for (let i = 0; i < count; i++) {
      if (totalFrogCount <= 0) break;
      totalFrogCount--;
      if (totalFrogCount < frogs.length) {
        let idx = frogs.length - 1;
        for (let j = frogs.length - 1; j >= 0; j--) {
          if (frogs[j].type === 'basic') {
            idx = j;
            break;
          }
        }
        frogs.splice(idx, 1);
      }
    }
    rebuildOffsets();
  };

  for (const hid of GameStore.getStartingSquad(hasAdAirdrop, save)) {
    addFrog(hid, 1);
  }

  const gatePairs: { y: number; gates: [SimGate, SimGate] }[] = [];
  const barrels: { x: number; y: number; hp: number; lane: 0 | 1; spec: typeof stg.timeline[number] }[] = [];
  const monsters: {
    id: number;
    type: keyof typeof MONSTER_SPECS;
    x: number;
    y: number;
    hp: number;
    speed: number;
    radius: number;
    coins: number;
    burnTimer: number;
  }[] = [];
  const bullets: {
    kind: HeroId;
    x: number;
    y: number;
    vx: number;
    vy: number;
    dmg: number;
    pierce: number;
    isCrit: boolean;
    hitIds: Record<number, boolean>;
  }[] = [];

  let nextId = 1;
  let eventIdx = 0;
  const events = stg.timeline.slice().sort((a, b) => a.time - b.time);

  const spawnGroup = (g: MonsterGroupItem, startYOffset = 0) => {
    const spec = MONSTER_SPECS[g.type];
    const hp = g.exactHpEach ?? Math.round(spec.baseHp * stg.hpScale);
    const cx = laneCenterX(g.lane);
    for (let i = 0; i < g.count; i++) {
      const spread = g.count > 1 ? ((i % 3) - 1) * (g.spreadX ?? 28) : 0;
      monsters.push({
        id: nextId++,
        type: g.type,
        x: Math.max(ROAD_LEFT + 22, Math.min(ROAD_RIGHT - 22, cx + spread)),
        y: -32 - startYOffset - i * (g.spacingY ?? 28),
        hp,
        speed: spec.speed,
        radius: spec.radius,
        coins: spec.coins,
        burnTimer: 0
      });
    }
  };

  let time = 0;
  let bossSpawned = false;
  let bossEntryDps = 0;
  let bossSpawnTime = 0;
  let boss: {
    id: number;
    x: number;
    y: number;
    vx: number;
    hp: number;
    maxHp: number;
    speed: number;
    radius: number;
    summonTimer: number;
    attackTimer: number;
    burnTimer: number;
  } | null = null;
  const bossProjectiles: { x: number; y: number; vx: number; vy: number }[] = [];

  while (time < stg.duration + 45 && totalFrogCount > 0) {
    time += dt;
    if (invulnTimer > 0) invulnTimer -= dt;

    // Spawn timeline events
    while (!bossSpawned && eventIdx < events.length && time >= events[eventIdx].time) {
      const ev = events[eventIdx++];
      if (ev.type === 'monsters') {
        for (const g of ev.groups) spawnGroup(g);
      } else if (ev.type === 'gate_pair') {
        gatePairs.push({
          y: -50,
          gates: [
            {
              lane: 0,
              x: ROAD_LEFT,
              w: ROAD_WIDTH / 2,
              spec: ev.left,
              value: ev.left.value,
              shotProgress: 0,
              collected: false
            },
            {
              lane: 1,
              x: ROAD_CENTER,
              w: ROAD_WIDTH / 2,
              spec: ev.right,
              value: ev.right.value,
              shotProgress: 0,
              collected: false
            }
          ]
        });
      } else if (ev.type === 'barrel') {
        barrels.push({
          x: laneCenterX(ev.barrel.lane),
          y: -55,
          hp: ev.barrel.hp,
          lane: ev.barrel.lane,
          spec: ev
        });
        if (ev.guards) {
          for (const g of ev.guards) {
            // Guards walk slightly in front of the barrel!
            spawnGroup(g, -28);
          }
        }
      }
    }

    if (!bossSpawned && time >= stg.duration) {
      bossSpawned = true;
      bossSpawnTime = time;
      bossEntryDps = estimateSquadSingleDps(frogs, totalFrogCount, save, runAtkMult, runRateMult, spreadLevel, critBonus);
      boss = {
        id: nextId++,
        x: ROAD_CENTER,
        y: -70,
        vx: 58,
        hp: stg.boss.hp,
        maxHp: stg.boss.hp,
        speed: stg.boss.speed,
        radius: 56,
        summonTimer: stg.boss.summonInterval,
        attackTimer: stg.boss.attackInterval,
        burnTimer: 0
      };
    }

    // AI Steering Policy
    let desiredX = ROAD_CENTER;
    if (boss) {
      desiredX = boss.x;
      // Smart policy dodges incoming boss projectiles!
      if (policy === 'smart') {
        for (const bp of bossProjectiles) {
          if (bp.y > SQUAD_Y - 160 && Math.abs(bp.x - desiredX) < 55) {
            desiredX = bp.x > ROAD_CENTER ? laneCenterX(0) : laneCenterX(1);
          }
        }
      }
    } else if (policy === 'smart') {
      const curDps = Math.max(25, estimateSquadSingleDps(frogs, totalFrogCount, save, runAtkMult, runRateMult, spreadLevel, critBonus));
      // Priority 1: Active barrel we have enough DPS to break (including front guard HP)
      let pickedTarget = false;
      for (const b of barrels) {
        if (b.y < SQUAD_Y - 30) {
          const timeLeft = (SQUAD_Y - 30 - b.y) / 108;
          let guardHp = 0;
          for (const m of monsters) {
            if (Math.abs(m.x - b.x) < 75 && m.y > b.y - 20 && m.y < SQUAD_Y) guardHp += m.hp;
          }
          if (curDps * timeLeft >= (b.hp + guardHp) * 0.88) {
            desiredX = b.x;
            pickedTarget = true;
            break;
          }
        }
      }
      // Priority 2: Upcoming gate pair choice & shooting
      if (!pickedTarget && gatePairs.length > 0) {
        const gp = gatePairs[0];
        const timeLeft = Math.max(0.1, (SQUAD_Y - gp.y) / 114);
        const estShots = frogs.length * 2.8 * runRateMult * timeLeft;

        const scoreGate = (g: SimGate) => {
          let projVal = g.value;
          if (g.spec.shootable && gp.y < SQUAD_Y - 90) {
            const steps = Math.floor(estShots / (g.spec.shotsPerStep || 4));
            projVal = Math.min(g.spec.maxValue ?? 99, g.value + steps * (g.spec.stepValue || 1));
            if (g.spec.kind === 'add_frog' && g.value < 0 && projVal >= 0) projVal += 1;
          }
          // Penalize if heavy unkillable monsters block this lane right before gate
          let laneBlockHp = 0;
          const lcx = laneCenterX(g.lane);
          for (const m of monsters) {
            if (Math.abs(m.x - lcx) < 80 && m.y > gp.y - 30 && m.y < SQUAD_Y) laneBlockHp += m.hp;
          }
          const canClearBlock = curDps * timeLeft >= laneBlockHp;
          const penalty = canClearBlock ? 0 : 120;

          if (g.spec.kind === 'hero_unlocked') return 95 - penalty;
          if (g.spec.kind === 'mult_frog') return totalFrogCount * 28 - penalty;
          if (g.spec.kind === 'add_frog') return projVal * 26 - penalty;
          if (g.spec.kind === 'spread') return 90 - penalty;
          if (g.spec.kind === 'crit') return 75 - penalty;
          return projVal * 1.5 - penalty;
        };

        // While gate is still far enough to shoot, shoot the shootable gate if projected positive; right before touch, move to best current gate!
        if (gp.y < SQUAD_Y - 85) {
          const s0 = scoreGate(gp.gates[0]);
          const s1 = scoreGate(gp.gates[1]);
          desiredX = s0 >= s1 ? laneCenterX(0) : laneCenterX(1);
        } else {
          const nowScore = (g: SimGate) => {
            if (g.spec.kind === 'hero_unlocked') return 95;
            if (g.spec.kind === 'mult_frog') return totalFrogCount * 28;
            if (g.spec.kind === 'add_frog') return g.value * 30;
            if (g.spec.kind === 'spread') return 90;
            if (g.spec.kind === 'crit') return 75;
            return g.value * 1.5;
          };
          desiredX = nowScore(gp.gates[0]) >= nowScore(gp.gates[1]) ? laneCenterX(0) : laneCenterX(1);
        }
        pickedTarget = true;
      }
      // Priority 3: Shoot nearest threatening monster
      if (!pickedTarget && monsters.length > 0) {
        let lowestYMon = monsters[0];
        for (const m of monsters) {
          if (m.y > lowestYMon.y) lowestYMon = m;
        }
        desiredX = lowestYMon.x;
      }
    } else {
      // Naive player: lazily drifts/oscillates between lanes without arithmetic planning
      desiredX = Math.sin(time * 0.85 + stageNum) > 0.15 ? laneCenterX(1) : laneCenterX(0);
    }

    squadX += (desiredX - squadX) * Math.min(1, dt * 12);

    // Frogs auto-fire
    const globalRate = GameStore.getFireRateMult(save) * runRateMult;
    const baseDmg = GameStore.getBaseDamage(save);
    const overloadMult = totalFrogCount > MAX_VISIBLE_FROGS ? 1 + (totalFrogCount - MAX_VISIBLE_FROGS) * 0.07 : 1;

    for (const f of frogs) {
      f.fireTimer -= dt * globalRate;
      const cfg = HERO_CONFIGS[f.type];
      if (f.fireTimer <= 0) {
        f.fireTimer = cfg.fireInterval;
        const fx = squadX + f.offsetX;
        const fy = SQUAD_Y - 14;
        const dmg = baseDmg * GameStore.getHeroDamageMult(f.type, save) * runAtkMult * overloadMult;

        if (f.type === 'angel') {
          for (const ang of [-0.21, 0, 0.21]) {
            bullets.push({
              kind: 'angel',
              x: fx,
              y: fy,
              vx: Math.sin(ang) * 560,
              vy: -Math.cos(ang) * 560,
              dmg,
              pierce: 1,
              isCrit: false,
              hitIds: {}
            });
          }
        } else if (f.type === 'devil') {
          bullets.push({ kind: 'devil', x: fx, y: fy, vx: 0, vy: -540, dmg, pierce: 3, isCrit: false, hitIds: {} });
        } else if (f.type === 'agent') {
          const isCrit = Math.random() < Math.min(0.95, (cfg.critChance || 0.48) + critBonus);
          bullets.push({
            kind: 'agent',
            x: fx,
            y: fy,
            vx: 0,
            vy: -880,
            dmg: isCrit ? dmg * (cfg.critMult || 2.1) : dmg,
            pierce: 3,
            isCrit,
            hitIds: {}
          });
        } else if (f.type === 'wizard') {
          bullets.push({ kind: 'wizard', x: fx, y: fy, vx: 0, vy: -520, dmg, pierce: 1, isCrit: false, hitIds: {} });
        } else {
          const count = 1 + spreadLevel;
          const step = 0.14;
          const start = -((count - 1) * step) / 2;
          for (let b = 0; b < count; b++) {
            const ang = start + b * step;
            const isCrit = critBonus > 0 && Math.random() < critBonus;
            bullets.push({
              kind: 'basic',
              x: fx,
              y: fy,
              vx: Math.sin(ang) * 610,
              vy: -Math.cos(ang) * 610,
              dmg: dmg * (count > 1 ? 0.76 : 1) * (isCrit ? 2.0 : 1),
              pierce: 1,
              isCrit,
              hitIds: {}
            });
          }
        }
      }

      if (f.type === 'angel') {
        f.skillTimer -= dt;
        if (f.skillTimer <= 0) {
          f.skillTimer = cfg.shieldCooldown || 7.0;
          shieldCharges = Math.min(2, shieldCharges + 1);
        }
      }
    }

    const applyOnHit = (target: { id: number; x: number; y: number; hp: number; burnTimer: number }, dmg: number, kind: HeroId) => {
      target.hp -= dmg;
      if (kind === 'devil') {
        target.burnTimer = 2.2;
        const aoe = dmg * (HERO_CONFIGS.devil.aoeMult || 0.45);
        for (const m of monsters) {
          if (m.id !== target.id && m.hp > 0 && (m.x - target.x) ** 2 + (m.y - target.y) ** 2 <= 58 * 58) {
            m.hp -= aoe;
            m.burnTimer = 2.0;
          }
        }
      } else if (kind === 'wizard') {
        const arcDmg = dmg * (HERO_CONFIGS.wizard.chainMult || 0.68);
        let curr = target;
        const visited: Record<number, boolean> = { [curr.id]: true };
        for (let j = 0; j < 3; j++) {
          let best: { id: number; x: number; y: number; hp: number; burnTimer: number } | null = null;
          let bestD2 = 145 * 145;
          for (const m of monsters) {
            if (!visited[m.id] && m.hp > 0) {
              const d2 = (m.x - curr.x) ** 2 + (m.y - curr.y) ** 2;
              if (d2 < bestD2) {
                bestD2 = d2;
                best = m;
              }
            }
          }
          if (boss && !visited[boss.id] && boss.hp > 0) {
            const d2 = (boss.x - curr.x) ** 2 + (boss.y - curr.y) ** 2;
            if (d2 < bestD2) best = boss;
          }
          if (!best) break;
          visited[best.id] = true;
          best.hp -= arcDmg;
          curr = best;
        }
      }
    };

    // Update bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -35 || b.x < 10 || b.x > 440) {
        bullets.splice(i, 1);
        continue;
      }

      let consumed = false;
      // 1. Monsters first if standing in front of gate/barrel (higher Y = closer to player!)
      for (const m of monsters) {
        if (m.hp <= 0 || b.hitIds[m.id]) continue;
        if ((b.x - m.x) ** 2 + (b.y - m.y) ** 2 <= (m.radius + 6) ** 2) {
          b.hitIds[m.id] = true;
          applyOnHit(m, b.dmg, b.kind);
          b.pierce--;
          if (b.pierce <= 0) {
            consumed = true;
            break;
          }
        }
      }
      if (consumed) {
        bullets.splice(i, 1);
        continue;
      }

      // 2. Barrels
      for (let bi = barrels.length - 1; bi >= 0 && !consumed; bi--) {
        const bar = barrels[bi];
        if ((b.x - bar.x) ** 2 + (b.y - bar.y) ** 2 <= 31 * 31) {
          bar.hp -= b.dmg;
          if (bar.hp <= 0 && bar.spec.type === 'barrel') {
            const rw = bar.spec.barrel.reward;
            runCoins += 6;
            if (rw.type === 'trial_hero') {
              addFrog(rw.heroId, 1);
            } else if (rw.type === 'unlocked_hero') {
              addFrog(GameStore.resolveSummonGateHero(rw.preferredHero, save), 1);
            } else if (rw.type === 'spread') {
              spreadLevel = Math.min(3, spreadLevel + 1);
            } else if (rw.type === 'rate') {
              runRateMult += rw.value / 100;
            } else if (rw.type === 'atk') {
              runAtkMult += rw.value / 100;
            }
            barrels.splice(bi, 1);
          }
          b.pierce--;
          if (b.pierce <= 0) consumed = true;
        }
      }
      if (consumed) {
        bullets.splice(i, 1);
        continue;
      }

      // 3. Shootable gates
      for (const gp of gatePairs) {
        if (Math.abs(b.y - gp.y) < 30) {
          for (const g of gp.gates) {
            if (!g.collected && g.spec.shootable && b.x >= g.x && b.x <= g.x + g.w) {
              g.shotProgress++;
              if (g.shotProgress >= (g.spec.shotsPerStep || 4)) {
                g.shotProgress = 0;
                const maxV = g.spec.maxValue ?? 99;
                if (g.value < maxV) {
                  g.value = Math.min(maxV, g.value + (g.spec.stepValue || 1));
                  if (g.spec.kind === 'add_frog' && g.value === 0) g.value = 1;
                }
              }
              consumed = true;
              break;
            }
          }
        }
        if (consumed) break;
      }
      if (consumed) {
        bullets.splice(i, 1);
        continue;
      }

      // 4. Boss
      if (boss && boss.hp > 0 && !b.hitIds[boss.id]) {
        if ((b.x - boss.x) ** 2 + (b.y - boss.y) ** 2 <= (boss.radius + 7) ** 2) {
          b.hitIds[boss.id] = true;
          applyOnHit(boss, b.dmg, b.kind);
          b.pierce--;
          if (b.pierce <= 0) bullets.splice(i, 1);
        }
      }
    }

    // Move gates
    for (let gi = gatePairs.length - 1; gi >= 0; gi--) {
      const gp = gatePairs[gi];
      gp.y += 114 * dt;
      if (gp.y >= SQUAD_Y - 18 && gp.y <= SQUAD_Y + 24) {
        const chosenLane = squadX < ROAD_CENTER ? 0 : 1;
        const g = gp.gates[chosenLane];
        if (!g.collected && !gp.gates[1 - chosenLane].collected) {
          g.collected = true;
          gp.gates[1 - chosenLane].collected = true;
          if (g.spec.kind === 'hero_unlocked') {
            addFrog(GameStore.resolveSummonGateHero(g.spec.preferredHero, save), 1);
          } else if (g.spec.kind === 'add_frog') {
            if (g.value > 0) addFrog('basic', g.value);
            else if (g.value < 0) removeFrog(Math.min(totalFrogCount - 1, Math.abs(g.value)));
          } else if (g.spec.kind === 'mult_frog') {
            const addN = Math.min(8, totalFrogCount * (g.value - 1));
            addFrog('basic', addN);
          } else if (g.spec.kind === 'rate') {
            runRateMult = Math.max(0.55, runRateMult + g.value / 100);
          } else if (g.spec.kind === 'atk') {
            runAtkMult = Math.max(0.6, runAtkMult + g.value / 100);
          } else if (g.spec.kind === 'spread') {
            spreadLevel = Math.min(3, spreadLevel + 1);
          } else if (g.spec.kind === 'crit') {
            critBonus += g.value / 100;
          }
        }
      }
      if (gp.y > 830) gatePairs.splice(gi, 1);
    }

    // Move barrels
    for (let bi = barrels.length - 1; bi >= 0; bi--) {
      barrels[bi].y += 108 * dt;
      if (barrels[bi].y > 820) barrels.splice(bi, 1);
    }

    const hitSquad = () => {
      if (invulnTimer > 0) return;
      if (shieldCharges > 0) {
        shieldCharges--;
        invulnTimer = 0.45;
        return;
      }
      invulnTimer = 0.38;
      removeFrog(1);
    };

    // Move monsters & burn ticks
    const burnDps = baseDmg * (HERO_CONFIGS.devil.burnDpsMult || 0.55) * runAtkMult;
    for (let mi = monsters.length - 1; mi >= 0; mi--) {
      const m = monsters[mi];
      m.y += m.speed * dt;
      if (m.burnTimer > 0) {
        m.burnTimer -= dt;
        m.hp -= burnDps * dt;
      }
      if (m.hp <= 0) {
        runCoins += m.coins;
        monsters.splice(mi, 1);
        continue;
      }
      if (Math.abs(m.y - SQUAD_Y) < m.radius + 20 && Math.abs(m.x - squadX) < m.radius + 42) {
        hitSquad();
        monsters.splice(mi, 1);
        continue;
      }
      if (m.y > 830) monsters.splice(mi, 1);
    }

    // Update Boss
    if (boss) {
      if (boss.burnTimer > 0) {
        boss.burnTimer -= dt;
        boss.hp -= burnDps * dt;
      }
      if (boss.hp <= 0) {
        runCoins += 25 + stageNum * 12;
        return {
          victory: true,
          bossTtk: Number((time - bossSpawnTime).toFixed(1)),
          bossRemainingHpPct: 0,
          peakSquad,
          finalSquad: totalFrogCount,
          bossEntryDps,
          earnedCoins: runCoins + stg.clearBonus
        };
      }

      if (boss.y < 155) {
        boss.y += 95 * dt;
      } else {
        // Boss menacingly advances down the lane! If DPS is too low, Boss crushes the squad at SQUAD_Y!
        boss.y += boss.speed * dt;
        boss.x += boss.vx * dt;
        if (boss.x < ROAD_LEFT + 68) {
          boss.x = ROAD_LEFT + 68;
          boss.vx = Math.abs(boss.vx);
        } else if (boss.x > ROAD_RIGHT - 68) {
          boss.x = ROAD_RIGHT - 68;
          boss.vx = -Math.abs(boss.vx);
        }

        boss.summonTimer -= dt;
        if (boss.summonTimer <= 0) {
          boss.summonTimer = stg.boss.summonInterval;
          spawnGroup({ lane: Math.random() < 0.5 ? 0 : 1, type: stg.boss.summonType, count: 2, exactHpEach: stg.boss.summonHp });
          monsters[monsters.length - 1].y = boss.y + 32;
          monsters[monsters.length - 2].y = boss.y + 32;
        }

        boss.attackTimer -= dt;
        if (boss.attackTimer <= 0) {
          boss.attackTimer = stg.boss.attackInterval;
          const dx = squadX - boss.x;
          const dy = SQUAD_Y - boss.y;
          const len = Math.hypot(dx, dy) || 1;
          bossProjectiles.push({ x: boss.x, y: boss.y + 36, vx: (dx / len) * 235, vy: (dy / len) * 235 });
        }
      }

      // Boss crushes squad if reaching defense line!
      if (boss.y + boss.radius >= SQUAD_Y - 16) {
        return {
          victory: false,
          bossTtk: Number((time - bossSpawnTime).toFixed(1)),
          bossRemainingHpPct: Math.round((Math.max(0, boss.hp) / boss.maxHp) * 100),
          peakSquad,
          finalSquad: 0,
          bossEntryDps,
          earnedCoins: runCoins
        };
      }
    }

    for (let pi = bossProjectiles.length - 1; pi >= 0; pi--) {
      const bp = bossProjectiles[pi];
      bp.x += bp.vx * dt;
      bp.y += bp.vy * dt;
      if (Math.abs(bp.x - squadX) < 38 && Math.abs(bp.y - SQUAD_Y) < 26) {
        hitSquad();
        bossProjectiles.splice(pi, 1);
        continue;
      }
      if (bp.y > 830) bossProjectiles.splice(pi, 1);
    }
  }

  return {
    victory: false,
    bossTtk: boss ? Number((time - bossSpawnTime).toFixed(1)) : 0,
    bossRemainingHpPct: boss ? Math.round((Math.max(0, boss.hp) / boss.maxHp) * 100) : 100,
    peakSquad,
    finalSquad: 0,
    bossEntryDps,
    earnedCoins: runCoins
  };
}
