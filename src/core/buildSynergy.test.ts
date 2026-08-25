import { describe, expect, it } from 'vitest';

import { deriveCharacterStats, getBuildStatTier } from '@/core/characterStats';
import { analyzeBuildSynergy } from '@/core/buildSynergy';
import { computeGridWeight } from '@/core/buildWeight';
import { assembleFighterGrid } from '@/core/fighterTemplate';
import { PixelObject } from '@/core/PixelObject';
import { BUILD_WEIGHT_LIMIT } from '@/core/progression';
import { createMaterialRegistry } from '@/data/loadRegistry';

describe('functional build engineering', () => {
  const materials = createMaterialRegistry();

  const effectiveStats = (loadout: Parameters<typeof assembleFighterGrid>[0]) => {
    const grid = assembleFighterGrid(loadout);
    const object = PixelObject.fromContent(grid, 16)!;
    const stats = deriveCharacterStats(object.snapshot(materials));
    const engineering = analyzeBuildSynergy(grid, materials);
    return {
      attack: stats.attackPower * engineering.attackMultiplier,
      defense: stats.totalHp * engineering.defenseMultiplier,
      pace: stats.mobility * engineering.mobilityMultiplier,
      weight: computeGridWeight(grid, materials),
    };
  };

  it('makes rubber legs faster than steel legs', () => {
    const rubber = analyzeBuildSynergy(
      assembleFighterGrid({ head: 'stone', torso: 'stone', arms: 'iron', legs: 'rubber' }), materials,
    );
    const steel = analyzeBuildSynergy(
      assembleFighterGrid({ head: 'stone', torso: 'stone', arms: 'iron', legs: 'steel' }), materials,
    );
    expect(rubber.mobilityMultiplier).toBeGreaterThan(steel.mobilityMultiplier);
  });

  it('makes strong arms hit harder than wood arms', () => {
    const iron = analyzeBuildSynergy(
      assembleFighterGrid({ head: 'wood', torso: 'wood', arms: 'iron', legs: 'wood' }), materials,
    );
    const wood = analyzeBuildSynergy(
      assembleFighterGrid({ head: 'wood', torso: 'wood', arms: 'wood', legs: 'wood' }), materials,
    );
    expect(iron.attackMultiplier).toBeGreaterThan(wood.attackMultiplier);
  });

  it('does not reward decorative material variety', () => {
    const grid = assembleFighterGrid({ head: 'wood', torso: 'wood', arms: 'wood', legs: 'wood' });
    const baseline = analyzeBuildSynergy(grid, materials);
    grid[0][4] = 'stone';
    grid[4][4] = 'iron';
    grid[9][4] = 'rubber';
    const decorated = analyzeBuildSynergy(grid, materials);
    expect(Math.abs(decorated.ratingPercent - baseline.ratingPercent)).toBeLessThan(5);
  });

  it('makes the same copper investment improve attack more on arms than torso', () => {
    const wood = effectiveStats({ head: 'wood', torso: 'wood', arms: 'wood', legs: 'wood' });
    const copperArms = effectiveStats({ head: 'wood', torso: 'wood', arms: 'copper', legs: 'wood' });
    const copperTorso = effectiveStats({ head: 'wood', torso: 'copper', arms: 'wood', legs: 'wood' });

    expect(copperArms.attack - wood.attack).toBeGreaterThan(copperTorso.attack - wood.attack);
  });

  it('makes durable material improve defense more on the torso than legs', () => {
    const steelTorso = effectiveStats({ head: 'wood', torso: 'steel', arms: 'wood', legs: 'wood' });
    const steelLegs = effectiveStats({ head: 'wood', torso: 'wood', arms: 'wood', legs: 'steel' });

    expect(steelTorso.defense).toBeGreaterThan(steelLegs.defense);
  });

  it('shows distinct strengths for representative legal builds', () => {
    const wood = effectiveStats({ head: 'wood', torso: 'wood', arms: 'wood', legs: 'wood' });
    const striker = effectiveStats({ head: 'wood', torso: 'wood', arms: 'steel', legs: 'wood' });
    const tank = effectiveStats({ head: 'steel', torso: 'steel', arms: 'wood', legs: 'wood' });
    const fast = effectiveStats({ head: 'wood', torso: 'wood', arms: 'wood', legs: 'rubber' });
    const balanced = effectiveStats({ head: 'stone', torso: 'stone', arms: 'copper', legs: 'rubber' });

    for (const build of [wood, striker, tank, fast, balanced]) {
      expect(build.weight).toBeLessThanOrEqual(BUILD_WEIGHT_LIMIT);
    }

    expect(getBuildStatTier('attack', wood.attack)).toBe(0);
    expect(getBuildStatTier('attack', tank.attack)).toBe(1);
    expect(getBuildStatTier('attack', striker.attack)).toBe(2);
    expect(getBuildStatTier('defense', wood.defense)).toBe(0);
    expect(getBuildStatTier('defense', striker.defense)).toBe(1);
    expect(getBuildStatTier('defense', tank.defense)).toBe(2);
    expect(getBuildStatTier('pace', tank.pace)).toBe(0);
    expect(getBuildStatTier('pace', wood.pace)).toBe(1);
    expect(getBuildStatTier('pace', fast.pace)).toBe(2);
    expect(getBuildStatTier('attack', balanced.attack)).toBe(2);
    expect(getBuildStatTier('pace', balanced.pace)).toBe(1);
  });
});
