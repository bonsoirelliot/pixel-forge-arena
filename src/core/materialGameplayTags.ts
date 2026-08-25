import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { MaterialId } from '@/core/types';

export type MaterialStrengthTag = 'elastic' | 'durable' | 'powerful' | 'heavy' | 'light' | 'sturdy';
export type MaterialWeaknessTag = 'porous' | 'brittle' | 'flammable' | 'conductive';

export interface MaterialGameplayTags {
  strength: MaterialStrengthTag;
  weakness?: MaterialWeaknessTag;
}

/**
 * Derive concise forge/shop tags from the exact properties used by stats and
 * boss counters. Thresholds only choose player-facing wording; they do not
 * alter simulation values.
 */
export function getMaterialGameplayTags(
  materials: MaterialRegistry,
  id: MaterialId,
): MaterialGameplayTags {
  const properties = materials.getPhysicalProperties(id);
  const hardness = materials.getHardness(id);

  let strength: MaterialStrengthTag;
  if (materials.isElastic(id)) {
    strength = 'elastic';
  } else if (hardness >= 4) {
    strength = 'durable';
  } else if (properties.strength >= 0.7) {
    strength = 'powerful';
  } else if (properties.density >= 1.45) {
    strength = 'heavy';
  } else if (properties.density <= 0.9) {
    strength = 'light';
  } else if (hardness >= 2.5) {
    strength = 'durable';
  } else {
    strength = 'sturdy';
  }

  // Show one compact trade-off. Priority preserves coverage of all four boss
  // rules even when a material has multiple flags.
  const weakness: MaterialWeaknessTag | undefined = materials.isPorous(id)
    ? 'porous'
    : materials.isBrittle(id)
      ? 'brittle'
      : materials.isFlammable(id)
        ? 'flammable'
        : materials.isConductive(id)
          ? 'conductive'
          : undefined;

  return { strength, weakness };
}
