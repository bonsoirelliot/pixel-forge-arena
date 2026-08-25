import Phaser from 'phaser';

import { cloneGrid } from '@/core/PixelGrid';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { PixelGrid } from '@/core/types';
import { FIGHTER_GRID_HEIGHT, FIGHTER_GRID_WIDTH } from '@/core/fighterTemplate';
import { ForgeFighterRig } from '@/render/forgeFighterRig';
import type { FaceCosmetics } from '@/render/faceCosmetics';

const PORTRAIT_CELL = 13;
/** Show head, torso and arms — cut below the waist. */
const WAIST_ROW = 9;

export function waistUpGrid(grid: PixelGrid): PixelGrid {
  const copy = cloneGrid(grid);
  for (let y = WAIST_ROW; y < FIGHTER_GRID_HEIGHT; y += 1) {
    for (let x = 0; x < FIGHTER_GRID_WIDTH; x += 1) {
      copy[y][x] = null;
    }
  }
  return copy;
}

export interface IntroPortraitHandle {
  wrapper: Phaser.GameObjects.Container;
  rig: ForgeFighterRig;
  destroy: () => void;
}

export function createIntroPortrait(
  scene: Phaser.Scene,
  materials: MaterialRegistry,
  grid: PixelGrid,
  cosmetics: FaceCosmetics | undefined,
  x: number,
  y: number,
  scale: number,
  flipX: boolean,
): IntroPortraitHandle {
  const wrapper = scene.add.container(Math.round(x), Math.round(y));
  const rig = new ForgeFighterRig(scene, materials, 0, 0, PORTRAIT_CELL);
  rig.rebuild(waistUpGrid(grid));
  if (cosmetics) {
    rig.refreshFace(cosmetics);
  }
  rig.container.setScale(flipX ? -scale : scale, scale);
  wrapper.add(rig.container);

  return {
    wrapper,
    rig,
    destroy: () => {
      rig.disposeTimers();
      rig.destroy();
      wrapper.destroy(true);
    },
  };
}
