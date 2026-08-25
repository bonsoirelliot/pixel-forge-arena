import Phaser from 'phaser';

import { t } from '@/i18n';
import { GAME_HEIGHT, GAME_WIDTH } from '@/config/gameConfig';
import {
  createRoundedTextButton,
  drawRoundedPanel,
  animateOverlayIn,
  uiTheme,
} from '@/render/uiChrome';
import { drawCoinIcon } from '@/render/shopIcons';
import { createUiText } from '@/render/uiText';
import { playShopPurchase } from '@/render/uiSfx';

export interface DailyBonusOverlayOptions {
  coins: number;
  streakDay: number;
  onClaim: () => void;
  onClose: () => void;
}

export class DailyBonusOverlay {
  private readonly root: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene, options: DailyBonusOverlayOptions) {
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const panelW = 360;
    const panelH = 300;

    this.root = scene.add.container(0, 0).setDepth(130);

    const dim = scene.add.rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, uiTheme.modalDim, 0.52);
    dim.setInteractive();
    this.root.add(dim);

    const panelX = cx - panelW / 2;
    const panelY = cy - panelH / 2;
    const panel = scene.add.graphics();
    drawRoundedPanel(panel, panelX, panelY, panelW, panelH, 16, uiTheme.panelFill, uiTheme.panelStroke);
    this.root.add(panel);

    const coinIcon = scene.add.graphics();
    drawCoinIcon(coinIcon, 72);
    coinIcon.setPosition(cx, cy - 48);
    this.root.add(coinIcon);

    const title = createUiText(scene, cx, cy - 112, t('dailyBonus') as string, {
      fontSize: '24px',
      color: uiTheme.textPrimary,
      align: 'center',
    }).setOrigin(0.5);
    this.root.add(title);

    const streakLine =
      options.streakDay > 1
        ? (t('dailyStreak') as (days: number) => string)(options.streakDay)
        : (t('dailyWelcome') as string);
    const subtitle = createUiText(
      scene,
      cx,
      cy - 12,
      `${streakLine}\n\n${(t('coins') as (amount: number) => string)(options.coins)}`,
      {
        fontSize: '16px',
        color: uiTheme.textSecondary,
        align: 'center',
        lineSpacing: 6,
      },
    ).setOrigin(0.5);
    this.root.add(subtitle);

    const claimBtn = createRoundedTextButton(scene, cx, cy + 88, t('claimReward') as string, () => {
      playShopPurchase();
      options.onClaim();
      this.destroy();
    }, {
      width: 220,
      minHeight: 52,
      fontSize: 18,
      color: uiTheme.textOnAccent,
      panelFill: uiTheme.accent,
      panelStroke: uiTheme.accentStroke,
      depth: 131,
    });
    this.root.add(claimBtn);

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
