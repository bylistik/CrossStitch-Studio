export type FlossEstimate = {
  requiredMeters: number;
  requiredSkeins: number;
};

/**
 * Estimates individual strand length. cmPerStitch is the length consumed
 * by one strand for one stitch; skeins contain strandsPerSkein separate strands.
 */
export function estimateFlossUsage(
  stitches: number,
  strandsUsed: number,
  cmPerStitch: number,
  skeinLengthMeters: number,
  strandsPerSkein = 6,
): FlossEstimate {
  const safeStitches = Math.max(0, Number.isFinite(stitches) ? stitches : 0);
  const safeStrands = Math.max(1, Math.min(strandsPerSkein, Number.isFinite(strandsUsed) ? strandsUsed : 1));
  const safeCmPerStitch = Math.max(0, Number.isFinite(cmPerStitch) ? cmPerStitch : 0);
  const safeSkeinLength = Math.max(0.1, Number.isFinite(skeinLengthMeters) ? skeinLengthMeters : 8);
  const requiredMeters = safeStitches * safeStrands * safeCmPerStitch / 100;
  return {
    requiredMeters,
    requiredSkeins: requiredMeters / (safeSkeinLength * strandsPerSkein),
  };
}
