/** Marken-Tests: Die eingefrorene axds-Marke ist ein deterministisches
 *  Build-Asset mit gerechneten Invarianten - nicht ein Bild, das man
 *  versehentlich anfasst. */
import assert from "node:assert/strict";
import { BRAND, MARK_GEOMETRY, crossingFallsInGap, wordmarkSvg, faviconSvg, faviconDataUri } from "../src/brand/mark.mjs";

let passed = 0;
function test(name, fn) { fn(); passed++; console.log(`ok   ${name}`); }

test("Marke: die Kreuzung faellt in eine Luecke - gerechnet, nicht gehofft", () => {
  assert.equal(crossingFallsInGap(), true,
    "Punktrhythmus muss so liegen, dass das Gestrichelte an der Kreuzung weicht");
});

test("Marke: Punktkante = Strichstaerke (Quadrate), Luecke geometrisch bestimmt", () => {
  const g = MARK_GEOMETRY;
  assert.equal(g.dot, g.strokeWidth, "dotted heisst hier: Quadrate");
  const L = Math.hypot(g.cell[1] - g.cell[0], g.xBottom - g.xTop);
  assert.ok(Math.abs((4 * g.dot + 3 * g.gap) - L) < 0.05, "4 Punkte + 3 Luecken fuellen die Diagonale exakt");
});

test("Wortmarke: Coral steigt solide, Teal faellt gepunktet, Achse unterm x, alles kantig", () => {
  const svg = wordmarkSvg();
  assert.match(svg, />a<\/text>/);
  assert.match(svg, />ds<\/text>/);
  const coralLine = svg.split("\n").find(l => l.includes(BRAND.coral));
  const tealLine = svg.split("\n").find(l => l.includes(BRAND.teal));
  assert.ok(!coralLine.includes("dasharray"), "Coral ist solide");
  assert.ok(tealLine.includes(`stroke-dasharray="${MARK_GEOMETRY.dot} ${MARK_GEOMETRY.gap}"`), "Teal ist gepunktet");
  assert.ok(tealLine.includes('y1="46"') && tealLine.includes('y2="100"'), "Teal faellt");
  assert.ok(coralLine.includes('y1="100"') && coralLine.includes('y2="46"'), "Coral steigt");
  assert.ok(svg.indexOf(tealLine) < svg.indexOf(coralLine), "an der Kreuzung liegt das Solide OBEN");
  assert.equal((svg.match(/linecap="butt"/g) || []).length, 3, "alle Enden kantig");
  assert.match(svg, /y1="120".*stroke="#0E1A15"/, "Ink-Achse unter dem x");
});

test("Favicon: freigestelltes x ohne Schriftabhaengigkeit", () => {
  const svg = faviconSvg();
  assert.ok(!svg.includes("<text"), "keine Glyphen - laeuft ohne Font");
  assert.equal((svg.match(/<line/g) || []).length, 3);
  assert.match(svg, /aria-label="axds"/);
});

test("Favicon-data-URI: self-contained, kein Netz-Request", () => {
  const uri = faviconDataUri();
  assert.match(uri, /^data:image\/svg\+xml,/);
  assert.ok(decodeURIComponent(uri).includes(BRAND.coral));
});

test("Determinismus: gleiche Parameter, byte-gleiche Marke", () => {
  assert.equal(wordmarkSvg(), wordmarkSvg());
  assert.equal(faviconDataUri(), faviconDataUri());
  assert.notEqual(wordmarkSvg({ ink: "#FFFFFF" }), wordmarkSvg(), "Parameter wirken");
});

console.log(`\n${passed} Marken-Tests gruen.`);
