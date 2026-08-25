import {
  bindPhaserGame,
  recoverGameFromForeground,
  setOrientationPaused,
  setVisibilityPaused,
} from '@/platform/gameSession';

import type Phaser from 'phaser';

function preventCanvasContextMenu(): void {
  document.addEventListener('contextmenu', (event) => {
    const target = event.target;
    if (target instanceof HTMLCanvasElement) {
      event.preventDefault();
    }
  });

  document.addEventListener('selectstart', (event) => {
    const target = event.target;
    if (target instanceof HTMLCanvasElement || target instanceof HTMLElement) {
      if (target.closest('#game-container')) {
        event.preventDefault();
      }
    }
  });
}

function bindVisibilityPause(): void {
  const syncVisibility = (): void => {
    if (document.hidden) {
      setVisibilityPaused(true);
    } else {
      recoverGameFromForeground();
    }
  };
  document.addEventListener('visibilitychange', syncVisibility);
  // Mobile browsers can restore a page from the back-forward cache without
  // dispatching another visibilitychange event.
  window.addEventListener('pageshow', syncVisibility);
  window.addEventListener('focus', syncVisibility);
  window.addEventListener('pagehide', () => setVisibilityPaused(true));
  syncVisibility();
}

function bindOrientationPause(): void {
  const portrait = window.matchMedia('(orientation: portrait)');
  const syncOrientation = (): void => setOrientationPaused(portrait.matches);
  portrait.addEventListener('change', syncOrientation);
  syncOrientation();
}

export async function bootstrapPlatform(game: Phaser.Game): Promise<void> {
  bindPhaserGame(game);
  preventCanvasContextMenu();
  bindVisibilityPause();
  bindOrientationPause();
}
