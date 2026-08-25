import type { MaterialCell, PixelGrid } from '@/core/types';

export function createEmptyGrid(width: number, height = width): PixelGrid {
  return Array.from({ length: height }, () =>
    Array.from({ length: width }, (): MaterialCell => null),
  );
}

export function getGridWidth(grid: PixelGrid): number {
  return grid[0]?.length ?? 0;
}

export function getGridHeight(grid: PixelGrid): number {
  return grid.length;
}

export function cloneGrid(grid: PixelGrid): PixelGrid {
  return grid.map((row) => [...row]);
}

export function countPixels(grid: PixelGrid): number {
  let count = 0;

  for (const row of grid) {
    for (const cell of row) {
      if (cell) {
        count += 1;
      }
    }
  }

  return count;
}

export function setCell(
  grid: PixelGrid,
  x: number,
  y: number,
  value: MaterialCell,
): void {
  if (y < 0 || y >= grid.length || x < 0 || x >= getGridWidth(grid)) {
    return;
  }

  grid[y][x] = value;
}

export function getCell(grid: PixelGrid, x: number, y: number): MaterialCell {
  if (y < 0 || y >= grid.length || x < 0 || x >= getGridWidth(grid)) {
    return null;
  }

  return grid[y][x];
}

export interface GridContentBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function getGridContentBounds(grid: PixelGrid): GridContentBounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -1;
  let maxY = -1;
  const width = getGridWidth(grid);
  const height = getGridHeight(grid);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!grid[y][x]) {
        continue;
      }

      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }

  if (!Number.isFinite(minX)) {
    return null;
  }

  return { minX, minY, maxX, maxY };
}

/** Keep only the bounding box of filled cells. */
export function cropGridToContent(grid: PixelGrid): PixelGrid | null {
  const bounds = getGridContentBounds(grid);
  if (!bounds) {
    return null;
  }

  const cropped: PixelGrid = [];

  for (let y = bounds.minY; y <= bounds.maxY; y += 1) {
    cropped.push(grid[y].slice(bounds.minX, bounds.maxX + 1));
  }

  return cropped;
}
