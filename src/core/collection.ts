import { FORGE_MATERIAL_IDS } from '@/core/forgeMaterials';
import type { ProgressState } from '@/core/progression';
import { t } from '@/i18n';
import { listShopCosmetics } from '@/core/shop';
import { STARTER_COSMETIC_IDS } from '@/render/faceCosmetics';

export interface CollectionStats {
  materialsOwned: number;
  materialsTotal: number;
  cosmeticsOwned: number;
  cosmeticsTotal: number;
}

export function getCollectionStats(state: ProgressState): CollectionStats {
  const materialsOwned = state.ownedMaterials.filter((id) =>
    (FORGE_MATERIAL_IDS as readonly string[]).includes(id),
  ).length;
  const cosmeticsTotal = new Set([...STARTER_COSMETIC_IDS, ...listShopCosmetics()]).size;
  const cosmeticsOwned = new Set(state.ownedCosmetics).size;

  return {
    materialsOwned,
    materialsTotal: FORGE_MATERIAL_IDS.length,
    cosmeticsOwned,
    cosmeticsTotal,
  };
}

export function formatCollectionLine(stats: CollectionStats): string {
  return `${(t('materialCount') as (owned: number, total: number) => string)(stats.materialsOwned, stats.materialsTotal)}  ·  ${(t('skinCount') as (owned: number, total: number) => string)(stats.cosmeticsOwned, stats.cosmeticsTotal)}`;
}
