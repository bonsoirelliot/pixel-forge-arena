import { cellKey } from '@/core/destruction/gridCoordinates';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { MaterialId } from '@/core/types';
import type {
  InteractionGridEntry,
  MaterialInteractionAction,
} from '@/systems/MaterialInteractionSystem';

export const CARDINAL = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

export function forEachCell(
  entry: InteractionGridEntry,
  fn: (x: number, y: number, materialId: MaterialId) => void,
): void {
  for (let y = 0; y < entry.object.height; y += 1) {
    for (let x = 0; x < entry.object.width; x += 1) {
      const materialId = entry.object.getCell(x, y);
      if (materialId) {
        fn(x, y, materialId);
      }
    }
  }
}

export function scheduleTransform(
  scheduled: Set<string>,
  actions: MaterialInteractionAction[],
  x: number,
  y: number,
  materialId: MaterialId,
): void {
  const key = cellKey(x, y);
  if (scheduled.has(key)) {
    return;
  }

  scheduled.add(key);
  actions.push({ kind: 'transform', x, y, materialId });
}

export function touchesNeighborMatching(
  entry: InteractionGridEntry,
  x: number,
  y: number,
  test: (materialId: MaterialId) => boolean,
): boolean {
  return CARDINAL.some(([dx, dy]) => {
    const neighbor = entry.object.getCell(x + dx, y + dy);
    return neighbor !== null && test(neighbor);
  });
}

export function touchesLiquidNeighbor(
  entry: InteractionGridEntry,
  registry: MaterialRegistry,
  x: number,
  y: number,
  predicate: (registry: MaterialRegistry, materialId: MaterialId) => boolean,
): boolean {
  return touchesNeighborMatching(entry, x, y, (materialId) => predicate(registry, materialId));
}

export function touchesExtinguishingLiquid(
  entry: InteractionGridEntry,
  registry: MaterialRegistry,
  x: number,
  y: number,
): boolean {
  return touchesLiquidNeighbor(entry, registry, x, y, (matRegistry, materialId) =>
    matRegistry.isExtinguishingLiquid(materialId),
  );
}
