import { BODY_PARTS, type BodyPartId } from '@/core/fighterTemplate';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { PixelGrid } from '@/core/types';

export type BuildSynergyTier = 'unstable' | 'functional' | 'specialized' | 'engineered';

export interface BodyPartEngineering {
  coverage: number;
  averageDensity: number;
  averageStrength: number;
  averageHardness: number;
  elasticFraction: number;
}

/** Functional analysis: location matters; material variety by itself does not. */
export interface BuildSynergy {
  parts: Record<BodyPartId, BodyPartEngineering>;
  tier: BuildSynergyTier;
  ratingPercent: number;
  attackMultiplier: number;
  defenseMultiplier: number;
  mobilityMultiplier: number;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function analyzePart(grid: PixelGrid, partId: BodyPartId, materials: MaterialRegistry): BodyPartEngineering {
  const part = BODY_PARTS.find((candidate) => candidate.id === partId)!;
  let count = 0;
  let density = 0;
  let strength = 0;
  let hardness = 0;
  let elastic = 0;
  for (const [x, y] of part.cells) {
    const id = grid[y]?.[x];
    if (!id) continue;
    const props = materials.getPhysicalProperties(id);
    count += 1;
    density += props.density;
    strength += props.strength;
    hardness += materials.getHardness(id);
    elastic += materials.isElastic(id) ? 1 : 0;
  }
  if (count === 0) {
    return { coverage: 0, averageDensity: 0, averageStrength: 0, averageHardness: 0, elasticFraction: 0 };
  }
  return {
    coverage: count / part.cells.length,
    averageDensity: density / count,
    averageStrength: strength / count,
    averageHardness: hardness / count,
    elasticFraction: elastic / count,
  };
}

export function analyzeBuildSynergy(grid: PixelGrid, materials: MaterialRegistry): BuildSynergy {
  const parts = Object.fromEntries(
    BODY_PARTS.map((part) => [part.id, analyzePart(grid, part.id, materials)]),
  ) as Record<BodyPartId, BodyPartEngineering>;
  const { arms, torso, head, legs } = parts;
  const attackScore = arms.coverage * (
    clamp01(arms.averageStrength) * 0.62 +
    clamp01(arms.averageDensity / 2.2) * 0.23 +
    clamp01(arms.averageHardness / 5.5) * 0.15
  );
  const protectionScore = (part: BodyPartEngineering): number => part.coverage * (
    clamp01(part.averageHardness / 5.5) * 0.68 + clamp01(part.averageStrength) * 0.32
  );
  const defenseScore = protectionScore(torso) * 0.72 + protectionScore(head) * 0.28;
  const lightLegs = clamp01((1.75 - legs.averageDensity) / 1.5);
  const legScore = legs.coverage * (lightLegs * 0.7 + legs.elasticFraction * 0.3);

  const ratingPercent = Math.round((attackScore * 0.36 + defenseScore * 0.4 + legScore * 0.24) * 100);
  const tier: BuildSynergyTier = ratingPercent >= 76
    ? 'engineered'
    : ratingPercent >= 58
      ? 'specialized'
      : ratingPercent >= 38
        ? 'functional'
        : 'unstable';
  return {
    parts,
    tier,
    ratingPercent,
    attackMultiplier: 0.62 + attackScore * 0.76,
    defenseMultiplier: 0.82 + defenseScore * 0.28,
    mobilityMultiplier: 0.68 + legScore * 0.72,
  };
}
