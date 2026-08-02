/**
 * Die axds-Marke als deterministisches Build-Asset.
 *
 * Eingefrorene Form (Entscheid aus dist/brand.html):
 *   axds in Geist Mono SemiBold. Das natuerliche x traegt die Marke:
 *   - Coral steigt SOLIDE (der Intent gewinnt),
 *   - Teal faellt als VIER QUADRATPUNKTE (das Ungewisse, diskret wie Daten),
 *     deren Rhythmus so gerechnet ist, dass die KREUZUNG IN EINE LUECKE faellt
 *     - das Gestrichelte weicht, wo es durchkreuzt wird,
 *   - die Ink-ACHSE liegt unter dem x, alles kantig geschnitten (butt).
 *   Lesart: "Das Ungewisse faellt. Das Garantierte steigt - und durchkreuzt es."
 *
 * Geometrie ist gemessen, nicht gefuehlt: Zellenbreite 0.6 em, x-Hoehe 0.54 em,
 * Strichstaerke 11.8 = Stammstaerke von Geist Mono SemiBold (Pixel-Scan),
 * Punktkante = Strichstaerke, Luecke = (L - 4*Kante) / 3.
 *
 * Farben sind vorerst Marken-Konstanten; die Token-Triade-Phase bindet sie an
 * die Registry. Keine Imports - laeuft in Node (Build/Tests) und inline.
 */

export const BRAND = {
  coral: "#C6462F",
  teal: "#0C7A64",
  ink: "#0E1A15",
  coralOnDark: "#F2A08F",
  tealOnDark: "#7FD6C2"
};

/* Geometrie bei Schriftgrad 100 (skaliert ueber viewBox verlustfrei). */
export const MARK_GEOMETRY = {
  strokeWidth: 11.8,
  axisWidth: 9.1,
  cell: [64, 116],          // Ink-Box des x horizontal
  xTop: 46, xBottom: 100,   // Ink-Box vertikal (Baseline 100)
  dot: 11.8,
  gap: 9.26                 // (74.97 - 4 * 11.8) / 3
};

/** Invariante der Marke: Die Linienmitte (Kreuzung) liegt in einer Luecke. */
export function crossingFallsInGap(g = MARK_GEOMETRY) {
  const L = Math.hypot(g.cell[1] - g.cell[0], g.xBottom - g.xTop);
  const period = g.dot + g.gap;
  const posInPattern = (L / 2) % period;
  return posInPattern > g.dot;
}

/**
 * Wortmarke "axds" als SVG-String. Braucht Geist Mono 600 im Dokument
 * (@font-face) - a, d, s sind echte Glyphen, nur das x ist gezeichnet.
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
 * Favicon: das freigestellte x mit Achse. Reine Linien, keine Schrift -
 * funktioniert ohne Font-Abhaengigkeit in jedem Kontext.
 */
export function faviconSvg({ coral = BRAND.coral, teal = BRAND.teal, ink = BRAND.ink } = {}) {
  const fsw = 7.9;                       // 36 * 11.8 / 54 - gleiche Proportion
  const fl = Math.hypot(34, 36);
  const fgap = Math.round(((fl - 4 * fsw) / 3) * 100) / 100;
  return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="axds">
  <line x1="15" y1="10" x2="49" y2="46" stroke="${teal}" stroke-width="${fsw}" stroke-linecap="butt" stroke-dasharray="${fsw} ${fgap}"/>
  <line x1="15" y1="46" x2="49" y2="10" stroke="${coral}" stroke-width="${fsw}" stroke-linecap="butt"/>
  <line x1="15" y1="58" x2="49" y2="58" stroke="${ink}" stroke-width="6.3" stroke-linecap="butt"/>
</svg>`;
}

/** Favicon als data-URI fuer <link rel="icon"> - self-contained, kein Request. */
export function faviconDataUri(opts) {
  return "data:image/svg+xml," + encodeURIComponent(faviconSvg(opts));
}
