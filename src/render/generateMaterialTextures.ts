import Phaser from 'phaser';

import type { MaterialRegistry } from '@/core/MaterialRegistry';
import {
  fillVariableRoundedRect,
  strokeVariableRoundedRect,
  uniformCornerRadii,
} from '@/render/pixelRounding';
import { MATERIAL_TEXTURE_SIZE } from '@/render/materialTextureConfig';
import { copyTextureToSquare, setSmoothTextureFilter } from '@/render/textureBake';

const SCALE = MATERIAL_TEXTURE_SIZE / 16;
const TILE_RADII = uniformCornerRadii(MATERIAL_TEXTURE_SIZE, 0.2);

function fill(g: Phaser.GameObjects.Graphics, color: number, x: number, y: number, w: number, h: number): void {
  g.fillStyle(color, 1);
  g.fillRect(x * SCALE, y * SCALE, w * SCALE, h * SCALE);
}

function strokeBorder(g: Phaser.GameObjects.Graphics, color: number): void {
  strokeVariableRoundedRect(
    g,
    0.5,
    0.5,
    MATERIAL_TEXTURE_SIZE - 1,
    MATERIAL_TEXTURE_SIZE - 1,
    TILE_RADII,
    Math.max(1, SCALE * 0.65),
    color,
    0.85,
  );
}

function drawBone(g: Phaser.GameObjects.Graphics): void {
  fillVariableRoundedRect(g, 0, 0, MATERIAL_TEXTURE_SIZE, MATERIAL_TEXTURE_SIZE, TILE_RADII, 0xe8e0d0, 1);
  fill(g, 0xd4c8b8, 2, 3, 3, 2);
  fill(g, 0xf0ece4, 8, 1, 4, 3);
  fill(g, 0xc8bdb0, 4, 9, 5, 3);
  fill(g, 0xf5f0e8, 11, 10, 3, 3);
  strokeBorder(g, 0x9a9080);
}

function drawCharcoal(g: Phaser.GameObjects.Graphics): void {
  fillVariableRoundedRect(g, 0, 0, MATERIAL_TEXTURE_SIZE, MATERIAL_TEXTURE_SIZE, TILE_RADII, 0x2d2a26, 1);
  fill(g, 0x1f1d1a, 1, 2, 5, 4);
  fill(g, 0x3d3830, 8, 1, 4, 3);
  fill(g, 0x151412, 3, 9, 6, 4);
  fill(g, 0x4a4540, 11, 10, 3, 2);
  strokeBorder(g, 0x0a0908);
}

function drawTnt(g: Phaser.GameObjects.Graphics): void {
  fillVariableRoundedRect(g, 0, 0, MATERIAL_TEXTURE_SIZE, MATERIAL_TEXTURE_SIZE, TILE_RADII, 0xef4444, 1);
  fill(g, 0xdc2626, 1, 1, 14, 3);
  fill(g, 0xfca5a5, 2, 5, 12, 6);
  fill(g, 0xb91c1c, 3, 12, 10, 2);
  fill(g, 0xffffff, 5, 7, 2, 2);
  fill(g, 0xffffff, 9, 7, 2, 2);
  strokeBorder(g, 0x7f1d1d);
}

const TARGET_PALETTE = [0xe879f9, 0x22d3ee, 0xfbbf24, 0xc084fc, 0x67e8f9, 0xf0abfc, 0xfde047, 0xa5f3fc];

function drawTargetFrame(g: Phaser.GameObjects.Graphics, frame: number, totalFrames: number): void {
  const phase = (frame / totalFrames) * Math.PI * 2;
  const base = TARGET_PALETTE[frame % TARGET_PALETTE.length];
  const accent = TARGET_PALETTE[(frame + 2) % TARGET_PALETTE.length];
  const glow = TARGET_PALETTE[(frame + 4) % TARGET_PALETTE.length];

  fillVariableRoundedRect(g, 0, 0, MATERIAL_TEXTURE_SIZE, MATERIAL_TEXTURE_SIZE, TILE_RADII, base, 1);

  const inset = Math.max(2, SCALE * 1.5);
  fillVariableRoundedRect(
    g,
    inset,
    inset,
    MATERIAL_TEXTURE_SIZE - inset * 2,
    MATERIAL_TEXTURE_SIZE - inset * 2,
    uniformCornerRadii(MATERIAL_TEXTURE_SIZE - inset * 2, 0.22),
    accent,
    0.92,
  );

  const cx = MATERIAL_TEXTURE_SIZE / 2;
  const cy = MATERIAL_TEXTURE_SIZE / 2;
  const pulse = 0.55 + 0.45 * Math.sin(phase);
  g.fillStyle(glow, 0.35 + pulse * 0.4);
  g.fillCircle(cx, cy, MATERIAL_TEXTURE_SIZE * (0.22 + pulse * 0.08));

  const sparkleAlpha = 0.5 + pulse * 0.5;
  g.fillStyle(0xffffff, sparkleAlpha);
  g.fillCircle(inset + SCALE * 2.5, inset + SCALE * 2, SCALE * 1.1);
  g.fillCircle(MATERIAL_TEXTURE_SIZE - inset - SCALE * 3, inset + SCALE * 3.5, SCALE * 0.9);
  g.fillCircle(cx + SCALE * 3 * Math.cos(phase), cy - SCALE * 2 * Math.sin(phase), SCALE * 0.85);

  strokeVariableRoundedRect(
    g,
    0.5,
    0.5,
    MATERIAL_TEXTURE_SIZE - 1,
    MATERIAL_TEXTURE_SIZE - 1,
    TILE_RADII,
    Math.max(1.5, SCALE * 0.85),
    0xffffff,
    0.55 + pulse * 0.45,
  );
}

function bakeAnimatedProceduralMaterial(
  scene: Phaser.Scene,
  materialId: string,
  drawFrame: (g: Phaser.GameObjects.Graphics, frame: number, totalFrames: number) => void,
  frameCount: number,
  frameRate: number,
): void {
  const bakedFrames: string[] = [];

  for (let index = 0; index < frameCount; index += 1) {
    const destKey = `mat_${materialId}_${index}`;
    if (scene.textures.exists(destKey)) {
      bakedFrames.push(destKey);
      continue;
    }

    const rawKey = `mat_${materialId}_raw_${index}`;
    generateRawTexture(scene, rawKey, (graphics) => drawFrame(graphics, index, frameCount));
    copyTextureToSquare(scene, rawKey, destKey);
    bakedFrames.push(destKey);

    if (scene.textures.exists(rawKey)) {
      scene.textures.remove(rawKey);
    }
  }

  const animKey = `anim_mat_${materialId}`;
  if (scene.anims.exists(animKey) || bakedFrames.length < 2) {
    return;
  }

  scene.anims.create({
    key: animKey,
    frames: bakedFrames.map((key) => ({ key })),
    frameRate,
    repeat: -1,
  });
}

function generateRawTexture(
  scene: Phaser.Scene,
  key: string,
  draw: (g: Phaser.GameObjects.Graphics) => void,
): void {
  if (scene.textures.exists(key)) {
    return;
  }

  const g = scene.add.graphics();
  g.setVisible(false);
  draw(g);
  g.generateTexture(key, MATERIAL_TEXTURE_SIZE, MATERIAL_TEXTURE_SIZE);
  g.destroy();
  setSmoothTextureFilter(scene, key);
}

function bakeProceduralMaterial(
  scene: Phaser.Scene,
  materialId: string,
  draw: (g: Phaser.GameObjects.Graphics) => void,
): void {
  const destKey = `mat_${materialId}`;
  if (scene.textures.exists(destKey)) {
    return;
  }

  const rawKey = `mat_${materialId}_raw`;
  generateRawTexture(scene, rawKey, draw);
  copyTextureToSquare(scene, rawKey, destKey);

  if (scene.textures.exists(rawKey)) {
    scene.textures.remove(rawKey);
  }
}

function drawColorTile(g: Phaser.GameObjects.Graphics, id: string, base: number): void {
  const color = Phaser.Display.Color.IntegerToColor(base);
  const accent = color.clone().darken(14).color;
  const highlight = color.clone().lighten(18).color;
  const border = color.clone().darken(30).color;
  fillVariableRoundedRect(g, 0, 0, MATERIAL_TEXTURE_SIZE, MATERIAL_TEXTURE_SIZE, TILE_RADII, base, 1);

  if (id === 'wood' || id === 'charcoal') {
    fill(g, accent, 1, 3, 10, 1);
    fill(g, highlight, 5, 7, 10, 1);
    fill(g, accent, 2, 11, 9, 1);
    g.fillStyle(border, 0.8);
    g.fillCircle(11 * SCALE, 4 * SCALE, 1.4 * SCALE);
  } else if (['stone', 'slate', 'marble', 'hardened_stone'].includes(id)) {
    g.lineStyle(Math.max(1, SCALE * 0.7), accent, 0.9);
    g.lineBetween(0, 5 * SCALE, 6 * SCALE, 5 * SCALE);
    g.lineBetween(9 * SCALE, 5 * SCALE, 16 * SCALE, 5 * SCALE);
    g.lineBetween(4 * SCALE, 11 * SCALE, 13 * SCALE, 11 * SCALE);
    g.lineBetween(6 * SCALE, 5 * SCALE, 5 * SCALE, 9 * SCALE);
    g.lineBetween(10 * SCALE, 1 * SCALE, 9 * SCALE, 5 * SCALE);
    g.lineBetween(13 * SCALE, 11 * SCALE, 12 * SCALE, 16 * SCALE);
  } else if (['iron', 'copper', 'bronze', 'steel', 'magnetite', 'rusted_iron', 'heated_iron', 'heated_gold'].includes(id)) {
    fill(g, highlight, 2, 2, 12, 2);
    fill(g, accent, 2, 12, 12, 2);
    g.fillStyle(border, 0.95);
    for (const [x, y] of [[3, 4], [13, 4], [3, 12], [13, 12]]) {
      g.fillCircle(x * SCALE, y * SCALE, 1.1 * SCALE);
    }
    g.lineStyle(Math.max(1, SCALE * 0.6), accent, 0.8);
    g.strokeRect(4 * SCALE, 4 * SCALE, 8 * SCALE, 8 * SCALE);
  } else if (['crystal', 'glass', 'frostglass', 'amethyst', 'sapphire', 'void_crystal', 'ice'].includes(id)) {
    g.fillStyle(highlight, 0.9);
    g.fillTriangle(2 * SCALE, 3 * SCALE, 8 * SCALE, 1 * SCALE, 6 * SCALE, 9 * SCALE);
    g.fillStyle(accent, 0.85);
    g.fillTriangle(8 * SCALE, 1 * SCALE, 14 * SCALE, 5 * SCALE, 6 * SCALE, 9 * SCALE);
    g.fillStyle(border, 0.75);
    g.fillTriangle(6 * SCALE, 9 * SCALE, 14 * SCALE, 5 * SCALE, 11 * SCALE, 15 * SCALE);
  } else if (['rubber', 'leather', 'coral'].includes(id)) {
    g.fillStyle(highlight, 0.7);
    g.fillCircle(4 * SCALE, 4 * SCALE, 1.3 * SCALE);
    g.fillCircle(12 * SCALE, 8 * SCALE, 1.5 * SCALE);
    g.fillCircle(5 * SCALE, 12 * SCALE, 1.1 * SCALE);
    g.lineStyle(Math.max(1, SCALE * 0.65), accent, 0.85);
    g.lineBetween(1 * SCALE, 8 * SCALE, 8 * SCALE, 8 * SCALE);
  } else if (['lava', 'ember'].includes(id)) {
    g.fillStyle(highlight, 0.95);
    g.fillTriangle(2 * SCALE, 14 * SCALE, 6 * SCALE, 3 * SCALE, 9 * SCALE, 14 * SCALE);
    g.fillStyle(accent, 0.95);
    g.fillTriangle(7 * SCALE, 14 * SCALE, 12 * SCALE, 5 * SCALE, 15 * SCALE, 14 * SCALE);
  } else if (id === 'water' || id === 'honey') {
    fill(g, highlight, 1, 4, 9, 2);
    fill(g, accent, 6, 9, 9, 2);
    fill(g, highlight, 2, 13, 7, 1);
  } else {
    fill(g, accent, 2, 2, 4, 3);
    fill(g, highlight, 9, 1, 3, 4);
    fill(g, border, 4, 10, 6, 3);
  }
  strokeBorder(g, border);
}

export function bakeMissingForgeTextures(scene: Phaser.Scene, registry: MaterialRegistry): void {
  for (const material of registry.getAll()) {
    const id = material.id;
    const key = `mat_${id}`;
    if (scene.textures.exists(key)) {
      continue;
    }
    const base = Number.parseInt(material.color.replace('#', ''), 16);
    bakeProceduralMaterial(scene, id, (graphics) => drawColorTile(graphics, id, base));
  }
}

export function registerProceduralMaterialTextures(scene: Phaser.Scene): void {
  bakeProceduralMaterial(scene, 'bone', drawBone);
  bakeProceduralMaterial(scene, 'charcoal', drawCharcoal);
  bakeProceduralMaterial(scene, 'tnt', drawTnt);
  bakeAnimatedProceduralMaterial(scene, 'target', drawTargetFrame, 8, 14);
}

/** @deprecated Use preloadMaterialAssets + bakeMaterialAssets instead. */
export function registerMaterialTextures(scene: Phaser.Scene): void {
  registerProceduralMaterialTextures(scene);
}
