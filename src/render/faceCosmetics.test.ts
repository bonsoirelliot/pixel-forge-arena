import { describe, expect, it } from 'vitest';

import { firstOwnedOption } from '@/render/faceCosmetics';

describe('firstOwnedOption', () => {
  it('keeps the equipped cosmetic when it is still owned', () => {
    expect(
      firstOwnedOption(
        ['outfit:none', 'outfit:tshirt'],
        'outfit',
        [{ id: 'none' }, { id: 'tshirt' }],
        'tshirt',
      ),
    ).toBe('tshirt');
  });

  it('falls back to the first owned cosmetic when the equipped one is unavailable', () => {
    expect(
      firstOwnedOption(
        ['shoes:none'],
        'shoes',
        [{ id: 'none' }, { id: 'boots' }],
        'boots',
      ),
    ).toBe('none');
  });
});
