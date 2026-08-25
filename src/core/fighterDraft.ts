import {
  FIGHTER_GRID_HEIGHT,
  FIGHTER_GRID_WIDTH,
  assembleFighterGrid,
  createDefaultLoadout,
} from '@/core/fighterTemplate';
import type { PotionId } from '@/core/potions';
import { MAX_POTION_SLOTS } from '@/core/potions';
import type { PixelGrid } from '@/core/types';
import { isForgeMaterial } from '@/core/forgeMaterials';
import { createDefaultCosmetics, type FaceCosmetics } from '@/render/faceCosmetics';

const DRAFT_KEY = 'pfa.fighterDraft.v2';
const LEGACY_DRAFT_KEY = 'pfa.fighterDraft.v1';
const BUILD_SLOTS_KEY = 'pfa.buildSlots.v1';
export const BUILD_SLOT_COUNT = 3;

export interface FighterDraft {
  grid: PixelGrid;
  cosmetics: FaceCosmetics;
  name: string;
  equippedPotions: (PotionId | null)[];
}

export interface FighterBuildSlot extends FighterDraft {
  slot: number;
  savedAt: number;
}

function emptyGrid(): PixelGrid {
  return Array.from({ length: FIGHTER_GRID_HEIGHT }, () =>
    Array.from({ length: FIGHTER_GRID_WIDTH }, () => null),
  );
}

function normalizeGrid(grid: unknown): PixelGrid | null {
  if (!Array.isArray(grid) || grid.length !== FIGHTER_GRID_HEIGHT) {
    return null;
  }
  if (!grid.every((row) => Array.isArray(row) && row.length === FIGHTER_GRID_WIDTH)) {
    return null;
  }
  return grid.map((row) =>
    row.map((cell: unknown) =>
      typeof cell === 'string' && isForgeMaterial(cell) ? cell : null,
    ),
  );
}

function normalizeEquippedPotions(raw: unknown): (PotionId | null)[] {
  const slots: (PotionId | null)[] = Array.from({ length: MAX_POTION_SLOTS }, () => null);
  if (!Array.isArray(raw)) {
    return slots;
  }
  for (let i = 0; i < MAX_POTION_SLOTS; i += 1) {
    const id = raw[i];
    if (id === 'heal' || id === 'rage' || id === 'stone_skin') {
      slots[i] = id;
    }
  }
  return slots;
}

export function createDefaultDraft(defaultName = 'Боец'): FighterDraft {
  return {
    grid: assembleFighterGrid(createDefaultLoadout()),
    cosmetics: createDefaultCosmetics(),
    name: defaultName,
    equippedPotions: Array.from({ length: MAX_POTION_SLOTS }, () => null),
  };
}

export function loadFighterDraft(defaultName = 'Боец'): FighterDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FighterDraft>;
      const grid = normalizeGrid(parsed.grid);
      if (!grid) {
        return null;
      }
      return {
        grid,
        cosmetics: { ...createDefaultCosmetics(), ...parsed.cosmetics },
        name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : defaultName,
        equippedPotions: normalizeEquippedPotions(parsed.equippedPotions),
      };
    }
    const legacy = localStorage.getItem(LEGACY_DRAFT_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy) as Partial<FighterDraft>;
      const grid = normalizeGrid(parsed.grid);
      if (!grid) {
        return null;
      }
      const migrated: FighterDraft = {
        grid,
        cosmetics: { ...createDefaultCosmetics(), ...parsed.cosmetics },
        name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : 'Боец',
        equippedPotions: Array.from({ length: MAX_POTION_SLOTS }, () => null),
      };
      saveFighterDraft(migrated);
      return migrated;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveFighterDraft(draft: FighterDraft): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // ignore
  }
}

export function clearFighterDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
    localStorage.removeItem(LEGACY_DRAFT_KEY);
    localStorage.removeItem(BUILD_SLOTS_KEY);
  } catch {
    // ignore
  }
}

function normalizeDraft(raw: Partial<FighterDraft>): FighterDraft | null {
  const grid = normalizeGrid(raw.grid);
  if (!grid) {
    return null;
  }
  return {
    grid,
    cosmetics: { ...createDefaultCosmetics(), ...raw.cosmetics },
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 14) : 'Боец',
    equippedPotions: normalizeEquippedPotions(raw.equippedPotions),
  };
}

export function loadBuildSlots(): (FighterBuildSlot | null)[] {
  const slots: (FighterBuildSlot | null)[] = Array.from({ length: BUILD_SLOT_COUNT }, () => null);
  try {
    const raw = localStorage.getItem(BUILD_SLOTS_KEY);
    if (!raw) {
      return slots;
    }
    const parsed = JSON.parse(raw) as unknown[];
    if (!Array.isArray(parsed)) {
      return slots;
    }
    for (let index = 0; index < BUILD_SLOT_COUNT; index += 1) {
      const candidate = parsed[index] as Partial<FighterBuildSlot> | null;
      if (!candidate) {
        continue;
      }
      const draft = normalizeDraft(candidate);
      if (draft) {
        slots[index] = { ...draft, slot: index, savedAt: Math.max(0, Number(candidate.savedAt) || 0) };
      }
    }
  } catch {
    // Storage unavailable or malformed.
  }
  return slots;
}

export function saveBuildSlot(slot: number, draft: FighterDraft): (FighterBuildSlot | null)[] {
  const index = Math.max(0, Math.min(BUILD_SLOT_COUNT - 1, Math.floor(slot)));
  const slots = loadBuildSlots();
  slots[index] = {
    ...normalizeDraft(draft)!,
    slot: index,
    savedAt: Date.now(),
  };
  try {
    localStorage.setItem(BUILD_SLOTS_KEY, JSON.stringify(slots));
  } catch {
    // Storage unavailable.
  }
  return slots;
}

/** Clone grid for safe mutation / scene handoff. */
export function cloneGrid(grid: PixelGrid): PixelGrid {
  return grid.map((row) => [...row]);
}

/** Drop equipped slots when inventory no longer has that potion. */
export function sanitizeEquippedPotions(
  equipped: (PotionId | null)[],
  countFor: (id: PotionId) => number,
): (PotionId | null)[] {
  return equipped.map((id) => (id && countFor(id) > 0 ? id : null));
}

/** Remove one potion id from equipped slots (after battle use). */
export function clearEquippedPotionId(
  equipped: (PotionId | null)[],
  id: PotionId,
): (PotionId | null)[] {
  let cleared = false;
  return equipped.map((slot) => {
    if (!cleared && slot === id) {
      cleared = true;
      return null;
    }
    return slot;
  });
}

/** Persist equipped potion change after consuming in battle. */
export function persistEquippedPotionAfterUse(id: PotionId, remainingCount: number): void {
  const draft = loadFighterDraft();
  if (!draft) {
    return;
  }
  const nextEquipped =
    remainingCount > 0 ? draft.equippedPotions : clearEquippedPotionId(draft.equippedPotions, id);
  if (nextEquipped.every((slot, i) => slot === draft.equippedPotions[i])) {
    return;
  }
  saveFighterDraft({ ...draft, equippedPotions: nextEquipped });
}

export { emptyGrid };
