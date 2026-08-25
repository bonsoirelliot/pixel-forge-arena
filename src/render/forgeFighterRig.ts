import Phaser from 'phaser';

import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { PixelGrid } from '@/core/types';
import { createMaterialPixel } from '@/render/materialPixel';
import {
  drawFace,
  drawWearables,
  headFaceBoxLocal,
  type FaceCosmetics,
} from '@/render/faceCosmetics';

const BORED_CYCLE_MS = 3800;
const RESUME_AFTER_IDLE_MS = 30_000;

type RigSegment =
  | 'head'
  | 'torso'
  | 'leftUpperArm'
  | 'leftLowerArm'
  | 'rightUpperArm'
  | 'rightLowerArm'
  | 'leftUpperLeg'
  | 'leftLowerLeg'
  | 'rightUpperLeg'
  | 'rightLowerLeg';

function segmentAt(x: number, y: number): RigSegment | null {
  if (y <= 2 && x >= 4 && x <= 7) {
    return 'head';
  }
  if (y === 3 && x >= 5 && x <= 6) {
    return 'head';
  }
  if (y >= 4 && y <= 8 && x >= 4 && x <= 7) {
    return 'torso';
  }
  if (x >= 2 && x <= 3 && y >= 4 && y <= 5) {
    return 'leftUpperArm';
  }
  if (x >= 2 && x <= 3 && y >= 6 && y <= 8) {
    return 'leftLowerArm';
  }
  if (x >= 8 && x <= 9 && y >= 4 && y <= 5) {
    return 'rightUpperArm';
  }
  if (x >= 8 && x <= 9 && y >= 6 && y <= 8) {
    return 'rightLowerArm';
  }
  if (x >= 4 && x <= 5 && y >= 9 && y <= 11) {
    return 'leftUpperLeg';
  }
  if (x >= 4 && x <= 5 && y >= 12 && y <= 13) {
    return 'leftLowerLeg';
  }
  if (x >= 6 && x <= 7 && y >= 9 && y <= 11) {
    return 'rightUpperLeg';
  }
  if (x >= 6 && x <= 7 && y >= 12 && y <= 13) {
    return 'rightLowerLeg';
  }
  return null;
}

interface Pivot {
  x: number;
  y: number;
}

const PIVOTS = {
  leftShoulder: { x: 3, y: 4.5 },
  rightShoulder: { x: 8, y: 4.5 },
  leftElbow: { x: 2.5, y: 6.5 },
  rightElbow: { x: 8.5, y: 6.5 },
  neck: { x: 5.5, y: 4 },
  torso: { x: 5.5, y: 8.5 },
  leftHip: { x: 4.5, y: 9 },
  rightHip: { x: 6.5, y: 9 },
  leftKnee: { x: 4.5, y: 11.5 },
  rightKnee: { x: 6.5, y: 11.5 },
} satisfies Record<string, Pivot>;

function pivotPx(pivot: Pivot, cellSize: number): { x: number; y: number } {
  return { x: pivot.x * cellSize, y: pivot.y * cellSize };
}

function spriteLocal(x: number, y: number, pivot: Pivot, cellSize: number): { x: number; y: number } {
  return {
    x: (x + 0.5 - pivot.x) * cellSize,
    y: (y + 0.5 - pivot.y) * cellSize,
  };
}

export class ForgeFighterRig {
  readonly container: Phaser.GameObjects.Container;

  private readonly scene: Phaser.Scene;
  private readonly materials: MaterialRegistry;
  private readonly cellSize: number;
  private readonly bob: Phaser.GameObjects.Container;
  private readonly torso: Phaser.GameObjects.Container;
  private readonly head: Phaser.GameObjects.Container;
  private readonly leftUpperArm: Phaser.GameObjects.Container;
  private readonly leftLowerArm: Phaser.GameObjects.Container;
  private readonly rightUpperArm: Phaser.GameObjects.Container;
  private readonly rightLowerArm: Phaser.GameObjects.Container;
  private readonly leftUpperLeg: Phaser.GameObjects.Container;
  private readonly leftLowerLeg: Phaser.GameObjects.Container;
  private readonly rightUpperLeg: Phaser.GameObjects.Container;
  private readonly rightLowerLeg: Phaser.GameObjects.Container;
  private readonly segmentRoots: Record<RigSegment, Phaser.GameObjects.Container>;
  private readonly faceGraphics: Phaser.GameObjects.Graphics;
  private readonly wearablesGraphics: Phaser.GameObjects.Graphics;

  private idleTween?: Phaser.Tweens.Tween;
  private resumeTimer?: Phaser.Time.TimerEvent;
  private animating = false;

  constructor(
    scene: Phaser.Scene,
    materials: MaterialRegistry,
    originX: number,
    originY: number,
    cellSize: number,
  ) {
    this.scene = scene;
    this.materials = materials;
    this.cellSize = cellSize;

    this.container = scene.add.container(originX, originY).setDepth(3);
    this.bob = scene.add.container(0, 0);
    this.torso = scene.add.container(pivotPx(PIVOTS.torso, cellSize).x, pivotPx(PIVOTS.torso, cellSize).y);
    this.head = scene.add.container(pivotPx(PIVOTS.neck, cellSize).x, pivotPx(PIVOTS.neck, cellSize).y);
    this.leftUpperArm = scene.add.container(
      pivotPx(PIVOTS.leftShoulder, cellSize).x,
      pivotPx(PIVOTS.leftShoulder, cellSize).y,
    );
    this.leftLowerArm = scene.add.container(
      (PIVOTS.leftElbow.x - PIVOTS.leftShoulder.x) * cellSize,
      (PIVOTS.leftElbow.y - PIVOTS.leftShoulder.y) * cellSize,
    );
    this.rightUpperArm = scene.add.container(
      pivotPx(PIVOTS.rightShoulder, cellSize).x,
      pivotPx(PIVOTS.rightShoulder, cellSize).y,
    );
    this.rightLowerArm = scene.add.container(
      (PIVOTS.rightElbow.x - PIVOTS.rightShoulder.x) * cellSize,
      (PIVOTS.rightElbow.y - PIVOTS.rightShoulder.y) * cellSize,
    );
    this.leftUpperLeg = scene.add.container(
      pivotPx(PIVOTS.leftHip, cellSize).x,
      pivotPx(PIVOTS.leftHip, cellSize).y,
    );
    this.leftLowerLeg = scene.add.container(
      0,
      (PIVOTS.leftKnee.y - PIVOTS.leftHip.y) * cellSize,
    );
    this.rightUpperLeg = scene.add.container(
      pivotPx(PIVOTS.rightHip, cellSize).x,
      pivotPx(PIVOTS.rightHip, cellSize).y,
    );
    this.rightLowerLeg = scene.add.container(
      0,
      (PIVOTS.rightKnee.y - PIVOTS.rightHip.y) * cellSize,
    );

    this.leftUpperArm.add(this.leftLowerArm);
    this.rightUpperArm.add(this.rightLowerArm);
    this.leftUpperLeg.add(this.leftLowerLeg);
    this.rightUpperLeg.add(this.rightLowerLeg);

    this.faceGraphics = scene.add.graphics();
    this.faceGraphics.setDepth(1);
    this.head.add(this.faceGraphics);
    this.wearablesGraphics = scene.add.graphics().setDepth(0.8);

    this.bob.add([
      this.torso,
      this.head,
      this.leftUpperArm,
      this.rightUpperArm,
      this.leftUpperLeg,
      this.rightUpperLeg,
      this.wearablesGraphics,
    ]);
    this.container.add(this.bob);

    this.segmentRoots = {
      head: this.head,
      torso: this.torso,
      leftUpperArm: this.leftUpperArm,
      leftLowerArm: this.leftLowerArm,
      rightUpperArm: this.rightUpperArm,
      rightLowerArm: this.rightLowerArm,
      leftUpperLeg: this.leftUpperLeg,
      leftLowerLeg: this.leftLowerLeg,
      rightUpperLeg: this.rightUpperLeg,
      rightLowerLeg: this.rightLowerLeg,
    };
  }

  private clearSegmentSprites(root: Phaser.GameObjects.Container, keep: Phaser.GameObjects.GameObject[]): void {
    const keepSet = new Set(keep);
    for (const child of [...root.list]) {
      if (!keepSet.has(child)) {
        child.destroy();
      }
    }
  }

  rebuild(grid: PixelGrid): void {
    this.clearSegmentSprites(this.torso, []);
    this.clearSegmentSprites(this.head, [this.faceGraphics]);
    this.clearSegmentSprites(this.leftUpperArm, [this.leftLowerArm]);
    this.clearSegmentSprites(this.leftLowerArm, []);
    this.clearSegmentSprites(this.rightUpperArm, [this.rightLowerArm]);
    this.clearSegmentSprites(this.rightLowerArm, []);
    this.clearSegmentSprites(this.leftUpperLeg, [this.leftLowerLeg]);
    this.clearSegmentSprites(this.leftLowerLeg, []);
    this.clearSegmentSprites(this.rightUpperLeg, [this.rightLowerLeg]);
    this.clearSegmentSprites(this.rightLowerLeg, []);

    const segmentPivot: Record<RigSegment, Pivot> = {
      head: PIVOTS.neck,
      torso: PIVOTS.torso,
      leftUpperArm: PIVOTS.leftShoulder,
      leftLowerArm: PIVOTS.leftElbow,
      rightUpperArm: PIVOTS.rightShoulder,
      rightLowerArm: PIVOTS.rightElbow,
      leftUpperLeg: PIVOTS.leftHip,
      leftLowerLeg: PIVOTS.leftKnee,
      rightUpperLeg: PIVOTS.rightHip,
      rightLowerLeg: PIVOTS.rightKnee,
    };

    for (let y = 0; y < grid.length; y += 1) {
      for (let x = 0; x < grid[y].length; x += 1) {
        const id = grid[y][x];
        if (!id) {
          continue;
        }
        const segment = segmentAt(x, y);
        if (!segment) {
          continue;
        }
        const root = this.segmentRoots[segment];
        const pivot = segmentPivot[segment];
        const local = spriteLocal(x, y, pivot, this.cellSize);
        const sprite = createMaterialPixel(this.scene, this.materials, id, local.x, local.y, this.cellSize, false);
        root.add(sprite);
      }
    }
    this.head.bringToTop(this.faceGraphics);
  }

  refreshFace(cosmetics: FaceCosmetics): void {
    drawFace(this.faceGraphics, this.headFaceBox(), cosmetics);
    drawWearables(this.wearablesGraphics, 0, 0, this.cellSize, cosmetics);
    this.head.bringToTop(this.faceGraphics);
    this.bob.bringToTop(this.wearablesGraphics);
  }

  private headFaceBox(): { x: number; y: number; w: number; h: number } {
    return headFaceBoxLocal(this.cellSize);
  }

  pauseForDrawing(): void {
    this.stopAnimation();
    this.scheduleResumeAfterIdle();
  }

  /** Reset the 30s idle timer while the player is still drawing. */
  notifyDrawing(): void {
    if (this.animating) {
      return;
    }
    this.scheduleResumeAfterIdle();
  }

  private scheduleResumeAfterIdle(): void {
    if (this.resumeTimer) {
      this.resumeTimer.remove(false);
      this.resumeTimer = undefined;
    }
    this.resumeTimer = this.scene.time.delayedCall(RESUME_AFTER_IDLE_MS, () => {
      this.resumeTimer = undefined;
      this.startIdleAnimation();
    });
  }

  startIdleAnimation(): void {
    if (this.animating) {
      return;
    }
    this.animating = true;
    this.resetPose();

    const state = { phase: 0 };
    this.idleTween = this.scene.tweens.add({
      targets: state,
      phase: 1,
      duration: BORED_CYCLE_MS,
      repeat: -1,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        this.applyBoredPose(state.phase);
      },
    });
  }

  stopAnimation(): void {
    this.animating = false;
    this.idleTween?.stop();
    this.idleTween?.destroy();
    this.idleTween = undefined;
    if (!this.bob.active) {
      return;
    }
    this.scene.tweens.killTweensOf(this.bob);
    this.resetPose();
  }

  /** Stop tweens/timers without touching visuals (safe after scene shutdown). */
  disposeTimers(): void {
    if (this.resumeTimer) {
      this.resumeTimer.remove(false);
      this.resumeTimer = undefined;
    }
    this.animating = false;
    this.idleTween?.stop();
    this.idleTween?.destroy();
    this.idleTween = undefined;
  }

  destroy(): void {
    this.disposeTimers();
    const container = this.container;
    if (!container?.scene) {
      return;
    }
    try {
      if (container.active) {
        this.scene.tweens.killTweensOf(this.bob);
        container.destroy(true);
      }
    } catch {
      // Scene may already be tearing down game objects.
    }
  }

  private resetPose(): void {
    this.bob.setPosition(0, 0);
    this.torso.setRotation(0);
    this.head.setRotation(0);
    this.leftUpperArm.setRotation(0);
    this.leftLowerArm.setRotation(0);
    this.rightUpperArm.setRotation(0);
    this.rightLowerArm.setRotation(0);
    this.leftUpperLeg.setRotation(0);
    this.leftLowerLeg.setRotation(0);
    this.rightUpperLeg.setRotation(0);
    this.rightLowerLeg.setRotation(0);
  }

  /**
   * Slow bored idle. Keep the assembled parts on their canonical grid positions:
   * rotating each segment independently makes square cells overlap at the joints
   * and leaves the static wearable layer behind.
   */
  private applyBoredPose(phase: number): void {
    const t = phase * Math.PI * 2;
    const sway = Math.sin(t);
    const breathe = Math.sin(t * 0.65 + 0.4);

    this.bob.setPosition(sway * 1.2, breathe * 0.8);
  }
}
