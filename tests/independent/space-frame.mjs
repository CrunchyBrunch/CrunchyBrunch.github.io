// Independent 3D space-frame check. Plain Node.js, no dependencies.
// Written by Kiro from a description of the building, without sight of lib/. Don't share code with lib/: that would defeat it.
// Full 3D 12-DOF Euler-Bernoulli beam elements, rigid diaphragms at z=4.2 and z=7.8.
// Units: N, m, kg, s.

// Optional mode: `node space-frame.mjs --columns` prints only one JSON object (per-column y shears).
const COLUMNS_MODE = process.argv.includes('--columns');
if (COLUMNS_MODE) console.log = () => {};   // silence the normal report; JSON is written with process.stdout.write

const E = 25e9, G = E / 2.4;
const XS = [0, 7.8, 15.6, 23.4, 31.2];
const YS = [0, 5.6, 11.2];
const ZS = [0, 4.2, 7.8];
const XC = 15.6, YC = 5.6;
const NX = 5, NY = 3, NPL = NX * NY;       // nodes per level
const nodeId = (ix, iy, lev) => lev * NPL + iy * NX + ix;
const NN = NPL * 3, NF = NN * 6;
const coord = (n) => { const lev = Math.floor(n / NPL), r = n % NPL; return [XS[r % NX], YS[Math.floor(r / NX)], ZS[lev]]; };

// ---------- dense helpers ----------
const zeros = (r, c) => Array.from({ length: r }, () => new Float64Array(c));
function solveMulti(A, B) { // A n x n, B n x m ; returns X (A X = B). Gaussian elimination, partial pivoting.
  const n = A.length, m = B[0].length;
  const a = A.map((r) => Float64Array.from(r)), b = B.map((r) => Float64Array.from(r));
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(a[i][k]) > Math.abs(a[p][k])) p = i;
    if (Math.abs(a[p][k]) < 1e-9 * 1) { /* tiny pivot check below */ }
    if (p !== k) { [a[p], a[k]] = [a[k], a[p]]; [b[p], b[k]] = [b[k], b[p]]; }
    const piv = a[k][k];
    if (!(Math.abs(piv) > 0)) throw new Error('singular matrix at ' + k);
    for (let i = k + 1; i < n; i++) {
      const f = a[i][k] / piv;
      if (f === 0) continue;
      for (let j = k; j < n; j++) a[i][j] -= f * a[k][j];
      for (let j = 0; j < m; j++) b[i][j] -= f * b[k][j];
    }
  }
  const x = zeros(n, m);
  for (let j = 0; j < m; j++)
    for (let i = n - 1; i >= 0; i--) {
      let s = b[i][j];
      for (let k = i + 1; k < n; k++) s -= a[i][k] * x[k][j];
      x[i][j] = s / a[i][i];
    }
  return x;
}
function jacobiEigen(S) { // symmetric matrix -> eigenvalues ascending
  const n = S.length, A = S.map((r) => Float64Array.from(r));
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] * A[i][j];
    if (off < 1e-26 * n) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      if (Math.abs(A[p][q]) < 1e-300) continue;
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < n; k++) { const akp = A[k][p], akq = A[k][q]; A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq; }
      for (let k = 0; k < n; k++) { const apk = A[p][k], aqk = A[q][k]; A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk; }
    }
  }
  return Array.from({ length: n }, (_, i) => A[i][i]).sort((a, b) => a - b);
}

// ---------- element ----------
// Local 12x12 stiffness. DOF order per node: u v w thx thy thz. Local x along member.
// Iz: inertia for bending in local x-y plane (displacement v). Iy: bending in x-z plane (displacement w).
function localK(L, A, Iy, Iz, J) {
  const k = zeros(12, 12);
  const set = (i, j, v) => { k[i][j] = v; k[j][i] = v; };
  const ea = E * A / L, gj = G * J / L;
  set(0, 0, ea); set(6, 6, ea); set(0, 6, -ea);
  set(3, 3, gj); set(9, 9, gj); set(3, 9, -gj);
  // bending in x-y plane: v (1,7), thz (5,11)
  const a = 12 * E * Iz / L ** 3, b = 6 * E * Iz / L ** 2, c = 4 * E * Iz / L, d = 2 * E * Iz / L;
  set(1, 1, a); set(7, 7, a); set(1, 7, -a);
  set(1, 5, b); set(1, 11, b); set(7, 5, -b); set(7, 11, -b);
  set(5, 5, c); set(11, 11, c); set(5, 11, d);
  // bending in x-z plane: w (2,8), thy (4,10); sign of coupling flipped
  const a2 = 12 * E * Iy / L ** 3, b2 = 6 * E * Iy / L ** 2, c2 = 4 * E * Iy / L, d2 = 2 * E * Iy / L;
  set(2, 2, a2); set(8, 8, a2); set(2, 8, -a2);
  set(2, 4, -b2); set(2, 10, -b2); set(8, 4, b2); set(8, 10, b2);
  set(4, 4, c2); set(10, 10, c2); set(4, 10, d2);
  return k;
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
function axes(p1, p2) {
  const L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]);
  const ex = unit([p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]]);
  let ey, ez;
  if (Math.abs(ex[2]) > 0.999) { ey = [0, 1, 0]; ez = cross(ex, ey); }       // vertical member (square section: orientation irrelevant)
  else { ey = unit(cross([0, 0, 1], ex)); ez = cross(ex, ey); }              // horizontal: local z = vertical
  return { L, lam: [ex, ey, ez] };
}
function globalK(p1, p2, A, Iy, Iz, J) {
  const { L, lam } = axes(p1, p2);
  const kl = localK(L, A, Iy, Iz, J);
  const R = zeros(12, 12);
  for (let b = 0; b < 4; b++) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R[b * 3 + i][b * 3 + j] = lam[i][j];
  const tmp = zeros(12, 12), kg = zeros(12, 12);
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { let s = 0; for (let m = 0; m < 12; m++) s += kl[i][m] * R[m][j]; tmp[i][j] = s; }
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { let s = 0; for (let m = 0; m < 12; m++) s += R[m][i] * tmp[m][j]; kg[i][j] = s; }
  return kg;
}
// Torsion constants
const Jcol = (a) => 0.1406 * a ** 4;
const Jrect = (b, h) => { const a = Math.max(b, h), c = Math.min(b, h); return a * c ** 3 * (1 / 3 - 0.21 * (c / a) * (1 - c ** 4 / (12 * a ** 4))); };

// ---------- element self-tests (closed-form) ----------
function selfTests() {
  const L = 3, A = 0.04, Iy = 2e-4, Iz = 1e-4, J = 3e-4, P = 1000;
  const kl = localK(L, A, Iy, Iz, J);
  const sub = (idx) => idx.map((i) => idx.map((j) => kl[i][j]));
  const cant = (dofFree, load) => { // node1 fixed; free dofs are on node 2
    const idx = [6, 7, 8, 9, 10, 11];
    const K = sub(idx), B = idx.map((_, i) => [i === dofFree ? load : 0]);
    return solveMulti(K, B).map((r) => r[0]);
  };
  const res = [];
  let u = cant(0, P); res.push(['axial PL/EA', u[0], P * L / (E * A)]);
  u = cant(1, P); res.push(['v tip PL^3/3EIz', u[1], P * L ** 3 / (3 * E * Iz)]);
  u = cant(2, P); res.push(['w tip PL^3/3EIy', u[2], P * L ** 3 / (3 * E * Iy)]);
  u = cant(3, P); res.push(['twist TL/GJ', u[3], P * L / (G * J)]);
  u = cant(5, P); res.push(['thz tip ML/EIz', u[5], P * L / (E * Iz)]);
  u = cant(4, P); res.push(['thy tip ML/EIy', u[4], P * L / (E * Iy)]);
  // sign check: +w load must give negative thy at tip (thy = -dw/dx)
  u = cant(2, P); res.push(['thy sign (=-PL^2/2EIy)', u[4], -P * L ** 2 / (2 * E * Iy)]);
  u = cant(1, P); res.push(['thz sign (=+PL^2/2EIz)', u[5], P * L ** 2 / (2 * E * Iz)]);
  // rigid-body: translations and small rotation give zero force in a global element
  const p1 = [1, 2, 0.5], p2 = [4.3, 3.1, 0.9];
  const kg = globalK(p1, p2, A, Iy, Iz, J);
  const rb = new Float64Array(12);
  const th = [0.001, -0.002, 0.003];
  [p1, p2].forEach((p, n) => {
    const d = cross(th, p); for (let i = 0; i < 3; i++) { rb[n * 6 + i] = 0.01 * (i + 1) + d[i]; rb[n * 6 + 3 + i] = th[i]; }
  });
  let fmax = 0, kmax = 0;
  for (let i = 0; i < 12; i++) { let s = 0; for (let j = 0; j < 12; j++) { s += kg[i][j] * rb[j]; kmax = Math.max(kmax, Math.abs(kg[i][j])); } fmax = Math.max(fmax, Math.abs(s)); }
  console.log('Element self-tests:');
  let ok = true;
  for (const [n, a, b] of res) { const e = Math.abs(a - b) / Math.abs(b); ok = ok && e < 1e-10; console.log(`  ${n.padEnd(26)} num=${a.toExponential(6)} exact=${b.toExponential(6)} relerr=${e.toExponential(1)}`); }
  console.log(`  rigid-body (oblique element) max |K*u_rb| / max|K| = ${(fmax / kmax).toExponential(1)}`);
  ok = ok && fmax / kmax < 1e-8;
  if (!ok) throw new Error('self-test failed');
  console.log('');
}
selfTests();

// ---------- model ----------
const K = zeros(NF, NF);
const ELEMS = [];   // {n1, n2, kg} kept for element end forces
function addElem(n1, n2, A, Iy, Iz, J) {
  const kg = globalK(coord(n1), coord(n2), A, Iy, Iz, J);
  ELEMS.push({ n1, n2, kg });
  const dofs = [];
  for (let i = 0; i < 6; i++) dofs.push(n1 * 6 + i);
  for (let i = 0; i < 6; i++) dofs.push(n2 * 6 + i);
  for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) K[dofs[i]][dofs[j]] += kg[i][j];
}
// columns, two storeys each, continuous
for (let iy = 0; iy < NY; iy++) for (let ix = 0; ix < NX; ix++) {
  const interior = iy === 1 && ix >= 1 && ix <= 3;
  const a = interior ? 0.5 : 0.4, A = a * a, I = a ** 4 / 12;
  for (let lev = 0; lev < 2; lev++) addElem(nodeId(ix, iy, lev), nodeId(ix, iy, lev + 1), A, I, I, Jcol(a));
}
// second-floor beams (b = width, h = depth, vertical). Iy (vertical bending) = b h^3/12, Iz (horizontal) = h b^3/12
function addBeam(n1, n2, bmm, hmm) {
  const b = bmm / 1000, h = hmm / 1000;
  addElem(n1, n2, b * h, b * h ** 3 / 12, h * b ** 3 / 12, Jrect(b, h));
}
const xBeams = [ // [width, depth] per bay 1-2,2-3,3-4,4-5
  [[300, 600], [300, 500], [300, 500], [300, 600]],  // A
  [[300, 750], [300, 750], [300, 750], [300, 750]],  // B
  [[300, 600], [300, 500], [300, 600], [300, 600]],  // C
];
for (let iy = 0; iy < NY; iy++) for (let bay = 0; bay < 4; bay++) addBeam(nodeId(bay, iy, 1), nodeId(bay + 1, iy, 1), ...xBeams[iy][bay]);
for (let ix = 0; ix < NX; ix++) for (let bay = 0; bay < 2; bay++) addBeam(nodeId(ix, bay, 1), nodeId(ix, bay + 1, 1), ...((ix === 0 || ix === 4) ? [230, 450] : [300, 600]));
// Roof steel beams: pinned both ends, no stiffness to the frame; represented only by the roof diaphragm.

// symmetry check
let asym = 0, kmaxAll = 0;
for (let i = 0; i < NF; i++) for (let j = 0; j < NF; j++) { asym = Math.max(asym, Math.abs(K[i][j] - K[j][i])); kmaxAll = Math.max(kmaxAll, Math.abs(K[i][j])); }
console.log(`Full K (${NF} DOFs) symmetry error / max = ${(asym / kmaxAll).toExponential(1)}`);

// ---------- constraint matrix T: reduced -> full ----------
// reduced DOFs per level lv (1,2): [Ux, Uy, Rz, then per node (uz, rx, ry)]
const PER = 3 + NPL * 3, NR = 2 * PER;
const T = zeros(NF, NR);
for (let lv = 1; lv <= 2; lv++) {
  const base = (lv - 1) * PER;
  for (let r = 0; r < NPL; r++) {
    const n = lv * NPL + r, [x, y] = coord(n);
    T[n * 6 + 0][base + 0] = 1; T[n * 6 + 0][base + 2] = -(y - YC);
    T[n * 6 + 1][base + 1] = 1; T[n * 6 + 1][base + 2] = (x - XC);
    T[n * 6 + 5][base + 2] = 1;
    T[n * 6 + 2][base + 3 + r * 3 + 0] = 1;
    T[n * 6 + 3][base + 3 + r * 3 + 1] = 1;
    T[n * 6 + 4][base + 3 + r * 3 + 2] = 1;
  }
}
// Kr = T^T K T
const KT = zeros(NF, NR);
for (let i = 0; i < NF; i++) for (let k = 0; k < NF; k++) { const kik = K[i][k]; if (kik === 0) continue; for (let j = 0; j < NR; j++) { const t = T[k][j]; if (t !== 0) KT[i][j] += kik * t; } }
const Kr = zeros(NR, NR);
for (let i = 0; i < NF; i++) for (let a = 0; a < NR; a++) { const t = T[i][a]; if (t === 0) continue; for (let j = 0; j < NR; j++) Kr[a][j] += t * KT[i][j]; }

const MASTER = [0, 1, 2, PER + 0, PER + 1, PER + 2]; // Ux1 Uy1 Rz1 Ux2 Uy2 Rz2 (level1 = 2nd floor, level2 = roof)

// ---------- static cases ----------
const P = 300e3;
const cases = [
  { name: '(a) 300 kN +x through centre', Fx: P, Fy: 0, ex: 0 },
  { name: '(b) 300 kN +y through centre', Fx: 0, Fy: P, ex: 0 },
  { name: '(c) 300 kN +y at x=31.2, y=5.6', Fx: 0, Fy: P, ex: 31.2 - XC },
];
const fmt = (v, d) => (Object.is(Math.round(v * 10 ** d), -0) ? 0 : v).toFixed(d);
for (const cs of cases) {
  const F = Array.from({ length: NR }, () => [0]);
  F[PER + 0][0] = cs.Fx; F[PER + 1][0] = cs.Fy; F[PER + 2][0] = cs.Fy * cs.ex; // moment about centre = ex * Fy (y offset is 0)
  const ur = solveMulti(Kr, F).map((r) => r[0]);
  const uf = new Float64Array(NF);
  for (let i = 0; i < NF; i++) { let s = 0; for (let j = 0; j < NR; j++) s += T[i][j] * ur[j]; uf[i] = s; }
  // base reactions = (K u) at base DOFs (force by support on structure)
  let Rx = 0, Ry = 0, Rz = 0, Mmom = 0;
  for (let n = 0; n < NPL; n++) {
    const [x, y] = coord(n);
    const f = []; for (let i = 0; i < 6; i++) { let s = 0; for (let j = 0; j < NF; j++) s += K[n * 6 + i][j] * uf[j]; f.push(s); }
    Rx += f[0]; Ry += f[1]; Rz += f[2];
    Mmom += f[5] + (x - XC) * f[1] - (y - YC) * f[0];
  }
  const appliedM = cs.Fy * cs.ex;
  console.log(`\n=== Case ${cs.name} ===`);
  console.log(`Roof         : ux = ${fmt(ur[PER] * 1e3, 3)} mm, uy = ${fmt(ur[PER + 1] * 1e3, 3)} mm, rz = ${fmt(ur[PER + 2] * 1e3, 4)} mrad`);
  console.log(`Second floor : ux = ${fmt(ur[0] * 1e3, 3)} mm, uy = ${fmt(ur[1] * 1e3, 3)} mm, rz = ${fmt(ur[2] * 1e3, 4)} mrad`);
  console.log(`Base reaction sums: Fx = ${fmt(Rx / 1e3, 3)} kN, Fy = ${fmt(Ry / 1e3, 3)} kN, Fz = ${fmt(Rz / 1e3, 3)} kN, Mz about centre = ${fmt(Mmom / 1e3, 3)} kN*m`);
  console.log(`Applied load      : Fx = ${fmt(cs.Fx / 1e3, 3)} kN, Fy = ${fmt(cs.Fy / 1e3, 3)} kN, Mz about centre = ${fmt(appliedM / 1e3, 3)} kN*m`);
  console.log(`Equilibrium residual (reaction + applied): Fx = ${fmt((Rx + cs.Fx) / 1e3, 6)} kN, Fy = ${fmt((Ry + cs.Fy) / 1e3, 6)} kN, Mz = ${fmt((Mmom + appliedM) / 1e3, 6)} kN*m`);
}

// ---------- free vibration ----------
// condense: Kc = Kmm - Kms Kss^-1 Ksm
const slaves = []; for (let i = 0; i < NR; i++) if (!MASTER.includes(i)) slaves.push(i);
const Kss = slaves.map((i) => slaves.map((j) => Kr[i][j]));
const Ksm = slaves.map((i) => MASTER.map((j) => Kr[i][j]));
const X = solveMulti(Kss, Ksm);
const Kc = MASTER.map((i) => MASTER.map((j, b) => { let s = Kr[i][j]; for (let k = 0; k < slaves.length; k++) s -= Kr[i][slaves[k]] * X[k][b]; return s; }));
const m2 = 210000, m3 = 45000, Lp = 31.2, Wp = 11.2;
const Mdiag = [m2, m2, m2 * (Lp ** 2 + Wp ** 2) / 12, m3, m3, m3 * (Lp ** 2 + Wp ** 2) / 12];
const S = Kc.map((r, i) => r.map((v, j) => v / Math.sqrt(Mdiag[i] * Mdiag[j])));
for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) { const s = 0.5 * (S[i][j] + S[j][i]); S[i][j] = S[j][i] = s; }
const lam = jacobiEigen(S);
console.log('\n=== Natural frequencies (6 diaphragm DOFs, static condensation, lumped masses) ===');
console.log(`Masses: 2nd floor ${m2} kg (Izz ${Mdiag[2].toExponential(4)} kg*m2), roof ${m3} kg (Izz ${Mdiag[5].toExponential(4)} kg*m2)`);
lam.slice(0, 3).forEach((l, i) => console.log(`Mode ${i + 1}: f = ${(Math.sqrt(l) / (2 * Math.PI)).toFixed(4)} Hz`));
console.log('All six (Hz): ' + lam.map((l) => (Math.sqrt(l) / (2 * Math.PI)).toFixed(4)).join(', '));

// ---------- optional: per-column y shears (node space-frame.mjs --columns) ----------
if (COLUMNS_MODE) {
  const F0 = 100e3;                                   // 100 kN, acting in -y
  const colElem = (ix, iy, lev) => ELEMS.find((e) => e.n1 === nodeId(ix, iy, lev) && e.n2 === nodeId(ix, iy, lev + 1));
  const out = { cases: [] };
  for (const level of ['roof', 'second']) for (const x of [0, 7.8, 13, 31.2]) {
    const Fy = -F0;
    const F = Array.from({ length: NR }, () => [0]);
    const off = level === 'roof' ? PER : 0;
    F[off + 1][0] = Fy; F[off + 2][0] = Fy * (x - XC);   // moment about plan centre = (x - 15.6) * Fy
    const ur = solveMulti(Kr, F).map((r) => r[0]);
    const uf = new Float64Array(NF);
    for (let i = 0; i < NF; i++) { let s = 0; for (let j = 0; j < NR; j++) s += T[i][j] * ur[j]; uf[i] = s; }
    // y force the column puts on the node/ground at its bottom end = minus the element end force (k*u) there
    const bottomShear = (e) => {
      const d = [];
      for (let i = 0; i < 12; i++) d.push(uf[(i < 6 ? e.n1 : e.n2) * 6 + (i % 6)]);
      let s = 0; for (let j = 0; j < 12; j++) s += e.kg[1][j] * d[j];
      return -s / 1e3;
    };
    const base = [], upper = [];
    for (let ix = 0; ix < NX; ix++) for (let iy = 0; iy < NY; iy++) { base.push(bottomShear(colElem(ix, iy, 0))); upper.push(bottomShear(colElem(ix, iy, 1))); }
    const sb = base.reduce((a, b) => a + b, 0), su = upper.reduce((a, b) => a + b, 0);
    const wantU = level === 'roof' ? -100 : 0;
    if (Math.abs(sb + 100) > 1e-6 || Math.abs(su - wantU) > 1e-6) throw new Error(`sum check failed: ${level} x=${x} base=${sb} upper=${su}`);
    out.cases.push({ level, x, base, upper });
  }
  process.stdout.write(JSON.stringify(out) + '\n');
}
