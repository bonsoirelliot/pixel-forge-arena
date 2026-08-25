import { wetMassMultiplier, getWetProgress } from '@/core/minecraft/moisture';
import { cellKey } from '@/core/destruction/gridCoordinates';
import { getGridHeight, getGridWidth } from '@/core/PixelGrid';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { PixelGrid } from '@/core/types';
import type { GridRect } from '@/core/physics/decomposeGridToRects';
import { decomposeGridToRects } from '@/core/physics/decomposeGridToRects';
import { surfacePhysicsForGrid, surfacePhysicsForRect, surfacePhysicsForSimulation } from '@/core/physics/materialPhysics';

function rectMass(
  grid: PixelGrid,
  rect: GridRect,
  registry: MaterialRegistry,
  wetExposure?: Map<string, number>,
): number {
  let mass = 0;

  for (let y = rect.y; y < rect.y + rect.h; y += 1) {
    for (let x = rect.x; x < rect.x + rect.w; x += 1) {
      const materialId = grid[y][x];
      if (!materialId) {
        continue;
      }

      const wetMs = registry.getBalance().wetExposureMs ?? 2800;
      const wetExposureMs = wetExposure?.get(cellKey(x, y)) ?? 0;
      const wetProgress = getWetProgress(wetExposureMs, wetMs);
      mass += registry.getPixelMass(materialId) * wetMassMultiplier(wetProgress);
    }
  }

  return mass;
}

export function buildPixelCompoundBody(
  matter: Phaser.Physics.Matter.MatterPhysics,
  grid: PixelGrid,
  pixelSize: number,
  registry: MaterialRegistry,
  anchorX: number,
  anchorY: number,
  wetExposure?: Map<string, number>,
): MatterJS.BodyType | null {
  const rects = decomposeGridToRects(grid);
  if (rects.length === 0) {
    return null;
  }

  const width = getGridWidth(grid);
  const height = getGridHeight(grid);
  const bboxWidth = width * pixelSize;
  const bboxHeight = height * pixelSize;
  const topLeftX = anchorX - bboxWidth / 2;
  const topLeftY = anchorY - bboxHeight / 2;
  const parts: MatterJS.BodyType[] = [];
  const bodySurface = surfacePhysicsForGrid(grid, registry);

  for (const rect of rects) {
    const blockWidth = rect.w * pixelSize;
    const blockHeight = rect.h * pixelSize;
    const px = topLeftX + (rect.x + rect.w / 2) * pixelSize;
    const py = topLeftY + (rect.y + rect.h / 2) * pixelSize;
    const mass = rectMass(grid, rect, registry, wetExposure);
    const density = mass / (blockWidth * blockHeight);
    const partSurface = surfacePhysicsForRect(grid, rect, registry);

    parts.push(
      matter.bodies.rectangle(px, py, blockWidth, blockHeight, {
        density,
        friction: partSurface.friction,
        frictionStatic: partSurface.frictionStatic,
        restitution: partSurface.restitution,
      }),
    );
  }

  return matter.body.create({
    parts,
    friction: bodySurface.friction,
    frictionStatic: bodySurface.frictionStatic,
    restitution: bodySurface.restitution,
    frictionAir: bodySurface.frictionAir,
  });
}

export function buildSinglePixelBody(
  matter: Phaser.Physics.Matter.MatterPhysics,
  materialId: string,
  pixelSize: number,
  registry: MaterialRegistry,
  worldX: number,
  worldY: number,
): MatterJS.BodyType {
  const pixelMass = registry.getPixelMass(materialId);
  const density = pixelMass / (pixelSize * pixelSize);
  const surface = surfacePhysicsForSimulation(registry.getSurfacePhysics(materialId));

  return matter.bodies.rectangle(worldX, worldY, pixelSize, pixelSize, {
    density,
    friction: surface.friction,
    frictionStatic: surface.frictionStatic,
    restitution: surface.restitution,
    frictionAir: surface.frictionAir,
  });
}
