import type { PhysicsBalance } from '@/core/types';

/** MC: damage = max(0, fallDistance - 3) half-hearts. Adapted to pixel HP. */
export function computeMcFallDamage(
  peakFallSpeed: number,
  fallDamageMultiplier: number,
  submergedInLiquid: boolean,
  balance: PhysicsBalance,
): number {
  if (submergedInLiquid || peakFallSpeed <= 0) {
    return 0;
  }

  const speedToBlocks = balance.fallSpeedToBlocks ?? 0.72;
  const safeBlocks = balance.fallSafeBlocks ?? 3;
  const hpPerBlock = balance.fallDamageHpPerBlock ?? 5;

  const fallBlocks = peakFallSpeed * speedToBlocks;
  const damageBlocks = Math.max(0, fallBlocks - safeBlocks);

  if (damageBlocks <= 0) {
    return 0;
  }

  return damageBlocks * hpPerBlock * fallDamageMultiplier;
}

export interface FallTracker {
  wasAirborne: boolean;
  peakFallSpeed: number;
  submergedInLiquid: boolean;
}

export function createFallTracker(): FallTracker {
  return {
    wasAirborne: false,
    peakFallSpeed: 0,
    submergedInLiquid: false,
  };
}

/** Track peak downward speed while airborne (MC fall distance proxy). */
export function updateFallTracker(
  tracker: FallTracker,
  body: MatterJS.BodyType,
  grounded: boolean,
  submergedInLiquid: boolean,
): void {
  tracker.submergedInLiquid = submergedInLiquid;

  const vy = body.velocity.y;

  if (!grounded && vy > 0.15) {
    tracker.wasAirborne = true;
    tracker.peakFallSpeed = Math.max(tracker.peakFallSpeed, vy);
    return;
  }

  if (grounded && tracker.wasAirborne) {
    return;
  }

  if (grounded) {
    tracker.peakFallSpeed = 0;
    tracker.wasAirborne = false;
  }
}

/** Returns damage and resets tracker after a landing event. */
export function consumeFallLanding(
  tracker: FallTracker,
  fallDamageMultiplier: number,
  balance: PhysicsBalance,
): number {
  if (!tracker.wasAirborne || tracker.peakFallSpeed <= 0) {
    tracker.peakFallSpeed = 0;
    tracker.wasAirborne = false;
    return 0;
  }

  const damage = computeMcFallDamage(
    tracker.peakFallSpeed,
    fallDamageMultiplier,
    tracker.submergedInLiquid,
    balance,
  );

  tracker.peakFallSpeed = 0;
  tracker.wasAirborne = false;
  return damage;
}
