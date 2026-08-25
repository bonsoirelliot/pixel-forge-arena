import { cellKey } from '@/core/destruction/gridCoordinates';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { MaterialId } from '@/core/types';
import type { MaterialInteractionAction } from '@/systems/MaterialInteractionSystem';

export interface ReactionSink {
  scheduled: Set<string>;
  actions: MaterialInteractionAction[];
}

function scheduleTransform(
  sink: ReactionSink,
  x: number,
  y: number,
  materialId: MaterialId,
): void {
  const key = cellKey(x, y);
  if (sink.scheduled.has(key)) {
    return;
  }

  sink.scheduled.add(key);
  sink.actions.push({ kind: 'transform', x, y, materialId });
}

function scheduleClear(sink: ReactionSink, x: number, y: number): void {
  const key = cellKey(x, y);
  if (sink.scheduled.has(key)) {
    return;
  }

  sink.scheduled.add(key);
  sink.actions.push({ kind: 'clear', x, y });
}

function applyHotLiquidContact(
  registry: MaterialRegistry,
  targetId: MaterialId,
  pos: { x: number; y: number },
  sink: ReactionSink,
): void {
  if (registry.isDissolvable(targetId)) {
    scheduleClear(sink, pos.x, pos.y);
    return;
  }

  const burnProduct = registry.getBurnProduct(targetId);
  if (burnProduct) {
    scheduleTransform(sink, pos.x, pos.y, burnProduct);
    return;
  }

  if (registry.isVaporizable(targetId)) {
    scheduleClear(sink, pos.x, pos.y);
  }
}

/**
 * Property-based pairwise reactions between adjacent cells.
 * Products come from material behavior (`burnsTo`, `hardensTo`, `quenchesTo`, `meltsTo`).
 */
export function reactPair(
  registry: MaterialRegistry,
  matA: MaterialId,
  posA: { x: number; y: number },
  sinkA: ReactionSink,
  matB: MaterialId,
  posB: { x: number; y: number },
  sinkB: ReactionSink,
): void {
  const hotA = registry.isHotLiquid(matA);
  const hotB = registry.isHotLiquid(matB);
  const coolA = registry.isExtinguishingLiquid(matA);
  const coolB = registry.isExtinguishingLiquid(matB);

  if (coolA && hotB) {
    scheduleClear(sinkA, posA.x, posA.y);
    const quench = registry.getQuenchProduct(matB);
    if (quench) {
      scheduleTransform(sinkB, posB.x, posB.y, quench);
    }
    return;
  }

  if (hotA && coolB) {
    scheduleClear(sinkB, posB.x, posB.y);
    const quench = registry.getQuenchProduct(matA);
    if (quench) {
      scheduleTransform(sinkA, posA.x, posA.y, quench);
    }
    return;
  }

  if (hotB) {
    applyHotLiquidContact(registry, matA, posA, sinkA);
  }

  if (hotA) {
    applyHotLiquidContact(registry, matB, posB, sinkB);
  }

  const hardenA = registry.getHardenProduct(matA);
  if (hardenA && hotB) {
    scheduleTransform(sinkA, posA.x, posA.y, hardenA);
    return;
  }

  const hardenB = registry.getHardenProduct(matB);
  if (hotA && hardenB) {
    scheduleTransform(sinkB, posB.x, posB.y, hardenB);
    return;
  }

  const meltA = registry.getMeltProduct(matA);
  if (meltA && hotB) {
    scheduleTransform(sinkA, posA.x, posA.y, meltA);
    return;
  }

  const meltB = registry.getMeltProduct(matB);
  if (hotA && meltB) {
    scheduleTransform(sinkB, posB.x, posB.y, meltB);
  }
}
