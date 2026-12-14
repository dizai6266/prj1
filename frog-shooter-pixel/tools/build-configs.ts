import fs from 'node:fs';
import path from 'node:path';
import {
  BarrelReward,
  BossConfigSchema,
  BossId,
  ConfigBundle,
  ConfigBundleSchema,
  EconomyConfigSchema,
  GateKindSchema,
  GateSpec,
  HazardKindSchema,
  HeroConfigSchema,
  HeroId,
  HeroIdSchema,
  MonsterConfigSchema,
  MonsterId,
  MonsterIdSchema,
  StageConfig,
  StageTierSchema,
  ThemeIdSchema,
  TimelineEvent,
  UpgradeConfigSchema,
  UpgradeId
} from '../src/config/schema';

export interface CsvRow {
  lineNum: number;
  data: Record<string, string>;
}

export function parseCsvContent(fileName: string, content: string): CsvRow[] {
  const lines = content
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim());
  if (lines.length < 2) {
    throw new Error(`[ConfigError] ${fileName}:1 CSV file must have header and at least 1 data row`);
  }
  const headers = lines[0].split(',').map((h) => h.trim());
  const rows: CsvRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw || raw.startsWith('#')) continue;
    const cols = raw.split(',').map((c) => c.trim());
    if (cols.length !== headers.length) {
      throw new Error(
        `[ConfigError] ${fileName}:${i + 1} expected ${headers.length} columns (${headers.join(',')}), got ${cols.length}`
      );
    }
    const rec: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      rec[headers[c]] = cols[c];
    }
    rows.push({ lineNum: i + 1, data: rec });
  }
  return rows;
}

function parseNum(file: string, line: number, col: string, val: string): number {
  const n = Number(val);
  if (!Number.isFinite(n)) {
    throw new Error(`[ConfigError] ${file}:${line} column '${col}' must be a valid number, got '${val}'`);
  }
  return n;
}

export function compileConfigsFromDir(configDir: string): ConfigBundle {
  const readCsv = (name: string) => {
    const p = path.join(configDir, name);
    if (!fs.existsSync(p)) {
      throw new Error(`[ConfigError] Missing required CSV table: ${p}`);
    }
    return parseCsvContent(name, fs.readFileSync(p, 'utf-8'));
  };

  // 1. Economy
  const econRows = readCsv('economy.csv');
  const rawEcon: Record<string, number> = {};
  for (const r of econRows) {
    rawEcon[r.data.key] = parseNum('economy.csv', r.lineNum, 'value', r.data.value);
  }
  const economy = EconomyConfigSchema.parse(rawEcon);

  // 2. Heroes
  const heroRows = readCsv('heroes.csv');
  const heroes = {} as Record<HeroId, ReturnType<typeof HeroConfigSchema.parse>>;
  const heroOrder: HeroId[] = [];
  for (const r of heroRows) {
    const d = r.data;
    const parsed = HeroConfigSchema.safeParse({
      id: d.id,
      name: d.name,
      roleTag: d.roleTag,
      colorHex: d.colorHex,
      unlockedByDefault: d.unlockedByDefault === 'true',
      unlockMode: d.unlockMode || (d.unlockedByDefault === 'true' ? 'default' : 'purify'),
      unlockStageReq: d.unlockStageReq !== undefined ? parseNum('heroes.csv', r.lineNum, 'unlockStageReq', d.unlockStageReq) : 0,
      unlockAdCount: d.unlockAdCount !== undefined ? parseNum('heroes.csv', r.lineNum, 'unlockAdCount', d.unlockAdCount) : 0,
      faction: d.faction || 'basic',
      heroClass: d.heroClass || 'striker',
      unlockCost: parseNum('heroes.csv', r.lineNum, 'unlockCost', d.unlockCost),
      baseUpgradeCost: parseNum('heroes.csv', r.lineNum, 'baseUpgradeCost', d.baseUpgradeCost),
      upgradeCostGrowth: parseNum('heroes.csv', r.lineNum, 'upgradeCostGrowth', d.upgradeCostGrowth),
      levelDmgGrowth: parseNum('heroes.csv', r.lineNum, 'levelDmgGrowth', d.levelDmgGrowth),
      fireInterval: parseNum('heroes.csv', r.lineNum, 'fireInterval', d.fireInterval),
      dmgMult: parseNum('heroes.csv', r.lineNum, 'dmgMult', d.dmgMult),
      pellets: parseNum('heroes.csv', r.lineNum, 'pellets', d.pellets),
      spreadAngle: parseNum('heroes.csv', r.lineNum, 'spreadAngle', d.spreadAngle),
      pierce: parseNum('heroes.csv', r.lineNum, 'pierce', d.pierce),
      critChance: parseNum('heroes.csv', r.lineNum, 'critChance', d.critChance),
      critMult: parseNum('heroes.csv', r.lineNum, 'critMult', d.critMult),
      aoeRadius: parseNum('heroes.csv', r.lineNum, 'aoeRadius', d.aoeRadius),
      aoeMult: parseNum('heroes.csv', r.lineNum, 'aoeMult', d.aoeMult),
      burnDpsMult: parseNum('heroes.csv', r.lineNum, 'burnDpsMult', d.burnDpsMult),
      chainTargets: parseNum('heroes.csv', r.lineNum, 'chainTargets', d.chainTargets),
      chainMult: parseNum('heroes.csv', r.lineNum, 'chainMult', d.chainMult),
      shieldCooldown: parseNum('heroes.csv', r.lineNum, 'shieldCooldown', d.shieldCooldown),
      desc: d.desc
    });
    if (!parsed.success) {
      throw new Error(`[ConfigError] heroes.csv:${r.lineNum} ${parsed.error.issues[0].message}`);
    }
    heroes[parsed.data.id] = parsed.data;
    heroOrder.push(parsed.data.id);
  }

  // 3. Monsters
  const monsterRows = readCsv('monsters.csv');
  const monsters = {} as Record<MonsterId, ReturnType<typeof MonsterConfigSchema.parse>>;
  for (const r of monsterRows) {
    const d = r.data;
    const parsed = MonsterConfigSchema.safeParse({
      id: d.id,
      name: d.name,
      baseHp: parseNum('monsters.csv', r.lineNum, 'baseHp', d.baseHp),
      speed: parseNum('monsters.csv', r.lineNum, 'speed', d.speed),
      radius: parseNum('monsters.csv', r.lineNum, 'radius', d.radius),
      coins: parseNum('monsters.csv', r.lineNum, 'coins', d.coins),
      trait: d.trait || 'none'
    });
    if (!parsed.success) {
      throw new Error(`[ConfigError] monsters.csv:${r.lineNum} ${parsed.error.issues[0].message}`);
    }
    monsters[parsed.data.id] = parsed.data;
  }

  // 4. Bosses (with foreign-key check on summonType -> monsters & purifyHeroId -> heroes)
  const bossRows = readCsv('bosses.csv');
  const bosses = {} as Record<BossId, ReturnType<typeof BossConfigSchema.parse>>;
  for (const r of bossRows) {
    const d = r.data;
    if (!(d.summonType in monsters)) {
      throw new Error(
        `[ConfigError] bosses.csv:${r.lineNum} foreign key summonType='${d.summonType}' does not exist in monsters.csv`
      );
    }
    if (d.purifyHeroId && !(d.purifyHeroId in heroes)) {
      throw new Error(
        `[ConfigError] bosses.csv:${r.lineNum} foreign key purifyHeroId='${d.purifyHeroId}' does not exist in heroes.csv`
      );
    }
    const parsed = BossConfigSchema.safeParse({
      id: d.id,
      name: d.name,
      bossTier: d.bossTier,
      purifyHeroId: d.purifyHeroId ? d.purifyHeroId : undefined,
      colorHex: d.colorHex,
      radius: parseNum('bosses.csv', r.lineNum, 'radius', d.radius),
      speed: parseNum('bosses.csv', r.lineNum, 'speed', d.speed),
      enrageHpPct: parseNum('bosses.csv', r.lineNum, 'enrageHpPct', d.enrageHpPct),
      enrageSpeedMult: parseNum('bosses.csv', r.lineNum, 'enrageSpeedMult', d.enrageSpeedMult),
      enrageAttackMult: parseNum('bosses.csv', r.lineNum, 'enrageAttackMult', d.enrageAttackMult),
      telegraphSec: parseNum('bosses.csv', r.lineNum, 'telegraphSec', d.telegraphSec),
      summonType: d.summonType,
      summonCount: parseNum('bosses.csv', r.lineNum, 'summonCount', d.summonCount),
      summonInterval: parseNum('bosses.csv', r.lineNum, 'summonInterval', d.summonInterval),
      attackInterval: parseNum('bosses.csv', r.lineNum, 'attackInterval', d.attackInterval),
      projSpeed: parseNum('bosses.csv', r.lineNum, 'projSpeed', d.projSpeed),
      maxPhases: d.maxPhases !== undefined ? (parseNum('bosses.csv', r.lineNum, 'maxPhases', d.maxPhases) as 1 | 2 | 3 | 4) : 2,
      phase2HpPct: d.phase2HpPct !== undefined ? parseNum('bosses.csv', r.lineNum, 'phase2HpPct', d.phase2HpPct) : 0.58,
      phase3HpPct: d.phase3HpPct !== undefined ? parseNum('bosses.csv', r.lineNum, 'phase3HpPct', d.phase3HpPct) : 0.30,
      phase4HpPct: d.phase4HpPct !== undefined ? parseNum('bosses.csv', r.lineNum, 'phase4HpPct', d.phase4HpPct) : 0.22,
      phase2Mechanic: d.phase2Mechanic || 'escort_phalanx',
      phase3Mechanic: d.phase3Mechanic || 'weakness_shield',
      phase4Mechanic: d.phase4Mechanic || 'cross_laser',
      phase3ColorHex: d.phase3ColorHex || '#F59E0B'
    });
    if (!parsed.success) {
      throw new Error(`[ConfigError] bosses.csv:${r.lineNum} ${parsed.error.issues[0].message}`);
    }
    bosses[parsed.data.id] = parsed.data;
  }

  // 5. Upgrades
  const upgRows = readCsv('upgrades.csv');
  const upgrades = {} as Record<UpgradeId, ReturnType<typeof UpgradeConfigSchema.parse>>;
  const upgradeOrder: UpgradeId[] = [];
  for (const r of upgRows) {
    const d = r.data;
    const parsed = UpgradeConfigSchema.safeParse({
      id: d.id,
      name: d.name,
      baseCost: parseNum('upgrades.csv', r.lineNum, 'baseCost', d.baseCost),
      costGrowth: parseNum('upgrades.csv', r.lineNum, 'costGrowth', d.costGrowth),
      maxLv: parseNum('upgrades.csv', r.lineNum, 'maxLv', d.maxLv),
      formula: d.formula,
      baseVal: parseNum('upgrades.csv', r.lineNum, 'baseVal', d.baseVal),
      expFactor: parseNum('upgrades.csv', r.lineNum, 'expFactor', d.expFactor),
      linearStep: parseNum('upgrades.csv', r.lineNum, 'linearStep', d.linearStep)
    });
    if (!parsed.success) {
      throw new Error(`[ConfigError] upgrades.csv:${r.lineNum} ${parsed.error.issues[0].message}`);
    }
    upgrades[parsed.data.id] = parsed.data;
    upgradeOrder.push(parsed.data.id);
  }

  // 6. Chunks & Stage Events
  const chunkRows = readCsv('chunks.csv');
  const chunkTemplates: ConfigBundle['chunkTemplates'] = {};
  for (const r of chunkRows) {
    chunkTemplates[r.data.chunkId] = {
      chunkId: r.data.chunkId,
      role: r.data.role,
      duration: parseNum('chunks.csv', r.lineNum, 'duration', r.data.duration),
      rawEvents: []
    };
  }

  const eventRows = readCsv('stage_events.csv');

  const parseGateToken = (file: string, line: number, token: string, hpScale: number): GateSpec => {
    const [coreToken, ...modTokens] = token.split('@');
    const parts = coreToken.split(':');
    const kindRes = GateKindSchema.safeParse(parts[0]);
    if (!kindRes.success) {
      throw new Error(`[ConfigError] ${file}:${line} invalid gate kind '${parts[0]}' in '${token}'`);
    }
    const kind = kindRes.data;
    const initValue = parseNum(file, line, 'gateInitVal', parts[1] ?? '1');

    let spec: GateSpec;
    if (kind === 'hero_unlocked' || kind === 'hero_promote') {
      let preferredHero: HeroId | undefined;
      if (parts[2]) {
        const hRes = HeroIdSchema.safeParse(parts[2]);
        if (!hRes.success || !(hRes.data in heroes)) {
          throw new Error(`[ConfigError] ${file}:${line} unknown hero foreign key '${parts[2]}'`);
        }
        preferredHero = hRes.data;
      }
      spec = {
        kind,
        initValue,
        shootable: false,
        stepEnergyMult: 1,
        stepValue: 0,
        maxValue: initValue,
        preferredHero
      };
    } else if (parts.length >= 5) {
      spec = {
        kind,
        initValue,
        shootable: true,
        stepEnergyMult: parseNum(file, line, 'stepEnergyMult', parts[2]),
        stepValue: parseNum(file, line, 'stepValue', parts[3]),
        maxValue: parseNum(file, line, 'maxValue', parts[4])
      };
    } else {
      spec = {
        kind,
        initValue,
        shootable: false,
        stepEnergyMult: 1,
        stepValue: 0,
        maxValue: initValue
      };
    }

    for (const mod of modTokens) {
      if (!mod) continue;
      if (mod.startsWith('osc=')) {
        const val = parseNum(file, line, 'oscillateAmp', mod.slice(4));
        if (val < 0 || val > 100) {
          throw new Error(`[ConfigError] ${file}:${line} gate osc amplitude must be 0..100, got ${val}`);
        }
        spec.oscillateAmp = val;
      } else if (mod === 'mystery') {
        spec.isMystery = true;
        spec.shootable = true;
        spec.stepEnergyMult = 1.0;
      } else if (mod.startsWith('lock=')) {
        const mult = parseNum(file, line, 'lockMult', mod.slice(5));
        if (mult < 0) {
          throw new Error(`[ConfigError] ${file}:${line} gate lock multiplier must be >= 0, got ${mult}`);
        }
        spec.lockHp = mult === 0 ? 0 : Math.max(1, Math.round(mult * hpScale * 32));
      } else {
        throw new Error(`[ConfigError] ${file}:${line} unknown gate modifier '@${mod}' in '${token}'`);
      }
    }

    return spec;
  };

  const materializeEvent = (
    file: string,
    line: number,
    timeSec: number,
    eventType: string,
    laneNum: number,
    arg1: string,
    arg2: string,
    arg3: string,
    arg4: string,
    hpScale: number,
    isChunk: boolean
  ): TimelineEvent => {
    if (laneNum !== 0 && laneNum !== 1) {
      throw new Error(`[ConfigError] ${file}:${line} lane must be 0 or 1, got ${laneNum}`);
    }
    const lane = laneNum as 0 | 1;

    if (eventType === 'monsters') {
      const mRes = MonsterIdSchema.safeParse(arg1);
      if (!mRes.success || !(mRes.data in monsters)) {
        throw new Error(`[ConfigError] ${file}:${line} unknown monsterId foreign key '${arg1}'`);
      }
      const count = parseNum(file, line, 'count', arg2);
      const hpArg = parseNum(file, line, 'hp', arg3);
      const exactHp = isChunk
        ? Math.max(1, Math.round(monsters[mRes.data].baseHp * hpScale * hpArg))
        : Math.max(1, Math.round(hpArg));
      const spacingY = arg4 && arg4 !== '-' ? parseNum(file, line, 'spacingY', arg4) : 26;
      return {
        timeSec: Number(timeSec.toFixed(2)),
        type: 'monsters',
        lane,
        monsterId: mRes.data,
        count,
        exactHp,
        spacingY
      };
    }

    if (eventType === 'gate_pair') {
      return {
        timeSec: Number(timeSec.toFixed(2)),
        type: 'gate_pair',
        left: parseGateToken(file, line, arg1, hpScale),
        right: parseGateToken(file, line, arg2, hpScale)
      };
    }

    if (eventType === 'barrel') {
      const rwParts = arg1.split(':');
      const rwKind = rwParts[0];
      let reward: BarrelReward;
      let isTrial = false;
      const label = arg4 && arg4 !== '-' ? arg4 : '神秘补给';

      if (rwKind === 'trial_hero') {
        const hRes = HeroIdSchema.safeParse(rwParts[1]);
        if (!hRes.success || !(hRes.data in heroes)) {
          throw new Error(`[ConfigError] ${file}:${line} unknown trial_hero foreign key '${rwParts[1]}'`);
        }
        isTrial = true;
        reward = { type: 'trial_hero', heroId: hRes.data, label };
      } else if (rwKind === 'unlocked_hero') {
        const hRes = HeroIdSchema.safeParse(rwParts[1]);
        if (!hRes.success || !(hRes.data in heroes)) {
          throw new Error(`[ConfigError] ${file}:${line} unknown unlocked_hero foreign key '${rwParts[1]}'`);
        }
        reward = { type: 'unlocked_hero', preferredHero: hRes.data, label };
      } else if (rwKind === 'spread') {
        reward = { type: 'spread', value: parseNum(file, line, 'spreadVal', rwParts[1] ?? '1'), label };
      } else if (rwKind === 'atk') {
        reward = { type: 'atk', value: parseNum(file, line, 'atkVal', rwParts[1] ?? '30'), label };
      } else if (rwKind === 'rate') {
        reward = { type: 'rate', value: parseNum(file, line, 'rateVal', rwParts[1] ?? '30'), label };
      } else if (rwKind === 'rogue_draft') {
        reward = { type: 'rogue_draft', label };
      } else {
        throw new Error(`[ConfigError] ${file}:${line} unknown barrel reward kind '${rwKind}'`);
      }

      const rawBarrelHp = parseNum(file, line, 'barrelHp', arg2);
      const hp = isChunk ? Math.max(10, Math.round(rawBarrelHp * hpScale)) : Math.max(10, Math.round(rawBarrelHp));

      let guard: { monsterId: MonsterId; count: number; exactHp: number } | undefined;
      if (arg3 && arg3 !== '-') {
        const gParts = arg3.split(':');
        const gmRes = MonsterIdSchema.safeParse(gParts[0]);
        if (!gmRes.success || !(gmRes.data in monsters)) {
          throw new Error(`[ConfigError] ${file}:${line} unknown guard monsterId '${gParts[0]}'`);
        }
        const gCount = parseNum(file, line, 'guardCount', gParts[1] ?? '1');
        const gHpArg = parseNum(file, line, 'guardHp', gParts[2] ?? '1');
        const gHp = isChunk
          ? Math.max(1, Math.round(monsters[gmRes.data].baseHp * hpScale * gHpArg))
          : Math.max(1, Math.round(gHpArg));
        guard = { monsterId: gmRes.data, count: gCount, exactHp: gHp };
      }

      return {
        timeSec: Number(timeSec.toFixed(2)),
        type: 'barrel',
        lane,
        hp,
        isTrial,
        reward,
        guard
      };
    }

    if (eventType === 'hazard') {
      const hRes = HazardKindSchema.safeParse(arg1);
      if (!hRes.success) {
        throw new Error(`[ConfigError] ${file}:${line} unknown hazard kind '${arg1}'`);
      }
      return {
        timeSec: Number(timeSec.toFixed(2)),
        type: 'hazard',
        kind: hRes.data,
        lane
      };
    }

    throw new Error(`[ConfigError] ${file}:${line} unknown eventType '${eventType}'`);
  };

  const stageDirectEvents: Record<string, { line: number; row: Record<string, string> }[]> = {};
  for (const r of eventRows) {
    const d = r.data;
    if (d.ownerType === 'stage') {
      if (!stageDirectEvents[d.ownerId]) stageDirectEvents[d.ownerId] = [];
      stageDirectEvents[d.ownerId].push({ line: r.lineNum, row: d });
    } else if (d.ownerType === 'chunk') {
      const chk = chunkTemplates[d.ownerId];
      if (!chk) {
        throw new Error(
          `[ConfigError] stage_events.csv:${r.lineNum} chunk foreign key '${d.ownerId}' not found in chunks.csv`
        );
      }
      // Validate event syntax upfront at hpScale=1
      materializeEvent(
        'stage_events.csv',
        r.lineNum,
        parseNum('stage_events.csv', r.lineNum, 'timeSec', d.timeSec),
        d.eventType,
        parseNum('stage_events.csv', r.lineNum, 'lane', d.lane),
        d.arg1,
        d.arg2,
        d.arg3,
        d.arg4,
        1.0,
        true
      );
      chk.rawEvents.push({
        offsetSec: parseNum('stage_events.csv', r.lineNum, 'timeSec', d.timeSec),
        eventType: d.eventType as 'monsters' | 'gate_pair' | 'barrel' | 'hazard',
        lane: parseNum('stage_events.csv', r.lineNum, 'lane', d.lane) as 0 | 1,
        arg1: d.arg1,
        arg2: d.arg2,
        arg3: d.arg3,
        arg4: d.arg4
      });
    } else {
      throw new Error(`[ConfigError] stage_events.csv:${r.lineNum} invalid ownerType '${d.ownerType}'`);
    }
  }

  // 7. Stages
  const stageRows = readCsv('stages.csv');
  const stages: StageConfig[] = [];
  for (const r of stageRows) {
    const d = r.data;
    const id = parseNum('stages.csv', r.lineNum, 'id', d.id);
    if (!(d.bossId in bosses)) {
      throw new Error(`[ConfigError] stages.csv:${r.lineNum} bossId '${d.bossId}' does not exist in bosses.csv`);
    }
    const tierRes = StageTierSchema.safeParse(d.tierTag);
    if (!tierRes.success) {
      throw new Error(`[ConfigError] stages.csv:${r.lineNum} invalid tierTag '${d.tierTag}'`);
    }
    const themeRes = ThemeIdSchema.safeParse(d.themeId);
    if (!themeRes.success) {
      throw new Error(`[ConfigError] stages.csv:${r.lineNum} invalid themeId '${d.themeId}'`);
    }

    const hpScale = parseNum('stages.csv', r.lineNum, 'hpScale', d.hpScale);
    const duration = parseNum('stages.csv', r.lineNum, 'duration', d.duration);
    const events: TimelineEvent[] = [];

    if (d.chunkSequence && d.chunkSequence.length > 0) {
      const chunkIds = d.chunkSequence.split(';').map((s) => s.trim()).filter(Boolean);
      let cursorTime = 0.2;
      for (const cid of chunkIds) {
        const chk = chunkTemplates[cid];
        if (!chk) {
          throw new Error(
            `[ConfigError] stages.csv:${r.lineNum} chunkId '${cid}' in chunkSequence does not exist in chunks.csv`
          );
        }
        for (const ce of chk.rawEvents) {
          const evTime = cursorTime + ce.offsetSec;
          if (evTime > duration) {
            throw new Error(
              `[ConfigError] stages.csv:${r.lineNum} expanded chunk '${cid}' event timeSec (${evTime.toFixed(2)}s) exceeds stage ${id} duration (${duration}s)`
            );
          }
          events.push(
            materializeEvent(
              'stages.csv',
              r.lineNum,
              evTime,
              ce.eventType,
              ce.lane,
              ce.arg1,
              ce.arg2,
              ce.arg3,
              ce.arg4,
              hpScale,
              true
            )
          );
        }
        cursorTime += chk.duration;
      }
    } else {
      const direct = stageDirectEvents[String(id)] || [];
      if (direct.length === 0) {
        throw new Error(
          `[ConfigError] stages.csv:${r.lineNum} Stage ${id} has neither chunkSequence nor rows in stage_events.csv`
        );
      }
      for (const item of direct) {
        const tSec = parseNum('stage_events.csv', item.line, 'timeSec', item.row.timeSec);
        if (tSec > duration) {
          throw new Error(
            `[ConfigError] stage_events.csv:${item.line} event timeSec (${tSec}s) exceeds stage ${id} duration (${duration}s)`
          );
        }
        events.push(
          materializeEvent(
            'stage_events.csv',
            item.line,
            tSec,
            item.row.eventType,
            parseNum('stage_events.csv', item.line, 'lane', item.row.lane),
            item.row.arg1,
            item.row.arg2,
            item.row.arg3,
            item.row.arg4,
            hpScale,
            false
          )
        );
      }
    }

    events.sort((a, b) => a.timeSec - b.timeSec);

    stages.push({
      id,
      name: d.name,
      designGoal: d.designGoal,
      tierTag: tierRes.data,
      recPower: parseNum('stages.csv', r.lineNum, 'recPower', d.recPower),
      clearBonus: parseNum('stages.csv', r.lineNum, 'clearBonus', d.clearBonus),
      firstBonus: parseNum('stages.csv', r.lineNum, 'firstBonus', d.firstBonus),
      duration,
      hpScale,
      bossId: d.bossId as BossId,
      bossHp: parseNum('stages.csv', r.lineNum, 'bossHp', d.bossHp),
      summonHp: parseNum('stages.csv', r.lineNum, 'summonHp', d.summonHp),
      themeId: themeRes.data,
      volumeId: (d.volumeId ? Math.max(1, Math.min(3, Math.floor(Number(d.volumeId)))) : id <= 100 ? 1 : id <= 200 ? 2 : 3) as 1 | 2 | 3,
      affix: (d.affix || 'none') as StageConfig['affix'],
      events
    });
  }

  const bundle: ConfigBundle = {
    version: '5.0.0',
    economy,
    heroes,
    heroOrder,
    monsters,
    bosses,
    upgrades,
    upgradeOrder,
    stages,
    chunkTemplates
  };

  return ConfigBundleSchema.parse(bundle) as ConfigBundle;
}

// Execute when run via CLI
const isCli =
  process.argv[1] &&
  (process.argv[1].includes('cache-build-cfg') || process.argv[1].includes('build-configs'));
if (isCli) {
  const root = process.cwd();
  const cfgDir = path.join(root, 'configs');
  const outDir = path.join(root, 'src', 'config', 'generated');
  fs.mkdirSync(outDir, { recursive: true });
  const bundle = compileConfigsFromDir(cfgDir);
  const outPath = path.join(outDir, 'bundle.json');
  fs.writeFileSync(outPath, JSON.stringify(bundle, null, 2), 'utf-8');
  console.log(
    `✅ [ConfigCompiler] Validated 7 CSV tables -> ${outPath} (${bundle.heroOrder.length} heroes, ${Object.keys(bundle.monsters).length} monsters, ${Object.keys(bundle.bosses).length} bosses, ${bundle.stages.length} base stages, ${Object.keys(bundle.chunkTemplates).length} modular chunks)`
  );
}
