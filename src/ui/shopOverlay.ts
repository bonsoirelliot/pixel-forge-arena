import Phaser from 'phaser';

import {
  cosmeticLabel as localizeCosmeticLabel,
  materialName,
  materialStrengthTag,
  materialWeaknessTag,
  t,
} from '@/i18n';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import { getMaterialGameplayTags } from '@/core/materialGameplayTags';
import {
  buyCosmetic,
  buyMaterial,
  buyPotion,
  isCosmeticsTabUnlocked,
  isPotionsTabUnlocked,
  loadProgress,
  markShopTabSeen,
  shouldShowShopTabNew,
  type ProgressState,
} from '@/core/progression';
import { potionLabel, type PotionId } from '@/core/potions';
import {
  getCosmeticShopPrice,
  getMaterialShopPrice,
  getPotionShopPrice,
  listShopCosmetics,
  listShopMaterials,
  listShopPotions,
} from '@/core/shop';
import type { MaterialId } from '@/core/types';
import {
  ACCESSORY_OPTIONS,
  EYE_OPTIONS,
  eyeCosmeticId,
  HAIR_OPTIONS,
  hairCosmeticId,
  MOUTH_OPTIONS,
  mouthCosmeticId,
  OUTFIT_OPTIONS,
  SHOE_OPTIONS,
} from '@/render/faceCosmetics';
import { createMaterialPixel } from '@/render/materialPixel';
import { drawCoinIcon, drawCosmeticIcon } from '@/render/shopIcons';
import { PotionView } from '@/ui/PotionView';
import {
  createCoinPriceButton,
  createOwnedCheckBadge,
  createRoundedTextButton,
  animateOverlayIn,
  drawIconFrame,
  drawRoundedPanel,
  isUiClickTarget,
  type UiButtonContainer,
  uiTheme,
} from '@/render/uiChrome';
import { createUiText } from '@/render/uiText';
import { playShopPurchase } from '@/render/uiSfx';

const TAB_BTN_W = 150;
const TAB_BTN_H = 54;

const PANEL_W = 620;
const PANEL_H = 520;
const ROW_H = 68;
const ICON_SIZE = 44;
const PRICE_BTN_W = 100;
const PRICE_BTN_H = 48;

type ShopTab = 'materials' | 'cosmetics' | 'potions';

export interface ShopOverlayOptions {
  materials: MaterialRegistry;
  initialTab?: ShopTab;
  highlightMaterialId?: MaterialId;
  onClose: () => void;
  onPurchased: (purchase: ShopPurchase) => boolean | void;
}

export interface ShopPurchase {
  kind: 'material' | 'cosmetic' | 'potion';
  id: string;
}

function cosmeticLabel(id: string): string {
  if (id.startsWith('eyes:')) {
    const option = EYE_OPTIONS.find((o) => eyeCosmeticId(o.id) === id);
    return option ? localizeCosmeticLabel(id, option.label) : id;
  }
  if (id.startsWith('mouth:')) {
    const option = MOUTH_OPTIONS.find((o) => mouthCosmeticId(o.id) === id);
    return option ? localizeCosmeticLabel(id, option.label) : id;
  }
  if (id.startsWith('hair:')) {
    const option = HAIR_OPTIONS.find((o) => hairCosmeticId(o.id) === id);
    return option ? localizeCosmeticLabel(id, option.label) : id;
  }
  if (id.startsWith('color:')) {
    const idx = Number(id.split(':')[1]);
    return (t('color') as (index: number) => string)(idx + 1);
  }
  if (id.startsWith('outfit:')) {
    const value = id.split(':')[1];
    const option = OUTFIT_OPTIONS.find((candidate) => candidate.id === value);
    return option ? localizeCosmeticLabel(id, option.label) : id;
  }
  if (id.startsWith('shoes:')) {
    const value = id.split(':')[1];
    const option = SHOE_OPTIONS.find((candidate) => candidate.id === value);
    return option ? localizeCosmeticLabel(id, option.label) : id;
  }
  if (id.startsWith('accessory:')) {
    const value = id.split(':')[1];
    const option = ACCESSORY_OPTIONS.find((candidate) => candidate.id === value);
    return option ? localizeCosmeticLabel(id, option.label) : id;
  }
  return id;
}

export class ShopOverlay {
  private readonly scene: Phaser.Scene;
  private readonly options: ShopOverlayOptions;
  private readonly container: Phaser.GameObjects.Container;
  private readonly scrollContent: Phaser.GameObjects.Container;
  private readonly scrollbar: Phaser.GameObjects.Graphics;
  private progress: ProgressState;
  private tab: ShopTab;
  private readonly tabButtons: Record<ShopTab, UiButtonContainer>;
  private readonly tabNewBadges: Partial<Record<'cosmetics' | 'potions', Phaser.GameObjects.Text>> =
    {};
  private readonly statusHeader: Phaser.GameObjects.Container;
  private coinsAmountText!: Phaser.GameObjects.Text;
  private levelText!: Phaser.GameObjects.Text;

  private listX = 0;
  private listY = 0;
  private listW = 0;
  private listH = 0;
  private scrollY = 0;
  private contentH = 0;
  private maxScroll = 0;
  private wheelHandler?: (
    pointer: Phaser.Input.Pointer,
    _over: Phaser.GameObjects.GameObject[],
    _dx: number,
    dy: number,
  ) => void;
  private dragPointerId = -1;
  private dragStartY = 0;
  private dragStartScroll = 0;
  private pointerDownHandler?: (
    pointer: Phaser.Input.Pointer,
    currentlyOver: Phaser.GameObjects.GameObject[],
  ) => void;
  private pointerUpHandler?: () => void;
  private pointerMoveHandler?: (pointer: Phaser.Input.Pointer) => void;

  constructor(scene: Phaser.Scene, options: ShopOverlayOptions) {
    this.scene = scene;
    this.options = options;
    this.progress = loadProgress();
    this.tab = options.initialTab ?? 'materials';
    this.tabButtons = {} as Record<ShopTab, UiButtonContainer>;
    this.container = scene.add.container(0, 0).setDepth(100);
    this.scrollContent = scene.add.container(0, 0);
    this.scrollbar = scene.add.graphics();
    this.statusHeader = scene.add.container(0, 0);
    this.build();
    animateOverlayIn(scene, this.container);
  }

  destroy(): void {
    if (this.wheelHandler) {
      this.scene.input.off('wheel', this.wheelHandler);
    }
    if (this.pointerDownHandler) {
      this.scene.input.off('pointerdown', this.pointerDownHandler);
    }
    if (this.pointerUpHandler) {
      this.scene.input.off('pointerup', this.pointerUpHandler);
    }
    if (this.pointerMoveHandler) {
      this.scene.input.off('pointermove', this.pointerMoveHandler);
    }
    if (this.container.active) {
      this.container.destroy(true);
    }
  }

  private build(): void {
    const w = this.scene.scale.width;
    const h = this.scene.scale.height;
    const cx = w / 2;
    const cy = h / 2;
    const panelX = cx - PANEL_W / 2;
    const panelY = cy - PANEL_H / 2;

    this.listX = panelX + 12;
    const materialLesson = this.progress.shopTutorialStep === 1;
    this.listY = panelY + (materialLesson ? 174 : 132);
    this.listW = PANEL_W - 36;
    this.listH = PANEL_H - (materialLesson ? 190 : 148);

    const dim = this.scene.add.rectangle(cx, cy, w, h, 0x2a1a12, 0.5);
    dim.setInteractive();
    this.container.add(dim);

    const panel = this.scene.add.graphics();
    drawRoundedPanel(panel, panelX, panelY, PANEL_W, PANEL_H, 16, uiTheme.panelFill, uiTheme.panelStroke);
    this.container.add(panel);

    const maskShape = this.scene.add.graphics();
    maskShape.fillStyle(0xffffff);
    maskShape.fillRect(this.listX, this.listY, this.listW, this.listH);
    maskShape.setVisible(false);
    this.scrollContent.setMask(maskShape.createGeometryMask());
    this.container.add(maskShape);
    this.container.add(this.scrollContent);
    this.container.add(this.scrollbar);

    this.container.add(
      createUiText(this.scene, cx, panelY + 28, t('shop') as string, {
        fontSize: '22px',
        color: uiTheme.textPrimary,
      }).setOrigin(0.5),
    );

    this.coinsAmountText = createUiText(this.scene, 0, 0, '', {
      fontSize: '14px',
      color: uiTheme.textSecondary,
    }).setOrigin(0, 0.5);
    const coinIcon = this.scene.add.graphics();
    drawCoinIcon(coinIcon, 12);
    this.levelText = createUiText(this.scene, 0, 0, '', {
      fontSize: '14px',
      color: uiTheme.textSecondary,
    }).setOrigin(0, 0.5);
    this.statusHeader.add([this.coinsAmountText, coinIcon, this.levelText]);
    this.statusHeader.setPosition(cx, panelY + 54);
    this.container.add(this.statusHeader);

    const tabY = panelY + 88;
    this.tabButtons.materials = createRoundedTextButton(
      this.scene,
      cx - 85,
      tabY,
      t('materials') as string,
      () => this.switchTab('materials'),
      {
        width: TAB_BTN_W,
        minHeight: TAB_BTN_H,
        fontSize: 13,
        color: uiTheme.textPrimary,
        panelFill: uiTheme.panelFill,
        panelStroke: uiTheme.panelStrokeSoft,
        depth: 102,
      },
    );
    this.tabButtons.cosmetics = createRoundedTextButton(
      this.scene,
      cx + 85,
      tabY,
      t('cosmetics') as string,
      () => this.switchTab('cosmetics'),
      {
        width: TAB_BTN_W,
        minHeight: TAB_BTN_H,
        fontSize: 13,
        color: uiTheme.textPrimary,
        panelFill: uiTheme.panelFill,
        panelStroke: uiTheme.panelStrokeSoft,
        depth: 102,
      },
    );
    this.tabButtons.potions = createRoundedTextButton(
      this.scene,
      cx + 170,
      tabY,
      t('potions') as string,
      () => this.switchTab('potions'),
      {
        width: TAB_BTN_W,
        minHeight: TAB_BTN_H,
        fontSize: 13,
        color: uiTheme.textPrimary,
        panelFill: uiTheme.panelFill,
        panelStroke: uiTheme.panelStrokeSoft,
        depth: 102,
      },
    );
    this.container.add(this.tabButtons.materials);
    this.container.add(this.tabButtons.cosmetics);
    this.tabButtons.potions.setVisible(false);
    this.tabButtons.potions.setButtonInteractive(false);

    if (!isCosmeticsTabUnlocked(this.progress)) {
      this.tabButtons.cosmetics.setAlpha(0.45);
      this.tabButtons.cosmetics.setButtonInteractive(false);
    }
    this.updateTabHighlight();

    for (const shopTab of ['cosmetics', 'potions'] as const) {
      const badge = createUiText(this.scene, 0, 0, 'NEW', {
        fontSize: '9px',
        color: '#fde047',
      }).setOrigin(0.5);
      badge.setDepth(104);
      badge.setVisible(false);
      this.tabNewBadges[shopTab] = badge;
      this.container.add(badge);
    }
    this.layoutTabNewBadges(tabY);
    this.updateTabNewBadges();

    const closeBtn = createRoundedTextButton(
      this.scene,
      panelX + PANEL_W - 38,
      panelY + 28,
      '✕',
      () => this.options.onClose(),
      {
        width: 46,
        minHeight: 44,
        fontSize: 16,
        color: uiTheme.textPrimary,
        panelFill: uiTheme.panelFill,
        panelStroke: uiTheme.panelStrokeSoft,
        depth: 102,
      },
    );
    this.container.add(closeBtn);

    if (materialLesson) {
      const lesson = this.scene.add.graphics();
      drawRoundedPanel(
        lesson,
        panelX + 24,
        panelY + 124,
        PANEL_W - 48,
        38,
        10,
        0x263657,
        uiTheme.accent,
      );
      const lessonText = createUiText(
        this.scene,
        cx,
        panelY + 143,
        `${(t('tutorialStep') as (step: number, total: number) => string)(1, 3)}  ·  ${t('shopTutorialBuyCopper') as string}`,
        { fontSize: '13px', color: '#ffffff', fontStyle: 'bold' },
      ).setOrigin(0.5);
      this.container.add([lesson, lessonText]);
    }

    this.pointerUpHandler = () => {
      this.dragPointerId = -1;
    };
    this.scene.input.on('pointerup', this.pointerUpHandler);
    this.pointerDownHandler = (pointer, currentlyOver) => {
      if (!this.pointerInList(pointer)) {
        return;
      }
      if (currentlyOver.some((go) => isUiClickTarget(go))) {
        return;
      }
      this.dragPointerId = pointer.id;
      this.dragStartY = pointer.y;
      this.dragStartScroll = this.scrollY;
    };
    this.scene.input.on('pointerdown', this.pointerDownHandler);
    this.pointerMoveHandler = (pointer: Phaser.Input.Pointer) => {
      if (pointer.id !== this.dragPointerId || !pointer.isDown) {
        return;
      }
      this.setScroll(this.dragStartScroll - (pointer.y - this.dragStartY));
    };
    this.scene.input.on('pointermove', this.pointerMoveHandler);

    this.wheelHandler = (pointer, _over, _dx, dy) => {
      if (!this.pointerInList(pointer)) {
        return;
      }
      this.setScroll(this.scrollY + dy * 0.45);
    };
    this.scene.input.on('wheel', this.wheelHandler);

    if (this.tab === 'cosmetics' || this.tab === 'potions') {
      this.progress = markShopTabSeen(this.tab);
    }
    this.updateTabNewBadges();
    this.refreshList();
  }

  private pointerInList(pointer: Phaser.Input.Pointer): boolean {
    return (
      pointer.x >= this.listX &&
      pointer.x <= this.listX + this.listW &&
      pointer.y >= this.listY &&
      pointer.y <= this.listY + this.listH
    );
  }

  private setScroll(value: number): void {
    this.scrollY = Phaser.Math.Clamp(value, 0, this.maxScroll);
    this.scrollContent.setPosition(this.listX, this.listY - this.scrollY);
    this.drawScrollbar();
  }

  private drawScrollbar(): void {
    this.scrollbar.clear();
    if (this.maxScroll <= 0) {
      return;
    }
    const trackX = this.listX + this.listW + 6;
    const thumbH = Math.max(28, (this.listH / this.contentH) * this.listH);
    const thumbY = this.listY + (this.scrollY / this.maxScroll) * (this.listH - thumbH);

    this.scrollbar.fillStyle(0x000000, 0.08);
    this.scrollbar.fillRoundedRect(trackX, this.listY, 8, this.listH, 4);
    this.scrollbar.fillStyle(uiTheme.panelStrokeSoft, 0.95);
    this.scrollbar.fillRoundedRect(trackX + 1, thumbY, 6, thumbH, 3);
  }

  private layoutTabNewBadges(tabY: number): void {
    const offsets: Record<'cosmetics' | 'potions', number> = {
      cosmetics: 85,
      potions: 170,
    };
    const cx = this.scene.scale.width / 2;
    for (const shopTab of ['cosmetics', 'potions'] as const) {
      this.tabNewBadges[shopTab]?.setPosition(
        cx + offsets[shopTab] + TAB_BTN_W / 2 - 14,
        tabY - TAB_BTN_H / 2 + 6,
      );
    }
  }

  private updateTabNewBadges(): void {
    for (const shopTab of ['cosmetics', 'potions'] as const) {
      const badge = this.tabNewBadges[shopTab];
      if (!badge) {
        continue;
      }
      if (shopTab === 'potions') {
        badge.setVisible(false);
        continue;
      }
      const show = shouldShowShopTabNew(this.progress, shopTab);
      badge.setVisible(show);
      if (show) {
        badge.setColor('#fde047');
      }
    }
  }

  private styleTabButton(btn: UiButtonContainer, active: boolean): void {
    // Button chrome may contain a shadow and an optional glow. Do not rely on
    // child indexes: visual polish can add layers without changing semantics.
    const graphics = btn.list.filter(
      (child): child is Phaser.GameObjects.Graphics => child instanceof Phaser.GameObjects.Graphics,
    );
    const bg = graphics.at(-1);
    const text = btn.list.find(
      (child): child is Phaser.GameObjects.Text => child instanceof Phaser.GameObjects.Text,
    );
    if (!bg || !text) {
      return;
    }
    bg.clear();
    drawRoundedPanel(
      bg,
      -TAB_BTN_W / 2,
      -TAB_BTN_H / 2,
      TAB_BTN_W,
      TAB_BTN_H,
      10,
      active ? uiTheme.accent : uiTheme.panelFill,
      active ? uiTheme.accentStroke : uiTheme.panelStrokeSoft,
    );
    text.setColor(active ? uiTheme.textOnAccent : uiTheme.textPrimary);
    text.setAlpha(1);
  }

  private updateTabHighlight(): void {
    (['materials', 'cosmetics', 'potions'] as ShopTab[]).forEach((id) => {
      this.styleTabButton(this.tabButtons[id], id === this.tab);
    });
    this.updateTabNewBadges();
  }

  private onPurchaseSuccess(purchase: ShopPurchase): void {
    playShopPurchase();
    const overlayClosed = this.options.onPurchased(purchase);
    if (overlayClosed) {
      return;
    }
    this.refreshList();
  }

  private switchTab(tab: ShopTab): void {
    if (tab === 'cosmetics' && !isCosmeticsTabUnlocked(this.progress)) {
      return;
    }
    if (tab === 'potions' && !isPotionsTabUnlocked(this.progress)) {
      return;
    }
    this.tab = tab;
    this.scrollY = 0;
    if (tab === 'cosmetics' || tab === 'potions') {
      this.progress = markShopTabSeen(tab);
    }
    this.updateTabHighlight();
    this.refreshList();
  }

  private layoutStatusHeader(): void {
    const coinIcon = this.statusHeader.list[1] as Phaser.GameObjects.Graphics;
    const coinSize = 12;
    const gap = 5;
    const totalW = this.coinsAmountText.width + gap + coinSize + gap + this.levelText.width;
    let x = -totalW / 2;

    this.coinsAmountText.setPosition(x, 0);
    x += this.coinsAmountText.width + gap;
    coinIcon.setPosition(x + coinSize / 2, 0);
    x += coinSize + gap;
    this.levelText.setPosition(x, 0);
  }

  private refreshStatusHeader(): void {
    this.coinsAmountText.setText(`${this.progress.coins}`);
    this.levelText.setText(t('coinUnit') as string);
    this.layoutStatusHeader();
  }

  private refreshTabUnlocks(): void {
    if (isCosmeticsTabUnlocked(this.progress)) {
      this.tabButtons.cosmetics.setAlpha(1);
      this.tabButtons.cosmetics.setButtonInteractive(true);
    }
    this.tabButtons.potions.setButtonInteractive(false);
  }

  private refreshList(): void {
    this.progress = loadProgress();
    this.refreshStatusHeader();
    this.refreshTabUnlocks();
    this.updateTabNewBadges();
    this.scrollContent.removeAll(true);
    this.scrollContent.setPosition(this.listX, this.listY - this.scrollY);

    const items =
      this.tab === 'materials'
        ? listShopMaterials()
        : this.tab === 'cosmetics'
          ? listShopCosmetics()
          : listShopPotions();

    this.contentH = items.length * ROW_H;
    this.maxScroll = Math.max(0, this.contentH - this.listH);
    if (this.tab === 'materials' && this.options.highlightMaterialId) {
      const highlightedIndex = items.indexOf(this.options.highlightMaterialId);
      if (highlightedIndex >= 0) {
        const highlightedCenter = highlightedIndex * ROW_H + ROW_H / 2;
        this.scrollY = Phaser.Math.Clamp(
          highlightedCenter - this.listH / 2,
          0,
          this.maxScroll,
        );
        this.scrollContent.setPosition(this.listX, this.listY - this.scrollY);
      }
    }

    const rowLeft = 8;
    const rowCenterY = (index: number): number => ROW_H / 2 + index * ROW_H;

    items.forEach((id, index) => {
      const y = rowCenterY(index);
      if (this.tab === 'materials') {
        this.addMaterialRow(id as MaterialId, rowLeft, y);
      } else if (this.tab === 'cosmetics') {
        this.addCosmeticRow(id, rowLeft, y);
      } else {
        this.addPotionRow(id as PotionId, rowLeft, y);
      }
    });

    this.drawScrollbar();
  }

  private addRowIconMaterial(id: MaterialId, x: number, y: number): void {
    const swatch = createMaterialPixel(
      this.scene,
      this.options.materials,
      id,
      x + ICON_SIZE / 2,
      y,
      ICON_SIZE,
      false,
    );
    this.scrollContent.add(swatch);
  }

  private addRowIconGraphics(
    draw: (g: Phaser.GameObjects.Graphics) => void,
    x: number,
    y: number,
  ): void {
    const frame = this.scene.add.graphics();
    drawIconFrame(frame, x, y, ICON_SIZE);
    const icon = this.scene.add.graphics();
    icon.setPosition(x + ICON_SIZE / 2, y);
    draw(icon);
    this.scrollContent.add(frame);
    this.scrollContent.add(icon);
  }

  private rowActionX(rowLeft: number): number {
    return rowLeft + this.listW - 58;
  }

  private addMaterialRow(id: MaterialId, rowLeft: number, y: number): void {
    const owned = this.progress.ownedMaterials.includes(id);
    const price = getMaterialShopPrice(id);
    const material = this.options.materials.getById(id);
    const name = materialName(id, material?.name ?? id);
    const tags = getMaterialGameplayTags(this.options.materials, id);
    const highlighted = this.options.highlightMaterialId === id && !owned;

    if (highlighted) {
      const glow = this.scene.add.graphics();
      glow.fillStyle(uiTheme.accent, 0.18);
      glow.fillRoundedRect(rowLeft - 4, y - ROW_H / 2 + 4, this.listW - 8, ROW_H - 8, 10);
      glow.lineStyle(2, uiTheme.accent, 0.85);
      glow.strokeRoundedRect(rowLeft - 4, y - ROW_H / 2 + 4, this.listW - 8, ROW_H - 8, 10);
      this.scrollContent.add(glow);
      this.scene.tweens.add({
        targets: glow,
        alpha: 0.45,
        duration: 520,
        yoyo: true,
        repeat: -1,
      });
    }

    this.addRowIconMaterial(id, rowLeft, y);

    const labelX = rowLeft + ICON_SIZE + 12;
    const label = createUiText(this.scene, labelX, y - 11, name, {
      fontSize: '15px',
      color: owned ? uiTheme.success : uiTheme.textPrimary,
    }).setOrigin(0, 0.5);
    this.scrollContent.add(label);

    const strengthLabel = createUiText(
      this.scene,
      labelX,
      y + 9,
      materialStrengthTag(tags.strength),
      { fontSize: '11px', color: uiTheme.textSecondary },
    ).setOrigin(0, 0.5);
    this.scrollContent.add(strengthLabel);

    if (tags.weakness) {
      const weaknessLabel = createUiText(
        this.scene,
        labelX + strengthLabel.width + 10,
        y + 9,
        `⚠ ${materialWeaknessTag(tags.weakness)}`,
        { fontSize: '11px', color: '#f6b36b' },
      ).setOrigin(0, 0.5);
      this.scrollContent.add(weaknessLabel);
    }

    if (owned) {
      this.scrollContent.add(
        createOwnedCheckBadge(this.scene, this.rowActionX(rowLeft), y, {
          width: PRICE_BTN_W,
          minHeight: PRICE_BTN_H,
        }),
      );
      return;
    }

    const affordable = this.progress.coins >= price;
    const btn = createCoinPriceButton(
      this.scene,
      this.rowActionX(rowLeft),
      y,
      price,
      () => {
        const result = buyMaterial(id);
        if (result) {
          this.progress = result;
          this.onPurchaseSuccess({ kind: 'material', id });
        }
      },
      {
        affordable,
        width: PRICE_BTN_W,
        minHeight: PRICE_BTN_H,
        depth: 103,
      },
    );
    this.scrollContent.add(btn);
  }

  private addCosmeticRow(id: string, rowLeft: number, y: number): void {
    const owned = this.progress.ownedCosmetics.includes(id);
    const price = getCosmeticShopPrice(id) ?? 0;

    this.addRowIconGraphics((g) => drawCosmeticIcon(g, id, 30), rowLeft, y);

    const label = createUiText(this.scene, rowLeft + ICON_SIZE + 12, y, cosmeticLabel(id), {
      fontSize: '15px',
      color: owned ? uiTheme.success : uiTheme.textPrimary,
    }).setOrigin(0, 0.5);
    this.scrollContent.add(label);

    if (owned) {
      this.scrollContent.add(
        createOwnedCheckBadge(this.scene, this.rowActionX(rowLeft), y, {
          width: PRICE_BTN_W,
          minHeight: PRICE_BTN_H,
        }),
      );
      return;
    }

    const affordable = this.progress.coins >= price;
    const btn = createCoinPriceButton(
      this.scene,
      this.rowActionX(rowLeft),
      y,
      price,
      () => {
        const result = buyCosmetic(id);
        if (result) {
          this.progress = result;
          this.onPurchaseSuccess({ kind: 'cosmetic', id });
        }
      },
      {
        affordable,
        width: PRICE_BTN_W,
        minHeight: PRICE_BTN_H,
        depth: 103,
      },
    );
    this.scrollContent.add(btn);
  }

  private addPotionRow(id: PotionId, rowLeft: number, y: number): void {
    const owned = this.progress.ownedPotions[id] ?? 0;
    const price = getPotionShopPrice(id);

    this.scrollContent.add(PotionView.createShopIcon(this.scene, rowLeft, y, id, ICON_SIZE));

    const label = createUiText(
      this.scene,
      rowLeft + ICON_SIZE + 12,
      y,
      `${potionLabel(id)}${owned > 0 ? ` ×${owned}` : ''}`,
      {
        fontSize: '15px',
        color: uiTheme.textPrimary,
      },
    ).setOrigin(0, 0.5);
    this.scrollContent.add(label);

    const affordable = this.progress.coins >= price;
    const btn = createCoinPriceButton(
      this.scene,
      this.rowActionX(rowLeft),
      y,
      price,
      () => {
        const result = buyPotion(id);
        if (result) {
          this.progress = result;
          this.onPurchaseSuccess({ kind: 'potion', id });
        }
      },
      {
        affordable,
        width: PRICE_BTN_W,
        minHeight: PRICE_BTN_H,
        depth: 103,
      },
    );
    this.scrollContent.add(btn);
  }
}
