import Phaser from 'phaser';

import {
  potionDescription,
  potionLabel,
  potionTooltip,
  type PotionId,
} from '@/core/potions';
import { drawPlusIcon, drawPotionIcon } from '@/render/shopIcons';
import { attachHoverTooltip } from '@/render/potionTooltip';
import {
  attachButtonControls,
  drawIconFrame,
  drawRoundedPanel,
  UI_CLICK_TARGET_KEY,
  type BattlePotionButton,
  uiTheme,
  wireButtonClick,
} from '@/render/uiChrome';
import { createUiText } from '@/render/uiText';


export type ForgePotionSlot = Phaser.GameObjects.Container & {
  setEquipped: (id: PotionId | null) => void;
};

/** Unified potion UI: heart icon, name, description, tooltip. */
export class PotionView {
  readonly container: Phaser.GameObjects.Container;

  private readonly heart: Phaser.GameObjects.Graphics;
  private readonly emptyMark: Phaser.GameObjects.Graphics;
  private readonly nameText?: Phaser.GameObjects.Text;
  private readonly descText?: Phaser.GameObjects.Text;

  private potionId: PotionId | null = null;
  private tooltipEnabled = false;

  private constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    parts: {
      heart: Phaser.GameObjects.Graphics;
      emptyMark: Phaser.GameObjects.Graphics;
      nameText?: Phaser.GameObjects.Text;
      descText?: Phaser.GameObjects.Text;
      bg?: Phaser.GameObjects.Graphics;
      hit?: Phaser.GameObjects.Rectangle;
    },
  ) {
    const children: Phaser.GameObjects.GameObject[] = [];
    if (parts.bg) {
      children.push(parts.bg);
    }
    children.push(parts.heart, parts.emptyMark);
    if (parts.nameText) {
      children.push(parts.nameText);
    }
    if (parts.descText) {
      children.push(parts.descText);
    }
    if (parts.hit) {
      children.push(parts.hit);
    }

    this.container = scene.add.container(Math.round(x), Math.round(y), children);
    this.heart = parts.heart;
    this.emptyMark = parts.emptyMark;
    this.nameText = parts.nameText;
    this.descText = parts.descText;
  }

  static createHeart(scene: Phaser.Scene, size = 22): Phaser.GameObjects.Graphics {
    const heart = scene.add.graphics();
    drawPotionIcon(heart, size);
    return heart;
  }

  static createForgeSlot(scene: Phaser.Scene, x: number, y: number, onClick: () => void): ForgePotionSlot {
    const visual = 72;
    const hit = scene.add.rectangle(0, 0, visual, visual, 0x000000, 0);
    hit.setInteractive({ useHandCursor: true });
    hit.setData(UI_CLICK_TARGET_KEY, true);

    const bg = scene.add.graphics();
    drawRoundedPanel(bg, -visual / 2, -visual / 2, visual, visual, 14, uiTheme.panelFill, uiTheme.panelStrokeSoft);

    const heart = PotionView.createHeart(scene, 22);
    heart.setVisible(false);
    const emptyMark = scene.add.graphics();
    drawPlusIcon(emptyMark, 16);
    emptyMark.setVisible(true);

    const view = new PotionView(scene, x, y, { heart, emptyMark, bg, hit });
    const container = view.container as ForgePotionSlot;
    attachButtonControls(container, hit);
    wireButtonClick(hit, onClick, {
      onHover: () => bg.setAlpha(0.92),
      onOut: () => bg.setAlpha(1),
    });

    container.setEquipped = (id: PotionId | null): void => {
      view.setPotion(id);
    };
    view.enableTooltip(scene, hit);
    container.setEquipped(null);
    return container;
  }

  static createBattleButton(
    scene: Phaser.Scene,
    x: number,
    y: number,
    potionId: PotionId,
    onUse: () => void,
  ): BattlePotionButton {
    const visual = 72;
    const hit = scene.add.rectangle(0, 0, visual, visual, 0x000000, 0);
    hit.setInteractive({ useHandCursor: true });
    hit.setData(UI_CLICK_TARGET_KEY, true);

    const bg = scene.add.graphics();
    drawRoundedPanel(bg, -visual / 2, -visual / 2, visual, visual, 14, uiTheme.panelFill, uiTheme.panelStrokeSoft);

    const cooldownGfx = scene.add.graphics().setVisible(false);

    const heart = PotionView.createHeart(scene, 22);
    const emptyMark = scene.add.graphics();
    emptyMark.setVisible(false);
    const view = new PotionView(scene, x, y, { heart, emptyMark, bg, hit });
    view.container.add(cooldownGfx);

    view.setPotion(potionId);
    view.enableTooltip(scene, hit);

    const button = attachButtonControls(view.container, hit) as BattlePotionButton;
    button.setCooldownProgress = (remainingFraction: number): void => {
      cooldownGfx.clear();
      if (remainingFraction <= 0) {
        cooldownGfx.setVisible(false);
        return;
      }
      cooldownGfx.setVisible(true);
      const pad = visual / 2;
      cooldownGfx.fillStyle(0x1a0c08, 0.52);
      cooldownGfx.fillRoundedRect(-pad, -pad, visual, visual, 14);
      const fillH = visual * (1 - remainingFraction);
      cooldownGfx.fillStyle(uiTheme.accent, 0.35);
      cooldownGfx.fillRect(-pad, -pad + visual - fillH, visual, fillH);
    };
    wireButtonClick(hit, onUse, {
      onHover: () => bg.setAlpha(0.92),
      onOut: () => bg.setAlpha(1),
    });
    return button;
  }

  static createListRow(
    scene: Phaser.Scene,
    x: number,
    y: number,
    width: number,
    id: PotionId,
    options?: {
      count?: number;
      rowHeight?: number;
      onClick?: () => void;
      tooltipDepth?: number;
    },
  ): PotionView {
    const rowH = options?.rowHeight ?? 56;
    const bg = scene.add.graphics();
    drawRoundedPanel(bg, 0, 0, width, rowH, 12, uiTheme.panelFill, uiTheme.panelStrokeSoft);

    const heart = PotionView.createHeart(scene, 20);
    heart.setPosition(28, rowH / 2);

    const nameText = createUiText(scene, 56, rowH / 2 - 10, potionLabel(id), {
      fontSize: '15px',
      color: uiTheme.textPrimary,
    }).setOrigin(0, 0.5);

    const descText = createUiText(scene, 56, rowH / 2 + 12, potionDescription(id), {
      fontSize: '11px',
      color: uiTheme.textSecondary,
    }).setOrigin(0, 0.5);

    const children: Phaser.GameObjects.GameObject[] = [bg, heart, nameText, descText];

    if (options?.count !== undefined) {
      const badge = createUiText(scene, width - 16, rowH / 2, `×${options.count}`, {
        fontSize: '14px',
        color: uiTheme.textSecondary,
      }).setOrigin(1, 0.5);
      children.push(badge);
    }

    let hit: Phaser.GameObjects.Rectangle | undefined;
    if (options?.onClick) {
      hit = scene.add.rectangle(width / 2, rowH / 2, width, rowH, 0x000000, 0);
      hit.setInteractive({ useHandCursor: true });
      hit.setData(UI_CLICK_TARGET_KEY, true);
      wireButtonClick(hit, options.onClick, {
        onHover: () => bg.setAlpha(0.88),
        onOut: () => bg.setAlpha(1),
      });
      children.push(hit);
    }

    const emptyMark = scene.add.graphics();
    emptyMark.setVisible(false);
    const view = new PotionView(scene, x, y, { heart, emptyMark, nameText, descText, bg, hit });
    view.setPotion(id);
    if (hit) {
      view.enableTooltip(scene, hit, options?.tooltipDepth);
    }
    return view;
  }

  /** Framed heart icon for shop material-style rows. */
  static createShopIcon(scene: Phaser.Scene, x: number, y: number, id: PotionId, iconSize = 40): Phaser.GameObjects.Container {
    const frame = scene.add.graphics();
    drawIconFrame(frame, x, y, iconSize);

    const heart = PotionView.createHeart(scene, 18);
    heart.setPosition(x + iconSize / 2, y);

    const hit = scene.add.rectangle(x + iconSize / 2, y, iconSize, iconSize, 0x000000, 0);
    hit.setInteractive();

    const container = scene.add.container(0, 0, [frame, heart, hit]);
    attachHoverTooltip(scene, hit, () => potionTooltip(id), 130);
    return container;
  }

  setPotion(id: PotionId | null): void {
    this.potionId = id;
    if (id) {
      this.heart.setVisible(true);
      this.emptyMark.setVisible(false);
      if (this.nameText) {
        this.nameText.setText(potionLabel(id));
      }
      if (this.descText) {
        this.descText.setText(potionDescription(id));
      }
    } else {
      this.heart.setVisible(false);
      this.emptyMark.setVisible(true);
    }
  }

  enableTooltip(scene: Phaser.Scene, hit: Phaser.GameObjects.GameObject, depth = 120): void {
    if (this.tooltipEnabled) {
      return;
    }
    this.tooltipEnabled = true;
    attachHoverTooltip(
      scene,
      hit,
      () => (this.potionId ? potionTooltip(this.potionId) : ''),
      depth,
    );
  }

  addTo(parent: Phaser.GameObjects.Container): this {
    parent.add(this.container);
    return this;
  }

  setDepth(depth: number): this {
    this.container.setDepth(depth);
    return this;
  }
}
