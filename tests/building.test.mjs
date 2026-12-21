// Checks the 3D sway model of Cedar Annex: equilibrium, hand arithmetic, and a separate solver.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { centre, columnStates, depth, frequencies, length, pushAt, settle, stiffness, Sway, windForces } from "../lib/building.ts";

const P = 300e3;
const cases = {
  a: pushAt("roof", P, 0, centre.x, centre.y),
  b: pushAt("roof", 0, P, centre.x, centre.y),
  c: pushAt("roof", 0, P, length, centre.y),
};
const near = (actual, expected, share, what) =>
  assert.ok(Math.abs(actual - expected) <= Math.abs(expected) * share, `${what}: ${actual} against ${expected}`);

test("stiffness matrix is symmetric", () => {
  for (let i = 0; i < 6; i++) for (let j = 0; j < i; j++) assert.ok(Math.abs(stiffness[i][j] - stiffness[j][i]) < 1e-6 * stiffness[0][0]);
});

for (const [name, loads] of Object.entries(cases)) {
  test(`case ${name}: the fifteen column bases carry the whole push`, () => {
    const columns = columnStates(settle(loads));
    assert.equal(columns.length, 15);
    const sum = (axis) => columns.reduce((total, column) => total + column.base[axis], 0);
    assert.ok(Math.abs(sum(0) - loads[3]) < 1e-3, `Fx ${sum(0)}`);
    assert.ok(Math.abs(sum(1) - loads[4]) < 1e-3, `Fy ${sum(1)}`);
  });
}

test("an off-centre push is held by base shears and column torsion together", () => {
  const u = settle(cases.c);
  const fromShears = columnStates(u).reduce((total, c) => total + (c.x - centre.x) * c.base[1] - (c.y - centre.y) * c.base[0], 0);
  const applied = P * (length / 2);
  assert.ok(fromShears < applied && fromShears > 0.9 * applied, `${fromShears} of ${applied}`);
});

test("wind by hand: 1 kPa on the long wall", () => {
  const wind = windForces({ pressure: 1000, face: "long" });
  near(wind.force.second, 1000 * 31.2 * 3.9, 1e-12, "second floor");
  near(wind.force.roof, 1000 * 31.2 * 1.8, 1e-12, "roof");
  near(wind.total, 1000 * 31.2 * 7.8, 1e-12, "whole wall");
  assert.ok(Math.abs(wind.loads[2]) < 1e-9);
  const short = windForces({ pressure: 1000, face: "short" });
  near(short.total, 1000 * depth * 7.8, 1e-12, "short wall");
});

test("wind off centre adds force × distance about the plan centre", () => {
  const wind = windForces({ pressure: 1000, face: "long", offset: 4 });
  near(wind.loads[2], -wind.force.second * 4, 1e-12, "second floor moment");
  near(wind.loads[5], -wind.force.roof * 4, 1e-12, "roof moment");
});

test("columns are continuous: moment changes at the second floor only by what the beams take", () => {
  // The roof end is pinned, so the moment over the second floor is the roof shear × storey height.
  const columns = columnStates(settle(cases.a));
  const over = columns.reduce((total, c) => total + Math.abs(c.momentsX[2]), 0);
  near(over, P * 3.6, 1e-6, "Σ moments over the second floor");
});

test("a separate full 3D space frame agrees", () => {
  const output = execFileSync(process.execPath, [fileURLToPath(new URL("./independent/space-frame.mjs", import.meta.url))], { encoding: "utf8" });
  const roofs = [...output.matchAll(/Roof\s+: ux = (\S+) mm, uy = (\S+) mm, rz = (\S+) mrad/g)].map((m) => m.slice(1).map(Number));
  const seconds = [...output.matchAll(/Second floor : ux = (\S+) mm, uy = (\S+) mm, rz = (\S+) mrad/g)].map((m) => m.slice(1).map(Number));
  assert.equal(roofs.length, 3);
  const [a, b, c] = Object.values(cases).map(settle);
  near(a[3] * 1e3, roofs[0][0], 0.005, "roof, push along x");
  near(a[0] * 1e3, seconds[0][0], 0.005, "second floor, push along x");
  near(b[4] * 1e3, roofs[1][1], 0.005, "roof, push along y");
  near(b[1] * 1e3, seconds[1][1], 0.005, "second floor, push along y");
  near(c[5] * 1e3, roofs[2][2], 0.02, "roof twist");
  near(c[2] * 1e3, seconds[2][2], 0.02, "second floor twist");
  const hz = [...output.matchAll(/Mode \d: f = (\S+) Hz/g)].map((m) => Number(m[1]));
  frequencies().slice(0, 3).forEach((f, i) => near(f, hz[i], 0.01, `mode ${i + 1}`));
});

test("a push left on settles to the static answer", () => {
  const sway = new Sway();
  for (let i = 0; i < 100; i++) sway.advance(cases.c, 0.1);
  const target = settle(cases.c);
  assert.ok(sway.isStill(target));
  near(sway.u[4], target[4], 1e-4, "roof");
});

test("let go, it sways at its own frequency and dies away", () => {
  const sway = new Sway();
  sway.place(settle(cases.b));
  const crossings = [];
  let last = sway.u[4];
  for (let i = 1; i <= 480; i++) {
    sway.advance([0, 0, 0, 0, 0, 0], Sway.step + 1e-12);
    if (last > 0 && sway.u[4] <= 0) crossings.push(i * Sway.step);
    last = sway.u[4];
  }
  const period = (crossings.at(-1) - crossings[0]) / (crossings.length - 1);
  // The push along y through the centre excites that direction's own first mode.
  assert.ok(frequencies().slice(0, 3).some((f) => Math.abs(1 / period - f) < 0.03 * f), `${1 / period} Hz`);
  assert.ok(Math.abs(sway.u[4]) < 0.25 * settle(cases.b)[4]);
});
