import { bondEdgeKey } from '@/core/physics/pixelBonds';
import { cellKey } from '@/core/destruction/gridCoordinates';
import { createEmptyGrid, getGridHeight, getGridWidth } from '@/core/PixelGrid';
import type { MaterialCell, PixelGrid } from '@/core/types';

const CARDINAL = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

export interface GridComponent {
  grid: PixelGrid;
  /** Top-left cell in the source grid this component came from. */
  originX: number;
  originY: number;
}

export function splitGridIntoComponents(
  source: PixelGrid,
  brokenBonds: ReadonlySet<string> = new Set(),
): GridComponent[] {
  const height = getGridHeight(source);
  const width = getGridWidth(source);
  const visited = new Set<string>();
  const components: GridComponent[] = [];

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const material = source[y][x];
      const key = cellKey(x, y);

      if (!material || visited.has(key)) {
        continue;
      }

      const cells: { x: number; y: number; material: MaterialCell }[] = [];
      const queue = [{ x, y }];
      visited.add(key);

      while (queue.length > 0) {
        const current = queue.shift()!;
        const currentMaterial = source[current.y][current.x];
        if (!currentMaterial) {
          continue;
        }

        cells.push({ x: current.x, y: current.y, material: currentMaterial });

        for (const [dx, dy] of CARDINAL) {
          const nx = current.x + dx;
          const ny = current.y + dy;
          const neighborKey = cellKey(nx, ny);

          if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
            continue;
          }

          if (!source[ny][nx] || visited.has(neighborKey)) {
            continue;
          }

          if (brokenBonds.has(bondEdgeKey(current.x, current.y, nx, ny))) {
            continue;
          }

          visited.add(neighborKey);
          queue.push({ x: nx, y: ny });
        }
      }

      if (cells.length === 0) {
        continue;
      }

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;

      for (const cell of cells) {
        minX = Math.min(minX, cell.x);
        minY = Math.min(minY, cell.y);
        maxX = Math.max(maxX, cell.x);
        maxY = Math.max(maxY, cell.y);
      }

      const compWidth = maxX - minX + 1;
      const compHeight = maxY - minY + 1;
      const grid = createEmptyGrid(compWidth, compHeight);

      for (const cell of cells) {
        grid[cell.y - minY][cell.x - minX] = cell.material;
      }

      components.push({
        grid,
        originX: minX,
        originY: minY,
      });
    }
  }

  return components;
}
