import Phaser from 'phaser';

import {
  fillVariableRoundedRect,
  strokeVariableRoundedRect,
  uniformCornerRadii,
} from '@/render/pixelRounding';
import { drawCoinIcon } from '@/render/shopIcons';
import { createUiIcon } from '@/render/uiIconAssets';
import { applyCrispText, UI_FONT } from '@/render/uiText';
import { playUiClick } from '@/render/uiSfx';
import { t } from '@/i18n';

export const uiTheme = {
  panelFill: 0x293148,
  panelFillSoft: 0x192238,
  panelStroke: 0x8c7659,
  panelStrokeSoft: 0x59647d,
  accent: 0x61b944,
  accentStroke: 0x397b2d,
  accentGlow: 0xb8f06f,
  panelHighlight: 0xffe0a6,
  buttonShadow: 0x101522,
  textPrimary: '#fff8e8',
  textSecondary: '#c9d1f0',
  textOnAccent: '#ffffff',
  success: '#8ce56f',
  modalDim: 0x101522,
  warm: 0xf6b93b,
  warmStroke: 0xb86b22,
  battle: 0xf05a35,
  battleStroke: 0xa83227,
  cyan: 0x36aeea,
  cyanStroke: 0x176caa,
};

const PANEL_FILL = uiTheme.panelFill;
const PANEL_STROKE = uiTheme.panelStroke;
const PANEL_STROKE_SOFT = uiTheme.panelStrokeSoft;
const UI_ACCENT = uiTheme.accent;
const UI_ACCENT_STROKE = uiTheme.accentStroke;
const UI_TEXT_DARK = uiTheme.textPrimary;
const UI_TEXT_ON_ACCENT = uiTheme.textOnAccent;

export const UI_CLICK_TARGET_KEY = 'uiClickTarget';

export type UiButtonContainer = Phaser.GameObjects.Container & {
  setButtonInteractive: (enabled: boolean) => void;
};

export type BattlePotionButton = UiButtonContainer & {
  setCooldownProgress: (remainingFraction: number) => void;
};

export function isUiClickTarget(gameObject: Phaser.GameObjects.GameObject): boolean {
  let node: Phaser.GameObjects.GameObject | null = gameObject;
  while (node) {
    if (node.getData(UI_CLICK_TARGET_KEY)) {
      return true;
    }
    node = node.parentContainer ?? null;
  }
  return false;
}

/** Give modal layers a brief, readable entrance without delaying input. */
export function animateOverlayIn(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
): void {
  root.setScale(0.94).setAlpha(0);
  scene.tweens.add({
    targets: root,
    scaleX: 1,
    scaleY: 1,
    alpha: 1,
    duration: 180,
    ease: 'Back.easeOut',
  });
}

export function drawRoundedPanel(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  radius = 10,
  fill = PANEL_FILL,
  stroke = PANEL_STROKE,
): void {
  const radii = uniformCornerRadii(Math.min(width, height), radius / Math.min(width, height));
  g.fillStyle(uiTheme.buttonShadow, 0.32);
  fillVariableRoundedRect(g, x, y + 4, width, height, radii, uiTheme.buttonShadow, 0.32);
  fillVariableRoundedRect(g, x, y, width, height, radii, fill, 0.96);
  strokeVariableRoundedRect(g, x, y, width, height, radii, 2, stroke, 0.92);
  g.fillStyle(uiTheme.panelHighlight, fill === uiTheme.accent ? 0.12 : 0.09);
  g.fillRoundedRect(
    x + 2,
    y + 2,
    Math.max(0, width - 4),
    Math.max(0, Math.min(height * 0.32, 64)),
    Math.max(3, radius - 3),
  );
}

export function drawIconFrame(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  size: number,
  radius = 8,
  fill = PANEL_FILL,
  stroke = PANEL_STROKE_SOFT,
): void {
  g.fillStyle(uiTheme.buttonShadow, 0.18);
  g.fillRoundedRect(x, y - size / 2 + 2, size, size, radius);
  g.fillStyle(fill, 1);
  g.lineStyle(1.5, stroke, 1);
  g.fillRoundedRect(x, y - size / 2, size, size, radius);
  g.strokeRoundedRect(x, y - size / 2, size, size, radius);
}

function drawButtonShadow(
  g: Phaser.GameObjects.Graphics,
  width: number,
  height: number,
  radius: number,
): void {
  g.fillStyle(uiTheme.buttonShadow, 0.24);
  g.fillRoundedRect(-width / 2, -height / 2 + 4, width, height, radius);
}

/** Shared tactile motion for every clickable UI element. */
function addButtonJuice(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  hit: Phaser.GameObjects.Rectangle,
): void {
  const restY = container.y;
  const settle = (): void => {
    scene.tweens.killTweensOf(container);
    scene.tweens.add({
      targets: container,
      y: restY,
      scaleX: 1,
      scaleY: 1,
      duration: 130,
      ease: 'Back.easeOut',
    });
  };
  hit.on('pointerover', () => {
    scene.tweens.killTweensOf(container);
    scene.tweens.add({
      targets: container,
      y: restY - 2,
      scaleX: 1.018,
      scaleY: 1.018,
      duration: 100,
      ease: 'Quad.easeOut',
    });
  });
  hit.on('pointerout', settle);
  hit.on('pointerdown', () => {
    scene.tweens.killTweensOf(container);
    container.setPosition(container.x, restY + 2);
    container.setScale(0.97);
  });
  hit.on('pointerup', settle);
}

function createAccentGlow(
  scene: Phaser.Scene,
  width: number,
  height: number,
): Phaser.GameObjects.Graphics {
  const glow = scene.add.graphics();
  glow.fillStyle(uiTheme.accentGlow, 0.22);
  glow.fillRoundedRect(-width / 2 - 4, -height / 2 - 4, width + 8, height + 8, 14);
  glow.setAlpha(0.3);
  scene.tweens.add({
    targets: glow,
    alpha: { from: 0.12, to: 0.38 },
    duration: 1200,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });
  return glow;
}

function createButtonHitZone(
  scene: Phaser.Scene,
  width: number,
  height: number,
): Phaser.GameObjects.Rectangle {
  const hit = scene.add.rectangle(0, 0, width, height, 0x000000, 0);
  hit.setInteractive({ useHandCursor: true });
  hit.setData(UI_CLICK_TARGET_KEY, true);
  return hit;
}

export function wireButtonClick(
  hit: Phaser.GameObjects.GameObject,
  onClick: () => void,
  visuals?: {
    onHover?: () => void;
    onOut?: () => void;
  },
): void {
  hit.on('pointerdown', (
    _pointer: Phaser.Input.Pointer,
    _localX: number,
    _localY: number,
    event: Phaser.Types.Input.EventData,
  ) => {
    event.stopPropagation();
    playUiClick();
    onClick();
  });
  if (visuals?.onHover) {
    hit.on('pointerover', visuals.onHover);
  }
  if (visuals?.onOut) {
    hit.on('pointerout', visuals.onOut);
  }
}

export function attachButtonControls(
  container: Phaser.GameObjects.Container,
  hit: Phaser.GameObjects.Rectangle,
): UiButtonContainer {
  const button = container as UiButtonContainer;
  button.setButtonInteractive = (enabled: boolean) => {
    if (enabled) {
      hit.setInteractive({ useHandCursor: true });
    } else {
      hit.disableInteractive();
    }
  };
  return button;
}

export function createRoundedTextButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  onClick: () => void,
  options?: {
    width?: number;
    minHeight?: number;
    fontSize?: number;
    color?: string;
    depth?: number;
    panelFill?: number;
    panelStroke?: number;
  },
): UiButtonContainer {
  const textColor = options?.color ?? uiTheme.textPrimary;
  const text = scene.add.text(0, 0, label, {
    fontFamily: UI_FONT,
    fontSize: `${options?.fontSize ?? 14}px`,
    color: textColor,
    fontStyle: 'bold',
    stroke: '#11152c',
    strokeThickness: (options?.fontSize ?? 14) >= 18 ? 2 : 0,
    shadow: { offsetX: 0, offsetY: 2, color: '#11152c', blur: 0, fill: true, stroke: false },
  });
  text.setOrigin(0.5);

  const padX = 14;
  const padY = 10;
  const measuredWidth = Math.max(text.width, label.length * 8.5);
  const width = options?.width ?? measuredWidth + padX * 2;
  const height = Math.max(text.height + padY * 2, options?.minHeight ?? 40);

  // Explicit button widths must not let translated labels escape their panel.
  // Scale uniformly so glyphs remain readable and never overlap neighbours.
  const availableTextWidth = Math.max(1, width - padX * 2);
  if (text.width > availableTextWidth) {
    const scale = Math.max(0.72, availableTextWidth / text.width);
    text.setScale(scale);
  }

  const hit = createButtonHitZone(scene, width, height);

  const shadow = scene.add.graphics();
  drawButtonShadow(shadow, width, height, 10);
  const bg = scene.add.graphics();
  drawRoundedPanel(
    bg,
    -width / 2,
    -height / 2,
    width,
    height,
    10,
    options?.panelFill ?? PANEL_FILL,
    options?.panelStroke ?? PANEL_STROKE,
  );

  applyCrispText(text);

  const isPrimary = (options?.panelFill ?? PANEL_FILL) === UI_ACCENT;
  const children: Phaser.GameObjects.GameObject[] = [shadow];
  if (isPrimary) {
    children.push(createAccentGlow(scene, width, height));
  }
  children.push(hit, bg, text);
  const container = scene.add.container(Math.round(x), Math.round(y), children);
  container.setDepth(options?.depth ?? 100);

  const button = attachButtonControls(container, hit);
  wireButtonClick(hit, onClick, {
    onHover: () => text.setAlpha(0.85),
    onOut: () => text.setAlpha(1),
  });
  addButtonJuice(scene, container, hit);

  return button;
}

export function createIconButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  minHeight: number,
  icon: Phaser.GameObjects.GameObject & { setAlpha: (value: number) => unknown },
  onClick: () => void,
  options?: {
    depth?: number;
    panelFill?: number;
    panelStroke?: number;
  },
): UiButtonContainer {
  const hit = createButtonHitZone(scene, width, minHeight);
  const shadow = scene.add.graphics();
  drawButtonShadow(shadow, width, minHeight, 10);
  const bg = scene.add.graphics();
  drawRoundedPanel(
    bg,
    -width / 2,
    -minHeight / 2,
    width,
    minHeight,
    10,
    options?.panelFill ?? PANEL_FILL,
    options?.panelStroke ?? PANEL_STROKE,
  );

  const container = scene.add.container(Math.round(x), Math.round(y), [shadow, hit, bg, icon]);
  container.setDepth(options?.depth ?? 100);

  const button = attachButtonControls(container, hit);
  wireButtonClick(hit, onClick, {
    onHover: () => icon.setAlpha(0.85),
    onOut: () => icon.setAlpha(1),
  });
  addButtonJuice(scene, container, hit);

  return button;
}

export function createCoinPriceButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  price: number,
  onClick: () => void,
  options?: {
    affordable?: boolean;
    width?: number;
    minHeight?: number;
    depth?: number;
  },
): UiButtonContainer {
  const affordable = options?.affordable ?? true;
  const coinSize = 14;
  const gap = 5;
  const priceLabel = `${price}`;

  const text = scene.add.text(0, 0, priceLabel, {
    fontFamily: UI_FONT,
    fontSize: '14px',
    color: affordable ? UI_TEXT_ON_ACCENT : UI_TEXT_DARK,
  });
  text.setOrigin(0.5);
  applyCrispText(text);

  const coin = scene.add.graphics();
  drawCoinIcon(coin, coinSize);

  const contentW = coinSize + gap + text.width;
  const width = options?.width ?? 88;
  const height = options?.minHeight ?? 36;
  const contentStartX = -contentW / 2;

  coin.setPosition(contentStartX + coinSize / 2, 0);
  text.setPosition(contentStartX + coinSize + gap + text.width / 2, 0);

  const hit = createButtonHitZone(scene, width, height);
  const shadow = scene.add.graphics();
  drawButtonShadow(shadow, width, height, 10);
  const bg = scene.add.graphics();
  drawRoundedPanel(
    bg,
    -width / 2,
    -height / 2,
    width,
    height,
    10,
    affordable ? UI_ACCENT : PANEL_FILL,
    affordable ? UI_ACCENT_STROKE : PANEL_STROKE_SOFT,
  );

  const container = scene.add.container(Math.round(x), Math.round(y), [shadow, hit, bg, coin, text]);
  container.setDepth(options?.depth ?? 100);

  const button = attachButtonControls(container, hit);
  wireButtonClick(hit, onClick, {
    onHover: () => {
      text.setAlpha(0.85);
      coin.setAlpha(0.85);
    },
    onOut: () => {
      text.setAlpha(1);
      coin.setAlpha(1);
    },
  });
  addButtonJuice(scene, container, hit);

  return button;
}

export function createShopNavButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  onClick: () => void,
  options?: {
    width?: number;
    minHeight?: number;
    depth?: number;
  },
): UiButtonContainer {
  const iconSize = 30;
  const gap = 10;
  const label = t('shop') as string;

  const text = scene.add.text(0, 0, label, {
    fontFamily: UI_FONT,
    fontSize: '16px',
    color: UI_TEXT_DARK,
  });
  text.setOrigin(0.5);
  applyCrispText(text);

  const shopIcon = createUiIcon(scene, 'shop', iconSize, 0x4d2f1a);

  const contentW = iconSize + gap + text.width;
  const width = options?.width ?? 168;
  const height = options?.minHeight ?? 50;
  const contentStartX = -contentW / 2;

  shopIcon.setPosition(contentStartX + iconSize / 2, 0);
  text.setPosition(contentStartX + iconSize + gap + text.width / 2, 0);

  const hit = createButtonHitZone(scene, width, height);
  const shadow = scene.add.graphics();
  drawButtonShadow(shadow, width, height, 12);
  const bg = scene.add.graphics();
  drawRoundedPanel(
    bg,
    -width / 2,
    -height / 2,
    width,
    height,
    12,
    uiTheme.warm,
    uiTheme.warmStroke,
  );

  const container = scene.add.container(Math.round(x), Math.round(y), [shadow, hit, bg, shopIcon, text]);
  container.setDepth(options?.depth ?? 100);

  const button = attachButtonControls(container, hit);
  wireButtonClick(hit, onClick, {
    onHover: () => {
      text.setAlpha(0.85);
      shopIcon.setAlpha(0.85);
    },
    onOut: () => {
      text.setAlpha(1);
      shopIcon.setAlpha(1);
    },
  });
  addButtonJuice(scene, container, hit);

  return button;
}

export function createOwnedCheckBadge(
  scene: Phaser.Scene,
  x: number,
  y: number,
  options?: {
    width?: number;
    minHeight?: number;
  },
): Phaser.GameObjects.Container {
  const width = options?.width ?? 88;
  const height = options?.minHeight ?? 36;

  const bg = scene.add.graphics();
  drawRoundedPanel(bg, -width / 2, -height / 2, width, height, 10, PANEL_FILL, PANEL_STROKE_SOFT);

  const check = createUiIcon(scene, 'checkmark', 22, 0x8ce56f);

  return scene.add.container(Math.round(x), Math.round(y), [bg, check]);
}

export function strokeRoundedSelection(
  g: Phaser.GameObjects.Graphics,
  centerX: number,
  centerY: number,
  size: number,
  padding = 4,
): void {
  g.clear();
  const outer = size + padding * 2;
  const radii = uniformCornerRadii(outer, 0.26);
  strokeVariableRoundedRect(
    g,
    centerX - outer / 2,
    centerY - outer / 2,
    outer,
    outer,
    radii,
    2,
    0xf0c040,
    1,
  );
}

export function drawRoundedGridFrame(
  g: Phaser.GameObjects.Graphics,
  originX: number,
  originY: number,
  width: number,
  height: number,
  padding = 3,
): void {
  g.clear();
  const x = originX - padding;
  const y = originY - padding;
  const w = width + padding * 2;
  const h = height + padding * 2;
  const radii = uniformCornerRadii(Math.min(w, h), 0.12);
  fillVariableRoundedRect(g, x, y, w, h, radii, 0x777da5, 1);
  strokeVariableRoundedRect(g, x, y, w, h, radii, 2, 0xa8b0dc, 0.95);
}
