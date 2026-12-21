/**
 * A small 2D frame solver (direct stiffness method) for the Cedar Annex teaching model.
 *
 * Linear elastic, small displacements, no P-delta. Units are SI throughout: N, m, Pa.
 * Each node has three degrees of freedom: x, y and rotation (counter-clockwise positive).
 * "frame" members carry axial force, shear and bending. "tie" members are pinned at both
 * ends and carry axial force only.
 */

export interface FrameNode {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  /** Restrained directions: [x, y, rotation]. */
  readonly fixed?: readonly [boolean, boolean, boolean];
}

export interface FrameMember {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly kind: "frame" | "tie";
  /** Young's modulus, Pa. */
  readonly E: number;
  /** Area, m². */
  readonly A: number;
  /** Second moment of area, m⁴. Ignored for ties. */
  readonly I: number;
}

export interface FrameModel {
  readonly nodes: readonly FrameNode[];
  readonly members: readonly FrameMember[];
}

export interface NodalLoad {
  readonly node: string;
  readonly fx?: number;
  readonly fy?: number;
  readonly m?: number;
}

/** Member end forces in local axes, acting on the member: [N1, V1, M1, N2, V2, M2]. */
export type EndForces = readonly [number, number, number, number, number, number];

export interface FrameResult {
  /** Node displacements [ux, uy, rotation] by node id. */
  readonly displacements: ReadonlyMap<string, readonly [number, number, number]>;
  readonly endForces: ReadonlyMap<string, EndForces>;
  /** Support reactions [Rx, Ry, M] by node id, for nodes with any restraint. */
  readonly reactions: ReadonlyMap<string, readonly [number, number, number]>;
}

interface Geometry {
  readonly L: number;
  readonly c: number;
  readonly s: number;
}

function geometry(model: FrameModel, member: FrameMember): Geometry {
  const a = nodeById(model, member.from);
  const b = nodeById(model, member.to);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const L = Math.hypot(dx, dy);
  if (L === 0) throw new Error(`Member ${member.id} has zero length`);
  return { L, c: dx / L, s: dy / L };
}

function nodeById(model: FrameModel, id: string): FrameNode {
  const node = model.nodes.find((candidate) => candidate.id === id);
  if (!node) throw new Error(`Unknown node ${id}`);
  return node;
}

/** Local 6×6 stiffness matrix. */
export function localStiffness(member: FrameMember, L: number): number[][] {
  const ea = (member.E * member.A) / L;
  if (member.kind === "tie") {
    const k = zeros(6, 6);
    k[0][0] = ea; k[0][3] = -ea; k[3][0] = -ea; k[3][3] = ea;
    return k;
  }
  const ei = member.E * member.I;
  const a = (12 * ei) / L ** 3;
  const b = (6 * ei) / L ** 2;
  const c = (4 * ei) / L;
  const d = (2 * ei) / L;
  return [
    [ea, 0, 0, -ea, 0, 0],
    [0, a, b, 0, -a, b],
    [0, b, c, 0, -b, d],
    [-ea, 0, 0, ea, 0, 0],
    [0, -a, -b, 0, a, -b],
    [0, b, d, 0, -b, c],
  ];
}

/** Transformation from global to local displacements: d_local = T · d_global. */
function transformation({ c, s }: Geometry): number[][] {
  const t = zeros(6, 6);
  for (const o of [0, 3]) {
    t[o][o] = c; t[o][o + 1] = s;
    t[o + 1][o] = -s; t[o + 1][o + 1] = c;
    t[o + 2][o + 2] = 1;
  }
  return t;
}

function zeros(rows: number, cols: number): number[][] {
  return Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
}

function multiply(a: readonly (readonly number[])[], b: readonly (readonly number[])[]): number[][] {
  const out = zeros(a.length, b[0].length);
  for (let i = 0; i < a.length; i++) {
    for (let k = 0; k < b.length; k++) {
      const aik = a[i][k];
      if (aik === 0) continue;
      for (let j = 0; j < b[0].length; j++) out[i][j] += aik * b[k][j];
    }
  }
  return out;
}

function transpose(a: readonly (readonly number[])[]): number[][] {
  return a[0].map((_, j) => a.map((row) => row[j]));
}

function multiplyVector(a: readonly (readonly number[])[], v: readonly number[]): number[] {
  return a.map((row) => row.reduce((sum, value, j) => sum + value * v[j], 0));
}

/** Solve A·x = b by Gaussian elimination with partial pivoting. A and b are copied. */
export function solveLinear(matrix: readonly (readonly number[])[], rhs: readonly number[]): number[] {
  const n = rhs.length;
  const a = matrix.map((row) => [...row]);
  const b = [...rhs];
  const scale = Math.max(...a.map((row) => Math.max(...row.map(Math.abs))));
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    if (Math.abs(a[pivot][col]) <= scale * 1e-12) throw new Error("The structure is unstable: the stiffness matrix is singular");
    [a[col], a[pivot]] = [a[pivot], a[col]];
    [b[col], b[pivot]] = [b[pivot], b[col]];
    for (let row = col + 1; row < n; row++) {
      const factor = a[row][col] / a[col][col];
      if (factor === 0) continue;
      for (let j = col; j < n; j++) a[row][j] -= factor * a[col][j];
      b[row] -= factor * b[col];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let row = n - 1; row >= 0; row--) {
    let sum = b[row];
    for (let j = row + 1; j < n; j++) sum -= a[row][j] * x[j];
    x[row] = sum / a[row][row];
  }
  return x;
}

export function solveFrame(model: FrameModel, loads: readonly NodalLoad[]): FrameResult {
  const index = new Map(model.nodes.map((node, i) => [node.id, i]));
  const size = model.nodes.length * 3;
  const K = zeros(size, size);
  const F = new Array<number>(size).fill(0);

  const prepared = model.members.map((member) => {
    const g = geometry(model, member);
    const T = transformation(g);
    const k = localStiffness(member, g.L);
    const kGlobal = multiply(multiply(transpose(T), k), T);
    const dofs = [member.from, member.to].flatMap((id) => {
      const i = index.get(id)!;
      return [i * 3, i * 3 + 1, i * 3 + 2];
    });
    for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) K[dofs[r]][dofs[c]] += kGlobal[r][c];
    return { member, T, k, dofs };
  });

  for (const load of loads) {
    const i = index.get(load.node);
    if (i === undefined) throw new Error(`Load on unknown node ${load.node}`);
    F[i * 3] += load.fx ?? 0;
    F[i * 3 + 1] += load.fy ?? 0;
    F[i * 3 + 2] += load.m ?? 0;
  }

  // Rotations that no frame member reaches (a node joined only by ties) are restrained,
  // because nothing there can resist a moment.
  const rotationalStiffness = new Set<number>();
  for (const { member, dofs } of prepared) if (member.kind === "frame") { rotationalStiffness.add(dofs[2]); rotationalStiffness.add(dofs[5]); }

  const free: number[] = [];
  model.nodes.forEach((node, i) => {
    const fixed = node.fixed ?? [false, false, false];
    for (let d = 0; d < 3; d++) {
      const dof = i * 3 + d;
      if (fixed[d]) continue;
      if (d === 2 && !rotationalStiffness.has(dof)) continue;
      free.push(dof);
    }
  });

  const reduced = free.map((r) => free.map((c) => K[r][c]));
  const solved = solveLinear(reduced, free.map((r) => F[r]));
  const u = new Array<number>(size).fill(0);
  free.forEach((dof, i) => { u[dof] = solved[i]; });

  const displacements = new Map(model.nodes.map((node, i) => [node.id, [u[i * 3], u[i * 3 + 1], u[i * 3 + 2]] as const]));

  const endForces = new Map<string, EndForces>();
  for (const { member, T, k, dofs } of prepared) {
    const local = multiplyVector(T, dofs.map((dof) => u[dof]));
    const f = multiplyVector(k, local);
    endForces.set(member.id, [f[0], f[1], f[2], f[3], f[4], f[5]]);
  }

  // Reactions: R = K·u − F at restrained degrees of freedom.
  const reactions = new Map<string, readonly [number, number, number]>();
  model.nodes.forEach((node, i) => {
    if (!node.fixed?.some(Boolean)) return;
    const r = [0, 1, 2].map((d) => {
      const dof = i * 3 + d;
      return K[dof].reduce((sum, value, j) => sum + value * u[j], 0) - F[dof];
    });
    reactions.set(node.id, [r[0], r[1], r[2]]);
  });

  return { displacements, endForces, reactions };
}

/** Scale every quantity of a linear result. Used to reuse a unit-load solution. */
export function scaleResult(result: FrameResult, factor: number): FrameResult {
  const scaleTuple = <T extends readonly number[]>(values: T) => values.map((value) => value * factor) as unknown as T;
  return {
    displacements: new Map([...result.displacements].map(([id, d]) => [id, scaleTuple(d)])),
    endForces: new Map([...result.endForces].map(([id, f]) => [id, scaleTuple(f)])),
    reactions: new Map([...result.reactions].map(([id, r]) => [id, scaleTuple(r)])),
  };
}

export interface Point { readonly x: number; readonly y: number }

/**
 * Points along the deflected member, in global coordinates, with displacements multiplied
 * by `magnify`. Frame members use cubic (Hermite) interpolation, which is exact for members
 * loaded only at their ends. Ties stay straight.
 */
export function deflectedShape(model: FrameModel, result: FrameResult, member: FrameMember, magnify: number, samples = 16): Point[] {
  const a = nodeById(model, member.from);
  const g = geometry(model, member);
  const da = result.displacements.get(member.from)!;
  const db = result.displacements.get(member.to)!;
  const toLocal = (d: readonly number[]) => [g.c * d[0] + g.s * d[1], -g.s * d[0] + g.c * d[1], d[2]];
  const [u1, v1, t1] = toLocal(da);
  const [u2, v2, t2] = toLocal(db);
  const points: Point[] = [];
  for (let i = 0; i <= samples; i++) {
    const xi = i / samples;
    const u = u1 + (u2 - u1) * xi;
    const v = member.kind === "tie"
      ? v1 + (v2 - v1) * xi
      : (1 - 3 * xi ** 2 + 2 * xi ** 3) * v1
        + g.L * (xi - 2 * xi ** 2 + xi ** 3) * t1
        + (3 * xi ** 2 - 2 * xi ** 3) * v2
        + g.L * (-(xi ** 2) + xi ** 3) * t2;
    const along = xi * g.L + u * magnify;
    const across = v * magnify;
    points.push({ x: a.x + along * g.c - across * g.s, y: a.y + along * g.s + across * g.c });
  }
  return points;
}

/**
 * Bending moment at a distance x along the member, sagging positive
 * (tension on the member's local −y side). Exact for end-loaded members.
 */
export function momentAt(forces: EndForces, x: number): number {
  return -forces[2] + forces[1] * x;
}

export function memberLength(model: FrameModel, member: FrameMember): number {
  return geometry(model, member).L;
}

/**
 * Outline of the bending moment diagram, drawn on the tension side, in global coordinates.
 * `scale` converts N·m to model length units.
 */
export function momentDiagram(model: FrameModel, result: FrameResult, member: FrameMember, scale: number): Point[] {
  const a = nodeById(model, member.from);
  const g = geometry(model, member);
  const forces = result.endForces.get(member.id)!;
  const along = (x: number, offset: number): Point => ({
    x: a.x + x * g.c - offset * g.s,
    y: a.y + x * g.s + offset * g.c,
  });
  // Positive (sagging) moment puts tension on local −y, so the diagram is drawn there.
  return [along(0, 0), along(0, -momentAt(forces, 0) * scale), along(g.L, -momentAt(forces, g.L) * scale), along(g.L, 0)];
}
