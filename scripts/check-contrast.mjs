/**
 * Contrast gate: a11y as data, one layer below the markup.
 *
 * The old README boundary "contrast needs rendering" applied only to axe's
 * DOM check. Contrast is math over token values (WCAG 2.x
 * relative luminance) - computed deterministically here, without a browser.
 * The check pairs live in registry/tokens.json under "contrast";
 * the same checkContrast() function runs live in the studio token editor.
 * A violation fails the build like any other governance violation.
 */
import { readFileSync } from "node:fs";
import { collectTokenList, checkContrast, resolveWithOverrides } from "../src/tokens/overrides.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const pairs = registry.tokens.contrast ?? [];
if (!pairs.length) {
  console.error("Keine Kontrast-Paare in registry/tokens.json deklariert - das Gate waere leer.");
  process.exit(1);
}

const list = collectTokenList(registry.tokens);

// Every declared pair must point at real color tokens - silent skips
// would make the gate quieter than it looks.
let broken = 0;
for (const p of pairs) {
  for (const ref of [p.fg, p.bg]) {
    const e = list.find(t => t.dtcg === ref);
    if (!e) { console.error(`FAIL Paar-Referenz zeigt ins Leere: ${ref}`); broken++; }
    else if (!/^#[0-9a-fA-F]{6}$/.test(String(resolveWithOverrides(list, e, {})))) {
      console.error(`FAIL ${ref} ist keine auswertbare Farbe.`); broken++;
    }
  }
}

const violations = checkContrast(list, pairs, {});
for (const v of violations) {
  console.error(`FAIL ${v.fg} auf ${v.bg}: ${v.ratio} < ${v.min}  (${v.context})`);
}
for (const p of pairs) {
  if (!violations.some(v => v.fg === p.fg && v.bg === p.bg)) {
    console.log(`ok   ${p.fg} auf ${p.bg} (>= ${p.min}) – ${p.context}`);
  }
}

if (violations.length || broken) {
  console.error(`\n${violations.length + broken} Kontrast-Probleme – Build failt.`);
  process.exit(1);
}
console.log(`\n${pairs.length} Kontrast-Paare erfuellt (WCAG-Mathematik ueber Token-Werten, ohne Rendering).`);
