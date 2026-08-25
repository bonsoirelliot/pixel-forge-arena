import { getGridHeight, getGridWidth } from '@/core/PixelGrid';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { PixelGrid, Vector2 } from '@/core/types';

const EMPTY: Vector2 = { x: 0, y: 0 };

export function computeCenterOfMass(
  grid: PixelGrid,
  registry: MaterialRegistry,
): Vector2 {
  let totalMass = 0;
  let sumX = 0;
  let sumY = 0;
  const height = getGridHeight(grid);
  const width = getGridWidth(grid);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const materialId = grid[y][x];
      if (!materialId) {
        continue;
      }

      const mass = registry.getPixelMass(materialId);
      totalMass += mass;
      sumX += (x + 0.5) * mass;
      sumY += (y + 0.5) * mass;
    }
  }

  if (totalMass <= 0) {
    return { ...EMPTY };
  }

  return {
    x: sumX / totalMass,
    y: sumY / totalMass,
  };
}
