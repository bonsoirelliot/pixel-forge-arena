import { describe, expect, it } from 'vitest';

import { computeGridWeight, formatWeight } from '@/core/buildWeight';
import { assembleFighterGrid, createDefaultLoadout } from '@/core/fighterTemplate';
import { BUILD_WEIGHT_LIMIT } from '@/core/progression';
import { createEmptyGrid } from '@/core/PixelGrid';
import { createMaterialRegistry } from '@/data/loadRegistry';

describe('buildWeight', () => {
  const registry = createMaterialRegistry();

  it('computeGridWeight sums pixel masses', () => {
    const singleGrid = createEmptyGrid(1);
    singleGrid[0][0] = 'stone';
    const doubleGrid = createEmptyGrid(2);
    doubleGrid[0][0] = 'stone';
    doubleGrid[0][1] = 'stone';
    const single = computeGridWeight(singleGrid, registry);
    const double = computeGridWeight(doubleGrid, registry);
    expect(double).toBe(single * 2);
  });

  it('formatWeight shows one decimal', () => {
    expect(formatWeight(1.234)).toBe('1.2');
    expect(formatWeight(0)).toBe('0.0');
  });

  it('rejects the dominant full-steel solution while allowing the starter mix', () => {
    const allSteel = assembleFighterGrid({
      head: 'steel', torso: 'steel', arms: 'steel', legs: 'steel',
    });
    const starterMix = assembleFighterGrid(createDefaultLoadout());

    expect(computeGridWeight(allSteel, registry)).toBeGreaterThan(BUILD_WEIGHT_LIMIT);
    expect(computeGridWeight(starterMix, registry)).toBeLessThanOrEqual(BUILD_WEIGHT_LIMIT);
  });
});
