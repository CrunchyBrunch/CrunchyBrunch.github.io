/** The path of one push, as lines in space. Shared by the live drawing and the one made at build time. */
import { levels } from "../data/cedar-annex.ts";
import { depth, length, pointMotion, xs, ys, type ColumnState, type Floors } from "./building.ts";
import { columnPath } from "./solids.ts";
import { place, type Basis, type Vec3 } from "./view.ts";
import type { LoadPath } from "./wind.ts";

/** The wall stands just in front of grid line C. */
const front = depth + 0.3;
const STEPS = 4;

/** How far the wall has moved at a height: each storey of it stays straight between floors. */
function wallMotion(x: number, z: number, u: Floors): readonly [number, number] {
  const second = pointMotion(u, "second", x, depth);
  if (z <= levels.second) { const t = z / levels.second; return [second[0] * t, second[1] * t]; }
  const roof = pointMotion(u, "roof", x, depth);
  const t = (z - levels.second) / (levels.roof - levels.second);
  return [second[0] + (roof[0] - second[0]) * t, second[1] + (roof[1] - second[1]) * t];
}

export function wallPoint(x: number, z: number, u: Floors, magnify: number, out = 0): Vec3 {
  const [dx, dy] = wallMotion(x, z, u);
  return place(x + magnify * dx, front + out + magnify * dy, z);
}

/** Undo the projection: which spot on the wall lies at (right, up) on the sheet, in metres. */
export function wallSpot(right: number, up: number, view: Basis, u: Floors, magnify: number): { x: number; z: number } {
  let x = length / 2;
  let z = levels.second;
  // The wall has moved by an amount that depends on the spot, so close in on it.
  for (let i = 0; i < 6; i++) {
    const [dx, dy] = wallMotion(x, Math.min(levels.roof, Math.max(0, z)), u);
    const [, Y] = place(0, front + magnify * dy, 0);
    const X = (right - Y * view.right[1]) / view.right[0];
    x = X + length / 2 - magnify * dx;
    z = (up - X * view.up[0] - Y * view.up[1]) / view.up[2];
  }
  return { x, z };
}

export function pressArrow(path: LoadPath, u: Floors, magnify: number): { tail: Vec3; tip: Vec3 } {
  return { tail: wallPoint(path.x, path.z, u, magnify, 4.2), tip: wallPoint(path.x, path.z, u, magnify, 0.02) };
}

export interface Segment {
  readonly a: Vec3;
  readonly b: Vec3;
  /** Force along this stretch, N. Negative where it runs against the wind. */
  readonly force: number;
  /** Distance from the push to the start of this stretch, and its length, m. */
  readonly from: number;
  readonly length: number;
}

/**
 * Wall, then along the edge of each floor, then along each frame, then down the columns. At every
 * branch the forces add up to what came in. The route through a floor is a drawing convention: a
 * stiff floor spreads the force, and only the amounts are calculated.
 */
export function traceSegments(path: LoadPath, states: readonly ColumnState[], u: Floors, magnify: number): Segment[] {
  const out: Segment[] = [];
  const least = path.force * 0.002;
  const add = (a: Vec3, b: Vec3, force: number, from: number, long: number) => { if (Math.abs(force) > least) out.push({ a, b, force, from, length: long }); };
  const wall = (z: number) => wallPoint(path.x, z, u, magnify);
  const arrival = { roof: states.map(() => Infinity), second: states.map(() => Infinity) };

  if (path.ground > 0) add(wall(path.z), wall(0), path.ground, 0, path.z);
  for (const [level, share, given, drop] of [["second", path.second, path.fromSecond, 0.3], ["roof", path.roof, path.fromRoof, 0.13]] as const) {
    if (share <= least) continue;
    const z = levels[level];
    const reach = Math.abs(z - path.z);
    const on = (x: number, y: number): Vec3 => { const [dx, dy] = pointMotion(u, level, x, y); return place(x + magnify * dx, y + magnify * dy, z - drop); };
    add(wall(path.z), wall(z - drop), share, 0, reach);
    add(wall(z - drop), on(path.x, depth), share, reach, 0.3);
    const start = reach + 0.3;
    // Along the edge: each stretch carries what the frames beyond it still need.
    const frame = xs.map((_, i) => given[i * 3] + given[i * 3 + 1] + given[i * 3 + 2]);
    for (const way of [-1, 1]) {
      const beyond = xs.map((x, i) => ({ x, force: frame[i] })).filter((f) => (f.x - path.x) * way > 1e-6).sort((p, q) => (p.x - q.x) * way);
      let at = path.x;
      beyond.forEach((f, i) => {
        add(on(at, depth), on(f.x, depth), beyond.slice(i).reduce((sum, g) => sum + g.force, 0), start + Math.abs(at - path.x), Math.abs(f.x - at));
        at = f.x;
      });
    }
    // Along each frame, from line C back to line A.
    xs.forEach((x, i) => {
      const turn = start + Math.abs(x - path.x);
      for (let j = 2; j >= 0; j--) {
        arrival[level][i * 3 + j] = turn + depth - ys[j];
        if (j === 0) continue;
        const rest = given.slice(i * 3, i * 3 + j).reduce((sum, v) => sum + v, 0);
        add(on(x, ys[j]), on(x, ys[j - 1]), rest, turn + depth - ys[j], ys[j] - ys[j - 1]);
      }
    });
  }

  const storey = levels.roof - levels.second;
  states.forEach((state, i) => {
    const line = columnPath(state, u, magnify, STEPS);
    const top = arrival.roof[i];
    const middle = Math.min(arrival.second[i], top + storey);
    if (Number.isFinite(top)) for (let k = STEPS * 2; k > STEPS; k--) add(line[k], line[k - 1], path.upper[i], top + ((STEPS * 2 - k) / STEPS) * storey, storey / STEPS);
    for (let k = STEPS; k > 0; k--) add(line[k], line[k - 1], path.lower[i], middle + ((STEPS - k) / STEPS) * levels.second, levels.second / STEPS);
  });
  return out;
}
