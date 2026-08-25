import {
  getSharedAudioContext,
  playInteractionSfx,
  playInteractionSynthNoise,
  playInteractionSynthTone,
} from '@/render/gameAudio';

type SfxKind = 'break' | 'impact' | 'bounce' | 'splash' | 'sizzle' | 'rust' | 'drop' | 'fall';

const COOLDOWN_MS: Partial<Record<SfxKind, number>> = {
  break: 40,
  impact: 180,
  bounce: 420,
  splash: 90,
  sizzle: 140,
  rust: 160,
  drop: 120,
  fall: 200,
};

/** Shared gate so impact/bounce/fall cannot machine-gun together. */
const COLLISION_KINDS = new Set<SfxKind>(['impact', 'bounce', 'fall']);

export class InteractionAudio {
  private readonly lastPlayed = new Map<SfxKind, number>();
  private lastCollisionSoundAt = 0;

  ensureReady(): void {
    getSharedAudioContext();
  }

  play(kind: SfxKind, intensity = 1): void {
    const ctx = getSharedAudioContext();
    if (!ctx) {
      return;
    }

    const now = performance.now();
    const cooldown = COOLDOWN_MS[kind] ?? 80;

    if (now - (this.lastPlayed.get(kind) ?? 0) < cooldown) {
      return;
    }

    if (COLLISION_KINDS.has(kind) && now - this.lastCollisionSoundAt < 220) {
      return;
    }

    this.lastPlayed.set(kind, now);
    if (COLLISION_KINDS.has(kind)) {
      this.lastCollisionSoundAt = now;
    }

    switch (kind) {
      case 'break':
        if (playInteractionSfx('break', intensity)) {
          break;
        }
        this.playBreak(ctx, intensity);
        break;
      case 'impact':
        if (playInteractionSfx('impact', intensity)) {
          break;
        }
        this.playImpact(ctx, intensity);
        break;
      case 'bounce':
        if (playInteractionSfx('bounce', intensity)) {
          break;
        }
        this.playBounce(ctx, intensity);
        break;
      case 'splash':
        this.playSplash(ctx, intensity);
        break;
      case 'sizzle':
        this.playSizzle(ctx, intensity);
        break;
      case 'rust':
        this.playRust(ctx, intensity);
        break;
      case 'drop':
        if (playInteractionSfx('drop', intensity)) {
          break;
        }
        this.playDrop(ctx, intensity);
        break;
      case 'fall':
        if (playInteractionSfx('fall', intensity)) {
          break;
        }
        this.playFall(ctx, intensity);
        break;
      default:
        break;
    }
  }

  private playBreak(ctx: AudioContext, intensity: number): void {
    playInteractionSynthNoise(ctx, 0.06 * intensity, 0.08, 700, 110);
    playInteractionSynthTone(ctx, 180, 0.07, 0.06 * intensity, 'square', 150, 65);
  }

  private playImpact(ctx: AudioContext, intensity: number): void {
    playInteractionSynthNoise(ctx, 0.045 * intensity, 0.05, 280, 90);
    playInteractionSynthTone(ctx, 72, 0.08, 0.07 * intensity, 'sine', 85, 55);
  }

  /** Soft thud — not a laser sweep. */
  private playBounce(ctx: AudioContext, intensity: number): void {
    playInteractionSynthNoise(ctx, 0.025 * intensity, 0.045, 180, 70);
    playInteractionSynthTone(ctx, 88, 0.05, 0.035 * intensity, 'sine', 98, 72);
  }

  private playSplash(ctx: AudioContext, intensity: number): void {
    playInteractionSynthNoise(ctx, 0.08 * intensity, 0.14, 900, 180);
    playInteractionSynthTone(ctx, 420, 0.1, 0.04 * intensity, 'sine', 320, 160);
  }

  private playSizzle(ctx: AudioContext, intensity: number): void {
    playInteractionSynthNoise(ctx, 0.06 * intensity, 0.18, 1800, 320);
    playInteractionSynthTone(ctx, 520, 0.12, 0.03 * intensity, 'sine', 480, 280);
  }

  private playRust(ctx: AudioContext, intensity: number): void {
    playInteractionSynthNoise(ctx, 0.035 * intensity, 0.12, 500, 120);
    playInteractionSynthTone(ctx, 140, 0.12, 0.04 * intensity, 'sine', 120, 75);
  }

  private playDrop(ctx: AudioContext, intensity: number): void {
    playInteractionSynthTone(ctx, 120, 0.07, 0.05 * intensity, 'sine', 100, 65);
  }

  private playFall(ctx: AudioContext, intensity: number): void {
    playInteractionSynthNoise(ctx, 0.05 * intensity, 0.07, 220, 70);
    playInteractionSynthTone(ctx, 58, 0.1, 0.08 * intensity, 'sine', 50, 30);
  }
}
