"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import {
  b4MidspanNode,
  beamSchedule,
  columnMark,
  formatSize,
  grid,
  gridlineCFrame,
  labelMatchesSchedule,
  levels,
  scheduled,
  secondFloorLabels,
  type PlanLabel,
} from "../data/cedar-annex";
import { withBasePath } from "../data/site";
import { deflectedShape, solveFrame, type Point } from "../lib/frame";
import { useElementWidth } from "./use-element-width";
import "./cedar-annex.css";

const xs = grid.numbers.map((_, i) => i * grid.numberSpacing);
const planWidth = xs.at(-1)!;
const planDepth = (grid.letters.length - 1) * grid.letterSpacing;
/** Letter A is at the top of the plan, as on S-101. */
const letterY = (letter: string) => grid.letters.indexOf(letter as (typeof grid.letters)[number]) * grid.letterSpacing;
const view = { x: -2.6, y: -2.6, w: planWidth + 4.4, h: planDepth + 4.4 };
const mismatchCount = secondFloorLabels.filter((label) => !labelMatchesSchedule(label)).length;

function position(gridRef: string) {
  return { x: xs[grid.numbers.indexOf(gridRef[0] as (typeof grid.numbers)[number])], y: letterY(gridRef[1]) };
}

/** Revision cloud: a row of arcs around a rectangle, as drawn by hand on a marked-up sheet. */
function cloudPath(x: number, y: number, w: number, h: number, r: number): string {
  const corners = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  let path = `M ${x} ${y}`;
  corners.forEach(([x0, y0], i) => {
    const [x1, y1] = corners[(i + 1) % 4];
    const length = Math.hypot(x1 - x0, y1 - y0);
    const count = Math.max(2, Math.round(length / (2 * r)));
    for (let k = 1; k <= count; k++) {
      const px = x0 + ((x1 - x0) * k) / count;
      const py = y0 + ((y1 - y0) * k) / count;
      path += ` A ${length / count / 2} ${length / count / 2} 0 0 1 ${px.toFixed(3)} ${py.toFixed(3)}`;
    }
  });
  return `${path} Z`;
}

// What the mismatch would mean: the same 100 kN push down at B4's midspan, on each B4 depth.
const MIDSPAN_PUSH = 100e3;
const MAGNIFY = 250;
const consequences = ([600, 450] as const).map((depth) => {
  const model = gridlineCFrame({ b4Depth: depth, splitB4: true });
  const result = solveFrame(model, [{ node: b4MidspanNode, fy: -MIDSPAN_PUSH }]);
  return { depth, model, result, sag: -result.displacements.get(b4MidspanNode)![1] };
});
const sagRatio = consequences[1].sag / consequences[0].sag;
const depthCubed = (450 / 600) ** 3;

function Consequence() {
  const x0 = xs[2] - 1.6;
  const x1 = xs[3] + 1.6;
  const mid = (xs[2] + xs[3]) / 2;
  const y = (point: Point) => -point.y;
  return (
    <figure className="consequence">
      <svg viewBox={`${x0} ${-(levels.second + 1.6)} ${x1 - x0} 3.9`} role="img" aria-label={`B4 between columns on grids 3 and 4, pushed down at midspan by 100 kN. The 600 mm deep beam sags ${(consequences[0].sag * 1000).toFixed(1)} mm. The 450 mm deep beam sags ${(consequences[1].sag * 1000).toFixed(1)} mm.`}>
        <g className="consequence-undeformed">
          {consequences[0].model.members.filter((member) => member.kind === "frame").map((member) => {
            const points = deflectedShape(consequences[0].model, consequences[0].result, member, 0, 1);
            return <line key={member.id} x1={points[0].x} y1={y(points[0])} x2={points[1].x} y2={y(points[1])} vectorEffect="non-scaling-stroke" />;
          })}
        </g>
        {consequences.map(({ depth, model, result }) => (
          <g key={depth} className={depth === 600 ? "consequence-drawn" : "consequence-scheduled"}>
            {/* Columns and neighbouring beams barely differ between the two cases, so they are drawn once. */}
            {model.members.filter((member) => member.kind === "frame" && (depth === 600 || member.id.startsWith("B4"))).map((member) => (
              <polyline key={member.id} points={deflectedShape(model, result, member, MAGNIFY).map((point) => `${point.x},${y(point)}`).join(" ")} vectorEffect="non-scaling-stroke" />
            ))}
          </g>
        ))}
        <g className="consequence-load">
          <line x1={mid} x2={mid} y1={-(levels.second + 1.4)} y2={-(levels.second + 0.45)} vectorEffect="non-scaling-stroke" />
          <polygon points={`${mid},${-(levels.second + 0.15)} ${mid - 0.3},${-(levels.second + 0.7)} ${mid + 0.3},${-(levels.second + 0.7)}`} />
        </g>
      </svg>
      <figcaption>
        <ul className="consequence-key">
          <li className="consequence-key-drawn"><span aria-hidden="true" />300 × 600, as drawn: sags {(consequences[0].sag * 1000).toFixed(1)} mm</li>
          <li className="consequence-key-scheduled"><span aria-hidden="true" />300 × 450, as scheduled: sags {(consequences[1].sag * 1000).toFixed(1)} mm</li>
        </ul>
        <p>
          The same 100 kN push down at midspan, in the grid line C frame. Movement drawn {MAGNIFY}× larger.
          A beam&apos;s stiffness goes with its depth cubed, and (450 ÷ 600)³ = {depthCubed.toFixed(2)}. The columns hold B4&apos;s ends,
          so in this frame the shallower beam sags {sagRatio.toFixed(1)}× as much, not {(1 / depthCubed).toFixed(1)}×.
        </p>
      </figcaption>
    </figure>
  );
}

export function MismatchHunt() {
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const [selected, setSelected] = useState<PlanLabel | null>(null);
  const [found, setFound] = useState<"searched" | "shown" | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pxPerM = useElementWidth(svgRef, 760) / view.w;
  // Never let label text fall below 9 px on screen.
  const font = (px: number) => Math.max(px, 9) / pxPerM;

  const choose = (label: PlanLabel) => {
    setSelected(label);
    setChecked((previous) => new Set(previous).add(label.id));
    if (!labelMatchesSchedule(label) && !found) setFound("searched");
  };
  const reveal = () => {
    const label = secondFloorLabels.find((candidate) => !labelMatchesSchedule(candidate))!;
    setSelected(label);
    setChecked((previous) => new Set(previous).add(label.id));
    setFound((previous) => previous ?? "shown");
    // On narrow screens the plan scrolls sideways: bring the clouded label into view.
    const scroller = scrollRef.current;
    if (scroller && scroller.scrollWidth > scroller.clientWidth) {
      const centre = (position(label.span[0]).x + position(label.span[1]).x) / 2;
      scroller.scrollLeft = ((centre - view.x) / view.w) * scroller.scrollWidth - scroller.clientWidth / 2;
    }
    resultRef.current?.focus();
  };
  const reset = () => { setChecked(new Set()); setSelected(null); setFound(null); };
  const onKey = (event: KeyboardEvent, label: PlanLabel) => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); choose(label); }
  };

  const row = selected ? scheduled(selected.mark) : null;
  const match = selected ? labelMatchesSchedule(selected) : true;

  return (
    <div className="hunt">
      <div className="hunt-sheets">
        <figure className="sheet hunt-plan">
          <div className="sheet-head">
            <p><strong>S-101</strong> · Second floor framing plan</p>
            <p className="sheet-count">Checked {checked.size} of {secondFloorLabels.length}</p>
          </div>
          <div className="plan-scroll" ref={scrollRef}>
          <svg ref={svgRef} role="group" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} aria-label="Second floor framing plan of Cedar Annex. Each beam label is a button.">
            <g className="plan-grid">
              {grid.numbers.map((number, i) => (
                <g key={number}>
                  <line x1={xs[i]} x2={xs[i]} y1={-1.1} y2={planDepth + 1} vectorEffect="non-scaling-stroke" />
                  <circle cx={xs[i]} cy={-1.7} r={font(11) * 0.95} vectorEffect="non-scaling-stroke" />
                  <text x={xs[i]} y={-1.7} fontSize={font(11)} textAnchor="middle" dominantBaseline="central">{number}</text>
                </g>
              ))}
              {grid.letters.map((letter) => (
                <g key={letter}>
                  <line x1={-1.1} x2={planWidth + 1} y1={letterY(letter)} y2={letterY(letter)} vectorEffect="non-scaling-stroke" />
                  <circle cx={-1.7} cy={letterY(letter)} r={font(11) * 0.95} vectorEffect="non-scaling-stroke" />
                  <text x={-1.7} y={letterY(letter)} fontSize={font(11)} textAnchor="middle" dominantBaseline="central">{letter}</text>
                </g>
              ))}
            </g>

            {secondFloorLabels.map((label) => {
              const a = position(label.span[0]);
              const b = position(label.span[1]);
              const horizontal = label.direction === "horizontal";
              const text = `${label.mark} (${label.width}x${label.depth})`;
              const isSelected = selected?.id === label.id;
              const isMismatch = found !== null && !labelMatchesSchedule(label);
              const state = isMismatch ? "is-mismatch" : checked.has(label.id) ? "is-checked" : "";
              const cx = (a.x + b.x) / 2;
              const cy = (a.y + b.y) / 2;
              const textWidth = text.length * font(10) * 0.56;
              const offset = font(10) * 0.9;
              return (
                <g
                  key={label.id}
                  className={`plan-beam ${state}${isSelected ? " is-selected" : ""}`}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-label={`${label.mark} between grids ${label.span[0]} and ${label.span[1]}, labelled ${label.width} by ${label.depth}${checked.has(label.id) ? ", checked" : ""}`}
                  onClick={() => choose(label)}
                  onKeyDown={(event) => onKey(event, label)}
                >
                  <rect
                    className="plan-hit"
                    x={horizontal ? a.x + 1.3 : a.x - 1.3}
                    y={horizontal ? a.y - 1.3 : a.y + 1.1}
                    width={horizontal ? b.x - a.x - 2.6 : 2.6}
                    height={horizontal ? 2.6 : b.y - a.y - 2.2}
                    rx={0.2}
                  />
                  {horizontal ? (
                    <>
                      <line className="plan-beam-line" x1={a.x + 0.4} x2={b.x - 0.4} y1={a.y - 0.12} y2={a.y - 0.12} vectorEffect="non-scaling-stroke" />
                      <line className="plan-beam-line" x1={a.x + 0.4} x2={b.x - 0.4} y1={a.y + 0.12} y2={a.y + 0.12} vectorEffect="non-scaling-stroke" />
                      <text x={cx} y={cy - offset} fontSize={font(10)} textAnchor="middle">{text}</text>
                      {isMismatch && <path className="plan-cloud" d={cloudPath(cx - textWidth / 2 - 0.5, cy - offset - font(10) - 0.35, textWidth + 1, font(10) + 0.75, 0.35)} vectorEffect="non-scaling-stroke" />}
                    </>
                  ) : (
                    <>
                      <line className="plan-beam-line" x1={a.x - 0.12} x2={a.x - 0.12} y1={a.y + 0.4} y2={b.y - 0.4} vectorEffect="non-scaling-stroke" />
                      <line className="plan-beam-line" x1={a.x + 0.12} x2={a.x + 0.12} y1={a.y + 0.4} y2={b.y - 0.4} vectorEffect="non-scaling-stroke" />
                      <text x={cx - 0.32} y={cy} fontSize={font(10)} textAnchor="middle" transform={`rotate(-90 ${cx - 0.32} ${cy})`}>{text}</text>
                    </>
                  )}
                </g>
              );
            })}

            <g className="plan-columns">
              {grid.numbers.flatMap((number, i) => grid.letters.map((letter) => (
                <g key={`${number}${letter}`}>
                  <rect x={xs[i] - 0.28} y={letterY(letter) - 0.28} width={0.56} height={0.56} vectorEffect="non-scaling-stroke" />
                  <text x={xs[i] + 0.45} y={letterY(letter) + 0.5 + font(8.5)} fontSize={font(8.5)}>{columnMark(number, letter)}</text>
                </g>
              )))}
            </g>
          </svg>
          </div>
          <p className="plan-scroll-hint">Scroll sideways to see the whole plan.</p>
        </figure>

        <div className="hunt-side">
        <figure className="sheet hunt-schedule">
          <div className="sheet-head"><p><strong>S-501</strong> · Schedules</p></div>
          <table>
            <caption>Beam schedule</caption>
            <thead><tr><th scope="col">Mark</th><th scope="col">Size</th><th scope="col">Top bars</th><th scope="col">Bottom bars</th></tr></thead>
            <tbody>
              {beamSchedule.map((beam) => (
                <tr key={beam.mark} className={selected?.mark === beam.mark ? (match ? "is-selected" : "is-mismatch") : undefined}>
                  <th scope="row">{beam.mark}</th>
                  <td>{beam.width}X{beam.depth}</td>
                  <td>{beam.top}</td>
                  <td>{beam.bottom}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="schedule-note">All dimensions in millimetres. Sizes are width × depth.</p>
        </figure>

      <div className={`hunt-result${found ? " is-found" : ""}`} ref={resultRef} tabIndex={-1} aria-live="polite">
        {!selected && (
          <p className="hunt-prompt">
            {mismatchCount === 1 ? "One beam label" : `${mismatchCount} beam labels`} on this plan {mismatchCount === 1 ? "disagrees" : "disagree"} with
            the schedule. Tap a beam on the plan to compare its label with S-501.
          </p>
        )}
        {selected && row && (
          <div className="hunt-compare">
            <p className="hunt-compare-title">{match ? `${selected.mark} matches` : `${selected.mark}: the plan and the schedule disagree`}</p>
            <div className={`compare-pair${match ? "" : " is-mismatch"}`}>
              <div><span>On the plan</span><strong>{formatSize(selected)}</strong></div>
              <div className="compare-sign" aria-hidden="true">{match ? "=" : "≠"}</div>
              <div><span>In the schedule</span><strong>{formatSize(row)}</strong></div>
            </div>
          </div>
        )}
        <div className="hunt-actions">
          {!found && <button type="button" className="button button-secondary" onClick={reveal}>Show me</button>}
          {(checked.size > 0 || found) && <button type="button" className="text-link" onClick={reset}>Start over</button>}
        </div>
      </div>
        </div>
      </div>

        {found && (
          <div className="hunt-found">
            <p className="hunt-found-lead">
              {found === "searched"
                ? `Found in ${checked.size} ${checked.size === 1 ? "check" : "checks"}.`
                : "Here it is."}{" "}
              They can&apos;t both be right, and the drawings don&apos;t say which one governs. Someone has to ask.
            </p>
            <p>
              My prototype, <a href={withBasePath("/projects/structural-drawing-intelligence/")}>Structural Drawing Intelligence (SDI)</a>, asks that
              question at the desk. It reads the PDF set, compares the size labels it can read with their schedules, and flags this one with both
              sources side by side. The engineer decides.
            </p>
            <Consequence />
          </div>
        )}
    </div>
  );
}
