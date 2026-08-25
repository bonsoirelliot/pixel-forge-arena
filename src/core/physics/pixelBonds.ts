import { cellKey } from '@/core/destruction/gridCoordinates';
import { getGridHeight, getGridWidth } from '@/core/PixelGrid';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { MaterialId, PhysicsBalance, PixelGrid } from '@/core/types';

const CARDINAL = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

export type BondMap = Map<string, number>;

/** Canonical undirected edge id between two adjacent cells. */
export function bondEdgeKey(ax: number, ay: number, bx: number, by: number): string {
  const a = cellKey(ax, ay);
  const b = cellKey(bx, by);
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function parseBondEdgeKey(key: string): { ax: number; ay: number; bx: number; by: number } {
  const [left, right] = key.split('|');
  const [ax, ay] = left.split(',').map(Number);
  const [bx, by] = right.split(',').map(Number);
  return { ax, ay, bx, by };
}

export function getMaxBondHp(
  matA: MaterialId,
  matB: MaterialId,
  registry: MaterialRegistry,
  balance: PhysicsBalance,
): number {
  const unit = balance.bondHpUnit ?? 14;
  const avgStrength = (registry.getStrength(matA) + registry.getStrength(matB)) / 2;
  const elasticBonus =
    registry.isElastic(matA) || registry.isElastic(matB) ? 1.25 : 1;

  return Math.max(2, avgStrength * unit * elasticBonus);
}

export function createBondMap(
  grid: PixelGrid,
  registry: MaterialRegistry,
  balance: PhysicsBalance,
): BondMap {
  const bonds: BondMap = new Map();
  const height = getGridHeight(grid);
  const width = getGridWidth(grid);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const matA = grid[y][x];
      if (!matA) {
        continue;
      }

      for (const [dx, dy] of CARDINAL) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
          continue;
        }

        const matB = grid[ny][nx];
        if (!matB) {
          continue;
        }

        const key = bondEdgeKey(x, y, nx, ny);
        if (bonds.has(key)) {
          continue;
        }

        bonds.set(key, getMaxBondHp(matA, matB, registry, balance));
      }
    }
  }

  return bonds;
}

export function getBrokenBondSet(bonds: BondMap): Set<string> {
  const broken = new Set<string>();

  for (const [key, hp] of bonds) {
    if (hp <= 0) {
      broken.add(key);
    }
  }

  return broken;
}

export function removeBondsAtCell(bonds: BondMap, x: number, y: number): void {
  const prefix = `${x},${y}|`;
  const suffix = `|${x},${y}`;

  for (const key of [...bonds.keys()]) {
    if (key.startsWith(prefix) || key.endsWith(suffix) || key.includes(`|${x},${y}|`)) {
      bonds.delete(key);
    }
  }
}

/** Refresh bonds around a cell after material change. */
export function rebuildBondsAtCell(
  grid: PixelGrid,
  bonds: BondMap,
  x: number,
  y: number,
  registry: MaterialRegistry,
  balance: PhysicsBalance,
): void {
  removeBondsAtCell(bonds, x, y);

  const matA = grid[y]?.[x];
  if (!matA) {
    return;
  }

  const height = getGridHeight(grid);
  const width = getGridWidth(grid);

  for (const [dx, dy] of CARDINAL) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= width || ny >= height) {
      continue;
    }

    const matB = grid[ny][nx];
    if (!matB) {
      continue;
    }

    const key = bondEdgeKey(x, y, nx, ny);
    bonds.set(key, getMaxBondHp(matA, matB, registry, balance));
  }
}

export function damageBond(
  bonds: BondMap,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  amount: number,
): boolean {
  const key = bondEdgeKey(ax, ay, bx, by);
  const hp = bonds.get(key);
  if (hp === undefined || hp <= 0) {
    return false;
  }

  const next = hp - amount;
  bonds.set(key, next <= 0 ? 0 : next);
  return next <= 0;
}

/** Stress all bonds touching a cell (impact shear). */
export function stressBondsAtCell(
  bonds: BondMap,
  grid: PixelGrid,
  x: number,
  y: number,
  amount: number,
): boolean {
  if (amount <= 0 || !grid[y]?.[x]) {
    return false;
  }

  let broken = false;
  const height = getGridHeight(grid);
  const width = getGridWidth(grid);

  for (const [dx, dy] of CARDINAL) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= width || ny >= height || !grid[ny][nx]) {
      continue;
    }

    if (damageBond(bonds, x, y, nx, ny, amount)) {
      broken = true;
    }
  }

  return broken;
}

/** Compression load: weaken bonds to supporting cells below (larger y). */
export function stressBondsUnderCompression(
  bonds: BondMap,
  grid: PixelGrid,
  x: number,
  y: number,
  amount: number,
): boolean {
  if (amount <= 0 || !grid[y]?.[x]) {
    return false;
  }

  let broken = false;
  const height = getGridHeight(grid);
  const width = getGridWidth(grid);

  for (const [dx, dy] of CARDINAL) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= width || ny >= height || !grid[ny][nx]) {
      continue;
    }

    if (ny <= y) {
      continue;
    }

    if (damageBond(bonds, x, y, nx, ny, amount)) {
      broken = true;
    }
  }

  return broken;
}

/** Spinning objects tear bonds farther from the center of mass. */
export function stressBondsFromRotation(
  bonds: BondMap,
  grid: PixelGrid,
  centerOfMass: { x: number; y: number },
  pixelSize: number,
  angularVelocity: number,
  mass: number,
  balance: PhysicsBalance,
  deltaMs: number,
): boolean {
  const omega = Math.abs(angularVelocity);
  if (omega < 0.35 || bonds.size === 0) {
    return false;
  }

  const scale = balance.bondStressScale ?? 0.018;
  let broken = false;

  for (const key of bonds.keys()) {
    const hp = bonds.get(key) ?? 0;
    if (hp <= 0) {
      continue;
    }

    const { ax, ay, bx, by } = parseBondEdgeKey(key);
    if (!grid[ay]?.[ax] || !grid[by]?.[bx]) {
      bonds.delete(key);
      continue;
    }

    const mx = (ax + bx + 1) * 0.5;
    const my = (ay + by + 1) * 0.5;
    const leverX = mx - centerOfMass.x;
    const leverY = my - centerOfMass.y;
    const lever = Math.sqrt(leverX * leverX + leverY * leverY) * pixelSize;
    const stress = omega * lever * mass * scale * (deltaMs / 16.666);

    if (stress <= 0) {
      continue;
    }

    const next = hp - stress;
    if (next <= 0) {
      bonds.set(key, 0);
      broken = true;
    } else {
      bonds.set(key, next);
    }
  }

  return broken;
}
