import Phaser from 'phaser';

import { MATERIAL_TEXTURE_SIZE } from '@/render/materialTextureConfig';

export function setSmoothTextureFilter(scene: Phaser.Scene, key: string): void {
  if (scene.textures.exists(key)) {
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
  }
}

/** Copy any source texture into a square baked texture (same format as BMP tiles). */
export function copyTextureToSquare(
  scene: Phaser.Scene,
  fromKey: string,
  toKey: string,
  size = MATERIAL_TEXTURE_SIZE,
  tint?: number,
): boolean {
  if (scene.textures.exists(toKey)) {
    return true;
  }

  if (!scene.textures.exists(fromKey)) {
    return false;
  }

  const img = scene.add.image(-10_000, -10_000, fromKey);
  img.setDisplaySize(size, size);
  if (tint !== undefined) {
    img.setTint(tint);
  }

  const rt = scene.add.renderTexture(-10_000, -10_000, size, size);
  rt.draw(img, size / 2, size / 2);
  rt.saveTexture(toKey);
  setSmoothTextureFilter(scene, toKey);

  img.destroy();
  rt.destroy();

  return true;
}
