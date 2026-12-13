/**
 * The axds mark as a deterministic build asset.
 *
 * Frozen form (decision from dist/brand.html):
 *   axds in Geist Mono SemiBold. The natural x carries the mark:
 *   - Coral rises SOLID (intent wins),
 *   - Teal falls as FOUR SQUARE DOTS (the uncertain, discrete like data),
 *     whose rhythm is computed so that the CROSSING FALLS IN A GAP
 *     - the dashed line yields where it is crossed out,
 *   - the Ink AXIS sits below the x, all cut square (butt).
 *
 * READING (official): a dashed line is forecast in every charting language,
 * solid is the actual value. A falling, dotted line is a trend built on
 * guesses - axds crosses it out.
 * "The uncertain falls. The guaranteed rises - and crosses it out."
 * (The nuance that the stochastic keeps its one permitted step is
 * architecture - it lives in the pipeline, not in the glyph.)
 *
 * Geometry is measured, not felt: cell width 0.6 em, x-height 0.54 em.
 * Stroke width 14.5 - deliberately ABOVE the stem width of Geist Mono SemiBold
 * (11.8, pixel scan): the x carries the mark and may be heavier than the
 * glyphs (decision B2). Dot edge = stroke width, gap = (L - 4*edge)/3;
 * the gap (5.66) stays above one pixel even at header size 26px.
 *
 * Colors: brand constants, BOUND to the registry - test/brand.test.mjs
 * checks byte-equal against primitive.color (coral.650, teal.600, neutral.900,
 * coral.300, teal.300). No imports - runs in Node (build/tests) and inline.
 */

export const BRAND = {
  coral: "#C6462F",
  teal: "#0C7A64",
  ink: "#0E1A15",
  coralOnDark: "#F2A08F",
  tealOnDark: "#7FD6C2",
  /* Neon steps of the dark skin: the same mark, glowing instead of deep.
     Bound to the registry (primitive.color.teal.neon / coral.neon). */
  tealNeon: "#35F1C3",
  coralNeon: "#FF7A5C",
  inkOnDark: "#EAF4EE"
};

/* Geometry at font size 100 (scales losslessly via viewBox). */
export const MARK_GEOMETRY = {
  strokeWidth: 14.5,
  axisWidth: 11.2,          // 14.5 * 9.1/11.8 - axis scales along
  cell: [64, 116],          // Ink box of the x, horizontal
  xTop: 46, xBottom: 100,   // Ink box vertical (baseline 100)
  dot: 14.5,
  gap: 5.66                 // (74.97 - 4 * 14.5) / 3
};

/** Mark invariant: the line midpoint (crossing) lies in a gap. */
export function crossingFallsInGap(g = MARK_GEOMETRY) {
  const L = Math.hypot(g.cell[1] - g.cell[0], g.xBottom - g.xTop);
  const period = g.dot + g.gap;
  const posInPattern = (L / 2) % period;
  return posInPattern > g.dot;
}

/**
 * Wordmark "axds" as an SVG string. Needs Geist Mono 600 in the document
 * (@font-face) - a, d, s are real glyphs, only the x is drawn.
 */
export function wordmarkSvg({ coral = BRAND.coral, teal = BRAND.teal, ink = BRAND.ink, height = 32, title = "axds" } = {}) {
  const g = MARK_GEOMETRY;
  const [x1, x2] = g.cell;
  const w = Math.round(height * 258 / 142);
  return `<svg width="${w}" height="${height}" viewBox="-6 -6 258 142" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${title}">
  <text x="0" y="100" font-family="'Geist Mono', ui-monospace, monospace" font-weight="600" font-size="100" fill="${ink}">a</text>
  <line x1="${x1}" y1="${g.xTop}" x2="${x2}" y2="${g.xBottom}" stroke="${teal}" stroke-width="${g.strokeWidth}" stroke-linecap="butt" stroke-dasharray="${g.dot} ${g.gap}"/>
  <line x1="${x1}" y1="${g.xBottom}" x2="${x2}" y2="${g.xTop}" stroke="${coral}" stroke-width="${g.strokeWidth}" stroke-linecap="butt"/>
  <text x="120" y="100" font-family="'Geist Mono', ui-monospace, monospace" font-weight="600" font-size="100" fill="${ink}">ds</text>
  <line x1="${x1}" y1="120" x2="${x2}" y2="120" stroke="${ink}" stroke-width="${g.axisWidth}" stroke-linecap="butt"/>
</svg>`;
}

/**
 * Favicon: the isolated x with axis. Pure lines, no type -
 * works without any font dependency in any context.
 */
export function faviconSvg({ coral = BRAND.coral, teal = BRAND.teal, ink = BRAND.ink } = {}) {
  // Optical compensation: scaled proportionally (7.9), the x thins to ~2px in
  // the 16px grid. Small sizes need more stroke - like optical type
  // sizes. fsw 12 on a 44 box; the rhythm stays the mark:
  // 4 square dots, the crossing falls in the middle gap.
  const fsw = 12;
  const fl = Math.hypot(44, 44);
  const fgap = Math.round(((fl - 4 * fsw) / 3) * 100) / 100;
  // Dark tab bars: SVG favicons may react to prefers-color-scheme -
  // the axis becomes Paper, Coral/Teal switch to the
  // OnDark brand colors. Browsers without support ignore the style.
  return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="axds">
  <style>@media (prefers-color-scheme: dark) { .t { stroke: ${BRAND.tealNeon} } .c { stroke: ${BRAND.coralNeon} } .a { stroke: ${BRAND.inkOnDark} } }</style>
  <line class="t" x1="10" y1="4" x2="54" y2="48" stroke="${teal}" stroke-width="${fsw}" stroke-linecap="butt" stroke-dasharray="${fsw} ${fgap}"/>
  <line class="c" x1="10" y1="48" x2="54" y2="4" stroke="${coral}" stroke-width="${fsw}" stroke-linecap="butt"/>
  <line class="a" x1="10" y1="58" x2="54" y2="58" stroke="${ink}" stroke-width="9" stroke-linecap="butt"/>
</svg>`;
}

/** Favicon as a data URI for <link rel="icon"> - self-contained, no request. */
export function faviconDataUri(opts) {
  return "data:image/svg+xml," + encodeURIComponent(faviconSvg(opts));
}
