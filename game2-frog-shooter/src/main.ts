import { FrogShooterGame } from './game/FrogShooterGame';

const game = new FrogShooterGame();

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => game.init());
} else {
  game.init();
}
