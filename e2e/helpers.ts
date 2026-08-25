import { expect, type Page } from '@playwright/test';

export const PROGRESS_KEY = 'pfa.progress.v3';
export const DRAFT_KEY = 'pfa.fighterDraft.v2';

export interface ProgressFixture {
  coins: number;
  playerLevel: number;
  xp: number;
  ownedMaterials: string[];
  ownedCosmetics: string[];
  ownedPotions: Record<string, number>;
  bestEnemyIndex: number;
  onboardingStep: number;
  shopTutorialStep: number;
  shopUnlocked: boolean;
  stats: { totalWins: number; totalLosses: number; perfectWins: number };
  bossStars: number[];
}

export interface DraftFixture {
  grid: (string | null)[][];
  cosmetics: {
    eyes: string;
    mouth: string;
    hair: string;
    hairColor: number;
    outfit: string;
    shoes: string;
    accessory: string;
  };
  name: string;
  equippedPotions: (string | null)[];
}

export function createProgress(overrides: Partial<ProgressFixture> = {}): ProgressFixture {
  return {
    coins: 150,
    playerLevel: 1,
    xp: 0,
    ownedMaterials: ['wood'],
    ownedCosmetics: [
      'eyes:dots',
      'mouth:smile',
      'hair:spiky',
      'color:0',
      'outfit:none',
      'shoes:none',
      'accessory:none',
    ],
    ownedPotions: {},
    bestEnemyIndex: -1,
    onboardingStep: 3,
    shopTutorialStep: 0,
    shopUnlocked: true,
    stats: { totalWins: 0, totalLosses: 0, perfectWins: 0 },
    bossStars: [0, 0, 0, 0, 0],
    ...overrides,
  };
}

export function createGrid(material = 'wood'): (string | null)[][] {
  const grid: (string | null)[][] = Array.from({ length: 14 }, () =>
    Array.from({ length: 12 }, () => null),
  );
  const fillRect = (x0: number, x1: number, y0: number, y1: number): void => {
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        grid[y][x] = material;
      }
    }
  };
  fillRect(4, 7, 0, 2);
  grid[3][5] = material;
  grid[3][6] = material;
  fillRect(4, 7, 4, 8);
  fillRect(2, 3, 4, 8);
  fillRect(8, 9, 4, 8);
  fillRect(4, 5, 9, 13);
  fillRect(6, 7, 9, 13);
  return grid;
}

export function createDraft(asymmetric = false): DraftFixture {
  const grid = createGrid();
  if (asymmetric) {
    grid[5][2] = 'copper';
    grid[6][3] = 'stone';
  }
  return {
    grid,
    cosmetics: {
      eyes: 'dots',
      mouth: 'smile',
      hair: 'spiky',
      hairColor: 0x3b2a1a,
      outfit: 'none',
      shoes: 'none',
      accessory: 'none',
    },
    name: asymmetric ? 'Asymmetric' : 'Fighter',
    equippedPotions: [null, null],
  };
}

export async function installAppFixture(
  page: Page,
  options: {
    language?: 'ru' | 'en';
    progress?: ProgressFixture | null;
    draft?: DraftFixture | null;
  } = {},
): Promise<void> {
  const language = options.language ?? 'en';
  const entries: Record<string, string> = {};
  if (options.progress) {
    entries[PROGRESS_KEY] = JSON.stringify(options.progress);
  }
  if (options.draft) {
    entries[DRAFT_KEY] = JSON.stringify(options.draft);
  }

  await page.addInitScript(
    ({ seed, locale }) => {
      if (!localStorage.getItem('__pfa_e2e_seeded')) {
        localStorage.clear();
        Object.entries(seed).forEach(([key, value]) => localStorage.setItem(key, value));
        localStorage.setItem('__pfa_e2e_seeded', '1');
      }

      const listeners: Record<string, Array<() => void>> = {};
      const diagnostics = {
        calls: { fullscreen: 0, rewarded: 0, ready: 0, gameplayStart: 0, gameplayStop: 0 },
        events: [] as string[],
        emit(event: string) {
          diagnostics.events.push(event);
          listeners[event]?.forEach((listener) => listener());
        },
      };
      (window as typeof window & { __PFA_SDK__?: typeof diagnostics }).__PFA_SDK__ = diagnostics;

      window.YaGames = {
        init: async () => ({
          environment: { i18n: { lang: locale, tld: 'com' } },
          features: {
            LoadingAPI: { ready: () => { diagnostics.calls.ready += 1; } },
            GameplayAPI: {
              start: () => { diagnostics.calls.gameplayStart += 1; },
              stop: () => { diagnostics.calls.gameplayStop += 1; },
            },
          },
          adv: {
            showFullscreenAdv: ({ callbacks } = {}) => {
              diagnostics.calls.fullscreen += 1;
              callbacks?.onOpen?.();
              setTimeout(() => callbacks?.onClose?.(true), 20);
            },
            showRewardedVideo: ({ callbacks } = {}) => {
              diagnostics.calls.rewarded += 1;
              callbacks?.onOpen?.();
              setTimeout(() => {
                callbacks?.onRewarded?.();
                callbacks?.onRewarded?.();
                callbacks?.onClose?.(true);
              }, 20);
            },
          },
          on: (event, listener) => {
            listeners[event] ??= [];
            listeners[event].push(listener);
          },
          off: (event, listener) => {
            listeners[event] = (listeners[event] ?? []).filter((value) => value !== listener);
          },
        }),
      };
    },
    { seed: entries, locale: language },
  );
}

export async function openApp(page: Page): Promise<void> {
  await page.goto('/');
  await waitForScene(page, 'TitleScene');
}

export async function waitForScene(page: Page, sceneKey: string): Promise<void> {
  await page.waitForFunction(
    (key) => {
      const game = (window as typeof window & { __PFA_GAME__?: any }).__PFA_GAME__;
      return Boolean(game?.scene?.getScene(key)?.sys?.isActive?.());
    },
    sceneKey,
  );
}

export async function sceneTexts(page: Page, sceneKey?: string): Promise<string[]> {
  return page.evaluate((requestedScene) => {
    const game = (window as typeof window & { __PFA_GAME__?: any }).__PFA_GAME__;
    const scene = requestedScene
      ? game?.scene?.getScene(requestedScene)
      : game?.scene?.getScenes(true)?.at(-1);
    if (!scene) return [];
    const texts: string[] = [];
    const visit = (node: any, parentAlpha = 1, parentVisible = true): void => {
      const visible = parentVisible && node?.visible !== false;
      const alpha = parentAlpha * (typeof node?.alpha === 'number' ? node.alpha : 1);
      if (typeof node?.text === 'string' && visible && alpha > 0.01) {
        texts.push(node.text);
      }
      if (Array.isArray(node?.list)) {
        node.list.forEach((child: any) => visit(child, alpha, visible));
      }
    };
    scene.children.list.forEach(visit);
    return texts;
  }, sceneKey);
}

export async function waitForText(page: Page, text: string, sceneKey?: string): Promise<void> {
  await expect.poll(async () => (await sceneTexts(page, sceneKey)).some((value) => value.includes(text))).toBe(true);
}

export async function renderedTextCenter(
  page: Page,
  text: string,
  sceneKey?: string,
): Promise<{ x: number; y: number }> {
  return page.evaluate(
    ({ value, requestedScene }) => {
      const game = (window as typeof window & { __PFA_GAME__?: any }).__PFA_GAME__;
      const scene = requestedScene
        ? game?.scene?.getScene(requestedScene)
        : game?.scene?.getScenes(true)?.at(-1);
      const matches: Array<{ node: any; depth: number; exact: boolean }> = [];
      const visit = (
        node: any,
        parentDepth = 0,
        parentAlpha = 1,
        parentVisible = true,
      ): void => {
        const depth = parentDepth + (Number(node?.depth) || 0);
        const visible = parentVisible && node?.visible !== false;
        const alpha = parentAlpha * (typeof node?.alpha === 'number' ? node.alpha : 1);
        if (
          typeof node?.text === 'string' &&
          node.text.includes(value) &&
          visible &&
          alpha > 0.01
        ) {
          matches.push({ node, depth, exact: node.text === value });
        }
        if (Array.isArray(node?.list)) {
          node.list.forEach((child: any) => visit(child, depth, alpha, visible));
        }
      };
      scene?.children?.list?.forEach((node: any) => visit(node));
      matches.sort((a, b) => Number(b.exact) - Number(a.exact) || b.depth - a.depth);
      const match = matches[0]?.node;
      if (!match) throw new Error(`Rendered text not found: ${value}`);
      const bounds = match.getBounds();
      return { x: bounds.centerX, y: bounds.centerY };
    },
    { value: text, requestedScene: sceneKey },
  );
}

export async function clickGame(page: Page, x: number, y: number): Promise<void> {
  const point = await page.locator('canvas').evaluate(
    (canvas, gamePoint) => {
      const bounds = canvas.getBoundingClientRect();
      return {
        x: bounds.left + (gamePoint.x / 1280) * bounds.width,
        y: bounds.top + (gamePoint.y / 720) * bounds.height,
      };
    },
    { x, y },
  );
  await page.mouse.click(point.x, point.y);
}

export async function clickText(page: Page, text: string, sceneKey?: string): Promise<void> {
  let point: { x: number; y: number } | undefined;
  await expect.poll(async () => {
    try {
      point = await renderedTextCenter(page, text, sceneKey);
      return true;
    } catch {
      return false;
    }
  }).toBe(true);
  if (!point) {
    throw new Error(`Rendered text not available: ${text}`);
  }
  await clickGame(page, point.x, point.y);
}

export async function forceBattleResult(
  page: Page,
  won: boolean,
  perfect = false,
): Promise<void> {
  await waitForScene(page, 'BattleScene');
  await page.evaluate(() => {
    const game = (window as typeof window & { __PFA_GAME__?: any }).__PFA_GAME__;
    const scene = game.scene.getScene('BattleScene') as any;
    scene.time.timeScale = 20;
    scene.tweens.timeScale = 20;
  });
  await expect.poll(() => page.evaluate(() => {
    const game = (window as typeof window & { __PFA_GAME__?: any }).__PFA_GAME__;
    return Boolean((game.scene.getScene('BattleScene') as any).aiEnabled);
  })).toBe(true);
  await page.evaluate(
    ({ playerWon, perfectFight }) => {
      const game = (window as typeof window & { __PFA_GAME__?: any }).__PFA_GAME__;
      const scene = game.scene.getScene('BattleScene') as any;
      scene.beginEndSequence(playerWon);
      scene.battlePerfect = perfectFight;
    },
    { playerWon: won, perfectFight: perfect },
  );
  await waitForText(page, won ? 'VICTORY' : 'NOT THIS TIME', 'BattleScene');
  await page.evaluate(() => {
    const game = (window as typeof window & { __PFA_GAME__?: any }).__PFA_GAME__;
    const scene = game.scene.getScene('BattleScene') as any;
    scene.time.timeScale = 1;
    scene.tweens.timeScale = 1;
  });
}

export async function readProgress(page: Page): Promise<ProgressFixture> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), PROGRESS_KEY);
}

export async function readDraft(page: Page): Promise<DraftFixture> {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), DRAFT_KEY);
}

export async function enterForge(page: Page): Promise<void> {
  await clickText(page, 'Build a fighter', 'TitleScene');
  await waitForScene(page, 'ForgeScene');
}

export function captureBrowserDiagnostics(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    const line = `[console:${message.type()}] ${message.text()}`;
    console.log(line);
    if (message.type() === 'error') errors.push(line);
  });
  page.on('pageerror', (error) => errors.push(`[pageerror] ${error.message}`));
  return errors;
}
