import { describe, expect, it, vi } from 'vitest';

vi.mock('@/config/gameConfig', () => ({ GAME_WIDTH: 1280, GAME_HEIGHT: 720 }));

import {
  battleBackgroundKey,
  battleBackgroundPath,
  preloadBattleBackground,
} from '@/render/battleBackground';

describe('battle background loading', () => {
  it('queues only the selected WebP background', () => {
    const image = vi.fn();
    const scene = {
      textures: { exists: vi.fn(() => false) },
      load: { image },
    };

    preloadBattleBackground(scene as never, 'crystal_lord');

    expect(image).toHaveBeenCalledOnce();
    expect(image).toHaveBeenCalledWith(
      battleBackgroundKey('crystal_lord'),
      battleBackgroundPath('crystal_lord'),
    );
    expect(battleBackgroundPath('crystal_lord')).toBe(
      'assets/backgrounds/crystal_lord.webp',
    );
  });

  it('does not queue a missing slug or an already cached selection', () => {
    const image = vi.fn();
    const scene = {
      textures: { exists: vi.fn(() => true) },
      load: { image },
    };

    preloadBattleBackground(scene as never, undefined);
    preloadBattleBackground(scene as never, 'forge');

    expect(image).not.toHaveBeenCalled();
    expect(scene.textures.exists).toHaveBeenCalledWith('forge_background');
  });
});
