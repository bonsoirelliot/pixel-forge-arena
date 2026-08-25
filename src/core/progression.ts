import type { MaterialId, PixelGrid } from '@/core/types';
import {
  createCoinRewardBreakdown,
  totalVisibleCoinReward,
  type CoinRewardBreakdown,
} from '@/core/battle/rewardBreakdown';
import { FORGE_MATERIAL_IDS, isForgeMaterial } from '@/core/forgeMaterials';
import { ENEMY_ROSTER } from '@/data/battleRoster';
import { createMaterialRegistry } from '@/data/loadRegistry';
import {
  getCosmeticShopPrice,
  getMaterialShopPrice,
  getPotionShopPrice,
  listShopCosmetics,
  listShopMaterials,
  listShopPotions,
} from '@/core/shop';
import { assembleFighterGrid, createDefaultLoadout } from '@/core/fighterTemplate';
import { clearFighterDraft, createDefaultDraft, saveFighterDraft } from '@/core/fighterDraft';
import { bumpDailyTask, ensureDailyTasksFresh, type DailyTaskId } from '@/core/dailyTasks';
import type { PotionId } from '@/core/potions';
import { potionLabel } from '@/core/potions';
import { materialName } from '@/i18n';
import type { DailyArenaModifier } from '@/core/dailyArena';
import { STARTER_COSMETIC_IDS } from '@/render/faceCosmetics';
import {
  applyBossStars,
  computeBattleStars,
  type BossStarOutcome,
} from '@/core/bossStars';

const STORAGE_KEY = 'pfa.progress.v3';
const LEGACY_V2_KEY = 'pfa.progress.v2';
const LEGACY_V1_KEY = 'pfa.progress.v1';

/** Onboarding: 0 = pick material, 1 = finish fighter, 2 = ready/first battle, 3 = done. */
export type OnboardingStep = 0 | 1 | 2 | 3;

/** Post-battle shop lesson: 0 = inactive/done, 1 = buy copper, 2 = paint, 3 = review stats. */
export type ShopTutorialStep = 0 | 1 | 2 | 3;

export interface ProgressState {
  coins: number;
  playerLevel: number;
  xp: number;
  ownedMaterials: MaterialId[];
  ownedCosmetics: string[];
  /** Potion id → count in inventory. */
  ownedPotions: Partial<Record<PotionId, number>>;
  bestEnemyIndex: number;
  onboardingStep: OnboardingStep;
  shopTutorialStep: ShopTutorialStep;
  shopUnlocked: boolean;
  stats: {
    totalWins: number;
    totalLosses: number;
    perfectWins: number;
  };
  /** Local calendar date YYYY-MM-DD of last daily bonus claim. */
  lastDailyClaim?: string;
  /** Consecutive daily login streak (1–7+). */
  dailyStreak?: number;
  /** Calendar date for today's daily tasks. */
  dailyTaskDate?: string;
  dailyTaskProgress?: Partial<Record<DailyTaskId, number>>;
  dailyTaskClaimed?: DailyTaskId[];
  /** Shop tabs the player has opened at least once. */
  shopTabsSeen?: ('cosmetics' | 'potions')[];
  /** Best mastery stars per boss index (0–3). */
  bossStars?: number[];
  /** Boss indexes whose full cinematic introduction has already been shown. */
  seenBossIntros?: number[];
  /** Date of the daily arena whose one-time bonus was already claimed. */
  lastDailyArenaReward?: string;
  /** Consecutive calendar days with a successful daily-arena run. */
  dailyArenaStreak?: number;
  /** Week key of the weekly-arena bonus already claimed. */
  lastWeeklyArenaReward?: string;
}

export const STARTER_MATERIALS: MaterialId[] = ['wood'];

export const ALL_FORGE_MATERIALS: MaterialId[] = [...FORGE_MATERIAL_IDS];

// A full steel silhouette weighs 1.591. The cap deliberately prevents the
// dominant "paint everything with steel" strategy.
export const BUILD_WEIGHT_LIMIT = 1.2;
const PERFECT_FIGHT_HP_FRAC = 0.85;
const PERFECT_COIN_BONUS = 1.2;
const XP_PER_WIN = 25;
const XP_PER_LOSS = 10;
const POTIONS_TAB_LEVEL = 2;
const FIRST_SHOP_BONUS_COINS = 45;
const DAILY_STREAK_REWARDS = [20, 25, 30, 40, 50, 65, 100];

function todayKey(): string {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

function yesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

function finalizeLoadedState(state: ProgressState): ProgressState {
  const prevDate = state.dailyTaskDate;
  ensureDailyTasksFresh(state);
  if (prevDate !== undefined && prevDate !== state.dailyTaskDate) {
    saveProgress(state);
  }
  return state;
}

function defaultState(): ProgressState {
  return {
    coins: 0,
    playerLevel: 1,
    xp: 0,
    ownedMaterials: [...STARTER_MATERIALS],
    ownedCosmetics: [...STARTER_COSMETIC_IDS],
    ownedPotions: {},
    bestEnemyIndex: -1,
    onboardingStep: 0,
    shopTutorialStep: 0,
    shopUnlocked: false,
    stats: { totalWins: 0, totalLosses: 0, perfectWins: 0 },
  };
}

function xpToNextLevel(level: number): number {
  return level * 50;
}

function applyLevelUps(state: ProgressState): void {
  while (state.xp >= xpToNextLevel(state.playerLevel)) {
    state.xp -= xpToNextLevel(state.playerLevel);
    state.playerLevel += 1;
  }
}

function unlocksFromBossIndex(index: number): MaterialId[] {
  return ENEMY_ROSTER[index]?.unlocks ?? [];
}

function migrateLegacyV1(raw: string): ProgressState | null {
  try {
    const parsed = JSON.parse(raw) as { wins?: number; bestEnemyIndex?: number };
    const wins = Math.max(0, Math.floor(parsed.wins ?? 0));
    let bestEnemyIndex = Math.max(-1, Math.floor(parsed.bestEnemyIndex ?? -1));
    if (bestEnemyIndex < 0 && wins > 0) {
      bestEnemyIndex = Math.min(wins - 1, ENEMY_ROSTER.length - 1);
    }
    return migrateFromV2({ wins, bestEnemyIndex });
  } catch {
    return null;
  }
}

function migrateFromV2(v2: { wins: number; bestEnemyIndex: number }): ProgressState {
  const owned = new Set<MaterialId>(STARTER_MATERIALS);
  for (let i = 0; i <= v2.bestEnemyIndex; i += 1) {
    for (const id of unlocksFromBossIndex(i)) {
      owned.add(id);
    }
  }
  return {
    coins: v2.wins * 30 + 50,
    playerLevel: Math.max(1, v2.wins + 1),
    xp: 0,
    ownedMaterials: [...owned],
    ownedCosmetics: [...STARTER_COSMETIC_IDS],
    ownedPotions: {},
    bestEnemyIndex: v2.bestEnemyIndex,
    onboardingStep: 3,
    shopTutorialStep: 0,
    shopUnlocked: true,
    stats: { totalWins: v2.wins, totalLosses: 0, perfectWins: 0 },
  };
}

export function loadProgress(): ProgressState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ProgressState>;
      return finalizeLoadedState(normalizeState(parsed));
    }
    const legacyV2 = localStorage.getItem(LEGACY_V2_KEY);
    if (legacyV2) {
      const parsed = JSON.parse(legacyV2) as { wins?: number; bestEnemyIndex?: number };
      const migrated = migrateFromV2({
        wins: Math.max(0, Math.floor(parsed.wins ?? 0)),
        bestEnemyIndex: Math.max(-1, Math.floor(parsed.bestEnemyIndex ?? -1)),
      });
      saveProgress(migrated);
      return finalizeLoadedState(migrated);
    }
    const legacyV1 = localStorage.getItem(LEGACY_V1_KEY);
    if (legacyV1) {
      const migrated = migrateLegacyV1(legacyV1);
      if (migrated) {
        saveProgress(migrated);
        return finalizeLoadedState(migrated);
      }
    }
    return finalizeLoadedState(defaultState());
  } catch {
    return finalizeLoadedState(defaultState());
  }
}

function normalizeInteger(raw: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.floor(value)));
}

function normalizeOnboardingStep(raw: unknown): OnboardingStep {
  return normalizeInteger(raw, 0, 0, 3) as OnboardingStep;
}

function normalizeShopTutorialStep(raw: unknown): ShopTutorialStep {
  return normalizeInteger(raw, 0, 0, 3) as ShopTutorialStep;
}

function normalizeState(parsed: Partial<ProgressState>): ProgressState {
  const onboarding = normalizeOnboardingStep(parsed.onboardingStep ?? 0);
  return {
    coins: normalizeInteger(parsed.coins, 0),
    playerLevel: normalizeInteger(parsed.playerLevel, 1, 1),
    xp: normalizeInteger(parsed.xp, 0),
    ownedMaterials: Array.isArray(parsed.ownedMaterials)
      ? [...new Set([
          ...STARTER_MATERIALS,
          ...parsed.ownedMaterials.filter(
            (id): id is MaterialId => typeof id === 'string' && isForgeMaterial(id),
          ),
        ])]
      : [...STARTER_MATERIALS],
    ownedCosmetics: Array.isArray(parsed.ownedCosmetics)
      ? [
          ...new Set([
            ...STARTER_COSMETIC_IDS,
            ...parsed.ownedCosmetics.filter((id): id is string => typeof id === 'string'),
          ]),
        ]
      : [...STARTER_COSMETIC_IDS],
    ownedPotions: normalizeOwnedPotions(parsed.ownedPotions),
    bestEnemyIndex: normalizeInteger(parsed.bestEnemyIndex, -1, -1, ENEMY_ROSTER.length - 1),
    onboardingStep: onboarding,
    shopTutorialStep: normalizeShopTutorialStep(parsed.shopTutorialStep ?? 0),
    shopUnlocked:
      typeof parsed.shopUnlocked === 'boolean' ? parsed.shopUnlocked : onboarding >= 3,
    stats: {
      totalWins: normalizeInteger(parsed.stats?.totalWins, 0),
      totalLosses: normalizeInteger(parsed.stats?.totalLosses, 0),
      perfectWins: normalizeInteger(parsed.stats?.perfectWins, 0),
    },
    lastDailyClaim:
      typeof parsed.lastDailyClaim === 'string' ? parsed.lastDailyClaim : undefined,
    dailyStreak: normalizeInteger(parsed.dailyStreak, 0),
    dailyTaskDate: typeof parsed.dailyTaskDate === 'string' ? parsed.dailyTaskDate : undefined,
    dailyTaskProgress:
      parsed.dailyTaskProgress && typeof parsed.dailyTaskProgress === 'object'
        ? { ...parsed.dailyTaskProgress }
        : {},
    dailyTaskClaimed: Array.isArray(parsed.dailyTaskClaimed)
      ? parsed.dailyTaskClaimed.filter((id): id is DailyTaskId =>
          id === 'win_battle' || id === 'paint_cells' || id === 'equip_potion',
        )
      : [],
    shopTabsSeen: Array.isArray(parsed.shopTabsSeen)
      ? parsed.shopTabsSeen.filter((id): id is 'cosmetics' | 'potions' =>
          id === 'cosmetics' || id === 'potions',
        )
      : [],
    bossStars: Array.isArray(parsed.bossStars)
      ? parsed.bossStars.map((value) => Math.max(0, Math.min(3, Math.floor(Number(value) || 0))))
      : [],
    seenBossIntros: Array.isArray(parsed.seenBossIntros)
      ? [...new Set(parsed.seenBossIntros
          .map((value) => Math.floor(Number(value)))
          .filter((value) => value >= 0 && value < ENEMY_ROSTER.length))]
      : [],
    lastDailyArenaReward:
      typeof parsed.lastDailyArenaReward === 'string' ? parsed.lastDailyArenaReward : undefined,
    dailyArenaStreak: normalizeInteger(parsed.dailyArenaStreak, 0),
    lastWeeklyArenaReward:
      typeof parsed.lastWeeklyArenaReward === 'string' ? parsed.lastWeeklyArenaReward : undefined,
  };
}

export function saveProgress(state: ProgressState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage unavailable.
  }
}

export function hasSeenBossIntro(state: ProgressState, enemyIndex: number): boolean {
  return state.seenBossIntros?.includes(enemyIndex) ?? false;
}

/** Presentation-only progress: subsequent attempts use the compact intro cadence. */
export function markBossIntroSeen(enemyIndex: number): ProgressState {
  const state = loadProgress();
  if (!Number.isInteger(enemyIndex) || enemyIndex < 0 || enemyIndex >= ENEMY_ROSTER.length) {
    return state;
  }
  const seen = new Set(state.seenBossIntros ?? []);
  if (!seen.has(enemyIndex)) {
    seen.add(enemyIndex);
    state.seenBossIntros = [...seen].sort((a, b) => a - b);
    saveProgress(state);
  }
  return state;
}

/** Move onboarding forward without allowing stale UI to move it backwards. */
export function advanceOnboardingStep(step: OnboardingStep): ProgressState {
  const state = loadProgress();
  if (step > state.onboardingStep) {
    state.onboardingStep = step;
    saveProgress(state);
  }
  return state;
}

/** Set the resumable post-battle shop lesson to its next step (or 0 when complete). */
export function setShopTutorialStep(step: ShopTutorialStep): ProgressState {
  const state = loadProgress();
  if (state.shopTutorialStep !== step) {
    state.shopTutorialStep = step;
    saveProgress(state);
  }
  return state;
}

/** Wipe saved progress and return a fresh default state (dev / testing). */
export function resetAllProgress(defaultFighterName?: string): ProgressState {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_V2_KEY);
    localStorage.removeItem(LEGACY_V1_KEY);
    clearFighterDraft();
  } catch {
    // Storage unavailable.
  }
  const state = defaultState();
  saveProgress(state);
  saveFighterDraft(createDefaultDraft(defaultFighterName));
  return state;
}

export function getUnlockedMaterials(state: ProgressState): Set<MaterialId> {
  return new Set(state.ownedMaterials);
}

export function getWeightLimit(state: ProgressState): number {
  void state;
  return BUILD_WEIGHT_LIMIT;
}

/** @deprecated Use getWeightLimit — kept for callers during migration. */
export function getBuildBudget(state: ProgressState): number {
  return getWeightLimit(state);
}

export function isPerfectFight(playerHpFrac: number): boolean {
  return playerHpFrac >= PERFECT_FIGHT_HP_FRAC;
}

export function getEnemyMinLevel(enemyIndex: number): number {
  return ENEMY_ROSTER[enemyIndex]?.minPlayerLevel ?? 1;
}

export function isEnemyUnlockedAtLevel(enemyIndex: number, playerLevel: number): boolean {
  return playerLevel >= getEnemyMinLevel(enemyIndex);
}

export interface NextPurchaseHint {
  label: string;
  price: number;
}

function materialDisplayName(id: MaterialId): string {
  const material = createMaterialRegistry().getById(id);
  return materialName(id, material?.name ?? id);
}

function cosmeticPurchaseLabel(id: string): string {
  if (id.startsWith('eyes:')) {
    return 'Глаза';
  }
  if (id.startsWith('mouth:')) {
    return 'Рот';
  }
  if (id.startsWith('hair:')) {
    return 'Причёска';
  }
  if (id.startsWith('color:')) {
    return 'Цвет волос';
  }
  return 'Косметика';
}

/** Cheapest shop item the player does not own yet (for forge progress bar). */
export function getNextPurchaseHint(state: ProgressState): NextPurchaseHint | null {
  if (!state.shopUnlocked) {
    return null;
  }

  const options: NextPurchaseHint[] = [];

  for (const id of listShopMaterials()) {
    if (!state.ownedMaterials.includes(id)) {
      const price = getMaterialShopPrice(id);
      if (price > 0) {
        options.push({ label: materialDisplayName(id), price });
      }
    }
  }

  if (isCosmeticsTabUnlocked(state)) {
    for (const id of listShopCosmetics()) {
      if (!state.ownedCosmetics.includes(id)) {
        const price = getCosmeticShopPrice(id);
        if (price !== null && price > 0) {
          options.push({ label: cosmeticPurchaseLabel(id), price });
        }
      }
    }
  }

  if (isPotionsTabUnlocked(state)) {
    for (const id of listShopPotions()) {
      const price = getPotionShopPrice(id);
      if (price > 0) {
        options.push({ label: potionLabel(id), price });
      }
    }
  }

  if (options.length === 0) {
    return null;
  }

  options.sort((a, b) => a.price - b.price);
  return options[0];
}

export function getLevel(state: ProgressState): number {
  return state.playerLevel;
}

export function xpForNextLevel(state: ProgressState): number {
  return xpToNextLevel(state.playerLevel);
}

export function canClaimDailyBonus(state: ProgressState): boolean {
  return state.lastDailyClaim !== todayKey();
}

export function getDailyStreakReward(streakDay: number): number {
  const idx = Math.min(Math.max(streakDay, 1), DAILY_STREAK_REWARDS.length) - 1;
  return DAILY_STREAK_REWARDS[idx];
}

export function getDailyBonusPreview(state: ProgressState): { coins: number; streakDay: number } {
  const today = todayKey();
  const yesterday = yesterdayKey();
  let nextStreak = 1;
  if (state.lastDailyClaim === today) {
    nextStreak = Math.max(1, state.dailyStreak ?? 1);
  } else if (state.lastDailyClaim === yesterday) {
    nextStreak = Math.min(DAILY_STREAK_REWARDS.length, (state.dailyStreak ?? 0) + 1);
  }
  return { coins: getDailyStreakReward(nextStreak), streakDay: nextStreak };
}

export function claimDailyBonus(): ProgressState | null {
  const state = loadProgress();
  if (!canClaimDailyBonus(state)) {
    return null;
  }
  const today = todayKey();
  const yesterday = yesterdayKey();
  if (state.lastDailyClaim === yesterday) {
    state.dailyStreak = Math.min(DAILY_STREAK_REWARDS.length, (state.dailyStreak ?? 0) + 1);
  } else {
    state.dailyStreak = 1;
  }
  const reward = getDailyStreakReward(state.dailyStreak ?? 1);
  state.lastDailyClaim = today;
  state.coins += reward;
  saveProgress(state);
  return state;
}

export function getDailyBonusCoins(state: ProgressState): number {
  return getDailyBonusPreview(state).coins;
}

export function getDailyStreakDay(state: ProgressState): number {
  return getDailyBonusPreview(state).streakDay;
}

export function markShopTabSeen(tab: 'cosmetics' | 'potions'): ProgressState {
  const state = loadProgress();
  const seen = new Set(state.shopTabsSeen ?? []);
  if (!seen.has(tab)) {
    seen.add(tab);
    state.shopTabsSeen = [...seen];
    saveProgress(state);
  }
  return state;
}

export function shouldShowShopTabNew(
  state: ProgressState,
  tab: 'cosmetics' | 'potions',
): boolean {
  if (tab === 'cosmetics' && !isCosmeticsTabUnlocked(state)) {
    return false;
  }
  if (tab === 'potions' && !isPotionsTabUnlocked(state)) {
    return false;
  }
  return !(state.shopTabsSeen ?? []).includes(tab);
}

export function bumpAndSaveDailyTask(id: DailyTaskId, amount = 1): void {
  const state = loadProgress();
  bumpDailyTask(state, id, amount);
  saveProgress(state);
}

function normalizeOwnedPotions(raw: unknown): Partial<Record<PotionId, number>> {
  if (!raw || typeof raw !== 'object') {
    return {};
  }
  const out: Partial<Record<PotionId, number>> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (key === 'heal' || key === 'rage' || key === 'stone_skin') {
      const count = Math.max(0, Math.floor(Number(value) || 0));
      if (count > 0) {
        out[key] = count;
      }
    }
  }
  return out;
}

export function isCosmeticsTabUnlocked(state: ProgressState): boolean {
  return state.shopUnlocked;
}

export function isPotionsTabUnlocked(state: ProgressState): boolean {
  return state.shopUnlocked && state.playerLevel >= POTIONS_TAB_LEVEL;
}

export function getPotionCount(state: ProgressState, id: PotionId): number {
  return state.ownedPotions[id] ?? 0;
}

export function buyPotion(id: PotionId): ProgressState | null {
  const state = loadProgress();
  const price = getPotionShopPrice(id);
  if (state.coins < price) {
    return null;
  }
  state.coins -= price;
  state.ownedPotions[id] = (state.ownedPotions[id] ?? 0) + 1;
  saveProgress(state);
  return state;
}

/** Consume one potion from inventory (on use in battle). */
export function consumePotion(id: PotionId): ProgressState | null {
  const state = loadProgress();
  const count = state.ownedPotions[id] ?? 0;
  if (count <= 0) {
    return null;
  }
  state.ownedPotions[id] = count - 1;
  if (state.ownedPotions[id] === 0) {
    delete state.ownedPotions[id];
  }
  saveProgress(state);
  return state;
}

export interface BattleReward {
  coins: number;
  xp: number;
  perfectBonus: number;
  breakdown: CoinRewardBreakdown;
}

export function computeBattleReward(
  enemyIndex: number,
  won: boolean,
  perfect = false,
): BattleReward {
  const base = 10 + enemyIndex * 3;
  let coins = won ? base * 2 : base;
  let perfectBonus = 0;
  if (won && perfect) {
    perfectBonus = Math.round(coins * (PERFECT_COIN_BONUS - 1));
    coins += perfectBonus;
  }
  return {
    coins,
    xp: won ? XP_PER_WIN : XP_PER_LOSS,
    perfectBonus,
    breakdown: createCoinRewardBreakdown({
      battle: coins - perfectBonus,
      perfect: perfectBonus,
      firstShop: 0,
      newStars: 0,
    }),
  };
}

export interface BattleResultOptions {
  perfect?: boolean;
  potionsUsed?: number;
  dailyArena?: DailyArenaModifier;
  dailyArenaDate?: string;
  weeklyArenaModifiers?: DailyArenaModifier[];
  weeklyArenaKey?: string;
}

function previousDateKey(dateKey: string): string {
  const date = new Date(`${dateKey}T12:00:00`);
  date.setDate(date.getDate() - 1);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function dailyArenaStreakReward(streak: number): number {
  if (streak === 7) {
    return 80;
  }
  if (streak === 3) {
    return 30;
  }
  return 0;
}

/** Apply battle outcome, rewards, onboarding, and boss progress. */
export function recordBattleResult(
  enemyIndex: number,
  won: boolean,
  options?: BattleResultOptions,
): {
  state: ProgressState;
  reward: BattleReward;
  leveledUp: boolean;
  shopJustUnlocked: boolean;
  perfect: boolean;
  stars: BossStarOutcome;
  dailyArenaBonusCoins: number;
  dailyArenaStreak: number;
  dailyArenaStreakBonus: number;
  weeklyArenaBonusCoins: number;
} {
  const state = loadProgress();
  const levelBefore = state.playerLevel;
  const shopBefore = state.shopUnlocked;
  const wasOnboarding = state.onboardingStep < 3;
  const perfect = Boolean(options?.perfect && won);
  const dailyArenaBonusCoins =
    won &&
    options?.dailyArena &&
    options.dailyArenaDate !== undefined &&
    options.dailyArenaDate !== state.lastDailyArenaReward
      ? options.dailyArena.bonusCoins
      : 0;
  let dailyArenaStreak = state.dailyArenaStreak ?? 0;
  let dailyArenaStreakBonus = 0;
  const weeklyArenaBonusCoins =
    won &&
    options?.weeklyArenaModifiers &&
    options.weeklyArenaModifiers.length > 0 &&
    options.weeklyArenaKey !== undefined &&
    options.weeklyArenaKey !== state.lastWeeklyArenaReward
      ? 45
      : 0;

  if (wasOnboarding) {
    state.onboardingStep = 3;
    state.shopUnlocked = true;
  }

  const earnsEconomy = state.shopUnlocked;
  const reward = earnsEconomy
    ? computeBattleReward(enemyIndex, won, perfect)
    : {
        coins: 0,
        xp: 0,
        perfectBonus: 0,
        breakdown: createCoinRewardBreakdown({
          battle: 0,
          perfect: 0,
          firstShop: 0,
          newStars: 0,
        }),
      };

  state.coins += reward.coins;
  state.xp += reward.xp;
  if (dailyArenaBonusCoins > 0 && options?.dailyArenaDate) {
    const previousRewardDate = state.lastDailyArenaReward;
    state.coins += dailyArenaBonusCoins;
    state.lastDailyArenaReward = options.dailyArenaDate;
    const wasConsecutive = previousRewardDate === previousDateKey(options.dailyArenaDate);
    dailyArenaStreak = wasConsecutive ? Math.min(7, (state.dailyArenaStreak ?? 0) + 1) : 1;
    dailyArenaStreakBonus = dailyArenaStreakReward(dailyArenaStreak);
    state.dailyArenaStreak = dailyArenaStreak;
    state.coins += dailyArenaStreakBonus;
  }
  if (weeklyArenaBonusCoins > 0 && options?.weeklyArenaKey) {
    state.coins += weeklyArenaBonusCoins;
    state.lastWeeklyArenaReward = options.weeklyArenaKey;
  }

  if (won) {
    state.stats.totalWins += 1;
    if (perfect) {
      state.stats.perfectWins += 1;
    }
    state.bestEnemyIndex = Math.max(state.bestEnemyIndex, enemyIndex);
    if (state.shopUnlocked) {
      bumpDailyTask(state, 'win_battle');
    }
  } else {
    state.stats.totalLosses += 1;
  }

  applyLevelUps(state);
  const shopJustUnlocked = !shopBefore && state.shopUnlocked;
  if (shopJustUnlocked) {
    state.coins += FIRST_SHOP_BONUS_COINS;
    state.shopTutorialStep = 1;
  }

  const starsEarned = computeBattleStars({
    won,
    perfect,
    potionsUsed: options?.potionsUsed,
  });
  const stars = applyBossStars(state, enemyIndex, starsEarned);

  saveProgress(state);

  const breakdown = createCoinRewardBreakdown({
    battle: reward.coins - reward.perfectBonus,
    perfect: reward.perfectBonus,
    firstShop: shopJustUnlocked ? FIRST_SHOP_BONUS_COINS : 0,
    newStars: stars.bonusCoins,
  });

  return {
    state,
    reward: {
      coins: totalVisibleCoinReward(breakdown) + dailyArenaBonusCoins + weeklyArenaBonusCoins,
      xp: reward.xp,
      perfectBonus: reward.perfectBonus,
      breakdown,
    },
    leveledUp: state.playerLevel > levelBefore,
    shopJustUnlocked,
    perfect,
    stars,
    dailyArenaBonusCoins,
    dailyArenaStreak,
    dailyArenaStreakBonus,
    weeklyArenaBonusCoins,
  };
}

/** @deprecated Use recordBattleResult — kept for any external callers. */
export function recordWin(enemyIndex: number): ProgressState {
  return recordBattleResult(enemyIndex, true).state;
}

export function addCoins(amount: number): ProgressState {
  const state = loadProgress();
  state.coins += Math.max(0, amount);
  saveProgress(state);
  return state;
}

export function spendCoins(amount: number): ProgressState | null {
  const state = loadProgress();
  if (state.coins < amount) {
    return null;
  }
  state.coins -= amount;
  saveProgress(state);
  return state;
}

export function buyMaterial(id: MaterialId): ProgressState | null {
  const state = loadProgress();
  if (state.ownedMaterials.includes(id)) {
    return state;
  }
  const price = getMaterialShopPrice(id);
  if (state.coins < price) {
    return null;
  }
  state.coins -= price;
  state.ownedMaterials.push(id);
  if (id === 'copper' && state.shopTutorialStep === 1) {
    state.shopTutorialStep = 2;
  }
  saveProgress(state);
  return state;
}

export function buyCosmetic(cosmeticId: string): ProgressState | null {
  const state = loadProgress();
  if (state.ownedCosmetics.includes(cosmeticId)) {
    return state;
  }
  const price = getCosmeticShopPrice(cosmeticId);
  if (price === null || state.coins < price) {
    return null;
  }
  state.coins -= price;
  state.ownedCosmetics.push(cosmeticId);
  saveProgress(state);
  return state;
}

export function getNextEnemyIndex(state: ProgressState): number {
  if (ENEMY_ROSTER.length === 0) {
    return 0;
  }
  if (state.onboardingStep < 3) {
    return 0;
  }
  const byProgress = state.bestEnemyIndex + 1;
  const next = Math.min(byProgress, ENEMY_ROSTER.length - 1);
  return Math.max(0, next);
}

export function getNewlyUnlockedMaterials(before: MaterialId[], after: MaterialId[]): MaterialId[] {
  const beforeSet = new Set(before);
  return after.filter((id) => !beforeSet.has(id));
}

/** Cells the player repairs during the first forge lesson. */
export const ONBOARDING_TARGET_CELLS: readonly (readonly [number, number])[] = [
  [4, 5],
  [7, 7],
  [5, 10],
];

/** Small left-arm patch used to demonstrate how a stronger material improves attacks. */
export const SHOP_TUTORIAL_TARGET_CELLS: readonly (readonly [number, number])[] = [
  [2, 5],
  [3, 5],
  [2, 6],
  [3, 6],
];

/** Starter fighter with three clear gaps for the first drawing lesson. */
export function getOnboardingPresetGrid(): PixelGrid {
  const grid = assembleFighterGrid(createDefaultLoadout());
  for (const [x, y] of ONBOARDING_TARGET_CELLS) {
    grid[y][x] = null;
  }
  return grid;
}
