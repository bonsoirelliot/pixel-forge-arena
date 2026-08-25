import Phaser from 'phaser';

import { GAME_WIDTH, GAME_HEIGHT } from '@/config/gameConfig';

const FADE_MS = 300;
const FADE_COLOR = 0x2a1a12;
const COVER_DEPTH = 100_000;
const ENTRY_COVER_KEY = 'entryCover';

function resumeMatterIfPaused(scene: Phaser.Scene): void {
  const matter = scene.matter?.world;
  if (matter && (matter as Phaser.Physics.Matter.World & { isPaused?: () => boolean }).isPaused?.()) {
    matter.resume();
  }
}

function destroyEntryCover(scene: Phaser.Scene): void {
  const cover = scene.data.get(ENTRY_COVER_KEY) as Phaser.GameObjects.Rectangle | undefined;
  if (cover?.active) {
    cover.destroy();
  }
  scene.data.remove(ENTRY_COVER_KEY);
}

function createCover(scene: Phaser.Scene, alpha: number): Phaser.GameObjects.Rectangle {
  return scene.add
    .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, FADE_COLOR, 1)
    .setAlpha(alpha)
    .setScrollFactor(0)
    .setDepth(COVER_DEPTH);
}

/**
 * Call at the very start of Scene.create().
 * Instantly covers the screen so there is no flash between scene switches.
 */
export function prepareSceneEntry(scene: Phaser.Scene): void {
  scene.cameras.main?.resetFX();
  destroyEntryCover(scene);
  const cover = createCover(scene, 1);
  scene.data.set(ENTRY_COVER_KEY, cover);
}

export interface FadeInOptions {
  onRevealed?: () => void;
}

/** Reveal the scene by fading out the entry cover (call once at the end of create). */
export function fadeInOnCreate(scene: Phaser.Scene, options?: FadeInOptions): void {
  scene.cameras.main?.resetFX();

  let cover = scene.data.get(ENTRY_COVER_KEY) as Phaser.GameObjects.Rectangle | undefined;
  if (!cover?.active) {
    cover = createCover(scene, 1);
    scene.data.set(ENTRY_COVER_KEY, cover);
  }

  scene.tweens.killTweensOf(cover);
  scene.tweens.add({
    targets: cover,
    alpha: 0,
    duration: FADE_MS,
    ease: 'Linear',
    onComplete: () => {
      destroyEntryCover(scene);
      options?.onRevealed?.();
    },
  });
}

function fadeOutThen(scene: Phaser.Scene, onComplete: () => void): void {
  scene.cameras.main?.resetFX();

  let finished = false;
  const finish = (): void => {
    if (finished) {
      return;
    }
    finished = true;
    onComplete();
  };

  const cover = createCover(scene, 0).setDepth(COVER_DEPTH);
  const fallback = scene.time.delayedCall(FADE_MS + 200, finish);

  scene.tweens.add({
    targets: cover,
    alpha: 1,
    duration: FADE_MS,
    ease: 'Linear',
    onComplete: () => {
      fallback.remove(false);
      finish();
    },
  });
}

/** Cross-fade to another scene. */
export function transitionToScene(scene: Phaser.Scene, key: string, data?: object): void {
  fadeOutThen(scene, () => {
    resumeMatterIfPaused(scene);
    scene.scene.start(key, data);
  });
}

/** Cross-fade restart of the current scene. */
export function transitionRestartScene(scene: Phaser.Scene, data?: object): void {
  fadeOutThen(scene, () => {
    resumeMatterIfPaused(scene);
    scene.scene.restart(data);
  });
}
