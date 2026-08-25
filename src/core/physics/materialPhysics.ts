import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { MaterialSurfacePhysics, PixelGrid } from '@/core/types';
import type { GridRect } from '@/core/physics/decomposeGridToRects';

const DEFAULT_SURFACE: MaterialSurfacePhysics = {
  friction: 0.75,
  frictionStatic: 0.85,
  restitution: 0.05,
  frictionAir: 0.04,
};

function weightedSurfaceAverage(
  samples: { mass: number; physics: MaterialSurfacePhysics }[],
): MaterialSurfacePhysics {
  let totalMass = 0;
  let friction = 0;
  let frictionStatic = 0;
  let restitution = 0;
  let frictionAir = 0;

  for (const sample of samples) {
    totalMass += sample.mass;
    friction += sample.physics.friction * sample.mass;
    frictionStatic += sample.physics.frictionStatic * sample.mass;
    restitution += sample.physics.restitution * sample.mass;
    frictionAir += sample.physics.frictionAir * sample.mass;
  }

  if (totalMass <= 0) {
    return { ...DEFAULT_SURFACE };
  }

  return {
    friction: friction / totalMass,
    frictionStatic: frictionStatic / totalMass,
    restitution: restitution / totalMass,
    frictionAir: frictionAir / totalMass,
  };
}

function collectRectSamples(
  grid: PixelGrid,
  rect: GridRect,
  registry: MaterialRegistry,
): { mass: number; physics: MaterialSurfacePhysics }[] {
  const samples: { mass: number; physics: MaterialSurfacePhysics }[] = [];

  for (let y = rect.y; y < rect.y + rect.h; y += 1) {
    for (let x = rect.x; x < rect.x + rect.w; x += 1) {
      const materialId = grid[y][x];
      if (!materialId) {
        continue;
      }

      samples.push({
        mass: registry.getPixelMass(materialId),
        physics: registry.getSurfacePhysics(materialId),
      });
    }
  }

  return samples;
}

export const BOUNCY_RESTITUTION = 0.35;

/** Use authored surface values as-is (no artificial bounce boost). */
export function surfacePhysicsForSimulation(physics: MaterialSurfacePhysics): MaterialSurfacePhysics {
  return physics;
}

export function isBouncySurface(physics: MaterialSurfacePhysics): boolean {
  return physics.restitution > BOUNCY_RESTITUTION;
}

export function getDefaultSurfacePhysics(): MaterialSurfacePhysics {
  return { ...DEFAULT_SURFACE };
}

export function surfacePhysicsForRect(
  grid: PixelGrid,
  rect: GridRect,
  registry: MaterialRegistry,
): MaterialSurfacePhysics {
  return surfacePhysicsForSimulation(weightedSurfaceAverage(collectRectSamples(grid, rect, registry)));
}

export function surfacePhysicsForGrid(
  grid: PixelGrid,
  registry: MaterialRegistry,
): MaterialSurfacePhysics {
  const samples: { mass: number; physics: MaterialSurfacePhysics }[] = [];

  for (let y = 0; y < grid.length; y += 1) {
    for (let x = 0; x < (grid[y]?.length ?? 0); x += 1) {
      const materialId = grid[y][x];
      if (!materialId) {
        continue;
      }

      samples.push({
        mass: registry.getPixelMass(materialId),
        physics: registry.getSurfacePhysics(materialId),
      });
    }
  }

  return surfacePhysicsForSimulation(weightedSurfaceAverage(samples));
}
