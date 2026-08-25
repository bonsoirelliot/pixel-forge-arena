import type { BossMaterialFlag } from '@/core/battle/mobilityCombat';
import { ENEMY_ROSTER } from '@/data/battleRoster';

export type BossBriefVariant = BossMaterialFlag | 'baseline';

export interface BossBriefSource {
  enemyIndex: number;
  fallbackName: string;
  fallbackWarning: string;
  variant: BossBriefVariant;
}

/** Keep the forge brief and launched battle on one sanitized boss selection. */
export function resolveBossSelection(
  requestedIndex: number | undefined,
  fallbackIndex: number,
  rosterSize = ENEMY_ROSTER.length,
): number {
  if (rosterSize <= 0) {
    return 0;
  }
  const candidate = Number.isInteger(requestedIndex) ? requestedIndex as number : fallbackIndex;
  return Math.min(rosterSize - 1, Math.max(0, Math.trunc(candidate)));
}

/** Exposes only player-facing boss data; combat thresholds and multipliers remain hidden. */
export function getBossBriefSource(enemyIndex: number): BossBriefSource {
  const safeIndex = resolveBossSelection(enemyIndex, 0);
  const enemy = ENEMY_ROSTER[safeIndex] ?? ENEMY_ROSTER[0];
  if (!enemy) {
    return {
      enemyIndex: 0,
      fallbackName: '',
      fallbackWarning: '',
      variant: 'baseline',
    };
  }
  return {
    enemyIndex: safeIndex,
    fallbackName: enemy.name,
    fallbackWarning: enemy.countersPlayer?.hint ?? '',
    variant: enemy.countersPlayer?.materialFlag ?? 'baseline',
  };
}
