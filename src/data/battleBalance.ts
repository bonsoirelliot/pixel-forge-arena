import battleBalanceData from '../../data/battleBalance.json';

export interface BattleBalance {
  arenaFloorY: number;
  pixelSize: number;
  maxBattleMs: number;
  arenaMarginX: number;
  chaseForceBase: number;
  hopIntervalMs: number;
  attackIntervalMs: number;
  hopVxNear: number;
  hopVxFar: number;
  hopVy: number;
  battleGravityY: number;
  defaultGravityY: number;
  meleeDamageBase: number;
  meleeStrengthMul: number;
  meleeMassCap: number;
  meleeMassMul: number;
  onboardingEnemyDamageMulStep1: number;
  onboardingPlayerDamageMulStep1: number;
  outcomeEnemyHpFrac: number;
  outcomeTimeoutMs: number;
  perfectFightHpFrac: number;
  mobilityReferenceMass: number;
  mobilityMinFactor: number;
  mobilityMaxFactor: number;
  attackIntervalMinMs: number;
  attackIntervalMaxMs: number;
  hopIntervalMinMs: number;
  hopIntervalMaxMs: number;
  hopSpeedMinMul: number;
  hopSpeedMaxMul: number;
}

let cached: BattleBalance | null = null;

export function getBattleBalance(): BattleBalance {
  if (import.meta.hot) {
    return battleBalanceData as BattleBalance;
  }
  if (!cached) {
    cached = battleBalanceData as BattleBalance;
  }
  return cached;
}
