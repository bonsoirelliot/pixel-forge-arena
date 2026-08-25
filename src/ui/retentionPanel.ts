import Phaser from 'phaser';

import { t } from '@/i18n';
import {
  claimDailyTask,
  getDailyTaskViews,
  type DailyTaskId,
} from '@/core/dailyTasks';
import type { ProgressState } from '@/core/progression';
import { createRoundedTextButton, drawRoundedPanel, uiTheme } from '@/render/uiChrome';
import { drawCheckIcon, drawTaskIcon } from '@/render/shopIcons';
import { playShopPurchase } from '@/render/uiSfx';
import { createUiText } from '@/render/uiText';

const PANEL_W = 300;
const ROW_H = 32;
export const RETENTION_PANEL_HEIGHT = 132;

export interface RetentionPanelOptions {
  onProgressChanged: () => void;
}

export class RetentionPanel {
  private readonly scene: Phaser.Scene;
  private readonly options: RetentionPanelOptions;
  private readonly root: Phaser.GameObjects.Container;
  private readonly rowTexts: Phaser.GameObjects.Text[] = [];
  private readonly rowIcons: Phaser.GameObjects.Graphics[] = [];
  private readonly rowChecks: Phaser.GameObjects.Graphics[] = [];
  private readonly rowButtons: Phaser.GameObjects.Container[] = [];

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    progress: ProgressState,
    options: RetentionPanelOptions,
  ) {
    this.scene = scene;
    this.options = options;
    this.root = scene.add.container(x, y).setDepth(4);

    const panel = scene.add.graphics();
    drawRoundedPanel(panel, 0, 0, PANEL_W, RETENTION_PANEL_HEIGHT, 12, uiTheme.panelFill, uiTheme.panelStrokeSoft);
    this.root.add(panel);

    this.root.add(
      createUiText(scene, 14, 12, t('dailyTasks') as string, {
        fontSize: '12px',
        color: uiTheme.textPrimary,
        fontStyle: 'bold',
      }).setOrigin(0, 0),
    );

    for (let i = 0; i < 3; i += 1) {
      const rowY = 30 + i * ROW_H;
      const icon = scene.add.graphics();
      icon.setPosition(18, rowY + ROW_H / 2);
      this.rowIcons.push(icon);
      this.root.add(icon);

      const label = createUiText(scene, 30, rowY + 10, '', {
        fontSize: '11px',
        color: uiTheme.textPrimary,
      }).setOrigin(0, 0);
      this.rowTexts.push(label);
      this.root.add(label);

      const check = scene.add.graphics();
      check.setPosition(PANEL_W - 18, rowY + ROW_H / 2);
      check.setVisible(false);
      this.rowChecks.push(check);
      this.root.add(check);
    }

    this.refresh(progress);
  }

  destroy(): void {
    this.root.destroy(true);
  }

  refresh(progress: ProgressState): void {
    for (const btn of this.rowButtons) {
      btn.destroy();
    }
    this.rowButtons.length = 0;

    const tasks = getDailyTaskViews(progress);
    tasks.forEach((task, index) => {
      const rowY = 30 + index * ROW_H;
      const progressLabel =
        task.def.target > 1 && !task.complete ? ` · ${task.progress}/${task.def.target}` : '';
      const iconGfx = this.rowIcons[index];
      if (iconGfx) {
        drawTaskIcon(iconGfx, task.def.id, 12);
      }
      this.rowTexts[index]?.setText(`${task.def.label}${progressLabel}`);
      this.rowTexts[index]?.setColor(
        task.claimed ? uiTheme.success : task.complete ? '#ffd86b' : uiTheme.textSecondary,
      );

      const checkGfx = this.rowChecks[index];
      if (checkGfx) {
        if (task.claimed) {
          drawCheckIcon(checkGfx, 14);
          checkGfx.setVisible(true);
        } else {
          checkGfx.setVisible(false);
        }
      }

      if (task.claimed || !task.complete) {
        return;
      }

      const btn = createRoundedTextButton(
        this.scene,
        PANEL_W - 52,
        rowY + ROW_H / 2,
        `+${task.def.reward}`,
        () => {
          const updated = claimDailyTask(task.def.id as DailyTaskId);
          if (!updated) {
            return;
          }
          playShopPurchase();
          this.options.onProgressChanged();
          this.refresh(updated);
        },
        {
          width: 56,
          minHeight: 26,
          fontSize: 11,
          color: uiTheme.textOnAccent,
          panelFill: uiTheme.accent,
          panelStroke: uiTheme.accentStroke,
          depth: 5,
        },
      );
      this.rowButtons.push(btn);
      this.root.add(btn);
    });
  }
}
