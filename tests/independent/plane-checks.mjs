// Written by Kiro from a description of the two bays, without sight of lib/. Don't share code with lib/: that would defeat it.
// Independent plane-frame checks. Plain Node.js, no dependencies. Own 2D direct-stiffness solver.
// Units: N, m, Pa. Prints ONE JSON object to stdout.
//
// Element: 2D beam-column, 3 DOF per node (u, v, theta), Euler-Bernoulli bending + axial.
// Optional pin releases at the element ends (static condensation of the local stiffness).

const EC = 25e9, ES = 200e9;
const BAY = 5.6, H = 4.2, P = 100e3;
const BIG_A = 1e6;                       // "does not stretch": axial area far above any real section

// ---------- dense solve (Gaussian elimination, partial pivoting) ----------
function solve(A, b) {
  const n = b.length, a = A.map((r) => r.slice()), x = b.slice();
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(a[i][k]) > Math.abs(a[p][k])) p = i;
    if (Math.abs(a[p][k]) < 1e-12 * Math.abs(a[0][0] || 1)) throw new Error('singular system');
    [a[p], a[k]] = [a[k], a[p]]; [x[p], x[k]] = [x[k], x[p]];
    for (let i = k + 1; i < n; i++) {
      const f = a[i][k] / a[k][k];
      if (f === 0) continue;
      for (let j = k; j < n; j++) a[i][j] -= f * a[k][j];
      x[i] -= f * x[k];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = x[i];
    for (let j = i + 1; j < n; j++) s -= a[i][j] * x[j];
    x[i] = s / a[i][i];
  }
  return x;
}

// ---------- element ----------
function localK(E, A, I, L) {
  const ea = E * A / L, a = 12 * E * I / L ** 3, b = 6 * E * I / L ** 2, c = 4 * E * I / L, d = 2 * E * I / L;
  return [
    [ea, 0, 0, -ea, 0, 0],
    [0, a, b, 0, -a, b],
    [0, b, c, 0, -b, d],
    [-ea, 0, 0, ea, 0, 0],
    [0, -a, -b, 0, a, -b],
    [0, b, d, 0, -b, c],
  ];
}
// Release DOFs `rel` (local indices): k' = kff - kfr krr^-1 krf, with zero rows/cols at released DOFs.
function condense(k, rel) {
  if (!rel.length) return k;
  const fr = [0, 1, 2, 3, 4, 5].filter((i) => !rel.includes(i));
  const out = Array.from({ length: 6 }, () => new Array(6).fill(0));
  // columns of krr^-1 krf by solving
  const cols = fr.map((f) => solve(rel.map((i) => rel.map((j) => k[i][j])), rel.map((i) => k[i][f])));
  fr.forEach((i) => fr.forEach((j, jj) => {
    let s = k[i][j];
    rel.forEach((r, rr) => { s -= k[i][r] * cols[jj][rr]; });
    out[i][j] = s;
  }));
  return out;
}

function makeModel(nodes) {
  const members = [];
  const nd = nodes.length * 3;
  return {
    nodes, members,
    add(n1, n2, E, A, I, releases = []) {
      const [x1, y1] = nodes[n1], [x2, y2] = nodes[n2];
      const L = Math.hypot(x2 - x1, y2 - y1), c = (x2 - x1) / L, s = (y2 - y1) / L;
      const kl = condense(localK(E, A, I, L), releases);
      const Tm = [[c, s, 0, 0, 0, 0], [-s, c, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0], [0, 0, 0, c, s, 0], [0, 0, 0, -s, c, 0], [0, 0, 0, 0, 0, 1]];
      members.push({ n1, n2, L, kl, Tm, E, A, I });
    },
    solve(loads, fixed) {   // loads: {dof: value}; fixed: [dof,...]
      const K = Array.from({ length: nd }, () => new Array(nd).fill(0));
      for (const m of members) {
        const dofs = [m.n1 * 3, m.n1 * 3 + 1, m.n1 * 3 + 2, m.n2 * 3, m.n2 * 3 + 1, m.n2 * 3 + 2];
        for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
          let s = 0;
          for (let p = 0; p < 6; p++) for (let q = 0; q < 6; q++) s += m.Tm[p][i] * m.kl[p][q] * m.Tm[q][j];
          K[dofs[i]][dofs[j]] += s;
        }
      }
      const free = [...Array(nd).keys()].filter((i) => !fixed.includes(i));
      const uf = solve(free.map((i) => free.map((j) => K[i][j])), free.map((i) => loads[i] || 0));
      const u = new Array(nd).fill(0);
      free.forEach((d, i) => { u[d] = uf[i]; });
      // reactions and equilibrium residual
      const R = new Array(nd).fill(0);
      for (let i = 0; i < nd; i++) { let s = 0; for (let j = 0; j < nd; j++) s += K[i][j] * u[j]; R[i] = s - (loads[i] || 0); }
      const res = members.map((m) => {
        const dofs = [m.n1 * 3, m.n1 * 3 + 1, m.n1 * 3 + 2, m.n2 * 3, m.n2 * 3 + 1, m.n2 * 3 + 2];
        const ul = m.Tm.map((row) => row.reduce((s, v, j) => s + v * u[dofs[j]], 0));
        const f = m.kl.map((row) => row.reduce((s, v, j) => s + v * ul[j], 0)); // local end forces on the element
        return { f, L: m.L };
      });
      let eq = 0; for (const d of free) eq = Math.max(eq, Math.abs(R[d]));
      return { u, R, forces: res, eqResidual: eq };
    },
  };
}

// ---------- (a) portal ----------
function portal(d, area = BIG_A) {
  const Ic = 0.4 ** 4 / 12, Ac = area, Ib = 0.3 * d ** 3 / 12;
  const m = makeModel([[0, 0], [0, H], [BAY, H], [BAY, 0]]);   // 0 base L, 1 top L, 2 top R, 3 base R
  m.add(0, 1, EC, Ac, Ic);     // left column, local x upward
  m.add(3, 2, EC, Ac, Ic);     // right column, local x upward
  m.add(1, 2, EC, area, Ib);   // beam
  const sol = m.solve({ 3: P }, [0, 1, 2, 9, 10, 11]);
  const zero = (f, L) => { const s = L * f[2] / (f[2] + f[5]); return s; };
  const col = (i) => {
    const { f, L } = sol.forces[i];
    return { base: Math.abs(f[2]) / 1e3, top: Math.abs(f[5]) / 1e3, zeroHeight: zero(f, L), shear: f[1] / 1e3 };
  };
  const l = col(0), r = col(1);
  return {
    depth: d,
    sway_mm: sol.u[3] * 1e3,
    sway_right_mm: sol.u[6] * 1e3,
    base_moment_kNm: l.base,
    top_moment_kNm: l.top,
    zero_moment_height_m: l.zeroHeight,
    right_column: { base_moment_kNm: r.base, top_moment_kNm: r.top, zero_moment_height_m: r.zeroHeight },
    column_shear_kN: { left: Math.abs(l.shear), right: Math.abs(r.shear) },
    equilibrium_residual_N: sol.eqResidual,
  };
}

// ---------- (b) braced, all pinned ----------
function braced() {
  const m = makeModel([[0, 0], [0, H], [BAY, H], [BAY, 0]]);
  const Ac = BIG_A, Ic = 0.4 ** 4 / 12, Ib = 0.3 * 0.3 ** 3 / 12;
  const pin = [2, 5];
  m.add(0, 1, EC, Ac, Ic, pin);
  m.add(3, 2, EC, Ac, Ic, pin);
  m.add(1, 2, EC, Ac, Ib, pin);
  const Ad = 0.05 * 0.05, Id = 0.05 ** 4 / 12;
  m.add(0, 2, ES, Ad, Id, pin);                 // diagonal: bottom-left base -> top-right joint
  // pinned members carry no end moment, so node rotations have no stiffness: restrain them (no effect on forces).
  const fixed = [0, 1, 9, 10, 2, 5, 8, 11];
  const sol = m.solve({ 3: P }, fixed);
  const f = sol.forces[3].f;
  const N = f[3];                                 // force on end 2 along local x (outward) > 0 means tension
  return {
    diagonal_axial_force_kN: N / 1e3,
    diagonal_state: N > 0 ? 'tension' : 'compression',
    diagonal_stress_MPa: N / Ad / 1e6,
    sway_mm: sol.u[3] * 1e3,
    left_column_axial_kN: sol.forces[0].f[3] / 1e3,
    right_column_axial_kN: sol.forces[1].f[3] / 1e3,
    beam_axial_kN: sol.forces[2].f[3] / 1e3,
    equilibrium_residual_N: sol.eqResidual,
  };
}

// ---------- self checks against closed forms ----------
const depths = [0.15, 0.3, 0.6, 1.2];
const rel = (a, b) => Math.abs(a - b) / Math.abs(b);
const Ic = 0.4 ** 4 / 12;
// cantilever, tip load: PL^3/3EI
const cm = makeModel([[0, 0], [3, 0]]); cm.add(0, 1, EC, 0.16, Ic);
const cs = cm.solve({ 4: 1000 }, [0, 1, 2]);
// rigid-beam portal limit: sway = P h^3 / (24 E Ic), base/top moment = P h / 4
const rigid = portal(1e3);          // beam depth 1000 m -> practically rigid beam
// braced hand statics: T = P / cos(a), a = atan(H/BAY); sway = T Ld / (E A) / cos(a)
const Ld = Math.hypot(BAY, H), ca = BAY / Ld;
const bT = P / ca, bSway = bT * Ld / (ES * 0.0025) / ca;
const br = braced();
const sens = Math.max(...depths.map((d) => { const a = portal(d, 1e5), b = portal(d, 1e6); return Math.abs(a.sway_mm - b.sway_mm) / a.sway_mm; }));
const selfChecks = {
  cantilever_tip_relerr: rel(cs.u[4], 1000 * 27 / (3 * EC * Ic)),
  rigid_beam_portal_sway_relerr: rel(rigid.sway_mm / 1e3, P * H ** 3 / (24 * EC * Ic)),
  rigid_beam_portal_base_moment_relerr: rel(rigid.base_moment_kNm, P * H / 4 / 1e3),
  braced_force_relerr: rel(br.diagonal_axial_force_kN * 1e3, bT),
  braced_sway_relerr: rel(br.sway_mm / 1e3, bSway),
  portal_axial_area_sensitivity_max_rel_sway_change: sens,
};
for (const [k, v] of Object.entries(selfChecks)) if (!(v < 1e-6)) throw new Error('self check failed: ' + k + ' = ' + v);

console.log(JSON.stringify({
  units: 'kN, kN*m, m, mm, MPa as named',
  portal: depths.map((d) => portal(d)),
  braced: br,
  selfChecks,
}, null, 2));
