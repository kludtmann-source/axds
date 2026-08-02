/** Tokens -> dist/tokens.css.
 *  Primitives:  --ax-p-<pfad>   (nie von Komponenten konsumiert)
 *  Semantics:   --ax-<pfad>     referenzieren Primitives via var() – Aliasse bleiben sichtbar.
 *  Volle Pfade inkl. idle/default-Segmenten werden erhalten. */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const tokens = JSON.parse(readFileSync("registry/tokens.json", "utf8"));

function collect(node, path) {
  const out = [];
  (function rec(n, p) {
    for (const [key, val] of Object.entries(n)) {
      if (key.startsWith("$")) continue;
      if (val && typeof val === "object" && "$value" in val) out.push({ path: [...p, key], value: val.$value });
      else if (val && typeof val === "object") rec(val, [...p, key]);
    }
  })(node, path);
  return out;
}

const prim = collect(tokens.primitive, []);
const sem = collect(tokens.semantic, []);

const primName = p => `--ax-p-${p.join("-")}`;
const semName = p => `--ax-${p.join("-")}`;

function resolveRef(value) {
  const m = /^\{primitive\.(.+)\}$/.exec(value);
  if (!m) return { css: value, raw: value };
  const path = m[1].split(".");
  const target = prim.find(t => t.path.join(".") === path.join("."));
  if (!target) throw new Error(`Unaufgeloeste Token-Referenz: ${value}`);
  return { css: `var(${primName(target.path)})`, raw: target.value };
}

let css = `/* AXDS Tokens – generiert aus registry/tokens.json. Nicht von Hand editieren. */\n:root {\n`;
css += `  /* Schicht 1: Primitives (nur von Semantics referenziert) */\n`;
for (const t of prim) css += `  ${primName(t.path)}: ${t.value};\n`;
css += `\n  /* Schicht 2: Semantics (einzige Konsum-Schicht fuer Komponenten) */\n`;
for (const t of sem) css += `  ${semName(t.path)}: ${resolveRef(t.value).css};\n`;
css += `}\n`;

mkdirSync("dist", { recursive: true });
writeFileSync("dist/tokens.css", css);
console.log(`tokens.css geschrieben (${prim.length} Primitives, ${sem.length} Semantics)`);
