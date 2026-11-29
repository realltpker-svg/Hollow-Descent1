import './style.css';
import { Game } from './game/Game';

const root = document.querySelector<HTMLDivElement>('#game-root') ?? document.querySelector('#app');
if (!root) throw new Error('Missing root');
root.id = 'game-root';
root.innerHTML = '';

const game = new Game(root);
(window as unknown as { __HD: Game }).__HD = game;

// PWA SW is injected by vite-plugin-pwa in production builds only.
