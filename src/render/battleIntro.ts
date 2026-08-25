import Phaser from 'phaser';

import { GAME_WIDTH, GAME_HEIGHT } from '@/config/gameConfig';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { PixelGrid } from '@/core/types';
import { t } from '@/i18n';
import { spawnScreenShake } from '@/render/battleJuice';
import { createIntroPortrait, type IntroPortraitHandle } from '@/render/battleIntroPortrait';
import type { FaceCosmetics } from '@/render/faceCosmetics';
import { drawRoundedPanel, uiTheme } from '@/render/uiChrome';
import { UI_FONT } from '@/render/uiText';

export interface BattleIntroOptions {
  playerLabel: string;
  enemyLabel: string;
  playerColor: number;
  enemyColor: number;
  counterHint?: string;
  materials: MaterialRegistry;
  playerGrid: PixelGrid;
  playerCosmetics?: FaceCosmetics;
  playerBuildBadge?: string;
  enemyGrid: PixelGrid;
  enemyCosmetics?: FaceCosmetics;
  /** Previously encountered bosses use a brisk confirmation instead of the full reveal. */
  compact?: boolean;
}

const INTRO_DEPTH = 5000;

export interface BattleIntroPacing {
  minSkipMs: number;
  panelMs: number;
  portraitMs: number;
  labelMs: number;
  badgeMs: number;
  badgeDelayMs: number;
  vsMs: number;
  hintMs: number;
  holdAfterVsMs: number;
  exitMs: number;
}

export function getBattleIntroPacing(compact = false): BattleIntroPacing {
  return compact
    ? {
        minSkipMs: 450,
        panelMs: 260,
        portraitMs: 220,
        labelMs: 190,
        badgeMs: 210,
        badgeDelayMs: 60,
        vsMs: 190,
        hintMs: 160,
        holdAfterVsMs: 650,
        exitMs: 240,
      }
    : {
        minSkipMs: 900,
        panelMs: 420,
        portraitMs: 380,
        labelMs: 320,
        badgeMs: 340,
        badgeDelayMs: 120,
        vsMs: 300,
        hintMs: 280,
        holdAfterVsMs: 2000,
        exitMs: 420,
      };
}

export function playBattleIntro(
  scene: Phaser.Scene,
  options: BattleIntroOptions,
  onComplete: () => void,
): void {
  const pacing = getBattleIntroPacing(options.compact);
  let finished = false;
  let allowSkip = false;
  let skipStarted = false;
  const portraits: IntroPortraitHandle[] = [];
  const timers: Phaser.Time.TimerEvent[] = [];

  const schedule = (delay: number, callback: () => void): void => {
    timers.push(scene.time.delayedCall(delay, () => {
      if (!finished) {
        callback();
      }
    }));
  };

  const finish = (): void => {
    if (finished) {
      return;
    }
    finished = true;
    scene.input.off('pointerdown', skip);
    timers.forEach((timer) => timer.remove(false));
    for (const portrait of portraits) {
      portrait.destroy();
    }
    container.destroy();
    onComplete();
  };

  const container = scene.add.container(0, 0).setDepth(INTRO_DEPTH).setScrollFactor(0);

  const dim = scene.add
    .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x0a0604, 0.88)
    .setScrollFactor(0);
  container.add(dim);

  const leftPanel = scene.add.graphics().setScrollFactor(0);
  const rightPanel = scene.add.graphics().setScrollFactor(0);
  container.add([leftPanel, rightPanel]);

  const drawSlashPanel = (
    g: Phaser.GameObjects.Graphics,
    color: number,
    side: 'left' | 'right',
  ): void => {
    g.clear();
    g.fillStyle(color, 0.92);
    if (side === 'left') {
      g.fillPoints(
        [
          { x: -40, y: 80 },
          { x: GAME_WIDTH * 0.52, y: 80 },
          { x: GAME_WIDTH * 0.42, y: GAME_HEIGHT - 80 },
          { x: -80, y: GAME_HEIGHT - 80 },
        ],
        true,
      );
    } else {
      g.fillPoints(
        [
          { x: GAME_WIDTH + 40, y: 80 },
          { x: GAME_WIDTH * 0.48, y: 80 },
          { x: GAME_WIDTH * 0.58, y: GAME_HEIGHT - 80 },
          { x: GAME_WIDTH + 80, y: GAME_HEIGHT - 80 },
        ],
        true,
      );
    }
  };

  drawSlashPanel(leftPanel, options.playerColor, 'left');
  drawSlashPanel(rightPanel, options.enemyColor, 'right');
  leftPanel.setX(-GAME_WIDTH);
  rightPanel.setX(GAME_WIDTH);

  const playerText = scene.add
    .text(GAME_WIDTH * 0.22, 108, options.playerLabel, {
      fontFamily: UI_FONT,
      fontSize: '42px',
      fontStyle: 'bold',
      color: '#f5f0dd',
      stroke: '#2a1a12',
      strokeThickness: 4,
    })
    .setOrigin(0.5)
    .setScrollFactor(0)
    .setScale(0);
  const enemyText = scene.add
    .text(GAME_WIDTH * 0.78, 108, options.enemyLabel, {
      fontFamily: UI_FONT,
      fontSize: '26px',
      fontStyle: 'bold',
      color: '#f5f0dd',
      align: 'center',
      wordWrap: { width: 340 },
      stroke: '#2a1a12',
      strokeThickness: 4,
    })
    .setOrigin(0.5)
    .setScrollFactor(0)
    .setScale(0);
  const playerBadgePanel = scene.add.graphics().setScrollFactor(0).setAlpha(0);
  const playerBadgeText = scene.add
    .text(GAME_WIDTH * 0.22, 158, options.playerBuildBadge ?? '', {
      fontFamily: UI_FONT,
      fontSize: '14px',
      fontStyle: 'bold',
      color: '#fff3bd',
    })
    .setOrigin(0.5)
    .setScrollFactor(0)
    .setAlpha(0);
  if (options.playerBuildBadge) {
    drawRoundedPanel(
      playerBadgePanel,
      GAME_WIDTH * 0.22 - 104,
      140,
      208,
      36,
      12,
      0x263657,
      uiTheme.warm,
    );
  }
  const vsText = scene.add
    .text(GAME_WIDTH / 2, GAME_HEIGHT * 0.38, 'VS', {
      fontFamily: UI_FONT,
      fontSize: '96px',
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#2a1a12',
      strokeThickness: 8,
    })
    .setOrigin(0.5)
    .setScrollFactor(0)
    .setScale(0)
    .setAlpha(0);
  const skipPrompt = scene.add
    .text(GAME_WIDTH - 28, GAME_HEIGHT - 22, t('tapToSkip') as string, {
      fontFamily: UI_FONT,
      fontSize: '15px',
      fontStyle: 'bold',
      color: '#f7ecd6',
      stroke: '#1a120c',
      strokeThickness: 3,
    })
    .setOrigin(1, 1)
    .setScrollFactor(0)
    .setAlpha(0);
  container.add([playerText, enemyText, playerBadgePanel, playerBadgeText, vsText, skipPrompt]);

  const speedLines = scene.add.graphics().setScrollFactor(0).setAlpha(0);
  container.add(speedLines);
  speedLines.lineStyle(3, 0xffffff, 0.7);
  for (let i = 0; i < 10; i += 1) {
    const y = 120 + i * 52;
    speedLines.lineBetween(GAME_WIDTH / 2 - 180, y, GAME_WIDTH / 2 + 180, y + 8);
  }

  const skip = (): void => {
    if (!allowSkip || skipStarted || finished) {
      return;
    }
    skipStarted = true;
    allowSkip = false;
    scene.tweens.killTweensOf(container.getAll());
    scene.tweens.add({
      targets: container,
      alpha: 0,
      duration: 100,
      ease: 'Quad.easeOut',
      onComplete: finish,
    });
  };

  schedule(pacing.minSkipMs, () => {
    allowSkip = true;
    scene.tweens.add({
      targets: skipPrompt,
      alpha: 0.88,
      duration: 150,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (finished || skipStarted) {
          return;
        }
        scene.tweens.add({
          targets: skipPrompt,
          alpha: 0.58,
          duration: 650,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      },
    });
  });
  scene.input.on('pointerdown', skip);

  let hintPanel: Phaser.GameObjects.Graphics | undefined;
  let hintText: Phaser.GameObjects.Text | undefined;

  const mountHint = (): void => {
    if (!options.counterHint) {
      return;
    }
    const hintY = GAME_HEIGHT - 82;
    const panelW = 560;
    const panelH = options.counterHint.includes('\n') ? 82 : 56;
    hintPanel = scene.add.graphics().setScrollFactor(0).setAlpha(0);
    drawRoundedPanel(
      hintPanel,
      GAME_WIDTH / 2 - panelW / 2,
      hintY - panelH / 2,
      panelW,
      panelH,
      12,
      0x1a120cee,
      uiTheme.panelStroke,
    );
    hintText = scene.add
      .text(GAME_WIDTH / 2, hintY, options.counterHint, {
        fontFamily: UI_FONT,
        fontSize: '16px',
        color: '#f7ecd6',
        align: 'center',
        wordWrap: { width: panelW - 32 },
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setAlpha(0);
    container.add([hintPanel, hintText]);
  };

  const mountPortraits = (): void => {
    const playerPortrait = createIntroPortrait(
      scene,
      options.materials,
      options.playerGrid,
      options.playerCosmetics,
      GAME_WIDTH * 0.22,
      GAME_HEIGHT * 0.52,
      2.15,
      false,
    );
    const enemyPortrait = createIntroPortrait(
      scene,
      options.materials,
      options.enemyGrid,
      options.enemyCosmetics,
      GAME_WIDTH * 0.78,
      GAME_HEIGHT * 0.52,
      2.15,
      true,
    );
    playerPortrait.wrapper.setScrollFactor(0).setAlpha(0).setScale(0.85);
    enemyPortrait.wrapper.setScrollFactor(0).setAlpha(0).setScale(0.85);
    container.add([playerPortrait.wrapper, enemyPortrait.wrapper]);
    portraits.push(playerPortrait, enemyPortrait);
    mountHint();

    scene.tweens.add({
      targets: [playerPortrait.wrapper, enemyPortrait.wrapper],
      alpha: 1,
      scale: 1,
      duration: pacing.portraitMs,
      ease: 'Back.easeOut',
    });
  };

  scene.tweens.add({
    targets: leftPanel,
    x: 0,
    duration: pacing.panelMs,
    ease: 'Back.easeOut',
  });
  scene.tweens.add({
    targets: rightPanel,
    x: 0,
    duration: pacing.panelMs,
    ease: 'Back.easeOut',
    onComplete: () => {
      mountPortraits();
      scene.tweens.add({
        targets: [playerText, enemyText],
        scale: 1,
        duration: pacing.labelMs,
        ease: 'Back.easeOut',
      });
      if (options.playerBuildBadge) {
        scene.tweens.add({
          targets: [playerBadgePanel, playerBadgeText],
          alpha: 1,
          duration: pacing.badgeMs,
          delay: pacing.badgeDelayMs,
          ease: 'Quad.easeOut',
        });
      }
      scene.tweens.add({
        targets: vsText,
        scale: 1.15,
        alpha: 1,
        duration: pacing.vsMs,
        ease: 'Back.easeOut',
        onComplete: () => {
          if (hintText && hintPanel) {
            scene.tweens.add({
              targets: [hintText, hintPanel],
              alpha: 1,
              duration: pacing.hintMs,
            });
          }
          spawnScreenShake(scene, 0.55);
          scene.tweens.add({
            targets: speedLines,
            alpha: 0.85,
            duration: 160,
            yoyo: true,
          });
          schedule(pacing.holdAfterVsMs, () => {
            scene.tweens.add({
              targets: leftPanel,
              x: -GAME_WIDTH,
              duration: pacing.exitMs,
              ease: 'Cubic.easeIn',
            });
            scene.tweens.add({
              targets: rightPanel,
              x: GAME_WIDTH,
              duration: pacing.exitMs,
              ease: 'Cubic.easeIn',
            });
            const fadeTargets: Phaser.GameObjects.GameObject[] = [
              vsText,
              dim,
              playerText,
              enemyText,
              playerBadgePanel,
              playerBadgeText,
              speedLines,
              ...portraits.map((p) => p.wrapper),
            ];
            if (hintText) {
              fadeTargets.push(hintText);
            }
            if (hintPanel) {
              fadeTargets.push(hintPanel);
            }
            scene.tweens.add({
              targets: fadeTargets,
              alpha: 0,
              scale: 1.25,
              duration: pacing.exitMs,
              ease: 'Cubic.easeIn',
              onComplete: finish,
            });
          });
        },
      });
    },
  });
}
