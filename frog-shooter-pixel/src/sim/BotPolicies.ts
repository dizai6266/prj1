import {
  CombatWorld,
  MAX_SQUAD_X,
  MIN_SQUAD_X,
  ROAD_CENTER,
  SQUAD_Y
} from '../core/combat/CombatWorld';
import { RogueSkillId } from '../core/combat/RogueSkills';

export type BotProfile = 'smart' | 'average' | 'naive';

function clampX(x: number, world?: CombatWorld): number {
  const minX = world ? world.corridorMinX : MIN_SQUAD_X;
  const maxX = world ? world.corridorMaxX : MAX_SQUAD_X;
  return Math.max(minX, Math.min(maxX, x));
}

export function chooseBotTargetX(world: CombatWorld, profile: BotProfile): number {
  // Pos 6 Fun Finale: aim straight at Giant Golden Vault Chest!
  if (world.funVaultChest.active) {
    return clampX(world.funVaultChest.x, world);
  }

  // Dodge imminent lava geyser, road obstacles (barricade / saw_blade), and enemyHazards if smart/average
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

    // Active road obstacle slalom avoidance (barricade / saw_blade) + safe-lane coin/boost scooping!
    let nearestObstacleDanger = false;
    for (const ob of world.obstacles) {
      if (!ob.active) continue;
      if ((ob.kind === 'barricade' || ob.kind === 'saw_blade') && ob.y > world.squadY - 220 && ob.y < world.squadY + 34) {
        nearestObstacleDanger = true;
        break;
      }
    }
    if (nearestObstacleDanger) {
      const candidates =
        world.stageRuleMode === 'narrow_bridge'
          ? [114, 150, 188, 225, 262, 300, 336]
          : [64, 114, 165, 225, 285, 336, 386];
      let bestX = world.squadX;
      let bestScore = -1e9;
      for (const cx of candidates) {
        let score = -Math.abs(cx - world.squadX) * 0.12;
        for (const ob of world.obstacles) {
          if (!ob.active) continue;
          if (ob.y < world.squadY - 240 || ob.y > world.squadY + 36) continue;
          if (ob.kind === 'barricade') {
            const margin = ob.w * 0.5 + 34;
            if (Math.abs(cx - ob.x) < margin) {
              score -= 3200 - Math.max(0, world.squadY - ob.y) * 6;
            }
          } else if (ob.kind === 'saw_blade') {
            const tHit = Math.max(0, (world.squadY - ob.y) / Math.max(40, ob.vy));
            const predX = Math.max(66, Math.min(384, ob.x + ob.vx * Math.min(0.65, tHit)));
            if (Math.abs(cx - predX) < ob.radius + 42) {
              score -= 2600;
            }
          } else if (ob.kind === 'boost_pad' && Math.abs(cx - ob.x) < 42) {
            score += 360;
          } else if (ob.kind === 'coin_orb' && Math.abs(cx - ob.x) < 34) {
            score += 180;
          }
        }
        for (const eh of world.enemyHazards) {
          if (!eh.active || eh.telegraphTimer > 0.65) continue;
          if (eh.kind === 'laser_col' && Math.abs(cx - eh.x) < eh.width * 0.5 + 28) score -= 2800;
          if (eh.kind === 'meteor_ring' && Math.abs(world.squadY - eh.y) < eh.radius + 32 && Math.abs(cx - eh.x) < eh.radius + 28) {
            score -= 2200;
          }
        }
        if (score > bestScore) {
          bestScore = score;
          bestX = cx;
        }
      }
      return clampX(bestX, world);
    }
    if (profile === 'smart' && !world.boss.active) {
      // Find a safe X away from active/imminent laser_col & meteor_ring hazards!
      const isDangerX = (testX: number): boolean => {
        for (const eh of world.enemyHazards) {
          if (!eh.active) continue;
          if (eh.telegraphTimer > 0.55) continue;
          if (eh.kind === 'laser_col' && Math.abs(testX - eh.x) < eh.width * 0.5 + 24) return true;
          if (
            eh.kind === 'meteor_ring' &&
            Math.abs(world.squadY - eh.y) < eh.radius + 26 &&
            Math.abs(testX - eh.x) < eh.radius + 24
          ) {
            return true;
          }
        }
        return false;
      };
      if (isDangerX(world.squadX)) {
        const candidates =
          world.stageRuleMode === 'narrow_bridge'
            ? [116, 152, 188, 225, 262, 298, 334]
            : [70, 128, 185, 225, 265, 322, 380];
        let bestX = world.squadX;
        let bestDist = Infinity;
        for (const cx of candidates) {
          if (!isDangerX(cx)) {
            const d = Math.abs(cx - world.squadX);
            if (d < bestDist) {
              bestDist = d;
              bestX = cx;
            }
          }
        }
        if (bestDist < Infinity) return clampX(bestX, world);
      }
    }
  }

  if (world.boss.active) {
    let aim = world.boss.x;
    if (profile === 'smart') {
      // Bullet-hell micro-dodger: score 9 X-positions across active corridor to dodge spirals, homing missiles, lasers & meteors!
      const rawSlots =
        world.stageRuleMode === 'narrow_bridge'
          ? [112, 140, 168, 196, 225, 254, 282, 310, 338]
          : [58, 96, 138, 182, 225, 268, 312, 354, 392];
      const slots = rawSlots;
      let bestX = aim;
      let bestScore = -1e9;
      for (const sx of slots) {
        let score = -Math.abs(sx - world.boss.x) * 0.22 - Math.abs(sx - world.squadX) * 0.08;
        for (const bp of world.bossProjectiles) {
          if (!bp.active) continue;
          if (bp.y < world.squadY - 230 || bp.y > world.squadY + 24) continue;
          const tHit = bp.vy > 20 ? Math.max(0, (world.squadY - bp.y) / bp.vy) : 0.25;
          const projX = bp.x + bp.vx * Math.min(0.6, tHit);
          const dx = Math.abs(sx - projX);
          const safeR = 46 + bp.radius;
          if (dx < safeR) {
            score -= (safeR - dx) * (bp.kind === 'homing' ? 22 : 16) * (bp.damage || 1);
          }
        }
        for (const eh of world.enemyHazards) {
          if (!eh.active || eh.telegraphTimer > 0.72) continue;
          if (eh.kind === 'laser_col') {
            const dx = Math.abs(sx - eh.x);
            const safeW = eh.width * 0.5 + 32;
            if (dx < safeW) score -= 2400 * (eh.damage || 2);
          } else if (eh.kind === 'meteor_ring' && Math.abs(world.squadY - eh.y) < eh.radius + 40) {
            const dx = Math.abs(sx - eh.x);
            if (dx < eh.radius + 32) score -= 1800 * (eh.damage || 2);
          }
        }
        for (const m of world.monsters) {
          if (!m.active || m.y < world.squadY - 120 || m.y > world.squadY + 24) continue;
          const dx = Math.abs(sx - m.x);
          if (dx < m.radius + 42) score -= 900;
        }
        // In Bounty Mode, opportunistically step through safe approaching buff gates to snowball squad size & shields!
        if (world.isBountyMode) {
          for (const gp of world.gatePairs) {
            if (!gp.active || gp.y < world.squadY - 220 || gp.y > world.squadY + 12) continue;
            for (const g of gp.gates) {
              if (g.collected || g.lockHp > 0) continue;
              const isGood = g.kind === 'hero_unlocked' || g.kind === 'hero_promote' || g.value > 0;
              if (isGood && sx >= g.x + 12 && sx <= g.x + g.w - 12) {
                score += 240;
              }
            }
          }
        }
        if (score > bestScore) {
          bestScore = score;
          bestX = sx;
        }
      }
      return clampX(bestX, world);
    }
    if (profile === 'average') {
      const dodgeWindowY = world.squadY - 140;
      for (const bp of world.bossProjectiles) {
        if (bp.active && bp.y > dodgeWindowY && bp.y < world.squadY + 18 && Math.abs(bp.x - aim) < 44) {
          aim = bp.x > ROAD_CENTER ? clampX(bp.x - 108, world) : clampX(bp.x + 108, world);
          break;
        }
      }
    }
    return clampX(aim, world);
  }

  // Priority 1.5: Focus-fire armored Enemy Siege Towers before they flood the lane!
  if (profile === 'smart') {
    for (const ob of world.obstacles) {
      if (ob.active && ob.kind === 'enemy_tower' && ob.y > 40) {
        let bulletNear = false;
        for (const bp of world.bossProjectiles) {
          if (bp.active && bp.y > world.squadY - 150 && bp.y < world.squadY + 14 && Math.abs(bp.x - world.squadX) < 42) {
            bulletNear = true;
            break;
          }
        }
        if (!bulletNear) return clampX(ob.x, world);
      }
    }
  }

  // Dodge monster homing/spore projectiles before Boss spawns (smart only)
  if (profile === 'smart') {
    for (const bp of world.bossProjectiles) {
      if (
        bp.active &&
        bp.y > world.squadY - 150 &&
        bp.y < world.squadY + 14 &&
        Math.abs(bp.x - world.squadX) < 42
      ) {
        return clampX(bp.x > ROAD_CENTER ? bp.x - 95 : bp.x + 95, world);
      }
    }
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
          return clampX(m.x, world);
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
      return clampX(br.x, world);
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
    return clampX(Math.max(safeMin, Math.min(safeMax, idealLaneX)), world);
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
  return clampX(threatX, world);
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
    if (profile === 'smart') {
      // True 2D Y-evasion for horizontal cross lasers and targeted meteor blast rings!
      for (const eh of world.enemyHazards) {
        if (!eh.active || eh.telegraphTimer > 0.65) continue;
        if (eh.kind === 'laser_row' && Math.abs(eh.y - y) < eh.width * 0.5 + 34) {
          y = eh.y > 580 ? Math.max(430, eh.y - 96) : Math.min(736, eh.y + 96);
        } else if (
          eh.kind === 'meteor_ring' &&
          Math.abs(eh.x - x) < eh.radius + 26 &&
          Math.abs(eh.y - y) < eh.radius + 28
        ) {
          y = eh.y > 580 ? Math.max(440, eh.y - 94) : Math.min(736, eh.y + 94);
        }
      }
    }
    if (world.boss.active && world.boss.enraged && y === SQUAD_Y) {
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
