import { describe, expect, it } from 'vitest';

import { diagnoseDefeat } from '@/core/battle/defeatAnalysis';
import { isBuildCounterTriggered } from '@/core/battle/mobilityCombat';
import { assembleFighterGrid } from '@/core/fighterTemplate';
import { PixelObject } from '@/core/PixelObject';
import { ENEMY_ROSTER } from '@/data/battleRoster';
import { createMaterialRegistry } from '@/data/loadRegistry';

describe('defeat analysis', () => {
  const materials = createMaterialRegistry();
  const boneGuardRule = ENEMY_ROSTER[1].countersPlayer!;
  const fighter = (material: 'wood' | 'stone') =>
    PixelObject.fromContent(assembleFighterGrid({
      head: material,
      torso: material,
      arms: material,
      legs: material,
    }), 16)!;

  it('reports a boss counter only when its configured threshold was crossed', () => {
    const safeBuildTriggered = isBuildCounterTriggered(fighter('wood'), materials, boneGuardRule);
    const brittleBuildTriggered = isBuildCounterTriggered(fighter('stone'), materials, boneGuardRule);

    expect(safeBuildTriggered).toBe(false);
    expect(brittleBuildTriggered).toBe(true);
    expect(diagnoseDefeat({
      counterTriggered: safeBuildTriggered,
      enemyHealthFraction: 0.7,
      playerMobility: 1,
      enemyMobility: 1,
      constructionRating: 50,
    })).toBe('damage');
    expect(diagnoseDefeat({
      counterTriggered: brittleBuildTriggered,
      enemyHealthFraction: 0.7,
      playerMobility: 1,
      enemyMobility: 1,
      constructionRating: 50,
    })).toBe('counter');
  });

  it('uses tempo advice only for a material mobility gap', () => {
    expect(diagnoseDefeat({
      counterTriggered: false,
      enemyHealthFraction: 0.45,
      playerMobility: 0.81,
      enemyMobility: 1,
      constructionRating: 55,
    })).toBe('tempo');
    expect(diagnoseDefeat({
      counterTriggered: false,
      enemyHealthFraction: 0.45,
      playerMobility: 0.83,
      enemyMobility: 1,
      constructionRating: 30,
    })).toBe('construction');
  });

  it('turns five consecutive, materially different losses into varied next decisions', () => {
    const rounds = [
      { counterTriggered: true, enemyHealthFraction: 0.8, playerMobility: 1, enemyMobility: 1, constructionRating: 50 },
      { counterTriggered: false, enemyHealthFraction: 0.72, playerMobility: 1, enemyMobility: 1, constructionRating: 50 },
      { counterTriggered: false, enemyHealthFraction: 0.48, playerMobility: 0.7, enemyMobility: 1, constructionRating: 50 },
      { counterTriggered: false, enemyHealthFraction: 0.48, playerMobility: 1, enemyMobility: 1, constructionRating: 30 },
      { counterTriggered: false, enemyHealthFraction: 0.22, playerMobility: 0.7, enemyMobility: 1, constructionRating: 30 },
    ] as const;

    expect(rounds.map(diagnoseDefeat)).toEqual([
      'counter',
      'damage',
      'tempo',
      'construction',
      'close',
    ]);
  });
});
