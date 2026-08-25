import { expect, test, type Page } from '@playwright/test';

import {
  captureBrowserDiagnostics,
  clickGame,
  clickText,
  createDraft,
  createProgress,
  DRAFT_KEY,
  enterForge,
  forceBattleResult,
  installAppFixture,
  openApp,
  PROGRESS_KEY,
  readDraft,
  readProgress,
  renderedTextCenter,
  sceneTexts,
  waitForScene,
  waitForText,
} from './helpers';

const browserErrors = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  browserErrors.set(page, captureBrowserDiagnostics(page));
});

test.afterEach(async ({ page }, testInfo) => {
  const errors = browserErrors.get(page) ?? [];
  await testInfo.attach('browser-errors', {
    body: errors.length > 0 ? errors.join('\n') : 'No browser errors.',
    contentType: 'text/plain',
  });
  expect(errors).toEqual([]);
});

async function closeShop(page: Page): Promise<void> {
  await waitForText(page, 'Materials', 'ForgeScene');
  await clickText(page, '✕', 'ForgeScene');
}

async function openBossMapAndFight(page: Page, enemyIndex: number): Promise<void> {
  await clickText(page, 'Boss map', 'ForgeScene');
  await waitForText(page, 'Mastery campaign', 'ForgeScene');
  await page.waitForTimeout(350);
  await clickGame(page, 640, 234 + enemyIndex * 72);
  await clickText(page, 'Battle →', 'ForgeScene');
  await waitForScene(page, 'BattleScene');
}

async function returnFromResult(page: Page, finalBoss = false): Promise<void> {
  await clickText(page, finalBoss ? 'View boss map' : 'Improve fighter', 'BattleScene');
  await waitForScene(page, 'ForgeScene');
  if (!finalBoss) {
    await closeShop(page);
  }
}

async function waitForBattleActive(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => {
    const scene = (window as any).__PFA_GAME__.scene.getScene('BattleScene');
    return Boolean(scene.aiEnabled);
  })).toBe(true);
}

test('fresh onboarding reaches the first reward and completes the guided Copper lesson', async ({ page }) => {
  await installAppFixture(page, { language: 'en', progress: null, draft: null });
  await openApp(page);
  expect(await page.evaluate((key) => localStorage.getItem(key), PROGRESS_KEY)).toBeNull();

  await enterForge(page);
  await clickText(page, 'Wood', 'ForgeScene');
  await expect.poll(async () => (await readProgress(page)).onboardingStep).toBe(1);

  for (const [x, y] of [[4, 5], [7, 7], [5, 10]] as const) {
    await clickGame(page, 520 + x * 20 + 10, 200 + y * 20 + 10);
  }
  await expect.poll(async () => (await readProgress(page)).onboardingStep).toBe(2);

  await clickText(page, 'Watch battle! →', 'ForgeScene');
  await forceBattleResult(page, true, false);
  const resultTexts = await sceneTexts(page, 'BattleScene');
  expect(resultTexts.some((text) => text.includes('REWARD'))).toBe(true);
  expect(resultTexts.some((text) => text.includes('Total'))).toBe(true);
  expect((await readProgress(page)).shopTutorialStep).toBe(1);

  await clickText(page, 'Improve fighter', 'BattleScene');
  await waitForScene(page, 'ForgeScene');
  await waitForText(page, 'Copper', 'ForgeScene');
  const copper = await renderedTextCenter(page, 'Copper', 'ForgeScene');
  await clickGame(page, 876, copper.y);
  await expect.poll(async () => (await readProgress(page)).shopTutorialStep).toBe(2);
  expect((await readProgress(page)).ownedMaterials).toContain('copper');

  for (const [x, y] of [[2, 5], [3, 5], [2, 6], [3, 6]] as const) {
    await clickGame(page, 520 + x * 20 + 10, 200 + y * 20 + 10);
  }
  await expect.poll(async () => (await readProgress(page)).shopTutorialStep).toBe(3);
  await clickGame(page, 1094, 330);
  await expect.poll(async () => (await readProgress(page)).shopTutorialStep).toBe(0);
});

test('loss and win both return the exact tested build through consecutive rounds', async ({ page }) => {
  const draft = createDraft(true);
  await installAppFixture(page, {
    language: 'en',
    progress: createProgress({
      ownedMaterials: ['wood', 'copper', 'stone'],
      bestEnemyIndex: 0,
      bossStars: [1, 0, 0, 0, 0],
    }),
    draft,
  });
  await openApp(page);
  await enterForge(page);
  const baseline = await readDraft(page);

  await clickText(page, 'Battle →', 'ForgeScene');
  await waitForScene(page, 'BattleScene');
  await page.waitForTimeout(700);
  expect(await sceneTexts(page, 'BattleScene')).not.toContain('Tap to skip');
  await waitForText(page, 'Tap to skip', 'BattleScene');
  await clickGame(page, 1100, 120);
  await clickGame(page, 1100, 120);
  await waitForBattleActive(page);
  await forceBattleResult(page, false);
  const defeatTexts = await sceneTexts(page, 'BattleScene');
  expect(defeatTexts.filter((text) => /brittle materials|kept \d+%|lighter|reinforce|close|left/i.test(text))).toHaveLength(1);
  await clickText(page, 'Improve fighter', 'BattleScene');
  await waitForScene(page, 'ForgeScene');
  expect(await readDraft(page)).toEqual(baseline);
  expect((await readProgress(page)).seenBossIntros).toContain(1);

  await clickText(page, 'Battle →', 'ForgeScene');
  await expect.poll(() => page.evaluate(() => {
    const scene = (window as any).__PFA_GAME__.scene.getScene('BattleScene');
    return Boolean(scene.sys.isActive() && !scene.endSequenceStarted && !scene.aiEnabled);
  })).toBe(true);
  const rematchIntroStartedAt = await page.evaluate(() => performance.now());
  await waitForText(page, 'Tap to skip', 'BattleScene');
  await page.waitForFunction(
    () => Boolean((window as any).__PFA_GAME__.scene.getScene('BattleScene').aiEnabled),
    undefined,
    { polling: 50 },
  );
  const rematchIntroMs = await page.evaluate((startedAt) => performance.now() - startedAt, rematchIntroStartedAt);
  // Includes the restarted-scene handoff and browser polling overhead.
  expect(rematchIntroMs).toBeLessThan(3_500);
  await forceBattleResult(page, true, false);
  await clickText(page, 'Improve fighter', 'BattleScene');
  await waitForScene(page, 'ForgeScene');
  expect(await readDraft(page)).toEqual(baseline);

  await page.reload();
  await waitForScene(page, 'TitleScene');
  await enterForge(page);
  expect(await readDraft(page)).toEqual(baseline);
});

test('purchase synchronizes shop, forge, saved balance, and reload', async ({ page }) => {
  await installAppFixture(page, {
    language: 'en',
    progress: createProgress({ coins: 150 }),
    draft: createDraft(),
  });
  await openApp(page);
  await enterForge(page);
  await clickText(page, 'SHOP', 'ForgeScene');
  await waitForText(page, 'Slate', 'ForgeScene');
  const slate = await renderedTextCenter(page, 'Slate', 'ForgeScene');
  await clickGame(page, 876, slate.y);

  await expect.poll(async () => (await readProgress(page)).coins).toBe(115);
  const balances = (await sceneTexts(page, 'ForgeScene')).filter((text) => text === '115');
  expect(balances.length).toBeGreaterThanOrEqual(2);

  await page.reload();
  await waitForScene(page, 'TitleScene');
  expect((await readProgress(page)).coins).toBe(115);
  await enterForge(page);
  await expect.poll(async () => (
    await sceneTexts(page, 'ForgeScene')
  ).filter((text) => text === '115').length).toBeGreaterThanOrEqual(1);
});

test('campaign progression, star rematch, and completion survive six varied rounds', async ({ page }) => {
  test.setTimeout(90_000);
  await installAppFixture(page, {
    language: 'en',
    progress: createProgress({ coins: 500 }),
    draft: createDraft(),
  });
  await openApp(page);
  await enterForge(page);

  const rounds = [
    { boss: 0, perfect: false },
    { boss: 0, perfect: true },
    { boss: 1, perfect: false },
    { boss: 2, perfect: false },
    { boss: 3, perfect: false },
    { boss: 4, perfect: true },
  ];

  for (let round = 0; round < rounds.length; round += 1) {
    const current = rounds[round];
    await openBossMapAndFight(page, current.boss);
    await forceBattleResult(page, true, current.perfect);
    const progress = await readProgress(page);
    if (round === 0) {
      expect(progress.bestEnemyIndex).toBe(0);
      expect(progress.bossStars[0]).toBe(1);
    }
    if (round === 1) {
      expect(progress.bestEnemyIndex).toBe(0);
      expect(progress.bossStars[0]).toBe(3);
    }
    await returnFromResult(page, current.boss === 4);
  }

  const complete = await readProgress(page);
  expect(complete.bestEnemyIndex).toBe(4);
  expect(complete.bossStars).toEqual([3, 1, 1, 1, 3]);
  await waitForText(page, 'Campaign complete', 'ForgeScene');

  await page.reload();
  await waitForScene(page, 'TitleScene');
  expect((await readProgress(page)).bestEnemyIndex).toBe(4);
  expect((await readProgress(page)).bossStars).toEqual([3, 1, 1, 1, 3]);
});

test('platform pause, mute, fullscreen ad, and duplicate rewarded callbacks remain safe', async ({ page }) => {
  await installAppFixture(page, {
    language: 'en',
    progress: createProgress({ coins: 100, bestEnemyIndex: 0, bossStars: [1, 0, 0, 0, 0] }),
    draft: createDraft(),
  });
  await openApp(page);
  await enterForge(page);

  await page.evaluate(() => (window as any).__PFA_SDK__.emit('game_api_pause'));
  await expect.poll(() => page.evaluate(() => !(window as any).__PFA_GAME__.input.enabled)).toBe(true);
  await page.evaluate(() => (window as any).__PFA_SDK__.emit('game_api_resume'));
  await expect.poll(() => page.evaluate(() => (window as any).__PFA_GAME__.input.enabled)).toBe(true);

  await clickGame(page, 1236, 38);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('pfa.audio.v1') ?? '{}').muted)).toBe(true);

  await clickText(page, 'Battle →', 'ForgeScene');
  await forceBattleResult(page, false);
  await clickText(page, 'Improve fighter', 'BattleScene');
  await waitForScene(page, 'ForgeScene');
  expect(await page.evaluate(() => (window as any).__PFA_SDK__.calls.fullscreen)).toBe(1);

  await clickText(page, 'Battle →', 'ForgeScene');
  await forceBattleResult(page, true, false);
  const coinsBeforeRewarded = (await readProgress(page)).coins;
  const rewardLabel = (await sceneTexts(page, 'BattleScene')).find((text) => text.startsWith('Double the shown reward'));
  const shownReward = Number(rewardLabel?.match(/\+(\d+)/)?.[1]);
  expect(shownReward).toBeGreaterThan(0);
  await clickText(page, 'Double the shown reward', 'BattleScene');
  await expect.poll(async () => (await readProgress(page)).coins).toBe(coinsBeforeRewarded + shownReward);
  expect(await page.evaluate(() => (window as any).__PFA_SDK__.calls.rewarded)).toBe(1);
  await clickText(page, 'Improve fighter', 'BattleScene');
  await waitForScene(page, 'ForgeScene');
  expect(await page.evaluate(() => (window as any).__PFA_SDK__.calls.fullscreen)).toBe(1);

  await page.reload();
  await waitForScene(page, 'TitleScene');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pfa.audio.v1') ?? '{}').muted)).toBe(true);
});

for (const locale of [
  { language: 'ru' as const, title: 'Собрать бойца' },
  { language: 'en' as const, title: 'Build a fighter' },
]) {
  test(`${locale.language.toUpperCase()} launch renders localized first-run UI`, async ({ page }) => {
    await installAppFixture(page, { language: locale.language, progress: null, draft: null });
    await openApp(page);
    expect(await sceneTexts(page, 'TitleScene')).toContain(locale.title);
    expect(await page.locator('html').getAttribute('lang')).toBe(locale.language);
    expect(await page.evaluate((key) => localStorage.getItem(key), PROGRESS_KEY)).toBeNull();
  });
}

test('landscape remains playable while portrait blocks input and restores the same scene', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await installAppFixture(page, {
    language: 'en',
    progress: createProgress(),
    draft: createDraft(),
  });
  await openApp(page);
  await expect(page.locator('#orientation-lock')).toBeHidden();
  await enterForge(page);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#orientation-lock')).toBeVisible();
  await expect(page.locator('#game-container')).toHaveCSS('pointer-events', 'none');
  expect(await page.evaluate(() => (window as any).__PFA_GAME__.scene.getScene('ForgeScene').sys.isActive())).toBe(true);

  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('#orientation-lock')).toBeHidden();
  await expect.poll(() => page.evaluate(() => (window as any).__PFA_GAME__.input.enabled)).toBe(true);
  expect(await page.evaluate(() => (window as any).__PFA_GAME__.scene.getScene('ForgeScene').sys.isActive())).toBe(true);
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null').name, DRAFT_KEY)).toBe('Fighter');
});
