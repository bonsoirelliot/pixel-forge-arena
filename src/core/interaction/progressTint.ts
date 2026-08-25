export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function rgbTint(r: number, g: number, b: number): number {
  return (r << 16) | (g << 8) | b;
}

export function lerpChannelsTint(
  progress: number,
  from: { r: number; g: number; b: number },
  to: { r: number; g: number; b: number },
): number {
  const t = clamp01(progress);
  const r = Math.round(from.r + (to.r - from.r) * t);
  const g = Math.round(from.g + (to.g - from.g) * t);
  const b = Math.round(from.b + (to.b - from.b) * t);
  return rgbTint(r, g, b);
}

/** White base with per-channel subtraction (freeze, burn, heat, wet). */
export function subtractFromWhiteTint(
  progress: number,
  deltaR: number,
  deltaG: number,
  deltaB: number,
  fixedR = 255,
): number {
  const t = clamp01(progress);
  return rgbTint(
    Math.round(fixedR - deltaR * t),
    Math.round(255 - deltaG * t),
    Math.round(255 - deltaB * t),
  );
}
