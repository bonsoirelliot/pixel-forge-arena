import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getBossStars,
  isBossSelectable,
  isCampaignComplete,
  resolveSelectableBossIndex,
} from '@/core/bossStars';
import { getBossBriefSource } from '@/core/battle/bossBrief';
import {
  hasSeenBossIntro,
  loadProgress,
  markBossIntroSeen,
  recordBattleResult,
  resetAllProgress,
} from '@/core/progression';
import { ENEMY_ROSTER } from '@/data/battleRoster';

const storage = new Map<string, string>();

describe('campaign choices across consecutive rounds', () => {
  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    resetAllProgress();
  });

  it('unlocks one boss at a time, preserves rematches, and finishes on a varied five-boss run', () => {
    const first = recordBattleResult(0, true, { perfect: false, potionsUsed: 0 });
    expect(resolveSelectableBossIndex(first.state)).toBe(1);
    expect(isBossSelectable(first.state, 2)).toBe(false);

    const loss = recordBattleResult(1, false, { perfect: false, potionsUsed: 0 });
    expect(loss.state.bestEnemyIndex).toBe(0);
    expect(resolveSelectableBossIndex(loss.state)).toBe(1);

    const second = recordBattleResult(1, true, { perfect: true, potionsUsed: 0 });
    expect(resolveSelectableBossIndex(second.state)).toBe(2);
    expect(getBossStars(second.state, 1)).toBe(3);

    const rematch = recordBattleResult(0, true, { perfect: true, potionsUsed: 0 });
    expect(rematch.state.bestEnemyIndex).toBe(1);
    expect(resolveSelectableBossIndex(rematch.state, 0)).toBe(0);
    expect(resolveSelectableBossIndex(rematch.state)).toBe(2);

    const third = recordBattleResult(2, true, { perfect: false, potionsUsed: 0 });
    const fourth = recordBattleResult(3, true, { perfect: true, potionsUsed: 1 });
    const final = recordBattleResult(4, true, { perfect: true, potionsUsed: 0 });

    expect(third.state.bestEnemyIndex).toBe(2);
    expect(fourth.state.bestEnemyIndex).toBe(3);
    expect(final.state.bestEnemyIndex).toBe(ENEMY_ROSTER.length - 1);
    expect(isCampaignComplete(final.state)).toBe(true);
    expect(ENEMY_ROSTER.every((_, index) => isBossSelectable(final.state, index))).toBe(true);
    expect(final.state.bossStars?.slice(0, 5)).toEqual([3, 3, 1, 2, 3]);

    const roundProblems = ENEMY_ROSTER.map((_, index) => getBossBriefSource(index).variant);
    expect(roundProblems).toEqual(['baseline', 'brittle', 'porous', 'conductive', 'flammable']);
    expect(new Set(roundProblems).size).toBe(5);
  });

  it('persists one presentation-only intro marker per encountered boss', () => {
    expect(hasSeenBossIntro(loadProgress(), 1)).toBe(false);

    markBossIntroSeen(1);
    markBossIntroSeen(1);
    markBossIntroSeen(-1);

    const progress = loadProgress();
    expect(hasSeenBossIntro(progress, 1)).toBe(true);
    expect(progress.seenBossIntros).toEqual([1]);
  });
});
