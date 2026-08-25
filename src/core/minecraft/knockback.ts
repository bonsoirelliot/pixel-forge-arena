import Phaser from 'phaser';

export interface KnockbackImpulse {
  x: number;
  y: number;
}

/** MC-style knockback from collision impulse. */
export function computeKnockbackImpulse(
  impactSpeed: number,
  strikerMass: number,
  targetMass: number,
  breakingDelta: number,
  normalX: number,
  normalY: number,
  knockbackResistance: number,
  scale: number,
): KnockbackImpulse {
  if (impactSpeed <= 0.05) {
    return { x: 0, y: 0 };
  }

  const massFactor = Math.sqrt(strikerMass / Math.max(0.01, targetMass));
  const strength =
    impactSpeed * massFactor * (0.35 + breakingDelta * 0.45) * scale * (1 - knockbackResistance);

  const len = Math.sqrt(normalX * normalX + normalY * normalY) || 1;
  return {
    x: (normalX / len) * strength,
    y: (normalY / len) * strength,
  };
}

export function applyKnockbackToBody(
  matter: Phaser.Physics.Matter.MatterPhysics,
  body: MatterJS.BodyType,
  impulse: KnockbackImpulse,
): void {
  if (impulse.x === 0 && impulse.y === 0) {
    return;
  }

  matter.body.setVelocity(body, {
    x: body.velocity.x + impulse.x,
    y: body.velocity.y + impulse.y,
  });
}

/**
 * Knockback applied at a contact point: adds linear velocity plus spin from the
 * off-center lever arm (r × impulse), so glancing hits make objects tumble.
 */
export function applyKnockbackAtPoint(
  matter: Phaser.Physics.Matter.MatterPhysics,
  body: MatterJS.BodyType,
  impulse: KnockbackImpulse,
  contactX: number,
  contactY: number,
  spinScale = 0.5,
): void {
  if (impulse.x === 0 && impulse.y === 0) {
    return;
  }

  matter.body.setVelocity(body, {
    x: body.velocity.x + impulse.x,
    y: body.velocity.y + impulse.y,
  });

  const rx = contactX - body.position.x;
  const ry = contactY - body.position.y;
  const cross = rx * impulse.y - ry * impulse.x;
  const inverseInertia = body.inverseInertia ?? 0;
  const mass = body.mass ?? 1;

  const angularDelta = cross * mass * inverseInertia * spinScale;
  if (Number.isFinite(angularDelta) && angularDelta !== 0) {
    matter.body.setAngularVelocity(body, body.angularVelocity + angularDelta);
  }
}

type MatterContact = { vertex?: { x: number; y: number } };

/** World-space contact point from a Matter collision pair. */
export function pickPairContactPoint(
  pair: Phaser.Types.Physics.Matter.MatterCollisionPair,
  fallback: { x: number; y: number },
): { x: number; y: number } {
  const contacts = pair.contacts as MatterContact[] | undefined;
  if (contacts && contacts.length > 0) {
    const vertex = contacts[0].vertex;
    if (vertex) {
      return { x: vertex.x, y: vertex.y };
    }
  }

  return fallback;
}

/**
 * Collision normal for knockback — uses Matter SAT normal (away from bodyA),
 * not center-to-center (which skews sideways on flat landings).
 */
export function pickKnockbackNormal(
  pair: Phaser.Types.Physics.Matter.MatterCollisionPair,
  target: MatterJS.BodyType,
): { x: number; y: number } {
  const collision = pair.collision;
  const nx = collision?.normal?.x ?? 0;
  const ny = collision?.normal?.y ?? 0;
  const len = Math.sqrt(nx * nx + ny * ny);

  if (len > 0.001) {
    const parentA = collision.parentA ?? pair.bodyA.parent ?? pair.bodyA;
    const targetParent = target.parent ?? target;
    const targetIsBodyA = targetParent.id === parentA.id;
    const sign = targetIsBodyA ? -1 : 1;
    return { x: (nx / len) * sign, y: (ny / len) * sign };
  }

  const other = pair.bodyA.id === target.id ? pair.bodyB : pair.bodyA;
  const dx = target.position.x - other.position.x;
  const dy = target.position.y - other.position.y;
  const fallbackLen = Math.sqrt(dx * dx + dy * dy) || 1;
  return { x: dx / fallbackLen, y: dy / fallbackLen };
}
