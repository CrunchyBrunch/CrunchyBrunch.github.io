/**
 * The mechanics behind the article "How a building carries wind". Each function is one handoff.
 * All of it can be done by hand except followPush and shareOut, which use the whole-building solver.
 * tests/wind.test.mjs checks each one. SI units: N, m, Pa, kg, s.
 */
import { concreteModulus, floorMass, levels } from "../data/cedar-annex.ts";
import { centre, columnStates, depth, frameShares, length, pushAt, settle, windForces, type Floors } from "./building.ts";

/** The push used in most of the drawings. 100 kN, so every kN is also one percent. */
export const PUSH = 100e3;
/** Uniform wall pressure used in the article. A round number, not a code value. */
export const PRESSURE = 1000;
export const GRAVITY = 9.81;

// 1. Wind to pressure ----------------------------------------------------------------------

/** Air at sea level and 15 °C, kg/m³. */
export const airDensity = 1.225;
/** Pressure where moving air is brought to a stop: ½ρv². */
export const stopPressure = (speed: number) => 0.5 * airDensity * speed ** 2;
export const mph = (speed: number) => speed * 2.23694;

// 2. Wall to floors ------------------------------------------------------------------------

/**
 * The wall as two simple spans, ground to second floor and second floor to roof. A push at height z
 * splits between the ends of its span by the lever rule: the nearer end takes more.
 */
export function wallShares(z: number, floor: number = levels.second): { ground: number; second: number; roof: number } {
  if (z <= floor) return { ground: 1 - z / floor, second: z / floor, roof: 0 };
  const t = (z - floor) / (levels.roof - floor);
  return { ground: 0, second: 1 - t, roof: t };
}

/** An even pressure on the whole long wall, with the second floor at any height. */
export function wallForces(floor: number, pressure: number = PRESSURE) {
  const line = pressure * length;
  return {
    ground: (line * floor) / 2,
    second: (line * levels.roof) / 2,
    roof: (line * (levels.roof - floor)) / 2,
    total: line * levels.roof,
  };
}

// 3. Floor to frames, and the whole path ----------------------------------------------------

/** One push on a rigid floor, at x along the building. Forces are positive the way the wind blows, C to A. */
export function shareOut(level: "roof" | "second", x: number, force: number = PUSH) {
  const u = settle(pushAt(level, 0, -force, x, centre.y));
  const columns = columnStates(u);
  return {
    u,
    /** Grid lines 1 to 5. */
    frames: frameShares(u).y.map((v) => -v),
    /** Columns 1A, 1B, 1C, 2A … 5C, in each storey. */
    lower: columns.map((c) => -c.base[1]),
    upper: columns.map((c) => c.momentsY[2] / (levels.roof - levels.second)),
  };
}

export interface LoadPath {
  readonly x: number;
  readonly z: number;
  readonly force: number;
  /** What the wall hands over, N. */
  readonly ground: number;
  readonly second: number;
  readonly roof: number;
  /** What each floor gives each column, N. Adds up to that floor's share. */
  readonly fromRoof: readonly number[];
  readonly fromSecond: readonly number[];
  /** What each column carries in each storey, N. */
  readonly upper: readonly number[];
  readonly lower: readonly number[];
  readonly loads: Floors;
}

/** Follow a push at one spot on the long wall, from the wall to the fifteen column bases. */
export function followPush(x: number, z: number, force: number = PUSH): LoadPath {
  const share = wallShares(z);
  const roof = shareOut("roof", x, force * share.roof);
  const second = shareOut("second", x, force * share.second);
  const add = (a: readonly number[], b: readonly number[]) => a.map((v, i) => v + b[i]);
  const a = pushAt("second", 0, -force * share.second, x, centre.y);
  const b = pushAt("roof", 0, -force * share.roof, x, centre.y);
  return {
    x, z, force,
    ground: force * share.ground, second: force * share.second, roof: force * share.roof,
    fromRoof: roof.upper, fromSecond: second.lower,
    upper: add(roof.upper, second.upper), lower: add(roof.lower, second.lower),
    loads: a.map((v, i) => v + b[i]) as unknown as Floors,
  };
}

// 4 and 5. One bay of a frame ----------------------------------------------------------------

/** Bay A to B and the lower storey: 5.6 by 4.2 m, so the diagonal is exactly 7.0 m. */
export const bay = { width: 5.6, height: levels.second, diagonal: Math.hypot(5.6, levels.second) } as const;
const columnI = 0.4 ** 4 / 12;
/** B6, the beam that spans this bay on lines 2 to 4. */
export const bayBeamDepth = 0.6;
/** A solid square steel bar. Invented for this page. */
export const brace = { side: 0.05, E: 200e9 } as const;

/** Fixed bases, stiff joints, pushed at the top. Members bend but don't stretch. `beam` is the beam's depth, m. */
export function stiffFrame(beam: number, push: number = PUSH) {
  const { width, height } = bay;
  const beamI = (0.3 * beam ** 3) / 12;
  const k = beamI / width / (columnI / height);
  const both = push * height / 2;
  return {
    k,
    sway: ((push * height ** 3) / (12 * concreteModulus * columnI)) * ((3 * k + 2) / (6 * k + 1)),
    /** Bending in each column, N·m. The two add up to half of push × height. */
    base: (both * (3 * k + 1)) / (6 * k + 1),
    top: (both * 3 * k) / (6 * k + 1),
    /** Height where the column isn't bending at all, m. */
    still: (height * (3 * k + 1)) / (6 * k + 1),
  };
}

/** The same bay with pinned joints and one diagonal. Only the diagonal stretches. */
export function bracedFrame(push: number = PUSH) {
  const slope = bay.diagonal / bay.width;
  const area = brace.side ** 2;
  const force = push * slope;
  return {
    force, stress: force / area,
    sway: (force * bay.diagonal * slope) / (brace.E * area),
    /** Squeeze at which the bar bows sideways, N: Euler's π²EI ÷ L², pinned ends. The push doesn't change it. */
    buckles: (Math.PI ** 2 * brace.E * (brace.side ** 4 / 12)) / bay.diagonal ** 2,
  };
}

// 6. Tipping -----------------------------------------------------------------------------------

/** Weight for each metre of height, N/m: Cedar Annex's own two floor masses spread over its 7.8 m. */
export const weightPerMetre = ((floorMass.second + floorMass.roof) * GRAVITY) / levels.roof;

/** Cedar Annex stretched to any height on the same ground, standing on its two long edges. */
export function tip(height: number, pressure: number = PRESSURE) {
  const push = pressure * length * height;
  const moment = (push * height) / 2;
  const weight = weightPerMetre * height;
  const shift = moment / depth;
  return { push, moment, weight, shift, upwind: weight / 2 - shift, downwind: weight / 2 + shift };
}
/** Height at which the upwind edge carries nothing: ½wHD = ½pBH², so H = wD ÷ pB. */
export const liftHeight = (weightPerMetre * depth) / (PRESSURE * length);

/** Everything added up for 1 kPa on the long wall. */
export function ledger(pressure: number = PRESSURE) {
  const wind = windForces({ pressure, face: "long" });
  const u = settle(wind.loads);
  return { wind, frames: frameShares(u).y.map((v) => -v), columns: columnStates(u).map((c) => -c.base[1]) };
}
