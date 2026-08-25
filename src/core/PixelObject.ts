import { cloneGrid, createEmptyGrid, cropGridToContent, getGridHeight, getGridWidth } from '@/core/PixelGrid';
import { aggregateGridStats } from '@/core/physics/aggregateGrid';
import { computeCenterOfMass } from '@/core/physics/centerOfMass';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { MaterialCell, PixelGrid, PixelObjectSnapshot } from '@/core/types';

export class PixelObject {
  readonly grid: PixelGrid;

  constructor(
    grid: PixelGrid,
    readonly pixelSize: number,
  ) {
    this.grid = cloneGrid(grid);
  }

  static create(width: number, height: number, pixelSize: number): PixelObject {
    return new PixelObject(createEmptyGrid(width, height), pixelSize);
  }

  /** Copy only filled pixels (tight bounding box). */
  static fromContent(grid: PixelGrid, pixelSize: number): PixelObject | null {
    const cropped = cropGridToContent(grid);
    if (!cropped) {
      return null;
    }

    return new PixelObject(cropped, pixelSize);
  }

  get width(): number {
    return getGridWidth(this.grid);
  }

  get height(): number {
    return getGridHeight(this.grid);
  }

  get pixelWidth(): number {
    return this.width * this.pixelSize;
  }

  get pixelHeight(): number {
    return this.height * this.pixelSize;
  }

  setCell(x: number, y: number, materialId: MaterialCell): void {
    if (y < 0 || y >= this.height || x < 0 || x >= this.width) {
      return;
    }

    this.grid[y][x] = materialId;
  }

  getCell(x: number, y: number): MaterialCell {
    return this.grid[y]?.[x] ?? null;
  }

  snapshot(registry: MaterialRegistry): PixelObjectSnapshot {
    return {
      grid: cloneGrid(this.grid),
      pixelSize: this.pixelSize,
      stats: aggregateGridStats(this.grid, registry),
      centerOfMass: computeCenterOfMass(this.grid, registry),
    };
  }
}
