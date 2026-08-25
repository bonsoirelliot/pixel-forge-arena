import type { PixelGrid, Vector2 } from '@/core/types';

export function worldToGridCell(
  body: MatterJS.BodyType,
  centerOfMass: Vector2,
  pixelSize: number,
  worldX: number,
  worldY: number,
  gridWidth: number,
  gridHeight: number,
): { x: number; y: number } | null {
  const dx = worldX - body.position.x;
  const dy = worldY - body.position.y;
  const cos = Math.cos(-body.angle);
  const sin = Math.sin(-body.angle);
  const localX = dx * cos - dy * sin;
  const localY = dx * sin + dy * cos;
  const gridLocalX = localX + centerOfMass.x * pixelSize;
  const gridLocalY = localY + centerOfMass.y * pixelSize;
  const cellX = Math.floor(gridLocalX / pixelSize);
  const cellY = Math.floor(gridLocalY / pixelSize);

  if (cellX < 0 || cellY < 0 || cellX >= gridWidth || cellY >= gridHeight) {
    return null;
  }

  return { x: cellX, y: cellY };
}

export function gridCellToWorld(
  body: MatterJS.BodyType,
  centerOfMass: Vector2,
  pixelSize: number,
  cellX: number,
  cellY: number,
): { x: number; y: number } {
  const lx = (cellX + 0.5) * pixelSize - centerOfMass.x * pixelSize;
  const ly = (cellY + 0.5) * pixelSize - centerOfMass.y * pixelSize;
  const cos = Math.cos(body.angle);
  const sin = Math.sin(body.angle);

  return {
    x: body.position.x + cos * lx - sin * ly,
    y: body.position.y + sin * lx + cos * ly,
  };
}

/** World-space center of the grid bounding box (not center of mass). */
export function computeGridBBoxCenterWorld(
  body: MatterJS.BodyType,
  centerOfMass: Vector2,
  grid: PixelGrid,
  pixelSize: number,
): { x: number; y: number } | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const half = pixelSize / 2;

  for (let y = 0; y < grid.length; y += 1) {
    for (let x = 0; x < (grid[y]?.length ?? 0); x += 1) {
      if (!grid[y][x]) {
        continue;
      }

      const center = gridCellToWorld(body, centerOfMass, pixelSize, x, y);
      minX = Math.min(minX, center.x - half);
      minY = Math.min(minY, center.y - half);
      maxX = Math.max(maxX, center.x + half);
      maxY = Math.max(maxY, center.y + half);
    }
  }

  if (!Number.isFinite(minX)) {
    return null;
  }

  return {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
  };
}

export function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

/** Deterministic crack pattern seed from grid coordinates. */
export function crackHashSeed(cellX: number, cellY: number): number {
  return cellX * 13 + cellY * 7;
}

/** Static floor stand-in for damage queries that need a collider at floorTopY. */
export function createFakeFloorBody(floorTopY: number): MatterJS.BodyType {
  return { id: -1, position: { x: 0, y: floorTopY }, isStatic: true } as MatterJS.BodyType;
}
