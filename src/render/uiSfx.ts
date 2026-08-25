import {
  playUiClick as playClick,
  playUiForgeErase,
  playUiForgePaint,
  playShopPurchase as playShopPurchaseSfx,
  unlockGameAudio,
} from '@/render/gameAudio';

export { unlockGameAudio as unlockUiSfx };

export function playForgePaint(): void {
  playUiForgePaint();
}

export function playForgeErase(): void {
  playUiForgeErase();
}

export function playUiClick(): void {
  playClick();
}

export function playShopPurchase(): void {
  playShopPurchaseSfx();
}
