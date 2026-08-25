import type { MaterialForgeMeta, MaterialId } from '@/core/types';
import { listPotionIds, type PotionId } from '@/core/potions';

import materialsData from '../../data/materials.json';

type MaterialsFile = { materials: { id: MaterialId; forge?: MaterialForgeMeta }[] };

const forgeById = new Map<string, MaterialForgeMeta>(
  (materialsData as MaterialsFile).materials
    .filter((m) => m.forge?.paintable)
    .map((m) => [m.id, m.forge!]),
);

const SHOP_MATERIAL_ORDER = [...forgeById.entries()]
  .filter(([, forge]) => forge.shopPrice > 0)
  .sort((a, b) => a[1].shopPrice - b[1].shopPrice)
  .map(([id]) => id);

/** Coin price to permanently unlock a forge material. Wood is always free. */
export function getMaterialShopPrice(id: MaterialId): number {
  return forgeById.get(id)?.shopPrice ?? 99;
}

export function listShopMaterials(): MaterialId[] {
  return [...SHOP_MATERIAL_ORDER];
}

const POTION_SHOP_PRICES: Record<PotionId, number> = {
  heal: 30,
  rage: 35,
  stone_skin: 25,
};

/** Cosmetic unlock ids: `eyes:round`, `mouth:grin`, `hair:bowl`, `color:3` */
export const COSMETIC_SHOP_PRICES: Record<string, number> = {
  'eyes:round': 30,
  'eyes:angry': 40,
  'eyes:sleepy': 25,
  'mouth:neutral': 20,
  'mouth:grin': 35,
  'mouth:frown': 25,
  'hair:none': 15,
  'hair:bowl': 45,
  'hair:mohawk': 55,
  'hair:horns': 80,
  'color:1': 20,
  'color:2': 20,
  'color:3': 20,
  'color:4': 25,
  'color:5': 25,
  'color:6': 30,
  'color:7': 30,
  'outfit:tshirt': 35,
  'outfit:armor': 75,
  'outfit:cape': 90,
  'shoes:sneakers': 30,
  'shoes:boots': 55,
  'accessory:glasses': 35,
  'accessory:eyepatch': 45,
  'accessory:crown': 100,
};

export function getCosmeticShopPrice(id: string): number | null {
  return COSMETIC_SHOP_PRICES[id] ?? null;
}

export function listShopCosmetics(): string[] {
  const categoryOrder = ['outfit', 'shoes', 'accessory', 'hair', 'color', 'eyes', 'mouth'];
  return Object.keys(COSMETIC_SHOP_PRICES).sort((a, b) => {
    const aCategory = a.split(':')[0];
    const bCategory = b.split(':')[0];
    return categoryOrder.indexOf(aCategory) - categoryOrder.indexOf(bCategory);
  });
}

export function getPotionShopPrice(id: PotionId): number {
  return POTION_SHOP_PRICES[id];
}

export function listShopPotions(): PotionId[] {
  return listPotionIds();
}
