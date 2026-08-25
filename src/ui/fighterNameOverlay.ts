import Phaser from 'phaser';

import { t } from '@/i18n';
import { GAME_HEIGHT, GAME_WIDTH } from '@/config/gameConfig';
import {
  createRoundedTextButton,
  drawRoundedPanel,
  animateOverlayIn,
  uiTheme,
} from '@/render/uiChrome';
import { createUiText } from '@/render/uiText';

export function getFighterNamePresets(): readonly string[] {
  return t('fighterNames') as readonly string[];
}

export interface FighterNameOverlayOptions {
  currentName: string;
  onPick: (name: string) => void;
  onClose: () => void;
}

export class FighterNameOverlay {
  private readonly root: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene, options: FighterNameOverlayOptions) {
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const panelW = 420;
    const panelH = 360;

    this.root = scene.add.container(0, 0).setDepth(130);

    const dim = scene.add.rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, uiTheme.modalDim, 0.52);
    dim.setInteractive();
    this.root.add(dim);

    const panelX = cx - panelW / 2;
    const panelY = cy - panelH / 2;
    const panel = scene.add.graphics();
    drawRoundedPanel(panel, panelX, panelY, panelW, panelH, 16, uiTheme.panelFill, uiTheme.panelStroke);
    this.root.add(panel);

    const title = createUiText(scene, cx, cy - 148, t('nameFighter') as string, {
      fontSize: '22px',
      color: uiTheme.textPrimary,
      align: 'center',
    }).setOrigin(0.5);
    this.root.add(title);

    const subtitle = createUiText(scene, cx, cy - 118, t('pickName') as string, {
      fontSize: '13px',
      color: uiTheme.textSecondary,
      align: 'center',
    }).setOrigin(0.5);
    this.root.add(subtitle);

    const cols = 3;
    const btnW = 118;
    const btnH = 40;
    const gapX = 10;
    const gapY = 10;
    const gridW = cols * btnW + (cols - 1) * gapX;
    const startX = cx - gridW / 2 + btnW / 2;
    const startY = cy - 88;

    getFighterNamePresets().forEach((name, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = startX + col * (btnW + gapX);
      const y = startY + row * (btnH + gapY);
      const isCurrent = name === options.currentName;
      const btn = createRoundedTextButton(scene, x, y, name, () => {
        options.onPick(name);
        this.destroy();
      }, {
        width: btnW,
        minHeight: btnH,
        fontSize: 14,
        color: isCurrent ? uiTheme.textOnAccent : uiTheme.textPrimary,
        panelFill: isCurrent ? uiTheme.accent : uiTheme.panelFill,
        panelStroke: isCurrent ? uiTheme.accentStroke : uiTheme.panelStrokeSoft,
        depth: 131,
      });
      this.root.add(btn);
    });

    const closeBtn = createRoundedTextButton(scene, cx, cy + 132, t('close') as string, () => {
      options.onClose();
      this.destroy();
    }, {
      width: 160,
      minHeight: 44,
      fontSize: 15,
      color: uiTheme.textPrimary,
      panelFill: uiTheme.panelFill,
      panelStroke: uiTheme.panelStrokeSoft,
      depth: 131,
    });
    this.root.add(closeBtn);

    dim.on('pointerdown', () => {
      options.onClose();
      this.destroy();
    });
    animateOverlayIn(scene, this.root);
  }

  destroy(): void {
    this.root.destroy(true);
  }
}
