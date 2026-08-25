import Phaser from 'phaser';

import { GAME_HEIGHT, GAME_WIDTH } from '@/config/gameConfig';
import { t, cosmeticLabel } from '@/i18n';
import {
  ACCESSORY_OPTIONS,
  colorCosmeticId,
  EYE_OPTIONS,
  HAIR_COLORS,
  HAIR_OPTIONS,
  MOUTH_OPTIONS,
  OUTFIT_OPTIONS,
  SHOE_OPTIONS,
  type FaceCosmetics,
} from '@/render/faceCosmetics';
import { drawCheckIcon, drawCosmeticIcon } from '@/render/shopIcons';
import {
  animateOverlayIn,
  createRoundedTextButton,
  drawRoundedPanel,
  uiTheme,
  wireButtonClick,
} from '@/render/uiChrome';
import { createUiText } from '@/render/uiText';

type InventoryTab = 'face' | 'head' | 'clothes';

const PANEL_W = 760;
const PANEL_H = 460;
const TILE_W = 116;
const TILE_H = 72;
const TILE_GAP = 10;
const COLS = 5;

const TAB_PREFIXES: Record<InventoryTab, string[]> = {
  face: ['eyes:', 'mouth:'],
  head: ['hair:', 'color:', 'accessory:'],
  clothes: ['outfit:', 'shoes:'],
};

export interface CosmeticInventoryOverlayOptions {
  ownedIds: string[];
  current: FaceCosmetics;
  onEquip: (cosmetics: FaceCosmetics) => void;
  onClose: () => void;
}

export class CosmeticInventoryOverlay {
  private readonly root: Phaser.GameObjects.Container;
  private readonly content: Phaser.GameObjects.Container;
  private readonly ownedIds: string[];
  private readonly onEquip: (cosmetics: FaceCosmetics) => void;
  private current: FaceCosmetics;
  private tab: InventoryTab = 'face';
  private readonly tabButtons = new Map<InventoryTab, Phaser.GameObjects.Container>();

  constructor(scene: Phaser.Scene, options: CosmeticInventoryOverlayOptions) {
    this.ownedIds = [...new Set(options.ownedIds)];
    this.current = { ...options.current };
    this.onEquip = options.onEquip;

    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const panelX = cx - PANEL_W / 2;
    const panelY = cy - PANEL_H / 2;

    this.root = scene.add.container(0, 0).setDepth(150).setScrollFactor(0);
    const dim = scene.add
      .rectangle(cx, cy, GAME_WIDTH, GAME_HEIGHT, uiTheme.modalDim, 0.58)
      .setInteractive();
    this.root.add(dim);

    const panel = scene.add.graphics();
    drawRoundedPanel(
      panel,
      panelX,
      panelY,
      PANEL_W,
      PANEL_H,
      18,
      uiTheme.panelFill,
      uiTheme.panelStroke,
    );
    this.root.add(panel);
    this.root.add(
      createUiText(scene, cx, panelY + 32, t('inventory') as string, {
        fontSize: '25px',
        color: uiTheme.textPrimary,
        fontStyle: 'bold',
      }).setOrigin(0.5),
    );
    this.root.add(
      createUiText(scene, cx, panelY + 56, t('appearanceHint') as string, {
        fontSize: '11px',
        color: uiTheme.textSecondary,
      }).setOrigin(0.5),
    );

    const tabs: { id: InventoryTab; label: string; x: number }[] = [
      { id: 'face', label: t('inventoryFace') as string, x: cx - 180 },
      { id: 'head', label: t('inventoryHead') as string, x: cx },
      { id: 'clothes', label: t('inventoryClothes') as string, x: cx + 180 },
    ];
    for (const tab of tabs) {
      const button = createRoundedTextButton(scene, tab.x, panelY + 84, tab.label, () => {
        this.tab = tab.id;
        this.refreshTabs();
        this.renderItems(scene, panelX, panelY);
      }, {
        width: 160,
        minHeight: 46,
        fontSize: 13,
        color: uiTheme.textPrimary,
        panelFill: uiTheme.panelFill,
        panelStroke: uiTheme.panelStrokeSoft,
        depth: 151,
      });
      this.tabButtons.set(tab.id, button);
      this.root.add(button);
    }
    this.refreshTabs();

    this.content = scene.add.container(0, 0);
    this.root.add(this.content);
    this.renderItems(scene, panelX, panelY);

    const close = createRoundedTextButton(scene, cx, panelY + PANEL_H - 36, t('close') as string, () => {
      options.onClose();
      this.destroy();
    }, {
      width: 180,
      minHeight: 42,
      fontSize: 14,
      color: uiTheme.textPrimary,
      panelFill: uiTheme.panelFill,
      panelStroke: uiTheme.panelStrokeSoft,
      depth: 151,
    });
    this.root.add(close);

    dim.on('pointerdown', () => {
      options.onClose();
      this.destroy();
    });
    animateOverlayIn(scene, this.root);
  }

  destroy(): void {
    if (this.root.active) {
      this.root.destroy(true);
    }
  }

  private renderItems(scene: Phaser.Scene, panelX: number, panelY: number): void {
    this.content.removeAll(true);
    const prefixes = TAB_PREFIXES[this.tab];
    const items = this.ownedIds
      .filter((id) => prefixes.some((prefix) => id.startsWith(prefix)))
      .sort((a, b) => {
        const aPrefix = prefixes.findIndex((prefix) => a.startsWith(prefix));
        const bPrefix = prefixes.findIndex((prefix) => b.startsWith(prefix));
        return aPrefix - bPrefix;
      });
    const gridW = COLS * TILE_W + (COLS - 1) * TILE_GAP;
    const startX = panelX + (PANEL_W - gridW) / 2;
    const startY = panelY + 126;

    if (items.length === 0) {
      this.content.add(
        createUiText(scene, GAME_WIDTH / 2, panelY + 265, t('inventoryEmpty') as string, {
          fontSize: '15px',
          color: uiTheme.textSecondary,
        }).setOrigin(0.5),
      );
      return;
    }

    items.forEach((id, index) => {
      const col = index % COLS;
      const row = Math.floor(index / COLS);
      const x = startX + col * (TILE_W + TILE_GAP);
      const y = startY + row * (TILE_H + TILE_GAP);
      const equipped = this.isEquipped(id);

      const tile = scene.add.graphics();
      drawRoundedPanel(
        tile,
        x,
        y,
        TILE_W,
        TILE_H,
        11,
        equipped ? 0x425b3d : uiTheme.panelFillSoft,
        equipped ? uiTheme.accent : uiTheme.panelStrokeSoft,
      );
      this.content.add(tile);

      const icon = scene.add.graphics().setPosition(x + 28, y + TILE_H / 2);
      drawCosmeticIcon(icon, id, 30);
      this.content.add(icon);

      this.content.add(
        createUiText(scene, x + 52, y + TILE_H / 2, this.itemLabel(id), {
          fontSize: '10px',
          color: equipped ? uiTheme.success : uiTheme.textPrimary,
          wordWrap: { width: TILE_W - 58 },
        }).setOrigin(0, 0.5),
      );

      if (equipped) {
        const check = scene.add.graphics().setPosition(x + TILE_W - 12, y + 12);
        drawCheckIcon(check, 12);
        this.content.add(check);
      }

      const hit = scene.add
        .rectangle(x + TILE_W / 2, y + TILE_H / 2, TILE_W, TILE_H, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      wireButtonClick(hit, () => {
        this.current = this.equip(id);
        this.onEquip({ ...this.current });
        this.renderItems(scene, panelX, panelY);
      });
      this.content.add(hit);
    });
  }

  private refreshTabs(): void {
    for (const [id, button] of this.tabButtons) {
      button.setAlpha(id === this.tab ? 1 : 0.58);
      button.setScale(id === this.tab ? 1 : 0.98);
    }
  }

  private equip(id: string): FaceCosmetics {
    const next = { ...this.current };
    const [category, value] = id.split(':');
    if (category === 'eyes' && EYE_OPTIONS.some((option) => option.id === value)) {
      next.eyes = value as FaceCosmetics['eyes'];
    } else if (category === 'mouth' && MOUTH_OPTIONS.some((option) => option.id === value)) {
      next.mouth = value as FaceCosmetics['mouth'];
    } else if (category === 'hair' && HAIR_OPTIONS.some((option) => option.id === value)) {
      next.hair = value as FaceCosmetics['hair'];
    } else if (category === 'color') {
      const index = Number(value);
      if (Number.isInteger(index) && HAIR_COLORS[index] !== undefined) {
        next.hairColor = HAIR_COLORS[index];
      }
    } else if (category === 'outfit' && OUTFIT_OPTIONS.some((option) => option.id === value)) {
      next.outfit = value as FaceCosmetics['outfit'];
    } else if (category === 'shoes' && SHOE_OPTIONS.some((option) => option.id === value)) {
      next.shoes = value as FaceCosmetics['shoes'];
    } else if (
      category === 'accessory' &&
      ACCESSORY_OPTIONS.some((option) => option.id === value)
    ) {
      next.accessory = value as FaceCosmetics['accessory'];
    }
    return next;
  }

  private isEquipped(id: string): boolean {
    const [category, value] = id.split(':');
    if (category === 'color') {
      return id === colorCosmeticId(HAIR_COLORS.indexOf(this.current.hairColor));
    }
    return this.current[category as keyof FaceCosmetics] === value;
  }

  private itemLabel(id: string): string {
    const [category, value] = id.split(':');
    if (category === 'color') {
      return (t('color') as (index: number) => string)(Number(value) + 1);
    }
    const options =
      category === 'eyes'
        ? EYE_OPTIONS
        : category === 'mouth'
          ? MOUTH_OPTIONS
          : category === 'hair'
            ? HAIR_OPTIONS
            : category === 'outfit'
              ? OUTFIT_OPTIONS
              : category === 'shoes'
                ? SHOE_OPTIONS
                : ACCESSORY_OPTIONS;
    const option = options.find((candidate) => candidate.id === value);
    return option ? cosmeticLabel(id, option.label) : id;
  }
}
