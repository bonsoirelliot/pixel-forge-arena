import type { MaterialRegistry } from '@/core/MaterialRegistry';
import { cellKey, gridCellToWorld, worldToGridCell } from '@/core/destruction/gridCoordinates';
import { getExposureProgress } from '@/core/interaction/exposureProgress';
import {
  CARDINAL,
  forEachCell,
  scheduleTransform,
  touchesNeighborMatching,
} from '@/core/interaction/gridUtils';
import { lerpChannelsTint } from '@/core/interaction/progressTint';
import { collectFireSpreadActions } from '@/core/minecraft/fireSpread';
import { collectFreezeActions, applyFreezeExposure } from '@/core/minecraft/freeze';
import { collectMoistureActions } from '@/core/minecraft/moisture';
import { reactPair } from '@/core/minecraft/materialReactions';
import { collectThermalActions, applyHeatExposure } from '@/core/minecraft/thermal';
import { collectTemperatureActions } from '@/core/minecraft/temperature';
import type { MaterialId, PhysicsBalance, Vector2 } from '@/core/types';

function crossNeighborHeatStrength(
  registry: MaterialRegistry,
  targetId: MaterialId,
  neighborId: MaterialId,
): number {
  const conductivity = registry.getThermalConductivity(targetId);

  if (registry.isLiquid(neighborId) && registry.isIgnitionSource(neighborId)) {
    return 1;
  }

  if (registry.isIgnitionSource(neighborId)) {
    return 0.75 + conductivity * 0.2;
  }

  return 0;
}

export interface InteractionGridEntry {
  object: { getCell(x: number, y: number): MaterialId | null; width: number; height: number };
  rustExposure: Map<string, number>;
  burnExposure?: Map<string, number>;
  wetExposure?: Map<string, number>;
  freezeExposure?: Map<string, number>;
  heatExposure?: Map<string, number>;
  cellTemperature?: Map<string, number>;
}

export interface MaterialInteractionEntry extends InteractionGridEntry {
  body: MatterJS.BodyType;
  centerOfMass: Vector2;
}

export type MaterialInteractionAction =
  | { kind: 'transform'; x: number; y: number; materialId: MaterialId }
  | { kind: 'clear'; x: number; y: number }
  | { kind: 'rust_visual'; x: number; y: number; progress: number }
  | { kind: 'burn_visual'; x: number; y: number; progress: number }
  | { kind: 'extinguish_burn'; x: number; y: number }
  | { kind: 'wet_visual'; x: number; y: number; progress: number }
  | { kind: 'dry_visual'; x: number; y: number }
  | { kind: 'freeze_visual'; x: number; y: number; progress: number }
  | { kind: 'heat_visual'; x: number; y: number; progress: number }
  | { kind: 'temperature_visual'; x: number; y: number; progress: number; tint: number };

interface ActionSink {
  scheduled: Set<string>;
  actions: MaterialInteractionAction[];
}

function scheduleTransformInSink(sink: ActionSink, x: number, y: number, materialId: MaterialId): void {
  scheduleTransform(sink.scheduled, sink.actions, x, y, materialId);
}

function createSink(): ActionSink {
  return { scheduled: new Set(), actions: [] };
}

function applyRustExposure(
  entry: InteractionGridEntry,
  registry: MaterialRegistry,
  sink: ActionSink,
  x: number,
  y: number,
  balance: PhysicsBalance,
  tickMs: number,
  activeRust: Set<string>,
): void {
  const key = cellKey(x, y);
  const rustMs = balance.rustExposureMs ?? 3500;
  const exposure = (entry.rustExposure.get(key) ?? 0) + tickMs;
  entry.rustExposure.set(key, exposure);
  activeRust.add(key);

  const progress = getExposureProgress(exposure, rustMs);
  sink.actions.push({ kind: 'rust_visual', x, y, progress });

  if (exposure >= rustMs) {
    const materialId = entry.object.getCell(x, y);
    const oxidizeProduct = materialId ? registry.getOxidizeProduct(materialId) : null;
    if (oxidizeProduct) {
      scheduleTransformInSink(sink, x, y, oxidizeProduct);
    }
    entry.rustExposure.delete(key);
  }
}

function pruneRustExposure(entry: InteractionGridEntry, activeRust: Set<string>): void {
  for (const key of [...entry.rustExposure.keys()]) {
    if (!activeRust.has(key)) {
      entry.rustExposure.delete(key);
    }
  }
}

function getGridNeighbor(
  entry: InteractionGridEntry,
  x: number,
  y: number,
  dx: number,
  dy: number,
): { x: number; y: number; materialId: MaterialId } | null {
  const nx = x + dx;
  const ny = y + dy;
  const materialId = entry.object.getCell(nx, ny);
  if (!materialId) {
    return null;
  }

  return { x: nx, y: ny, materialId };
}

function getWorldNeighborInEntry(
  source: MaterialInteractionEntry,
  x: number,
  y: number,
  dx: number,
  dy: number,
  target: MaterialInteractionEntry,
  pixelSize: number,
): { x: number; y: number; materialId: MaterialId } | null {
  const center = gridCellToWorld(source.body, source.centerOfMass, pixelSize, x, y);
  const lx = dx * pixelSize;
  const ly = dy * pixelSize;
  const cos = Math.cos(source.body.angle);
  const sin = Math.sin(source.body.angle);
  const wx = center.x + cos * lx - sin * ly;
  const wy = center.y + sin * lx + cos * ly;

  const cell = worldToGridCell(
    target.body,
    target.centerOfMass,
    pixelSize,
    wx,
    wy,
    target.object.width,
    target.object.height,
  );

  if (!cell) {
    return null;
  }

  const materialId = target.object.getCell(cell.x, cell.y);
  if (!materialId) {
    return null;
  }

  return { x: cell.x, y: cell.y, materialId };
}

/** Collect material interaction actions within one assembled object. */
export function collectMaterialInteractions(
  entry: InteractionGridEntry,
  registry: MaterialRegistry,
  balance: PhysicsBalance,
  tickMs: number,
): MaterialInteractionAction[] {
  const sink = createSink();
  const activeRust = new Set<string>();

  forEachCell(entry, (x, y, materialId) => {
    for (const [dx, dy] of CARDINAL) {
      const neighbor = getGridNeighbor(entry, x, y, dx, dy);
      if (!neighbor) {
        continue;
      }

      reactPair(
        registry,
        materialId,
        { x, y },
        sink,
        neighbor.materialId,
        { x: neighbor.x, y: neighbor.y },
        sink,
      );
    }

    if (registry.isOxidizable(materialId)) {
      const touchesWater = touchesNeighborMatching(entry, x, y, (neighborId) =>
        registry.isExtinguishingLiquid(neighborId),
      );

      if (touchesWater) {
        applyRustExposure(entry, registry, sink, x, y, balance, tickMs, activeRust);
      }
    }
  });

  pruneRustExposure(entry, activeRust);

  return sink.actions;
}

function pruneExposureKeys(
  exposure: Map<string, number> | undefined,
  active: Set<string>,
): void {
  for (const key of [...(exposure?.keys() ?? [])]) {
    if (!active.has(key)) {
      exposure?.delete(key);
    }
  }
}

function applyCrossEntryNeighborEffects(
  registry: MaterialRegistry,
  balance: PhysicsBalance,
  tickMs: number,
  entryA: MaterialInteractionEntry,
  entryB: MaterialInteractionEntry,
  x: number,
  y: number,
  materialId: MaterialId,
  neighbor: { x: number; y: number; materialId: MaterialId },
  sinkA: ActionSink,
  sinkB: ActionSink,
  activeRustA: Set<string>,
  activeRustB: Set<string>,
  activeFreezeA: Set<string>,
  activeFreezeB: Set<string>,
  activeHeatA: Set<string>,
  activeHeatB: Set<string>,
): void {
  if (registry.isOxidizable(materialId) && registry.isExtinguishingLiquid(neighbor.materialId)) {
    applyRustExposure(entryA, registry, sinkA, x, y, balance, tickMs, activeRustA);
  }

  if (registry.isExtinguishingLiquid(materialId) && registry.isOxidizable(neighbor.materialId)) {
    applyRustExposure(entryB, registry, sinkB, neighbor.x, neighbor.y, balance, tickMs, activeRustB);
  }

  if (registry.isFreezable(materialId) && registry.isLiquid(materialId) && registry.isFreezingSource(neighbor.materialId)) {
    applyFreezeExposure(entryA, registry, sinkA, x, y, balance, tickMs, activeFreezeA);
  }

  if (registry.isFreezingSource(materialId) && registry.isFreezable(neighbor.materialId) && registry.isLiquid(neighbor.materialId)) {
    applyFreezeExposure(entryB, registry, sinkB, neighbor.x, neighbor.y, balance, tickMs, activeFreezeB);
  }

  const coolA = registry.getCoolProduct(materialId);
  if (coolA && registry.isExtinguishingLiquid(neighbor.materialId)) {
    scheduleTransformInSink(sinkA, x, y, coolA);
  }

  const coolB = registry.getCoolProduct(neighbor.materialId);
  if (coolB && registry.isExtinguishingLiquid(materialId)) {
    scheduleTransformInSink(sinkB, neighbor.x, neighbor.y, coolB);
  }

  const heatStrengthA = crossNeighborHeatStrength(registry, materialId, neighbor.materialId);
  if (heatStrengthA > 0) {
    applyHeatExposure(entryA, registry, sinkA, x, y, materialId, balance, tickMs, heatStrengthA, activeHeatA);
  }

  const heatStrengthB = crossNeighborHeatStrength(registry, neighbor.materialId, materialId);
  if (heatStrengthB > 0) {
    applyHeatExposure(entryB, registry, sinkB, neighbor.x, neighbor.y, neighbor.materialId, balance, tickMs, heatStrengthB, activeHeatB);
  }
}

/** Collect interactions between two touching assembled objects. */
export function collectCrossEntryInteractions(
  entryA: MaterialInteractionEntry,
  entryB: MaterialInteractionEntry,
  registry: MaterialRegistry,
  pixelSize: number,
  balance: PhysicsBalance,
  tickMs: number,
): { actionsA: MaterialInteractionAction[]; actionsB: MaterialInteractionAction[] } {
  const sinkA = createSink();
  const sinkB = createSink();
  const activeRustA = new Set<string>();
  const activeRustB = new Set<string>();
  const activeFreezeA = new Set<string>();
  const activeFreezeB = new Set<string>();
  const activeHeatA = new Set<string>();
  const activeHeatB = new Set<string>();
  const seenPairs = new Set<string>();

  forEachCell(entryA, (x, y, materialId) => {
    for (const [dx, dy] of CARDINAL) {
      const neighbor = getWorldNeighborInEntry(entryA, x, y, dx, dy, entryB, pixelSize);
      if (!neighbor) {
        continue;
      }

      const pairId = `${cellKey(x, y)}|${cellKey(neighbor.x, neighbor.y)}`;
      if (seenPairs.has(pairId)) {
        continue;
      }

      seenPairs.add(pairId);

      reactPair(
        registry,
        materialId,
        { x, y },
        sinkA,
        neighbor.materialId,
        { x: neighbor.x, y: neighbor.y },
        sinkB,
      );

      applyCrossEntryNeighborEffects(
        registry,
        balance,
        tickMs,
        entryA,
        entryB,
        x,
        y,
        materialId,
        neighbor,
        sinkA,
        sinkB,
        activeRustA,
        activeRustB,
        activeFreezeA,
        activeFreezeB,
        activeHeatA,
        activeHeatB,
      );
    }
  });

  pruneRustExposure(entryA, activeRustA);
  pruneRustExposure(entryB, activeRustB);
  pruneExposureKeys(entryA.freezeExposure, activeFreezeA);
  pruneExposureKeys(entryB.freezeExposure, activeFreezeB);
  pruneExposureKeys(entryA.heatExposure, activeHeatA);
  pruneExposureKeys(entryB.heatExposure, activeHeatB);

  return { actionsA: sinkA.actions, actionsB: sinkB.actions };
}

export function getImpactDamageMultiplier(
  materialId: MaterialId,
  balance: PhysicsBalance,
  registry?: MaterialRegistry,
): number {
  if (registry?.isHardened(materialId)) {
    return balance.hardenedImpactMultiplier ?? 1.65;
  }

  return 1;
}

export class MaterialInteractionSystem {
  private accumMs = 0;

  constructor(
    private readonly registry: MaterialRegistry,
    private readonly balance: PhysicsBalance,
    private readonly pixelSize: number,
    private readonly areEntriesInContact: (a: MaterialInteractionEntry, b: MaterialInteractionEntry) => boolean,
  ) {}

  update<T extends MaterialInteractionEntry>(
    entries: T[],
    deltaMs: number,
    apply: (entry: T, actions: MaterialInteractionAction[]) => void,
  ): void {
    this.accumMs += deltaMs;
    const tickMs = this.balance.interactionTickMs ?? 250;

    if (this.accumMs < tickMs) {
      return;
    }

    const stepMs = this.accumMs;
    this.accumMs = 0;

    for (const entry of entries) {
      const actions = collectMaterialInteractions(entry, this.registry, this.balance, stepMs);
      const burnActions = collectFireSpreadActions(entry, this.registry, this.balance, stepMs);
      const moistureActions = collectMoistureActions(entry, this.registry, this.balance, stepMs);
      const temperatureActions = collectTemperatureActions(entry, this.registry, this.balance, stepMs);
      const freezeActions = collectFreezeActions(entry, this.registry, this.balance, stepMs);
      const thermalActions = collectThermalActions(entry, this.registry, this.balance, stepMs);
      const merged = [
        ...actions,
        ...burnActions,
        ...moistureActions,
        ...temperatureActions,
        ...freezeActions,
        ...thermalActions,
      ];

      if (merged.length > 0) {
        apply(entry, merged);
      }
    }

    for (let i = 0; i < entries.length; i += 1) {
      for (let j = i + 1; j < entries.length; j += 1) {
        const entryA = entries[i];
        const entryB = entries[j];

        if (!this.areEntriesInContact(entryA, entryB)) {
          continue;
        }

        const { actionsA, actionsB } = collectCrossEntryInteractions(
          entryA,
          entryB,
          this.registry,
          this.pixelSize,
          this.balance,
          stepMs,
        );

        if (actionsA.length > 0) {
          apply(entryA, actionsA);
        }

        if (actionsB.length > 0) {
          apply(entryB, actionsB);
        }
      }
    }
  }
}

/** Blend white → rust tint for in-progress corrosion visuals. */
export function rustProgressTint(progress: number): number {
  return lerpChannelsTint(progress, { r: 255, g: 255, b: 255 }, { r: 0xb4, g: 0x53, b: 0x09 });
}
