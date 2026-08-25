import Phaser from 'phaser';

import {
  bossCounterHint,
  bossName,
  cosmeticLabel,
  materialName,
  materialStrengthTag,
  materialWeaknessTag,
  t,
} from '@/i18n';
import { getBossBriefSource, resolveBossSelection } from '@/core/battle/bossBrief';
import { resolveSelectableBossIndex } from '@/core/bossStars';
import { deriveCharacterStats, getBuildStatTier, type BuildStatKind } from '@/core/characterStats';
import { analyzeBuildSynergy } from '@/core/buildSynergy';
import {
  FIGHTER_GRID_HEIGHT,
  FIGHTER_GRID_WIDTH,
  assembleFighterGrid,
  createDefaultLoadout,
  type BodyPartId,
  type FighterLoadout,
} from '@/core/fighterTemplate';
import { computeGridWeight } from '@/core/buildWeight';
import { isPaintableCell, stripGridToSilhouette } from '@/core/bodyPartMask';
import { MAX_POTION_SLOTS, type PotionId } from '@/core/potions';
import { PixelObject } from '@/core/PixelObject';
import {
  ALL_FORGE_MATERIALS,
  advanceOnboardingStep,
  bumpAndSaveDailyTask,
  canClaimDailyBonus,
  claimDailyBonus,
  getWeightLimit,
  getDailyBonusCoins,
  getDailyStreakDay,
  getNextEnemyIndex,
  getOnboardingPresetGrid,
  getPotionCount,
  getUnlockedMaterials,
  isPotionsTabUnlocked,
  loadProgress,
  ONBOARDING_TARGET_CELLS,
  SHOP_TUTORIAL_TARGET_CELLS,
  resetAllProgress,
  setShopTutorialStep,
  type ProgressState,
} from '@/core/progression';
import { getMaterialGameplayTags } from '@/core/materialGameplayTags';
import type { BuildPreset } from '@/core/buildPresets';
import { getMaterialShopPrice } from '@/core/shop';
import {
  cloneGrid,
  createDefaultDraft,
  loadFighterDraft,
  sanitizeEquippedPotions,
  saveFighterDraft,
  type FighterDraft,
} from '@/core/fighterDraft';
import {
  getFighterReadinessIssue,
  getIncompleteBodyParts,
  isFighterReadyForBattle,
} from '@/core/fighterValidation';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { MaterialId, PixelGrid } from '@/core/types';
import { cellKey } from '@/core/destruction/gridCoordinates';
import { createMaterialRegistry } from '@/data/loadRegistry';
import { GAME_WIDTH, GAME_HEIGHT } from '@/config/gameConfig';
import { IS_DEV } from '@/config/dev';
import { bakeMaterialAssets, preloadMaterialAssets } from '@/render/materialAssets';
import { bindGameAudio, preloadGameAudio } from '@/render/gameAudio';
import {
  ACCESSORY_OPTIONS,
  colorCosmeticId,
  createDefaultCosmetics,
  EYE_OPTIONS,
  firstOwnedColor,
  firstOwnedOption,
  HAIR_COLORS,
  HAIR_OPTIONS,
  MOUTH_OPTIONS,
  OUTFIT_OPTIONS,
  SHOE_OPTIONS,
  type FaceCosmetics,
} from '@/render/faceCosmetics';
import { drawGridBackground } from '@/render/drawPixelGrid';
import { drawBodyPartFrames } from '@/render/forgeBodyFrames';
import {
  createForgeToolButton,
  getToolTitle,
  preloadForgeToolIcons,
  type ForgeTool,
} from '@/render/forgeToolButtons';
import { PotionView, type ForgePotionSlot } from '@/ui/PotionView';
import { createRoundedTextButton, createShopNavButton, createIconButton, drawRoundedPanel, strokeRoundedSelection, uiTheme } from '@/render/uiChrome';
import { drawChestIcon, drawEditIcon } from '@/render/shopIcons';
import { createCoinLabel, type CoinLabelHandle } from '@/render/coinLabel';
import { UI_FONT } from '@/render/uiText';
import { FighterNameOverlay } from '@/ui/fighterNameOverlay';
import { ConfirmOverlay } from '@/ui/confirmOverlay';
import { OnboardingSpotlight } from '@/ui/onboardingSpotlight';
import { createMaterialPixel } from '@/render/materialPixel';
import { ForgeFighterRig } from '@/render/forgeFighterRig';
import { fadeInOnCreate, prepareSceneEntry, transitionToScene } from '@/render/sceneTransition';
import { playForgeErase, playForgePaint, unlockUiSfx } from '@/render/uiSfx';
import { spawnForgePaintBurst } from '@/render/forgeJuice';
import { notifyGameplayStart } from '@/platform/yandex/yandexBridge';

import { ShopOverlay } from '@/ui/shopOverlay';
import { CosmeticInventoryOverlay } from '@/ui/cosmeticInventoryOverlay';
import { PotionPickerOverlay } from '@/ui/potionPickerOverlay';
import { RetentionPanel, RETENTION_PANEL_HEIGHT } from '@/ui/retentionPanel';
import { DailyBonusOverlay } from '@/ui/dailyBonusOverlay';
import { BuildSlotsOverlay } from '@/ui/buildSlotsOverlay';
import { BuildPresetsOverlay } from '@/ui/buildPresetsOverlay';
import { BossMapOverlay } from '@/ui/bossMapOverlay';
import { applySceneAudioMute, createMuteButton, preloadMuteButtonIcons } from '@/ui/muteButton';
import { playMusicTrack } from '@/render/musicManager';
import { drawForgeBackground, preloadForgeBackground } from '@/render/forgeBackground';
import { preloadUiIcons } from '@/render/uiIconAssets';

const MOBILE_BREAKPOINT_PX = 900;
const TOOL_BUTTON_SIZE = 56;
const TOOL_BUTTON_GAP = 12;
const GRID_TO_TOOLBAR_GAP = 28;
/** Old retention systems remain loadable for save compatibility, but stay out of the game flow. */
const LEGACY_META_UI = false;

export interface FighterConfig {
  grid: PixelGrid;
  cosmetics: FaceCosmetics;
}

export interface ForgeSceneData {
  openShop?: boolean;
  shopHighlightMaterial?: MaterialId;
  /** The title already performed the visual reveal, so avoid a second full-screen fade. */
  fromTitleTransition?: boolean;
  /** Explicit campaign/rematch choice; otherwise progression selects the next unbeaten boss. */
  selectedEnemyIndex?: number;
  /** Open the existing campaign surface after returning from the final boss. */
  openBossMap?: boolean;
  battleReturn?: {
    won: boolean;
    coinsEarned: number;
  };
}

export class ForgeScene extends Phaser.Scene {
  private materials!: MaterialRegistry;
  private progress!: ProgressState;
  private unlocked!: Set<MaterialId>;
  private weightLimit = 0;

  private grid!: PixelGrid;
  private selectedMaterial: MaterialId = 'wood';
  private selectedEnemyIndex = 0;
  private cosmetics: FaceCosmetics = createDefaultCosmetics();
  private fighterName = t('defaultFighterName') as string;
  private fighterNameText!: Phaser.GameObjects.Text;
  private dailyBonusOverlay?: DailyBonusOverlay;
  private buildSlotsOverlay?: BuildSlotsOverlay;
  private buildPresetsOverlay?: BuildPresetsOverlay;
  private bossMapOverlay?: BossMapOverlay;
  private devResetBtn?: Phaser.GameObjects.Container;
  private lastInteractionMs = 0;
  private boredShown = false;
  private reactionFace?: Partial<Pick<FaceCosmetics, 'eyes' | 'mouth'>>;
  private blinkEyes?: FaceCosmetics['eyes'];
  private reactionRestoreTimer?: Phaser.Time.TimerEvent;
  private equippedPotions: (PotionId | null)[] = Array.from({ length: MAX_POTION_SLOTS }, () => null);
  private potionSlotButtons: ForgePotionSlot[] = [];

  private gridGraphics!: Phaser.GameObjects.Graphics;
  private shopTutorialTargetGraphics!: Phaser.GameObjects.Graphics;
  private fighterRig!: ForgeFighterRig;
  private paletteSelectionOutline!: Phaser.GameObjects.Graphics;
  private paletteLayer?: Phaser.GameObjects.Container;
  private statsText!: Phaser.GameObjects.Text;
  private synergyText!: Phaser.GameObjects.Text;
  private weightText!: Phaser.GameObjects.Text;
  private weightBar!: Phaser.GameObjects.Graphics;
  private warnText!: Phaser.GameObjects.Text;
  private nextBossNameText?: Phaser.GameObjects.Text;
  private nextBossWarningText?: Phaser.GameObjects.Text;
  private coinLabel?: CoinLabelHandle;
  private shopOverlay?: ShopOverlay;
  private cosmeticInventoryOverlay?: CosmeticInventoryOverlay;
  private potionPickerOverlay?: PotionPickerOverlay;
  private retentionPanel?: RetentionPanel;
  private paletteBounds = new Map<
    MaterialId,
    { x: number; y: number; size: number; rowX: number; rowY: number; rowWidth: number; rowHeight: number }
  >();
  private cosmeticLabels = new Map<string, Phaser.GameObjects.Text>();
  private toolButtons = new Map<ForgeTool, Phaser.GameObjects.Container>();
  private toolHintText?: Phaser.GameObjects.Text;
  private partFrameLabels: Phaser.GameObjects.Text[] = [];
  private highlightedIncompleteParts: BodyPartId[] = [];
  private onboardingSpotlight?: OnboardingSpotlight;
  private shopTutorialFinishTimer?: Phaser.Time.TimerEvent;

  private isTouchUi = false;
  private activeTool: ForgeTool = 'pencil';
  private isPainting = false;
  private lastPaintKey = '';
  private suppressDraftPersist = false;

  private readonly onPetAttentionPointer = (): void => {
    this.lastInteractionMs = this.time.now;
    this.boredShown = false;
  };

  private cellSize = 20;
  private gridOriginX = 0;
  private gridOriginY = 0;
  private statsPanelX = 0;
  private statsPanelY = 0;

  private static readonly COSMETICS_START_Y = 180;
  private static readonly COSMETIC_ROW_COUNT = 1;
  /** Width of content inside the 340 px right column (16 px padding on both sides). */
  private static readonly RIGHT_CONTENT_W = 308;
  private static readonly STATS_PANEL_W = ForgeScene.RIGHT_CONTENT_W;
  private static readonly STATS_PANEL_H = 184;
  /** Fixed — not tied to grid vertical position. */
  private static readonly NAME_Y = 126;
  private static readonly RETENTION_PANEL_Y = 112;
  private static readonly RETENTION_PANEL_GAP = 14;
  private static readonly PALETTE_START_Y_DEFAULT = 150;
  private static readonly GRID_ORIGIN_Y = 200;

  private getPaletteStartY(): number {
    if (!LEGACY_META_UI || this.progress.onboardingStep < 3) {
      return ForgeScene.PALETTE_START_Y_DEFAULT;
    }
    // The palette title sits 30 px above its first row, so reserve that space too.
    return (
      ForgeScene.RETENTION_PANEL_Y +
      RETENTION_PANEL_HEIGHT +
      ForgeScene.RETENTION_PANEL_GAP +
      30
    );
  }

  private rightColX(): number {
    return GAME_WIDTH - 340;
  }

  private computeStatsPanelY(): number {
    const rowH = this.isTouchUi ? 56 : 52;
    return ForgeScene.COSMETICS_START_Y + ForgeScene.COSMETIC_ROW_COUNT * rowH + 16;
  }

  private computePotionSlotsY(): number {
    return this.computeStatsPanelY() + ForgeScene.STATS_PANEL_H + 20;
  }

  private layoutCenterColumn(): void {
    const gridW = FIGHTER_GRID_WIDTH * this.cellSize;
    this.gridOriginX = Math.round(GAME_WIDTH / 2 - gridW / 2);
    this.gridOriginY = ForgeScene.GRID_ORIGIN_Y;
  }

  private toolBarCenterY(): number {
    const gridH = FIGHTER_GRID_HEIGHT * this.cellSize;
    return this.gridOriginY + gridH + GRID_TO_TOOLBAR_GAP + TOOL_BUTTON_SIZE / 2;
  }

  private toolButtonCenterX(index: number): number {
    const count = 3;
    const rowWidth = count * TOOL_BUTTON_SIZE + (count - 1) * TOOL_BUTTON_GAP;
    const left = GAME_WIDTH / 2 - rowWidth / 2;
    return Math.round(left + TOOL_BUTTON_SIZE / 2 + index * (TOOL_BUTTON_SIZE + TOOL_BUTTON_GAP));
  }

  constructor() {
    super({ key: 'ForgeScene' });
  }

  preload(): void {
    preloadForgeBackground(this);
    preloadUiIcons(this);
    preloadMuteButtonIcons(this);
    preloadForgeToolIcons(this);
    preloadMaterialAssets(this);
    preloadGameAudio(this);
  }

  create(data: ForgeSceneData = {}): void {
    if (!data.fromTitleTransition) {
      prepareSceneEntry(this);
    }
    try {
      this.resetForgeState();
      bindGameAudio(this);
      applySceneAudioMute(this);
      createMuteButton(this, GAME_WIDTH - 44, 38);
      playMusicTrack('forge');

      this.isTouchUi =
        this.scale.displaySize.width <= MOBILE_BREAKPOINT_PX || this.sys.game.device.input.touch;
      this.progress = loadProgress();
      this.selectedEnemyIndex = resolveSelectableBossIndex(
        this.progress,
        resolveBossSelection(data.selectedEnemyIndex, getNextEnemyIndex(this.progress)),
      );
      this.unlocked = getUnlockedMaterials(this.progress);
      this.weightLimit = getWeightLimit(this.progress);
      this.activeTool = 'pencil';
      this.suppressDraftPersist = false;

      this.materials = createMaterialRegistry();
      bakeMaterialAssets(this, this.materials);

      const localizedDefaultName = t('defaultFighterName') as string;
      const defaults = createDefaultDraft(localizedDefaultName);
      const draft = loadFighterDraft(localizedDefaultName) ?? defaults;
      if (this.progress.onboardingStep <= 1) {
        this.grid = getOnboardingPresetGrid();
        this.cosmetics = { ...defaults.cosmetics };
        this.fighterName = defaults.name;
        this.equippedPotions = [...defaults.equippedPotions];
      } else {
        this.grid = this.sanitizeGrid(cloneGrid(draft.grid));
        this.cosmetics = this.sanitizeCosmetics({ ...draft.cosmetics });
        this.fighterName = draft.name === 'Боец' && localizedDefaultName !== 'Боец'
          ? localizedDefaultName
          : draft.name;
        this.equippedPotions = sanitizeEquippedPotions(draft.equippedPotions, (id) =>
          getPotionCount(this.progress, id),
        );
      }
      this.clearPetReaction();
      this.blinkEyes = undefined;
      this.selectedMaterial =
        this.progress.shopTutorialStep === 2 && this.unlocked.has('copper') ? 'copper' : 'wood';

      this.cellSize = 20;
      this.layoutCenterColumn();

      this.drawChrome();
      this.createGrid();
      this.createPalette();
      this.createToolBar();
      if (LEGACY_META_UI) {
        this.createPotionSlots();
      }
      this.createCosmeticControls();
      this.createBudgetAndStats();
      this.createNextBossBrief();
      this.createActionButtons();
      if (LEGACY_META_UI) {
        this.createRetentionPanel();
      }

      this.input.setTopOnly(true);
      this.input.mouse?.disableContextMenu();
      unlockUiSfx();
      this.input.once('pointerdown', () => {
        unlockUiSfx();
        playMusicTrack('forge');
      });

      this.refreshAll();
      this.fighterRig.startIdleAnimation();
      this.setupPetAttention();
      this.handleBattleReturn(data.battleReturn);
      this.showPetWelcome(data.battleReturn);
      if (LEGACY_META_UI) {
        this.createDailyBonusOffer();
      }
      this.createDevTools();

      if (data.openShop && this.progress.shopUnlocked) {
        this.openShop(data.shopHighlightMaterial);
      }
      if (data.openBossMap && this.progress.onboardingStep >= 3) {
        this.openBossMap();
      }

      this.setupForgeTutorial(Boolean(data.openShop));
      if (data.fromTitleTransition) {
        this.revealForgeUiFromTitle();
      }
    } finally {
      if (data.fromTitleTransition) {
        notifyGameplayStart();
      } else {
        fadeInOnCreate(this, {
          onRevealed: () => {
            notifyGameplayStart();
          },
        });
      }
    }
    this.events.once('shutdown', () => this.teardownOnShutdown());
  }

  /** Clear stale UI state when the scene is restarted after battle or shop. */
  private resetForgeState(): void {
    try {
      this.fighterRig?.disposeTimers();
    } catch {
      // ignore teardown races
    }
    try {
      this.fighterRig?.destroy();
    } catch {
      // ignore teardown races
    }
    this.shopOverlay?.destroy();
    this.shopOverlay = undefined;
    this.cosmeticInventoryOverlay?.destroy();
    this.cosmeticInventoryOverlay = undefined;
    this.potionPickerOverlay?.destroy();
    this.potionPickerOverlay = undefined;
    this.retentionPanel?.destroy();
    this.retentionPanel = undefined;
    this.dailyBonusOverlay?.destroy();
    this.dailyBonusOverlay = undefined;
    this.buildSlotsOverlay?.destroy();
    this.buildSlotsOverlay = undefined;
    this.buildPresetsOverlay?.destroy();
    this.buildPresetsOverlay = undefined;
    this.bossMapOverlay?.close();
    this.bossMapOverlay = undefined;
    this.nextBossNameText = undefined;
    this.nextBossWarningText = undefined;
    this.devResetBtn?.destroy();
    this.devResetBtn = undefined;
    this.coinLabel = undefined;
    this.potionSlotButtons = [];
    this.toolButtons.clear();
    this.cosmeticLabels.clear();
    this.paletteBounds.clear();
    this.paletteLayer?.destroy();
    this.paletteLayer = undefined;
    this.paletteSelectionOutline?.destroy();
    this.partFrameLabels = [];
    this.clearOnboardingSpotlight();
    this.shopTutorialFinishTimer?.remove(false);
    this.shopTutorialFinishTimer = undefined;
    this.clearPetReaction();
    this.boredShown = false;
    this.isPainting = false;
    this.lastPaintKey = '';
  }

  private revealForgeUiFromTitle(): void {
    const fighter = this.fighterRig.container;
    const revealTargets = this.children.list.filter(
      (child) =>
        child !== fighter &&
        'depth' in child &&
        typeof child.depth === 'number' &&
        child.depth >= 0 &&
        'setAlpha' in child &&
        typeof child.setAlpha === 'function',
    );

    revealTargets.forEach((child, index) => {
      const target = child as Phaser.GameObjects.GameObject & {
        alpha: number;
        setAlpha: (value: number) => unknown;
      };
      const originalAlpha = target.alpha;
      target.setAlpha(0);
      this.tweens.add({
        targets: target,
        alpha: originalAlpha,
        duration: 260,
        delay: Math.min(index * 4, 100),
        ease: 'Quad.easeOut',
      });
    });
  }

  private teardownOnShutdown(): void {
    this.input.off('pointerdown', this.onPetAttentionPointer);
    this.fighterRig?.disposeTimers();
    this.clearPetReaction();
    this.shopOverlay?.destroy();
    this.shopOverlay = undefined;
    this.cosmeticInventoryOverlay?.destroy();
    this.cosmeticInventoryOverlay = undefined;
    this.potionPickerOverlay?.destroy();
    this.potionPickerOverlay = undefined;
    this.dailyBonusOverlay?.destroy();
    this.dailyBonusOverlay = undefined;
    this.buildSlotsOverlay?.destroy();
    this.buildSlotsOverlay = undefined;
    this.buildPresetsOverlay?.destroy();
    this.buildPresetsOverlay = undefined;
    this.bossMapOverlay?.close();
    this.bossMapOverlay = undefined;
    this.clearOnboardingSpotlight();
  }

  private setupPetAttention(): void {
    this.lastInteractionMs = this.time.now;
    this.input.off('pointerdown', this.onPetAttentionPointer);
    this.input.on('pointerdown', this.onPetAttentionPointer);
    this.time.addEvent({
      delay: 2800,
      loop: true,
      callback: () => {
        if (this.progress.onboardingStep >= 3) {
          this.petBlink();
        }
      },
    });
    this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        if (this.progress.onboardingStep < 3) {
          return;
        }
        if (this.time.now - this.lastInteractionMs < 14000 || this.boredShown) {
          return;
        }
        this.boredShown = true;
        this.playPetReaction('bored');
        const boredPrompt = t('boredPrompt') as string;
        this.warnText.setText(boredPrompt);
        this.time.delayedCall(3500, () => {
          if (this.warnText.text === boredPrompt) {
            this.warnText.setText('');
          }
        });
      },
    });
  }

  private handleBattleReturn(info?: ForgeSceneData['battleReturn']): void {
    if (!info) {
      return;
    }
    if (info.won) {
      this.playPetReaction('happy');
      this.warnText.setText(
        info.coinsEarned > 0
          ? (t('battleReturnWin') as (coins: number) => string)(info.coinsEarned)
          : (t('battleReturnWinNoCoins') as string),
      );
    } else if (this.progress.onboardingStep < 3) {
      this.playPetReaction('sad');
      this.warnText.setText(t('battleReturnRetry') as string);
    } else {
      this.playPetReaction('sad');
      this.warnText.setText((t('battleReturnEarned') as (coins: number) => string)(info.coinsEarned));
    }
    this.time.delayedCall(5500, () => {
      this.warnText.setText('');
    });
  }

  private createDailyBonusOffer(): void {
    if (this.progress.onboardingStep < 3 || !canClaimDailyBonus(this.progress)) {
      return;
    }
    const coins = getDailyBonusCoins(this.progress);
    const streakDay = getDailyStreakDay(this.progress);

    this.dailyBonusOverlay = new DailyBonusOverlay(this, {
      coins,
      streakDay,
      onClaim: () => {
        const updated = claimDailyBonus();
        if (!updated) {
          return;
        }
        this.progress = updated;
        this.refreshCoinBalance();
        this.dailyBonusOverlay = undefined;
        this.playPetReaction('happy');
        this.warnText.setText(
          streakDay > 1
            ? (t('dailyBonusClaimedStreak') as (coins: number, days: number) => string)(coins, streakDay)
            : (t('dailyBonusClaimed') as (coins: number) => string)(coins),
        );
        this.time.delayedCall(4000, () => this.warnText.setText(''));
      },
      onClose: () => {
        this.dailyBonusOverlay = undefined;
      },
    });
  }

  private createRetentionPanel(): void {
    if (this.progress.onboardingStep < 3) {
      return;
    }
    this.retentionPanel = new RetentionPanel(this, 28, ForgeScene.RETENTION_PANEL_Y, this.progress, {
      onProgressChanged: () => {
        this.progress = loadProgress();
        this.refreshCoinBalance();
        this.retentionPanel?.refresh(this.progress);
      },
    });
  }

  private showPetWelcome(battleReturn?: ForgeSceneData['battleReturn']): void {
    if (battleReturn || this.progress.onboardingStep < 3) {
      return;
    }
    const message = t('newFighterWaiting') as string;
    this.playPetReaction('happy');
    this.warnText.setText(message);
    this.time.delayedCall(3500, () => {
      if (this.warnText.text === message) {
        this.warnText.setText('');
      }
    });
  }

  private createDevTools(): void {
    if (!IS_DEV) {
      return;
    }

    this.devResetBtn = createRoundedTextButton(
      this,
      GAME_WIDTH - 130,
      34,
      t('devReset') as string,
      () => {
        new ConfirmOverlay(this, {
          title: t('devResetTitle') as string,
          message: t('devResetMessage') as string,
          confirmLabel: t('devResetConfirm') as string,
          cancelLabel: t('cancel') as string,
          destructive: true,
          onConfirm: () => {
            this.suppressDraftPersist = true;
            this.clearPetReaction();
            this.reactionRestoreTimer?.remove(false);
            this.reactionRestoreTimer = undefined;
            this.fighterRig?.disposeTimers();
            resetAllProgress(t('defaultFighterName') as string);
            this.scene.restart();
          },
          onCancel: () => {},
        });
      },
      {
        width: 108,
        minHeight: 36,
        fontSize: 11,
        color: '#b91c1c',
        panelFill: 0xfff5f5,
        panelStroke: 0xfca5a5,
        depth: 30,
      },
    );
  }

  private clearPetReaction(): void {
    if (this.reactionRestoreTimer) {
      this.reactionRestoreTimer.remove(false);
      this.reactionRestoreTimer = undefined;
    }
    this.reactionFace = undefined;
  }

  private faceForDisplay(): FaceCosmetics {
    return {
      ...this.cosmetics,
      ...(this.reactionFace ?? {}),
      ...(this.blinkEyes !== undefined ? { eyes: this.blinkEyes } : {}),
    };
  }

  private playPetReaction(mood: 'happy' | 'sad' | 'bored'): void {
    this.clearPetReaction();
    if (mood === 'happy') {
      this.reactionFace = { eyes: 'round', mouth: 'grin' };
    } else if (mood === 'sad') {
      this.reactionFace = { eyes: 'sleepy', mouth: 'frown' };
    } else {
      this.reactionFace = { eyes: 'sleepy', mouth: 'neutral' };
    }
    this.refreshFace();
    this.reactionRestoreTimer = this.time.delayedCall(mood === 'bored' ? 2200 : 2800, () => {
      this.reactionRestoreTimer = undefined;
      this.reactionFace = undefined;
      this.refreshFace();
    });
  }

  private setFighterName(name: string): void {
    this.fighterName = name.trim().slice(0, 14) || (t('defaultFighterName') as string);
    this.fighterNameText?.setText(this.fighterName);
    this.persistDraft();
  }

  private promptFighterName(): void {
    new FighterNameOverlay(this, {
      currentName: this.fighterName,
      onPick: (name) => this.setFighterName(name),
      onClose: () => {},
    });
  }

  private sanitizeCosmetics(cosmetics: FaceCosmetics): FaceCosmetics {
    const owned = this.progress.ownedCosmetics;
    return {
      eyes: firstOwnedOption(owned, 'eyes', EYE_OPTIONS, cosmetics.eyes),
      mouth: firstOwnedOption(owned, 'mouth', MOUTH_OPTIONS, cosmetics.mouth),
      hair: firstOwnedOption(owned, 'hair', HAIR_OPTIONS, cosmetics.hair),
      outfit: firstOwnedOption(owned, 'outfit', OUTFIT_OPTIONS, cosmetics.outfit),
      shoes: firstOwnedOption(owned, 'shoes', SHOE_OPTIONS, cosmetics.shoes),
      accessory: firstOwnedOption(
        owned,
        'accessory',
        ACCESSORY_OPTIONS,
        cosmetics.accessory,
      ),
      hairColor: (() => {
        const idx = HAIR_COLORS.indexOf(cosmetics.hairColor);
        if (idx >= 0 && owned.includes(colorCosmeticId(idx))) {
          return cosmetics.hairColor;
        }
        return firstOwnedColor(owned);
      })(),
    };
  }

  private petBlink(): void {
    if (this.reactionFace) {
      return;
    }
    this.blinkEyes = 'sleepy';
    this.refreshFace();
    this.time.delayedCall(160, () => {
      this.blinkEyes = undefined;
      this.refreshFace();
    });
  }

  private refreshFace(): void {
    this.fighterRig?.refreshFace(this.faceForDisplay());
  }

  private persistDraft(): void {
    if (this.suppressDraftPersist) {
      return;
    }
    saveFighterDraft({
      grid: cloneGrid(this.grid),
      cosmetics: { ...this.cosmetics },
      name: this.fighterName,
      equippedPotions: [...this.equippedPotions],
    });
  }

  /** Drop locked materials and cells outside the body silhouette. */
  private sanitizeGrid(grid: PixelGrid): PixelGrid {
    const stripped = stripGridToSilhouette(grid);
    return stripped.map((row) =>
      row.map((cell) => (cell && this.unlocked.has(cell) ? cell : null)),
    );
  }

  private drawForgeBackgroundStripes(bg: Phaser.GameObjects.Graphics): void {
    drawForgeBackground(this);

    bg.setDepth(-2);
    bg.fillStyle(0xffd66f, 0.1);
    bg.fillCircle(GAME_WIDTH / 2, 170, 270);
    [
      { width: 210, alpha: 0.34 },
      { width: 260, alpha: 0.12 },
      { width: 310, alpha: 0.07 },
      { width: 350, alpha: 0.04 },
    ].forEach(({ width, alpha }) => {
      bg.fillStyle(0x16213c, alpha);
      bg.fillRect(0, 0, width, GAME_HEIGHT);
      bg.fillRect(GAME_WIDTH - width, 0, width, GAME_HEIGHT);
    });
    bg.fillStyle(0x0d1731, 0.22);
    bg.fillRect(0, GAME_HEIGHT - 130, GAME_WIDTH, 130);
  }

  private getPaletteLayoutMetrics(materialCount: number): {
    colCount: number;
    colWidth: number;
    rowH: number;
    swatchSize: number;
  } {
    // Two columns preserve readable tags even with all 23 release materials.
    // The crowded 12-row layout still fits inside the 520 px palette panel.
    const crowded = materialCount > 14;
    const colCount = materialCount > 7 ? 2 : 1;
    const colWidth = colCount === 2 ? 146 : 220;
    const rowH =
      crowded
        ? 38
        : colCount === 2
          ? this.isTouchUi
            ? 44
            : 40
          : this.isTouchUi
            ? 58
            : 52;
    const swatchSize =
      crowded
        ? 28
        : colCount === 2
        ? this.isTouchUi
          ? 34
          : 32
        : this.isTouchUi
          ? 44
          : 40;

    return { colCount, colWidth, rowH, swatchSize };
  }

  private drawChrome(): void {
    const bg = this.add.graphics().setDepth(-1);
    this.drawForgeBackgroundStripes(bg);

    const columns = this.add.graphics().setDepth(0);
    drawRoundedPanel(columns, 16, 90, 340, 520, 18, 0x20283d, 0x79684f);
    drawRoundedPanel(columns, GAME_WIDTH - 356, 90, 340, 344, 18, 0x20283d, 0x79684f);
    columns.fillStyle(0x36aeea, 0.75);
    columns.fillRoundedRect(34, 106, 82, 4, 2);
    columns.fillStyle(0xf6b93b, 0.75);
    columns.fillRoundedRect(GAME_WIDTH - 338, 106, 112, 4, 2);

    const title = this.add.graphics().setDepth(0);
    drawRoundedPanel(title, GAME_WIDTH / 2 - 330, 12, 660, 68, 18, 0x262f47, 0x887355);
    title.fillStyle(0xf6b93b, 0.92);
    title.fillRoundedRect(GAME_WIDTH / 2 - 90, 22, 180, 5, 3);
    for (const x of [GAME_WIDTH / 2 - 298, GAME_WIDTH / 2 + 298]) {
      title.fillStyle(0x7985b8, 0.8);
      title.fillCircle(x, 46, 3.5);
      title.fillStyle(0xdce4ff, 0.7);
      title.fillCircle(x - 1, 45, 1.1);
    }
    this.add
      .text(GAME_WIDTH / 2, 38, t('forgeTitle') as string, {
        fontFamily: UI_FONT,
        fontSize: '24px',
        color: '#ffffff',
        fontStyle: 'bold',
        stroke: '#11152c',
        strokeThickness: 3,
        shadow: { offsetX: 0, offsetY: 3, color: '#11152c', blur: 0, fill: true, stroke: false },
      })
      .setOrigin(0.5)
      .setDepth(1);

    const headerY = 64;
    if (this.progress.shopUnlocked) {
      this.coinLabel = createCoinLabel(this, GAME_WIDTH / 2, headerY, this.progress.coins, {
        color: uiTheme.textSecondary,
      });
    } else {
      this.add
        .text(
          GAME_WIDTH / 2,
          headerY,
          t('forgeFirstFighter') as string,
          {
            fontFamily: UI_FONT,
            fontSize: '12px',
            color: uiTheme.textSecondary,
          },
        )
        .setOrigin(0.5)
        .setDepth(1);
    }

    if (LEGACY_META_UI) {
      const nameX = this.gridOriginX + (FIGHTER_GRID_WIDTH * this.cellSize) / 2;
      const nameY = ForgeScene.NAME_Y;
      this.fighterNameText = this.add
        .text(nameX, nameY, this.fighterName, {
          fontFamily: UI_FONT,
          fontSize: '16px',
          color: '#8ce56f',
        })
        .setOrigin(0.5)
        .setDepth(1)
        .setInteractive({ useHandCursor: true });
      this.fighterNameText.on('pointerdown', () => this.playPetReaction('happy'));
      const editIcon = this.add.graphics();
      drawEditIcon(editIcon, 14);
      createIconButton(this, nameX + 78, nameY, 34, 34, editIcon, () => this.promptFighterName(), {
        panelFill: 0x3b426c,
        panelStroke: 0x6570a4,
        depth: 6,
      });
      const buildsIcon = this.add.graphics();
      drawChestIcon(buildsIcon, 14);
      createIconButton(this, nameX - 78, nameY, 34, 34, buildsIcon, () => this.openBuildSlots(), {
        panelFill: 0x3b426c,
        panelStroke: 0x6570a4,
        depth: 6,
      });
    }

    const hintByStep = t('firstBattleReady') as string;
    if (this.progress.onboardingStep < 3) {
      this.add
        .text(GAME_WIDTH / 2, 96, hintByStep, {
          fontFamily: UI_FONT,
          fontSize: '13px',
          color: '#a5563a',
        })
        .setOrigin(0.5)
        .setDepth(1);
    }

    const gridW = FIGHTER_GRID_WIDTH * this.cellSize;
    const gridH = FIGHTER_GRID_HEIGHT * this.cellSize;
    const frame = this.add.graphics().setDepth(0);
    drawRoundedPanel(
      frame,
      this.gridOriginX - 16,
      this.gridOriginY - 16,
      gridW + 32,
      gridH + 32,
      18,
      0x4d5279,
      0x818bb8,
    );
    frame.lineStyle(3, 0xf6b93b, 0.7);
    const corner = 14;
    const left = this.gridOriginX - 9;
    const top = this.gridOriginY - 9;
    const right = this.gridOriginX + gridW + 9;
    const bottom = this.gridOriginY + gridH + 9;
    frame.lineBetween(left, top + corner, left, top);
    frame.lineBetween(left, top, left + corner, top);
    frame.lineBetween(right - corner, top, right, top);
    frame.lineBetween(right, top, right, top + corner);
    frame.lineBetween(left, bottom - corner, left, bottom);
    frame.lineBetween(left, bottom, left + corner, bottom);
    frame.lineBetween(right - corner, bottom, right, bottom);
    frame.lineBetween(right, bottom - corner, right, bottom);
  }

  private createGrid(): void {
    this.gridGraphics = this.add.graphics().setDepth(2);
    this.shopTutorialTargetGraphics = this.add.graphics().setDepth(4);
    this.fighterRig = new ForgeFighterRig(
      this,
      this.materials,
      this.gridOriginX,
      this.gridOriginY,
      this.cellSize,
    );

    const gridW = FIGHTER_GRID_WIDTH * this.cellSize;
    const gridH = FIGHTER_GRID_HEIGHT * this.cellSize;
    const pad = this.add
      .rectangle(
        this.gridOriginX + gridW / 2,
        this.gridOriginY + gridH / 2,
        gridW,
        gridH,
        0x000000,
        0,
      )
      .setDepth(5)
      .setInteractive({ useHandCursor: true });

    pad.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.fighterRig.pauseForDrawing();
      this.lastInteractionMs = this.time.now;
      this.boredShown = false;
      if (this.activeTool === 'fill') {
        this.applyFillAtPointer(pointer);
        return;
      }
      this.isPainting = true;
      this.lastPaintKey = '';
      this.paintAtPointer(pointer);
    });
    pad.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.isPainting && pointer.isDown) {
        this.fighterRig.notifyDrawing();
        this.paintAtPointer(pointer);
      }
    });
    this.input.on('pointerup', () => {
      this.isPainting = false;
      this.lastPaintKey = '';
    });
  }

  private createPalette(): void {
    this.paletteLayer?.destroy();
    this.paletteBounds.clear();
    this.paletteLayer = this.add.container(0, 0).setDepth(3);
    const layer = this.paletteLayer;

    const startX = 48;
    const startY = this.getPaletteStartY();
    const unlockedMaterials = ALL_FORGE_MATERIALS.filter((id) => this.unlocked.has(id));
    const { colCount, colWidth, rowH, swatchSize } = this.getPaletteLayoutMetrics(
      unlockedMaterials.length,
    );

    const title = this.add
      .text(startX, startY - 30, t('materials') as string, {
        fontFamily: UI_FONT,
        fontSize: '14px',
        color: uiTheme.textSecondary,
      })
      .setOrigin(0, 0);
    layer.add(title);

    unlockedMaterials.forEach((id, index) => {
      const material = this.materials.getById(id);
      if (!material) {
        return;
      }
      const col = index % colCount;
      const row = Math.floor(index / colCount);
      const x = startX + col * colWidth;
      const y = startY + row * rowH;
      const cx = x + swatchSize / 2;
      const cy = y + swatchSize / 2;

      const swatch = createMaterialPixel(this, this.materials, id, cx, cy, swatchSize);
      const rowX = x;
      const rowY = y;
      const rowWidth = colWidth - 4;
      const rowHeight = rowH - 4;
      this.paletteBounds.set(id, { x: cx, y: cy, size: swatchSize, rowX, rowY, rowWidth, rowHeight });
      layer.add(swatch);

      const tags = getMaterialGameplayTags(this.materials, id);
      const dense = unlockedMaterials.length > 14;
      const compact = colCount >= 2;
      const labelGap = dense ? 5 : compact ? 8 : 12;
      const labelWidth = compact ? colWidth - swatchSize - labelGap : 160;
      const nameSize = dense ? '10px' : compact ? '11px' : '13px';
      const roleSize = dense ? '8px' : compact ? '9px' : '11px';
      const labelX = cx + swatchSize / 2 + labelGap;

      const nameY = dense ? cy - 13 : compact ? cy - 13 : cy - 17;
      const strengthY = dense ? cy - 2 : compact ? cy + 1 : cy;
      const weaknessY = dense ? cy + 9 : compact ? cy + 12 : cy + 15;
      const nameLabel = this.add
        .text(labelX, nameY, materialName(id, material.name), {
            fontFamily: UI_FONT,
            fontSize: nameSize,
            color: uiTheme.textPrimary,
          })
        .setOrigin(0, 0);
      if (compact) {
        nameLabel.setFixedSize(labelWidth, 14);
      }
      layer.add(nameLabel);

      const strengthLabel = this.add
        .text(labelX, strengthY, materialStrengthTag(tags.strength), {
            fontFamily: UI_FONT,
            fontSize: roleSize,
            color: uiTheme.textSecondary,
          })
        .setOrigin(0, 0);
      if (compact) {
        strengthLabel.setFixedSize(labelWidth, 10);
      }
      layer.add(strengthLabel);

      if (tags.weakness) {
        const weaknessLabel = this.add
          .text(labelX, weaknessY, `⚠ ${materialWeaknessTag(tags.weakness)}`, {
            fontFamily: UI_FONT,
            fontSize: dense ? '8px' : compact ? '8px' : '9px',
            color: '#f6b36b',
          })
          .setOrigin(0, 0);
        if (compact) {
          weaknessLabel.setFixedSize(labelWidth, 10);
        }
        layer.add(weaknessLabel);
      }

      const rowTarget = this.add
        .rectangle(
          rowX + rowWidth / 2,
          rowY + rowHeight / 2,
          rowWidth,
          rowHeight,
          0xffffff,
          0.001,
        )
        .setInteractive({ useHandCursor: true });
      rowTarget.on('pointerdown', () => this.onPaletteClick(id));
      layer.add(rowTarget);
    });

    this.paletteSelectionOutline = this.add.graphics().setDepth(4);
  }

  private rebuildPalette(): void {
    this.createPalette();
    this.refreshPaletteSelection();
  }

  private applyShopProgress(): void {
    this.progress = loadProgress();
    this.refreshCoinBalance();
    this.unlocked = getUnlockedMaterials(this.progress);
    this.weightLimit = getWeightLimit(this.progress);
    this.cosmetics = this.sanitizeCosmetics({ ...this.cosmetics });
    this.refreshCosmeticLabels();
    this.refreshWeight();
    this.retentionPanel?.refresh(this.progress);
  }

  private refreshCoinBalance(): void {
    this.coinLabel?.setAmount(this.progress.coins);
  }

  private onPaletteClick(id: MaterialId): void {
    if (!this.unlocked.has(id)) {
      const price = getMaterialShopPrice(id);
      if (this.progress.shopUnlocked) {
        this.warnText.setText(
          (t('materialInShop') as (name: string, price: number) => string)(materialName(id, this.materials.getById(id)?.name ?? id), price),
        );
      } else {
        this.warnText.setText((t('materialLater') as (name: string) => string)(materialName(id, this.materials.getById(id)?.name ?? id)));
      }
      return;
    }
    this.selectedMaterial = id;
    this.selectTool('pencil');
    this.refreshPaletteSelection();
    this.warnText.setText('');
    if (this.progress.onboardingStep === 0) {
      this.progress = advanceOnboardingStep(1);
      this.refreshAll();
      this.setupForgeTutorial();
    }
  }

  private createToolBar(): void {
    const y = this.toolBarCenterY();
    const tools: ForgeTool[] = ['pencil', 'eraser', 'fill'];

    tools.forEach((tool, i) => {
      const btn = createForgeToolButton(this, this.toolButtonCenterX(i), y, tool, (t) => this.selectTool(t));
      this.toolButtons.set(tool, btn);
    });

    this.toolHintText = this.add
      .text(GAME_WIDTH / 2, y + (this.isTouchUi ? 40 : 34), getToolTitle('pencil'), {
        fontFamily: UI_FONT,
        fontSize: '11px',
        color: uiTheme.textSecondary,
      })
      .setOrigin(0.5)
      .setDepth(6);

    if (!this.isTouchUi && this.progress.onboardingStep >= 3) {
      this.add
        .text(GAME_WIDTH / 2, y + 50, t('mouseInstructions') as string, {
          fontFamily: UI_FONT,
          fontSize: '10px',
          color: uiTheme.textSecondary,
        })
        .setOrigin(0.5)
        .setAlpha(0.7)
        .setDepth(6);
    }

    this.selectTool('pencil');
  }

  private createPotionSlots(): void {
    if (!isPotionsTabUnlocked(this.progress)) {
      return;
    }

    const startX = this.rightColX();
    const labelY = this.computePotionSlotsY();
    const slotSize = 72;
    const slotGap = 16;
    const rowWidth = MAX_POTION_SLOTS * slotSize + (MAX_POTION_SLOTS - 1) * slotGap;
    const buttonY = labelY + 16 + 10 + slotSize / 2;

    this.add
      .text(startX + rowWidth / 2, labelY, t('potionsInBattle') as string, {
        fontFamily: UI_FONT,
        fontSize: '13px',
        color: uiTheme.textPrimary,
      })
      .setOrigin(0.5, 0)
      .setDepth(10);

    for (let i = 0; i < MAX_POTION_SLOTS; i += 1) {
      const x = startX + slotSize / 2 + i * (slotSize + slotGap);
      const btn = PotionView.createForgeSlot(this, x, buttonY, () => this.openPotionPicker(i));
      btn.setDepth(7);
      btn.setEquipped(this.equippedPotions[i]);
      this.potionSlotButtons.push(btn);
    }
  }

  private refreshPotionSlot(slot: number): void {
    this.potionSlotButtons[slot]?.setEquipped(this.equippedPotions[slot]);
  }

  private openPotionPicker(slot: number): void {
    this.potionPickerOverlay?.destroy();
    this.potionPickerOverlay = new PotionPickerOverlay(this, {
      slotIndex: slot,
      onSelect: (id) => {
        this.equippedPotions[slot] = id;
        this.refreshPotionSlot(slot);
        this.persistDraft();
        this.potionPickerOverlay?.destroy();
        this.potionPickerOverlay = undefined;
      },
      onClose: () => {
        this.potionPickerOverlay?.destroy();
        this.potionPickerOverlay = undefined;
      },
    });
  }

  private selectTool(tool: ForgeTool): void {
    this.activeTool = tool;
    for (const [id, btn] of this.toolButtons) {
      (btn as Phaser.GameObjects.Container & { setToolActive?: (a: boolean) => void }).setToolActive?.(
        id === tool,
      );
    }
    this.toolHintText?.setText(getToolTitle(tool));
  }

  private createCosmeticControls(): void {
    if (this.progress.onboardingStep < 1) {
      return;
    }

    const startX = this.rightColX();
    const y = ForgeScene.COSMETICS_START_Y;
    this.add
      .text(startX + 16, y - 52, t('appearance') as string, {
        fontFamily: UI_FONT,
        fontSize: '11px',
        color: '#ffd86b',
        fontStyle: 'bold',
      })
      .setDepth(6);
    this.add
      .text(startX + 16, y - 38, t('appearanceHint') as string, {
        fontFamily: UI_FONT,
        fontSize: '9px',
        color: uiTheme.textSecondary,
        wordWrap: { width: ForgeScene.RIGHT_CONTENT_W - 32, useAdvancedWrap: true },
      })
      .setOrigin(0, 0)
      .setDepth(6);
    createRoundedTextButton(this, startX + ForgeScene.RIGHT_CONTENT_W / 2, y, t('openWardrobe') as string, () => {
      this.openCosmeticInventory();
    }, {
      width: ForgeScene.RIGHT_CONTENT_W,
      minHeight: this.isTouchUi ? 56 : 48,
      fontSize: this.isTouchUi ? 16 : 14,
      color: uiTheme.textPrimary,
      panelFill: 0x3a465f,
      panelStroke: uiTheme.warmStroke,
      depth: 6,
    });
  }

  private openCosmeticInventory(): void {
    if (this.cosmeticInventoryOverlay) {
      return;
    }
    this.cosmeticInventoryOverlay = new CosmeticInventoryOverlay(this, {
      ownedIds: this.progress.ownedCosmetics,
      current: this.cosmetics,
      onEquip: (cosmetics) => {
        this.clearPetReaction();
        this.cosmetics = this.sanitizeCosmetics(cosmetics);
        this.refreshFace();
        this.persistDraft();
      },
      onClose: () => {
        this.cosmeticInventoryOverlay = undefined;
      },
    });
  }

  private refreshCosmeticLabels(): void {
    if (this.progress.onboardingStep < 1) {
      return;
    }
    const eyes = EYE_OPTIONS.find((o) => o.id === this.cosmetics.eyes);
    const mouth = MOUTH_OPTIONS.find((o) => o.id === this.cosmetics.mouth);
    const hair = HAIR_OPTIONS.find((o) => o.id === this.cosmetics.hair);
    this.cosmeticLabels.get('eyes')?.setText(eyes ? cosmeticLabel(eyes.id, eyes.label) : '');
    this.cosmeticLabels.get('mouth')?.setText(mouth ? cosmeticLabel(mouth.id, mouth.label) : '');
    this.cosmeticLabels.get('hair')?.setText(hair ? cosmeticLabel(hair.id, hair.label) : '');
    const colorLabel = this.cosmeticLabels.get('hairColor');
    if (colorLabel) {
      colorLabel.setText(`#${(HAIR_COLORS.indexOf(this.cosmetics.hairColor) + 1)}`);
      colorLabel.setColor(`#${this.cosmetics.hairColor.toString(16).padStart(6, '0')}`);
    }
  }

  private createBudgetAndStats(): void {
    this.warnText = this.add
      .text(GAME_WIDTH / 2, 168, '', {
        fontFamily: UI_FONT,
        fontSize: '13px',
        color: '#a5563a',
      })
      .setOrigin(0.5)
      .setDepth(6);

    if (this.progress.onboardingStep < 1) {
      this.statsPanelX = this.rightColX();
      this.statsPanelY = this.computeStatsPanelY();
      this.weightText = this.add.text(0, 0, '').setVisible(false);
      this.weightBar = this.add.graphics().setVisible(false);
      this.statsText = this.add.text(0, 0, '').setVisible(false);
      this.synergyText = this.add.text(0, 0, '').setVisible(false);
      return;
    }

    this.statsPanelX = this.rightColX();
    this.statsPanelY = this.computeStatsPanelY();
    const panel = this.add.graphics().setDepth(4);
    drawRoundedPanel(
      panel,
      this.statsPanelX,
      this.statsPanelY,
      ForgeScene.STATS_PANEL_W,
      ForgeScene.STATS_PANEL_H,
      12,
      uiTheme.panelFill,
      uiTheme.panelStrokeSoft,
    );

    this.add
      .text(this.statsPanelX + 16, this.statsPanelY + 12, t('fighterReadiness') as string, {
        fontFamily: UI_FONT,
        fontSize: '11px',
        color: '#ffd86b',
        fontStyle: 'bold',
      })
      .setOrigin(0, 0)
      .setDepth(5);

    this.weightText = this.add
      .text(this.statsPanelX + 16, this.statsPanelY + 34, '', {
        fontFamily: UI_FONT,
        fontSize: '12px',
        color: uiTheme.textPrimary,
      })
      .setOrigin(0, 0)
      .setDepth(5);

    this.weightBar = this.add.graphics().setDepth(5);

    this.statsText = this.add
      .text(this.statsPanelX + 16, this.statsPanelY + 76, '', {
        fontFamily: UI_FONT,
        fontSize: '12px',
        color: uiTheme.textPrimary,
        lineSpacing: 5,
      })
      .setOrigin(0, 0)
      .setDepth(5);

    this.synergyText = this.add
      .text(this.statsPanelX + 16, this.statsPanelY + 146, '', {
        fontFamily: UI_FONT,
        fontSize: '10px',
        color: '#ffd86b',
        fontStyle: 'bold',
        wordWrap: { width: ForgeScene.STATS_PANEL_W - 32, useAdvancedWrap: true },
      })
      .setOrigin(0, 0)
      .setDepth(5);

  }

  private createActionButtons(): void {
    const y = GAME_HEIGHT - 60;
    const inOnboarding = this.progress.onboardingStep < 3;

    if (this.progress.shopUnlocked) {
      createShopNavButton(this, 96, 38, () => this.openShop(), {
        width: 172,
        minHeight: 52,
        depth: 20,
      });
    }

    createRoundedTextButton(this, GAME_WIDTH / 2, y, (inOnboarding ? t('watchFight') : t('battle')) as string, () => this.startBattle(), {
      width: this.isTouchUi ? 300 : 284,
      minHeight: this.isTouchUi ? 64 : 58,
      fontSize: this.isTouchUi ? 22 : 20,
      color: uiTheme.textOnAccent,
      panelFill: uiTheme.battle,
      panelStroke: uiTheme.battleStroke,
      depth: 20,
    });

    if (!inOnboarding) {
      createRoundedTextButton(
        this,
        this.rightColX() + ForgeScene.RIGHT_CONTENT_W / 2,
        y,
        t('bossMap') as string,
        () => this.openBossMap(),
        {
          width: ForgeScene.RIGHT_CONTENT_W,
          minHeight: this.isTouchUi ? 58 : 52,
          fontSize: this.isTouchUi ? 17 : 15,
          color: uiTheme.textPrimary,
          panelFill: uiTheme.panelFill,
          panelStroke: uiTheme.warmStroke,
          depth: 20,
        },
      );
    }

    if (LEGACY_META_UI) {
      createRoundedTextButton(this, GAME_WIDTH / 2 + 74, y, `🎲  ${t('random') as string}`, () => this.randomize());
      createRoundedTextButton(this, this.rightColX() + ForgeScene.RIGHT_CONTENT_W / 2, 558, `🏆  ${t('dailyArenaButton') as string}`, () => this.startBattle(undefined, true), {
        width: ForgeScene.RIGHT_CONTENT_W,
      });
      createRoundedTextButton(this, GAME_WIDTH / 2 - 74, y, `👕  ${t('presets') as string}`, () => this.openBuildPresets());
    }
  }

  private createNextBossBrief(): void {
    if (this.progress.onboardingStep < 3) {
      return;
    }

    const brief = getBossBriefSource(this.selectedEnemyIndex);
    const x = this.rightColX();
    const y = 452;
    const width = ForgeScene.RIGHT_CONTENT_W;
    const height = 146;
    const panel = this.add.graphics().setDepth(4);
    drawRoundedPanel(panel, x, y, width, height, 12, uiTheme.panelFill, uiTheme.panelStrokeSoft);

    this.add
      .text(x + 16, y + 12, t('nextBossBrief') as string, {
        fontFamily: UI_FONT,
        fontSize: '11px',
        color: '#ffd86b',
        fontStyle: 'bold',
      })
      .setOrigin(0, 0)
      .setDepth(5);

    this.nextBossNameText = this.add
      .text(x + 16, y + 34, bossName(brief.enemyIndex, brief.fallbackName), {
        fontFamily: UI_FONT,
        fontSize: '16px',
        color: uiTheme.textPrimary,
        fontStyle: 'bold',
      })
      .setOrigin(0, 0)
      .setDepth(5);

    const warning = brief.variant === 'baseline'
      ? t('bossBaselineWarning') as string
      : bossCounterHint(brief.enemyIndex, brief.fallbackWarning);
    this.nextBossWarningText = this.add
      .text(x + 16, y + 62, warning, {
        fontFamily: UI_FONT,
        fontSize: '11px',
        color: uiTheme.textSecondary,
        lineSpacing: 3,
        wordWrap: { width: width - 32, useAdvancedWrap: true },
      })
      .setOrigin(0, 0)
      .setDepth(5);
  }

  private refreshNextBossBrief(): void {
    if (!this.nextBossNameText || !this.nextBossWarningText) {
      return;
    }
    const brief = getBossBriefSource(this.selectedEnemyIndex);
    this.nextBossNameText.setText(bossName(brief.enemyIndex, brief.fallbackName));
    this.nextBossWarningText.setText(
      brief.variant === 'baseline'
        ? (t('bossBaselineWarning') as string)
        : bossCounterHint(brief.enemyIndex, brief.fallbackWarning),
    );
  }

  private openBossMap(): void {
    if (this.bossMapOverlay || this.progress.onboardingStep < 3) {
      return;
    }
    this.bossMapOverlay = new BossMapOverlay(
      this,
      this.progress,
      {
        onSelectBoss: (enemyIndex) => {
          this.selectedEnemyIndex = enemyIndex;
          this.refreshNextBossBrief();
        },
        onPickBoss: (enemyIndex) => {
          this.bossMapOverlay = undefined;
          this.selectedEnemyIndex = enemyIndex;
          this.refreshNextBossBrief();
          this.startBattle(enemyIndex);
        },
        onClose: () => {
          this.bossMapOverlay = undefined;
        },
      },
      this.selectedEnemyIndex,
    );
  }

  private pointerToCell(pointer: Phaser.Input.Pointer): { x: number; y: number } | null {
    const localX = pointer.worldX - this.gridOriginX;
    const localY = pointer.worldY - this.gridOriginY;
    const gridW = FIGHTER_GRID_WIDTH * this.cellSize;
    const gridH = FIGHTER_GRID_HEIGHT * this.cellSize;
    if (localX < 0 || localY < 0 || localX >= gridW || localY >= gridH) {
      return null;
    }
    return {
      x: Math.floor(localX / this.cellSize),
      y: Math.floor(localY / this.cellSize),
    };
  }

  private paintAtPointer(pointer: Phaser.Input.Pointer): void {
    const cell = this.pointerToCell(pointer);
    if (!cell || !isPaintableCell(cell.x, cell.y)) {
      return;
    }
    const key = cellKey(cell.x, cell.y);
    if (key === this.lastPaintKey) {
      return;
    }
    this.lastPaintKey = key;

    const erase = pointer.rightButtonDown() || this.activeTool === 'eraser';
    if (erase) {
      if (this.grid[cell.y][cell.x] !== null) {
        this.grid[cell.y][cell.x] = null;
        playForgeErase();
        this.fighterRig.notifyDrawing();
        this.refreshAll();
      }
      return;
    }

    const previous = this.grid[cell.y][cell.x];
    if (previous === this.selectedMaterial) {
      return;
    }
    if (!this.canAfford(this.selectedMaterial, previous)) {
      this.warnText.setText(t('tooHeavy') as string);
      return;
    }
    this.grid[cell.y][cell.x] = this.selectedMaterial;
    spawnForgePaintBurst(
      this,
      this.gridOriginX + (cell.x + 0.5) * this.cellSize,
      this.gridOriginY + (cell.y + 0.5) * this.cellSize,
      this.materials.getColor(this.selectedMaterial),
    );
    this.warnText.setText('');
    playForgePaint();
    if (LEGACY_META_UI) {
      bumpAndSaveDailyTask('paint_cells');
      this.progress = loadProgress();
      this.retentionPanel?.refresh(this.progress);
    }
    this.fighterRig.notifyDrawing();
    this.refreshAll();
    this.updateOnboardingAfterPaint();
    this.updateShopTutorialAfterPaint();
  }

  private applyFillAtPointer(pointer: Phaser.Input.Pointer): void {
    const cell = this.pointerToCell(pointer);
    if (!cell || !isPaintableCell(cell.x, cell.y)) {
      return;
    }
    if (pointer.rightButtonDown()) {
      this.floodErase(cell.x, cell.y);
    } else {
      this.floodFill(cell.x, cell.y);
    }
  }

  private collectFloodRegion(startX: number, startY: number): [number, number][] {
    const target = this.grid[startY][startX];
    const visited = new Set<string>();
    const queue: [number, number][] = [[startX, startY]];
    const region: [number, number][] = [];

    while (queue.length > 0) {
      const [x, y] = queue.shift()!;
      const key = cellKey(x, y);
      if (visited.has(key) || !isPaintableCell(x, y)) {
        continue;
      }
      if (this.grid[y][x] !== target) {
        continue;
      }
      visited.add(key);
      region.push([x, y]);
      queue.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    return region;
  }

  private floodFill(startX: number, startY: number): void {
    const target = this.grid[startY][startX];
    if (target === this.selectedMaterial) {
      return;
    }
    const region = this.collectFloodRegion(startX, startY);
    let extraWeight = 0;
    for (const [x, y] of region) {
      const prev = this.grid[y][x];
      extraWeight += this.cellWeight(this.selectedMaterial) - (prev ? this.cellWeight(prev) : 0);
    }
    if (this.gridWeight(this.grid) + extraWeight > this.weightLimit) {
      this.warnText.setText(t('tooHeavyFill') as string);
      return;
    }
    for (const [x, y] of region) {
      this.grid[y][x] = this.selectedMaterial;
    }
    this.warnText.setText('');
    if (LEGACY_META_UI) {
      bumpAndSaveDailyTask('paint_cells', region.length);
      this.progress = loadProgress();
      this.retentionPanel?.refresh(this.progress);
    }
    this.fighterRig.notifyDrawing();
    this.refreshAll();
  }

  private floodErase(startX: number, startY: number): void {
    if (this.grid[startY][startX] === null) {
      return;
    }
    for (const [x, y] of this.collectFloodRegion(startX, startY)) {
      this.grid[y][x] = null;
    }
    this.fighterRig.notifyDrawing();
    this.refreshAll();
  }

  private randomize(): void {
    const pool = ALL_FORGE_MATERIALS.filter((id) => this.unlocked.has(id));
    const loadout: FighterLoadout = {
      head: pool[Phaser.Math.Between(0, pool.length - 1)],
      torso: pool[Phaser.Math.Between(0, pool.length - 1)],
      arms: pool[Phaser.Math.Between(0, pool.length - 1)],
      legs: pool[Phaser.Math.Between(0, pool.length - 1)],
    };
    let candidate = assembleFighterGrid(loadout);
    // If a random premium build exceeds the weight cap, fall back to the cheap starter.
    if (this.gridWeight(candidate) > this.weightLimit) {
      candidate = assembleFighterGrid(createDefaultLoadout());
    }
    this.grid = candidate;
    this.refreshAll();
  }

  private cellWeight(id: MaterialId): number {
    return this.materials.getPixelMass(id);
  }

  private gridWeight(grid: PixelGrid): number {
    return computeGridWeight(grid, this.materials);
  }

  private canAfford(id: MaterialId, replacing: MaterialId | null): boolean {
    const delta = this.cellWeight(id) - (replacing ? this.cellWeight(replacing) : 0);
    return this.gridWeight(this.grid) + delta <= this.weightLimit;
  }

  private refreshAll(): void {
    this.gridGraphics.clear();
    this.shopTutorialTargetGraphics.clear();
    drawGridBackground(
      this.gridGraphics,
      this.gridOriginX,
      this.gridOriginY,
      FIGHTER_GRID_WIDTH,
      FIGHTER_GRID_HEIGHT,
      this.cellSize,
    );

    if (this.progress.onboardingStep === 1) {
      for (const [x, y] of ONBOARDING_TARGET_CELLS) {
        if (this.grid[y][x] !== null) {
          continue;
        }
        const px = this.gridOriginX + x * this.cellSize;
        const py = this.gridOriginY + y * this.cellSize;
        this.gridGraphics.fillStyle(0x8ce56f, 0.24);
        this.gridGraphics.fillRect(px + 2, py + 2, this.cellSize - 4, this.cellSize - 4);
        this.gridGraphics.lineStyle(2, 0x8ce56f, 0.82);
        this.gridGraphics.strokeRect(px + 2, py + 2, this.cellSize - 4, this.cellSize - 4);
      }
    }

    if (this.progress.shopTutorialStep === 2) {
      for (const [x, y] of SHOP_TUTORIAL_TARGET_CELLS) {
        if (this.grid[y][x] === 'copper') {
          continue;
        }
        const px = this.gridOriginX + x * this.cellSize;
        const py = this.gridOriginY + y * this.cellSize;
        this.shopTutorialTargetGraphics.fillStyle(0x72d6ff, 0.34);
        this.shopTutorialTargetGraphics.fillRect(px + 2, py + 2, this.cellSize - 4, this.cellSize - 4);
        this.shopTutorialTargetGraphics.lineStyle(2, 0x72d6ff, 1);
        this.shopTutorialTargetGraphics.strokeRect(px + 2, py + 2, this.cellSize - 4, this.cellSize - 4);
      }
    }

    for (const label of this.partFrameLabels) {
      label.destroy();
    }
    this.partFrameLabels = drawBodyPartFrames(
      this.gridGraphics,
      this,
      this.gridOriginX,
      this.gridOriginY,
      FIGHTER_GRID_WIDTH,
      FIGHTER_GRID_HEIGHT,
      this.cellSize,
      this.highlightedIncompleteParts,
    );

    this.fighterRig.rebuild(this.grid);

    this.refreshFace();
    this.refreshPaletteSelection();
    this.refreshCosmeticLabels();
    this.refreshWeight();
    this.refreshStats();
    this.persistDraft();
  }

  private refreshPaletteSelection(): void {
    const bounds = this.paletteBounds.get(this.selectedMaterial);
    if (bounds && this.unlocked.has(this.selectedMaterial)) {
      strokeRoundedSelection(this.paletteSelectionOutline, bounds.x, bounds.y, bounds.size);
    } else {
      this.paletteSelectionOutline.clear();
    }
  }

  private refreshWeight(): void {
    if (this.progress.onboardingStep < 1) {
      return;
    }
    const used = this.gridWeight(this.grid);
    const frac = Phaser.Math.Clamp(used / this.weightLimit, 0, 1);
    const over = used > this.weightLimit;
    const loadLabel = over
      ? (t('loadOver') as string)
      : frac < 0.55
        ? (t('loadLight') as string)
        : frac < 0.82
          ? (t('loadNormal') as string)
          : (t('loadLimit') as string);
    this.weightText
      .setText((t('loadStatus') as (label: string) => string)(loadLabel))
      .setColor(over ? '#ff8b73' : frac >= 0.82 ? '#ffd86b' : uiTheme.textPrimary);
    const x = this.statsPanelX + 16;
    const y = this.statsPanelY + 54;
    const w = ForgeScene.STATS_PANEL_W - 32;
    this.weightBar.clear();
    this.weightBar.fillStyle(0x000000, 0.12);
    this.weightBar.fillRoundedRect(x, y, w, 14, 7);
    this.weightBar.fillStyle(over ? 0xb14a34 : uiTheme.accent, 0.95);
    this.weightBar.fillRoundedRect(x, y, Math.max(0, w * frac), 14, 7);
    this.weightBar.lineStyle(1.5, uiTheme.panelStroke, 0.6);
    this.weightBar.strokeRoundedRect(x, y, w, 14, 7);
  }

  private refreshStats(): void {
    if (this.progress.onboardingStep < 1) {
      return;
    }
    const object = PixelObject.fromContent(this.grid, 16);
    if (!object) {
      this.statsText.setText(t('drawFighter') as string);
      return;
    }
    const stats = deriveCharacterStats(object.snapshot(this.materials));
    const engineering = analyzeBuildSynergy(this.grid, this.materials);
    const effectiveAttack = stats.attackPower * engineering.attackMultiplier;
    const effectiveDefense = stats.totalHp * engineering.defenseMultiplier;
    const effectiveMobility = stats.mobility * engineering.mobilityMultiplier;
    const quality = (
      kind: BuildStatKind,
      value: number,
      labels: readonly [string, string, string],
    ): string => labels[getBuildStatTier(kind, value)];
    this.statsText.setText(
      [
        (t('attackStatLine') as (quality: string, value: string) => string)(
          quality('attack', effectiveAttack, t('attackQualities') as readonly [string, string, string]),
          effectiveAttack.toFixed(1),
        ),
        (t('defenseStatLine') as (quality: string, value: string) => string)(
          quality('defense', effectiveDefense, t('defenseQualities') as readonly [string, string, string]),
          String(Math.round(effectiveDefense)),
        ),
        (t('paceStatLine') as (quality: string, value: string) => string)(
          quality('pace', effectiveMobility, t('paceQualities') as readonly [string, string, string]),
          effectiveMobility.toFixed(2),
        ),
      ].join('\n'),
    );
    const tier = (t('buildEngineeringTier') as (tier: string) => string)(engineering.tier);
    this.synergyText
      .setText(
        (t('buildEngineeringLine') as (tier: string, rating: number) => string)(
          tier,
          engineering.ratingPercent,
        ),
      )
      .setColor(engineering.ratingPercent >= 58 ? '#ffd86b' : '#ffb08f');
  }

  private clearOnboardingSpotlight(): void {
    this.onboardingSpotlight?.destroy();
    this.onboardingSpotlight = undefined;
  }

  private onboardingCellsFilled(): number {
    return ONBOARDING_TARGET_CELLS.reduce(
      (total, [x, y]) => total + (this.grid[y][x] !== null ? 1 : 0),
      0,
    );
  }

  private updateOnboardingAfterPaint(): void {
    if (this.progress.onboardingStep !== 1) {
      return;
    }
    const filled = this.onboardingCellsFilled();
    if (filled >= ONBOARDING_TARGET_CELLS.length) {
      this.progress = advanceOnboardingStep(2);
      this.persistDraft();
      this.refreshAll();
    }
    this.setupForgeTutorial();
  }

  private shopTutorialCellsFilled(): number {
    return SHOP_TUTORIAL_TARGET_CELLS.reduce(
      (total, [x, y]) => total + (this.grid[y][x] === 'copper' ? 1 : 0),
      0,
    );
  }

  private gridAttack(grid: PixelGrid): number {
    const object = PixelObject.fromContent(grid, 16);
    if (!object) {
      return 0;
    }
    const attack = deriveCharacterStats(object.snapshot(this.materials)).attackPower;
    const synergy = analyzeBuildSynergy(grid, this.materials);
    return Math.round(attack * synergy.attackMultiplier * 10) / 10;
  }

  private shopTutorialAttackComparison(): { before: number; after: number } {
    const baseline = cloneGrid(this.grid);
    for (const [x, y] of SHOP_TUTORIAL_TARGET_CELLS) {
      baseline[y][x] = 'wood';
    }
    return { before: this.gridAttack(baseline), after: this.gridAttack(this.grid) };
  }

  private updateShopTutorialAfterPaint(): void {
    if (this.progress.shopTutorialStep !== 2) {
      return;
    }
    if (this.shopTutorialCellsFilled() >= SHOP_TUTORIAL_TARGET_CELLS.length) {
      this.progress = setShopTutorialStep(3);
      this.persistDraft();
      this.refreshAll();
    }
    this.setupForgeTutorial();
  }

  private setupForgeTutorial(afterBattleReturn = false): void {
    this.clearOnboardingSpotlight();
    if (this.shopOverlay) {
      return;
    }
    const step = this.progress.onboardingStep;

    if (step === 0) {
      const wood = this.paletteBounds.get('wood');
      if (!wood) {
        return;
      }
      this.onboardingSpotlight = new OnboardingSpotlight(this, {
        focus: {
          x: wood.rowX,
          y: wood.rowY,
          width: wood.rowWidth,
          height: wood.rowHeight,
        },
        stepLabel: (t('tutorialStep') as (step: number, total: number) => string)(1, 3),
        label: t('tutorialChooseMaterial') as string,
        labelX: 188,
        labelY: wood.y + wood.size / 2 + 62,
        panelWidth: 240,
      });
      return;
    }

    if (step === 1) {
      const gridW = FIGHTER_GRID_WIDTH * this.cellSize;
      const gridH = FIGHTER_GRID_HEIGHT * this.cellSize;
      const filled = this.onboardingCellsFilled();
      this.onboardingSpotlight = new OnboardingSpotlight(this, {
        focus: {
          x: this.gridOriginX - 18,
          y: this.gridOriginY - 18,
          width: gridW + 36,
          height: gridH + 36,
        },
        stepLabel: (t('tutorialStep') as (step: number, total: number) => string)(2, 3),
        label: (t('tutorialPaintMissing') as (filled: number, total: number) => string)(
          filled,
          ONBOARDING_TARGET_CELLS.length,
        ),
        labelX: 904,
        labelY: 238,
        panelWidth: 268,
      });
      return;
    }

    if (step === 2) {
      const buttonWidth = this.isTouchUi ? 300 : 284;
      const buttonHeight = this.isTouchUi ? 64 : 58;
      this.onboardingSpotlight = new OnboardingSpotlight(this, {
        focus: {
          x: GAME_WIDTH / 2 - buttonWidth / 2 - 10,
          y: GAME_HEIGHT - 60 - buttonHeight / 2 - 10,
          width: buttonWidth + 20,
          height: buttonHeight + 20,
        },
        stepLabel: (t('tutorialStep') as (step: number, total: number) => string)(3, 3),
        label: t('tutorialStartBattle') as string,
        labelX: GAME_WIDTH / 2,
        labelY: GAME_HEIGHT - 146,
        panelWidth: 300,
      });
      return;
    }

    const shopStep = this.progress.shopTutorialStep;
    if (shopStep === 1) {
      this.onboardingSpotlight = new OnboardingSpotlight(this, {
        focus: { x: 8, y: 8, width: 176, height: 60 },
        stepLabel: (t('tutorialStep') as (step: number, total: number) => string)(1, 3),
        label: t('shopTutorialBuyCopper') as string,
        labelX: 238,
        labelY: 104,
        panelWidth: 268,
        onFocusClick: () => this.openShop('copper'),
      });
      return;
    }

    if (shopStep === 2) {
      const gridW = FIGHTER_GRID_WIDTH * this.cellSize;
      const gridH = FIGHTER_GRID_HEIGHT * this.cellSize;
      this.onboardingSpotlight = new OnboardingSpotlight(this, {
        focus: {
          x: this.gridOriginX - 18,
          y: this.gridOriginY - 18,
          width: gridW + 36,
          height: gridH + 36,
        },
        stepLabel: (t('tutorialStep') as (step: number, total: number) => string)(2, 3),
        label: (t('shopTutorialPaintCopperArm') as (filled: number, total: number) => string)(
          this.shopTutorialCellsFilled(),
          SHOP_TUTORIAL_TARGET_CELLS.length,
        ),
        labelX: 904,
        labelY: 238,
        panelWidth: 292,
      });
      return;
    }

    if (shopStep === 3) {
      const comparison = this.shopTutorialAttackComparison();
      const completeLesson = (): void => {
        if (this.progress.shopTutorialStep !== 3) {
          return;
        }
        this.progress = setShopTutorialStep(0);
        this.clearOnboardingSpotlight();
        this.warnText.setText(t('shopTutorialComplete') as string);
        this.time.delayedCall(3000, () => {
          if (this.warnText.text === t('shopTutorialComplete')) {
            this.warnText.setText('');
          }
        });
      };
      this.onboardingSpotlight = new OnboardingSpotlight(this, {
        focus: {
          x: this.statsPanelX - 10,
          y: this.statsPanelY - 10,
          width: ForgeScene.STATS_PANEL_W + 20,
          height: ForgeScene.STATS_PANEL_H + 20,
        },
        stepLabel: (t('tutorialStep') as (step: number, total: number) => string)(3, 3),
        label: (t('shopTutorialStats') as (before: number, after: number) => string)(
          comparison.before,
          comparison.after,
        ),
        labelX: this.statsPanelX + ForgeScene.STATS_PANEL_W / 2,
        labelY: this.statsPanelY - 56,
        panelWidth: ForgeScene.STATS_PANEL_W,
        onFocusClick: completeLesson,
      });
      this.shopTutorialFinishTimer?.remove(false);
      this.shopTutorialFinishTimer = this.time.delayedCall(6500, completeLesson);
      return;
    }

    if (afterBattleReturn) {
      this.warnText.setText(t('selectMaterialPaint') as string);
      this.time.delayedCall(5000, () => {
        if (this.warnText.text === t('selectMaterialPaint')) {
          this.warnText.setText('');
        }
      });
    }

  }

  private openShop(
    highlightMaterial?: MaterialId,
    initialTab: 'materials' | 'cosmetics' | 'potions' = 'materials',
  ): void {
    this.shopOverlay?.destroy();
    this.clearOnboardingSpotlight();
    if (this.progress.shopTutorialStep === 1) {
      highlightMaterial = 'copper';
      initialTab = 'materials';
    }
    this.shopOverlay = new ShopOverlay(this, {
      materials: this.materials,
      initialTab,
      highlightMaterialId: highlightMaterial,
      onClose: () => {
        this.applyShopProgress();
        this.rebuildPalette();
        this.shopOverlay?.destroy();
        this.shopOverlay = undefined;
        this.setupForgeTutorial();
      },
      onPurchased: (purchase) => {
        this.applyShopProgress();
        if (
          purchase.kind === 'material' &&
          purchase.id === 'copper' &&
          this.progress.shopTutorialStep === 2
        ) {
          this.selectedMaterial = 'copper';
          this.selectTool('pencil');
          this.rebuildPalette();
          this.shopOverlay?.destroy();
          this.shopOverlay = undefined;
          this.refreshAll();
          this.setupForgeTutorial();
          return true;
        }
        return false;
      },
    });
  }

  private openBuildSlots(): void {
    if (this.buildSlotsOverlay) {
      return;
    }
    const current: FighterDraft = {
      grid: cloneGrid(this.grid),
      cosmetics: { ...this.cosmetics },
      name: this.fighterName,
      equippedPotions: [...this.equippedPotions],
    };
    this.buildSlotsOverlay = new BuildSlotsOverlay(this, {
      materials: this.materials,
      current,
      onLoad: (draft) => {
        this.grid = this.sanitizeGrid(cloneGrid(draft.grid));
        this.cosmetics = this.sanitizeCosmetics({ ...draft.cosmetics });
        this.fighterName = draft.name;
        this.fighterNameText.setText(this.fighterName);
        this.equippedPotions = sanitizeEquippedPotions(
          draft.equippedPotions,
          (id) => getPotionCount(this.progress, id),
        );
        this.potionSlotButtons.forEach((_slot, index) => this.refreshPotionSlot(index));
        this.refreshAll();
        this.warnText.setText((t('buildLoaded') as (name: string) => string)(this.fighterName));
        this.time.delayedCall(2500, () => this.warnText.setText(''));
        this.buildSlotsOverlay = undefined;
      },
      onClose: () => {
        this.buildSlotsOverlay = undefined;
      },
    });
  }

  private openBuildPresets(): void {
    if (this.buildPresetsOverlay) {
      return;
    }
    this.buildPresetsOverlay = new BuildPresetsOverlay(this, {
      materials: this.materials,
      unlocked: this.unlocked,
      onPick: (preset: BuildPreset) => {
        const candidate = assembleFighterGrid(preset.loadout);
        if (this.gridWeight(candidate) > this.weightLimit) {
          this.warnText.setText(t('fighterTooHeavy') as string);
        } else {
          this.grid = candidate;
          this.refreshAll();
          const name = (t('presetName') as (id: string) => string)(preset.id);
          const message = (t('presetApplied') as (name: string) => string)(name);
          this.warnText.setText(message);
          this.time.delayedCall(2500, () => {
            if (this.warnText.text === message) {
              this.warnText.setText('');
            }
          });
        }
        this.buildPresetsOverlay = undefined;
      },
      onClose: () => {
        this.buildPresetsOverlay = undefined;
      },
    });
  }

  private startBattle(enemyIndex?: number, dailyArena = false): void {
    if (this.progress.onboardingStep < 2) {
      this.warnText.setText(
        this.progress.onboardingStep === 0
          ? (t('chooseMaterialFirst') as string)
          : (t('paintMarkedFirst') as string),
      );
      return;
    }
    const object = PixelObject.fromContent(this.grid, 16);
    if (!object) {
      this.warnText.setText(t('drawFirst') as string);
      return;
    }
    if (!isFighterReadyForBattle(this.grid)) {
      const issue = getFighterReadinessIssue(this.grid);
      const incomplete = issue === 'missing_core' ? (['torso'] as const) : getIncompleteBodyParts(this.grid);
      this.highlightedIncompleteParts = [...incomplete];
      this.refreshAll();
      this.warnText.setText(
        issue === 'disconnected'
          ? (t('buildDisconnected') as string)
          : issue === 'too_small'
            ? (t('buildTooSmall') as string)
            : (t('buildMissingCore') as string),
      );
      return;
    }
    this.highlightedIncompleteParts = [];
    this.clearOnboardingSpotlight();
    if (this.gridWeight(this.grid) > this.weightLimit) {
      this.warnText.setText(t('fighterTooHeavy') as string);
      return;
    }
    const config: FighterConfig = { grid: cloneGrid(this.grid), cosmetics: this.cosmetics };
    this.persistDraft();
    if (LEGACY_META_UI && this.equippedPotions.some((potion) => potion !== null)) {
      bumpAndSaveDailyTask('equip_potion');
    }
    const inOnboarding = this.progress.onboardingStep < 3;
    transitionToScene(this, 'BattleScene', {
      playerGrid: config.grid,
      cosmetics: config.cosmetics,
      enemyIndex: enemyIndex ?? this.selectedEnemyIndex,
      onboardingBattle: inOnboarding,
      equippedPotions: LEGACY_META_UI ? [...this.equippedPotions] : [],
      dailyArena: LEGACY_META_UI && dailyArena,
    });
  }
}
