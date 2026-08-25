import { describe, expect, it } from 'vitest';

import {
  getWetProgress,
  wetMassMultiplier,
  wetProgressTint,
} from '@/core/minecraft/moisture';

describe('moisture', () => {
  it('getWetProgress clamps to 0..1', () => {
    expect(getWetProgress(0, 2800)).toBe(0);
    expect(getWetProgress(1400, 2800)).toBe(0.5);
    expect(getWetProgress(2800, 2800)).toBe(1);
    expect(getWetProgress(5600, 2800)).toBe(1);
    expect(getWetProgress(100, 0)).toBe(0);
  });

  it('wetMassMultiplier scales with progress', () => {
    expect(wetMassMultiplier(0)).toBe(1);
    expect(wetMassMultiplier(1)).toBe(1.3);
    expect(wetMassMultiplier(0.5)).toBe(1.15);
  });

  it('wetProgressTint matches baseline values', () => {
    expect(wetProgressTint(0)).toBe(0xffffff);
    expect(wetProgressTint(1)).toBe(0xc8dcf7);
  });
});
