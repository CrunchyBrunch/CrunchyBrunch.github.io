/** The live Cedar Annex: camera, forces, movement and labels. The stages tell it what to show. */
import { grid, levels } from "../../data/cedar-annex";
import {
  centre, columnStates, length, depth, pointMotion, pushAt, settle, Sway, xs, ys, ZERO,
  type ColumnState, type Face, type Floors, type Level,
} from "../../lib/building";
import { columnPath, emitBuilding, type Part } from "../../lib/solids";
import { pressArrow, traceSegments, wallPoint, wallSpot } from "../../lib/trace";
import type { LoadPath } from "../../lib/wind";
import { basis, dot, heroCamera, minus, phoneCamera, phoneWallCamera, place, wallCamera, type Basis, type Camera, type Vec3 } from "../../lib/view";
import { Faces, Lines, Renderer, type Rgba } from "./gl";

/** Movement is drawn this many times larger than it is. Printed on the page. */
export const MAGNIFY = 150;
const MAX_PULL = 300e3;
const PULL_PIXELS = 150;
const STEPS = 8;

const hex = (value: string, alpha = 1): Rgba => [
  parseInt(value.slice(1, 3), 16) / 255, parseInt(value.slice(3, 5), 16) / 255, parseInt(value.slice(5, 7), 16) / 255, alpha,
];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const fade = (color: Rgba, alpha: number): Rgba => [color[0], color[1], color[2], color[3] * alpha];

/** Colors come from src/styles/tokens.css, so the model and the page can't drift apart. */
const styles = getComputedStyle(document.documentElement);
const token = (name: string) => hex(styles.getPropertyValue(`--${name}`).trim());
const material = (name: string) => ({ top: token(`${name}-top`), front: token(`${name}-front`), side: token(`${name}-side`), under: token(`${name}-under`) });
const EDGE = token("edge");
const NAVY = token("navy");
const FORCE = token("force");
const SETTING = token("line-strong");
const SHADOW = token("shadow");
const CONCRETE = material("concrete");
const STEEL = material("steel");
const PICKED = material("picked");
/** A share that runs against the wind. */
const AGAINST: Rgba = [mix(FORCE[0], 1, 0.5), mix(FORCE[1], 1, 0.5), mix(FORCE[2], 1, 0.5), 1];
const WRONG = { top: FORCE, front: FORCE, side: FORCE, under: FORCE };

export interface Pose extends Camera {
  readonly cutZ: number;
  readonly cutY: number;
  /** 0 to 1: how strongly each layer shows. */
  readonly shadow: number;
  readonly setting: number;
  readonly floors: number;
  readonly wall: number;
  readonly floorForces: number;
  readonly moments: number;
  readonly bases: number;
}

const plain = { cutZ: 12, cutY: 14, shadow: 1, setting: 1, floors: 1, wall: 0, floorForces: 0, moments: 0, bases: 0 };

export const poses = {
  hero: { ...heroCamera, ...plain },
  measure: { ...plain, az: 24, el: 17, spanX: 11, spanY: 8, target: place(26.4, depth, 6.7) },
  criteria: { ...plain, az: 50, el: 25, spanX: 35.5, spanY: 25, target: [1, -1.2, 2.4], wall: 1 },
  load: { ...plain, az: 50, el: 25, spanX: 35.5, spanY: 25, target: [1, -1.2, 2.4] },
  draw: { ...plain, az: 0, el: 0, spanX: 36, spanY: 17, target: [0, 0, 3], cutY: -5.2, shadow: 0, floors: 0 },
  check: { ...plain, az: 0, el: 90, spanX: 37.5, spanY: 19, target: [-0.9, -0.6, 4.2], cutZ: 4.32, shadow: 0, floors: 0.6 },
} as const satisfies Record<string, Pose>;

/** The wind article: press on the wall. */
export const press: Pose = { ...wallCamera, ...plain, bases: 1 };
export const phonePress: Pose = { ...phoneWallCamera, ...plain, bases: 1 };

/** The first view on phones. */
export const phoneHero: Pose = { ...phoneCamera, ...plain };

export type StageName = keyof typeof poses;

function mixPose(a: Pose, b: Pose, t: number): Pose {
  const out: Record<string, unknown> = { target: a.target.map((v, i) => mix(v, b.target[i], t)) };
  for (const key of Object.keys(a) as (keyof Pose)[]) if (key !== "target") out[key] = mix(a[key], b[key], t);
  // Zoom reads as even when the scale, not the span, changes evenly.
  for (const key of ["spanX", "spanY"] as const) out[key] = a[key] * (b[key] / a[key]) ** t;
  return out as unknown as Pose;
}

interface Pull { level: Level; x: number; y: number; fx: number; fy: number }

export interface Label {
  readonly text: string;
  readonly at: Vec3;
  readonly className: string;
  /** Shift from the point, CSS pixels. */
  readonly dx?: number;
  readonly dy?: number;
  readonly alpha?: number;
}

export interface WindState { face: Face; pressure: number; offset: number }

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

export class Scene {
  /** Steady floor loads from the current stage. */
  loads: Floors = ZERO;
  wind: WindState = { face: "long", pressure: 1000, offset: 0 };
  /** The roof beam and the floor beam drawn in solid colour. */
  marked: string | null = null;
  wrong: string | null = null;
  layers: Partial<Pick<Pose, "wall" | "floorForces" | "moments" | "bases">> = {};
  /** Where a push on the wall goes. With this set, the wall can be pressed and the frame can't be pulled. */
  trace: LoadPath | null = null;
  onPress: (x: number, z: number) => void = () => {};
  /** Called after each drawn frame, to place things over the drawing. */
  onFrame: (project: (p: Vec3) => readonly [number, number]) => void = () => {};
  onPull: (state: { force: number; roof: number; held: boolean }) => void = () => {};

  private readonly sway = new Sway();
  private pull: Pull | null = null;
  private pose: Pose = poses.hero;
  private layerNow = { wall: 0, floorForces: 0, moments: 0, bases: 0 };
  private turn = { az: 0, el: 0 };
  private turning = false;
  private pressing = false;
  /** How far the path has run, 0 to 1. */
  private run = 1;
  private rect = { x: 0, y: 0, w: 1, h: 1 };
  private view: { basis: Basis; target: Vec3; scale: number; ox: number; oy: number } = { basis: basis(heroCamera), target: [0, 0, 0], scale: 1, ox: 0, oy: 0 };
  private dpr = 1;
  private frameId = 0;
  private last = 0;
  private visible = true;
  private readonly labels = new Map<number, HTMLElement>();
  private readonly buffers = { ground: new Lines(), solid: new Faces(), edges: new Lines(), glass: new Faces(), marks: new Faces(), markLines: new Lines(), over: new Faces(), overLines: new Lines() };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly labelLayer: HTMLElement,
    private readonly renderer: Renderer,
  ) {
    new ResizeObserver(() => this.wake()).observe(canvas);
    new IntersectionObserver(([entry]) => { this.visible = entry.isIntersecting; this.wake(); }).observe(canvas);
    this.listen();
  }

  static create(canvas: HTMLCanvasElement, labels: HTMLElement): Scene | null {
    const renderer = Renderer.create(canvas);
    return renderer && new Scene(canvas, labels, renderer);
  }

  /** Show a point between two stages, inside a rectangle of the canvas (CSS pixels). */
  show(from: Pose, to: Pose, t: number, rect: { x: number; y: number; w: number; h: number }): void {
    this.pose = mixPose(from, to, t);
    this.rect = rect;
    if (!this.turning && (this.turn.az || this.turn.el) && t > 0.02 && t < 0.98) this.turn = { az: this.turn.az * 0.85, el: this.turn.el * 0.85 };
    this.wake();
  }

  setLoads(loads: Floors): void {
    this.loads = loads;
    this.wake();
  }

  /** Start already moved, without swaying there. */
  stand(u: Floors): void { this.sway.place(u); }

  /** Run the path again from the spot on the wall. */
  follow(): void {
    this.run = reduced.matches ? 1 : 0;
    this.wake();
  }

  /** Pull a corner briefly, then let go. */
  tug(): void {
    if (reduced.matches || this.pull) return;
    const target = { level: "roof" as const, x: length, y: depth, fx: 70e3, fy: 210e3 };
    const start = performance.now();
    const grow = () => {
      if (this.pull && this.pull !== held) return;
      const t = Math.min(1, (performance.now() - start) / 520);
      const ease = 1 - (1 - t) ** 3;
      held.fx = target.fx * ease;
      held.fy = target.fy * ease;
      this.wake();
      if (t < 1) requestAnimationFrame(grow);
      else setTimeout(() => { if (this.pull === held) { this.pull = null; this.wake(); } }, 260);
    };
    const held: Pull = { ...target, fx: 0, fy: 0 };
    this.pull = held;
    grow();
  }

  wake(): void {
    if (this.frameId || !this.visible) return;
    this.last = performance.now();
    this.frameId = requestAnimationFrame((now) => this.tick(now));
  }

  private total(): Floors {
    if (!this.pull) return this.loads;
    const p = pushAt(this.pull.level, this.pull.fx, this.pull.fy, this.pull.x, this.pull.y);
    return this.loads.map((value, i) => value + p[i]) as unknown as Floors;
  }

  private tick(now: number): void {
    this.frameId = 0;
    const seconds = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const loads = this.total();
    const settled = settle(loads);
    if (reduced.matches) this.sway.place(settled);
    else this.sway.advance(loads, seconds);
    let busy = !this.sway.isStill(settled);
    if (!busy) this.sway.place(settled);

    for (const key of ["wall", "floorForces", "moments", "bases"] as const) {
      const goal = this.layers[key] ?? this.pose[key];
      const gap = goal - this.layerNow[key];
      if (Math.abs(gap) < 0.01 || reduced.matches) this.layerNow[key] = goal;
      else { this.layerNow[key] += gap * (1 - Math.exp(-seconds * 11)); busy = true; }
    }
    if (this.run < 1) { this.run = Math.min(1, this.run + seconds / 1.1); busy = true; }
    this.draw();
    if ((busy || this.pull) && this.visible) this.frameId = requestAnimationFrame((next) => this.tick(next));
  }

  private project = (p: Vec3): readonly [number, number] => {
    const { basis: b, target, scale, ox, oy } = this.view;
    const q = minus(p, target);
    return [ox + scale * dot(q, b.right), oy - scale * dot(q, b.up)];
  };

  private draw(): void {
    const { canvas, buffers, pose } = this;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(width * this.dpr);
    const h = Math.round(height * this.dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }

    const camera = { az: pose.az + this.turn.az, el: Math.max(0, Math.min(90, pose.el + this.turn.el)) };
    this.view = {
      basis: basis(camera),
      target: pose.target,
      scale: Math.min(this.rect.w / pose.spanX, this.rect.h / pose.spanY),
      ox: this.rect.x + this.rect.w / 2,
      oy: this.rect.y + this.rect.h / 2,
    };

    for (const buffer of Object.values(buffers)) buffer.length = 0;
    const u = this.sway.u as unknown as Floors;
    const px = this.dpr;
    const line = (width < 700 ? 0.85 : 1) * px;
    const labels: Label[] = [];

    this.drawGround(labels, line);
    const paletteOf = (part: Part) => (part.kind === "beam" && part.id === this.wrong ? WRONG : part.kind !== "roof" ? CONCRETE : part.id === this.marked ? PICKED : STEEL);
    const states = emitBuilding({
      face: (a, b, c, d, n, part) => {
        const palette = paletteOf(part);
        buffers.solid.quad(a, b, c, d, n[2] > 0.5 ? palette.top : n[2] < -0.5 ? palette.under : Math.abs(n[1]) > 0.5 ? palette.front : palette.side);
      },
      edge: (a, b, part) => buffers.edges.add(a, b, EDGE, part.kind === "roof" ? line * 0.7 : line),
    }, { u, magnify: MAGNIFY, steps: STEPS });

    this.drawFloors(u);
    if (this.layerNow.wall > 0.01) this.drawWall();
    if (this.layerNow.floorForces > 0.01) this.drawFloorForces(u, labels);
    if (this.layerNow.moments > 0.01) this.drawMoments(states, u);
    // On the wall page the numbers are the settled ones, so they agree with the words while the building still sways.
    if (this.layerNow.bases > 0.01) this.drawBases(this.trace ? columnStates(settle(this.loads)) : states, labels);
    if (this.pull) this.drawPull(u, labels);
    if (this.trace) this.drawTrace(this.trace, states, u, labels);

    this.renderer.render({
      basis: this.view.basis, target: this.view.target, scale: this.view.scale * px,
      origin: [this.view.ox * px, this.view.oy * px],
      cutZ: pose.cutZ, cutY: pose.cutY, ink: EDGE, shadow: fade(SHADOW, pose.shadow),
    }, buffers);

    this.drawTitles(labels);
    this.placeLabels(labels, width, height);
    this.onFrame(this.project);
  }

  private drawGround(labels: Label[], line: number): void {
    const a = this.pose.setting;
    if (a < 0.02) return;
    const color = fade(SETTING, a);
    const { el } = this.pose;
    // Setting-out lines lie on the ground, or hang at the cut when the drawing turns into a plan.
    const z = el > 60 ? levels.second : 0;
    const overhang = 2.1;
    const dash = 26 * this.dpr;
    const bubble = 11;
    grid.numbers.forEach((number, i) => {
      if (el < 8) {
        this.buffers.ground.add(place(xs[i], depth, -0.3), place(xs[i], depth, levels.roof + 1.6), color, line * 0.9, dash);
        labels.push({ text: number, at: place(xs[i], depth, levels.roof + 1.6), className: "bubble", dy: -bubble, alpha: a });
      } else {
        const top = el > 60;
        this.buffers.ground.add(place(xs[i], -overhang * (top ? 1 : 0.4), z), place(xs[i], depth + overhang * (top ? 0.4 : 1), z), color, line * 0.9, dash);
        const at = place(xs[i], top ? -overhang : depth + overhang, z);
        labels.push({ text: number, at, className: "bubble", dy: top ? -bubble : bubble * 0.6, alpha: a });
      }
    });
    if (el < 8) return;
    grid.letters.forEach((letter, j) => {
      const left = el > 60;
      this.buffers.ground.add(place(left ? -overhang : -overhang * 0.4, ys[j], z), place(length + (left ? overhang * 0.4 : overhang), ys[j], z), color, line * 0.9, dash);
      labels.push({ text: letter, at: place(left ? -overhang : length + overhang, ys[j], z), className: "bubble", dx: left ? -bubble : bubble * 0.8, alpha: a });
    });
  }

  /** Sheet titles, once the building has flattened into a drawing. */
  private drawTitles(labels: Label[]): void {
    const { az, el } = this.pose;
    if (Math.abs(az) > 6) return;
    if (el < 6) {
      const a = 1 - el / 6;
      labels.push({ text: "Elevation on grid line C", at: [0, -depth / 2, 0], className: "title", dy: 118, alpha: a });
      for (const [z, text] of [[levels.roof, "+7.80"], [levels.second, "+4.20"]] as const) labels.push({ text, at: [-xs[1] * 1.5, -depth / 2, z], className: "datum", dy: 25, alpha: a });
    } else if (el > 84) labels.push({ text: "S-101 Second floor framing plan", at: place(centre.x, depth, levels.second), className: "title", dy: 62, alpha: (el - 84) / 6 });
  }

  private drawFloors(u: Floors): void {
    const a = this.pose.floors;
    if (a < 0.02) return;
    for (const [level, z] of [["second", levels.second], ["roof", levels.roof]] as const) {
      const corner = (x: number, y: number) => {
        const [dx, dy] = pointMotion(u, level, x, y);
        return place(x + MAGNIFY * dx, y + MAGNIFY * dy, z);
      };
      this.buffers.glass.quad(corner(0, 0), corner(length, 0), corner(length, depth), corner(0, depth), fade(NAVY, (level === "roof" ? 0.035 : 0.06) * a));
    }
  }

  /** An arrow in space. Its head is flat and always faces the viewer, as on a drawing. */
  private arrow(tail: Vec3, tip: Vec3, color: Rgba, width: number, head: number, heads = this.buffers.marks, lines = this.buffers.markLines): void {
    const d = minus(tip, tail);
    const L = Math.hypot(...d);
    if (L < 1e-3) return;
    const e: Vec3 = [d[0] / L, d[1] / L, d[2] / L];
    const v = this.view.basis.into;
    const across: Vec3 = [e[1] * v[2] - e[2] * v[1], e[2] * v[0] - e[0] * v[2], e[0] * v[1] - e[1] * v[0]];
    // Seen end-on an arrow shortens, so its head shortens less to stay readable.
    const seen = Math.hypot(...across);
    if (seen < 0.05) return;
    const size = Math.min(head / Math.max(seen, 0.55), L * 0.7);
    const r = head * 0.3 / seen;
    const neck: Vec3 = [tip[0] - e[0] * size, tip[1] - e[1] * size, tip[2] - e[2] * size];
    const side = (k: number): Vec3 => [neck[0] + across[0] * r * k, neck[1] + across[1] * r * k, neck[2] + across[2] * r * k];
    lines.add(tail, [neck[0] + e[0] * size * 0.3, neck[1] + e[1] * size * 0.3, neck[2] + e[2] * size * 0.3], color, width * this.dpr);
    heads.triangle(side(1), side(-1), tip, color);
  }

  private drawWall(): void {
    const { face, pressure, offset } = this.wind;
    const a = this.layerNow.wall;
    const W = face === "long" ? length : depth;
    const count = face === "long" ? 9 : 4;
    for (let i = 0; i < count; i++) {
      const s = ((i + 0.5) / count) * W;
      // A straight-line variation with the same total and the chosen resultant.
      const share = 1 + (12 * offset * (s - W / 2)) / W ** 2;
      const reach = (0.7 + (pressure / 1000) * 1.9) * share;
      for (const z of [0.95, 2.95, 4.95, 6.95]) {
        const gap = 0.55;
        const tip = face === "long" ? place(s, depth + gap, z) : place(length + gap, s, z);
        const tail = face === "long" ? place(s, depth + gap + reach, z) : place(length + gap + reach, s, z);
        this.arrow(tail, tip, fade(FORCE, a), 1.5, 0.78);
      }
    }
  }

  private drawFloorForces(u: Floors, labels: Label[]): void {
    const a = this.layerNow.floorForces;
    const { face, offset } = this.wind;
    for (const [level, z, i] of [["second", levels.second, 0], ["roof", levels.roof, 3]] as const) {
      const force = Math.hypot(this.loads[i], this.loads[i + 1]);
      if (force < 1) continue;
      const reach = 1.2 + force / 32e3;
      const x = face === "long" ? centre.x + offset : length;
      const y = face === "long" ? depth : centre.y + offset;
      const [dx, dy] = pointMotion(u, level, x, y);
      const base = [x + MAGNIFY * dx, y + MAGNIFY * dy] as const;
      const tip = face === "long" ? place(base[0], base[1] + 0.3, z - 0.15) : place(base[0] + 0.3, base[1], z - 0.15);
      const tail = face === "long" ? place(base[0], base[1] + 0.3 + reach, z - 0.15) : place(base[0] + 0.3 + reach, base[1], z - 0.15);
      this.arrow(tail, tip, fade(FORCE, a), 4, 1.15);
      labels.push({ text: `${(force / 1e3).toFixed(1)} kN`, at: tail, className: "force", dy: 14, alpha: a });
    }
  }

  private drawMoments(states: readonly ColumnState[], u: Floors): void {
    const a = this.layerNow.moments;
    const alongY = this.wind.face === "long";
    const scale = 2 / 40e3;
    const color = fade(NAVY, 0.24 * a);
    for (const state of states) {
      const path = columnPath(state, u, MAGNIFY, STEPS);
      const [m0, m1, m2] = alongY ? state.momentsY : state.momentsX;
      const at = (i: number, upper: boolean) => (upper ? mix(m2, 0, (i - STEPS) / STEPS) : mix(m0, m1, i / STEPS)) * scale;
      const shift = (p: Vec3, m: number): Vec3 => (alongY ? [p[0], p[1] - m, p[2]] : [p[0] + m, p[1], p[2]]);
      for (let i = 1; i <= STEPS * 2; i++) {
        const upper = i > STEPS;
        const p = path[i - 1];
        const q = path[i];
        const sp = shift(p, at(i - 1, upper));
        const sq = shift(q, at(i, upper));
        this.buffers.glass.quad(p, q, sq, sp, color);
        this.buffers.markLines.add(sp, sq, fade(NAVY, 0.9 * a), 1.2 * this.dpr);
        if (i === STEPS + 1) this.buffers.markLines.add(shift(p, at(STEPS, false)), sp, fade(NAVY, 0.9 * a), 1.2 * this.dpr);
      }
    }
  }

  private drawBases(states: readonly ColumnState[], labels: Label[]): void {
    const a = this.layerNow.bases * (this.trace ? Math.max(0, (this.run - 0.85) / 0.15) : 1);
    if (a < 0.01) return;
    const most = Math.max(...states.map((s) => Math.hypot(...s.base)), 1);
    for (const state of states) {
      const force = Math.hypot(...state.base);
      if (force < 50) continue;
      const reach = 0.8 + (force / most) * 1.7;
      const e = [state.base[0] / force, state.base[1] / force];
      const start = 0.35;
      const tip = place(state.x + e[0] * (start + reach), state.y + e[1] * (start + reach), 0.05);
      this.arrow(place(state.x + e[0] * start, state.y + e[1] * start, 0.05), tip, fade(FORCE, a), 2.6, 0.7);
      if (this.rect.w > 460) labels.push({ text: this.trace ? (-state.base[1] / 1e3).toFixed(1).replace("-", "−") : (Math.abs(state.base[this.wind.face === "long" ? 1 : 0]) / 1e3).toFixed(1), at: place(state.x, state.y, 0), className: "reaction", dx: 0, dy: 13, alpha: a });
    }
  }

  /** The wall, the push on it, and the force running down to the ground. Line width is force. */
  private drawTrace(path: LoadPath, states: readonly ColumnState[], u: Floors, labels: Label[]): void {
    const { glass, markLines, over, overLines } = this.buffers;
    const at = (x: number, z: number) => wallPoint(x, z, u, MAGNIFY);
    for (const [low, high] of [[levels.ground, levels.second], [levels.second, levels.roof]] as const) {
      glass.quad(at(0, low), at(length, low), at(length, high), at(0, high), fade(SETTING, 0.17));
    }
    for (const z of [levels.ground, levels.second, levels.roof]) markLines.add(at(0, z), at(length, z), SETTING, this.dpr);
    for (const x of [0, length]) for (const [a, b] of [[levels.ground, levels.second], [levels.second, levels.roof]] as const) markLines.add(at(x, a), at(x, b), SETTING, this.dpr);

    const perNewton = ((this.rect.w > 460 ? 24 : 15) / path.force) * this.dpr;
    const segments = traceSegments(path, states, u, MAGNIFY);
    const front = this.run * Math.max(...segments.map((s) => s.from + s.length));
    for (const { a, b, force, from, length: run } of segments) {
      if (from >= front) continue;
      const t = run > 0 ? Math.min(1, (front - from) / run) : 1;
      const end: Vec3 = [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
      overLines.add(a, end, force < 0 ? AGAINST : FORCE, Math.max(1 * this.dpr, Math.abs(force) * perNewton));
    }
    const { tail, tip } = pressArrow(path, u, MAGNIFY);
    this.arrow(tail, tip, FORCE, 6, 1.5, over, overLines);
    labels.push({ text: `${Math.round(path.force / 1e3)} kN`, at: tail, className: "force", dy: 18 });
  }

  private pullEnds(u: Floors): { from: Vec3; to: Vec3 } {
    const p = this.pull!;
    const [dx, dy] = pointMotion(u, p.level, p.x, p.y);
    const z = levels[p.level] - 0.13;
    const from = place(p.x + MAGNIFY * dx, p.y + MAGNIFY * dy, z);
    const reach = 0.00002;
    return { from, to: [from[0] + p.fx * reach, from[1] - p.fy * reach, z] };
  }

  private drawPull(u: Floors, labels: Label[]): void {
    const p = this.pull!;
    const force = Math.hypot(p.fx, p.fy);
    if (force < 500) return;
    const { from, to } = this.pullEnds(u);
    this.arrow(from, to, FORCE, 3.5, 1.1);
    const [ax, ay] = this.project(from);
    const [bx, by] = this.project(to);
    const L = Math.hypot(bx - ax, by - ay) || 1;
    labels.push({ text: `${Math.round(force / 1e3)} kN`, at: to, className: "force", dx: ((bx - ax) / L) * 34, dy: ((by - ay) / L) * 20 });
  }

  private placeLabels(labels: readonly Label[], width: number, height: number): void {
    labels.forEach((label, i) => {
      let node = this.labels.get(i);
      if (!node) { node = document.createElement("span"); this.labels.set(i, node); this.labelLayer.append(node); }
      if (node.textContent !== label.text) node.textContent = label.text;
      if (node.className !== label.className) node.className = label.className;
      const [x, y] = this.project(label.at);
      const px = x + (label.dx ?? 0);
      const py = y + (label.dy ?? 0);
      const shown = px > -40 && py > -40 && px < width + 40 && py < height + 40;
      node.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) translate(-50%, -50%)`;
      node.style.opacity = shown ? String(label.alpha ?? 1) : "0";
    });
    for (const [i, node] of this.labels) if (i >= labels.length) node.style.opacity = "0";
  }

  // Pulling and turning -------------------------------------------------

  /** The nearest grabbable point: anywhere along the floor and roof edges and grid lines. */
  private grabPoint(px: number, py: number, reach: number): Pull | null {
    let best: Pull | null = null;
    let nearest = reach;
    const u = this.sway.u as unknown as Floors;
    for (const level of ["roof", "second"] as const) {
      if (levels[level] > this.pose.cutZ) continue;
      for (let i = 0; i <= 16; i++) for (let j = 0; j <= 8; j++) {
        const x = (i / 16) * length;
        const y = (j / 8) * depth;
        const [dx, dy] = pointMotion(u, level, x, y);
        const [sx, sy] = this.project(place(x + MAGNIFY * dx, y + MAGNIFY * dy, levels[level]));
        const d = Math.hypot(sx - px, sy - py);
        if (d < nearest) { nearest = d; best = { level, x, y, fx: 0, fy: 0 }; }
      }
    }
    return best;
  }

  private report(): void {
    const force = this.pull ? Math.hypot(this.pull.fx, this.pull.fy) : 0;
    let roof = 0;
    if (this.pull) {
      const [dx, dy] = pointMotion(settle(this.total()), this.pull.level, this.pull.x, this.pull.y);
      roof = Math.hypot(dx, dy);
    }
    this.onPull({ force, roof, held: Boolean(this.pull) });
  }

  private listen(): void {
    const { canvas } = this;
    let start: { x: number; y: number; az: number; el: number } | null = null;
    const where = (event: PointerEvent) => { const r = canvas.getBoundingClientRect(); return [event.clientX - r.left, event.clientY - r.top] as const; };
    const canGrab = () => this.pose.el < 60 && !this.trace;
    /** The spot on the wall under the pointer, or null. */
    const spot = (x: number, y: number) => {
      const { basis: b, target, scale, ox, oy } = this.view;
      return wallSpot((x - ox) / scale + dot(target, b.right), (oy - y) / scale + dot(target, b.up), b, this.sway.u as unknown as Floors, MAGNIFY);
    };
    const pressAt = (x: number, y: number) => { const at = spot(x, y); this.onPress(Math.min(length, Math.max(0, at.x)), Math.min(levels.roof, Math.max(0, at.z))); };
    const onWall = (x: number, y: number) => { const at = spot(x, y); return at.x > -0.6 && at.x < length + 0.6 && at.z > -0.5 && at.z < levels.roof + 0.5; };

    canvas.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      const [x, y] = where(event);
      const grabbed = canGrab() ? this.grabPoint(x, y, event.pointerType === "mouse" ? 42 : 64) : null;
      start = { x: event.clientX, y: event.clientY, az: this.turn.az, el: this.turn.el };
      if (this.trace && onWall(x, y)) { this.pressing = true; pressAt(x, y); this.follow(); }
      else if (grabbed) this.pull = grabbed;
      else this.turning = true;
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add("is-held");
      this.wake();
    });
    canvas.addEventListener("pointermove", (event) => {
      if (!start) {
        if (event.pointerType === "mouse") canvas.classList.toggle(this.trace ? "can-press" : "can-grab", this.trace ? onWall(...where(event)) : canGrab() && this.grabPoint(...where(event), 42) !== null);
        return;
      }
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (this.pressing) pressAt(...where(event));
      else if (this.pull) {
        // Turn the drag on screen into a direction on the floor.
        const { right, up } = this.view.basis;
        const det = right[0] * up[1] - right[1] * up[0];
        let wx: number;
        let wy: number;
        if (Math.abs(det) > 0.2) {
          wx = (dx * up[1] + dy * right[1]) / det;
          wy = (-dy * right[0] - dx * up[0]) / det;
        } else { wx = dx * right[0]; wy = dx * right[1]; }
        const angle = Math.hypot(wx, wy) || 1;
        const force = Math.min(1, Math.hypot(dx, dy) / PULL_PIXELS) * MAX_PULL;
        this.pull.fx = (wx / angle) * force;
        this.pull.fy = (-wy / angle) * force;
        this.report();
      } else {
        const az = start.az - dx * 0.25;
        // Keep the wall in front.
        this.turn = { az: this.trace ? Math.max(-55 - this.pose.az, Math.min(62 - this.pose.az, az)) : az, el: Math.max(-this.pose.el, Math.min(80 - this.pose.el, start.el + dy * 0.2)) };
      }
      this.wake();
    });
    const release = () => {
      if (!start) return;
      start = null;
      this.pull = null;
      this.turning = false;
      this.pressing = false;
      canvas.classList.remove("is-held");
      this.report();
      this.wake();
    };
    canvas.addEventListener("pointerup", release);
    canvas.addEventListener("pointercancel", release);
  }
}
