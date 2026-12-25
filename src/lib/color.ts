export type RGB = { r: number; g: number; b: number };

export type ColorCandidate = RGB & { hex: string };

/** Convert an sRGB color to CIE L*a*b* using the D65 reference white. */
export function rgbToLab({ r, g, b }: RGB): [number, number, number] {
  const linearize = (value: number) => {
    const channel = Math.max(0, Math.min(255, value)) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  };

  const red = linearize(r);
  const green = linearize(g);
  const blue = linearize(b);

  const x = (red * 0.4124564 + green * 0.3575761 + blue * 0.1804375) / 0.95047;
  const y = red * 0.2126729 + green * 0.7151522 + blue * 0.072175;
  const z = (red * 0.0193339 + green * 0.119192 + blue * 0.9503041) / 1.08883;

  const pivot = (value: number) =>
    value > 0.008856451679 ? Math.cbrt(value) : 7.787037037 * value + 16 / 116;

  const fx = pivot(x);
  const fy = pivot(y);
  const fz = pivot(z);

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** CIE76 distance. Lower values indicate more visually similar colors. */
export function deltaE76(a: RGB, b: RGB): number {
  const labA = rgbToLab(a);
  const labB = rgbToLab(b);
  return Math.hypot(
    labA[0] - labB[0],
    labA[1] - labB[1],
    labA[2] - labB[2],
  );
}

export function nearestColor<T extends ColorCandidate>(
  source: RGB,
  candidates: T[],
): { color: T; index: number; deltaE: number } | null {
  if (candidates.length === 0) return null;

  let bestIndex = 0;
  let bestDistance = Number.POSITIVE_INFINITY;

  candidates.forEach((candidate, index) => {
    const distance = deltaE76(source, candidate);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = index;
    }
  });

  return {
    color: candidates[bestIndex],
    index: bestIndex,
    deltaE: bestDistance,
  };
}

/** Build a fast matcher that converts the palette to Lab only once. */
export function createColorMatcher<T extends ColorCandidate>(
  candidates: T[],
): (source: RGB) => { color: T; index: number; deltaE: number } | null {
  const prepared = candidates.map((color, index) => ({
    color,
    index,
    lab: rgbToLab(color),
  }));

  return (source: RGB) => {
    if (prepared.length === 0) return null;
    const lab = rgbToLab(source);
    let best = prepared[0];
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const candidate of prepared) {
      const distance = Math.hypot(
        lab[0] - candidate.lab[0],
        lab[1] - candidate.lab[1],
        lab[2] - candidate.lab[2],
      );
      if (distance < bestDistance) {
        best = candidate;
        bestDistance = distance;
      }
    }

    return { color: best.color, index: best.index, deltaE: bestDistance };
  };
}
