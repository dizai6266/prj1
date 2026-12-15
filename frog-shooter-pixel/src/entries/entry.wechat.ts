import { GameApp } from '../app/GameApp';
import { MiniGameAdapter } from '../platform/minigame/MiniGameAdapter';

const wxObj = (globalThis as Record<string, unknown>).wx;
if (!wxObj) {
  throw new Error('WeChat Mini-Game runtime (wx) not detected');
}

const adapter = new MiniGameAdapter('wechat', wxObj);
const app = new GameApp(adapter);
void app.boot('assets/combat_atlas.png', 'assets/combat_atlas.json');

// PC WeChat Mini-Game / DevTools Keyboard Support (wx.onKeyDown / wx.onKeyUp)
const wxApi = wxObj as {
  onKeyDown?: (cb: (res: { code?: string; key?: string }) => void) => void;
  onKeyUp?: (cb: (res: { code?: string; key?: string }) => void) => void;
};
if (typeof wxApi.onKeyDown === 'function' && typeof wxApi.onKeyUp === 'function') {
  const held = new Set<string>();
  const toDir = (c: string, k: string): string | null => {
    const lk = k.toLowerCase();
    if (c === 'ArrowLeft' || c === 'KeyA' || lk === 'arrowleft' || lk === 'a') return 'L';
    if (c === 'ArrowRight' || c === 'KeyD' || lk === 'arrowright' || lk === 'd') return 'R';
    if (c === 'ArrowUp' || c === 'KeyW' || lk === 'arrowup' || lk === 'w') return 'U';
    if (c === 'ArrowDown' || c === 'KeyS' || lk === 'arrowdown' || lk === 's') return 'D';
    if (c === 'ShiftLeft' || c === 'ShiftRight' || lk === 'shift') return 'SHIFT';
    return null;
  };
  wxApi.onKeyDown((res) => {
    const c = res?.code || '';
    const k = res?.key || '';
    const d = toDir(c, k);
    if (d) held.add(d);
    if (c === 'Space' || k === ' ') app.triggerKeyboardShortcut(' ');
    else if (c === 'Enter' || k === 'Enter') app.triggerKeyboardShortcut('Enter');
    else if (c === 'Escape' || k === 'Escape') app.triggerKeyboardShortcut('Escape');
    else if (c === 'Digit1' || k === '1') app.triggerKeyboardShortcut('1');
    else if (c === 'Digit2' || k === '2') app.triggerKeyboardShortcut('2');
    else if (c === 'Digit3' || k === '3') app.triggerKeyboardShortcut('3');
    else if (c === 'Digit4' || k === '4') app.triggerKeyboardShortcut('4');
    else if (c === 'KeyP' || k.toLowerCase() === 'p') app.triggerKeyboardShortcut('p');
    else if (c === 'KeyM' || k.toLowerCase() === 'm') app.triggerKeyboardShortcut('m');
    else if (c === 'KeyQ' || k.toLowerCase() === 'q') app.triggerKeyboardShortcut('q');
    else if (c === 'KeyE' || k.toLowerCase() === 'e') app.triggerKeyboardShortcut('e');
    else if (c === 'KeyR' || k.toLowerCase() === 'r') app.triggerKeyboardShortcut('r');
    else if (c === 'KeyJ' || k.toLowerCase() === 'j') app.triggerKeyboardShortcut('j');
    else if (c === 'KeyK' || k.toLowerCase() === 'k') app.triggerKeyboardShortcut('k');
    else if (c === 'ArrowLeft' || c === 'KeyA') app.triggerKeyboardShortcut('ArrowLeft');
    else if (c === 'ArrowRight' || c === 'KeyD') app.triggerKeyboardShortcut('ArrowRight');
  });
  wxApi.onKeyUp((res) => {
    const d = toDir(res?.code || '', res?.key || '');
    if (d) held.delete(d);
  });
  setInterval(() => {
    let dx = (held.has('R') ? 1 : 0) - (held.has('L') ? 1 : 0);
    let dy = (held.has('D') ? 1 : 0) - (held.has('U') ? 1 : 0);
    if (dx !== 0 || dy !== 0) {
      if (dx !== 0 && dy !== 0) {
        dx *= Math.SQRT1_2;
        dy *= Math.SQRT1_2;
      }
      app.handleDesktopMove(dx, dy, 1 / 60, held.has('SHIFT'));
    }
  }, 16);
}
