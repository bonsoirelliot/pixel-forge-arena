import Phaser from 'phaser';

const ICON_ROOT = 'assets/icons/kenney-game-icons';

export const UI_ICON_KEYS = {
  audioOff: 'ui_icon_audio_off',
  audioOn: 'ui_icon_audio_on',
  pause: 'ui_icon_pause',
  play: 'ui_icon_play',
  checkmark: 'ui_icon_checkmark',
  cross: 'ui_icon_cross',
  shop: 'ui_icon_shop',
  star: 'ui_icon_star',
  plus: 'ui_icon_plus',
  save: 'ui_icon_save',
  locked: 'ui_icon_locked',
  unlocked: 'ui_icon_unlocked',
  tool: 'ui_icon_tool',
  eraser: 'ui_icon_eraser',
  fill: 'ui_icon_fill',
} as const;

type UiIconId = keyof typeof UI_ICON_KEYS;

const ICON_FILES: Record<UiIconId, string> = {
  audioOff: 'audio-off.png',
  audioOn: 'audio-on.png',
  pause: 'pause.png',
  play: 'play.png',
  checkmark: 'checkmark.png',
  cross: 'cross.png',
  shop: 'shop.png',
  star: 'star.png',
  plus: 'plus.png',
  save: 'save.png',
  locked: 'locked.png',
  unlocked: 'unlocked.png',
  tool: 'tool.png',
  eraser: 'eraser.png',
  fill: 'fill.png',
};

export function preloadUiIcons(scene: Phaser.Scene): void {
  for (const id of Object.keys(ICON_FILES) as UiIconId[]) {
    const key = UI_ICON_KEYS[id];
    if (!scene.textures.exists(key)) {
      scene.load.image(key, `${ICON_ROOT}/${ICON_FILES[id]}`);
    }
  }
}

export function createUiIcon(
  scene: Phaser.Scene,
  id: UiIconId,
  size: number,
  tint = 0xffffff,
): Phaser.GameObjects.Image {
  return scene.add
    .image(0, 0, UI_ICON_KEYS[id])
    .setDisplaySize(size, size)
    .setTint(tint);
}
