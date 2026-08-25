import type { PixelGrid } from '@/core/types';

/** Corner radius as a fraction of cell size (0–0.5). */
export const PIXEL_CORNER_RADIUS = 0.34;
export const SWATCH_CORNER_RADIUS = 0.28;

export interface CornerRadii {
  tl: number;
  tr: number;
  br: number;
  bl: number;
}

function cellFilled(grid: PixelGrid, x: number, y: number): boolean {
  return Boolean(grid[y]?.[x]);
}

/** Neighbor-aware radii: outer blob corners round, internal joints stay flat. */
export function cornerRadiiForCell(
  grid: PixelGrid,
  cellX: number,
  cellY: number,
  cellSize: number,
  radiusFraction = PIXEL_CORNER_RADIUS,
): CornerRadii {
  const maxR = cellSize * radiusFraction;
  const left = cellFilled(grid, cellX - 1, cellY);
  const right = cellFilled(grid, cellX + 1, cellY);
  const up = cellFilled(grid, cellX, cellY - 1);
  const down = cellFilled(grid, cellX, cellY + 1);

  const externalCorner = (sideA: boolean, sideB: boolean): number =>
    sideA || sideB ? 0 : maxR;

  return {
    tl: externalCorner(left, up),
    tr: externalCorner(right, up),
    br: externalCorner(right, down),
    bl: externalCorner(left, down),
  };
}

export function uniformCornerRadii(cellSize: number, radiusFraction = SWATCH_CORNER_RADIUS): CornerRadii {
  const r = cellSize * radiusFraction;
  return { tl: r, tr: r, br: r, bl: r };
}

/** Canvas-style rounded rect with independent corner radii. */
export function drawVariableRoundedRect(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  radii: CornerRadii,
): void {
  const tl = Math.max(0, Math.min(radii.tl, width / 2, height / 2));
  const tr = Math.max(0, Math.min(radii.tr, width / 2, height / 2));
  const br = Math.max(0, Math.min(radii.br, width / 2, height / 2));
  const bl = Math.max(0, Math.min(radii.bl, width / 2, height / 2));

  g.beginPath();
  g.moveTo(x + tl, y);
  g.lineTo(x + width - tr, y);
  if (tr > 0) {
    g.arc(x + width - tr, y + tr, tr, -Math.PI / 2, 0);
  }
  g.lineTo(x + width, y + height - br);
  if (br > 0) {
    g.arc(x + width - br, y + height - br, br, 0, Math.PI / 2);
  }
  g.lineTo(x + bl, y + height);
  if (bl > 0) {
    g.arc(x + bl, y + height - bl, bl, Math.PI / 2, Math.PI);
  }
  g.lineTo(x, y + tl);
  if (tl > 0) {
    g.arc(x + tl, y + tl, tl, Math.PI, Math.PI * 1.5);
  }
  g.closePath();
}

export function fillVariableRoundedRect(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  radii: CornerRadii,
  color: number,
  alpha = 1,
): void {
  drawVariableRoundedRect(g, x, y, width, height, radii);
  g.fillStyle(color, alpha);
  g.fillPath();
}

export function strokeVariableRoundedRect(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  radii: CornerRadii,
  lineWidth: number,
  color: number,
  alpha = 1,
): void {
  drawVariableRoundedRect(g, x, y, width, height, radii);
  g.lineStyle(lineWidth, color, alpha);
  g.strokePath();
}
