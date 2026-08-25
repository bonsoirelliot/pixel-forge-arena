import Phaser from 'phaser';

/** Material gathers into the painted cell, so the motion reads as application rather than debris. */
export function spawnForgePaintBurst(
  scene: Phaser.Scene,
  x: number,
  y: number,
  color: number,
): void {
  const ring = scene.add.graphics().setPosition(x, y).setDepth(12).setScale(1.65).setAlpha(0.35);
  ring.lineStyle(3, 0xffffff, 0.9);
  ring.strokeCircle(0, 0, 8);
  ring.lineStyle(2, color, 0.9);
  ring.strokeCircle(0, 0, 12);
  scene.tweens.add({
    targets: ring,
    alpha: 0,
    scaleX: 0.55,
    scaleY: 0.55,
    duration: 220,
    ease: 'Cubic.easeIn',
    onComplete: () => ring.destroy(),
  });

  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI * 2 * i) / 6 + Phaser.Math.FloatBetween(-0.2, 0.2);
    const distance = Phaser.Math.Between(22, 36);
    const chip = scene.add
      .rectangle(
        x + Math.cos(angle) * distance,
        y + Math.sin(angle) * distance,
        Phaser.Math.Between(3, 6),
        Phaser.Math.Between(3, 6),
        color,
        0.9,
      )
      .setDepth(13)
      .setRotation(angle);
    scene.tweens.add({
      targets: chip,
      x,
      y,
      angle: Phaser.Math.Between(-45, 45),
      alpha: 0,
      scaleX: 0.2,
      scaleY: 0.2,
      duration: Phaser.Math.Between(170, 250),
      delay: i * 10,
      ease: 'Cubic.easeIn',
      onComplete: () => chip.destroy(),
    });
  }

  const settle = scene.add
    .rectangle(x, y, 15, 15, 0xffffff, 0.32)
    .setDepth(11)
    .setScale(1.25);
  scene.tweens.add({
    targets: settle,
    alpha: 0,
    scaleX: 1,
    scaleY: 1,
    duration: 190,
    ease: 'Quad.easeOut',
    onComplete: () => settle.destroy(),
  });
}
