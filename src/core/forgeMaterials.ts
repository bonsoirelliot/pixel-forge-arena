import type { MaterialForgeMeta, MaterialId } from '@/core/types';

import materialsData from '../../data/materials.json';

export interface ForgeMaterialRole {
  icon: string;
  label: string;
}

type MaterialsFile = { materials: { id: MaterialId; forge?: MaterialForgeMeta }[] };

const FORGE_ENTRIES = (materialsData as MaterialsFile).materials
  .filter((m) => m.forge?.paintable)
  .sort((a, b) => (a.forge!.shopPrice ?? 99) - (b.forge!.shopPrice ?? 99));

/** Materials the player can paint in the forge (from materials.json). */
export const FORGE_MATERIAL_IDS = FORGE_ENTRIES.map((m) => m.id) as readonly MaterialId[];

export type ForgeMaterialId = (typeof FORGE_MATERIAL_IDS)[number];

const ROLE_BY_ID = new Map<string, ForgeMaterialRole>(
  FORGE_ENTRIES.map((m) => [m.id, { icon: m.forge!.icon, label: m.forge!.roleLabel }]),
);

/** One-line role hint for palette / shop (kid-friendly). */
export const FORGE_MATERIAL_ROLES: Record<string, ForgeMaterialRole> = Object.fromEntries(
  ROLE_BY_ID,
);

export function isForgeMaterial(id: string): id is ForgeMaterialId {
  return (FORGE_MATERIAL_IDS as readonly string[]).includes(id);
}

export function getForgeRole(id: MaterialId): ForgeMaterialRole | undefined {
  return FORGE_MATERIAL_ROLES[id];
}
