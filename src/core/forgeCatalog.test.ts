import { describe, expect, it } from 'vitest';

import { FORGE_MATERIAL_IDS } from '@/core/forgeMaterials';
import { getMaterialShopPrice, listShopMaterials } from '@/core/shop';
import { createMaterialRegistry } from '@/data/loadRegistry';

describe('forge catalog from materials.json', () => {
  it('registry and static forge list agree on paintable ids', () => {
    const registry = createMaterialRegistry();
    expect(registry.getPaintableForgeIds()).toEqual([...FORGE_MATERIAL_IDS]);
  });

  it('wood is free starter; shop excludes wood', () => {
    const registry = createMaterialRegistry();
    expect(registry.getForgeShopPrice('wood')).toBe(0);
    expect(registry.isForgeStarter('wood')).toBe(true);
    expect(listShopMaterials()).not.toContain('wood');
  });

  it('shop prices match registry', () => {
    for (const id of listShopMaterials()) {
      expect(getMaterialShopPrice(id)).toBe(createMaterialRegistry().getForgeShopPrice(id));
    }
  });
});
