/** Token-Editor, testbarer Kern: Sammeln, var-Namen deckungsgleich mit
 *  build-css, Aufloesung von Semantic->Primitive, Override-CSS und der
 *  DTCG-Diff als Rueckweg in die Registry. */
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { collectTokenList, resolveTokenValue, overridesToCss, dtcgDiff, validateTokenValue, contrastRatio, checkContrast, resolveWithOverrides } from "../src/tokens/overrides.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const tokensCss = readFileSync("dist/tokens.css", "utf8");
const list = collectTokenList(registry.tokens);

let passed = 0;
function test(name, fn) { fn(); passed++; console.log(`ok   ${name}`); }

test("Sammeln: jede Custom Property aus tokens.css hat genau einen Listeneintrag", () => {
  /* Theming-Vertrag: der :root-Block entspricht der Liste OHNE dark-Zweig;
     der dark-Zweig wird als [data-theme=dark]-Block mit DENSELBEN Namen
     emittiert (das dark-Segment faellt aus dem Namen) - components.css
     kennt keine Themes, es konsumiert nur Semantics. */
  const rootBlock = tokensCss.slice(0, tokensCss.indexOf("}"));
  const cssVars = [...rootBlock.matchAll(/^\s{2}(--ax-[\w-]+):/gm)].map(m => m[1]);
  assert.ok(cssVars.length >= 90, `zu wenige Vars in tokens.css (${cssVars.length})`);
  const listVars = list.filter(t => t.layer === "primitive" || t.path[1] !== "dark").map(t => t.varName);
  assert.deepEqual([...listVars].sort(), [...cssVars].sort(),
    "Editor-Namensregel und build-css muessen deckungsgleich sein");
  assert.equal(new Set(listVars).size, listVars.length, "keine doppelten var-Namen");
  const darkStart = tokensCss.indexOf('[data-theme="dark"]');
  assert.ok(darkStart !== -1, "Dark-Block vorhanden");
  const darkBlock = tokensCss.slice(darkStart);
  assert.ok(!/--ax-\w+-dark-/.test(darkBlock), "Dark-Block nutzt DIESELBEN Variablennamen wie Light");
  const darkList = list.filter(t => t.layer === "semantic" && t.path[1] === "dark");
  assert.ok(darkList.length >= 30, "dark-Zweig vollstaendig in der Liste (Kontrast-Gate braucht ihn)");
});

test("Namensregel: Primitives --ax-p-, Semantics --ax-, volle Pfade erhalten", () => {
  const teal = list.find(t => t.dtcg === "primitive.color.teal.600");
  assert.equal(teal.varName, "--ax-p-color-teal-600");
  const ring = list.find(t => t.dtcg === "semantic.color.focus.ring");
  assert.equal(ring.varName, "--ax-color-focus-ring");
  const idle = list.find(t => t.dtcg === "semantic.color.action.primary.bg.idle");
  assert.ok(idle, "idle-Segment bleibt erhalten");
});

test("Aufloesung: Semantic zeigt den konkreten Primitive-Wert", () => {
  const ring = list.find(t => t.dtcg === "semantic.color.focus.ring");
  assert.match(String(ring.value), /^\{primitive\./, "Wert ist eine Referenz");
  assert.match(resolveTokenValue(list, ring), /^#[0-9A-Fa-f]{6}$/, "aufgeloest ist er eine Farbe");
  const prim = list.find(t => t.dtcg === "primitive.space.400");
  assert.equal(resolveTokenValue(list, prim), "1rem", "Primitives sind schon konkret");
});

test("Override-CSS: :root-Block, leer bei leeren Overrides", () => {
  assert.equal(overridesToCss({}), "");
  const css = overridesToCss({ "--ax-p-color-teal-600": "#ff0000" });
  assert.match(css, /^:root \{\n {2}--ax-p-color-teal-600: #ff0000;\n\}$/);
});

test("DTCG-Diff: nur echte Aenderungen, mit Registry-Pfaden, Unbekanntes ignoriert", () => {
  const ring = list.find(t => t.dtcg === "semantic.color.focus.ring");
  const diff = dtcgDiff({
    "--ax-p-color-teal-600": "#ff0000",
    [ring.varName]: resolveTokenValue(list, ring),
    "--ax-erfundenes-token": "#123456"
  }, list);
  assert.deepEqual(diff, { "primitive.color.teal.600": { "$value": "#ff0000" } },
    "identischer Wert und unbekannte Var fliegen raus");
});

/* ---------------- Validierung + Kontrast (A11y als Daten) ---------------- */

test("Validierung: harter Fail je $type, gueltige Werte passieren", () => {
  assert.equal(validateTokenValue("color", "#12705F"), null);
  assert.match(validateTokenValue("color", "banana"), /RRGGBB/);
  assert.match(validateTokenValue("color", "#12F"), /RRGGBB/);
  assert.equal(validateTokenValue("dimension", "1.5rem"), null);
  assert.equal(validateTokenValue("dimension", "12px"), null);
  assert.match(validateTokenValue("dimension", "12"), /Einheit/);
  assert.equal(validateTokenValue("number", "1.15"), null);
  assert.match(validateTokenValue("number", "1.15em"), /Zahl/);
  assert.match(validateTokenValue("color", "  "), /leer/);
});

test("Kontrast-Mathematik: Schwarz/Weiss = 21, Weiss/Weiss = 1", () => {
  assert.equal(Math.round(contrastRatio("#000000", "#FFFFFF")), 21);
  assert.equal(contrastRatio("#FFFFFF", "#FFFFFF"), 1);
  assert.equal(contrastRatio("banana", "#FFFFFF"), null, "Nicht-Farben werden nie geraten");
});

test("Kontrast: Registry-Paare bestehen ohne Overrides, Verletzung wird erkannt", () => {
  const pairs = registry.tokens.contrast;
  assert.ok(pairs.length >= 15, "Pruefpaare deklariert");
  assert.deepEqual(checkContrast(list, pairs, {}), [], "Build-Stand ist kontrastsauber");
  const kaputt = checkContrast(list, pairs, { "--ax-color-text-default": "#dddddd" });
  assert.ok(kaputt.length >= 2, "heller Text auf hellen Flaechen wird erkannt");
  assert.ok(kaputt.every(v => v.ratio < v.min));
});

test("resolveWithOverrides: Override auf der Primitive schlaegt auf Semantics durch", () => {
  const ring = list.find(t => t.dtcg === "semantic.color.focus.ring");
  const o = { "--ax-p-color-teal-500": "#123456" };
  assert.equal(resolveWithOverrides(list, ring, o), "#123456", "Alias-Kette respektiert Overrides");
  assert.match(resolveWithOverrides(list, ring, {}), /^#[0-9A-Fa-f]{6}$/);
});

test("Beschreibungen: jedes semantische Token traegt seine Design-Entscheidung", () => {
  const semantics = list.filter(t => t.layer === "semantic");
  for (const t of semantics) {
    assert.ok(t.description && t.description.trim().length >= 20, `${t.dtcg} ohne substanzielle $description`);
  }
  assert.ok(list.filter(t => t.layer === "primitive").every(t => t.description === null),
    "Primitives sind Rohwerte ohne Entscheidungs-Anspruch");
});

console.log(`\n${passed} Token-Tests gruen.`);
