import { BODY_PARTS, type BodyPartId } from '@/core/fighterTemplate';
import { cellKey } from '@/core/destruction/gridCoordinates';

const PAINTABLE = new Set<string>();
const CELL_TO_PART = new Map<string, BodyPartId>();

for (const part of BODY_PARTS) {
  for (const [x, y] of part.cells) {
    const key = cellKey(x, y);
    PAINTABLE.add(key);
    CELL_TO_PART.set(key, part.id);
  }
}

export function isPaintableCell(x: number, y: number): boolean {
  return PAINTABLE.has(cellKey(x, y));
}

export function bodyPartAt(x: number, y: number): BodyPartId | null {
  return CELL_TO_PART.get(cellKey(x, y)) ?? null;
}

export function stripGridToSilhouette<T>(grid: (T | null)[][]): (T | null)[][] {
  return grid.map((row, y) =>
    row.map((cell, x) => (isPaintableCell(x, y) ? cell : null)),
  );
}
