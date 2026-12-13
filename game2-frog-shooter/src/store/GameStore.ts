import { HERO_CONFIGS, HERO_ORDER } from '../config/heroes.config';
import { UPGRADE_MAP } from '../config/upgrades.config';
import { HeroId, SaveState, UpgradeId } from '../types';

const STORAGE_KEY = 'naiwa_frog_shooter_save_v2_ts';

export function createDefaultSave(): SaveState {
  return {
    coins: 90,
    unlockedStage: 1,
    selectedStage: 1,
    clearedStages: {},
    muted: false,
    upgrades: {
      atk: 1,
      squad: 1,
      rate: 1
    },
    heroes: {
      basic: { unlocked: true, level: 1 },
      angel: { unlocked: true, level: 1 },
      devil: { unlocked: false, level: 1 },
      agent: { unlocked: false, level: 1 },
      wizard: { unlocked: false, level: 1 }
    }
  };
}

export class GameStoreClass {
  public state: SaveState = createDefaultSave();

  public load(): SaveState {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SaveState>;
        const def = createDefaultSave();
        this.state.coins = typeof parsed.coins === 'number' ? parsed.coins : def.coins;
        this.state.unlockedStage = parsed.unlockedStage || 1;
        this.state.selectedStage = parsed.selectedStage || 1;
        this.state.clearedStages = parsed.clearedStages || {};
        this.state.muted = Boolean(parsed.muted);
        if (parsed.upgrades) {
          this.state.upgrades.atk = parsed.upgrades.atk || 1;
          this.state.upgrades.squad = parsed.upgrades.squad || 1;
          this.state.upgrades.rate = parsed.upgrades.rate || 1;
        }
        if (parsed.heroes) {
          for (const hid of HERO_ORDER) {
            const savedHero = parsed.heroes[hid];
            if (savedHero) {
              this.state.heroes[hid] = {
                unlocked: Boolean(savedHero.unlocked) || HERO_CONFIGS[hid].unlockedByDefault,
                level: savedHero.level || 1
              };
            }
          }
        }
      }
    } catch {
      // Ignore storage access errors in restricted WebViews
    }
    return this.state;
  }

  public save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota errors
    }
  }

  public resetSave(): void {
    this.state = createDefaultSave();
    this.save();
  }

  public getUpgradeCost(id: UpgradeId): number {
    const cfg = UPGRADE_MAP[id];
    const lv = this.state.upgrades[id] || 1;
    if (lv >= cfg.maxLv) return 9999999;
    return Math.round(cfg.baseCost * Math.pow(cfg.costGrowth, lv - 1));
  }

  public getHeroCost(heroId: HeroId): number {
    const cfg = HERO_CONFIGS[heroId];
    const hSave = this.state.heroes[heroId];
    if (!hSave.unlocked) return cfg.unlockCost;
    return Math.round(cfg.baseUpgradeCost * Math.pow(cfg.upgradeCostGrowth, hSave.level - 1));
  }

  public getBaseDamage(save: SaveState = this.state): number {
    return UPGRADE_MAP.atk.calcValue(save.upgrades.atk || 1);
  }

  public getFireRateMult(save: SaveState = this.state): number {
    return UPGRADE_MAP.rate.calcValue(save.upgrades.rate || 1);
  }

  public getHeroDamageMult(heroId: HeroId, save: SaveState = this.state): number {
    const cfg = HERO_CONFIGS[heroId];
    const lv = save.heroes[heroId]?.level || 1;
    return cfg.dmgMult * (1 + (lv - 1) * cfg.levelDmgGrowth);
  }

  /**
   * 仅返回已在百变衣橱花金币解锁的特殊奶蛙池（严格防止局内普通召唤门免费白嫖未解锁角色）
   */
  public getUnlockedSpecialHeroes(save: SaveState = this.state): HeroId[] {
    const specials: HeroId[] = ['angel', 'devil', 'agent', 'wizard'];
    return specials.filter((id) => save.heroes[id]?.unlocked);
  }

  /**
   * 为剧本中的召唤门挑选已解锁的特殊英雄：
   * - 若玩家已解锁剧本偏好的英雄（如恶魔蛙/特工蛙），直接给该英雄；
   * - 否则从玩家已解锁的最高阶特殊英雄中抽取（保底为默认已解锁的天使奶蛙）。
   */
  public resolveSummonGateHero(preferred: HeroId | undefined, save: SaveState = this.state): HeroId {
    if (preferred && save.heroes[preferred]?.unlocked) {
      return preferred;
    }
    const unlocked = this.getUnlockedSpecialHeroes(save);
    if (unlocked.length === 0) return 'angel';
    return unlocked[unlocked.length - 1];
  }

  /**
   * 开局上阵队伍列表：第 1 只为基础蛙，从第 2 只开始优先上阵已解锁的高阶百变英雄
   */
  public getStartingSquad(hasAdAirdrop: boolean, save: SaveState = this.state): HeroId[] {
    const count = UPGRADE_MAP.squad.calcValue(save.upgrades.squad || 1);
    const unlockedSpecials = this.getUnlockedSpecialHeroes(save).slice().reverse();
    const list: HeroId[] = ['basic'];

    for (let i = 1; i < count; i++) {
      if (unlockedSpecials.length > 0 && i - 1 < unlockedSpecials.length) {
        list.push(unlockedSpecials[i - 1]);
      } else {
        list.push('basic');
      }
    }

    if (hasAdAirdrop) {
      list.push('devil');
      list.push('angel');
    }
    return list;
  }

  /**
   * 综合战力评估值（与关卡推荐战力 recPower 锚定对齐，给玩家清晰的成长目标）
   */
  public getCombatPowerScore(save: SaveState = this.state): number {
    const baseDmg = this.getBaseDamage(save);
    const rateMult = this.getFireRateMult(save);
    const squad = this.getStartingSquad(false, save);
    let startDps = 0;
    for (const hid of squad) {
      const cfg = HERO_CONFIGS[hid];
      const hMult = this.getHeroDamageMult(hid, save);
      const critFactor = cfg.critChance && cfg.critMult ? 1 + cfg.critChance * (cfg.critMult - 1) : 1;
      const multiFactor = hid === 'angel' ? 2.2 : hid === 'devil' ? 1.8 : hid === 'wizard' ? 2.0 : 1.0;
      startDps += ((baseDmg * hMult * critFactor * multiFactor) / cfg.fireInterval) * rateMult;
    }
    const unlockedBonus = (this.getUnlockedSpecialHeroes(save).length - 1) * 45;
    return Math.round(startDps * 3.2 + unlockedBonus);
  }
}

export const GameStore = new GameStoreClass();
