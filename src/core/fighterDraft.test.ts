import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BUILD_SLOT_COUNT,
  clearFighterDraft,
  createDefaultDraft,
  loadFighterDraft,
  loadBuildSlots,
  saveBuildSlot,
} from '@/core/fighterDraft';

const storage = new Map<string, string>();

describe('fighter build slots', () => {
  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
  });

  it('stores an isolated copy of a build in the chosen slot', () => {
    const draft = createDefaultDraft();
    draft.name = 'Страж';
    draft.grid[0][0] = 'wood';
    saveBuildSlot(1, draft);
    draft.grid[0][0] = null;

    const slots = loadBuildSlots();
    expect(slots).toHaveLength(BUILD_SLOT_COUNT);
    expect(slots[1]?.name).toBe('Страж');
    expect(slots[1]?.grid[0][0]).not.toBeNull();
    expect(slots[0]).toBeNull();
  });

  it('clears slots together with the local fighter draft', () => {
    saveBuildSlot(0, createDefaultDraft());
    clearFighterDraft();
    expect(loadBuildSlots()).toEqual(Array.from({ length: BUILD_SLOT_COUNT }, () => null));
  });

  it('drops unknown material ids from a persisted draft without losing valid cells', () => {
    const draft = createDefaultDraft();
    draft.grid[0][4] = 'unknown_material' as never;
    draft.grid[0][5] = 'wood';
    storage.set('pfa.fighterDraft.v2', JSON.stringify(draft));

    const loaded = loadFighterDraft();
    expect(loaded?.grid[0][4]).toBeNull();
    expect(loaded?.grid[0][5]).toBe('wood');
  });
});
