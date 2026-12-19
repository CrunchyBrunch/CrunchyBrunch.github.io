// Checks the frame solver against closed-form results. Run with `node --test`.
import assert from "node:assert/strict";
import test from "node:test";
import { deflectedShape, momentAt, scaleResult, solveFrame } from "../lib/frame.ts";

const E = 25e9;
const close = (actual, expected, relative = 1e-6, label = "") =>
  assert.ok(Math.abs(actual - expected) <= Math.abs(expected) * relative, `${label} expected ${expected}, got ${actual}`);

test("cantilever tip load: deflection PL³/3EI, base moment PL, Hermite shape exact", () => {
  const L = 4, I = 2e-3, P = 10e3;
  const model = {
    nodes: [{ id: "a", x: 0, y: 0, fixed: [true, true, true] }, { id: "b", x: 0, y: L }],
    members: [{ id: "m", from: "a", to: "b", kind: "frame", E, A: 0.16, I }],
  };
  const result = solveFrame(model, [{ node: "b", fx: P }]);
  close(result.displacements.get("b")[0], (P * L ** 3) / (3 * E * I), 1e-9, "tip");
  close(Math.abs(result.reactions.get("a")[2]), P * L, 1e-9, "base moment");
  close(result.reactions.get("a")[0], -P, 1e-9, "base shear");
  // Deflection at mid-height: P x² (3L − x) / 6EI.
  const mid = deflectedShape(model, result, model.members[0], 1, 2)[1];
  close(mid.x, (P * (L / 2) ** 2 * (3 * L - L / 2)) / (6 * E * I), 1e-9, "mid-height");
  // Bending moment is zero at the loaded tip.
  assert.ok(Math.abs(momentAt(result.endForces.get("m"), L)) < 1e-6);
});

test("fixed-ended beam with a central point load: PL³/192EI and PL/8", () => {
  const L = 7.8, I = 5.4e-3, P = 100e3;
  const model = {
    nodes: [
      { id: "a", x: 0, y: 0, fixed: [true, true, true] },
      { id: "m", x: L / 2, y: 0 },
      { id: "b", x: L, y: 0, fixed: [true, true, true] },
    ],
    members: [
      { id: "left", from: "a", to: "m", kind: "frame", E, A: 0.18, I },
      { id: "right", from: "m", to: "b", kind: "frame", E, A: 0.18, I },
    ],
  };
  const result = solveFrame(model, [{ node: "m", fy: -P }]);
  close(result.displacements.get("m")[1], -(P * L ** 3) / (192 * E * I), 1e-9, "midspan");
  const forces = result.endForces.get("left");
  close(momentAt(forces, 0), -(P * L) / 8, 1e-9, "end moment (hogging)");
  close(momentAt(forces, L / 2), (P * L) / 8, 1e-9, "midspan moment (sagging)");
});

// Fixed-base portal by slope-deflection, axial strain neglected:
// k = 24EIc/h³ · (24ρ + 1)/(24ρ + 4), ρ = (Ib/L)/(4Ic/h).
// With L = 2h this is Chopra's (12ρ' + 1)/(12ρ' + 4), ρ' = Ib/4Ic.
function portalStiffness(Ic, Ib, h, L) {
  const rho = (Ib / L) / ((4 * Ic) / h);
  return ((24 * E * Ic) / h ** 3) * ((24 * rho + 1) / (24 * rho + 4));
}

for (const [Ic, Ib, h, L] of [[2.133e-3, 5.4e-3, 4.2, 7.8], [1e-3, 1e-3, 3, 6], [1e-3, 1e-9, 3, 6], [1e-3, 10, 3, 6]]) {
  test(`portal frame sway stiffness matches slope-deflection (Ic ${Ic}, Ib ${Ib}, h ${h}, L ${L})`, () => {
    const big = 1e6; // effectively rigid axially, as the closed form assumes
    const model = {
      nodes: [
        { id: "a", x: 0, y: 0, fixed: [true, true, true] },
        { id: "b", x: 0, y: h },
        { id: "c", x: L, y: h },
        { id: "d", x: L, y: 0, fixed: [true, true, true] },
      ],
      members: [
        { id: "col1", from: "a", to: "b", kind: "frame", E, A: big, I: Ic },
        { id: "beam", from: "b", to: "c", kind: "frame", E, A: big, I: Ib },
        { id: "col2", from: "d", to: "c", kind: "frame", E, A: big, I: Ic },
      ],
    };
    const P = 1e3;
    const result = solveFrame(model, [{ node: "b", fx: P }]);
    close(P / result.displacements.get("b")[0], portalStiffness(Ic, Ib, h, L), 1e-6, "stiffness");
  });
}

test("pinned ties carry axial force only and transmit sway", () => {
  const h = 3, L = 6, I = 1e-3, P = 1e3;
  const model = {
    nodes: [
      { id: "a", x: 0, y: 0, fixed: [true, true, true] },
      { id: "b", x: 0, y: h },
      { id: "c", x: L, y: h },
      { id: "d", x: L, y: 0, fixed: [true, true, true] },
    ],
    members: [
      { id: "col1", from: "a", to: "b", kind: "frame", E, A: 1e6, I },
      { id: "tie", from: "b", to: "c", kind: "tie", E: 200e9, A: 1e6, I: 0 },
      { id: "col2", from: "d", to: "c", kind: "frame", E, A: 1e6, I },
    ],
  };
  const result = solveFrame(model, [{ node: "b", fx: P }]);
  // Two cantilevers side by side: k = 2 · 3EI/h³.
  close(P / result.displacements.get("b")[0], (6 * E * I) / h ** 3, 1e-6, "stiffness");
  const tie = result.endForces.get("tie");
  assert.equal(tie[1], 0);
  assert.equal(tie[2], 0);
});

test("results scale linearly", () => {
  const model = {
    nodes: [{ id: "a", x: 0, y: 0, fixed: [true, true, true] }, { id: "b", x: 0, y: 2 }],
    members: [{ id: "m", from: "a", to: "b", kind: "frame", E, A: 0.1, I: 1e-3 }],
  };
  const unit = solveFrame(model, [{ node: "b", fx: 1 }]);
  const scaled = scaleResult(unit, 5e3);
  const direct = solveFrame(model, [{ node: "b", fx: 5e3 }]);
  close(scaled.displacements.get("b")[0], direct.displacements.get("b")[0], 1e-12);
  close(scaled.reactions.get("a")[2], direct.reactions.get("a")[2], 1e-12);
});

test("an unstable structure is reported, not solved", () => {
  const model = {
    nodes: [{ id: "a", x: 0, y: 0, fixed: [true, true, false] }, { id: "b", x: 0, y: 2 }],
    members: [{ id: "m", from: "a", to: "b", kind: "tie", E, A: 0.1, I: 0 }],
  };
  assert.throws(() => solveFrame(model, [{ node: "b", fx: 1 }]), /unstable/);
});
