import Phaser from 'phaser';

const FX_TEXTURE = 'fx_particle';

export type ParticleKind = 'break' | 'impact' | 'splash' | 'sizzle' | 'spark' | 'bounce' | 'rust';

export function ensureFxTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(FX_TEXTURE)) {
    return;
  }

  const g = scene.add.graphics();
  g.fillStyle(0xffffff, 1);
  g.fillCircle(2, 2, 2);
  g.generateTexture(FX_TEXTURE, 4, 4);
  g.destroy();
}

export function burstParticles(
  scene: Phaser.Scene,
  kind: ParticleKind,
  x: number,
  y: number,
  tint: number,
  intensity = 1,
): void {
  ensureFxTexture(scene);

  const config = configForKind(kind, tint, intensity);
  const quantity = typeof config.quantity === 'number' ? config.quantity : 6;
  const lifespan = typeof config.lifespan === 'number' ? config.lifespan : 320;
  const emitter = scene.add.particles(x, y, FX_TEXTURE, config);
  emitter.setDepth(6);
  emitter.explode(quantity);

  scene.time.delayedCall(lifespan + 80, () => {
    emitter.destroy();
  });
}

function configForKind(
  kind: ParticleKind,
  tint: number,
  intensity: number,
): Phaser.Types.GameObjects.Particles.ParticleEmitterConfig {
  const scale = Phaser.Math.Clamp(intensity, 0.35, 2.5);

  switch (kind) {
    case 'break':
      return {
        lifespan: 380,
        quantity: Math.round(10 * scale),
        speed: { min: 40 * scale, max: 130 * scale },
        angle: { min: 0, max: 360 },
        scale: { start: 0.9 * scale, end: 0 },
        alpha: { start: 0.95, end: 0 },
        tint,
        gravityY: 220,
        emitting: false,
      };
    case 'impact':
      return {
        lifespan: 260,
        quantity: Math.round(6 * scale),
        speed: { min: 25 * scale, max: 90 * scale },
        angle: { min: 200, max: 340 },
        scale: { start: 0.7 * scale, end: 0 },
        alpha: { start: 0.85, end: 0 },
        tint,
        gravityY: 180,
        emitting: false,
      };
    case 'splash':
      return {
        lifespan: 420,
        quantity: Math.round(12 * scale),
        speed: { min: 30 * scale, max: 110 * scale },
        angle: { min: 200, max: 340 },
        scale: { start: 0.8 * scale, end: 0 },
        alpha: { start: 0.75, end: 0 },
        tint: [tint, 0x7dd3fc, 0xffffff],
        gravityY: 260,
        emitting: false,
      };
    case 'sizzle':
      return {
        lifespan: 520,
        quantity: Math.round(14 * scale),
        speed: { min: 15 * scale, max: 70 * scale },
        angle: { min: 240, max: 300 },
        scale: { start: 0.65 * scale, end: 0 },
        alpha: { start: 0.7, end: 0 },
        tint: [0xfbbf24, 0xf97316, 0x78716c],
        gravityY: -120,
        emitting: false,
      };
    case 'spark':
      return {
        lifespan: 200,
        quantity: Math.round(4 * scale),
        speed: { min: 20 * scale, max: 55 * scale },
        angle: { min: 0, max: 360 },
        scale: { start: 0.5, end: 0 },
        alpha: { start: 0.9, end: 0 },
        tint: [tint, 0xffffff],
        emitting: false,
      };
    case 'bounce':
      return {
        lifespan: 300,
        quantity: Math.round(5 * scale),
        speed: { min: 20 * scale, max: 60 * scale },
        angle: { min: 250, max: 290 },
        scale: { start: 0.55 * scale, end: 0 },
        alpha: { start: 0.8, end: 0 },
        tint,
        gravityY: 140,
        emitting: false,
      };
    case 'rust':
      return {
        lifespan: 360,
        quantity: Math.round(6 * scale),
        speed: { min: 10 * scale, max: 40 * scale },
        angle: { min: 230, max: 310 },
        scale: { start: 0.45 * scale, end: 0 },
        alpha: { start: 0.65, end: 0 },
        tint: [0xa16207, 0x78716c, tint],
        gravityY: 60,
        emitting: false,
      };
    default:
      return {
        lifespan: 280,
        quantity: 6,
        speed: { min: 30, max: 80 },
        angle: { min: 0, max: 360 },
        scale: { start: 0.6, end: 0 },
        tint,
        emitting: false,
      };
  }
}
