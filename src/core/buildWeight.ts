import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { PixelGrid } from '@/core/types';

/** Sum of pixel masses for a forge grid. */
export function computeGridWeight(grid: PixelGrid, materials: MaterialRegistry): number {
  let total = 0;
  for (const row of grid) {
    for (const cell of row) {
      if (cell) {
        total += materials.getPixelMass(cell);
      }
    }
  }
  return total;
}

/** Display weight with one decimal (e.g. 0.8). */
export function formatWeight(value: number): string {
  return value.toFixed(1);
}
