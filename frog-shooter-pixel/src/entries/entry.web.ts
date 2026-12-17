import { GameApp } from '../app/GameApp';
import { WebAdapter } from '../platform/web/WebAdapter';

const adapter = new WebAdapter('game-canvas');
const app = new GameApp(adapter);

// Native Android Back gesture / key bridge (closes modals -> pauses battle -> allows double-back exit on root Lobby!)
(window as unknown as { __naiwaHandleBack?: () => boolean }).__naiwaHandleBack = () => {
  const saveModal = typeof document !== 'undefined' ? document.getElementById('shushu-save-transfer-modal') : null;
  if (saveModal) {
    saveModal.remove();
    return true;
  }
  return app.handleBackAction();
};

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
  try {
    adapter.getPrimaryCanvas().focus({ preventScroll: true });
  } catch {
    // Ignore focus restriction
  }
}

void bootWithPixelFont();

// Full Desktop Keyboard Controls (Capture-phase + e.code / e.key / keyCode 3-layer fallback -> 100% immune to Chinese IME, Safari, WebViews & CapsLock!):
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
  const lk = (e.key || '').toLowerCase();
  if (lk === 'arrowleft' || lk === 'left' || lk === 'a') return 'L';
  if (lk === 'arrowright' || lk === 'right' || lk === 'd') return 'R';
  if (lk === 'arrowup' || lk === 'up' || lk === 'w') return 'U';
  if (lk === 'arrowdown' || lk === 'down' || lk === 's') return 'D';
  if (lk === 'shift') return 'SHIFT';
  const kc = e.keyCode || e.which || 0;
  if (kc === 37 || kc === 65) return 'L';
  if (kc === 39 || kc === 68) return 'R';
  if (kc === 38 || kc === 87) return 'U';
  if (kc === 40 || kc === 83) return 'D';
  if (kc === 16) return 'SHIFT';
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
  const raw = e.key || '';
  const lk = raw.toLowerCase();
  if (raw === ' ' || raw === 'Spacebar') return ' ';
  if (raw === 'Enter' || raw === 'Escape' || raw === 'F3' || raw === 'PageUp' || raw === 'PageDown') return raw;
  if (lk === 'arrowleft' || lk === 'left' || lk === 'a') return 'ArrowLeft';
  if (lk === 'arrowright' || lk === 'right' || lk === 'd') return 'ArrowRight';
  if (['1', '2', '3', '4', 'p', 'j', 'k', 'm', 'q', 'e', 'r', 'u', 'g'].includes(lk)) return lk;
  const kc = e.keyCode || e.which || 0;
  if (kc === 32) return ' ';
  if (kc === 13) return 'Enter';
  if (kc === 27) return 'Escape';
  if (kc === 37 || kc === 65) return 'ArrowLeft';
  if (kc === 39 || kc === 68) return 'ArrowRight';
  if (kc >= 49 && kc <= 52) return String(kc - 48);
  if (kc >= 97 && kc <= 100) return String(kc - 96);
  if (kc === 80) return 'p';
  if (kc === 74) return 'j';
  if (kc === 75) return 'k';
  if (kc === 77) return 'm';
  if (kc === 81) return 'q';
  if (kc === 69) return 'e';
  if (kc === 82) return 'r';
  if (kc === 85) return 'u';
  if (kc === 71) return 'g';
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
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'PageUp',
  'PageDown',
  'F3'
]);

const onKeyDown = (e: KeyboardEvent) => {
  if (isEditableTarget(e.target)) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  adapter.unlockAudio();

  const held = resolveHeldDir(e);
  const action = resolveActionKey(e);
  if (PREVENT_DEFAULT_CODES.has(e.code) || PREVENT_DEFAULT_CODES.has(e.key) || held !== null) {
    e.preventDefault();
  }

  if (held) heldKeys.add(held);

  if (action) {
    const allowRepeat = action === 'PageUp' || action === 'PageDown' || action === 'ArrowLeft' || action === 'ArrowRight';
    if (!e.repeat || allowRepeat) {
      app.triggerKeyboardShortcut(action);
    }
  }
};

const onKeyUp = (e: KeyboardEvent) => {
  const held = resolveHeldDir(e);
  if (held) heldKeys.delete(held);
};

document.addEventListener('keydown', onKeyDown, { capture: true });
document.addEventListener('keyup', onKeyUp, { capture: true });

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
