import { describe, expect, it } from 'vitest';

import {
  applyBossStars,
  bossLockReason,
  computeBattleStars,
  getBossStars,
  getTotalBossStars,
  isCampaignComplete,
  isBossSelectable,
  resolveSelectableBossIndex,
  shouldReturnToBossMap,
} from '@/core/bossStars';
import type { ProgressState } from '@/core/progression';

function baseState(): ProgressState {
  return {
    coins: 0,
    playerLevel: 5,
    xp: 0,
    ownedMaterials: ['wood'],
    ownedCosmetics: [],
    ownedPotions: {},
    bestEnemyIndex: 2,
    onboardingStep: 3,
    shopUnlocked: true,
    stats: { totalWins: 0, totalLosses: 0, perfectWins: 0 },
    bossStars: [1, 2, 0],
  };
}

describe('bossStars', () => {
  it('awards 1-3 stars from battle input', () => {
    expect(computeBattleStars({ won: false, perfect: true, potionsUsed: 0 })).toBe(0);
    expect(computeBattleStars({ won: true })).toBe(1);
    expect(computeBattleStars({ won: true, perfect: true })).toBe(2);
    expect(computeBattleStars({ won: true, perfect: true, potionsUsed: 0 })).toBe(3);
    expect(computeBattleStars({ won: true, perfect: true, potionsUsed: 1 })).toBe(2);
  });

  it('keeps best stars and grants first-time bonuses', () => {
    const state = baseState();
    const first = applyBossStars(state, 2, 3);
    expect(first.newBest).toBe(3);
    expect(first.bonusCoins).toBe(8 + 18 + 35);
    expect(getBossStars(state, 2)).toBe(3);

    const second = applyBossStars(state, 2, 1);
    expect(second.newBest).toBe(3);
    expect(second.bonusCoins).toBe(0);
    expect(getTotalBossStars(state)).toBe(6);
  });

  it('uses sequential campaign progress without a hidden player-level gate', () => {
    const state = baseState();
    state.playerLevel = 1;
    state.bestEnemyIndex = 2;

    expect(isBossSelectable(state, 0)).toBe(true);
    expect(isBossSelectable(state, 1)).toBe(true);
    expect(isBossSelectable(state, 2)).toBe(true);
    expect(isBossSelectable(state, 3)).toBe(true);
    expect(bossLockReason(state, 3)).toBeNull();
    expect(isBossSelectable(state, 4)).toBe(false);
    expect(bossLockReason(state, 4)).not.toBeNull();
  });

  it('sanitizes campaign choices to the next unbeaten boss or an unlocked rematch', () => {
    const state = baseState();
    state.bestEnemyIndex = 1;

    expect(resolveSelectableBossIndex(state)).toBe(2);
    expect(resolveSelectableBossIndex(state, 0)).toBe(0);
    expect(resolveSelectableBossIndex(state, 4)).toBe(2);
    expect(isBossSelectable(state, -1)).toBe(false);
    expect(isBossSelectable(state, 99)).toBe(false);
    expect(isCampaignComplete(state)).toBe(false);

    state.bestEnemyIndex = 4;
    expect(resolveSelectableBossIndex(state)).toBe(4);
    expect(isCampaignComplete(state)).toBe(true);
  });

  it('returns to the campaign map only after defeating the final boss', () => {
    expect(shouldReturnToBossMap(3, true)).toBe(false);
    expect(shouldReturnToBossMap(4, false)).toBe(false);
    expect(shouldReturnToBossMap(4, true)).toBe(true);
  });
});
