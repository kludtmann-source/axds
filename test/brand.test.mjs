/** Marken-Tests: Die eingefrorene axds-Marke ist ein deterministisches
 *  Build-Asset mit gerechneten Invarianten - nicht ein Bild, das man
 *  versehentlich anfasst. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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

test("Favicon: optisch ausgeglichen bold, Kreuzung faellt in die Luecke", () => {
  const svg = faviconSvg();
  const fsw = Number(svg.match(/stroke-width="([\d.]+)" stroke-linecap="butt" stroke-dasharray/)[1]);
  const [dot, gap] = svg.match(/stroke-dasharray="([\d.]+) ([\d.]+)"/).slice(1).map(Number);
  // Bolder als die reine Proportion der Wortmarke (11.8/54 der x-Hoehe):
  const box = 44; // Ink-Box des Favicon-x
  assert.ok(fsw / box > MARK_GEOMETRY.strokeWidth / (MARK_GEOMETRY.xBottom - MARK_GEOMETRY.xTop),
    "kleine Groessen brauchen mehr Strich als die Proportion hergibt");
  // Gleiche Marken-Invariante wie die Wortmarke - gerechnet, nicht gehofft:
  const L = Math.hypot(box, box);
  assert.ok(Math.abs((4 * dot + 3 * gap) - L) < 0.05, "4 Punkte + 3 Luecken fuellen die Diagonale");
  assert.ok((L / 2) % (dot + gap) > dot, "die Kreuzung liegt in der mittleren Luecke");
  // Die Luecke muss das 16px-Raster ueberleben (>= 1 Geraetepixel):
  assert.ok(gap * 16 / 64 >= 1, "Luecke bei 16px noch sichtbar");
});

test("Favicon: reagiert auf dunkle Tab-Leisten mit den NEON-Markenfarben", () => {
  const svg = faviconSvg();
  assert.match(svg, /@media \(prefers-color-scheme: dark\)/);
  assert.ok(svg.includes(BRAND.tealNeon) && svg.includes(BRAND.coralNeon),
    "Neon-Farben kommen aus der Marke, nicht aus dem Bauch");
  assert.ok(svg.includes(BRAND.inkOnDark), "die Achse wird helles Dark-Ink");
});

test("Favicon-data-URI: self-contained, kein Netz-Request", () => {
  const uri = faviconDataUri();
  assert.match(uri, /^data:image\/svg\+xml,/);
  assert.ok(decodeURIComponent(uri).includes(BRAND.coral));
});

test("Token-Triade: die Marke IST die Palette - byte-gleich, nicht aehnlich", () => {
  const t = JSON.parse(readFileSync(new URL("../registry/tokens.json", import.meta.url), "utf8"));
  const pc = t.primitive.color;
  assert.equal(pc.coral["650"].$value, BRAND.coral, "Zeichen-Coral = primitive.coral.650");
  assert.equal(pc.teal["600"].$value, BRAND.teal, "Zeichen-Teal = primitive.teal.600");
  assert.equal(pc.neutral["900"].$value, BRAND.ink, "Ink-Achse = primitive.neutral.900");
  assert.equal(pc.coral["300"].$value, BRAND.coralOnDark, "OnDark-Coral = primitive.coral.300");
  assert.equal(pc.teal["300"].$value, BRAND.tealOnDark, "OnDark-Teal = primitive.teal.300");
  assert.equal(pc.teal["neon"].$value, BRAND.tealNeon, "Neon-Teal = primitive.teal.neon");
  assert.equal(pc.coral["neon"].$value, BRAND.coralNeon, "Neon-Coral = primitive.coral.neon");
  assert.equal(pc.neutral["25"].$value, BRAND.inkOnDark, "Dark-Ink = primitive.neutral.25");
});

test("Determinismus: gleiche Parameter, byte-gleiche Marke", () => {
  assert.equal(wordmarkSvg(), wordmarkSvg());
  assert.equal(faviconDataUri(), faviconDataUri());
  assert.notEqual(wordmarkSvg({ ink: "#FFFFFF" }), wordmarkSvg(), "Parameter wirken");
});

console.log(`\n${passed} Marken-Tests gruen.`);
