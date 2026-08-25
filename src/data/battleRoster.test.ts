import { describe, expect, it } from 'vitest';

import { ENEMY_ROSTER } from '@/data/battleRoster';
import { createMaterialRegistry } from '@/data/loadRegistry';

describe('battle roster cosmetics', () => {
  it('defines one complete live-battle appearance for every enemy', () => {
    expect(ENEMY_ROSTER).toHaveLength(5);
    for (const enemy of ENEMY_ROSTER) {
      expect(enemy.cosmetics).toMatchObject({
        eyes: expect.any(String),
        mouth: expect.any(String),
        hair: expect.any(String),
        hairColor: expect.any(Number),
        outfit: expect.any(String),
        shoes: expect.any(String),
        accessory: expect.any(String),
      });
    }
  });

  it('keeps Wooden Joe armored in both intro and live battle data', () => {
    expect(ENEMY_ROSTER[0].cosmetics.outfit).toBe('armor');
    expect(ENEMY_ROSTER[0].cosmetics.shoes).toBe('boots');
  });
});

describe('boss build problems', () => {
  const materials = createMaterialRegistry();

  it('keeps Wooden Joe neutral and gives every later boss a unique soft counter', () => {
    expect(ENEMY_ROSTER[0].countersPlayer).toBeUndefined();
    expect(ENEMY_ROSTER.every((enemy) => enemy.favorsPlayer === undefined)).toBe(true);
    expect(ENEMY_ROSTER.slice(1).map((enemy) => enemy.countersPlayer?.materialFlag)).toEqual([
      'brittle',
      'porous',
      'conductive',
      'flammable',
    ]);
  });

  it('provides several inexpensive material options against every rule', () => {
    for (const enemy of ENEMY_ROSTER.slice(1)) {
      const flag = enemy.countersPlayer!.materialFlag;
      const options = materials.getAll().filter((material) => {
        if (!material.forge?.paintable || material.forge.shopPrice > 60) return false;
        if (flag === 'brittle') return !materials.isBrittle(material.id);
        if (flag === 'porous') return !materials.isPorous(material.id);
        if (flag === 'conductive') return !materials.isConductive(material.id);
        if (flag === 'flammable') return !materials.isFlammable(material.id);
        return true;
      });
      expect(options.length).toBeGreaterThanOrEqual(2);
    }
  });
});
