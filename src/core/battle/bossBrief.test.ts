import { describe, expect, it } from 'vitest';

import { getBossBriefSource, resolveBossSelection } from '@/core/battle/bossBrief';
import { ENEMY_ROSTER } from '@/data/battleRoster';

describe('next-boss brief', () => {
  it('keeps an explicit campaign or rematch selection as the launched boss', () => {
    expect(resolveBossSelection(1, 4)).toBe(1);
    expect(resolveBossSelection(3, 0)).toBe(3);
  });

  it('falls back safely when no explicit selection was supplied', () => {
    expect(resolveBossSelection(undefined, 2)).toBe(2);
    expect(resolveBossSelection(undefined, -10)).toBe(0);
    expect(resolveBossSelection(undefined, 99)).toBe(ENEMY_ROSTER.length - 1);
  });

  it('gives five consecutive rounds distinct existing build problems', () => {
    const briefs = ENEMY_ROSTER.map((_, index) => getBossBriefSource(index));

    expect(briefs.map((brief) => brief.enemyIndex)).toEqual([0, 1, 2, 3, 4]);
    expect(briefs.map((brief) => brief.variant)).toEqual([
      'baseline',
      'brittle',
      'porous',
      'conductive',
      'flammable',
    ]);
    expect(new Set(briefs.map((brief) => brief.variant)).size).toBe(5);
    expect(briefs.slice(1).every((brief) => brief.fallbackWarning.length > 0)).toBe(true);
  });
});
