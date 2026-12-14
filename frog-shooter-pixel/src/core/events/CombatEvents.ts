import { HeroId } from '../../config/schema';

export type CombatEventKind =
  | 'HERO_FIRED'
  | 'ENTITY_DAMAGED'
  | 'MONSTER_KILLED'
  | 'COIN_PICKUP'
  | 'GATE_STEP_UP'
  | 'GATE_UPGRADED'
  | 'GATE_COLLECTED'
  | 'BARREL_BROKEN'
  | 'SHIELD_GAINED'
  | 'SHIELD_BLOCKED'
  | 'SQUAD_HURT'
  | 'AOE_RING'
  | 'FROST_RING'
  | 'EXPLOSION'
  | 'CHAIN_ARC'
  | 'XP_GAINED'
  | 'LEVEL_UP_READY'
  | 'ROGUE_SKILL_PICKED'
  | 'ULTIMATE_CAST'
  | 'ULT_IMPACT'
  | 'BOSS_WARNING'
  | 'BOSS_ENRAGED'
  | 'BOSS_DEFEATED'
  | 'RUN_ENDED';

export interface CombatEvent {
  kind: CombatEventKind;
  x: number;
  y: number;
  x2: number;
  y2: number;
  value: number;
  flag: boolean;
  heroId: HeroId;
  text: string;
}

/**
 * 零 GC 预分配环形事件缓冲区：CombatWorld 只往里写值，View 层和音效层在每帧末尾统一读取消费
 */
export class CombatEventBuffer {
  private readonly items: CombatEvent[];
  private count = 0;

  constructor(capacity = 1024) {
    this.items = new Array<CombatEvent>(capacity);
    for (let i = 0; i < capacity; i++) {
      this.items[i] = {
        kind: 'HERO_FIRED',
        x: 0,
        y: 0,
        x2: 0,
        y2: 0,
        value: 0,
        flag: false,
        heroId: 'basic',
        text: ''
      };
    }
  }

  public clear(): void {
    this.count = 0;
  }

  public push(
    kind: CombatEventKind,
    x = 0,
    y = 0,
    value = 0,
    flag = false,
    heroId: HeroId = 'basic',
    text = '',
    x2 = 0,
    y2 = 0
  ): void {
    const isCritical =
      kind === 'RUN_ENDED' || kind === 'BOSS_DEFEATED' || kind === 'BOSS_WARNING' || kind === 'BOSS_ENRAGED';
    if (this.count >= this.items.length) {
      if (!isCritical) return;
      this.count = this.items.length - 1;
    }
    const ev = this.items[this.count++];
    ev.kind = kind;
    ev.x = x;
    ev.y = y;
    ev.x2 = x2;
    ev.y2 = y2;
    ev.value = value;
    ev.flag = flag;
    ev.heroId = heroId;
    ev.text = text;
  }

  public get length(): number {
    return this.count;
  }

  public at(index: number): Readonly<CombatEvent> {
    return this.items[index];
  }
}
