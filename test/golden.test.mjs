/** Golden-File-Determinismus: gleiche Spec + gleiche Registry => byte-identisches
 *  Markup – ueber Prozess-, Maschinen- und Node-Versionsgrenzen hinweg. Der
 *  In-Prozess-Vergleich in expand.test.mjs prueft Stabilitaet, DIESER Test prueft
 *  Reproduzierbarkeit gegen eingecheckte Referenzen. Bewusste Markup-Aenderungen:
 *  npm run golden:update, Diff reviewen, committen. */
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { expand } from "../src/expander/expand.mjs";
import { GOLDEN_FIXTURES } from "./fixtures/fixtures.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
let passed = 0;
function test(name, fn) { fn(); passed++; console.log(`ok   ${name}`); }

for (const { name, specPath } of GOLDEN_FIXTURES) {
  test(`Golden: ${name} expandiert byte-identisch zur Referenz`, () => {
    const spec = JSON.parse(readFileSync(specPath, "utf8"));
    const golden = readFileSync(`test/golden/${name}.html`, "utf8");
    assert.equal(expand(spec, registry) + "\n", golden,
      `Markup weicht von test/golden/${name}.html ab. Gewollte Aenderung? -> npm run golden:update + Diff reviewen.`);
  });
}

test("Golden: kitchen-sink deckt alle Registry-Patterns ab", () => {
  const html = readFileSync("test/golden/kitchen-sink.html", "utf8");
  for (const p of Object.keys(registry.patterns)) {
    // Marker ist jetzt ein ds-*-ATTRIBUT auf nativem HTML (bzw. <ds-combobox> als Carve-out).
    assert.match(html, new RegExp(`[<\\s]ds-${p}[\\s>="]`), `Pattern "${p}" fehlt im Kitchen-Sink-Golden`);
  }
});

console.log(`\n${passed} Golden-Tests gruen.`);
