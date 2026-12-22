/**
 * The flat drawings in the wind article, as SVG text. The page draws them at build time and redraws
 * them while the visitor moves something, so both use these functions. Sizes are CSS pixels.
 */
import { grid, levels, scheduled } from "../data/cedar-annex.ts";
import { centre, depth, length, pointMotion, xs, ys } from "./building.ts";
import { bay, bracedFrame, PUSH, shareOut, stiffFrame, stopPressure, tip, wallForces } from "./wind.ts";

export interface Drawing {
  readonly markup: string;
  /** Turn a pointer position on the drawing into the value it stands for. */
  readonly read: (x: number, y: number) => number;
}
/** Under this width the drawings use their phone layout. */
export const NARROW = 520;
export const heights = { speed: [380, 300], wall: [460, 370], plan: [500, 350], bend: [470, 380], tall: [520, 420] } as const;
export type FigureName = keyof typeof heights;
export const heightOf = (name: FigureName, w: number) => heights[name][w < NARROW ? 1 : 0];

const n = (v: number) => String(Math.round(v * 10) / 10);
export const kN = (v: number, digits = 1) => (v / 1e3).toFixed(digits).replace("-", "−");
const line = (x1: number, y1: number, x2: number, y2: number, c: string) => `<path class="${c}" d="M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}"/>`;
const text = (x: number, y: number, words: string, c = "", anchor = "start") => `<text class="${c}" x="${n(x)}" y="${n(y)}" text-anchor="${anchor}">${words}</text>`;
const rect = (x: number, y: number, w: number, h: number, c: string) => `<rect class="${c}" x="${n(x)}" y="${n(y)}" width="${n(Math.max(0, w))}" height="${n(Math.max(0, h))}"/>`;
const poly = (points: readonly (readonly [number, number])[], c: string, closed = true) => `<path class="${c}" d="M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}${closed ? "Z" : ""}"/>`;
const handle = (x: number, y: number, way: "x" | "y") => {
  const a = way === "y" ? "M-4 -2.5L0 -6.5L4 -2.5M-4 2.5L0 6.5L4 2.5" : "M-2.5 -4L-6.5 0L-2.5 4M2.5 -4L6.5 0L2.5 4";
  return `<g class="handle" transform="translate(${n(x)} ${n(y)})"><circle r="24" class="reach"/><circle r="12"/><path d="${a}"/></g>`;
};
/** An arrow whose shaft width can stand for its force. */
function arrow(x1: number, y1: number, x2: number, y2: number, width: number): string {
  const L = Math.hypot(x2 - x1, y2 - y1);
  if (L < 2) return "";
  const ex = (x2 - x1) / L;
  const ey = (y2 - y1) / L;
  const head = Math.min(L * 0.75, 8 + width * 1.5);
  const half = 3 + width * 0.95;
  const nx = x2 - ex * head;
  const ny = y2 - ey * head;
  const under = width < 2.5 ? "" : `<path class="under" stroke-width="${n(width + 5)}" d="M${n(x1 - ex * 2.5)} ${n(y1 - ey * 2.5)}L${n(nx)} ${n(ny)}"/>`;
  return `${under}<path class="push" stroke-width="${n(width)}" d="M${n(x1)} ${n(y1)}L${n(nx + ex)} ${n(ny + ey)}"/>`
    + `<path class="head" d="M${n(x2)} ${n(y2)}L${n(nx - ey * half)} ${n(ny + ex * half)}L${n(nx + ey * half)} ${n(ny - ex * half)}Z"/>`;
}

// 1. Speed and pressure --------------------------------------------------------------------

const MAX_SPEED = 60;
export function speedFigure(speed: number, w: number): Drawing {
  const H = heightOf("speed", w);
  const x0 = 2;
  const x1 = w - 14;
  const y0 = H - 48;
  const top = 26;
  const most = 2250;
  const X = (v: number) => x0 + (v / MAX_SPEED) * (x1 - x0);
  const Y = (p: number) => y0 - (p / most) * (y0 - top);
  let out = "";
  for (const p of [500, 1000, 1500, 2000]) out += line(x0, Y(p), x1, Y(p), "rule") + text(x0, Y(p) - 6, `${(p / 1000).toFixed(1)} kPa`, "soft");
  out += line(x0, y0, x1, y0, "base");
  for (const v of [10, 20, 30, 40, 50, 60]) out += line(X(v), y0, X(v), y0 + 5, "base") + text(X(v), y0 + 21, String(v), "soft", v === 60 ? "end" : "middle");
  out += text(x0, y0 + 42, "Wind speed, m/s", "soft");
  const curve = Array.from({ length: 61 }, (_, i) => [X(i), Y(stopPressure(i))] as const);
  out += poly(curve, "curve", false);
  const bar = (v: number, words: string, main: boolean) => {
    const p = stopPressure(v);
    const x = X(v);
    const y = Y(p);
    const left = v > 14;
    const clear = main ? 22 : 12;
    const base = `<path class="${main ? "bar" : "bar is-half"}" d="M${n(x)} ${n(y0)}V${n(y)}"/>`;
    return base + text(x + (left ? -clear : clear), Math.min(y0 - 12, y - 2), words, main ? "value" : "value is-half", left ? "end" : "start");
  };
  if (speed >= 24) out += bar(speed / 2, w < NARROW ? `${(stopPressure(speed / 2) / 1000).toFixed(2)}` : `Half the speed: ${(stopPressure(speed / 2) / 1000).toFixed(2)} kPa`, false);
  if (speed > 0) out += bar(speed, `${(stopPressure(speed) / 1000).toFixed(2)} kPa`, true);
  out += handle(X(speed), Y(stopPressure(speed)), "x");
  return { markup: out, read: (x) => ((x - x0) / (x1 - x0)) * MAX_SPEED };
}

// 2. The wall leans on the floors --------------------------------------------------------------

export function wallFigure(floor: number, w: number): Drawing {
  const H = heightOf("wall", w);
  const small = w < NARROW;
  const ground = H - 40;
  const s = (ground - 44) / levels.roof;
  const Y = (z: number) => ground - z * s;
  const xw = small ? w * 0.42 : Math.min(300, w * 0.4);
  const right = small ? w - 2 : Math.min(w - 8, xw + 400);
  const force = wallForces(floor);
  const cuts = [0, floor / 2, (floor + levels.roof) / 2, levels.roof];
  const bands = [
    { name: "ground", z: 0, value: force.ground }, { name: "second", z: floor, value: force.second }, { name: "roof", z: levels.roof, value: force.roof },
  ];
  let out = "";
  bands.forEach((_, i) => {
    out += rect(0, Y(cuts[i + 1]), xw, Y(cuts[i]) - Y(cuts[i + 1]), i === 1 ? "band is-mid" : "band");
    out += text(12, (Y(cuts[i]) + Y(cuts[i + 1])) / 2 + 5, `${(cuts[i + 1] - cuts[i]).toFixed(2)} m`, "strong");
  });
  out += line(0, ground, right, ground, "base");
  // Floors, cut through.
  const concrete = 0.5 * s;
  out += rect(xw, Y(floor), right - xw, concrete, "concrete");
  out += rect(xw, Y(levels.roof), right - xw, 0.26 * s, "steel");
  // Each stretch of wall bows between the two floors that hold it.
  const bow = (z0: number, z1: number) => Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    return [xw - 4 + 4 * t * (1 - t) * (z1 - z0) ** 2 * 0.75, Y(z0 + (z1 - z0) * t)] as const;
  });
  out += poly([...bow(0, floor), ...bow(floor, levels.roof)], "skin", false);
  const count = small ? 11 : 13;
  for (let i = 0; i < count; i++) { const z = ((i + 0.5) / count) * levels.roof; out += arrow(xw - (small ? 62 : 96), Y(z), xw - 10, Y(z), 1.5); }
  const wide = 9 / 125e3;
  const reach = (small ? 46 : 96) / 125e3;
  for (const band of bands) {
    const y = band.name === "ground" ? ground - 13 : Y(band.z) + (band.name === "second" ? concrete / 2 : 0.13 * s);
    const x = xw + 8;
    const tipX = x + 26 + band.value * reach;
    out += arrow(x, y, tipX, y, Math.max(1.5, band.value * wide));
    const label = `${kN(band.value)} kN`;
    const where = small ? "" : band.name === "ground" ? " into the ground" : band.name === "second" ? " into the second floor" : " into the roof";
    out += band.name === "ground" ? text(tipX + 10, y + 5, label + where, "value") : text(xw + 18, y - (band.name === "second" ? concrete / 2 : 0.13 * s) - 10, label + where, "value");
  }
  out += handle(xw - 1, Y(floor), "y");
  return { markup: out, read: (_, y) => (ground - y) / s };
}

// 3. The floor shares it out, seen from above -----------------------------------------------------

export const PLAN_MAGNIFY = 150;
export function planFigure(at: number, w: number): Drawing {
  const H = heightOf("plan", w);
  const small = w < NARROW;
  const pad = small ? 20 : 34;
  const s = Math.min((w - pad * 2) / length, 23);
  const left = small ? pad : Math.max(pad, Math.min(pad + 20, (w - length * s) / 2));
  const below = small ? 104 : 126;
  const y0 = H - below;
  const { u, frames } = shareOut("roof", at);
  const flat = (x: number, y: number): readonly [number, number] => [left + x * s, y0 - (depth - y) * s];
  const moved = (x: number, y: number) => { const [dx, dy] = pointMotion(u, "roof", x, y); return flat(x + PLAN_MAGNIFY * dx, y + PLAN_MAGNIFY * dy); };
  const box = (f: typeof flat) => [f(0, 0), f(length, 0), f(length, depth), f(0, depth)];
  let out = poly(box(flat), "rest");
  xs.forEach((x, i) => {
    const [bx, by] = flat(x, depth);
    const foot = H - 13;
    out += `<path class="axis" d="M${n(bx)} ${n(by)}V${n(foot - 11)}"/><circle class="bubble" cx="${n(bx)}" cy="${n(foot)}" r="11"/>` + text(bx, foot + 4.5, grid.numbers[i], "grid", "middle");
  });
  out += poly(box(moved), "floor");
  xs.forEach((x) => { out += poly([moved(x, 0), moved(x, depth)], "frame", false); });
  for (const x of xs) for (const y of ys) {
    const [cx, cy] = moved(x, y);
    const inside = y === centre.y && x > 0 && x < length;
    const a = Math.max(4, (scheduled(inside ? "C2" : "C1").width / 1000) * s * 1.1);
    out += rect(cx - a / 2, cy - a / 2, a, a, "column");
  }
  const reach = (small ? 62 : 92) / 60e3;
  frames.forEach((force, i) => {
    const [x, y] = moved(xs[i], 0);
    // A frame that swings backward gets its arrow under the edge, pointing the other way.
    const from = force > 0 ? y - 6 : y + 8;
    const end = from - force * reach;
    out += arrow(x, from, x, end, Math.max(1.5, (Math.abs(force) / PUSH) * 12));
    out += text(x, force > 0 ? end - 8 : y - 14, kN(force, small ? 0 : 1), "value", "middle");
  });
  const [px, py] = moved(at, depth);
  const tail = H - (small ? 34 : 40);
  out += arrow(px, tail, px, py + 4, 12);
  const flip = at > length * 0.75;
  out += text(px + (flip ? -20 : 20), tail - 9, "100 kN", "value", flip ? "end" : "start");
  out += handle(px, tail - 14, "x");
  return { markup: out, read: (x) => (x - left) / s };
}

// 4. Three ways to stand up ----------------------------------------------------------------------

export const FOLD_MAGNIFY = 60;
/** One bay in a fixed 290 × 200 box. The words go in the page, so it can be drawn at any size. */
export function foldFigure(kind: "pinned" | "stiff" | "braced", push: number): string {
  const s = 30;
  const x0 = 46;
  const y0 = 182;
  const span = bay.width * s;
  const P = (x: number, y: number): readonly [number, number] => [x0 + x, y0 - y];
  let out = `<path class="base" d="M14 ${y0}H282"/>`;
  out += poly([P(0, 0), P(0, bay.height * s), P(span, bay.height * s), P(span, 0)], "rest", false);
  const lean = push === 0 ? 0 : kind === "pinned" ? 0 : (kind === "stiff" ? stiffFrame(0.6, push).sway : bracedFrame(push).sway) * FOLD_MAGNIFY * s;
  let corner: readonly [number, number] = P(lean, bay.height * s);
  if (kind === "stiff") {
    const f = stiffFrame(0.6, push);
    const h = bay.height;
    const EI = 25e9 * (0.4 ** 4 / 12);
    // Column: moment falls in a straight line from base to top, so the shape is a cubic.
    const column = (x: number) => Array.from({ length: 17 }, (_, i) => {
      const z = (i / 16) * h;
      const v = (f.base * z * z) / (2 * EI) - ((f.base + f.top) * z ** 3) / (6 * EI * h);
      return P(x + v * FOLD_MAGNIFY * s, z * s);
    });
    const slope = (f.base * h) / EI - ((f.base + f.top) * h) / (2 * EI);
    const beam = Array.from({ length: 17 }, (_, i) => {
      const t = i / 16;
      const v = -bay.width * slope * (t - 3 * t * t + 2 * t ** 3);
      return P(lean + t * span, h * s + v * FOLD_MAGNIFY * s);
    });
    out += poly(column(0), "member", false) + poly(column(span), "member", false) + poly(beam, "member", false);
    for (const [x, y] of [P(lean, h * s), P(lean + span, h * s)]) out += rect(x - 7, y - 7, 14, 14, "joint");
    for (const x of [0, span]) out += rect(x0 + x - 13, y0 - 3, 26, 6, "joint");
  } else {
    const tilt = kind === "pinned" && push > 0 ? (35 * Math.PI) / 180 : Math.asin(lean / (bay.height * s));
    const a = P(Math.sin(tilt) * bay.height * s, Math.cos(tilt) * bay.height * s);
    // Folded over, the pinned bay would leave the box, so only the start of the fall is shown.
    corner = a;
    const b = [a[0] + span, a[1]] as const;
    out += poly([P(0, 0), a, b, P(span, 0)], "member", false);
    if (kind === "braced") out += poly([P(0, 0), b], "brace", false);
    for (const [x, y] of [P(0, 0), a, b, P(span, 0)]) out += `<circle class="pin" cx="${n(x)}" cy="${n(y)}" r="5"/>`;
  }
  if (push > 0) { const long = 12 + (push / PUSH) * 26; out += arrow(corner[0] - 9 - long, corner[1], corner[0] - 9, corner[1], 1.5 + (push / PUSH) * 3); }
  return out;
}

// 5. Where a column bends --------------------------------------------------------------------------

export function bendFigure(beam: number, w: number): Drawing {
  const H = heightOf("bend", w);
  const small = w < NARROW;
  const y0 = H - 34;
  const s = Math.min((H - 112) / bay.height, (w - (small ? 150 : 250)) / bay.width);
  const span = bay.width * s;
  const x0 = small ? 66 : Math.max(128, (w - span) * 0.45);
  const f = stiffFrame(beam);
  const h = bay.height;
  const EI = 25e9 * (0.4 ** 4 / 12);
  const big = 25;
  const v = (z: number) => ((f.base * z * z) / (2 * EI) - ((f.base + f.top) * z ** 3) / (6 * EI * h)) * big;
  const slope = (f.base * h) / EI - ((f.base + f.top) * h) / (2 * EI);
  const top = v(h);
  const X = (x: number) => x0 + x * s;
  const Y = (z: number) => y0 - z * s;
  const steps = Array.from({ length: 25 }, (_, i) => (i / 24) * h);
  const shape = (x: number) => steps.map((z) => [X(x + v(z)), Y(z)] as const);
  const sag = Array.from({ length: 25 }, (_, i) => { const t = i / 24; return [X(top + t * bay.width) + (i === 0 ? -1 : i === 24 ? 1 : 0) * 0.16 * s, Y(h) + bay.width * slope * (t - 3 * t * t + 2 * t ** 3) * big * s] as const; });
  let out = line(0, y0, w, y0, "base");
  out += poly([[X(0), y0], [X(0), Y(h)], [X(bay.width), Y(h)], [X(bay.width), y0]], "rest", false);
  // Bending, drawn on the side that stretches: the left at the foot of the column, the right at its head.
  const perMoment = (small ? 58 : 100) / 200e3;
  const M = (z: number) => f.base - ((f.base + f.top) * z) / h;
  for (const x of [0, bay.width]) out += poly([...shape(x), ...steps.map((z) => [X(x + v(z)) - M(z) * perMoment, Y(z)] as const).reverse()], "moment");
  const thick = 0.4 * s * 0.8;
  const solid = (points: readonly (readonly [number, number])[], width: number) => {
    const d = `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}`;
    return `<path class="solid-edge" stroke-width="${n(width + 2)}" d="${d}"/><path class="solid" stroke-width="${n(width)}" d="${d}"/>`;
  };
  out += solid(shape(0), thick) + solid(shape(bay.width), thick) + solid(sag, beam * s * 0.8);
  // Close the ends of the beam.
  for (const [x, y] of [sag[0], sag[24]]) out += `<path class="solid-edge" d="M${n(x)} ${n(y - beam * s * 0.4)}v${n(beam * s * 0.8)}"/>`;
  for (const x of [0, bay.width]) out += `<circle class="still-point" cx="${n(X(x + v(f.still)))}" cy="${n(Y(f.still))}" r="6"/>`;
  const label = (x: number, z: number, side: number, words: string, c = "strong") => text(X(x + v(z)) + side, Y(z), words, c, side < 0 ? "end" : "start");
  const gap = thick / 2 + 10;
  const unit = small ? "" : " kN·m";
  out += label(0, 0.18, gap, `${kN(f.base, 0)}${unit}`) + (beam > 0.2 || !small ? label(0, h - (beam * 0.4 + 0.42), -gap, `${kN(f.top, 0)}${unit}`) : "");
  out += label(0, f.still - 0.03, gap, small ? "no bending" : "No bending here", "soft");
  const tail = X(top) - thick / 2 - (small ? 42 : 84);
  out += arrow(tail, Y(h), X(top) - thick / 2 - 4, Y(h), 9);
  out += text(tail, Y(h) - 14, "100 kN", "value");
  out += handle(X(top + bay.width / 2), Y(h) - beam * s * 0.4, "y");
  return { markup: out, read: (_, y) => ((Y(h) - y) / s) / 0.4 };
}

// 6. Taller ----------------------------------------------------------------------------------------

export const TALLEST = 130;
export function tallFigure(height: number, w: number): Drawing {
  const H = heightOf("tall", w);
  const small = w < NARROW;
  const y0 = H - 40;
  const s = (y0 - 26) / TALLEST;
  const x0 = small ? 74 : Math.min(190, w * 0.24);
  const wide = depth * s;
  const Y = (z: number) => y0 - z * s;
  let out = "";
  for (const z of [50, 100]) out += line(0, Y(z), small ? x0 + wide + 34 : x0 + wide + 90, Y(z), "rule") + text(0, Y(z) - 6, `${z} m`, "soft");
  out += line(0, y0, w, y0, "base");
  out += rect(x0, Y(height), wide, height * s, "tower");
  const storeys = Math.max(2, Math.round(height / 3.9));
  let floors = "";
  for (let i = 1; i < storeys; i++) floors += `M${n(x0)} ${n(Y((i / storeys) * height))}h${n(wide)}`;
  out += `<path class="storeys" d="${floors}"/>`;
  out += rect(x0, Y(levels.roof), wide, levels.roof * s, "cedar");
  const rows = Math.max(1, Math.round((height * s) / 24));
  for (let i = 0; i < rows; i++) { const y = Y(((i + 0.5) / rows) * height); out += arrow(x0 - (small ? 30 : 52), y, x0 - 5, y, 1.5); }
  out += handle(x0 + wide / 2, Y(height), "y");
  if (!small || height > 30) out += text(x0 + wide + 14, Y(height) + 5, `${height.toFixed(0)} m`, "strong");

  // The foot of the building, larger, with the ground pushing back under each edge.
  const t = tip(height);
  const foot = small ? Math.min(96, w * 0.28) : Math.min(210, w * 0.27);
  const fx = small ? w - foot - 28 : Math.min(w - foot - 60, w * 0.6);
  const fy = y0 - (small ? 190 : 214);
  const tallness = small ? 74 : 96;
  out += `<path class="foot" d="M${n(fx)} ${n(fy - tallness)}V${n(fy)}H${n(fx + foot)}V${n(fy - tallness)}"/>`;
  out += text(fx + foot / 2, fy - tallness / 2 + 5, small ? "Its foot" : "Its foot, larger", "soft", "middle");
  const reach = small ? 88 : 128;
  for (const [x, value] of [[fx, t.upwind], [fx + foot, t.downwind]] as const) {
    const share = value / t.weight;
    const long = Math.max(14, Math.abs(share) * reach);
    out += share >= 0 ? (share < 0.004 ? "" : arrow(x, fy + 6 + long, x, fy + 6, 2 + share * 9)) : arrow(x, fy + 6, x, fy + 6 + long, 2 - share * 9);
    out += text(x, fy + 6 + (share < 0.004 && share >= 0 ? 0 : long) + 22, share < 0 ? "tied down" : `${Math.round(share * 100)}%`, "value", "middle");
  }
  return { markup: out, read: (_, y) => (y0 - y) / s };
}
