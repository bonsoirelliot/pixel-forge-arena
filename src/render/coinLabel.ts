import Phaser from 'phaser';

import { drawCoinIcon } from '@/render/shopIcons';
import { createUiText } from '@/render/uiText';

export interface CoinLabelHandle {
  container: Phaser.GameObjects.Container;
  setAmount: (value: number | string) => void;
}

export function createCoinLabel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  amount: number | string,
  style?: Phaser.Types.GameObjects.Text.TextStyle,
): CoinLabelHandle {
  const container = scene.add.container(Math.round(x), Math.round(y));
  const icon = scene.add.graphics();
  drawCoinIcon(icon, 14);
  icon.setPosition(-18, 0);

  const text = createUiText(scene, -4, 0, String(amount), {
    fontSize: '12px',
    ...style,
  }).setOrigin(0, 0.5);

  container.add([icon, text]);

  return {
    container,
    setAmount: (value) => {
      text.setText(String(value));
    },
  };
}
