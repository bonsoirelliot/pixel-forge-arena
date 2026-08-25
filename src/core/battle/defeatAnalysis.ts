export type DefeatDiagnosis = 'counter' | 'damage' | 'tempo' | 'construction' | 'close';

export interface DefeatAnalysisInput {
  counterTriggered: boolean;
  enemyHealthFraction: number;
  playerMobility: number;
  enemyMobility: number;
  constructionRating: number;
}

const CLOSE_ENEMY_HEALTH_MAX = 0.3;
const LOW_DAMAGE_ENEMY_HEALTH_MIN = 0.6;
const SLOW_MOBILITY_RATIO = 0.82;
const FUNCTIONAL_CONSTRUCTION_RATING = 38;

/**
 * Select exactly one truthful next experiment after a defeat.
 *
 * Counter activation is authoritative. Otherwise the fight result is more
 * useful than a generic boss warning: acknowledge a close attempt first, then
 * diagnose low damage, a material tempo gap, or a structurally weak build.
 */
export function diagnoseDefeat(input: DefeatAnalysisInput): DefeatDiagnosis {
  if (input.counterTriggered) {
    return 'counter';
  }
  if (input.enemyHealthFraction <= CLOSE_ENEMY_HEALTH_MAX) {
    return 'close';
  }
  if (input.enemyHealthFraction >= LOW_DAMAGE_ENEMY_HEALTH_MIN) {
    return 'damage';
  }
  const mobilityRatio = input.enemyMobility > 0
    ? input.playerMobility / input.enemyMobility
    : 1;
  if (mobilityRatio < SLOW_MOBILITY_RATIO) {
    return 'tempo';
  }
  if (input.constructionRating < FUNCTIONAL_CONSTRUCTION_RATING) {
    return 'construction';
  }
  return 'close';
}
