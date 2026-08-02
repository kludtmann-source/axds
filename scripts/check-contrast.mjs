/**
 * Kontrast-Gate: A11y als Daten, eine Schicht unter dem Markup.
 *
 * Die alte README-Grenze "Kontrast braucht Rendering" galt nur fuer axes
 * DOM-Pruefung. Kontrast ist Mathematik ueber Token-Werten (WCAG 2.x
 * relative Luminanz) - hier deterministisch berechnet, ohne Browser.
 * Die Pruefpaare stehen in registry/tokens.json unter "contrast";
 * dieselbe checkContrast()-Funktion laeuft live im Studio-Token-Editor.
 * Eine Verletzung failt den Build wie jede andere Governance-Verletzung.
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

// Jedes deklarierte Paar muss auf echte Farb-Tokens zeigen - stille Skips
// wuerden das Gate leiser machen, als es aussieht.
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
