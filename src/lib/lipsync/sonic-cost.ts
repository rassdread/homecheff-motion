/**
 * Reconstructed Sonic hardware cost. This is not an invoice.
 * The six predict times were read from the existing Replicate jobs on 2026-12-16.
 * The rate is the published A100 80GB price, observed on 2026-12-12.
 */

export const SONIC_PREDICT_SECONDS = [
  44.097855916,
  43.492727759,
  23.28582811,
  23.145218539,
  86.128944671,
  41.337321543,
] as const;

/** Published Replicate gpu-a100-large rate. The job records do not store hardware. */
export const REPLICATE_A100_80_USD_PER_SECOND = 0.0014;

export const SONIC_HYPOTHESIS_USD = 0.3654;

export function sonicHardwareReconstruction(ratePerSecond = REPLICATE_A100_80_USD_PER_SECOND) {
  const predictSeconds = SONIC_PREDICT_SECONDS.reduce((sum, value) => sum + value, 0);
  const calculatedUsd = predictSeconds * ratePerSecond;
  return {
    jobs: SONIC_PREDICT_SECONDS.length,
    predictSeconds: Math.round(predictSeconds * 1000) / 1000,
    ratePerSecond,
    calculatedUsd: Math.round(calculatedUsd * 10000) / 10000,
    invoicedUsd: null as number | null,
    hypothesisUsd: SONIC_HYPOTHESIS_USD,
    hypothesisMatches: Math.abs(calculatedUsd - SONIC_HYPOTHESIS_USD) < 0.00005,
  };
}
