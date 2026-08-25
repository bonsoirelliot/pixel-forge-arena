import Phaser from 'phaser';

import type { MaterialRegistry } from '@/core/MaterialRegistry';
import type { MaterialId } from '@/core/types';
import { isBouncySurface } from '@/core/physics/materialPhysics';
import { InteractionAudio } from '@/render/interactionAudio';
import { burstParticles, ensureFxTexture } from '@/render/interactionParticles';

export class InteractionFeedbackSystem {
  private readonly audio = new InteractionAudio();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly materials: MaterialRegistry,
  ) {
    ensureFxTexture(scene);
  }

  unlockAudio(): void {
    this.audio.ensureReady();
  }

  playDrop(x: number, y: number, dominantMaterial?: MaterialId): void {
    this.audio.play('drop', 0.9);
    if (dominantMaterial) {
      burstParticles(
        this.scene,
        'impact',
        x,
        y,
        this.materials.getColor(dominantMaterial),
        0.6,
      );
    }
  }

  playBreak(materialId: MaterialId, x: number, y: number, intensity = 1): void {
    this.audio.play('break', intensity);
    burstParticles(this.scene, 'break', x, y, this.materials.getColor(materialId), intensity);
  }

  playImpact(materialId: MaterialId, x: number, y: number, impactSpeed: number, playSound = true): void {
    const intensity = Phaser.Math.Clamp(impactSpeed / 4, 0.35, 1.8);
    if (playSound) {
      this.audio.play('impact', intensity);
    }

    if (this.materials.isLiquid(materialId)) {
      burstParticles(this.scene, 'splash', x, y, this.materials.getColor(materialId), intensity);
      return;
    }

    burstParticles(this.scene, 'impact', x, y, this.materials.getColor(materialId), intensity * 0.85);
  }

  playBounce(materialId: MaterialId, x: number, y: number, impactSpeed: number, playSound = true): void {
    const intensity = Phaser.Math.Clamp(impactSpeed / 3, 0.4, 1.5);
    if (playSound) {
      this.audio.play('bounce', intensity);
    }

    burstParticles(this.scene, 'bounce', x, y, this.materials.getColor(materialId), intensity * 0.7);
  }

  playFallImpact(materialId: MaterialId, x: number, y: number, damage: number): void {
    const intensity = Phaser.Math.Clamp(damage / 8, 0.4, 2);
    this.audio.play('fall', intensity);
    burstParticles(this.scene, 'impact', x, y, this.materials.getColor(materialId), intensity);
  }

  playExplosion(x: number, y: number, power: number): void {
    const intensity = Phaser.Math.Clamp(power / 10, 0.6, 2.2);
    this.audio.play('sizzle', intensity);
    this.audio.play('impact', intensity * 0.9);
    burstParticles(this.scene, 'sizzle', x, y, 0xf97316, intensity * 1.4);
    burstParticles(this.scene, 'break', x, y, 0x78716c, intensity);
    burstParticles(this.scene, 'impact', x, y - 12, 0xfbbf24, intensity * 0.85);
  }

  playCrackSpark(materialId: MaterialId, x: number, y: number): void {
    burstParticles(this.scene, 'spark', x, y, this.materials.getColor(materialId), 0.45);
  }

  playMaterialReaction(
    kind: 'lava_water' | 'rust' | 'transform' | 'vaporize' | 'sizzle',
    x: number,
    y: number,
    materialId: MaterialId,
  ): void {
    switch (kind) {
      case 'lava_water':
      case 'vaporize':
        this.audio.play('sizzle', 1);
        burstParticles(this.scene, 'sizzle', x, y, this.materials.getColor(materialId), 1.1);
        burstParticles(this.scene, 'splash', x, y, 0x38bdf8, 0.85);
        break;
      case 'sizzle':
        this.audio.play('sizzle', 0.85);
        burstParticles(this.scene, 'sizzle', x, y, this.materials.getColor(materialId), 1);
        break;
      case 'rust':
        this.audio.play('rust', 0.7);
        burstParticles(this.scene, 'rust', x, y, this.materials.getColor(materialId), 0.8);
        break;
      case 'transform':
        this.audio.play('sizzle', 0.55);
        burstParticles(this.scene, 'spark', x, y, this.materials.getColor(materialId), 0.7);
        break;
      default:
        break;
    }
  }

  playFloorImpact(materialId: MaterialId, x: number, y: number, impactSpeed: number): void {
    const surface = this.materials.getSurfacePhysics(materialId);
    const bouncy = isBouncySurface(surface);
    const loudEnough = bouncy ? impactSpeed >= 1.35 : impactSpeed >= 1.05;

    if (bouncy) {
      this.playBounce(materialId, x, y, impactSpeed, loudEnough);
      return;
    }

    this.playImpact(materialId, x, y, impactSpeed, loudEnough);
  }
}
