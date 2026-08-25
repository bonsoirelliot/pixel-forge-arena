import Phaser from 'phaser';

import { computeCollisionDamage, computeImpactSpeed } from '@/core/destruction/collisionDamage';
import { applyBlastResistance } from '@/core/minecraft/blastResistance';
import { applyBuoyancy, computeSubmergedFraction } from '@/core/minecraft/buoyancyPhysics';
import {
  computeExplosionCellDamage,
  computeExplosionKnockbackImpulse,
  type ExplosionSpec,
} from '@/core/minecraft/explosionDamage';
import { burnProgressTint } from '@/core/minecraft/fireSpread';
import {
  averagePorousWetProgress,
  getCellWetProgress,
  wetDamageMultiplier,
  wetProgressTint,
} from '@/core/minecraft/moisture';
import { freezeProgressTint } from '@/core/minecraft/freeze';
import { heatProgressTint } from '@/core/minecraft/thermal';
import {
  consumeFallLanding,
  createFallTracker,
  updateFallTracker,
  type FallTracker,
} from '@/core/minecraft/fallDamage';
import {
  applySlipperinessPhysics,
  defaultSurfaceContact,
  mergeSurfaceContact,
  type SurfaceContactInfo,
} from '@/core/minecraft/slipperinessPhysics';
import { applyTerminalVelocity } from '@/core/minecraft/terminalVelocity';
import {
  applyKnockbackAtPoint,
  applyKnockbackToBody,
  computeKnockbackImpulse,
  pickKnockbackNormal,
  pickPairContactPoint,
} from '@/core/minecraft/knockback';
import {
  applyLiquidDragToBody,
  getExternalLiquidBody,
  getExternalLiquidMaterial,
  getLiquidDragConfig,
  isBodySubmergedInExternalLiquid,
} from '@/core/minecraft/liquidPhysics';
import {
  computeCrushBreakingDelta,
  crushBreakingDeltaToDamage,
} from '@/core/physics/impactBreaking';
import { BOUNCY_RESTITUTION, isBouncySurface } from '@/core/physics/materialPhysics';
import {
  cellKey,
  computeGridBBoxCenterWorld,
  crackHashSeed,
  createFakeFloorBody,
  gridCellToWorld,
  worldToGridCell,
} from '@/core/destruction/gridCoordinates';
import {
  createHpGrid,
  createHpGridFromComponent,
  getMaxHp,
  isBroken,
  isCracked,
  type HpGrid,
} from '@/core/destruction/pixelHealthGrid';
import type { MaterialRegistry } from '@/core/MaterialRegistry';
import { PixelObject } from '@/core/PixelObject';
import { countPixels } from '@/core/PixelGrid';
import { isGridEmpty } from '@/core/physics/aggregateGrid';
import { splitGridIntoComponents, type GridComponent } from '@/core/physics/gridConnectivity';
import {
  createBondMap,
  getBrokenBondSet,
  rebuildBondsAtCell,
  removeBondsAtCell,
  stressBondsAtCell,
  stressBondsFromRotation,
  stressBondsUnderCompression,
  type BondMap,
} from '@/core/physics/pixelBonds';
import {
  buildPixelCompoundBody,
  buildSinglePixelBody,
} from '@/core/physics/buildPixelCompoundBody';
import type { MaterialId, Vector2 } from '@/core/types';
import { drawPixelCracks } from '@/render/drawPixelCracks';
import {
  createMaterialPixel,
  playInteractionPulse,
  resetMaterialPixelTint,
  tintMaterialPixel,
  updateMaterialPixelTexture,
} from '@/render/materialPixel';
import {
  getImpactDamageMultiplier,
  MaterialInteractionSystem,
  rustProgressTint,
  type InteractionGridEntry,
  type MaterialInteractionAction,
  type MaterialInteractionEntry,
} from '@/systems/MaterialInteractionSystem';
import { InteractionFeedbackSystem } from '@/systems/InteractionFeedbackSystem';

export interface PixelVisual {
  sprite: Phaser.GameObjects.Sprite;
  cracks: Phaser.GameObjects.Graphics;
}

export interface DestructibleEntry extends InteractionGridEntry {
  id: number;
  object: PixelObject;
  hpGrid: HpGrid;
  body: MatterJS.BodyType;
  container: Phaser.GameObjects.Container;
  centerOfMass: Vector2;
  pixelVisuals: Map<string, PixelVisual>;
  needsPhysicsRebuild: boolean;
  burnExposure: Map<string, number>;
  wetExposure: Map<string, number>;
  freezeExposure: Map<string, number>;
  heatExposure: Map<string, number>;
  bondHp: BondMap;
  cellTemperature: Map<string, number>;
  wetPhysicsSynced: boolean;
  /** Anchored target (puzzle goal): body stays static and never splits/slides. */
  keepStatic: boolean;
  /**
   * Battle fighter: erodes cell-by-cell but never shears into large chunks from
   * broken bonds. Only genuine grid disconnection (a severed part) splits it off.
   */
  cohesive: boolean;
}

interface PixelShard {
  body: MatterJS.BodyType;
  sprite: Phaser.GameObjects.Sprite;
  hp: number;
  maxHp: number;
  cracked: boolean;
  materialId: MaterialId;
  cracks: Phaser.GameObjects.Graphics;
  fallTracker: FallTracker;
}

const DESTRUCTIBLE_LABEL = 'destructible';
const SHARD_LABEL = 'shard';

export interface MeleeStrikeResult {
  count: number;
  materialId?: MaterialId;
  worldX?: number;
  worldY?: number;
}

export class DestructionSystem {
  private readonly entries = new Map<number, DestructibleEntry>();
  private readonly bodyToEntry = new Map<number, DestructibleEntry>();
  private readonly shards: PixelShard[] = [];
  private readonly cellCooldown = new Map<string, number>();
  private readonly pairImpactCooldown = new Map<string, number>();
  private readonly fallTrackers = new Map<number, FallTracker>();
  private readonly materialInteractions: MaterialInteractionSystem;
  private readonly feedback: InteractionFeedbackSystem;
  private readonly collisionFxCooldown = new Map<string, number>();
  private detonating = false;
  private nextId = 1;
  private floorTopY = 560;
  private cellBrokenHandler: ((entryId: number, cellX: number, cellY: number) => void) | null = null;
  private readonly roleIncomingDamageMul: Record<'player' | 'enemy', number> = {
    player: 1,
    enemy: 1,
  };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly materials: MaterialRegistry,
    private readonly pixelSize: number,
  ) {
    this.feedback = new InteractionFeedbackSystem(scene, materials);
    this.materialInteractions = new MaterialInteractionSystem(
      this.materials,
      this.materials.getBalance(),
      this.pixelSize,
      (a, b) => this.areEntriesInContact(a, b),
    );
  }

  unlockFeedbackAudio(): void {
    this.feedback.unlockAudio();
  }

  wakeBody(body: MatterJS.BodyType): void {
    this.scene.matter.body.set(body, { isSleeping: false, sleepCounter: 0 });
  }

  playDropFeedback(x: number, y: number, materialId?: MaterialId): void {
    this.feedback.unlockAudio();
    this.feedback.playDrop(x, y, materialId);
  }

  setCellBrokenHandler(
    handler: ((entryId: number, cellX: number, cellY: number) => void) | null,
  ): void {
    this.cellBrokenHandler = handler;
  }

  /** Scale all damage taken by battle fighters (melee, hops, crush — one place). */
  setRoleIncomingDamageMul(role: 'player' | 'enemy', mul: number): void {
    this.roleIncomingDamageMul[role] = mul;
  }

  private defenderDamageMul(entry: DestructibleEntry): number {
    const role = (entry.body.plugin as { battleRole?: string }).battleRole;
    if (role === 'player' || role === 'enemy') {
      return this.roleIncomingDamageMul[role];
    }
    return 1;
  }

  /** Anchor an entry so it stays put and takes damage in place (puzzle target). */
  setEntryStatic(id: number, isStatic: boolean): void {
    const entry = this.entries.get(id);
    if (!entry) {
      return;
    }

    entry.keepStatic = isStatic;
    this.scene.matter.body.setStatic(entry.body, isStatic);
  }

  /** Mark an entry as a cohesive fighter that erodes instead of shearing into chunks. */
  setEntryCohesive(id: number, cohesive: boolean): void {
    const entry = this.entries.get(id);
    if (entry) {
      entry.cohesive = cohesive;
    }
  }

  getEntry(id: number): DestructibleEntry | undefined {
    return this.entries.get(id);
  }

  /**
   * Auto-battle melee: damage the intact cells of entry `id` closest to a world
   * point (the attacker). Returns how many cells were hit + first strike info.
   */
  attackNearestCells(
    id: number,
    fromX: number,
    fromY: number,
    damage: number,
    attacker: MatterJS.BodyType,
    maxCells = 2,
  ): MeleeStrikeResult {
    const entry = this.entries.get(id);
    if (!entry || damage <= 0) {
      return { count: 0 };
    }

    const candidates: { x: number; y: number; dist: number }[] = [];
    for (let y = 0; y < entry.object.height; y += 1) {
      for (let x = 0; x < entry.object.width; x += 1) {
        if (!entry.object.getCell(x, y) || entry.hpGrid[y][x] <= 0) {
          continue;
        }
        const world = gridCellToWorld(entry.body, entry.centerOfMass, this.pixelSize, x, y);
        candidates.push({ x, y, dist: Math.hypot(world.x - fromX, world.y - fromY) });
      }
    }

    if (candidates.length === 0) {
      return { count: 0 };
    }

    candidates.sort((a, b) => a.dist - b.dist);
    const count = Math.min(maxCells, candidates.length);
    const first = candidates[0];
    const firstMaterial = entry.object.getCell(first.x, first.y) ?? undefined;
    const firstWorld = gridCellToWorld(entry.body, entry.centerOfMass, this.pixelSize, first.x, first.y);
    for (let i = 0; i < count; i += 1) {
      this.damageCell(entry, candidates[i].x, candidates[i].y, damage, attacker);
    }
    return {
      count,
      materialId: firstMaterial ?? undefined,
      worldX: firstWorld.x,
      worldY: firstWorld.y,
    };
  }

  /**
   * Restore missing/damaged cells from the fighter's spawn template.
   * Returns how many cells were healed.
   */
  healFighterFromTemplate(entryId: number, template: import('@/core/types').PixelGrid, fraction: number): number {
    const entry = this.entries.get(entryId);
    if (!entry) {
      return 0;
    }

    const missing: { x: number; y: number; material: import('@/core/types').MaterialId }[] = [];
    const damaged: { x: number; y: number }[] = [];

    for (let y = 0; y < template.length; y += 1) {
      for (let x = 0; x < (template[y]?.length ?? 0); x += 1) {
        const material = template[y][x];
        if (!material) {
          continue;
        }
        const hp = entry.hpGrid[y]?.[x] ?? 0;
        const current = entry.object.getCell(x, y);
        if (!current || hp <= 0) {
          missing.push({ x, y, material });
        } else {
          const maxHp = getMaxHp(entry.object.grid, x, y, this.materials);
          if (hp < maxHp) {
            damaged.push({ x, y });
          }
        }
      }
    }

    let healed = 0;
    for (const { x, y } of damaged) {
      const maxHp = getMaxHp(entry.object.grid, x, y, this.materials);
      entry.hpGrid[y][x] = maxHp;
      const visual = entry.pixelVisuals.get(cellKey(x, y));
      visual?.cracks.setVisible(false);
      const mat = entry.object.getCell(x, y);
      if (mat && visual) {
        resetMaterialPixelTint(visual.sprite);
      }
      healed += 1;
    }

    const restoreCount = Math.max(1, Math.ceil(missing.length * fraction));
    for (let i = 0; i < Math.min(restoreCount, missing.length); i += 1) {
      const pick = missing.splice(Math.floor(Math.random() * missing.length), 1)[0];
      if (pick && this.restoreCell(entry, pick.x, pick.y, pick.material)) {
        healed += 1;
      }
    }

    if (healed > 0) {
      entry.needsPhysicsRebuild = true;
    }
    return healed;
  }

  private restoreCell(
    entry: DestructibleEntry,
    cellX: number,
    cellY: number,
    materialId: import('@/core/types').MaterialId,
  ): boolean {
    if (entry.object.getCell(cellX, cellY)) {
      return false;
    }

    entry.object.setCell(cellX, cellY, materialId);
    entry.hpGrid[cellY][cellX] = getMaxHp(entry.object.grid, cellX, cellY, this.materials);
    rebuildBondsAtCell(
      entry.object.grid,
      entry.bondHp,
      cellX,
      cellY,
      this.materials,
      this.materials.getBalance(),
    );

    const lx = (cellX + 0.5) * this.pixelSize - entry.centerOfMass.x * this.pixelSize;
    const ly = (cellY + 0.5) * this.pixelSize - entry.centerOfMass.y * this.pixelSize;
    const sprite = createMaterialPixel(
      this.scene,
      this.materials,
      materialId,
      lx,
      ly,
      this.pixelSize,
      false,
    );
    sprite.clearMask();
    const cracks = this.scene.make.graphics({}, false);
    cracks.setPosition(lx - this.pixelSize / 2, ly - this.pixelSize / 2);
    cracks.setVisible(false);
    entry.pixelVisuals.set(cellKey(cellX, cellY), { sprite, cracks });
    entry.container.add(sprite);
    entry.container.add(cracks);
    playInteractionPulse(this.scene, sprite);
    return true;
  }

  private notifyCellBroken(entryId: number, cellX: number, cellY: number): void {
    this.cellBrokenHandler?.(entryId, cellX, cellY);
  }

  private areEntriesInContact(
    entryA: MaterialInteractionEntry,
    entryB: MaterialInteractionEntry,
  ): boolean {
    if (entryA.body.isStatic && entryB.body.isStatic) {
      return false;
    }

    const collision = this.scene.matter.collision.collides(
      entryA.body,
      entryB.body,
      null,
    ) as { collided?: boolean } | null;

    if (collision?.collided) {
      return true;
    }

    const pad = this.pixelSize * 0.75;
    const a = entryA.body.bounds;
    const b = entryB.body.bounds;

    return (
      a.min.x - pad < b.max.x &&
      a.max.x + pad > b.min.x &&
      a.min.y - pad < b.max.y &&
      a.max.y + pad > b.min.y
    );
  }

  setup(): void {
    const world = this.scene.matter.world;

    world.on('collisionstart', (event: Phaser.Physics.Matter.Events.CollisionStartEvent) => {
      for (const pair of event.pairs) {
        this.handleCollisionPair(pair, true);
      }
    });
  }

  register(
    object: PixelObject,
    body: MatterJS.BodyType,
    container: Phaser.GameObjects.Container,
    centerOfMass: Vector2,
    pixelVisuals: Map<string, PixelVisual>,
  ): DestructibleEntry {
    const id = this.nextId;
    this.nextId += 1;

    body.label = DESTRUCTIBLE_LABEL;
    (body.plugin as { destructibleId?: number }).destructibleId = id;

    const entry: DestructibleEntry = {
      id,
      object,
      hpGrid: createHpGrid(object.grid, this.materials),
      body,
      container,
      centerOfMass,
      pixelVisuals,
      rustExposure: new Map(),
      burnExposure: new Map(),
      wetExposure: new Map(),
      freezeExposure: new Map(),
      heatExposure: new Map(),
      bondHp: createBondMap(object.grid, this.materials, this.materials.getBalance()),
      cellTemperature: new Map(),
      wetPhysicsSynced: false,
      needsPhysicsRebuild: false,
      keepStatic: false,
      cohesive: false,
    };

    this.entries.set(id, entry);
    this.linkBodyParts(entry, body);
    this.fallTrackers.set(body.id, createFallTracker());
    this.syncVisuals();

    return entry;
  }

  update(deltaMs: number): void {
    this.syncVisuals();
    this.processLiquidPhysics(deltaMs);
    this.processAirAndSurfacePhysics();
    this.processTerminalVelocity();
    this.processFallPhysics();
    this.processMaterialInteractions(deltaMs);
    this.processStructuralStress(deltaMs);
    this.processRestingLoad(deltaMs);
    this.correctAllFloorPenetration();
  }

  private processAirAndSurfacePhysics(): void {
    const liquids = this.collectLiquidBodies();
    const balance = this.materials.getBalance();
    const buoyancyScale = balance.buoyancyScale ?? 0.0011;
    const lavaBuoyancyScale = balance.lavaBuoyancyScale ?? 0.00045;

    for (const entry of this.entries.values()) {
      const grounded = this.isBodyGrounded(entry.body);
      const liquid = getExternalLiquidBody(entry.body, liquids);

      if (liquid && (liquid.materialId === 'water' || liquid.materialId === 'lava')) {
        const submergedFraction = computeSubmergedFraction(
          entry.body,
          liquid.body.bounds.min.y,
        );
        const scaleForLiquid =
          liquid.materialId === 'lava' ? lavaBuoyancyScale : buoyancyScale;
        applyBuoyancy(
          this.scene.matter,
          entry.body,
          liquid.materialId,
          this.entryAverageDensity(entry),
          scaleForLiquid,
          submergedFraction,
        );
      }

      const surface = this.resolveSurfaceContact(entry.body);
      applySlipperinessPhysics(this.scene.matter, entry.body, surface, grounded);
    }
  }

  private processTerminalVelocity(): void {
    const liquids = this.collectLiquidBodies();
    const maxFall = this.materials.getBalance().terminalVelocityY ?? 14;

    for (const entry of this.entries.values()) {
      const grounded = this.isBodyGrounded(entry.body);
      const inLiquid = isBodySubmergedInExternalLiquid(entry.body, liquids);
      applyTerminalVelocity(this.scene.matter, entry.body, maxFall, grounded, inLiquid);
    }

    for (const shard of this.shards) {
      const grounded = this.isBodyGrounded(shard.body);
      const inLiquid = isBodySubmergedInExternalLiquid(shard.body, liquids);
      applyTerminalVelocity(this.scene.matter, shard.body, maxFall, grounded, inLiquid);
    }
  }

  private entryAverageDensity(entry: DestructibleEntry): number {
    let sum = 0;
    let count = 0;

    for (let y = 0; y < entry.object.height; y += 1) {
      for (let x = 0; x < entry.object.width; x += 1) {
        const materialId = entry.object.getCell(x, y);
        if (!materialId) {
          continue;
        }

        sum += this.materials.getPhysicalProperties(materialId).density;
        count += 1;
      }
    }

    return count > 0 ? sum / count : 1;
  }

  /** Grid-derived mass — static Matter bodies report Infinity. */
  private resolveEntryMass(entry: DestructibleEntry): number {
    let mass = 0;

    for (let y = 0; y < entry.object.height; y += 1) {
      for (let x = 0; x < entry.object.width; x += 1) {
        const materialId = entry.object.getCell(x, y);
        if (materialId) {
          mass += this.materials.getPixelMass(materialId);
        }
      }
    }

    return Math.max(0.005, mass);
  }

  private resolveBodyMass(body: MatterJS.BodyType): number {
    // Prefer pixel-based mass for entries so striker/target use the same metric
    // (Matter's body.mass differs slightly due to density rounding → spurious breaks).
    const entry = this.resolveEntry(body);
    if (entry) {
      return this.resolveEntryMass(entry);
    }

    const shard = this.shards.find((s) => s.body.id === body.id);
    if (shard) {
      return this.materials.getPixelMass(shard.materialId);
    }

    if (!body.isStatic && Number.isFinite(body.mass) && body.mass > 0) {
      return body.mass;
    }

    return 0.01;
  }

  private resolveSurfaceContact(body: MatterJS.BodyType): SurfaceContactInfo {
    const balance = this.materials.getBalance();
    let contact = defaultSurfaceContact();

    if (body.bounds.max.y >= this.floorTopY - 2) {
      contact = mergeSurfaceContact(contact, 'stone', balance.floorSlipperiness ?? 0.6);
    }

    for (const entry of this.entries.values()) {
      if (entry.body.id === body.id) {
        continue;
      }

      if (!this.isStackedOnTop(body, entry.body)) {
        continue;
      }

      const cells = this.findContactCellsUnder(entry, body);
      for (const cell of cells) {
        const materialId = entry.object.getCell(cell.x, cell.y);
        if (!materialId) {
          continue;
        }

        contact = mergeSurfaceContact(
          contact,
          materialId,
          this.materials.getSlipperiness(materialId),
        );
      }
    }

    return contact;
  }

  triggerExplosion(x: number, y: number, power?: number, radius?: number): void {
    if (this.detonating) {
      return;
    }

    this.detonating = true;
    const balance = this.materials.getBalance();
    const spec: ExplosionSpec = {
      x,
      y,
      power: power ?? balance.explosionPower ?? 14,
      radius: radius ?? balance.explosionRadius ?? 96,
      blastImpactThreshold: balance.blastImpactThreshold ?? 3.5,
    };

    const floorBody = createFakeFloorBody(this.floorTopY);
    const entries = [...this.entries.values()];

    for (const entry of entries) {
      if (!this.entries.has(entry.id)) {
        continue;
      }

      for (let cy = 0; cy < entry.object.height; cy += 1) {
        for (let cx = 0; cx < entry.object.width; cx += 1) {
          if (!entry.object.getCell(cx, cy)) {
            continue;
          }

          const world = gridCellToWorld(
            entry.body,
            entry.centerOfMass,
            this.pixelSize,
            cx,
            cy,
          );
          const materialId = entry.object.getCell(cx, cy)!;
          const damage = computeExplosionCellDamage(
            spec,
            world.x,
            world.y,
            this.materials.getBlastResistance(materialId),
          );

          if (damage > 0) {
            this.damageCell(entry, cx, cy, damage, floorBody);
          }
        }
      }

      const impulse = computeExplosionKnockbackImpulse(
        spec,
        entry.body.position.x,
        entry.body.position.y,
        entry.body.mass ?? 1,
      );

      if (impulse.x !== 0 || impulse.y !== 0) {
        applyKnockbackToBody(this.scene.matter, entry.body, impulse);
      }
    }

    for (const shard of [...this.shards]) {
      const impulse = computeExplosionKnockbackImpulse(
        spec,
        shard.body.position.x,
        shard.body.position.y,
        shard.body.mass ?? 1,
      );

      if (impulse.x !== 0 || impulse.y !== 0) {
        applyKnockbackToBody(this.scene.matter, shard.body, impulse);
      }
    }

    this.feedback.playExplosion(x, y, spec.power);
    this.detonating = false;
  }

  private detonateTntCell(entry: DestructibleEntry, cellX: number, cellY: number): void {
    const world = gridCellToWorld(
      entry.body,
      entry.centerOfMass,
      this.pixelSize,
      cellX,
      cellY,
    );

    this.destroyPixelVisual(entry, cellX, cellY);

    this.clearCellOccupancy(entry, cellX, cellY);
    entry.burnExposure.delete(cellKey(cellX, cellY));

    const entryId = entry.id;
    this.triggerExplosion(world.x, world.y);

    if (!this.entries.has(entryId)) {
      return;
    }

    if (isGridEmpty(entry.object.grid)) {
      this.removeEntry(entryId);
      return;
    }

    this.trySplitOrRebuildEntry(entry);
  }

  private checkTntCollisionDetonation(
    bodyA: MatterJS.BodyType,
    bodyB: MatterJS.BodyType,
    pair: Phaser.Types.Physics.Matter.MatterCollisionPair,
    impactSpeed: number,
  ): void {
    const threshold = this.materials.getBalance().tntImpactThreshold ?? 0.65;
    if (impactSpeed < threshold) {
      return;
    }

    for (const body of [bodyA, bodyB]) {
      if (body.isStatic) {
        continue;
      }

      const entry = this.resolveEntry(body);
      if (!entry || !this.entryContainsMaterial(entry, 'tnt')) {
        continue;
      }

      const contact = this.pickContactPoint(pair, entry.body);
      const cell =
        this.findDamagedCell(entry, contact.x, contact.y) ??
        this.findNearestMaterialCell(entry, contact.x, contact.y, 'tnt', this.pixelSize * 2.5);

      if (cell && entry.object.getCell(cell.x, cell.y) === 'tnt') {
        this.detonateTntCell(entry, cell.x, cell.y);
        return;
      }
    }
  }

  private tryDetonateBottomTntOnLanding(entry: DestructibleEntry, fallSpeed: number): void {
    // Any real drop detonates — terminal velocity caps around 0.52 in this sim.
    const threshold = Math.min(
      0.28,
      (this.materials.getBalance().tntImpactThreshold ?? 0.65) * 0.45,
    );
    if (fallSpeed < threshold) {
      return;
    }

    for (const cell of this.findBottomCells(entry)) {
      if (entry.object.getCell(cell.x, cell.y) === 'tnt') {
        this.detonateTntCell(entry, cell.x, cell.y);
        return;
      }
    }
  }

  private entryContainsMaterial(entry: DestructibleEntry, materialId: MaterialId): boolean {
    for (let y = 0; y < entry.object.height; y += 1) {
      for (let x = 0; x < entry.object.width; x += 1) {
        if (entry.object.getCell(x, y) === materialId) {
          return true;
        }
      }
    }

    return false;
  }

  private findNearestMaterialCell(
    entry: DestructibleEntry,
    worldX: number,
    worldY: number,
    materialId: MaterialId,
    maxDistance: number,
  ): { x: number; y: number } | null {
    let bestCell: { x: number; y: number } | null = null;
    let bestDistance = maxDistance;

    for (let y = 0; y < entry.object.height; y += 1) {
      for (let x = 0; x < entry.object.width; x += 1) {
        if (entry.object.getCell(x, y) !== materialId) {
          continue;
        }

        const center = gridCellToWorld(
          entry.body,
          entry.centerOfMass,
          this.pixelSize,
          x,
          y,
        );
        const dx = center.x - worldX;
        const dy = center.y - worldY;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance < bestDistance) {
          bestDistance = distance;
          bestCell = { x, y };
        }
      }
    }

    return bestCell;
  }

  private getFallTracker(body: MatterJS.BodyType): FallTracker {
    let tracker = this.fallTrackers.get(body.id);
    if (!tracker) {
      tracker = createFallTracker();
      this.fallTrackers.set(body.id, tracker);
    }
    return tracker;
  }

  private collectLiquidBodies(): { body: MatterJS.BodyType; materialId: MaterialId }[] {
    const liquids: { body: MatterJS.BodyType; materialId: MaterialId }[] = [];

    for (const entry of this.entries.values()) {
      let primaryLiquid: MaterialId | null = null;

      for (let y = 0; y < entry.object.height; y += 1) {
        for (let x = 0; x < entry.object.width; x += 1) {
          const materialId = entry.object.getCell(x, y);
          if (materialId && this.materials.isLiquid(materialId)) {
            primaryLiquid = materialId;
            break;
          }
        }
        if (primaryLiquid) {
          break;
        }
      }

      if (primaryLiquid) {
        liquids.push({ body: entry.body, materialId: primaryLiquid });
      }
    }

    return liquids;
  }

  private processLiquidPhysics(_deltaMs: number): void {
    const liquids = this.collectLiquidBodies();
    if (liquids.length === 0) {
      return;
    }

    const balance = this.materials.getBalance();

    for (const entry of this.entries.values()) {
      const liquidMaterial = getExternalLiquidMaterial(entry.body, liquids);
      if (!liquidMaterial) {
        continue;
      }

      const config = getLiquidDragConfig(liquidMaterial);
      if (config) {
        applyLiquidDragToBody(this.scene.matter, entry.body, config, balance);
      }
    }

    for (const shard of this.shards) {
      const liquidMaterial = getExternalLiquidMaterial(shard.body, liquids);
      if (!liquidMaterial) {
        continue;
      }

      const config = getLiquidDragConfig(liquidMaterial);
      if (config) {
        applyLiquidDragToBody(this.scene.matter, shard.body, config, balance);
      }
    }
  }

  private isBodyGrounded(body: MatterJS.BodyType): boolean {
    if (body.bounds.max.y >= this.floorTopY - 2) {
      return true;
    }

    for (const entry of this.entries.values()) {
      if (entry.body.id === body.id) {
        continue;
      }
      if (this.isStackedOnTop(body, entry.body)) {
        return true;
      }
    }

    return false;
  }

  private processFallPhysics(): void {
    const liquids = this.collectLiquidBodies();
    const balance = this.materials.getBalance();
    const floorBody = createFakeFloorBody(this.floorTopY);

    for (const entry of this.entries.values()) {
      const tracker = this.getFallTracker(entry.body);
      const submerged = isBodySubmergedInExternalLiquid(entry.body, liquids);
      const grounded = this.isBodyGrounded(entry.body);

      updateFallTracker(tracker, entry.body, grounded, submerged);

      if (grounded && tracker.wasAirborne && tracker.peakFallSpeed > 0.15) {
        this.tryDetonateBottomTntOnLanding(entry, tracker.peakFallSpeed);

        if (!this.entries.has(entry.id)) {
          continue;
        }

        const surfaceMult = this.resolveLandingSurfaceMultiplier(entry.body);
        const fallDamage = consumeFallLanding(tracker, surfaceMult, balance);

        if (fallDamage > 0) {
          this.applyFallDamageToEntry(entry, fallDamage, floorBody);
          this.playEntryFallImpactFx(entry, fallDamage);
        }
      }
    }

    for (const shard of this.shards) {
      const tracker = shard.fallTracker;
      const submerged = isBodySubmergedInExternalLiquid(shard.body, liquids);
      const grounded = this.isBodyGrounded(shard.body);

      updateFallTracker(tracker, shard.body, grounded, submerged);

      if (grounded && tracker.wasAirborne && tracker.peakFallSpeed > 0.15) {
        const surfaceMult = this.resolveLandingSurfaceMultiplier(shard.body);
        const fallDamage = consumeFallLanding(tracker, surfaceMult, balance);

        if (fallDamage > 0) {
          shard.hp -= fallDamage;
          this.feedback.playFallImpact(
            shard.materialId,
            shard.body.position.x,
            shard.body.position.y,
            fallDamage,
          );
          this.updateShardVisual(shard);
          if (isBroken(shard.hp)) {
            this.destroyShard(shard);
          }
        }
      }
    }
  }

  private resolveLandingSurfaceMultiplier(fallingBody: MatterJS.BodyType): number {
    for (const entry of this.entries.values()) {
      if (entry.body.id === fallingBody.id) {
        continue;
      }
      if (!this.isStackedOnTop(fallingBody, entry.body)) {
        continue;
      }

      const cells = this.findContactCellsUnder(entry, fallingBody);
      let minMult = 1;
      for (const cell of cells) {
        const materialId = entry.object.getCell(cell.x, cell.y);
        if (!materialId) {
          continue;
        }

        // Liquids cushion the landing — no fall damage from hitting water/lava.
        if (this.materials.isLiquid(materialId)) {
          return 0;
        }

        minMult = Math.min(minMult, this.materials.getFallDamageMultiplier(materialId));
      }
      return minMult;
    }

    return 1;
  }

  private applyFallDamageToEntry(
    entry: DestructibleEntry,
    damage: number,
    other: MatterJS.BodyType,
  ): void {
    const cells = this.findBottomCells(entry);
    if (cells.length === 0) {
      return;
    }

    const perCell = damage / cells.length;
    for (const cell of cells) {
      this.damageCell(entry, cell.x, cell.y, perCell, other);
    }
  }

  private findBottomCells(entry: DestructibleEntry): { x: number; y: number }[] {
    const cells: { x: number; y: number }[] = [];
    let maxY = -1;

    for (let y = 0; y < entry.object.height; y += 1) {
      for (let x = 0; x < entry.object.width; x += 1) {
        if (entry.object.getCell(x, y)) {
          maxY = Math.max(maxY, y);
        }
      }
    }

    if (maxY < 0) {
      return cells;
    }

    for (let x = 0; x < entry.object.width; x += 1) {
      if (entry.object.getCell(x, maxY)) {
        cells.push({ x, y: maxY });
      }
    }

    return cells;
  }

  private processMaterialInteractions(deltaMs: number): void {
    const entries = [...this.entries.values()];
    this.materialInteractions.update(entries, deltaMs, (entry, actions) => {
      this.applyInteractionActions(entry, actions);
    });

    for (const entry of entries) {
      if (!this.entries.has(entry.id) || !entry.needsPhysicsRebuild) {
        continue;
      }

      entry.needsPhysicsRebuild = false;
      if (!isGridEmpty(entry.object.grid)) {
        this.trySplitOrRebuildEntry(entry);
      }
    }
  }

  private applyInteractionActions(
    entry: DestructibleEntry,
    actions: MaterialInteractionAction[],
  ): void {
    let changedMass = false;

    for (const action of actions) {
      if (action.kind === 'transform') {
        if (this.transformCell(entry, action.x, action.y, action.materialId)) {
          changedMass = true;
        }
        continue;
      }

      if (action.kind === 'clear') {
        if (this.clearCellInternal(entry, action.x, action.y)) {
          changedMass = true;
        }
        continue;
      }

      if (action.kind === 'rust_visual') {
        this.applyRustVisual(entry, action.x, action.y, action.progress);
        continue;
      }

      if (action.kind === 'burn_visual') {
        this.applyBurnVisual(entry, action.x, action.y, action.progress);
        continue;
      }

      if (action.kind === 'extinguish_burn') {
        this.applyExtinguishBurn(entry, action.x, action.y);
        continue;
      }

      if (action.kind === 'wet_visual') {
        this.applyWetVisual(entry, action.x, action.y, action.progress);
        continue;
      }

      if (action.kind === 'dry_visual') {
        this.applyDryVisual(entry, action.x, action.y);
        continue;
      }

      if (action.kind === 'freeze_visual') {
        this.applyFreezeVisual(entry, action.x, action.y, action.progress);
        continue;
      }

      if (action.kind === 'heat_visual') {
        this.applyHeatVisual(entry, action.x, action.y, action.progress);
        continue;
      }

      if (action.kind === 'temperature_visual') {
        this.applyTemperatureVisual(entry, action.x, action.y, action.progress, action.tint);
        continue;
      }
    }

    const avgWet = averagePorousWetProgress(entry, this.materials, this.materials.getBalance());
    if (!entry.wetPhysicsSynced && avgWet >= 0.4) {
      entry.wetPhysicsSynced = true;
      entry.needsPhysicsRebuild = true;
    } else if (entry.wetPhysicsSynced && avgWet < 0.15) {
      entry.wetPhysicsSynced = false;
      entry.needsPhysicsRebuild = true;
    }

    if (changedMass) {
      entry.needsPhysicsRebuild = true;
    }
  }

  private transformCell(
    entry: DestructibleEntry,
    cellX: number,
    cellY: number,
    materialId: MaterialId,
  ): boolean {
    const current = entry.object.getCell(cellX, cellY);
    if (!current || current === materialId) {
      return false;
    }

    const world = gridCellToWorld(
      entry.body,
      entry.centerOfMass,
      this.pixelSize,
      cellX,
      cellY,
    );

    entry.object.setCell(cellX, cellY, materialId);
    entry.hpGrid[cellY][cellX] = getMaxHp(entry.object.grid, cellX, cellY, this.materials);
    rebuildBondsAtCell(
      entry.object.grid,
      entry.bondHp,
      cellX,
      cellY,
      this.materials,
      this.materials.getBalance(),
    );

    const visual = entry.pixelVisuals.get(cellKey(cellX, cellY));
    if (visual) {
      visual.sprite.setData('liquidPulse', false);
      this.scene.tweens.killTweensOf(visual.sprite);
      updateMaterialPixelTexture(visual.sprite, materialId, this.pixelSize);
      visual.cracks.setVisible(false);
      playInteractionPulse(this.scene, visual.sprite);
    }

    this.playTransformReactionFx(current, materialId, world.x, world.y);

    return true;
  }

  private clearCellInternal(entry: DestructibleEntry, cellX: number, cellY: number): boolean {
    const materialId = entry.object.getCell(cellX, cellY);
    if (!materialId) {
      return false;
    }

    const world = gridCellToWorld(
      entry.body,
      entry.centerOfMass,
      this.pixelSize,
      cellX,
      cellY,
    );

    this.destroyPixelVisual(entry, cellX, cellY);
    this.clearCellOccupancy(entry, cellX, cellY);
    removeBondsAtCell(entry.bondHp, cellX, cellY);
    this.clearCellExposureMaps(entry, cellX, cellY);

    this.feedback.playMaterialReaction('vaporize', world.x, world.y, materialId);

    if (isGridEmpty(entry.object.grid)) {
      entry.needsPhysicsRebuild = false;
      this.removeEntry(entry.id);
      return true;
    }

    return true;
  }

  private playTransformReactionFx(
    from: MaterialId,
    to: MaterialId,
    x: number,
    y: number,
  ): void {
    if (
      (from === 'water' || from === 'lava') &&
      (to === 'stone' || to === 'hardened_stone')
    ) {
      this.feedback.playMaterialReaction('lava_water', x, y, to);
      return;
    }

    if (to === 'charcoal') {
      this.feedback.playMaterialReaction('sizzle', x, y, to);
      return;
    }

    if (to === 'rusted_iron') {
      this.feedback.playMaterialReaction('rust', x, y, to);
      return;
    }

    if (to === 'hardened_stone') {
      this.feedback.playMaterialReaction('transform', x, y, to);
      return;
    }

    if (to === 'heated_iron' || to === 'heated_gold') {
      this.feedback.playMaterialReaction('sizzle', x, y, to);
      return;
    }

    this.feedback.playMaterialReaction('transform', x, y, to);
  }

  private playEntryFallImpactFx(entry: DestructibleEntry, damage: number): void {
    const cells = this.findBottomCells(entry);
    if (cells.length === 0) {
      return;
    }

    const cell = cells[Math.floor(cells.length / 2)];
    const materialId = entry.object.getCell(cell.x, cell.y);
    if (!materialId) {
      return;
    }

    const world = gridCellToWorld(
      entry.body,
      entry.centerOfMass,
      this.pixelSize,
      cell.x,
      cell.y,
    );
    this.feedback.playFallImpact(materialId, world.x, world.y, damage);
  }

  private applyBurnVisual(
    entry: DestructibleEntry,
    cellX: number,
    cellY: number,
    progress: number,
  ): void {
    const visual = entry.pixelVisuals.get(cellKey(cellX, cellY));
    if (!visual) {
      return;
    }

    visual.sprite.setTint(burnProgressTint(progress));
  }

  private applyExtinguishBurn(entry: DestructibleEntry, cellX: number, cellY: number): void {
    entry.burnExposure.delete(cellKey(cellX, cellY));

    const materialId = entry.object.getCell(cellX, cellY);
    const visual = entry.pixelVisuals.get(cellKey(cellX, cellY));
    if (!visual || !materialId) {
      return;
    }

    const wetProgress = getCellWetProgress(entry, cellX, cellY, this.materials.getBalance());
    if (wetProgress > 0) {
      visual.sprite.setTint(wetProgressTint(wetProgress));
    } else {
      visual.sprite.clearTint();
    }

    visual.sprite.setAlpha(1);
  }

  private applyWetVisual(
    entry: DestructibleEntry,
    cellX: number,
    cellY: number,
    progress: number,
  ): void {
    const visual = entry.pixelVisuals.get(cellKey(cellX, cellY));
    if (!visual) {
      return;
    }

    visual.sprite.setTint(wetProgressTint(progress));
    visual.sprite.setAlpha(1 - progress * 0.05);
  }

  private applyDryVisual(entry: DestructibleEntry, cellX: number, cellY: number): void {
    const visual = entry.pixelVisuals.get(cellKey(cellX, cellY));
    if (!visual) {
      return;
    }

    visual.sprite.clearTint();
    visual.sprite.setAlpha(1);
  }

  private applyFreezeVisual(
    entry: DestructibleEntry,
    cellX: number,
    cellY: number,
    progress: number,
  ): void {
    const visual = entry.pixelVisuals.get(cellKey(cellX, cellY));
    if (!visual) {
      return;
    }

    visual.sprite.setTint(freezeProgressTint(progress));
    visual.sprite.setAlpha(1 - progress * 0.08);
  }

  private applyHeatVisual(
    entry: DestructibleEntry,
    cellX: number,
    cellY: number,
    progress: number,
  ): void {
    const visual = entry.pixelVisuals.get(cellKey(cellX, cellY));
    if (!visual) {
      return;
    }

    visual.sprite.setTint(heatProgressTint(progress));
    visual.sprite.setAlpha(1 - progress * 0.06);
  }

  private applyTemperatureVisual(
    entry: DestructibleEntry,
    cellX: number,
    cellY: number,
    progress: number,
    tint: number,
  ): void {
    const key = cellKey(cellX, cellY);
    if (entry.burnExposure?.has(key)) {
      return;
    }

    const visual = entry.pixelVisuals.get(key);
    if (!visual) {
      return;
    }

    visual.sprite.setTint(tint);
    visual.sprite.setAlpha(1 - progress * 0.04);
  }

  private applyRustVisual(
    entry: DestructibleEntry,
    cellX: number,
    cellY: number,
    progress: number,
  ): void {
    const visual = entry.pixelVisuals.get(cellKey(cellX, cellY));
    if (!visual) {
      return;
    }

    visual.sprite.setTint(rustProgressTint(progress));
    visual.sprite.setAlpha(1 - progress * 0.12);
  }

  setFloorTop(y: number): void {
    this.floorTopY = y;
  }

  private linkBodyParts(entry: DestructibleEntry, body: MatterJS.BodyType): void {
    entry.body = body;
    this.bodyToEntry.set(body.id, entry);

    for (const part of body.parts) {
      this.bodyToEntry.set(part.id, entry);
    }

    this.scene.matter.body.set(body, {
      // 0 makes Matter sleep almost immediately; keep dropped objects awake.
      sleepThreshold: Number.MAX_SAFE_INTEGER,
      isSleeping: false,
      sleepCounter: 0,
    });
  }

  private processRestingLoad(deltaMs: number): void {
    const entries = [...this.entries.values()];
    const now = this.scene.time.now;
    const cooldownMs = this.materials.getBalance().damageCooldownMs ?? 90;

    for (let i = 0; i < entries.length; i += 1) {
      for (let j = i + 1; j < entries.length; j += 1) {
        this.applyLoadBetweenEntries(entries[i], entries[j], deltaMs, now, cooldownMs);
      }
    }
  }

  private applyLoadBetweenEntries(
    entryA: DestructibleEntry,
    entryB: DestructibleEntry,
    deltaMs: number,
    now: number,
    cooldownMs: number,
  ): void {
    // Skip only when both are static — a heavy dynamic body may still crush a
    // static victim (anchored puzzle target).
    if (entryA.body.isStatic && entryB.body.isStatic) {
      return;
    }

    const collision = this.scene.matter.collision.collides(
      entryA.body,
      entryB.body,
      null,
    ) as { collided?: boolean; depth?: number } | null;

    if (!collision?.collided) {
      return;
    }

    const depth = collision.depth ?? 0;
    const minMassRatio = this.materials.getBalance().crushMinMassRatio ?? 1.45;

    const massA = this.resolveEntryMass(entryA);
    const massB = this.resolveEntryMass(entryB);

    if (
      massA > massB * minMassRatio &&
      this.isStackedOnTop(entryA.body, entryB.body)
    ) {
      this.applyLoadDamage(entryB, entryA.body, depth, deltaMs, now, cooldownMs);
    }

    if (
      massB > massA * minMassRatio &&
      this.isStackedOnTop(entryB.body, entryA.body)
    ) {
      this.applyLoadDamage(entryA, entryB.body, depth, deltaMs, now, cooldownMs);
    }
  }

  private isStackedOnTop(striker: MatterJS.BodyType, victim: MatterJS.BodyType): boolean {
    if (striker.position.y >= victim.position.y) {
      return false;
    }

    const tolerance = this.pixelSize * 0.65;
    const verticalGap = victim.bounds.min.y - striker.bounds.max.y;

    if (verticalGap > tolerance || verticalGap < -this.pixelSize * 0.5) {
      return false;
    }

    return (
      striker.bounds.min.x < victim.bounds.max.x + tolerance &&
      striker.bounds.max.x > victim.bounds.min.x - tolerance
    );
  }

  private applyLoadDamage(
    victim: DestructibleEntry,
    strikerBody: MatterJS.BodyType,
    depth: number,
    deltaMs: number,
    now: number,
    cooldownMs: number,
  ): void {
    const cells = this.findContactCellsUnder(victim, strikerBody);
    if (cells.length === 0) {
      return;
    }

    const sampleMaterial = victim.object.getCell(cells[0].x, cells[0].y);
    if (!sampleMaterial) {
      return;
    }

    const strikerEntry = this.resolveEntry(strikerBody);
    const strikerMaterialId = strikerEntry
      ? this.resolveStrikerMaterial(
          strikerBody,
          strikerEntry,
          strikerBody.position.x,
          strikerBody.position.y,
        )
      : null;

    if (!strikerMaterialId) {
      return;
    }

    // Crush is a sustained-load mechanic, gated on mass (the caller already
    // verified the striker is heavy enough), not on impact speed. Liquids never
    // crush or get crushed.
    if (
      this.materials.isLiquid(strikerMaterialId) ||
      this.materials.isLiquid(sampleMaterial)
    ) {
      return;
    }

    const crushDelta = computeCrushBreakingDelta(
      {
        targetHardness: this.materials.getHardness(sampleMaterial),
        targetBreakable: this.materials.isBreakable(sampleMaterial),
      },
      deltaMs,
      this.resolveBodyMass(strikerBody),
      this.resolveEntryMass(victim),
    );

    if (crushDelta <= 0) {
      return;
    }

    this.applyDamageToContactCells(
      victim,
      cells,
      strikerBody,
      now,
      cooldownMs,
      (hitMaterial, hit) => {
        const maxHp = getMaxHp(victim.object.grid, hit.x, hit.y, this.materials);
        let damage = crushBreakingDeltaToDamage(crushDelta, maxHp) * hit.falloff;

        const impactMultiplier = getImpactDamageMultiplier(
          hitMaterial,
          this.materials.getBalance(),
          this.materials,
        );
        damage *= impactMultiplier;

        if (depth > 0.5) {
          damage = applyBlastResistance(
            damage,
            this.materials.getBlastResistance(hitMaterial),
            2 + depth,
            this.materials.getBalance().blastImpactThreshold ?? 3.5,
          );
        }

        return damage;
      },
      (hit, damage) => {
        const bondLoad = damage * (this.materials.getBalance().bondLoadScale ?? 1.15);
        if (
          stressBondsUnderCompression(victim.bondHp, victim.object.grid, hit.x, hit.y, bondLoad)
        ) {
          this.checkStructuralSplit(victim);
        }
      },
    );
  }

  private resolveEntry(body: MatterJS.BodyType): DestructibleEntry | undefined {
    const direct = this.bodyToEntry.get(body.id);
    if (direct) {
      return direct;
    }

    const collisionParent = (body as { parent?: MatterJS.BodyType }).parent;
    if (collisionParent) {
      const fromParent = this.bodyToEntry.get(collisionParent.id);
      if (fromParent) {
        return fromParent;
      }
    }

    for (const entry of this.entries.values()) {
      if (entry.body.parts.some((part) => part.id === body.id)) {
        return entry;
      }
    }

    return undefined;
  }

  syncVisuals(): void {
    for (const entry of this.entries.values()) {
      entry.container.setPosition(entry.body.position.x, entry.body.position.y);
      entry.container.setRotation(entry.body.angle);
    }

    for (const shard of this.shards) {
      const half = (this.pixelSize) / 2;
      shard.sprite.setPosition(shard.body.position.x, shard.body.position.y);
      shard.sprite.setRotation(shard.body.angle);
      shard.cracks.setPosition(shard.body.position.x - half, shard.body.position.y - half);
      shard.cracks.setRotation(shard.body.angle);
    }
  }

  getEntries(): DestructibleEntry[] {
    return [...this.entries.values()];
  }

  removeEntry(id: number): void {
    const entry = this.entries.get(id);
    if (!entry) {
      return;
    }

    for (const part of entry.body.parts) {
      this.bodyToEntry.delete(part.id);
    }

    this.entries.delete(id);
    this.scene.matter.world.remove(entry.body);
    entry.container.destroy();
  }

  private handleCollisionPair(
    pair: Phaser.Types.Physics.Matter.MatterCollisionPair,
    isImpact: boolean,
  ): void {
    if (!isImpact) {
      return;
    }

    const bodyA = pair.collision.parentA ?? pair.bodyA;
    const bodyB = pair.collision.parentB ?? pair.bodyB;
    const impactSpeed = computeImpactSpeed(bodyA, bodyB);
    const depth = pair.collision.depth ?? 0;
    const now = this.scene.time.now;
    const cooldownMs = this.materials.getBalance().damageCooldownMs ?? 90;
    const bounceOnly = this.isBounceOnlyPair(bodyA, bodyB, pair);

    if (!bounceOnly) {
      this.applyDamageToBody(bodyA, bodyB, impactSpeed, depth, pair, now, cooldownMs);
      this.applyDamageToBody(bodyB, bodyA, impactSpeed, depth, pair, now, cooldownMs);
      this.applyDamageToShard(bodyA, bodyB, impactSpeed, depth, pair, now, cooldownMs);
      this.applyDamageToShard(bodyB, bodyA, impactSpeed, depth, pair, now, cooldownMs);
      this.applyKnockbackPair(bodyA, bodyB, pair, impactSpeed);
    }

    this.applyCollisionPairRestitution(pair, bodyA, bodyB, impactSpeed);
    this.checkTntCollisionDetonation(bodyA, bodyB, pair, impactSpeed);
    this.playCollisionFeedback(bodyA, bodyB, pair, impactSpeed);
  }

  private playCollisionFeedback(
    bodyA: MatterJS.BodyType,
    bodyB: MatterJS.BodyType,
    pair: Phaser.Types.Physics.Matter.MatterCollisionPair,
    impactSpeed: number,
  ): void {
    if (impactSpeed < 0.85) {
      return;
    }

    const key = this.collisionFxKey(bodyA, bodyB);
    const now = this.scene.time.now;
    const entryA = this.resolveEntry(bodyA);
    const entryB = this.resolveEntry(bodyB);
    const bouncy =
      (entryA &&
        this.entryIsBouncy(entryA)) ||
      (entryB && this.entryIsBouncy(entryB)) ||
      this.materials.getSurfacePhysics(this.resolveBodyMaterial(bodyA)).restitution > BOUNCY_RESTITUTION ||
      this.materials.getSurfacePhysics(this.resolveBodyMaterial(bodyB)).restitution > BOUNCY_RESTITUTION;

    const cooldownMs = bouncy ? 480 : 220;
    if (now - (this.collisionFxCooldown.get(key) ?? 0) < cooldownMs) {
      return;
    }

    this.collisionFxCooldown.set(key, now);

    const staticBody = bodyA.isStatic ? bodyA : bodyB.isStatic ? bodyB : null;
    const dynamicBody = staticBody ? (staticBody === bodyA ? bodyB : bodyA) : null;

    if (staticBody && dynamicBody) {
      const materialId = this.resolveBodyMaterial(dynamicBody);
      const contact = this.pickContactPoint(pair, dynamicBody);
      this.feedback.playFloorImpact(materialId, contact.x, contact.y, impactSpeed);
      return;
    }

    if (bodyA.isStatic || bodyB.isStatic) {
      return;
    }

    const materialA = this.resolveBodyMaterial(bodyA);
    const contact = this.pickContactPoint(pair, bodyA);

    if (bouncy) {
      const playSound = impactSpeed >= 1.4;
      this.feedback.playBounce(materialA, contact.x, contact.y, impactSpeed, playSound);
      return;
    }

    if (impactSpeed >= 1.25) {
      this.feedback.playImpact(materialA, contact.x, contact.y, impactSpeed, impactSpeed >= 1.4);
    }
  }

  private collisionFxKey(bodyA: MatterJS.BodyType, bodyB: MatterJS.BodyType): string {
    const entryA = this.resolveEntry(bodyA);
    const entryB = this.resolveEntry(bodyB);

    if (entryA && entryB) {
      const min = Math.min(entryA.id, entryB.id);
      const max = Math.max(entryA.id, entryB.id);
      return `entry:${min}:${max}`;
    }

    if (entryA && bodyB.isStatic) {
      return `entry:${entryA.id}:floor`;
    }

    if (entryB && bodyA.isStatic) {
      return `entry:${entryB.id}:floor`;
    }

    const parentA = bodyA.parent?.id ?? bodyA.id;
    const parentB = bodyB.parent?.id ?? bodyB.id;
    const min = Math.min(parentA, parentB);
    const max = Math.max(parentA, parentB);
    return `body:${min}:${max}`;
  }

  private entryIsBouncy(entry: DestructibleEntry): boolean {
    for (let y = 0; y < entry.object.height; y += 1) {
      for (let x = 0; x < entry.object.width; x += 1) {
        const materialId = entry.object.getCell(x, y);
        if (materialId && isBouncySurface(this.materials.getSurfacePhysics(materialId))) {
          return true;
        }
      }
    }

    return (entry.body.restitution ?? 0) > BOUNCY_RESTITUTION;
  }

  private resolveBodyMaterial(body: MatterJS.BodyType): MaterialId {
    const entry = this.resolveEntry(body);
    if (entry) {
      const bottom = this.findBottomCells(entry);
      const cell = bottom[0];
      return (cell ? entry.object.getCell(cell.x, cell.y) : null) ?? 'stone';
    }

    const shard = this.shards.find((s) => s.body.id === body.id);
    return shard?.materialId ?? 'stone';
  }

  private isBounceOnlyPair(
    bodyA: MatterJS.BodyType,
    bodyB: MatterJS.BodyType,
    pair: Phaser.Types.Physics.Matter.MatterCollisionPair,
  ): boolean {
    if (bodyA.isStatic || bodyB.isStatic) {
      return false;
    }

    const contact = pickPairContactPoint(pair, bodyA.position);
    const materialA = this.resolveMaterialAtContact(bodyA, contact.x, contact.y);
    const materialB = this.resolveMaterialAtContact(bodyB, contact.x, contact.y);

    for (const [strikerBody, targetBody, strikerMaterialId, targetMaterialId] of [
      [bodyA, bodyB, materialA, materialB],
      [bodyB, bodyA, materialB, materialA],
    ] as const) {
      const outcome = this.materials.resolveCollisionOutcome({
        strikerMass: this.resolveBodyMass(strikerBody),
        targetMass: this.resolveBodyMass(targetBody),
        strikerMaterialId,
        targetMaterialId,
        impactSpeed: 1,
      });

      if (!outcome.dealsDamage && outcome.effectiveRestitution >= BOUNCY_RESTITUTION) {
        return true;
      }
    }

    return false;
  }

  private applyCollisionPairRestitution(
    pair: Phaser.Types.Physics.Matter.MatterCollisionPair,
    bodyA: MatterJS.BodyType,
    bodyB: MatterJS.BodyType,
    impactSpeed: number,
  ): void {
    if (bodyA.isStatic || bodyB.isStatic) {
      return;
    }

    const contact = pickPairContactPoint(pair, bodyA.position);
    const materialA = this.resolveMaterialAtContact(bodyA, contact.x, contact.y);
    const materialB = this.resolveMaterialAtContact(bodyB, contact.x, contact.y);
    const massA = this.resolveBodyMass(bodyA);
    const massB = this.resolveBodyMass(bodyB);

    const outcomeA = this.materials.resolveCollisionOutcome({
      strikerMass: massA,
      targetMass: massB,
      strikerMaterialId: materialA,
      targetMaterialId: materialB,
      impactSpeed,
    });
    const outcomeB = this.materials.resolveCollisionOutcome({
      strikerMass: massB,
      targetMass: massA,
      strikerMaterialId: materialB,
      targetMaterialId: materialA,
      impactSpeed,
    });

    // Keep native pair restitution (max of body values) as a floor so a failed
    // contact-material lookup can't zero out a bouncy surface like rubber.
    pair.restitution = Math.max(
      pair.restitution ?? 0,
      outcomeA.effectiveRestitution,
      outcomeB.effectiveRestitution,
    );
  }

  private resolveMaterialAtContact(
    body: MatterJS.BodyType,
    contactX: number,
    contactY: number,
  ): MaterialId {
    const entry = this.resolveEntry(body);
    if (entry) {
      const cell = this.findDamagedCell(entry, contactX, contactY);
      return (cell ? entry.object.getCell(cell.x, cell.y) : null) ?? 'stone';
    }

    const shard = this.shards.find((s) => s.body.id === body.id);
    return shard?.materialId ?? 'stone';
  }

  private applyKnockbackPair(
    bodyA: MatterJS.BodyType,
    bodyB: MatterJS.BodyType,
    pair: Phaser.Types.Physics.Matter.MatterCollisionPair,
    impactSpeed: number,
  ): void {
    if (bodyA.isStatic || bodyB.isStatic) {
      return;
    }

    const balance = this.materials.getBalance();
    const scale = balance.knockbackScale ?? 0.55;

    this.applyKnockbackToOne(bodyA, bodyB, pair, impactSpeed, scale);
    this.applyKnockbackToOne(bodyB, bodyA, pair, impactSpeed, scale);
  }

  private applyKnockbackToOne(
    target: MatterJS.BodyType,
    striker: MatterJS.BodyType,
    pair: Phaser.Types.Physics.Matter.MatterCollisionPair,
    impactSpeed: number,
    scale: number,
  ): void {
    const targetEntry = this.resolveEntry(target);
    const strikerEntry = this.resolveEntry(striker);
    const contact = pickPairContactPoint(pair, target.position);

    let targetMaterialId: MaterialId = 'stone';
    let strikerMaterialId: MaterialId = 'stone';

    if (targetEntry) {
      const cell = this.findDamagedCell(targetEntry, contact.x, contact.y);
      targetMaterialId =
        (cell ? targetEntry.object.getCell(cell.x, cell.y) : null) ?? 'stone';
    } else {
      const shard = this.shards.find((s) => s.body.id === target.id);
      if (shard) {
        targetMaterialId = shard.materialId;
      }
    }

    if (strikerEntry) {
      strikerMaterialId =
        this.resolveStrikerMaterial(striker, strikerEntry, contact.x, contact.y) ??
        'stone';
    } else {
      const shard = this.shards.find((s) => s.body.id === striker.id);
      if (shard) {
        strikerMaterialId = shard.materialId;
      }
    }

    const outcome = this.materials.resolveCollisionOutcome({
      strikerMass: this.resolveBodyMass(striker),
      targetMass: this.resolveBodyMass(target),
      strikerMaterialId,
      targetMaterialId,
      impactSpeed,
    });

    if (!outcome.dealsDamage) {
      return;
    }

    const normal = pickKnockbackNormal(pair, target);
    const impulse = computeKnockbackImpulse(
      impactSpeed,
      this.resolveBodyMass(striker),
      this.resolveBodyMass(target),
      outcome.breakingDelta,
      normal.x,
      normal.y,
      this.materials.getKnockbackResistance(targetMaterialId),
      scale,
    );

    applyKnockbackAtPoint(this.scene.matter, target, impulse, contact.x, contact.y);
  }

  private applyDamageToBody(
    target: MatterJS.BodyType,
    other: MatterJS.BodyType,
    impactSpeed: number,
    depth: number,
    pair: Phaser.Types.Physics.Matter.MatterCollisionPair,
    now: number,
    cooldownMs: number,
  ): void {
    const entry = this.resolveEntry(target);
    if (!entry) {
      return;
    }

    // Ground/static surfaces have infinite mass in Matter.js — skip crush & resting contact.
    if (other.isStatic) {
      return;
    }

    const contact = this.pickContactPoint(pair, target);
    const strikerMass = this.resolveBodyMass(other);
    const targetMass = this.resolveEntryMass(entry);

    const otherEntry = this.resolveEntry(other);
    if (otherEntry) {
      const pairKey = `${entry.id}:${otherEntry.id}`;
      const pairCooldownMs = 220;
      const lastPairHit = this.pairImpactCooldown.get(pairKey) ?? 0;
      if (now - lastPairHit < pairCooldownMs) {
        return;
      }

      this.pairImpactCooldown.set(pairKey, now);
    }

    const cells = this.collectImpactCells(entry, contact.x, contact.y, impactSpeed);

    if (cells.length === 0) {
      return;
    }

    const sampleMaterial = entry.object.getCell(cells[0].x, cells[0].y);
    if (!sampleMaterial) {
      return;
    }

    const strikerMaterialId = this.resolveStrikerMaterial(other, otherEntry, contact.x, contact.y);
    if (!strikerMaterialId) {
      return;
    }

    const outcome = this.materials.resolveCollisionOutcome({
      strikerMass,
      targetMass,
      strikerMaterialId,
      targetMaterialId: sampleMaterial,
      impactSpeed,
    });

    if (!outcome.dealsDamage) {
      return;
    }

    const strength = this.materials.getPhysicalProperties(sampleMaterial).strength;
    let damage =
      computeCollisionDamage(
        impactSpeed,
        depth,
        strength,
        this.materials.getBalance(),
        strikerMass,
        targetMass,
      ) * outcome.damageScale;

    if (damage <= 0) {
      return;
    }

    this.applyDamageToContactCells(entry, cells, other, now, cooldownMs, (hitMaterial, hit) => {
      const impactMultiplier = getImpactDamageMultiplier(
        hitMaterial,
        this.materials.getBalance(),
        this.materials,
      );
      return damage * hit.falloff * impactMultiplier;
    });
  }

  private applyDamageToShard(
    target: MatterJS.BodyType,
    other: MatterJS.BodyType,
    impactSpeed: number,
    depth: number,
    _pair: Phaser.Types.Physics.Matter.MatterCollisionPair,
    now: number,
    cooldownMs: number,
  ): void {
    if (target.label !== SHARD_LABEL) {
      return;
    }

    if (other.isStatic) {
      return;
    }

    const shard = this.shards.find((s) => s.body.id === target.id);
    if (!shard) {
      return;
    }

    const key = `shard:${target.id}`;
    const lastHit = this.cellCooldown.get(key) ?? 0;
    if (now - lastHit < cooldownMs) {
      return;
    }

    this.cellCooldown.set(key, now);

    const strikerMaterialId = this.resolveStrikerMaterial(other, this.resolveEntry(other), 0, 0);
    if (!strikerMaterialId) {
      return;
    }

    const outcome = this.materials.resolveCollisionOutcome({
      strikerMass: this.resolveBodyMass(other),
      targetMass: this.resolveBodyMass(target),
      strikerMaterialId,
      targetMaterialId: shard.materialId,
      impactSpeed,
    });

    if (!outcome.dealsDamage) {
      return;
    }

    const strength = this.materials.getPhysicalProperties(shard.materialId).strength;
    const damage =
      computeCollisionDamage(
        impactSpeed,
        depth,
        strength,
        this.materials.getBalance(),
        other.mass ?? 1,
        target.mass ?? 1,
      ) * outcome.damageScale;

    if (damage <= 0) {
      return;
    }

    const brittleMul = this.materials.getBrittleDamageMultiplier(shard.materialId);
    shard.hp -= damage * brittleMul;
    this.updateShardVisual(shard);

    if (isBroken(shard.hp)) {
      this.destroyShard(shard);
    }
  }

  private destroyPixelVisual(entry: DestructibleEntry, cellX: number, cellY: number): void {
    const key = cellKey(cellX, cellY);
    const visual = entry.pixelVisuals.get(key);
    visual?.sprite.destroy();
    visual?.cracks.destroy();
    entry.pixelVisuals.delete(key);
  }

  private clearCellOccupancy(entry: DestructibleEntry, cellX: number, cellY: number): void {
    entry.object.setCell(cellX, cellY, null);
    entry.hpGrid[cellY][cellX] = 0;
  }

  private clearCellExposureMaps(entry: DestructibleEntry, cellX: number, cellY: number): void {
    const key = cellKey(cellX, cellY);
    entry.rustExposure.delete(key);
    entry.burnExposure.delete(key);
    entry.wetExposure.delete(key);
    entry.freezeExposure.delete(key);
    entry.heatExposure.delete(key);
    entry.cellTemperature.delete(key);
  }

  private applyDamageToContactCells(
    entry: DestructibleEntry,
    cells: { x: number; y: number; falloff: number }[],
    strikerBody: MatterJS.BodyType,
    now: number,
    cooldownMs: number,
    computeDamage: (materialId: MaterialId, hit: { x: number; y: number; falloff: number }) => number,
    onDamaged?: (hit: { x: number; y: number; falloff: number }, damage: number) => void,
  ): void {
    for (const hit of cells) {
      const cellKeyStr = `${entry.id}:${cellKey(hit.x, hit.y)}`;
      const lastCellHit = this.cellCooldown.get(cellKeyStr) ?? 0;
      if (now - lastCellHit < cooldownMs) {
        continue;
      }

      this.cellCooldown.set(cellKeyStr, now);
      const hitMaterial = entry.object.getCell(hit.x, hit.y);
      if (!hitMaterial) {
        continue;
      }

      const damage = computeDamage(hitMaterial, hit);
      if (damage <= 0) {
        continue;
      }

      this.damageCell(entry, hit.x, hit.y, damage, strikerBody);
      onDamaged?.(hit, damage);
    }
  }

  private damageCell(
    entry: DestructibleEntry,
    cellX: number,
    cellY: number,
    damage: number,
    other: MatterJS.BodyType,
  ): void {
    const hp = entry.hpGrid[cellY][cellX];
    if (hp <= 0) {
      return;
    }

    const materialId = entry.object.getCell(cellX, cellY);
    const wetProgress = getCellWetProgress(entry, cellX, cellY, this.materials.getBalance());
    const brittleMul = materialId ? this.materials.getBrittleDamageMultiplier(materialId) : 1;
    const effectiveDamage =
      damage * wetDamageMultiplier(wetProgress) * brittleMul * this.defenderDamageMul(entry);

    entry.hpGrid[cellY][cellX] = Math.max(0, hp - effectiveDamage);
    if (
      effectiveDamage > 0 &&
      stressBondsAtCell(entry.bondHp, entry.object.grid, cellX, cellY, effectiveDamage * 0.35)
    ) {
      this.checkStructuralSplit(entry);
    }

    const maxHp = getMaxHp(entry.object.grid, cellX, cellY, this.materials);
    const newHp = entry.hpGrid[cellY][cellX];
    const crackFraction = this.materials.getBalance().crackHpFraction ?? 0.45;

    if (isBroken(newHp)) {
      if (entry.object.getCell(cellX, cellY) === 'tnt') {
        this.detonateTntCell(entry, cellX, cellY);
        return;
      }

      this.breakCell(entry, cellX, cellY, other);
      return;
    }

    if (isCracked(newHp, maxHp, crackFraction)) {
      const materialId = entry.object.getCell(cellX, cellY);
      if (materialId && !this.materials.isLiquid(materialId)) {
        this.showCracks(entry, cellX, cellY);
      }
    }
  }

  private showCracks(entry: DestructibleEntry, cellX: number, cellY: number): void {
    const visual = entry.pixelVisuals.get(cellKey(cellX, cellY));
    if (!visual) {
      return;
    }

    const materialId = entry.object.getCell(cellX, cellY);
    if (!materialId || this.materials.isLiquid(materialId)) {
      return;
    }

    const wasVisible = visual.cracks.visible;
    tintMaterialPixel(visual.sprite, materialId, this.materials);
    visual.cracks.setVisible(true);
    drawPixelCracks(visual.cracks, this.pixelSize, crackHashSeed(cellX, cellY));

    if (!wasVisible) {
      const world = gridCellToWorld(
        entry.body,
        entry.centerOfMass,
        this.pixelSize,
        cellX,
        cellY,
      );
      this.feedback.playCrackSpark(materialId, world.x, world.y);
    }
  }

  private breakCell(
    entry: DestructibleEntry,
    cellX: number,
    cellY: number,
    other: MatterJS.BodyType,
  ): void {
    const materialId = entry.object.getCell(cellX, cellY);
    if (!materialId) {
      return;
    }

    const world = gridCellToWorld(
      entry.body,
      entry.centerOfMass,
      this.pixelSize,
      cellX,
      cellY,
    );

    this.destroyPixelVisual(entry, cellX, cellY);
    this.clearCellOccupancy(entry, cellX, cellY);
    removeBondsAtCell(entry.bondHp, cellX, cellY);
    entry.cellTemperature.delete(cellKey(cellX, cellY));

    this.feedback.playBreak(materialId, world.x, world.y, 1);
    this.notifyCellBroken(entry.id, cellX, cellY);

    const impulseX = (world.x - other.position.x) * 0.002 + entry.body.velocity.x;
    const impulseY = (world.y - other.position.y) * 0.002 + entry.body.velocity.y;
    this.spawnShard(materialId, world.x, world.y, impulseX, impulseY);

    if (isGridEmpty(entry.object.grid)) {
      this.removeEntry(entry.id);
      return;
    }

    this.trySplitOrRebuildEntry(entry);
  }

  private trySplitOrRebuildEntry(entry: DestructibleEntry): void {
    // Anchored targets and cohesive fighters never split — always one body.
    if (entry.keepStatic || entry.cohesive) {
      this.rebuildEntry(entry);
      return;
    }

    const broken = getBrokenBondSet(entry.bondHp);
    const components = splitGridIntoComponents(entry.object.grid, broken);

    if (components.length <= 1) {
      this.rebuildEntry(entry);
      return;
    }

    this.splitEntryIntoComponents(entry, components);
  }

  private checkStructuralSplit(entry: DestructibleEntry): void {
    if (!this.entries.has(entry.id) || entry.cohesive) {
      return;
    }

    const broken = getBrokenBondSet(entry.bondHp);
    const components = splitGridIntoComponents(entry.object.grid, broken);
    if (components.length <= 1) {
      return;
    }

    this.splitEntryIntoComponents(entry, components);
  }

  private processStructuralStress(deltaMs: number): void {
    const balance = this.materials.getBalance();

    for (const entry of this.entries.values()) {
      const broken = stressBondsFromRotation(
        entry.bondHp,
        entry.object.grid,
        entry.centerOfMass,
        this.pixelSize,
        entry.body.angularVelocity,
        entry.body.mass ?? 1,
        balance,
        deltaMs,
      );

      if (broken) {
        this.checkStructuralSplit(entry);
      }
    }
  }

  private splitEntryIntoComponents(entry: DestructibleEntry, components: GridComponent[]): void {
    const velocity = { ...entry.body.velocity };
    const angularVelocity = entry.body.angularVelocity;
    const oldBody = entry.body;
    const oldCom = entry.centerOfMass;
    const oldHp = entry.hpGrid;
    const oldId = entry.id;

    for (const part of oldBody.parts) {
      this.bodyToEntry.delete(part.id);
    }

    this.scene.tweens.killTweensOf(entry.container);
    this.scene.matter.world.remove(oldBody);
    entry.container.destroy();
    this.entries.delete(oldId);
    this.fallTrackers.delete(oldBody.id);

    const cohesive = entry.cohesive;
    components.sort((a, b) => countPixels(b.grid) - countPixels(a.grid));

    const parentTag = (oldBody.plugin as { battleRole?: string }).battleRole;

    for (let i = 0; i < components.length; i += 1) {
      this.spawnComponentEntry(
        components[i],
        oldBody,
        oldCom,
        oldHp,
        velocity,
        angularVelocity,
        cohesive,
        i === 0 ? parentTag : undefined,
      );
    }
  }

  private spawnComponentEntry(
    component: GridComponent,
    oldBody: MatterJS.BodyType,
    oldCom: Vector2,
    parentHp: HpGrid,
    velocity: Vector2,
    angularVelocity: number,
    cohesive: boolean,
    battleRole?: string,
  ): void {
    const object = new PixelObject(component.grid, this.pixelSize);
    const snapshot = object.snapshot(this.materials);
    const anchor = this.computeComponentAnchorWorld(oldBody, oldCom, component);

    const body = buildPixelCompoundBody(
      this.scene.matter,
      object.grid,
      this.pixelSize,
      this.materials,
      anchor.x,
      anchor.y,
    );

    if (!body) {
      return;
    }

    this.scene.matter.body.setVelocity(body, velocity);
    this.scene.matter.body.setAngularVelocity(body, angularVelocity);
    this.scene.matter.world.add(body);
    this.correctFloorPenetration(body);

    const pixelVisuals = this.createPixelVisuals(object, snapshot.centerOfMass);
    const container = this.buildVisualContainer(body, pixelVisuals);
    const newEntry = this.register(object, body, container, snapshot.centerOfMass, pixelVisuals);
    // Only the largest chunk keeps team attribution — debris must not prolong a battle.
    if (battleRole !== undefined) {
      (body.plugin as { battleRole?: string }).battleRole = battleRole;
    }
    newEntry.cohesive = cohesive;
    newEntry.hpGrid = createHpGridFromComponent(
      component.grid,
      parentHp,
      component.originX,
      component.originY,
      this.materials,
    );
  }

  private computeComponentAnchorWorld(
    oldBody: MatterJS.BodyType,
    oldCom: Vector2,
    component: GridComponent,
  ): { x: number; y: number } {
    let sumX = 0;
    let sumY = 0;
    let count = 0;

    for (let y = 0; y < component.grid.length; y += 1) {
      for (let x = 0; x < (component.grid[y]?.length ?? 0); x += 1) {
        if (!component.grid[y][x]) {
          continue;
        }

        const world = gridCellToWorld(
          oldBody,
          oldCom,
          this.pixelSize,
          component.originX + x,
          component.originY + y,
        );
        sumX += world.x;
        sumY += world.y;
        count += 1;
      }
    }

    if (count === 0) {
      return { ...oldBody.position };
    }

    return { x: sumX / count, y: sumY / count };
  }

  private rebuildEntry(entry: DestructibleEntry): void {
    const velocity = { ...entry.body.velocity };
    const angularVelocity = entry.body.angularVelocity;
    const oldCom = entry.centerOfMass;
    const anchor = computeGridBBoxCenterWorld(
      entry.body,
      oldCom,
      entry.object.grid,
      this.pixelSize,
    ) ?? { ...entry.body.position };

    // Preserve consumer-defined tags (e.g. battle team) across the rebuild.
    const preservedRole = (entry.body.plugin as { battleRole?: string }).battleRole;

    for (const part of entry.body.parts) {
      this.bodyToEntry.delete(part.id);
    }

    this.scene.tweens.killTweensOf(entry.container);
    this.scene.matter.world.remove(entry.body);
    entry.container.destroy();

    const snapshot = entry.object.snapshot(this.materials);
    entry.centerOfMass = snapshot.centerOfMass;

    const newBody = buildPixelCompoundBody(
      this.scene.matter,
      entry.object.grid,
      this.pixelSize,
      this.materials,
      anchor.x,
      anchor.y,
      entry.wetPhysicsSynced ? entry.wetExposure : undefined,
    );

    if (!newBody) {
      this.entries.delete(entry.id);
      return;
    }

    newBody.label = DESTRUCTIBLE_LABEL;
    (newBody.plugin as { destructibleId?: number }).destructibleId = entry.id;
    if (preservedRole !== undefined) {
      (newBody.plugin as { battleRole?: string }).battleRole = preservedRole;
    }

    this.scene.matter.world.add(newBody);

    if (entry.keepStatic) {
      this.scene.matter.body.setStatic(newBody, true);
    } else {
      this.scene.matter.body.setVelocity(newBody, velocity);
      this.scene.matter.body.setAngularVelocity(newBody, angularVelocity);
      this.correctFloorPenetration(newBody);
    }

    this.linkBodyParts(entry, newBody);
    entry.pixelVisuals = this.buildPixelVisuals(entry);
    entry.container = this.buildContainer(entry);
  }

  private correctAllFloorPenetration(): void {
    for (const entry of this.entries.values()) {
      this.correctFloorPenetration(entry.body);
    }

    for (const shard of this.shards) {
      this.correctFloorPenetration(shard.body);
    }
  }

  private correctFloorPenetration(body: MatterJS.BodyType): void {
    if (body.isStatic) {
      return;
    }

    const overflow = body.bounds.max.y - this.floorTopY;
    if (overflow <= 0.5) {
      return;
    }

    this.scene.matter.body.translate(body, { x: 0, y: -overflow }, false);

    if (body.velocity.y <= 0) {
      return;
    }

    // Inelastic bodies: kill downward speed. Bouncy ones keep velocity for Matter restitution.
    const restitution = body.restitution ?? 0;
    if (restitution <= 0.08) {
      this.scene.matter.body.setVelocity(body, {
        x: body.velocity.x,
        y: 0,
      });
    }
  }

  private resolveStrikerMaterial(
    other: MatterJS.BodyType,
    otherEntry: DestructibleEntry | undefined,
    contactX: number,
    contactY: number,
  ): MaterialId | null {
    if (otherEntry) {
      const strikerCell = this.findDamagedCell(otherEntry, contactX, contactY);
      if (strikerCell) {
        return otherEntry.object.getCell(strikerCell.x, strikerCell.y);
      }

      for (let y = 0; y < otherEntry.object.height; y += 1) {
        for (let x = 0; x < otherEntry.object.width; x += 1) {
          const materialId = otherEntry.object.getCell(x, y);
          if (materialId) {
            return materialId;
          }
        }
      }

      return null;
    }

    if (other.label === SHARD_LABEL) {
      return this.shards.find((shard) => shard.body.id === other.id)?.materialId ?? null;
    }

    return null;
  }

  private findDamagedCell(
    entry: DestructibleEntry,
    worldX: number,
    worldY: number,
  ): { x: number; y: number } | null {
    const direct = worldToGridCell(
      entry.body,
      entry.centerOfMass,
      this.pixelSize,
      worldX,
      worldY,
      entry.object.width,
      entry.object.height,
    );

    if (direct && entry.object.getCell(direct.x, direct.y)) {
      return direct;
    }

    let bestCell: { x: number; y: number } | null = null;
    let bestDistance = this.pixelSize * 1.25;

    for (let y = 0; y < entry.object.height; y += 1) {
      for (let x = 0; x < entry.object.width; x += 1) {
        if (!entry.object.getCell(x, y)) {
          continue;
        }

        const center = gridCellToWorld(
          entry.body,
          entry.centerOfMass,
          this.pixelSize,
          x,
          y,
        );
        const dx = center.x - worldX;
        const dy = center.y - worldY;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance < bestDistance) {
          bestDistance = distance;
          bestCell = { x, y };
        }
      }
    }

    return bestCell;
  }

  private collectImpactCells(
    entry: DestructibleEntry,
    worldX: number,
    worldY: number,
    impactSpeed: number,
  ): { x: number; y: number; falloff: number }[] {
    const primary = this.findDamagedCell(entry, worldX, worldY);
    if (!primary) {
      return [];
    }

    const radius = impactSpeed >= 4 ? 2 : 1;
    const hits: { x: number; y: number; falloff: number }[] = [];

    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        const x = primary.x + dx;
        const y = primary.y + dy;

        if (x < 0 || y < 0 || x >= entry.object.width || y >= entry.object.height) {
          continue;
        }

        if (!entry.object.getCell(x, y)) {
          continue;
        }

        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance > radius) {
          continue;
        }

        const falloff = distance <= 0.01 ? 1 : Math.max(0.35, 1 - distance * 0.25);
        hits.push({ x, y, falloff });
      }
    }

    return hits;
  }

  private findContactCellsUnder(
    victim: DestructibleEntry,
    striker: MatterJS.BodyType,
  ): { x: number; y: number; falloff: number }[] {
    const strikerBounds = striker.bounds;
    const pad = this.pixelSize * 0.75;
    const interfaceY = strikerBounds.max.y;
    const half = this.pixelSize / 2;
    const hits: { x: number; y: number; falloff: number }[] = [];

    for (let y = 0; y < victim.object.height; y += 1) {
      for (let x = 0; x < victim.object.width; x += 1) {
        if (!victim.object.getCell(x, y)) {
          continue;
        }

        const center = gridCellToWorld(
          victim.body,
          victim.centerOfMass,
          this.pixelSize,
          x,
          y,
        );
        const cellTop = center.y - half;
        const cellBottom = center.y + half;

        if (cellBottom < interfaceY - pad || cellTop > interfaceY + pad) {
          continue;
        }

        if (
          center.x < strikerBounds.min.x - pad ||
          center.x > strikerBounds.max.x + pad
        ) {
          continue;
        }

        hits.push({ x, y, falloff: 1 });
      }
    }

    return hits;
  }

  private buildPixelVisuals(entry: DestructibleEntry): Map<string, PixelVisual> {
    const visuals = new Map<string, PixelVisual>();
    const crackFraction = this.materials.getBalance().crackHpFraction ?? 0.45;

    for (let y = 0; y < entry.object.height; y += 1) {
      for (let x = 0; x < entry.object.width; x += 1) {
        const materialId = entry.object.getCell(x, y);
        if (!materialId) {
          continue;
        }

        const maxHp = getMaxHp(entry.object.grid, x, y, this.materials);
        const hp = entry.hpGrid[y][x];
        const cracked = Boolean(
          materialId &&
          !this.materials.isLiquid(materialId) &&
          isCracked(hp, maxHp, crackFraction),
        );

        const lx = (x + 0.5) * this.pixelSize - entry.centerOfMass.x * this.pixelSize;
        const ly = (y + 0.5) * this.pixelSize - entry.centerOfMass.y * this.pixelSize;

        const sprite = createMaterialPixel(
          this.scene,
          this.materials,
          materialId,
          lx,
          ly,
          this.pixelSize,
          false,
        );
        sprite.clearMask();

        if (cracked) {
          tintMaterialPixel(sprite, materialId, this.materials);
        }

        const cracks = this.scene.make.graphics({}, false);
        cracks.setPosition(lx - this.pixelSize / 2, ly - this.pixelSize / 2);
        cracks.setVisible(cracked);
        if (cracked) {
          drawPixelCracks(cracks, this.pixelSize, crackHashSeed(x, y));
        }

        visuals.set(cellKey(x, y), { sprite, cracks });
      }
    }

    return visuals;
  }

  private buildContainer(entry: DestructibleEntry): Phaser.GameObjects.Container {
    const container = this.scene.add
      .container(entry.body.position.x, entry.body.position.y)
      .setDepth(10);

    for (const visual of entry.pixelVisuals.values()) {
      container.add(visual.sprite);
      container.add(visual.cracks);
    }

    return container;
  }

  private spawnShard(
    materialId: MaterialId,
    worldX: number,
    worldY: number,
    velocityX: number,
    velocityY: number,
  ): void {
    const body = buildSinglePixelBody(
      this.scene.matter,
      materialId,
      this.pixelSize,
      this.materials,
      worldX,
      worldY,
    );

    body.label = SHARD_LABEL;
    this.scene.matter.body.setVelocity(body, { x: velocityX, y: velocityY });
    this.scene.matter.world.add(body);

    const sprite = createMaterialPixel(
      this.scene,
      this.materials,
      materialId,
      worldX,
      worldY,
      this.pixelSize,
    );
    sprite.setDepth(4);

    const cracks = this.scene.add.graphics().setDepth(5).setVisible(false);

    const maxHp = this.materials.getPixelHp(materialId);
    this.shards.push({
      body,
      sprite,
      hp: maxHp,
      maxHp,
      cracked: false,
      materialId,
      cracks,
      fallTracker: createFallTracker(),
    });
    this.fallTrackers.set(body.id, createFallTracker());
  }

  private updateShardVisual(shard: PixelShard): void {
    const crackFraction = this.materials.getBalance().crackHpFraction ?? 0.45;

    if (!shard.cracked && !this.materials.isLiquid(shard.materialId) && isCracked(shard.hp, shard.maxHp, crackFraction)) {
      shard.cracked = true;
      tintMaterialPixel(shard.sprite, shard.materialId, this.materials);
      shard.cracks.setVisible(true);
      drawPixelCracks(shard.cracks, this.pixelSize, shard.body.id);
    }
  }

  private destroyShard(shard: PixelShard): void {
    const index = this.shards.indexOf(shard);
    if (index >= 0) {
      this.shards.splice(index, 1);
    }

    this.feedback.playBreak(
      shard.materialId,
      shard.body.position.x,
      shard.body.position.y,
      0.75,
    );

    this.scene.matter.world.remove(shard.body);
    shard.sprite.destroy();
    shard.cracks.destroy();
  }

  private pickContactPoint(
    pair: Phaser.Types.Physics.Matter.MatterCollisionPair,
    target: MatterJS.BodyType,
  ): { x: number; y: number } {
    return pickPairContactPoint(pair, target.position);
  }

  createPixelVisuals(
    object: PixelObject,
    centerOfMass: Vector2,
  ): Map<string, PixelVisual> {
    const visuals = new Map<string, PixelVisual>();

    for (let y = 0; y < object.height; y += 1) {
      for (let x = 0; x < object.width; x += 1) {
        const materialId = object.getCell(x, y);
        if (!materialId) {
          continue;
        }

        const lx = (x + 0.5) * this.pixelSize - centerOfMass.x * this.pixelSize;
        const ly = (y + 0.5) * this.pixelSize - centerOfMass.y * this.pixelSize;
        const sprite = createMaterialPixel(
          this.scene,
          this.materials,
          materialId,
          lx,
          ly,
          this.pixelSize,
          false,
        );
        sprite.clearMask();

        const cracks = this.scene.make.graphics({}, false);
        cracks.setPosition(lx - this.pixelSize / 2, ly - this.pixelSize / 2);
        cracks.setVisible(false);
        visuals.set(cellKey(x, y), { sprite, cracks });
      }
    }

    return visuals;
  }

  buildVisualContainer(
    body: MatterJS.BodyType,
    pixelVisuals: Map<string, PixelVisual>,
  ): Phaser.GameObjects.Container {
    const container = this.scene.add.container(body.position.x, body.position.y).setDepth(10);

    for (const visual of pixelVisuals.values()) {
      visual.sprite.setVisible(true);
      visual.sprite.clearMask();
      container.add(visual.sprite);
      container.add(visual.cracks);
    }

    return container;
  }
}
