/** The Draw stage: results from a calculation, and the copy that reached the drawing with one number wrong. */
import { grid } from "../data/cedar-annex.ts";
import { columnStates, settle, windForces } from "./building.ts";

export interface Entry { readonly id: string; readonly grid: string; readonly kind: "V" | "M"; readonly result: string; readonly drawn: string }

/** Swap the last two neighbouring digits that differ, as happens when a number is retyped. "3.84" becomes "3.48". */
export function transpose(text: string): string {
  const digits = [...text].map((c, i) => ({ c, i })).filter(({ c }) => c >= "0" && c <= "9");
  for (let k = digits.length - 1; k > 0; k--) {
    if (digits[k].c === digits[k - 1].c) continue;
    const out = [...text];
    out[digits[k].i] = digits[k - 1].c;
    out[digits[k - 1].i] = digits[k].c;
    return out.join("");
  }
  return text;
}

/** Column base shear (kN) and moment (kN·m) on grid line C, for wind on the short wall. */
export function reactions(pressure: number): Entry[] {
  const columns = columnStates(settle(windForces({ pressure, face: "short" }).loads)).filter((c) => c.letter === "C");
  const entries = grid.numbers.flatMap((number): Entry[] => {
    const column = columns.find((c) => c.number === number)!;
    const V = (Math.abs(column.base[0]) / 1e3).toFixed(2);
    const M = (Math.abs(column.momentsX[0]) / 1e3).toFixed(2);
    return [{ id: `${number}V`, grid: number, kind: "V", result: V, drawn: V }, { id: `${number}M`, grid: number, kind: "M", result: M, drawn: M }];
  });
  // The wrong one: the moment at grid 4, or the first number after it whose digits can swap.
  const order = [7, 8, 9, ...Array.from({ length: 7 }, (_, i) => i)];
  const wrong = order.find((i) => transpose(entries[i].result) !== entries[i].result)!;
  return entries.map((entry, i) => (i === wrong ? { ...entry, drawn: transpose(entry.result) } : entry));
}
