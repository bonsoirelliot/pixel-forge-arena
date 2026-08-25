import { countPixels } from '@/core/PixelGrid';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { PixelGrid, PixelStats } from '@/core/types';

export function createEmptyStats(): PixelStats {
  return {
    pixelCount: 0,
    totalMass: 0,
    totalHp: 0,
    totalCost: 0,
    averageDensity: 0,
    averageStrength: 0,
    flammableFraction: 0,
    conductiveFraction: 0,
    averageThermalConductivity: 0,
    porousFraction: 0,
    brittleFraction: 0,
    magicalFraction: 0,
  };
}

function accumulateBehavioralMass(
  registry: MaterialRegistry,
  materialId: string,
  mass: number,
  totals: {
    totalMass: number;
    flammableMass: number;
    conductiveMass: number;
    thermalSum: number;
    porousMass: number;
    brittleMass: number;
    magicalMass: number;
  },
): void {
  totals.totalMass += mass;

  if (registry.isFlammable(materialId)) {
    totals.flammableMass += mass;
  }

  if (registry.isConductive(materialId)) {
    totals.conductiveMass += mass;
  }

  totals.thermalSum += registry.getThermalConductivity(materialId) * mass;

  if (registry.isPorous(materialId)) {
    totals.porousMass += mass;
  }

  if (registry.isBrittle(materialId)) {
    totals.brittleMass += mass;
  }

  if (registry.isMagical(materialId)) {
    totals.magicalMass += mass;
  }
}

export function aggregateGridStats(
  grid: PixelGrid,
  registry: MaterialRegistry,
): PixelStats {
  const stats = createEmptyStats();
  let densitySum = 0;
  let strengthSum = 0;
  const behavior = {
    totalMass: 0,
    flammableMass: 0,
    conductiveMass: 0,
    thermalSum: 0,
    porousMass: 0,
    brittleMass: 0,
    magicalMass: 0,
  };

  for (const row of grid) {
    for (const materialId of row) {
      if (!materialId) {
        continue;
      }

      const props = registry.getPhysicalProperties(materialId);
      const mass = registry.getPixelMass(materialId);
      stats.pixelCount += 1;
      stats.totalMass += mass;
      stats.totalHp += registry.getPixelHp(materialId);
      stats.totalCost += props.cost;
      densitySum += props.density;
      strengthSum += props.strength;
      accumulateBehavioralMass(registry, materialId, mass, behavior);
    }
  }

  if (stats.pixelCount === 0) {
    return stats;
  }

  stats.averageDensity = densitySum / stats.pixelCount;
  stats.averageStrength = strengthSum / stats.pixelCount;

  if (behavior.totalMass > 0) {
    stats.flammableFraction = behavior.flammableMass / behavior.totalMass;
    stats.conductiveFraction = behavior.conductiveMass / behavior.totalMass;
    stats.averageThermalConductivity = behavior.thermalSum / behavior.totalMass;
    stats.porousFraction = behavior.porousMass / behavior.totalMass;
    stats.brittleFraction = behavior.brittleMass / behavior.totalMass;
    stats.magicalFraction = behavior.magicalMass / behavior.totalMass;
  }

  return stats;
}

export function isGridEmpty(grid: PixelGrid): boolean {
  return countPixels(grid) === 0;
}
