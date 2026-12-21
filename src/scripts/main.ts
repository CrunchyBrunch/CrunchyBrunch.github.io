/** Connects scrolling and the five stages to the live building. Every stage also works without the 3D view. */
import { grid, levels, secondFloorLabels } from "../../data/cedar-annex";
import { depth, length, pointMotion, settle, windForces, xs, ys, ZERO, type Face } from "../../lib/building";
import { sectionMarkup, THICKER } from "../../lib/section-drawing";
import { contact, dimensionNames, dimensions, open, rank, type Dimension } from "../../lib/sections";
import { reactions, type Entry } from "../../lib/transfer";
import { place, type Vec3 } from "../../lib/view";
import { phoneHero, poses, Scene, type Pose, type StageName, type WindState } from "./scene";

const root = document.querySelector<HTMLElement>("[data-building]")!;
const find = <T extends Element = HTMLElement>(selector: string, from: ParentNode = root) => from.querySelector<T>(selector)!;
const all = <T extends Element = HTMLElement>(selector: string, from: ParentNode = root) => [...from.querySelectorAll<T>(selector)];
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
const phone = window.matchMedia("(max-width: 820px)");

const stand = find(".stand");
const canvas = find<HTMLCanvasElement>("[data-canvas]");
const scene = Scene.create(canvas, find("[data-labels]"));

// Sliders show how far along they are.
const fill = (input: HTMLInputElement) => input.style.setProperty("--at", `${((Number(input.value) - Number(input.min)) / (Number(input.max) - Number(input.min))) * 100}%`);
const ranges = all<HTMLInputElement>('input[type="range"]');
root.addEventListener("input", () => ranges.forEach(fill));

// Shared choices ---------------------------------------------------------
const wind: WindState = { face: "long", pressure: 1000, offset: 0 };
type PathStep = "wall" | "floors" | "frames" | "ground";
let step: PathStep = "wall";
let released = false;
let stage: StageName = "hero";

const loadsFor = (name: StageName) => {
  if (name === "criteria") return windForces({ ...wind, offset: 0 }).loads;
  if (name === "load") return released ? ZERO : windForces(wind).loads;
  if (name === "draw") return windForces({ pressure: wind.pressure, face: "short" }).loads;
  return ZERO;
};

function refresh(): void {
  if (!scene) return;
  scene.wind = stage === "draw" ? { face: "short", pressure: wind.pressure, offset: 0 } : stage === "criteria" ? { ...wind, offset: 0 } : { ...wind };
  scene.marked = stage === "measure" ? "4C-5C" : null;
  scene.wrong = stage === "check" && check.found ? "3C-4C" : null;
  scene.layers = stage === "load"
    ? released
      ? { wall: 0, floorForces: 0, moments: 0, bases: 0 }
      : {
          wall: step === "wall" ? 1 : step === "floors" ? 0.16 : 0,
          floorForces: step === "floors" || step === "frames" ? 1 : 0,
          moments: step === "frames" ? 1 : step === "ground" ? 0.35 : 0,
          bases: step === "ground" ? 1 : 0,
        }
    : {};
  scene.setLoads(loadsFor(stage));
}

// Scrolling --------------------------------------------------------------
const sections = all("[data-stage]");
const links = all<HTMLAnchorElement>("[data-stage-link]");
const nav = find(".stage-nav");
const note = find("[data-pull-note]");
const regions = { hero: find(".region-hero"), stage: find(".region-stage") };
const smooth = (t: number) => t * t * (3 - 2 * t);
let hintUsed = false;

function follow(): void {
  const view = window.innerHeight;
  let index = 0;
  let t = 1;
  for (let i = 1; i < sections.length; i++) {
    const top = sections[i].getBoundingClientRect().top;
    // A stage turns the building as its text comes up the screen, and is set before you read it.
    const line = phone.matches ? stand.clientHeight + (view - stand.clientHeight) * 0.75 : view * 0.8;
    const p = Math.min(1, Math.max(0, (line - top) / (view * 0.5)));
    if (p <= 0) break;
    index = i;
    t = p;
  }
  const name = sections[index].dataset.stage as StageName;
  const before = sections[Math.max(0, index - 1)].dataset.stage as StageName;
  const next = t > 0.5 ? name : before;
  if (next !== stage) { stage = next; refresh(); }

  root.classList.toggle("is-growing", window.scrollY > 24 && !phone.matches);
  nav.classList.toggle("is-on", stage !== "hero");
  note.classList.toggle("is-away", stage !== "hero" || (hintUsed && !note.classList.contains("is-reading")));
  for (const link of links) {
    if (link.dataset.stageLink === stage) link.setAttribute("aria-current", "step");
    else link.removeAttribute("aria-current");
  }
  const eased = reduced.matches ? Math.round(t) : smooth(t);
  for (const sheet of all("[data-sheet]")) sheet.classList.toggle("is-on", sheet.dataset.sheet === stage && (sheet.dataset.sheet === name ? eased > 0.97 : false) && standIsSet());

  if (!scene) return;
  const hero = box(regions.hero);
  const other = box(regions.stage);
  const k = index === 0 ? 0 : index === 1 ? eased : 1;
  const rect = { x: hero.x + (other.x - hero.x) * k, y: hero.y + (other.y - hero.y) * k, w: hero.w + (other.w - hero.w) * k, h: hero.h + (other.h - hero.h) * k };
  const pose = (which: StageName): Pose => (which === "hero" && phone.matches ? phoneHero : poses[which]);
  scene.show(pose(before), pose(name), index === 0 ? 1 : eased, rect);
}
const box = (el: HTMLElement) => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
const standIsSet = () => { const r = stand.getBoundingClientRect(); return r.top > -r.height * 0.6; };

// 1 Measure ---------------------------------------------------------------
(() => {
  const gap: Record<Dimension, number> = { ...open };
  const touched = new Set<Dimension>();
  const drawing = find<SVGSVGElement>("[data-section]");
  const inputs = new Map(all<HTMLInputElement>("[data-caliper]").map((input) => [input.dataset.caliper as Dimension, input]));
  const body = find("[data-shapes]");
  const rows = new Map(all("[data-shape]").map((row) => [row.dataset.shape!, row]));
  const result = find("[data-measure-result]");

  const update = () => {
    const measured: Partial<Record<Dimension, number>> = {};
    for (const key of dimensions) {
      if (gap[key] <= contact[key]) touched.add(key); else touched.delete(key);
      if (touched.has(key)) measured[key] = gap[key];
      find(`[data-reading="${key}"]`).textContent = touched.has(key) ? `${gap[key]} mm` : "open";
      inputs.get(key)!.value = String(gap[key]);
      inputs.get(key)!.setAttribute("aria-valuetext", touched.has(key) ? `${gap[key]} mm, touching` : `${gap[key]} mm, not touching yet`);
    }
    drawing.innerHTML = sectionMarkup(gap);
    inputs.forEach(fill);
    const matches = rank(measured);
    const some = touched.size > 0;
    matches.forEach((match, i) => {
      const row = rows.get(match.shape.name)!;
      row.classList.toggle("is-out", some && !match.fits);
      row.classList.toggle("is-best", touched.size === dimensions.length && i === 0);
      for (const cell of all("td", row)) cell.classList.toggle("is-miss", some && match.miss === cell.dataset.dim);
      if (some) body.append(row);
    });
    const left = matches.filter((match) => match.fits).length;
    const waiting = dimensions.filter((key) => !touched.has(key)).map((key) => dimensionNames[key].toLowerCase());
    result.textContent = !some ? "Close a caliper until it touches the steel."
      : waiting.length ? `${left} of ${matches.length} shapes still fit. Now try the ${waiting[0]}.`
      : `${matches[0].shape.name} is the closest. Paint adds about 1 mm, so nothing matches exactly. That is why the tool ranks shapes and leaves the call to the engineer.`;
  };
  const set = (key: Dimension, value: number) => {
    const grain = key === "flange" ? 0.5 : 1;
    gap[key] = Math.min(open[key], Math.max(contact[key], Math.round(value / grain) * grain));
    update();
  };
  for (const [key, input] of inputs) input.addEventListener("input", () => set(key, Number(input.value)));

  let held: { key: Dimension; x: number; y: number; from: number; scale: number } | null = null;
  drawing.addEventListener("pointerdown", (event) => {
    const key = (event.target as Element).closest<SVGElement>("[data-jaw]")?.dataset.jaw as Dimension | undefined;
    if (!key) return;
    held = { key, x: event.clientX, y: event.clientY, from: gap[key], scale: drawing.viewBox.baseVal.width / drawing.clientWidth / 0.75 };
    drawing.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  drawing.addEventListener("pointermove", (event) => {
    if (!held) return;
    const dx = (event.clientX - held.x) * held.scale;
    const dy = (event.clientY - held.y) * held.scale;
    set(held.key, held.from + (held.key === "depth" ? -dy : held.key === "width" ? dx : dy / THICKER));
  });
  for (const end of ["pointerup", "pointercancel"] as const) drawing.addEventListener(end, () => { held = null; });
  update();
})();

// 2 Criteria and 3 Load ---------------------------------------------------
const put = (name: string, text: string, how?: string) => {
  for (const node of all(`[data-out="${name}"]`)) {
    if (node.textContent === text) continue;
    node.textContent = text;
    const row = node.closest<HTMLElement>("[data-row]");
    if (row) { row.classList.remove("has-moved"); void row.offsetWidth; row.classList.add("has-moved"); }
  }
  const working = root.querySelector(`[data-how="${name}"]`);
  if (working && how) working.textContent = how;
};
const kN = (n: number) => `${(n / 1e3).toFixed(1)} kN`;
const pathText = find("[data-path-text]");
const release = find<HTMLButtonElement>("[data-release]");

function describe(): void {
  const w = windForces(wind);
  const p = (wind.pressure / 1000).toFixed(2);
  const across = w.width.toFixed(1);
  find("[data-pressure-out]").textContent = `${p} kPa`;
  put("width", `${across} m`);
  put("roof", kN(w.force.roof), `${p} × ${across} × ${w.heights.roof.toFixed(2)}`);
  put("second", kN(w.force.second), `${p} × ${across} × ${w.heights.second.toFixed(2)}`);
  put("ground", kN(w.force.ground), `${p} × ${across} × ${w.heights.ground.toFixed(2)}`);

  const u = settle(released ? ZERO : w.loads);
  const axis = wind.face === "long" ? 1 : 0;
  const move = (level: "roof" | "second", end: number) => {
    const point = wind.face === "long" ? [end * length, depth / 2] as const : [length / 2, end * depth] as const;
    return Math.abs(pointMotion(u, level, ...point)[axis]) * 1e3;
  };
  put("roof-move", `${move("roof", 0.5).toFixed(1)} mm`);
  put("second-move", `${move("second", 0.5).toFixed(1)} mm`);
  put("twist", `${Math.abs(move("roof", 1) - move("roof", 0)).toFixed(1)} mm`);
  const off = wind.offset;
  find("[data-offset-out]").textContent = off === 0 ? "Centered" : `${Math.abs(off).toFixed(1)} m off center`;
  pathText.textContent = released ? "No wind. The building rings, then stands still."
    : step === "wall" ? "The wind presses on the whole wall. Each arrow is a share of it."
    : step === "floors" ? `The wall leans on the floors: ${kN(w.force.second)} at the second floor and ${kN(w.force.roof)} at the roof.`
    : step === "frames" ? "The floors are stiff, so they push every frame together. The blue shapes show where the columns bend most."
    : `Fifteen columns hand it to the ground. Along the wind, their shares in kN add up to ${kN(w.floors)}, the same as the wind on the floors.`;
  release.textContent = released ? "Put the wind back" : "Let go of the building";
}

find<HTMLInputElement>("[data-pressure]").addEventListener("input", (event) => { wind.pressure = Number((event.target as HTMLInputElement).value); describe(); fillDraw(); refresh(); });
for (const input of all<HTMLInputElement>('input[name="face"]')) input.addEventListener("change", () => { wind.face = input.value as Face; clampOffset(); describe(); refresh(); });
for (const input of all<HTMLInputElement>('input[name="path"]')) input.addEventListener("change", () => { step = input.value as PathStep; released = false; describe(); refresh(); });
const offset = find<HTMLInputElement>("[data-offset]");
offset.addEventListener("input", () => { wind.offset = Number(offset.value); released = false; describe(); refresh(); });
release.addEventListener("click", () => { released = !released; describe(); refresh(); });
/** Past a sixth of the wall's width, part of the wall would be pulled instead of pushed. */
function clampOffset(): void {
  const most = wind.face === "long" ? 5 : 1.5;
  offset.min = String(-most);
  offset.max = String(most);
  wind.offset = Number(offset.value);
}

// 4 Draw -------------------------------------------------------------------
let entries: Entry[] = [];
const drawButtons = new Map(all<HTMLButtonElement>("[data-drawn]").map((button) => [button.dataset.drawn!, button]));
const drawResult = find("[data-draw-result]");
function fillDraw(): void {
  entries = reactions(wind.pressure);
  for (const entry of entries) {
    find(`[data-result="${entry.id}"]`).textContent = entry.result;
    const button = drawButtons.get(entry.id)!;
    find("b", button).textContent = entry.drawn;
    button.setAttribute("aria-label", `Drawing, grid ${entry.grid}, ${entry.kind} ${entry.drawn}`);
    button.className = "sheet-number";
    find(`[data-result="${entry.id}"]`).className = "";
  }
  drawResult.textContent = "Ten numbers were copied. Nine are right.";
  drawResult.classList.remove("is-wrong");
}
function pickNumber(id: string): void {
  const entry = entries.find((candidate) => candidate.id === id)!;
  const wrong = entry.drawn !== entry.result;
  for (const cell of all("[data-result]")) if (cell.className === "is-match") cell.className = "";
  find(`[data-result="${id}"]`).className = wrong ? "is-wrong" : "is-match";
  drawButtons.get(id)!.classList.add(wrong ? "is-wrong" : "is-checked");
  drawResult.classList.toggle("is-wrong", wrong);
  drawResult.textContent = wrong
    ? `That's it. The calculation says ${entry.result} and the drawing says ${entry.drawn}. Two digits swapped places.`
    : `Grid ${entry.grid}, ${entry.kind}: ${entry.drawn} on both. This one is right.`;
}
for (const [id, button] of drawButtons) button.addEventListener("click", () => pickNumber(id));
find("[data-draw-show]").addEventListener("click", () => { pickNumber(entries.find((entry) => entry.drawn !== entry.result)!.id); drawResult.focus({ preventScroll: true }); });

// 5 Check ------------------------------------------------------------------
const check = { seen: new Set<string>(), found: false };
const beamButtons = new Map(all<HTMLButtonElement>("[data-beam]").map((button) => [button.dataset.beam!, button]));
const checkResult = find("[data-check-result]");
function pickBeam(id: string, shown = false): void {
  const { beamMark, onPlan, inSchedule } = beamButtons.get(id)!.dataset as Record<string, string>;
  const wrong = onPlan !== inSchedule;
  check.seen.add(id);
  for (const row of all("[data-mark]")) row.className = row.dataset.mark === beamMark ? (wrong ? "is-wrong" : "is-match") : "";
  beamButtons.get(id)!.classList.add(wrong ? "is-wrong" : "is-checked");
  checkResult.classList.toggle("is-wrong", wrong);
  const count = `${check.seen.size} ${check.seen.size === 1 ? "check" : "checks"}`;
  checkResult.textContent = wrong
    ? `${shown ? "Here it is." : `Found in ${count}.`} The plan says ${beamMark} is ${onPlan}. The schedule says ${inSchedule}.`
    : `${beamMark} is ${onPlan} on both. It matches.`;
  if (wrong) { check.found = true; find("[data-check-found]").hidden = false; find("[data-check-show]").hidden = true; refresh(); }
}
for (const [id, button] of beamButtons) button.addEventListener("click", () => pickBeam(id));
find("[data-check-show]").addEventListener("click", () => { pickBeam("3C-4C", true); checkResult.focus({ preventScroll: true }); });

// Numbers and labels on the drawing ----------------------------------------
if (scene) {
  const beams = secondFloorLabels.map((label) => {
    const [a, b] = label.span.map((ref) => [xs[grid.numbers.indexOf(ref[0] as never)], ys[grid.letters.indexOf(ref[1] as never)]] as const);
    const flat = label.direction === "horizontal";
    return { button: beamButtons.get(label.id)!, at: place((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, levels.second), start: place(a[0], a[1], levels.second), flat };
  });
  const sheets = { draw: find('[data-sheet="draw"]'), check: find('[data-sheet="check"]') };
  scene.onFrame = (project: (p: Vec3) => readonly [number, number]) => {
    const frame = canvas.getBoundingClientRect();
    const small = phone.matches;
    if (sheets.draw.classList.contains("is-on")) {
      for (const [id, button] of drawButtons) {
        const [x, y] = project(place(xs[Number(id[0]) - 1], depth, 0));
        const row = id[1] === "V" ? 0 : 1;
        const w = small ? 62 : 74;
        const h = small ? 28 : 34;
        button.style.transform = `translate(${(frame.left + x - w / 2).toFixed(1)}px, ${(frame.top + y + 12 + row * h).toFixed(1)}px)`;
      }
    }
    if (sheets.check.classList.contains("is-on")) {
      // Labels need about 135 px of bay to sit on one line.
      const bay = project(place(xs[1], 0, 0))[0] - project(place(xs[0], 0, 0))[0];
      const compact = bay < 135;
      sheets.check.classList.toggle("is-compact", compact);
      const w = compact ? 42 : 116;
      const h = 26;
      const lift = 17;
      for (const { button, at, start, flat } of beams) {
        const [middle, y] = project(at);
        // In a narrow bay, labels start at the left to clear the ones on the next grid line.
        const x = compact && flat ? project(start)[0] + 5 + w / 2 : middle;
        button.style.transform = flat
          ? `translate(${(frame.left + x - w / 2).toFixed(1)}px, ${(frame.top + y - lift - h / 2).toFixed(1)}px)`
          : `translate(${(frame.left + x - lift - w / 2).toFixed(1)}px, ${(frame.top + y - h / 2).toFixed(1)}px) rotate(-90deg)`;
      }
    }
  };
  for (const sheet of Object.values(sheets)) sheet.addEventListener("focusin", () => {
    if (!sheet.classList.contains("is-on")) sheet.closest(".tool")!.scrollIntoView({ block: phone.matches ? "end" : "center", behavior: "instant" });
  });
  const hint = find("[data-pull-hint]");
  hint.textContent += " Grab it and pull.";
  scene.onPull = ({ force, roof, held }) => {
    hintUsed = true;
    if (held && force > 500) hint.textContent = `${Math.round(force / 1e3)} kN moves this point ${(roof * 1e3).toFixed(1)} mm. Drawn 150 times larger.`;
    else if (!held) hint.textContent = "Let go, and it sways about three times a second. Real time.";
    note.classList.add("is-reading");
  };
  root.classList.add("is-live");
}

let queued = false;
const queue = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; follow(); }); };
window.addEventListener("scroll", queue, { passive: true });
window.addEventListener("resize", queue);
clampOffset();
describe();
fillDraw();
ranges.forEach(fill);
refresh();
follow();

// One pull on arrival shows that the building gives and springs back.
if (scene && !reduced.matches && window.scrollY < 80) setTimeout(() => { if (stage === "hero" && !hintUsed) scene.tug(); }, 700);
