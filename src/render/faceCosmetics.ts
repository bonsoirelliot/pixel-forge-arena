import Phaser from 'phaser';

import { gridCellToWorld } from '@/core/destruction/gridCoordinates';
import type { PixelGrid, Vector2 } from '@/core/types';

export type EyeStyle = 'dots' | 'round' | 'angry' | 'sleepy';
export type MouthStyle = 'smile' | 'neutral' | 'grin' | 'frown';
export type HairStyle = 'none' | 'spiky' | 'bowl' | 'mohawk' | 'horns';
export type OutfitStyle = 'none' | 'tshirt' | 'armor' | 'cape';
export type ShoeStyle = 'none' | 'sneakers' | 'boots';
export type AccessoryStyle = 'none' | 'glasses' | 'eyepatch' | 'crown';

export interface FaceCosmetics {
  eyes: EyeStyle;
  mouth: MouthStyle;
  hair: HairStyle;
  hairColor: number;
  outfit: OutfitStyle;
  shoes: ShoeStyle;
  accessory: AccessoryStyle;
}

export interface FaceBox {
  /** Top-left of the head area and its size, in the graphics' coordinate space. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Neck pivot in the canonical 12×14 forge grid (matches ForgeFighterRig). */
export const FACE_NECK_PIVOT = { x: 5.5, y: 4 } as const;

/** Face paint region in the canonical forge grid — cells x∈[4,8), y∈[0,3). */
export const FACE_GRID_BOX = {
  left: 4,
  top: 0,
  widthCells: 4,
  heightCells: 3,
} as const;

/** Face box in head-local pixels (same math as ForgeFighterRig.headFaceBox). */
export function headFaceBoxLocal(cellSize: number): FaceBox {
  return {
    x: (FACE_GRID_BOX.left - FACE_NECK_PIVOT.x) * cellSize,
    y: (FACE_GRID_BOX.top - FACE_NECK_PIVOT.y) * cellSize,
    w: FACE_GRID_BOX.widthCells * cellSize,
    h: FACE_GRID_BOX.heightCells * cellSize,
  };
}

/** World-space face box aligned to the forge head region. */
export function computeHeadFaceBoxWorld(
  grid: PixelGrid,
  body: MatterJS.BodyType,
  centerOfMass: Vector2,
  pixelSize: number,
): FaceBox | null {
  const { left, top, widthCells, heightCells } = FACE_GRID_BOX;
  let found = false;

  for (let y = top; y < top + heightCells; y += 1) {
    for (let x = left; x < left + widthCells; x += 1) {
      if (grid[y]?.[x]) {
        found = true;
        break;
      }
    }
    if (found) {
      break;
    }
  }

  if (!found) {
    return null;
  }

  const half = pixelSize / 2;
  const topLeft = gridCellToWorld(body, centerOfMass, pixelSize, left, top);
  const bottomRight = gridCellToWorld(
    body,
    centerOfMass,
    pixelSize,
    left + widthCells - 1,
    top + heightCells - 1,
  );

  return {
    x: topLeft.x - half,
    y: topLeft.y - half,
    w: bottomRight.x - topLeft.x + pixelSize,
    h: bottomRight.y - topLeft.y + pixelSize,
  };
}

export const EYE_OPTIONS: { id: EyeStyle; label: string }[] = [
  { id: 'dots', label: 'Точки' },
  { id: 'round', label: 'Круглые' },
  { id: 'angry', label: 'Злые' },
  { id: 'sleepy', label: 'Сонные' },
];

export const MOUTH_OPTIONS: { id: MouthStyle; label: string }[] = [
  { id: 'smile', label: 'Улыбка' },
  { id: 'neutral', label: 'Спокойный' },
  { id: 'grin', label: 'Оскал' },
  { id: 'frown', label: 'Хмурый' },
];

export const HAIR_OPTIONS: { id: HairStyle; label: string }[] = [
  { id: 'none', label: 'Без волос' },
  { id: 'spiky', label: 'Ёжик' },
  { id: 'bowl', label: 'Шапка' },
  { id: 'mohawk', label: 'Ирокез' },
  { id: 'horns', label: 'Рога' },
];

export const OUTFIT_OPTIONS: { id: OutfitStyle; label: string }[] = [
  { id: 'none', label: 'Без одежды' },
  { id: 'tshirt', label: 'Футболка' },
  { id: 'armor', label: 'Доспех' },
  { id: 'cape', label: 'Плащ' },
];

export const SHOE_OPTIONS: { id: ShoeStyle; label: string }[] = [
  { id: 'none', label: 'Босиком' },
  { id: 'sneakers', label: 'Кеды' },
  { id: 'boots', label: 'Сапоги' },
];

export const ACCESSORY_OPTIONS: { id: AccessoryStyle; label: string }[] = [
  { id: 'none', label: 'Без аксессуара' },
  { id: 'glasses', label: 'Очки' },
  { id: 'eyepatch', label: 'Пиратская повязка' },
  { id: 'crown', label: 'Корона' },
];

export const HAIR_COLORS: number[] = [
  0x3b2a1a, 0x6b4226, 0xb5651d, 0xd9a441, 0xe8e8e8, 0x8b1a1a, 0x2e6b4f, 0x5566c9,
];

export const STARTER_COSMETIC_IDS = [
  'eyes:dots',
  'mouth:smile',
  'hair:spiky',
  'color:0',
  'outfit:none',
  'shoes:none',
  'accessory:none',
];

export type CosmeticCategory =
  | 'eyes'
  | 'mouth'
  | 'hair'
  | 'color'
  | 'outfit'
  | 'shoes'
  | 'accessory';

export function cosmeticId(category: CosmeticCategory, value: string | number): string {
  return `${category}:${value}`;
}

export function eyeCosmeticId(id: EyeStyle): string {
  return cosmeticId('eyes', id);
}

export function mouthCosmeticId(id: MouthStyle): string {
  return cosmeticId('mouth', id);
}

export function hairCosmeticId(id: HairStyle): string {
  return cosmeticId('hair', id);
}

export function colorCosmeticId(index: number): string {
  return cosmeticId('color', index);
}

export function isCosmeticOwned(owned: string[], category: CosmeticCategory, value: string | number): boolean {
  return owned.includes(cosmeticId(category, value));
}

export function firstOwnedOption<T extends string>(
  owned: string[],
  category: Exclude<CosmeticCategory, 'color'>,
  options: { id: T }[],
  fallback: T,
): T {
  if (owned.includes(cosmeticId(category, fallback))) {
    return fallback;
  }
  const match = options.find((o) => owned.includes(cosmeticId(category, o.id)));
  return match?.id ?? fallback;
}

export function firstOwnedColor(owned: string[]): number {
  for (let i = 0; i < HAIR_COLORS.length; i += 1) {
    if (owned.includes(colorCosmeticId(i))) {
      return HAIR_COLORS[i];
    }
  }
  return HAIR_COLORS[0];
}

export function createDefaultCosmetics(): FaceCosmetics {
  return {
    eyes: 'dots',
    mouth: 'smile',
    hair: 'spiky',
    hairColor: HAIR_COLORS[0],
    outfit: 'none',
    shoes: 'none',
    accessory: 'none',
  };
}

const EYE_DARK = 0x241a12;
const EYE_WHITE = 0xf7f1e4;

/** Draw a face (hair + eyes + mouth) into a Graphics, clearing it first. */
export function drawFace(
  g: Phaser.GameObjects.Graphics,
  box: FaceBox,
  cosmetics: FaceCosmetics,
): void {
  g.clear();
  drawHair(g, box, cosmetics.hair, cosmetics.hairColor);
  drawEyes(g, box, cosmetics.eyes);
  drawMouth(g, box, cosmetics.mouth);
  drawAccessory(g, box, cosmetics.accessory);
}

/** Draw non-stat clothing over the canonical 12×14 fighter grid. */
export function drawWearables(
  g: Phaser.GameObjects.Graphics,
  originX: number,
  originY: number,
  cellSize: number,
  cosmetics: FaceCosmetics,
): void {
  g.clear();
  const torsoX = originX + 4 * cellSize;
  const torsoY = originY + 4 * cellSize;
  const torsoW = 4 * cellSize;
  const torsoH = 5 * cellSize;
  const outline = Math.max(1.5, cellSize * 0.09);

  if (cosmetics.outfit === 'tshirt') {
    g.fillStyle(0x3f78c5, 0.7);
    g.fillRoundedRect(torsoX, torsoY + cellSize * 0.25, torsoW, torsoH - cellSize * 0.35, cellSize * 0.24);
    g.fillRoundedRect(originX + 2.25 * cellSize, torsoY + cellSize * 0.3, 1.75 * cellSize, 1.55 * cellSize, cellSize * 0.2);
    g.fillRoundedRect(originX + 8 * cellSize, torsoY + cellSize * 0.3, 1.75 * cellSize, 1.55 * cellSize, cellSize * 0.2);
    g.lineStyle(outline, 0x203e71, 0.9);
    g.strokeRoundedRect(torsoX, torsoY + cellSize * 0.25, torsoW, torsoH - cellSize * 0.35, cellSize * 0.24);
    g.lineStyle(outline, 0xddeaff, 0.95);
    g.beginPath();
    g.arc(torsoX + torsoW / 2, torsoY + cellSize * 0.18, cellSize * 0.62, 0.12, Math.PI - 0.12);
    g.strokePath();
    g.lineBetween(torsoX + cellSize * 0.45, torsoY + torsoH - cellSize * 0.55, torsoX + torsoW - cellSize * 0.45, torsoY + torsoH - cellSize * 0.55);
  } else if (cosmetics.outfit === 'armor') {
    g.fillStyle(0x647184, 0.76);
    g.fillRoundedRect(torsoX + cellSize * 0.16, torsoY + cellSize * 0.2, torsoW - cellSize * 0.32, torsoH - cellSize * 0.25, cellSize * 0.24);
    g.fillStyle(0x7d8999, 0.9);
    g.fillRoundedRect(originX + 2.05 * cellSize, torsoY + cellSize * 0.05, 2.25 * cellSize, 1.45 * cellSize, cellSize * 0.38);
    g.fillRoundedRect(originX + 7.7 * cellSize, torsoY + cellSize * 0.05, 2.25 * cellSize, 1.45 * cellSize, cellSize * 0.38);
    g.lineStyle(outline, 0x303949, 0.95);
    g.strokeRoundedRect(torsoX + cellSize * 0.16, torsoY + cellSize * 0.2, torsoW - cellSize * 0.32, torsoH - cellSize * 0.25, cellSize * 0.24);
    g.lineStyle(outline, 0xd9e1eb, 0.95);
    g.lineBetween(torsoX + torsoW / 2, torsoY + cellSize * 0.45, torsoX + torsoW / 2, torsoY + torsoH - cellSize * 0.45);
    g.lineBetween(torsoX + cellSize * 0.45, torsoY + cellSize * 1.55, torsoX + torsoW - cellSize * 0.45, torsoY + cellSize * 1.55);
    g.fillStyle(0xf0c76a, 1);
    for (const px of [torsoX + cellSize * 0.42, torsoX + torsoW - cellSize * 0.42]) {
      g.fillCircle(px, torsoY + cellSize * 0.62, cellSize * 0.11);
      g.fillCircle(px, torsoY + torsoH - cellSize * 0.55, cellSize * 0.11);
    }
  } else if (cosmetics.outfit === 'cape') {
    g.fillStyle(0x9e3148, 0.82);
    g.fillTriangle(torsoX - cellSize * 0.55, torsoY + cellSize * 0.35, torsoX + cellSize * 0.55, torsoY + cellSize * 0.55, torsoX - cellSize * 0.18, torsoY + torsoH + cellSize * 1.15);
    g.fillTriangle(torsoX + torsoW + cellSize * 0.55, torsoY + cellSize * 0.35, torsoX + torsoW - cellSize * 0.55, torsoY + cellSize * 0.55, torsoX + torsoW + cellSize * 0.18, torsoY + torsoH + cellSize * 1.15);
    g.lineStyle(outline, 0x5d1d30, 1);
    g.lineBetween(torsoX - cellSize * 0.55, torsoY + cellSize * 0.35, torsoX - cellSize * 0.18, torsoY + torsoH + cellSize * 1.15);
    g.lineBetween(torsoX + torsoW + cellSize * 0.55, torsoY + cellSize * 0.35, torsoX + torsoW + cellSize * 0.18, torsoY + torsoH + cellSize * 1.15);
    g.lineStyle(outline, 0xefbd62, 1);
    g.lineBetween(torsoX + cellSize * 0.2, torsoY + cellSize * 0.35, torsoX + torsoW - cellSize * 0.2, torsoY + cellSize * 0.35);
    g.fillStyle(0xf1c75b, 1);
    g.fillCircle(torsoX + cellSize * 0.2, torsoY + cellSize * 0.35, cellSize * 0.16);
    g.fillCircle(torsoX + torsoW - cellSize * 0.2, torsoY + cellSize * 0.35, cellSize * 0.16);
  }

  const shoeY = originY + 12 * cellSize;
  if (cosmetics.shoes === 'sneakers') {
    g.fillStyle(0xf5f1e8, 0.9);
    g.fillRoundedRect(originX + 4 * cellSize, shoeY + cellSize, 2 * cellSize, cellSize, cellSize * 0.2);
    g.fillRoundedRect(originX + 6 * cellSize, shoeY + cellSize, 2 * cellSize, cellSize, cellSize * 0.2);
    g.lineStyle(outline, 0x344966, 1);
    g.strokeRoundedRect(originX + 4 * cellSize, shoeY + cellSize, 2 * cellSize, cellSize, cellSize * 0.2);
    g.strokeRoundedRect(originX + 6 * cellSize, shoeY + cellSize, 2 * cellSize, cellSize, cellSize * 0.2);
    g.lineStyle(outline, 0xd84e43, 1);
    g.lineBetween(originX + 4 * cellSize, shoeY + cellSize * 1.65, originX + 6 * cellSize, shoeY + cellSize * 1.65);
    g.lineBetween(originX + 6 * cellSize, shoeY + cellSize * 1.65, originX + 8 * cellSize, shoeY + cellSize * 1.65);
  } else if (cosmetics.shoes === 'boots') {
    g.fillStyle(0x4a2e1f, 0.88);
    g.fillRoundedRect(originX + 4 * cellSize, shoeY, 2 * cellSize, 2 * cellSize, cellSize * 0.18);
    g.fillRoundedRect(originX + 6 * cellSize, shoeY, 2 * cellSize, 2 * cellSize, cellSize * 0.18);
    g.fillStyle(0xc58b45, 1);
    g.fillRect(originX + 4 * cellSize, shoeY + cellSize * 0.75, 4 * cellSize, cellSize * 0.16);
    g.lineStyle(outline, 0x26170f, 1);
    g.lineBetween(originX + 6 * cellSize, shoeY + cellSize * 0.1, originX + 6 * cellSize, shoeY + cellSize * 1.9);
  }
}

function drawAccessory(g: Phaser.GameObjects.Graphics, box: FaceBox, style: AccessoryStyle): void {
  const cx = box.x + box.w / 2;
  const eyeY = box.y + box.h * 0.44;
  if (style === 'glasses') {
    g.fillStyle(0x9fd8e8, 0.2);
    g.fillCircle(box.x + box.w * 0.32, eyeY, box.h * 0.16);
    g.fillCircle(box.x + box.w * 0.68, eyeY, box.h * 0.16);
    g.lineStyle(Math.max(2, box.h * 0.055), 0x172033, 1);
    g.strokeCircle(box.x + box.w * 0.32, eyeY, box.h * 0.16);
    g.strokeCircle(box.x + box.w * 0.68, eyeY, box.h * 0.16);
    g.lineBetween(box.x + box.w * 0.43, eyeY, box.x + box.w * 0.57, eyeY);
  } else if (style === 'eyepatch') {
    g.fillStyle(0x1b1820, 0.96);
    g.fillCircle(box.x + box.w * 0.68, eyeY, box.h * 0.16);
    g.lineStyle(Math.max(2, box.h * 0.045), 0x1b1820, 1);
    g.lineBetween(box.x + box.w * 0.1, box.y + box.h * 0.2, box.x + box.w * 0.9, eyeY);
  } else if (style === 'crown') {
    const y = box.y - box.h * 0.12;
    const points = [
      new Phaser.Geom.Point(cx - box.w * 0.38, y + box.h * 0.24),
      new Phaser.Geom.Point(cx - box.w * 0.3, y - box.h * 0.02),
      new Phaser.Geom.Point(cx - box.w * 0.12, y + box.h * 0.15),
      new Phaser.Geom.Point(cx, y - box.h * 0.12),
      new Phaser.Geom.Point(cx + box.w * 0.12, y + box.h * 0.15),
      new Phaser.Geom.Point(cx + box.w * 0.3, y - box.h * 0.02),
      new Phaser.Geom.Point(cx + box.w * 0.38, y + box.h * 0.24),
    ];
    g.fillStyle(0xf2c94c, 1);
    g.fillPoints(points, true);
    g.lineStyle(Math.max(1.5, box.h * 0.045), 0x8b5d16, 1);
    g.strokePoints(points, true);
    g.fillStyle(0xd94d55, 1);
    g.fillCircle(cx, y + box.h * 0.13, box.h * 0.045);
  }
}

function drawEyes(g: Phaser.GameObjects.Graphics, box: FaceBox, style: EyeStyle): void {
  const leftX = box.x + box.w * 0.32;
  const rightX = box.x + box.w * 0.68;
  const eyeY = box.y + box.h * 0.44;
  const r = Math.max(2, box.h * 0.11);

  const eye = (cx: number): void => {
    switch (style) {
      case 'dots':
        g.fillStyle(EYE_DARK, 1);
        g.fillCircle(cx, eyeY, r);
        break;
      case 'round':
        g.fillStyle(EYE_WHITE, 1);
        g.fillCircle(cx, eyeY, r * 1.4);
        g.fillStyle(EYE_DARK, 1);
        g.fillCircle(cx, eyeY, r * 0.7);
        break;
      case 'angry':
        g.fillStyle(EYE_DARK, 1);
        g.fillCircle(cx, eyeY, r);
        break;
      case 'sleepy':
        g.lineStyle(Math.max(2, r * 0.8), EYE_DARK, 1);
        g.lineBetween(cx - r, eyeY, cx + r, eyeY);
        break;
    }
  };

  eye(leftX);
  eye(rightX);

  if (style === 'angry') {
    g.lineStyle(Math.max(2, r * 0.7), EYE_DARK, 1);
    g.lineBetween(leftX - r, eyeY - r * 1.6, leftX + r, eyeY - r * 0.6);
    g.lineBetween(rightX + r, eyeY - r * 1.6, rightX - r, eyeY - r * 0.6);
  }
}

function drawMouth(g: Phaser.GameObjects.Graphics, box: FaceBox, style: MouthStyle): void {
  const cx = box.x + box.w * 0.5;
  const my = box.y + box.h * 0.74;
  const w = box.w * 0.34;
  const thickness = Math.max(2, box.h * 0.09);
  g.lineStyle(thickness, EYE_DARK, 1);

  switch (style) {
    case 'smile':
      g.beginPath();
      g.arc(cx, my - w * 0.3, w * 0.7, Phaser.Math.DegToRad(20), Phaser.Math.DegToRad(160));
      g.strokePath();
      break;
    case 'neutral':
      g.lineBetween(cx - w * 0.5, my, cx + w * 0.5, my);
      break;
    case 'grin':
      g.fillStyle(EYE_DARK, 1);
      g.fillRoundedRect(cx - w * 0.5, my - thickness, w, thickness * 2.4, thickness);
      g.lineStyle(Math.max(1, thickness * 0.6), EYE_WHITE, 1);
      g.lineBetween(cx, my - thickness, cx, my + thickness * 1.2);
      break;
    case 'frown':
      g.beginPath();
      g.arc(cx, my + w * 0.5, w * 0.7, Phaser.Math.DegToRad(200), Phaser.Math.DegToRad(340));
      g.strokePath();
      break;
  }
}

function drawHair(
  g: Phaser.GameObjects.Graphics,
  box: FaceBox,
  style: HairStyle,
  color: number,
): void {
  if (style === 'none') {
    return;
  }
  const top = box.y;
  const border = Math.max(1.5, box.h * 0.045);
  g.fillStyle(color, 1);
  g.lineStyle(border, 0x241a12, 0.92);

  switch (style) {
    case 'spiky': {
      const points: Phaser.Geom.Point[] = [new Phaser.Geom.Point(box.x, top + box.h * 0.12)];
      const spikes = 5;
      for (let i = 0; i < spikes; i += 1) {
        const left = box.x + (box.w * i) / spikes;
        const middle = box.x + (box.w * (i + 0.5)) / spikes;
        const right = box.x + (box.w * (i + 1)) / spikes;
        const height = i === 2 ? 0.3 : i % 2 === 0 ? 0.2 : 0.25;
        points.push(new Phaser.Geom.Point(left, top + box.h * 0.08));
        points.push(new Phaser.Geom.Point(middle, top - box.h * height));
        points.push(new Phaser.Geom.Point(right, top + box.h * 0.08));
      }
      points.push(new Phaser.Geom.Point(box.x + box.w, top + box.h * 0.16));
      g.fillPoints(points, true);
      g.strokePoints(points, true);
      g.fillStyle(color, 1);
      g.fillRoundedRect(box.x, top, box.w, box.h * 0.22, box.h * 0.05);
      for (const cx of [0.2, 0.5, 0.8]) {
        g.fillTriangle(
          box.x + box.w * (cx - 0.1),
          top + box.h * 0.16,
          box.x + box.w * cx,
          top + box.h * (cx === 0.5 ? 0.31 : 0.26),
          box.x + box.w * (cx + 0.1),
          top + box.h * 0.16,
        );
      }
      g.lineStyle(border, 0x241a12, 0.92);
      g.lineBetween(box.x, top + box.h * 0.21, box.x + box.w, top + box.h * 0.21);
      break;
    }
    case 'bowl':
      g.fillRoundedRect(box.x - 2, top - box.h * 0.2, box.w + 4, box.h * 0.38, box.h * 0.13);
      g.strokeRoundedRect(box.x - 2, top - box.h * 0.2, box.w + 4, box.h * 0.38, box.h * 0.13);
      g.fillStyle(0xffffff, 0.12);
      g.fillRoundedRect(box.x + box.w * 0.1, top - box.h * 0.14, box.w * 0.34, box.h * 0.08, box.h * 0.04);
      break;
    case 'mohawk': {
      const cx = box.x + box.w * 0.5;
      const points = [
        new Phaser.Geom.Point(cx - box.w * 0.18, top + box.h * 0.08),
        new Phaser.Geom.Point(cx - box.w * 0.12, top - box.h * 0.28),
        new Phaser.Geom.Point(cx, top - box.h * 0.42),
        new Phaser.Geom.Point(cx + box.w * 0.12, top - box.h * 0.28),
        new Phaser.Geom.Point(cx + box.w * 0.18, top + box.h * 0.08),
      ];
      g.fillPoints(points, true);
      g.strokePoints(points, true);
      break;
    }
    case 'horns': {
      g.fillTriangle(box.x, top + box.h * 0.08, box.x + box.w * 0.12, top - box.h * 0.28, box.x + box.w * 0.25, top + box.h * 0.08);
      g.fillTriangle(
        box.x + box.w * 0.75,
        top + box.h * 0.08,
        box.x + box.w * 0.88,
        top - box.h * 0.28,
        box.x + box.w,
        top + box.h * 0.08,
      );
      g.strokeTriangle(box.x, top + box.h * 0.08, box.x + box.w * 0.12, top - box.h * 0.28, box.x + box.w * 0.25, top + box.h * 0.08);
      g.strokeTriangle(box.x + box.w * 0.75, top + box.h * 0.08, box.x + box.w * 0.88, top - box.h * 0.28, box.x + box.w, top + box.h * 0.08);
      break;
    }
  }
}
