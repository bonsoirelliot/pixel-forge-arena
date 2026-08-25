import { describe, expect, it } from 'vitest';

import { freezeProgressTint } from '@/core/minecraft/freeze';
import { burnProgressTint } from '@/core/minecraft/fireSpread';
import { heatProgressTint } from '@/core/minecraft/thermal';
import { wetProgressTint } from '@/core/minecraft/moisture';
import { rustProgressTint } from '@/systems/MaterialInteractionSystem';

describe('progress tint functions', () => {
  it('freezeProgressTint at endpoints', () => {
    expect(freezeProgressTint(0)).toBe(0xffffff);
    expect(freezeProgressTint(1)).toBe(0xebf5fa);
  });

  it('burnProgressTint at endpoints', () => {
    expect(burnProgressTint(0)).toBe(0xffffff);
    expect(burnProgressTint(1)).toBe(0xff8723);
  });

  it('heatProgressTint at endpoints', () => {
    expect(heatProgressTint(0)).toBe(0xffffff);
    expect(heatProgressTint(1)).toBe(0xffa02d);
  });

  it('wetProgressTint at endpoints', () => {
    expect(wetProgressTint(0)).toBe(0xffffff);
    expect(wetProgressTint(1)).toBe(0xc8dcf7);
  });

  it('rustProgressTint at endpoints', () => {
    expect(rustProgressTint(0)).toBe(0xffffff);
    expect(rustProgressTint(1)).toBe(0xb45309);
  });
});
