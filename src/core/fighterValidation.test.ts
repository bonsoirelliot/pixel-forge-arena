import { describe, expect, it } from 'vitest';

import { assembleFighterGrid, createDefaultLoadout } from '@/core/fighterTemplate';
import {
  formatIncompletePartsMessage,
  getIncompleteBodyParts,
  isBodyPartComplete,
  isFighterReadyForBattle,
} from '@/core/fighterValidation';
import { emptyGrid } from '@/core/fighterDraft';

describe('fighterValidation', () => {
  it('default loadout fills all body parts', () => {
    const grid = assembleFighterGrid(createDefaultLoadout());
    expect(isFighterReadyForBattle(grid)).toBe(true);
    expect(getIncompleteBodyParts(grid)).toEqual([]);
  });

  it('allows missing limbs when the connected core is viable', () => {
    const grid = emptyGrid();
    for (let y = 4; y <= 8; y += 1) {
      for (let x = 4; x <= 7; x += 1) grid[y][x] = 'wood';
    }
    expect(isBodyPartComplete(grid, 'legs')).toBe(false);
    expect(getIncompleteBodyParts(grid)).toContain('legs');
    expect(isFighterReadyForBattle(grid)).toBe(true);
  });

  it('rejects disconnected pieces', () => {
    const grid = assembleFighterGrid(createDefaultLoadout());
    for (let y = 4; y <= 8; y += 1) grid[y][3] = null;
    expect(isFighterReadyForBattle(grid)).toBe(false);
    expect(formatIncompletePartsMessage(['arms'])).toContain('ядро');
  });
});
