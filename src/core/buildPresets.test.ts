import { describe, expect, it } from 'vitest';

import { BUILD_PRESETS, missingPresetMaterials, presetMaterials } from '@/core/buildPresets';
import type { MaterialId } from '@/core/types';

describe('build presets', () => {
  it('keeps every preset as a complete four-part loadout', () => {
    for (const preset of BUILD_PRESETS) {
      expect(Object.keys(preset.loadout).sort()).toEqual(['arms', 'head', 'legs', 'torso']);
      expect(presetMaterials(preset).length).toBeGreaterThan(0);
    }
  });

  it('reports only materials that are still locked', () => {
    const spring = BUILD_PRESETS.find((preset) => preset.id === 'spring')!;
    const unlocked = new Set<MaterialId>(['wood', 'rubber']);
    expect(missingPresetMaterials(spring, unlocked)).toEqual(['bone']);
  });
});
