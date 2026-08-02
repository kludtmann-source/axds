/** Figma-Export: generiertes Plugin ist syntaktisch gueltig, traegt ALLE
 *  Tokens, erhaelt die Alias-Kette und ist deterministisch. */
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { collectTokenList } from "../src/tokens/overrides.mjs";

let passed = 0;
function test(name, fn) { fn(); passed++; console.log(`ok   ${name}`); }

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const list = collectTokenList(registry.tokens);

// Der Test erzeugt sein Artefakt selbst – er darf nicht davon abhaengen,
// ob build:figma in der Build-Kette schon gelaufen ist.
execFileSync(process.execPath, ["scripts/build-figma.mjs"]);

test("Figma: Plugin-Dateien existieren, Manifest ist gueltiges JSON", () => {
  assert.ok(existsSync("dist/figma-plugin/manifest.json"));
  assert.ok(existsSync("dist/figma-plugin/code.js"));
  const manifest = JSON.parse(readFileSync("dist/figma-plugin/manifest.json", "utf8"));
  assert.equal(manifest.main, "code.js");
  assert.ok(manifest.editorType.includes("figma"));
});

test("Figma: code.js ist syntaktisch gueltiges JavaScript (node --check)", () => {
  execFileSync(process.execPath, ["--check", "dist/figma-plugin/code.js"]);
});

test("Figma: alle Tokens an Bord, Aliasse bleiben Aliasse", () => {
  const report = JSON.parse(readFileSync("dist/figma-plugin/report.json", "utf8"));
  assert.equal(report.variables, list.length, "jedes Registry-Token wird eine Variable");
  const semanticAliases = list.filter(t => /^\{primitive\./.test(String(t.value))).length;
  assert.equal(report.aliases, semanticAliases, "jede Referenz wird ein Figma-Alias");
  assert.equal(report.registryHash, registry.contentHash, "Export traegt den Registry-Hash");
  const code = readFileSync("dist/figma-plugin/code.js", "utf8");
  assert.ok(code.includes("createVariableAlias"), "Alias-Kette wird in Figma nachgebaut, nicht plattgeloest");
  assert.ok(code.includes("setBoundVariableForPaint"), "Komponentenfarben sind an Variablen GEBUNDEN");
  assert.ok(code.includes("semantic/color/text/default"), "Figma-Namen gruppieren per Slash");
});

test("Figma: Komponenten-Set kommt aus Registry-enums, Tone-Role-Binding dokumentiert", () => {
  const code = readFileSync("dist/figma-plugin/code.js", "utf8");
  for (const v of registry.patterns.button.spec.attrs.variant.enum) {
    assert.ok(code.includes('"' + v + '"'), `Button-Variante ${v} aus dem enum`);
  }
  assert.match(code, /Tone-zu-Role-Binding/);
});

test("Figma: Determinismus – zweimal generieren, byte-identisch", () => {
  const before = readFileSync("dist/figma-plugin/code.js", "utf8");
  execFileSync(process.execPath, ["scripts/build-figma.mjs"]);
  const after = readFileSync("dist/figma-plugin/code.js", "utf8");
  assert.equal(before, after);
});

console.log(`\n${passed} Figma-Tests gruen.`);
