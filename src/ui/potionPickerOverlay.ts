import Phaser from 'phaser';

import { t } from '@/i18n';
import { GAME_HEIGHT, GAME_WIDTH } from '@/config/gameConfig';
import { getPotionCount, loadProgress } from '@/core/progression';
import { listPotionIds, type PotionId } from '@/core/potions';
import { animateOverlayIn, createRoundedTextButton, drawRoundedPanel, isUiClickTarget, uiTheme } from '@/render/uiChrome';
import { createUiText } from '@/render/uiText';
import { PotionView } from '@/ui/PotionView';

const PANEL_W = 360;

export interface PotionPickerOverlayOptions {
  slotIndex: number;
  onSelect: (id: PotionId | null) => void;
  onClose: () => void;
}

export class PotionPickerOverlay {
  private readonly scene: Phaser.Scene;
  private readonly options: PotionPickerOverlayOptions;
  private readonly container: Phaser.GameObjects.Container;
  private pointerDownHandler?: (
    pointer: Phaser.Input.Pointer,
    currentlyOver: Phaser.GameObjects.GameObject[],
  ) => void;

  constructor(scene: Phaser.Scene, options: PotionPickerOverlayOptions) {
    this.scene = scene;
    this.options = options;
    this.container = scene.add.container(0, 0).setDepth(110);
    this.build();
  }

  destroy(): void {
    if (this.pointerDownHandler) {
      this.scene.input.off('pointerdown', this.pointerDownHandler);
    }
    if (this.container.active) {
      this.container.destroy(true);
    }
  }

  private build(): void {
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const panelX = cx - PANEL_W / 2;
    const panelY = cy - 180;

    const dim = this.scene.add.rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, 0x2a1a12, 0.45);
    dim.setInteractive();
    this.container.add(dim);

    const panel = this.scene.add.graphics();
    drawRoundedPanel(panel, panelX, panelY, PANEL_W, 360, 16, uiTheme.panelFill, uiTheme.panelStroke);
    this.container.add(panel);

    this.container.add(
      createUiText(this.scene, cx, panelY + 28, t('pickPotion') as string, {
        fontSize: '20px',
        color: uiTheme.textPrimary,
      }).setOrigin(0.5),
    );

    this.container.add(
      createUiText(this.scene, cx, panelY + 52, (t('slot') as (index: number) => string)(this.options.slotIndex + 1), {
        fontSize: '12px',
        color: uiTheme.textSecondary,
      }).setOrigin(0.5),
    );

    const progress = loadProgress();
    const owned = listPotionIds().filter((id) => getPotionCount(progress, id) > 0);
    let rowY = panelY + 84;

    if (owned.length === 0) {
      this.container.add(
        createUiText(this.scene, cx, rowY + 24, t('noPotions') as string, {
          fontSize: '13px',
          color: uiTheme.textSecondary,
          align: 'center',
        }).setOrigin(0.5),
      );
      rowY += 72;
    } else {
      for (const id of owned) {
        PotionView.createListRow(this.scene, panelX + 16, rowY, PANEL_W - 32, id, {
          count: getPotionCount(progress, id),
          onClick: () => this.options.onSelect(id),
          tooltipDepth: 130,
        }).addTo(this.container);
        rowY += 64;
      }
    }

    const clearBtn = createRoundedTextButton(this.scene, cx, rowY + 20, t('clearSlot') as string, () => this.options.onSelect(null), {
      width: PANEL_W - 48,
      minHeight: 40,
      fontSize: 13,
      color: uiTheme.textPrimary,
      panelFill: uiTheme.panelFill,
      panelStroke: uiTheme.panelStrokeSoft,
    });
    this.container.add(clearBtn);

    const cancelBtn = createRoundedTextButton(this.scene, cx, panelY + 328, t('cancel') as string, () => this.options.onClose(), {
      width: 120,
      minHeight: 36,
      fontSize: 13,
      color: uiTheme.textPrimary,
      panelFill: uiTheme.panelFill,
      panelStroke: uiTheme.panelStrokeSoft,
    });
    this.container.add(cancelBtn);

    this.pointerDownHandler = (pointer, currentlyOver) => {
      if (pointer.rightButtonDown()) {
        this.options.onClose();
        return;
      }
      if (currentlyOver.length === 0 || currentlyOver[0] === dim) {
        this.options.onClose();
      } else if (!isUiClickTarget(currentlyOver[0])) {
        this.options.onClose();
      }
    };
    this.scene.input.on('pointerdown', this.pointerDownHandler);
    animateOverlayIn(this.scene, this.container);
  }
}
