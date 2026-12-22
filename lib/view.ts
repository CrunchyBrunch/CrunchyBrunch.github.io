/** Parallel projection of the building onto the sheet. Used by the WebGL view and by the static drawing made at build time. */
import { centre } from "./building.ts";

export type Vec3 = readonly [number, number, number];

/**
 * Building coordinates to drawing coordinates. The origin moves to the plan centre, and y flips
 * so that grid A is at the top when seen from above, as on S-101.
 */
export const place = (x: number, y: number, z: number): Vec3 => [x - centre.x, centre.y - y, z];

export interface Camera {
  /** Turn about the vertical axis, degrees. 0 faces grid line C. */
  readonly az: number;
  /** Height of the eye, degrees. 0 is an elevation, 90 is a plan. */
  readonly el: number;
  /** Width and height that must fit in the view, m. */
  readonly spanX: number;
  readonly spanY: number;
  /** Point at the middle of the view, drawing coordinates. */
  readonly target: Vec3;
}

export interface Basis { readonly right: Vec3; readonly up: Vec3; readonly into: Vec3 }

export function basis(camera: Pick<Camera, "az" | "el">): Basis {
  const a = (camera.az * Math.PI) / 180;
  const e = (camera.el * Math.PI) / 180;
  const fx = -Math.sin(a);
  const fy = Math.cos(a);
  return {
    right: [Math.cos(a), Math.sin(a), 0],
    up: [fx * Math.sin(e), fy * Math.sin(e), Math.cos(e)],
    into: [fx * Math.cos(e), fy * Math.cos(e), -Math.sin(e)],
  };
}

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** The first view of the building. Shared by the static drawing and the live one, so they line up. */
export const heroCamera: Camera = { az: 34, el: 21, spanX: 36, spanY: 18.5, target: [0, 0, 3.2] };
/** Phones are narrow, so the building turns to use the height. */
export const phoneCamera: Camera = { az: 54, el: 24, spanX: 33.5, spanY: 22, target: [0.6, -0.4, 3] };

/** The wind article's first drawing: turned so the wall faces you. */
export const wallCamera: Camera = { az: 31, el: 25, spanX: 36.5, spanY: 19.5, target: [0.2, 0, 2.9] };
export const phoneWallCamera: Camera = { az: 46, el: 27, spanX: 34.5, spanY: 21, target: [1.1, -0.4, 2.8] };
