import Phaser from 'phaser';

import type { PhysicsBalance } from '@/core/types';

export function computeImpactSpeed(
  bodyA: MatterJS.BodyType,
  bodyB: MatterJS.BodyType,
): number {
  const dx = bodyA.velocity.x - bodyB.velocity.x;
  const dy = bodyA.velocity.y - bodyB.velocity.y;
  const relative = Math.sqrt(dx * dx + dy * dy);

  if (bodyB.isStatic) {
    return Math.max(relative, bodyA.speed ?? 0);
  }

  if (bodyA.isStatic) {
    return Math.max(relative, bodyB.speed ?? 0);
  }

  return relative;
}

export function computeCollisionDamage(
  impactSpeed: number,
  depth: number,
  materialStrength: number,
  balance: PhysicsBalance,
  strikerMass = 1,
  targetMass = 1,
): number {
  const minImpact = balance.minImpactSpeed ?? 0.8;
  if (impactSpeed < minImpact) {
    return 0;
  }

  const scale = balance.collisionDamageScale ?? 1.4;
  const depthScale = balance.depthDamageScale ?? 0.35;
  const raw = impactSpeed * scale + depth * depthScale;
  const massFactor = Phaser.Math.Clamp(
    Math.sqrt(strikerMass / Math.max(0.01, targetMass)),
    1,
    5,
  );

  if (!Number.isFinite(massFactor)) {
    return 0;
  }

  return (raw * massFactor) / Math.max(0.1, materialStrength);
}

/** Continuous load when a heavier body presses on a lighter one (works while resting). */
export function computeCrushDamage(
  strikerMass: number,
  targetMass: number,
  depth: number,
  materialStrength: number,
  balance: PhysicsBalance,
  deltaMs: number,
): number {
  if (!Number.isFinite(strikerMass) || strikerMass <= 0) {
    return 0;
  }

  const scale = balance.crushDamageScale ?? 0.15;
  const load = strikerMass / Math.max(0.05, targetMass);
  const raw = load * (1 + depth * 2) * scale * (deltaMs / 16.666);

  return raw / Math.max(0.1, materialStrength);
}
