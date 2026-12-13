/** Tokens -> dist/tokens.css.
 *  Primitives:  --ax-p-<path>   (never consumed by components)
 *  Semantics:   --ax-<path>     reference primitives via var() – aliases stay visible.
 *  Full paths incl. idle/default segments are preserved. */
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

/* The dark. branch (semantic.<group>.dark.*) is a second mapping onto
   the same primitives: it is emitted as a [data-theme="dark"] block with the SAME
   variable names (the "dark" segment drops out of the name) -
   components.css stays byte-identical, it only consumes semantics. */
const light = sem.filter(t => t.path[1] !== "dark");
const dark = sem.filter(t => t.path[1] === "dark")
  .map(t => ({ ...t, path: [t.path[0], ...t.path.slice(2)] }));

let css = `/* AXDS Tokens – generiert aus registry/tokens.json. Nicht von Hand editieren. */\n:root {\n`;
css += `  /* Schicht 1: Primitives (nur von Semantics referenziert) */\n`;
for (const t of prim) css += `  ${primName(t.path)}: ${t.value};\n`;
css += `\n  /* Schicht 2: Semantics (einzige Konsum-Schicht fuer Komponenten) */\n`;
for (const t of light) css += `  ${semName(t.path)}: ${resolveRef(t.value).css};\n`;
css += `}\n`;
if (dark.length) {
  css += `\n/* Neon-Dark-Skin: zweites Semantics-Mapping, gleiche Namen, gleiche Primitives */\n[data-theme="dark"] {\n`;
  for (const t of dark) css += `  ${semName(t.path)}: ${resolveRef(t.value).css};\n`;
  css += `}\n`;
  /* Light islands INSIDE dark pages (component-sheet proof, studio live view):
     the same light values once more as an attribute block, so a wrapper
     with data-theme="light" turns the cascade below [data-theme=dark] back. */
  css += `\n/* Light-Insel: dreht die Kaskade innerhalb dunkler Seiten zurueck */\n[data-theme="light"] {\n`;
  for (const t of light) css += `  ${semName(t.path)}: ${resolveRef(t.value).css};\n`;
  css += `}\n`;
}

mkdirSync("dist", { recursive: true });
writeFileSync("dist/tokens.css", css);
console.log(`tokens.css geschrieben (${prim.length} Primitives, ${sem.length} Semantics)`);
