import type { MaterialRegistry } from '@/core/MaterialRegistry';
import {
  breakingDeltaToDamageScale,
  computeImpactBreakingDelta,
} from '@/core/physics/impactBreaking';
import { applyBlastResistance, isBlastScaleImpact } from '@/core/minecraft/blastResistance';
import type {
  CollisionRulesFile,
  CollisionPairRule,
  MaterialId,
  PhysicsBalance,
  PhysicsCombineMode,
} from '@/core/types';

export interface CollisionOutcome {
  dealsDamage: boolean;
  damageScale: number;
  effectiveRestitution: number;
  effectiveFriction: number;
  massRatio: number;
  requiredMassRatio: number;
  /** MC breaking progress for this impact (0–1+). */
  breakingDelta: number;
}

export interface ResolveCollisionParams {
  strikerMass: number;
  targetMass: number;
  strikerMaterialId: MaterialId;
  targetMaterialId: MaterialId;
  impactSpeed: number;
  registry: MaterialRegistry;
  balance: PhysicsBalance;
}

export function combineMaterialValue(
  a: number,
  b: number,
  mode: PhysicsCombineMode,
): number {
  switch (mode) {
    case 'maximum':
      return Math.max(a, b);
    case 'minimum':
      return Math.min(a, b);
    case 'multiply':
      return Math.min(1, Math.max(0, a * b));
    case 'average':
    default:
      return (a + b) / 2;
  }
}

function isWildcard(id: MaterialId | undefined): boolean {
  return id === '*' || id === 'any';
}

function ruleMatches(
  pair: CollisionPairRule,
  strikerId: MaterialId,
  targetId: MaterialId,
): boolean {
  const strikerOk =
    !pair.striker || isWildcard(pair.striker) || pair.striker === strikerId;
  const targetOk =
    !pair.target || isWildcard(pair.target) || pair.target === targetId;
  return strikerOk && targetOk;
}

function ruleSpecificity(
  pair: CollisionPairRule,
  strikerId: MaterialId,
  targetId: MaterialId,
): number {
  let score = 0;
  if (pair.striker === strikerId) {
    score += 2;
  } else if (isWildcard(pair.striker)) {
    score += 1;
  }

  if (pair.target === targetId) {
    score += 2;
  } else if (isWildcard(pair.target)) {
    score += 1;
  }

  return score;
}

function findPairRule(
  rules: CollisionRulesFile,
  strikerId: MaterialId,
  targetId: MaterialId,
): CollisionPairRule {
  let bestRule: CollisionPairRule | null = null;
  let bestScore = -1;

  for (const pair of rules.pairs) {
    if (!ruleMatches(pair, strikerId, targetId)) {
      continue;
    }

    const score = ruleSpecificity(pair, strikerId, targetId);
    if (score > bestScore) {
      bestScore = score;
      bestRule = pair;
    }
  }

  if (bestRule) {
    return { ...rules.defaults, ...bestRule };
  }

  return { ...rules.defaults };
}

/**
 * Minecraft collision: prismarine-block digTime delta per impact.
 * Lighter/equal mass → bounce only; heavier + enough breaking delta → damage.
 */
export function resolveCollisionOutcome(
  params: ResolveCollisionParams,
  rules: CollisionRulesFile,
): CollisionOutcome {
  const {
    strikerMass,
    targetMass,
    strikerMaterialId,
    targetMaterialId,
    impactSpeed,
    registry,
    balance,
  } = params;

  const strikerSurface = registry.getSurfacePhysics(strikerMaterialId);
  const targetSurface = registry.getSurfacePhysics(targetMaterialId);

  const pairRule = findPairRule(rules, strikerMaterialId, targetMaterialId);

  const restitutionCombine =
    pairRule.restitutionCombine ?? rules.defaults.restitutionCombine ?? 'maximum';
  const frictionCombine = pairRule.frictionCombine ?? rules.defaults.frictionCombine ?? 'minimum';

  let effectiveRestitution = combineMaterialValue(
    strikerSurface.restitution,
    targetSurface.restitution,
    restitutionCombine,
  );

  // Brittle materials (glass, ice, crystal) shatter rather than spring back.
  const brittleInvolved =
    (registry.isBrittle(strikerMaterialId) && !registry.isElastic(strikerMaterialId)) ||
    (registry.isBrittle(targetMaterialId) && !registry.isElastic(targetMaterialId));
  if (brittleInvolved) {
    effectiveRestitution = Math.min(effectiveRestitution, 0.1);
  }

  // Real materials lose elasticity at high impact speed (energy goes to sound/deformation).
  const speedFactor = Math.min(1, Math.max(0.6, 1 - impactSpeed * 0.03));
  effectiveRestitution *= speedFactor;
  const effectiveFriction = combineMaterialValue(
    strikerSurface.friction,
    targetSurface.friction,
    frictionCombine,
  );

  const massRatio = strikerMass / Math.max(0.01, targetMass);
  const requiredMassRatio = pairRule.damageMassRatio ?? rules.defaults.damageMassRatio ?? 1.02;
  const baseDamageScale = pairRule.damageScale ?? rules.defaults.damageScale ?? 1;
  const minImpact = balance.minImpactSpeed ?? 0.35;

  const impactBreak = computeImpactBreakingDelta({
    targetHardness: registry.getHardness(targetMaterialId),
    targetBreakable: registry.isBreakable(targetMaterialId),
    impactSpeed,
    massRatio,
  });

  const massAllowsDamage = massRatio > 1 && massRatio >= requiredMassRatio;
  const speedAllowsDamage = impactSpeed >= minImpact;
  const scaleAllowsDamage = baseDamageScale > 0;
  const mcAllowsDamage = impactBreak.breakingDelta > 0;

  // Liquids never deal or take impact damage — they splash, heat, or dissolve
  // via the interaction system instead of shattering on contact.
  const liquidInvolved =
    registry.isLiquid(strikerMaterialId) || registry.isLiquid(targetMaterialId);

  const dealsDamage =
    !liquidInvolved &&
    massAllowsDamage &&
    speedAllowsDamage &&
    scaleAllowsDamage &&
    mcAllowsDamage;

  const damageScale = dealsDamage
    ? breakingDeltaToDamageScale(impactBreak.breakingDelta) * baseDamageScale
    : 0;

  let finalDamageScale = damageScale;
  if (
    dealsDamage &&
    isBlastScaleImpact(impactSpeed, balance.blastImpactThreshold ?? 3.5)
  ) {
    const resistance = registry.getBlastResistance(targetMaterialId);
    finalDamageScale = applyBlastResistance(
      damageScale,
      resistance,
      impactSpeed,
      balance.blastImpactThreshold ?? 3.5,
    );
  }

  return {
    dealsDamage: dealsDamage && finalDamageScale > 0,
    damageScale: finalDamageScale,
    effectiveRestitution,
    effectiveFriction,
    massRatio,
    requiredMassRatio,
    breakingDelta: impactBreak.breakingDelta,
  };
}
