/**
 * Cedar Annex in three dimensions, for sideways loads.
 *
 * Each grid line is a plane frame solved by lib/frame.ts. The second floor and the roof are
 * rigid in their own plane, so every frame at a level moves with one shared floor motion:
 * two translations and a twist. That leaves six unknowns. Columns also resist twist by their
 * own torsion. tests/building.test.mjs compares this with a separate full 3D space frame.
 *
 * SI units: N, m, kg, s. x runs along grids 1 to 5, y along grids A to C, z is up.
 */
import {
  columnMark, concreteModulus, dampingRatio, floorMass, grid, levels, scheduled, secondFloorLabels,
} from "../data/cedar-annex.ts";
import { solveFrame, solveLinear, type FrameMember, type FrameModel, type FrameNode } from "./frame.ts";

export const xs: readonly number[] = grid.numbers.map((_, i) => i * grid.numberSpacing);
export const ys: readonly number[] = grid.letters.map((_, i) => i * grid.letterSpacing);
export const length = xs[xs.length - 1];
export const depth = ys[ys.length - 1];
export const centre = { x: length / 2, y: depth / 2 } as const;

/** Floor motion: [ux, uy, twist] at the second floor, then at the roof. Also used for floor loads [Fx, Fy, Mz]. */
export type Floors = readonly [number, number, number, number, number, number];
export type Axis = "x" | "y";
export type Level = "second" | "roof";

export const ZERO: Floors = [0, 0, 0, 0, 0, 0];

function rectangle(size: { width: number; depth: number }) {
  const b = size.width / 1000;
  const h = size.depth / 1000;
  return { A: b * h, I: (b * h ** 3) / 12 };
}

/** What a frame does at each of its columns, per newton at one floor. */
interface ColumnUnit {
  readonly rotationSecond: number;
  readonly rotationRoof: number;
  /** Column shear and moment at the base, acting on the ground. */
  readonly baseShear: number;
  readonly baseMoment: number;
  /** Bending moment at: base, just under the second floor, just over it. The roof end is pinned, so zero. */
  readonly moments: readonly [number, number, number];
}

interface PlaneFrame {
  readonly axis: Axis;
  /** Position of the frame: its y for x-frames, its x for y-frames. */
  readonly offset: number;
  /** Lateral stiffness of [second, roof]. */
  readonly k: readonly [readonly [number, number], readonly [number, number]];
  readonly unitSecond: readonly ColumnUnit[];
  readonly unitRoof: readonly ColumnUnit[];
}

const RIGID = 1e3;

function planeFrameModel(axis: Axis, index: number): FrameModel {
  const along = axis === "x" ? grid.numbers : grid.letters;
  const at = axis === "x" ? xs : ys;
  const nodes: FrameNode[] = [];
  const members: FrameMember[] = [];
  const ref = (i: number) => (axis === "x" ? `${along[i]}${grid.letters[index]}` : `${grid.numbers[index]}${along[i]}`);
  along.forEach((_, i) => {
    const [number, letter] = ref(i);
    const section = rectangle(scheduled(columnMark(number, letter)));
    nodes.push(
      { id: `${i}-base`, x: at[i], y: levels.ground, fixed: [true, true, true] },
      { id: `${i}-second`, x: at[i], y: levels.second },
      { id: `${i}-roof`, x: at[i], y: levels.roof },
    );
    members.push(
      { id: `${i}-lower`, from: `${i}-base`, to: `${i}-second`, kind: "frame", E: concreteModulus, ...section },
      { id: `${i}-upper`, from: `${i}-second`, to: `${i}-roof`, kind: "frame", E: concreteModulus, ...section },
    );
    if (i === 0) return;
    const label = secondFloorLabels.find((candidate) => candidate.id === `${ref(i - 1)}-${ref(i)}`);
    if (!label) throw new Error(`No beam between ${ref(i - 1)} and ${ref(i)}`);
    // The floors are rigid in plane, so beams bend but don't stretch.
    members.push(
      { id: `beam-${i}`, from: `${i - 1}-second`, to: `${i}-second`, kind: "frame", E: concreteModulus, ...rectangle(label), A: RIGID },
      { id: `roof-${i}`, from: `${i - 1}-roof`, to: `${i}-roof`, kind: "tie", E: concreteModulus, A: RIGID, I: 0 },
    );
  });
  return { nodes, members };
}

function planeFrame(axis: Axis, index: number): PlaneFrame {
  const model = planeFrameModel(axis, index);
  const count = (axis === "x" ? xs : ys).length;
  const unit = (level: Level) => {
    const result = solveFrame(model, [{ node: `0-${level}`, fx: 1 }]);
    const columns = Array.from({ length: count }, (_, i): ColumnUnit => {
      const lower = result.endForces.get(`${i}-lower`)!;
      const upper = result.endForces.get(`${i}-upper`)!;
      const reaction = result.reactions.get(`${i}-base`)!;
      return {
        rotationSecond: result.displacements.get(`${i}-second`)![2],
        rotationRoof: result.displacements.get(`${i}-roof`)![2],
        baseShear: -reaction[0],
        baseMoment: -reaction[2],
        moments: [-lower[2], lower[5], -upper[2]],
      };
    });
    return { second: result.displacements.get("0-second")![0], roof: result.displacements.get("0-roof")![0], columns };
  };
  const a = unit("second");
  const b = unit("roof");
  const det = a.second * b.roof - b.second * a.roof;
  return {
    axis,
    offset: (axis === "x" ? ys : xs)[index],
    k: [[b.roof / det, -b.second / det], [-a.roof / det, a.second / det]],
    unitSecond: a.columns,
    unitRoof: b.columns,
  };
}

const framesX = ys.map((_, i) => planeFrame("x", i));
const framesY = xs.map((_, i) => planeFrame("y", i));

/** How a frame's own movement follows from [ux, uy, twist]. */
const reach = (frame: PlaneFrame): readonly [number, number, number] =>
  frame.axis === "x" ? [1, 0, -(frame.offset - centre.y)] : [0, 1, frame.offset - centre.x];

/** Torsional stiffness GJ/L of all columns in a storey. J = 0.1406·a⁴ for a square; G = E/2.4. */
function columnTorsion(height: number): number {
  let sum = 0;
  for (const number of grid.numbers) for (const letter of grid.letters) {
    const a = scheduled(columnMark(number, letter)).width / 1000;
    sum += ((concreteModulus / 2.4) * 0.1406 * a ** 4) / height;
  }
  return sum;
}

export const stiffness: readonly (readonly number[])[] = (() => {
  const K = Array.from({ length: 6 }, () => new Array<number>(6).fill(0));
  for (const frame of [...framesX, ...framesY]) {
    const v = reach(frame);
    for (let p = 0; p < 2; p++) for (let q = 0; q < 2; q++) {
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) K[p * 3 + i][q * 3 + j] += v[i] * v[j] * frame.k[p][q];
    }
  }
  const lower = columnTorsion(levels.second);
  const upper = columnTorsion(levels.roof - levels.second);
  K[2][2] += lower + upper;
  K[2][5] -= upper;
  K[5][2] -= upper;
  K[5][5] += upper;
  return K;
})();

const plateInertia = (length ** 2 + depth ** 2) / 12;
export const mass: Floors = [
  floorMass.second, floorMass.second, floorMass.second * plateInertia,
  floorMass.roof, floorMass.roof, floorMass.roof * plateInertia,
];

/** A horizontal force (fx, fy) at point (x, y) on a floor, as loads at the plan centre. */
export function pushAt(level: Level, fx: number, fy: number, x: number, y: number): Floors {
  const m = (x - centre.x) * fy - (y - centre.y) * fx;
  return level === "second" ? [fx, fy, m, 0, 0, 0] : [0, 0, 0, fx, fy, m];
}

export type Face = "long" | "short";

export interface Wind {
  /** Uniform pressure on the wall, Pa. Chosen by the visitor; not a code value. */
  readonly pressure: number;
  readonly face: Face;
  /** Distance of the resultant from the middle of the wall, m. */
  readonly offset?: number;
}

/**
 * Wall wind carried to the floors by half-storey heights. The bottom half of the ground storey
 * goes straight to the foundation, so the frames never see it.
 *
 * Wind on the long wall blows from line C towards line A; on the short wall, from line 5 towards
 * line 1. An off-centre resultant is a pressure that varies in a straight line along the wall,
 * with the same total. It stays a push everywhere while the offset is under a sixth of the width.
 */
export function windForces({ pressure, face, offset = 0 }: Wind) {
  const width = face === "long" ? length : depth;
  const heights = {
    ground: levels.second / 2,
    second: levels.roof / 2,
    roof: (levels.roof - levels.second) / 2,
  };
  const force = { ground: pressure * width * heights.ground, second: pressure * width * heights.second, roof: pressure * width * heights.roof };
  const at = (level: Level): Floors => (face === "long"
    ? pushAt(level, 0, -force[level], centre.x + offset, centre.y)
    : pushAt(level, -force[level], 0, centre.x, centre.y + offset));
  const second = at("second");
  const roof = at("roof");
  const loads: Floors = [second[0], second[1], second[2], roof[3], roof[4], roof[5]];
  return { width, heights, force, floors: force.second + force.roof, total: force.ground + force.second + force.roof, loads };
}

/** Settled movement under steady floor loads. */
export function settle(loads: Floors): Floors {
  return solveLinear(stiffness, loads) as unknown as Floors;
}

/** Horizontal movement of a point on a floor. */
export function pointMotion(u: Floors, level: Level, x: number, y: number): readonly [number, number] {
  const o = level === "second" ? 0 : 3;
  return [u[o] - (y - centre.y) * u[o + 2], u[o + 1] + (x - centre.x) * u[o + 2]];
}

export interface ColumnState {
  readonly number: string;
  readonly letter: string;
  readonly x: number;
  readonly y: number;
  /** Slopes dux/dz and duy/dz at the second floor and the roof. */
  readonly slopeSecond: readonly [number, number];
  readonly slopeRoof: readonly [number, number];
  /** Force the column puts on the ground, N. */
  readonly base: readonly [number, number];
  /** Bending moments in the x and y planes at base, under and over the second floor, N·m. */
  readonly momentsX: readonly [number, number, number];
  readonly momentsY: readonly [number, number, number];
}

function frameColumns(frame: PlaneFrame, u: Floors): { force: [number, number]; columns: ColumnUnit[] } {
  const v = reach(frame);
  const second = v[0] * u[0] + v[1] * u[1] + v[2] * u[2];
  const roof = v[0] * u[3] + v[1] * u[4] + v[2] * u[5];
  const a = frame.k[0][0] * second + frame.k[0][1] * roof;
  const b = frame.k[1][0] * second + frame.k[1][1] * roof;
  const columns = frame.unitSecond.map((s, i) => {
    const r = frame.unitRoof[i];
    const mix = (p: number, q: number) => p * a + q * b;
    return {
      rotationSecond: mix(s.rotationSecond, r.rotationSecond),
      rotationRoof: mix(s.rotationRoof, r.rotationRoof),
      baseShear: mix(s.baseShear, r.baseShear),
      baseMoment: mix(s.baseMoment, r.baseMoment),
      moments: [mix(s.moments[0], r.moments[0]), mix(s.moments[1], r.moments[1]), mix(s.moments[2], r.moments[2])] as const,
    };
  });
  return { force: [a, b], columns };
}

/** Every column's bending and base force for a floor motion. Order: 1A, 1B, 1C, 2A … 5C. */
export function columnStates(u: Floors): ColumnState[] {
  const alongX = framesX.map((frame) => frameColumns(frame, u));
  const alongY = framesY.map((frame) => frameColumns(frame, u));
  return grid.numbers.flatMap((number, i) => grid.letters.map((letter, j): ColumnState => {
    const px = alongX[j].columns[i];
    const py = alongY[i].columns[j];
    // A counter-clockwise joint rotation leans the column towards −x (or −y), so slopes change sign.
    return {
      number, letter, x: xs[i], y: ys[j],
      slopeSecond: [-px.rotationSecond, -py.rotationSecond],
      slopeRoof: [-px.rotationRoof, -py.rotationRoof],
      base: [px.baseShear, py.baseShear],
      momentsX: px.moments,
      momentsY: py.moments,
    };
  }));
}

/** Share of the load each grid-line frame carries, N, for readouts. */
export function frameShares(u: Floors): { x: number[]; y: number[] } {
  const sum = (frame: PlaneFrame) => { const [a, b] = frameColumns(frame, u).force; return a + b; };
  return { x: framesX.map(sum), y: framesY.map(sum) };
}

/** Natural frequencies, Hz, lowest first (Jacobi rotation on the mass-normalised stiffness). */
export function frequencies(): number[] {
  const S = stiffness.map((row, i) => row.map((k, j) => k / Math.sqrt(mass[i] * mass[j])));
  for (let sweep = 0; sweep < 60; sweep++) {
    for (let p = 0; p < 6; p++) for (let q = p + 1; q < 6; q++) {
      if (Math.abs(S[p][q]) < 1e-12) continue;
      const theta = (S[q][q] - S[p][p]) / (2 * S[p][q]);
      const t = (theta < 0 ? -1 : 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1);
      const s = t * c;
      for (let k = 0; k < 6; k++) { const a = S[k][p]; const b = S[k][q]; S[k][p] = c * a - s * b; S[k][q] = s * a + c * b; }
      for (let k = 0; k < 6; k++) { const a = S[p][k]; const b = S[q][k]; S[p][k] = c * a - s * b; S[q][k] = s * a + c * b; }
    }
  }
  return S.map((row, i) => Math.sqrt(row[i]) / (2 * Math.PI)).sort((a, b) => a - b);
}

/**
 * The building moving in real time: M·a + C·v + K·u = F(t), by Newmark's constant average
 * acceleration method, which stays stable at any step. Damping is proportional to mass and
 * stiffness, set to the same share of critical at the lowest and highest frequencies.
 */
export class Sway {
  static readonly step = 1 / 240;
  u: number[] = [0, 0, 0, 0, 0, 0];
  private v: number[] = [0, 0, 0, 0, 0, 0];
  private a: number[] = [0, 0, 0, 0, 0, 0];
  private readonly C: number[][];
  private readonly inverse: number[][];
  private carry = 0;

  constructor(damping: number = dampingRatio) {
    const w = frequencies().map((f) => 2 * Math.PI * f);
    const lo = w[0];
    const hi = w[w.length - 1];
    const alpha = (2 * damping * lo * hi) / (lo + hi);
    const beta = (2 * damping) / (lo + hi);
    this.C = stiffness.map((row, i) => row.map((k, j) => beta * k + (i === j ? alpha * mass[i] : 0)));
    const h = Sway.step;
    const effective = stiffness.map((row, i) => row.map((k, j) => k + (2 / h) * this.C[i][j] + (i === j ? (4 / (h * h)) * mass[i] : 0)));
    const columns = mass.map((_, j) => solveLinear(effective, mass.map((__, i) => (i === j ? 1 : 0))));
    this.inverse = mass.map((_, i) => columns.map((column) => column[i]));
  }

  /** Advance by `seconds` under constant floor loads. */
  advance(loads: Floors, seconds: number): void {
    this.carry += Math.min(seconds, 0.1);
    while (this.carry >= Sway.step) {
      this.carry -= Sway.step;
      this.single(loads);
    }
  }

  private single(loads: Floors): void {
    const h = Sway.step;
    const { u, v, a, C } = this;
    const rhs = loads.map((force, i) => {
      let value = force + mass[i] * ((4 / (h * h)) * u[i] + (4 / h) * v[i] + a[i]);
      for (let j = 0; j < 6; j++) value += C[i][j] * ((2 / h) * u[j] + v[j]);
      return value;
    });
    const next = this.inverse.map((row) => row.reduce((sum, value, j) => sum + value * rhs[j], 0));
    for (let i = 0; i < 6; i++) {
      const du = next[i] - u[i];
      const acceleration = (4 / (h * h)) * du - (4 / h) * v[i] - a[i];
      v[i] += (h / 2) * (a[i] + acceleration);
      a[i] = acceleration;
      u[i] = next[i];
    }
  }

  /** Jump to a settled position. */
  place(u: Floors): void {
    this.u = [...u];
    this.v.fill(0);
    this.a.fill(0);
  }

  /** True once movement is too small to see. */
  isStill(target: Floors): boolean {
    for (const i of [0, 1, 3, 4]) if (Math.abs(this.u[i] - target[i]) > 2e-6 || Math.abs(this.v[i]) > 4e-5) return false;
    for (const i of [2, 5]) if (Math.abs(this.u[i] - target[i]) > 2e-7 || Math.abs(this.v[i]) > 4e-6) return false;
    return true;
  }
}
