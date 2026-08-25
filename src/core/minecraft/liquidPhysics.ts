import Phaser from 'phaser';

import type { PhysicsBalance } from '@/core/types';

export interface LiquidDragConfig {
  dragFactor: number;
  maxFallSpeed: number;
  horizontalDrag: number;
}

export interface LiquidBodyRef {
  body: MatterJS.BodyType;
  materialId: string;
}

const DEFAULT_WATER: LiquidDragConfig = {
  dragFactor: 0.88,
  maxFallSpeed: 0.45,
  horizontalDrag: 0.92,
};

const DEFAULT_LAVA: LiquidDragConfig = {
  dragFactor: 0.78,
  maxFallSpeed: 0.18,
  horizontalDrag: 0.85,
};

export function getLiquidDragConfig(materialId: string): LiquidDragConfig | null {
  if (materialId === 'water') {
    return DEFAULT_WATER;
  }
  if (materialId === 'lava') {
    return DEFAULT_LAVA;
  }
  return null;
}

function findExternalLiquidOverlap(
  body: MatterJS.BodyType,
  liquidBodies: LiquidBodyRef[],
): LiquidBodyRef | null {
  let found: LiquidBodyRef | null = null;

  for (const liquid of liquidBodies) {
    if (liquid.body.id === body.id) {
      continue;
    }

    const b = liquid.body.bounds;
    const p = body.position;
    if (p.x >= b.min.x && p.x <= b.max.x && p.y >= b.min.y && p.y <= b.max.y) {
      if (liquid.materialId === 'water') {
        return liquid;
      }
      found = liquid;
    }
  }

  return found;
}

/** Returns true if body center overlaps another entry's liquid bounds (not self). */
export function isBodySubmergedInExternalLiquid(
  body: MatterJS.BodyType,
  liquidBodies: LiquidBodyRef[],
): boolean {
  return findExternalLiquidOverlap(body, liquidBodies) !== null;
}

/** Which external liquid the body is inside (water takes priority over lava). */
export function getExternalLiquidMaterial(
  body: MatterJS.BodyType,
  liquidBodies: LiquidBodyRef[],
): string | null {
  return findExternalLiquidOverlap(body, liquidBodies)?.materialId ?? null;
}

/** The external liquid body the given body overlaps (water prioritized), or null. */
export function getExternalLiquidBody(
  body: MatterJS.BodyType,
  liquidBodies: LiquidBodyRef[],
): LiquidBodyRef | null {
  return findExternalLiquidOverlap(body, liquidBodies);
}

/** @deprecated Use isBodySubmergedInExternalLiquid — self-overlap caused liquids to freeze in air. */
export function isBodySubmergedInLiquid(
  body: MatterJS.BodyType,
  liquidBodies: LiquidBodyRef[],
): boolean {
  return isBodySubmergedInExternalLiquid(body, liquidBodies);
}

/** Linear drag force opposing velocity; cap downward speed only. */
export function applyLiquidDragToBody(
  matter: Phaser.Physics.Matter.MatterPhysics,
  body: MatterJS.BodyType,
  config: LiquidDragConfig,
  balance: PhysicsBalance,
): void {
  const scale = balance.liquidDragScale ?? 1;
  const mass = body.mass ?? 1;
  const vx = body.velocity.x;
  const vy = body.velocity.y;

  const dragX = (1 - config.horizontalDrag) * scale * 0.14;
  const dragY = (1 - config.dragFactor) * scale * 0.14;

  matter.body.applyForce(body, body.position, {
    x: -vx * dragX * mass,
    y: -vy * dragY * mass,
  });

  if (vy > config.maxFallSpeed) {
    matter.body.setVelocity(body, {
      x: body.velocity.x,
      y: config.maxFallSpeed,
    });
  }
}
