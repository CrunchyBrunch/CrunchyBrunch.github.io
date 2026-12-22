/**
 * Cedar Annex: the one fictional building the portfolio is built around.
 *
 * This file is the single definition. It reconciles the SDI showcase drawing set
 * (scripts/showcase/make_showcase_set.py in the SDI repository: A-101, S-101, S-102, S-501),
 * which the published SDI screenshots show. Where those drawings say nothing, the values below
 * were set for this site and are marked "set for this site". See docs/cedar-annex.md.
 *
 * Cedar Annex is a teaching model. It is not a design, and the numbers it produces are not
 * design values.
 */

import type { FrameMember, FrameModel, FrameNode } from "../lib/frame";

/** Grid spacing, m. The drawings are at 1:100 with 7.76 m and 5.64 m between grid lines; rounded. */
export const grid = {
  numbers: ["1", "2", "3", "4", "5"],
  numberSpacing: 7.8,
  letters: ["A", "B", "C"],
  letterSpacing: 5.6,
} as const;

/** Levels, m above the ground floor. */
export const levels = {
  ground: 0,
  /** S-101: "TOP OF SLAB +4200". */
  second: 4.2,
  /** Set for this site. The drawings give no roof elevation. */
  roof: 7.8,
} as const;

/** Normal-weight concrete. A typical value, set for this site. */
export const concreteModulus = 25e9;

/** Floor masses, kg. Round numbers set for this site; used for the free sway after a push, and for the weight in the wind article. */
export const floorMass = { second: 210_000, roof: 45_000 } as const;
/** Share of critical damping. Set for this site. */
export const dampingRatio = 0.05;

export interface ScheduledSize {
  readonly mark: string;
  /** Width × depth, mm. */
  readonly width: number;
  readonly depth: number;
}

export interface BeamScheduleRow extends ScheduledSize {
  /** Bars as S-501 lists them (count-diameter). The frame model doesn't use them. */
  readonly top: string;
  readonly bottom: string;
}

/** S-501 beam schedule. */
export const beamSchedule: readonly BeamScheduleRow[] = [
  { mark: "B1", width: 300, depth: 600, top: "3-20", bottom: "3-20" },
  { mark: "B2", width: 300, depth: 500, top: "3-16", bottom: "3-16" },
  { mark: "B3", width: 300, depth: 750, top: "4-20", bottom: "4-25" },
  { mark: "B4", width: 300, depth: 450, top: "3-16", bottom: "3-16" },
  { mark: "B5", width: 230, depth: 450, top: "2-16", bottom: "2-16" },
  { mark: "B6", width: 300, depth: 600, top: "3-20", bottom: "3-20" },
];

/** S-501 column schedule. Columns run from the foundation to the roof at one size (set for this site). */
export const columnSchedule: readonly ScheduledSize[] = [
  { mark: "C1", width: 400, depth: 400 },
  { mark: "C2", width: 500, depth: 500 },
];

export function scheduled(mark: string): ScheduledSize {
  const row = [...beamSchedule, ...columnSchedule].find((candidate) => candidate.mark === mark);
  if (!row) throw new Error(`${mark} is not in the S-501 schedules`);
  return row;
}

/** A beam label on S-101, the second floor framing plan, exactly as the plan prints it. */
export interface PlanLabel {
  readonly id: string;
  readonly mark: string;
  readonly width: number;
  readonly depth: number;
  /** Grid positions of the beam's ends, e.g. ["3C", "4C"]. */
  readonly span: readonly [string, string];
  readonly direction: "horizontal" | "vertical";
}

const longRows: Readonly<Record<string, readonly string[]>> = {
  A: ["B1", "B2", "B2", "B1"],
  B: ["B3", "B3", "B3", "B3"],
  C: ["B1", "B2", "B4", "B1"],
};

/**
 * Where the plan disagrees with the schedule. This is the deliberate discrepancy that SDI
 * finds in its showcase: B4 between grids 3 and 4 on line C is labelled 300x600, and S-501
 * schedules B4 as 300X450.
 */
export const planOverrides: Readonly<Record<string, { readonly width: number; readonly depth: number }>> = {
  "3C-4C": { width: 300, depth: 600 },
};

export const secondFloorLabels: readonly PlanLabel[] = (() => {
  const labels: PlanLabel[] = [];
  for (const letter of grid.letters) {
    longRows[letter].forEach((mark, i) => {
      const span = [`${grid.numbers[i]}${letter}`, `${grid.numbers[i + 1]}${letter}`] as const;
      const id = `${span[0]}-${span[1]}`;
      const size = planOverrides[id] ?? scheduled(mark);
      labels.push({ id, mark, width: size.width, depth: size.depth, span, direction: "horizontal" });
    });
  }
  grid.numbers.forEach((number, i) => {
    const mark = i === 0 || i === grid.numbers.length - 1 ? "B5" : "B6";
    for (let j = 0; j < grid.letters.length - 1; j++) {
      const span = [`${number}${grid.letters[j]}`, `${number}${grid.letters[j + 1]}`] as const;
      const id = `${span[0]}-${span[1]}`;
      const size = planOverrides[id] ?? scheduled(mark);
      labels.push({ id, mark, width: size.width, depth: size.depth, span, direction: "vertical" });
    }
  });
  return labels;
})();

/** Columns on S-101: C1 on the edges, C2 inside. */
export function columnMark(number: string, letter: string): "C1" | "C2" {
  const edge = number === grid.numbers[0] || number === grid.numbers.at(-1) || letter === grid.letters[0] || letter === grid.letters.at(-1);
  return edge ? "C1" : "C2";
}

export function labelMatchesSchedule(label: PlanLabel): boolean {
  const row = scheduled(label.mark);
  return row.width === label.width && row.depth === label.depth;
}

export function formatSize(size: { readonly width: number; readonly depth: number }): string {
  return `${size.width} × ${size.depth}`;
}

function rectangle(widthMm: number, depthMm: number): { A: number; I: number } {
  const b = widthMm / 1000;
  const h = depthMm / 1000;
  return { A: b * h, I: (b * h ** 3) / 12 };
}

export interface ElevationOptions {
  /** Depth of B4 in mm: 600 as drawn on S-101, 450 as scheduled on S-501. */
  readonly b4Depth: number;
  /** Add a node at the middle of B4, so it can be pushed down. */
  readonly splitB4?: boolean;
}

export const elevationLine = "C";
export const roofLoadNode = "1-roof";
export const b4MidspanNode = "B4-mid";

/**
 * The frame on grid line C, from the foundation to the roof.
 *
 * Assumptions (set for this site): fixed column bases; rigid beam–column joints at the second
 * floor; gross concrete sections, uncracked; the steel roof beams on S-102 are pinned at both
 * ends, so they tie the column tops together but don't restrain their rotation; linear elastic.
 */
export function gridlineCFrame({ b4Depth, splitB4 = false }: ElevationOptions): FrameModel {
  const xs = grid.numbers.map((_, i) => i * grid.numberSpacing);
  const nodes: FrameNode[] = [];
  const members: FrameMember[] = [];
  const E = concreteModulus;

  grid.numbers.forEach((number, i) => {
    nodes.push({ id: `${number}-base`, x: xs[i], y: levels.ground, fixed: [true, true, true] });
    nodes.push({ id: `${number}-second`, x: xs[i], y: levels.second });
    nodes.push({ id: `${number}-roof`, x: xs[i], y: levels.roof });
    const column = scheduled(columnMark(number, elevationLine));
    const section = rectangle(column.width, column.depth);
    members.push({ id: `${column.mark}-${number}-lower`, from: `${number}-base`, to: `${number}-second`, kind: "frame", E, ...section });
    members.push({ id: `${column.mark}-${number}-upper`, from: `${number}-second`, to: `${number}-roof`, kind: "frame", E, ...section });
  });

  longRows[elevationLine].forEach((mark, i) => {
    const from = `${grid.numbers[i]}-second`;
    const to = `${grid.numbers[i + 1]}-second`;
    const size = mark === "B4" ? { width: scheduled("B4").width, depth: b4Depth } : scheduled(mark);
    const section = rectangle(size.width, size.depth);
    if (mark === "B4" && splitB4) {
      nodes.push({ id: b4MidspanNode, x: (xs[i] + xs[i + 1]) / 2, y: levels.second });
      members.push({ id: "B4-a", from, to: b4MidspanNode, kind: "frame", E, ...section });
      members.push({ id: "B4-b", from: b4MidspanNode, to, kind: "frame", E, ...section });
    } else {
      members.push({ id: `${mark}-${grid.numbers[i]}${grid.numbers[i + 1]}`, from, to, kind: "frame", E, ...section });
    }
    // Steel roof beam, pinned at both ends. Its area only needs to be large enough to act as a tie.
    members.push({ id: `roof-${grid.numbers[i]}${grid.numbers[i + 1]}`, from: `${grid.numbers[i]}-roof`, to: `${grid.numbers[i + 1]}-roof`, kind: "tie", E: 200e9, A: 0.005, I: 0 });
  });

  return { nodes, members };
}
