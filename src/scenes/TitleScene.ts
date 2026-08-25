import Phaser from 'phaser';

import { GAME_HEIGHT, GAME_WIDTH } from '@/config/gameConfig';
import { t } from '@/i18n';
import { createDefaultDraft, loadFighterDraft } from '@/core/fighterDraft';
import {
  getOnboardingPresetGrid,
  loadProgress,
} from '@/core/progression';
import { createMaterialRegistry } from '@/data/loadRegistry';
import { bakeMaterialAssets, preloadMaterialAssets } from '@/render/materialAssets';
import { ForgeFighterRig } from '@/render/forgeFighterRig';
import { fadeInOnCreate, prepareSceneEntry } from '@/render/sceneTransition';
import { preloadForgeToolIcons } from '@/render/forgeToolButtons';
import { preloadGameAudio } from '@/render/gameAudio';
import { createRoundedTextButton, drawRoundedPanel, uiTheme } from '@/render/uiChrome';
import { createUiText } from '@/render/uiText';
import { createCoinLabel } from '@/render/coinLabel';
import { notifyGameplayStop, signalGameReady } from '@/platform/yandex/yandexBridge';
import { applySceneAudioMute, createMuteButton, preloadMuteButtonIcons } from '@/ui/muteButton';
import { playMusicTrack } from '@/render/musicManager';
import { drawForgeBackground, preloadForgeBackground } from '@/render/forgeBackground';
import { preloadUiIcons } from '@/render/uiIconAssets';

export class TitleScene extends Phaser.Scene {
  private enteringForge = false;

  constructor() {
    super({ key: 'TitleScene' });
  }

  preload(): void {
    preloadForgeBackground(this);
    preloadUiIcons(this);
    preloadMaterialAssets(this);
    preloadMuteButtonIcons(this);
    // Warm the forge assets while the title is visible so the shared-scene
    // transition never drops to an empty loading frame.
    preloadForgeToolIcons(this);
    preloadGameAudio(this);
  }

  create(): void {
    this.enteringForge = false;
    prepareSceneEntry(this);
    playMusicTrack('title');
    applySceneAudioMute(this);
    const backdrop = drawForgeBackground(this);

    const atmosphere = this.add.graphics().setDepth(-2);
    atmosphere.fillStyle(0xffd66f, 0.18);
    atmosphere.fillCircle(GAME_WIDTH / 2, 170, 270);
    [
      { width: 210, alpha: 0.34 },
      { width: 260, alpha: 0.12 },
      { width: 310, alpha: 0.07 },
      { width: 350, alpha: 0.04 },
    ].forEach(({ width, alpha }) => {
      atmosphere.fillStyle(0x16213c, alpha);
      atmosphere.fillRect(0, 0, width, GAME_HEIGHT);
      atmosphere.fillRect(GAME_WIDTH - width, 0, width, GAME_HEIGHT);
    });
    atmosphere.fillStyle(0x0d1731, 0.18);
    atmosphere.fillRect(0, GAME_HEIGHT - 130, GAME_WIDTH, 130);

    const progress = loadProgress();
    const currencyPanel = this.add.graphics().setDepth(5);
    drawRoundedPanel(currencyPanel, GAME_WIDTH - 224, 20, 112, 46, 14, 0x2b3554, 0x7f91b8);
    createCoinLabel(this, GAME_WIDTH - 194, 43, progress.coins, {
      fontSize: '16px',
      color: '#ffffff',
      fontStyle: 'bold',
    }).container.setDepth(6);
    createMuteButton(this, GAME_WIDTH - 44, 43);

    const stage = this.add.graphics().setDepth(0);
    stage.fillStyle(0x12203b, 0.2);
    stage.fillEllipse(GAME_WIDTH / 2, 493, 330, 70);
    stage.fillStyle(0xf6c85f, 0.28);
    stage.fillEllipse(GAME_WIDTH / 2, 481, 278, 45);
    stage.lineStyle(3, 0xffdc7a, 0.55);
    stage.strokeEllipse(GAME_WIDTH / 2, 481, 278, 45);

    for (let i = 0; i < 14; i += 1) {
      const spark = this.add
        .star(
          Phaser.Math.Between(GAME_WIDTH / 2 - 250, GAME_WIDTH / 2 + 250),
          Phaser.Math.Between(210, 440),
          4,
          Phaser.Math.Between(2, 4),
          Phaser.Math.Between(5, 9),
          0xffd166,
          Phaser.Math.FloatBetween(0.25, 0.65),
        )
        .setDepth(1);
      this.tweens.add({
        targets: spark,
        y: spark.y - Phaser.Math.Between(14, 36),
        alpha: 0,
        scale: Phaser.Math.FloatBetween(1.15, 1.55),
        duration: Phaser.Math.Between(1300, 2400),
        delay: Phaser.Math.Between(0, 900),
        repeat: -1,
        ease: 'Sine.easeInOut',
        onRepeat: () => {
          spark.setPosition(
            Phaser.Math.Between(GAME_WIDTH / 2 - 250, GAME_WIDTH / 2 + 250),
            Phaser.Math.Between(330, 460),
          );
          spark.setAlpha(Phaser.Math.FloatBetween(0.25, 0.65));
          spark.setScale(1);
        },
      });
    }

    createUiText(this, GAME_WIDTH / 2 + 3, 70 + 6, 'Pixel Forge', {
      fontSize: '58px',
      color: '#4d2f1a',
      fontStyle: 'bold',
      align: 'center',
      stroke: '#4d2f1a',
      strokeThickness: 10,
    }).setOrigin(0.5).setDepth(1);
    createUiText(this, GAME_WIDTH / 2, 70, 'Pixel Forge', {
      fontSize: '58px',
      color: '#fff8e8',
      fontStyle: 'bold',
      align: 'center',
      stroke: '#6b4124',
      strokeThickness: 7,
      shadow: { offsetX: 0, offsetY: 4, color: '#3d2618', blur: 0, fill: true, stroke: false },
    }).setOrigin(0.5).setDepth(2);
    createUiText(this, GAME_WIDTH / 2, 126, 'ARENA', {
      fontSize: '34px',
      color: '#ffc83d',
      fontStyle: 'bold',
      align: 'center',
      stroke: '#8d4b20',
      strokeThickness: 6,
      shadow: { offsetX: 0, offsetY: 3, color: '#3d2618', blur: 0, fill: true, stroke: false },
    }).setOrigin(0.5).setDepth(2);

    createUiText(this, GAME_WIDTH / 2, 163, t('titleTagline') as string, {
      fontSize: '17px',
      color: '#fff8e8',
      align: 'center',
      fontStyle: 'bold',
      stroke: '#3b2d21',
      strokeThickness: 4,
    }).setOrigin(0.5).setDepth(2);

    const materials = createMaterialRegistry();
    bakeMaterialAssets(this, materials);
    const localizedDefaultName = t('defaultFighterName') as string;
    const defaultDraft = createDefaultDraft(localizedDefaultName);
    const savedDraft = loadFighterDraft(localizedDefaultName) ?? defaultDraft;
    const previewGrid =
      progress.onboardingStep <= 1 ? getOnboardingPresetGrid() : savedDraft.grid;
    const previewCosmetics =
      progress.onboardingStep <= 1 ? defaultDraft.cosmetics : savedDraft.cosmetics;
    const previewCellSize = 20;
    const rig = new ForgeFighterRig(
      this,
      materials,
      GAME_WIDTH / 2 - (12 * previewCellSize) / 2,
      200,
      previewCellSize,
    );
    rig.rebuild(previewGrid);
    rig.refreshFace(previewCosmetics);
    rig.container.setDepth(2);
    rig.startIdleAnimation();

    const playLabel = t('buildFighter') as string;
    const playButton = createRoundedTextButton(
      this,
      GAME_WIDTH / 2,
      642,
      playLabel,
      () => {
        this.revealForge(rig, backdrop, atmosphere, stage);
      },
      {
        width: 310,
        minHeight: 70,
        fontSize: 24,
        color: uiTheme.textOnAccent,
        panelFill: uiTheme.accent,
        panelStroke: uiTheme.accentStroke,
        depth: 10,
      },
    );
    playButton.setData('titlePlayButton', true);

    this.tweens.add({
      targets: rig.container,
      y: '+=8',
      duration: 1200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    notifyGameplayStop();
    fadeInOnCreate(this, {
      onRevealed: () => {
        signalGameReady();
      },
    });
    this.events.once('shutdown', () => {
      rig.disposeTimers();
      rig.destroy();
    });
  }

  private revealForge(
    rig: ForgeFighterRig,
    backdrop: Phaser.GameObjects.GameObject,
    atmosphere: Phaser.GameObjects.Graphics,
    stage: Phaser.GameObjects.Graphics,
  ): void {
    if (this.enteringForge) {
      return;
    }
    this.enteringForge = true;
    this.input.enabled = false;
    rig.pauseForDrawing();
    this.tweens.killTweensOf(rig.container);

    const fadeTargets = this.children.list.filter(
      (child) =>
        child !== backdrop &&
        child !== atmosphere &&
        child !== stage &&
        child !== rig.container,
    );

    // Keep each object on its own tween: the button's press animation is
    // allowed to cancel its own fade without cancelling the rest of the UI.
    fadeTargets.forEach((target) => {
      this.tweens.add({
        targets: target,
        alpha: 0,
        duration: 240,
        ease: 'Quad.easeIn',
      });
    });

    // Leave one rendered beat with only the arena and fighter before the forge
    // controls replace the title controls.
    this.time.delayedCall(250, () => {
      fadeTargets.forEach((target) => {
        if ('setAlpha' in target && typeof target.setAlpha === 'function') {
          target.setAlpha(0);
        }
      });
    });
    this.time.delayedCall(380, () => {
      this.scene.start('ForgeScene', { fromTitleTransition: true });
    });
  }
}
