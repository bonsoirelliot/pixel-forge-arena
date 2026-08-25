import { getGridHeight, getGridWidth } from '@/core/PixelGrid';
import type { PixelGrid } from '@/core/types';

export interface GridRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Merge filled cells into axis-aligned rectangles (fewer Matter.js parts). */
export function decomposeGridToRects(grid: PixelGrid): GridRect[] {
  const height = getGridHeight(grid);
  const width = getGridWidth(grid);
  const runs: GridRect[] = [];

  for (let y = 0; y < height; y += 1) {
    let x = 0;

    while (x < width) {
      while (x < width && !grid[y][x]) {
        x += 1;
      }

      if (x >= width) {
        break;
      }

      const startX = x;

      while (x < width && grid[y][x]) {
        x += 1;
      }

      runs.push({ x: startX, y, w: x - startX, h: 1 });
    }
  }

  runs.sort((a, b) => a.y - b.y || a.x - b.x);

  const merged: GridRect[] = [];

  for (const run of runs) {
    const last = merged[merged.length - 1];

    if (
      last &&
      last.x === run.x &&
      last.w === run.w &&
      last.y + last.h === run.y
    ) {
      last.h += 1;
      continue;
    }

    merged.push({ ...run });
  }

  return merged;
}
