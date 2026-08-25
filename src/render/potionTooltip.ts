import Phaser from 'phaser';

import { drawRoundedPanel, uiTheme } from '@/render/uiChrome';
import { createUiText } from '@/render/uiText';

export function attachHoverTooltip(
  scene: Phaser.Scene,
  hit: Phaser.GameObjects.GameObject,
  getText: () => string,
  depth = 120,
): void {
  let tip: Phaser.GameObjects.Container | undefined;

  const hide = (): void => {
    tip?.destroy();
    tip = undefined;
  };

  const show = (pointer: Phaser.Input.Pointer): void => {
    const text = getText().trim();
    if (!text) {
      return;
    }
    hide();

    const body = createUiText(scene, 0, 0, text, {
      fontSize: '12px',
      color: uiTheme.textPrimary,
      align: 'center',
    }).setOrigin(0.5);

    const padX = 14;
    const padY = 10;
    const w = Math.max(body.width + padX * 2, 148);
    const h = body.height + padY * 2;
    const bg = scene.add.graphics();
    drawRoundedPanel(bg, -w / 2, -h / 2, w, h, 8, uiTheme.panelFill, uiTheme.panelStroke);

    tip = scene.add.container(pointer.worldX, pointer.worldY - 58, [bg, body]).setDepth(depth);
  };

  hit.on('pointerover', show);
  hit.on('pointerout', hide);
  hit.on('pointerdown', hide);
}
