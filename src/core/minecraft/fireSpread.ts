import { cellKey } from '@/core/destruction/gridCoordinates';
import { getExposureProgress } from '@/core/interaction/exposureProgress';
import {
  CARDINAL,
  scheduleTransform,
  touchesExtinguishingLiquid,
} from '@/core/interaction/gridUtils';
import { subtractFromWhiteTint } from '@/core/interaction/progressTint';
import { wetBurnMultiplier, getCellWetProgress } from '@/core/minecraft/moisture';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { PhysicsBalance } from '@/core/types';
import type {
  InteractionGridEntry,
  MaterialInteractionAction,
} from '@/systems/MaterialInteractionSystem';

export function collectFireSpreadActions(
  entry: InteractionGridEntry,
  registry: MaterialRegistry,
  balance: PhysicsBalance,
  tickMs: number,
): MaterialInteractionAction[] {
  if (!entry.burnExposure) {
    entry.burnExposure = new Map();
  }

  const burnExposure = entry.burnExposure;
  const burnMs = balance.burnExposureMs ?? 2200;
  const actions: MaterialInteractionAction[] = [];
  const scheduled = new Set<string>();
  const activeBurn = new Set<string>();

  for (let y = 0; y < entry.object.height; y += 1) {
    for (let x = 0; x < entry.object.width; x += 1) {
      const materialId = entry.object.getCell(x, y);
      if (!materialId || !registry.isFlammable(materialId)) {
        continue;
      }

      const key = cellKey(x, y);

      if (touchesExtinguishingLiquid(entry, registry, x, y)) {
        if (burnExposure.has(key)) {
          burnExposure.delete(key);
          actions.push({ kind: 'extinguish_burn', x, y });
        }
        continue;
      }

      const touchesHeat = CARDINAL.some(([dx, dy]) => {
        const neighbor = entry.object.getCell(x + dx, y + dy);
        return (
          neighbor !== null &&
          (registry.isIgnitionSource(neighbor) || burnExposure.has(cellKey(x + dx, y + dy)))
        );
      });

      if (!touchesHeat) {
        continue;
      }

      const burnRate = registry.getBurnRate(materialId);
      const wetProgress = getCellWetProgress(entry, x, y, balance);
      const exposure = (burnExposure.get(key) ?? 0) + tickMs * burnRate * wetBurnMultiplier(wetProgress);
      burnExposure.set(key, exposure);
      activeBurn.add(key);

      const progress = getExposureProgress(exposure, burnMs);
      actions.push({ kind: 'burn_visual', x, y, progress });

      if (exposure >= burnMs) {
        const burnProduct = registry.getBurnProduct(materialId);
        if (burnProduct) {
          scheduleTransform(scheduled, actions, x, y, burnProduct);
        }
        burnExposure.delete(key);
      }
    }
  }

  for (const key of [...burnExposure.keys()]) {
    if (!activeBurn.has(key)) {
      burnExposure.delete(key);
    }
  }

  return actions;
}

/** Orange tint while a cell is burning. */
export function burnProgressTint(progress: number): number {
  return subtractFromWhiteTint(progress, 0, 120, 220);
}
