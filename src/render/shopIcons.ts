import Phaser from 'phaser';

import { HAIR_COLORS } from '@/render/faceCosmetics';

/** Small gold coin for shop price buttons. */
export function drawCoinIcon(g: Phaser.GameObjects.Graphics, size = 14): void {
  const r = size / 2;
  g.clear();
  g.fillStyle(0xe8b84a, 1);
  g.fillCircle(0, 0, r);
  g.lineStyle(1.5, 0x9a6b1a, 1);
  g.strokeCircle(0, 0, r);
  g.fillStyle(0xf5d878, 1);
  g.fillCircle(-r * 0.22, -r * 0.22, r * 0.32);
  g.lineStyle(1.2, 0x9a6b1a, 0.85);
  g.strokeCircle(0, 0, r * 0.42);
}

/** Storefront icon for forge / shop navigation. */
export function drawShopIcon(g: Phaser.GameObjects.Graphics, size = 28): void {
  const w = size;
  const h = size * 0.92;
  g.clear();

  g.fillStyle(0xd97706, 1);
  g.fillTriangle(-w * 0.46, -h * 0.08, 0, -h * 0.52, w * 0.46, -h * 0.08);
  g.lineStyle(2, 0x9c6f3d, 1);
  g.strokeTriangle(-w * 0.46, -h * 0.08, 0, -h * 0.52, w * 0.46, -h * 0.08);

  g.fillStyle(0xf7ecd5, 1);
  g.fillRoundedRect(-w * 0.38, -h * 0.08, w * 0.76, h * 0.62, 4);
  g.lineStyle(2, 0x9c6f3d, 1);
  g.strokeRoundedRect(-w * 0.38, -h * 0.08, w * 0.76, h * 0.62, 4);

  g.fillStyle(0x9c6f3d, 1);
  g.fillRoundedRect(-w * 0.14, h * 0.08, w * 0.28, h * 0.34, 3);

  g.fillStyle(0xe8b84a, 1);
  g.fillCircle(w * 0.28, -h * 0.22, w * 0.16);
  g.lineStyle(1.5, 0x9a6b1a, 1);
  g.strokeCircle(w * 0.28, -h * 0.22, w * 0.16);
}

/** Green checkmark for owned shop items. */
export function drawCheckIcon(g: Phaser.GameObjects.Graphics, size = 22): void {
  g.clear();
  g.lineStyle(3, 0x2f7f41, 1);
  g.beginPath();
  g.moveTo(-size * 0.34, 1);
  g.lineTo(-size * 0.06, size * 0.3);
  g.lineTo(size * 0.38, -size * 0.28);
  g.strokePath();
}

export function drawEditIcon(g: Phaser.GameObjects.Graphics, size = 16): void {
  g.clear();
  g.lineStyle(2, 0x4d2f1a, 1);
  g.beginPath();
  g.moveTo(size * 0.35, -size * 0.35);
  g.lineTo(-size * 0.15, size * 0.15);
  g.lineTo(-size * 0.35, size * 0.35);
  g.lineTo(-size * 0.15, size * 0.15);
  g.closePath();
  g.strokePath();
  g.fillStyle(0xf7ecd5, 1);
  g.fillRect(-size * 0.05, -size * 0.55, size * 0.42, size * 0.16);
}

export function drawPauseIcon(g: Phaser.GameObjects.Graphics, size = 16): void {
  g.clear();
  g.fillStyle(0x4d2f1a, 1);
  const w = size * 0.22;
  const h = size * 0.55;
  g.fillRect(-size * 0.28, -h / 2, w, h);
  g.fillRect(size * 0.06, -h / 2, w, h);
}

export function drawPlayIcon(g: Phaser.GameObjects.Graphics, size = 16): void {
  g.clear();
  g.fillStyle(0x4d2f1a, 1);
  g.fillTriangle(-size * 0.2, -size * 0.35, -size * 0.2, size * 0.35, size * 0.38, 0);
}

export function drawMuteOnIcon(g: Phaser.GameObjects.Graphics, size = 16): void {
  g.clear();
  g.fillStyle(0x4d2f1a, 1);
  g.fillTriangle(-size * 0.34, -size * 0.22, -size * 0.34, size * 0.22, size * 0.08, 0);
  g.fillRect(size * 0.08, -size * 0.3, size * 0.18, size * 0.6);
  g.lineStyle(2, 0x4d2f1a, 1);
  g.beginPath();
  g.arc(size * 0.34, 0, size * 0.24, -Math.PI / 3, Math.PI / 3);
  g.strokePath();
}

export function drawMuteOffIcon(g: Phaser.GameObjects.Graphics, size = 16): void {
  drawMuteOnIcon(g, size);
  g.lineStyle(2.2, 0x8a5a42, 1);
  g.beginPath();
  g.moveTo(-size * 0.2, -size * 0.34);
  g.lineTo(size * 0.42, size * 0.34);
  g.strokePath();
}

export function drawStarIcon(g: Phaser.GameObjects.Graphics, size = 14): void {
  g.clear();
  g.fillStyle(0xe8b84a, 1);
  g.lineStyle(1.2, 0x9a6b1a, 1);
  const r = size * 0.42;
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i < 5; i += 1) {
    const outer = (Math.PI * 2 * i) / 5 - Math.PI / 2;
    const inner = outer + Math.PI / 5;
    points.push({ x: Math.cos(outer) * r, y: Math.sin(outer) * r });
    points.push({ x: Math.cos(inner) * r * 0.45, y: Math.sin(inner) * r * 0.45 });
  }
  g.fillPoints(points, true);
  g.strokePoints(points, true);
}

export function drawPotionIcon(g: Phaser.GameObjects.Graphics, size = 22): void {
  g.clear();
  g.fillStyle(0x2f7f41, 1);
  g.fillCircle(0, size * 0.08, size * 0.34);
  g.fillTriangle(-size * 0.34, -size * 0.05, size * 0.34, -size * 0.05, 0, -size * 0.52);
  g.lineStyle(1.5, 0x1f5a2d, 1);
  g.strokeCircle(0, size * 0.08, size * 0.34);
}

export function drawPlusIcon(g: Phaser.GameObjects.Graphics, size = 16): void {
  g.clear();
  g.lineStyle(2.5, 0x7a5c3a, 1);
  g.lineBetween(-size * 0.35, 0, size * 0.35, 0);
  g.lineBetween(0, -size * 0.35, 0, size * 0.35);
}

export function drawSwordIcon(g: Phaser.GameObjects.Graphics, size = 14): void {
  g.clear();
  g.lineStyle(2, 0x4d2f1a, 1);
  g.lineBetween(-size * 0.35, size * 0.35, size * 0.35, -size * 0.35);
  g.fillStyle(0xc9956a, 1);
  g.fillRect(-size * 0.42, size * 0.22, size * 0.22, size * 0.22);
}

export function drawBrushIcon(g: Phaser.GameObjects.Graphics, size = 14): void {
  g.clear();
  g.fillStyle(0xd97706, 1);
  g.fillRoundedRect(-size * 0.1, -size * 0.45, size * 0.2, size * 0.55, 2);
  g.fillStyle(0x4d2f1a, 1);
  g.fillTriangle(-size * 0.22, size * 0.12, size * 0.22, size * 0.12, 0, size * 0.42);
}

export function drawFlaskIcon(g: Phaser.GameObjects.Graphics, size = 14): void {
  drawPotionIcon(g, size);
}

export function drawChestIcon(g: Phaser.GameObjects.Graphics, size = 14): void {
  g.clear();
  g.fillStyle(0xc9956a, 1);
  g.fillRoundedRect(-size * 0.38, -size * 0.12, size * 0.76, size * 0.42, 3);
  g.fillStyle(0x9c6f3d, 1);
  g.fillRoundedRect(-size * 0.38, -size * 0.38, size * 0.76, size * 0.3, 3);
  g.lineStyle(1.5, 0x6b4226, 1);
  g.strokeRoundedRect(-size * 0.38, -size * 0.38, size * 0.76, size * 0.72, 3);
}

export function drawPaletteIcon(g: Phaser.GameObjects.Graphics, size = 14): void {
  g.clear();
  g.fillStyle(0xf7ecd5, 1);
  g.fillCircle(0, 0, size * 0.42);
  g.lineStyle(1.5, 0x4d2f1a, 1);
  g.strokeCircle(0, 0, size * 0.42);
  const dots = [0xe74c3c, 0x3498db, 0xf1c40f, 0x2ecc71];
  dots.forEach((color, i) => {
    const a = (Math.PI * 2 * i) / dots.length;
    g.fillStyle(color, 1);
    g.fillCircle(Math.cos(a) * size * 0.22, Math.sin(a) * size * 0.22, size * 0.1);
  });
}

export function drawTaskIcon(
  g: Phaser.GameObjects.Graphics,
  taskId: string,
  size = 14,
): void {
  switch (taskId) {
    case 'win_battle':
      drawSwordIcon(g, size);
      break;
    case 'paint_cells':
      drawBrushIcon(g, size);
      break;
    case 'equip_potion':
      drawFlaskIcon(g, size);
      break;
    default:
      g.clear();
      break;
  }
}

export function drawCosmeticIcon(g: Phaser.GameObjects.Graphics, id: string, size = 36): void {
  const r = size / 2;
  g.clear();
  if (
    id.endsWith(':none') &&
    (id.startsWith('outfit:') || id.startsWith('shoes:') || id.startsWith('accessory:'))
  ) {
    g.lineStyle(2, 0xb8bfd8, 0.9);
    g.strokeCircle(0, 0, r - 5);
    g.lineBetween(-r + 6, r - 6, r - 6, -r + 6);
    return;
  }
  if (id.startsWith('color:')) {
    const idx = Number(id.split(':')[1]);
    const color = HAIR_COLORS[idx] ?? 0xffffff;
    g.fillStyle(color, 1);
    g.fillCircle(0, 0, r - 3);
    g.lineStyle(2, 0x4d2f1a, 0.8);
    g.strokeCircle(0, 0, r - 3);
    return;
  }
  if (id.startsWith('eyes:')) {
    g.fillStyle(0xf7f1e4, 1);
    g.fillCircle(-7, 0, 8);
    g.fillCircle(7, 0, 8);
    g.fillStyle(0x241a12, 1);
    if (id.includes('angry')) {
      g.fillTriangle(-11, -4, -3, 2, -11, 2);
      g.fillTriangle(11, -4, 3, 2, 11, 2);
      g.fillCircle(-7, 2, 3);
      g.fillCircle(7, 2, 3);
    } else if (id.includes('sleepy')) {
      g.lineStyle(2, 0x241a12, 1);
      g.lineBetween(-11, 2, -3, 2);
      g.lineBetween(3, 2, 11, 2);
    } else {
      g.fillCircle(-7, 0, id.includes('round') ? 4 : 2.5);
      g.fillCircle(7, 0, id.includes('round') ? 4 : 2.5);
    }
    return;
  }
  if (id.startsWith('mouth:')) {
    g.lineStyle(2.5, 0x241a12, 1);
    if (id.includes('frown')) {
      g.beginPath();
      g.arc(0, 6, 8, Math.PI * 1.1, Math.PI * 1.9);
      g.strokePath();
    } else if (id.includes('grin')) {
      g.beginPath();
      g.arc(0, -2, 9, 0.2, Math.PI - 0.2);
      g.strokePath();
      g.fillStyle(0x241a12, 1);
      g.fillRect(-6, 2, 3, 3);
      g.fillRect(3, 2, 3, 3);
    } else {
      g.beginPath();
      g.arc(0, -4, 8, 0.3, Math.PI - 0.3);
      g.strokePath();
    }
    return;
  }
  if (id.startsWith('hair:')) {
    g.fillStyle(0x6b4226, 1);
    if (id.includes('horns')) {
      g.fillTriangle(-10, 8, -4, -10, 0, 8);
      g.fillTriangle(10, 8, 4, -10, 0, 8);
    } else if (id.includes('mohawk')) {
      g.fillRect(-3, -12, 6, 22);
    } else if (id.includes('bowl')) {
      g.fillRoundedRect(-12, -4, 24, 14, 6);
    } else if (id.includes('spiky')) {
      for (let i = -2; i <= 2; i += 1) {
        g.fillTriangle(i * 5, 8, i * 5 + 2, -8, i * 5 + 5, 8);
      }
    } else {
      g.lineStyle(2, 0x9a8468, 1);
      g.strokeEllipse(0, 0, 18, 10);
    }
    return;
  }
  if (id.startsWith('outfit:')) {
    const color = id.includes('armor') ? 0x7b8798 : id.includes('cape') ? 0xa83b50 : 0x4f86d9;
    g.fillStyle(color, 1);
    g.fillRoundedRect(-10, -10, 20, 24, 4);
    g.fillRect(-16, -8, 6, 12);
    g.fillRect(10, -8, 6, 12);
    if (id.includes('armor')) {
      g.lineStyle(2, 0xd5dbe4, 1);
      g.strokeRoundedRect(-10, -10, 20, 24, 4);
    }
    return;
  }
  if (id.startsWith('shoes:')) {
    g.fillStyle(id.includes('boots') ? 0x4a2e1f : 0xf5f1e8, 1);
    g.fillRoundedRect(-15, -4, 13, 14, 3);
    g.fillRoundedRect(2, -4, 13, 14, 3);
    return;
  }
  if (id.startsWith('accessory:')) {
    if (id.includes('crown')) {
      g.fillStyle(0xf2c94c, 1);
      g.fillTriangle(-15, 8, -10, -10, -3, 8);
      g.fillTriangle(-5, 8, 0, -14, 5, 8);
      g.fillTriangle(3, 8, 10, -10, 15, 8);
      g.fillRect(-15, 6, 30, 7);
    } else if (id.includes('eyepatch')) {
      g.fillStyle(0x1b1820, 1);
      g.fillCircle(6, 0, 8);
      g.lineStyle(2, 0x1b1820, 1);
      g.lineBetween(-14, -8, 14, 2);
    } else {
      g.lineStyle(3, 0x172033, 1);
      g.strokeCircle(-7, 0, 7);
      g.strokeCircle(7, 0, 7);
      g.lineBetween(0, 0, 1, 0);
    }
  }
}
