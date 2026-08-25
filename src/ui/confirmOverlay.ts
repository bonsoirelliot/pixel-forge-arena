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

export interface ConfirmOverlayOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export class ConfirmOverlay {
  private readonly root: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene, options: ConfirmOverlayOptions) {
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const panelW = 400;
    const panelH = 220;

    this.root = scene.add.container(0, 0).setDepth(140);

    const dim = scene.add.rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, uiTheme.modalDim, 0.55);
    dim.setInteractive();
    this.root.add(dim);

    const panelX = cx - panelW / 2;
    const panelY = cy - panelH / 2;
    const panel = scene.add.graphics();
    drawRoundedPanel(panel, panelX, panelY, panelW, panelH, 16, uiTheme.panelFill, uiTheme.panelStroke);
    this.root.add(panel);

    const title = createUiText(scene, cx, cy - 72, options.title, {
      fontSize: '20px',
      color: uiTheme.textPrimary,
      align: 'center',
    }).setOrigin(0.5);
    this.root.add(title);

    const message = createUiText(scene, cx, cy - 18, options.message, {
      fontSize: '14px',
      color: uiTheme.textSecondary,
      align: 'center',
      wordWrap: { width: panelW - 48 },
      lineSpacing: 4,
    }).setOrigin(0.5);
    this.root.add(message);

    const confirmFill = options.destructive ? 0xfff5f5 : uiTheme.accent;
    const confirmStroke = options.destructive ? 0xfca5a5 : uiTheme.accentStroke;
    const confirmColor = options.destructive ? '#b91c1c' : uiTheme.textOnAccent;

    const confirmBtn = createRoundedTextButton(
      scene,
      cx - 92,
      cy + 68,
      options.confirmLabel ?? (t('yes') as string),
      () => {
        options.onConfirm();
        this.destroy();
      },
      {
        width: 150,
        minHeight: 44,
        fontSize: 15,
        color: confirmColor,
        panelFill: confirmFill,
        panelStroke: confirmStroke,
        depth: 141,
      },
    );
    this.root.add(confirmBtn);

    const cancelBtn = createRoundedTextButton(
      scene,
      cx + 92,
      cy + 68,
      options.cancelLabel ?? (t('cancel') as string),
      () => {
        options.onCancel();
        this.destroy();
      },
      {
        width: 150,
        minHeight: 44,
        fontSize: 15,
        color: uiTheme.textPrimary,
        panelFill: uiTheme.panelFill,
        panelStroke: uiTheme.panelStrokeSoft,
        depth: 141,
      },
    );
    this.root.add(cancelBtn);

    dim.on('pointerdown', () => {
      options.onCancel();
      this.destroy();
    });
    animateOverlayIn(scene, this.root);
  }

  destroy(): void {
    this.root.destroy(true);
  }
}
