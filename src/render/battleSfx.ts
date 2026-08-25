import {
  playBattleCheer,
  playBattleCoin,
  playBattleHit,
  playBattleHop,
  playBattleLose,
  playBattleSadSlump,
  playBattleWin,
  playPotionSfx,
  unlockGameAudio,
} from '@/render/gameAudio';

export { unlockGameAudio as unlockBattleSfx, playPotionSfx };

export function playHit(strength = 0.5, crit = false): void {
  playBattleHit(strength, crit);
}

export function playHop(): void {
  playBattleHop();
}

export function playCheer(): void {
  playBattleCheer();
}

export function playSadSlump(): void {
  playBattleSadSlump();
}

export function playWin(): void {
  playBattleWin();
}

export function playLose(): void {
  playBattleLose();
}

export function playCoin(): void {
  playBattleCoin();
}
