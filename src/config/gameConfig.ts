import Phaser from 'phaser';

import { BattleScene } from '@/scenes/BattleScene';
import { ForgeScene } from '@/scenes/ForgeScene';
import { TitleScene } from '@/scenes/TitleScene';

export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;

export function createGameConfig(): Phaser.Types.Core.GameConfig {
  return {
    type: Phaser.AUTO,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
    parent: 'game-container',
    backgroundColor: '#f7ecd6',
    pixelArt: false,
    render: {
      antialias: true,
      roundPixels: true,
    },
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      autoRound: true,
    },
    physics: {
      default: 'matter',
      matter: {
        gravity: { x: 0, y: 1.35 },
        enableSleeping: true,
        positionIterations: 10,
        velocityIterations: 8,
        constraintIterations: 4,
      },
    },
    scene: [TitleScene, ForgeScene, BattleScene],
  };
}
