import type Phaser from 'phaser';

import { resumeMusicIfNeeded, stopMusic } from '@/render/musicManager';

let phaserGame: Phaser.Game | null = null;
let platformPaused = false;
let visibilityPaused = false;
let advertisementPaused = false;
let orientationPaused = false;
let battleActive = false;
let pauseApplied = false;

export function bindPhaserGame(game: Phaser.Game): void {
  if (phaserGame !== game) {
    pauseApplied = false;
  }
  phaserGame = game;
  applyPauseState();
}

export function setBattleActive(active: boolean): void {
  battleActive = active;
}

export function isBattleActive(): boolean {
  return battleActive;
}

export function canShowMidgameAd(): boolean {
  return !battleActive && !platformPaused && !visibilityPaused && !orientationPaused;
}

function shouldPauseGame(): boolean {
  return platformPaused || visibilityPaused || advertisementPaused || orientationPaused;
}

function applyPauseState(): void {
  if (!phaserGame) {
    return;
  }
  if (shouldPauseGame()) {
    if (pauseApplied) {
      return;
    }
    pauseApplied = true;
    phaserGame.input.enabled = false;
    phaserGame.sound.pauseAll();
    stopMusic();
    // Pause the game as a whole. Pausing individual scenes here conflicts
    // with Phaser's own VisibilityHandler and can leave Scene input asleep
    // when browser and SDK resume events arrive in a different order.
    phaserGame.pause();
    return;
  }

  pauseApplied = false;
  phaserGame.input.enabled = true;
  phaserGame.resume();
  // `pageshow` (notably after mobile bfcache restoration) does not always
  // produce the visibility event Phaser uses to resume its TimeStep.
  phaserGame.loop.resume();
  phaserGame.sound.resumeAll();
  resumeMusicIfNeeded();
}

export function setPlatformPaused(paused: boolean): void {
  platformPaused = paused;
  applyPauseState();
}

export function setVisibilityPaused(paused: boolean): void {
  visibilityPaused = paused;
  applyPauseState();
}

export function setOrientationPaused(paused: boolean): void {
  orientationPaused = paused;
  applyPauseState();
}

/**
 * Reconcile browser foreground state. Browser focus is authoritative only for
 * browser visibility; an SDK pause may represent an advert over a visible page
 * and must only be cleared by game_api_resume.
 */
export function recoverGameFromForeground(): void {
  if (typeof document !== 'undefined' && document.hidden) {
    return;
  }
  visibilityPaused = false;
  applyPauseState();
}

/**
 * Fullscreen advertising must freeze both simulation and sound. Keeping this
 * state separate from platform pauses lets the SDK resume the exact game state
 * when the ad closes.
 */
export function setAdvertisementPaused(paused: boolean): void {
  advertisementPaused = paused;
  applyPauseState();
}

export function isPlatformPaused(): boolean {
  return platformPaused;
}

/** Test-only reset. */
export function resetGameSessionForTests(): void {
  phaserGame = null;
  platformPaused = false;
  visibilityPaused = false;
  advertisementPaused = false;
  orientationPaused = false;
  battleActive = false;
  pauseApplied = false;
}
