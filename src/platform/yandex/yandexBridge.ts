import { canShowMidgameAd, setAdvertisementPaused, setPlatformPaused } from '@/platform/gameSession';

import type { YandexGamesGlobal, YandexRewardedCallbacks, YandexSdk } from '@/platform/yandex/types';

let ysdk: YandexSdk | null = null;
let sdkInitPromise: Promise<boolean> | null = null;
let readySignaled = false;
let readyRequested = false;
let gameplayActive = false;

let pauseListener: (() => void) | null = null;
let resumeListener: (() => void) | null = null;

export function isYandexSdkAvailable(): boolean {
  return ysdk !== null;
}

function getYaGames(): YandexGamesGlobal | undefined {
  if (typeof globalThis === 'undefined') {
    return undefined;
  }
  return (globalThis as unknown as Window).YaGames;
}

function getSdkBootstrapPromise(): Promise<YandexSdk> | undefined {
  if (typeof globalThis === 'undefined') {
    return undefined;
  }
  return (globalThis as unknown as Window).__ysdkInitPromise;
}

export async function initYandexSdk(): Promise<boolean> {
  if (ysdk) {
    return true;
  }
  if (!sdkInitPromise) {
    sdkInitPromise = (async () => {
      try {
        const bootstrapPromise = getSdkBootstrapPromise();
        if (bootstrapPromise) {
          ysdk = await bootstrapPromise;
        } else {
          const yaGames = getYaGames();
          if (!yaGames) {
            return false;
          }
          ysdk = await yaGames.init();
        }
        subscribePlatformPauseEvents();
        flushGameReady();
        return true;
      } catch (error) {
        console.warn('Yandex Games SDK initialization failed', error);
        ysdk = null;
        return false;
      }
    })();
  }
  return sdkInitPromise;
}

function subscribePlatformPauseEvents(): void {
  if (!ysdk) {
    return;
  }
  pauseListener = () => {
    setPlatformPaused(true);
  };
  resumeListener = () => {
    setPlatformPaused(false);
  };
  ysdk.on('game_api_pause', pauseListener);
  ysdk.on('game_api_resume', resumeListener);
}

export function signalGameReady(): void {
  readyRequested = true;
  flushGameReady();
}

function flushGameReady(): void {
  if (!readyRequested || readySignaled || !ysdk) {
    return;
  }
  readySignaled = true;
  ysdk?.features.LoadingAPI?.ready();
}

export function notifyGameplayStart(): void {
  if (gameplayActive) {
    return;
  }
  gameplayActive = true;
  ysdk?.features.GameplayAPI?.start();
}

export function notifyGameplayStop(): void {
  if (!gameplayActive) {
    return;
  }
  gameplayActive = false;
  ysdk?.features.GameplayAPI?.stop();
}

export function getYandexLanguage(): string | null {
  return ysdk?.environment.i18n.lang ?? null;
}

export function showFullscreenAdv(): Promise<boolean> {
  if (!ysdk || !canShowMidgameAd()) {
    return Promise.resolve(false);
  }
  const resumeGameplay = gameplayActive;
  notifyGameplayStop();
  return new Promise((resolve) => {
    ysdk?.adv.showFullscreenAdv({
      callbacks: {
        onOpen: () => {
          setAdvertisementPaused(true);
          notifyGameplayStop();
        },
        onClose: (wasShown) => {
          setAdvertisementPaused(false);
          if (resumeGameplay) {
            notifyGameplayStart();
          }
          resolve(wasShown);
        },
        onError: () => {
          setAdvertisementPaused(false);
          if (resumeGameplay) {
            notifyGameplayStart();
          }
          resolve(false);
        },
      },
    });
  });
}

export function showRewardedVideo(callbacks: {
  onRewarded: () => void;
}): Promise<boolean> {
  if (!ysdk || !canShowMidgameAd()) {
    return Promise.resolve(false);
  }
  const resumeGameplay = gameplayActive;
  let rewardGranted = false;
  notifyGameplayStop();
  return new Promise((resolve) => {
    const wrapped: YandexRewardedCallbacks = {
      onOpen: () => {
        setAdvertisementPaused(true);
        notifyGameplayStop();
      },
      onRewarded: () => {
        if (rewardGranted) {
          return;
        }
        rewardGranted = true;
        callbacks.onRewarded();
      },
      onClose: (wasShown) => {
        setAdvertisementPaused(false);
        if (resumeGameplay) {
          notifyGameplayStart();
        }
        resolve(wasShown);
      },
      onError: () => {
        setAdvertisementPaused(false);
        if (resumeGameplay) {
          notifyGameplayStart();
        }
        resolve(false);
      },
    };
    ysdk?.adv.showRewardedVideo({ callbacks: wrapped });
  });
}

/** Test-only reset. */
export function resetYandexBridgeForTests(): void {
  if (ysdk && pauseListener) {
    ysdk.off('game_api_pause', pauseListener);
  }
  if (ysdk && resumeListener) {
    ysdk.off('game_api_resume', resumeListener);
  }
  ysdk = null;
  sdkInitPromise = null;
  readySignaled = false;
  readyRequested = false;
  gameplayActive = false;
  pauseListener = null;
  resumeListener = null;
  setPlatformPaused(false);
  setAdvertisementPaused(false);
}
