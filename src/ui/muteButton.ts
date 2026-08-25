import Phaser from 'phaser';

import { isAudioMuted, toggleAudioMuted } from '@/core/audioSettings';
import { resumeMusicIfNeeded, stopMusic } from '@/render/musicManager';
import { createIconButton } from '@/render/uiChrome';
import { playUiClick } from '@/render/uiSfx';
import { createUiIcon, UI_ICON_KEYS } from '@/render/uiIconAssets';

export function preloadMuteButtonIcons(_scene: Phaser.Scene): void {
  // Loaded once per scene by preloadUiIcons().
}

export function applySceneAudioMute(scene: Phaser.Scene): void {
  scene.sound.mute = isAudioMuted();
}

export function createMuteButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  depth = 30,
): Phaser.GameObjects.Container {
  const icon = createUiIcon(scene, 'audioOn', 24, 0xffe0a6);
  const redraw = (muted: boolean): void => {
    icon.setTexture(muted ? UI_ICON_KEYS.audioOff : UI_ICON_KEYS.audioOn);
  };
  redraw(isAudioMuted());

  const button = createIconButton(scene, x, y, 44, 40, icon, () => {
    playUiClick();
    const muted = toggleAudioMuted();
    applySceneAudioMute(scene);
    redraw(muted);
    if (muted) {
      stopMusic();
    } else {
      resumeMusicIfNeeded();
    }
  }, { depth });

  return button;
}
