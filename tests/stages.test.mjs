// Checks the Measure and Draw stages: one shape wins, and exactly one number is copied wrong.
import assert from "node:assert/strict";
import test from "node:test";
import { contact, dimensions, rank, shapes } from "../lib/sections.ts";
import { reactions, transpose } from "../lib/transfer.ts";

test("each caliper narrows the list, and all three leave one shape", () => {
  const measured = {};
  const left = dimensions.map((key) => { measured[key] = contact[key]; return rank(measured).filter((match) => match.fits).length; });
  assert.deepEqual(left, [6, 3, 1]);
  assert.equal(rank(measured)[0].shape.name, "CA-4");
});

test("shape names are not catalog names", () => {
  for (const shape of shapes) assert.match(shape.name, /^CA-\d$/);
});

test("transposing swaps two digits and nothing else", () => {
  assert.equal(transpose("3.84"), "3.48");
  assert.equal(transpose("12.37"), "12.73");
  assert.equal(transpose("4.55"), "5.45");
  assert.equal(transpose("7.77"), "7.77");
});

test("at every pressure on the slider, exactly one of ten numbers is wrong", () => {
  for (let pressure = 500; pressure <= 1500; pressure += 50) {
    const entries = reactions(pressure);
    assert.equal(entries.length, 10);
    assert.equal(entries.filter((entry) => entry.drawn !== entry.result).length, 1, `${pressure} Pa`);
  }
});
