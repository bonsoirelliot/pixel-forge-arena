import { getGridHeight, getGridWidth } from '@/core/PixelGrid';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { PixelGrid } from '@/core/types';
import { createMaterialPixel } from '@/render/materialPixel';
import { drawRoundedGridFrame } from '@/render/uiChrome';

export function rebuildPixelGridSprites(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  grid: PixelGrid,
  originX: number,
  originY: number,
  pixelSize: number,
  registry: MaterialRegistry,
): void {
  container.removeAll(true);

  const width = getGridWidth(grid);
  const height = getGridHeight(grid);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const materialId = grid[y][x];
      if (!materialId) {
        continue;
      }

      const px = originX + x * pixelSize + pixelSize / 2;
      const py = originY + y * pixelSize + pixelSize / 2;
      const sprite = createMaterialPixel(
        scene,
        registry,
        materialId,
        px,
        py,
        pixelSize,
        false,
      );
      container.add(sprite);
    }
  }
}

export function drawGridBackground(
  graphics: Phaser.GameObjects.Graphics,
  originX: number,
  originY: number,
  gridWidth: number,
  gridHeight: number,
  pixelSize: number,
): void {
  const w = gridWidth * pixelSize;
  const h = gridHeight * pixelSize;

  drawRoundedGridFrame(graphics, originX, originY, w, h, 3);
  graphics.lineStyle(1, 0x858eb9, 0.2);

  for (let x = 0; x <= gridWidth; x += 1) {
    const px = originX + x * pixelSize;
    graphics.lineBetween(px, originY, px, originY + h);
  }

  for (let y = 0; y <= gridHeight; y += 1) {
    const py = originY + y * pixelSize;
    graphics.lineBetween(originX, py, originX + w, py);
  }
}

export function drawCenterOfMassMarker(
  graphics: Phaser.GameObjects.Graphics,
  originX: number,
  originY: number,
  pixelSize: number,
  centerX: number,
  centerY: number,
): void {
  const x = originX + centerX * pixelSize;
  const y = originY + centerY * pixelSize;

  graphics.lineStyle(2, 0xf0c040, 1);
  graphics.strokeCircle(x, y, pixelSize * 0.45);
  graphics.lineBetween(x - pixelSize * 0.6, y, x + pixelSize * 0.6, y);
  graphics.lineBetween(x, y - pixelSize * 0.6, x, y + pixelSize * 0.6);
}
