import { cellKey } from '@/core/destruction/gridCoordinates';
import { getExposureProgress } from '@/core/interaction/exposureProgress';
import {
  CARDINAL,
  forEachCell,
  scheduleTransform,
  touchesExtinguishingLiquid,
} from '@/core/interaction/gridUtils';
import { subtractFromWhiteTint } from '@/core/interaction/progressTint';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { MaterialId, PhysicsBalance } from '@/core/types';
import type {
  InteractionGridEntry,
  MaterialInteractionAction,
} from '@/systems/MaterialInteractionSystem';

interface ThermalSink {
  scheduled: Set<string>;
  actions: MaterialInteractionAction[];
}

function computeHeatStrength(
  entry: InteractionGridEntry,
  registry: MaterialRegistry,
  balance: PhysicsBalance,
  x: number,
  y: number,
  targetConductivity: number,
): number {
  let strength = 0;

  for (const [dx, dy] of CARDINAL) {
    const neighbor = entry.object.getCell(x + dx, y + dy);
    if (!neighbor) {
      continue;
    }

    if (registry.isLiquid(neighbor) && registry.isIgnitionSource(neighbor)) {
      strength = Math.max(strength, 1);
      continue;
    }

    if (registry.isIgnitionSource(neighbor)) {
      strength = Math.max(strength, 0.75 + targetConductivity * 0.2);
      continue;
    }

    const neighborKey = cellKey(x + dx, y + dy);
    const neighborExposure = entry.heatExposure?.get(neighborKey) ?? 0;
    if (neighborExposure <= 0 || !registry.isConductive(neighbor)) {
      continue;
    }

    const heatMs = registry.getHeatExposureMs(neighbor, balance);
    const neighborProgress = getExposureProgress(neighborExposure, heatMs);
    const link = targetConductivity * registry.getThermalConductivity(neighbor);
    strength = Math.max(strength, neighborProgress * link * 0.85);
  }

  const ambient = balance.temperatureAmbientC ?? 20;
  const cellTemp = entry.cellTemperature?.get(cellKey(x, y)) ?? ambient;
  if (cellTemp > 120) {
    strength = Math.max(strength, Math.min(1, (cellTemp - 80) / 500));
  }

  return strength;
}

export function getHeatProgress(
  exposure: number,
  registry: MaterialRegistry,
  materialId: MaterialId,
  balance: PhysicsBalance,
): number {
  return getExposureProgress(exposure, registry.getHeatExposureMs(materialId, balance));
}

export function applyHeatExposure(
  entry: InteractionGridEntry,
  registry: MaterialRegistry,
  sink: { scheduled: Set<string>; actions: MaterialInteractionAction[] },
  x: number,
  y: number,
  materialId: MaterialId,
  balance: PhysicsBalance,
  tickMs: number,
  strength: number,
  activeHeat: Set<string>,
): void {
  if (!registry.isHeatable(materialId) || strength <= 0) {
    return;
  }

  if (!entry.heatExposure) {
    entry.heatExposure = new Map();
  }

  const key = cellKey(x, y);
  const conductivity = registry.getThermalConductivity(materialId);
  const heatRate = tickMs * strength * (0.45 + conductivity * 0.55);
  const exposure = (entry.heatExposure.get(key) ?? 0) + heatRate;
  entry.heatExposure.set(key, exposure);
  activeHeat.add(key);

  const progress = getHeatProgress(exposure, registry, materialId, balance);
  sink.actions.push({ kind: 'heat_visual', x, y, progress });

  const heatProduct = registry.getHeatProduct(materialId);
  if (heatProduct && exposure >= registry.getHeatExposureMs(materialId, balance)) {
    scheduleTransform(sink.scheduled, sink.actions, x, y, heatProduct);
    entry.heatExposure.delete(key);
  }
}

function pruneHeatExposure(entry: InteractionGridEntry, activeHeat: Set<string>): void {
  if (!entry.heatExposure) {
    return;
  }

  for (const key of [...entry.heatExposure.keys()]) {
    if (!activeHeat.has(key)) {
      entry.heatExposure.delete(key);
    }
  }
}

export function collectThermalActions(
  entry: InteractionGridEntry,
  registry: MaterialRegistry,
  balance: PhysicsBalance,
  tickMs: number,
): MaterialInteractionAction[] {
  const sink: ThermalSink = { scheduled: new Set(), actions: [] };
  const activeHeat = new Set<string>();

  forEachCell(entry, (x, y, materialId) => {
    const coolProduct = registry.getCoolProduct(materialId);
    if (coolProduct && touchesExtinguishingLiquid(entry, registry, x, y)) {
      scheduleTransform(sink.scheduled, sink.actions, x, y, coolProduct);
      entry.heatExposure?.delete(cellKey(x, y));
      return;
    }

    if (!registry.isHeatable(materialId)) {
      return;
    }

    const strength = computeHeatStrength(
      entry,
      registry,
      balance,
      x,
      y,
      registry.getThermalConductivity(materialId),
    );
    applyHeatExposure(entry, registry, sink, x, y, materialId, balance, tickMs, strength, activeHeat);
  });

  pruneHeatExposure(entry, activeHeat);

  return sink.actions;
}

/** Orange-red tint while metal is heating up. */
export function heatProgressTint(progress: number): number {
  return subtractFromWhiteTint(progress, 0, 95, 210);
}
