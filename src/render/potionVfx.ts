import Phaser from 'phaser';

import { UI_FONT } from '@/render/uiText';
import { BODY_PARTS, type BodyPartId } from '@/core/fighterTemplate';
import { gridCellToWorld } from '@/core/destruction/gridCoordinates';
import type { PixelGrid, Vector2 } from '@/core/types';
import { squashStretchContainer } from '@/render/battleJuice';

export const POTION_USE_COOLDOWN_MS = 12_000;

export interface PotionFighterTarget {
  body: MatterJS.BodyType;
  container: Phaser.GameObjects.Container;
  centerOfMass: Vector2;
  grid: PixelGrid;
}

function partCellBoundsWorld(
  partId: BodyPartId,
  target: PotionFighterTarget,
  pixelSize: number,
): Phaser.Geom.Rectangle | null {
  const cells = BODY_PARTS.find((p) => p.id === partId)?.cells ?? [];
  const half = pixelSize / 2;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let found = false;

  for (const [cx, cy] of cells) {
    if (!target.grid[cy]?.[cx]) {
      continue;
    }
    const w = gridCellToWorld(target.body, target.centerOfMass, pixelSize, cx, cy);
    minX = Math.min(minX, w.x - half);
    minY = Math.min(minY, w.y - half);
    maxX = Math.max(maxX, w.x + half);
    maxY = Math.max(maxY, w.y + half);
    found = true;
  }

  if (!found) {
    return null;
  }

  return new Phaser.Geom.Rectangle(minX, minY, maxX - minX, maxY - minY);
}

function partCellCentroids(
  partId: BodyPartId,
  target: PotionFighterTarget,
  pixelSize: number,
): { x: number; y: number }[] {
  const cells = BODY_PARTS.find((p) => p.id === partId)?.cells ?? [];
  const points: { x: number; y: number }[] = [];
  for (const [cx, cy] of cells) {
    if (!target.grid[cy]?.[cx]) {
      continue;
    }
    points.push(gridCellToWorld(target.body, target.centerOfMass, pixelSize, cx, cy));
  }
  return points;
}

function burstParticles(
  scene: Phaser.Scene,
  x: number,
  y: number,
  tint: number,
  count: number,
  spread = 40,
): void {
  for (let i = 0; i < count; i += 1) {
    const angle = Phaser.Math.FloatBetween(-Math.PI, Math.PI);
    const dist = Phaser.Math.FloatBetween(12, spread);
    const size = Phaser.Math.FloatBetween(3, 7);
    const dot = scene.add.circle(x, y, size, tint, 0.92).setDepth(26);
    scene.tweens.add({
      targets: dot,
      x: x + Math.cos(angle) * dist,
      y: y + Math.sin(angle) * dist - Phaser.Math.Between(10, 28),
      alpha: 0,
      scale: 0.2,
      duration: Phaser.Math.Between(380, 620),
      ease: 'Cubic.easeOut',
      onComplete: () => dot.destroy(),
    });
  }
}

/** Instant heal: green burst + «подрос» + label. */
export function playHealPotionVfx(
  scene: Phaser.Scene,
  target: PotionFighterTarget,
  pixelSize: number,
  cellsHealed: number,
): void {
  const torso = partCellBoundsWorld('torso', target, pixelSize);
  const cx = torso?.centerX ?? target.body.position.x;
  const cy = torso?.centerY ?? target.body.position.y;

  burstParticles(scene, cx, cy, 0x5fff8a, 14 + Math.min(10, cellsHealed), 52);
  burstParticles(scene, cx, cy, 0xc8ffe0, 8, 36);

  const ring = scene.add.circle(cx, cy, 18, 0x5fff8a, 0.35).setDepth(25);
  scene.tweens.add({
    targets: ring,
    scale: 2.8,
    alpha: 0,
    duration: 520,
    ease: 'Cubic.easeOut',
    onComplete: () => ring.destroy(),
  });

  const label = scene.add
    .text(cx, cy - 28, '+25%', {
      fontFamily: UI_FONT,
      fontSize: '26px',
      fontStyle: 'bold',
      color: '#5fff8a',
      stroke: '#ffffff',
      strokeThickness: 5,
    })
    .setOrigin(0.5)
    .setDepth(30)
    .setScale(0.4);

  scene.tweens.add({
    targets: label,
    scale: 1.2,
    y: cy - 62,
    alpha: 0,
    duration: 780,
    ease: 'Back.easeOut',
    onComplete: () => label.destroy(),
  });

  scene.tweens.add({
    targets: target.container,
    scaleX: 1.06,
    scaleY: 1.1,
    duration: 160,
    yoyo: true,
    ease: 'Quad.easeOut',
    onComplete: () => target.container.setScale(1),
  });
}

export interface PotionBuffVfxHandle {
  update(target: PotionFighterTarget): void;
  destroy(): void;
}

/** Burning fists while rage is active. */
export function startRageBuffVfx(scene: Phaser.Scene, pixelSize: number): PotionBuffVfxHandle {
  const embers: Phaser.GameObjects.Arc[] = [];
  let spawnAcc = 0;

  const spawnEmber = (x: number, y: number): void => {
    const dot = scene.add
      .circle(x, y, Phaser.Math.FloatBetween(2.5, 5), Phaser.Math.RND.pick([0xff6622, 0xffaa33, 0xff4400]), 0.9)
      .setDepth(26);
    embers.push(dot);
    scene.tweens.add({
      targets: dot,
      y: y - Phaser.Math.Between(18, 42),
      x: x + Phaser.Math.Between(-12, 12),
      alpha: 0,
      scale: 0.15,
      duration: Phaser.Math.Between(280, 480),
      ease: 'Cubic.easeOut',
      onComplete: () => {
        dot.destroy();
        const idx = embers.indexOf(dot);
        if (idx >= 0) {
          embers.splice(idx, 1);
        }
      },
    });
  };

  const glow = scene.add.graphics().setDepth(24);

  return {
    update(target: PotionFighterTarget): void {
      const arms = partCellCentroids('arms', target, pixelSize);
      glow.clear();
      for (const p of arms) {
        glow.fillStyle(0xff6622, 0.22);
        glow.fillCircle(p.x, p.y, pixelSize * 0.85);
        glow.lineStyle(2, 0xffaa44, 0.55);
        glow.strokeCircle(p.x, p.y, pixelSize * 0.55);
      }

      spawnAcc += 1;
      if (spawnAcc % 3 === 0) {
        for (const p of arms) {
          if (Math.random() < 0.55) {
            spawnEmber(p.x + Phaser.Math.Between(-6, 6), p.y + Phaser.Math.Between(-4, 4));
          }
        }
      }
    },
    destroy(): void {
      glow.destroy();
      for (const e of [...embers]) {
        e.destroy();
      }
      embers.length = 0;
    },
  };
}

/** Stone overlay on torso while armor buff is active. */
export function startStoneSkinBuffVfx(scene: Phaser.Scene, pixelSize: number): PotionBuffVfxHandle {
  const gfx = scene.add.graphics().setDepth(23);
  const cells = BODY_PARTS.find((p) => p.id === 'torso')?.cells ?? [];
  const half = pixelSize / 2;

  return {
    update(target: PotionFighterTarget): void {
      gfx.clear();
      for (const [cx, cy] of cells) {
        if (!target.grid[cy]?.[cx]) {
          continue;
        }
        const w = gridCellToWorld(target.body, target.centerOfMass, pixelSize, cx, cy);
        gfx.fillStyle(0x88aacc, 0.38);
        gfx.fillRect(w.x - half, w.y - half, pixelSize, pixelSize);
        gfx.lineStyle(1.5, 0xd0e8ff, 0.65);
        gfx.strokeRect(w.x - half + 0.5, w.y - half + 0.5, pixelSize - 1, pixelSize - 1);
      }
    },
    destroy(): void {
      gfx.destroy();
    },
  };
}

/** Short pop when any potion is used. */
export function playPotionUsePop(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
): void {
  squashStretchContainer(scene, container, 'hop');
}
