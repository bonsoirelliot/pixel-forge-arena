import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearEquippedPotionId,
  createDefaultDraft,
  loadFighterDraft,
  persistEquippedPotionAfterUse,
  sanitizeEquippedPotions,
  saveFighterDraft,
} from '@/core/fighterDraft';
import { consumePotion, getPotionCount, loadProgress, saveProgress } from '@/core/progression';

const storage = new Map<string, string>();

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
});

describe('potion inventory', () => {
  it('consumePotion decrements owned count', () => {
    const state = loadProgress();
    state.ownedPotions.heal = 2;
    saveProgress(state);

    const after = consumePotion('heal');
    expect(after).not.toBeNull();
    expect(getPotionCount(loadProgress(), 'heal')).toBe(1);
  });

  it('consumePotion removes id when count hits zero', () => {
    const state = loadProgress();
    state.ownedPotions.heal = 1;
    saveProgress(state);

    consumePotion('heal');
    expect(getPotionCount(loadProgress(), 'heal')).toBe(0);
    expect(loadProgress().ownedPotions.heal).toBeUndefined();
  });

  it('sanitizeEquippedPotions clears slots without inventory', () => {
    const equipped = sanitizeEquippedPotions(['heal', null], () => 0);
    expect(equipped).toEqual([null, null]);
  });

  it('persistEquippedPotionAfterUse clears equipped slot at zero', () => {
    const draft = createDefaultDraft();
    draft.equippedPotions[0] = 'heal';
    saveFighterDraft(draft);

    persistEquippedPotionAfterUse('heal', 0);

    const loaded = loadFighterDraft();
    expect(loaded?.equippedPotions[0]).toBeNull();
  });

  it('clearEquippedPotionId removes first matching slot only', () => {
    const next = clearEquippedPotionId(['heal', 'heal'], 'heal');
    expect(next).toEqual([null, 'heal']);
  });
});
