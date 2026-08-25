import { describe, expect, it } from 'vitest';

import {
  dailyArenaDate,
  getDailyArenaModifier,
  getWeeklyArenaModifiers,
  weeklyArenaKey,
} from '@/core/dailyArena';

describe('daily arena', () => {
  it('is deterministic for a calendar day', () => {
    const date = new Date(2026, 6, 14);
    expect(dailyArenaDate(date)).toBe('2026-07-14');
    expect(getDailyArenaModifier(date)).toEqual(getDailyArenaModifier(date));
  });

  it('provides a material-sensitive hazard with a bonus', () => {
    const modifier = getDailyArenaModifier(new Date(2026, 6, 14));
    expect(modifier.rule.incomingDamageMul).toBeGreaterThan(1);
    expect(modifier.bonusCoins).toBeGreaterThan(0);
  });

  it('keeps two distinct weekly hazards for every day of the same week', () => {
    const monday = new Date(2026, 6, 13);
    const friday = new Date(2026, 6, 17);
    expect(weeklyArenaKey(monday)).toBe(weeklyArenaKey(friday));
    const modifiers = getWeeklyArenaModifiers(monday);
    expect(modifiers).toHaveLength(2);
    expect(new Set(modifiers.map((modifier) => modifier.id)).size).toBe(2);
  });
});
