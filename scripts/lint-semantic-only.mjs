/** Erzwingt die Konsum-Regel: Komponenten-CSS referenziert nur --ax-… (Semantics),
 *  niemals --ax-p-… (Primitives) und keine rohen Hex-Farben. */
import { readFileSync } from "node:fs";

const css = readFileSync("src/styles/components.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const errors = [];

for (const [i, line] of css.split("\n").entries()) {
  if (/--ax-p-/.test(line)) errors.push(`Zeile ${i + 1}: Primitive-Token direkt konsumiert: ${line.trim()}`);
  if (/#[0-9a-fA-F]{3,8}\b/.test(line)) errors.push(`Zeile ${i + 1}: Roh-Hexwert statt Token: ${line.trim()}`);
}

if (errors.length) {
  console.error("Token-Lint fehlgeschlagen:\n" + errors.join("\n"));
  process.exit(1);
}
console.log("Token-Lint ok: components.css konsumiert ausschliesslich semantische Tokens.");
