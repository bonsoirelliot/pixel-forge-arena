import { describe, expect, it } from 'vitest';

import {
  computeCollisionDamage,
  computeCrushDamage,
  computeImpactSpeed,
} from '@/core/destruction/collisionDamage';
import type { PhysicsBalance } from '@/core/types';

const balance: PhysicsBalance = {
  minImpactSpeed: 0.8,
  collisionDamageScale: 1.4,
  depthDamageScale: 0.35,
  crushDamageScale: 0.15,
};

describe('collisionDamage', () => {
  it('computeImpactSpeed uses relative velocity', () => {
    const bodyA = { velocity: { x: 3, y: 4 }, speed: 5, isStatic: false } as MatterJS.BodyType;
    const bodyB = { velocity: { x: 0, y: 0 }, speed: 0, isStatic: false } as MatterJS.BodyType;
    expect(computeImpactSpeed(bodyA, bodyB)).toBe(5);
  });

  it('computeCollisionDamage returns 0 below min impact', () => {
    expect(computeCollisionDamage(0.5, 0, 1, balance)).toBe(0);
  });

  it('computeCollisionDamage scales with impact and depth', () => {
    const damage = computeCollisionDamage(2, 1, 1, balance, 1, 1);
    expect(damage).toBeGreaterThan(0);
    expect(damage).toBeCloseTo((2 * 1.4 + 1 * 0.35) / 1, 5);
  });

  it('computeCrushDamage scales with mass ratio and delta', () => {
    const damage = computeCrushDamage(10, 1, 0.5, 1, balance, 16.666);
    expect(damage).toBeGreaterThan(0);
  });

  it('computeCrushDamage returns 0 for invalid striker mass', () => {
    expect(computeCrushDamage(0, 1, 0.5, 1, balance, 16.666)).toBe(0);
  });
});
