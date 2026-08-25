import { isAudioMuted } from '@/core/audioSettings';

export type MusicTrack = 'title' | 'forge' | 'battle';

const MUSIC_VOLUME: Record<MusicTrack, number> = {
  title: 0.18,
  forge: 0.17,
  battle: 0.24,
};

let requestedTrack: MusicTrack | null = null;
let audio: HTMLAudioElement | null = null;
let activeTrack: MusicTrack | null = null;
let forgeLoopUrl: string | null = null;
let gestureRetryInstalled = false;

function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

function writeAscii(view: DataView, offset: number, value: string): void {
  for (let i = 0; i < value.length; i += 1) {
    view.setUint8(offset + i, value.charCodeAt(i));
  }
}

/**
 * Builds a small, original major-key workshop loop in memory. Keeping the
 * forge cue procedural avoids another large licensed audio file and gives the
 * editor a lighter, playful tone than the arena music.
 */
function createForgeLoopUrl(): string | null {
  if (forgeLoopUrl) {
    return forgeLoopUrl;
  }
  if (typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return null;
  }

  const sampleRate = 22_050;
  const bpm = 104;
  const beat = 60 / bpm;
  const beats = 32;
  const duration = beats * beat;
  const sampleCount = Math.ceil(duration * sampleRate);
  const mix = new Float32Array(sampleCount);

  const addPluck = (start: number, midi: number, amplitude: number, decay = 5.6): void => {
    const from = Math.floor(start * sampleRate);
    const length = Math.min(sampleCount - from, Math.floor(sampleRate * 1.15));
    const hz = midiToHz(midi);
    for (let i = 0; i < length; i += 1) {
      const t = i / sampleRate;
      const envelope = Math.min(1, t * 90) * Math.exp(-t * decay);
      const body = Math.sin(Math.PI * 2 * hz * t);
      const shimmer = Math.sin(Math.PI * 2 * hz * 2.01 * t) * 0.32;
      mix[from + i] += (body + shimmer) * envelope * amplitude;
    }
  };

  const addBass = (start: number, midi: number): void => {
    const from = Math.floor(start * sampleRate);
    const length = Math.min(sampleCount - from, Math.floor(sampleRate * beat * 1.8));
    const hz = midiToHz(midi);
    for (let i = 0; i < length; i += 1) {
      const t = i / sampleRate;
      const envelope = Math.min(1, t * 30) * Math.exp(-t * 2.5);
      mix[from + i] += Math.sin(Math.PI * 2 * hz * t) * envelope * 0.115;
    }
  };

  const addForgeTap = (start: number, accent: boolean): void => {
    const from = Math.floor(start * sampleRate);
    const length = Math.min(sampleCount - from, Math.floor(sampleRate * 0.11));
    for (let i = 0; i < length; i += 1) {
      const t = i / sampleRate;
      const envelope = Math.exp(-t * (accent ? 42 : 58));
      const metal = Math.sin(Math.PI * 2 * 1_180 * t) + Math.sin(Math.PI * 2 * 1_730 * t) * 0.45;
      mix[from + i] += metal * envelope * (accent ? 0.035 : 0.02);
    }
  };

  // Four bright two-bar phrases: C, F, G and C. The repeating arpeggio keeps
  // energy under the editor without turning the forge into another battle.
  const chordRoots = [60, 65, 67, 60];
  const arpeggio = [0, 4, 7, 12, 7, 4, 2, 7, 0, 4, 9, 12, 9, 7, 4, 2];
  for (let phrase = 0; phrase < 4; phrase += 1) {
    const root = chordRoots[phrase];
    const phraseStart = phrase * 8 * beat;
    for (let step = 0; step < 16; step += 1) {
      addPluck(phraseStart + step * beat * 0.5, root + arpeggio[step], step % 4 === 0 ? 0.105 : 0.075);
    }
    for (let pulse = 0; pulse < 4; pulse += 1) {
      addBass(phraseStart + pulse * beat * 2, root - 24);
    }
  }
  for (let pulse = 0; pulse < beats * 2; pulse += 1) {
    addForgeTap(pulse * beat * 0.5, pulse % 8 === 0);
  }

  let peak = 0;
  for (const sample of mix) {
    peak = Math.max(peak, Math.abs(sample));
  }
  const scale = peak > 0 ? 0.82 / peak : 1;
  const buffer = new ArrayBuffer(44 + sampleCount * 2);
  const view = new DataView(buffer);
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + sampleCount * 2, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, sampleCount * 2, true);
  for (let i = 0; i < sampleCount; i += 1) {
    const value = Math.max(-1, Math.min(1, mix[i] * scale));
    view.setInt16(44 + i * 2, Math.round(value * 0x7fff), true);
  }

  forgeLoopUrl = URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
  return forgeLoopUrl;
}

function sourceFor(track: MusicTrack): string | null {
  if (track === 'battle') {
    return 'assets/audio/clash-defiant.mp3';
  }
  return createForgeLoopUrl();
}

function disposeAudio(): void {
  if (!audio) {
    return;
  }
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  audio = null;
  activeTrack = null;
}

function installGestureRetry(): void {
  if (gestureRetryInstalled || typeof window === 'undefined') {
    return;
  }
  gestureRetryInstalled = true;
  const retry = (): void => {
    gestureRetryInstalled = false;
    window.removeEventListener('pointerdown', retry);
    window.removeEventListener('keydown', retry);
    resumeMusicIfNeeded();
  };
  window.addEventListener('pointerdown', retry, { once: true });
  window.addEventListener('keydown', retry, { once: true });
}

function startRequestedTrack(): void {
  const track = requestedTrack;
  if (!track || isAudioMuted() || typeof Audio === 'undefined') {
    return;
  }
  const source = sourceFor(track);
  if (!source) {
    return;
  }

  if (audio && activeTrack !== track) {
    disposeAudio();
  }

  if (!audio) {
    audio = new Audio(source);
    activeTrack = track;
    audio.loop = true;
    audio.preload = 'auto';
  }

  const activeAudio = audio;
  if (!activeAudio) {
    return;
  }
  activeAudio.volume = MUSIC_VOLUME[track];
  void activeAudio.play().catch(() => installGestureRetry());
}

export function playMusicTrack(track: MusicTrack | null): void {
  if (track === requestedTrack && audio && !audio.paused) {
    return;
  }
  if (track !== requestedTrack) {
    disposeAudio();
  }
  requestedTrack = track;
  if (!track) {
    disposeAudio();
    return;
  }
  startRequestedTrack();
}

/** Pause music while preserving the scene's requested track for unmute. */
export function stopMusic(): void {
  audio?.pause();
}

export function resumeMusicIfNeeded(): void {
  startRequestedTrack();
}
