/**
 * Mass/impact-driven pixel breaking for arena combat.
 * No tools — heavier/faster strikers deal more damage per hit.
 */

export interface ImpactBreakContext {
  /** Material toughness (higher = more HP, harder to break). */
  targetHardness: number;
  /** Whether impacts can chip this material at all. */
  targetBreakable: boolean;
  /** Relative impact speed at contact. */
  impactSpeed: number;
  /** strikerMass / targetMass. */
  massRatio: number;
}

export interface ImpactBreakingResult {
  /** 0–1+ progress toward breaking one pixel in a single impact tick. */
  breakingDelta: number;
}

const BREAK_FORCE_BASE = 4;
const HARDNESS_DIVISOR = 30;

export function computeImpactBreakingDelta(ctx: ImpactBreakContext): ImpactBreakingResult {
  const { targetHardness, targetBreakable, impactSpeed, massRatio } = ctx;

  if (!targetBreakable || targetHardness < 0) {
    return { breakingDelta: 0 };
  }

  if (targetHardness === 0) {
    return { breakingDelta: 0 };
  }

  const kineticBoost = 1 + impactSpeed * Math.sqrt(Math.max(1, massRatio)) * 0.22;
  const breakingForce = BREAK_FORCE_BASE * kineticBoost;
  const breakingDelta = breakingForce / targetHardness / HARDNESS_DIVISOR;

  return { breakingDelta };
}

export function breakingDeltaToDamageScale(breakingDelta: number): number {
  if (breakingDelta <= 0) {
    return 0;
  }

  if (breakingDelta >= 1) {
    return 1.5;
  }

  return Math.min(1.4, 0.25 + breakingDelta * 1.1);
}

/** Sustained crush load scaled by deltaMs (50ms/tick). */
export function computeCrushBreakingDelta(
  ctx: Omit<ImpactBreakContext, 'impactSpeed' | 'massRatio'>,
  deltaMs: number,
  strikerMass: number,
  targetMass: number,
): number {
  const massRatio = strikerMass / Math.max(0.01, targetMass);
  const result = computeImpactBreakingDelta({
    ...ctx,
    impactSpeed: 0.12,
    massRatio,
  });

  const ticks = deltaMs / 50;
  return result.breakingDelta * ticks;
}

export function crushBreakingDeltaToDamage(breakingDelta: number, maxHp: number): number {
  if (breakingDelta <= 0) {
    return 0;
  }

  return breakingDelta * maxHp;
}
