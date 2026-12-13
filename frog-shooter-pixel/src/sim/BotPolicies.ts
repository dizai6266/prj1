import {
  CombatWorld,
  MAX_SQUAD_X,
  MIN_SQUAD_X,
  ROAD_CENTER,
  SQUAD_Y
} from '../core/combat/CombatWorld';
import { RogueSkillId } from '../core/combat/RogueSkills';

export type BotProfile = 'smart' | 'average' | 'naive';

function clampX(x: number): number {
  return Math.max(MIN_SQUAD_X, Math.min(MAX_SQUAD_X, x));
}

export function chooseBotTargetX(world: CombatWorld, profile: BotProfile): number {
  // Dodge imminent lava geyser hazard if not naive
  if (profile !== 'naive') {
    for (const hz of world.hazards) {
      if (
        hz.active &&
        hz.kind === 'lava_geyser' &&
        !hz.triggered &&
        Math.abs(world.squadY - hz.y) < hz.radius + 26 &&
        Math.abs(world.squadX - hz.x) < hz.radius + 26
      ) {
        return hz.x > ROAD_CENTER ? world.laneCenterX(0) : world.laneCenterX(1);
      }
    }
  }

  if (world.boss.active) {
    let aim = world.boss.x;
    if (profile !== 'naive') {
      const dodgeWindowY = profile === 'smart' ? world.squadY - 195 : world.squadY - 140;
      const dodgeWidth = profile === 'smart' ? 56 : 44;
      for (const bp of world.bossProjectiles) {
        if (bp.active && bp.y > dodgeWindowY && bp.y < world.squadY + 18 && Math.abs(bp.x - aim) < dodgeWidth) {
          aim = bp.x > ROAD_CENTER ? clampX(bp.x - 108) : clampX(bp.x + 108);
          break;
        }
      }
      if (world.boss.telegraphTimer > 0 && world.boss.telegraphTimer < 0.36) {
        if (Math.abs(world.boss.aimX - aim) < 52) {
          aim = world.boss.aimX > ROAD_CENTER ? world.laneCenterX(0) : world.laneCenterX(1);
        }
      }
    }
    return clampX(aim);
  }

  if (profile === 'naive') {
    return Math.sin(world.time * 0.85 + world.stage.id) > 0.15
      ? world.laneCenterX(1)
      : world.laneCenterX(0);
  }

  // Average player hesitates occasionally (~24% of windows)
  if (profile === 'average' && Math.sin(world.time * 2.1) > 0.76) {
    return ROAD_CENTER;
  }

  const curDps = Math.max(18, world.estimateSingleTargetDps());

  // Priority 0: Emergency dodge if a monster is about to collide right onto the squad
  if (profile === 'smart') {
    for (const m of world.monsters) {
      if (m.active && m.hp > curDps * 0.35 && m.y > world.squadY - 58 && m.y < world.squadY + 18) {
        if (Math.abs(m.x - world.squadX) < m.radius + 30) {
          return m.x > ROAD_CENTER ? world.laneCenterX(0) : world.laneCenterX(1);
        }
      }
    }
  }

  // Priority 1: Snipe high-value Golden Treasure Frog if reachable
  if (profile === 'smart') {
    for (const m of world.monsters) {
      if (m.active && m.trait === 'treasure' && m.hp > 0 && m.y > 40 && m.y < world.squadY - 70) {
        const tLeft = (world.squadY - m.y) / Math.max(60, m.speed);
        if (curDps * tLeft >= m.hp * 0.85) {
          return clampX(m.x);
        }
      }
    }
  }

  // Priority 2: Breakable reward barrel
  for (const br of world.barrels) {
    if (!br.active || br.y >= world.squadY - 28) continue;
    const timeLeft = (world.squadY - 28 - br.y) / 108;
    let guardHp = 0;
    for (const m of world.monsters) {
      if (m.active && m.hp > 0 && Math.abs(m.x - br.x) < 76 && m.y > br.y - 24 && m.y < world.squadY) {
        guardHp += m.hp;
      }
    }
    const threshold = profile === 'smart' ? 0.88 : 1.08;
    if (curDps * timeLeft >= (br.hp + guardHp) * threshold) {
      return clampX(br.x);
    }
  }

  // Priority 3: Earliest active gate pair (handles moving gates, mystery gates, locked gates & MAX piercing gates)
  let nearestGate = null;
  for (const gp of world.gatePairs) {
    if (!gp.active || (gp.gates[0].collected && gp.gates[1].collected)) continue;
    if (!nearestGate || gp.y > nearestGate.y) nearestGate = gp;
  }

  if (nearestGate) {
    const timeLeft = Math.max(0.1, (world.squadY - nearestGate.y) / 114);
    const estEnergy = world.startingGateEnergyDps * (world.runAtkMult * world.runRateMult) * 0.85 * timeLeft;

    const scoreGate = (lane: 0 | 1, includeFutureShoot: boolean): number => {
      const g = nearestGate.gates[lane];
      if (g.collected) return -999;
      const gCenter = g.x + g.w * 0.5;

      let blockHp = 0;
      for (const m of world.monsters) {
        if (m.active && m.hp > 0 && Math.abs(m.x - gCenter) < 80 && m.y > nearestGate.y - 30 && m.y < world.squadY) {
          blockHp += m.hp;
        }
      }

      if (g.lockHp > 0) {
        if (!includeFutureShoot || curDps * timeLeft < (g.lockHp + blockHp) * 1.05) {
          return -180;
        }
      }

      const penalty = curDps * timeLeft >= blockHp ? 0 : 135;

      if (g.isMystery) {
        const steps = includeFutureShoot
          ? Math.floor((g.energyProgress + estEnergy) / Math.max(1, g.energyPerStep))
          : 0;
        return (steps >= g.mysteryStepsLeft ? 115 : 52) - penalty;
      }

      let projVal = g.value;
      if (includeFutureShoot && g.shootable && !g.isMaxed) {
        const steps = Math.floor((g.energyProgress + estEnergy) / Math.max(1, g.energyPerStep));
        projVal = Math.min(g.maxValue, g.value + steps * g.stepValue);
        if (g.kind === 'add_frog' && g.value < 0 && projVal >= 0) projVal += 1;
      }

      if (g.kind === 'hero_unlocked') {
        const earlyWeight = world.totalFrogCount <= 6 ? 115 : Math.max(42, 95 - world.totalFrogCount * 4);
        return earlyWeight - penalty;
      }
      if (g.kind === 'hero_promote') {
        return (110 + Math.min(14, world.totalFrogCount) * 8) - penalty;
      }
      if (g.kind === 'mult_frog') return Math.min(18, world.totalFrogCount) * 26 * Math.max(1, g.value - 1) - penalty;
      if (g.kind === 'add_frog') return projVal * 28 - penalty;
      if (g.kind === 'spread') return 92 - penalty;
      if (g.kind === 'pierce') return (88 + projVal * 20) - penalty;
      if (g.kind === 'ricochet') return (96 + projVal * 22) - penalty;
      if (g.kind === 'boss_slayer') return (72 + projVal * 2.1) - penalty;
      if (g.kind === 'frenzy') return (64 + projVal * 2.4 + (g.isMaxed ? 45 : 0)) - penalty;
      if (g.kind === 'ult_charge') return (58 + projVal * 1.1) - penalty;
      if (g.kind === 'shield') return (62 + (3 - world.shieldCharges) * 18) - penalty;
      if (g.kind === 'crit') return 76 - penalty;
      return projVal * 1.5 - penalty;
    };

    const farEnough = nearestGate.y < world.squadY - 78;
    const s0 = scoreGate(0, farEnough);
    const s1 = scoreGate(1, farEnough);
    const chosenGate = s0 >= s1 ? nearestGate.gates[0] : nearestGate.gates[1];
    const idealLaneX = world.laneCenterX(chosenGate.lane);
    const safeMin = chosenGate.x + 26;
    const safeMax = chosenGate.x + chosenGate.w - 26;
    return clampX(Math.max(safeMin, Math.min(safeMax, idealLaneX)));
  }

  // Priority 4: Highest-threat lowest monster on road
  let threatX = ROAD_CENTER;
  let maxY = -999;
  for (const m of world.monsters) {
    if (m.active && m.hp > 0 && m.y > maxY) {
      maxY = m.y;
      threatX = m.x;
    }
  }
  return clampX(threatX);
}

export function chooseBotTargetPos(world: CombatWorld, profile: BotProfile): { x: number; y: number } {
  const x = chooseBotTargetX(world, profile);
  let y = SQUAD_Y;

  if (profile !== 'naive') {
    for (const hz of world.hazards) {
      if (hz.active && hz.kind === 'lava_geyser' && !hz.triggered && Math.abs(hz.y - y) < hz.radius + 22) {
        y = hz.y > 520 ? Math.max(380, hz.y - 88) : Math.min(732, hz.y + 88);
      }
    }
    if (world.boss.active && world.boss.enraged) {
      y = 712;
    }
  }
  return { x, y };
}

const SKILL_PRIORITY: readonly RogueSkillId[] = [
  'hyper_gatling',
  'multishot_fan',
  'chain_thunder',
  'ricochet_plus',
  'giant_pierce',
  'emergency_squad',
  'frost_nova',
  'ult_overcharge'
];

export function stepBotDecision(world: CombatWorld, profile: BotProfile): void {
  if (world.pendingDraftChoices.length > 0) {
    if (profile === 'naive') {
      world.pickRogueSkill(world.pendingDraftChoices[0]);
    } else {
      let picked = world.pendingDraftChoices[0];
      let bestRank = 999;
      for (const cid of world.pendingDraftChoices) {
        const idx = SKILL_PRIORITY.indexOf(cid);
        if (idx >= 0 && idx < bestRank) {
          bestRank = idx;
          picked = cid;
        }
      }
      world.pickRogueSkill(picked);
    }
  }

  if (profile !== 'naive' && world.ultCharge >= 100) {
    let dangerMobs = 0;
    for (const m of world.monsters) {
      if (m.active && m.hp > 0 && m.y > 160) dangerMobs++;
    }
    if (world.boss.active || dangerMobs >= 5) {
      world.triggerUltimate();
    }
  }

  const pos = chooseBotTargetPos(world, profile);
  world.setTargetPos(pos.x, pos.y);
}
