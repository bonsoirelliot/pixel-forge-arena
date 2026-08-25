import { beforeEach, describe, expect, it, vi } from 'vitest';

import { totalVisibleCoinReward, visibleCoinRewardComponents } from '@/core/battle/rewardBreakdown';
import { recordBattleResult, resetAllProgress } from '@/core/progression';

const storage = new Map<string, string>();

describe('transparent battle rewards across consecutive rounds', () => {
  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    resetAllProgress();
  });

  it('shows only granted components and never repeats first-time bonuses', () => {
    const firstWin = recordBattleResult(0, true, { perfect: false, potionsUsed: 0 });
    expect(visibleCoinRewardComponents(firstWin.reward.breakdown).map((row) => row.kind)).toEqual([
      'battle',
      'firstShop',
      'newStars',
    ]);
    expect(totalVisibleCoinReward(firstWin.reward.breakdown)).toBe(firstWin.reward.coins);
    expect(firstWin.stars.newBest).toBe(1);

    const improvedRematch = recordBattleResult(0, true, { perfect: true, potionsUsed: 0 });
    expect(visibleCoinRewardComponents(improvedRematch.reward.breakdown).map((row) => row.kind)).toEqual([
      'battle',
      'perfect',
      'newStars',
    ]);
    expect(totalVisibleCoinReward(improvedRematch.reward.breakdown)).toBe(improvedRematch.reward.coins);
    expect(improvedRematch.stars.newBest).toBe(3);

    const repeatedPerfect = recordBattleResult(0, true, { perfect: true, potionsUsed: 0 });
    expect(visibleCoinRewardComponents(repeatedPerfect.reward.breakdown).map((row) => row.kind)).toEqual([
      'battle',
      'perfect',
    ]);
    expect(repeatedPerfect.stars.bonusCoins).toBe(0);
    expect(totalVisibleCoinReward(repeatedPerfect.reward.breakdown)).toBe(repeatedPerfect.reward.coins);

    const loss = recordBattleResult(0, false, { perfect: false, potionsUsed: 0 });
    expect(visibleCoinRewardComponents(loss.reward.breakdown)).toEqual([
      { kind: 'battle', coins: loss.reward.coins },
    ]);
    expect(loss.stars.starsEarned).toBe(0);
  });
});
