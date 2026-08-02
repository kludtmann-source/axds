/** Token-Editor, testbarer Kern: Sammeln, var-Namen deckungsgleich mit
 *  build-css, Aufloesung von Semantic->Primitive, Override-CSS und der
 *  DTCG-Diff als Rueckweg in die Registry. */
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { collectTokenList, resolveTokenValue, overridesToCss, dtcgDiff } from "../src/tokens/overrides.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const tokensCss = readFileSync("dist/tokens.css", "utf8");
const list = collectTokenList(registry.tokens);

let passed = 0;
function test(name, fn) { fn(); passed++; console.log(`ok   ${name}`); }

test("Sammeln: jede Custom Property aus tokens.css hat genau einen Listeneintrag", () => {
  const cssVars = [...tokensCss.matchAll(/^\s{2}(--ax-[\w-]+):/gm)].map(m => m[1]);
  assert.ok(cssVars.length >= 90, `zu wenige Vars in tokens.css (${cssVars.length})`);
  const listVars = list.map(t => t.varName);
  assert.deepEqual([...listVars].sort(), [...cssVars].sort(),
    "Editor-Namensregel und build-css muessen deckungsgleich sein");
  assert.equal(new Set(listVars).size, listVars.length, "keine doppelten var-Namen");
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

console.log(`\n${passed} Token-Tests gruen.`);
