import Phaser from 'phaser';

import { UI_FONT } from '@/render/uiText';

const CONFETTI_COLORS = [0xffd166, 0xef476f, 0x06d6a0, 0x118ab2, 0xffc43d, 0x9b5de5];

export type SquashVariant = 'hit' | 'hop' | 'win' | 'lose';

const SQUASH_PRESETS: Record<
  SquashVariant,
  { scaleX: number; scaleY: number; duration: number; yoyo?: boolean; repeat?: number; hold?: boolean }
> = {
  hit: { scaleX: 1.2, scaleY: 0.8, duration: 85, yoyo: true },
  hop: { scaleX: 0.9, scaleY: 1.12, duration: 110, yoyo: true },
  win: { scaleX: 1.1, scaleY: 0.9, duration: 130, yoyo: true, repeat: 2 },
  lose: { scaleX: 1.04, scaleY: 0.78, duration: 520, hold: true },
};

/** Camera shake scaled by impact strength 0..1. */
export function spawnScreenShake(scene: Phaser.Scene, strength = 0.5): void {
  const s = Phaser.Math.Clamp(strength, 0.08, 1);
  scene.cameras.main.shake(70 + s * 130, 0.0025 + s * 0.0075);
}

/** Brief hit-stop on strong impacts — visual-only; pausing physics made fighters hang mid-air. */
export function spawnHitStop(_scene: Phaser.Scene, strength = 0.5, _battleSpeed = 1): void {
  if (strength < 0.38) {
    return;
  }
}

/** Squash & stretch on a fighter visual container. */
export function squashStretchContainer(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  variant: SquashVariant,
): void {
  const preset = SQUASH_PRESETS[variant];
  scene.tweens.killTweensOf(container);

  scene.tweens.add({
    targets: container,
    scaleX: preset.scaleX,
    scaleY: preset.scaleY,
    duration: preset.duration,
    yoyo: preset.yoyo ?? false,
    repeat: preset.repeat ?? (preset.yoyo ? 1 : 0),
    ease: variant === 'lose' ? 'Cubic.easeOut' : 'Quad.easeOut',
    onComplete: () => {
      if (!preset.hold) {
        container.setScale(1);
      }
    },
  });
}

/** Quick white flash when a fighter takes damage. */
export function flashFighterHit(scene: Phaser.Scene, container: Phaser.GameObjects.Container): void {
  const sprites: Phaser.GameObjects.Sprite[] = [];
  container.each((child: Phaser.GameObjects.GameObject) => {
    if (child instanceof Phaser.GameObjects.Sprite) {
      sprites.push(child);
    }
  });

  for (const sprite of sprites) {
    sprite.setTint(0xffffff);
    scene.tweens.add({
      targets: sprite,
      alpha: 0.65,
      duration: 50,
      yoyo: true,
      onComplete: () => {
        sprite.clearTint();
        sprite.setAlpha(1);
      },
    });
  }
}

/** Material-colored debris burst at impact point. */
export function spawnHitParticles(
  scene: Phaser.Scene,
  x: number,
  y: number,
  strength: number,
  tint = 0xfff0c0,
): void {
  const count = Math.round(4 + strength * 7);
  for (let i = 0; i < count; i += 1) {
    const angle = Phaser.Math.FloatBetween(-Math.PI, Math.PI);
    const dist = Phaser.Math.FloatBetween(14, 36 + strength * 40);
    const size = Phaser.Math.FloatBetween(3, 6 + strength * 3);
    const dot = scene.add
      .rectangle(x, y, size, size * Phaser.Math.FloatBetween(0.55, 1), tint, 0.98)
      .setDepth(21)
      .setRotation(angle);
    const driftX = x + Math.cos(angle) * dist;
    const driftY = y + Math.sin(angle) * dist - Phaser.Math.Between(8, 20);
    scene.tweens.add({
      targets: dot,
      x: driftX,
      y: driftY,
      alpha: 0,
      scale: 0.15,
      angle: Phaser.Math.Between(-180, 180),
      duration: Phaser.Math.Between(200, 380),
      ease: 'Cubic.easeOut',
      onComplete: () => dot.destroy(),
    });
  }
}

/** Floating damage number at world position. */
export function spawnDamageNumber(
  scene: Phaser.Scene,
  x: number,
  y: number,
  damage: number,
  isPlayerHit = false,
  crit = false,
): void {
  const n = Math.max(1, Math.round(damage));
  const fontSize = crit ? 36 : 28;
  const fill = isPlayerHit ? '#ff5544' : crit ? '#fff06a' : '#ffe566';
  const stroke = crit ? '#ffffff' : '#fff8e0';
  const strokeThickness = crit ? 6 : 5;
  const startScale = crit ? 1.35 : 1.15;
  const endScale = crit ? 1.65 : 1.45;
  const riseY = crit ? 72 : 58;

  const shadow = scene.add
    .text(x + 2, y - 8, `-${n}`, {
      fontFamily: UI_FONT,
      fontSize: `${fontSize}px`,
      fontStyle: crit ? 'bold' : 'normal',
      color: '#1a0c08',
    })
    .setOrigin(0.5)
    .setDepth(29)
    .setAlpha(0.55)
    .setScale(startScale * 0.98);

  const text = scene.add
    .text(x, y - 10, crit ? `-${n}!` : `-${n}`, {
      fontFamily: UI_FONT,
      fontSize: `${fontSize}px`,
      fontStyle: crit ? 'bold' : 'normal',
      color: fill,
      stroke,
      strokeThickness,
    })
    .setOrigin(0.5)
    .setDepth(30)
    .setScale(0.35);

  scene.tweens.add({
    targets: [text, shadow],
    scale: startScale,
    duration: 90,
    ease: 'Back.easeOut',
  });

  scene.tweens.add({
    targets: [text, shadow],
    y: `-=${riseY}`,
    x: `+=${Phaser.Math.Between(-10, 10)}`,
    alpha: 0,
    scale: endScale,
    duration: crit ? 720 : 600,
    delay: 120,
    ease: 'Cubic.easeOut',
    onComplete: () => {
      text.destroy();
      shadow.destroy();
    },
  });
}

/** Impact flash tinted by material color. */
export function spawnImpactFlash(
  scene: Phaser.Scene,
  x: number,
  y: number,
  strength: number,
  tint = 0xfff0c0,
): void {
  const flash = scene.add.circle(x, y, 6 + strength * 12, tint, 0.9).setDepth(20);
  const shockwave = scene.add.graphics().setPosition(x, y).setDepth(20);
  shockwave.lineStyle(4, 0xffffff, 0.9);
  shockwave.strokeCircle(0, 0, 14 + strength * 10);
  shockwave.lineStyle(2, tint, 0.9);
  shockwave.strokeCircle(0, 0, 20 + strength * 14);

  const rays = scene.add.graphics().setPosition(x, y).setDepth(20);
  rays.lineStyle(3, 0xffffff, 0.88);
  const rayCount = 8;
  for (let i = 0; i < rayCount; i += 1) {
    const angle = (Math.PI * 2 * i) / rayCount + Phaser.Math.FloatBetween(-0.12, 0.12);
    const inner = 16 + strength * 8;
    const outer = 30 + strength * 26;
    rays.lineBetween(
      Math.cos(angle) * inner,
      Math.sin(angle) * inner,
      Math.cos(angle) * outer,
      Math.sin(angle) * outer,
    );
  }
  scene.tweens.add({
    targets: flash,
    alpha: 0,
    scale: 1.6 + strength * 0.5,
    duration: 180,
    onComplete: () => flash.destroy(),
  });
  scene.tweens.add({
    targets: [shockwave, rays],
    alpha: 0,
    scaleX: 1.5 + strength * 0.35,
    scaleY: 1.5 + strength * 0.35,
    duration: 240,
    ease: 'Cubic.easeOut',
    onComplete: () => {
      shockwave.destroy();
      rays.destroy();
    },
  });
}

/** Victory confetti burst from top of screen. */
export function playConfetti(scene: Phaser.Scene): void {
  if (!scene.textures.exists('juice_confetti')) {
    const g = scene.add.graphics();
    g.fillStyle(0xffffff, 1);
    g.fillRect(0, 0, 4, 4);
    g.generateTexture('juice_confetti', 4, 4);
    g.destroy();
  }

  for (let i = 0; i < 4; i += 1) {
    const x = Phaser.Math.Between(80, scene.scale.width - 80);
    const emitter = scene.add.particles(x, -20, 'juice_confetti', {
      speed: { min: 120, max: 280 },
      angle: { min: 75, max: 105 },
      lifespan: { min: 900, max: 1600 },
      gravityY: 320,
      scale: { start: 1.4, end: 0.4 },
      rotate: { min: 0, max: 360 },
      tint: Phaser.Utils.Array.GetRandom(CONFETTI_COLORS),
      emitting: false,
    });
    emitter.setDepth(55);
    emitter.explode(10);
    scene.time.delayedCall(1800, () => emitter.destroy());
  }
}

/** Coins fly from center toward a HUD counter position. */
export function playCoinRain(
  scene: Phaser.Scene,
  amount: number,
  targetX: number,
  targetY: number,
  onCoinLanded?: (index: number) => void,
): void {
  const coinKey = 'juice_coin';
  if (!scene.textures.exists(coinKey)) {
    const cg = scene.add.graphics();
    cg.fillStyle(0xf4c430, 1);
    cg.fillCircle(6, 6, 6);
    cg.lineStyle(1.5, 0xc9a227, 1);
    cg.strokeCircle(6, 6, 5);
    cg.generateTexture(coinKey, 12, 12);
    cg.destroy();
  }

  const count = Math.min(12, Math.max(4, Math.round(amount / 5)));
  const cx = scene.scale.width / 2;
  const cy = scene.scale.height / 2 - 40;

  for (let i = 0; i < count; i += 1) {
    const coin = scene.add.image(cx + Phaser.Math.Between(-60, 60), cy, coinKey).setDepth(56);
    scene.tweens.add({
      targets: coin,
      x: targetX,
      y: targetY,
      scale: 0.6,
      delay: i * 70,
      duration: 520,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        coin.destroy();
        onCoinLanded?.(i);
      },
    });
  }
}
