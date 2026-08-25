/** Minimal Yandex Games SDK surface used by this project. */

export interface YandexAdvCallbacks {
  onOpen?: () => void;
  onClose?: (wasShown: boolean) => void;
  onError?: (error: object) => void;
}

export interface YandexRewardedCallbacks extends YandexAdvCallbacks {
  onRewarded?: () => void;
}

export interface YandexAdvOptions<TCallbacks extends YandexAdvCallbacks = YandexAdvCallbacks> {
  callbacks?: TCallbacks;
}

export interface YandexAdv {
  showFullscreenAdv(options?: YandexAdvOptions): void;
  showRewardedVideo(options?: YandexAdvOptions<YandexRewardedCallbacks>): void;
}

export interface YandexLoadingApi {
  ready(): void;
}

export interface YandexGameplayApi {
  start(): void;
  stop(): void;
}

export interface YandexFeatures {
  LoadingAPI?: YandexLoadingApi;
  GameplayAPI?: YandexGameplayApi;
}

export interface YandexEnvironmentI18n {
  lang: string;
  tld: string;
}

export interface YandexEnvironment {
  i18n: YandexEnvironmentI18n;
}

export type YandexSdkEvent = 'game_api_pause' | 'game_api_resume';

export interface YandexSdk {
  adv: YandexAdv;
  features: YandexFeatures;
  environment: YandexEnvironment;
  on(event: YandexSdkEvent, listener: () => void): void;
  off(event: YandexSdkEvent, listener: () => void): void;
}

export interface YandexGamesGlobal {
  init(options?: { signed?: boolean }): Promise<YandexSdk>;
}

declare global {
  interface Window {
    YaGames?: YandexGamesGlobal;
    /** Created by index.html so the SDK is loaded and initialized exactly once. */
    __ysdkInitPromise?: Promise<YandexSdk>;
  }
}

export {};
