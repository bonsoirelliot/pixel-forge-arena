import { cellKey } from '@/core/destruction/gridCoordinates';
import { getExposureProgress } from '@/core/interaction/exposureProgress';
import {
  forEachCell,
  scheduleTransform,
  touchesLiquidNeighbor,
} from '@/core/interaction/gridUtils';
import { subtractFromWhiteTint } from '@/core/interaction/progressTint';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { PhysicsBalance } from '@/core/types';
import type {
  InteractionGridEntry,
  MaterialInteractionAction,
} from '@/systems/MaterialInteractionSystem';

function touchesFreezingSource(
  entry: InteractionGridEntry,
  registry: MaterialRegistry,
  x: number,
  y: number,
): boolean {
  return touchesLiquidNeighbor(entry, registry, x, y, (matRegistry, materialId) =>
    matRegistry.isFreezingSource(materialId),
  );
}

interface FreezeSink {
  scheduled: Set<string>;
  actions: MaterialInteractionAction[];
}

export function applyFreezeExposure(
  entry: InteractionGridEntry,
  registry: MaterialRegistry,
  sink: FreezeSink,
  x: number,
  y: number,
  balance: PhysicsBalance,
  tickMs: number,
  activeFreeze: Set<string>,
): void {
  if (!entry.freezeExposure) {
    entry.freezeExposure = new Map();
  }

  const freezeExposure = entry.freezeExposure;
  const freezeMs = balance.freezeExposureMs ?? 2400;
  const key = cellKey(x, y);
  const exposure = (freezeExposure.get(key) ?? 0) + tickMs;
  freezeExposure.set(key, exposure);
  activeFreeze.add(key);

  const progress = getExposureProgress(exposure, freezeMs);
  sink.actions.push({ kind: 'freeze_visual', x, y, progress });

  if (exposure >= freezeMs) {
    const materialId = entry.object.getCell(x, y);
    const freezeProduct = materialId ? registry.getFreezeProduct(materialId) : null;
    if (freezeProduct) {
      scheduleTransform(sink.scheduled, sink.actions, x, y, freezeProduct);
    }
    freezeExposure.delete(key);
  }
}

function pruneFreezeExposure(entry: InteractionGridEntry, activeFreeze: Set<string>): void {
  if (!entry.freezeExposure) {
    return;
  }

  for (const key of [...entry.freezeExposure.keys()]) {
    if (!activeFreeze.has(key)) {
      entry.freezeExposure.delete(key);
    }
  }
}

export function collectFreezeActions(
  entry: InteractionGridEntry,
  registry: MaterialRegistry,
  balance: PhysicsBalance,
  tickMs: number,
): MaterialInteractionAction[] {
  const sink: FreezeSink = { scheduled: new Set(), actions: [] };
  const activeFreeze = new Set<string>();

  forEachCell(entry, (x, y, materialId) => {
    if (!registry.isFreezable(materialId) || !registry.isLiquid(materialId)) {
      return;
    }

    if (!touchesFreezingSource(entry, registry, x, y)) {
      return;
    }

    applyFreezeExposure(entry, registry, sink, x, y, balance, tickMs, activeFreeze);
  });

  pruneFreezeExposure(entry, activeFreeze);

  return sink.actions;
}

/** Pale cyan tint while water is freezing. */
export function freezeProgressTint(progress: number): number {
  return subtractFromWhiteTint(progress, 20, 10, 5);
}
