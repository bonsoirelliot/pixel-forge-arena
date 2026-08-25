import Phaser from 'phaser';

import { createGameConfig } from '@/config/gameConfig';
import { setGameLocale } from '@/i18n';
import { bootstrapPlatform } from '@/platform/platformBootstrap';
import { getYandexLanguage, initYandexSdk } from '@/platform/yandex/yandexBridge';

async function startGame(): Promise<void> {
  // The title scene may call LoadingAPI.ready immediately, so SDK initialization
  // must finish before Phaser starts its first scene.
  await initYandexSdk();
  setGameLocale(getYandexLanguage());
  const game = new Phaser.Game(createGameConfig());
  if (import.meta.env.DEV) {
    (globalThis as typeof globalThis & { __PFA_GAME__?: Phaser.Game }).__PFA_GAME__ = game;
  }
  await bootstrapPlatform(game);
}

void startGame();
