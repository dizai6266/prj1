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

// Desktop convenience: Full 2D W/A/S/D or Arrow keys + Space for Ultimate + 1/2/3 for Roguelike Draft + mouse wheel
const heldKeys = new Set<string>();
window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') heldKeys.add('L');
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') heldKeys.add('R');
  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') heldKeys.add('U');
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') heldKeys.add('D');
  if (e.key === ' ' || e.key === '1' || e.key === '2' || e.key === '3') {
    app.triggerKeyboardShortcut(e.key);
  }
});
window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') heldKeys.delete('L');
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') heldKeys.delete('R');
  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') heldKeys.delete('U');
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') heldKeys.delete('D');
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
  const dt = Math.min(0.05, (now - lastKeyTs) / 1000);
  lastKeyTs = now;
  const dirX = (heldKeys.has('R') ? 1 : 0) - (heldKeys.has('L') ? 1 : 0);
  const dirY = (heldKeys.has('D') ? 1 : 0) - (heldKeys.has('U') ? 1 : 0);
  if (dirX !== 0 || dirY !== 0) {
    app.nudgeTargetPos(dirX * 340 * dt, dirY * 340 * dt);
  }
  requestAnimationFrame(stepDesktopKeys);
}
requestAnimationFrame(stepDesktopKeys);
