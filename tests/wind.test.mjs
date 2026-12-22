// Checks every number the wind article shows: hand arithmetic, equilibrium, and the frame solver.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { columnStates, depth, length, pointMotion, settle } from "../lib/building.ts";
import { solveFrame } from "../lib/frame.ts";
import { traceSegments, wallPoint, wallSpot } from "../lib/trace.ts";
import { basis, dot, wallCamera } from "../lib/view.ts";
import * as figures from "../lib/wind-figures.ts";
import * as wind from "../lib/wind.ts";
import * as words from "../lib/wind-words.ts";

const near = (actual, expected, share, what = "") =>
  assert.ok(Math.abs(actual - expected) <= Math.max(Math.abs(expected) * share, 1e-9), `${what}: ${actual} against ${expected}`);
const sum = (list) => list.reduce((a, b) => a + b, 0);

test("pressure goes with speed squared", () => {
  near(wind.stopPressure(40), 980, 1e-12);
  near(wind.stopPressure(20) * 4, wind.stopPressure(40), 1e-12);
});

test("the wall: shares add to one, and an even pressure gives the second floor half", () => {
  for (const floor of [2.4, 4.2, 6]) {
    // Add up a thousand thin strips by the lever rule and compare with the tributary heights.
    const strips = Array.from({ length: 1000 }, (_, i) => wind.wallShares(((i + 0.5) / 1000) * 7.8, floor));
    for (const s of strips) near(s.ground + s.second + s.roof, 1, 1e-12);
    const forces = wind.wallForces(floor);
    for (const key of ["ground", "second", "roof"]) near((sum(strips.map((s) => s[key])) / 1000) * forces.total, forces[key], 1e-3, key);
    near(forces.second, forces.total / 2, 1e-12);
  }
});

test("a push anywhere on the wall arrives in full at every step", () => {
  // Within a hundredth of a newton in 100 kN.
  const same = (actual, expected, what) => assert.ok(Math.abs(actual - expected) < 0.01, `${what}: ${actual} against ${expected}`);
  for (const x of [0, 5, 13, 31.2]) for (const z of [0, 2, 4.2, 6, 7.8]) {
    const path = wind.followPush(x, z);
    same(path.ground + path.second + path.roof, wind.PUSH, "wall");
    same(sum(path.fromRoof), path.roof, "roof to columns");
    same(sum(path.fromSecond), path.second, "second floor to columns");
    same(sum(path.upper), path.roof, "upper storey");
    same(sum(path.lower) + path.ground, wind.PUSH, "ground");
  }
});

test("a push at one end: the far frame takes force the other way, and the middle frame doesn't notice", () => {
  const end = wind.shareOut("roof", length);
  const middle = wind.shareOut("roof", length / 2);
  assert.ok(end.frames[0] < 0 && end.frames[4] > 0);
  near(end.frames[2], middle.frames[2], 1e-9);
  near(sum(end.frames), wind.PUSH, 1e-9);
});

const frame = (beam, { braced = false } = {}) => {
  const E = 25e9;
  const I = 0.4 ** 4 / 12;
  const { width, height } = wind.bay;
  const fixed = [true, true, !braced];
  const kind = braced ? "tie" : "frame";
  const model = {
    nodes: [{ id: "a", x: 0, y: 0, fixed }, { id: "b", x: 0, y: height }, { id: "c", x: width, y: height }, { id: "d", x: width, y: 0, fixed }],
    members: [
      { id: "ab", from: "a", to: "b", kind, E, A: 1e4, I }, { id: "bc", from: "b", to: "c", kind, E, A: 1e4, I: (0.3 * beam ** 3) / 12 }, { id: "dc", from: "d", to: "c", kind, E, A: 1e4, I },
      ...(braced ? [{ id: "ac", from: "a", to: "c", kind: "tie", E: 200e9, A: 0.0025, I: 0 }] : []),
    ],
  };
  return solveFrame(model, [{ node: "b", fx: wind.PUSH }]);
};

for (const beam of [0.15, 0.6, 1.2]) test(`stiff frame, ${beam * 1000} mm beam: formula against solver`, () => {
  const hand = wind.stiffFrame(beam);
  const result = frame(beam);
  near(result.displacements.get("b")[0], hand.sway, 1e-3, "sway");
  const [, , base, , , top] = result.endForces.get("ab");
  near(Math.abs(base), hand.base, 1e-3, "base");
  near(Math.abs(top), hand.top, 1e-3, "top");
  near(2 * (hand.base + hand.top), wind.PUSH * wind.bay.height, 1e-9, "storey moment");
  near(hand.still, (wind.bay.height * hand.base) / (hand.base + hand.top), 1e-9, "zero point");
});

test("a very stiff beam makes a column four times stiffer than no beam", () => {
  near(wind.stiffFrame(1e-4).sway / wind.stiffFrame(100).sway, 4, 1e-3);
});

test("braced frame: a 3-4-5 triangle, formula against solver", () => {
  const hand = wind.bracedFrame();
  near(wind.bay.diagonal, 7, 1e-12);
  near(hand.force, 125e3, 1e-12);
  near(hand.stress, 50e6, 1e-12);
  near(hand.buckles, (Math.PI ** 2 * 200e9 * 0.05 ** 4) / 12 / 49, 1e-12);
  assert.ok(hand.buckles < hand.force / 5, "the article says this bar would buckle if squeezed");
  const result = frame(0.6, { braced: true });
  near(result.endForces.get("ac")[3], hand.force, 1e-3, "force");
  near(result.displacements.get("c")[0], hand.sway, 1e-3, "sway");
});

test("tipping: twice as tall is twice the push and four times the moment", () => {
  const a = wind.tip(7.8);
  const b = wind.tip(15.6);
  near(b.push / a.push, 2, 1e-12);
  near(b.moment / a.moment, 4, 1e-12);
  near(a.moment, 1000 * 31.2 * 7.8 * 3.9, 1e-12);
  near(a.upwind + a.downwind, a.weight, 1e-12);
  // Moments about the downwind edge.
  near(a.upwind * depth, (a.weight * depth) / 2 - a.moment, 1e-12);
  near(wind.tip(wind.liftHeight).upwind, 0, 1e-6);
});

test("the ledger balances", () => {
  const { wind: w, frames, columns } = wind.ledger();
  near(sum(frames), w.floors, 1e-9);
  near(sum(columns), w.floors, 1e-9);
  near(sum(columns) + w.force.ground, w.total, 1e-9);
});

// tests/independent holds two programs written by Kiro without sight of lib/.
const independent = (file, ...args) => JSON.parse(execFileSync(process.execPath, [fileURLToPath(new URL(`./independent/${file}`, import.meta.url)), ...args], { encoding: "utf8" }));

test("a separate full 3D model gives every column the same share, within 0.4 of 100 kN", () => {
  for (const { level, x, base, upper } of independent("space-frame.mjs", "--columns").cases) {
    const mine = wind.shareOut(level, x);
    base.forEach((v, i) => assert.ok(Math.abs(mine.lower[i] / 1e3 + v) < 0.4, `${level} ${x} column ${i}: ${mine.lower[i] / 1e3} against ${-v}`));
    upper.forEach((v, i) => assert.ok(Math.abs(mine.upper[i] / 1e3 + v) < 0.4, `${level} ${x} upper column ${i}`));
  }
});

test("a separate plane-frame solver gives the same bays", () => {
  const { portal, braced } = independent("plane-checks.mjs");
  assert.equal(portal.length, 4);
  for (const row of portal) {
    const mine = wind.stiffFrame(row.depth);
    near(mine.sway * 1e3, row.sway_mm, 1e-6, "sway");
    near(mine.base / 1e3, row.base_moment_kNm, 1e-6, "base");
    near(mine.top / 1e3, row.top_moment_kNm, 1e-6, "top");
    near(mine.still, row.zero_moment_height_m, 1e-6, "zero point");
  }
  near(wind.bracedFrame().force / 1e3, Math.abs(braced.diagonal_axial_force_kN), 1e-6);
  near(wind.bracedFrame().sway * 1e3, braced.sway_mm, 1e-4);
});

test("the drawn path: what leaves the push equals what each floor takes", () => {
  for (const x of [0, 13, 31.2]) for (const z of [1, 5, 7.5]) {
    const path = wind.followPush(x, z);
    const first = traceSegments(path, columnStates(settle(path.loads)), path.loads.map(() => 0), 0).filter((s) => s.from === 0);
    assert.ok(Math.abs(sum(first.map((s) => s.force)) - wind.PUSH) < 200, `${x} ${z}`);
  }
});

test("pressing a drawn spot on the wall finds that spot again", () => {
  const view = basis(wallCamera);
  const u = settle(wind.followPush(27, 6).loads);
  for (const [x, z] of [[0, 0], [12, 3], [31.2, 7.8]]) {
    const p = wallPoint(x, z, u, 150);
    const found = wallSpot(dot(p, view.right), dot(p, view.up), view, u, 150);
    assert.ok(Math.abs(found.x - x) < 0.02 && Math.abs(found.z - z) < 0.02, `${x},${z} became ${found.x},${found.z}`);
  }
});

test("dragging on a flat drawing reads back the value it was drawn with", () => {
  for (const w of [330, 800]) {
    const at = (markup) => markup.match(/class="handle" transform="translate\((\S+) (\S+)\)"/).slice(1).map(Number);
    for (const [draw, value, slack] of [[figures.speedFigure, 40, 0.5], [figures.wallFigure, 4.2, 0.05], [figures.tallFigure, 60, 0.5], [figures.bendFigure, 0.6, 0.02], [figures.planFigure, 15.6, 0.1]]) {
      const drawing = draw(value, w);
      assert.doesNotMatch(drawing.markup, /NaN|undefined|Infinity/);
      assert.ok(Math.abs(drawing.read(...at(drawing.markup)) - value) <= slack, `${draw.name} ${w}: ${drawing.read(...at(drawing.markup))}`);
    }
  }
});

test("when the page says a line swings the other way, it does", () => {
  for (let x = 0; x <= length; x += 0.8) for (let z = 0.2; z <= 7.8; z += 0.4) {
    const path = wind.followPush(x, z);
    const said = words.pressWords(path);
    const u = settle(path.loads);
    for (const line of [1, 5]) {
      if (!new RegExp(`Lines?[ 1-5and]*${line}[ 1-5and]* swings? the other`).test(said)) continue;
      const end = line === 1 ? 0 : length;
      assert.ok(Math.max(-pointMotion(u, "roof", end, 0)[1], -pointMotion(u, "second", end, 0)[1]) < 0, `${x} ${z}: ${said}`);
    }
    const numbers = [...said.matchAll(/(\d+) kN (?:goes|to|straight)/g)].map((m) => Number(m[1]));
    assert.equal(sum(numbers), 100, said);
  }
});

test("a solid base lifts at a third of the height: the weight meets the ground a sixth of the width off", () => {
  const t = wind.tip(wind.liftHeight / 3);
  near(t.moment / t.weight, depth / 6, 1e-9);
});
