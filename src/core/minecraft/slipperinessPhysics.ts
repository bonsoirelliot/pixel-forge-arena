import Phaser from 'phaser';

export const DEFAULT_SLIP = 0.6;
const ICE_SLIP = 0.98;
/** Only ice (and similar) surfaces get MC-style slide force — not rubber. */
const SLIDE_MIN_SLIP = 0.92;

export interface SurfaceContactInfo {
  slipperiness: number;
  hasHoney: boolean;
}

/** MC-style slide: low friction surfaces keep horizontal momentum via drag force. */
export function applySlipperinessPhysics(
  matter: Phaser.Physics.Matter.MatterPhysics,
  body: MatterJS.BodyType,
  contact: SurfaceContactInfo,
  grounded: boolean,
): void {
  if (!grounded) {
    return;
  }

  const mass = body.mass ?? 1;

  if (contact.hasHoney) {
    const vx = body.velocity.x;
    const vy = body.velocity.y;
    matter.body.applyForce(body, body.position, {
      x: -vx * 0.35 * mass,
      y: -vy * 0.45 * mass,
    });
    return;
  }

  if (contact.slipperiness < SLIDE_MIN_SLIP) {
    return;
  }

  const vx = body.velocity.x;
  if (Math.abs(vx) < 0.08) {
    return;
  }

  const slide = (contact.slipperiness - DEFAULT_SLIP) * 0.022;
  matter.body.applyForce(body, body.position, {
    x: Math.sign(vx) * slide * mass,
    y: 0,
  });
}

export function slipperinessToFrictionScale(slipperiness: number): number {
  if (slipperiness <= DEFAULT_SLIP + 0.02) {
    return 1;
  }

  const t = Phaser.Math.Clamp((slipperiness - DEFAULT_SLIP) / (ICE_SLIP - DEFAULT_SLIP), 0, 1);
  return 1 - t * 0.9;
}

export function mergeSurfaceContact(
  current: SurfaceContactInfo,
  materialId: string,
  slipperiness: number,
): SurfaceContactInfo {
  return {
    slipperiness: Math.max(current.slipperiness, slipperiness),
    hasHoney: current.hasHoney || materialId === 'honey',
  };
}

export function defaultSurfaceContact(): SurfaceContactInfo {
  return { slipperiness: DEFAULT_SLIP, hasHoney: false };
}
