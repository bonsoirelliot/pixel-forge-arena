import Phaser from 'phaser';

import { bossName, t } from '@/i18n';
import {
  bossLockReason,
  getBossStars,
  getMaxPossibleBossStars,
  getTotalBossStars,
  isCampaignComplete,
  isBossSelectable,
  MAX_BOSS_STARS,
  resolveSelectableBossIndex,
} from '@/core/bossStars';
import type { ProgressState } from '@/core/progression';
import { ENEMY_ROSTER } from '@/data/battleRoster';
import { GAME_HEIGHT, GAME_WIDTH } from '@/config/gameConfig';
import { drawStarIcon } from '@/render/shopIcons';
import { animateOverlayIn, createRoundedTextButton, drawRoundedPanel, uiTheme } from '@/render/uiChrome';
import { createUiText } from '@/render/uiText';
import { playUiClick } from '@/render/uiSfx';

const PANEL_W = 760;
const PANEL_H = 520;
const ROW_H = 72;

export interface BossMapOverlayOptions {
  onSelectBoss?: (enemyIndex: number) => void;
  onPickBoss: (enemyIndex: number) => void;
  onClose: () => void;
}

export class BossMapOverlay {
  private readonly scene: Phaser.Scene;
  private readonly root: Phaser.GameObjects.Container;
  private readonly progress: ProgressState;
  private readonly onSelectBoss?: (enemyIndex: number) => void;
  private selectedIndex: number;
  private readonly rowPanels: Phaser.GameObjects.Graphics[] = [];

  constructor(
    scene: Phaser.Scene,
    progress: ProgressState,
    options: BossMapOverlayOptions,
    initialIndex?: number,
  ) {
    this.scene = scene;
    this.progress = progress;
    this.onSelectBoss = options.onSelectBoss;
    this.selectedIndex = resolveSelectableBossIndex(progress, initialIndex);

    this.root = scene.add.container(0, 0).setDepth(80).setScrollFactor(0);
    this.root.add(
      scene.add
        .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, uiTheme.modalDim, 0.5)
        .setInteractive(),
    );

    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const panel = scene.add.graphics();
    drawRoundedPanel(panel, cx - PANEL_W / 2, cy - PANEL_H / 2, PANEL_W, PANEL_H, 18, uiTheme.panelFill, uiTheme.panelStroke);
    this.root.add(panel);

    this.root.add(
      createUiText(scene, cx, cy - PANEL_H / 2 + 28, t('bossMap') as string, {
        fontSize: '28px',
        color: uiTheme.textPrimary,
        fontStyle: 'bold',
      }).setOrigin(0.5),
    );

    this.root.add(
      createUiText(
        scene,
        cx,
        cy - PANEL_H / 2 + 58,
        (t('campaignProgress') as (stars: number, total: number) => string)(
          getTotalBossStars(progress),
          getMaxPossibleBossStars(),
        ),
        {
          fontSize: '14px',
          color: uiTheme.textSecondary,
        },
      ).setOrigin(0.5),
    );
    const campaignComplete = isCampaignComplete(progress);
    this.root.add(
      createUiText(
        scene,
        cx,
        cy - PANEL_H / 2 + 78,
        (campaignComplete ? t('campaignComplete') : t('campaignGoal')) as string,
        {
          fontSize: '11px',
          color: campaignComplete ? uiTheme.success : uiTheme.textSecondary,
          fontStyle: campaignComplete ? 'bold' : 'normal',
        },
      ).setOrigin(0.5),
    );

    const listTop = cy - PANEL_H / 2 + 102;
    ENEMY_ROSTER.forEach((boss, index) => {
      this.createBossRow(index, bossName(index, boss.name), boss.theme.accent, listTop + index * ROW_H);
    });
    this.refreshRowSelection();

    const closeBtn = createRoundedTextButton(scene, cx - 120, cy + PANEL_H / 2 - 42, t('close') as string, () => {
      playUiClick();
      this.close();
      options.onClose();
    }, {
      width: 180,
      minHeight: 44,
      fontSize: 15,
      color: uiTheme.textPrimary,
      panelFill: uiTheme.panelFill,
      panelStroke: uiTheme.panelStrokeSoft,
      depth: 81,
    });
    closeBtn.setScrollFactor(0);
    this.root.add(closeBtn);

    const fightBtn = createRoundedTextButton(scene, cx + 120, cy + PANEL_H / 2 - 42, t('battle') as string, () => {
      playUiClick();
      if (!isBossSelectable(this.progress, this.selectedIndex)) {
        return;
      }
      const enemyIndex = this.selectedIndex;
      this.close();
      options.onPickBoss(enemyIndex);
    }, {
      width: 200,
      minHeight: 44,
      fontSize: 16,
      color: uiTheme.textOnAccent,
      panelFill: uiTheme.accent,
      panelStroke: uiTheme.accentStroke,
      depth: 81,
    });
    fightBtn.setScrollFactor(0);
    this.root.add(fightBtn);
    animateOverlayIn(scene, this.root);
  }

  private rowGeometry(index: number): { rowX: number; y: number; rowW: number; rowH: number } {
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const listTop = cy - PANEL_H / 2 + 102;
    const rowW = PANEL_W - 48;
    return {
      rowX: cx - rowW / 2,
      y: listTop + index * ROW_H,
      rowW,
      rowH: ROW_H - 8,
    };
  }

  private createBossRow(index: number, name: string, accent: number, y: number): void {
    const { rowX, rowW, rowH } = this.rowGeometry(index);
    const selectable = isBossSelectable(this.progress, index);
    const stars = getBossStars(this.progress, index);
    const lockReason = bossLockReason(this.progress, index);

    const row = this.scene.add.graphics();
    this.rowPanels[index] = row;
    this.root.add(row);

    const swatch = this.scene.add.graphics();
    swatch.fillStyle(accent, 1);
    swatch.fillRoundedRect(rowX + 14, y + 14, 16, rowH - 28, 4);
    this.root.add(swatch);

    this.root.add(
      createUiText(this.scene, rowX + 42, y + 18, `${index + 1}. ${name}`, {
        fontSize: '16px',
        color: selectable ? uiTheme.textPrimary : uiTheme.textSecondary,
        fontStyle: 'bold',
      }).setOrigin(0, 0),
    );

    const sub = lockReason ?? (stars > 0 ? t('improveScore') : t('newChallenge'));
    this.root.add(
      createUiText(this.scene, rowX + 42, y + 40, sub, {
        fontSize: '11px',
        color: uiTheme.textSecondary,
      }).setOrigin(0, 0),
    );

    for (let star = 0; star < MAX_BOSS_STARS; star += 1) {
      const icon = this.scene.add.graphics();
      if (star < stars) {
        drawStarIcon(icon, 11);
      } else {
        icon.lineStyle(1.2, 0xc4a574, 0.8);
        icon.strokeCircle(0, 0, 5);
      }
      icon.setPosition(rowX + rowW - 78 + star * 22, y + rowH / 2);
      this.root.add(icon);
    }

    if (selectable) {
      const hit = this.scene.add
        .rectangle(rowX + rowW / 2, y + rowH / 2, rowW, rowH, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => {
        playUiClick();
        this.selectedIndex = index;
        this.refreshRowSelection();
        this.onSelectBoss?.(index);
      });
      this.root.add(hit);
    }
  }

  private refreshRowSelection(): void {
    ENEMY_ROSTER.forEach((boss, index) => {
      const panel = this.rowPanels[index];
      if (!panel) {
        return;
      }
      const { rowX, y, rowW, rowH } = this.rowGeometry(index);
      const selected = index === this.selectedIndex;
      panel.clear();
      drawRoundedPanel(
        panel,
        rowX,
        y,
        rowW,
        rowH,
        12,
        selected ? uiTheme.panelFillSoft : uiTheme.panelFill,
        selected ? boss.theme.accent : uiTheme.panelStrokeSoft,
      );
    });
  }

  close(): void {
    this.root.destroy(true);
  }
}
