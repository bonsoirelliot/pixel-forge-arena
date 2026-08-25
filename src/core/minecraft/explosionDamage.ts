import { applyBlastResistance } from '@/core/minecraft/blastResistance';

export interface ExplosionSpec {
  x: number;
  y: number;
  /** World-space radius in pixels. */
  radius: number;
  /** Base damage at epicenter (HP). */
  power: number;
  blastImpactThreshold: number;
}

export function explosionFalloffAtDistance(distance: number, radius: number): number {
  if (distance >= radius) {
    return 0;
  }

  const t = 1 - distance / radius;
  return t * t;
}

export function computeExplosionCellDamage(
  spec: ExplosionSpec,
  cellWorldX: number,
  cellWorldY: number,
  blastResistance: number,
): number {
  const dx = cellWorldX - spec.x;
  const dy = cellWorldY - spec.y;
  const distance = Math.sqrt(dx * dx + dy * dy);
  const falloff = explosionFalloffAtDistance(distance, spec.radius);

  if (falloff <= 0) {
    return 0;
  }

  const base = spec.power * falloff;
  const impactSpeed = spec.power * 0.45 * falloff;

  return applyBlastResistance(base, blastResistance, impactSpeed, spec.blastImpactThreshold);
}

export function computeExplosionKnockbackImpulse(
  spec: ExplosionSpec,
  bodyX: number,
  bodyY: number,
  bodyMass: number,
): { x: number; y: number } {
  const dx = bodyX - spec.x;
  const dy = bodyY - spec.y;
  const distance = Math.max(8, Math.sqrt(dx * dx + dy * dy));
  const falloff = explosionFalloffAtDistance(distance, spec.radius);

  if (falloff <= 0) {
    return { x: 0, y: 0 };
  }

  const strength = (spec.power * 0.00035 * falloff) / Math.max(0.4, bodyMass);
  return {
    x: (dx / distance) * strength,
    y: (dy / distance) * strength - strength * 0.35,
  };
}
