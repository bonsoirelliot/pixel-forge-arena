import Phaser from 'phaser';

import type { MaterialRegistry } from '@/core/MaterialRegistry';
import { registerProceduralMaterialTextures, bakeMissingForgeTextures } from '@/render/generateMaterialTextures';
import { MATERIAL_TEXTURE_SIZE } from '@/render/materialTextureConfig';
import { copyTextureToSquare } from '@/render/textureBake';

export { MATERIAL_TEXTURE_SIZE };

interface ProceduralAssetSpec {
  kind: 'procedural';
}

interface ImageAssetSpec {
  kind: 'image';
  source: string;
  /** Multiply the neutral source by the material's gameplay color. */
  tint?: boolean;
}

export type MaterialAssetSpec = ProceduralAssetSpec | ImageAssetSpec;

export const MATERIAL_ASSETS: Record<string, MaterialAssetSpec> = {
  wood: { kind: 'image', source: 'tree-bark' },
  stone: { kind: 'image', source: 'stone-wall' },
  mud: { kind: 'image', source: 'mud' },
  iron: { kind: 'image', source: 'metal-plates' },
  bone: { kind: 'procedural' },
  gold: { kind: 'image', source: 'metal-plates', tint: true },
  lava: { kind: 'image', source: 'lava-6' },
  water: { kind: 'image', source: 'water-4' },
  charcoal: { kind: 'procedural' },
  hardened_stone: { kind: 'image', source: 'stone-wall', tint: true },
  rusted_iron: { kind: 'image', source: 'metal-plates', tint: true },
  heated_iron: { kind: 'image', source: 'metal-plates', tint: true },
  heated_gold: { kind: 'image', source: 'metal-plates', tint: true },
  ice: { kind: 'image', source: 'water-5' },
  honey: { kind: 'image', source: 'ground', tint: true },
  tnt: { kind: 'procedural' },
  copper: { kind: 'image', source: 'metal-plates', tint: true },
  bronze: { kind: 'image', source: 'metal-plates', tint: true },
  steel: { kind: 'image', source: 'metal-plates', tint: true },
  slate: { kind: 'image', source: 'stone-wall', tint: true },
  marble: { kind: 'image', source: 'stone-wall', tint: true },
  leather: { kind: 'image', source: 'flesh-3', tint: true },
  glass: { kind: 'image', source: 'water-5', tint: true },
  obsidian: { kind: 'image', source: 'stone-wall', tint: true },
  magnetite: { kind: 'image', source: 'metal-plates', tint: true },
  ember: { kind: 'image', source: 'lava-2' },
  frostglass: { kind: 'image', source: 'water-5', tint: true },
  sapphire: { kind: 'image', source: 'water-5', tint: true },
  coral: { kind: 'image', source: 'flesh-5', tint: true },
};

function destKey(materialId: string): string {
  return `mat_${materialId}`;
}

function sourceKey(source: string): string {
  return `mat_source_${source}`;
}

export function preloadMaterialAssets(scene: Phaser.Scene): void {
  const sources = new Set(
    Object.values(MATERIAL_ASSETS)
      .filter((asset): asset is ImageAssetSpec => asset.kind === 'image')
      .map((asset) => asset.source),
  );
  for (const source of sources) {
    const key = sourceKey(source);
    if (!scene.textures.exists(key)) {
      scene.load.image(key, `assets/material-sources/${source}.png`);
    }
  }
}

export function bakeMaterialAssets(scene: Phaser.Scene, registry?: MaterialRegistry): void {
  registerProceduralMaterialTextures(scene);
  if (registry) {
    for (const [materialId, asset] of Object.entries(MATERIAL_ASSETS)) {
      if (asset.kind !== 'image') {
        continue;
      }
      copyTextureToSquare(
        scene,
        sourceKey(asset.source),
        destKey(materialId),
        MATERIAL_TEXTURE_SIZE,
        asset.tint ? registry.getColor(materialId) : undefined,
      );
    }
    bakeMissingForgeTextures(scene, registry);
  }
}

export function materialTextureKey(materialId: string, frame = 0): string {
  if (materialId === 'target') {
    return `mat_${materialId}_${frame}`;
  }
  return destKey(materialId);
}

export const ANIMATED_MATERIAL_IDS = ['target'];
