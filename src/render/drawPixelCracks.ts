/** Draw crack lines on a pixel-sized graphics overlay. */
export function drawPixelCracks(
  graphics: Phaser.GameObjects.Graphics,
  size: number,
  seed: number,
): void {
  graphics.clear();
  graphics.lineStyle(1.5, 0x120a06, 0.95);

  const a = ((seed * 17) % 7) / 10;
  const b = ((seed * 31) % 7) / 10;

  graphics.lineBetween(size * 0.1, size * a, size * 0.9, size * (1 - a));
  graphics.lineBetween(size * b, size * 0.05, size * (1 - b), size * 0.95);
  graphics.lineBetween(size * 0.45, 0, size * 0.55, size);
}

export function darkenColor(color: number, factor = 0.72): number {
  const r = Math.floor(((color >> 16) & 0xff) * factor);
  const g = Math.floor(((color >> 8) & 0xff) * factor);
  const b = Math.floor((color & 0xff) * factor);

  return (r << 16) | (g << 8) | b;
}
