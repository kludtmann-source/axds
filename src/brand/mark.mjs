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
 *
 * LESART (offiziell): Gestrichelt ist in jeder Diagrammsprache Prognose,
 * solide ist Ist-Wert. Eine fallende, gepunktete Linie ist ein Trend aus
 * Vermutungen - axds durchkreuzt ihn.
 * "Das Ungewisse faellt. Das Garantierte steigt - und durchkreuzt es."
 * (Die Nuance, dass das Stochastische seinen einen erlaubten Schritt behaelt,
 * ist Architektur - sie steht in der Pipeline, nicht im Zeichen.)
 *
 * Geometrie ist gemessen, nicht gefuehlt: Zellenbreite 0.6 em, x-Hoehe 0.54 em.
 * Strichstaerke 14.5 - bewusst UEBER der Stammstaerke von Geist Mono SemiBold
 * (11.8, Pixel-Scan): das x traegt die Marke und darf schwerer sein als die
 * Glyphen (Entscheid B2). Punktkante = Strichstaerke, Luecke = (L - 4*Kante)/3;
 * die Luecke (5.66) bleibt auch bei Header-Groesse 26px ueber einem Pixel.
 *
 * Farben: Marken-Konstanten, an die Registry GEBUNDEN - test/brand.test.mjs
 * prueft byte-gleich gegen primitive.color (coral.650, teal.600, neutral.900,
 * coral.300, teal.300). Keine Imports - laeuft in Node (Build/Tests) und inline.
 */

export const BRAND = {
  coral: "#C6462F",
  teal: "#0C7A64",
  ink: "#0E1A15",
  coralOnDark: "#F2A08F",
  tealOnDark: "#7FD6C2",
  /* Neon-Stufen des Dark-Skins: dieselbe Marke, leuchtend statt tief.
     An die Registry gebunden (primitive.color.teal.neon / coral.neon). */
  tealNeon: "#35F1C3",
  coralNeon: "#FF7A5C",
  inkOnDark: "#EAF4EE"
};

/* Geometrie bei Schriftgrad 100 (skaliert ueber viewBox verlustfrei). */
export const MARK_GEOMETRY = {
  strokeWidth: 14.5,
  axisWidth: 11.2,          // 14.5 * 9.1/11.8 - Achse skaliert mit
  cell: [64, 116],          // Ink-Box des x horizontal
  xTop: 46, xBottom: 100,   // Ink-Box vertikal (Baseline 100)
  dot: 14.5,
  gap: 5.66                 // (74.97 - 4 * 14.5) / 3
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
  // Optischer Ausgleich: proportional skaliert (7.9) wird das x im 16px-Raster
  // zu ~2px ausgeduennt. Kleine Groessen brauchen mehr Strich - wie optische
  // Schriftgroessen. fsw 12 auf 44er-Box; der Rhythmus bleibt die Marke:
  // 4 Quadratpunkte, die Kreuzung faellt in die mittlere Luecke.
  const fsw = 12;
  const fl = Math.hypot(44, 44);
  const fgap = Math.round(((fl - 4 * fsw) / 3) * 100) / 100;
  // Dunkle Tab-Leisten: SVG-Favicons duerfen auf prefers-color-scheme
  // reagieren - die Achse wird Paper, Coral/Teal wechseln auf die
  // OnDark-Markenfarben. Browser ohne Support ignorieren den Style.
  return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="axds">
  <style>@media (prefers-color-scheme: dark) { .t { stroke: ${BRAND.tealNeon} } .c { stroke: ${BRAND.coralNeon} } .a { stroke: ${BRAND.inkOnDark} } }</style>
  <line class="t" x1="10" y1="4" x2="54" y2="48" stroke="${teal}" stroke-width="${fsw}" stroke-linecap="butt" stroke-dasharray="${fsw} ${fgap}"/>
  <line class="c" x1="10" y1="48" x2="54" y2="4" stroke="${coral}" stroke-width="${fsw}" stroke-linecap="butt"/>
  <line class="a" x1="10" y1="58" x2="54" y2="58" stroke="${ink}" stroke-width="9" stroke-linecap="butt"/>
</svg>`;
}

/** Favicon als data-URI fuer <link rel="icon"> - self-contained, kein Request. */
export function faviconDataUri(opts) {
  return "data:image/svg+xml," + encodeURIComponent(faviconSvg(opts));
}
