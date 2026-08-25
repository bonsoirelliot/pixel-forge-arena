import { describe, expect, it } from 'vitest';

import {
  applyBlastResistance,
  isBlastScaleImpact,
} from '@/core/minecraft/blastResistance';

describe('blastResistance', () => {
  it('isBlastScaleImpact respects threshold', () => {
    expect(isBlastScaleImpact(5, 3)).toBe(true);
    expect(isBlastScaleImpact(2, 3)).toBe(false);
  });

  it('applyBlastResistance reduces high-impulse damage', () => {
    const base = 100;
    const reduced = applyBlastResistance(base, 1200, 10, 5);
    expect(reduced).toBeLessThan(base);
    expect(reduced).toBeCloseTo(base * 0.08, 5);
  });

  it('applyBlastResistance skips low impact speed', () => {
    expect(applyBlastResistance(100, 1200, 2, 5)).toBe(100);
  });

  it('applyBlastResistance skips zero damage', () => {
    expect(applyBlastResistance(0, 1200, 10, 5)).toBe(0);
  });
});
