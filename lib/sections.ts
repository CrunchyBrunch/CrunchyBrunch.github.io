/**
 * The Measure stage: match field measurements to a list of shapes.
 *
 * All eight shapes are invented for this site. None is an AISC or other catalog section.
 * The score is this page's own: each miss divided by its tolerance, added up. The Section
 * Finder used at work has different weights and a real catalog, and neither is here.
 */
export interface Shape {
  readonly name: string;
  /** Millimetres: depth, flange width, flange thickness, web thickness. */
  readonly depth: number;
  readonly width: number;
  readonly flange: number;
  readonly web: number;
}

export const shapes: readonly Shape[] = [
  { name: "CA-1", depth: 212, width: 137, flange: 9, web: 6 },
  { name: "CA-2", depth: 260, width: 101, flange: 9.5, web: 6 },
  { name: "CA-3", depth: 262, width: 138, flange: 7, web: 5.5 },
  { name: "CA-4", depth: 264, width: 138, flange: 9.5, web: 6.5 },
  { name: "CA-5", depth: 264, width: 104, flange: 12.5, web: 8 },
  { name: "CA-6", depth: 266, width: 171, flange: 10.5, web: 7 },
  { name: "CA-7", depth: 268, width: 140, flange: 13, web: 8 },
  { name: "CA-8", depth: 307, width: 141, flange: 9.5, web: 6.5 },
];

export type Dimension = "depth" | "width" | "flange";
export const dimensions: readonly Dimension[] = ["depth", "width", "flange"];
export const dimensionNames: Readonly<Record<Dimension, string>> = { depth: "Depth", width: "Flange width", flange: "Flange thickness" };

/** What the calipers read when closed on the beam. Half a millimetre of paint on each face adds 1 mm. */
export const beamShape = shapes[3];
export const paint = 1;
export const contact: Readonly<Record<Dimension, number>> = {
  depth: beamShape.depth + paint, width: beamShape.width + paint, flange: beamShape.flange + paint,
};
export const open: Readonly<Record<Dimension, number>> = { depth: 325, width: 190, flange: 24 };
export const tolerance: Readonly<Record<Dimension, number>> = { depth: 6, width: 6, flange: 1.5 };

export interface Match { readonly shape: Shape; readonly score: number; readonly fits: boolean; readonly miss: Dimension | null }

export function rank(measured: Partial<Record<Dimension, number>>): Match[] {
  return shapes.map((shape) => {
    let score = 0;
    let miss: Dimension | null = null;
    for (const key of dimensions) {
      const value = measured[key];
      if (value === undefined) continue;
      const share = Math.abs(shape[key] - value) / tolerance[key];
      score += share;
      if (share > 1 && !miss) miss = key;
    }
    return { shape, score, fits: miss === null, miss };
  }).sort((a, b) => Number(b.fits) - Number(a.fits) || a.score - b.score);
}
