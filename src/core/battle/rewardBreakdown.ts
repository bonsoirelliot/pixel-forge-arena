export type CoinRewardComponentKind = 'battle' | 'perfect' | 'firstShop' | 'newStars';

export interface CoinRewardBreakdown {
  battle: number;
  perfect: number;
  firstShop: number;
  newStars: number;
}

export interface VisibleCoinRewardComponent {
  kind: CoinRewardComponentKind;
  coins: number;
}

export function createCoinRewardBreakdown(params: CoinRewardBreakdown): CoinRewardBreakdown {
  return {
    battle: Math.max(0, Math.trunc(params.battle)),
    perfect: Math.max(0, Math.trunc(params.perfect)),
    firstShop: Math.max(0, Math.trunc(params.firstShop)),
    newStars: Math.max(0, Math.trunc(params.newStars)),
  };
}

/** The result modal and granted total use this same ordered component list. */
export function visibleCoinRewardComponents(
  breakdown: CoinRewardBreakdown,
): VisibleCoinRewardComponent[] {
  const rows: VisibleCoinRewardComponent[] = [
    { kind: 'battle', coins: breakdown.battle },
    { kind: 'perfect', coins: breakdown.perfect },
    { kind: 'firstShop', coins: breakdown.firstShop },
    { kind: 'newStars', coins: breakdown.newStars },
  ];
  return rows.filter((row) => row.coins > 0);
}

export function totalVisibleCoinReward(breakdown: CoinRewardBreakdown): number {
  return visibleCoinRewardComponents(breakdown).reduce((sum, row) => sum + row.coins, 0);
}
