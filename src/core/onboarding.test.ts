import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PixelObject } from '@/core/PixelObject';
import { analyzeBuildSynergy } from '@/core/buildSynergy';
import { computeGridWeight } from '@/core/buildWeight';
import { deriveCharacterStats } from '@/core/characterStats';
import { BODY_PARTS, assembleFighterGrid, createDefaultLoadout } from '@/core/fighterTemplate';
import {
  ONBOARDING_TARGET_CELLS,
  SHOP_TUTORIAL_TARGET_CELLS,
  advanceOnboardingStep,
  buyMaterial,
  getWeightLimit,
  getOnboardingPresetGrid,
  loadProgress,
  recordBattleResult,
  resetAllProgress,
  setShopTutorialStep,
} from '@/core/progression';
import { getDailyArenaModifier } from '@/core/dailyArena';
import { getMaterialShopPrice } from '@/core/shop';
import { createMaterialRegistry } from '@/data/loadRegistry';

const storage = new Map<string, string>();

describe('onboarding progression', () => {
  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
    });
    resetAllProgress();
  });

  it('completes onboarding on win', () => {
    const outcome = recordBattleResult(0, true);
    expect(outcome.state.onboardingStep).toBe(3);
    expect(outcome.state.shopUnlocked).toBe(true);
    expect(outcome.shopJustUnlocked).toBe(true);
    expect(outcome.state.shopTutorialStep).toBe(1);
  });

  it('completes onboarding on loss without blocking progress', () => {
    const outcome = recordBattleResult(0, false);
    expect(outcome.state.onboardingStep).toBe(3);
    expect(outcome.state.shopUnlocked).toBe(true);
    expect(outcome.reward.xp).toBeGreaterThan(0);
  });

  it('unlocks shop after the first onboarding battle', () => {
    const outcome = recordBattleResult(0, true);
    expect(outcome.state.onboardingStep).toBe(3);
    expect(outcome.state.shopUnlocked).toBe(true);
    expect(outcome.shopJustUnlocked).toBe(true);
  });

  it('starts new players at onboarding step 0', () => {
    const state = loadProgress();
    expect(state.onboardingStep).toBe(0);
    expect(state.shopUnlocked).toBe(false);
    expect(state.shopTutorialStep).toBe(0);
  });

  it('normalizes corrupt persisted progression into a playable finite state', () => {
    storage.set('pfa.progress.v3', JSON.stringify({
      coins: 'invalid',
      playerLevel: null,
      xp: 'invalid',
      ownedMaterials: ['unknown_material', 'copper'],
      bestEnemyIndex: 999,
      onboardingStep: 'invalid',
      shopTutorialStep: -50,
      shopUnlocked: 'yes',
      stats: { totalWins: 'invalid', totalLosses: -4, perfectWins: null },
      dailyStreak: 'invalid',
      dailyArenaStreak: 'invalid',
    }));

    const state = loadProgress();
    expect(state.coins).toBe(0);
    expect(state.playerLevel).toBe(1);
    expect(state.xp).toBe(0);
    expect(state.ownedMaterials).toEqual(['wood', 'copper']);
    expect(state.bestEnemyIndex).toBe(4);
    expect(state.onboardingStep).toBe(0);
    expect(state.shopTutorialStep).toBe(0);
    expect(state.shopUnlocked).toBe(false);
    expect(state.stats).toEqual({ totalWins: 0, totalLosses: 0, perfectWins: 0 });
    expect(state.dailyStreak).toBe(0);
    expect(state.dailyArenaStreak).toBe(0);
  });

  it('continues with an affordable copper shop lesson and persists every step', () => {
    const outcome = recordBattleResult(0, false);
    expect(outcome.state.coins).toBeGreaterThanOrEqual(getMaterialShopPrice('copper'));
    expect(loadProgress().shopTutorialStep).toBe(1);
    expect(buyMaterial('copper')?.shopTutorialStep).toBe(2);
    expect(loadProgress().ownedMaterials).toContain('copper');
    expect(SHOP_TUTORIAL_TARGET_CELLS).toHaveLength(4);
    expect(setShopTutorialStep(3).shopTutorialStep).toBe(3);
    expect(setShopTutorialStep(0).shopTutorialStep).toBe(0);
  });

  it('places the copper lesson on one arm and increases the real attack value', () => {
    const armCells = new Set(
      BODY_PARTS.find((part) => part.id === 'arms')?.cells.map(([x, y]) => `${x},${y}`),
    );
    const targetColumns = new Set<number>();
    for (const [x, y] of SHOP_TUTORIAL_TARGET_CELLS) {
      expect(armCells.has(`${x},${y}`)).toBe(true);
      targetColumns.add(x);
    }
    expect(Math.max(...targetColumns) - Math.min(...targetColumns)).toBe(1);

    const materials = createMaterialRegistry();
    const baseline = assembleFighterGrid(createDefaultLoadout());
    const upgraded = baseline.map((row) => [...row]);
    for (const [x, y] of SHOP_TUTORIAL_TARGET_CELLS) {
      upgraded[y][x] = 'copper';
    }
    const attackFor = (grid: typeof baseline): number => {
      const object = PixelObject.fromContent(grid, 16)!;
      const attack = deriveCharacterStats(object.snapshot(materials)).attackPower;
      return attack * analyzeBuildSynergy(grid, materials).attackMultiplier;
    };
    expect(attackFor(upgraded)).toBeGreaterThan(attackFor(baseline));
    expect(computeGridWeight(upgraded, materials)).toBeLessThanOrEqual(
      getWeightLimit(loadProgress()),
    );
  });

  it('starts with three repair cells and advances through the forge lesson', () => {
    const grid = getOnboardingPresetGrid();
    expect(ONBOARDING_TARGET_CELLS).toHaveLength(3);
    for (const [x, y] of ONBOARDING_TARGET_CELLS) {
      expect(grid[y][x]).toBeNull();
    }

    expect(advanceOnboardingStep(1).onboardingStep).toBe(1);
    expect(advanceOnboardingStep(2).onboardingStep).toBe(2);
    expect(advanceOnboardingStep(1).onboardingStep).toBe(2);
  });

  it('rewards a consecutive daily-arena streak only once per date', () => {
    recordBattleResult(0, true);
    const dates = ['2026-07-13', '2026-07-14', '2026-07-15'];
    let outcome = recordBattleResult(0, true, {
      dailyArena: getDailyArenaModifier(new Date(2026, 6, 13)),
      dailyArenaDate: dates[0],
    });
    expect(outcome.dailyArenaStreak).toBe(1);

    outcome = recordBattleResult(0, true, {
      dailyArena: getDailyArenaModifier(new Date(2026, 6, 14)),
      dailyArenaDate: dates[1],
    });
    expect(outcome.dailyArenaStreak).toBe(2);

    outcome = recordBattleResult(0, true, {
      dailyArena: getDailyArenaModifier(new Date(2026, 6, 15)),
      dailyArenaDate: dates[2],
    });
    expect(outcome.dailyArenaStreak).toBe(3);
    expect(outcome.dailyArenaStreakBonus).toBe(30);

    const repeat = recordBattleResult(0, true, {
      dailyArena: getDailyArenaModifier(new Date(2026, 6, 15)),
      dailyArenaDate: dates[2],
    });
    expect(repeat.dailyArenaBonusCoins).toBe(0);
  });
});
