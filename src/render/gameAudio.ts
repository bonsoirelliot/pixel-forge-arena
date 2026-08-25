import Phaser from 'phaser';

import { isAudioMuted } from '@/core/audioSettings';

function kenneyVariants(prefix: string, count = 5): string[] {
  return Array.from({ length: count }, (_, i) => `${prefix}_${String(i).padStart(3, '0')}.ogg`);
}

/** Kenney Impact Sounds — logical groups used in-game. */
const SFX_FILES = {
  punchMedium: kenneyVariants('impactPunch_medium'),
  punchHeavy: kenneyVariants('impactPunch_heavy'),
  footstepWood: kenneyVariants('footstep_wood'),
  bellHeavy: kenneyVariants('impactBell_heavy', 3),
  softHeavy: kenneyVariants('impactSoft_heavy', 3),
  tinMedium: kenneyVariants('impactTin_medium', 2),
  woodLight: kenneyVariants('impactWood_light', 3),
  softMedium: kenneyVariants('impactSoft_medium', 3),
  genericLight: kenneyVariants('impactGeneric_light', 2),
  woodMedium: kenneyVariants('impactWood_medium', 3),
  plateMedium: kenneyVariants('impactPlate_medium', 2),
  woodHeavy: kenneyVariants('impactWood_heavy', 2),
} as const;

function sfxKey(file: string): string {
  return file.replace(/\.ogg$/i, '');
}

let soundManager: Phaser.Sound.BaseSoundManager | null = null;
let lastHitAt = 0;
let lastPaintAt = 0;
let lastEraseAt = 0;
let lastClickAt = 0;

export function bindGameAudio(scene: Phaser.Scene): void {
  soundManager = scene.sound;
}

export function unlockGameAudio(): void {
  getSynthContext();
}

export function preloadGameAudio(scene: Phaser.Scene): void {
  void scene;
  // Release audio is synthesized at runtime; sample names remain as stable
  // sound categories for the existing fallback routing.
}

function playSample(
  file: string,
  config?: Phaser.Types.Sound.SoundConfig,
): boolean {
  if (!soundManager || isAudioMuted()) {
    return false;
  }
  const key = sfxKey(file);
  if (!soundManager.get(key)) {
    return false;
  }
  soundManager.play(key, { volume: 0.55, ...config });
  return true;
}

function playRandom(
  files: readonly string[],
  config?: Phaser.Types.Sound.SoundConfig,
): boolean {
  if (files.length === 0) {
    return false;
  }
  const file = files[Math.floor(Math.random() * files.length)];
  return playSample(file, config);
}

// --- Synth fallbacks (when samples missing or audio locked) ---

let sharedCtx: AudioContext | null = null;

function getSynthContext(): AudioContext | null {
  if (isAudioMuted()) {
    return null;
  }
  try {
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) {
      return null;
    }
    if (!sharedCtx) {
      sharedCtx = new AudioCtor();
    }
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume();
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

function synthTone(
  ctx: AudioContext,
  type: OscillatorType,
  freqStart: number,
  freqEnd: number,
  start: number,
  duration: number,
  volume: number,
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function synthNoise(
  ctx: AudioContext,
  start: number,
  duration: number,
  volume: number,
  brightness = 1800,
): void {
  const frames = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = brightness;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(start);
  src.stop(start + duration + 0.02);
}

export function getSharedAudioContext(): AudioContext | null {
  return getSynthContext();
}

/** Interaction-style synth tone (immediate volume envelope). */
export function playInteractionSynthTone(
  ctx: AudioContext,
  freq: number,
  durationSec: number,
  volume: number,
  type: OscillatorType,
  startFreq = freq,
  endFreq = freq,
): void {
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(startFreq, t);
  if (endFreq !== startFreq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + durationSec);
  }

  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + durationSec + 0.02);
}

/** Interaction-style bandpass noise burst. */
export function playInteractionSynthNoise(
  ctx: AudioContext,
  volume: number,
  durationSec: number,
  startFreq: number,
  endFreq: number,
): void {
  const bufferSize = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < bufferSize; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(startFreq, ctx.currentTime);
  filter.frequency.exponentialRampToValueAtTime(Math.max(80, endFreq), ctx.currentTime + durationSec);
  filter.Q.value = 0.6;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start();
}

function synthHit(strength: number, crit: boolean): void {
  const ctx = getSynthContext();
  if (!ctx) {
    return;
  }
  const now = ctx.currentTime;
  const s = Math.max(0.15, Math.min(1, strength));
  const punch = crit ? 1.25 : 1;
  synthTone(ctx, 'sine', 95 + s * 55, 42, now, 0.1 + s * 0.1, (0.09 + s * 0.14) * punch);
  synthTone(ctx, 'square', 180 + s * 120, 70, now, 0.05 + s * 0.04, (0.04 + s * 0.08) * punch);
  synthNoise(ctx, now, 0.06 + s * 0.05, (0.08 + s * 0.14) * punch, 2200);
  if (crit) {
    synthTone(ctx, 'triangle', 320, 520, now + 0.03, 0.07, 0.07);
  }
}

// --- Public battle / UI API ---

export function playBattleHit(strength = 0.5, crit = false): void {
  const now = performance.now();
  if (now - lastHitAt < 45) {
    return;
  }
  lastHitAt = now;

  const s = Math.max(0.15, Math.min(1, strength));
  const volume = (0.42 + s * 0.38) * (crit ? 1.15 : 1);
  const rate = 0.92 + s * 0.18 + (crit ? 0.06 : 0);

  const played = crit
    ? playRandom(SFX_FILES.punchHeavy, { volume, rate })
    : playRandom(SFX_FILES.punchMedium, { volume, rate });

  if (!played) {
    synthHit(s, crit);
  }
}

export function playBattleHop(): void {
  if (!playRandom(SFX_FILES.footstepWood, { volume: 0.28, rate: 1.05 })) {
    const ctx = getSynthContext();
    if (ctx) {
      synthTone(ctx, 'sine', 320, 520, ctx.currentTime, 0.09, 0.04);
    }
  }
}

export function playBattleCheer(): void {
  if (!playSample(SFX_FILES.bellHeavy[2]!, { volume: 0.5, rate: 1.1 })) {
    const ctx = getSynthContext();
    if (ctx) {
      const now = ctx.currentTime;
      synthTone(ctx, 'triangle', 440, 660, now, 0.12, 0.1);
      synthTone(ctx, 'triangle', 554, 880, now + 0.08, 0.14, 0.09);
    }
  }
}

export function playBattleSadSlump(): void {
  if (!playSample(SFX_FILES.softHeavy[1]!, { volume: 0.42, rate: 0.88 })) {
    const ctx = getSynthContext();
    if (ctx) {
      const now = ctx.currentTime;
      synthTone(ctx, 'sine', 330, 220, now, 0.35, 0.07);
      synthTone(ctx, 'triangle', 196, 165, now + 0.12, 0.4, 0.05);
    }
  }
}

export function playBattleWin(): void {
  const bells = SFX_FILES.bellHeavy;
  if (
    playSample(bells[0]!, { volume: 0.45, rate: 1 }) &&
    soundManager
  ) {
    window.setTimeout(() => playSample(bells[1]!, { volume: 0.5, rate: 1.05 }), 100);
    window.setTimeout(() => playSample(bells[2]!, { volume: 0.55, rate: 1.08 }), 220);
    return;
  }
  const ctx = getSynthContext();
  if (!ctx) {
    return;
  }
  const now = ctx.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    synthTone(ctx, 'triangle', f, f, now + i * 0.1, 0.4, 0.14);
  });
}

export function playBattleLose(): void {
  if (!playSample(SFX_FILES.softHeavy[2]!, { volume: 0.45, rate: 0.82 })) {
    const ctx = getSynthContext();
    if (!ctx) {
      return;
    }
    const now = ctx.currentTime;
    [392, 330, 262, 196].forEach((f, i) => {
      synthTone(ctx, 'sawtooth', f, f * 0.96, now + i * 0.14, 0.42, 0.1);
    });
  }
}

export function playBattleCoin(): void {
  if (!playRandom(SFX_FILES.tinMedium, { volume: 0.4, rate: 1.15 })) {
    const ctx = getSynthContext();
    if (ctx) {
      synthTone(ctx, 'sine', 880, 1320, ctx.currentTime, 0.08, 0.06);
    }
  }
}

export function playPotionSfx(kind: 'heal' | 'rage' | 'stone_skin'): void {
  switch (kind) {
    case 'heal':
      if (!playRandom(SFX_FILES.bellHeavy, { volume: 0.42, rate: 1.25 })) {
        const ctx = getSynthContext();
        if (ctx) {
          synthTone(ctx, 'triangle', 520, 780, ctx.currentTime, 0.12, 0.08);
        }
      }
      break;
    case 'rage':
      if (!playRandom(SFX_FILES.punchHeavy, { volume: 0.38, rate: 0.82 })) {
        synthHit(0.7, false);
      }
      break;
    case 'stone_skin':
      if (!playRandom(SFX_FILES.plateMedium, { volume: 0.44, rate: 0.78 })) {
        const ctx = getSynthContext();
        if (ctx) {
          synthTone(ctx, 'sine', 110, 70, ctx.currentTime, 0.14, 0.09);
        }
      }
      break;
    default:
      break;
  }
}

export function playUiForgePaint(): void {
  const now = performance.now();
  if (now - lastPaintAt < 35) {
    return;
  }
  lastPaintAt = now;
  if (!playRandom(SFX_FILES.woodLight, { volume: 0.22, rate: 0.95 + Math.random() * 0.12 })) {
    const ctx = getSynthContext();
    if (ctx) {
      synthTone(ctx, 'triangle', 520 + Math.random() * 80, 560, ctx.currentTime, 0.045, 0.05);
    }
  }
}

export function playUiForgeErase(): void {
  const now = performance.now();
  if (now - lastEraseAt < 40) {
    return;
  }
  lastEraseAt = now;
  if (!playRandom(SFX_FILES.softMedium, { volume: 0.2, rate: 0.9 })) {
    const ctx = getSynthContext();
    if (ctx) {
      const t = ctx.currentTime;
      synthTone(ctx, 'sine', 280, 220, t, 0.06, 0.04);
      synthTone(ctx, 'sine', 220, 180, t + 0.02, 0.05, 0.025);
    }
  }
}

export function playUiClick(): void {
  const now = performance.now();
  if (now - lastClickAt < 60) {
    return;
  }
  lastClickAt = now;
  if (!playRandom(SFX_FILES.genericLight, { volume: 0.3, rate: 1.05 })) {
    const ctx = getSynthContext();
    if (ctx) {
      synthTone(ctx, 'sine', 640, 640, ctx.currentTime, 0.05, 0.035);
    }
  }
}

/** Cash-register style chime when buying in the shop. */
export function playShopPurchase(): void {
  const tins = SFX_FILES.tinMedium;
  const bells = SFX_FILES.bellHeavy;
  if (playSample(tins[0]!, { volume: 0.48, rate: 1.22 })) {
    window.setTimeout(() => playSample(bells[1]!, { volume: 0.38, rate: 1.35 }), 55);
    window.setTimeout(() => playSample(tins[1] ?? tins[0]!, { volume: 0.32, rate: 1.45 }), 120);
    return;
  }
  const ctx = getSynthContext();
  if (!ctx) {
    return;
  }
  const now = ctx.currentTime;
  synthTone(ctx, 'square', 1400, 2000, now, 0.05, 0.07);
  synthTone(ctx, 'sine', 880, 1320, now + 0.06, 0.12, 0.1);
  synthTone(ctx, 'triangle', 1760, 2200, now + 0.1, 0.08, 0.06);
}

export type InteractionSfxKind = 'break' | 'impact' | 'bounce' | 'fall' | 'drop';

export function playInteractionSfx(kind: InteractionSfxKind, intensity = 1): boolean {
  const vol = Phaser.Math.Clamp(0.18 + intensity * 0.28, 0.15, 0.65);
  switch (kind) {
    case 'break':
      return playRandom(SFX_FILES.woodMedium, { volume: vol, rate: 0.95 + intensity * 0.1 });
    case 'impact':
      return playRandom(SFX_FILES.plateMedium, { volume: vol * 0.9, rate: 0.9 + intensity * 0.15 });
    case 'bounce':
      return playRandom(SFX_FILES.softMedium, { volume: vol * 0.75, rate: 1 });
    case 'fall':
      return playRandom(SFX_FILES.woodHeavy, { volume: vol, rate: 0.85 });
    case 'drop':
      return playRandom(SFX_FILES.woodLight, { volume: vol * 0.7, rate: 0.92 });
    default:
      return false;
  }
}
