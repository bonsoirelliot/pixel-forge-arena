import Phaser from 'phaser';

import { GAME_WIDTH, GAME_HEIGHT } from '@/config/gameConfig';
import type { BossTheme } from '@/data/battleRoster';
import { FORGE_BACKGROUND_KEY } from '@/render/forgeBackground';

const BG_KEY_PREFIX = 'battle_bg_';

export function battleBackgroundKey(slug: string): string {
  return slug === 'forge' ? FORGE_BACKGROUND_KEY : `${BG_KEY_PREFIX}${slug}`;
}

export function battleBackgroundPath(slug: string): string {
  return `assets/backgrounds/${slug}.webp`;
}

/** Queue only the optional background needed by the selected battle. */
export function preloadBattleBackground(scene: Phaser.Scene, slug?: string): void {
  if (!slug) {
    return;
  }
  const key = battleBackgroundKey(slug);
  if (!scene.textures.exists(key)) {
    scene.load.image(key, battleBackgroundPath(slug));
  }
}

function drawProceduralSky(
  g: Phaser.GameObjects.Graphics,
  theme: BossTheme,
): void {
  const steps = 24;
  const topR = (theme.skyTop >> 16) & 0xff;
  const topG = (theme.skyTop >> 8) & 0xff;
  const topB = theme.skyTop & 0xff;
  const botR = (theme.skyBottom >> 16) & 0xff;
  const botG = (theme.skyBottom >> 8) & 0xff;
  const botB = theme.skyBottom & 0xff;
  const bandH = GAME_HEIGHT / steps;

  for (let i = 0; i < steps; i += 1) {
    const t = i / (steps - 1);
    const r = Math.round(topR + (botR - topR) * t);
    const gch = Math.round(topG + (botG - topG) * t);
    const b = Math.round(topB + (botB - topB) * t);
    const color = (r << 16) | (gch << 8) | b;
    g.fillStyle(color, 1);
    g.fillRect(0, i * bandH, GAME_WIDTH, bandH + 1);
  }

  const horizonY = GAME_HEIGHT * 0.72;
  g.fillStyle(theme.horizonGlow, 0.08);
  g.fillCircle(GAME_WIDTH * 0.72, GAME_HEIGHT * 0.24, 92);
  g.lineStyle(3, theme.horizonGlow, 0.16);
  g.strokeCircle(GAME_WIDTH * 0.72, GAME_HEIGHT * 0.24, 106);

  // Distant arena architecture keeps the fallback background intentional even
  // when no optional PNG is bundled.
  g.fillStyle(0x120b0a, 0.22);
  for (let i = 0; i < 7; i += 1) {
    const x = i * 220 - 60;
    const peak = 300 + (i % 3) * 34;
    g.fillTriangle(x, horizonY + 70, x + 150, peak, x + 310, horizonY + 70);
  }

  for (const x of [58, GAME_WIDTH - 58]) {
    g.fillStyle(0x1a120c, 0.42);
    g.fillRoundedRect(x - 28, 190, 56, 410, 10);
    g.fillStyle(theme.accent, 0.48);
    g.fillRoundedRect(x - 38, 220, 76, 92, 8);
    g.fillStyle(theme.horizonGlow, 0.55);
    g.fillTriangle(x, 326, x - 12, 302, x + 12, 302);
    g.fillCircle(x, 294, 8);
  }

  for (let i = 0; i < 18; i += 1) {
    const x = 90 + ((i * 173) % 1100);
    const y = 116 + ((i * 97) % 300);
    const size = 2 + (i % 3);
    g.fillStyle(theme.horizonGlow, 0.12 + (i % 4) * 0.05);
    g.fillRect(x, y, size, size);
  }

  g.fillStyle(theme.horizonGlow, 0.22);
  g.fillEllipse(GAME_WIDTH / 2, horizonY, GAME_WIDTH * 0.9, 120);

  g.fillStyle(theme.ground, 0.36);
  g.fillRect(0, horizonY + 58, GAME_WIDTH, GAME_HEIGHT - horizonY - 58);
  g.lineStyle(2, theme.horizonGlow, 0.22);
  for (let y = horizonY + 78; y < GAME_HEIGHT; y += 32) {
    g.lineBetween(0, y, GAME_WIDTH, y);
  }

  g.fillStyle(0x2a1a12, 0.12);
  g.fillRect(0, 0, GAME_WIDTH, 48);
  g.fillRect(0, GAME_HEIGHT - 48, GAME_WIDTH, 48);
}

/** Draw boss-themed arena backdrop. Uses WebP when loaded, else procedural gradient. */
export function drawBattleBackground(
  scene: Phaser.Scene,
  theme: BossTheme,
  backgroundSlug?: string,
): Phaser.GameObjects.GameObject {
  const slug = backgroundSlug ?? 'default';
  const key = battleBackgroundKey(slug);

  if (backgroundSlug && scene.textures.exists(key)) {
    const img = scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, key).setDepth(-2);
    const scale = Math.max(GAME_WIDTH / img.width, GAME_HEIGHT / img.height);
    img.setScale(scale);
    scene.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x091226, 0.24)
      .setDepth(-1);
    return img;
  }

  const g = scene.add.graphics().setDepth(-2);
  drawProceduralSky(g, theme);
  scene.add
    .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x091226, 0.2)
    .setDepth(-1);
  return g;
}

export function getArenaGroundColor(theme: BossTheme): number {
  return theme.ground;
}
