/** The roof beam's cross-section with three calipers. Used at build time and while the calipers move. */
import { beamShape, contact, type Dimension } from "./sections.ts";

const D = beamShape.depth;
const W = beamShape.width;
/** The flange and web are too thin to read at true scale, so they are drawn three times thicker. */
export const THICKER = 3;
const T = beamShape.flange * THICKER;
const B = beamShape.web * THICKER;

export function sectionMarkup(gap: Readonly<Record<Dimension, number>>): string {
  const touching = (key: Dimension) => (gap[key] <= contact[key] ? " is-shut" : "");
  const half = W / 2;
  const depthGap = (gap.depth - contact.depth) * 0.75;
  const widthGap = (gap.width - contact.width) * 0.75;
  const flangeGap = (gap.flange - contact.flange) * THICKER * 0.75;
  const beam = `M${-half} 0H${half}V${T}H${B / 2}V${D - T}H${half}V${D}H${-half}V${D - T}H${-B / 2}V${T}H${-half}Z`;
  return `
    <path class="cut" d="${beam}"/>
    <g class="caliper${touching("depth")}">
      <path d="M${-half - 46} ${-depthGap}H${-half + 30}M${-half - 46} ${D}H${-half + 30}M${-half - 46} ${-depthGap - 18}V${D + 18}"/>
      <path class="hit" data-jaw="depth" d="M${-half - 46} ${-depthGap}H${-half + 30}"/>
    </g>
    <g class="caliper${touching("width")}">
      <path d="M${-half} ${D - T - 8}V${D + 40}M${half + widthGap} ${D - T - 8}V${D + 40}M${-half - 18} ${D + 40}H${half + widthGap + 18}"/>
      <path class="hit" data-jaw="width" d="M${half + widthGap} ${D - T - 8}V${D + 40}"/>
    </g>
    <g class="caliper${touching("flange")}">
      <path d="M${half - 34} 0H${half + 44}M${half - 34} ${T + flangeGap}H${half + 44}M${half + 44} -18V${T + flangeGap + 18}"/>
      <path class="hit" data-jaw="flange" d="M${half - 34} ${T + flangeGap}H${half + 44}"/>
    </g>`;
}
export const sectionViewBox = `${-W / 2 - 60} -72 ${W + 130} ${D + 132}`;
