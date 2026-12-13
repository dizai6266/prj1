import { GameApp } from '../app/GameApp';
import { MiniGameAdapter } from '../platform/minigame/MiniGameAdapter';

const ttObj = (globalThis as Record<string, unknown>).tt;
if (!ttObj) {
  throw new Error('Douyin Mini-Game runtime (tt) not detected');
}

const adapter = new MiniGameAdapter('douyin', ttObj);
const app = new GameApp(adapter);
void app.boot('assets/combat_atlas.png', 'assets/combat_atlas.json');
