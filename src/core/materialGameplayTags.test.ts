import { describe, expect, it } from 'vitest';

import { getMaterialGameplayTags } from '@/core/materialGameplayTags';
import { FORGE_MATERIAL_IDS } from '@/core/forgeMaterials';
import { ENEMY_ROSTER } from '@/data/battleRoster';
import { createMaterialRegistry } from '@/data/loadRegistry';
import { materialStrengthTag, materialWeaknessTag, setGameLocale } from '@/i18n';

const materials = createMaterialRegistry();

describe('material gameplay tags', () => {
  it('gives all 23 paintable materials an informative primary strength', () => {
    expect(FORGE_MATERIAL_IDS).toHaveLength(23);
    for (const id of FORGE_MATERIAL_IDS) {
      expect(getMaterialGameplayTags(materials, id).strength).toMatch(
        /^(elastic|durable|powerful|heavy|light|sturdy)$/,
      );
    }
  });

  it('derives representative strengths and boss weaknesses from registry properties', () => {
    expect(getMaterialGameplayTags(materials, 'rubber')).toEqual({
      strength: 'elastic',
      weakness: 'flammable',
    });
    expect(getMaterialGameplayTags(materials, 'steel')).toEqual({
      strength: 'durable',
      weakness: 'conductive',
    });
    expect(getMaterialGameplayTags(materials, 'gold').strength).toBe('heavy');
    expect(getMaterialGameplayTags(materials, 'stone')).toEqual({
      strength: 'powerful',
      weakness: 'brittle',
    });
    expect(getMaterialGameplayTags(materials, 'wood').weakness).toBe('porous');
    expect(getMaterialGameplayTags(materials, 'glass').weakness).toBe('brittle');
  });

  it('localizes every derived tag in Russian and English', () => {
    for (const locale of ['ru', 'en']) {
      setGameLocale(locale);
      for (const id of FORGE_MATERIAL_IDS) {
        const tags = getMaterialGameplayTags(materials, id);
        expect(materialStrengthTag(tags.strength).length).toBeGreaterThan(0);
        if (tags.weakness) {
          expect(materialWeaknessTag(tags.weakness).length).toBeGreaterThan(0);
        }
      }
    }
    setGameLocale('ru');
  });

  it('keeps unlock choices varied across five consecutive boss rewards', () => {
    const signaturesByRound = ENEMY_ROSTER.map((enemy) =>
      new Set(
        enemy.unlocks.map((id) => {
          const tags = getMaterialGameplayTags(materials, id);
          return `${tags.strength}:${tags.weakness ?? 'safe'}`;
        }),
      ),
    );

    expect(signaturesByRound.map((signatures) => signatures.size)).toEqual([3, 3, 3, 2, 4]);
  });
});
