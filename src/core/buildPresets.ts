import type { FighterLoadout } from '@/core/fighterTemplate';
import type { MaterialId } from '@/core/types';

export type BuildPresetId = 'rookie' | 'spring' | 'bastion' | 'breaker' | 'arcane';

export interface BuildPreset {
  id: BuildPresetId;
  loadout: FighterLoadout;
  accent: number;
}

export const BUILD_PRESETS: BuildPreset[] = [
  {
    id: 'rookie',
    loadout: { head: 'wood', torso: 'wood', arms: 'wood', legs: 'wood' },
    accent: 0x9a6a3a,
  },
  {
    id: 'spring',
    loadout: { head: 'bone', torso: 'wood', arms: 'rubber', legs: 'rubber' },
    accent: 0x4a9f69,
  },
  {
    id: 'bastion',
    loadout: { head: 'slate', torso: 'slate', arms: 'bone', legs: 'wood' },
    accent: 0x667582,
  },
  {
    id: 'breaker',
    loadout: { head: 'leather', torso: 'copper', arms: 'iron', legs: 'rubber' },
    accent: 0xc66b32,
  },
  {
    id: 'arcane',
    loadout: { head: 'amethyst', torso: 'obsidian', arms: 'sapphire', legs: 'steel' },
    accent: 0x7554c7,
  },
];

export function presetMaterials(preset: BuildPreset): MaterialId[] {
  return [...new Set(Object.values(preset.loadout))];
}

export function missingPresetMaterials(preset: BuildPreset, unlocked: Set<MaterialId>): MaterialId[] {
  return presetMaterials(preset).filter((id) => !unlocked.has(id));
}

