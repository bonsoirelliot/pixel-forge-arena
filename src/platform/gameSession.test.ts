import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  bindPhaserGame,
  recoverGameFromForeground,
  resetGameSessionForTests,
  setOrientationPaused,
  setPlatformPaused,
  setAdvertisementPaused,
  setVisibilityPaused,
} from '@/platform/gameSession';

vi.mock('@/render/musicManager', () => ({
  stopMusic: vi.fn(),
  resumeMusicIfNeeded: vi.fn(),
}));

function createGameDouble() {
  const pause = vi.fn();
  const resume = vi.fn();
  const loopResume = vi.fn();
  const game = {
    pause,
    resume,
    loop: { resume: loopResume },
    input: { enabled: true },
    sound: {
      pauseAll: vi.fn(),
      resumeAll: vi.fn(),
    },
  };

  return { game, pause, resume, loopResume };
}

describe('gameSession', () => {
  afterEach(() => {
    resetGameSessionForTests();
    vi.clearAllMocks();
  });

  it('resumes the whole game and its loop after a tab visibility pause', () => {
    const { game, pause, resume, loopResume } = createGameDouble();
    bindPhaserGame(game as never);
    resume.mockClear();
    loopResume.mockClear();

    setVisibilityPaused(true);
    expect(pause).toHaveBeenCalledTimes(1);

    setVisibilityPaused(false);
    expect(resume).toHaveBeenCalledTimes(1);
    expect(loopResume).toHaveBeenCalledTimes(1);
    expect(game.sound.resumeAll).toHaveBeenCalled();
  });

  it('keeps the scene paused until every pause reason is cleared', () => {
    const { game, pause, resume } = createGameDouble();
    bindPhaserGame(game as never);
    pause.mockClear();
    resume.mockClear();

    setAdvertisementPaused(true);
    setVisibilityPaused(true);
    setVisibilityPaused(false);
    expect(pause).toHaveBeenCalledTimes(1);
    expect(resume).not.toHaveBeenCalled();

    setAdvertisementPaused(false);
    expect(resume).toHaveBeenCalledTimes(1);
  });

  it('does not clear an SDK pause merely because the browser is foregrounded', () => {
    const { game, resume, loopResume } = createGameDouble();
    bindPhaserGame(game as never);
    resume.mockClear();
    loopResume.mockClear();

    setPlatformPaused(true);
    recoverGameFromForeground();

    expect(resume).not.toHaveBeenCalled();
    expect(loopResume).not.toHaveBeenCalled();

    setPlatformPaused(false);
    expect(resume).toHaveBeenCalledTimes(1);
  });

  it('keeps portrait paused until every other pause reason is also cleared', () => {
    const { game, pause, resume } = createGameDouble();
    bindPhaserGame(game as never);
    pause.mockClear();
    resume.mockClear();

    setOrientationPaused(true);
    setOrientationPaused(true);
    expect(pause).toHaveBeenCalledTimes(1);
    expect(game.input.enabled).toBe(false);

    setVisibilityPaused(true);
    setOrientationPaused(false);
    expect(resume).not.toHaveBeenCalled();

    setVisibilityPaused(false);
    expect(resume).toHaveBeenCalledTimes(1);
    expect(game.input.enabled).toBe(true);
  });
});
