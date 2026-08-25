import type { MaterialRegistry } from '@/core/MaterialRegistry';
import { materialTextureKey } from '@/render/materialAssets';
import { darkenColor } from '@/render/drawPixelCracks';

/** Half-cycle of liquid brightness pulse (ms); yoyo doubles to full glow cycle. */
const LIQUID_PULSE_MS = 900;
const LIQUID_MIN_ALPHA = 0.72;

/** Same visual size for every texture source (canvas, baked BMP, procedural). */
export function fitMaterialSpriteSize(sprite: Phaser.GameObjects.Sprite, displaySize: number): void {
  sprite.setDisplaySize(displaySize, displaySize);
}

export function fitMaterialPixelSize(sprite: Phaser.GameObjects.Sprite, displaySize: number): void {
  fitMaterialSpriteSize(sprite, displaySize);
}

function playLiquidPulseAnimation(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Sprite,
  phaseOffset: number,
): void {
  sprite.setAlpha(1);

  scene.time.delayedCall((phaseOffset % 5) * 200, () => {
    if (!sprite.active) {
      return;
    }

    scene.tweens.add({
      targets: sprite,
      alpha: LIQUID_MIN_ALPHA,
      duration: LIQUID_PULSE_MS,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  });
}

export function createMaterialPixel(
  scene: Phaser.Scene,
  materials: MaterialRegistry,
  materialId: string,
  x: number,
  y: number,
  displaySize: number,
  addToScene = true,
): Phaser.GameObjects.Sprite {
  const sprite = scene.make.sprite({
    x,
    y,
    key: materialTextureKey(materialId),
    add: addToScene,
  });

  fitMaterialSpriteSize(sprite, displaySize);

  if (materials.isLiquid(materialId)) {
    sprite.setData('liquidPulse', true);
    playLiquidPulseAnimation(
      scene,
      sprite,
      Math.abs(Math.round(x + y)),
    );
  } else if (materials.isAnimated(materialId)) {
    sprite.anims.play(materials.getAnimationKey(materialId));
    fitMaterialSpriteSize(sprite, displaySize);

    if (materialId === 'target') {
      sprite.setBlendMode(Phaser.BlendModes.ADD);
      scene.tweens.add({
        targets: sprite,
        alpha: { from: 0.62, to: 1 },
        scaleX: { from: 0.92, to: 1.06 },
        scaleY: { from: 0.92, to: 1.06 },
        duration: 460,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  return sprite;
}

export function tintMaterialPixel(
  sprite: Phaser.GameObjects.Sprite,
  materialId: string,
  materials: MaterialRegistry,
): void {
  sprite.setTint(darkenColor(materials.getColor(materialId)));
}

export function resetMaterialPixelTint(sprite: Phaser.GameObjects.Sprite): void {
  sprite.clearTint();
}

export function updateMaterialPixelTexture(
  sprite: Phaser.GameObjects.Sprite,
  materialId: string,
  displaySize: number,
): void {
  sprite.setTexture(materialTextureKey(materialId));
  fitMaterialSpriteSize(sprite, displaySize);
  sprite.clearTint();
}

/** Brief brightness pulse after a material reaction. */
export function playInteractionPulse(scene: Phaser.Scene, sprite: Phaser.GameObjects.Sprite): void {
  scene.tweens.killTweensOf(sprite);

  if (sprite.getData('liquidPulse')) {
    sprite.setAlpha(1);
    return;
  }

  scene.tweens.add({
    targets: sprite,
    alpha: { from: 0.55, to: 1 },
    duration: 280,
    ease: 'Sine.easeOut',
  });
}
