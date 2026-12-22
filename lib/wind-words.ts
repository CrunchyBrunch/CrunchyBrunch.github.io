/** What the wind article says under each drawing. Written once, for the built page and the live one. */
import { levels } from "../data/cedar-annex.ts";
import { length } from "./building.ts";
import { GRAVITY, liftHeight, mph, shareOut, stiffFrame, stopPressure, tip, wallForces, type LoadPath } from "./wind.ts";
import { kN } from "./wind-figures.ts";

export const pressStart = { x: 26, z: 6.4 } as const;
const columnName = (i: number) => `${Math.floor(i / 3) + 1}${"ABC"[i % 3]}`;
const list = (parts: readonly string[]) => (parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);

export function pressWords(path: LoadPath): string {
  const parts: string[] = [];
  // The wall splits the push in two, so the second number is what the first leaves. That way they always add up.
  const whole = Math.round(path.force / 1e3);
  const [roof, ground] = [path.roof, path.ground].map((v) => Math.round(v / 1e3));
  const second = whole - roof - ground;
  if (roof) parts.push(`${roof} kN goes to the roof`);
  if (second) parts.push(`${second} kN to the second floor`);
  if (ground) parts.push(`${ground} kN straight into the ground`);
  if (parts.length && !parts[0].includes("goes") && !parts[0].includes("straight")) parts[0] = parts[0].replace("kN to", "kN goes to");
  else if (parts.length && parts[0].includes("straight")) parts[0] = parts[0].replace("kN straight", "kN goes straight");
  const most = path.lower.reduce((best, v, i) => (v > path.lower[best] ? i : best), 0);
  if (path.lower[most] < 500) return `${list(parts)}. The frames hardly feel it.`;
  const against = [1, 2, 3, 4, 5].filter((line) => path.lower[line * 3 - 3] + path.lower[line * 3 - 2] + path.lower[line * 3 - 1] < -500);
  const back = against.length ? ` ${against.length > 1 ? `Lines ${list(against.map(String))} swing` : `Line ${against[0]} swings`} the other way.` : "";
  return `${list(parts)}. Column ${columnName(most)} takes the most, ${kN(path.lower[most])} kN.${back}`;
}

export interface Words { readonly value: string; readonly text: string }

export function speedWords(speed: number): Words {
  const p = stopPressure(speed);
  const mass = p / GRAVITY;
  return {
    value: `${speed} m/s, ${Math.round(mph(speed))} mph`,
    text: speed === 0 ? "No wind, no push." : `Like ${mass < 10 ? mass.toFixed(1) : Math.round(mass)} kg leaning on every square meter of wall.`,
  };
}

export function floorWords(floor: number): Words {
  const f = wallForces(floor);
  return { value: `${floor.toFixed(1)} m`, text: `The three always add up to ${kN(f.total)} kN, and the second floor always takes half.` };
}

export function planWords(at: number): Words {
  const off = at - length / 2;
  const { frames } = shareOut("roof", at);
  if (Math.abs(off) < 0.05) return { value: "In the middle", text: "The roof slides straight. Every frame moves the same distance." };
  const far = off > 0 ? 0 : 4;
  const near = 4 - far;
  const a = `Line ${near + 1} takes ${kN(frames[near])} kN.`;
  const b = frames[far] < -50 ? `Line ${far + 1} swings backward, ${kN(frames[far])} kN.` : `Line ${far + 1} takes only ${kN(Math.abs(frames[far]))} kN.`;
  return { value: `${Math.abs(off).toFixed(1)} m from the middle`, text: `The roof slides and turns. ${a} ${b}` };
}

export function bendWords(beam: number): Words {
  const f = stiffFrame(beam);
  return { value: `${Math.round(beam * 1000)} mm`, text: `The bay moves ${(f.sway * 1e3).toFixed(1)} mm. The columns stop bending ${f.still.toFixed(1)} m up, and change sides.` };
}

export function tallWords(height: number): Words {
  const t = tip(height);
  const share = Math.round((t.upwind / t.weight) * 100);
  const text = height > liftHeight ? "The upwind edge lifts. The weight alone can't hold it any more."
    : `${share}% of the weight stands on the upwind edge, and ${100 - share}% on the downwind edge.`;
  return { value: `${height < 10 ? height.toFixed(1) : Math.round(height)} m`, text };
}

/** How wind, weight and tipping grow, compared with the real building. */
export function tallReadings(height: number): { name: string; value: string }[] {
  const r = height / levels.roof;
  const times = (v: number) => `${v < 9.95 ? v.toFixed(1) : Math.round(v).toLocaleString("en-US")}×`;
  return [{ name: "Wind caught", value: times(r) }, { name: "Weight", value: times(r) }, { name: "Tipping", value: times(r ** 2) }];
}
