import Phaser from 'phaser';

import { BUILD_PRESETS, missingPresetMaterials, type BuildPreset } from '@/core/buildPresets';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { MaterialId } from '@/core/types';
import { GAME_HEIGHT, GAME_WIDTH } from '@/config/gameConfig';
import { materialName, t } from '@/i18n';
import { animateOverlayIn, createRoundedTextButton, drawRoundedPanel, uiTheme } from '@/render/uiChrome';
import { createUiText } from '@/render/uiText';

export interface BuildPresetsOverlayOptions {
  materials: MaterialRegistry;
  unlocked: Set<MaterialId>;
  onPick: (preset: BuildPreset) => void;
  onClose: () => void;
}

export class BuildPresetsOverlay {
  private readonly root: Phaser.GameObjects.Container;

  constructor(scene: Phaser.Scene, options: BuildPresetsOverlayOptions) {
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const panelW = 720;
    const panelH = 520;
    const panelX = cx - panelW / 2;
    const panelY = cy - panelH / 2;

    this.root = scene.add.container(0, 0).setDepth(145);
    const dim = scene.add.rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, uiTheme.modalDim, 0.55).setInteractive();
    this.root.add(dim);
    const panel = scene.add.graphics();
    drawRoundedPanel(panel, panelX, panelY, panelW, panelH, 18, uiTheme.panelFill, uiTheme.panelStroke);
    this.root.add(panel);
    this.root.add(
      createUiText(scene, cx, panelY + 28, t('buildPresets') as string, {
        fontSize: '25px',
        color: uiTheme.textPrimary,
        fontStyle: 'bold',
      }).setOrigin(0.5),
    );
    this.root.add(
      createUiText(scene, cx, panelY + 55, t('presetHint') as string, {
        fontSize: '12px',
        color: uiTheme.textSecondary,
      }).setOrigin(0.5),
    );

    BUILD_PRESETS.forEach((preset, index) => {
      this.createPresetRow(scene, panelX + 30, panelY + 78 + index * 72, panelW - 60, preset, options);
    });

    const close = createRoundedTextButton(scene, cx, panelY + panelH - 30, t('close') as string, () => {
      options.onClose();
      this.destroy();
    }, {
      width: 160,
      minHeight: 38,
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

  private createPresetRow(
    scene: Phaser.Scene,
    x: number,
    y: number,
    width: number,
    preset: BuildPreset,
    options: BuildPresetsOverlayOptions,
  ): void {
    const missing = missingPresetMaterials(preset, options.unlocked);
    const available = missing.length === 0;
    const row = scene.add.graphics();
    drawRoundedPanel(row, x, y, width, 62, 12, uiTheme.panelFillSoft, available ? preset.accent : uiTheme.panelStrokeSoft);
    row.fillStyle(preset.accent, available ? 1 : 0.3);
    row.fillRoundedRect(x + 10, y + 10, 10, 42, 4);
    this.root.add(row);

    const name = (t('presetName') as (id: string) => string)(preset.id);
    const description = (t('presetDescription') as (id: string) => string)(preset.id);
    this.root.add(
      createUiText(scene, x + 34, y + 12, name, {
        fontSize: '16px',
        color: available ? uiTheme.textPrimary : uiTheme.textSecondary,
        fontStyle: 'bold',
      }),
    );
    this.root.add(
      createUiText(scene, x + 34, y + 34, available
        ? description
        : (t('presetLocked') as (materials: string) => string)(missing.map((id) => materialName(id, id)).join(', ')), {
        fontSize: '11px',
        color: uiTheme.textSecondary,
      }),
    );

    const materialX = x + width - 210;
    Object.values(preset.loadout).forEach((id, index) => {
      const swatch = scene.add.graphics();
      swatch.fillStyle(options.materials.getColor(id), available ? 1 : 0.35);
      swatch.fillRoundedRect(materialX + index * 24, y + 21, 18, 18, 4);
      this.root.add(swatch);
    });

    if (available) {
      const pick = createRoundedTextButton(scene, x + width - 58, y + 31, t('applyPreset') as string, () => {
        options.onPick(preset);
        this.destroy();
      }, {
        width: 104,
        minHeight: 34,
        fontSize: 12,
        color: uiTheme.textOnAccent,
        panelFill: preset.accent,
        panelStroke: preset.accent,
      });
      this.root.add(pick);
    }
  }

  destroy(): void {
    this.root.destroy(true);
  }
}
