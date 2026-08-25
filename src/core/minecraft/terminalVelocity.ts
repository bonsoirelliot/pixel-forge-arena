import Phaser from 'phaser';

/** Cap downward fall speed only — do not clamp upward velocity (bounces). */
export function applyTerminalVelocity(
  matter: Phaser.Physics.Matter.MatterPhysics,
  body: MatterJS.BodyType,
  maxFallSpeed: number,
  grounded: boolean,
  inLiquid: boolean,
): void {
  if (grounded || inLiquid || body.isStatic) {
    return;
  }

  const vy = body.velocity.y;
  if (vy <= maxFallSpeed) {
    return;
  }

  matter.body.setVelocity(body, {
    x: body.velocity.x,
    y: maxFallSpeed,
  });
}
