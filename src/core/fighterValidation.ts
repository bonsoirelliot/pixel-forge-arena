import { BODY_PARTS, type BodyPartId } from '@/core/fighterTemplate';
import { splitGridIntoComponents } from '@/core/physics/gridConnectivity';
import type { PixelGrid } from '@/core/types';

const MIN_CORE_PIXELS = 8;
const MIN_TOTAL_PIXELS = 18;

export type FighterReadinessIssue = 'missing_core' | 'too_small' | 'disconnected';

export function bodyPartCoverage(grid: PixelGrid, partId: BodyPartId): number {
  const part = BODY_PARTS.find((candidate) => candidate.id === partId);
  if (!part) return 0;
  return part.cells.filter(([x, y]) => Boolean(grid[y]?.[x])).length / part.cells.length;
}

/** Completeness remains useful for hints, but is no longer required for battle. */
export function isBodyPartComplete(grid: PixelGrid, partId: BodyPartId): boolean {
  return bodyPartCoverage(grid, partId) === 1;
}

export function getIncompleteBodyParts(grid: PixelGrid): BodyPartId[] {
  return BODY_PARTS.filter((part) => !isBodyPartComplete(grid, part.id)).map((part) => part.id);
}

export function getFighterReadinessIssue(grid: PixelGrid): FighterReadinessIssue | null {
  const torso = BODY_PARTS.find((part) => part.id === 'torso')!;
  const corePixels = torso.cells.filter(([x, y]) => Boolean(grid[y]?.[x])).length;
  if (corePixels < MIN_CORE_PIXELS) return 'missing_core';
  if (grid.flat().filter(Boolean).length < MIN_TOTAL_PIXELS) return 'too_small';
  if (splitGridIntoComponents(grid).length !== 1) return 'disconnected';
  return null;
}

export function isFighterReadyForBattle(grid: PixelGrid): boolean {
  return getFighterReadinessIssue(grid) === null;
}

export function formatIncompletePartsMessage(_partIds: BodyPartId[]): string {
  return 'Укрепи ядро и соедини все части бойца';
}
