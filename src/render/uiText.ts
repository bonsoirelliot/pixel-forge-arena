import Phaser from 'phaser';

export const UI_FONT =
  'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export function uiTextResolution(): number {
  return Math.min(window.devicePixelRatio || 1, 2);
}

/** Sharper UI text — higher canvas resolution + integer positions. */
export function applyCrispText(text: Phaser.GameObjects.Text): Phaser.GameObjects.Text {
  text.setResolution(uiTextResolution());
  text.setPosition(Math.round(text.x), Math.round(text.y));
  return text;
}

export function createUiText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  content: string,
  style?: Phaser.Types.GameObjects.Text.TextStyle,
): Phaser.GameObjects.Text {
  return applyCrispText(
    scene.add.text(Math.round(x), Math.round(y), content, {
      fontFamily: UI_FONT,
      ...style,
    }),
  );
}
