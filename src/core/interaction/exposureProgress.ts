/** Normalized 0..1 progress for timed exposure accumulators. */
export function getExposureProgress(exposure: number, ms: number): number {
  if (ms <= 0) {
    return 0;
  }

  return Math.min(1, exposure / ms);
}
