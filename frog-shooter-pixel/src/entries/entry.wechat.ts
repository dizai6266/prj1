import { GameApp } from '../app/GameApp';
import { MiniGameAdapter } from '../platform/minigame/MiniGameAdapter';

const wxObj = (globalThis as Record<string, unknown>).wx;
if (!wxObj) {
  throw new Error('WeChat Mini-Game runtime (wx) not detected');
}

const adapter = new MiniGameAdapter('wechat', wxObj);
const app = new GameApp(adapter);
void app.boot('assets/combat_atlas.png', 'assets/combat_atlas.json');
