import { BODY_PARTS, type BodyPartId } from '@/core/fighterTemplate';
import { bodyPartAt } from '@/core/bodyPartMask';
import { bodyPartText } from '@/i18n';
import { UI_FONT } from '@/render/uiText';

const PART_COLORS: Record<BodyPartId, number> = {
  head: 0x5f8f3a,
  torso: 0x4a7eb5,
  arms: 0xc97b3d,
  legs: 0x8b5cf6,
};

/** Dim cells outside the humanoid silhouette and stroke each body-part region. */
export function drawBodyPartFrames(
  g: Phaser.GameObjects.Graphics,
  scene: Phaser.Scene,
  originX: number,
  originY: number,
  gridWidth: number,
  gridHeight: number,
  cellSize: number,
  highlightPartIds: BodyPartId[] = [],
): Phaser.GameObjects.Text[] {
  const labels: Phaser.GameObjects.Text[] = [];

  // Outside silhouette — light dim.
  g.fillStyle(0x2a1a12, 0.07);
  for (let y = 0; y < gridHeight; y += 1) {
    for (let x = 0; x < gridWidth; x += 1) {
      if (!bodyPartAt(x, y)) {
        g.fillRect(originX + x * cellSize, originY + y * cellSize, cellSize, cellSize);
      }
    }
  }

  // Pulse highlight on incomplete parts (validation feedback).
  if (highlightPartIds.length > 0) {
    const highlightSet = new Set(highlightPartIds);
    for (const part of BODY_PARTS) {
      if (!highlightSet.has(part.id)) {
        continue;
      }
      g.fillStyle(0xb14a34, 0.28);
      for (const [x, y] of part.cells) {
        g.fillRect(originX + x * cellSize, originY + y * cellSize, cellSize, cellSize);
      }
    }
  }

  // Per-part outer edges.
  for (const part of BODY_PARTS) {
    const color = PART_COLORS[part.id];
    const incomplete = highlightPartIds.includes(part.id);
    g.lineStyle(incomplete ? 3 : 2, incomplete ? 0xb14a34 : color, incomplete ? 1 : 0.85);
    for (const [x, y] of part.cells) {
      const px = originX + x * cellSize;
      const py = originY + y * cellSize;
      const s = cellSize;
      if (!bodyPartAt(x - 1, y) || bodyPartAt(x - 1, y) !== part.id) {
        g.lineBetween(px, py, px, py + s);
      }
      if (!bodyPartAt(x + 1, y) || bodyPartAt(x + 1, y) !== part.id) {
        g.lineBetween(px + s, py, px + s, py + s);
      }
      if (!bodyPartAt(x, y - 1) || bodyPartAt(x, y - 1) !== part.id) {
        g.lineBetween(px, py, px + s, py);
      }
      if (!bodyPartAt(x, y + 1) || bodyPartAt(x, y + 1) !== part.id) {
        g.lineBetween(px, py + s, px + s, py + s);
      }
    }
  }

  // Small labels at part centroids.
  for (const part of BODY_PARTS) {
    let sx = 0;
    let sy = 0;
    for (const [x, y] of part.cells) {
      sx += x;
      sy += y;
    }
    const n = part.cells.length;
    const cx = originX + ((sx / n) + 0.5) * cellSize;
    const cy = originY + ((sy / n) + 0.5) * cellSize;
    const label = scene.add
      .text(cx, cy, bodyPartText(part.id, part.name, part.hint).name, {
        fontFamily: UI_FONT,
        fontSize: '9px',
        color: `#${PART_COLORS[part.id].toString(16).padStart(6, '0')}`,
      })
      .setOrigin(0.5)
      .setAlpha(0.55)
      .setDepth(2);
    labels.push(label);
  }

  return labels;
}
