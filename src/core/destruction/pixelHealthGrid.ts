import { getGridHeight, getGridWidth } from '@/core/PixelGrid';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { PixelGrid } from '@/core/types';

export type HpGrid = number[][];

export function createHpGrid(grid: PixelGrid, registry: MaterialRegistry): HpGrid {
  const height = getGridHeight(grid);
  const width = getGridWidth(grid);
  const hpGrid: HpGrid = [];

  for (let y = 0; y < height; y += 1) {
    const row: number[] = [];

    for (let x = 0; x < width; x += 1) {
      const materialId = grid[y][x];
      row.push(materialId ? registry.getPixelHp(materialId) : 0);
    }

    hpGrid.push(row);
  }

  return hpGrid;
}

export function createHpGridFromComponent(
  componentGrid: PixelGrid,
  parentHp: HpGrid,
  originX: number,
  originY: number,
  registry: MaterialRegistry,
): HpGrid {
  const height = getGridHeight(componentGrid);
  const width = getGridWidth(componentGrid);
  const hpGrid: HpGrid = [];

  for (let y = 0; y < height; y += 1) {
    const row: number[] = [];

    for (let x = 0; x < width; x += 1) {
      const materialId = componentGrid[y][x];
      if (!materialId) {
        row.push(0);
        continue;
      }

      const inherited = parentHp[originY + y]?.[originX + x];
      row.push(inherited && inherited > 0 ? inherited : registry.getPixelHp(materialId));
    }

    hpGrid.push(row);
  }

  return hpGrid;
}

export function getMaxHp(
  grid: PixelGrid,
  x: number,
  y: number,
  registry: MaterialRegistry,
): number {
  const materialId = grid[y]?.[x];
  if (!materialId) {
    return 0;
  }

  return registry.getPixelHp(materialId);
}

export function isCracked(hp: number, maxHp: number, crackFraction: number): boolean {
  if (maxHp <= 0) {
    return false;
  }

  return hp / maxHp <= crackFraction;
}

export function isBroken(hp: number): boolean {
  return hp <= 0;
}
