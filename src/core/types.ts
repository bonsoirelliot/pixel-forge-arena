export type MaterialId = string;

export type MaterialCell = MaterialId | null;

/** Grid of material ids. Row-major, [y][x]. */
export type PixelGrid = MaterialCell[][];

export interface MaterialVisual {
  animated?: boolean;
  liquid?: boolean;
}

/** Forge palette / shop metadata (single source in materials.json). */
export interface MaterialForgeMeta {
  paintable: boolean;
  icon: string;
  roleLabel: string;
  shopPrice: number;
  starter?: boolean;
}

/** Gameplay flags from MATERIALS.md — logic reads these instead of material ids. */
export interface MaterialBehavior {
  flammable?: boolean;
  /** Emits heat and can ignite neighbors (lava, charcoal). */
  ignitionSource?: boolean;
  /** Stays hot without an external source. */
  selfBurning?: boolean;
  porous?: boolean;
  conductive?: boolean;
  oxidizable?: boolean;
  /** Product when oxidized by water exposure (iron → rusted_iron). */
  oxidizesTo?: string;
  vaporizable?: boolean;
  brittle?: boolean;
  elastic?: boolean;
  magical?: boolean;
  freezable?: boolean;
  meltable?: boolean;
  dissolvable?: boolean;
  /** Solid that hardens when touching hot liquid (stone → hardened_stone). */
  hardenable?: boolean;
  /** Product when fully burned or scorched by hot liquid. */
  burnsTo?: string;
  /** Product when hardened by hot liquid contact. */
  hardensTo?: string;
  /** Product when hot liquid is quenched by cool liquid (lava → stone). */
  quenchesTo?: string;
  /** Product when a freezable liquid freezes (water → ice). */
  freezesTo?: string;
  /** High-impact resistance derivative (hardened_stone). */
  hardened?: boolean;
  /** Material id produced when meltsOnHotContact (default: water). */
  meltsTo?: string;
  /** Solid that can be heated into another material (iron → heated_iron). */
  heatable?: boolean;
  heatsTo?: string;
  /** Heated derivative that cools back (heated_iron → iron). */
  coolsTo?: string;
  /** Used when temperature simulation exists (°C). */
  ignitionTemperature?: number;
  meltingTemperature?: number;
  thermalConductivity?: number;
}

export interface MaterialSurfacePhysics {
  /** Contact grip while sliding (0 = ice, 1 = rough stone). */
  friction: number;
  /** Contact grip at rest. */
  frictionStatic: number;
  /** Bounce on impact (0 = dead, 1 = superball). */
  restitution: number;
  /** Air/resistance drag; higher = slows faster (lava > water). */
  frictionAir: number;
}

export interface MaterialDefinition {
  id: MaterialId;
  name: string;
  color: string;
  density: number;
  cost: number;
  fireResistance: number;
  electricResistance: number;
  /** Normalized strike power (0–1). */
  strength?: number;
  /** Toughness for HP and impact breaking. Higher = tougher. */
  hardness?: number;
  /** Explosion / high-speed impact resistance. */
  blastResistance?: number;
  slipperiness?: number;
  fallDamageMultiplier?: number;
  knockbackResistance?: number;
  /** False for rubber, honey, TNT — they bounce/absorb instead of chipping. */
  breakable?: boolean;
  visual?: MaterialVisual;
  physics?: Partial<MaterialSurfacePhysics>;
  behavior?: MaterialBehavior;
  forge?: MaterialForgeMeta;
}

export interface MaterialsFile {
  materials: MaterialDefinition[];
}

export type PhysicsCombineMode = 'average' | 'minimum' | 'maximum' | 'multiply';

export interface CollisionPairRule {
  striker?: MaterialId;
  target?: MaterialId;
  restitutionCombine?: PhysicsCombineMode;
  frictionCombine?: PhysicsCombineMode;
  /** Min strikerMass/targetMass to deal impact damage (1.05 = 5% heavier). */
  damageMassRatio?: number;
  damageScale?: number;
  note?: string;
}

export interface CollisionRulesDefaults {
  restitutionCombine?: PhysicsCombineMode;
  frictionCombine?: PhysicsCombineMode;
  damageMassRatio?: number;
  damageScale?: number;
}

export interface CollisionRulesFile {
  defaults: CollisionRulesDefaults;
  pairs: CollisionPairRule[];
}

export interface PhysicsBalance {
  pixelMassUnit: number;
  pixelHpUnit: number;
  collisionDamageScale?: number;
  depthDamageScale?: number;
  minImpactSpeed?: number;
  /** Default mass ratio striker/target before impact damage (see collisionRules.json). */
  damageMassRatio?: number;
  /** MC fall damage: blocks of safe fall (default 3). */
  fallSafeBlocks?: number;
  fallSpeedToBlocks?: number;
  fallDamageHpPerBlock?: number;
  /** Impacts above this speed scale damage by blast resistance. */
  blastImpactThreshold?: number;
  knockbackScale?: number;
  liquidDragScale?: number;
  crackHpFraction?: number;
  damageCooldownMs?: number;
  crushDamageScale?: number;
  crushMinMassRatio?: number;
  interactionTickMs?: number;
  rustExposureMs?: number;
  burnExposureMs?: number;
  wetExposureMs?: number;
  dryExposureMs?: number;
  freezeExposureMs?: number;
  heatExposureMs?: number;
  /** Extra damage multiplier for brittle materials (crystal, bone, ice). */
  brittleDamageMultiplier?: number;
  bondHpUnit?: number;
  bondLoadScale?: number;
  bondStressScale?: number;
  temperatureAmbientC?: number;
  temperatureDiffuseScale?: number;
  temperatureSourcePull?: number;
  temperatureFreezeAtC?: number;
  temperatureMeltMarginC?: number;
  hardenedImpactMultiplier?: number;
  /** Max downward speed in air (Matter velocity units). */
  terminalVelocityY?: number;
  /** Buoyancy force scale in lava (weaker than water). */
  lavaBuoyancyScale?: number;
  buoyancyScale?: number;
  floorSlipperiness?: number;
  explosionPower?: number;
  explosionRadius?: number;
  tntImpactThreshold?: number;
}

export interface PhysicalProperties {
  density: number;
  strength: number;
  cost: number;
  fireResistance: number;
  electricResistance: number;
}

export interface PixelStats {
  pixelCount: number;
  totalMass: number;
  totalHp: number;
  totalCost: number;
  averageDensity: number;
  averageStrength: number;
  /** Mass-weighted share of flammable pixels (0–1). */
  flammableFraction: number;
  /** Mass-weighted share of conductive pixels (0–1). */
  conductiveFraction: number;
  /** Mass-weighted average thermal conductivity (0–1). */
  averageThermalConductivity: number;
  /** Mass-weighted share of porous pixels (0–1). */
  porousFraction: number;
  /** Mass-weighted share of brittle pixels (0–1). */
  brittleFraction: number;
  /** Mass-weighted share of magical pixels (0–1). */
  magicalFraction: number;
}

export interface Vector2 {
  x: number;
  y: number;
}

export interface PixelObjectSnapshot {
  grid: PixelGrid;
  pixelSize: number;
  stats: PixelStats;
  centerOfMass: Vector2;
}
