import Phaser from 'phaser';

import { createUiText } from '@/render/uiText';
import { uiTheme } from '@/render/uiChrome';

export type TutorialPointerDirection = 'up' | 'down' | 'left' | 'right';

export interface TutorialPointerOptions {
  x: number;
  y: number;
  label?: string;
  direction?: TutorialPointerDirection;
  /** Place caption on the far side of the arrow (avoids overlapping nearby UI). */
  labelSide?: 'near' | 'far';
  depth?: number;
}

const ARROW_OFFSET = 42;

export class TutorialPointer {
  private readonly root: Phaser.GameObjects.Container;
  private readonly arrow: Phaser.GameObjects.Graphics;
  private readonly pulse: Phaser.GameObjects.Graphics;
  private readonly bounceTween: Phaser.Tweens.Tween;
  private readonly pulseTween: Phaser.Tweens.Tween;

  constructor(scene: Phaser.Scene, options: TutorialPointerOptions) {
    const direction = options.direction ?? 'up';
    const depth = options.depth ?? 90;

    this.root = scene.add.container(Math.round(options.x), Math.round(options.y)).setDepth(depth);

    this.pulse = scene.add.graphics();
    this.root.add(this.pulse);

    this.arrow = scene.add.graphics();
    this.drawArrow(this.arrow, direction);
    this.positionArrow(direction);
    this.root.add(this.arrow);

    if (options.label) {
      const far = options.labelSide === 'far';
      let labelY = 0;
      let labelX = 0;
      switch (direction) {
        case 'up':
          labelY = far ? 62 : -58;
          break;
        case 'down':
          labelY = far ? -62 : 58;
          break;
        case 'left':
          labelX = far ? 96 : -96;
          labelY = -4;
          break;
        case 'right':
          labelX = far ? -96 : 72;
          labelY = -4;
          break;
        default:
          break;
      }
      const label = createUiText(scene, labelX, labelY, options.label, {
        fontSize: '14px',
        color: uiTheme.textPrimary,
        backgroundColor: '#f7ecd6cc',
        padding: { x: 10, y: 6 },
        align: 'center',
      }).setOrigin(0.5);
      this.root.add(label);
    }

    this.drawPulseRing(1);
    this.pulseTween = scene.tweens.add({
      targets: { scale: 1 },
      scale: 1.35,
      duration: 700,
      yoyo: true,
      repeat: -1,
      onUpdate: (_tween, target) => {
        this.drawPulseRing((target as { scale: number }).scale);
      },
    });

    const bounceDelta =
      direction === 'up' ? { y: -10 } : direction === 'down' ? { y: 10 } : direction === 'left' ? { x: -10 } : { x: 10 };
    this.bounceTween = scene.tweens.add({
      targets: this.arrow,
      ...bounceDelta,
      duration: 520,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  destroy(): void {
    this.bounceTween.stop();
    this.pulseTween.stop();
    this.root.destroy(true);
  }

  private positionArrow(direction: TutorialPointerDirection): void {
    switch (direction) {
      case 'up':
        this.arrow.setPosition(0, ARROW_OFFSET);
        break;
      case 'down':
        this.arrow.setPosition(0, -ARROW_OFFSET);
        break;
      case 'left':
        this.arrow.setPosition(ARROW_OFFSET, 0);
        break;
      case 'right':
        this.arrow.setPosition(-ARROW_OFFSET, 0);
        break;
      default:
        break;
    }
  }

  private drawArrow(g: Phaser.GameObjects.Graphics, direction: TutorialPointerDirection): void {
    g.clear();
    g.fillStyle(uiTheme.accent, 1);
    g.lineStyle(2, uiTheme.accentStroke, 1);
    const s = 14;
    const points: { x: number; y: number }[] = [];
    switch (direction) {
      case 'up':
        points.push({ x: 0, y: -s }, { x: -s * 0.75, y: s * 0.5 }, { x: s * 0.75, y: s * 0.5 });
        break;
      case 'down':
        points.push({ x: 0, y: s }, { x: -s * 0.75, y: -s * 0.5 }, { x: s * 0.75, y: -s * 0.5 });
        break;
      case 'left':
        points.push({ x: -s, y: 0 }, { x: s * 0.5, y: -s * 0.75 }, { x: s * 0.5, y: s * 0.75 });
        break;
      case 'right':
        points.push({ x: s, y: 0 }, { x: -s * 0.5, y: -s * 0.75 }, { x: -s * 0.5, y: s * 0.75 });
        break;
      default:
        break;
    }
    g.fillPoints(points, true);
    g.strokePoints(points, true);
  }

  private drawPulseRing(scale: number): void {
    this.pulse.clear();
    this.pulse.lineStyle(3, uiTheme.accent, 0.55);
    this.pulse.strokeCircle(0, 0, 22 * scale);
    this.pulse.lineStyle(2, uiTheme.accent, 0.25);
    this.pulse.strokeCircle(0, 0, 30 * scale);
  }
}
