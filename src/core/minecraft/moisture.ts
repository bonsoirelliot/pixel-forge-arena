import { cellKey } from '@/core/destruction/gridCoordinates';
import { getExposureProgress } from '@/core/interaction/exposureProgress';
import {
  forEachCell,
  touchesExtinguishingLiquid,
} from '@/core/interaction/gridUtils';
import { subtractFromWhiteTint } from '@/core/interaction/progressTint';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { PhysicsBalance } from '@/core/types';
import type {
  InteractionGridEntry,
  MaterialInteractionAction,
} from '@/systems/MaterialInteractionSystem';

export function wetMassMultiplier(wetProgress: number): number {
  return 1 + Math.min(1, Math.max(0, wetProgress)) * 0.3;
}

export function wetBurnMultiplier(wetProgress: number): number {
  return Math.max(0.08, 1 - Math.min(1, Math.max(0, wetProgress)) * 0.85);
}

export function wetDamageMultiplier(wetProgress: number): number {
  return 1 + Math.min(1, Math.max(0, wetProgress)) * 0.25;
}

export function getWetProgress(exposure: number, wetMs: number): number {
  return getExposureProgress(exposure, wetMs);
}

export function getCellWetProgress(
  entry: InteractionGridEntry,
  x: number,
  y: number,
  balance: PhysicsBalance,
): number {
  const wetMs = balance.wetExposureMs ?? 2800;
  const exposure = entry.wetExposure?.get(cellKey(x, y)) ?? 0;
  return getWetProgress(exposure, wetMs);
}

function touchesWettingLiquid(
  entry: InteractionGridEntry,
  registry: MaterialRegistry,
  x: number,
  y: number,
): boolean {
  return touchesExtinguishingLiquid(entry, registry, x, y);
}

/** Average wet progress across porous cells (for physics mass sync). */
export function averagePorousWetProgress(
  entry: InteractionGridEntry,
  registry: MaterialRegistry,
  balance: PhysicsBalance,
): number {
  let sum = 0;
  let count = 0;

  forEachCell(entry, (x, y, materialId) => {
    if (!registry.isPorous(materialId)) {
      return;
    }

    sum += getCellWetProgress(entry, x, y, balance);
    count += 1;
  });

  return count > 0 ? sum / count : 0;
}

export function collectMoistureActions(
  entry: InteractionGridEntry,
  registry: MaterialRegistry,
  balance: PhysicsBalance,
  tickMs: number,
): MaterialInteractionAction[] {
  if (!entry.wetExposure) {
    entry.wetExposure = new Map();
  }

  const wetExposure = entry.wetExposure;
  const wetMs = balance.wetExposureMs ?? 2800;
  const dryMs = balance.dryExposureMs ?? 4200;
  const actions: MaterialInteractionAction[] = [];
  const activeWet = new Set<string>();

  forEachCell(entry, (x, y, materialId) => {
    if (!registry.isPorous(materialId)) {
      return;
    }

    const key = cellKey(x, y);

    if (touchesWettingLiquid(entry, registry, x, y)) {
      const exposure = (wetExposure.get(key) ?? 0) + tickMs;
      wetExposure.set(key, exposure);
      activeWet.add(key);

      const progress = getWetProgress(exposure, wetMs);
      actions.push({ kind: 'wet_visual', x, y, progress });
      return;
    }

    const current = wetExposure.get(key);
    if (current === undefined || current <= 0) {
      return;
    }

    const dried = Math.max(0, current - tickMs * (wetMs / dryMs));
    if (dried <= 0) {
      wetExposure.delete(key);
      actions.push({ kind: 'dry_visual', x, y });
      return;
    }

    wetExposure.set(key, dried);
    activeWet.add(key);
    actions.push({ kind: 'wet_visual', x, y, progress: getWetProgress(dried, wetMs) });
  });

  for (const key of [...wetExposure.keys()]) {
    if (!activeWet.has(key)) {
      wetExposure.delete(key);
    }
  }

  return actions;
}

/** Blue tint for soaked porous cells. */
export function wetProgressTint(progress: number): number {
  return subtractFromWhiteTint(progress, 55, 35, 8);
}
