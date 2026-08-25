import { describe, expect, it } from 'vitest';

import { cellKey } from '@/core/destruction/gridCoordinates';

describe('gridCoordinates', () => {
  it('cellKey formats coordinates', () => {
    expect(cellKey(3, 7)).toBe('3,7');
    expect(cellKey(0, 0)).toBe('0,0');
  });
});
