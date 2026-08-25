const STORAGE_KEY = 'pfa.audio.v1';

export interface AudioSettings {
  muted: boolean;
}

function defaultSettings(): AudioSettings {
  return { muted: false };
}

export function loadAudioSettings(): AudioSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return defaultSettings();
    }
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    return { muted: Boolean(parsed.muted) };
  } catch {
    return defaultSettings();
  }
}

export function saveAudioSettings(settings: AudioSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage unavailable.
  }
}

export function isAudioMuted(): boolean {
  return loadAudioSettings().muted;
}

export function setAudioMuted(muted: boolean): void {
  saveAudioSettings({ muted });
}

export function toggleAudioMuted(): boolean {
  const next = !isAudioMuted();
  setAudioMuted(next);
  return next;
}
