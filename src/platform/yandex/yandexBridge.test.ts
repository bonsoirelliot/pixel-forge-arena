import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  initYandexSdk,
  notifyGameplayStart,
  notifyGameplayStop,
  resetYandexBridgeForTests,
  showFullscreenAdv,
  showRewardedVideo,
  signalGameReady,
} from '@/platform/yandex/yandexBridge';

describe('yandexBridge', () => {
  afterEach(() => {
    resetYandexBridgeForTests();
    vi.unstubAllGlobals();
  });

  it('signalGameReady is a no-op without SDK', () => {
    expect(() => signalGameReady()).not.toThrow();
  });

  it('initYandexSdk returns false when YaGames is missing', async () => {
    await expect(initYandexSdk()).resolves.toBe(false);
  });

  it('awaits the shared bootstrap promise and initializes only once', async () => {
    const on = vi.fn();
    const sdk = {
      adv: { showFullscreenAdv: vi.fn(), showRewardedVideo: vi.fn() },
      features: {
        LoadingAPI: { ready: vi.fn() },
        GameplayAPI: { start: vi.fn(), stop: vi.fn() },
      },
      environment: { i18n: { lang: 'en-US', tld: 'com' } },
      on,
      off: vi.fn(),
    };
    const directInit = vi.fn();
    vi.stubGlobal('YaGames', { init: directInit });
    vi.stubGlobal('__ysdkInitPromise', Promise.resolve(sdk));

    await expect(Promise.all([initYandexSdk(), initYandexSdk()])).resolves.toEqual([true, true]);
    expect(directInit).not.toHaveBeenCalled();
    expect(on).toHaveBeenCalledTimes(2);
  });

  it('calls LoadingAPI.ready once after init', async () => {
    const ready = vi.fn();
    const start = vi.fn();
    const stop = vi.fn();
    vi.stubGlobal('YaGames', {
      init: vi.fn().mockResolvedValue({
        adv: {
          showFullscreenAdv: vi.fn(),
          showRewardedVideo: vi.fn(),
        },
        features: {
          LoadingAPI: { ready },
          GameplayAPI: { start, stop },
        },
        environment: { i18n: { lang: 'ru', tld: 'ru' } },
        on: vi.fn(),
        off: vi.fn(),
      }),
    });

    await expect(initYandexSdk()).resolves.toBe(true);
    signalGameReady();
    signalGameReady();
    expect(ready).toHaveBeenCalledTimes(1);
  });

  it('delivers a ready signal requested before SDK initialization', async () => {
    const ready = vi.fn();
    signalGameReady();
    vi.stubGlobal('YaGames', {
      init: vi.fn().mockResolvedValue({
        adv: { showFullscreenAdv: vi.fn(), showRewardedVideo: vi.fn() },
        features: { LoadingAPI: { ready }, GameplayAPI: { start: vi.fn(), stop: vi.fn() } },
        environment: { i18n: { lang: 'ru', tld: 'ru' } },
        on: vi.fn(),
        off: vi.fn(),
      }),
    });

    await initYandexSdk();
    expect(ready).toHaveBeenCalledTimes(1);
  });

  it('tracks gameplay start/stop via GameplayAPI', async () => {
    const start = vi.fn();
    const stop = vi.fn();
    vi.stubGlobal('YaGames', {
      init: vi.fn().mockResolvedValue({
        adv: {
          showFullscreenAdv: vi.fn(),
          showRewardedVideo: vi.fn(),
        },
        features: {
          LoadingAPI: { ready: vi.fn() },
          GameplayAPI: { start, stop },
        },
        environment: { i18n: { lang: 'ru', tld: 'ru' } },
        on: vi.fn(),
        off: vi.fn(),
      }),
    });

    await initYandexSdk();
    notifyGameplayStart();
    notifyGameplayStart();
    notifyGameplayStop();
    notifyGameplayStop();

    expect(start).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('resolves fullscreen advertising on close', async () => {
    const show = vi.fn((options) => options.callbacks.onClose(true));
    vi.stubGlobal('YaGames', {
      init: vi.fn().mockResolvedValue({
        adv: { showFullscreenAdv: show, showRewardedVideo: vi.fn() },
        features: { LoadingAPI: { ready: vi.fn() }, GameplayAPI: { start: vi.fn(), stop: vi.fn() } },
        environment: { i18n: { lang: 'ru', tld: 'ru' } },
        on: vi.fn(), off: vi.fn(),
      }),
    });
    await initYandexSdk();
    await expect(showFullscreenAdv()).resolves.toBe(true);
    expect(show).toHaveBeenCalledTimes(1);
    expect(show.mock.calls[0]?.[0]).toHaveProperty('callbacks.onClose');
  });

  it('grants rewarded callbacks only through onRewarded', async () => {
    const rewarded = vi.fn();
    const show = vi.fn((options) => {
      options.callbacks.onRewarded();
      options.callbacks.onRewarded();
      options.callbacks.onClose(true);
    });
    vi.stubGlobal('YaGames', {
      init: vi.fn().mockResolvedValue({
        adv: { showFullscreenAdv: vi.fn(), showRewardedVideo: show },
        features: { LoadingAPI: { ready: vi.fn() }, GameplayAPI: { start: vi.fn(), stop: vi.fn() } },
        environment: { i18n: { lang: 'ru', tld: 'ru' } },
        on: vi.fn(), off: vi.fn(),
      }),
    });
    await initYandexSdk();
    await expect(showRewardedVideo({ onRewarded: rewarded })).resolves.toBe(true);
    expect(rewarded).toHaveBeenCalledTimes(1);
    expect(show.mock.calls[0]?.[0]).toHaveProperty('callbacks.onRewarded');
  });

  it.each([
    ['close without reward', (callbacks: { onClose: (shown: boolean) => void }) => callbacks.onClose(false)],
    ['error', (callbacks: { onError: () => void }) => callbacks.onError()],
  ])('does not grant a rewarded-video payout on %s', async (_label, finish) => {
    const rewarded = vi.fn();
    const show = vi.fn((options) => finish(options.callbacks));
    vi.stubGlobal('YaGames', {
      init: vi.fn().mockResolvedValue({
        adv: { showFullscreenAdv: vi.fn(), showRewardedVideo: show },
        features: { LoadingAPI: { ready: vi.fn() }, GameplayAPI: { start: vi.fn(), stop: vi.fn() } },
        environment: { i18n: { lang: 'ru', tld: 'ru' } },
        on: vi.fn(), off: vi.fn(),
      }),
    });
    await initYandexSdk();

    await expect(showRewardedVideo({ onRewarded: rewarded })).resolves.toBe(false);
    expect(rewarded).not.toHaveBeenCalled();
  });
});
