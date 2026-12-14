import { GameApp } from '../app/GameApp';
import { WebAdapter } from '../platform/web/WebAdapter';

const adapter = new WebAdapter('game-canvas');
const app = new GameApp(adapter);

// Native Android Back gesture / key bridge (closes modals -> pauses battle -> allows double-back exit on root Lobby!)
(window as unknown as { __naiwaHandleBack?: () => boolean }).__naiwaHandleBack = () => app.handleBackAction();

async function bootWithPixelFont(): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.load) {
    try {
      await Promise.race([
        document.fonts.load('16px "NaiwaPixel"'),
        new Promise((resolve) => window.setTimeout(resolve, 1500))
      ]);
    } catch {
      // Fall back gracefully if font fails to load
    }
  }
  await app.boot('./assets/combat_atlas.png', './assets/combat_atlas.json');
}

void bootWithPixelFont();

// Full Desktop Keyboard Controls (Physical e.code matching -> 100% immune to Chinese IME / CapsLock!):
// - Combat: WASD / Arrows (normalized 2D move), Hold Shift (precision bullet-hell slow walk),
//   Space / J / K (Cast Ultimate), 1/2/3 (Pick Roguelike Draft), P / Esc (Pause/Resume), R (Restart when paused), Q (Retreat when paused)
// - Lobby & Menus: 1/2/3/4 (Switch tabs), A/D or Left/Right (Switch stage), Space/Enter (Start / Next / Retry),
//   Q/E (Hero/Villain Codex switch), W/S or Up/Down/PageUp/PageDown/Wheel (Scroll Codex), U (Ult Picker), G (Stage Select),
//   M (Global Mute), F3 (FPS Telemetry), Esc (Close modals / Back)
const heldKeys = new Set<string>();

function resolveHeldDir(e: KeyboardEvent): string | null {
  switch (e.code) {
    case 'ArrowLeft':
    case 'KeyA':
      return 'L';
    case 'ArrowRight':
    case 'KeyD':
      return 'R';
    case 'ArrowUp':
    case 'KeyW':
      return 'U';
    case 'ArrowDown':
    case 'KeyS':
      return 'D';
    case 'ShiftLeft':
    case 'ShiftRight':
      return 'SHIFT';
    default:
      break;
  }
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') return 'L';
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') return 'R';
  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') return 'U';
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') return 'D';
  if (e.key === 'Shift') return 'SHIFT';
  return null;
}

function resolveActionKey(e: KeyboardEvent): string | null {
  switch (e.code) {
    case 'Space':
      return ' ';
    case 'Enter':
    case 'NumpadEnter':
      return 'Enter';
    case 'Escape':
      return 'Escape';
    case 'Digit1':
    case 'Numpad1':
      return '1';
    case 'Digit2':
    case 'Numpad2':
      return '2';
    case 'Digit3':
    case 'Numpad3':
      return '3';
    case 'Digit4':
    case 'Numpad4':
      return '4';
    case 'KeyP':
      return 'p';
    case 'KeyJ':
      return 'j';
    case 'KeyK':
      return 'k';
    case 'KeyM':
      return 'm';
    case 'KeyQ':
      return 'q';
    case 'KeyE':
      return 'e';
    case 'KeyR':
      return 'r';
    case 'KeyU':
      return 'u';
    case 'KeyG':
      return 'g';
    case 'KeyA':
    case 'ArrowLeft':
      return 'ArrowLeft';
    case 'KeyD':
    case 'ArrowRight':
      return 'ArrowRight';
    case 'PageUp':
      return 'PageUp';
    case 'PageDown':
      return 'PageDown';
    case 'F3':
      return 'F3';
    default:
      break;
  }
  if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape' || e.key === 'F3') return e.key;
  if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') return e.key;
  return null;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

const PREVENT_DEFAULT_CODES = new Set([
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'PageUp',
  'PageDown',
  'F3'
]);

window.addEventListener('keydown', (e) => {
  if (isEditableTarget(e.target)) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  if (PREVENT_DEFAULT_CODES.has(e.code) || PREVENT_DEFAULT_CODES.has(e.key)) {
    e.preventDefault();
  }

  const held = resolveHeldDir(e);
  if (held) heldKeys.add(held);

  const action = resolveActionKey(e);
  if (action) {
    const allowRepeat = action === 'PageUp' || action === 'PageDown' || action === 'ArrowLeft' || action === 'ArrowRight';
    if (!e.repeat || allowRepeat) {
      app.triggerKeyboardShortcut(action);
    }
  }
});

window.addEventListener('keyup', (e) => {
  const held = resolveHeldDir(e);
  if (held) heldKeys.delete(held);
});

const clearHeldKeys = () => {
  heldKeys.clear();
};
window.addEventListener('blur', clearHeldKeys);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearHeldKeys();
});

window.addEventListener(
  'wheel',
  (e) => {
    app.scrollDrawer(e.deltaY * 0.45);
  },
  { passive: true }
);

let lastKeyTs = performance.now();
function stepDesktopKeys(now: number): void {
  const dt = Math.min(0.05, Math.max(0, (now - lastKeyTs) / 1000));
  lastKeyTs = now;
  let dirX = (heldKeys.has('R') ? 1 : 0) - (heldKeys.has('L') ? 1 : 0);
  let dirY = (heldKeys.has('D') ? 1 : 0) - (heldKeys.has('U') ? 1 : 0);
  if (dirX !== 0 || dirY !== 0) {
    if (dirX !== 0 && dirY !== 0) {
      const inv = 1 / Math.SQRT2;
      dirX *= inv;
      dirY *= inv;
    }
    app.handleDesktopMove(dirX, dirY, dt, heldKeys.has('SHIFT'));
  }
  requestAnimationFrame(stepDesktopKeys);
}
requestAnimationFrame(stepDesktopKeys);
