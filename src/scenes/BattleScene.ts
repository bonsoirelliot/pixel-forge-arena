import Phaser from 'phaser';

import { PixelObject } from '@/core/PixelObject';
import { analyzeBuildSynergy, type BuildSynergy } from '@/core/buildSynergy';
import {
  assembleFighterGrid,
  BODY_PARTS,
  createDefaultLoadout,
} from '@/core/fighterTemplate';
import { buildPixelCompoundBody } from '@/core/physics/buildPixelCompoundBody';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { PixelGrid } from '@/core/types';
import { countPixels } from '@/core/PixelGrid';
import { gridCellToWorld } from '@/core/destruction/gridCoordinates';
import { createMaterialRegistry } from '@/data/loadRegistry';
import { GAME_WIDTH, GAME_HEIGHT } from '@/config/gameConfig';
import { bakeMaterialAssets, preloadMaterialAssets } from '@/render/materialAssets';
import { bindGameAudio, preloadGameAudio } from '@/render/gameAudio';
import { playCheer, playHit, playHop, playLose, playPotionSfx, playSadSlump, playWin, playCoin, unlockBattleSfx } from '@/render/battleSfx';
import {
  flashFighterHit,
  playConfetti,
  playCoinRain,
  spawnDamageNumber,
  spawnHitParticles,
  spawnHitStop,
  spawnImpactFlash,
  spawnScreenShake,
  squashStretchContainer,
} from '@/render/battleJuice';
import {
  createRoundedTextButton,
  drawRoundedPanel,
  uiTheme,
  type BattlePotionButton,
  type UiButtonContainer,
  createIconButton,
} from '@/render/uiChrome';
import { createUiIcon, preloadUiIcons, UI_ICON_KEYS } from '@/render/uiIconAssets';
import { UI_FONT } from '@/render/uiText';
import {
  createDefaultCosmetics,
  computeHeadFaceBoxWorld,
  drawFace,
  drawWearables,
  type FaceCosmetics,
} from '@/render/faceCosmetics';
import {
  loadProgress,
  addCoins,
  recordBattleResult,
  consumePotion,
  getPotionCount,
  hasSeenBossIntro,
  isPerfectFight,
  markBossIntroSeen,
  type BattleReward,
} from '@/core/progression';
import { shouldReturnToBossMap } from '@/core/bossStars';
import type { BossStarOutcome } from '@/core/bossStars';
import {
  visibleCoinRewardComponents,
  type CoinRewardComponentKind,
} from '@/core/battle/rewardBreakdown';
import { POTION_BY_ID, type PotionId } from '@/core/potions';
import { cloneGrid, persistEquippedPotionAfterUse } from '@/core/fighterDraft';
import { PotionView } from '@/ui/PotionView';
import {
  fadeInOnCreate,
  prepareSceneEntry,
  transitionToScene,
} from '@/render/sceneTransition';
import { ENEMY_ROSTER } from '@/data/battleRoster';
import type { BossTheme } from '@/data/battleRoster';
import { DestructionSystem } from '@/systems/DestructionSystem';
import {
  POTION_USE_COOLDOWN_MS,
  playHealPotionVfx,
  playPotionUsePop,
  startRageBuffVfx,
  startStoneSkinBuffVfx,
  type PotionBuffVfxHandle,
  type PotionFighterTarget,
} from '@/render/potionVfx';
import {
  drawBattleBackground,
  getArenaGroundColor,
  preloadBattleBackground,
} from '@/render/battleBackground';
import { playBattleIntro } from '@/render/battleIntro';
import { getBattleBalance } from '@/data/battleBalance';
import {
  attackIntervalFor,
  applyAttackerBuildBonus,
  applyBuildCounterDamage,
  buildCounterDamageMultiplier,
  hopIntervalFor,
  hopSpeedMul,
  isBuildCounterTriggered,
  mobilityFactorFromMass,
  type BuildCounterRule,
} from '@/core/battle/mobilityCombat';
import { diagnoseDefeat } from '@/core/battle/defeatAnalysis';
import { setBattleActive } from '@/platform/gameSession';
import {
  notifyGameplayStart,
  notifyGameplayStop,
  showFullscreenAdv,
  showRewardedVideo,
} from '@/platform/yandex/yandexBridge';
import { applySceneAudioMute, createMuteButton, preloadMuteButtonIcons } from '@/ui/muteButton';
import { playMusicTrack } from '@/render/musicManager';
import { bossCounterHint, bossName, dailyArenaText, t } from '@/i18n';
import {
  dailyArenaDate,
  getDailyArenaModifier,
  getWeeklyArenaModifiers,
  type DailyArenaModifier,
  weeklyArenaKey,
} from '@/core/dailyArena';

const BB = getBattleBalance();
const BATTLE_SPEEDS = [1, 2, 3] as const;

type BattleRole = 'player' | 'enemy';

export interface BattleSceneData {
  playerGrid?: PixelGrid;
  enemyIndex?: number;
  cosmetics?: FaceCosmetics;
  /** Apply onboarding rules (easier damage tuning on the first battle). */
  onboardingBattle?: boolean;
  equippedPotions?: (PotionId | null)[];
  /** A deterministic material-sensitive arena hazard for the daily challenge. */
  dailyArena?: boolean;
}

export class BattleScene extends Phaser.Scene {
  private materials!: MaterialRegistry;
  private destruction!: DestructionSystem;
  private playerGrid!: PixelGrid;
  private enemyIndex = 0;
  private enemyName = '';
  private enemyTheme!: BossTheme;
  private playerCosmetics: FaceCosmetics = createDefaultCosmetics();
  private enemyCosmetics: FaceCosmetics = createDefaultCosmetics();
  private playerFace!: Phaser.GameObjects.Graphics;
  private enemyFace!: Phaser.GameObjects.Graphics;
  private playerWearables!: Phaser.GameObjects.Graphics;
  private enemyWearables!: Phaser.GameObjects.Graphics;

  private hpBars!: Phaser.GameObjects.Graphics;
  private statusText!: Phaser.GameObjects.Text;
  private initialPlayerPixels = 1;
  private initialEnemyPixels = 1;
  private aiEnabled = false;
  private finished = false;
  private engageStartMs = 0;
  private onboardingBattle = false;
  private damageBonus = 1;
  private playerOriginalGrid!: PixelGrid;
  private rageMul = 1;
  private armorMul = 1;
  private rageUntil = 0;
  private armorUntil = 0;
  private potionSlots: {
    id: PotionId;
    button: BattlePotionButton;
    badge: Phaser.GameObjects.Text;
    used: boolean;
  }[] = [];
  private potionCooldownUntil = 0;
  private rageVfx?: PotionBuffVfxHandle;
  private armorVfx?: PotionBuffVfxHandle;
  private endSequenceStarted = false;
  private outcomePending = false;
  private victoryPose = false;
  private defeatPose = false;
  private battlePerfect = false;
  private battleSpeed: (typeof BATTLE_SPEEDS)[number] = 1;
  private paused = false;
  private hopTimer?: Phaser.Time.TimerEvent;
  private attackTimer?: Phaser.Time.TimerEvent;
  private speedButtonLabel?: Phaser.GameObjects.Text;
  private pauseButtonIcon?: Phaser.GameObjects.Image;
  private fighterMobilityFactor: Record<BattleRole, number> = { player: 1, enemy: 1 };
  private fighterBuildSynergy!: Record<BattleRole, BuildSynergy>;
  private fighterNextAttackAt: Record<BattleRole, number> = { player: 0, enemy: 0 };
  private fighterNextHopAt: Record<BattleRole, number> = { player: 0, enemy: 0 };
  private enemyCountersPlayer?: BuildCounterRule;
  private enemyFavorsPlayer?: BuildCounterRule;
  private enemyCounterTriggered = false;
  private enemyCounterDamageMul = 1;
  private onboardingEnemyDamageMul = 1;
  private battleAdvice = '';
  private dailyArena?: DailyArenaModifier;
  private dailyArenaDate?: string;
  private weeklyArenaModifiers: DailyArenaModifier[] = [];
  private weeklyArenaKey?: string;
  private loadingOverlay?: HTMLDivElement;
  private loadingProgressHandler?: (value: number) => void;

  constructor() {
    super({ key: 'BattleScene' });
  }

  init(data: BattleSceneData = {}): void {
    this.enemyIndex = Phaser.Math.Wrap(data.enemyIndex ?? 0, 0, ENEMY_ROSTER.length);
  }

  preload(): void {
    this.createLoadingIndicator();
    preloadUiIcons(this);
    preloadMuteButtonIcons(this);
    preloadMaterialAssets(this);
    preloadGameAudio(this);
    preloadBattleBackground(this, ENEMY_ROSTER[this.enemyIndex]?.background);
  }

  create(data: BattleSceneData): void {
    this.clearLoadingIndicator();
    prepareSceneEntry(this);
    try {
      this.playerGrid = data.playerGrid ?? assembleFighterGrid(createDefaultLoadout());
    this.playerOriginalGrid = cloneGrid(this.playerGrid);
    this.enemyIndex = Phaser.Math.Wrap(data.enemyIndex ?? 0, 0, ENEMY_ROSTER.length);
    this.playerCosmetics = data.cosmetics ?? createDefaultCosmetics();
    this.onboardingBattle = data.onboardingBattle ?? false;
    this.dailyArena = data.dailyArena && !this.onboardingBattle ? getDailyArenaModifier() : undefined;
    this.dailyArenaDate = this.dailyArena ? dailyArenaDate() : undefined;
    this.weeklyArenaModifiers = this.dailyArena ? getWeeklyArenaModifiers() : [];
    this.weeklyArenaKey = this.dailyArena ? weeklyArenaKey() : undefined;
    const inOnboardingFight = this.onboardingBattle;
    const balance = getBattleBalance();
    this.damageBonus = 1;
    this.onboardingEnemyDamageMul = 1;
    this.aiEnabled = false;
    this.finished = false;
    setBattleActive(false);
    notifyGameplayStop();
    this.endSequenceStarted = false;
    this.outcomePending = false;
    this.victoryPose = false;
    this.defeatPose = false;
    this.battlePerfect = false;
    this.battleSpeed = 1;
    this.paused = false;
    this.potionSlots = [];
    this.potionCooldownUntil = 0;
    this.rageVfx?.destroy();
    this.rageVfx = undefined;
    this.armorVfx?.destroy();
    this.armorVfx = undefined;

    this.materials = createMaterialRegistry();
    bakeMaterialAssets(this, this.materials);
    this.destruction = new DestructionSystem(this, this.materials, BB.pixelSize);
    this.destruction.setFloorTop(BB.arenaFloorY);

    const enemy = ENEMY_ROSTER[this.enemyIndex];
    this.enemyName = bossName(this.enemyIndex, enemy.name);
    this.enemyTheme = enemy.theme;
    this.enemyCosmetics = { ...enemy.cosmetics };

    this.drawChrome();
    this.createArena();
    this.createArenaAtmosphere();

    bindGameAudio(this);
    applySceneAudioMute(this);
    createMuteButton(this, GAME_WIDTH - 44, 38);
    playMusicTrack('battle');
    this.input.setTopOnly(true);
    this.input.mouse?.disableContextMenu();

    const enemyGrid = assembleFighterGrid(enemy.loadout);
    this.fighterBuildSynergy = {
      player: analyzeBuildSynergy(this.playerGrid, this.materials),
      enemy: analyzeBuildSynergy(enemyGrid, this.materials),
    };

    this.initialPlayerPixels = Math.max(1, countPixels(this.playerGrid));
    this.initialEnemyPixels = Math.max(1, countPixels(enemyGrid));

    this.spawnFighter(this.playerGrid, 360, 'player');
    this.spawnFighter(enemyGrid, GAME_WIDTH - 360, 'enemy');
    this.refreshFighterMobility('player');
    this.refreshFighterMobility('enemy');
    this.enemyCountersPlayer = inOnboardingFight ? undefined : enemy.countersPlayer;
    this.enemyFavorsPlayer = inOnboardingFight ? undefined : enemy.favorsPlayer;
    const playerObject = PixelObject.fromContent(this.playerGrid, BB.pixelSize);
    this.enemyCounterDamageMul = playerObject
      ? buildCounterDamageMultiplier(playerObject, this.materials, this.enemyCountersPlayer)
      : 1;
    this.enemyCounterTriggered = Boolean(
      playerObject && isBuildCounterTriggered(playerObject, this.materials, this.enemyCountersPlayer),
    );
    this.battleAdvice = this.enemyCounterTriggered && enemy.countersPlayer
      ? bossCounterHint(this.enemyIndex, enemy.countersPlayer.hint)
      : '';

    this.destruction.setup();
    // Structural synergy affects melee, hops and crush damage through one multiplier.
    this.destruction.setRoleIncomingDamageMul(
      'player',
      (inOnboardingFight ? balance.onboardingEnemyDamageMulStep1 : 1) /
        this.fighterBuildSynergy.player.defenseMultiplier,
    );
    this.destruction.setRoleIncomingDamageMul(
      'enemy',
      (inOnboardingFight ? balance.onboardingPlayerDamageMulStep1 : 1) /
        this.fighterBuildSynergy.enemy.defenseMultiplier,
    );
    this.setupImpactFeedback();
      this.input.once('pointerdown', () => {
        this.destruction.unlockFeedbackAudio();
        unlockBattleSfx();
        playMusicTrack('battle');
      });

    this.createHud();
    this.createPotionBar(data.equippedPotions ?? []);
    this.playerWearables = this.add.graphics().setDepth(25);
    this.enemyWearables = this.add.graphics().setDepth(25);
    this.playerFace = this.add.graphics().setDepth(26);
    this.enemyFace = this.add.graphics().setDepth(26);

    this.statusText.setText(t('getReady') as string);
    const compactIntro = hasSeenBossIntro(loadProgress(), this.enemyIndex);
    markBossIntroSeen(this.enemyIndex);
    playBattleIntro(
      this,
      {
        playerLabel: t('you') as string,
        enemyLabel: this.enemyName,
        playerColor: uiTheme.accent,
        enemyColor: this.enemyTheme.accent,
        counterHint: this.getPreBattleHint(enemy.countersPlayer?.hint),
        materials: this.materials,
        playerGrid: this.playerGrid,
        playerCosmetics: this.playerCosmetics,
        playerBuildBadge: (t('buildEngineeringBadge') as (rating: number) => string)(
          this.fighterBuildSynergy.player.ratingPercent,
        ),
        enemyGrid: enemyGrid,
        enemyCosmetics: this.enemyCosmetics,
        compact: compactIntro,
      },
      () => {
        if (!this.finished) {
          this.aiEnabled = true;
          setBattleActive(true);
          notifyGameplayStart();
          this.engageStartMs = this.time.now;
          if (inOnboardingFight) {
            this.fighterNextAttackAt.enemy =
              this.time.now +
              attackIntervalFor(this.fighterMobilityFactor.enemy, getBattleBalance()) * 0.4;
          }
          this.statusText.setText((t('fightAgainst') as (name: string) => string)(this.enemyName));
        }
      },
    );

    this.hopTimer = this.time.addEvent({
      delay: BB.hopIntervalMinMs,
      loop: true,
      callback: () => this.hopFighters(),
      timeScale: this.battleSpeed,
    });

    this.attackTimer = this.time.addEvent({
      delay: BB.attackIntervalMinMs,
      loop: true,
      callback: () => this.attackTick(),
      timeScale: this.battleSpeed,
    });

    this.applyBattleSpeed();

    const onPostUpdate = (_time: number, delta: number): void => {
      if (this.paused) {
        return;
      }
      this.reconcileFighterVisuals();
      this.stripNonMainFighterDebris();
      this.destruction.update(delta);
      if (this.aiEnabled && !this.finished) {
        this.runBattleAi(delta);
        this.keepFightersInArena();
      }
      this.updateHpBars();
      this.updateFaces();
      this.updatePotionBuffs();
      this.checkOutcome();
    };
    this.events.on('postupdate', onPostUpdate);
    // Prevent handler stacking across scene.restart(): drop it on shutdown.
    this.events.once('shutdown', () => {
      this.events.off('postupdate', onPostUpdate);
      this.rageVfx?.destroy();
      this.armorVfx?.destroy();
      this.resetMatterOnShutdown();
    });
    } finally {
      fadeInOnCreate(this);
    }
  }

  private createLoadingIndicator(): void {
    this.clearLoadingIndicator();
    if (typeof document === 'undefined') {
      return;
    }
    const root = document.createElement('div');
    root.id = 'battle-loading-overlay';
    root.setAttribute('role', 'status');
    root.setAttribute('aria-live', 'polite');
    Object.assign(root.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '900',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '20px',
      background: '#2a1a12',
      color: uiTheme.textPrimary,
      fontFamily: 'Arial, sans-serif',
      pointerEvents: 'all',
    });

    const label = document.createElement('div');
    label.textContent = t('loadingBattle') as string;
    Object.assign(label.style, {
      fontSize: '24px',
      fontWeight: '700',
      textShadow: '0 2px 0 #101522',
    });
    root.append(label);

    const track = document.createElement('div');
    Object.assign(track.style, {
      width: '300px',
      height: '14px',
      padding: '2px',
      border: '1px solid #8c7659',
      borderRadius: '8px',
      background: '#293148',
      overflow: 'hidden',
    });
    const fill = document.createElement('div');
    Object.assign(fill.style, {
      width: '0%',
      height: '100%',
      borderRadius: '5px',
      background: '#61b944',
      transition: 'width 80ms linear',
    });
    track.append(fill);
    root.append(track);
    document.body.append(root);

    this.loadingProgressHandler = (value: number): void => {
      fill.style.width = `${Math.round(100 * Math.max(0, Math.min(1, value)))}%`;
    };
    this.loadingProgressHandler(0);
    this.load.on('progress', this.loadingProgressHandler);
    this.loadingOverlay = root;
  }

  private clearLoadingIndicator(): void {
    if (this.loadingProgressHandler) {
      this.load.off('progress', this.loadingProgressHandler);
      this.loadingProgressHandler = undefined;
    }
    this.loadingOverlay?.remove();
    this.loadingOverlay = undefined;
  }

  private resetMatterOnShutdown(): void {
    const world = this.matter?.world;
    if (!world) {
      return;
    }
    try {
      world.setGravity(0, BB.defaultGravityY);
      (world as Phaser.Physics.Matter.World & { timeScale: number }).timeScale = 1;
      if ((world as Phaser.Physics.Matter.World & { isPaused?: () => boolean }).isPaused?.()) {
        world.resume();
      }
    } catch {
      // Matter may already be torn down during scene transition.
    }
  }

  private drawChrome(): void {
    drawBattleBackground(this, this.enemyTheme, ENEMY_ROSTER[this.enemyIndex].background);
  }

  private createArena(): void {
    this.matter.world.setGravity(0, BB.battleGravityY);

    const groundColor = getArenaGroundColor(this.enemyTheme);
    const ground = this.add.rectangle(GAME_WIDTH / 2, BB.arenaFloorY + 24, GAME_WIDTH, 48, groundColor);
    ground.setDepth(0);

    this.matter.add.rectangle(GAME_WIDTH / 2, BB.arenaFloorY + 24, GAME_WIDTH, 48, {
      isStatic: true,
      friction: 1,
      frictionStatic: 1,
      restitution: 0,
    });

    // Arena walls so fighters can't fly off screen.
    this.matter.add.rectangle(-20, GAME_HEIGHT / 2, 40, GAME_HEIGHT, { isStatic: true });
    this.matter.add.rectangle(GAME_WIDTH + 20, GAME_HEIGHT / 2, 40, GAME_HEIGHT, { isStatic: true });

    const line = this.add.graphics().setDepth(1);
    line.lineStyle(2, 0x8f6337, 1);
    line.lineBetween(40, BB.arenaFloorY, GAME_WIDTH - 40, BB.arenaFloorY);
  }

  private createArenaAtmosphere(): void {
    const beams = this.add.graphics().setDepth(-0.5);
    beams.fillStyle(this.enemyTheme.horizonGlow, 0.055);
    beams.fillTriangle(120, 0, 280, BB.arenaFloorY, 600, BB.arenaFloorY);
    beams.fillTriangle(GAME_WIDTH - 120, 0, GAME_WIDTH - 280, BB.arenaFloorY, GAME_WIDTH - 600, BB.arenaFloorY);

    for (let i = 0; i < 18; i += 1) {
      const x = Phaser.Math.Between(80, GAME_WIDTH - 80);
      const y = Phaser.Math.Between(150, BB.arenaFloorY - 40);
      const dust = this.add
        .rectangle(
          x,
          y,
          Phaser.Math.Between(2, 5),
          Phaser.Math.Between(2, 5),
          this.enemyTheme.horizonGlow,
          Phaser.Math.FloatBetween(0.12, 0.3),
        )
        .setDepth(1);
      this.tweens.add({
        targets: dust,
        x: x + Phaser.Math.Between(-30, 30),
        y: y - Phaser.Math.Between(20, 55),
        alpha: Phaser.Math.FloatBetween(0.04, 0.16),
        angle: Phaser.Math.Between(-80, 80),
        duration: Phaser.Math.Between(1800, 3400),
        delay: Phaser.Math.Between(0, 900),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    const vignette = this.add.graphics().setDepth(30).setScrollFactor(0);
    vignette.fillStyle(0x07101f, 0.2);
    vignette.fillRect(0, 0, GAME_WIDTH, 18);
    vignette.fillRect(0, GAME_HEIGHT - 22, GAME_WIDTH, 22);
    vignette.fillStyle(0x07101f, 0.12);
    vignette.fillRect(0, 0, 18, GAME_HEIGHT);
    vignette.fillRect(GAME_WIDTH - 18, 0, 18, GAME_HEIGHT);
  }

  private createHud(): void {
    const titlePanel = this.add.graphics().setDepth(3);
    drawRoundedPanel(titlePanel, GAME_WIDTH / 2 - 220, 12, 440, 44, 12, uiTheme.panelFill, uiTheme.panelStroke);

    this.statusText = this.add
      .text(GAME_WIDTH / 2, 34, '', {
        fontFamily: UI_FONT,
        fontSize: '16px',
        color: uiTheme.textPrimary,
      })
      .setOrigin(0.5)
      .setDepth(4);

    this.add
      .text(150, 74, t('you') as string, {
        fontFamily: UI_FONT,
        fontSize: '15px',
        color: '#2f7f41',
      })
      .setOrigin(0, 0.5)
      .setDepth(4);

    this.add
      .text(GAME_WIDTH - 150, 74, this.enemyName, {
        fontFamily: UI_FONT,
        fontSize: '15px',
        color: '#a53c2a',
      })
      .setOrigin(1, 0.5)
      .setDepth(4);

    const playerSynergy = this.fighterBuildSynergy.player;
    if (playerSynergy.ratingPercent >= 38) {
      const synergyBadge = this.add.container(145, 126).setDepth(5);
      const badgePanel = this.add.graphics();
      drawRoundedPanel(badgePanel, -85, -13, 170, 26, 9, 0x263657, uiTheme.warm);
      const badgeText = this.add
        .text(
          0,
          0,
          (t('buildEngineeringBadge') as (rating: number) => string)(playerSynergy.ratingPercent),
          {
            fontFamily: UI_FONT,
            fontSize: '11px',
            color: '#fff3bd',
            fontStyle: 'bold',
          },
        )
        .setOrigin(0.5);
      synergyBadge.add([badgePanel, badgeText]);
      this.tweens.add({
        targets: synergyBadge,
        scaleX: 1.04,
        scaleY: 1.04,
        duration: 760,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    if (this.dailyArena) {
      const daily = dailyArenaText(
        this.dailyArena.id,
        this.dailyArena.title,
        this.dailyArena.description,
      );
      const badge = this.add.graphics().setDepth(4);
      drawRoundedPanel(
        badge,
        GAME_WIDTH / 2 - 144,
        62,
        288,
        18,
        8,
        0x1a120c,
        this.dailyArena.color,
      );
      this.add
        .text(
          GAME_WIDTH / 2,
          71,
          `${t('dailyArena') as string}: ${daily.title}${
            this.weeklyArenaModifiers.filter((modifier) => modifier.id !== this.dailyArena?.id).length > 0
              ? ` +${this.weeklyArenaModifiers.filter((modifier) => modifier.id !== this.dailyArena?.id).length}`
              : ''
          }`,
          {
          fontFamily: UI_FONT,
          fontSize: '10px',
          color: '#fff1cf',
          },
        )
        .setOrigin(0.5)
        .setDepth(5);
    }

    this.hpBars = this.add.graphics().setDepth(4);

    createRoundedTextButton(
      this,
      GAME_WIDTH - 96,
      34,
      t('forge') as string,
      () => transitionToScene(this, 'ForgeScene'),
      {
        width: 150,
        minHeight: 44,
        fontSize: 13,
        color: uiTheme.textPrimary,
        panelFill: uiTheme.panelFill,
        panelStroke: uiTheme.panelStrokeSoft,
        depth: 5,
      },
    );

    const speedBtn = createRoundedTextButton(
      this,
      96,
      34,
      `×${this.battleSpeed}`,
      () => this.cycleBattleSpeed(),
      {
        width: 72,
        minHeight: 44,
        fontSize: 16,
        color: uiTheme.textPrimary,
        panelFill: uiTheme.panelFill,
        panelStroke: uiTheme.panelStrokeSoft,
        depth: 5,
      },
    );
    this.speedButtonLabel = speedBtn.list.find(
      (child): child is Phaser.GameObjects.Text => child instanceof Phaser.GameObjects.Text,
    );

    const pauseIcon = createUiIcon(this, 'pause', 18, 0xffe0a6);
    this.pauseButtonIcon = pauseIcon;
    createIconButton(this, 176, 34, 52, 44, pauseIcon, () => this.togglePause(), {
      panelFill: uiTheme.panelFill,
      panelStroke: uiTheme.panelStrokeSoft,
      depth: 5,
    });

    this.updateHpBars();
  }

  private togglePause(): void {
    if (this.finished) {
      return;
    }
    this.paused = !this.paused;
    if (this.paused) {
      this.matter.world.pause();
      this.time.paused = true;
      notifyGameplayStop();
      if (this.pauseButtonIcon) {
        this.pauseButtonIcon.setTexture(UI_ICON_KEYS.play);
      }
      this.statusText.setText(t('paused') as string);
    } else {
      this.matter.world.resume();
      this.time.paused = false;
      if (this.aiEnabled && !this.finished) {
        notifyGameplayStart();
      }
      if (this.pauseButtonIcon) {
        this.pauseButtonIcon.setTexture(UI_ICON_KEYS.pause);
      }
      if (this.aiEnabled) {
        this.statusText.setText((t('fightAgainst') as (name: string) => string)(this.enemyName));
      }
    }
  }

  private cycleBattleSpeed(): void {
    const idx = BATTLE_SPEEDS.indexOf(this.battleSpeed);
    this.battleSpeed = BATTLE_SPEEDS[(idx + 1) % BATTLE_SPEEDS.length];
    this.speedButtonLabel?.setText(`×${this.battleSpeed}`);
    this.applyBattleSpeed();
  }

  private applyBattleSpeed(): void {
    (this.matter.world as Phaser.Physics.Matter.World & { timeScale: number }).timeScale =
      this.battleSpeed;
    if (this.hopTimer) {
      this.hopTimer.timeScale = this.battleSpeed;
    }
    if (this.attackTimer) {
      this.attackTimer.timeScale = this.battleSpeed;
    }
  }

  private createPotionBar(equipped: (PotionId | null)[]): void {
    const progress = loadProgress();
    const y = GAME_HEIGHT - 88;
    let slotX = 88;

    equipped.forEach((id) => {
      if (!id || getPotionCount(progress, id) <= 0) {
        return;
      }
      const owned = getPotionCount(progress, id);
      const def = POTION_BY_ID[id];
      const badge = this.add
        .text(slotX + 28, y - 34, `×${owned}`, {
          fontFamily: UI_FONT,
          fontSize: '11px',
          color: uiTheme.textSecondary,
        })
        .setOrigin(0.5)
        .setDepth(8);

      const btn = PotionView.createBattleButton(this, slotX, y, id, () => this.usePotion(id, btn, badge));
      btn.setDepth(8);
      this.add
        .text(slotX, y + 46, def.name, {
          fontFamily: UI_FONT,
          fontSize: '10px',
          color: uiTheme.textSecondary,
        })
        .setOrigin(0.5)
        .setDepth(8);

      this.potionSlots.push({ id, button: btn, badge, used: false });
      slotX += 100;
    });
  }

  private usePotion(
    id: PotionId,
    button: BattlePotionButton,
    badge: Phaser.GameObjects.Text,
  ): void {
    if (this.finished) {
      return;
    }
    const slot = this.potionSlots.find((s) => s.button === button);
    if (!slot || slot.used) {
      return;
    }
    if (this.time.now < this.potionCooldownUntil) {
      this.statusText.setText(t('potionCooldown') as string);
      return;
    }
    if (!consumePotion(id)) {
      return;
    }
    const remaining = getPotionCount(loadProgress(), id);
    persistEquippedPotionAfterUse(id, remaining);
    badge.setText(remaining > 0 ? `×${remaining}` : '—');

    const def = POTION_BY_ID[id];
    const player = this.largestEntry('player');
    const target = player ? this.potionTarget(player) : null;

    playPotionSfx(id);
    playPotionUsePop(this, button);

    if (id === 'heal' && player && target) {
      const healed = this.destruction.healFighterFromTemplate(player.id, this.playerOriginalGrid, 0.25);
      if (healed > 0) {
        playHealPotionVfx(this, target, BB.pixelSize, healed);
        this.initialPlayerPixels = Math.max(
          this.initialPlayerPixels,
          this.mainFighterPixels('player'),
        );
      }
    } else if (id === 'rage' && target) {
      this.rageMul = 1.5;
      this.rageUntil = this.time.now + def.durationMs;
      this.rageVfx?.destroy();
      this.rageVfx = startRageBuffVfx(this, BB.pixelSize);
    } else if (id === 'stone_skin' && target) {
      this.armorMul = 0.7;
      this.armorUntil = this.time.now + def.durationMs;
      this.armorVfx?.destroy();
      this.armorVfx = startStoneSkinBuffVfx(this, BB.pixelSize);
    }

    this.potionCooldownUntil = this.time.now + POTION_USE_COOLDOWN_MS;
    slot.used = true;
    button.setAlpha(0.35);
    button.setButtonInteractive(false);
    badge.setText('—');
    this.statusText.setText(`${def.name}!`);
  }

  private potionTarget(
    entry: NonNullable<ReturnType<BattleScene['largestEntry']>>,
  ): PotionFighterTarget {
    return {
      body: entry.body,
      container: entry.container,
      centerOfMass: entry.centerOfMass,
      grid: entry.object.grid,
    };
  }

  private updatePotionBuffs(): void {
    const now = this.time.now;
    const player = this.largestEntry('player');
    const target = player ? this.potionTarget(player) : null;

    if (this.rageUntil > 0) {
      if (now >= this.rageUntil) {
        this.rageMul = 1;
        this.rageUntil = 0;
        this.rageVfx?.destroy();
        this.rageVfx = undefined;
      } else if (target && this.rageVfx) {
        this.rageVfx.update(target);
      }
    }

    if (this.armorUntil > 0) {
      if (now >= this.armorUntil) {
        this.armorMul = 1;
        this.armorUntil = 0;
        this.armorVfx?.destroy();
        this.armorVfx = undefined;
      } else if (target && this.armorVfx) {
        this.armorVfx.update(target);
      }
    }

    const cooldownLeft = Math.max(0, this.potionCooldownUntil - now);
    const cooldownFrac =
      cooldownLeft > 0 ? cooldownLeft / POTION_USE_COOLDOWN_MS : 0;
    for (const slot of this.potionSlots) {
      if (!slot.used) {
        slot.button.setCooldownProgress(cooldownFrac);
        slot.button.setButtonInteractive(cooldownFrac <= 0);
      }
    }
  }

  private spawnFighter(grid: PixelGrid, x: number, role: BattleRole): number | null {
    // Keep the full 12×14 grid so face coordinates match the forge (crop shifts cell indices).
    const object = new PixelObject(cloneGrid(grid), BB.pixelSize);
    if (!object.snapshot(this.materials).stats.pixelCount) {
      return null;
    }

    const y = BB.arenaFloorY - (object.pixelHeight ?? object.height * BB.pixelSize) / 2 - 30;
    const snapshot = object.snapshot(this.materials);
    const body = buildPixelCompoundBody(
      this.matter,
      object.grid,
      BB.pixelSize,
      this.materials,
      x,
      y,
    );

    if (!body) {
      return null;
    }

    this.matter.world.add(body);
    (body.plugin as { battleRole?: string }).battleRole = role;
    // Keep the whole fighter upright — no toppling. Debris from splits keeps normal inertia.
    this.matter.body.setInertia(body, Infinity);

    const pixelVisuals = this.destruction.createPixelVisuals(object, snapshot.centerOfMass);
    const container = this.destruction.buildVisualContainer(body, pixelVisuals);
    const entry = this.destruction.register(
      object,
      body,
      container,
      snapshot.centerOfMass,
      pixelVisuals,
    );
    // Fighters erode cell-by-cell instead of shearing into "clone" chunks.
    this.destruction.setEntryCohesive(entry.id, true);

    return entry.id;
  }

  private mainFighterPixels(role: BattleRole): number {
    const main = this.largestEntry(role);
    return main ? countPixels(main.object.grid) : 0;
  }

  private fighterHealthFrac(role: BattleRole): number {
    const pixels = this.mainFighterPixels(role);
    const initial = role === 'player' ? this.initialPlayerPixels : this.initialEnemyPixels;
    return pixels / initial;
  }

  /** Broken-off chunks must not count as living fighters or prolong the match. */
  private stripNonMainFighterDebris(): void {
    if (this.finished) {
      return;
    }
    for (const role of ['player', 'enemy'] as BattleRole[]) {
      const main = this.largestEntry(role);
      for (const entry of this.destruction.getEntries()) {
        const tag = (entry.body.plugin as { battleRole?: string }).battleRole;
        if (tag !== role || entry === main) {
          continue;
        }
        delete (entry.body.plugin as { battleRole?: string }).battleRole;
      }
    }
  }

  /** Rebuild visuals when the grid still has cells but every sprite was lost (e.g. mid-tween rebuild). */
  private reconcileFighterVisuals(): void {
    if (this.finished) {
      return;
    }
    for (const role of ['player', 'enemy'] as BattleRole[]) {
      const main = this.largestEntry(role);
      if (!main) {
        continue;
      }
      const gridPixels = countPixels(main.object.grid);
      if (gridPixels === 0) {
        continue;
      }
      let visibleSprites = 0;
      main.container.each((child: Phaser.GameObjects.GameObject) => {
        if (child instanceof Phaser.GameObjects.Sprite && child.visible && child.active) {
          visibleSprites += 1;
        }
      });
      if (visibleSprites === 0) {
        main.needsPhysicsRebuild = true;
      } else if (main.container.scaleX < 0.15 || main.container.scaleY < 0.15) {
        main.container.setScale(1);
      }
    }
  }

  private runBattleAi(deltaMs: number): void {
    const playerMain = this.largestEntry('player');
    const enemyMain = this.largestEntry('enemy');
    if (!playerMain || !enemyMain) {
      return;
    }

    const scale = (deltaMs / 16) * BB.chaseForceBase;
    this.lockUpright(playerMain.body);
    this.lockUpright(enemyMain.body);
    this.applyChaseForce(
      playerMain.body,
      enemyMain.body.position.x,
      scale,
      this.fighterMobilityFactor.player,
    );
    this.applyChaseForce(
      enemyMain.body,
      playerMain.body.position.x,
      scale,
      this.fighterMobilityFactor.enemy,
    );
  }

  private refreshFighterMobility(role: BattleRole): void {
    const main = this.largestEntry(role);
    if (!main) {
      this.fighterMobilityFactor[role] = 1;
      return;
    }
    const mass = main.object.snapshot(this.materials).stats.totalMass;
    this.fighterMobilityFactor[role] =
      mobilityFactorFromMass(mass, BB) * this.fighterBuildSynergy[role].mobilityMultiplier;
    this.fighterNextAttackAt[role] = 0;
    this.fighterNextHopAt[role] = 0;
  }

  /** Keep a fighter's core upright — re-lock rotation after the body is rebuilt on damage. */
  private lockUpright(body: MatterJS.BodyType): void {
    if (body.inverseInertia !== 0) {
      this.matter.body.setInertia(body, Infinity);
      this.matter.body.setAngularVelocity(body, 0);
    }
  }

  /** Stop either fighter from being knocked off-screen so they stay engaged and visible. */
  private keepFightersInArena(): void {
    const minX = BB.arenaMarginX;
    const maxX = GAME_WIDTH - BB.arenaMarginX;
    const minY = 140;
    const maxY = BB.arenaFloorY - 8;
    for (const role of ['player', 'enemy'] as BattleRole[]) {
      const main = this.largestEntry(role);
      if (!main) {
        continue;
      }
      const body = main.body;
      let x = body.position.x;
      let y = body.position.y;
      let clampedX = false;
      let clampedY = false;
      if (x < minX) {
        x = minX;
        clampedX = true;
      } else if (x > maxX) {
        x = maxX;
        clampedX = true;
      }
      if (y < minY) {
        y = minY;
        clampedY = true;
      } else if (y > maxY) {
        y = maxY;
        clampedY = true;
      }
      if (clampedX || clampedY) {
        this.matter.body.setPosition(body, { x, y });
        this.matter.body.setVelocity(body, {
          x: clampedX ? 0 : body.velocity.x,
          y: clampedY ? 0 : body.velocity.y,
        });
      }
    }
  }

  private applyChaseForce(
    body: MatterJS.BodyType,
    targetX: number,
    scale: number,
    mobilityFactor: number,
  ): void {
    const dx = targetX - body.position.x;
    if (Math.abs(dx) < 10) {
      return;
    }
    const mass = body.mass ?? 1;
    this.matter.body.applyForce(body, body.position, {
      x: Math.sign(dx) * scale * mass * mobilityFactor,
      y: 0,
    });
  }

  private largestEntry(role: BattleRole) {
    const entries = this.destruction.getEntries();
    let best: (typeof entries)[number] | null = null;
    let bestPixels = -1;
    for (const entry of entries) {
      if ((entry.body.plugin as { battleRole?: string }).battleRole !== role) {
        continue;
      }
      const pixels = countPixels(entry.object.grid);
      if (pixels > bestPixels) {
        best = entry;
        bestPixels = pixels;
      }
    }
    return best;
  }

  /** Melee exchange when the two main bodies touch — reliable damage regardless of impact speed. */
  private attackTick(): void {
    if (!this.aiEnabled || this.finished) {
      return;
    }
    const player = this.largestEntry('player');
    const enemy = this.largestEntry('enemy');
    if (!player || !enemy || !this.bodiesInContact(player.body, enemy.body)) {
      return;
    }

    const now = this.time.now;
    let hitEnemy = 0;
    let hitPlayer = 0;
    let playerDmg = 0;
    let enemyDmg = 0;
    let enemyStrike: ReturnType<DestructionSystem['attackNearestCells']> | null = null;
    let playerStrike: ReturnType<DestructionSystem['attackNearestCells']> | null = null;

    if (now >= this.fighterNextAttackAt.player) {
      playerDmg = this.resolveMeleeDamage(player, enemy, 'player');
      playerStrike = this.destruction.attackNearestCells(
        player.id,
        enemy.body.position.x,
        enemy.body.position.y,
        playerDmg,
        enemy.body,
        2,
      );
      hitEnemy = playerStrike.count;
      this.fighterNextAttackAt.player =
        now + attackIntervalFor(this.fighterMobilityFactor.player, BB);
    }

    if (now >= this.fighterNextAttackAt.enemy) {
      enemyDmg = this.resolveMeleeDamage(enemy, player, 'enemy');
      enemyStrike = this.destruction.attackNearestCells(
        enemy.id,
        player.body.position.x,
        player.body.position.y,
        enemyDmg,
        player.body,
        2,
      );
      hitPlayer = enemyStrike.count;
      this.fighterNextAttackAt.enemy =
        now + attackIntervalFor(this.fighterMobilityFactor.enemy, BB);
    }

    if (hitEnemy > 0 || hitPlayer > 0) {
      const midX = (player.body.position.x + enemy.body.position.x) / 2;
      const midY = (player.body.position.y + enemy.body.position.y) / 2;
      const impactStrength = 0.45 + Math.min(0.55, (playerDmg + enemyDmg) / 24);
      const crit = impactStrength > 0.72;
      playHit(impactStrength, crit);
      spawnScreenShake(this, impactStrength);
      if (hitEnemy > 0 && playerStrike?.materialId) {
        const tint = this.materials.getColor(playerStrike.materialId);
        const px = playerStrike.worldX ?? midX + 20;
        const py = playerStrike.worldY ?? midY;
        spawnImpactFlash(this, px, py, impactStrength, tint);
        spawnHitParticles(this, px, py, impactStrength, tint);
      }
      if (hitPlayer > 0 && enemyStrike?.materialId) {
        const tint = this.materials.getColor(enemyStrike.materialId);
        const px = enemyStrike.worldX ?? midX - 20;
        const py = enemyStrike.worldY ?? midY;
        spawnImpactFlash(this, px, py, impactStrength * 0.9, tint);
        spawnHitParticles(this, px, py, impactStrength * 0.85, tint);
      }
      if (hitEnemy > 0) {
        spawnDamageNumber(this, midX + 22, midY, playerDmg, false, crit);
        spawnHitStop(this, impactStrength, this.battleSpeed);
        squashStretchContainer(this, enemy.container, 'hit');
        flashFighterHit(this, enemy.container);
      }
      if (hitPlayer > 0) {
        spawnDamageNumber(this, midX - 22, midY, enemyDmg, true, enemyDmg >= 6);
        squashStretchContainer(this, player.container, 'hit');
        flashFighterHit(this, player.container);
        if (enemyDmg >= 4.5) {
          spawnHitStop(this, 0.5 + enemyDmg / 20, this.battleSpeed);
        }
      }
    }
  }

  private resolveMeleeDamage(
    attacker: NonNullable<ReturnType<BattleScene['largestEntry']>>,
    defender: NonNullable<ReturnType<BattleScene['largestEntry']>>,
    attackerRole: BattleRole,
  ): number {
    let dmg = this.baseMeleeDamage(attacker);
    dmg *= this.fighterBuildSynergy[attackerRole].attackMultiplier;
    if (attackerRole === 'player') {
      dmg = applyAttackerBuildBonus(dmg, attacker.object, this.materials, this.enemyFavorsPlayer);
      dmg *= this.damageBonus * this.rageMul;
    } else {
      // Boss rules evaluate the submitted build once, matching the intro warning.
      dmg *= this.enemyCounterDamageMul;
      dmg = applyBuildCounterDamage(
        dmg,
        defender.object,
        this.materials,
        this.dailyArena?.rule,
      );
      for (const modifier of this.weeklyArenaModifiers) {
        if (modifier.id === this.dailyArena?.id) {
          continue;
        }
        dmg = applyBuildCounterDamage(dmg, defender.object, this.materials, modifier.rule);
      }
      dmg *= this.onboardingEnemyDamageMul * this.armorMul;
    }
    return dmg;
  }

  private getPreBattleHint(bossHint?: string): string | undefined {
    if (this.onboardingBattle) {
      return t('battleAutoHint') as string;
    }
    const boss = bossHint ? bossCounterHint(this.enemyIndex, bossHint) : '';
    const activeCounter = boss && this.enemyCounterTriggered ? (t('bossCounterActive') as string) : '';
    const bossBrief = [boss, activeCounter].filter(Boolean).join('\n');
    if (!this.dailyArena) {
      return bossBrief || undefined;
    }
    const daily = dailyArenaText(
      this.dailyArena.id,
      this.dailyArena.title,
      this.dailyArena.description,
    );
    const dailyLine = `${t('dailyArena') as string}: ${daily.title} — ${daily.description}`;
    const weeklyTitles = this.weeklyArenaModifiers
      .filter((modifier) => modifier.id !== this.dailyArena?.id)
      .map((modifier) => dailyArenaText(modifier.id, modifier.title, modifier.description).title);
    const weeklyLine = weeklyTitles.length > 0 ? `${t('weeklyArena') as string}: ${weeklyTitles.join(' + ')}` : '';
    return [dailyLine, weeklyLine, bossBrief].filter(Boolean).join('\n');
  }

  private baseMeleeDamage(entry: NonNullable<ReturnType<BattleScene['largestEntry']>>): number {
    const avgStrength = entry.object.snapshot(this.materials).stats.averageStrength;
    const mass = entry.body.mass ?? 1;
    return (
      BB.meleeDamageBase +
      avgStrength * BB.meleeStrengthMul +
      Math.min(BB.meleeMassCap, mass * BB.meleeMassMul)
    );
  }

  private bodiesInContact(a: MatterJS.BodyType, b: MatterJS.BodyType): boolean {
    const pad = 14;
    return (
      a.bounds.min.x - pad < b.bounds.max.x &&
      a.bounds.max.x + pad > b.bounds.min.x &&
      a.bounds.min.y - pad < b.bounds.max.y &&
      a.bounds.max.y + pad > b.bounds.min.y
    );
  }

  private isFighterGrounded(body: MatterJS.BodyType): boolean {
    const feetY = body.bounds.max.y;
    const onFloor = feetY >= BB.arenaFloorY - 14;
    const notRising = body.velocity.y >= -0.8;
    return onFloor && notRising;
  }

  private rubberHopMultiplier(role: BattleRole): number {
    const main = this.largestEntry(role);
    if (!main) {
      return 1;
    }
    const legCells = BODY_PARTS.find((part) => part.id === 'legs')?.cells ?? [];
    let rubber = 0;
    let filled = 0;
    for (const [x, y] of legCells) {
      const cell = main.object.getCell(x, y);
      if (!cell) {
        continue;
      }
      filled += 1;
      if (cell === 'rubber') {
        rubber += 1;
      }
    }
    if (filled === 0) {
      return 1;
    }
    return 1 + (rubber / filled) * 0.35;
  }

  /** Lively "march": each fighter's main body hops toward the opponent. */
  private hopFighters(): void {
    if (!this.aiEnabled || this.finished) {
      return;
    }
    const player = this.largestEntry('player');
    const enemy = this.largestEntry('enemy');
    if (!player || !enemy) {
      return;
    }

    const now = this.time.now;

    const hop = (role: BattleRole, targetX: number): void => {
      if (now < this.fighterNextHopAt[role]) {
        return;
      }
      const main = this.largestEntry(role);
      if (!main) {
        return;
      }
      const body = main.body;
      if (!this.isFighterGrounded(body)) {
        return;
      }
      const dx = targetX - body.position.x;
      const factor = this.fighterMobilityFactor[role];
      const speedMul = hopSpeedMul(factor, BB);
      const horizontal =
        (Math.abs(dx) < 90 ? Math.sign(dx) * BB.hopVxNear : Math.sign(dx) * BB.hopVxFar) *
        speedMul;
      const hopVy = BB.hopVy * this.rubberHopMultiplier(role);
      this.matter.body.setVelocity(body, { x: horizontal, y: hopVy });
      squashStretchContainer(this, main.container, 'hop');
      this.fighterNextHopAt[role] = now + hopIntervalFor(factor, BB);
    };

    hop('player', enemy.body.position.x);
    hop('enemy', player.body.position.x);
    playHop();
  }

  private setupImpactFeedback(): void {
    this.matter.world.on(
      'collisionstart',
      (event: Phaser.Physics.Matter.Events.CollisionStartEvent) => {
        if (this.finished) {
          return;
        }
        for (const pair of event.pairs) {
          const roleA = (pair.bodyA.plugin as { battleRole?: string }).battleRole;
          const roleB = (pair.bodyB.plugin as { battleRole?: string }).battleRole;
          if (!roleA || !roleB || roleA === roleB) {
            continue;
          }
          const va = pair.bodyA.velocity;
          const vb = pair.bodyB.velocity;
          const relSpeed = Math.hypot(va.x - vb.x, va.y - vb.y);
          if (relSpeed < 2.5) {
            continue;
          }
          const strength = Phaser.Math.Clamp(relSpeed / 12, 0.15, 1);
          playHit(strength);
          spawnScreenShake(this, strength);
          const sparkX = (pair.bodyA.position.x + pair.bodyB.position.x) / 2;
          const sparkY = (pair.bodyA.position.y + pair.bodyB.position.y) / 2;
          spawnImpactFlash(this, sparkX, sparkY, strength);
          spawnHitParticles(this, sparkX, sparkY, strength * 0.7);

          if (roleA && roleB && roleA !== roleB && strength > 0.35) {
            const mainA = this.largestEntry(roleA as BattleRole);
            const mainB = this.largestEntry(roleB as BattleRole);
            if (mainA) {
              squashStretchContainer(this, mainA.container, 'hit');
            }
            if (mainB) {
              squashStretchContainer(this, mainB.container, 'hit');
            }
          }
        }
      },
    );
  }

  private updateHpBars(): void {
    if (!this.hpBars) {
      return;
    }
    const playerFrac = this.fighterHealthFrac('player');
    const enemyFrac = this.fighterHealthFrac('enemy');

    this.hpBars.clear();
    this.drawHpBar(60, 90, 420, playerFrac, uiTheme.accent, false);
    this.drawHpBar(GAME_WIDTH - 60 - 420, 90, 420, enemyFrac, 0xb14a34, true);
  }

  private drawHpBar(
    x: number,
    y: number,
    width: number,
    fraction: number,
    color: number,
    rightAligned: boolean,
  ): void {
    const height = 18;
    const clamped = Phaser.Math.Clamp(fraction, 0, 1);
    this.hpBars.fillStyle(0x000000, 0.12);
    this.hpBars.fillRoundedRect(x, y, width, height, 8);
    this.hpBars.fillStyle(color, 0.92);
    const fillW = Math.max(0, width * clamped);
    if (rightAligned) {
      this.hpBars.fillRoundedRect(x + width - fillW, y, fillW, height, 8);
    } else {
      this.hpBars.fillRoundedRect(x, y, fillW, height, 8);
    }
    this.hpBars.lineStyle(2, uiTheme.panelStroke, 0.7);
    this.hpBars.strokeRoundedRect(x, y, width, height, 8);
  }

  private updateFaces(): void {
    this.drawRoleWearables(this.playerWearables, 'player', this.playerCosmetics);
    this.drawRoleWearables(this.enemyWearables, 'enemy', this.enemyCosmetics);
    this.drawRoleFace(this.playerFace, 'player', this.playerCosmetics);
    this.drawRoleFace(this.enemyFace, 'enemy', this.enemyCosmetics);
  }

  private drawRoleWearables(
    graphics: Phaser.GameObjects.Graphics,
    role: BattleRole,
    cosmetics: FaceCosmetics,
  ): void {
    const main = this.largestEntry(role);
    if (!main) {
      graphics.clear();
      return;
    }
    const topLeftCenter = gridCellToWorld(
      main.body,
      main.centerOfMass,
      BB.pixelSize,
      0,
      0,
    );
    drawWearables(
      graphics,
      topLeftCenter.x - BB.pixelSize / 2,
      topLeftCenter.y - BB.pixelSize / 2,
      BB.pixelSize,
      cosmetics,
    );
  }

  private drawRoleFace(
    g: Phaser.GameObjects.Graphics,
    role: BattleRole,
    cosmetics: FaceCosmetics,
  ): void {
    const main = this.largestEntry(role);
    if (!main) {
      g.clear();
      return;
    }

    let faceCosmetics = cosmetics;
    if (role === 'player' && this.victoryPose) {
      faceCosmetics = { ...cosmetics, eyes: 'round', mouth: 'grin' };
    } else if (role === 'player' && this.defeatPose) {
      faceCosmetics = { ...cosmetics, eyes: 'sleepy', mouth: 'frown' };
    } else if (role === 'enemy' && this.victoryPose) {
      faceCosmetics = { ...cosmetics, eyes: 'sleepy', mouth: 'frown' };
    }

    const box = computeHeadFaceBoxWorld(
      main.object.grid,
      main.body,
      main.centerOfMass,
      BB.pixelSize,
    );
    if (!box) {
      g.clear();
      return;
    }
    drawFace(g, box, faceCosmetics);
  }

  private beginEndSequence(playerWon: boolean): void {
    if (this.endSequenceStarted) {
      return;
    }
    this.endSequenceStarted = true;
    this.outcomePending = true;
    this.finished = true;
    this.aiEnabled = false;
    setBattleActive(false);
    notifyGameplayStop();

    const player = this.largestEntry('player');
    const enemy = this.largestEntry('enemy');

    if (playerWon) {
      this.battlePerfect = isPerfectFight(this.fighterHealthFrac('player'));
      this.victoryPose = true;
      this.cameras.main.flash(140, 255, 238, 168, false);
      if (player) {
        this.matter.body.setVelocity(player.body, { x: Phaser.Math.Between(-2, 2), y: -10.5 });
        squashStretchContainer(this, player.container, 'win');
      }
      if (enemy) {
        this.matter.body.setVelocity(enemy.body, { x: 5, y: -4 });
        squashStretchContainer(this, enemy.container, 'lose');
      }
      playCheer();
      this.statusText.setText((this.battlePerfect ? t('perfectFight') : t('hooray')) as string);
      this.time.delayedCall(800, () => this.showResult(true));
      return;
    }

    this.defeatPose = true;
    if (player) {
      this.matter.body.setVelocity(player.body, { x: 0, y: 1.5 });
      squashStretchContainer(this, player.container, 'lose');
    }
    if (enemy) {
      squashStretchContainer(this, enemy.container, 'win');
    }
    playSadSlump();
    this.statusText.setText(t('ohNo') as string);
    this.time.delayedCall(650, () => this.showResult(false));
  }

  private checkOutcome(): void {
    if (this.finished || !this.aiEnabled || this.outcomePending) {
      return;
    }
    const playerFrac = this.fighterHealthFrac('player');
    const enemyFrac = this.fighterHealthFrac('enemy');
    const playerAlive = playerFrac > BB.outcomeEnemyHpFrac;
    const enemyAlive = enemyFrac > BB.outcomeEnemyHpFrac;

    if (playerAlive && enemyAlive) {
      // Safety net: never let a match run forever — decide by remaining health.
      if (this.engageStartMs && this.time.now - this.engageStartMs > BB.maxBattleMs) {
        this.statusText.setText(t('timeUp') as string);
        this.beginEndSequence(playerFrac >= enemyFrac);
      }
      return;
    }

    const playerWon = playerAlive && !enemyAlive;
    this.outcomePending = true;
    this.time.delayedCall(350, () => this.beginEndSequence(playerWon));
  }

  private showResult(playerWon: boolean): void {
    const potionsUsed = this.potionSlots.filter((slot) => slot.used).length;
    const outcome = recordBattleResult(this.enemyIndex, playerWon, {
      perfect: this.battlePerfect,
      potionsUsed,
      dailyArena: this.dailyArena,
      dailyArenaDate: this.dailyArenaDate,
      weeklyArenaModifiers: this.weeklyArenaModifiers,
      weeklyArenaKey: this.weeklyArenaKey,
    });
    const { reward, shopJustUnlocked } = outcome;

    if (playerWon) {
      playWin();
      playConfetti(this);
    } else {
      playLose();
    }

    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const dim = this.add
      .rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, uiTheme.modalDim, 0.45)
      .setDepth(50)
      .setAlpha(0);
    this.tweens.add({ targets: dim, alpha: 1, duration: 120, ease: 'Quad.easeOut' });

    const modalRoot = this.add.container(0, 0).setDepth(51);
    const shellLayer = this.add.container(0, 0);
    const copyLayer = this.add.container(0, 10).setAlpha(0);
    const rewardLayer = this.add.container(0, 10).setAlpha(0);
    const buttonsLayer = this.add.container(0, 10).setAlpha(0);
    modalRoot.add([shellLayer, copyLayer, rewardLayer, buttonsLayer]);

    this.drawResultModalShell(cx, cy, playerWon, shellLayer);
    this.drawResultModalCopy(cx, cy, playerWon, {
      reward,
      shopJustUnlocked,
      perfect: outcome.perfect,
      potionsUsed,
      stars: outcome.stars,
    }, copyLayer, rewardLayer);
    const resultButtons = this.createResultModalButtons(cx, cy, playerWon, {
      reward,
      shopJustUnlocked,
    });
    buttonsLayer.add(resultButtons);
    resultButtons.forEach((button) => button.setButtonInteractive(false));

    modalRoot.setPosition(cx * 0.04, cy * 0.04).setScale(0.96).setAlpha(0);
    this.tweens.add({
      targets: modalRoot,
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
      alpha: 1,
      duration: 180,
      ease: 'Back.easeOut',
    });
    this.revealResultLayer(copyLayer, 90);
    this.revealResultLayer(rewardLayer, playerWon ? 220 : 170);
    this.revealResultLayer(buttonsLayer, playerWon ? 380 : 300, () => {
      resultButtons.forEach((button) => button.setButtonInteractive(true));
    });
  }

  private revealResultLayer(
    layer: Phaser.GameObjects.Container,
    delay: number,
    onStart?: () => void,
  ): void {
    this.tweens.add({
      targets: layer,
      y: 0,
      alpha: 1,
      duration: 180,
      delay,
      ease: 'Cubic.easeOut',
      onStart,
    });
  }

  private drawResultModalShell(
    cx: number,
    cy: number,
    playerWon: boolean,
    layer: Phaser.GameObjects.Container,
  ): void {
    if (playerWon) {
      const victoryAura = this.add.graphics().setPosition(cx, cy - 198).setAlpha(0).setScale(0.84);
      victoryAura.fillStyle(uiTheme.warm, 0.12);
      victoryAura.fillCircle(0, 0, 112);
      victoryAura.lineStyle(5, 0xffe9a3, 0.42);
      for (let i = 0; i < 16; i += 1) {
        const angle = (Math.PI * 2 * i) / 16;
        victoryAura.lineBetween(
          Math.cos(angle) * 76,
          Math.sin(angle) * 76,
          Math.cos(angle) * 150,
          Math.sin(angle) * 150,
        );
      }
      layer.add(victoryAura);
      this.tweens.add({
        targets: victoryAura,
        alpha: 1,
        scaleX: 1,
        scaleY: 1,
        duration: 300,
        delay: 80,
        ease: 'Back.easeOut',
      });
    }
    const panel = this.add.graphics();
    drawRoundedPanel(panel, cx - 300, cy - 240, 600, 480, 16, uiTheme.panelFill, uiTheme.panelStroke);
    layer.add(panel);

    const resultTitle = this.add
      .text(cx, cy - 198, (playerWon ? t('victory') : t('defeat')) as string, {
        fontFamily: UI_FONT,
        fontSize: '34px',
        color: playerWon ? uiTheme.success : '#e58b6b',
      })
      .setOrigin(0.5)
      .setScale(0.84);
    layer.add(resultTitle);
    this.tweens.add({
      targets: resultTitle,
      scaleX: 1,
      scaleY: 1,
      duration: 260,
      delay: 70,
      ease: 'Back.easeOut',
    });
    if (playerWon) {
      for (const offset of [-205, 205]) {
        const star = this.add
          .text(cx + offset, cy - 198, '★', {
            fontFamily: UI_FONT,
            fontSize: '28px',
            color: '#ffd86b',
          })
          .setOrigin(0.5)
          .setScale(0.65);
        layer.add(star);
        this.tweens.add({
          targets: star,
          angle: offset < 0 ? -14 : 14,
          scaleX: 1,
          scaleY: 1,
          duration: 280,
          delay: 120,
          ease: 'Back.easeOut',
        });
      }
    }
  }

  private drawResultModalCopy(
    cx: number,
    cy: number,
    playerWon: boolean,
    params: {
      reward: BattleReward;
      shopJustUnlocked: boolean;
      perfect: boolean;
      potionsUsed: number;
      stars: BossStarOutcome;
    },
    copyLayer: Phaser.GameObjects.Container,
    rewardLayer: Phaser.GameObjects.Container,
  ): void {
    const { reward, shopJustUnlocked, perfect, potionsUsed, stars } = params;
    const starsY = playerWon ? cy - 116 : cy - 58;

    if (!playerWon) {
      const subtitle = (t('enemyStronger') as (name: string) => string)(this.enemyName);
      const subtitleText = this.add
        .text(cx, cy - 150, subtitle, {
          fontFamily: UI_FONT,
          fontSize: '17px',
          color: uiTheme.textPrimary,
          align: 'center',
        })
        .setOrigin(0.5)
        .setDepth(52);
      const analysisText = this.add
        .text(cx, cy - 108, this.getDefeatAnalysis(), {
          fontFamily: UI_FONT,
          fontSize: '15px',
          color: '#f6c85f',
          align: 'center',
          wordWrap: { width: 520 },
        })
        .setOrigin(0.5)
        .setDepth(52);
      copyLayer.add([subtitleText, analysisText]);
    } else {
      const isLastEnemy = this.enemyIndex >= ENEMY_ROSTER.length - 1;
      const subtitle = isLastEnemy
        ? (t('allDefeated') as string)
        : (t('defeatedEnemy') as (name: string) => string)(this.enemyName);
      const subtitleText = this.add
        .text(cx, cy - 150, subtitle, {
          fontFamily: UI_FONT,
          fontSize: '18px',
          color: '#ffffff',
          fontStyle: 'bold',
          align: 'center',
        })
        .setOrigin(0.5)
        .setDepth(52);
      copyLayer.add(subtitleText);
    }

    this.drawBossStarResult(cx, starsY, {
      won: playerWon,
      perfect,
      potionsUsed,
      stars,
    }, copyLayer);
    const rewardBottomY = this.drawCoinRewardBreakdown(cx, starsY + 57, reward, rewardLayer);

    if (shopJustUnlocked) {
      const badge = this.add.graphics().setDepth(52);
      drawRoundedPanel(badge, cx - 115, rewardBottomY + 12, 230, 30, 10, 0x6a4c18, 0xf6c85f);
      const badgeText = this.add
        .text(cx, rewardBottomY + 27, t('shopUnlocked') as string, {
          fontFamily: UI_FONT,
          fontSize: '14px',
          color: '#fff3c4',
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setDepth(53);
      rewardLayer.add([badge, badgeText]);
    }

    if (reward.coins > 0) {
      this.time.delayedCall(playerWon ? 300 : 220, () => {
        playCoinRain(this, reward.coins, cx, rewardBottomY, () => {
          playCoin();
        });
      });
    }
  }

  private drawBossStarResult(
    cx: number,
    y: number,
    params: {
      won: boolean;
      perfect: boolean;
      potionsUsed: number;
      stars: BossStarOutcome;
    },
    layer: Phaser.GameObjects.Container,
  ): void {
    const { won, perfect, potionsUsed, stars } = params;
    const resultText = this.add
      .text(
        cx,
        y,
        (t('bossStarsResult') as (earned: number, best: number) => string)(
          stars.starsEarned,
          stars.newBest,
        ),
        {
          fontFamily: UI_FONT,
          fontSize: '15px',
          color: '#ffd86b',
          fontStyle: 'bold',
        },
      )
      .setOrigin(0.5)
      .setDepth(52);
    layer.add(resultText);

    const criteria = [
      { label: t('starCriterionWin') as string, met: won },
      { label: t('starCriterionPerfect') as string, met: perfect },
      { label: t('starCriterionNoPotions') as string, met: perfect && potionsUsed === 0 },
    ];
    const positions = [cx - 190, cx, cx + 190];
    criteria.forEach((criterion, index) => {
      const criterionText = this.add
        .text(positions[index] ?? cx, y + 27, `${criterion.met ? '✓' : '○'} ${criterion.label}`, {
          fontFamily: UI_FONT,
          fontSize: '11px',
          color: criterion.met ? uiTheme.success : uiTheme.textSecondary,
          align: 'center',
        })
        .setOrigin(0.5)
        .setDepth(52);
      layer.add(criterionText);
    });
  }

  private rewardComponentLabel(kind: CoinRewardComponentKind): string {
    switch (kind) {
      case 'battle':
        return t('rewardBattle') as string;
      case 'perfect':
        return t('rewardPerfect') as string;
      case 'firstShop':
        return t('rewardFirstShop') as string;
      case 'newStars':
        return t('rewardNewStars') as string;
    }
  }

  private drawCoinRewardBreakdown(
    cx: number,
    y: number,
    reward: BattleReward,
    layer: Phaser.GameObjects.Container,
  ): number {
    const rows = visibleCoinRewardComponents(reward.breakdown);
    const labelX = cx - 205;
    const coinsX = cx + 205;
    const title = this.add
      .text(labelX, y, t('rewardBreakdownTitle') as string, {
        fontFamily: UI_FONT,
        fontSize: '11px',
        color: uiTheme.textSecondary,
        fontStyle: 'bold',
      })
      .setOrigin(0, 0.5)
      .setDepth(52);
    layer.add(title);

    rows.forEach((row, index) => {
      const rowY = y + 22 + index * 20;
      const label = this.add
        .text(labelX, rowY, this.rewardComponentLabel(row.kind), {
          fontFamily: UI_FONT,
          fontSize: '13px',
          color: uiTheme.textPrimary,
        })
        .setOrigin(0, 0.5)
        .setDepth(52);
      const coins = this.add
        .text(coinsX, rowY, `+${row.coins}`, {
          fontFamily: UI_FONT,
          fontSize: '13px',
          color: '#ffd15c',
          fontStyle: 'bold',
        })
        .setOrigin(1, 0.5)
        .setDepth(52);
      layer.add([label, coins]);
    });

    const totalY = y + 28 + rows.length * 20;
    const totalLabel = this.add
      .text(labelX, totalY, t('rewardTotal') as string, {
        fontFamily: UI_FONT,
        fontSize: '15px',
        color: uiTheme.textPrimary,
        fontStyle: 'bold',
      })
      .setOrigin(0, 0.5)
      .setDepth(52);
    const totalCoins = this.add
      .text(coinsX, totalY, `+${reward.coins}`, {
        fontFamily: UI_FONT,
        fontSize: '18px',
        color: '#ffd15c',
        fontStyle: 'bold',
      })
      .setOrigin(1, 0.5)
      .setDepth(52);
    layer.add([totalLabel, totalCoins]);
    return totalY;
  }

  /**
   * Turn the battle state into one actionable next experiment. A loss should
   * teach the player what to change instead of merely asking for a rematch.
   */
  private getDefeatAnalysis(): string {
    const enemyHealth = Math.round(this.fighterHealthFrac('enemy') * 100);
    const playerMobility = this.fighterMobilityFactor.player;
    const enemyMobility = this.fighterMobilityFactor.enemy;
    const diagnosis = diagnoseDefeat({
      counterTriggered: this.enemyCounterTriggered,
      enemyHealthFraction: enemyHealth / 100,
      playerMobility,
      enemyMobility,
      constructionRating: this.fighterBuildSynergy.player.ratingPercent,
    });

    switch (diagnosis) {
      case 'counter':
        return this.battleAdvice || (t('weakConstruction') as string);
      case 'damage':
        return (t('remainingHull') as (name: string, percent: number) => string)(this.enemyName, enemyHealth);
      case 'tempo':
        return t('tooSlow') as string;
      case 'construction':
        return t('weakConstruction') as string;
      case 'close':
      default:
        return t('closeFight') as string;
    }
  }

  private createResultModalButtons(
    cx: number,
    cy: number,
    playerWon: boolean,
    params: {
      reward: { coins: number; xp: number };
      shopJustUnlocked: boolean;
    },
  ): UiButtonContainer[] {
    const { reward, shopJustUnlocked } = params;
    const buttons: UiButtonContainer[] = [];
    const btnY = cy + 190;
    const campaignCompleted = shouldReturnToBossMap(this.enemyIndex, playerWon);
    let leavingBattle = false;
    let rewardRequested = false;
    let rewardGranted = false;

    const goForge = (): void => {
      if (leavingBattle) {
        return;
      }
      leavingBattle = true;
      const transition = (): void => transitionToScene(this, 'ForgeScene', {
        openShop: !campaignCompleted && (playerWon || shopJustUnlocked),
        openBossMap: campaignCompleted,
        shopHighlightMaterial: shopJustUnlocked ? 'copper' : undefined,
        // A loss keeps the same experiment selected; a win advances the forge
        // brief to the next unbeaten boss through its normal fallback.
        selectedEnemyIndex: playerWon ? undefined : this.enemyIndex,
        battleReturn: { won: playerWon, coinsEarned: reward.coins + (rewardGranted ? reward.coins : 0) },
      });
      if (rewardRequested) transition();
      else void showFullscreenAdv().finally(transition);
    };

    const primaryLabel = campaignCompleted ? t('viewCampaign') : t('improve');
    const canDoubleReward = reward.coins > 0;
    const primaryButton = createRoundedTextButton(this, canDoubleReward ? cx + 125 : cx, btnY, primaryLabel as string, goForge, {
      width: canDoubleReward ? 230 : 260,
      minHeight: 52,
      fontSize: 18,
      color: uiTheme.textOnAccent,
      panelFill: uiTheme.accent,
      panelStroke: uiTheme.accentStroke,
      depth: 52,
    });
    buttons.push(primaryButton);

    if (canDoubleReward) {
      let rewardButton: ReturnType<typeof createRoundedTextButton>;
      rewardButton = createRoundedTextButton(
        this,
        cx - 125,
        btnY,
        (t('watchAdDouble') as (coins: number) => string)(reward.coins),
        () => {
          if (rewardRequested || rewardGranted || leavingBattle) return;
          rewardRequested = true;
          rewardButton.setButtonInteractive?.(false);
          void showRewardedVideo({
            onRewarded: () => {
              if (rewardGranted) return;
              rewardGranted = true;
              addCoins(reward.coins);
              rewardButton.setAlpha(0.65);
              this.add
                .text(cx, cy + 150, (t('adRewardGranted') as (coins: number) => string)(reward.coins), {
                  fontFamily: UI_FONT,
                  fontSize: '13px',
                  color: '#ffd86b',
                  fontStyle: 'bold',
                })
                .setOrigin(0.5)
                .setDepth(53);
            },
          }).then((shown) => {
            if (!shown && !rewardGranted) {
              rewardRequested = false;
              rewardButton.setButtonInteractive?.(true);
            }
          });
        },
        {
          width: 230,
          minHeight: 52,
          fontSize: 13,
          color: uiTheme.textPrimary,
          panelFill: 0x3a465f,
          panelStroke: uiTheme.warmStroke,
          depth: 52,
        },
      );
      buttons.push(rewardButton);
    }
    return buttons;
  }
}
