import Phaser from 'phaser';

import {
  attachButtonControls,
  drawRoundedPanel,
  UI_CLICK_TARGET_KEY,
  uiTheme,
  wireButtonClick,
} from '@/render/uiChrome';
import { t } from '@/i18n';
import { createUiIcon } from '@/render/uiIconAssets';

export type ForgeTool = 'pencil' | 'eraser' | 'fill';

export function preloadForgeToolIcons(_scene: Phaser.Scene): void {
  // Loaded once per scene by preloadUiIcons().
}

export function createForgeToolButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  tool: ForgeTool,
  onSelect: (tool: ForgeTool) => void,
): Phaser.GameObjects.Container {
  const size = 56;
  const hit = scene.add.rectangle(0, 0, size, size, 0x000000, 0);
  hit.setInteractive({ useHandCursor: true });
  hit.setData(UI_CLICK_TARGET_KEY, true);

  const bg = scene.add.graphics();
  const iconId = tool === 'pencil' ? 'tool' : tool;
  const icon = createUiIcon(scene, iconId, 29, 0xffe0a6);

  const container = scene.add.container(Math.round(x), Math.round(y), [hit, bg, icon]);
  attachButtonControls(container, hit);
  wireButtonClick(hit, () => onSelect(tool));

  const redraw = (active: boolean): void => {
    bg.clear();
    drawRoundedPanel(
      bg,
      -size / 2,
      -size / 2,
      size,
      size,
      12,
      active ? uiTheme.accent : uiTheme.panelFill,
      active ? uiTheme.accentStroke : uiTheme.panelStrokeSoft,
    );
    icon.setAlpha(active ? 1 : 0.75);
  };

  (container as Phaser.GameObjects.Container & { setToolActive?: (a: boolean) => void }).setToolActive =
    redraw;
  redraw(false);
  return container;
}

export function getToolTitle(tool: ForgeTool): string {
  return (t('toolTitle') as (tool: string) => string)(tool);
}
