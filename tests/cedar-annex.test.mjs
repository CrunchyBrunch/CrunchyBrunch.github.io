// Checks that the Cedar Annex definition matches the SDI showcase drawings and is in equilibrium.
import assert from "node:assert/strict";
import test from "node:test";
import { b4MidspanNode, beamSchedule, gridlineCFrame, labelMatchesSchedule, roofLoadNode, secondFloorLabels } from "../data/cedar-annex.ts";
import { solveFrame } from "../lib/frame.ts";

test("S-101 has 22 size labels, as SDI's review of the showcase set reports", () => {
  assert.equal(secondFloorLabels.length, 22);
});

test("exactly one plan label disagrees with S-501: B4 between grids 3 and 4 on line C", () => {
  const mismatches = secondFloorLabels.filter((label) => !labelMatchesSchedule(label));
  assert.deepEqual(mismatches.map((label) => [label.id, label.mark, label.depth]), [["3C-4C", "B4", 600]]);
  assert.equal(beamSchedule.find((row) => row.mark === "B4").depth, 450);
});

for (const b4Depth of [600, 450]) {
  test(`grid line C frame is in equilibrium under a roof push (B4 ${b4Depth} deep)`, () => {
    const model = gridlineCFrame({ b4Depth });
    const P = 100e3;
    const result = solveFrame(model, [{ node: roofLoadNode, fx: P }]);
    const reactions = [...result.reactions.values()];
    const sumX = reactions.reduce((sum, r) => sum + r[0], 0);
    const sumY = reactions.reduce((sum, r) => sum + r[1], 0);
    assert.ok(Math.abs(sumX + P) < 1e-6 * P, `ΣRx = ${sumX}`);
    assert.ok(Math.abs(sumY) < 1e-6 * P, `ΣRy = ${sumY}`);
    // Overturning about the base of grid 1: P·h + Σ(Ry·x) + ΣM = 0.
    const moment = model.nodes.filter((node) => node.fixed).reduce((sum, node) => {
      const [, ry, m] = result.reactions.get(node.id);
      return sum + ry * node.x + m;
    }, 0);
    assert.ok(Math.abs(moment - P * 7.8) < 1e-6 * P * 7.8, `overturning ${moment}`);
    // The roof sways the way it is pushed, and more than the second floor.
    const roof = result.displacements.get(roofLoadNode)[0];
    const second = result.displacements.get("1-second")[0];
    assert.ok(roof > second && second > 0);
  });
}

test("the scheduled B4 (450) deflects more under the same midspan push than the drawn B4 (600)", () => {
  const P = -100e3;
  const deflection = (b4Depth) =>
    solveFrame(gridlineCFrame({ b4Depth, splitB4: true }), [{ node: b4MidspanNode, fy: P }]).displacements.get(b4MidspanNode)[1];
  const drawn = deflection(600);
  const built = deflection(450);
  assert.ok(built < drawn && drawn < 0);
  // Stiffness falls with depth cubed, (450/600)³ = 0.42, but the columns restrain the ends,
  // so the ratio lies between 1 and 1/0.42 = 2.37.
  const ratio = built / drawn;
  assert.ok(ratio > 1.3 && ratio < 2.37, `ratio ${ratio}`);
});
