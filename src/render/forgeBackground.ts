import Phaser from 'phaser';

import { GAME_HEIGHT, GAME_WIDTH } from '@/config/gameConfig';

export const FORGE_BACKGROUND_KEY = 'forge_background';

export function preloadForgeBackground(scene: Phaser.Scene): void {
  if (!scene.textures.exists(FORGE_BACKGROUND_KEY)) {
    scene.load.image(FORGE_BACKGROUND_KEY, 'assets/backgrounds/forge.webp');
  }
}

export function drawForgeBackground(
  scene: Phaser.Scene,
  depth = -3,
): Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle {
  if (!scene.textures.exists(FORGE_BACKGROUND_KEY)) {
    return scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x283c64)
      .setDepth(depth);
  }

  const image = scene.add
    .image(GAME_WIDTH / 2, GAME_HEIGHT / 2, FORGE_BACKGROUND_KEY)
    .setDepth(depth);
  image.setScale(Math.max(GAME_WIDTH / image.width, GAME_HEIGHT / image.height));
  return image;
}
