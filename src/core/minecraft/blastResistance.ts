/** MC blast resistance dampens high-impulse / explosion-like damage (obsidian = 1200). */
const MAX_REFERENCE_RESISTANCE = 1200;

export function applyBlastResistance(
  baseDamage: number,
  blastResistance: number,
  impactSpeed: number,
  blastImpactThreshold: number,
): number {
  if (baseDamage <= 0 || impactSpeed < blastImpactThreshold) {
    return baseDamage;
  }

  const normalized = Math.min(1, Math.max(0, blastResistance / MAX_REFERENCE_RESISTANCE));
  const reduction = normalized * 0.92;
  return baseDamage * (1 - reduction);
}

export function isBlastScaleImpact(impactSpeed: number, threshold: number): boolean {
  return impactSpeed >= threshold;
}
