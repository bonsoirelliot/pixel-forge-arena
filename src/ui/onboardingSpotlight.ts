import Phaser from 'phaser';

import { GAME_HEIGHT, GAME_WIDTH } from '@/config/gameConfig';
import { drawRoundedPanel, uiTheme } from '@/render/uiChrome';
import { createUiText } from '@/render/uiText';

export interface SpotlightRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface OnboardingSpotlightOptions {
  focus: SpotlightRect;
  label: string;
  stepLabel: string;
  labelX: number;
  labelY: number;
  panelWidth?: number;
  onFocusClick?: () => void;
}

const DEPTH = 80;
const DIM_ALPHA = 0.7;

/**
 * Leaves the target untouched and gently dims only the space around it.
 * The four blockers also prevent unrelated controls from stealing the lesson.
 */
export class OnboardingSpotlight {
  private readonly objects: Phaser.GameObjects.GameObject[] = [];

  constructor(scene: Phaser.Scene, options: OnboardingSpotlightOptions) {
    const left = Phaser.Math.Clamp(options.focus.x, 0, GAME_WIDTH);
    const top = Phaser.Math.Clamp(options.focus.y, 0, GAME_HEIGHT);
    const right = Phaser.Math.Clamp(options.focus.x + options.focus.width, 0, GAME_WIDTH);
    const bottom = Phaser.Math.Clamp(options.focus.y + options.focus.height, 0, GAME_HEIGHT);

    const blockers = [
      { x: 0, y: 0, width: GAME_WIDTH, height: top },
      { x: 0, y: bottom, width: GAME_WIDTH, height: GAME_HEIGHT - bottom },
      { x: 0, y: top, width: left, height: bottom - top },
      { x: right, y: top, width: GAME_WIDTH - right, height: bottom - top },
    ];

    blockers.forEach((area) => {
      if (area.width <= 0 || area.height <= 0) {
        return;
      }
      const blocker = scene.add
        .rectangle(
          area.x + area.width / 2,
          area.y + area.height / 2,
          area.width,
          area.height,
          0x081127,
          DIM_ALPHA,
        )
        .setScrollFactor(0)
        .setDepth(DEPTH)
        .setInteractive();
      this.objects.push(blocker);
    });

    const focusRing = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH + 1);
    focusRing.lineStyle(8, uiTheme.accentGlow, 0.18);
    focusRing.strokeRoundedRect(left - 3, top - 3, right - left + 6, bottom - top + 6, 16);
    focusRing.lineStyle(3, uiTheme.accent, 0.95);
    focusRing.strokeRoundedRect(left, top, right - left, bottom - top, 14);
    this.objects.push(focusRing);

    if (options.onFocusClick) {
      const focusTarget = scene.add
        .rectangle(
          left + (right - left) / 2,
          top + (bottom - top) / 2,
          right - left,
          bottom - top,
          0xffffff,
          0.001,
        )
        .setScrollFactor(0)
        .setDepth(DEPTH + 2)
        .setInteractive({ useHandCursor: true });
      focusTarget.on('pointerdown', options.onFocusClick);
      this.objects.push(focusTarget);
    }

    const panelWidth = options.panelWidth ?? 292;
    const panelHeight = 64;
    const panel = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH + 1);
    drawRoundedPanel(
      panel,
      options.labelX - panelWidth / 2,
      options.labelY - panelHeight / 2,
      panelWidth,
      panelHeight,
      12,
      0x202a49,
      uiTheme.panelStroke,
    );
    const step = createUiText(scene, options.labelX, options.labelY - 15, options.stepLabel, {
      fontSize: '10px',
      color: '#9fb3df',
      fontStyle: 'bold',
    })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH + 2);
    const label = createUiText(scene, options.labelX, options.labelY + 8, options.label, {
      fontSize: '14px',
      color: '#ffffff',
      fontStyle: 'bold',
      align: 'center',
    })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(DEPTH + 2);
    this.objects.push(panel, step, label);
  }

  destroy(): void {
    this.objects.forEach((object) => object.destroy());
    this.objects.length = 0;
  }
}
