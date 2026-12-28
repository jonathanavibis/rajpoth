import './styles/main.css';
import { GameEngine } from './core/GameEngine';
import { GameUI } from './ui/GameUI';

async function bootstrap() {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const uiRoot = document.getElementById('ui-root') as HTMLElement;

  let ui: GameUI;

  const engine = new GameEngine(canvas, {
    onHudUpdate: (snap) => ui?.updateHud(snap),
    onToast: (msg) => ui?.showToast(msg),
    onOpenShop: (shop) => ui?.showShopModal(shop),
    onTogglePause: () => ui?.showPauseMenu(),
    onToggleMap: () => ui?.showMapModal()
  });

  await engine.init();
  ui = new GameUI(engine, uiRoot);

  // Register PWA service worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Ignore registration error in dev/restricted contexts
    });
  }
}

bootstrap().catch((err) => {
  console.error('Failed to boot Rajpoth:', err);
});
