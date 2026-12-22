/** The wind article: the building you can press, and five flat drawings you can drag. */
import { settle } from "../../lib/building";
import { followPush, bracedFrame, bayBeamDepth, stiffFrame } from "../../lib/wind";
import { bendFigure, foldFigure, heightOf, kN, planFigure, speedFigure, tallFigure, wallFigure, type Drawing, type FigureName } from "../../lib/wind-figures";
import { bendWords, floorWords, planWords, pressStart, pressWords, speedWords, tallReadings, tallWords, type Words } from "../../lib/wind-words";
import { phonePress, press, Scene } from "./scene";

const find = <T extends Element = HTMLElement>(selector: string, from: ParentNode = document) => from.querySelector<T>(selector)!;
const all = <T extends Element = HTMLElement>(selector: string, from: ParentNode = document) => [...from.querySelectorAll<T>(selector)];
const fill = (input: HTMLInputElement) => input.style.setProperty("--at", `${((Number(input.value) - Number(input.min)) / (Number(input.max) - Number(input.min))) * 100}%`);
all<HTMLInputElement>('input[type="range"]').forEach(fill);

// Press on the wall -----------------------------------------------------------------------
{
  const root = find("[data-press]");
  const canvas = find<HTMLCanvasElement>("[data-canvas]", root);
  const area = find(".press-area", root);
  const inputs = { x: find<HTMLInputElement>("[data-press-x]"), z: find<HTMLInputElement>("[data-press-z]") };
  const words = find("[data-press-words]");
  const phone = window.matchMedia("(max-width: 820px)");
  const scene = Scene.create(canvas, find("[data-labels]", root));
  let at: { x: number; z: number } = { ...pressStart };

  const update = (from?: "slider") => {
    const path = followPush(at.x, at.z);
    words.textContent = pressWords(path);
    for (const key of ["x", "z"] as const) {
      if (from !== "slider") inputs[key].value = String(at[key]);
      fill(inputs[key]);
      find(`[data-press-${key}-out]`).textContent = `${at[key].toFixed(1)} m`;
      inputs[key].setAttribute("aria-valuetext", `${at[key].toFixed(1)} meters`);
    }
    if (!scene) return;
    scene.trace = path;
    scene.setLoads(path.loads);
  };
  for (const key of ["x", "z"] as const) inputs[key].addEventListener("input", () => { at = { ...at, [key]: Number(inputs[key].value) }; update("slider"); });

  if (scene) {
    const place = () => {
      const pose = phone.matches ? phonePress : press;
      scene.show(pose, pose, 1, { x: area.offsetLeft, y: area.offsetTop, w: area.offsetWidth, h: area.offsetHeight });
    };
    scene.onPress = (x, z) => { find(".press-hint", root).classList.add("is-away"); at = { x, z }; update(); };
    new ResizeObserver(place).observe(root);
    phone.addEventListener("change", place);
    scene.stand(settle(followPush(at.x, at.z).loads));
    update();
    place();
    root.classList.add("is-live");
  } else update();
}

// Flat drawings ---------------------------------------------------------------------------
const figures: Record<FigureName, { draw: (value: number, w: number) => Drawing; say: (value: number) => Words; also?: (value: number) => void }> = {
  speed: { draw: speedFigure, say: speedWords },
  wall: { draw: wallFigure, say: floorWords },
  plan: { draw: planFigure, say: planWords },
  bend: { draw: bendFigure, say: bendWords },
  tall: { draw: tallFigure, say: tallWords, also: (value) => tallReadings(value).forEach((r, i) => { find(`[data-reading="${i}"]`).textContent = r.value; }) },
};
for (const holder of all("[data-drawing]")) {
  const name = holder.dataset.drawing as FigureName;
  const { draw, say, also } = figures[name];
  const input = find<HTMLInputElement>(`[data-for="${name}"]`);
  const output = find("output", input.parentElement!);
  const words = find(`[data-words="${name}"]`);
  const [svg, spare] = all<SVGSVGElement>("svg", holder);
  spare.remove();
  svg.classList.remove("on-desk");
  let drawing: Drawing;

  const render = () => {
    const w = holder.clientWidth;
    if (!w) return;
    const h = heightOf(name, w);
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.style.height = `${h}px`;
    const value = Number(input.value);
    drawing = draw(value, w);
    svg.innerHTML = drawing.markup;
    if (held) find("g.handle", svg).classList.add("is-held");
    const said = say(value);
    if (output.textContent !== said.value) output.textContent = said.value;
    if (words.textContent !== said.text) words.textContent = said.text;
    input.setAttribute("aria-valuetext", said.value);
    fill(input);
    also?.(value);
  };

  // The handle keeps its distance from the pointer, so it never jumps when it's picked up.
  let held: { id: number; shift: number } | null = null;
  const valueAt = (event: PointerEvent) => { const r = svg.getBoundingClientRect(); return drawing.read(event.clientX - r.left, event.clientY - r.top); };
  svg.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !(event.target as Element).closest(".handle")) return;
    held = { id: event.pointerId, shift: Number(input.value) - valueAt(event) };
    svg.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  svg.addEventListener("pointermove", (event) => {
    if (held?.id !== event.pointerId) return;
    input.value = String(valueAt(event) + held.shift);
    render();
  });
  for (const end of ["pointerup", "pointercancel"] as const) svg.addEventListener(end, () => { held = null; find("g.handle", svg).classList.remove("is-held"); });
  input.addEventListener("input", render);
  new ResizeObserver(render).observe(holder);
  render();
}

// Three ways to stand up --------------------------------------------------------------------
{
  const input = find<HTMLInputElement>("[data-push]");
  const mm = (v: number) => `${(v * 1e3).toFixed(1)} mm`;
  input.addEventListener("input", () => {
    const push = Number(input.value) * 1e3;
    fill(input);
    find("[data-push-out]").textContent = `${kN(push, 0)} kN`;
    input.setAttribute("aria-valuetext", `${kN(push, 0)} kN`);
    for (const way of ["pinned", "stiff", "braced"] as const) find<SVGSVGElement>(`[data-way="${way}"]`).innerHTML = foldFigure(way, push);
    const say = (way: string, text: string) => { find(`[data-way-words="${way}"]`).textContent = text; };
    const braced = bracedFrame(push);
    say("pinned", push ? "Nothing stops it. It keeps falling." : "It stands, just.");
    say("stiff", `Moves ${mm(stiffFrame(bayBeamDepth, push).sway)}.`);
    say("braced", push ? `Moves ${mm(braced.sway)}. The bar pulls with ${kN(braced.force, 0)} kN.` : "Moves 0.0 mm.");
  });
}
