import { cellKey } from '@/core/destruction/gridCoordinates';
import {
  CARDINAL,
  forEachCell,
  scheduleTransform,
} from '@/core/interaction/gridUtils';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { MaterialId, PhysicsBalance } from '@/core/types';
import type {
  InteractionGridEntry,
  MaterialInteractionAction,
} from '@/systems/MaterialInteractionSystem';

interface TempSink {
  scheduled: Set<string>;
  actions: MaterialInteractionAction[];
}

function scheduleTransformFromSink(
  sink: TempSink,
  x: number,
  y: number,
  materialId: MaterialId,
): void {
  scheduleTransform(sink.scheduled, sink.actions, x, y, materialId);
}

function getAmbient(balance: PhysicsBalance): number {
  return balance.temperatureAmbientC ?? 20;
}

/** Fixed source temperature for hot/cold materials (°C). */
function getSourceTemperature(registry: MaterialRegistry, materialId: MaterialId): number | null {
  if (materialId === 'lava') {
    return 950;
  }

  if (materialId === 'charcoal') {
    return 520;
  }

  if (materialId === 'heated_iron') {
    return 420;
  }

  if (materialId === 'heated_gold') {
    return 340;
  }

  if (registry.meltsOnHotContact(materialId)) {
    return -15;
  }

  if (materialId === 'water' && registry.isLiquid(materialId)) {
    return 10;
  }

  return null;
}

function getCellTemperature(
  entry: InteractionGridEntry,
  x: number,
  y: number,
  balance: PhysicsBalance,
): number {
  return entry.cellTemperature?.get(cellKey(x, y)) ?? getAmbient(balance);
}

function pruneStaleTemperatures(entry: InteractionGridEntry): void {
  if (!entry.cellTemperature) {
    return;
  }

  for (const key of [...entry.cellTemperature.keys()]) {
    const [xs, ys] = key.split(',');
    const x = Number(xs);
    const y = Number(ys);
    if (!entry.object.getCell(x, y)) {
      entry.cellTemperature.delete(key);
    }
  }
}

/** Red when hot, blue when cold relative to ambient. */
export function temperatureTint(tempC: number, ambientC: number): number {
  const delta = tempC - ambientC;
  if (Math.abs(delta) < 6) {
    return 0xffffff;
  }

  if (delta > 0) {
    const t = Math.min(1, delta / 220);
    const g = Math.round(255 - 130 * t);
    const b = Math.round(255 - 220 * t);
    return (255 << 16) | (g << 8) | b;
  }

  const t = Math.min(1, -delta / 40);
  const r = Math.round(255 - 70 * t);
  const g = Math.round(255 - 30 * t);
  return (r << 16) | (g << 8) | 255;
}

export function collectTemperatureActions(
  entry: InteractionGridEntry,
  registry: MaterialRegistry,
  balance: PhysicsBalance,
  tickMs: number,
): MaterialInteractionAction[] {
  if (!entry.cellTemperature) {
    entry.cellTemperature = new Map();
  }

  const cellTemperature = entry.cellTemperature;

  const ambient = getAmbient(balance);
  const sink: TempSink = { scheduled: new Set(), actions: [] };
  const working = new Map<string, number>();
  const seconds = tickMs / 1000;
  const sourcePull = balance.temperatureSourcePull ?? 2.5;
  const diffuseScale = balance.temperatureDiffuseScale ?? 0.45;
  const freezeAt = balance.temperatureFreezeAtC ?? -1;
  const meltMargin = balance.temperatureMeltMarginC ?? 0.5;

  forEachCell(entry, (x, y, materialId) => {
    const key = cellKey(x, y);
    let temp = getCellTemperature(entry, x, y, balance);

    const source = getSourceTemperature(registry, materialId);
    if (source !== null) {
      temp += (source - temp) * Math.min(1, sourcePull * seconds);
    }

    if (entry.burnExposure?.has(key)) {
      temp += (180 - temp) * Math.min(1, 1.8 * seconds);
    }

    working.set(key, temp);
  });

  forEachCell(entry, (x, y, materialId) => {
    const key = cellKey(x, y);
    let temp = working.get(key) ?? ambient;
    let flow = 0;
    let neighbors = 0;

    for (const [dx, dy] of CARDINAL) {
      const nx = x + dx;
      const ny = y + dy;
      const neighborId = entry.object.getCell(nx, ny);
      if (!neighborId) {
        continue;
      }

      const neighborKey = cellKey(nx, ny);
      const neighborTemp = working.get(neighborKey) ?? ambient;
      const conductivity =
        (registry.getThermalConductivity(materialId) + registry.getThermalConductivity(neighborId)) *
        0.5;
      flow += (neighborTemp - temp) * conductivity;
      neighbors += 1;
    }

    if (neighbors > 0) {
      temp += (flow / neighbors) * diffuseScale * seconds;
    }

    working.set(key, temp);
    cellTemperature.set(key, temp);

    const tint = temperatureTint(temp, ambient);
    if (tint !== 0xffffff) {
      const intensity = Math.min(1, Math.abs(temp - ambient) / 120);
      sink.actions.push({ kind: 'temperature_visual', x, y, progress: intensity, tint });
    }

    const meltProduct = registry.getMeltProduct(materialId);
    if (
      meltProduct &&
      temp > (registry.getBehavior(materialId).meltingTemperature ?? 0) + meltMargin
    ) {
      scheduleTransformFromSink(sink, x, y, meltProduct);
      cellTemperature.delete(key);
      return;
    }

    if (
      registry.isFreezable(materialId) &&
      registry.isLiquid(materialId) &&
      temp < freezeAt
    ) {
      const freezeProduct = registry.getFreezeProduct(materialId);
      if (freezeProduct) {
        scheduleTransformFromSink(sink, x, y, freezeProduct);
      }
      cellTemperature.delete(key);
    }
  });

  pruneStaleTemperatures(entry);

  return sink.actions;
}
