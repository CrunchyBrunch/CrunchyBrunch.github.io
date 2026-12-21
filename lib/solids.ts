/** Cedar Annex as solid members, bent by a floor motion. Emits faces and edges for whatever draws them. */
import { columnMark, grid, levels, scheduled, secondFloorLabels } from "../data/cedar-annex.ts";
import { columnStates, pointMotion, xs, ys, ZERO, type ColumnState, type Floors } from "./building.ts";
import { place, type Vec3 } from "./view.ts";

export type Part =
  | { readonly kind: "column"; readonly id: string }
  | { readonly kind: "beam"; readonly id: string; readonly mark: string }
  | { readonly kind: "roof"; readonly id: string };

export interface Emitter {
  /** Corners run anticlockwise seen from outside. */
  face(a: Vec3, b: Vec3, c: Vec3, d: Vec3, normal: Vec3, part: Part): void;
  edge(a: Vec3, b: Vec3, part: Part): void;
}

/** Roof beams on S-102 have no size in the teaching model. These are the invented shape in the Measure stage, m. */
export const roofShape = { depth: 0.264, width: 0.138, flange: 0.0095, web: 0.0065 } as const;

const add = (a: Vec3, b: Vec3, s: number): Vec3 => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const X: Vec3 = [1, 0, 0];
const Y: Vec3 = [0, 1, 0];
const Z: Vec3 = [0, 0, 1];

/** Sweep a rectangle along a path. e1 and e2 are the section's axes; h1 and h2 its half sizes. */
function sweep(path: readonly Vec3[], e1: Vec3, h1: number, e2: Vec3, h2: number, part: Part, out: Emitter, edges = true): void {
  const d: Vec3 = [path[path.length - 1][0] - path[0][0], path[path.length - 1][1] - path[0][1], path[path.length - 1][2] - path[0][2]];
  const cross: Vec3 = [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]];
  const right = cross[0] * e2[0] + cross[1] * e2[1] + cross[2] * e2[2] > 0;
  const signs = right ? [[1, 1], [-1, 1], [-1, -1], [1, -1]] : [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  const rings = path.map((p) => signs.map(([a, b]) => add(add(p, e1, a * h1), e2, b * h2)));
  for (let k = 0; k < 4; k++) {
    const n = (k + 1) % 4;
    const s = [(signs[k][0] + signs[n][0]) / 2, (signs[k][1] + signs[n][1]) / 2];
    const normal: Vec3 = [e1[0] * s[0] + e2[0] * s[1], e1[1] * s[0] + e2[1] * s[1], e1[2] * s[0] + e2[2] * s[1]];
    for (let i = 1; i < rings.length; i++) {
      out.face(rings[i - 1][k], rings[i - 1][n], rings[i][n], rings[i][k], normal, part);
      if (edges) out.edge(rings[i - 1][k], rings[i][k], part);
    }
  }
  const first = rings[0];
  const last = rings[rings.length - 1];
  const L = Math.hypot(...d);
  const u: Vec3 = [d[0] / L, d[1] / L, d[2] / L];
  out.face(first[3], first[2], first[1], first[0], [-u[0], -u[1], -u[2]], part);
  out.face(last[0], last[1], last[2], last[3], u, part);
  if (edges) for (let k = 0; k < 4; k++) { out.edge(first[k], first[(k + 1) % 4], part); out.edge(last[k], last[(k + 1) % 4], part); }
}

const hermite = (v0: number, s0: number, v1: number, s1: number, L: number, t: number) =>
  (1 - 3 * t * t + 2 * t ** 3) * v0 + L * (t - 2 * t * t + t ** 3) * s0 + (3 * t * t - 2 * t ** 3) * v1 + L * (t ** 3 - t * t) * s1;

/** Centre line of a column, bent and exaggerated. */
export function columnPath(state: ColumnState, u: Floors, magnify: number, steps: number): Vec3[] {
  const second = pointMotion(u, "second", state.x, state.y);
  const roof = pointMotion(u, "roof", state.x, state.y);
  const zero = [0, 0] as const;
  const points: Vec3[] = [];
  const storey = (z0: number, z1: number, a: readonly [number, number], sa: readonly [number, number], b: readonly [number, number], sb: readonly [number, number], from: number) => {
    const L = z1 - z0;
    for (let i = from; i <= steps; i++) {
      const t = i / steps;
      points.push(place(
        state.x + magnify * hermite(a[0], sa[0], b[0], sb[0], L, t),
        state.y + magnify * hermite(a[1], sa[1], b[1], sb[1], L, t),
        z0 + L * t,
      ));
    }
  };
  storey(levels.ground, levels.second, zero, zero, second, state.slopeSecond, 0);
  storey(levels.second, levels.roof, second, state.slopeSecond, roof, state.slopeRoof, 1);
  return points;
}

export interface SolidOptions { readonly u?: Floors; readonly magnify?: number; readonly steps?: number }

export function emitBuilding(out: Emitter, { u = ZERO, magnify = 0, steps = 1 }: SolidOptions = {}): ColumnState[] {
  const states = columnStates(u);
  const at = (number: string, letter: string) => states[grid.numbers.indexOf(number as never) * grid.letters.length + grid.letters.indexOf(letter as never)];

  /** Beams stop at the column faces. */
  const half = (state: ColumnState) => scheduled(columnMark(state.number, state.letter)).width / 2000;
  for (const state of states) {
    sweep(columnPath(state, u, magnify, steps), X, half(state), Y, half(state), { kind: "column", id: `${state.number}${state.letter}` }, out);
  }

  for (const label of secondFloorLabels) {
    const a = at(label.span[0][0], label.span[0][1]);
    const b = at(label.span[1][0], label.span[1][1]);
    const alongX = label.direction === "horizontal";
    const k = alongX ? 0 : 1;
    const L = alongX ? b.x - a.x : b.y - a.y;
    const ma = pointMotion(u, "second", a.x, a.y);
    const mb = pointMotion(u, "second", b.x, b.y);
    const h = label.depth / 1000;
    const t0 = half(a) / L;
    const t1 = 1 - half(b) / L;
    const path = Array.from({ length: steps + 1 }, (_, i) => {
      const t = t0 + (t1 - t0) * (i / steps);
      // Joint slopes: a column leaning along the beam by s turns the beam's end down by s.
      const sag = hermite(0, -a.slopeSecond[k], 0, -b.slopeSecond[k], L, t);
      return place(
        a.x + (b.x - a.x) * t + magnify * (ma[0] + (mb[0] - ma[0]) * t),
        a.y + (b.y - a.y) * t + magnify * (ma[1] + (mb[1] - ma[1]) * t),
        levels.second - h / 2 + magnify * sag,
      );
    });
    sweep(path, alongX ? Y : X, label.width / 2000, Z, h / 2, { kind: "beam", id: label.id, mark: label.mark }, out);
  }

  const roofPoint = (i: number, j: number) => {
    const [dx, dy] = pointMotion(u, "roof", xs[i], ys[j]);
    return [xs[i] + magnify * dx, ys[j] + magnify * dy] as const;
  };
  const roofBeam = (i: number, j: number, i2: number, j2: number) => {
    const start = roofPoint(i, j);
    const end = roofPoint(i2, j2);
    const L = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const toward = (t: number) => [start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t] as const;
    const a = toward(half(states[i * ys.length + j]) / L);
    const b = toward(1 - half(states[i2 * ys.length + j2]) / L);
    const e1 = j === j2 ? Y : X;
    const part: Part = { kind: "roof", id: `${grid.numbers[i]}${grid.letters[j]}-${grid.numbers[i2]}${grid.letters[j2]}` };
    const slab = (z: number, half: number, thick: number) =>
      sweep([place(a[0], a[1], z), place(b[0], b[1], z)], e1, half, Z, thick, part, out);
    const { depth, width, flange, web } = roofShape;
    slab(levels.roof - flange / 2, width / 2, flange / 2);
    slab(levels.roof - depth / 2, web / 2, depth / 2 - flange);
    slab(levels.roof - depth + flange / 2, width / 2, flange / 2);
  };
  ys.forEach((_, j) => xs.forEach((__, i) => { if (i) roofBeam(i - 1, j, i, j); }));
  xs.forEach((_, i) => ys.forEach((__, j) => { if (j) roofBeam(i, j - 1, i, j); }));
  return states;
}
