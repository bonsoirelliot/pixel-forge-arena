import { describe, expect, it } from 'vitest';

import { countPixels, createEmptyGrid } from '@/core/PixelGrid';

describe('PixelGrid', () => {
  it('countPixels counts filled cells', () => {
    const grid = createEmptyGrid(3);
    expect(countPixels(grid)).toBe(0);

    grid[0][0] = 'stone';
    grid[1][1] = 'wood';
    grid[2][2] = 'iron';
    expect(countPixels(grid)).toBe(3);
  });
});
