"use client";

import { useRef, useState, type PointerEvent } from "react";
import { columnMark, elevationLine, grid, gridlineCFrame, levels } from "../data/cedar-annex";
import { deflectedShape, momentDiagram, scaleResult, solveFrame, type Point } from "../lib/frame";
import { useElementWidth } from "./use-element-width";
import "./cedar-annex.css";

const MAX_KN = 150;
const INITIAL_KN = 100;
const MAGNIFY = 100;
/** Moment diagrams: 100 kN·m is drawn 1.4 m long. */
const MOMENT_SCALE = 1.4 / 100e3;

// The model is linear, so one solution per push direction (for 1 kN) covers every load.
const model = gridlineCFrame({ b4Depth: 600 });
const perKnFromLeft = solveFrame(model, [{ node: "1-roof", fx: 1e3 }]);
const perKnFromRight = solveFrame(model, [{ node: "5-roof", fx: -1e3 }]);
/** Roof movement per kN at the pushed column line, for each direction. */
const roofPerKn = {
  left: perKnFromLeft.displacements.get("1-roof")![0],
  right: -perKnFromRight.displacements.get("5-roof")![0],
};
/** Share of the roof's movement that happens in the top storey. Constant for each direction, because the model is linear. */
const upperShare = {
  left: 1 - perKnFromLeft.displacements.get("1-second")![0] / roofPerKn.left,
  right: 1 - -perKnFromRight.displacements.get("5-second")![0] / roofPerKn.right,
};

const xs = grid.numbers.map((_, i) => i * grid.numberSpacing);
const width = xs.at(-1)!;
/** Level datums sit to the right of where a push from the right draws its arrow. */
const datumX = width + 5.2;
/** Below this width the drawing drops its level datums and member tags. */
const COMPACT_PX = 560;

/** Model coordinates (y up) to SVG coordinates (y down). */
const svgPoint = ({ x, y }: Point) => `${x.toFixed(4)},${(-y).toFixed(4)}`;
const polyline = (points: readonly Point[]) => points.map(svgPoint).join(" ");

const memberLabel = (id: string) => id.split("-")[0];

export function FrameLab() {
  const [kn, setKn] = useState(INITIAL_KN);
  const [moments, setMoments] = useState(false);
  const [touched, setTouched] = useState(false);
  const [dragging, setDragging] = useState(false);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; kn: number } | null>(null);
  const pixelWidth = useElementWidth(svgRef, 1100);
  const compact = pixelWidth < COMPACT_PX;
  const left = compact ? -4.8 : -6;
  const right = compact ? width + 4.8 : width + 8;
  const pxPerM = pixelWidth / (right - left);
  const font = (px: number) => px / pxPerM;
  // Text keeps its size on screen, so the space above and below the frame is set in text heights.
  const bubbleY = levels.roof + 0.9 + font(11) * 1.9;
  const top = bubbleY + font(11) * 1.25;
  const bottom = -(1.15 + font(11) * 1.6);
  const view = { x: left, y: -top, w: right - left, h: top - bottom };

  const result = scaleResult(kn >= 0 ? perKnFromLeft : perKnFromRight, Math.abs(kn));
  // Report the column line that is pushed. The roof beams stretch a little, so the far end moves slightly less.
  const pushedLine = kn >= 0 ? grid.numbers[0] : grid.numbers.at(-1)!;
  const roof = result.displacements.get(`${pushedLine}-roof`)![0];
  const second = result.displacements.get(`${pushedLine}-second`)![0];
  const mm = (metres: number) => Math.abs(metres * 1000).toFixed(1);
  const direction = kn >= 0 ? "right" : "left";
  const summary = kn === 0
    ? "No push. The frame is at rest."
    : `${Math.abs(kn)} kN pushing ${direction}. The roof moves ${mm(roof)} mm and the second floor ${mm(second)} mm.`;

  const update = (value: number) => {
    setTouched(true);
    setKn(Math.max(-MAX_KN, Math.min(MAX_KN, Math.round(value))));
  };

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, kn };
    setDragging(true);
  };
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!drag.current) return;
    // The roof follows the pointer: one metre of drag in the drawing is 1/(roofPerKn·MAGNIFY) kN.
    const metres = (event.clientX - drag.current.x) / pxPerM;
    update(drag.current.kn + metres / (roofPerKn[drag.current.kn >= 0 ? "left" : "right"] * MAGNIFY));
  };
  const endDrag = () => { drag.current = null; setDragging(false); };

  const pushNode = kn >= 0 ? xs[0] : width;
  const roofX = roof * MAGNIFY + pushNode;
  const arrowLength = 1.2 + (Math.abs(kn) / MAX_KN) * 3;
  const sign = kn >= 0 ? 1 : -1;

  return (
    <figure className="sheet frame-lab" aria-labelledby="frame-lab-title">
      <div className="sheet-head">
        <p id="frame-lab-title"><strong>Cedar Annex</strong> · Elevation on grid line {elevationLine} · Teaching model</p>
        {!touched && <p className="frame-hint" aria-hidden="true">Drag the frame sideways ↔</p>}
        <label className="sheet-toggle">
          <input type="checkbox" checked={moments} onChange={(event) => setMoments(event.target.checked)} />
          Bending moments
        </label>
      </div>

      <svg
        ref={svgRef}
        className={`frame-drawing${dragging ? " is-dragging" : ""}`}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        role="img"
        aria-label={`Elevation of a two-storey frame with five columns. ${summary}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <g className="frame-grid">
          {grid.numbers.map((number, i) => (
            <g key={number}>
              <line x1={xs[i]} x2={xs[i]} y1={-(bubbleY - font(11))} y2={1.4} vectorEffect="non-scaling-stroke" />
              <circle cx={xs[i]} cy={-bubbleY} r={font(11)} vectorEffect="non-scaling-stroke" />
              <text x={xs[i]} y={-bubbleY} fontSize={font(11)} dominantBaseline="central" textAnchor="middle">{number}</text>
            </g>
          ))}
          {([["Roof", levels.roof], ["Second", levels.second], ["Ground", levels.ground]] as const).map(([name, level]) => (
            <g key={name} className="frame-level">
              <line x1={width + 0.8} x2={datumX + 2.6} y1={-level} y2={-level} vectorEffect="non-scaling-stroke" />
              <text x={datumX} y={-level - font(5)} fontSize={font(11)}>{name}</text>
              <text x={datumX} y={-level + font(14)} fontSize={font(11)} className="frame-level-value">{level === 0 ? "±0.00" : `+${level.toFixed(2)}`}</text>
            </g>
          ))}
        </g>

        <g className="frame-supports">
          {xs.map((x) => (
            <g key={x}>
              <line x1={x - 0.9} x2={x + 0.9} y1={0} y2={0} vectorEffect="non-scaling-stroke" />
              {[-0.8, -0.4, 0, 0.4].map((offset) => (
                <line key={offset} x1={x + offset} x2={x + offset + 0.35} y1={0.45} y2={0} vectorEffect="non-scaling-stroke" />
              ))}
            </g>
          ))}
        </g>

        <g className="frame-undeformed">
          {model.members.map((member) => {
            const a = model.nodes.find((node) => node.id === member.from)!;
            const b = model.nodes.find((node) => node.id === member.to)!;
            return <line key={member.id} x1={a.x} y1={-a.y} x2={b.x} y2={-b.y} vectorEffect="non-scaling-stroke" />;
          })}
        </g>

        {moments && (
          <g className="frame-moments">
            {model.members.filter((member) => member.kind === "frame").map((member) => (
              <polygon key={member.id} points={polyline(momentDiagram(model, result, member, MOMENT_SCALE))} vectorEffect="non-scaling-stroke" />
            ))}
          </g>
        )}

        <g className="frame-deflected">
          {model.members.map((member) => (
            <polyline key={member.id} className={member.kind === "tie" ? "is-tie" : undefined} points={polyline(deflectedShape(model, result, member, MAGNIFY))} vectorEffect="non-scaling-stroke" />
          ))}
          {model.members.filter((member) => member.kind === "tie").flatMap((member) => {
            const points = deflectedShape(model, result, member, MAGNIFY, 1);
            return points.map((point, i) => <circle key={`${member.id}-${i}`} className="frame-pin" cx={point.x} cy={-point.y} r={font(3)} vectorEffect="non-scaling-stroke" />);
          })}
        </g>

        <g className="frame-tags" fontSize={font(11)}>
          {grid.numbers.map((number, i) => (
            <text key={number} x={xs[i] + font(6)} y={-(levels.second / 2)}>{columnMark(number, elevationLine)}</text>
          ))}
          {model.members.filter((member) => member.id.startsWith("B")).map((member) => {
            const a = model.nodes.find((node) => node.id === member.from)!;
            const b = model.nodes.find((node) => node.id === member.to)!;
            return <text key={member.id} x={(a.x + b.x) / 2} y={-levels.second - font(8)} textAnchor="middle">{memberLabel(member.id)}</text>;
          })}
          <text x={width / 2} y={-levels.roof - font(8)} textAnchor="middle">Steel roof beams, pinned at both ends</text>
        </g>

        <g className="frame-shears" fontSize={font(11)}>
          <text x={view.x + 0.3} y={1.15 + font(11)} className="frame-shears-title">Base shear, kN</text>
          {grid.numbers.map((number, i) => (
            <text key={number} x={xs[i]} y={1.15 + font(11)} textAnchor="middle">{Math.abs(result.reactions.get(`${number}-base`)![0] / 1e3).toFixed(1)}</text>
          ))}
        </g>

        {kn !== 0 && (
          <g className="frame-load">
            <line x1={roofX - sign * (arrowLength + 0.25)} x2={roofX - sign * 0.25} y1={-levels.roof} y2={-levels.roof} vectorEffect="non-scaling-stroke" />
            <polygon points={svgPoint({ x: roofX - sign * 0.2, y: levels.roof }) + " " + svgPoint({ x: roofX - sign * 0.95, y: levels.roof + 0.4 }) + " " + svgPoint({ x: roofX - sign * 0.95, y: levels.roof - 0.4 })} />
            <text x={roofX - sign * (arrowLength / 2 + 0.4)} y={-levels.roof - font(9)} fontSize={font(12)} textAnchor="middle">{Math.abs(kn)} kN</text>
          </g>
        )}
      </svg>

      <div className="frame-controls">
        <div className="frame-slider">
          <label htmlFor="frame-push">Push at the roof</label>
          <input
            id="frame-push"
            type="range"
            min={-MAX_KN}
            max={MAX_KN}
            step={1}
            value={kn}
            aria-valuetext={summary}
            onChange={(event) => update(Number(event.target.value))}
          />
          <output htmlFor="frame-push">{kn === 0 ? "0 kN" : `${Math.abs(kn)} kN ${kn > 0 ? "→" : "←"}`}</output>
        </div>
        <dl className="frame-readouts">
          <div><dt>Roof moves</dt><dd>{mm(roof)} mm</dd></div>
          <div><dt>Second floor moves</dt><dd>{mm(second)} mm</dd></div>
          <div><dt>Drift, roof to ground</dt><dd>{kn === 0 ? "–" : `1/${Math.round(levels.roof / Math.abs(roof))}`}</dd></div>
        </dl>
      </div>

      <figcaption>
        <p>
          Movement is drawn {MAGNIFY}× larger than it is. The top storey takes {Math.round(upperShare[kn >= 0 ? "left" : "right"] * 100)}% of it because the roof beams
          are pinned: they hold the column tops together but can&apos;t stop them bending, so those columns lean like flagpoles.
          {moments && " Moments are drawn on the tension side of each member."}
        </p>
        <details className="model-notes">
          <summary>What&apos;s in the model</summary>
          <ul>
            <li>Cedar Annex is a fictional building. This is grid line C from its framing plans: five C1 columns (400 × 400 mm concrete), second-floor beams B1, B2, B4 and B1, and steel roof beams.</li>
            <li>Bays are 7.8 m. Storeys are 4.2 m and 3.6 m. Column bases are fixed and the second-floor joints are rigid.</li>
            <li>Concrete E = 25 GPa on uncracked sections. Real concrete cracks, which makes a frame softer than this. Linear elastic, no P-delta, no self-weight.</li>
            <li>The numbers come from a small stiffness-method solver that runs in your browser. Its tests compare it with textbook results for a cantilever, a fixed-ended beam and a portal frame. It was written with AI assistance (Claude Code).</li>
            <li>A teaching model, not a design.</li>
          </ul>
        </details>
      </figcaption>
    </figure>
  );
}
