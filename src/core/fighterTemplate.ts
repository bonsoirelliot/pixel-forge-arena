import type { MaterialId, PixelGrid } from '@/core/types';

export type BodyPartId = 'head' | 'torso' | 'arms' | 'legs';

export interface BodyPartDef {
  id: BodyPartId;
  name: string;
  /** Grid cells [x, y] that belong to this part. */
  cells: [number, number][];
  /** Sensible default material when the forge starts. */
  defaultMaterial: MaterialId;
  /** Short gameplay hint shown in the UI. */
  hint: string;
}

export const FIGHTER_GRID_WIDTH = 12;
export const FIGHTER_GRID_HEIGHT = 14;

/** Top-of-head cells where eyes, mouth and hair are drawn (rows 0–2). */
export const HEAD_FACE_CELLS: [number, number][] = rect(4, 7, 0, 2);

function rect(x0: number, x1: number, y0: number, y1: number): [number, number][] {
  const cells: [number, number][] = [];
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      cells.push([x, y]);
    }
  }
  return cells;
}

/**
 * Fixed humanoid silhouette. The player skins each part with a material
 * instead of free-drawing, which keeps builds clean and stats meaningful.
 */
export const BODY_PARTS: BodyPartDef[] = [
  {
    id: 'head',
    name: 'Голова',
    cells: [...rect(4, 7, 0, 2), [5, 3], [6, 3]],
    defaultMaterial: 'bone',
    hint: 'Уязвимое место. Прочный материал дольше держит удар.',
  },
  {
    id: 'torso',
    name: 'Торс',
    cells: rect(4, 7, 4, 8),
    defaultMaterial: 'wood',
    hint: 'Основная масса. Тяжёлый торс = сильнее удары, но медленнее.',
  },
  {
    id: 'arms',
    name: 'Руки',
    cells: [...rect(2, 3, 4, 8), ...rect(8, 9, 4, 8)],
    defaultMaterial: 'stone',
    hint: 'Ударная часть. Железо/камень бьют больнее, резина пружинит.',
  },
  {
    id: 'legs',
    name: 'Ноги',
    cells: [...rect(4, 5, 9, 13), ...rect(6, 7, 9, 13)],
    defaultMaterial: 'wood',
    hint: 'Опора. Резиновые ноги выше подпрыгивают, тяжёлые — устойчивее.',
  },
];

export type FighterLoadout = Record<BodyPartId, MaterialId>;

export function createDefaultLoadout(): FighterLoadout {
  return {
    head: 'wood',
    torso: 'wood',
    arms: 'wood',
    legs: 'wood',
  };
}

/** Assemble a pixel grid from a part → material loadout. */
export function assembleFighterGrid(loadout: FighterLoadout): PixelGrid {
  const grid: PixelGrid = Array.from({ length: FIGHTER_GRID_HEIGHT }, () =>
    Array.from({ length: FIGHTER_GRID_WIDTH }, () => null),
  );

  for (const part of BODY_PARTS) {
    const material = loadout[part.id];
    if (!material) {
      continue;
    }
    for (const [x, y] of part.cells) {
      if (y >= 0 && y < FIGHTER_GRID_HEIGHT && x >= 0 && x < FIGHTER_GRID_WIDTH) {
        grid[y][x] = material;
      }
    }
  }

  return grid;
}
