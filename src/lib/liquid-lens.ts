export const LIQUID_LENS_ID = "omb-liquid-lens";

const SVG_NS = "http://www.w3.org/2000/svg";

// The displacement map is drawn inside the filter rather than loaded with feImage: Chromium leaves an feImage blank
// when the filter runs as a backdrop-filter, and a blank map shifts the whole backdrop instead of bending its rim.
// A white inset on black, blurred, gives a ramp at every edge; the ramp minus itself shifted is its slope, positive
// at the near edge and negative at the far one around 0.5, which leans each rim's sample toward the middle as the
// curved edge of a lens would. Units are fractions of the pop-up, so a menu and a dialog bend alike.
const FILTER =
  `<filter id="${LIQUID_LENS_ID}" x="-0.1" y="-0.1" width="1.2" height="1.2" primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB">` +
  `<feFlood flood-color="#000" result="ground"/>` +
  `<feFlood flood-color="#fff" x="0.05" y="0.05" width="0.9" height="0.9" result="inset"/>` +
  `<feMerge result="shape"><feMergeNode in="ground"/><feMergeNode in="inset"/></feMerge>` +
  `<feGaussianBlur in="shape" stdDeviation="0.045" result="ramp"/>` +
  `<feOffset in="ramp" dx="0.04" result="ramp-x"/>` +
  `<feOffset in="ramp" dy="0.04" result="ramp-y"/>` +
  `<feComposite in="ramp" in2="ramp-x" operator="arithmetic" k2="2" k3="-2" k4="0.5" result="slope-x"/>` +
  `<feComposite in="ramp" in2="ramp-y" operator="arithmetic" k2="2" k3="-2" k4="0.5" result="slope-y"/>` +
  `<feColorMatrix in="slope-x" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0 1" result="red"/>` +
  `<feColorMatrix in="slope-y" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 0 1" result="green"/>` +
  `<feComposite in="red" in2="green" operator="arithmetic" k2="1" k3="1" result="map"/>` +
  `<feDisplacementMap in="SourceGraphic" in2="map" scale="0.1" xChannelSelector="R" yChannelSelector="G"/>` +
  `</filter>`;

/**
 * Puts the refraction filter the Glass skin's pop-ups name in `backdrop-filter: url(#omb-liquid-lens)` into the
 * document once. Only Chromium applies an SVG filter to a backdrop; elsewhere the declaration is dropped and the
 * plain blur declared before it stands.
 */
export function ensureLiquidLens(doc: Document | undefined = globalThis.document): void {
  if (!doc?.createElementNS || doc.getElementById(LIQUID_LENS_ID)) return;
  if (!doc.body) {
    doc.addEventListener("DOMContentLoaded", () => ensureLiquidLens(doc), { once: true });
    return;
  }
  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.setAttribute("style", "position:absolute;width:0;height:0;pointer-events:none");
  svg.innerHTML = FILTER;
  doc.body.appendChild(svg);
}
