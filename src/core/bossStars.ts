import type { ProgressState } from '@/core/progression';
import { ENEMY_ROSTER } from '@/data/battleRoster';
import { t } from '@/i18n';

export const MAX_BOSS_STARS = 3;

const STAR_FIRST_BONUS_COINS = [0, 8, 18, 35];

export interface BattleStarInput {
  won: boolean;
  perfect?: boolean;
  potionsUsed?: number;
}

export interface BossStarOutcome {
  starsEarned: number;
  previousBest: number;
  newBest: number;
  bonusCoins: number;
}

export function ensureBossStarsArray(state: ProgressState): number[] {
  const size = ENEMY_ROSTER.length;
  const current = state.bossStars ?? [];
  if (current.length >= size) {
    return [...current.slice(0, size)];
  }
  return [...current, ...Array.from({ length: size - current.length }, () => 0)];
}

export function getBossStars(state: ProgressState, enemyIndex: number): number {
  const stars = ensureBossStarsArray(state);
  return Math.max(0, Math.min(MAX_BOSS_STARS, stars[enemyIndex] ?? 0));
}

export function getTotalBossStars(state: ProgressState): number {
  return ensureBossStarsArray(state).reduce((sum, value) => sum + (value ?? 0), 0);
}

export function getMaxPossibleBossStars(): number {
  return ENEMY_ROSTER.length * MAX_BOSS_STARS;
}

export function computeBattleStars(input: BattleStarInput): number {
  if (!input.won) {
    return 0;
  }
  let stars = 1;
  if (input.perfect) {
    stars = 2;
  }
  if (input.perfect && input.potionsUsed === 0) {
    stars = 3;
  }
  return stars;
}

export function applyBossStars(
  state: ProgressState,
  enemyIndex: number,
  starsEarned: number,
): BossStarOutcome {
  const previousBest = getBossStars(state, enemyIndex);
  const newBest = Math.max(previousBest, starsEarned);
  const next = ensureBossStarsArray(state);
  next[enemyIndex] = newBest;
  state.bossStars = next;

  let bonusCoins = 0;
  for (let star = previousBest + 1; star <= newBest; star += 1) {
    bonusCoins += STAR_FIRST_BONUS_COINS[star] ?? 0;
  }
  if (bonusCoins > 0) {
    state.coins += bonusCoins;
  }

  return {
    starsEarned,
    previousBest,
    newBest,
    bonusCoins,
  };
}

export function isBossSelectable(state: ProgressState, enemyIndex: number): boolean {
  if (!Number.isInteger(enemyIndex) || enemyIndex < 0 || enemyIndex >= ENEMY_ROSTER.length) {
    return false;
  }
  if (state.onboardingStep < 3) {
    return enemyIndex === 0;
  }
  return enemyIndex <= state.bestEnemyIndex + 1;
}

/** Keep every campaign entry point on the next unbeaten boss or a valid rematch. */
export function resolveSelectableBossIndex(
  state: ProgressState,
  requestedIndex?: number,
): number {
  if (Number.isInteger(requestedIndex) && isBossSelectable(state, requestedIndex as number)) {
    return requestedIndex as number;
  }
  if (ENEMY_ROSTER.length === 0) {
    return 0;
  }
  if (state.onboardingStep < 3) {
    return 0;
  }
  return Math.min(Math.max(0, state.bestEnemyIndex + 1), ENEMY_ROSTER.length - 1);
}

export function isCampaignComplete(state: ProgressState): boolean {
  return ENEMY_ROSTER.length > 0 && state.bestEnemyIndex >= ENEMY_ROSTER.length - 1;
}

export function shouldReturnToBossMap(enemyIndex: number, won: boolean): boolean {
  return won && ENEMY_ROSTER.length > 0 && enemyIndex === ENEMY_ROSTER.length - 1;
}

export function bossLockReason(state: ProgressState, enemyIndex: number): string | null {
  if (isBossSelectable(state, enemyIndex)) {
    return null;
  }
  if (enemyIndex > state.bestEnemyIndex + 1) {
    return t('defeatPreviousBoss') as string;
  }
  return t('locked') as string;
}
