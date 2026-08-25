import type {
  CollisionRulesFile,
  MaterialBehavior,
  MaterialDefinition,
  MaterialsFile,
  MaterialSurfacePhysics,
  PhysicalProperties,
  PhysicsBalance,
} from '@/core/types';
import { getDefaultSurfacePhysics, surfacePhysicsForSimulation } from '@/core/physics/materialPhysics';
import { DEFAULT_SLIP } from '@/core/minecraft/slipperinessPhysics';
import {
  resolveCollisionOutcome,
  type CollisionOutcome,
  type ResolveCollisionParams,
} from '@/core/physics/materialPairCollision';

export class MaterialRegistry {
  private readonly materials = new Map<string, MaterialDefinition>();
  private readonly collisionRules: CollisionRulesFile;

  constructor(
    file: MaterialsFile,
    private readonly balance: PhysicsBalance,
    collisionRules: CollisionRulesFile,
  ) {
    for (const material of file.materials) {
      this.materials.set(material.id, material);
    }
    this.collisionRules = collisionRules;
  }

  getCollisionRules(): CollisionRulesFile {
    return this.collisionRules;
  }

  resolveCollisionOutcome(
    params: Omit<ResolveCollisionParams, 'registry' | 'balance'>,
  ): CollisionOutcome {
    return resolveCollisionOutcome(
      { ...params, registry: this, balance: this.balance },
      this.collisionRules,
    );
  }

  getAll(): MaterialDefinition[] {
    return [...this.materials.values()];
  }

  getById(id: string): MaterialDefinition | undefined {
    return this.materials.get(id);
  }

  getBehavior(id: string): MaterialBehavior {
    return this.materials.get(id)?.behavior ?? {};
  }

  isFlammable(id: string): boolean {
    const behavior = this.getBehavior(id);
    if (behavior.flammable !== undefined) {
      return behavior.flammable;
    }

    const material = this.materials.get(id);
    return (material?.fireResistance ?? 1) < 0.2;
  }

  isIgnitionSource(id: string): boolean {
    return this.getBehavior(id).ignitionSource === true;
  }

  isSelfBurning(id: string): boolean {
    return this.getBehavior(id).selfBurning === true;
  }

  isPorous(id: string): boolean {
    return this.getBehavior(id).porous === true;
  }

  isConductive(id: string): boolean {
    return this.getBehavior(id).conductive === true;
  }

  isOxidizable(id: string): boolean {
    return this.getBehavior(id).oxidizable === true;
  }

  getOxidizeProduct(id: string): string | null {
    if (!this.isOxidizable(id)) {
      return null;
    }

    return this.getBehavior(id).oxidizesTo ?? null;
  }

  isVaporizable(id: string): boolean {
    return this.getBehavior(id).vaporizable === true;
  }

  isBrittle(id: string): boolean {
    return this.getBehavior(id).brittle === true;
  }

  /** Brittle materials shatter easier under impact. */
  getBrittleDamageMultiplier(id: string): number {
    if (!this.isBrittle(id)) {
      return 1;
    }

    return this.balance.brittleDamageMultiplier ?? 1.4;
  }

  isElastic(id: string): boolean {
    return this.getBehavior(id).elastic === true;
  }

  isMagical(id: string): boolean {
    return this.getBehavior(id).magical === true;
  }

  isFreezable(id: string): boolean {
    return this.getBehavior(id).freezable === true;
  }

  isMeltable(id: string): boolean {
    const meltable = this.getBehavior(id).meltable;
    if (meltable !== undefined) {
      return meltable;
    }

    return this.getBehavior(id).meltingTemperature !== undefined;
  }

  isDissolvable(id: string): boolean {
    return this.getBehavior(id).dissolvable === true;
  }

  isHardenable(id: string): boolean {
    return this.getBehavior(id).hardenable === true;
  }

  isHardened(id: string): boolean {
    return this.getBehavior(id).hardened === true;
  }

  isHotLiquid(id: string): boolean {
    return this.isLiquid(id) && this.isIgnitionSource(id);
  }

  getBurnProduct(id: string): string | null {
    if (!this.isFlammable(id)) {
      return null;
    }

    return this.getBehavior(id).burnsTo ?? 'charcoal';
  }

  getHardenProduct(id: string): string | null {
    if (!this.isHardenable(id)) {
      return null;
    }

    return this.getBehavior(id).hardensTo ?? 'hardened_stone';
  }

  getQuenchProduct(id: string): string | null {
    if (!this.isHotLiquid(id)) {
      return null;
    }

    return this.getBehavior(id).quenchesTo ?? null;
  }

  getFreezeProduct(id: string): string | null {
    if (!this.isFreezable(id)) {
      return null;
    }

    return this.getBehavior(id).freezesTo ?? 'ice';
  }

  /** Solid that melts on contact with hot liquid (ice at 0°C). */
  meltsOnHotContact(id: string): boolean {
    if (!this.isMeltable(id) || this.isLiquid(id)) {
      return false;
    }

    return (this.getBehavior(id).meltingTemperature ?? Infinity) <= 0;
  }

  /** Product when a low-melting solid touches hot liquid. */
  getMeltProduct(id: string): string | null {
    if (!this.meltsOnHotContact(id)) {
      return null;
    }

    return this.getBehavior(id).meltsTo ?? 'water';
  }

  /** Solid that freezes adjacent freezable liquids (ice). */
  isFreezingSource(id: string): boolean {
    return this.meltsOnHotContact(id);
  }

  /** Cool liquid that extinguishes fire (water). */
  isExtinguishingLiquid(id: string): boolean {
    return this.isLiquid(id) && !this.isIgnitionSource(id);
  }

  getFireResistance(id: string): number {
    return this.getPhysicalProperties(id).fireResistance;
  }

  /** Higher resistance → slower burn (0.12–1). */
  getBurnRate(id: string): number {
    return Math.max(0.12, 1 - this.getFireResistance(id) * 0.88);
  }

  isHeatable(id: string): boolean {
    return this.getBehavior(id).heatable === true;
  }

  getHeatProduct(id: string): string | null {
    if (!this.isHeatable(id)) {
      return null;
    }

    return this.getBehavior(id).heatsTo ?? null;
  }

  getCoolProduct(id: string): string | null {
    return this.getBehavior(id).coolsTo ?? null;
  }

  getThermalConductivity(id: string): number {
    const k = this.getBehavior(id).thermalConductivity;
    if (k !== undefined) {
      return k;
    }

    return this.isConductive(id) ? 0.5 : 0.05;
  }

  /** Lower ms for higher conductivity (gold heats faster than iron). */
  getHeatExposureMs(id: string, balance: PhysicsBalance): number {
    const base = balance.heatExposureMs ?? 3000;
    const k = this.getThermalConductivity(id);
    return base / Math.max(0.4, 0.35 + k * 0.65);
  }

  getDefaultId(): string {
    return this.getAll()[0]?.id ?? 'wood';
  }

  getBalance(): PhysicsBalance {
    return this.balance;
  }

  getPhysicalProperties(id: string): PhysicalProperties {
    const material = this.materials.get(id);
    if (!material) {
      return {
        density: 0,
        strength: 0,
        cost: 0,
        fireResistance: 0,
        electricResistance: 0,
      };
    }

    return {
      density: material.density,
      strength: this.getStrength(id),
      cost: material.cost,
      fireResistance: material.fireResistance,
      electricResistance: material.electricResistance,
    };
  }

  getPixelMass(id: string): number {
    return this.getPhysicalProperties(id).density * this.balance.pixelMassUnit;
  }

  /** HP per pixel from material hardness. */
  getPixelHp(id: string): number {
    return this.getHardness(id) * this.balance.pixelHpUnit;
  }

  getHardness(id: string): number {
    const material = this.materials.get(id);
    if (!material) {
      return 0.1;
    }
    if (material.hardness !== undefined) {
      return Math.max(0.1, material.hardness);
    }
    return Math.max(0.1, (material.strength ?? 0.3) * 2.5);
  }

  /** Normalized 0–1 strike power for combat stats. */
  getStrength(id: string): number {
    const material = this.materials.get(id);
    if (material?.strength !== undefined) {
      return material.strength;
    }
    return Math.min(1, Math.max(0.08, this.getHardness(id) / 6));
  }

  getBlastResistance(id: string): number {
    return this.materials.get(id)?.blastResistance ?? 1;
  }

  getFallDamageMultiplier(id: string): number {
    return this.materials.get(id)?.fallDamageMultiplier ?? 1;
  }

  getKnockbackResistance(id: string): number {
    return this.materials.get(id)?.knockbackResistance ?? 0;
  }

  getSlipperiness(id: string): number {
    return this.materials.get(id)?.slipperiness ?? DEFAULT_SLIP;
  }

  /** Whether impact/crush can chip pixels off this material. */
  isBreakable(id: string): boolean {
    const material = this.materials.get(id);
    if (!material) {
      return true;
    }
    if (material.breakable === false) {
      return false;
    }
    if (this.isLiquid(id)) {
      return false;
    }
    return (material.hardness ?? 0.1) > 0;
  }

  getSurfacePhysics(id: string): MaterialSurfacePhysics {
    const material = this.materials.get(id);
    if (!material) {
      return getDefaultSurfacePhysics();
    }

    const defaults = getDefaultSurfacePhysics();
    const override = material.physics ?? {};

    return surfacePhysicsForSimulation({
      friction: override.friction ?? defaults.friction,
      frictionStatic: override.frictionStatic ?? defaults.frictionStatic,
      restitution: override.restitution ?? defaults.restitution,
      frictionAir: override.frictionAir ?? defaults.frictionAir,
    });
  }

  getColor(id: string): number {
    const material = this.materials.get(id);
    if (!material) {
      return 0xffffff;
    }

    return Number.parseInt(material.color.replace('#', ''), 16);
  }

  getTextureKey(id: string): string {
    if (this.isAnimated(id)) {
      return `mat_${id}_0`;
    }

    return `mat_${id}`;
  }

  isAnimated(id: string): boolean {
    return this.materials.get(id)?.visual?.animated === true;
  }

  isLiquid(id: string): boolean {
    return this.materials.get(id)?.visual?.liquid === true;
  }

  getAnimationKey(id: string): string {
    return `anim_mat_${id}`;
  }

  getForgeMeta(id: string): MaterialDefinition['forge'] | undefined {
    return this.materials.get(id)?.forge;
  }

  isForgePaintable(id: string): boolean {
    return this.getForgeMeta(id)?.paintable === true;
  }

  isForgeStarter(id: string): boolean {
    return this.getForgeMeta(id)?.starter === true;
  }

  getForgeShopPrice(id: string): number {
    return this.getForgeMeta(id)?.shopPrice ?? 99;
  }

  getForgeRoleIcon(id: string): string {
    return this.getForgeMeta(id)?.icon ?? '●';
  }

  getForgeRoleLabel(id: string): string {
    return this.getForgeMeta(id)?.roleLabel ?? '';
  }

  /** Paintable forge materials sorted by shop price (wood first when price 0). */
  getPaintableForgeIds(): string[] {
    return this.getAll()
      .filter((m) => m.forge?.paintable)
      .sort((a, b) => (a.forge?.shopPrice ?? 99) - (b.forge?.shopPrice ?? 99))
      .map((m) => m.id);
  }

  /** Shop listing excludes free starter wood. */
  listShopMaterialIds(): string[] {
    return this.getPaintableForgeIds().filter((id) => this.getForgeShopPrice(id) > 0);
  }
}
