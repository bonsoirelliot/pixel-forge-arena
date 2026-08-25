import type { BattleBalance } from '@/data/battleBalance';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { PixelObject } from '@/core/PixelObject';

/** Lighter builds → factor > 1 (faster). Heavy → factor < 1. */
export function mobilityFactorFromMass(totalMass: number, balance: BattleBalance): number {
  const mobility = totalMass > 0 ? 1 / Math.sqrt(totalMass) : 1;
  const refMobility = 1 / Math.sqrt(balance.mobilityReferenceMass);
  const raw = refMobility > 0 ? mobility / refMobility : 1;
  return Math.min(balance.mobilityMaxFactor, Math.max(balance.mobilityMinFactor, raw));
}

export function attackIntervalFor(factor: number, balance: BattleBalance): number {
  const ms = balance.attackIntervalMs / factor;
  return Math.min(balance.attackIntervalMaxMs, Math.max(balance.attackIntervalMinMs, ms));
}

export function hopIntervalFor(factor: number, balance: BattleBalance): number {
  const ms = balance.hopIntervalMs / factor;
  return Math.min(balance.hopIntervalMaxMs, Math.max(balance.hopIntervalMinMs, ms));
}

export function hopSpeedMul(factor: number, balance: BattleBalance): number {
  return Math.min(balance.hopSpeedMaxMul, Math.max(balance.hopSpeedMinMul, factor));
}

export type BossMaterialFlag = 'flammable' | 'brittle' | 'elastic' | 'porous' | 'conductive';

export interface BuildCounterRule {
  materialFlag: BossMaterialFlag;
  /** Min mass-weighted fraction of defender pixels with this flag (0–1). */
  threshold: number;
  incomingDamageMul: number;
  hint: string;
}

/** Mass-weighted share of pixels matching a registry predicate. */
export function weightedMaterialFlagFraction(
  object: PixelObject,
  materials: MaterialRegistry,
  predicate: (id: string) => boolean,
): number {
  const snapshot = object.snapshot(materials);
  let flaggedMass = 0;
  for (const row of snapshot.grid) {
    for (const cell of row) {
      if (cell && predicate(cell)) {
        flaggedMass += materials.getPixelMass(cell);
      }
    }
  }
  return snapshot.stats.totalMass > 0 ? flaggedMass / snapshot.stats.totalMass : 0;
}

export function fractionForBossFlag(
  object: PixelObject,
  materials: MaterialRegistry,
  flag: BossMaterialFlag,
): number {
  switch (flag) {
    case 'flammable':
      return weightedMaterialFlagFraction(object, materials, (id) => materials.isFlammable(id));
    case 'brittle':
      return weightedMaterialFlagFraction(object, materials, (id) => materials.isBrittle(id));
    case 'elastic':
      return weightedMaterialFlagFraction(object, materials, (id) => materials.isElastic(id));
    case 'porous':
      return weightedMaterialFlagFraction(object, materials, (id) => materials.isPorous(id));
    case 'conductive':
      return weightedMaterialFlagFraction(object, materials, (id) => materials.isConductive(id));
    default:
      return 0;
  }
}

export function isBuildCounterTriggered(
  defender: PixelObject,
  materials: MaterialRegistry,
  rule: BuildCounterRule | undefined,
): boolean {
  return Boolean(rule && fractionForBossFlag(defender, materials, rule.materialFlag) > rule.threshold);
}

export function buildCounterDamageMultiplier(
  defender: PixelObject,
  materials: MaterialRegistry,
  rule: BuildCounterRule | undefined,
): number {
  if (!rule || rule.incomingDamageMul <= 1) {
    return 1;
  }
  const frac = fractionForBossFlag(defender, materials, rule.materialFlag);
  if (frac < rule.threshold) {
    return 1;
  }
  const blend = Math.min(1, (frac - rule.threshold) / (1 - rule.threshold));
  return 1 + (rule.incomingDamageMul - 1) * blend;
}

export function applyBuildCounterDamage(
  baseDamage: number,
  defender: PixelObject,
  materials: MaterialRegistry,
  rule: BuildCounterRule | undefined,
): number {
  return baseDamage * buildCounterDamageMultiplier(defender, materials, rule);
}

export function applyAttackerBuildBonus(
  baseDamage: number,
  attacker: PixelObject,
  materials: MaterialRegistry,
  rule: BuildCounterRule | undefined,
): number {
  return applyBuildCounterDamage(baseDamage, attacker, materials, rule);
}
