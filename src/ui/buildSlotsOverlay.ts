import Phaser from 'phaser';

import {
  BUILD_SLOT_COUNT,
  loadBuildSlots,
  saveBuildSlot,
  type FighterBuildSlot,
  type FighterDraft,
} from '@/core/fighterDraft';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import { countPixels } from '@/core/PixelGrid';
import { GAME_HEIGHT, GAME_WIDTH } from '@/config/gameConfig';
import { t } from '@/i18n';
import {
  animateOverlayIn,
  createRoundedTextButton,
  drawRoundedPanel,
  uiTheme,
} from '@/render/uiChrome';
import { createUiText } from '@/render/uiText';

export interface BuildSlotsOverlayOptions {
  materials: MaterialRegistry;
  current: FighterDraft;
  onLoad: (draft: FighterDraft) => void;
  onClose: () => void;
}

export class BuildSlotsOverlay {
  private readonly root: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene, options: BuildSlotsOverlayOptions) {
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const panelW = 760;
    const panelH = 420;
    const panelX = cx - panelW / 2;
    const panelY = cy - panelH / 2;
    const slots = loadBuildSlots();

    this.root = scene.add.container(0, 0).setDepth(140);
    const dim = scene.add.rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, uiTheme.modalDim, 0.55).setInteractive();
    this.root.add(dim);
    const panel = scene.add.graphics();
    drawRoundedPanel(panel, panelX, panelY, panelW, panelH, 18, uiTheme.panelFill, uiTheme.panelStroke);
    this.root.add(panel);
    this.root.add(
      createUiText(scene, cx, panelY + 30, t('buildSlots') as string, {
        fontSize: '24px',
        color: uiTheme.textPrimary,
        fontStyle: 'bold',
      }).setOrigin(0.5),
    );

    const cardW = 220;
    const cardH = 280;
    const gap = 16;
    const totalW = cardW * BUILD_SLOT_COUNT + gap * (BUILD_SLOT_COUNT - 1);
    for (let slot = 0; slot < BUILD_SLOT_COUNT; slot += 1) {
      const x = cx - totalW / 2 + slot * (cardW + gap);
      this.createSlotCard(scene, x, panelY + 72, cardW, cardH, slot, slots[slot], options);
    }

    const close = createRoundedTextButton(scene, cx, panelY + panelH - 34, t('close') as string, () => {
      options.onClose();
      this.destroy();
    }, {
      width: 150,
      minHeight: 40,
      fontSize: 14,
      color: uiTheme.textPrimary,
      panelFill: uiTheme.panelFill,
      panelStroke: uiTheme.panelStrokeSoft,
    });
    this.root.add(close);
    dim.on('pointerdown', () => {
      options.onClose();
      this.destroy();
    });
    animateOverlayIn(scene, this.root);
  }

  private createSlotCard(
    scene: Phaser.Scene,
    x: number,
    y: number,
    width: number,
    height: number,
    slot: number,
    saved: FighterBuildSlot | null,
    options: BuildSlotsOverlayOptions,
  ): void {
    const card = scene.add.graphics();
    drawRoundedPanel(card, x, y, width, height, 14, uiTheme.panelFillSoft, uiTheme.panelStrokeSoft);
    this.root.add(card);
    this.root.add(
      createUiText(scene, x + width / 2, y + 20, (t('savedBuild') as (slot: number) => string)(slot + 1), {
        fontSize: '14px',
        color: uiTheme.textSecondary,
        fontStyle: 'bold',
      }).setOrigin(0.5),
    );

    if (saved) {
      this.drawPreview(scene, x + width / 2, y + 106, saved, options.materials);
      this.root.add(
        createUiText(scene, x + width / 2, y + 177, saved.name, {
          fontSize: '16px',
          color: uiTheme.textPrimary,
          fontStyle: 'bold',
        }).setOrigin(0.5),
      );
      this.root.add(
        createUiText(scene, x + width / 2, y + 199, `${countPixels(saved.grid)} px`, {
          fontSize: '11px',
          color: uiTheme.textSecondary,
        }).setOrigin(0.5),
      );
      const load = createRoundedTextButton(scene, x + 62, y + 240, t('loadBuild') as string, () => {
        options.onLoad({ ...saved, grid: saved.grid.map((row) => [...row]) });
        this.destroy();
      }, {
        width: 108,
        minHeight: 38,
        fontSize: 14,
        color: uiTheme.textOnAccent,
        panelFill: uiTheme.accent,
        panelStroke: uiTheme.accentStroke,
      });
      this.root.add(load);
    } else {
      this.root.add(
        createUiText(scene, x + width / 2, y + 132, t('emptySlot') as string, {
          fontSize: '14px',
          color: uiTheme.textSecondary,
        }).setOrigin(0.5),
      );
    }

    const save = createRoundedTextButton(scene, x + width / 2, y + 240, t('saveBuild') as string, () => {
      saveBuildSlot(slot, options.current);
      this.destroy();
      options.onClose();
    }, {
      width: saved ? 78 : 172,
      minHeight: 38,
      fontSize: 13,
      color: saved ? uiTheme.textPrimary : uiTheme.textOnAccent,
      panelFill: saved ? uiTheme.panelFill : uiTheme.accent,
      panelStroke: saved ? uiTheme.panelStrokeSoft : uiTheme.accentStroke,
    });
    if (saved) {
      save.setPosition(x + width - 48, y + 240);
    }
    this.root.add(save);
  }

  private drawPreview(
    scene: Phaser.Scene,
    cx: number,
    cy: number,
    draft: FighterDraft,
    materials: MaterialRegistry,
  ): void {
    const cell = 7;
    const width = draft.grid[0]?.length ?? 12;
    const height = draft.grid.length;
    const g = scene.add.graphics();
    g.fillStyle(0x2a1a12, 0.08);
    g.fillRoundedRect(cx - (width * cell) / 2 - 4, cy - (height * cell) / 2 - 4, width * cell + 8, height * cell + 8, 8);
    for (let row = 0; row < height; row += 1) {
      for (let col = 0; col < width; col += 1) {
        const id = draft.grid[row][col];
        if (!id) {
          continue;
        }
        g.fillStyle(materials.getColor(id), 1);
        g.fillRect(cx - (width * cell) / 2 + col * cell, cy - (height * cell) / 2 + row * cell, cell - 1, cell - 1);
      }
    }
    this.root.add(g);
  }

  destroy(): void {
    this.root.destroy(true);
  }
}
