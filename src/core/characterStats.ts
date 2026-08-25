import type { PixelObjectSnapshot, Vector2 } from '@/core/types';
import { getBattleBalance } from '@/data/battleBalance';

const BB = getBattleBalance();

export interface CharacterStats {
  pixelCount: number;
  totalMass: number;
  totalHp: number;
  totalCost: number;
  averageDensity: number;
  averageStrength: number;
  flammableFraction: number;
  conductiveFraction: number;
  averageThermalConductivity: number;
  porousFraction: number;
  brittleFraction: number;
  magicalFraction: number;
  /** Derived: heavier + stronger limbs hit harder. */
  attackPower: number;
  /** Derived: lighter builds move faster. */
  mobility: number;
  /** Derived: low/wide center of mass resists tipping. */
  stability: number;
  centerOfMass: Vector2;
}

export type BuildStatKind = 'attack' | 'defense' | 'pace';

/** Tier boundaries calibrated against legal full-body builds under the v1 weight cap. */
const BUILD_STAT_TIER_THRESHOLDS: Record<BuildStatKind, readonly [number, number]> = {
  attack: [8, 11.5],
  defense: [2800, 4200],
  pace: [1.25, 1.95],
};

export function getBuildStatTier(kind: BuildStatKind, value: number): 0 | 1 | 2 {
  const [middle, high] = BUILD_STAT_TIER_THRESHOLDS[kind];
  return value < middle ? 0 : value < high ? 1 : 2;
}

export function deriveCharacterStats(snapshot: PixelObjectSnapshot): CharacterStats {
  const { stats, centerOfMass } = snapshot;
  const attackPower =
    BB.meleeDamageBase +
    stats.averageStrength * BB.meleeStrengthMul +
    Math.min(BB.meleeMassCap, stats.totalMass * BB.meleeMassMul);
  const mobility = stats.totalMass > 0 ? 1 / Math.sqrt(stats.totalMass) : 1;
  const comHeightPenalty = centerOfMass.y * 0.08;
  const stability = Math.max(0.15, 1.2 - comHeightPenalty) * (stats.pixelCount / 16);

  return {
    pixelCount: stats.pixelCount,
    totalMass: stats.totalMass,
    totalHp: stats.totalHp,
    totalCost: stats.totalCost,
    averageDensity: stats.averageDensity,
    averageStrength: stats.averageStrength,
    flammableFraction: stats.flammableFraction,
    conductiveFraction: stats.conductiveFraction,
    averageThermalConductivity: stats.averageThermalConductivity,
    porousFraction: stats.porousFraction,
    brittleFraction: stats.brittleFraction,
    magicalFraction: stats.magicalFraction,
    attackPower,
    mobility,
    stability,
    centerOfMass,
  };
}
