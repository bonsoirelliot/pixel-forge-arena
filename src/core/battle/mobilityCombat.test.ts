import { describe, expect, it } from 'vitest';

import {
  applyBuildCounterDamage,
  attackIntervalFor,
  fractionForBossFlag,
  hopIntervalFor,
  isBuildCounterTriggered,
  mobilityFactorFromMass,
} from '@/core/battle/mobilityCombat';
import { assembleFighterGrid, type FighterLoadout } from '@/core/fighterTemplate';
import { PixelObject } from '@/core/PixelObject';
import { getBattleBalance } from '@/data/battleBalance';
import { ENEMY_ROSTER } from '@/data/battleRoster';
import { createMaterialRegistry } from '@/data/loadRegistry';

describe('mobilityCombat', () => {
  const BB = getBattleBalance();
  const materials = createMaterialRegistry();

  const fighter = (loadout: FighterLoadout): PixelObject =>
    PixelObject.fromContent(assembleFighterGrid(loadout), BB.pixelSize)!;

  it('heavy mass gets lower mobility factor than light mass', () => {
    const light = mobilityFactorFromMass(0.2, BB);
    const heavy = mobilityFactorFromMass(2.5, BB);
    expect(light).toBeGreaterThan(heavy);
  });

  it('faster mobility shortens attack interval', () => {
    const fast = attackIntervalFor(1.4, BB);
    const slow = attackIntervalFor(0.6, BB);
    expect(fast).toBeLessThan(slow);
    expect(fast).toBeGreaterThanOrEqual(BB.attackIntervalMinMs);
    expect(slow).toBeLessThanOrEqual(BB.attackIntervalMaxMs);
  });

  it('faster mobility shortens hop interval', () => {
    const fast = hopIntervalFor(1.3, BB);
    const slow = hopIntervalFor(0.7, BB);
    expect(fast).toBeLessThan(slow);
  });

  it('supports conductive material share through the generic counter path', () => {
    const metalArms = fighter({ head: 'wood', torso: 'wood', arms: 'copper', legs: 'wood' });
    expect(fractionForBossFlag(metalArms, materials, 'conductive')).toBeGreaterThan(0.3);
  });

  it.each([
    {
      boss: 1,
      weak: { head: 'stone', torso: 'stone', arms: 'stone', legs: 'stone' },
      reasonable: { head: 'wood', torso: 'wood', arms: 'stone', legs: 'wood' },
      counter: { head: 'wood', torso: 'wood', arms: 'wood', legs: 'wood' },
    },
    {
      boss: 2,
      weak: { head: 'wood', torso: 'wood', arms: 'wood', legs: 'wood' },
      reasonable: { head: 'wood', torso: 'wood', arms: 'copper', legs: 'rubber' },
      counter: { head: 'copper', torso: 'copper', arms: 'copper', legs: 'copper' },
    },
    {
      boss: 3,
      weak: { head: 'copper', torso: 'copper', arms: 'copper', legs: 'copper' },
      reasonable: { head: 'wood', torso: 'wood', arms: 'copper', legs: 'wood' },
      counter: { head: 'stone', torso: 'stone', arms: 'stone', legs: 'stone' },
    },
    {
      boss: 4,
      weak: { head: 'wood', torso: 'wood', arms: 'wood', legs: 'wood' },
      reasonable: { head: 'copper', torso: 'copper', arms: 'wood', legs: 'wood' },
      counter: { head: 'copper', torso: 'copper', arms: 'copper', legs: 'copper' },
    },
  ] as const)('gives boss $boss a soft weak/mixed/counter curve', ({ boss, weak, reasonable, counter }) => {
    const rule = ENEMY_ROSTER[boss].countersPlayer!;
    const baseDamage = 10;
    const weakDamage = applyBuildCounterDamage(baseDamage, fighter(weak), materials, rule);
    const reasonableDamage = applyBuildCounterDamage(baseDamage, fighter(reasonable), materials, rule);
    const counterDamage = applyBuildCounterDamage(baseDamage, fighter(counter), materials, rule);

    expect(isBuildCounterTriggered(fighter(weak), materials, rule)).toBe(true);
    expect(isBuildCounterTriggered(fighter(reasonable), materials, rule)).toBe(true);
    expect(isBuildCounterTriggered(fighter(counter), materials, rule)).toBe(false);
    expect(weakDamage).toBeGreaterThan(reasonableDamage);
    expect(reasonableDamage).toBeGreaterThan(baseDamage);
    expect(reasonableDamage).toBeLessThan(baseDamage * 1.2);
    expect(counterDamage).toBe(baseDamage);
    expect(weakDamage).toBeLessThanOrEqual(baseDamage * 1.5);
  });
});
