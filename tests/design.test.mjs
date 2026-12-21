// Checks the design tokens: readable text, and one source for every color.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const root = new URL("../", import.meta.url);
const css = readFileSync(new URL("src/styles/tokens.css", root), "utf8");
const color = (name) => css.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))[1];
const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [light(color(a)), light(color(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

for (const [text, ground] of [
  ["ink", "paper"], ["ink", "notes"], ["ink-soft", "paper"], ["ink-soft", "notes"], ["ink-soft", "fill"],
  ["navy", "paper"], ["navy", "notes"], ["navy", "navy-tint"], ["paper", "navy"], ["paper", "force"], ["force", "paper"], ["force", "notes"],
]) {
  test(`${text} on ${ground} reads: at least 4.5 to 1`, () => {
    const ratio = contrast(text, ground);
    assert.ok(ratio >= 4.5, `${ratio.toFixed(2)} to 1`);
  });
}

test("colors live in tokens.css only", () => {
  for (const folder of ["src/styles", "src/scripts", "src/components"]) {
    for (const file of readdirSync(new URL(`${folder}/`, root))) {
      if (file === "tokens.css") continue;
      const found = readFileSync(new URL(`${folder}/${file}`, root), "utf8").match(/#[0-9a-f]{6}\b/gi) ?? [];
      assert.deepEqual(found, [], `${folder}/${file}`);
    }
  }
});
