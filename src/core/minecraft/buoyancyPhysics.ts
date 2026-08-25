import Phaser from 'phaser';

import type { MaterialRegistry } from '@/core/MaterialRegistry';

const WATER_DENSITY = 0.55;
/** Lava is denser — only very light objects get noticeable lift. */
const LAVA_DENSITY = 1.35;

/** Fraction (0–1) of the body's height that sits below the liquid surface. */
export function computeSubmergedFraction(body: MatterJS.BodyType, liquidTopY: number): number {
  const top = body.bounds.min.y;
  const bottom = body.bounds.max.y;
  const height = bottom - top;
  if (height <= 0) {
    return 0;
  }

  const submerged = Phaser.Math.Clamp(bottom - Math.max(top, liquidTopY), 0, height);
  return submerged / height;
}

/**
 * Archimedes-style buoyancy: lift ∝ displaced volume (submerged fraction).
 * Net upward force ramps to zero at the natural floating waterline, so objects
 * bob smoothly instead of snapping when they touch the surface.
 */
export function applyBuoyancy(
  matter: Phaser.Physics.Matter.MatterPhysics,
  body: MatterJS.BodyType,
  liquidMaterial: string,
  averageDensity: number,
  scale: number,
  submergedFraction: number,
): void {
  if (liquidMaterial !== 'water' && liquidMaterial !== 'lava') {
    return;
  }

  if (submergedFraction <= 0) {
    return;
  }

  const threshold = liquidMaterial === 'lava' ? LAVA_DENSITY : WATER_DENSITY;

  // Displaced fluid "weight" vs body weight. Positive → floats up, else gravity sinks it.
  const net = threshold * submergedFraction - averageDensity;
  if (net <= 0) {
    return;
  }

  const lift = net * scale * (body.mass ?? 1);
  matter.body.applyForce(body, body.position, { x: 0, y: -lift });
}

export function estimateEntryAverageDensity(
  registry: MaterialRegistry,
  materialCounts: Map<string, number>,
): number {
  let totalMass = 0;
  let count = 0;

  for (const [materialId, pixels] of materialCounts) {
    totalMass += registry.getPhysicalProperties(materialId).density * pixels;
    count += pixels;
  }

  return count > 0 ? totalMass / count : 1;
}
