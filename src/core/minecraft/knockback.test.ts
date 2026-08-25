import { describe, expect, it } from 'vitest';

import { computeKnockbackImpulse } from '@/core/minecraft/knockback';

describe('knockback', () => {
  it('returns zero impulse for negligible impact speed', () => {
    expect(computeKnockbackImpulse(0.04, 1, 1, 0, 1, 0, 0, 1)).toEqual({ x: 0, y: 0 });
  });

  it('applies mass ratio and normalizes direction', () => {
    const impulse = computeKnockbackImpulse(2, 4, 1, 0.5, 3, 4, 0, 1);
    const len = Math.sqrt(impulse.x ** 2 + impulse.y ** 2);
    expect(len).toBeGreaterThan(0);
    expect(impulse.x / len).toBeCloseTo(0.6, 5);
    expect(impulse.y / len).toBeCloseTo(0.8, 5);
  });

  it('scales down with knockback resistance', () => {
    const full = computeKnockbackImpulse(2, 1, 1, 0, 1, 0, 0, 1);
    const resisted = computeKnockbackImpulse(2, 1, 1, 0, 1, 0, 0.5, 1);
    expect(resisted.x).toBeCloseTo(full.x * 0.5, 5);
  });
});
